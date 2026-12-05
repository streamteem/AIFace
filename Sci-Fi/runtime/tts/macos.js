// macOS voice engine: /usr/bin/say -> AIFF, /usr/bin/afconvert -> 44.1 kHz mono WAV.
// Both tools ship with every macOS. No downloads, no packages.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ensure44100Mono } from "./wav.js";
import { buildTimeline } from "./timing.js";

// Novelty voices that make poor narrators. Zarvox and Ralph stay: they suit a sci-fi face.
const NOVELTY = new Set([
  "Albert", "Bad News", "Bahh", "Bells", "Boing", "Bubbles", "Cellos", "Good News",
  "Jester", "Organ", "Superstar", "Trinoids", "Whisper", "Wobble"
]);
const PREFERRED = ["Daniel", "Alex", "Samantha", "Karen", "Moira", "Tessa", "Fred"];

/** Parse `say -v ?` output: "Name   en_US    # sample sentence". */
export function parseSayVoices(stdout, { allLanguages = false } = {}) {
  const voices = [];
  for (const line of String(stdout).split(/\r?\n/)) {
    const m = line.match(/^(.+?)\s+([A-Za-z]{2,3}[_-][A-Za-z0-9]+)\s+#/);
    if (!m) continue;
    const name = m[1].trim();
    const culture = m[2].replace("_", "-");
    if (NOVELTY.has(name)) continue;
    if (!allLanguages && !/^en/i.test(culture)) continue;
    voices.push({ name, culture, gender: "", engine: "say" });
  }
  const rank = (v) => {
    const i = PREFERRED.indexOf(v.name);
    return i >= 0 ? i : 50;
  };
  return voices.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export function createMacEngine({ run, allLanguages = process.env.SCIFI_FACE_ALL_VOICES === "1" }) {
  let cached = null;

  async function listVoices() {
    if (cached) return cached;
    const { stdout } = await run("say", ["-v", "?"], { timeout: 15000 });
    cached = parseSayVoices(stdout, { allLanguages });
    return cached;
  }

  async function resolveVoice(requested) {
    const voices = await listVoices();
    if (voices.length === 0) throw new Error("No macOS voices found. Open System Settings > Accessibility > Spoken Content to install one.");
    const want = String(requested || "").trim();
    if (want && want !== "auto") {
      const exact = voices.find((v) => v.name.toLowerCase() === want.toLowerCase());
      if (exact) return exact;
      const part = voices.find((v) => v.name.toLowerCase().includes(want.toLowerCase()));
      if (part) return part;
    }
    return voices[0];
  }

  async function synthesize({ text, voice, rate, outWav }) {
    const v = await resolveVoice(voice);
    const clamped = Math.max(-6, Math.min(6, Math.round(Number(rate) || 0)));
    const wpm = Math.round(175 * (1 + clamped * 0.06));
    const id = `scifi-${process.pid}-${Date.now()}`;
    const txt = path.join(os.tmpdir(), `${id}.txt`);
    const aiff = path.join(os.tmpdir(), `${id}.aiff`);
    const raw = path.join(os.tmpdir(), `${id}.wav`);
    try {
      fs.writeFileSync(txt, text, "utf8");
      await run("say", ["-v", v.name, "-r", String(wpm), "-f", txt, "-o", aiff], { timeout: 60000 });
      await run("afconvert", ["-f", "WAVE", "-d", "LEI16@44100", "-c", "1", aiff, raw], { timeout: 30000 });
      const { wav, samples, durationMs } = ensure44100Mono(fs.readFileSync(raw));
      fs.mkdirSync(path.dirname(outWav), { recursive: true });
      fs.writeFileSync(outWav, wav);
      const { words, visemes } = buildTimeline(text, samples, 44100, durationMs);
      return {
        ok: true, voice: v.name, engine: "say", rate: clamped, sampleRate: 44100,
        durationMs, wavBytes: wav.length, visemes, words
      };
    } finally {
      for (const f of [txt, aiff, raw]) { try { fs.unlinkSync(f); } catch (_) {} }
    }
  }

  return { name: "macos-say", listVoices, synthesize, defaultVoiceName: async () => (await resolveVoice("")).name };
}
