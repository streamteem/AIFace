// 20-audio-sync.js — Web Audio WAV player, Studio/Hologram/Retro vocal mastering DSP chain
// (De-Box EQ, Warm Chest EQ, 4x Oversampled Tube Harmonic Exciter, Broadcast Compressor,
// Procedural Stereo Velvet-Room & Chamber ConvolverReverb, Stereo Haas Widener),
// AnalyserNode FFT telemetry, 22-viseme coarticulation solver, and standalone Web Speech fallback.

const VOCAL_FX_PRESETS = {
  "studio-warm": {
    label: "FX: Studio Warm",
    hpHz: 78,
    chestHz: 175, chestGain: 3.2,
    deBoxHz: 3150, deBoxGain: -3.6,
    deEssGain: -2.8,
    airGain: 2.6,
    exciterMix: 0.19,
    haasMix: 0.05,
    tapeEchoMix: 0.0,
    studioRevMix: 0.16,
    chamberRevMix: 0.0,
    lowpassHz: 16500,
    makeupGain: 1.18
  },
  "hologram": {
    label: "FX: Hologram AI",
    hpHz: 85,
    chestHz: 180, chestGain: 2.6,
    deBoxHz: 3100, deBoxGain: -3.1,
    deEssGain: -2.4,
    airGain: 3.4,
    exciterMix: 0.25,
    haasMix: 0.15,
    tapeEchoMix: 0.0,
    studioRevMix: 0.06,
    chamberRevMix: 0.20,
    lowpassHz: 17500,
    makeupGain: 1.18
  },
  "retro-comms": {
    label: "FX: Retro Tape",
    hpHz: 155,
    chestHz: 235, chestGain: 2.8,
    deBoxHz: 3000, deBoxGain: -3.2,
    deEssGain: -3.2,
    airGain: 0.5,
    exciterMix: 0.30,
    haasMix: 0.0,
    tapeEchoMix: 0.12,
    studioRevMix: 0.14,
    chamberRevMix: 0.0,
    lowpassHz: 5400,
    makeupGain: 1.22
  },
  "clean": {
    label: "FX: Clean / Dry",
    hpHz: 65,
    chestHz: 175, chestGain: 0.0,
    deBoxHz: 3150, deBoxGain: 0.0,
    deEssGain: 0.0,
    airGain: 0.0,
    exciterMix: 0.0,
    haasMix: 0.0,
    tapeEchoMix: 0.0,
    studioRevMix: 0.0,
    chamberRevMix: 0.0,
    lowpassHz: 20000,
    makeupGain: 1.0
  }
};

function makeWarmTriodeCurve(drive) {
  const n = 2048;
  const curve = new Float32Array(n);
  const k = Math.max(0.2, drive);
  const norm = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / (n - 1) - 1;
    // Slight asymmetric even-harmonic tube warmth
    const asym = x + 0.08 * x * x - 0.04;
    curve[i] = Math.tanh(asym * k) / norm;
  }
  return curve;
}

function buildProceduralImpulse(ctx, durationSec, preDelaySec, dampHz, seedBase) {
  const rate = ctx.sampleRate;
  const len = Math.max(1, Math.floor(rate * durationSec));
  const preSamples = Math.floor(rate * preDelaySec);
  const buf = ctx.createBuffer(2, len, rate);

  // One-pole lowpass coefficient for natural warm wall absorption
  const rc = 1 / (2 * Math.PI * Math.max(400, dampHz));
  const dt = 1 / rate;
  const alpha = dt / (rc + dt);

  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let seed = (seedBase + ch * 7919) >>> 0;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };

    let lp = 0;
    // Discrete early studio reflections (first 45 ms after pre-delay)
    const earlyTaps = ch === 0
      ? [[0.004, 0.42], [0.011, -0.31], [0.019, 0.25], [0.029, -0.19], [0.039, 0.15]]
      : [[0.006, 0.40], [0.014, -0.29], [0.022, 0.24], [0.033, -0.18], [0.043, 0.14]];
    for (const [sec, gain] of earlyTaps) {
      const idx = preSamples + Math.floor(sec * rate);
      if (idx < len) data[idx] += gain;
    }

    for (let i = preSamples; i < len; i++) {
      const u = (i - preSamples) / Math.max(1, len - preSamples);
      const env = Math.pow(1 - u, 2.85) * Math.exp(-u * 3.4);
      // Velvet-like sparse + diffuse tail
      const n = rand() * 0.65;
      lp += alpha * (n - lp);
      data[i] += lp * env * 0.52;
    }
  }
  return buf;
}

