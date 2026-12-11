#!/usr/bin/env python3
"""Prepare all PhotoBook city folders for the multi-album HTML editor."""

from __future__ import annotations

import json
import re
import unicodedata
from datetime import datetime
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path("/Users/lroldan/work/Amalia/PhotoBook")
EDITOR = ROOT / "editor"
ALBUMS_DIR = EDITOR / "albums"
PUNTA_FAVS = ROOT / ".punta_favorites.txt"

SKIP_DIRS = {"editor", ".cache_punta", "albums"}
THEME_BY_SLUG = {
    "barcelona": "tile",
    "belgium": "postcard",
    "espana": "golden-sun",
    "francia": "eiffel",
    "italia": "golden-sun",
    "miami": "salty",
    "netherlands": "fronds",
    "panama": "reef",
    "punta-cana": "palm-trees",
    "suiza": "world",
}


def pick_cover_id(exported: list[dict], content_ids: list[str]) -> str:
    """Landscape frame closest to 3:2, preferring photos already in the book."""
    by_id = {p["id"]: p for p in exported}
    in_book = [by_id[i] for i in content_ids if i in by_id]
    lands = [p for p in in_book if p["w"] >= p["h"]] or [p for p in exported if p["w"] >= p["h"]]
    pool = lands or in_book or exported
    if not pool:
        return ""

    def score(photo: dict) -> float:
        return abs(photo["w"] / max(1, photo["h"]) - 1.5)

    return min(pool, key=score)["id"]


MAX_CONTENT_PHOTOS = 80  # initial pages; full pool still available in picker for small/medium
MAX_POOL = 200  # hard cap of images copied per album for browser performance
MAX_SIDE = 1600


def slugify(name: str) -> str:
    norm = unicodedata.normalize("NFKD", name)
    ascii_name = "".join(c for c in norm if not unicodedata.combining(c))
    slug = re.sub(r"[^a-zA-Z0-9]+", "-", ascii_name.strip().lower()).strip("-")
    return slug or "album"


def get_dt(path: Path) -> datetime:
    try:
        exif = Image.open(path).getexif()
        for key in (36867, 36868, 306):
            if exif and key in exif and exif[key]:
                return datetime.strptime(str(exif[key]), "%Y:%m:%d %H:%M:%S")
    except Exception:
        pass
    return datetime.fromtimestamp(path.stat().st_mtime)


def list_source_photos(folder: Path) -> list[Path]:
    by_uuid: dict[str, Path] = {}
    plain: list[Path] = []
    for p in folder.iterdir():
        if p.suffix.lower() not in {".jpg", ".jpeg", ".png", ".heic"}:
            continue
        if " 2." in p.name or p.name.startswith("."):
            continue
        m = re.match(r"([0-9A-Fa-f-]{36})", p.name)
        if m:
            uid = m.group(1).upper()
            prev = by_uuid.get(uid)
            if prev is None or p.stat().st_size > prev.stat().st_size:
                by_uuid[uid] = p
        else:
            plain.append(p)
    photos = list(by_uuid.values()) + plain
    photos.sort(key=get_dt)
    return photos


def favorite_paths_for_punta(all_photos: list[Path]) -> list[Path] | None:
    if not PUNTA_FAVS.exists():
        return None
    by_uuid = {}
    for p in all_photos:
        m = re.match(r"([0-9A-Fa-f-]{36})", p.name)
        if m:
            by_uuid[m.group(1).upper()] = p
    ordered = []
    seen = set()
    for line in PUNTA_FAVS.read_text(encoding="utf-8").splitlines():
        if not line.startswith("FAV|"):
            continue
        parts = line.split("|")
        fn = parts[1].upper()
        if fn.endswith((".MOV", ".MP4", ".M4V")):
            continue
        uid = parts[2][:36].upper()
        if uid in seen:
            continue
        seen.add(uid)
        if uid in by_uuid:
            ordered.append(by_uuid[uid])
    return ordered or None


def choose_content(folder_name: str, photos: list[Path]) -> list[Path]:
    if folder_name == "Punta Cana":
        favs = favorite_paths_for_punta(photos)
        if favs:
            return favs
    if len(photos) <= MAX_CONTENT_PHOTOS:
        return photos
    # Even sample across the trip
    n = MAX_CONTENT_PHOTOS
    if n == 1:
        return [photos[0]]
    idxs = [round(i * (len(photos) - 1) / (n - 1)) for i in range(n)]
    return [photos[i] for i in idxs]


def choose_pool(photos: list[Path], content: list[Path]) -> list[Path]:
    """Images available in picker: content first, then more from album."""
    selected = []
    seen = set()
    for p in content + photos:
        key = str(p.resolve())
        if key in seen:
            continue
        seen.add(key)
        selected.append(p)
        if len(selected) >= MAX_POOL:
            break
    return selected


