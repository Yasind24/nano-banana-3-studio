// Nano Banana 3 — Live Capabilities Studio (100% Client-Side BYOK)
// Calls https://generativelanguage.googleapis.com/v1beta/interactions directly from the browser.

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta";
const MODEL = "gemini-nano-banana-3";
const STORAGE_KEY = "nb3_studio_gemini_api_key";

const state = {
  gallery: [],
  alpha: {
    interactionId: null,
    dataUrl: null,
    dragX: 0,
    dragY: 0,
  },
  layers: {
    sourceDataUrl: null,
    items: [],
    rotX: 16,
    rotY: -22,
    spacing: 55,
    mode: "orbit",
  },
  mask: {
    baseDataUrl: null,
    resultDataUrl: null,
    tool: "brush",
    brushSize: 44,
    drawing: false,
    hasStrokes: false,
  },
  svg: {
    svgText: null,
    previewDataUrl: null,
    view: "svg",
  },
  perception: {
    sourceDataUrl: null,
    mapDataUrl: null,
    mode: "normals",
    view: "wipe",
    origPixels: null,
    mapPixels: null,
    fxWidth: 0,
    fxHeight: 0,
    mouseX: 0.5,
    mouseY: 0.5,
  },
  upscale: {
    sourceDataUrl: null,
    resultDataUrl: null,
    origImg: null,
    upImg: null,
  },
};

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => (el.hidden = true), 3600);
}

// ============ BYOK API KEY MANAGEMENT ============
function getApiKey() {
  return (sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY) || "").trim();
}

function saveApiKey(key, persist) {
  const clean = key.trim();
  sessionStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(STORAGE_KEY);
  if (!clean) {
    updateKeyUi();
    return;
  }
  if (persist) {
    localStorage.setItem(STORAGE_KEY, clean);
  } else {
    sessionStorage.setItem(STORAGE_KEY, clean);
  }
  updateKeyUi();
}

function updateKeyUi() {
  const key = getApiKey();
  const dot = $("keyStatusDot");
  const label = $("keyStatusLabel");
  const btn = $("openKeyModalBtn");
  if (key) {
    dot.classList.add("connected");
    btn.classList.add("connected");
    const tail = key.length >= 4 ? `…${key.slice(-4)}` : "";
    label.textContent = `Key ${tail}`;
  } else {
    dot.classList.remove("connected");
    btn.classList.remove("connected");
    label.textContent = "Set API Key";
  }
}

function openKeyModal() {
  const key = getApiKey();
  $("apiKeyInput").value = key;
  $("rememberKeyCheckbox").checked = Boolean(localStorage.getItem(STORAGE_KEY));
  $("keyTestStatus").textContent = "";
  $("keyTestStatus").className = "modal-status";
  $("keyModalBackdrop").hidden = false;
  setTimeout(() => $("apiKeyInput").focus(), 40);
}

function closeKeyModal() {
  $("keyModalBackdrop").hidden = true;
}

function requireApiKey() {
  const key = getApiKey();
  if (!key) {
    openKeyModal();
    showToast("Paste your paid-tier Gemini API key to run live Nano Banana 3 calls.");
    return null;
  }
  return key;
}

$("openKeyModalBtn").addEventListener("click", openKeyModal);
$("closeKeyModalBtn").addEventListener("click", closeKeyModal);
$("keyModalBackdrop").addEventListener("click", (e) => {
  if (e.target === $("keyModalBackdrop")) closeKeyModal();
});

$("saveKeyBtn").addEventListener("click", () => {
  const val = $("apiKeyInput").value.trim();
  if (!val) return showToast("Please paste your Gemini API key.");
  saveApiKey(val, $("rememberKeyCheckbox").checked);
  closeKeyModal();
  showToast("API key saved in browser. Ready to generate!");
});

$("clearKeyBtn").addEventListener("click", () => {
  $("apiKeyInput").value = "";
  saveApiKey("", false);
  $("keyTestStatus").textContent = "Key cleared from browser storage.";
  $("keyTestStatus").className = "modal-status";
});

$("testKeyBtn").addEventListener("click", async () => {
  const key = $("apiKeyInput").value.trim();
  const status = $("keyTestStatus");
  if (!key) {
    status.textContent = "Paste a key first.";
    status.className = "modal-status err";
    return;
  }
  status.textContent = "Testing connection to Gemini API (v1beta)...";
  status.className = "modal-status";
  try {
    const resp = await fetch(`${GEMINI_BASE}/models/${MODEL}`, {
      headers: { "x-goog-api-key": key },
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.error?.message || `HTTP ${resp.status}`);
    }
    status.textContent = `✓ Key valid! Connected to ${data.displayName || MODEL}.`;
    status.className = "modal-status ok";
  } catch (err) {
    status.textContent = `✕ ${err.message}`;
    status.className = "modal-status err";
  }
});

// ============ DIRECT GEMINI INTERACTIONS API (CLIENT-SIDE) ============
function stripDataUrl(str) {
  if (!str) return { data: "", mime_type: "image/png" };
  const match = str.match(/^data:([^;]+);base64,(.+)$/);
  if (match) return { mime_type: match[1], data: match[2] };
  return { mime_type: "image/png", data: str };
}

function base64ToUtf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder("utf-8").decode(bytes);
}

function extractInteractionParts(interaction) {
  const images = [];
  const texts = [];
  const thoughts = [];
  let svgText = null;

  for (const step of interaction.steps ?? []) {
    if (step.type === "thought") {
      if (typeof step.summary === "string" && step.summary.trim()) {
        thoughts.push(step.summary.trim());
      } else if (Array.isArray(step.summary)) {
        for (const s of step.summary) {
          if (s?.text) thoughts.push(s.text);
        }
      }
      continue;
    }
    if (step.type !== "model_output") continue;
    for (const item of step.content ?? []) {
      if (item.type === "text" && item.text) {
        texts.push(item.text);
      } else if (item.type === "image" && item.data) {
        const mime = String(item.mime_type || "image/png");
        if (mime.includes("svg")) {
          svgText = base64ToUtf8(item.data);
        } else {
          images.push({ mime_type: mime, data: item.data });
        }
      }
    }
  }

  return {
    id: interaction.id,
    status: interaction.status,
    usage: interaction.usage || null,
    texts,
    thoughts,
    images,
    svg: svgText,
  };
}