function textToApproxVisemes(text, estDurationMs) {
  const clean = String(text || "").trim();
  if (!clean) return { visemes: [{ ms: 0, d: 200, v: 0 }], words: [], durationMs: 200 };

  const tokens = [];
  const re = /\S+/g;
  let m;
  while ((m = re.exec(clean)) !== null) {
    tokens.push({ t: m[0], i: m.index, l: m[0].length });
  }
  const totalChars = Math.max(1, tokens.reduce((s, w) => s + w.l + 1, 0));
  const totalMs = estDurationMs || Math.max(1100, tokens.length * 340);

  const visemes = [];
  const words = [];
  let cursorMs = 40;

  function charPairToViseme(w, idx) {
    const two = w.slice(idx, idx + 2);
    const ch = w[idx];
    if (two === "sh" || two === "ch" || two === "zh") return [16, 2];
    if (two === "th") return [17, 2];
    if (two === "oo" || two === "ou") return [7, 2];
    if (two === "ee" || two === "ea") return [6, 2];
    if (two === "oa" || two === "ow") return [8, 2];
    if ("pbm".includes(ch)) return [21, 1];
    if ("fv".includes(ch)) return [18, 1];
    if ("szc".includes(ch)) return [15, 1];
    if ("tdn".includes(ch)) return [19, 1];
    if ("kgq".includes(ch)) return [20, 1];
    if (ch === "w" || ch === "u") return [7, 1];
    if (ch === "r") return [13, 1];
    if (ch === "l") return [14, 1];
    if (ch === "o") return [8, 1];
    if (ch === "a") return [2, 1];
    if (ch === "e") return [4, 1];
    if (ch === "i" || ch === "y") return [6, 1];
    return [12, 1];
  }

  for (const tok of tokens) {
    const wordDur = Math.max(140, ((tok.l + 1) / totalChars) * (totalMs - 100));
    words.push({ ms: Math.round(cursorMs), i: tok.i, l: tok.l, t: tok.t });

    const letters = tok.t.toLowerCase().replace(/[^a-z]/g, "");
    if (!letters) {
      visemes.push({ ms: Math.round(cursorMs), d: Math.round(wordDur), v: 0 });
      cursorMs += wordDur;
      continue;
    }

    const phones = [];
    for (let k = 0; k < letters.length; ) {
      const [vid, step] = charPairToViseme(letters, k);
      phones.push(vid);
      k += step;
    }
    const segDur = (wordDur * 0.86) / phones.length;
    for (let p = 0; p < phones.length; p++) {
      visemes.push({
        ms: Math.round(cursorMs + p * segDur),
        d: Math.max(35, Math.round(segDur)),
        v: phones[p]
      });
    }
    const pauseStart = cursorMs + wordDur * 0.86;
    const punctPause = /[.,!?;:]$/.test(tok.t) ? 110 : 0;
    visemes.push({ ms: Math.round(pauseStart), d: Math.round(wordDur * 0.14 + punctPause), v: 0 });
    cursorMs += wordDur + punctPause;
  }
  visemes.push({ ms: Math.round(cursorMs), d: 180, v: 0 });
  return { visemes, words, durationMs: Math.round(cursorMs + 180) };
}

