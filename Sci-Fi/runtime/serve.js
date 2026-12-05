// Persistent zero-dependency HTTP + SSE server for scifi-ai-face.
// Uses only built-in Node v20+ modules + the operating system's own voices
// (Windows System.Speech, macOS say, Linux espeak-ng) through runtime/tts/.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { selectEngine } from "./tts/index.js";
import { fileURLToPath } from "node:url";

const runtimeDir = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(runtimeDir, "..");
const stateDir = path.join(skillRoot, "state");
const indexPath = path.join(runtimeDir, "index.html");
const psScript = path.join(runtimeDir, "tts-viseme.ps1");
const engine = selectEngine({ psScript });

const serverJsonPath = path.join(stateDir, "server.json");
const settingsJsonPath = path.join(stateDir, "settings.json");
const utteranceJsonPath = path.join(stateDir, "utterance.json");
const wavPath = path.join(stateDir, "latest.wav");

fs.mkdirSync(stateDir, { recursive: true });

const VALID_STYLES = new Set([
  "holographic-scifi",
  "glowing-3d-explainer",
  "retro-futurism"
]);

const VALID_FX_PRESETS = new Set([
  "retro-comms",
  "studio-warm",
  "hologram",
  "clean"
]);

const VALID_PARTICLE_MODES = new Set([
  "all",
  "neural-connectome",
  "vortex-swarm",
  "brain-nebula",
  "astrolabe-rings"
]);

const DEFAULT_SETTINGS = {
  style: "holographic-scifi",
  particleMode: "all",
  voice: "auto",
  rate: 0,
  fxPreset: "retro-comms",
  sciFiFx: true,
  autoSpeak: false
};

function readJsonSafe(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    }
  } catch (_) {}
  return fallback;
}

function writeJsonAtomic(filePath, data) {
  const tmp = `${filePath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, filePath);
}

let settings = { ...DEFAULT_SETTINGS, ...readJsonSafe(settingsJsonPath, {}) };
if (!VALID_STYLES.has(settings.style)) settings.style = DEFAULT_SETTINGS.style;
if (!VALID_PARTICLE_MODES.has(settings.particleMode)) settings.particleMode = DEFAULT_SETTINGS.particleMode;
if (!VALID_FX_PRESETS.has(settings.fxPreset)) {
  settings.fxPreset = settings.sciFiFx === false ? "clean" : DEFAULT_SETTINGS.fxPreset;
}
settings.sciFiFx = settings.fxPreset !== "clean";
writeJsonAtomic(settingsJsonPath, settings);

let latestUtterance = readJsonSafe(utteranceJsonPath, null);
let cachedVoices = null;
const sseClients = new Set();
let synthQueue = Promise.resolve();
let serverUrl = "";

function broadcast(eventName, payload) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(msg);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

async function getVoices() {
  if (cachedVoices) return cachedVoices;
  cachedVoices = await engine.listVoices();
  return cachedVoices;
}

function applySettingsPatch(patch = {}) {
  let changed = false;
  if (typeof patch.style === "string" && VALID_STYLES.has(patch.style) && patch.style !== settings.style) {
    settings.style = patch.style;
    changed = true;
  }
  if (
    typeof patch.particleMode === "string" &&
    VALID_PARTICLE_MODES.has(patch.particleMode) &&
    patch.particleMode !== settings.particleMode
  ) {
    settings.particleMode = patch.particleMode;
    changed = true;
  }
  if (typeof patch.voice === "string" && patch.voice.trim() && patch.voice.trim() !== settings.voice) {
    settings.voice = patch.voice.trim();
    changed = true;
  }
  if (typeof patch.rate === "number" && Number.isFinite(patch.rate)) {
    const r = Math.max(-6, Math.min(6, Math.round(patch.rate)));
    if (r !== settings.rate) {
      settings.rate = r;
      changed = true;
    }
  }
  if (typeof patch.fxPreset === "string" && VALID_FX_PRESETS.has(patch.fxPreset)) {
    if (patch.fxPreset !== settings.fxPreset) {
      settings.fxPreset = patch.fxPreset;
      settings.sciFiFx = patch.fxPreset !== "clean";
      changed = true;
    }
  } else if (typeof patch.sciFiFx === "boolean" && patch.sciFiFx !== settings.sciFiFx) {
    settings.sciFiFx = patch.sciFiFx;
    settings.fxPreset = patch.sciFiFx ? "retro-comms" : "clean";
    changed = true;
  }
  if (typeof patch.autoSpeak === "boolean" && patch.autoSpeak !== settings.autoSpeak) {
    settings.autoSpeak = patch.autoSpeak;
    changed = true;
  }
  if (changed) {
    writeJsonAtomic(settingsJsonPath, settings);
    broadcast("settings", settings);
  }
  return settings;
}

function synthesizeUtterance(text, voiceOverride, rateOverride) {
  const job = synthQueue.then(async () => {
    const cleanText = String(text || "").replace(/\s+/g, " ").trim();
    if (!cleanText) throw new Error("Speech text cannot be empty.");

    const id = `utt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tmpWavFile = path.join(stateDir, `${id}.wav`);

    try {
      const voiceToUse = (voiceOverride || settings.voice || "").trim();
      const rateToUse = Number.isFinite(rateOverride) ? Math.round(rateOverride) : settings.rate;

      const tts = await engine.synthesize({
        text: cleanText,
        voice: voiceToUse,
        rate: rateToUse,
        outWav: tmpWavFile
      });

      try {
        if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);
      } catch (_) {}
      fs.renameSync(tmpWavFile, wavPath);

      const utterance = {
        id,
        createdAt: new Date().toISOString(),
        text: cleanText,
        voice: tts.voice,
        rate: tts.rate,
        durationMs: tts.durationMs,
        wavBytes: tts.wavBytes,
        audioUrl: `/audio/latest.wav?id=${encodeURIComponent(id)}`,
        visemes: tts.visemes || [],
        words: tts.words || []
      };

      latestUtterance = utterance;
      writeJsonAtomic(utteranceJsonPath, utterance);
      broadcast("utterance", { utterance, settings });
      return utterance;
    } finally {
      try { if (fs.existsSync(tmpWavFile)) fs.unlinkSync(tmpWavFile); } catch (_) {}
    }
  });

  synthQueue = job.catch(() => {});
  return job;
}

