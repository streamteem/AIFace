// 60-app.js — SSE client, live style switcher with signature transitions
// (0.25s 8-step glitch & 0.45s circular iris wipe), expressive head kinematics,
// word-highlighted captions, settings sync, and deterministic ?frame=N mode.

const STYLE_RENDERERS = {
  "holographic-scifi": renderHolographicScifi,
  "glowing-3d-explainer": renderGlowingParticles,
  "retro-futurism": renderRetroFuturism
};

const stage = document.getElementById("stage");
const mainCtx = stage.getContext("2d");
const offCanvas = document.createElement("canvas");
const offCtx = offCanvas.getContext("2d");

const unlockBtn = document.getElementById("audio-unlock");
const hudDock = document.getElementById("hud-dock");
const controlsToggle = document.getElementById("controls-toggle");
const captionBox = document.getElementById("caption-box");
const styleSelect = document.getElementById("style-select");
const particleModeSelect = document.getElementById("particle-mode-select");
const voiceSelect = document.getElementById("voice-select");
const fxSelect = document.getElementById("fx-select");
const autoToggle = document.getElementById("auto-toggle");
const replayBtn = document.getElementById("replay-btn");
const stopBtn = document.getElementById("stop-btn");
const speakForm = document.getElementById("speak-form");
const speakInput = document.getElementById("speak-input");

const audioSync = new AudioSyncController();
const urlParams = new URLSearchParams(window.location.search);
const isHttpServer = window.location.protocol.startsWith("http");

const appState = {
  style: urlParams.get("style") || "holographic-scifi",
  particleMode: urlParams.get("particleMode") || "all",
  prevStyle: null,
  transStart: -10,
  transDuration: 0.25,
  transType: "glitch", // "glitch" | "iris"
  voice: "auto",
  fxPreset: urlParams.get("fx") || "retro-comms",
  sciFiFx: true,
  autoSpeak: false,
  controlsHidden: false,
  serverConnected: false,
  utterance: null,
  lastPlayedId: null,
  time: 0,
  nextBlinkAt: 2.1,
  blinkStart: -10,
  gazeTargetX: 0,
  gazeTargetY: 0,
  gazeX: 0,
  gazeY: 0,
  nextSaccadeAt: 1.4
};

if (!STYLE_RENDERERS[appState.style]) appState.style = "holographic-scifi";
if (!PARTICLE_MODES[appState.particleMode]) appState.particleMode = "all";
if (!VOCAL_FX_PRESETS[appState.fxPreset]) appState.fxPreset = "retro-comms";
appState.sciFiFx = appState.fxPreset !== "clean";
audioSync.setFxPreset(appState.fxPreset);
document.documentElement.dataset.style = appState.style;

let viewW = window.innerWidth;
let viewH = window.innerHeight;

function resizeStage() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  stage.width = Math.round(viewW * dpr);
  stage.height = Math.round(viewH * dpr);
  offCanvas.width = stage.width;
  offCanvas.height = stage.height;
  mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  offCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener("resize", resizeStage);
resizeStage();

function updateControlsUI() {
  document.documentElement.dataset.style = appState.style;
  if (styleSelect) {
    styleSelect.value = appState.style;
  }
  if (particleModeSelect) {
    particleModeSelect.value = appState.particleMode;
    particleModeSelect.classList.toggle("active-sub", appState.style === "glowing-3d-explainer");
  }
  if (fxSelect && appState.fxPreset) {
    fxSelect.value = appState.fxPreset;
  }
  autoToggle.classList.toggle("on", appState.autoSpeak);
  autoToggle.textContent = `Auto: ${appState.autoSpeak ? "ON" : "OFF"}`;
  if (appState.voice && Array.from(voiceSelect.options).some((o) => o.value === appState.voice)) {
    voiceSelect.value = appState.voice;
  }
  unlockBtn.style.display = audioSync.isSuspended() ? "flex" : "none";
}

function setParticleMode(nextMode, switchToParticles, pushToServer) {
  if (!PARTICLE_MODES[nextMode]) return;
  appState.particleMode = nextMode;
  const switchedStyle = switchToParticles && appState.style !== "glowing-3d-explainer";
  if (switchedStyle) {
    setStyleWithTransition("glowing-3d-explainer", false);
  } else {
    updateControlsUI();
  }
  if (pushToServer && appState.serverConnected) {
    const patch = { particleMode: nextMode };
    if (switchedStyle) patch.style = "glowing-3d-explainer";
    fetch("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch)
    }).catch(() => {});
  }
}

