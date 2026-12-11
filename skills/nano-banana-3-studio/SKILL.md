---
name: nano-banana-3-studio
description: Build interactive visual apps, creative tools, and zero-secret BYOK web studios powered by Google's Gemini Nano Banana 3 (gemini-nano-banana-3) image model. Covers native alpha transparency, registered multi-layer RGBA decomposition for 3D parallax, pixel-locked hard mask editing, editable layered SVG generation (svg_layering), dense 3D visual perception (surface normals, metric depth, instance segmentation), and direct 2K/4K/8K upscaling via the Interactions API (v1beta) or direct browser fetch.
---

# Nano Banana 3 Studio Skill (`gemini-nano-banana-3`)

Use this skill when building image generation, editing, 3D layer parallax, vector SVG, visual perception, or client-side BYOK web applications with Google's **Nano Banana 3** (`gemini-nano-banana-3`).

Reference live BYOK showcase: [yasind24.github.io/nano-banana-3-studio](https://yasind24.github.io/nano-banana-3-studio/)

## Critical API Rules

1. **Paid tier & `v1beta` opt-in**: `gemini-nano-banana-3` requires a paid-tier Gemini API key. Core `1K`/`2K`/`4K` generation works on `v1`, while the advanced fields below require **`v1beta`**:
   - `response_format.background` (`"auto" | "transparent" | "opaque"`)
   - `response_format.mime_type: "image/png"`
   - `response_format.image_size: "8K"`
   - `generation_config.image_config.task` (`"upscale" | "svg_layering"`)
   - `ImageContent.annotations` (`image_metadata` for hard masks)
2. **Valid `thinking_level` values**: `"minimal"`, `"medium"` (default), `"high"`. Never pass `"low"` (returns `400 INVALID_ARGUMENT`). For `"svg_layering"`, use `"medium"` or `"high"`.
3. **Never pass `max_output_tokens`**: Unsupported on Nano Banana models.
4. **Resolutions**: `"1K"` (default), `"2K"`, `"4K"`, `"8K"` (no `"512"`).
5. **Timeouts**: Set client timeout `>= 300_000` ms (`300s`) for `4K`/`8K`, layered SVG, or multi-layer decomposition.
6. **Direct Browser CORS (BYOK)**: `POST https://generativelanguage.googleapis.com/v1beta/interactions` supports browser CORS with headers `Content-Type: application/json` and `x-goog-api-key: <USER_KEY>`, enabling 100% static client-side BYOK apps (e.g., GitHub Pages) with zero backend servers and zero committed secrets.

## Parsing Responses (`interaction.steps`)

Outputs live inside `interaction.steps` where `step.type === "model_output"`:

```javascript
function extractParts(interaction) {
  const images = [];
  const texts = [];
  let svgText = null;

  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const item of step.content ?? []) {
      if (item.type === "text" && item.text) texts.push(item.text);
      if (item.type === "image" && item.data) {
        const mime = String(item.mime_type || "image/png");
        if (mime.includes("svg")) {
          const bin = atob(item.data);
          const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
          svgText = new TextDecoder("utf-8").decode(bytes);
        } else {
          images.push({ mime_type: mime, data: item.data });
        }
      }
    }
  }
  return { id: interaction.id, images, texts, svgText };
}
```

## The 6 Core Capability Patterns

### 1. Native Alpha Transparency (`background: "transparent"`)

Generates pixel-true RGBA PNGs with zero background halo (never pair `"transparent"` with `"image/jpeg"` — always use `"image/png"`). Chain follow-up edits with `previous_interaction_id`.

```json
{
  "model": "gemini-nano-banana-3",
  "input": "A brass steampunk compass game icon with crisp edges and no drop shadow.",
  "response_modalities": ["text", "image"],
  "generation_config": { "thinking_level": "medium" },
  "response_format": {
    "type": "image",
    "background": "transparent",
    "mime_type": "image/png",
    "aspect_ratio": "1:1",
    "image_size": "2K"
  }
}
```

### 2. Registered Layer Decomposition (3D Parallax & Compositing)

Splits one image into 3–6 pixel-registered full-canvas PNG layers in a single call. Keep `background: "auto"` so Layer 0 remains an opaque inpainted background while Layers 1..N are transparent RGBA foreground planes. Match the source `aspect_ratio`, use `thinking_level: "high"`, and explicitly instruct the model **not** to re-center, zoom, or crop.

```json
{
  "model": "gemini-nano-banana-3",
  "input": [
    { "type": "image", "mime_type": "image/png", "data": "<BASE64_SOURCE>" },
    {
      "type": "text",
      "text": "Decompose this scene into 4 pixel-registered, full-canvas PNG layers ordered back-to-front: Layer 0 is the complete opaque inpainted background; Layers 1-3 are foreground subjects isolated on transparent RGBA backgrounds. Keep exact framing, scale, and pixel coordinates; do NOT re-center or crop."
    }
  ],
  "response_modalities": ["text", "image"],
  "generation_config": { "thinking_level": "high" },
  "response_format": {
    "type": "image",
    "background": "auto",
    "mime_type": "image/png",
    "aspect_ratio": "16:9",
    "image_size": "1K"
  }
}
```

**3D Parallax Tip**: Render all layers full-bleed at slightly increasing scale (`1.08×` → `1.22×`) and translate each plane by different depth multipliers (`±20px` for Layer 0 up to `±150px` for foreground Layer 3) driven by pointer movement or camera animation.

### 3. Hard Mask-Based Editing (`image_metadata`)

Tag the base image with `reference_type: "base_image"` and a matching-dimension lossless black-and-white PNG mask (`#FFFFFF` = edit, `#000000` = preserve) with `reference_type: "mask"`.

```json
{
  "model": "gemini-nano-banana-3",
  "input": [
    {
      "type": "image",
      "mime_type": "image/png",
      "data": "<BASE64_BASE_PNG>",
      "annotations": [{ "type": "image_metadata", "reference_type": "base_image" }]
    },
    {
      "type": "image",
      "mime_type": "image/png",
      "data": "<BASE64_BW_MASK_PNG>",
      "annotations": [{ "type": "image_metadata", "reference_type": "mask" }]
    },
    { "type": "text", "text": "Replace the masked area with a glowing glass teapot." }
  ],
  "response_modalities": ["image"],
  "generation_config": { "thinking_level": "medium" },
  "response_format": { "type": "image", "mime_type": "image/png", "image_size": "2K" }
}
```

### 4. Editable Layered SVG (`task: "svg_layering"`)

Single-turn only (no `previous_interaction_id`, no tools; `thinking_level` `"medium"` or `"high"`). Returns both `image/svg+xml` (with editable `<g>` groups and `<text>` nodes) and a flattened PNG preview in `interaction.steps`.

```json
{
  "model": "gemini-nano-banana-3",
  "input": "Minimalist Bauhaus poster titled 'NANO BANANA 3' with geometric sun and bold typography.",
  "response_modalities": ["text", "image"],
  "generation_config": {
    "image_config": { "task": "svg_layering" },
    "thinking_level": "medium"
  },
  "response_format": { "type": "image", "aspect_ratio": "3:4", "image_size": "1K" }
}
```

### 5. Dense Visual Perception (3D Surface Normals, Depth, Segmentation)

Request lossless `mime_type: "image/png"` with `thinking_level: "high"` to avoid JPEG artifacts:
- **3D Surface Normals**: Ask for a pixel-aligned tangent-space RGB normal map (`X=R`, `Y=G`, `Z=B`, flat facing `#8080FF`), then compute real-time Lambertian + Blinn-Phong point-light relighting on an HTML5 Canvas (`dot(N, L)`).
- **Metric Depth Map**: Ask for continuous grayscale (`#FFFFFF` near, `#000000` far) with exact pixel alignment, then drive real-time 2.5D displacement parallax on Canvas.
- **Match the source aspect ratio**: set `aspect_ratio` to the supported ratio nearest the source image (`1:1`, `2:3`, `3:2`, `3:4`, `4:3`, `4:5`, `5:4`, `9:16`, `16:9`, `21:9`). A mismatched ratio returns a re-framed map that no longer lines up with the source pixels. The same applies to layer decomposition.
- **Dense Instance Segmentation**: Ask for vivid, solid, high-contrast flat color masks per object with crisp edges and no shading.

### 6. Direct Upscaling (`task: "upscale"`)

Pass **image-only** inputs (no text prompt, no tools) and **omit `aspect_ratio`**. Upscaling to `"8K"` requires a `>= 2K` source image.

```json
{
  "model": "gemini-nano-banana-3",
  "input": [{ "type": "image", "mime_type": "image/png", "data": "<BASE64_SOURCE>" }],
  "response_modalities": ["image"],
  "generation_config": { "image_config": { "task": "upscale" } },
  "response_format": { "type": "image", "image_size": "4K", "mime_type": "image/png" }
}
```

## BYOK Security Checklist (Static Deployments)

- Store the visitor's API key in `sessionStorage` by default (optional `localStorage` opt-in) and provide a one-click **Clear** button.
- Validate keys cheaply with `GET https://generativelanguage.googleapis.com/v1beta/models/gemini-nano-banana-3` (`x-goog-api-key`).
- Treat `svg_layering` output as untrusted before inlining it: parse with `DOMParser` (`image/svg+xml`), drop `<script>`, `<foreignObject>`, `<iframe>`/`<object>`/`<embed>` and animation elements, strip every `on*` attribute and any `javascript:` or external `href`/`src`. An inline SVG runs on the same origin that holds the visitor's key.
- Escape any user or model text (prompts, filenames, SVG `id`s) before building HTML strings, or use `textContent`.
- Never commit `.env` files, backend proxy keys, or hardcoded `AIza...` strings; audit with `grep -rnE "AIza[0-9A-Za-z_-]{20,}" .` before pushing.
