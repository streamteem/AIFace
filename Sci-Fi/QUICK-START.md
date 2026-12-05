# Quick Start — Sci-Fi AI Face

## 1. Prerequisites

- Node.js 20 or newer on your PATH (`node -v`)
- Speakers or headphones

## 2. Speak once

In a terminal, from this `Sci-Fi` folder:

```powershell
node runtime/speak.js --text "Build finished. Tests passed. Ready for your review."
```

You get one line of JSON. Open `url` (usually `http://127.0.0.1:8795/`) beside chat if `needsBrowserOpen` is `true`.

## 3. Use it from an AI agent

Point the agent at [`SKILL.md`](SKILL.md). On each substantive reply it should:

1. Distill 1–4 spoken sentences (no markdown, paths, or code).
2. Run `node runtime/speak.js --text "..."` from this folder.
3. Open the browser panel only when `needsBrowserOpen` is `true`.

For auto summaries after the user enables Auto-Speak on the page:

```powershell
node runtime/speak.js --if-auto --text "<short summary>"
```

## 4. Try the three looks

```powershell
node runtime/speak.js --style holographic-scifi --text "Hologram online."
node runtime/speak.js --style glowing-3d-explainer --particle-mode neural-connectome --text "Particle neural web online."
node runtime/speak.js --style retro-futurism --text "Retro chrome online."
```

Or use keys `1` / `2` / `3` on the page. Press `P` to cycle 3D particle modes. Press `O` or `H` to hide or show the options panel.

## 5. Stop the local server

```powershell
node runtime/speak.js --stop-server
```

## 6. Rebuild from source (optional)

```powershell
node tools/build.mjs
```

That rewrites `runtime/index.html` from `src/` and syntax-checks the bundle. No install step and no writes outside this folder.