async function readBodyJson(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 256 * 1024) throw new Error("Request payload too large");
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url || "/", "http://127.0.0.1");

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    res.end();
    return;
  }

  try {
    if (req.method === "GET" && (u.pathname === "/" || u.pathname === "/index.html")) {
      if (!fs.existsSync(indexPath)) {
        res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
        res.end("runtime/index.html not built yet.");
        return;
      }
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store"
      });
      fs.createReadStream(indexPath).pipe(res);
      return;
    }

    if (req.method === "GET" && u.pathname === "/health") {
      sendJson(res, 200, {
        ok: true,
        platform: process.platform,
        ttsEngine: engine.name,
        pid: process.pid,
        url: serverUrl,
        connectedClients: sseClients.size,
        settings,
        latestUtteranceId: latestUtterance?.id || null
      });
      return;
    }

    if (req.method === "GET" && u.pathname === "/state") {
      sendJson(res, 200, { ok: true, settings, utterance: latestUtterance });
      return;
    }

    if (req.method === "GET" && u.pathname === "/voices") {
      let voices = [];
      let warning = null;
      try { voices = await getVoices(); } catch (e) { warning = e?.message || String(e); }
      const defaultVoice = voices.length ? await engine.defaultVoiceName().catch(() => "") : "";
      sendJson(res, 200, { ok: true, voices, engine: engine.name, defaultVoice, warning });
      return;
    }

    if (req.method === "GET" && u.pathname === "/audio/latest.wav") {
      if (!fs.existsSync(wavPath)) {
        sendJson(res, 404, { ok: false, error: "No speech audio generated yet." });
        return;
      }
      const stat = fs.statSync(wavPath);
      res.writeHead(200, {
        "Content-Type": "audio/wav",
        "Content-Length": stat.size,
        "Cache-Control": "no-store"
      });
      fs.createReadStream(wavPath).pipe(res);
      return;
    }

    if (req.method === "GET" && u.pathname === "/events") {
      res.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "Connection": "keep-alive",
        "Access-Control-Allow-Origin": "*"
      });
      sseClients.add(res);
      res.write(`event: init\ndata: ${JSON.stringify({ settings, utterance: latestUtterance })}\n\n`);
      req.on("close", () => sseClients.delete(res));
      return;
    }

    if (req.method === "POST" && u.pathname === "/settings") {
      const body = await readBodyJson(req);
      const updated = applySettingsPatch(body);
      sendJson(res, 200, { ok: true, settings: updated });
      return;
    }

    if (req.method === "POST" && u.pathname === "/speak") {
      const body = await readBodyJson(req);
      applySettingsPatch(body);
      if (body.ifAuto && !settings.autoSpeak) {
        sendJson(res, 200, {
          ok: true,
          skipped: true,
          reason: "autoSpeakOff",
          url: serverUrl,
          connectedClients: sseClients.size,
          settings
        });
        return;
      }
      const utterance = await synthesizeUtterance(body.text, body.voice, body.rate);
      sendJson(res, 200, {
        ok: true,
        id: utterance.id,
        url: serverUrl,
        connectedClients: sseClients.size,
        needsBrowserOpen: sseClients.size === 0,
        durationMs: utterance.durationMs,
        visemeCount: utterance.visemes.length,
        wordCount: utterance.words.length,
        voice: utterance.voice,
        settings
      });
      return;
    }

    if (req.method === "POST" && u.pathname === "/stop") {
      broadcast("stop", { at: Date.now() });
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "POST" && u.pathname === "/shutdown") {
      sendJson(res, 200, { ok: true, shuttingDown: true });
      setTimeout(() => process.exit(0), 120);
      return;
    }

    sendJson(res, 404, { ok: false, error: `Not found: ${u.pathname}` });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: err?.message || String(err) });
  }
});

setInterval(() => {
  for (const res of sseClients) {
    try { res.write(": keepalive\n\n"); } catch (_) { sseClients.delete(res); }
  }
}, 15000).unref();

const envPortRaw = process.env.AI_FACE_PORT ?? process.env.SCIFI_FACE_PORT;
const requestedPort = envPortRaw !== undefined && envPortRaw !== ""
  ? Number(envPortRaw)
  : 8795;

function startListening(portToTry) {
  server.once("error", (err) => {
    if (err.code === "EADDRINUSE" && portToTry !== 0) {
      startListening(0);
    } else {
      console.error("[scifi-ai-face] Server error:", err);
      process.exit(1);
    }
  });

  server.listen(portToTry, "127.0.0.1", () => {
    const actualPort = server.address().port;
    serverUrl = `http://127.0.0.1:${actualPort}/`;
    const info = {
      pid: process.pid,
      port: actualPort,
      url: serverUrl,
      startedAt: new Date().toISOString()
    };
    writeJsonAtomic(serverJsonPath, info);
    console.log(JSON.stringify({ ok: true, ...info }));
  });
}

startListening(requestedPort);