function setStyleWithTransition(nextStyle, pushToServer) {
  if (!STYLE_RENDERERS[nextStyle] || nextStyle === appState.style) return;
  appState.prevStyle = appState.style;
  appState.style = nextStyle;
  appState.transStart = appState.time;
  if (nextStyle === "retro-futurism") {
    appState.transType = "iris";
    appState.transDuration = 0.45;
  } else {
    appState.transType = "glitch";
    appState.transDuration = 0.25;
  }
  // Trigger a natural blink on style switch
  appState.blinkStart = appState.time;
  updateControlsUI();
  if (pushToServer && appState.serverConnected) {
    fetch("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ style: nextStyle })
    }).catch(() => {});
  }
}

let renderedUtteranceId = null;
let wordSpans = [];

function renderCaptionWords(utterance, activeIdx) {
  if (!utterance || !utterance.text) {
    if (renderedUtteranceId !== "__empty__") {
      renderedUtteranceId = "__empty__";
      captionBox.textContent = "Awaiting neural summary stream from the AI agent…";
      wordSpans = [];
    }
    return;
  }

  if (renderedUtteranceId !== utterance.id) {
    renderedUtteranceId = utterance.id;
    captionBox.innerHTML = "";
    wordSpans = [];
    const words = utterance.words || [];
    if (words.length === 0) {
      captionBox.textContent = utterance.text;
      return;
    }
    let cursor = 0;
    const text = utterance.text;
    for (let k = 0; k < words.length; k++) {
      const w = words[k];
      if (!w || !Number.isInteger(w.i) || !Number.isInteger(w.l) || w.l <= 0 ||
          w.i < cursor || w.i + w.l > text.length) {
        wordSpans.push(null); // keep span indexes aligned with utterance.words indexes
        continue;
      }
      if (w.i > cursor) {
        captionBox.appendChild(document.createTextNode(text.slice(cursor, w.i)));
      }
      const span = document.createElement("span");
      span.className = "word";
      span.textContent = text.slice(w.i, w.i + w.l) || w.t;
      captionBox.appendChild(span);
      wordSpans.push(span);
      cursor = w.i + w.l;
    }
    if (cursor < text.length) {
      captionBox.appendChild(document.createTextNode(text.slice(cursor)));
    }
  }

  for (let k = 0; k < wordSpans.length; k++) {
    const sp = wordSpans[k];
    if (!sp) continue;
    if (activeIdx < 0) {
      sp.className = "word spoken";
    } else if (k < activeIdx) {
      sp.className = "word spoken";
    } else if (k === activeIdx) {
      sp.className = "word active";
    } else {
      sp.className = "word";
    }
  }
}

function computeHeadPose(t, sync) {
  // Natural periodic blinks
  if (t >= appState.nextBlinkAt) {
    appState.blinkStart = t;
    appState.nextBlinkAt = t + 2.7 + ((Math.sin(t * 12.7) + 1) * 0.95);
  }
  const bElapsed = t - appState.blinkStart;
  let blink = 0;
  if (bElapsed >= 0 && bElapsed < 0.19) {
    blink = bElapsed < 0.07 ? bElapsed / 0.07 : 1 - (bElapsed - 0.07) / 0.12;
  }

  // Subtle eye micro-saccades
  if (t >= appState.nextSaccadeAt) {
    appState.gazeTargetX = Math.sin(t * 7.3) * 0.65;
    appState.gazeTargetY = Math.cos(t * 5.1) * 0.42;
    appState.nextSaccadeAt = t + 1.2 + ((Math.cos(t * 9.1) + 1) * 0.8);
  }
  appState.gazeX += (appState.gazeTargetX - appState.gazeX) * 0.14;
  appState.gazeY += (appState.gazeTargetY - appState.gazeY) * 0.14;

  // 3D Head yaw/pitch/roll + speech nod rhythm + slow camera pan/zoom
  const speakAmp = sync.speaking ? 1.0 : 0.45;
  const yaw = Math.sin(t * 0.62) * 0.125 * speakAmp + Math.sin(t * 1.45) * 0.035 * sync.rms;
  const pitch = Math.sin(t * 0.85 + 0.8) * 0.055 - sync.mouth.open * 0.065;
  const roll = Math.sin(t * 0.48 + 1.7) * 0.038 * speakAmp;
  const bobY = Math.sin(t * 1.35) * 0.018;
  const zoom = 1.0 + Math.sin(t * 0.28) * 0.025;
  const browLift = sync.rms * 0.78 + sync.mouth.open * 0.35 + 0.08 * Math.sin(t * 1.1);

  return {
    time: t,
    yaw, pitch, roll, bobY, zoom,
    blink: Math.max(0, Math.min(1, blink)),
    gazeX: appState.gazeX,
    gazeY: appState.gazeY,
    browLift,
    mouth: sync.mouth
  };
}