// On stacked (tablet/phone) layouts the stage sits below the controls: bring it into view
// so the loader and result are visible without hunting for them.
const stackedLayout = window.matchMedia("(max-width: 960px)");
function revealActiveStage() {
  if (!stackedLayout.matches) return;
  const stage = document.querySelector(".panel.active .stage");
  if (!stage) return;
  const rect = stage.getBoundingClientRect();
  if (rect.top > window.innerHeight * 0.5 || rect.bottom < 120) {
    stage.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

async function callNanoBanana(payload, previewOverride = null) {
  const apiKey = requireApiKey();
  if (!apiKey) throw new Error("API key required.");
  revealActiveStage();

  const t0 = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);

  try {
    const resp = await fetch(`${GEMINI_BASE}/interactions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const data = await resp.json();
    if (!resp.ok) {
      const msg = data.error?.message || `HTTP ${resp.status}`;
      throw new Error(msg);
    }
    const parsed = extractInteractionParts(data);
    return {
      ...parsed,
      elapsed_ms: Math.round(performance.now() - t0),
      request_preview: previewOverride || payload,
    };
  } finally {
    clearTimeout(timer);
  }
}

// ============ MEDIA & GALLERY HELPERS ============
function toDataUrl(imgObj) {
  return `data:${imgObj.mime_type || "image/png"};base64,${imgObj.data}`;
}

function downloadDataUrl(dataUrl, filename) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

function downloadText(text, filename, mime = "image/svg+xml") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function firstImageOrThrow(res, what = "image") {
  if (!res.images?.length) throw new Error(`No ${what} returned.`);
  return res.images[0];
}

// Model-generated SVG is untrusted: strip anything that can run script before it touches the DOM
// (the API key lives in this origin's storage).
const SVG_BLOCKED_TAGS = new Set(["script", "foreignobject", "iframe", "object", "embed", "handler", "listener", "animate", "set", "animatemotion", "animatetransform"]);
const SVG_URL_ATTRS = new Set(["href", "xlink:href", "src", "action", "formaction"]);

function sanitizeSvg(svgText) {
  const doc = new DOMParser().parseFromString(svgText, "image/svg+xml");
  const root = doc.documentElement;
  if (!root || root.nodeName.toLowerCase() !== "svg" || doc.getElementsByTagName("parsererror").length) {
    return null;
  }
  const walk = (el) => {
    for (const child of Array.from(el.children)) {
      if (SVG_BLOCKED_TAGS.has(child.localName.toLowerCase())) {
        child.remove();
        continue;
      }
      walk(child);
    }
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
      const isHandler = name.startsWith("on");
      const isScriptUrl = /javascript:|vbscript:/.test(value);
      const isExternalUrl = SVG_URL_ATTRS.has(name) && !value.startsWith("#") && !value.startsWith("data:image/");
      if (isHandler || isScriptUrl || isExternalUrl) el.removeAttribute(attr.name);
    }
  };
  walk(root);
  return document.importNode(root, true);
}

// Aspect ratios the model accepts; pick the one closest to the source image.
const ASPECT_RATIOS = ["1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9"];

function nearestAspectRatio(width, height) {
  const target = Math.log(width / height);
  let best = "1:1";
  let bestDiff = Infinity;
  for (const r of ASPECT_RATIOS) {
    const [a, b] = r.split(":").map(Number);
    const diff = Math.abs(Math.log(a / b) - target);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = r;
    }
  }
  return best;
}

async function aspectRatioOf(dataUrl) {
  const img = await loadImage(dataUrl);
  return nearestAspectRatio(img.naturalWidth, img.naturalHeight);
}

function setSelectValue(select, value) {
  if (!Array.from(select.options).some((o) => o.value === value)) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = `${value} (source)`;
    select.appendChild(opt);
  }
  select.value = value;
}

// ============ PERSISTENT GALLERY (IndexedDB, this browser only) ============
// Like the API key, gallery images never leave the visitor's device: they're kept in
// this origin's IndexedDB so they survive reloads, and can be deleted from the drawer.
const GALLERY_LIMIT = 40;

const galleryDb = (() => {
  const DB_NAME = "nb3_studio";
  const STORE = "gallery";
  let dbPromise = null;

  function open() {
    if (!("indexedDB" in window)) return Promise.reject(new Error("IndexedDB unavailable"));
    dbPromise ??= new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function run(mode, fn) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const result = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(result?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }

  return {
    getAll: () => run("readonly", (s) => s.getAll()),
    put: (record) => run("readwrite", (s) => s.put(record)),
    remove: (id) => run("readwrite", (s) => s.delete(id)),
    clear: () => run("readwrite", (s) => s.clear()),
  };
})();

async function dataUrlToBlob(dataUrl) {
  return (await fetch(dataUrl)).blob();
}

function blobToDataUrl(blob) {
  return readFileAsDataUrl(blob);
}

function newGalleryId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function addToGallery(dataUrl, label) {
  const item = { id: newGalleryId(), dataUrl, label, createdAt: Date.now() };
  state.gallery.unshift(item);
  const evicted = state.gallery.splice(GALLERY_LIMIT);
  renderGallery();

  dataUrlToBlob(dataUrl)
    .then((blob) => galleryDb.put({ id: item.id, label, createdAt: item.createdAt, blob }))
    .then(() => Promise.all(evicted.map((e) => galleryDb.remove(e.id))))
    .catch((err) => {
      console.warn("Gallery not saved:", err);
      if (err?.name === "QuotaExceededError") {
        showToast("Browser storage is full — this image is only kept until you reload. Delete some gallery items to free space.");
      }
    });
}

async function deleteGalleryItem(id) {
  state.gallery = state.gallery.filter((g) => g.id !== id);
  renderGallery();
  await galleryDb.remove(id).catch(() => {});
}

async function clearGallery() {
  if (!state.gallery.length) return;
  if (!confirm(`Delete all ${state.gallery.length} images saved in this browser? This can't be undone.`)) return;
  state.gallery = [];
  renderGallery();
  await galleryDb.clear().catch(() => {});
  showToast("Gallery cleared from this browser.");
}

async function loadSavedGallery() {
  try {
    const records = await galleryDb.getAll();
    records.sort((a, b) => b.createdAt - a.createdAt);
    const keep = records.slice(0, GALLERY_LIMIT);
    const items = await Promise.all(
      keep.map(async (r) => ({ id: r.id, label: r.label, createdAt: r.createdAt, dataUrl: await blobToDataUrl(r.blob) }))
    );
    // Anything generated while we were loading stays on top.
    const known = new Set(state.gallery.map((g) => g.id));
    state.gallery = [...state.gallery, ...items.filter((i) => !known.has(i.id))].slice(0, GALLERY_LIMIT);
    renderGallery();
    await Promise.all(records.slice(GALLERY_LIMIT).map((r) => galleryDb.remove(r.id)));
  } catch (err) {
    console.warn("Saved gallery unavailable:", err);
  }
}

function renderGallery() {
  $("trayCount").textContent = String(state.gallery.length);
  $("clearGalleryBtn").disabled = state.gallery.length === 0;
  const grid = $("trayGrid");
  grid.innerHTML = "";
  if (state.gallery.length === 0) {
    grid.innerHTML = '<div class="muted-note">Generate any image to see it here. Images are saved only in this browser.</div>';
    return;
  }
  for (const item of state.gallery) {
    const card = document.createElement("div");
    card.className = "tray-card";
    card.innerHTML = `
      <img src="${item.dataUrl}" alt="" />
      <div class="tray-card-meta">
        <div class="tray-card-title">${escapeHtml(item.label)}</div>
        <div class="tray-card-tools">
          <button data-act="dl" title="Download PNG" aria-label="Download">↓</button>
          <button data-act="del" title="Delete from this browser" aria-label="Delete">✕</button>
        </div>
      </div>
      <div class="tray-card-actions">
        <button data-target="layers">→ 3D Layers</button>
        <button data-target="mask">→ Mask</button>
        <button data-target="perception">→ 3D Percep.</button>
        <button data-target="upscale">→ Upscale</button>
      </div>
    `;
    card.querySelectorAll("[data-target]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sendImageToTab(item.dataUrl, btn.dataset.target);
        $("trayDrawer").hidden = true;
      });
    });
    card.querySelector('[data-act="dl"]').addEventListener("click", () => {
      const ext = (item.dataUrl.match(/^data:image\/(\w+)/)?.[1] || "png").replace("jpeg", "jpg");
      downloadDataUrl(item.dataUrl, `nano-banana-3-${item.id.slice(0, 8)}.${ext}`);
    });
    card.querySelector('[data-act="del"]').addEventListener("click", () => deleteGalleryItem(item.id));
    grid.appendChild(card);
  }
}

function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.tab === tabName));
  document.querySelectorAll(".panel").forEach((p) => p.classList.toggle("active", p.id === `panel-${tabName}`));
  const activeTab = document.querySelector(`.tab[data-tab="${tabName}"]`);
  activeTab?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  if (stackedLayout.matches && window.scrollY > 0) window.scrollTo({ top: 0, behavior: "smooth" });
}

function sendImageToTab(dataUrl, targetTab) {
  switchTab(targetTab);
  if (targetTab === "layers") setLayersSource(dataUrl);
  else if (targetTab === "mask") loadMaskBaseImage(dataUrl);
  else if (targetTab === "perception") setPerceptionSource(dataUrl);
  else if (targetTab === "upscale") setUpscaleSource(dataUrl);
  showToast(`Loaded image into ${targetTab.toUpperCase()} lab`);
}

