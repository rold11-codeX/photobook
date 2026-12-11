#!/usr/bin/env python3
"""Punta Cana photobook — favorites only, A4, face-centered placement."""

from __future__ import annotations

import re
import subprocess
from functools import lru_cache
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageOps
from reportlab.lib.colors import HexColor, white
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

SRC = Path("/Users/lroldan/work/Amalia/PhotoBook/Punta Cana")
FAV_LIST = Path("/Users/lroldan/work/Amalia/PhotoBook/.punta_favorites.txt")
OUT = Path("/Users/lroldan/work/Amalia/PhotoBook/PuntaCana_PhotoBook.pdf")
TMP = Path("/Users/lroldan/work/Amalia/PhotoBook/.cache_punta")

# A4 book (portrait)
PAGE_W = 210 * mm
PAGE_H = 297 * mm
MARGIN = 10 * mm
GUTTER = 4 * mm
CREAM = HexColor("#FAF7F2")

FACE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)
PROFILE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_profileface.xml"
)


def favorite_uuids() -> list[str]:
    """Preserve Photos favorite order from the export list. Skip videos."""
    uuids: list[str] = []
    seen: set[str] = set()
    for line in FAV_LIST.read_text(encoding="utf-8").splitlines():
        if not line.startswith("FAV|"):
            continue
        parts = line.split("|")
        if len(parts) < 3:
            continue
        filename = parts[1].strip().upper()
        if filename.endswith((".MOV", ".MP4", ".M4V")):
            continue
        mid = parts[2].strip()
        m = re.match(r"([0-9A-Fa-f-]{36})", mid)
        if not m:
            continue
        uid = m.group(1).upper()
        if uid in seen:
            continue
        seen.add(uid)
        uuids.append(uid)
    return uuids


def resolve_favorites() -> list[Path]:
    """Map favorite UUIDs to exported JPEGs in the folder (skip videos)."""
    by_uuid: dict[str, Path] = {}
    for p in SRC.iterdir():
        if p.suffix.lower() not in {".jpg", ".jpeg", ".png", ".heic"}:
            continue
        if " 2." in p.name:
            continue
        m = re.match(r"([0-9A-Fa-f-]{36})", p.name)
        if not m:
            continue
        uid = m.group(1).upper()
        prev = by_uuid.get(uid)
        if prev is None or p.stat().st_size > prev.stat().st_size:
            by_uuid[uid] = p

    photos: list[Path] = []
    missing: list[str] = []
    for uid in favorite_uuids():
        path = by_uuid.get(uid)
        if path is None:
            missing.append(uid)
            continue
        photos.append(path)
    if missing:
        print(f"missing_exports={len(missing)}")
    print(f"favorites_used={len(photos)}")
    return photos


def load_rgb(src: Path) -> Image.Image:
    path = src
    if src.suffix.lower() == ".heic":
        TMP.mkdir(parents=True, exist_ok=True)
        tmp_jpg = TMP / f"{src.stem}_sips.jpg"
        if not tmp_jpg.exists() or tmp_jpg.stat().st_mtime < src.stat().st_mtime:
            subprocess.run(
                ["sips", "-s", "format", "jpeg", str(src), "--out", str(tmp_jpg)],
                check=True,
                capture_output=True,
            )
        path = tmp_jpg
    return ImageOps.exif_transpose(Image.open(path)).convert("RGB")


@lru_cache(maxsize=256)
def subject_focus(src_str: str) -> tuple[float, float]:
    """
    Return normalized focus (cx, cy) for people in the photo.
    Biases slightly above face centers so heads aren't clipped.
    """
    src = Path(src_str)
    im = load_rgb(src)
    # Work on a modest preview for speed
    preview = im.copy()
    preview.thumbnail((720, 720), Image.Resampling.LANCZOS)
    arr = np.array(preview)
    gray = cv2.cvtColor(arr, cv2.COLOR_RGB2GRAY)
    gray = cv2.equalizeHist(gray)

    faces = list(
        FACE_CASCADE.detectMultiScale(gray, scaleFactor=1.08, minNeighbors=4, minSize=(28, 28))
    )
    if not faces:
        faces = list(
            PROFILE_CASCADE.detectMultiScale(
                gray, scaleFactor=1.08, minNeighbors=4, minSize=(28, 28)
            )
        )
        # also try mirrored profile
        if not faces:
            mirrored = cv2.flip(gray, 1)
            pf = PROFILE_CASCADE.detectMultiScale(
                mirrored, scaleFactor=1.08, minNeighbors=4, minSize=(28, 28)
            )
            w = gray.shape[1]
            faces = [(w - x - fw, y, fw, fh) for (x, y, fw, fh) in pf]

    if not faces:
        # Fallback: slightly above geometric center (typical portrait framing)
        return 0.50, 0.42

    # Weight larger faces more (main subjects)
    cx = 0.0
    cy = 0.0
    weight = 0.0
    pw, ph = preview.size
    for x, y, fw, fh in faces:
        w = float(fw * fh)
        cx += (x + fw / 2) * w
        # Bias upward within the face box so forehead/hair stay in frame
        cy += (y + fh * 0.35) * w
        weight += w
    cx = (cx / weight) / pw
    cy = (cy / weight) / ph
    # Keep focus away from extreme edges
    return max(0.18, min(0.82, cx)), max(0.18, min(0.72, cy))