class AudioSyncController {
  constructor() {
    this.ctx = null;
    this.nodes = null;
    this.analyser = null;
    this.freqData = new Uint8Array(128);
    this.waveData = new Uint8Array(128);
    this.fxPreset = "retro-comms";

    this.sourceNode = null;
    this.playing = false;
    this.mode = "idle"; // "idle" | "webaudio" | "standalone"
    this.startCtxTime = 0;
    this.standaloneStartMs = 0;
    this.standaloneOffsetMs = 0;

    this.currentUtterance = null;
    this.lastBuffer = null;

    this.smoothMouth = { open: 0, wide: 0, round: 0, press: 0.08, teeth: 0 };
    this.smoothEnergy = 0;
    this.onStateChange = null;
  }

  ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;

    // Master analyser -> destination
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;
    analyser.connect(ctx.destination);
    this.analyser = analyser;

    // 1. Subtractive & Warmth Vocal EQ chain
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";

    const chest = ctx.createBiquadFilter();
    chest.type = "peaking";
    chest.Q.value = 0.85;

    const deBox = ctx.createBiquadFilter();
    deBox.type = "peaking";
    deBox.Q.value = 1.35;

    const deEss = ctx.createBiquadFilter();
    deEss.type = "peaking";
    deEss.frequency.value = 6400;
    deEss.Q.value = 1.55;

    const airShelf = ctx.createBiquadFilter();
    airShelf.type = "highshelf";
    airShelf.frequency.value = 7600;

    const toneLp = ctx.createBiquadFilter();
    toneLp.type = "lowpass";
    toneLp.Q.value = 0.55;

    hp.connect(chest);
    chest.connect(deBox);
    deBox.connect(deEss);
    deEss.connect(airShelf);
    airShelf.connect(toneLp);

    // 2. Parallel 4x-oversampled Tube Harmonic Exciter (reconstructs warm upper harmonics)
    const exciterHp = ctx.createBiquadFilter();
    exciterHp.type = "highpass";
    exciterHp.frequency.value = 1850;

    const shaper = ctx.createWaveShaper();
    shaper.curve = makeWarmTriodeCurve(1.85);
    shaper.oversample = "4x";

    const exciterLp = ctx.createBiquadFilter();
    exciterLp.type = "lowpass";
    exciterLp.frequency.value = 12500;

    const exciterGain = ctx.createGain();
    deBox.connect(exciterHp);
    exciterHp.connect(shaper);
    shaper.connect(exciterLp);
    exciterLp.connect(exciterGain);

    // 3. Broadcast Vocal Compressor & Makeup Bus
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -21;
    comp.knee.value = 18;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.006;
    comp.release.value = 0.14;

    const makeup = ctx.createGain();
    toneLp.connect(comp);
    exciterGain.connect(comp);
    comp.connect(makeup);

    // Center dry intelligible feed -> analyser
    const dryGain = ctx.createGain();
    dryGain.gain.value = 0.90;
    makeup.connect(dryGain);
    dryGain.connect(analyser);

    // 4. Stereo Haas Micro-Widener (panned L/R so center never comb-rings)
    const haasGain = ctx.createGain();
    const haasLp = ctx.createBiquadFilter();
    haasLp.type = "lowpass";
    haasLp.frequency.value = 4800;
    makeup.connect(haasLp);

    const makeStereoTap = (delaySec, lfoHz, depth, panVal) => {
      const d = ctx.createDelay(0.05);
      d.delayTime.value = delaySec;
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = lfoHz;
      const lg = ctx.createGain();
      lg.gain.value = depth;
      lfo.connect(lg);
      lg.connect(d.delayTime);
      lfo.start();
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
      if (pan.pan) pan.pan.value = panVal;
      haasLp.connect(d);
      d.connect(pan);
      pan.connect(haasGain);
    };
    makeStereoTap(0.0075, 0.37, 0.0006, -0.68);
    makeStereoTap(0.0125, 0.43, 0.0007, 0.68);
    haasGain.connect(analyser);