// ============ TOP NAVIGATION & TRAY ============
$("mainTabs").addEventListener("click", (e) => {
  const btn = e.target.closest(".tab");
  if (btn) switchTab(btn.dataset.tab);
});

$("toggleTrayBtn").addEventListener("click", () => {
  $("trayDrawer").hidden = !$("trayDrawer").hidden;
});
$("closeTrayBtn").addEventListener("click", () => {
  $("trayDrawer").hidden = true;
});
$("clearGalleryBtn").addEventListener("click", clearGallery);

// ============ TAB 1: ALPHA STUDIO ============
$("alphaPresets").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) $("alphaPrompt").value = chip.dataset.prompt;
});

$("backdropSwitcher").addEventListener("click", (e) => {
  const pill = e.target.closest(".pill");
  if (!pill) return;
  const mode = pill.dataset.backdrop;
  $("backdropSwitcher").querySelectorAll(".pill").forEach((p) => p.classList.toggle("active", p === pill));
  $("alphaViewport").className = `canvas-viewport backdrop-${mode}`;
  $("alphaMockHero").hidden = mode !== "hero";
});

(() => {
  const img = $("alphaResultImg");
  const viewport = $("alphaViewport");
  let dragging = false, sx = 0, sy = 0, ox = 0, oy = 0, bounds = null;

  // Without this the browser starts its own image drag-and-drop a few pixels in,
  // which fires pointercancel and freezes the custom drag.
  img.draggable = false;
  img.addEventListener("dragstart", (e) => e.preventDefault());

  img.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragging = true;
    sx = e.clientX;
    sy = e.clientY;
    ox = state.alpha.dragX;
    oy = state.alpha.dragY;
    // Keep the asset's centre inside the viewport. (Its edges are often fully transparent,
    // so keeping only an edge strip on screen could still make it look lost.)
    const vr = viewport.getBoundingClientRect();
    const ir = img.getBoundingClientRect();
    const cx = ir.left + ir.width / 2;
    const cy = ir.top + ir.height / 2;
    const margin = 24;
    bounds = {
      minX: ox + (vr.left + margin - cx),
      maxX: ox + (vr.right - margin - cx),
      minY: oy + (vr.top + margin - cy),
      maxY: oy + (vr.bottom - margin - cy),
    };
    img.classList.add("dragging");
    img.setPointerCapture(e.pointerId);
  });
  img.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
    state.alpha.dragX = clamp(ox + (e.clientX - sx), bounds.minX, bounds.maxX);
    state.alpha.dragY = clamp(oy + (e.clientY - sy), bounds.minY, bounds.maxY);
    img.style.transform = `translate(${state.alpha.dragX}px, ${state.alpha.dragY}px)`;
  });
  const endDrag = () => {
    dragging = false;
    img.classList.remove("dragging");
  };
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) img.addEventListener(ev, endDrag);
  // Double-click recentres the asset.
  img.addEventListener("dblclick", () => {
    state.alpha.dragX = 0;
    state.alpha.dragY = 0;
    img.style.transform = "translate(0px, 0px)";
  });
})();

async function runAlphaGenerate(isFollowup = false) {
  const prompt = isFollowup ? $("alphaFollowup").value.trim() : $("alphaPrompt").value.trim();
  if (!prompt) return showToast("Please enter a prompt.");
  if (!requireApiKey()) return;

  $("alphaLoader").hidden = false;
  $("alphaGenerateBtn").disabled = true;
  $("alphaFollowupBtn").disabled = true;

  try {
    const payload = {
      model: MODEL,
      input: prompt,
      response_modalities: ["text", "image"],
      generation_config: {
        thinking_level: $("alphaThinking").value,
      },
      response_format: {
        type: "image",
        background: $("alphaBg").value,
        mime_type: "image/png",
        aspect_ratio: $("alphaAspect").value,
        image_size: $("alphaSize").value,
      },
    };
    if (isFollowup && state.alpha.interactionId) {
      payload.previous_interaction_id = state.alpha.interactionId;
    }
    if ($("alphaSearch").checked) {
      payload.tools = [{ type: "google_search" }];
    }

    const res = await callNanoBanana(payload);
    if (!res.images?.length) throw new Error("No image returned.");

    const dataUrl = toDataUrl(firstImageOrThrow(res));
    state.alpha.interactionId = res.id;
    state.alpha.dataUrl = dataUrl;
    state.alpha.dragX = 0;
    state.alpha.dragY = 0;

    const img = $("alphaResultImg");
    img.src = dataUrl;
    img.style.transform = "translate(0px, 0px)";
    img.hidden = false;
    $("alphaEmpty").hidden = true;
    $("alphaActions").hidden = false;

    const fb = $("alphaFollowupBox");
    fb.style.opacity = "1";
    fb.style.pointerEvents = "auto";
    if (isFollowup) $("alphaFollowup").value = "";

    $("alphaMeta").textContent = `Done in ${(res.elapsed_ms / 1000).toFixed(1)}s · ID: ${res.id} · Drag image to test alpha over backdrops`;
    $("alphaInspector").textContent = JSON.stringify(
      { elapsed_ms: res.elapsed_ms, interaction_id: res.id, thoughts: res.thoughts, request: res.request_preview },
      null,
      2
    );
    addToGallery(dataUrl, `Alpha: ${prompt.slice(0, 26)}…`);
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("alphaLoader").hidden = true;
    $("alphaGenerateBtn").disabled = false;
    $("alphaFollowupBtn").disabled = false;
  }
}

$("alphaGenerateBtn").addEventListener("click", () => runAlphaGenerate(false));
$("alphaFollowupBtn").addEventListener("click", () => runAlphaGenerate(true));
$("alphaFollowup").addEventListener("keydown", (e) => {
  if (e.key === "Enter") runAlphaGenerate(true);
});

$("alphaActions").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-send-to]");
  if (btn && state.alpha.dataUrl) sendImageToTab(state.alpha.dataUrl, btn.dataset.sendTo);
});
$("alphaDownloadBtn").addEventListener("click", () => {
  if (state.alpha.dataUrl) downloadDataUrl(state.alpha.dataUrl, "nano-banana-3-alpha.png");
});

// ============ TAB 2: 3D LAYER STACK ============
function setLayersSource(dataUrl) {
  state.layers.sourceDataUrl = dataUrl;
  $("layersSourceThumb").src = dataUrl;
  $("layersSourceThumb").hidden = false;
  $("layersSourcePlaceholder").hidden = true;
  $("layersDecomposeBtn").disabled = false;
  // Layers must stay pixel-registered with the source, so follow its aspect ratio.
  aspectRatioOf(dataUrl)
    .then((ratio) => {
      if (state.layers.sourceDataUrl === dataUrl) setSelectValue($("layersAspect"), ratio);
    })
    .catch(() => {});
}

$("layersUpload").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const dataUrl = await readFileAsDataUrl(file);
  setLayersSource(dataUrl);
  addToGallery(dataUrl, `Uploaded: ${file.name}`);
});

$("layersGenSceneBtn").addEventListener("click", async () => {
  if (!requireApiKey()) return;
  $("layersLoaderText").textContent = "Generating a rich multi-plane scene with Nano Banana 3...";
  $("layersLoader").hidden = false;
  try {
    const res = await callNanoBanana({
      model: MODEL,
      input:
        "Cinematic diorama-style wide shot of a cozy cyberpunk ramen stand in a misty neon alley: glowing lantern foreground on the left, steaming ramen chef robot in the midground center, futuristic rain-slicked Tokyo skyline in the distant background. Distinct depth separation between foreground, midground, and background.",
      response_modalities: ["image"],
      generation_config: { thinking_level: "medium" },
      response_format: {
        type: "image",
        background: "opaque",
        mime_type: "image/png",
        aspect_ratio: $("layersAspect").value,
        image_size: "1K",
      },
    });
    if (!res.images?.length) throw new Error("No scene generated.");
    const dataUrl = toDataUrl(firstImageOrThrow(res));
    setLayersSource(dataUrl);
    addToGallery(dataUrl, "Multi-plane Ramen Scene");
    showToast("Rich scene ready! Now click Decompose into 3D Layers.");
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("layersLoader").hidden = true;
  }
});

