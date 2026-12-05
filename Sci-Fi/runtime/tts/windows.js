// Windows voice engine: wraps the existing tts-viseme.ps1 (OneCore + SAPI5, real word and viseme events).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";

export function createWindowsEngine({ psScript }) {
  let cached = null;

  function runPowerShellJson(args) {
    return new Promise((resolve, reject) => {
      execFile(
        "powershell.exe",
        ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", psScript, ...args],
        { windowsHide: true, maxBuffer: 16 * 1024 * 1024, timeout: 30000 },
        (err, stdout, stderr) => {
          const lines = String(stdout || "").trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          const last = lines[lines.length - 1] || "";
          if (last.startsWith("{")) {
            try {
              const parsed = JSON.parse(last);
              if (!parsed.ok) return reject(new Error(parsed.error || "TTS script returned ok=false"));
              return resolve(parsed);
            } catch (_) {}
          }
          if (err) return reject(new Error(String(stderr || "").trim() || err.message));
          reject(new Error(`Unexpected TTS output: ${stdout || stderr}`));
        }
      );
    });
  }

  async function listVoices() {
    if (cached) return cached;
    const res = await runPowerShellJson(["-ListVoices"]);
    cached = Array.isArray(res.voices) ? res.voices : [];
    return cached;
  }

  async function synthesize({ text, voice, rate, outWav }) {
    const tmpText = path.join(os.tmpdir(), `scifi-${process.pid}-${Date.now()}.txt`);
    try {
      fs.writeFileSync(tmpText, text, "utf8");
      const voiceArg = voice && voice !== "auto" ? voice : "";
      return await runPowerShellJson(["-TextFile", tmpText, "-OutWav", outWav, "-Voice", voiceArg, "-Rate", String(rate)]);
    } finally {
      try { fs.unlinkSync(tmpText); } catch (_) {}
    }
  }

  return {
    name: "windows-sapi",
    listVoices,
    synthesize,
    defaultVoiceName: async () => {
      const v = await listVoices();
      return (v.find((x) => x.name === "Microsoft George") || v[0] || {}).name || "";
    }
  };
}
