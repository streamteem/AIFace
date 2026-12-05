// Tiny promise wrapper over execFile. Engines receive this as `run` so tests can inject a fake.
import { execFile } from "node:child_process";

/** run(cmd, args, { timeout }) -> Promise<{ stdout, stderr }>. Rejects with a readable Error. */
export function run(cmd, args = [], opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      cmd,
      args,
      { windowsHide: true, maxBuffer: 32 * 1024 * 1024, timeout: opts.timeout ?? 60000, encoding: "utf8" },
      (err, stdout, stderr) => {
        if (err) {
          const e = new Error(String(stderr || "").trim() || err.message);
          e.code = err.code;
          e.cmd = cmd;
          return reject(e);
        }
        resolve({ stdout: String(stdout || ""), stderr: String(stderr || "") });
      }
    );
  });
}