function renderLayerStack() {
  const pivot = $("stackPivot");
  const list = $("layersList");
  pivot.innerHTML = "";
  list.innerHTML = "";
  const items = state.layers.items;
  $("layersListCount").textContent = String(items.length);

  const mid = (items.length - 1) / 2;
  items.forEach((layer, idx) => {
    const card = document.createElement("div");
    card.className = "stack-layer-card";
    const z = (idx - mid) * state.layers.spacing;
    card.style.transform = `translateZ(${z}px)`;
    card.style.opacity = layer.visible ? "1" : "0.06";
    card.innerHTML = `
      <img src="${layer.dataUrl}" alt="Layer ${idx}" />
      <span class="stack-layer-tag">Layer ${idx}${idx === 0 ? " · BG" : " · RGBA"}</span>
    `;
    pivot.appendChild(card);

    const row = document.createElement("div");
    row.className = "layer-item";
    row.innerHTML = `
      <img src="${layer.dataUrl}" alt="" />
      <span class="layer-item-name">Layer ${idx} ${idx === 0 ? "(Background)" : "(Foreground)"}</span>
      <button class="${layer.visible ? "" : "off"}" data-act="toggle">${layer.visible ? "👁" : "✕"}</button>
      <button data-act="dl">↓</button>
    `;
    row.querySelector('[data-act="toggle"]').addEventListener("click", () => {
      layer.visible = !layer.visible;
      renderLayerStack();
    });
    row.querySelector('[data-act="dl"]').addEventListener("click", () => {
      downloadDataUrl(layer.dataUrl, `nb3-layer-${idx}.png`);
    });
    list.appendChild(row);
  });

  updateStackTransform();
}

function updateStackTransform() {
  $("stackPivot").style.transform = `rotateX(${state.layers.rotX}deg) rotateY(${state.layers.rotY}deg)`;
}

$("layerSpacing").addEventListener("input", (e) => {
  state.layers.spacing = Number(e.target.value);
  $("layerSpacingVal").textContent = `${state.layers.spacing}px`;
  const cards = $("stackPivot").querySelectorAll(".stack-layer-card");
  const mid = (cards.length - 1) / 2;
  cards.forEach((card, idx) => {
    card.style.transform = `translateZ(${(idx - mid) * state.layers.spacing}px)`;
  });
});

$("layerModeOrbit").addEventListener("click", () => {
  state.layers.mode = "orbit";
  $("layerModeOrbit").classList.add("active");
  $("layerModeParallax").classList.remove("active");
});

$("layerModeParallax").addEventListener("click", () => {
  state.layers.mode = "parallax";
  $("layerModeParallax").classList.add("active");
  $("layerModeOrbit").classList.remove("active");
});

$("layerResetView").addEventListener("click", () => {
  state.layers.rotX = 16;
  state.layers.rotY = -22;
  updateStackTransform();
});

(() => {
  const vp = $("layersViewport");
  let dragging = false, sx = 0, sy = 0, rx = 0, ry = 0;
  vp.addEventListener("pointerdown", (e) => {
    if (state.layers.mode !== "orbit") return;
    dragging = true;
    sx = e.clientX;
    sy = e.clientY;
    rx = state.layers.rotX;
    ry = state.layers.rotY;
    vp.setPointerCapture(e.pointerId);
  });
  vp.addEventListener("pointermove", (e) => {
    if (state.layers.mode === "parallax" && state.layers.items.length) {
      const rect = vp.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      state.layers.rotY = nx * 18;
      state.layers.rotX = -ny * 14;
      updateStackTransform();
      return;
    }
    if (!dragging) return;
    state.layers.rotY = ry + (e.clientX - sx) * 0.4;
    state.layers.rotX = Math.max(-65, Math.min(65, rx - (e.clientY - sy) * 0.4));
    updateStackTransform();
  });
  for (const ev of ["pointerup", "pointercancel"]) vp.addEventListener(ev, () => (dragging = false));
})();

$("layersDecomposeBtn").addEventListener("click", async () => {
  if (!state.layers.sourceDataUrl || !requireApiKey()) return;
  const layerCount = Number($("layersCount").value);
  const aspect = await aspectRatioOf(state.layers.sourceDataUrl).catch(() => $("layersAspect").value);
  setSelectValue($("layersAspect"), aspect);
  $("layersLoaderText").textContent = "Decomposing into pixel-registered RGBA layers (high thinking)...";
  $("layersLoader").hidden = false;
  $("layersDecomposeBtn").disabled = true;

  try {
    const src = stripDataUrl(state.layers.sourceDataUrl);
    const prompt = [
      `Decompose this scene into exactly ${layerCount} pixel-registered, full-canvas PNG layers ordered strictly back-to-front:`,
      `- Layer 0 (first image): the complete opaque background scene with foreground subjects cleanly removed and inpainted.`,
      `- Layers 1 to ${layerCount - 1}: each distinct midground and foreground subject/element isolated on a fully transparent RGBA background.`,
      `CRITICAL RULES: Keep every layer at the exact same full-canvas framing, scale, and pixel coordinates as the original image. Do NOT re-center, zoom, or crop any object. When stacked back-to-front, the layers must reconstruct the original image seamlessly.`,
      `Briefly label each layer (Layer 0, Layer 1, ...) in your text output.`,
    ].join("\n");

    const payload = {
      model: MODEL,
      input: [
        { type: "image", mime_type: src.mime_type, data: src.data },
        { type: "text", text: prompt },
      ],
      response_modalities: ["text", "image"],
      generation_config: { thinking_level: "high" },
      response_format: {
        type: "image",
        background: "auto",
        mime_type: "image/png",
        aspect_ratio: aspect,
        image_size: "1K",
      },
    };

    const res = await callNanoBanana(payload, {
      ...payload,
      input: "[source_image + layer decomposition instructions]",
    });
    if (!res.images?.length) throw new Error("Model did not return separated layers.");

    state.layers.items = res.images.map((im) => ({ dataUrl: toDataUrl(im), visible: true }));
    $("layersEmpty").hidden = true;
    $("stackScene").hidden = false;
    state.layers.rotX = 16;
    state.layers.rotY = -22;
    renderLayerStack();

    $("layersMeta").textContent = `Extracted ${res.images.length} pixel-registered layers in ${(res.elapsed_ms / 1000).toFixed(1)}s · Drag to orbit 3D stack!`;
    $("layersInspector").textContent = JSON.stringify(
      { elapsed_ms: res.elapsed_ms, layer_count: res.images.length, model_notes: res.texts, request: res.request_preview },
      null,
      2
    );
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("layersLoader").hidden = true;
    $("layersDecomposeBtn").disabled = false;
  }
});

// ============ TAB 3: SURGICAL MASK ============
async function loadMaskBaseImage(dataUrl) {
  const img = await loadImage(dataUrl);
  state.mask.baseDataUrl = dataUrl;
  state.mask.hasStrokes = false;

  const baseCanvas = $("maskBaseCanvas");
  const drawCanvas = $("maskDrawCanvas");
  baseCanvas.width = img.naturalWidth;
  baseCanvas.height = img.naturalHeight;
  drawCanvas.width = img.naturalWidth;
  drawCanvas.height = img.naturalHeight;

  baseCanvas.getContext("2d").drawImage(img, 0, 0);
  drawCanvas.getContext("2d").clearRect(0, 0, drawCanvas.width, drawCanvas.height);

  $("maskEmpty").hidden = true;
  $("maskEditorWrap").hidden = false;
  $("maskWipeWrap").hidden = true;
  $("maskViewPaint").classList.add("active");
  $("maskViewCompare").classList.remove("active");
  $("maskApplyBtn").disabled = false;
  revealActiveStage();
}