    // 5. Retro Analog Tape Slap-Echo
    const echoDelay = ctx.createDelay(0.25);
    echoDelay.delayTime.value = 0.092;
    const echoLp = ctx.createBiquadFilter();
    echoLp.type = "lowpass";
    echoLp.frequency.value = 2800;
    const echoFb = ctx.createGain();
    echoFb.gain.value = 0.16;
    const tapeEchoGain = ctx.createGain();
    makeup.connect(echoDelay);
    echoDelay.connect(echoLp);
    echoLp.connect(echoFb);
    echoFb.connect(echoDelay);
    echoLp.connect(tapeEchoGain);
    tapeEchoGain.connect(analyser);

    // 6. Procedural Studio Booth & Hologram Chamber Convolution Reverbs
    const studioConv = ctx.createConvolver();
    studioConv.buffer = buildProceduralImpulse(ctx, 0.38, 0.013, 4200, 1337);
    const studioRevGain = ctx.createGain();
    makeup.connect(studioConv);
    studioConv.connect(studioRevGain);
    studioRevGain.connect(analyser);

    const chamberConv = ctx.createConvolver();
    chamberConv.buffer = buildProceduralImpulse(ctx, 0.64, 0.019, 5800, 9001);
    const chamberRevGain = ctx.createGain();
    makeup.connect(chamberConv);
    chamberConv.connect(chamberRevGain);
    chamberRevGain.connect(analyser);