def export_image(src: Path, dest: Path) -> tuple[int, int]:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_mtime >= src.stat().st_mtime:
        with Image.open(dest) as im:
            return im.size
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
    im.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
    im.save(dest, "JPEG", quality=90, optimize=True)
    return im.size


def build_pages(photo_ids: list[str]) -> list[dict]:
    """Landscape 20×30 modern photobook layouts — exact photo counts."""
    pages = []
    i = 0
    n = len(photo_ids)
    page_i = 0
    # Editorial rhythm: hero → diptych → magazine → film → mosaic…
    pattern = [
        ("single", 1),
        ("diptych", 2),
        ("mag_left", 3),
        ("single", 1),
        ("triptych", 3),
        ("duo_right", 2),
        ("pano_pair", 3),
        ("mag_right", 3),
        ("single", 1),
        ("mosaic4", 4),
        ("duo_left", 2),
        ("pair_pano", 3),
        ("diptych", 2),
        ("single", 1),
        ("grid4", 4),
        ("mag_left", 3),
        ("duo_right", 2),
        ("triptych", 3),
    ]
    while i < n:
        rem = n - i
        ptype, need = pattern[page_i % len(pattern)]
        if rem >= need:
            pages.append({"type": ptype, "photos": photo_ids[i : i + need]})
            i += need
        elif rem == 3:
            pages.append({"type": "mag_left", "photos": photo_ids[i : i + 3]})
            i += 3
        elif rem == 2:
            pages.append({"type": "diptych", "photos": photo_ids[i : i + 2]})
            i += 2
        else:
            pages.append({"type": "single", "photos": [photo_ids[i]]})
            i += 1
        page_i += 1
    return pages


def prepare_album(folder: Path) -> dict | None:
    photos = list_source_photos(folder)
    if not photos:
        return None

    title = folder.name
    slug = slugify(title)
    album_dir = ALBUMS_DIR / slug
    img_dir = album_dir / "images"
    img_dir.mkdir(parents=True, exist_ok=True)

    content_src = choose_content(title, photos)
    pool_src = choose_pool(photos, content_src)

    # Clear stale images not regenerated this run? keep cache by mtime instead
    exported = []
    content_ids = []
    src_to_id = {}

    for idx, src in enumerate(pool_src):
        pid = f"p{idx:03d}"
        dest_name = f"{pid}.jpg"
        dest = img_dir / dest_name
        w, h = export_image(src, dest)
        item = {"id": pid, "file": f"albums/{slug}/images/{dest_name}", "w": w, "h": h}
        exported.append(item)
        src_to_id[str(src.resolve())] = pid

    for src in content_src:
        key = str(src.resolve())
        if key in src_to_id:
            content_ids.append(src_to_id[key])

    # Ensure content ids unique and present
    content_ids = list(dict.fromkeys(content_ids))
    if not content_ids and exported:
        content_ids = [exported[0]["id"]]

    cover_id = pick_cover_id(exported, content_ids)
    cover_file = next((p["file"] for p in exported if p["id"] == cover_id), "")
    manifest = {
        "id": slug,
        "title": title,
        "format": "20x30-horizontal",
        "widthMm": 300,
        "heightMm": 200,
        "photos": exported,
        "themeId": THEME_BY_SLUG.get(slug, "postcard"),
        "cover": {
            "title": title,
            "subtitle": "",
            "eyebrow": "VIAJE",
            "source": "album",
            "photoId": cover_id,
        },
        "back": {
            "title": title,
            "subtitle": "",
            "source": "none",
            "photoId": "",
        },
        "pages": build_pages(content_ids),
    }
    (album_dir / "manifest.json").write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"OK {title}: pool={len(exported)} content={len(content_ids)} pages={len(manifest['pages'])}")
    return {
        "id": slug,
        "title": title,
        "manifest": f"albums/{slug}/manifest.json",
        "photoCount": len(exported),
        "pageCount": len(manifest["pages"]) + 2,  # + cover + back
        "coverFile": cover_file,
    }


def main() -> None:
    ALBUMS_DIR.mkdir(parents=True, exist_ok=True)
    index = []
    folders = sorted(
        [p for p in ROOT.iterdir() if p.is_dir() and p.name not in SKIP_DIRS and not p.name.startswith(".")],
        key=lambda p: p.name.lower(),
    )
    for folder in folders:
        info = prepare_album(folder)
        if info:
            index.append(info)

    # Prefer a friendly order: put known trips first-ish alphabetically is fine
    index.sort(key=lambda x: x["title"].lower())
    (EDITOR / "albums.json").write_text(
        json.dumps({"albums": index}, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(f"INDEX albums={len(index)} -> {EDITOR / 'albums.json'}")


if __name__ == "__main__":
    main()