$("maskUpload").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const dataUrl = await readFileAsDataUrl(file);
  await loadMaskBaseImage(dataUrl);
  addToGallery(dataUrl, `Mask Base: ${file.name}`);
});

$("maskGenBaseBtn").addEventListener("click", async () => {
  if (!requireApiKey()) return;
  $("maskLoaderText").textContent = "Generating sample studio tabletop scene...";
  $("maskLoader").hidden = false;
  try {
    const res = await callNanoBanana({
      model: MODEL,
      input:
        "Editorial studio still-life photograph of a minimalist sunlit oak coffee table with a matte black ceramic coffee cup in the center, an open art book on the left, and a small potted succulent on the right, warm morning shadows, 35mm photography.",
      response_modalities: ["image"],
      generation_config: { thinking_level: "minimal" },
      response_format: {
        type: "image",
        background: "opaque",
        mime_type: "image/png",
        aspect_ratio: "4:3",
        image_size: "1K",
      },
    });
    const dataUrl = toDataUrl(firstImageOrThrow(res));
    await loadMaskBaseImage(dataUrl);
    addToGallery(dataUrl, "Tabletop Scene");
    showToast("Scene loaded! Paint over the coffee cup, then click Apply Surgical Edit.");
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("maskLoader").hidden = true;
  }
});

$("maskToolBrush").addEventListener("click", () => {
  state.mask.tool = "brush";
  $("maskToolBrush").classList.add("active");
  $("maskToolErase").classList.remove("active");
});
$("maskToolErase").addEventListener("click", () => {
  state.mask.tool = "erase";
  $("maskToolErase").classList.add("active");
  $("maskToolBrush").classList.remove("active");
});
$("maskBrushSize").addEventListener("input", (e) => {
  state.mask.brushSize = Number(e.target.value);
  $("maskBrushVal").textContent = `${state.mask.brushSize}px`;
});
$("maskClearBtn").addEventListener("click", () => {
  const c = $("maskDrawCanvas");
  c.getContext("2d").clearRect(0, 0, c.width, c.height);
  state.mask.hasStrokes = false;
});

(() => {
  const canvas = $("maskDrawCanvas");
  const ctx = canvas.getContext("2d");

  function getPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY, scale: scaleX };
  }

  function paint(e) {
    const { x, y, scale } = getPos(e);
    ctx.save();
    ctx.globalCompositeOperation = state.mask.tool === "erase" ? "destination-out" : "source-over";
    ctx.fillStyle = "rgba(250, 204, 21, 0.72)";
    ctx.beginPath();
    ctx.arc(x, y, (state.mask.brushSize * scale) / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (state.mask.tool === "brush") state.mask.hasStrokes = true;
  }

  canvas.addEventListener("pointerdown", (e) => {
    state.mask.drawing = true;
    canvas.setPointerCapture(e.pointerId);
    paint(e);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (state.mask.drawing) paint(e);
  });
  for (const ev of ["pointerup", "pointercancel"]) canvas.addEventListener(ev, () => (state.mask.drawing = false));
})();

function exportLosslessMaskPng() {
  const drawCanvas = $("maskDrawCanvas");
  const out = document.createElement("canvas");
  out.width = drawCanvas.width;
  out.height = drawCanvas.height;
  const octx = out.getContext("2d");

  octx.fillStyle = "#000000";
  octx.fillRect(0, 0, out.width, out.height);

  const srcData = drawCanvas.getContext("2d").getImageData(0, 0, drawCanvas.width, drawCanvas.height);
  const dstData = octx.getImageData(0, 0, out.width, out.height);
  for (let i = 0; i < srcData.data.length; i += 4) {
    if (srcData.data[i + 3] > 10) {
      dstData.data[i] = 255;
      dstData.data[i + 1] = 255;
      dstData.data[i + 2] = 255;
      dstData.data[i + 3] = 255;
    }
  }
  octx.putImageData(dstData, 0, 0);
  return out.toDataURL("image/png");
}

$("maskApplyBtn").addEventListener("click", async () => {
  if (!state.mask.baseDataUrl || !requireApiKey()) return;
  if (!state.mask.hasStrokes) return showToast("Paint a mask region on the image first!");
  const prompt = $("maskPrompt").value.trim();
  if (!prompt) return showToast("Enter a replacement prompt.");

  $("maskLoaderText").textContent = "Applying pixel-locked hard mask edit...";
  $("maskLoader").hidden = false;
  $("maskApplyBtn").disabled = true;

  try {
    const basePng = $("maskBaseCanvas").toDataURL("image/png");
    const maskPng = exportLosslessMaskPng();
    const base = stripDataUrl(basePng);
    const mask = stripDataUrl(maskPng);

    const payload = {
      model: MODEL,
      input: [
        {
          type: "image",
          mime_type: "image/png",
          data: base.data,
          annotations: [{ type: "image_metadata", reference_type: "base_image" }],
        },
        {
          type: "image",
          mime_type: "image/png",
          data: mask.data,
          annotations: [{ type: "image_metadata", reference_type: "mask" }],
        },
        { type: "text", text: prompt },
      ],
      response_modalities: ["image"],
      generation_config: { thinking_level: "medium" },
      response_format: { type: "image", mime_type: "image/png", image_size: "1K" },
    };

    const res = await callNanoBanana(payload, {
      ...payload,
      input: [
        { type: "image", annotations: [{ type: "image_metadata", reference_type: "base_image" }] },
        { type: "image", annotations: [{ type: "image_metadata", reference_type: "mask" }] },
        { type: "text", text: prompt },
      ],
    });
    if (!res.images?.length) throw new Error("No edited image returned.");

    const resultUrl = toDataUrl(firstImageOrThrow(res));
    state.mask.resultDataUrl = resultUrl;
    $("maskBeforeImg").src = basePng;
    $("maskAfterImg").src = resultUrl;

    $("maskEditorWrap").hidden = true;
    $("maskWipeWrap").hidden = false;
    $("maskViewCompare").disabled = false;
    $("maskViewCompare").classList.add("active");
    $("maskViewPaint").classList.remove("active");
    $("maskActions").hidden = false;

    $("maskMeta").textContent = `Hard mask edit completed in ${(res.elapsed_ms / 1000).toFixed(1)}s · Drag slider to verify pixels outside mask stayed locked!`;
    $("maskInspector").textContent = JSON.stringify({ elapsed_ms: res.elapsed_ms, request: res.request_preview }, null, 2);
    addToGallery(resultUrl, `Mask Edit: ${prompt.slice(0, 22)}…`);
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("maskLoader").hidden = true;
    $("maskApplyBtn").disabled = false;
  }
});

$("maskViewPaint").addEventListener("click", () => {
  $("maskEditorWrap").hidden = false;
  $("maskWipeWrap").hidden = true;
  $("maskViewPaint").classList.add("active");
  $("maskViewCompare").classList.remove("active");
});
$("maskViewCompare").addEventListener("click", () => {
  $("maskEditorWrap").hidden = true;
  $("maskWipeWrap").hidden = false;
  $("maskViewCompare").classList.add("active");
  $("maskViewPaint").classList.remove("active");
});
$("maskWipeSlider").addEventListener("input", (e) => {
  const v = Number(e.target.value);
  $("maskWipeBefore").style.clipPath = `inset(0 ${100 - v}% 0 0)`;
  $("maskWipeHandle").style.left = `${v}%`;
});
$("maskPromoteBtn").addEventListener("click", () => {
  if (state.mask.resultDataUrl) loadMaskBaseImage(state.mask.resultDataUrl);
});
$("maskDownloadBtn").addEventListener("click", () => {
  if (state.mask.resultDataUrl) downloadDataUrl(state.mask.resultDataUrl, "nano-banana-3-mask-edit.png");
});

// ============ TAB 4: EDITABLE SVG ============
$("svgPresets").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) $("svgPrompt").value = chip.dataset.prompt;
});