function drawStyleWithTransitions(head, sync) {
  const curRenderer = STYLE_RENDERERS[appState.style] || renderHolographicScifi;
  const transElapsed = appState.time - appState.transStart;

  if (!appState.prevStyle || transElapsed >= appState.transDuration || transElapsed < 0) {
    curRenderer(mainCtx, viewW, viewH, head, sync, appState);
    return;
  }

  const prevRenderer = STYLE_RENDERERS[appState.prevStyle] || renderHolographicScifi;
  const u = Math.max(0, Math.min(1, transElapsed / appState.transDuration));

  if (appState.transType === "iris") {
    // 0.45s circular iris wipe opening from centre (retro-futurism/sheet.md)
    prevRenderer(mainCtx, viewW, viewH, head, sync, appState);
    offCtx.clearRect(0, 0, viewW, viewH);
    curRenderer(offCtx, viewW, viewH, head, sync, appState);

    const maxR = Math.hypot(viewW, viewH) * 0.58;
    const ease = 1 - Math.pow(1 - u, 3);
    mainCtx.save();
    mainCtx.beginPath();
    mainCtx.arc(head.cx, head.cy, Math.max(2, maxR * ease), 0, Math.PI * 2);
    mainCtx.clip();
    mainCtx.drawImage(offCanvas, 0, 0, viewW, viewH);
    mainCtx.strokeStyle = "#ff8a1f";
    mainCtx.lineWidth = 4;
    mainCtx.stroke();
    mainCtx.restore();
  } else {
    // 0.25s 8-step flicker glitch with sideways offsets & hue shift (holographic-scifi/sheet.md)
    const step = Math.floor(u * 8);
    const showNew = step % 2 === 1 || u > 0.72;
    offCtx.clearRect(0, 0, viewW, viewH);
    (showNew ? curRenderer : prevRenderer)(offCtx, viewW, viewH, head, sync, appState);

    mainCtx.save();
    mainCtx.filter = `hue-rotate(${((step * 47) % 140) - 70}deg)`;
    const bands = 10;
    const bh = viewH / bands;
    for (let b = 0; b < bands; b++) {
      const shift = Math.sin(step * 3.7 + b * 2.1) * (1 - u) * 42;
      mainCtx.drawImage(
        offCanvas,
        0, (b * bh) * (stage.height / viewH), stage.width, bh * (stage.height / viewH),
        shift, b * bh, viewW, bh + 1
      );
    }
    mainCtx.restore();
  }
}

// Wire UI interactions
if (styleSelect) {
  styleSelect.addEventListener("change", () => {
    audioSync.unlockAudio().then(updateControlsUI);
    setStyleWithTransition(styleSelect.value, true);
  });
}

if (particleModeSelect) {
  particleModeSelect.addEventListener("change", () => {
    audioSync.unlockAudio().then(updateControlsUI);
    setParticleMode(particleModeSelect.value, true, true);
  });
}

const CONTROLS_STORAGE_KEY = "scifi-ai-face.controlsHidden";

function setControlsHidden(hidden, persist) {
  appState.controlsHidden = Boolean(hidden);
  if (hudDock) hudDock.classList.toggle("controls-hidden", appState.controlsHidden);
  if (controlsToggle) {
    controlsToggle.setAttribute("aria-expanded", String(!appState.controlsHidden));
    controlsToggle.textContent = appState.controlsHidden ? "\u25b4 Show Options" : "\u25be Hide Options";
  }
  if (persist) {
    try { localStorage.setItem(CONTROLS_STORAGE_KEY, appState.controlsHidden ? "1" : "0"); } catch (_) {}
  }
}

(function initControlsVisibility() {
  const qp = urlParams.get("controls");
  let initialHidden = false;
  if (qp === "0" || qp === "hidden" || qp === "false") initialHidden = true;
  else if (qp === "1" || qp === "shown" || qp === "true") initialHidden = false;
  else {
    try { initialHidden = localStorage.getItem(CONTROLS_STORAGE_KEY) === "1"; } catch (_) {}
  }
  setControlsHidden(initialHidden, false);
})();

