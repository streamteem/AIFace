// Word + viseme timing for engines that give no word events (macOS `say`, Linux espeak-ng).
// Idea: the audio is the clock. We measure when speech is voiced and where the silent gaps
// are, spread the words over the voiced span by syllable weight, then pull the punctuation
// pauses onto the real gaps so the mouth stays locked to the audio across clauses.
import { visemesForWord } from "./visemes.js";

const FRAME_MS = 10;

/** RMS energy per 10 ms frame (0..1 of full scale). */
export function envelope(samples, sampleRate) {
  const step = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const n = Math.floor(samples.length / step);
  const env = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let acc = 0;
    for (let i = f * step; i < (f + 1) * step; i++) acc += samples[i] * samples[i];
    env[f] = Math.sqrt(acc / step) / 32768;
  }
  return env;
}

/** Voiced bounds and interior silent gaps (ms), derived from the envelope. */
export function analyseSpeech(env, { minGapMs = 110, fillMs = 40 } = {}) {
  const n = env.length;
  if (n === 0) return { startMs: 0, endMs: 0, gaps: [] };
  const sorted = Array.from(env).sort((a, b) => a - b);
  const noise = sorted[Math.floor(n * 0.1)];
  const peak = sorted[Math.min(n - 1, Math.floor(n * 0.98))];
  const thr = Math.max(noise * 2.5, peak * 0.04, 0.0008);
  const voiced = Array.from(env, (v) => v > thr);

  // Fill very short unvoiced holes (stop closures inside words) so they are not gaps.
  const fill = Math.round(fillMs / FRAME_MS);
  let i = 0;
  while (i < n) {
    if (voiced[i]) { i++; continue; }
    let j = i;
    while (j < n && !voiced[j]) j++;
    if (i > 0 && j < n && j - i <= fill) for (let k = i; k < j; k++) voiced[k] = true;
    i = j;
  }
  const first = voiced.indexOf(true);
  const last = voiced.lastIndexOf(true);
  if (first < 0) return { startMs: 0, endMs: n * FRAME_MS, gaps: [] };

  const gaps = [];
  const minGap = Math.round(minGapMs / FRAME_MS);
  i = first;
  while (i <= last) {
    if (voiced[i]) { i++; continue; }
    let j = i;
    while (j <= last && !voiced[j]) j++;
    if (j - i >= minGap) gaps.push({ startMs: i * FRAME_MS, endMs: j * FRAME_MS, centerMs: ((i + j) / 2) * FRAME_MS });
    i = j;
  }
  return { startMs: first * FRAME_MS, endMs: (last + 1) * FRAME_MS, gaps };
}

function syllables(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  const groups = w.replace(/e$/, "").match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

function pauseWeight(tokenText) {
  if (/[.!?]["')\]]*$/.test(tokenText)) return 1.8;
  if (/[,;:]["')\]]*$/.test(tokenText) || /(--|\u2014|\u2013)$/.test(tokenText)) return 1.0;
  return 0;
}

/** Tokens with weights and cumulative positions: [{t,i,l,w,pw,startPos,endPos}] and total weight. */
export function weighWords(text) {
  const tokens = [];
  let pos = 0;
  for (const m of text.matchAll(/\S+/g)) {
    const letters = m[0].replace(/[^A-Za-z]/g, "").length;
    const w = letters ? syllables(m[0]) + 0.15 * letters : 1;
    const pw = pauseWeight(m[0]);
    tokens.push({ t: m[0], i: m.index, l: m[0].length, w, pw, startPos: pos, endPos: pos + w });
    pos += w + pw;
  }
  return { tokens, total: pos };
}

/** Piecewise-linear warp through monotone anchors [[pos, ms], ...]. */
function makeWarp(anchors) {
  return (p) => {
    if (p <= anchors[0][0]) return anchors[0][1];
    for (let k = 1; k < anchors.length; k++) {
      const [p1, t1] = anchors[k];
      if (p <= p1) {
        const [p0, t0] = anchors[k - 1];
        return p1 === p0 ? t1 : t0 + ((p - p0) / (p1 - p0)) * (t1 - t0);
      }
    }
    return anchors[anchors.length - 1][1];
  };
}

/**
 * Build { words, visemes } for `text` spoken over `samples` (mono Int16 at sampleRate).
 * words: [{ms,i,l,t}]  visemes: [{ms,d,v}]  -- same shape the Windows helper emits.
 */
export function buildTimeline(text, samples, sampleRate, durationMs) {
  const { startMs, endMs, gaps } = analyseSpeech(envelope(samples, sampleRate));
  const { tokens, total } = weighWords(text);
  const words = [];
  const visemes = [];
  if (tokens.length === 0) return { words, visemes, gaps: [], anchors: 0 };

  const spanMs = Math.max(200, endMs - startMs);
  // The final pause weight is trailing silence, not speech: ignore it in the mapping.
  const lastTok = tokens[tokens.length - 1];
  const speechTotal = Math.max(0.0001, total - lastTok.pw);

  // Pull punctuation pauses onto detected gaps (greedy, in order, monotone).
  const breaks = tokens
    .map((tk, idx) => ({ idx, pos: tk.endPos + tk.pw / 2 }))
    .filter((b, k) => tokens[k].pw > 0 && k < tokens.length - 1);
  const linear = (p) => startMs + (p / speechTotal) * spanMs;
  const tolerance = Math.max(450, 0.15 * spanMs);
  const anchors = [[0, startMs]];
  let bi = 0;
  for (const gap of gaps) {
    let best = -1;
    let bestDiff = Infinity;
    for (let k = bi; k < breaks.length; k++) {
      const diff = Math.abs(linear(breaks[k].pos) - gap.centerMs);
      if (diff < bestDiff) { best = k; bestDiff = diff; }
    }
    if (best >= 0 && bestDiff <= tolerance) {
      const prev = anchors[anchors.length - 1];
      if (breaks[best].pos > prev[0] && gap.centerMs > prev[1]) {
        anchors.push([breaks[best].pos, gap.centerMs]);
        bi = best + 1;
      }
    }
  }
  anchors.push([speechTotal, endMs]);
  const warp = makeWarp(anchors);

  tokens.forEach((tk, idx) => {
    const ms = Math.round(warp(tk.startPos));
    const endWord = Math.round(warp(tk.endPos));
    const next = idx + 1 < tokens.length ? Math.round(warp(tokens[idx + 1].startPos)) : durationMs;
    words.push({ ms, i: tk.i, l: tk.l, t: tk.t });
    for (const v of visemesForWord(tk.t, ms, Math.max(70, endWord - ms), next)) visemes.push(v);
  });
  visemes.push({ ms: Math.max(0, durationMs - 50), d: 80, v: 0 });
  return { words, visemes, gaps, anchors: anchors.length - 2 };
}
