// Picks the offline voice engine for this operating system.
// Every engine returns the same shape from synthesize():
//   { ok, voice, engine, rate, sampleRate: 44100, durationMs, wavBytes, visemes:[{ms,d,v}], words:[{ms,i,l,t}] }
import { run as defaultRun } from "./exec.js";
import { createWindowsEngine } from "./windows.js";
import { createMacEngine } from "./macos.js";
import { createLinuxEngine } from "./linux.js";

export function selectEngine({ platform = process.platform, psScript, run = defaultRun } = {}) {
  if (platform === "win32") return createWindowsEngine({ psScript });
  if (platform === "darwin") return createMacEngine({ run });
  if (platform === "linux") return createLinuxEngine({ run });
  return {
    name: "unsupported",
    listVoices: async () => [],
    synthesize: async () => {
      throw new Error(`No offline voice engine for platform "${platform}". Supported: Windows, macOS, Linux (espeak-ng).`);
    },
    defaultVoiceName: async () => ""
  };
}