if (controlsToggle) {
  controlsToggle.addEventListener("click", () => setControlsHidden(!appState.controlsHidden, true));
}

window.addEventListener("keydown", (ev) => {
  if (document.activeElement === speakInput) return;
  if (ev.key === "1") setStyleWithTransition("holographic-scifi", true);
  else if (ev.key === "2") setStyleWithTransition("glowing-3d-explainer", true);
  else if (ev.key === "3") setStyleWithTransition("retro-futurism", true);
  else if (ev.key === "o" || ev.key === "O" || ev.key === "h" || ev.key === "H") {
    setControlsHidden(!appState.controlsHidden, true);
  }
  else if (ev.key === "p" || ev.key === "P") {
    const idx = PARTICLE_MODE_ORDER.indexOf(appState.particleMode);
    const next = PARTICLE_MODE_ORDER[(idx + 1) % PARTICLE_MODE_ORDER.length];
    setParticleMode(next, true, true);
  }
});

fxSelect.addEventListener("change", () => {
  appState.fxPreset = fxSelect.value;
  appState.sciFiFx = appState.fxPreset !== "clean";
  audioSync.setFxPreset(appState.fxPreset);
  updateControlsUI();
  if (appState.serverConnected) {
    fetch("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fxPreset: appState.fxPreset, sciFiFx: appState.sciFiFx })
    }).catch(() => {});
  }
});

autoToggle.addEventListener("click", () => {
  appState.autoSpeak = !appState.autoSpeak;
  updateControlsUI();
  if (appState.serverConnected) {
    fetch("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ autoSpeak: appState.autoSpeak })
    }).catch(() => {});
  }
});

voiceSelect.addEventListener("change", () => {
  appState.voice = voiceSelect.value;
  if (appState.serverConnected) {
    fetch("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voice: appState.voice })
    }).catch(() => {});
  }
});

replayBtn.addEventListener("click", () => {
  audioSync.unlockAudio().then(() => {
    audioSync.replay();
    updateControlsUI();
  });
});

stopBtn.addEventListener("click", () => {
  audioSync.stop();
  updateControlsUI();
});

unlockBtn.addEventListener("click", () => {
  audioSync.unlockAudio().then(() => {
    updateControlsUI();
    audioSync.replay();
  });
});

speakForm.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const txt = speakInput.value.trim();
  if (!txt) return;
  await audioSync.unlockAudio();
  if (appState.serverConnected) {
    speakInput.value = "";
    fetch("/speak", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: txt, voice: appState.voice })
    }).catch(() => {});
  } else {
    speakInput.value = "";
    audioSync.speakStandalone(txt, appState.voice);
    appState.utterance = audioSync.currentUtterance;
  }
});

function populateVoiceDropdown(voices, defaultVoice) {
  voiceSelect.innerHTML = "";
  for (const v of voices) {
    const opt = document.createElement("option");
    opt.value = v.name;
    const isDesktop = /\bDesktop$/i.test(v.name);
    const shortName = v.name.replace(/^Microsoft\s+|\s+Desktop$/gi, "");
    const cl = String(v.culture || "").toLowerCase();
    const region = cl === "en-gb" ? "UK" : cl === "en-us" ? "US" : (v.culture || "");
    opt.textContent = isDesktop
      ? `${shortName} (SAPI)`
      : region
        ? `${shortName} (${region})`
        : shortName;
    voiceSelect.appendChild(opt);
  }
  const has = (n) => voices.some((v) => v.name === n);
  if (has(appState.voice)) voiceSelect.value = appState.voice;
  else {
    const fallback = defaultVoice && has(defaultVoice) ? defaultVoice : voices[0] && voices[0].name;
    if (fallback) voiceSelect.value = fallback;
  }
}