function setSvgView(view) {
  state.svg.view = view;
  document.querySelectorAll("[data-svg-view]").forEach((b) => b.classList.toggle("active", b.dataset.svgView === view));
  $("svgLiveContainer").hidden = !(view === "svg" || view === "split");
  $("svgPngContainer").hidden = !(view === "png" || view === "split");
  $("svgCodeContainer").hidden = view !== "code";
}

document.querySelectorAll("[data-svg-view]").forEach((btn) => {
  btn.addEventListener("click", () => setSvgView(btn.dataset.svgView));
});

function wireLiveSvgInspector() {
  const container = $("svgLiveContainer");
  const svgEl = container.querySelector("svg");
  const textList = $("svgTextEditors");
  const groupList = $("svgGroupToggles");
  textList.innerHTML = "";
  groupList.innerHTML = "";

  if (!svgEl) {
    textList.innerHTML = '<div class="muted-note">No inline SVG element found.</div>';
    return;
  }

  svgEl.style.maxWidth = "100%";
  svgEl.style.maxHeight = "100%";
  svgEl.style.width = "auto";
  svgEl.style.height = "auto";

  const textNodes = Array.from(svgEl.querySelectorAll("text"));
  if (textNodes.length === 0) {
    textList.innerHTML = '<div class="muted-note">No &lt;text&gt; elements detected in this SVG.</div>';
  } else {
    textNodes.forEach((node, i) => {
      const inp = document.createElement("input");
      inp.type = "text";
      inp.value = node.textContent || "";
      inp.placeholder = `Text node #${i + 1}`;
      inp.addEventListener("input", () => {
        node.textContent = inp.value;
        state.svg.svgText = new XMLSerializer().serializeToString(svgEl);
        $("svgCodeContainer").textContent = state.svg.svgText;
      });
      textList.appendChild(inp);
    });
  }

  const groups = Array.from(svgEl.children).filter((el) => el.tagName.toLowerCase() === "g");
  if (groups.length === 0) {
    groupList.innerHTML = '<div class="muted-note">Single flat SVG root.</div>';
  } else {
    groups.forEach((g, idx) => {
      const name = g.getAttribute("id") || g.getAttribute("data-name") || `Layer Group ${idx + 1}`;
      const row = document.createElement("div");
      row.className = "svg-group-row";
      row.innerHTML = `<span>${escapeHtml(name)}</span><input type="checkbox" checked />`;
      row.querySelector("input").addEventListener("change", (e) => {
        g.style.display = e.target.checked ? "" : "none";
      });
      groupList.appendChild(row);
    });
  }
}

$("svgGenerateBtn").addEventListener("click", async () => {
  const prompt = $("svgPrompt").value.trim();
  if (!prompt || !requireApiKey()) return;

  $("svgLoader").hidden = false;
  $("svgGenerateBtn").disabled = true;

  try {
    const payload = {
      model: MODEL,
      input: prompt,
      response_modalities: ["text", "image"],
      generation_config: {
        image_config: { task: "svg_layering" },
        thinking_level: $("svgThinking").value === "high" ? "high" : "medium",
      },
      response_format: {
        type: "image",
        aspect_ratio: $("svgAspect").value,
        image_size: "1K",
      },
    };
    const res = await callNanoBanana(payload);
    if (!res.svg && !res.images?.length) throw new Error("No SVG or preview returned.");

    const cleanSvg = res.svg ? sanitizeSvg(res.svg) : null;
    const liveContainer = $("svgLiveContainer");
    liveContainer.replaceChildren();
    if (cleanSvg) {
      liveContainer.appendChild(cleanSvg);
      state.svg.svgText = new XMLSerializer().serializeToString(cleanSvg);
    } else {
      liveContainer.innerHTML = `<div class="muted-note">${res.svg ? "SVG payload could not be parsed" : "No SVG payload returned"}</div>`;
      state.svg.svgText = "";
    }
    $("svgCodeContainer").textContent = state.svg.svgText;

    if (res.images?.length) {
      const previewUrl = toDataUrl(firstImageOrThrow(res));
      state.svg.previewDataUrl = previewUrl;
      $("svgPreviewImg").src = previewUrl;
      addToGallery(previewUrl, `SVG Preview: ${prompt.slice(0, 22)}…`);
    }

    $("svgEmpty").hidden = true;
    $("svgStageWrap").hidden = false;
    $("svgActions").hidden = false;
    wireLiveSvgInspector();
    setSvgView(cleanSvg ? "svg" : "png");

    $("svgMeta").textContent = `Generated layered SVG (${(state.svg.svgText.length / 1024).toFixed(1)} KB) + PNG preview in ${(res.elapsed_ms / 1000).toFixed(1)}s`;
    $("svgInspector").textContent = JSON.stringify({ elapsed_ms: res.elapsed_ms, has_svg: Boolean(res.svg), request: res.request_preview }, null, 2);
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("svgLoader").hidden = true;
    $("svgGenerateBtn").disabled = false;
  }
});

$("svgDownloadBtn").addEventListener("click", () => {
  if (state.svg.svgText) downloadText(state.svg.svgText, "nano-banana-3-layered.svg");
});

// ============ TAB 5: 3D PERCEPTION ============
function setPerceptionSource(dataUrl) {
  state.perception.sourceDataUrl = dataUrl;
  $("percSourceThumb").src = dataUrl;
  $("percSourceThumb").hidden = false;
  $("percSourcePlaceholder").hidden = true;
  $("percRunBtn").disabled = false;
}

$("percUpload").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const dataUrl = await readFileAsDataUrl(file);
  setPerceptionSource(dataUrl);
  addToGallery(dataUrl, `Perception Source: ${file.name}`);
});

$("percModes").addEventListener("click", (e) => {
  const card = e.target.closest(".mode-card");
  if (!card) return;
  state.perception.mode = card.dataset.mode;
  $("percModes").querySelectorAll(".mode-card").forEach((c) => c.classList.toggle("active", c === card));
});

$("percGenPhotoBtn").addEventListener("click", async () => {
  if (!requireApiKey()) return;
  $("percLoaderText").textContent = "Generating high-relief 3D sculptural scene...";
  $("percLoader").hidden = false;
  try {
    const res = await callNanoBanana({
      model: MODEL,
      input:
        "Dramatic studio photograph of a detailed classical white marble bust sculpture next to a faceted brass polyhedron and a ribbed ceramic vase on a dark slate pedestal, soft even neutral studio lighting, rich 3D geometry and surface relief, 4:3 framing.",
      response_modalities: ["image"],
      generation_config: { thinking_level: "medium" },
      response_format: {
        type: "image",
        background: "opaque",
        mime_type: "image/png",
        aspect_ratio: "4:3",
        image_size: "1K",
      },
    });
    const dataUrl = toDataUrl(firstImageOrThrow(res));
    setPerceptionSource(dataUrl);
    addToGallery(dataUrl, "3D Marble Bust Scene");
    showToast("Scene ready! Click Extract Visual Perception Map.");
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("percLoader").hidden = true;
  }
});

