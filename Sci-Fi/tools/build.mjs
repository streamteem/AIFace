// Assembles modular src/*.js + src/page.html into runtime/index.html
// and runs `node --check` on the combined script bundle.
// Output stays inside this package — no machine-specific paths.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = path.join(root, "src");
const outHtml = path.join(root, "runtime", "index.html");

const shellPath = path.join(srcDir, "page.html");
if (!fs.existsSync(shellPath)) {
  console.error("Missing src/page.html at", shellPath);
  process.exit(1);
}

const jsFiles = fs
  .readdirSync(srcDir)
  .filter((f) => f.endsWith(".js"))
  .sort();

if (jsFiles.length === 0) {
  console.error("No src/*.js modules found in", srcDir);
  process.exit(1);
}

const parts = jsFiles.map((f) => {
  const full = path.join(srcDir, f);
  const body = fs.readFileSync(full, "utf8");
  return `// === MODULE: ${f} ===\n${body}`;
});

const bundle = `(function(){\n"use strict";\n${parts.join("\n\n")}\n})();`;

const tmpJs = path.join(os.tmpdir(), `scifi-ai-face-bundle-check-${process.pid}.js`);
fs.writeFileSync(tmpJs, bundle, "utf8");
try {
  execFileSync(process.execPath, ["--check", tmpJs], { stdio: "inherit" });
} finally {
  try {
    fs.unlinkSync(tmpJs);
  } catch (_) {}
}

const pageTemplate = fs.readFileSync(shellPath, "utf8");
const marker = "/* __SCIFI_AI_FACE_BUNDLE__ */";
if (!pageTemplate.includes(marker)) {
  console.error(`Template ${shellPath} does not contain marker: ${marker}`);
  process.exit(1);
}

fs.mkdirSync(path.dirname(outHtml), { recursive: true });
const finalHtml = pageTemplate.replace(marker, () => bundle);
fs.writeFileSync(outHtml, finalHtml, "utf8");

console.log(
  `[build] Assembled ${jsFiles.length} modules (${jsFiles.join(", ")}) -> runtime/index.html (${(finalHtml.length / 1024).toFixed(1)} KB, syntax OK)`
);