function applyIncomingSettings(s, instantStyle) {
  if (!s) return;
  if (typeof s.particleMode === "string" && PARTICLE_MODES[s.particleMode] && !urlParams.has("particleMode")) {
    appState.particleMode = s.particleMode;
  }
  if (s.style && s.style !== appState.style && !urlParams.has("style")) {
    if (instantStyle && STYLE_RENDERERS[s.style]) {
      appState.style = s.style;
      appState.prevStyle = null;
    } else {
      setStyleWithTransition(s.style, false);
    }
  }
  if (typeof s.voice === "string") appState.voice = s.voice;
  if (typeof s.fxPreset === "string" && VOCAL_FX_PRESETS[s.fxPreset]) {
    appState.fxPreset = s.fxPreset;
    appState.sciFiFx = s.fxPreset !== "clean";
    audioSync.setFxPreset(s.fxPreset);
  } else if (typeof s.sciFiFx === "boolean") {
    appState.sciFiFx = s.sciFiFx;
    appState.fxPreset = s.sciFiFx ? "retro-comms" : "clean";
    audioSync.setFxPreset(appState.fxPreset);
  }
  if (typeof s.autoSpeak === "boolean") appState.autoSpeak = s.autoSpeak;
  updateControlsUI();
}

function handleIncomingUtterance(utterance, autoPlay) {
  if (!utterance) return;
  appState.utterance = utterance;
  renderCaptionWords(utterance, -1);
  if (autoPlay && utterance.id !== appState.lastPlayedId && !urlParams.has("frame")) {
    appState.lastPlayedId = utterance.id;
    audioSync.playServerUtterance(utterance).then(updateControlsUI).catch(() => updateControlsUI());
  }
}

// Connect to local Node SSE server or initialize standalone browser fallback
if (isHttpServer) {
  fetch("/voices")
    .then((r) => r.json())
    .then((d) => { if (d?.voices?.length) populateVoiceDropdown(d.voices, d.defaultVoice); })
    .catch(() => {});

  const es = new EventSource("/events");
  es.addEventListener("init", (ev) => {
    appState.serverConnected = true;
    const data = JSON.parse(ev.data);
    applyIncomingSettings(data.settings, true);
    // Play latest utterance on fresh open if created within the last 20 seconds
    const fresh = data.utterance && (Date.now() - Date.parse(data.utterance.createdAt || 0) < 20000);
    handleIncomingUtterance(data.utterance, fresh);
  });
  es.addEventListener("settings", (ev) => {
    applyIncomingSettings(JSON.parse(ev.data));
  });
  es.addEventListener("utterance", (ev) => {
    const data = JSON.parse(ev.data);
    applyIncomingSettings(data.settings);
    handleIncomingUtterance(data.utterance, true);
  });
  es.addEventListener("stop", () => audioSync.stop());
} else if (typeof window.speechSynthesis !== "undefined") {
  const loadBrowserVoices = () => {
    const vs = window.speechSynthesis.getVoices().map((v) => ({ name: v.name }));
    if (vs.length) populateVoiceDropdown(vs);
  };
  loadBrowserVoices();
  window.speechSynthesis.onvoiceschanged = loadBrowserVoices;
  if (urlParams.get("text")) {
    audioSync.speakStandalone(urlParams.get("text"));
    appState.utterance = audioSync.currentUtterance;
  }
}

// Deterministic ?frame=N inspection mode (30 fps) or live 60 fps loop
if (urlParams.has("frame")) {
  if (urlParams.get("hud") === "0") document.body.classList.add("inspect-mode");
  const frameNum = Math.max(0, parseInt(urlParams.get("frame"), 10) || 0);
  const demoText = urlParams.get("text") || "Neural summary online. All three futuristic graphic styles and twenty-two viseme mouth shapes are synchronized.";
  const approx = textToApproxVisemes(demoText, 4200);
  const demoUtt = { id: "inspect", text: demoText, durationMs: approx.durationMs, visemes: approx.visemes, words: approx.words };
  audioSync.currentUtterance = demoUtt;
  appState.utterance = demoUtt;
  appState.time = frameNum / 30;
  const sync = audioSync.sample(1 / 30, (frameNum / 30) * 1000);
  const pose = computeHeadPose(appState.time, sync);
  const head = computeHeadFrame(pose, viewW, viewH);
  renderCaptionWords(demoUtt, sync.activeWordIdx);
  drawStyleWithTransitions(head, sync);
} else {
  let prevNow = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
    prevNow = now;
    appState.time += dt;

    const sync = audioSync.sample(dt);
    const pose = computeHeadPose(appState.time, sync);
    const head = computeHeadFrame(pose, viewW, viewH);
    renderCaptionWords(appState.utterance, sync.speaking ? sync.activeWordIdx : -1);
    drawStyleWithTransitions(head, sync);
    if (audioSync.isSuspended() !== (unlockBtn.style.display === "flex")) {
      updateControlsUI();
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}