async function preparePerceptionFxBuffers() {
  const origImg = await loadImage(state.perception.sourceDataUrl);
  const mapImg = await loadImage(state.perception.mapDataUrl);

  const maxW = 640;
  const scale = Math.min(1, maxW / origImg.naturalWidth);
  const w = Math.round(origImg.naturalWidth * scale);
  const h = Math.round(origImg.naturalHeight * scale);

  const c1 = document.createElement("canvas");
  c1.width = w; c1.height = h;
  c1.getContext("2d").drawImage(origImg, 0, 0, w, h);

  const c2 = document.createElement("canvas");
  c2.width = w; c2.height = h;
  c2.getContext("2d").drawImage(mapImg, 0, 0, w, h);

  state.perception.origPixels = c1.getContext("2d").getImageData(0, 0, w, h);
  state.perception.mapPixels = c2.getContext("2d").getImageData(0, 0, w, h);
  state.perception.fxWidth = w;
  state.perception.fxHeight = h;

  const fxCanvas = $("percFxCanvas");
  fxCanvas.width = w;
  fxCanvas.height = h;
  renderPerceptionFx();
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function renderPerceptionFx() {
  const { origPixels, mapPixels, fxWidth: w, fxHeight: h, mode, mouseX, mouseY } = state.perception;
  if (!origPixels || !mapPixels) return;

  const canvas = $("percFxCanvas");
  const ctx = canvas.getContext("2d");
  const out = ctx.createImageData(w, h);
  const src = origPixels.data;
  const map = mapPixels.data;
  const dst = out.data;

  if (mode === "normals") {
    const lx = mouseX * w;
    const ly = mouseY * h;
    const lz = w * 0.26;
    const [lr, lg, lb] = hexToRgb($("percLightColor").value);
    const intensity = Number($("percLightIntensity").value);
    const lrf = (lr / 255) * intensity;
    const lgf = (lg / 255) * intensity;
    const lbf = (lb / 255) * intensity;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let nx = (map[i] / 127.5) - 1.0;
        let ny = -((map[i + 1] / 127.5) - 1.0);
        let nz = (map[i + 2] / 127.5) - 1.0;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        nx /= nLen; ny /= nLen; nz /= nLen;

        let dx = lx - x, dy = ly - y, dz = lz;
        const dist = Math.hypot(dx, dy, dz) || 1;
        dx /= dist; dy /= dist; dz /= dist;

        const atten = 1 / (1 + (dist / (w * 0.62)) ** 2);
        const ndotl = Math.max(0, nx * dx + ny * dy + nz * dz);
        let hx = dx, hy = dy, hz = dz + 1;
        const hLen = Math.hypot(hx, hy, hz) || 1;
        const spec = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hLen), 20) * 0.72 * atten;

        const ambient = 0.16;
        const diff = ndotl * atten;
        dst[i]     = Math.min(255, src[i]     * (ambient + diff * lrf) + spec * lr * 1.15);
        dst[i + 1] = Math.min(255, src[i + 1] * (ambient + diff * lgf) + spec * lg * 1.15);
        dst[i + 2] = Math.min(255, src[i + 2] * (ambient + diff * lbf) + spec * lb * 1.15);
        dst[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
    ctx.save();
    ctx.beginPath();
    ctx.arc(lx, ly, 10, 0, Math.PI * 2);
    ctx.strokeStyle = $("percLightColor").value;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  } else if (mode === "depth") {
    const shiftX = (mouseX - 0.5) * 34;
    const shiftY = (mouseY - 0.5) * 24;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const depth = (map[i] + map[i + 1] + map[i + 2]) / (3 * 255);
        const sx = Math.max(0, Math.min(w - 1, Math.round(x - (depth - 0.5) * shiftX)));
        const sy = Math.max(0, Math.min(h - 1, Math.round(y - (depth - 0.5) * shiftY)));
        const si = (sy * w + sx) * 4;
        dst[i] = src[si]; dst[i + 1] = src[si + 1]; dst[i + 2] = src[si + 2]; dst[i + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  }
}

$("percFxCanvas").addEventListener("pointermove", (e) => {
  const rect = e.target.getBoundingClientRect();
  state.perception.mouseX = (e.clientX - rect.left) / rect.width;
  state.perception.mouseY = (e.clientY - rect.top) / rect.height;
  renderPerceptionFx();
});
$("percFxCanvas").addEventListener("pointerdown", (e) => {
  const rect = e.target.getBoundingClientRect();
  state.perception.mouseX = (e.clientX - rect.left) / rect.width;
  state.perception.mouseY = (e.clientY - rect.top) / rect.height;
  renderPerceptionFx();
});
function setPercLightColor(hex) {
  $("percLightColor").value = hex;
  $("percLightSwatches")?.querySelectorAll(".swatch").forEach((s) => {
    s.classList.toggle("active", s.dataset.color?.toLowerCase() === hex.toLowerCase());
  });
  renderPerceptionFx();
}
$("percLightSwatches")?.addEventListener("click", (e) => {
  const sw = e.target.closest(".swatch");
  if (sw?.dataset.color) setPercLightColor(sw.dataset.color);
});
$("percLightColor").addEventListener("input", (e) => setPercLightColor(e.target.value));
$("percLightColor").addEventListener("change", (e) => setPercLightColor(e.target.value));
$("percLightIntensity").addEventListener("input", renderPerceptionFx);

$("percViewWipe").addEventListener("click", () => {
  state.perception.view = "wipe";
  $("percWipeWrap").hidden = false;
  $("percFxWrap").hidden = true;
  $("percLightControls").hidden = true;
  $("percViewWipe").classList.add("active");
  $("percViewInteractive").classList.remove("active");
});

$("percViewInteractive").addEventListener("click", () => {
  state.perception.view = "fx";
  $("percWipeWrap").hidden = true;
  $("percFxWrap").hidden = false;
  $("percLightControls").hidden = state.perception.mode !== "normals";
  $("percViewInteractive").classList.add("active");
  $("percViewWipe").classList.remove("active");
  renderPerceptionFx();
});

$("percWipeSlider").addEventListener("input", (e) => {
  const v = Number(e.target.value);
  $("percWipeBefore").style.clipPath = `inset(0 ${100 - v}% 0 0)`;
  $("percWipeHandle").style.left = `${v}%`;
});

$("percRunBtn").addEventListener("click", async () => {
  if (!state.perception.sourceDataUrl || !requireApiKey()) return;
  const mode = state.perception.mode;
  $("percLoaderText").textContent = `Extracting pixel-aligned ${mode.toUpperCase()} map (high thinking)...`;
  $("percLoader").hidden = false;
  $("percRunBtn").disabled = true;

  const prompts = {
    depth:
      "Generate a pixel-aligned monocular metric depth map of this exact image. Use smooth continuous grayscale where pure white (#FFFFFF) represents the closest foreground surfaces and pure black (#000000) represents the farthest background. Preserve every object silhouette, edge, and perspective pixel-for-pixel with zero re-framing, no text, and no borders.",
    normals:
      "Generate a pixel-aligned tangent-space 3D surface normal map of this exact image. Encode surface normals in standard RGB convention (X in Red, Y in Green, Z pointing toward the camera in Blue, so flat facing surfaces are lavender-blue #8080FF). Preserve every geometric contour, curvature, and silhouette pixel-for-pixel with zero re-framing, no text, and no borders.",
    segmentation:
      "Generate a pixel-aligned dense instance segmentation map of this exact image. Assign each distinct object and region a crisp, solid, vivid, high-contrast flat color mask with sharp boundaries and zero shading or lighting. Preserve exact silhouettes and framing pixel-for-pixel with no text and no borders.",
  };

  try {
    const src = stripDataUrl(state.perception.sourceDataUrl);
    // The map is stretched over the source for the live FX, so it must share the source's aspect ratio.
    const aspect = await aspectRatioOf(state.perception.sourceDataUrl);
    const payload = {
      model: MODEL,
      input: [
        { type: "image", mime_type: src.mime_type, data: src.data },
        { type: "text", text: prompts[mode] || prompts.depth },
      ],
      response_modalities: ["image"],
      generation_config: { thinking_level: "high" },
      response_format: {
        type: "image",
        mime_type: "image/png",
        aspect_ratio: aspect,
        image_size: "1K",
      },
    };
    const res = await callNanoBanana(payload, { ...payload, input: `[source_image + ${mode} perception prompt]` });
    if (!res.images?.length) throw new Error("No perception map returned.");

    const mapUrl = toDataUrl(firstImageOrThrow(res));
    state.perception.mapDataUrl = mapUrl;
    $("percOrigImg").src = state.perception.sourceDataUrl;
    $("percMapImg").src = mapUrl;
    $("percRightLabel").textContent = mode.toUpperCase();

    $("percEmpty").hidden = true;
    $("percWipeWrap").hidden = false;
    $("percFxWrap").hidden = true;

    const canFx = mode === "normals" || mode === "depth";
    $("percViewInteractive").disabled = !canFx;
    if (canFx) {
      await preparePerceptionFxBuffers();
      $("percFxHint").textContent =
        mode === "normals"
          ? "Move your cursor over the photo to shine a real-time 3D light!"
          : "Move your cursor to tilt the photo in live 2.5D depth parallax!";
      $("percViewInteractive").click();
    } else {
      $("percViewWipe").click();
    }

    $("percMeta").textContent = `Extracted ${mode} map in ${(res.elapsed_ms / 1000).toFixed(1)}s${canFx ? " · Live 3D FX active!" : ""}`;
    $("percInspector").textContent = JSON.stringify({ elapsed_ms: res.elapsed_ms, mode, request: res.request_preview }, null, 2);
    addToGallery(mapUrl, `Perception (${mode})`);
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("percLoader").hidden = true;
    $("percRunBtn").disabled = false;
  }
});

// ============ TAB 6: HYPER-UPSCALE ============
function setUpscaleSource(dataUrl) {
  state.upscale.sourceDataUrl = dataUrl;
  $("upscaleSourceThumb").src = dataUrl;
  $("upscaleSourceThumb").hidden = false;
  $("upscaleSourcePlaceholder").hidden = true;
  $("upscaleRunBtn").disabled = false;
}

$("upscaleUpload").addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const dataUrl = await readFileAsDataUrl(file);
  setUpscaleSource(dataUrl);
  addToGallery(dataUrl, `Upscale Src: ${file.name}`);
});

