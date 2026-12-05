---
name: scifi-ai-face
description: Opens a standalone futuristic sci-fi virtual AI face beside chat and speaks a concise summary of the AI agent's response with synchronized 22-viseme lip and facial animation. Supports three live-switchable styles (holographic-scifi, glowing-3d-explainer, retro-futurism), Web Audio sci-fi vocal FX, and an Auto-Speak Summaries toggle. Use when the user mentions the sci-fi face, AI face, virtual avatar, hologram face, asks to speak or read out a chat summary, or toggles auto-speaking summaries.
---

# Sci-Fi AI Face (`scifi-ai-face`)

A standalone, zero-Python, zero-npm-dependency virtual AI companion that renders an articulated 3D-projected futuristic face in HTML5 Canvas 2D and speaks concise summaries of your chat responses in tight 22-viseme lip-sync.

Below, **the skill folder** means the folder that contains this `SKILL.md`. Run every command from there (or use its full path).

> **Isolation Rule:** Keep runtime files inside this skill folder. Never write `scifi-ai-face` state into another project repository; all settings, utterances, and wavs stay in this folder's `state/` directory (gitignored).

---

## 1. How to Craft the Spoken Summary

Never feed raw markdown, code blocks, tables, or long file paths into speech synthesis. Distill your chat reply into **1 to 4 natural, conversational sentences** (~20–75 words):
- Strip backticks, markdown headers, bullet symbols, URLs, and raw file system paths (say *"the design contract"* or *"the server script"* instead of a concrete file path).
- Summarize **what changed, the key takeaway, and any decision needed from the user**.

---

## 2. Commands (`runtime/speak.js`)

Run via your tool's shell/terminal command runner:

```powershell
node runtime/speak.js --text "<plain spoken summary>"
```

### Optional Flags
- `--style <id>` — Switch live between the three graphic styles (via the compact `Style` dropdown or keys `1`–`3`):
  - `holographic-scifi` *(default)*: Neon cyan (`#29e3ff`) & magenta wireframe/facets with a translucent crystal cranium housing an animated 3D **Phosphorus-15 (`³¹₁₅P`)** cerebral atom (`2 · 8 · 5` electron shells, `15p + 16n` tumbling nucleus, cortical synapse tendrils that accelerate when speaking), HUD brackets, waveform telemetry, scanlines, 0.25s glitch transition.
  - `glowing-3d-explainer`: 3D surface-normal shaded gold (`#ffd447`) & electric-cobalt (`#4da8ff`) particle head with **5 live-switchable `FX3D` particle modes** (via `--particle-mode`, dropdown, or key `P`): `all` (*Full Neural Astrolabe*), `neural-connectome` (*Living 3D Neural Connectome* geodesic web + speech/optic sparks), `vortex-swarm` (*Fluid Particle Swarm & Vocal Ripples* spherical mouth shockwaves + helical neck vortex + rising crown embers), `brain-nebula` (*Bioluminescent Two-Hemisphere Brain Cloud* lighting up Broca's & Wernicke's speech zones), and `astrolabe-rings` (*3D Gyroscopic Astrolabe Rings & Parallax Starfield* passing behind/in front of the head).
  - `retro-futurism`: 1960s space-age gouache & airbrush chrome planes in teal, cream (`#fff3dc`), and orange (`#ff8a1f`), halftone grain, RGB fringe, 0.45s circular iris wipe.
- `--particle-mode <mode>` — Select the 3D particle FX mode for `glowing-3d-explainer`: `all` *(default)*, `neural-connectome`, `vortex-swarm`, `brain-nebula`, or `astrolabe-rings`.
- `--voice "<name>"` — Unlocks both Windows OneCore voices (`"Microsoft George"`, `"Microsoft Mark"`, `"Microsoft Susan"`, `"Microsoft Zira"`, `"Microsoft Hazel"`, `"Microsoft David"`) and SAPI5 Desktop voices (`"Microsoft Zira Desktop"`, `"Microsoft Hazel Desktop"`, `"Microsoft David Desktop"`), rendered at `44.1 kHz` with SSML prosody contouring.
- `--fx <preset>` — Select the in-browser Web Audio vocal mastering preset:
  - `retro-comms` *(default — `FX: Retro Tape`)*: 1960s analog tape saturation, console EQ, `92 ms` damped tape slap-echo, and studio room ambience.
  - `studio-warm` (`FX: Studio Warm`): Warm `175 Hz` chest EQ, `3.15 kHz` subtractive de-box cut, `6.4 kHz` de-esser, `4x` oversampled tube harmonic exciter, `3.2:1` broadcast compressor, and procedural `0.38s` stereo velvet-room convolution reverb.
  - `hologram` (`FX: Hologram AI`): Warm chest EQ + de-box cut + tube harmonic sheen + stereo L/R Haas micro-widener + procedural `0.64s` crystalline chamber reverb (zero mono comb-ringing).
  - `clean` (`FX: Clean / Dry`): Unprocessed dry voice.
- `--scifi-fx <on|off>` — Shorthand alias (`on` -> `retro-comms`, `off` -> `clean`).
- `--auto-speak <on|off>` — Enable/disable persistent Auto-Speak Summaries mode (`state/settings.json`).
- `--if-auto --text "<summary>"` — Speaks **only** if `autoSpeak` is currently `true` in `state/settings.json` (exits in `< 20 ms` with `{"skipped":true}` if the operator toggled Auto-Speak OFF on the page).
- `--open-only` — Starts/checks the local server and returns `{ url, needsBrowserOpen, settings }` without speaking yet.
- `--stop` — Immediately stops active speech playback.
- `--stop-server` — Shuts down the background Node server (`serve.js`).

---

## 3. Workflow on Every Invocation

1. **Run `speak.js`** (with `--text "..."` or `--open-only`) and parse its single-line JSON stdout:
   ```json
   {"ok":true,"url":"http://127.0.0.1:8795/","connectedClients":0,"needsBrowserOpen":true,"durationMs":4120,"visemeCount":54,"wordCount":14,"settings":{"style":"holographic-scifi","autoSpeak":false}}
   ```
2. **Open the Browser Panel Only When Needed:**
   - Check `needsBrowserOpen` in the JSON output.
   - If `needsBrowserOpen` is `true`, open `url` in your tool's built-in side browser or preview panel if it has one (otherwise in the user's default web browser) so it appears beside chat. When the tab connects to `/events`, it automatically plays any utterance generated within the last 20 seconds.
   - If `needsBrowserOpen` is `false`, an open tab already received the live SSE push and is speaking in sync — do **not** reload the tab (reloading interrupts transitions and audio).
3. **Respect `Auto-Speak Summaries`:**
   - If `settings.autoSpeak` is `true` (or the user asked to auto-speak summaries), end subsequent substantive turns in this chat by running:
     ```powershell
     node runtime/speak.js --if-auto --text "<1-3 sentence summary>"
     ```
   - If the user clicks `Auto-Speak: OFF` on the avatar HUD, `--if-auto` automatically detects `autoSpeak: false` in `state/settings.json` and skips speaking.
