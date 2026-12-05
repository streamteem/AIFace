// Linux voice engine: espeak-ng (or espeak) writes a WAV directly; we upsample to 44.1 kHz.
// Install once with the distro package manager, for example: sudo apt install espeak-ng
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensure44100Mono } from "./wav.js";
import { buildTimeline } from "./timing.js";

const INSTALL_HINT =
  "No offline voice found. Install espeak-ng (Debian/Ubuntu: sudo apt install espeak-ng; Fedora: sudo dnf install espeak-ng; Arch: sudo pacman -S espeak-ng).";

/** Parse `espeak-ng --voices=en`: "Pty Language Age/Gender VoiceName File Other". */
export function parseEspeakVoices(stdout) {
  const voices = [];
  for (const line of String(stdout).split(/\r?\n/).slice(1)) {
    const c = line.trim().split(/\s+/);
    if (c.length < 5 || !/^\d+$/.test(c[0])) continue;
    const lang = c[1];
    const gender = (c[2].split("/")[1] || "").toUpperCase();
    const pretty = c[3].replace(/_/g, " ");
    voices.push({ name: pretty, culture: lang, gender, engine: "espeak", id: lang });
  }
  // Add two variants of the main English voices so there is some choice of timbre.
  const extra = [];
  for (const base of voices.filter((v) => v.id === "en-us" || v.id === "en-gb")) {
    extra.push({ ...base, name: `${base.name} (male 3)`, gender: "M", id: `${base.id}+m3` });
    extra.push({ ...base, name: `${base.name} (female 3)`, gender: "F", id: `${base.id}+f3` });
  }
  const all = [...voices, ...extra];
  const rank = (v) => (v.id === "en-gb" ? 0 : v.id === "en-gb+m3" ? 1 : v.id === "en-us" ? 2 : 10);
  return all.sort((a, b) => rank(a) - rank(b));
}

export function createLinuxEngine({ run }) {
  let bin = null;
  let cached = null;

  async function findBinary() {
    if (bin) return bin;
    for (const candidate of ["espeak-ng", "espeak"]) {
      try {
        await run(candidate, ["--version"], { timeout: 5000 });
        bin = candidate;
        return bin;
      } catch (_) {}
    }
    throw new Error(INSTALL_HINT);
  }

  async function listVoices() {
    if (cached) return cached;
    const b = await findBinary();
    const { stdout } = await run(b, ["--voices=en"], { timeout: 10000 });
    cached = parseEspeakVoices(stdout);
    return cached;
  }

  async function resolveVoice(requested) {
    const voices = await listVoices();
    if (voices.length === 0) throw new Error(INSTALL_HINT);
    const want = String(requested || "").trim().toLowerCase();
    if (want && want !== "auto") {
      const hit = voices.find((v) => v.name.toLowerCase() === want || v.id === want) ||
        voices.find((v) => v.name.toLowerCase().includes(want));
      if (hit) return hit;
    }
    return voices[0];
  }

  async function synthesize({ text, voice, rate, outWav }) {
    const b = await findBinary();
    const v = await resolveVoice(voice);
    const clamped = Math.max(-6, Math.min(6, Math.round(Number(rate) || 0)));
    const wpm = Math.round(175 * (1 + clamped * 0.06));
    const id = `scifi-${process.pid}-${Date.now()}`;
    const txt = path.join(os.tmpdir(), `${id}.txt`);
    const raw = path.join(os.tmpdir(), `${id}.wav`);
    try {
      fs.writeFileSync(txt, text, "utf8");
      await run(b, ["-v", v.id, "-s", String(wpm), "-f", txt, "-w", raw], { timeout: 60000 });
      const { wav, samples, durationMs } = ensure44100Mono(fs.readFileSync(raw));
      fs.mkdirSync(path.dirname(outWav), { recursive: true });
      fs.writeFileSync(outWav, wav);
      const { words, visemes } = buildTimeline(text, samples, 44100, durationMs);
      return {
        ok: true, voice: v.name, engine: "espeak", rate: clamped, sampleRate: 44100,
        durationMs, wavBytes: wav.length, visemes, words
      };
    } finally {
      for (const f of [txt, raw]) { try { fs.unlinkSync(f); } catch (_) {} }
    }
  }

  return { name: "linux-espeak", listVoices, synthesize, defaultVoiceName: async () => (await resolveVoice("")).name };
}