$("upscaleGenBtn").addEventListener("click", async () => {
  if (!requireApiKey()) return;
  $("upscaleLoaderText").textContent = "Generating intricate 1K macro sample...";
  $("upscaleLoader").hidden = false;
  try {
    const res = await callNanoBanana({
      model: MODEL,
      input:
        "Extreme macro photography of an antique Swiss skeleton mechanical watch movement with intricate engraved brass gears, ruby jewels, blued steel screws, crisp textures, dramatic studio lighting.",
      response_modalities: ["image"],
      generation_config: { thinking_level: "minimal" },
      response_format: {
        type: "image",
        background: "opaque",
        mime_type: "image/png",
        aspect_ratio: "16:9",
        image_size: "1K",
      },
    });
    const dataUrl = toDataUrl(firstImageOrThrow(res));
    setUpscaleSource(dataUrl);
    addToGallery(dataUrl, "1K Watch Macro");
    showToast("1K sample ready! Now upscale to 4K and hover with the loupe.");
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("upscaleLoader").hidden = true;
  }
});

$("upscaleRunBtn").addEventListener("click", async () => {
  if (!state.upscale.sourceDataUrl || !requireApiKey()) return;
  const target = $("upscaleTarget").value;
  if (target === "8K") {
    const srcImg = await loadImage(state.upscale.sourceDataUrl);
    if (Math.max(srcImg.naturalWidth, srcImg.naturalHeight) < 2000) {
      return showToast(`8K needs a ≥ 2K source (this one is ${srcImg.naturalWidth}×${srcImg.naturalHeight}). Upscale to 2K or 4K first.`);
    }
  }
  $("upscaleLoaderText").textContent = `Upscaling directly to ${target} (task: "upscale")...`;
  $("upscaleLoader").hidden = false;
  $("upscaleRunBtn").disabled = true;

  try {
    const src = stripDataUrl(state.upscale.sourceDataUrl);
    const payload = {
      model: MODEL,
      input: [{ type: "image", mime_type: src.mime_type, data: src.data }],
      response_modalities: ["image"],
      generation_config: { image_config: { task: "upscale" } },
      response_format: { type: "image", image_size: target, mime_type: "image/png" },
    };
    const res = await callNanoBanana(payload, { ...payload, input: "[image-only input]" });
    if (!res.images?.length) throw new Error("No upscaled image returned.");

    const resultUrl = toDataUrl(firstImageOrThrow(res));
    state.upscale.resultDataUrl = resultUrl;
    state.upscale.origImg = await loadImage(state.upscale.sourceDataUrl);
    state.upscale.upImg = await loadImage(resultUrl);

    $("upscaleResultImg").src = resultUrl;
    $("upscaleEmpty").hidden = true;
    $("upscaleLoupeStage").hidden = false;
    $("upscaleActions").hidden = false;

    const o = state.upscale.origImg;
    const u = state.upscale.upImg;
    $("upscaleDimBadge").textContent = `${o.naturalWidth}×${o.naturalHeight} → ${u.naturalWidth}×${u.naturalHeight} · Hover to inspect 4x split loupe!`;
    $("upscaleMeta").textContent = `Upscaled to ${u.naturalWidth}×${u.naturalHeight} in ${(res.elapsed_ms / 1000).toFixed(1)}s`;
    $("upscaleInspector").textContent = JSON.stringify({ elapsed_ms: res.elapsed_ms, request: res.request_preview }, null, 2);
    addToGallery(resultUrl, `Upscaled ${target}`);
  } catch (err) {
    if (err.message !== "API key required.") showToast(`Error: ${err.message}`);
  } finally {
    $("upscaleLoader").hidden = true;
    $("upscaleRunBtn").disabled = false;
  }
});

(() => {
  const stage = $("upscaleLoupeStage");
  const img = $("upscaleResultImg");
  const loupe = $("upscaleLoupe");
  const cOrig = $("loupeOrigCanvas");
  const cUp = $("loupeUpCanvas");

  stage.addEventListener("pointermove", (e) => {
    if (!state.upscale.origImg || !state.upscale.upImg) return;
    const rect = img.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
      loupe.hidden = true;
      return;
    }

    loupe.hidden = false;
    loupe.style.left = `${x}px`;
    loupe.style.top = `${y}px`;

    const nx = x / rect.width;
    const ny = y / rect.height;
    const zoom = 4;

    const o = state.upscale.origImg;
    const oSw = (cOrig.width / zoom) * (o.naturalWidth / rect.width);
    const oSh = (cOrig.height / zoom) * (o.naturalHeight / rect.height);
    const oCtx = cOrig.getContext("2d");
    oCtx.clearRect(0, 0, cOrig.width, cOrig.height);
    oCtx.drawImage(o, nx * o.naturalWidth - oSw, ny * o.naturalHeight - oSh / 2, oSw, oSh, 0, 0, cOrig.width, cOrig.height);

    const u = state.upscale.upImg;
    const uSw = (cUp.width / zoom) * (u.naturalWidth / rect.width);
    const uSh = (cUp.height / zoom) * (u.naturalHeight / rect.height);
    const uCtx = cUp.getContext("2d");
    uCtx.clearRect(0, 0, cUp.width, cUp.height);
    uCtx.drawImage(u, nx * u.naturalWidth, ny * u.naturalHeight - uSh / 2, uSw, uSh, 0, 0, cUp.width, cUp.height);
  });

  stage.addEventListener("pointerleave", () => {
    loupe.hidden = true;
  });
})();

$("upscaleDownloadBtn").addEventListener("click", () => {
  if (state.upscale.resultDataUrl) downloadDataUrl(state.upscale.resultDataUrl, "nano-banana-3-upscaled.png");
});

// Init BYOK UI state + restore this browser's saved gallery
updateKeyUi();
renderGallery();
loadSavedGallery();

// Dynamic scrollbars: show only while actively scrolling an element
(() => {
  const timers = new WeakMap();
  document.addEventListener(
    "scroll",
    (e) => {
      const target = e.target === document ? document.documentElement : e.target;
      if (!target || !target.classList) return;
      target.classList.add("is-scrolling");
      clearTimeout(timers.get(target));
      timers.set(
        target,
        setTimeout(() => target.classList.remove("is-scrolling"), 850)
      );
    },
    true
  );
})();
