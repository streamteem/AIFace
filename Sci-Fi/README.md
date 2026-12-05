# Sci-Fi AI Face

A standalone, zero-dependency talking sci-fi avatar for AI coding agents. It draws an articulated 3D-projected face in HTML5 Canvas and speaks short chat summaries with synchronized 22-viseme lip animation.

Everything runs locally on `127.0.0.1`. No Python, no npm install, no accounts, no network calls for speech.

## Requirements

- **Node.js 20+**
- **Windows:** built-in voices (OneCore / SAPI)
- **macOS:** system `say` + `afconvert` (included with the OS)
- **Linux:** `espeak-ng` (for example `sudo apt install espeak-ng`)

Windows is the primary verified platform. macOS and Linux voice paths are included; lip timing there is estimated from the audio envelope.

## Quick start

From this `Sci-Fi` folder:

```powershell
node runtime/speak.js --text "Here is a short summary of what changed."
```

Open the URL printed in the JSON (`http://127.0.0.1:8795/` by default) in your agent’s side browser or preview panel if it has one, otherwise in your default browser.

Optional:

```powershell
node runtime/speak.js --open-only
node runtime/speak.js --style glowing-3d-explainer --text "Particle mode is online."
node runtime/speak.js --stop-server
```

Override the default port (`8795`) with `AI_FACE_PORT` or `SCIFI_FACE_PORT` if needed:

```powershell
$env:AI_FACE_PORT = "8870"
node runtime/speak.js --open-only
```

See [`QUICK-START.md`](QUICK-START.md) and [`SKILL.md`](SKILL.md) for the full agent workflow, styles, particle modes, and vocal FX presets.

## What’s included

```text
Sci-Fi/
  SKILL.md              Agent skill instructions (Cursor, Claude Code, Codex, etc.)
  QUICK-START.md        Human-oriented getting started
  package.json
  runtime/              Ready-to-run local server + CLI + TTS adapters
  src/                  Modular Canvas/JS sources
  tools/build.mjs       Rebuilds runtime/index.html from src/
```

Rebuild after editing `src/`:

```powershell
node tools/build.mjs
```

## Styles

| Key | Style id | Look |
| --- | --- | --- |
| `1` | `holographic-scifi` | Neon cyan/magenta hologram with a Phosphorus-15 brain atom |
| `2` | `glowing-3d-explainer` | Gold/cobalt particle head with live FX3D modes (`P` to cycle) |
| `3` | `retro-futurism` | 1960s space-age gouache/airbrush chrome |

## Privacy & runtime state

The server writes only under this package’s `state/` folder (settings, latest utterance, wav). That folder is gitignored. Do not commit it.

## License

`UNLICENSED` in `package.json` until you choose a public license for this folder.