def cover_crop(im: Image.Image, target_w: int, target_h: int, focus: tuple[float, float]) -> Image.Image:
    """Crop image to target aspect ratio anchored on subject focus, then resize."""
    iw, ih = im.size
    if iw == 0 or ih == 0:
        return im
    target_aspect = target_w / target_h
    img_aspect = iw / ih
    fx, fy = focus

    if img_aspect > target_aspect:
        # Too wide → crop left/right
        new_w = ih * target_aspect
        left = fx * iw - new_w / 2
        left = max(0.0, min(left, iw - new_w))
        box = (int(left), 0, int(left + new_w), ih)
    else:
        # Too tall → crop top/bottom, keep faces
        new_h = iw / target_aspect
        # Place focus ~42% from top of crop (heads have room)
        top = fy * ih - new_h * 0.42
        top = max(0.0, min(top, ih - new_h))
        box = (0, int(top), iw, int(top + new_h))

    cropped = im.crop(box)
    return cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)


def fit_image(im: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Letterbox full photo centered on cream — no subject cut off."""
    canvas_im = Image.new("RGB", (target_w, target_h), (250, 247, 242))
    fitted = im.copy()
    fitted.thumbnail((target_w, target_h), Image.Resampling.LANCZOS)
    x = (target_w - fitted.size[0]) // 2
    y = (target_h - fitted.size[1]) // 2
    canvas_im.paste(fitted, (x, y))
    return canvas_im


def slot_image(src: Path, slot_w_pt: float, slot_h_pt: float, mode: str = "smart") -> Path:
    """
    Pre-render a slot-sized JPEG.
    mode:
      - smart: face-centered cover crop (fills slot)
      - fit: full photo centered, no crop
    """
    TMP.mkdir(parents=True, exist_ok=True)
    # ~150 dpi for A4 print quality from slot points (1 pt = 1/72 in)
    px_w = max(400, int(slot_w_pt * 150 / 72))
    px_h = max(400, int(slot_h_pt * 150 / 72))
    out = TMP / f"{src.stem}_{mode}_{px_w}x{px_h}.jpg"
    if out.exists() and out.stat().st_mtime >= src.stat().st_mtime:
        return out

    im = load_rgb(src)
    if mode == "fit":
        rendered = fit_image(im, px_w, px_h)
    else:
        focus = subject_focus(str(src.resolve()))
        rendered = cover_crop(im, px_w, px_h, focus)
    rendered.save(out, "JPEG", quality=95, optimize=True)
    return out


def draw_image(c: canvas.Canvas, path: Path, x, y, w, h, mode: str = "smart") -> None:
    prepared = slot_image(path, w, h, mode=mode)
    c.drawImage(str(prepared), x, y, width=w, height=h, preserveAspectRatio=False, mask="auto")


def page_bg(c: canvas.Canvas) -> None:
    c.setFillColor(CREAM)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)


def full_page_fit(c: canvas.Canvas, photo: Path) -> None:
    """Hero page: full photo visible, centered on A4 — no cropping people."""
    page_bg(c)
    draw_image(c, photo, MARGIN, MARGIN, PAGE_W - 2 * MARGIN, PAGE_H - 2 * MARGIN, mode="fit")
    c.showPage()


def full_bleed_smart(c: canvas.Canvas, photo: Path) -> None:
    c.setFillColor(white)
    c.rect(0, 0, PAGE_W, PAGE_H, fill=1, stroke=0)
    draw_image(c, photo, 0, 0, PAGE_W, PAGE_H, mode="smart")
    c.showPage()


def single_framed(c: canvas.Canvas, photo: Path) -> None:
    page_bg(c)
    draw_image(c, photo, MARGIN, MARGIN, PAGE_W - 2 * MARGIN, PAGE_H - 2 * MARGIN, mode="fit")
    c.showPage()


def two_vertical(c: canvas.Canvas, photos: list[Path]) -> None:
    page_bg(c)
    col_w = (PAGE_W - 2 * MARGIN - GUTTER) / 2
    h = PAGE_H - 2 * MARGIN
    for i, photo in enumerate(photos[:2]):
        x = MARGIN + i * (col_w + GUTTER)
        draw_image(c, photo, x, MARGIN, col_w, h, mode="smart")
    c.showPage()


def two_stacked(c: canvas.Canvas, photos: list[Path]) -> None:
    page_bg(c)
    row_h = (PAGE_H - 2 * MARGIN - GUTTER) / 2
    w = PAGE_W - 2 * MARGIN
    for i, photo in enumerate(photos[:2]):
        y = PAGE_H - MARGIN - (i + 1) * row_h - i * GUTTER
        draw_image(c, photo, MARGIN, y, w, row_h, mode="smart")
    c.showPage()


def three_collage(c: canvas.Canvas, photos: list[Path]) -> None:
    page_bg(c)
    left_w = (PAGE_W - 2 * MARGIN - GUTTER) * 0.62
    right_w = (PAGE_W - 2 * MARGIN - GUTTER) - left_w
    h = PAGE_H - 2 * MARGIN
    draw_image(c, photos[0], MARGIN, MARGIN, left_w, h, mode="smart")
    half = (h - GUTTER) / 2
    x = MARGIN + left_w + GUTTER
    draw_image(c, photos[1], x, MARGIN + half + GUTTER, right_w, half, mode="smart")
    draw_image(c, photos[2], x, MARGIN, right_w, half, mode="smart")
    c.showPage()


def four_grid(c: canvas.Canvas, photos: list[Path]) -> None:
    page_bg(c)
    cell_w = (PAGE_W - 2 * MARGIN - GUTTER) / 2
    cell_h = (PAGE_H - 2 * MARGIN - GUTTER) / 2
    for i, photo in enumerate(photos[:4]):
        col = i % 2
        row = i // 2
        x = MARGIN + col * (cell_w + GUTTER)
        y = PAGE_H - MARGIN - (row + 1) * cell_h - row * GUTTER
        draw_image(c, photo, x, y, cell_w, cell_h, mode="smart")
    c.showPage()


def layout_photos(c: canvas.Canvas, photos: list[Path]) -> None:
    """Photo-only A4 layouts; hero pages keep full photo, collages face-center."""
    i = 0
    n = len(photos)
    page = 0

    if n:
        # Cover: full photo centered (no cut people)
        full_page_fit(c, photos[0])
        i = 1
        page = 1

    while i < n:
        remaining = n - i
        mode = page % 6

        if remaining >= 4 and mode == 4:
            four_grid(c, photos[i : i + 4])
            i += 4
        elif remaining >= 3 and mode in (2, 5):
            three_collage(c, photos[i : i + 3])
            i += 3
        elif remaining >= 2 and mode == 1:
            two_vertical(c, photos[i : i + 2])
            i += 2
        elif remaining >= 2 and mode == 3:
            two_stacked(c, photos[i : i + 2])
            i += 2
        elif mode == 0:
            full_page_fit(c, photos[i])
            i += 1
        else:
            single_framed(c, photos[i])
            i += 1
        page += 1


def main() -> None:
    photos = resolve_favorites()
    if not photos:
        raise SystemExit("No favorite photos found/matched. Re-export favorites list first.")

    # Drop old clip-style cache so new face-centered renders are used
    if TMP.exists():
        for old in TMP.glob("*_fav_*.jpg"):
            old.unlink(missing_ok=True)

    c = canvas.Canvas(str(OUT), pagesize=(PAGE_W, PAGE_H))
    c.setTitle("Punta Cana")
    c.setAuthor("Family PhotoBook")
    layout_photos(c, photos)
    c.save()
    print(f"OK {OUT} (A4 {PAGE_W/mm:.0f}x{PAGE_H/mm:.0f}mm)")


if __name__ == "__main__":
    main()
