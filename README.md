# Nano Banana 3 — Live Capabilities Studio (BYOK)

**[Try it live → https://yasind24.github.io/nano-banana-3-studio/](https://yasind24.github.io/nano-banana-3-studio/)**

An interactive, 100% client-side **Bring Your Own Key (BYOK)** showcase for Google's **`gemini-nano-banana-3`** image generation and visual perception model.

## Live Capabilities Included

1. **Alpha Studio (`background: "transparent"`)** — Native RGBA PNG generation with zero halo, live backdrop switcher (checkerboard, obsidian, white, aurora, mock UI card), and stateful multi-turn editing (`previous_interaction_id`).
2. **3D Layer Stack (Registered Layer Decomposition)** — Splits a scene into 3–5 pixel-registered full-canvas RGBA layers in a single call, rendered in an interactive **3D exploded isometric stack** with drag-to-orbit and live mouse parallax.
3. **Surgical Mask (Hard Mask-Based Editing)** — Brush directly onto an image to paint a lossless `image_metadata` hard mask, replacing only the masked region with a Before/After split-wipe comparison.
4. **Editable SVG (`task: "svg_layering"`)** — Generates layered `image/svg+xml` + flattened PNG preview with live inline `<text>` editing and `<g>` layer group toggles.
5. **3D Perception (Normals / Depth / Segmentation)** — Extracts pixel-aligned 3D surface normals, metric depth maps, or dense instance segmentation, powering **real-time mouse-driven 3D flashlight relighting** and **2.5D depth parallax**.
6. **Hyper-Upscale (`task: "upscale"`)** — Direct image-only upscaling (`2K` / `4K` / `8K`) with a 4× split magnifying loupe.

## Install as an Agent Skill

This repository also ships as a reusable **Agent Skill** ([`skills/nano-banana-3-studio/SKILL.md`](./skills/nano-banana-3-studio/SKILL.md)) so AI coding agents can build Nano Banana 3 apps (alpha RGBA, 3D layer decomposition, hard masks, editable SVG, 3D perception relighting/depth, 4K/8K upscale, and zero-secret BYOK deployments):

```sh
npx skills add Yasind24/nano-banana-3-studio
```

## Privacy & Security (Zero Secrets)

- **100% static site** — no backend server, no embedded keys, no secrets in git.
- Visitors enter their own paid-tier Gemini API key (`AIza...`), stored only in their browser (`sessionStorage` by default, or optional `localStorage`) and sent directly to `https://generativelanguage.googleapis.com/v1beta/interactions`.
- Generated and uploaded images in the gallery are saved only in the visitor's browser (IndexedDB, up to 40, newest first) so they survive reloads. They are never uploaded anywhere, and can be deleted one by one or with **Clear all**.