    this.inputBus = hp;
    this.nodes = {
      hp, chest, deBox, deEss, airShelf, toneLp,
      exciterGain, makeup, haasGain, tapeEchoGain,
      studioRevGain, chamberRevGain
    };
    this._applyPresetParams(true);
    return ctx;
  }

  _applyPresetParams(immediate) {
    const p = VOCAL_FX_PRESETS[this.fxPreset] || VOCAL_FX_PRESETS["retro-comms"];
    if (!this.nodes || !this.ctx) return;
    const n = this.nodes;
    const t = this.ctx.currentTime;
    const tau = immediate ? 0.001 : 0.035;

    n.hp.frequency.setTargetAtTime(p.hpHz, t, tau);
    n.chest.frequency.setTargetAtTime(p.chestHz, t, tau);
    n.chest.gain.setTargetAtTime(p.chestGain, t, tau);
    n.deBox.frequency.setTargetAtTime(p.deBoxHz, t, tau);
    n.deBox.gain.setTargetAtTime(p.deBoxGain, t, tau);
    n.deEss.gain.setTargetAtTime(p.deEssGain, t, tau);
    n.airShelf.gain.setTargetAtTime(p.airGain, t, tau);
    n.toneLp.frequency.setTargetAtTime(p.lowpassHz, t, tau);

    n.exciterGain.gain.setTargetAtTime(p.exciterMix, t, tau);
    n.haasGain.gain.setTargetAtTime(p.haasMix, t, tau);
    n.tapeEchoGain.gain.setTargetAtTime(p.tapeEchoMix, t, tau);
    n.studioRevGain.gain.setTargetAtTime(p.studioRevMix, t, tau);
    n.chamberRevGain.gain.setTargetAtTime(p.chamberRevMix, t, tau);
    n.makeup.gain.setTargetAtTime(p.makeupGain, t, tau);
  }

  setFxPreset(presetId) {
    if (VOCAL_FX_PRESETS[presetId]) {
      this.fxPreset = presetId;
      this._applyPresetParams(false);
    }
  }

  setSciFiFx(enabled) {
    this.setFxPreset(enabled ? "retro-comms" : "clean");
  }

  async unlockAudio() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      try { await ctx.resume(); } catch (_) {}
    }
    return ctx ? ctx.state : "unavailable";
  }

  isSuspended() {
    return !!(this.ctx && this.ctx.state === "suspended");
  }

  stop() {
    if (this.sourceNode) {
      try { this.sourceNode.onended = null; this.sourceNode.stop(); } catch (_) {}
      this.sourceNode = null;
    }
    if (typeof window.speechSynthesis !== "undefined") {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    this.playing = false;
    this.mode = "idle";
    if (this.onStateChange) this.onStateChange();
  }

  async playServerUtterance(utterance) {
    this.stop();
    this.currentUtterance = utterance;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const res = await fetch(utterance.audioUrl, { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to fetch latest WAV audio");
    const arr = await res.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(arr);
    this.lastBuffer = audioBuf;

    if (ctx.state === "suspended") {
      try { await ctx.resume(); } catch (_) {}
    }

    this._startBufferPlayback(audioBuf);
  }

  _startBufferPlayback(audioBuf) {
    const ctx = this.ensureContext();
    if (!ctx || !audioBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(this.inputBus);
    this.sourceNode = src;
    this.startCtxTime = ctx.currentTime + 0.02;
    this.playing = true;
    this.mode = "webaudio";
    src.onended = () => {
      if (this.sourceNode === src) {
        this.playing = false;
        this.mode = "idle";
        this.sourceNode = null;
        if (this.onStateChange) this.onStateChange();
      }
    };
    src.start(this.startCtxTime);
    if (this.onStateChange) this.onStateChange();
  }

  replay() {
    if (!this.currentUtterance) return;
    if (this.lastBuffer && !this.currentUtterance.standalone) {
      this.stop();
      this.unlockAudio().then(() => this._startBufferPlayback(this.lastBuffer));
    } else {
      this.speakStandalone(this.currentUtterance.text, this.currentUtterance.voice);
    }
  }

  speakStandalone(text, voiceName) {
    this.stop();
    const approx = textToApproxVisemes(text);
    this.currentUtterance = {
      id: "standalone-" + Date.now(),
      text,
      voice: voiceName || "Browser Speech",
      durationMs: approx.durationMs,
      visemes: approx.visemes,
      words: approx.words,
      standalone: true
    };
    this.lastBuffer = null;
    this.standaloneStartMs = performance.now();
    this.standaloneOffsetMs = 0;
    this.playing = true;
    this.mode = "standalone";

    if (typeof window.speechSynthesis !== "undefined") {
      const u = new SpeechSynthesisUtterance(text);
      const voices = window.speechSynthesis.getVoices();
      if (voiceName && voices.length) {
        const hit = voices.find((v) => v.name === voiceName);
        if (hit) u.voice = hit;
      }
      u.onboundary = (ev) => {
        if (ev.name === "word" && typeof ev.charIndex === "number") {
          const w = approx.words.find((item) => Math.abs(item.i - ev.charIndex) <= 2);
          if (w) {
            const actualElapsed = performance.now() - this.standaloneStartMs;
            this.standaloneOffsetMs = w.ms - actualElapsed;
          }
        }
      };
      u.onend = () => {
        this.playing = false;
        this.mode = "idle";
        if (this.onStateChange) this.onStateChange();
      };
      window.speechSynthesis.speak(u);
    } else {
      setTimeout(() => {
        if (this.mode === "standalone") {
          this.playing = false;
          this.mode = "idle";
        }
      }, approx.durationMs);
    }
    if (this.onStateChange) this.onStateChange();
  }

  sample(dt, overrideElapsedMs) {
    let elapsedMs = -1;
    if (typeof overrideElapsedMs === "number") {
      elapsedMs = overrideElapsedMs;
    } else if (this.playing && this.mode === "webaudio" && this.ctx) {
      elapsedMs = Math.max(0, (this.ctx.currentTime - this.startCtxTime) * 1000);
    } else if (this.playing && this.mode === "standalone") {
      elapsedMs = Math.max(0, performance.now() - this.standaloneStartMs + this.standaloneOffsetMs);
      if (this.currentUtterance && elapsedMs > this.currentUtterance.durationMs + 250) {
        this.playing = false;
        this.mode = "idle";
      }
    }

    let rms = 0, low = 0, high = 0;
    const wave = new Float32Array(64);
    if ((this.playing && this.mode === "webaudio" && this.analyser) || typeof overrideElapsedMs === "number") {
      if (this.analyser && typeof overrideElapsedMs !== "number") {
        this.analyser.getByteFrequencyData(this.freqData);
        this.analyser.getByteTimeDomainData(this.waveData);
        let sumSq = 0;
        for (let i = 0; i < 64; i++) {
          const v = (this.waveData[i * 2] - 128) / 128;
          wave[i] = v;
          sumSq += v * v;
        }
        rms = Math.min(1, Math.sqrt(sumSq / 64) * 3.1);
        for (let i = 1; i < 12; i++) low += this.freqData[i];
        for (let i = 18; i < 56; i++) high += this.freqData[i];
        low = Math.min(1, low / (11 * 210));
        high = Math.min(1, high / (38 * 170));
      }
    }

    let target = VISEME_TARGETS[0];
    let activeVisemeId = 0;
    let activeWordIdx = -1;
    let progress = 0;

    const utt = this.currentUtterance;
    if (utt && elapsedMs >= 0) {
      progress = utt.durationMs > 0 ? Math.min(1, elapsedMs / utt.durationMs) : 0;
      const vs = utt.visemes || [];
      for (let i = vs.length - 1; i >= 0; i--) {
        if (elapsedMs >= vs[i].ms) {
          activeVisemeId = vs[i].v;
          const curT = visemeTarget(vs[i].v);
          const nextV = vs[i + 1];
          if (nextV && vs[i].d > 0) {
            const localT = Math.min(1, Math.max(0, (elapsedMs - vs[i].ms) / Math.max(25, vs[i].d)));
            const blend = localT > 0.65 ? (localT - 0.65) / 0.35 : 0;
            const nxtT = visemeTarget(nextV.v);
            target = {
              open: curT.open + (nxtT.open - curT.open) * blend,
              wide: curT.wide + (nxtT.wide - curT.wide) * blend,
              round: curT.round + (nxtT.round - curT.round) * blend,
              press: curT.press + (nxtT.press - curT.press) * blend,
              teeth: curT.teeth + (nxtT.teeth - curT.teeth) * blend
            };
          } else {
            target = curT;
          }
          break;
        }
      }

      const ws = utt.words || [];
      for (let i = ws.length - 1; i >= 0; i--) {
        if (elapsedMs >= ws[i].ms) {
          activeWordIdx = i;
          break;
        }
      }

      if (this.mode === "standalone" || typeof overrideElapsedMs === "number") {
        rms = target.open * 0.72 + (activeVisemeId > 0 ? 0.16 : 0);
        low = target.open * 0.68;
        high = target.teeth * 0.65;
        for (let i = 0; i < 64; i++) {
          wave[i] = Math.sin(i * 0.38 + elapsedMs * 0.035) * rms * 0.65;
        }
      }
    }

    const rate = target.open > this.smoothMouth.open ? 22 : 15;
    const alpha = typeof overrideElapsedMs === "number" ? 1 : 1 - Math.exp(-rate * Math.min(0.06, dt));
    const microBoost = rms * 0.12 * (1 - target.press);

    this.smoothMouth.open += (Math.min(1, target.open + microBoost) - this.smoothMouth.open) * alpha;
    this.smoothMouth.wide += (target.wide - this.smoothMouth.wide) * alpha;
    this.smoothMouth.round += (target.round - this.smoothMouth.round) * alpha;
    this.smoothMouth.press += (target.press - this.smoothMouth.press) * alpha;
    this.smoothMouth.teeth += (target.teeth - this.smoothMouth.teeth) * alpha;
    this.smoothEnergy += (rms - this.smoothEnergy) * (typeof overrideElapsedMs === "number" ? 1 : 0.25);

    return {
      speaking: elapsedMs >= 0 && (this.playing || typeof overrideElapsedMs === "number"),
      elapsedMs: Math.max(0, elapsedMs),
      progress,
      visemeId: activeVisemeId,
      activeWordIdx,
      rms: this.smoothEnergy,
      low,
      high,
      wave,
      mouth: { ...this.smoothMouth }
    };
  }
}
