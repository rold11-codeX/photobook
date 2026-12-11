(() => {
  const bookEl = document.getElementById("book");
  const albumListEl = document.getElementById("albumList");
  const albumTitleEl = document.getElementById("albumTitle");
  const pickerEl = document.getElementById("picker");
  const pickerGrid = document.getElementById("pickerGrid");
  const pickerTitle = document.getElementById("pickerTitle");
  const pickerSubtitle = document.getElementById("pickerSubtitle");
  const swapBanner = document.getElementById("swapBanner");
  const btnSwapMode = document.getElementById("btnSwapMode");

  const toastEl = document.createElement("div");
  toastEl.className = "toast no-print";
  document.body.appendChild(toastEl);

  let catalog = null;
  let manifest = null;
  let pages = [];
  let cover = { title: "", subtitle: "", eyebrow: "", source: "none", photoId: "" };
  let back = { title: "", subtitle: "", source: "none", photoId: "" };
  let transforms = {};
  let currentAlbumId = "";
  /** Runtime object URLs for imported cover/back images */
  let customUrls = { cover: null, back: null };
  let importTarget = null; // 'cover' | 'back'
  /** Album visual template (Papira / PicBee inspired) */
  let themeId = "palm-trees";

  let swapMode = false;
  let swapFrom = null;
  let pickerTarget = null;
  /** Multi-select picker state for creating a page */
  let multiPick = null; // { need, selected: string[], insertAt }
  /** Runtime extras imported into the album pool */
  let extraPhotoIds = [];
  let extraUrls = {}; // id -> object URL

  const LAYOUT_VERSION = 6;

  /** Exact photo count per layout type */
  const LAYOUT_COUNTS = {
    single: 1,
    diptych: 2,
    duo_left: 2,
    duo_right: 2,
    triptych: 3,
    mag_left: 3,
    mag_right: 3,
    pano_pair: 3,
    pair_pano: 3,
    mosaic4: 4,
    grid4: 4,
    // legacy (still valid if present)
    one_two: 3,
    two_one: 3,
    big2_small2: 4,
  };

  const PAGE_LAYOUT_OPTIONS = [
    { type: "single", label: "1 grande", hint: "Hero a página completa" },
    { type: "diptych", label: "Díptico", hint: "2 iguales lado a lado" },
    { type: "duo_left", label: "Dúo izq.", hint: "Grande a la izquierda" },
    { type: "duo_right", label: "Dúo der.", hint: "Grande a la derecha" },
    { type: "triptych", label: "Tríptico", hint: "3 paneles tipo film" },
    { type: "mag_left", label: "Magazine izq.", hint: "Alta + 2 apiladas" },
    { type: "mag_right", label: "Magazine der.", hint: "2 apiladas + alta" },
    { type: "pano_pair", label: "Panorama + 2", hint: "Ancha arriba, 2 abajo" },
    { type: "pair_pano", label: "2 + panorama", hint: "2 arriba, ancha abajo" },
    { type: "mosaic4", label: "Mosaico", hint: "4 fotos editorial" },
    { type: "grid4", label: "Grilla 2×2", hint: "4 iguales" },
  ];

  function getTheme(id) {
    const list = window.TRAVEL_THEMES || [];
    return list.find((t) => t.id === id) || list[0] || {
      id: "blank",
      name: "En Blanco",
      bg: "#f4efe6",
      ink: "#2c2a28",
      accent: "#1f6f78",
      motif: "none",
      type: "serif",
      overlay: "soft",
    };
  }

  let motifSeq = 0;
  function motifSvg(kind, ink, accent) {
    const scrap = window.SCRAP_MOTIFS && window.SCRAP_MOTIFS[kind];
    if (typeof scrap === "function") {
      const raw = scrap(ink || "#2c2a28", accent || "#1f6f78");
      const uid = `motif${++motifSeq}`;
      return raw.replaceAll("scrapWashiDots", uid);
    }
    const c = ink || "#2c2a28";
    const map = {
      palms: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2.2" opacity="0.55"><path d="M40 110 C40 70 18 48 18 30"/><path d="M40 55 C20 50 8 35 10 18"/><path d="M40 55 C55 40 70 28 78 14"/><path d="M40 70 C58 62 78 58 95 48"/><path d="M150 110 C150 72 172 50 178 28"/><path d="M150 58 C168 52 186 38 188 18"/><path d="M150 58 C132 44 118 30 110 14"/><path d="M150 72 C128 66 108 60 90 52"/></g></svg>`,
      sun: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.5"><circle cx="150" cy="36" r="18"/><path d="M150 8v10M150 54v10M122 36h-10M188 36h-10M130 16l7 7M163 49l7 7M130 56l7-7M163 23l7-7"/></g></svg>`,
      citrus: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.5"><circle cx="150" cy="40" r="22"/><path d="M150 18c8 8 8 20 0 28M138 40h24"/><path d="M42 88c18-28 48-28 66 0"/></g></svg>`,
      tile: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="1.6" opacity="0.45"><rect x="20" y="20" width="40" height="40"/><rect x="60" y="20" width="40" height="40"/><rect x="20" y="60" width="40" height="40"/><rect x="60" y="60" width="40" height="40"/><circle cx="40" cy="40" r="10"/><circle cx="80" cy="40" r="10"/><circle cx="40" cy="80" r="10"/><circle cx="80" cy="80" r="10"/><path d="M130 30h50v50h-50z"/><path d="M130 55h50M155 30v50"/></g></svg>`,
      flower: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.5"><circle cx="150" cy="42" r="8"/><path d="M150 18c10 8 10 18 0 24c-10-6-10-16 0-24z"/><path d="M174 42c-8 10-18 10-24 0c6-10 16-10 24 0z"/><path d="M150 66c-10-8-10-18 0-24c10 6 10 16 0 24z"/><path d="M126 42c8-10 18-10 24 0c-6 10-16 10-24 0z"/></g></svg>`,
      wave: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.5"><path d="M10 70c20-22 40-22 60 0s40 22 60 0 40-22 60 0"/><path d="M10 88c20-18 40-18 60 0s40 18 60 0 40-18 60 0"/></g></svg>`,
      reef: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.5"><path d="M40 100c0-30 18-48 18-70"/><path d="M58 50c-12-4-20-16-18-28"/><path d="M58 58c14-6 24-4 34 6"/><path d="M120 100c8-34 28-40 40-70"/><path d="M160 40c12 2 22-6 26-18"/></g></svg>`,
      fronds: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.5"><path d="M30 100c40-10 70-40 90-80"/><path d="M55 88c18-2 34-14 46-30"/><path d="M70 78c14 2 28-6 40-18"/><path d="M150 100c-20-30-20-55 6-78"/><path d="M148 70c14-4 28-2 40 8"/></g></svg>`,
      arc: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.45"><path d="M70 100 V55 c0-28 20-45 30-45s30 17 30 45v45"/><path d="M85 100 V62 c0-16 10-26 15-26s15 10 15 26v38"/><line x1="70" y1="55" x2="130" y2="55"/></g></svg>`,
      nazar: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2.2" opacity="0.5"><circle cx="150" cy="42" r="28"/><circle cx="150" cy="42" r="18"/><circle cx="150" cy="42" r="8"/></g></svg>`,
      globe: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.45"><circle cx="100" cy="58" r="34"/><ellipse cx="100" cy="58" rx="14" ry="34"/><path d="M66 58h68M72 40h56M72 76h56"/></g></svg>`,
      city: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="2" opacity="0.45"><path d="M30 100V55h22v45M55 100V35h28v65M86 100V48h24v52M112 100V28h30v72M145 100V52h28v48"/></g></svg>`,
      stamp: `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><g fill="none" stroke="${c}" stroke-width="1.8" opacity="0.45"><rect x="120" y="18" width="60" height="48" rx="2"/><path d="M128 30h44M128 42h30"/><circle cx="158" cy="52" r="6"/></g></svg>`,
      none: "",
    };
    return map[kind] || "";
  }

  function applyThemeToPage(pageEl, hasPhoto) {
    const theme = getTheme(themeId);
    pageEl.dataset.theme = theme.id;
    pageEl.classList.add(`theme-${theme.id}`);
    pageEl.style.setProperty("--theme-bg", theme.bg);
    pageEl.style.setProperty("--theme-ink", theme.ink);
    pageEl.style.setProperty("--theme-accent", theme.accent);
    pageEl.classList.toggle("theme-has-photo", !!hasPhoto);
    pageEl.classList.toggle("frame-scrap", theme.frame === "scrap");
    pageEl.classList.toggle(`overlay-${theme.overlay}`, true);
    pageEl.classList.toggle(`type-${theme.type}`, true);
  }

  function storageKey(albumId) {
    return `travel-album-v4:${albumId}`;
  }

  function buildClassicPages(photoIds) {
    // Rhythm inspired by modern travel photobooks:
    // hero → diptych → magazine → film strip → asymmetric → mosaic…
    const pattern = [
      ["single", 1],
      ["diptych", 2],
      ["mag_left", 3],
      ["single", 1],
      ["triptych", 3],
      ["duo_right", 2],
      ["pano_pair", 3],
      ["mag_right", 3],
      ["single", 1],
      ["mosaic4", 4],
      ["duo_left", 2],
      ["pair_pano", 3],
      ["diptych", 2],
      ["single", 1],
      ["grid4", 4],
      ["mag_left", 3],
      ["duo_right", 2],
      ["triptych", 3],
    ];
    const out = [];
    let i = 0;
    let pageI = 0;
    const n = photoIds.length;
    while (i < n) {
      const rem = n - i;
      const [ptype, need] = pattern[pageI % pattern.length];
      if (rem >= need) {
        out.push({ type: ptype, photos: photoIds.slice(i, i + need) });
        i += need;
      } else if (rem === 3) {
        out.push({ type: "mag_left", photos: photoIds.slice(i, i + 3) });
        i += 3;
      } else if (rem === 2) {
        out.push({ type: "diptych", photos: photoIds.slice(i, i + 2) });
        i += 2;
      } else {
        out.push({ type: "single", photos: [photoIds[i]] });
        i += 1;
      }
      pageI += 1;
    }
    return out.filter((p) => (LAYOUT_COUNTS[p.type] || 0) === p.photos.length);
  }

  function flattenPhotoIds(pageList) {
    const ids = [];
    const seen = new Set();
    pageList.forEach((page) => {
      (page.photos || []).forEach((id) => {
        if (!seen.has(id) && photoById(id)) {
          seen.add(id);
          ids.push(id);
        }
      });
    });
    return ids;
  }

  function needsLayoutUpgrade(pageList, savedLayoutVersion) {
    // Only upgrade when saved version is older — never wipe user edits on every reload
    if (savedLayoutVersion >= LAYOUT_VERSION) return false;
    if (!Array.isArray(pageList) || !pageList.length) return true;
    return true;
  }

  let saveTimer = null;
  function setSaveState(text, isError) {
    const el = document.getElementById("saveState");
    if (!el) return;
    el.textContent = text;
    el.classList.toggle("is-error", !!isError);
  }
  function scheduleSave(silent) {
    clearTimeout(saveTimer);
    setSaveState("Guardando…");
    saveTimer = setTimeout(() => save(!!silent), 350);
  }

  function importKey(albumId, kind) {
    return `${albumId}:${kind}`;
  }

  function openImportDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("travel-album-imports-v1", 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains("images")) {
          db.createObjectStore("images");
        }
        if (!db.objectStoreNames.contains("albums")) {
          db.createObjectStore("albums");
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function saveImportBlob(albumId, kind, blob) {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readwrite");
      tx.objectStore("images").put(blob, importKey(albumId, kind));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function loadImportBlob(albumId, kind) {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readonly");
      const req = tx.objectStore("images").get(importKey(albumId, kind));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteImportBlob(albumId, kind) {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("images", "readwrite");
      tx.objectStore("images").delete(importKey(albumId, kind));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function revokeCustomUrl(kind) {
    if (customUrls[kind]) {
      URL.revokeObjectURL(customUrls[kind]);
      customUrls[kind] = null;
    }
  }

  function revokeAllExtraUrls() {
    Object.values(extraUrls).forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch (_) {}
    });
    extraUrls = {};
  }

  async function restoreImports(albumId) {
    revokeCustomUrl("cover");
    revokeCustomUrl("back");
    for (const kind of ["cover", "back"]) {
      const meta = kind === "cover" ? cover : back;
      if (meta.source !== "import") continue;
      try {
        const blob = await loadImportBlob(albumId, kind);
        if (blob) customUrls[kind] = URL.createObjectURL(blob);
      } catch (err) {
        console.warn("import restore", kind, err);
      }
    }
  }

  async function restoreExtraPhotos(albumId, metaList) {
    extraPhotoIds = [];
    if (!Array.isArray(metaList) || !metaList.length || !manifest) return;
    for (const meta of metaList) {
      const id = meta?.id;
      if (!id || photoById(id)) continue;
      try {
        const blob = await loadImportBlob(albumId, `extra:${id}`);
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        extraUrls[id] = url;
        extraPhotoIds.push(id);
        manifest.photos.push({
          id,
          file: url,
          w: meta.w || 0,
          h: meta.h || 0,
          extra: true,
          name: meta.name || id,
        });
      } catch (err) {
        console.warn("extra restore", id, err);
      }
    }
  }

  async function clearExtraPhotos(albumId) {
    const ids = [...extraPhotoIds];
    revokeAllExtraUrls();
    if (manifest?.photos) {
      manifest.photos = manifest.photos.filter((p) => !p.extra);
    }
    extraPhotoIds = [];
    await Promise.all(
      ids.map((id) => deleteImportBlob(albumId, `extra:${id}`).catch(() => {}))
    );
  }

  function extraPhotosMeta() {
    return extraPhotoIds.map((id) => {
      const p = photoById(id);
      return { id, name: p?.name || id, w: p?.w || 0, h: p?.h || 0 };
    });
  }

  function endStateFromManifest(kind) {
    const meta = (kind === "cover" ? manifest?.cover : manifest?.back) || {};
    const photoId = meta.photoId || "";
    const state = {
      title: meta.title || manifest?.title || "",
      subtitle: meta.subtitle || "",
      source: photoId ? "album" : meta.source || "none",
      photoId,
    };
    if (kind === "cover") state.eyebrow = meta.eyebrow || "VIAJE";
    return state;
  }

  function resolvePageSrc(kind) {
    const meta = kind === "cover" ? cover : back;
    if (meta.source === "import" && customUrls[kind]) return customUrls[kind];
    if (meta.source === "album" && meta.photoId) {
      const photo = photoById(meta.photoId);
      return photo ? photo.file : "";
    }
    return "";
  }

  function totalPageCount() {
    return pages.length + 2; // portada + interior + contraportada
  }

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => toastEl.classList.remove("show"), 1600);
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function defaultTransform() {
    return { x: 0, y: 0, scale: 1 };
  }

  function clampTransform(t) {
    if (!t || typeof t !== "object") return defaultTransform();
    return {
      x: Number(t.x) || 0,
      y: Number(t.y) || 0,
      scale: Math.min(3.5, Math.max(1, Number(t.scale) || 1)),
    };
  }

  function photoById(id) {
    return manifest?.photos?.find((p) => p.id === id) || null;
  }

  function slotKey(pageIndex, slotIndex) {
    return `c:${pageIndex}:${slotIndex}`;
  }

  function coverKey() {
    return "cover:0";
  }

  function backKey() {
    return "back:0";
  }

  function sanitizeSavedPages(candidate) {
    if (!Array.isArray(candidate) || !candidate.length) return null;
    const cleaned = [];
    for (const page of candidate) {
      if (!page || !page.type || !Array.isArray(page.photos)) continue;
      const photos = page.photos.filter((id) => photoById(id));
      if (!photos.length) continue;
      cleaned.push({ type: page.type, photos });
    }
    return cleaned.length ? cleaned : null;
  }

  function migrateTransformKeys(rawTransforms) {
    const out = {};
    if (!rawTransforms || typeof rawTransforms !== "object") return out;
    Object.entries(rawTransforms).forEach(([key, value]) => {
      if (!value || typeof value !== "object") return;
      const clamped = clampTransform(value);
      // legacy: "0:1" → "c:0:1"
      if (/^\d+:\d+$/.test(key)) {
        out[`c:${key}`] = clamped;
      } else {
        out[key] = clamped;
      }
    });
    return out;
  }

  function readLegacyPuntaCana() {
    const keys = [
      "punta-cana-album-v3",
      "punta-cana-album-v2",
      "punta-cana-album-v1",
    ];
    for (const key of keys) {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) continue;
        const data = JSON.parse(raw);
        if (data && (data.pages || data.transforms)) {
          return { data, fromKey: key };
        }
      } catch (_) {}
    }
    return null;
  }

  function loadSaved(albumId) {
    transforms = {};
    let recoveredLegacy = false;
    try {
      let data = null;
      const currentRaw = localStorage.getItem(storageKey(albumId));
      if (currentRaw) {
        data = JSON.parse(currentRaw);
      }

      // Recover previous Punta Cana editor saves (different localStorage key)
      if (
        albumId === "punta-cana" &&
        (!data || (!data.pages && !data.transforms))
      ) {
        const legacy = readLegacyPuntaCana();
        if (legacy) {
          data = legacy.data;
          recoveredLegacy = true;
        }
      }

      // One-time restore from old Punta Cana editor if not migrated yet
      if (albumId === "punta-cana" && data && !recoveredLegacy && !data.migratedFrom) {
        const legacy = readLegacyPuntaCana();
        if (legacy && (legacy.data.pages || legacy.data.transforms)) {
          data = {
            ...data,
            pages: legacy.data.pages || data.pages,
            transforms: {
              ...(data.transforms || {}),
              ...(legacy.data.transforms || {}),
            },
          };
          recoveredLegacy = true;
        }
      }

      if (!data) return;

      if (data.themeId) themeId = data.themeId;
      transforms = migrateTransformKeys(data.transforms);
      const cleanedPages = sanitizeSavedPages(data.pages);
      if (cleanedPages) pages = cleanedPages;

      // One-time layout migration only (do not reshuffle on every visit)
      const savedLayoutVersion = Number(data.layoutVersion || 0);
      let layoutUpgraded = false;
      if (needsLayoutUpgrade(pages, savedLayoutVersion)) {
        const ordered = flattenPhotoIds(pages.length ? pages : manifest.pages);
        if (ordered.length) {
          pages = buildClassicPages(ordered);
          Object.keys(transforms).forEach((key) => {
            if (key.startsWith("c:")) delete transforms[key];
          });
          layoutUpgraded = true;
          setTimeout(() => toast("Nueva distribución editorial"), 450);
        }
      }
      if (data?.cover) cover = mergeSavedEnd("cover", data.cover, data.themeId);
      if (data?.back) back = mergeSavedEnd("back", data.back);

      if (recoveredLegacy || layoutUpgraded) {
        localStorage.setItem(
          storageKey(albumId),
          JSON.stringify({
            savedAt: new Date().toISOString(),
            migratedFrom: data.migratedFrom || (recoveredLegacy ? "punta-cana-legacy" : undefined),
            layoutVersion: LAYOUT_VERSION,
            transforms,
            pages,
            cover,
            back,
            themeId,
            extraPhotos: data.extraPhotos || extraPhotosMeta(),
          })
        );
        if (recoveredLegacy && albumId === "punta-cana" && !layoutUpgraded) {
          setTimeout(() => toast("Recuperamos tus cambios de Punta Cana"), 400);
        }
      }
    } catch (err) {
      console.warn(err);
    }
  }

  function mergeSavedEnd(kind, saved, savedThemeId) {
    const base = kind === "cover" ? cover : back;
    const source = saved.source || (saved.photoId ? "album" : "none");
    const photoId = saved.photoId || "";
    const custom = source === "import" || (source === "album" && photoId);
    if (custom || !base.photoId) {
      const next = {
        title: saved.title ?? base.title,
        subtitle: saved.subtitle ?? "",
        source,
        photoId: source === "album" ? photoId : "",
      };
      if (kind === "cover") next.eyebrow = saved.eyebrow ?? base.eyebrow ?? "";
      return next;
    }
    // Older saves stored an empty cover and hid the album photo.
    if (saved.title) base.title = saved.title;
    if (saved.subtitle) base.subtitle = saved.subtitle;
    if (kind === "cover") {
      if (saved.eyebrow) base.eyebrow = saved.eyebrow;
      if (savedThemeId && savedThemeId !== "palm-trees" && manifest.themeId !== savedThemeId) {
        themeId = savedThemeId;
      } else if (manifest.themeId) {
        themeId = manifest.themeId;
      }
    }
    return base;
  }

  function syncTextFromDom() {
    const coverTitle = document.querySelector(".cover-title");
    const coverSub = document.querySelector(".cover-subtitle");
    const coverEyebrow = document.querySelector(".cover-eyebrow");
    const backTitle = document.querySelector(".back-title");
    const backSub = document.querySelector(".back-subtitle");
    if (coverTitle) cover.title = coverTitle.value;
    if (coverSub) cover.subtitle = coverSub.value;
    if (coverEyebrow) cover.eyebrow = coverEyebrow.value;
    if (backTitle) back.title = backTitle.value;
    if (backSub) back.subtitle = backSub.value;
    if (albumTitleEl && cover.title) albumTitleEl.textContent = cover.title;
  }

  function save(silent) {
    if (!currentAlbumId) return false;
    syncTextFromDom();
    try {
      localStorage.setItem(
        storageKey(currentAlbumId),
        JSON.stringify({
          savedAt: new Date().toISOString(),
          layoutVersion: LAYOUT_VERSION,
          transforms,
          pages,
          cover,
          back,
          themeId,
          extraPhotos: extraPhotosMeta(),
        })
      );
      setSaveState("Guardado");
      if (!silent) toast("Álbum guardado");
      return true;
    } catch (err) {
      console.error(err);
      setSaveState("No se pudo guardar", true);
      toast("No se pudo guardar (memoria del navegador llena)");
      return false;
    }
  }

  function applyTransform(img, t) {
    img.style.transform = `translate(calc(-50% + ${t.x}px), calc(-50% + ${t.y}px)) scale(${t.scale})`;
  }

  function slotFitMode(slot) {
    // Fill the frame (cover) so photos look extended like a print album.
    // Aspect ratio is preserved; user can pan/zoom to reframe.
    return "cover";
  }

  function fitImageBase(img, slot) {
    const sw = slot.clientWidth;
    const sh = slot.clientHeight;
    // Slot not laid out yet (common with cached images before DOM insert)
    if (sw < 2 || sh < 2) return false;
    const iw = Math.max(1, img.naturalWidth);
    const ih = Math.max(1, img.naturalHeight);
    if (!img.naturalWidth) return false;
    // Cover fill — keeps ratio, crops overflow (no stretch/distortion)
    const base = Math.max(sw / iw, sh / ih);
    img.style.width = `${iw * base}px`;
    img.style.height = `${ih * base}px`;
    img.style.maxWidth = "none";
    img.style.maxHeight = "none";
    img.style.objectFit = "fill";
    return true;
  }

  function applySlotFit(slot, key) {
    const img = slot?.querySelector("img");
    if (!img || img.style.display === "none") return;
    if (!transforms[key]) transforms[key] = defaultTransform();
    const t = transforms[key];
    const tryFit = () => {
      if (!img.naturalWidth) return false;
      if (!fitImageBase(img, slot)) return false;
      applyTransform(img, t);
      return true;
    };
    if (tryFit()) return;
    // Retry until the slot has real size (after append / fonts / layout)
    let tries = 0;
    const tick = () => {
      if (tryFit() || tries++ > 40) return;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function refitAllSlots() {
    bookEl.querySelectorAll(".slot").forEach((slot) => {
      const page = slot.closest(".page");
      if (!page) return;
      let key = null;
      if (page.dataset.kind === "cover") key = coverKey();
      else if (page.dataset.kind === "back") key = backKey();
      else if (page.dataset.page != null) {
        const pageIndex = Number(page.dataset.page);
        const slots = [...page.querySelectorAll(".slot")];
        const slotIndex = slots.indexOf(slot);
        if (slotIndex >= 0) key = slotKey(pageIndex, slotIndex);
      }
      if (key) applySlotFit(slot, key);
    });
  }

  function bindPanZoom(slot, key) {
    const img = slot.querySelector("img");
    if (!img) return;
    slot.title = "Arrastrá para mover · rueda para acercar · doble clic centra";
    slot.dataset.fit = slotFitMode(slot);
    transforms[key] = clampTransform(transforms[key] || defaultTransform());

    const ready = () => applySlotFit(slot, key);
    if (img.complete && img.naturalWidth) ready();
    else img.addEventListener("load", ready, { once: true });

    let dragging = false;
    let moved = false;
    let lastX = 0;
    let lastY = 0;

    slot.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      if (e.target.closest("button, input")) return;
      if (swapMode) return;
      dragging = true;
      moved = false;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        slot.setPointerCapture(e.pointerId);
      } catch (_) {}
    });

    slot.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      if (Math.abs(dx) + Math.abs(dy) > 1) moved = true;
      const t = transforms[key];
      t.x += dx;
      t.y += dy;
      lastX = e.clientX;
      lastY = e.clientY;
      applyTransform(img, t);
    });

    const end = () => {
      if (dragging && moved) scheduleSave(true);
      dragging = false;
    };
    slot.addEventListener("pointerup", end);
    slot.addEventListener("pointercancel", end);

    slot.addEventListener(
      "wheel",
      (e) => {
        if (swapMode) return;
        e.preventDefault();
        const t = transforms[key];
        const delta = e.deltaY > 0 ? -0.05 : 0.05;
        // Never below 100% cover fill — no empty borders around the photo
        t.scale = Math.min(3.5, Math.max(1, +(t.scale + delta).toFixed(3)));
        applyTransform(img, t);
        scheduleSave(true);
      },
      { passive: false }
    );

    slot.addEventListener("dblclick", () => {
      if (swapMode) return;
      transforms[key] = defaultTransform();
      applySlotFit(slot, key);
      scheduleSave(true);
      toast("Foto recentrada");
    });
  }

  function setSlotImage(slot, photoId, key) {
    const img = slot.querySelector("img");
    const photo = photoById(photoId);
    if (!img || !photo) return;
    if (!transforms[key]) transforms[key] = defaultTransform();
    slot.dataset.fit = slotFitMode(slot);
    const apply = () => applySlotFit(slot, key);
    img.onload = apply;
    if (img.getAttribute("src") !== photo.file) img.src = photo.file;
    else if (img.complete) apply();
  }

  function refreshContentSlot(pageIndex, slotIndex) {
    const pageEl = bookEl.querySelector(`.page[data-page="${pageIndex}"]`);
    if (!pageEl) return;
    const slot = pageEl.querySelectorAll(".layout .slot")[slotIndex];
    if (!slot) return;
    setSlotImage(slot, pages[pageIndex].photos[slotIndex], slotKey(pageIndex, slotIndex));
  }

  function showPickerPreview(photo, itemEl) {
    const frame = document.getElementById("pickerAsideFrame");
    if (!frame) return;
    pickerGrid.querySelectorAll(".picker-item.is-preview").forEach((el) => {
      el.classList.remove("is-preview");
    });
    if (itemEl) itemEl.classList.add("is-preview");
    frame.innerHTML = "";
    const big = document.createElement("img");
    big.src = photo.file;
    big.alt = "Vista previa";
    frame.appendChild(big);
  }

  function updateMultiConfirmUi() {
    const btn = document.getElementById("btnConfirmMulti");
    const hint = document.getElementById("pickerAsideHint");
    if (!btn) return;
    if (!multiPick) {
      btn.hidden = true;
      if (hint) hint.textContent = "Así se ve la foto grande";
      return;
    }
    btn.hidden = false;
    const n = multiPick.selected.length;
    const need = multiPick.need;
    btn.disabled = n !== need;
    btn.textContent = n === need ? "Crear página" : `Elegí ${need} fotos (${n}/${need})`;
    if (hint) {
      hint.textContent =
        n === need
          ? "Listo — tocá Crear página"
          : `Seleccioná ${need - n} más · clic para marcar`;
    }
  }

  function openPicker(target, title, subtitle) {
    pickerTarget = target;
    multiPick = null;
    pickerTitle.textContent = title;
    pickerSubtitle.textContent = subtitle || "Pasá el mouse para ampliar · clic para elegir";
    pickerGrid.innerHTML = "";
    updateMultiConfirmUi();

    const frame = document.getElementById("pickerAsideFrame");
    if (frame) {
      frame.innerHTML = `<div class="picker-aside-empty">Pasá el mouse sobre una foto</div>`;
    }

    let currentId = "";
    const used = new Set();
    // Solo el interior cuenta como "en uso"; portada/contraportada son páginas aparte
    pages.forEach((p) => p.photos.forEach((id) => used.add(id)));

    if (target.kind === "content") currentId = pages[target.pageIndex].photos[target.slotIndex];
    if (target.kind === "cover" && cover.source === "album") currentId = cover.photoId;
    if (target.kind === "back" && back.source === "album") currentId = back.photoId;

    const frag = document.createDocumentFragment();
    let firstBtn = null;
    // Unused first, then used — easier to find free photos
    const ordered = [...manifest.photos].sort((a, b) => {
      const au = used.has(a.id) ? 1 : 0;
      const bu = used.has(b.id) ? 1 : 0;
      return au - bu;
    });
    ordered.forEach((photo) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-item";
      if (photo.id === currentId) btn.classList.add("current");
      else if (used.has(photo.id)) btn.classList.add("in-use");
      if (!firstBtn) firstBtn = btn;
      if (photo.id === currentId) firstBtn = btn;

      const img = document.createElement("img");
      img.src = photo.file;
      img.alt = "";
      img.loading = "lazy";
      btn.appendChild(img);

      btn.addEventListener("mouseenter", () => showPickerPreview(photo, btn));
      btn.addEventListener("focus", () => showPickerPreview(photo, btn));

      btn.addEventListener("click", () => {
        const chosen = photo.id;
        const chosenTarget = pickerTarget;
        closePicker();
        requestAnimationFrame(() => {
          try {
            applyPickerChoice(chosenTarget, chosen);
          } catch (err) {
            console.error(err);
            toast("Error al cambiar la imagen");
          }
        });
      });
      frag.appendChild(btn);
    });
    pickerGrid.appendChild(frag);
    pickerEl.hidden = false;

    // Show current (or first) photo large right away
    const currentPhoto = photoById(currentId) || ordered[0];
    if (currentPhoto) showPickerPreview(currentPhoto, firstBtn);
  }

  function openMultiPicker({ layoutType, insertAt }) {
    const need = LAYOUT_COUNTS[layoutType];
    if (!need) return;
    closeComposer();
    pickerTarget = null;
    multiPick = { need, selected: [], insertAt, layoutType };
    pickerTitle.textContent = `Fotos para ${layoutType.replace(/_/g, " ")}`;
    pickerSubtitle.textContent = `Elegí exactamente ${need} foto${need > 1 ? "s" : ""} · las libres aparecen primero`;
    pickerGrid.innerHTML = "";
    updateMultiConfirmUi();

    const frame = document.getElementById("pickerAsideFrame");
    if (frame) {
      frame.innerHTML = `<div class="picker-aside-empty">Marcá ${need} fotos</div>`;
    }

    const used = new Set();
    pages.forEach((p) => p.photos.forEach((id) => used.add(id)));
    const ordered = [...manifest.photos].sort((a, b) => {
      const au = used.has(a.id) ? 1 : 0;
      const bu = used.has(b.id) ? 1 : 0;
      return au - bu;
    });

    const frag = document.createDocumentFragment();
    ordered.forEach((photo) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "picker-item";
      btn.dataset.photoId = photo.id;
      if (used.has(photo.id)) btn.classList.add("in-use");

      const img = document.createElement("img");
      img.src = photo.file;
      img.alt = "";
      img.loading = "lazy";
      btn.appendChild(img);

      const order = document.createElement("span");
      order.className = "pick-order";
      btn.appendChild(order);

      btn.addEventListener("mouseenter", () => showPickerPreview(photo, btn));
      btn.addEventListener("focus", () => showPickerPreview(photo, btn));
      btn.addEventListener("click", () => {
        const idx = multiPick.selected.indexOf(photo.id);
        if (idx >= 0) {
          multiPick.selected.splice(idx, 1);
        } else if (multiPick.selected.length < multiPick.need) {
          multiPick.selected.push(photo.id);
        } else {
          toast(`Solo ${multiPick.need} fotos en este layout`);
          return;
        }
        // refresh selection marks
        pickerGrid.querySelectorAll(".picker-item").forEach((el) => {
          const id = el.dataset.photoId;
          const sel = multiPick.selected.indexOf(id);
          el.classList.toggle("selected", sel >= 0);
          const badge = el.querySelector(".pick-order");
          if (badge) badge.textContent = sel >= 0 ? String(sel + 1) : "";
        });
        updateMultiConfirmUi();
        showPickerPreview(photo, btn);
      });
      frag.appendChild(btn);
    });
    pickerGrid.appendChild(frag);
    pickerEl.hidden = false;
    if (ordered[0]) showPickerPreview(ordered[0], pickerGrid.querySelector(".picker-item"));
  }

  function confirmMultiPick() {
    if (!multiPick || multiPick.selected.length !== multiPick.need) return;
    const { layoutType, selected, insertAt } = multiPick;
    closePicker();
    insertPage(layoutType, selected, insertAt);
  }

  function closePicker() {
    pickerEl.hidden = true;
    pickerGrid.innerHTML = "";
    pickerTarget = null;
    multiPick = null;
    updateMultiConfirmUi();
  }

  function focusedSurface() {
    const nodes = [...document.querySelectorAll(".page")];
    let best = null;
    let bestArea = 0;
    nodes.forEach((el) => {
      const r = el.getBoundingClientRect();
      const top = Math.max(r.top, 72);
      const bottom = Math.min(r.bottom, window.innerHeight);
      const area = Math.max(0, bottom - top);
      if (area > bestArea) {
        best = el;
        bestArea = area;
      }
    });
    if (!best || bestArea < 60) return { kind: "none" };
    if (best.classList.contains("cover-page")) return { kind: "cover" };
    if (best.classList.contains("back-page")) return { kind: "back" };
    return { kind: "content", index: Number(best.dataset.page) };
  }

  function visibleContentPageIndex() {
    const focus = focusedSurface();
    return focus.kind === "content" ? focus.index : -1;
  }

  function insertAnchor() {
    const focus = focusedSurface();
    if (focus.kind === "content") return focus.index + 1;
    if (focus.kind === "back") return pages.length;
    return 0;
  }

  function shiftContentTransformKeys(fromIndex, delta) {
    const next = {};
    Object.entries(transforms).forEach(([key, val]) => {
      const m = /^c:(\d+):(\d+)$/.exec(key);
      if (!m) {
        next[key] = val;
        return;
      }
      const pi = Number(m[1]);
      const si = Number(m[2]);
      if (delta < 0 && pi === fromIndex) return;
      if (delta > 0 && pi >= fromIndex) next[`c:${pi + delta}:${si}`] = val;
      else if (delta < 0 && pi > fromIndex) next[`c:${pi + delta}:${si}`] = val;
      else next[key] = val;
    });
    transforms = next;
  }

  function insertPage(layoutType, photoIds, insertAt) {
    const need = LAYOUT_COUNTS[layoutType];
    if (!need || photoIds.length !== need) return;
    const at = Math.max(0, Math.min(insertAt ?? pages.length, pages.length));
    shiftContentTransformKeys(at, 1);
    pages.splice(at, 0, { type: layoutType, photos: [...photoIds] });
    photoIds.forEach((_, si) => {
      transforms[slotKey(at, si)] = defaultTransform();
    });
    renderBook();
    save(true);
    toast("Página agregada");
    requestAnimationFrame(() => {
      const el = bookEl.querySelector(`.page[data-page="${at}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  function deleteContentPage(pageIndex) {
    if (pageIndex < 0 || pageIndex >= pages.length) return;
    if (pages.length <= 1) {
      toast("El álbum necesita al menos una página interior");
      return;
    }
    if (!confirm(`¿Borrar la página ${pageIndex + 2} de ${totalPageCount()}? Las fotos siguen en el álbum.`)) return;
    pages.splice(pageIndex, 1);
    shiftContentTransformKeys(pageIndex, -1);
    renderBook();
    save(true);
    toast("Página borrada");
  }

  function deleteVisiblePage() {
    const focus = focusedSurface();
    if (focus.kind !== "content") {
      toast(
        focus.kind === "back"
          ? "La contraportada no se borra. Bajá a una página de fotos."
          : "La portada no se borra. Bajá a una página de fotos."
      );
      return;
    }
    deleteContentPage(focus.index);
  }

  function openComposer(insertAt) {
    const root = document.getElementById("composer");
    const grid = document.getElementById("composerLayouts");
    if (!root || !grid) return;
    const at = insertAt ?? insertAnchor();
    grid.innerHTML = "";
    PAGE_LAYOUT_OPTIONS.forEach((opt) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "composer-card";
      btn.innerHTML = `<strong>${opt.label}</strong><span>${opt.hint}</span><em>${LAYOUT_COUNTS[opt.type]} foto${LAYOUT_COUNTS[opt.type] > 1 ? "s" : ""}</em>`;
      btn.addEventListener("click", () => {
        openMultiPicker({ layoutType: opt.type, insertAt: at });
      });
      grid.appendChild(btn);
    });
    root.hidden = false;
  }

  function closeComposer() {
    const root = document.getElementById("composer");
    if (root) root.hidden = true;
  }

  function findPhotoLocation(photoId) {
    for (let pi = 0; pi < pages.length; pi++) {
      for (let si = 0; si < pages[pi].photos.length; si++) {
        if (pages[pi].photos[si] === photoId) return { pageIndex: pi, slotIndex: si };
      }
    }
    return null;
  }

  function applyPickerChoice(target, newPhotoId) {
    if (!target || !photoById(newPhotoId)) return;

    if (target.kind === "cover") {
      cover.source = "album";
      cover.photoId = newPhotoId;
      revokeCustomUrl("cover");
      deleteImportBlob(currentAlbumId, "cover").catch(() => {});
      transforms[coverKey()] = defaultTransform();
      renderBook();
      toast("Portada actualizada");
      save();
      return;
    }

    if (target.kind === "back") {
      back.source = "album";
      back.photoId = newPhotoId;
      revokeCustomUrl("back");
      deleteImportBlob(currentAlbumId, "back").catch(() => {});
      transforms[backKey()] = defaultTransform();
      renderBook();
      toast("Contraportada actualizada");
      save();
      return;
    }

    const { pageIndex, slotIndex } = target;
    const oldId = pages[pageIndex].photos[slotIndex];
    if (oldId === newPhotoId) return;

    const other = findPhotoLocation(newPhotoId);
    const keyA = slotKey(pageIndex, slotIndex);

    if (other && !(other.pageIndex === pageIndex && other.slotIndex === slotIndex)) {
      const keyB = slotKey(other.pageIndex, other.slotIndex);
      pages[other.pageIndex].photos[other.slotIndex] = oldId;
      pages[pageIndex].photos[slotIndex] = newPhotoId;
      const ta = transforms[keyA] ? { ...transforms[keyA] } : defaultTransform();
      const tb = transforms[keyB] ? { ...transforms[keyB] } : defaultTransform();
      transforms[keyA] = tb;
      transforms[keyB] = ta;
      refreshContentSlot(pageIndex, slotIndex);
      refreshContentSlot(other.pageIndex, other.slotIndex);
      toast("Fotos intercambiadas");
    } else {
      pages[pageIndex].photos[slotIndex] = newPhotoId;
      transforms[keyA] = defaultTransform();
      refreshContentSlot(pageIndex, slotIndex);
      toast("Foto cambiada");
    }
    save();
  }

  function setSwapMode(on) {
    swapMode = !!on;
    swapFrom = null;
    document.body.classList.toggle("swap-mode", swapMode);
    btnSwapMode?.classList.toggle("active", swapMode);
    if (swapBanner) swapBanner.hidden = !swapMode;
    bookEl.querySelectorAll(".slot.swap-selected").forEach((el) => el.classList.remove("swap-selected"));
  }

  function swapSlots(a, b) {
    if (a.pageIndex === b.pageIndex && a.slotIndex === b.slotIndex) return;
    const idA = pages[a.pageIndex].photos[a.slotIndex];
    const idB = pages[b.pageIndex].photos[b.slotIndex];
    pages[a.pageIndex].photos[a.slotIndex] = idB;
    pages[b.pageIndex].photos[b.slotIndex] = idA;
    const keyA = slotKey(a.pageIndex, a.slotIndex);
    const keyB = slotKey(b.pageIndex, b.slotIndex);
    const ta = transforms[keyA] ? { ...transforms[keyA] } : defaultTransform();
    const tb = transforms[keyB] ? { ...transforms[keyB] } : defaultTransform();
    transforms[keyA] = tb;
    transforms[keyB] = ta;
    refreshContentSlot(a.pageIndex, a.slotIndex);
    refreshContentSlot(b.pageIndex, b.slotIndex);
    toast("Fotos intercambiadas");
    save();
    setSwapMode(false);
  }

  function makeImageSlotFromSrc(src, key, placeholderText) {
    const slot = document.createElement("div");
    slot.className = "slot";
    const img = document.createElement("img");
    img.alt = "";
    img.draggable = false;
    if (src) {
      img.src = src;
    } else {
      img.style.display = "none";
      const ph = document.createElement("div");
      ph.className = "slot-placeholder";
      ph.textContent = placeholderText || "Importá una foto para esta página";
      slot.appendChild(ph);
    }
    slot.appendChild(img);
    if (src) bindPanZoom(slot, key);
    return slot;
  }

  function makeImageSlot(photoId, key) {
    const photo = photoById(photoId);
    return makeImageSlotFromSrc(photo ? photo.file : "", key);
  }

  function wireImportButton(btn, kind) {
    btn.addEventListener("click", () => {
      importTarget = kind;
      const input = document.getElementById("fileImport");
      if (input) {
        input.value = "";
        input.click();
      }
    });
  }

  async function handleImportedFile(file) {
    if (!importTarget || !file || !currentAlbumId) return;
    const kind = importTarget;
    importTarget = null;
    try {
      await saveImportBlob(currentAlbumId, kind, file);
      revokeCustomUrl(kind);
      customUrls[kind] = URL.createObjectURL(file);
      const meta = kind === "cover" ? cover : back;
      meta.source = "import";
      meta.photoId = "";
      transforms[kind === "cover" ? coverKey() : backKey()] = defaultTransform();
      renderBook();
      save();
      toast(kind === "cover" ? "Portada importada" : "Contraportada importada");
    } catch (err) {
      console.error(err);
      toast("No se pudo importar la imagen");
    }
  }

  function renderCover() {
    const page = document.createElement("section");
    page.className = "page cover-page";
    page.dataset.kind = "cover";
    const src = resolvePageSrc("cover");
    applyThemeToPage(page, !!src);

    const label = document.createElement("div");
    label.className = "page-label no-print";
    label.textContent = `Portada · 1 / ${totalPageCount()}`;
    page.appendChild(label);

    const actions = document.createElement("div");
    actions.className = "cover-actions no-print";
    const themeBtn = document.createElement("button");
    themeBtn.type = "button";
    themeBtn.textContent = "Plantilla";
    themeBtn.addEventListener("click", openThemeGallery);
    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.textContent = "Importar foto";
    wireImportButton(importBtn, "cover");
    const albumBtn = document.createElement("button");
    albumBtn.type = "button";
    albumBtn.textContent = "Usar del álbum";
    albumBtn.addEventListener("click", () => {
      openPicker({ kind: "cover" }, "Portada desde el álbum", "Opcional: foto del viaje");
    });
    actions.appendChild(themeBtn);
    actions.appendChild(importBtn);
    actions.appendChild(albumBtn);
    page.appendChild(actions);

    const stage = document.createElement("div");
    stage.className = "cover-stage";
    stage.appendChild(
      makeImageSlotFromSrc(
        src,
        coverKey(),
        "Elegí una plantilla o una foto para la portada"
      )
    );
    page.appendChild(stage);

    const theme = getTheme(themeId);
    const motif = document.createElement("div");
    motif.className = "cover-motif";
    motif.setAttribute("aria-hidden", "true");
    motif.innerHTML = motifSvg(theme.motif, theme.ink, theme.accent);
    page.appendChild(motif);

    const overlay = document.createElement("div");
    overlay.className = "cover-overlay";

    const eyebrow = document.createElement("input");
    eyebrow.className = "cover-eyebrow";
    eyebrow.value = cover.eyebrow || "VIAJE";
    eyebrow.placeholder = "Etiqueta (VIAJE / 2026)";
    eyebrow.addEventListener("change", () => {
      cover.eyebrow = eyebrow.value;
      scheduleSave(true);
    });
    eyebrow.addEventListener("blur", () => scheduleSave(true));

    const title = document.createElement("input");
    title.className = "cover-title";
    title.value = cover.title || manifest.title;
    title.placeholder = "Título / ciudad";
    title.addEventListener("change", () => {
      cover.title = title.value;
      albumTitleEl.textContent = title.value || manifest.title;
      scheduleSave(true);
    });
    title.addEventListener("blur", () => scheduleSave(true));

    const subtitle = document.createElement("input");
    subtitle.className = "cover-subtitle";
    subtitle.value = cover.subtitle || "";
    subtitle.placeholder = "Subtítulo / fechas (opcional)";
    subtitle.addEventListener("change", () => {
      cover.subtitle = subtitle.value;
      scheduleSave(true);
    });
    subtitle.addEventListener("blur", () => scheduleSave(true));

    overlay.appendChild(eyebrow);
    overlay.appendChild(title);
    overlay.appendChild(subtitle);
    page.appendChild(overlay);
    return page;
  }

  function renderBack() {
    const page = document.createElement("section");
    page.className = "page back-page";
    page.dataset.kind = "back";
    const src = resolvePageSrc("back");
    applyThemeToPage(page, !!src);

    const label = document.createElement("div");
    label.className = "page-label no-print";
    label.textContent = `Contraportada · ${totalPageCount()} / ${totalPageCount()}`;
    page.appendChild(label);

    const actions = document.createElement("div");
    actions.className = "back-actions no-print";
    const themeBtn = document.createElement("button");
    themeBtn.type = "button";
    themeBtn.textContent = "Plantilla";
    themeBtn.addEventListener("click", openThemeGallery);
    const importBtn = document.createElement("button");
    importBtn.type = "button";
    importBtn.textContent = "Importar mapa / foto";
    wireImportButton(importBtn, "back");
    const albumBtn = document.createElement("button");
    albumBtn.type = "button";
    albumBtn.textContent = "Usar del álbum";
    albumBtn.addEventListener("click", () => {
      openPicker({ kind: "back" }, "Contraportada desde el álbum", "Opcional");
    });
    actions.appendChild(themeBtn);
    actions.appendChild(importBtn);
    actions.appendChild(albumBtn);
    page.appendChild(actions);

    const stage = document.createElement("div");
    stage.className = "back-stage";
    stage.appendChild(
      makeImageSlotFromSrc(
        src,
        backKey(),
        "Contraportada — mapa, collage o plantilla"
      )
    );
    page.appendChild(stage);

    const theme = getTheme(themeId);
    const motif = document.createElement("div");
    motif.className = "cover-motif";
    motif.setAttribute("aria-hidden", "true");
    motif.innerHTML = motifSvg(theme.motif, theme.ink, theme.accent);
    page.appendChild(motif);

    const overlay = document.createElement("div");
    overlay.className = "back-overlay";

    const title = document.createElement("input");
    title.className = "back-title";
    title.value = back.title || manifest.title;
    title.placeholder = "Ciudad";
    title.addEventListener("change", () => {
      back.title = title.value;
      scheduleSave(true);
    });
    title.addEventListener("blur", () => scheduleSave(true));

    const subtitle = document.createElement("input");
    subtitle.className = "back-subtitle";
    subtitle.value = back.subtitle || "";
    subtitle.placeholder = "Mapa / texto de cierre (opcional)";
    subtitle.addEventListener("change", () => {
      back.subtitle = subtitle.value;
      scheduleSave(true);
    });
    subtitle.addEventListener("blur", () => scheduleSave(true));

    overlay.appendChild(title);
    overlay.appendChild(subtitle);
    page.appendChild(overlay);
    return page;
  }

  function openThemeGallery() {
    const root = document.getElementById("themeGallery");
    const grid = document.getElementById("themeGrid");
    if (!root || !grid) return;
    grid.innerHTML = "";
    const themes = window.TRAVEL_THEMES || [];
    const groups = [
      { id: "scrapbook", label: "Scrapbooks de viaje" },
      { id: "classic", label: "Papira y PicBee" },
    ];
    groups.forEach((group) => {
      const items = themes.filter((theme) => (theme.group || "classic") === group.id);
      if (!items.length) return;
      const heading = document.createElement("h3");
      heading.className = "theme-group";
      heading.textContent = group.label;
      grid.appendChild(heading);
      items.forEach((theme) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "theme-card" + (theme.id === themeId ? " active" : "");
        btn.style.setProperty("--theme-bg", theme.bg);
        btn.style.setProperty("--theme-ink", theme.ink);
        btn.style.setProperty("--theme-accent", theme.accent);
        const frameClass = theme.frame === "scrap" ? " frame-scrap" : "";
        btn.innerHTML = `
          <div class="theme-card-preview type-${theme.type}">
            <div class="theme-card-motif${frameClass}">${motifSvg(theme.motif, theme.ink, theme.accent)}</div>
            <span class="theme-card-eyebrow">VIAJE</span>
            <strong>París</strong>
            <em>2026</em>
          </div>
          <div class="theme-card-meta">
            <strong>${theme.name}</strong>
            <span>${theme.hint}</span>
            <small>${theme.source}</small>
          </div>`;
        btn.addEventListener("click", () => {
          themeId = theme.id;
          closeThemeGallery();
          renderBook();
          save(true);
          toast(`Plantilla: ${theme.name}`);
        });
        grid.appendChild(btn);
      });
    });
    root.hidden = false;
  }

  function closeThemeGallery() {
    const root = document.getElementById("themeGallery");
    if (root) root.hidden = true;
  }

  function bindContentSlot(slot, pageIndex, slotIndex) {
    const changeBtn = document.createElement("button");
    changeBtn.type = "button";
    changeBtn.className = "btn-change";
    changeBtn.textContent = "Cambiar";
    changeBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openPicker(
        { kind: "content", pageIndex, slotIndex },
        "Cambiar foto",
        "Si ya está en el álbum, se intercambia"
      );
    });
    slot.appendChild(changeBtn);

    const badge = document.createElement("div");
    badge.className = "badge";
    badge.textContent = "arrastrar · zoom";
    slot.appendChild(badge);

    slot.addEventListener("click", () => {
      if (!swapMode) return;
      if (!swapFrom) {
        swapFrom = { pageIndex, slotIndex };
        slot.classList.add("swap-selected");
        toast("Ahora elegí la otra foto");
        return;
      }
      try {
        swapSlots(swapFrom, { pageIndex, slotIndex });
      } catch (err) {
        console.error(err);
        setSwapMode(false);
      }
    });
  }

  function renderContentPage(page, pageIndex) {
    const pageEl = document.createElement("section");
    pageEl.className = "page";
    pageEl.dataset.page = String(pageIndex);

    const label = document.createElement("div");
    label.className = "page-label no-print";
    label.textContent = `${pageIndex + 2} / ${totalPageCount()}`;
    pageEl.appendChild(label);

    const actions = document.createElement("div");
    actions.className = "page-actions no-print";
    const addBtn = document.createElement("button");
    addBtn.type = "button";
    addBtn.textContent = "+ Página";
    addBtn.title = "Agregar página después de esta";
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openComposer(pageIndex + 1);
    });
    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "danger";
    delBtn.textContent = "Borrar";
    delBtn.title = "Borrar esta página";
    delBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      deleteContentPage(pageIndex);
    });
    actions.appendChild(addBtn);
    actions.appendChild(delBtn);
    pageEl.appendChild(actions);

    const layout = document.createElement("div");
    layout.className = `layout ${page.type}`;

    page.photos.forEach((pid, slotIndex) => {
      const slot = makeImageSlot(pid, slotKey(pageIndex, slotIndex));
      bindContentSlot(slot, pageIndex, slotIndex);
      layout.appendChild(slot);
    });

    pageEl.appendChild(layout);
    return pageEl;
  }

  function renderBook() {
    bookEl.innerHTML = "";
    const frag = document.createDocumentFragment();
    frag.appendChild(renderCover());
    pages.forEach((page, i) => frag.appendChild(renderContentPage(page, i)));
    frag.appendChild(renderBack());
    bookEl.appendChild(frag);
    // Cached images often fire "complete" before slots are in the DOM;
    // refit once layout has real sizes so slots aren't left black.
    requestAnimationFrame(() => {
      refitAllSlots();
      requestAnimationFrame(refitAllSlots);
    });
  }

  function renderSidebar(activeId) {
    albumListEl.innerHTML = "";
    catalog.albums.forEach((album) => {
      const row = document.createElement("div");
      row.className = "album-row" + (album.id === activeId ? " active" : "");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "album-item";
      if (album.coverFile) {
        const img = document.createElement("img");
        img.className = "album-thumb";
        img.alt = "";
        img.src = album.coverFile;
        btn.appendChild(img);
      }
      const copy = document.createElement("span");
      copy.className = "album-copy";
      const title = document.createElement("strong");
      title.textContent = album.title;
      const meta = document.createElement("span");
      const photosLabel = album.photoCount === 1 ? "foto" : "fotos";
      meta.textContent = `${album.pageCount} págs · ${album.photoCount} ${photosLabel}`;
      copy.appendChild(title);
      copy.appendChild(meta);
      btn.appendChild(copy);
      btn.addEventListener("click", () => loadAlbum(album.id));
      row.appendChild(btn);
      if (album.custom) {
        const del = document.createElement("button");
        del.type = "button";
        del.className = "album-delete";
        del.title = "Quitar álbum";
        del.setAttribute("aria-label", `Quitar ${album.title}`);
        del.textContent = "×";
        del.addEventListener("click", () => deleteCustomAlbum(album.id));
        row.appendChild(del);
      }
      albumListEl.appendChild(row);
    });
  }

  async function loadAlbum(albumId) {
    const info = catalog.albums.find((a) => a.id === albumId);
    if (!info) return;

    // persist current album texts before switching
    if (currentAlbumId) {
      try {
        save(true);
      } catch (_) {}
    }

    bookEl.innerHTML = `<div class="loading">Cargando ${info.title}…</div>`;
    setSwapMode(false);
    closePicker();
    closeComposer();
    revokeAllExtraUrls();
    extraPhotoIds = [];

    if (info.custom) {
      manifest = await materializeCustomAlbum(albumId);
    } else {
      const res = await fetch(`${info.manifest}?v=23`);
      manifest = await res.json();
    }
    currentAlbumId = albumId;

    let savedExtra = [];
    try {
      const raw = localStorage.getItem(storageKey(albumId));
      if (raw) savedExtra = JSON.parse(raw).extraPhotos || [];
    } catch (_) {}
    await restoreExtraPhotos(albumId, savedExtra);

    pages = clone(manifest.pages);
    themeId = manifest.themeId || "palm-trees";
    cover = endStateFromManifest("cover");
    back = endStateFromManifest("back");
    loadSaved(albumId);
    await restoreImports(albumId);

    albumTitleEl.textContent = cover.title || manifest.title;
    renderSidebar(albumId);
    renderBook();
    window.scrollTo(0, 0);
  }

  function resetPage() {
    const focus = focusedSurface();
    if (focus.kind === "back") {
      transforms[backKey()] = defaultTransform();
      refreshSpecialSlot("back");
      save(true);
      toast("Contraportada centrada");
      return;
    }
    if (focus.kind !== "content") {
      transforms[coverKey()] = defaultTransform();
      refreshSpecialSlot("cover");
      save(true);
      toast("Portada centrada");
      return;
    }
    pages[focus.index].photos.forEach((_, slotIndex) => {
      transforms[slotKey(focus.index, slotIndex)] = defaultTransform();
      refreshContentSlot(focus.index, slotIndex);
    });
    save(true);
    toast("Página centrada");
  }

  async function resetAll() {
    if (!confirm(`¿Restaurar “${manifest.title}”? Se descartan portada, páginas y fotos que hayas cambiado.`)) return;
    localStorage.removeItem(storageKey(currentAlbumId));
    await clearExtraPhotos(currentAlbumId);
    // Reload base manifest so imported extras disappear from pool
    const info = catalog.albums.find((a) => a.id === currentAlbumId);
    if (info?.custom) {
      manifest = await materializeCustomAlbum(currentAlbumId);
    } else if (info) {
      const res = await fetch(`${info.manifest}?v=23`);
      manifest = await res.json();
    }
    pages = clone(manifest.pages);
    themeId = manifest.themeId || "palm-trees";
    cover = endStateFromManifest("cover");
    back = endStateFromManifest("back");
    transforms = {};
    revokeCustomUrl("cover");
    revokeCustomUrl("back");
    await deleteImportBlob(currentAlbumId, "cover").catch(() => {});
    await deleteImportBlob(currentAlbumId, "back").catch(() => {});
    setSwapMode(false);
    renderBook();
    toast("Álbum restaurado");
  }

  async function handlePoolImport(fileList) {
    const files = [...(fileList || [])].filter((f) => f && f.type.startsWith("image/"));
    if (!files.length || !currentAlbumId) return;
    let added = 0;
    for (const file of files) {
      const id = `x${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      try {
        await saveImportBlob(currentAlbumId, `extra:${id}`, file);
        const url = URL.createObjectURL(file);
        extraUrls[id] = url;
        extraPhotoIds.push(id);
        manifest.photos.push({
          id,
          file: url,
          w: 0,
          h: 0,
          extra: true,
          name: file.name || id,
        });
        added += 1;
      } catch (err) {
        console.error(err);
      }
    }
    save(true);
    toast(added === 1 ? "1 foto agregada" : `${added} fotos agregadas`);
    openComposer(insertAnchor());
  }

  function refreshSpecialSlot(kind) {
    const sel = kind === "cover" ? ".cover-stage .slot" : ".back-stage .slot";
    const key = kind === "cover" ? coverKey() : backKey();
    const slot = document.querySelector(sel);
    if (!slot) return;
    const src = resolvePageSrc(kind);
    const img = slot.querySelector("img");
    const ph = slot.querySelector(".slot-placeholder");
    if (!src) {
      if (img) img.style.display = "none";
      if (!ph) {
        const placeholder = document.createElement("div");
        placeholder.className = "slot-placeholder";
        placeholder.textContent =
          kind === "cover"
            ? "Página de portada — importá una foto"
            : "Página de contraportada — importá un mapa u otra foto";
        slot.appendChild(placeholder);
      }
      return;
    }
    if (ph) ph.remove();
    if (!img) return;
    img.style.display = "";
    if (!transforms[key]) transforms[key] = defaultTransform();
    slot.dataset.fit = "cover";
    const apply = () => applySlotFit(slot, key);
    img.onload = apply;
    if (img.getAttribute("src") !== src) img.src = src;
    else if (img.complete) apply();
  }

  function onResize() {
    refitAllSlots();
  }

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith("image/")) return true;
    return /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || "");
  }

  function measureImage(file) {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      const done = (w, h) => {
        URL.revokeObjectURL(url);
        resolve({ w, h });
      };
      img.onload = () => done(img.naturalWidth || 0, img.naturalHeight || 0);
      img.onerror = () => done(0, 0);
      img.src = url;
    });
  }

  function albumIdFromTitle(title) {
    const base =
      title
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "album";
    let id = base;
    let n = 2;
    const taken = new Set((catalog?.albums || []).map((album) => album.id));
    while (taken.has(id)) id = `${base}-${n++}`;
    return id;
  }

  async function putCustomAlbum(record) {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("albums", "readwrite");
      tx.objectStore("albums").put(record, record.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getCustomAlbum(albumId) {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("albums", "readonly");
      const req = tx.objectStore("albums").get(albumId);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function listCustomAlbums() {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("albums", "readonly");
      const req = tx.objectStore("albums").getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteCustomRecord(albumId) {
    const db = await openImportDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("albums", "readwrite");
      tx.objectStore("albums").delete(albumId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function materializeCustomAlbum(albumId) {
    const record = await getCustomAlbum(albumId);
    if (!record) throw new Error("No encontré ese álbum");
    const photos = [];
    for (const meta of record.photos || []) {
      const blob = await loadImportBlob(albumId, `extra:${meta.id}`);
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      extraUrls[meta.id] = url;
      photos.push({
        id: meta.id,
        file: url,
        w: meta.w || 0,
        h: meta.h || 0,
        name: meta.name || meta.id,
      });
    }
    return {
      id: record.id,
      title: record.title,
      themeId: record.themeId || "postcard",
      photos,
      cover: record.cover,
      back: record.back,
      pages: record.pages || [],
    };
  }

  async function mergeCustomAlbums() {
    let records = [];
    try {
      records = await listCustomAlbums();
    } catch (err) {
      console.warn("custom albums", err);
      return;
    }
    for (const record of records) {
      if (catalog.albums.some((album) => album.id === record.id)) continue;
      let coverFile = "";
      const coverId = record.cover?.photoId;
      if (coverId) {
        try {
          const blob = await loadImportBlob(record.id, `extra:${coverId}`);
          if (blob) coverFile = URL.createObjectURL(blob);
        } catch (_) {}
      }
      catalog.albums.push({
        id: record.id,
        title: record.title,
        custom: true,
        photoCount: (record.photos || []).length,
        pageCount: (record.pages || []).length + 2,
        coverFile,
      });
    }
  }

  function openNewAlbum() {
    const root = document.getElementById("newAlbum");
    const title = document.getElementById("newAlbumTitle");
    const files = document.getElementById("newAlbumFiles");
    const label = document.getElementById("newAlbumFileLabel");
    if (files) files.value = "";
    if (label) label.textContent = "Elegir fotos del viaje";
    if (root) root.hidden = false;
    title?.focus();
  }

  function closeNewAlbum() {
    const root = document.getElementById("newAlbum");
    if (root) root.hidden = true;
  }

  async function createAlbum(title, fileList) {
    const name = title.trim();
    if (!name) return;
    const id = albumIdFromTitle(name);
    const files = [...(fileList || [])].filter(isImageFile).slice(0, 120);
    const photos = [];
    for (let i = 0; i < files.length; i += 1) {
      const file = files[i];
      const pid = `n${String(i).padStart(3, "0")}`;
      const { w, h } = await measureImage(file);
      await saveImportBlob(id, `extra:${pid}`, file);
      photos.push({ id: pid, name: file.name || pid, w, h });
    }
    const pageIds = photos.slice(0, 80).map((photo) => photo.id);
    const madePages = pageIds.length ? buildClassicPages(pageIds) : [];
    const coverPhoto = photos.find((photo) => photo.w >= photo.h && photo.w > 0) || photos[0];
    const record = {
      id,
      title: name,
      themeId: "postcard",
      photos,
      pages: madePages,
      cover: {
        title: name,
        subtitle: "",
        eyebrow: "VIAJE",
        source: coverPhoto ? "album" : "none",
        photoId: coverPhoto?.id || "",
      },
      back: { title: name, subtitle: "", source: "none", photoId: "" },
    };
    await putCustomAlbum(record);
    let coverFile = "";
    if (coverPhoto) {
      const blob = await loadImportBlob(id, `extra:${coverPhoto.id}`);
      if (blob) coverFile = URL.createObjectURL(blob);
    }
    catalog.albums.push({
      id,
      title: name,
      custom: true,
      photoCount: photos.length,
      pageCount: madePages.length + 2,
      coverFile,
    });
    closeNewAlbum();
    await loadAlbum(id);
    toast(photos.length ? `Álbum “${name}” creado` : `Álbum “${name}” creado, sin fotos todavía`);
  }

  async function deleteCustomAlbum(albumId) {
    const album = catalog.albums.find((item) => item.id === albumId);
    if (!album?.custom) return;
    if (!confirm(`¿Quitar “${album.title}”? Se borran sus fotos de este navegador.`)) return;
    const record = await getCustomAlbum(albumId);
    const ids = new Set((record?.photos || []).map((photo) => photo.id));
    try {
      const raw = localStorage.getItem(storageKey(albumId));
      const extra = raw ? JSON.parse(raw).extraPhotos || [] : [];
      extra.forEach((photo) => ids.add(photo.id));
    } catch (_) {}
    localStorage.removeItem(storageKey(albumId));
    await Promise.all(
      [...ids].map((photoId) => deleteImportBlob(albumId, `extra:${photoId}`).catch(() => {}))
    );
    await deleteImportBlob(albumId, "cover").catch(() => {});
    await deleteImportBlob(albumId, "back").catch(() => {});
    await deleteCustomRecord(albumId);
    catalog.albums = catalog.albums.filter((item) => item.id !== albumId);
    if (currentAlbumId === albumId) {
      currentAlbumId = "";
      revokeAllExtraUrls();
      extraPhotoIds = [];
      if (catalog.albums[0]) {
        await loadAlbum(catalog.albums[0].id);
      } else {
        manifest = null;
        bookEl.innerHTML = `<div class="loading">No hay álbumes. Creá uno con + Álbum.</div>`;
        albumTitleEl.textContent = "Álbum";
        renderSidebar("");
      }
    } else {
      renderSidebar(currentAlbumId);
    }
    toast("Álbum quitado");
  }

  async function init() {
    const res = await fetch("albums.json?v=23");
    catalog = await res.json();
    if (!Array.isArray(catalog.albums)) catalog = { albums: [] };
    await mergeCustomAlbums();

    document.getElementById("btnSave")?.addEventListener("click", () => save(false));
    document.getElementById("btnPrint")?.addEventListener("click", () => {
      save(false);
      setTimeout(() => window.print(), 150);
    });
    window.addEventListener("beforeunload", () => {
      save(true);
    });
    document.getElementById("btnResetPage")?.addEventListener("click", resetPage);
    document.getElementById("btnResetAll")?.addEventListener("click", resetAll);
    document.getElementById("btnAddPage")?.addEventListener("click", () => {
      openComposer(insertAnchor());
    });
    document.getElementById("btnTheme")?.addEventListener("click", openThemeGallery);
    document.getElementById("btnCloseTheme")?.addEventListener("click", closeThemeGallery);
    document.getElementById("themeGallery")?.addEventListener("click", (e) => {
      if (e.target?.id === "themeGallery") closeThemeGallery();
    });
    document.getElementById("btnDeletePage")?.addEventListener("click", deleteVisiblePage);
    document.getElementById("btnAddPhotos")?.addEventListener("click", () => {
      const input = document.getElementById("filePoolImport");
      if (input) {
        input.value = "";
        input.click();
      }
    });
    document.getElementById("btnConfirmMulti")?.addEventListener("click", confirmMultiPick);
    document.getElementById("btnCloseComposer")?.addEventListener("click", closeComposer);
    document.getElementById("composer")?.addEventListener("click", (e) => {
      if (e.target?.id === "composer") closeComposer();
    });
    btnSwapMode?.addEventListener("click", () => setSwapMode(!swapMode));
    document.getElementById("btnCancelSwap")?.addEventListener("click", () => setSwapMode(false));
    document.getElementById("btnClosePicker")?.addEventListener("click", closePicker);
    pickerEl?.addEventListener("click", (e) => {
      if (e.target === pickerEl) closePicker();
    });
    document.getElementById("fileImport")?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (file) handleImportedFile(file);
    });
    document.getElementById("filePoolImport")?.addEventListener("change", (e) => {
      handlePoolImport(e.target.files);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePicker();
        closeComposer();
        closeThemeGallery();
        closeNewAlbum();
        setSwapMode(false);
      }
    });
    document.getElementById("btnNewAlbum")?.addEventListener("click", openNewAlbum);
    document.getElementById("btnCloseNewAlbum")?.addEventListener("click", closeNewAlbum);
    document.getElementById("newAlbum")?.addEventListener("click", (e) => {
      if (e.target?.id === "newAlbum") closeNewAlbum();
    });
    document.getElementById("newAlbumFiles")?.addEventListener("change", (e) => {
      const label = document.getElementById("newAlbumFileLabel");
      const count = e.target.files?.length || 0;
      if (!label) return;
      label.textContent = count
        ? `${count} ${count === 1 ? "foto lista" : "fotos listas"}`
        : "Elegir fotos del viaje";
    });
    document.getElementById("newAlbumForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const submit = document.getElementById("btnCreateAlbum");
      const title = document.getElementById("newAlbumTitle")?.value || "";
      const files = document.getElementById("newAlbumFiles")?.files;
      if (submit) submit.disabled = true;
      try {
        await createAlbum(title, files);
        const input = document.getElementById("newAlbumTitle");
        if (input) input.value = "";
      } catch (err) {
        console.error(err);
        toast("No se pudo crear el álbum");
      } finally {
        if (submit) submit.disabled = false;
      }
    });
    window.addEventListener("resize", onResize);

    if (!catalog.albums.length) {
      bookEl.innerHTML = `<div class="loading">No hay álbumes. Creá uno con + Álbum.</div>`;
      renderSidebar("");
      return;
    }

    const startId =
      catalog.albums.find((a) => a.id === "punta-cana")?.id || catalog.albums[0].id;
    await loadAlbum(startId);
  }

  init().catch((err) => {
    console.error(err);
    bookEl.innerHTML = `<div class="loading">Error cargando álbumes.<br><code>${String(err)}</code></div>`;
  });
})();
