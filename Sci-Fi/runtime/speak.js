// Fast zero-dependency CLI for triggering the scifi-ai-face skill from any AI coding agent.
// Examples:
//   node runtime/speak.js --text "Here is a summary of what changed."
//   node runtime/speak.js --if-auto --text "Updated the tests and verified the build."
//   node runtime/speak.js --open-only --style glowing-3d-explainer
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const runtimeDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(runtimeDir, "..");
const stateDir = path.join(skillRoot, "state");
const serveScript = path.join(runtimeDir, "serve.js");
const serverJsonPath = path.join(stateDir, "server.json");
const settingsJsonPath = path.join(stateDir, "settings.json");

function parseArgs(argv) {
  const opts = {
    text: "",
    textFile: "",
    style: undefined,
    particleMode: undefined,
    voice: undefined,
    rate: undefined,
    fxPreset: undefined,
    sciFiFx: undefined,
    autoSpeak: undefined,
    ifAuto: false,
    openOnly: false,
    stopSpeech: false,
    stopServer: false
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--text" && i + 1 < argv.length) opts.text = argv[++i];
    else if (a === "--text-file" && i + 1 < argv.length) opts.textFile = argv[++i];
    else if (a === "--style" && i + 1 < argv.length) opts.style = argv[++i];
    else if (a === "--particle-mode" && i + 1 < argv.length) opts.particleMode = argv[++i].toLowerCase();
    else if (a === "--voice" && i + 1 < argv.length) opts.voice = argv[++i];
    else if (a === "--rate" && i + 1 < argv.length) opts.rate = Number(argv[++i]);
    else if (a === "--fx" && i + 1 < argv.length) opts.fxPreset = argv[++i].toLowerCase();
    else if (a === "--scifi-fx" && i + 1 < argv.length) {
      const v = argv[++i].toLowerCase();
      opts.sciFiFx = v === "1" || v === "true" || v === "on";
    } else if (a === "--auto-speak" && i + 1 < argv.length) {
      const v = argv[++i].toLowerCase();
      opts.autoSpeak = v === "1" || v === "true" || v === "on";
    } else if (a === "--if-auto") opts.ifAuto = true;
    else if (a === "--open-only" || a === "--status") opts.openOnly = true;
    else if (a === "--stop") opts.stopSpeech = true;
    else if (a === "--stop-server") opts.stopServer = true;
  }
  return opts;
}

function readJsonSafe(filePath) {
  try {
    if (fs.existsSync(filePath)) return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_) {}
  return null;
}

async function fetchJson(url, options = {}, timeoutMs = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    const data = await res.json();
    return { status: res.status, data };
  } finally {
    clearTimeout(t);
  }
}

function preferredPort() {
  const envPortRaw = process.env.AI_FACE_PORT ?? process.env.SCIFI_FACE_PORT;
  if (envPortRaw !== undefined && envPortRaw !== "") {
    const n = Number(envPortRaw);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return 8795;
}

async function getRunningServer() {
  const info = readJsonSafe(serverJsonPath);
  const candidates = [];
  if (info?.url) candidates.push(info.url);
  const port = preferredPort();
  if (port > 0) candidates.push(`http://127.0.0.1:${port}/`);
  for (const base of [...new Set(candidates)]) {
    try {
      const healthUrl = new URL("/health", base).toString();
      const { status, data } = await fetchJson(healthUrl, {}, 900);
      if (status === 200 && data?.ok) return data;
    } catch (_) {}
  }
  return null;
}

async function ensureServerRunning() {
  let health = await getRunningServer();
  if (health) return health;

  fs.mkdirSync(stateDir, { recursive: true });
  const childEnv = { ...process.env };
  if (childEnv.AI_FACE_PORT === undefined && childEnv.SCIFI_FACE_PORT === undefined) {
    childEnv.SCIFI_FACE_PORT = String(preferredPort());
  }
  const child = spawn(process.execPath, [serveScript], {
    detached: true,
    windowsHide: true,
    stdio: "ignore",
    env: childEnv
  });
  child.unref();

  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 120));
    health = await getRunningServer();
    if (health) return health;
  }
  throw new Error("Timed out waiting for scifi-ai-face local server to start.");
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));

  if (opts.stopServer) {
    const running = await getRunningServer();
    if (!running) {
      console.log(JSON.stringify({ ok: true, alreadyStopped: true }));
      return;
    }
    await fetchJson(new URL("/shutdown", running.url).toString(), { method: "POST" }, 2000).catch(() => {});
    const stopDeadline = Date.now() + 2500;
    while (Date.now() < stopDeadline) {
      await new Promise((r) => setTimeout(r, 80));
      if (!(await getRunningServer())) break;
    }
    console.log(JSON.stringify({ ok: true, stoppedPid: running.pid }));
    return;
  }

  // Fast exit for --if-auto when autoSpeak is off on disk and no settings mutation requested
  if (opts.ifAuto && opts.autoSpeak === undefined) {
    const saved = readJsonSafe(settingsJsonPath);
    if (!saved || !saved.autoSpeak) {
      console.log(JSON.stringify({ ok: true, skipped: true, reason: "autoSpeakOff" }));
      return;
    }
  }

  const health = await ensureServerRunning();
  const baseUrl = health.url;

  if (opts.stopSpeech) {
    await fetchJson(new URL("/stop", baseUrl).toString(), { method: "POST" }, 3000);
    console.log(JSON.stringify({ ok: true, stoppedSpeech: true, url: baseUrl }));
    return;
  }

  const settingsPatch = {};
  if (opts.style !== undefined) settingsPatch.style = opts.style;
  if (opts.particleMode !== undefined) settingsPatch.particleMode = opts.particleMode;
  if (opts.voice !== undefined) settingsPatch.voice = opts.voice;
  if (opts.rate !== undefined && Number.isFinite(opts.rate)) settingsPatch.rate = opts.rate;
  if (opts.fxPreset !== undefined) settingsPatch.fxPreset = opts.fxPreset;
  if (opts.sciFiFx !== undefined) settingsPatch.sciFiFx = opts.sciFiFx;
  if (opts.autoSpeak !== undefined) settingsPatch.autoSpeak = opts.autoSpeak;

  if (opts.openOnly) {
    let settings = health.settings;
    if (Object.keys(settingsPatch).length > 0) {
      const r = await fetchJson(new URL("/settings", baseUrl).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsPatch)
      });
      settings = r.data.settings;
    }
    console.log(
      JSON.stringify({
        ok: true,
        url: baseUrl,
        connectedClients: health.connectedClients,
        needsBrowserOpen: health.connectedClients === 0,
        settings
      })
    );
    return;
  }

  let spokenText = opts.text;
  if (!spokenText && opts.textFile) {
    spokenText = fs.readFileSync(opts.textFile, "utf8");
  }
  if (!spokenText && !process.stdin.isTTY) {
    spokenText = fs.readFileSync(0, "utf8");
  }
  spokenText = String(spokenText || "").trim();

  if (!spokenText) {
    throw new Error("Pass --text \"...\", --text-file <path>, or --open-only.");
  }

  const { status, data } = await fetchJson(
    new URL("/speak", baseUrl).toString(),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...settingsPatch,
        ifAuto: opts.ifAuto,
        text: spokenText
      })
    },
    30000
  );

  if (status !== 200 || !data?.ok) {
    throw new Error(data?.error || `HTTP ${status} from /speak`);
  }

  console.log(JSON.stringify(data));
}

main().catch((err) => {
  console.error(JSON.stringify({ ok: false, error: err?.message || String(err) }));
  process.exit(1);
});
