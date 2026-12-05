// WAV helpers shared by the macOS and Linux voice engines (pure JS, no dependencies).
// Every engine ends up with the same thing the Windows script produces:
// a canonical 44-byte-header, 16-bit, mono, 44.1 kHz WAV plus its samples.

export const TARGET_RATE = 44100;

/** Parse a RIFF/WAVE buffer (PCM16 only). Tolerates extra chunks before `data`. */
export function parseWav(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 44) throw new Error("Audio file is too small to be a WAV.");
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("Voice engine did not produce a RIFF/WAVE file.");
  }
  let pos = 12;
  let fmt = null;
  let dataOffset = -1;
  let dataBytes = 0;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === "fmt ") {
      fmt = {
        format: buf.readUInt16LE(pos + 8),
        channels: buf.readUInt16LE(pos + 10),
        sampleRate: buf.readUInt32LE(pos + 12),
        bits: buf.readUInt16LE(pos + 22)
      };
    } else if (id === "data") {
      dataOffset = pos + 8;
      // Streaming writers sometimes leave 0 / 0xFFFFFFFF here; clamp to the file.
      dataBytes = Math.min(size === 0 ? buf.length - dataOffset : size, buf.length - dataOffset);
      break;
    }
    pos += 8 + size + (size % 2);
  }
  if (!fmt || dataOffset < 0) throw new Error("WAV is missing its fmt or data chunk.");
  if (fmt.bits !== 16 || (fmt.format !== 1 && fmt.format !== 0xfffe)) {
    throw new Error(`Unsupported WAV (format ${fmt.format}, ${fmt.bits}-bit). Expected 16-bit PCM.`);
  }
  const frames = Math.floor(dataBytes / (2 * fmt.channels));
  const mono = new Int16Array(frames);
  for (let i = 0; i < frames; i++) {
    let acc = 0;
    for (let c = 0; c < fmt.channels; c++) acc += buf.readInt16LE(dataOffset + (i * fmt.channels + c) * 2);
    mono[i] = Math.round(acc / fmt.channels);
  }
  return { sampleRate: fmt.sampleRate, channels: fmt.channels, samples: mono };
}

/** Wrap mono Int16 samples in a canonical 44-byte-header WAV. */
export function wrapPcm16Mono(samples, sampleRate) {
  const dataLen = samples.length * 2;
  const out = Buffer.alloc(44 + dataLen);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(36 + dataLen, 4);
  out.write("WAVE", 8, "ascii");
  out.write("fmt ", 12, "ascii");
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(sampleRate, 24);
  out.writeUInt32LE(sampleRate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36, "ascii");
  out.writeUInt32LE(dataLen, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(samples[i], 44 + i * 2);
  return out;
}

/** 4-point Catmull-Rom cubic resample (same maths as the Windows helper). */
export function resampleCubic(samples, srcRate, dstRate) {
  if (srcRate === dstRate || samples.length < 2) return samples;
  const n = samples.length;
  const m = Math.max(1, Math.round(n * (dstRate / srcRate)));
  const out = new Int16Array(m);
  const ratio = (n - 1) / Math.max(1, m - 1);
  for (let j = 0; j < m; j++) {
    const x = j * ratio;
    const i1 = Math.floor(x);
    const t = x - i1;
    const y0 = samples[i1 > 0 ? i1 - 1 : 0];
    const y1 = samples[i1];
    const y2 = samples[i1 + 1 < n ? i1 + 1 : n - 1];
    const y3 = samples[i1 + 2 < n ? i1 + 2 : n - 1];
    const a0 = -0.5 * y0 + 1.5 * y1 - 1.5 * y2 + 0.5 * y3;
    const a1 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3;
    const a2 = -0.5 * y0 + 0.5 * y2;
    const v = ((a0 * t + a1) * t + a2) * t + y1;
    out[j] = Math.max(-32768, Math.min(32767, Math.round(v)));
  }
  return out;
}

/** Any PCM16 WAV buffer -> { wav (44.1 kHz mono), samples, durationMs }. */
export function ensure44100Mono(wavBuf) {
  const parsed = parseWav(wavBuf);
  const samples = resampleCubic(parsed.samples, parsed.sampleRate, TARGET_RATE);
  return {
    wav: wrapPcm16Mono(samples, TARGET_RATE),
    samples,
    durationMs: Math.round((samples.length * 1000) / TARGET_RATE)
  };
}
