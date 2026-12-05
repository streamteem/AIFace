// 30-style-hologram.js — Style 1: "holographic-scifi"
// Glass, chrome, and neon cyan (#29e3ff) & magenta (#ff38b8) in deep blue darkness under a HUD.

function strokePoly(ctx, pts, closePath) {
  if (!pts || pts.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  if (closePath) ctx.closePath();
  ctx.stroke();
}

function fillPoly(ctx, pts) {
  if (!pts || pts.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(pts[0].sx, pts[0].sy);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].sx, pts[i].sy);
  ctx.closePath();
  ctx.fill();
}

function formatTimecode(sec) {
  const totalF = Math.floor(sec * 30);
  const ff = String(totalF % 30).padStart(2, "0");
  const ss = String(Math.floor(sec) % 60).padStart(2, "0");
  const mm = String(Math.floor(sec / 60) % 60).padStart(2, "0");
  const hh = String(Math.floor(sec / 3600)).padStart(2, "0");
  return `${hh}:${mm}:${ss}:${ff}`;
}

function renderHolographicScifi(ctx, w, h, head, sync, state) {
  const t = state.time;

  // 1. Deep blue darkness + volumetric haze backdrop
  const bg = ctx.createRadialGradient(head.cx, head.cy * 0.95, head.scale * 0.15, head.cx, head.cy, Math.max(w, h) * 0.78);
  bg.addColorStop(0, "#092347");
  bg.addColorStop(0.45, "#041024");
  bg.addColorStop(1, "#01050d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Volumetric light rays in haze rising from projector base
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const baseY = head.cy + head.scale * 1.28;
  const coneGrad = ctx.createLinearGradient(head.cx, baseY, head.cx, head.cy - head.scale * 1.25);
  coneGrad.addColorStop(0, `rgba(41, 227, 255, ${0.20 + sync.rms * 0.14})`);
  coneGrad.addColorStop(0.55, "rgba(41, 227, 255, 0.05)");
  coneGrad.addColorStop(1, "rgba(255, 56, 184, 0.0)");
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(head.cx - head.scale * 0.45, baseY);
  ctx.lineTo(head.cx + head.scale * 0.45, baseY);
  ctx.lineTo(head.cx + head.scale * 1.35, head.cy - head.scale * 1.3);
  ctx.lineTo(head.cx - head.scale * 1.35, head.cy - head.scale * 1.3);
  ctx.closePath();
  ctx.fill();

  // Subtle magenta counter-haze on right rim
  const magGlow = ctx.createRadialGradient(
    head.cx + head.scale * 0.72, head.cy - head.scale * 0.18, 10,
    head.cx + head.scale * 0.72, head.cy - head.scale * 0.18, head.scale * 1.15
  );
  magGlow.addColorStop(0, `rgba(255, 56, 184, ${0.14 + sync.high * 0.12})`);
  magGlow.addColorStop(1, "rgba(255, 56, 184, 0)");
  ctx.fillStyle = magGlow;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  // 2. Collar emitter rings
  ctx.save();
  for (let i = 0; i < head.collarRings.length; i++) {
    ctx.strokeStyle = i === 1 ? "rgba(255, 56, 184, 0.55)" : "rgba(41, 227, 255, 0.52)";
    ctx.lineWidth = i === 0 ? 1.8 : 1.1;
    strokePoly(ctx, head.collarRings[i], false);
  }
  ctx.restore();

  // 2b. Animated 3D Phosphorus (31_15 P) brain atom — interior cranial pass (nucleus, rear shells & cortical synapses)
  const brainAtom = computeBrainAtomFrame(head, sync, t);
  renderBrainAtomBack(ctx, brainAtom, head, sync);

  // 3. Glass & chrome holographic facets + wireframe mesh (with translucent crystal cranial window over the brain)
  ctx.save();
  for (let i = 0; i < head.tris.length; i++) {
    const tri = head.tris[i];
    const cyanAmt = 0.05 + tri.keyDot * 0.24 + tri.rim * 0.20;
    const magAmt = tri.rimDot * 0.26 + tri.rim * 0.14;
    const r = Math.round(18 + magAmt * 235 + tri.keyDot * 35);
    const g = Math.round(45 + cyanAmt * 185);
    const b = Math.round(85 + cyanAmt * 170 + magAmt * 110);
    const baseAlpha = tri.region === "neck" ? 0.24 : 0.34 + tri.rim * 0.26;
    const windowFactor =
      tri.meanY > 0.21 && tri.nz > 0.20
        ? Math.min(1, (tri.meanY - 0.21) / 0.22) * Math.min(1, (tri.nz - 0.20) / 0.48)
        : 0;
    const alpha = baseAlpha * (1 - 0.72 * windowFactor);

    ctx.beginPath();
    ctx.moveTo(tri.ax, tri.ay);
    ctx.lineTo(tri.bx, tri.by);
    ctx.lineTo(tri.cx, tri.cy);
    ctx.closePath();
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    ctx.fill();

    const wireBoost = 1 - 0.32 * windowFactor;
    ctx.strokeStyle = tri.rimDot > 0.38
      ? `rgba(255, 72, 196, ${((0.18 + tri.rim * 0.35) * wireBoost).toFixed(3)})`
      : `rgba(41, 227, 255, ${((0.12 + tri.keyDot * 0.28 + tri.rim * 0.22) * wireBoost).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.stroke();
  }
  ctx.restore();

  // 3b. Animated 3D Phosphorus (31_15 P) brain atom — front valence & L/K orbital arcs shining through crystal skull
  renderBrainAtomFront(ctx, brainAtom, head, sync);

  // 4. Glowing holographic facial features (eyes, brows, nose, 22-viseme mouth)
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.shadowColor = "#29e3ff";
  ctx.shadowBlur = 14;

  // Brows & nose ridge
  ctx.strokeStyle = "rgba(185, 248, 255, 0.88)";
  ctx.lineWidth = 2.2;
  strokePoly(ctx, head.browL, false);
  strokePoly(ctx, head.browR, false);

  ctx.strokeStyle = "rgba(41, 227, 255, 0.72)";
  ctx.lineWidth = 1.6;
  strokePoly(ctx, head.noseBridge, false);
  strokePoly(ctx, head.noseWings, false);

  // Eyes + HUD targeting reticles
  for (const eye of [head.eyeL, head.eyeR]) {
    ctx.fillStyle = "rgba(12, 56, 86, 0.65)";
    fillPoly(ctx, eye.lid);
    ctx.strokeStyle = "#5ef0ff";
    ctx.lineWidth = 2.0;
    strokePoly(ctx, eye.lid, true);

    if (eye.open > 0.18) {
      const r = eye.radius * Math.min(1, eye.open * 1.15);
      ctx.beginPath();
      ctx.arc(eye.iris.sx, eye.iris.sy, r, 0, Math.PI * 2);
      ctx.strokeStyle = "#29e3ff";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(eye.iris.sx, eye.iris.sy, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = "#e8fbff";
      ctx.fill();
    }
  }

  // Articulated 22-viseme holographic mouth + inner vocal harmonic bars
  ctx.shadowColor = sync.speaking ? "#ff38b8" : "#29e3ff";
  ctx.shadowBlur = 16;
  ctx.fillStyle = `rgba(18, 8, 36, ${0.55 + head.mouthState.open * 0.35})`;
  fillPoly(ctx, head.innerMouth);

  // Vocal harmonic bars inside mouth when open
  if (head.mouthState.open > 0.08) {
    const leftX = head.innerMouth[0].sx;
    const rightX = head.innerMouth[4].sx;
    const midY = (head.innerMouth[2].sy + head.innerMouth[6].sy) * 0.5;
    const maxH = Math.abs(head.innerMouth[6].sy - head.innerMouth[2].sy) * 0.72;
    const bars = 9;
    ctx.strokeStyle = "rgba(255, 110, 210, 0.78)";
    ctx.lineWidth = 2.0;
    for (let b = 1; b < bars; b++) {
      const u = b / bars;
      const bx = leftX + (rightX - leftX) * u;
      const wv = Math.abs(sync.wave[(b * 6) % 64] || 0.25);
      const bh = Math.max(1.5, maxH * (0.35 + wv * 0.9) * Math.sin(u * Math.PI));
      ctx.beginPath();
      ctx.moveTo(bx, midY - bh * 0.5);
      ctx.lineTo(bx, midY + bh * 0.5);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = "#29e3ff";
  ctx.lineWidth = 2.4;
  strokePoly(ctx, head.upperOuter, false);
  strokePoly(ctx, head.lowerOuter, false);

  ctx.strokeStyle = "rgba(232, 251, 255, 0.85)";
  ctx.lineWidth = 1.4;
  strokePoly(ctx, head.innerMouth, true);
  ctx.restore();

  // 5. Floating holographic HUD panels, corner brackets, timecode, scanlines & vignette
  const compact = w < 520;
  const pad = compact ? 10 : Math.max(18, Math.min(w, h) * 0.032);
  const brk = compact ? 16 : 26;
  ctx.save();
  ctx.strokeStyle = "rgba(41, 227, 255, 0.78)";
  ctx.lineWidth = compact ? 1.6 : 2;
  // 4 cyan corner brackets (frame unobstructed viewport or full stage)
  const corners = [
    [pad, pad + brk, pad, pad, pad + brk, pad],
    [w - pad - brk, pad, w - pad, pad, w - pad, pad + brk],
    [pad, h - pad - brk, pad, h - pad, pad + brk, h - pad],
    [w - pad - brk, h - pad, w - pad, h - pad, w - pad, h - pad - brk]
  ];
  for (const c of corners) {
    ctx.beginPath();
    ctx.moveTo(c[0], c[1]);
    ctx.lineTo(c[2], c[3]);
    ctx.lineTo(c[4], c[5]);
    ctx.stroke();
  }

  // Top-left timecode & bracketed header in #e8fbff with #29e3ff glow
  ctx.font = compact
    ? '600 10px "Cascadia Mono", "Consolas", monospace'
    : '600 12px "Cascadia Mono", "Consolas", monospace';
  ctx.fillStyle = "#29e3ff";
  ctx.fillText(
    compact
      ? `${formatTimecode(t)} · V${String(sync.visemeId).padStart(2, "0")}`
      : `TC ${formatTimecode(t)}  //  VISEME-${String(sync.visemeId).padStart(2, "0")}`,
    pad + 8,
    pad + (compact ? 15 : 22)
  );

  ctx.save();
  ctx.fillStyle = "#e8fbff";
  ctx.shadowColor = "#29e3ff";
  ctx.shadowBlur = 10;
  if (compact) {
    ctx.font = '600 9.5px "Segoe UI", sans-serif';
    ctx.textAlign = "left";
    ctx.fillText(sync.speaking ? "[ VOICE ACTIVE · 15-P ]" : "[ 15-P CORTEX · STANDBY ]", pad + 8, pad + 29);
  } else {
    ctx.font = '300 14px "Segoe UI", sans-serif';
    ctx.textAlign = "right";
    const statusTag = sync.speaking ? "[ NEURAL VOICE // ACTIVE ]" : "[ HOLOGRAPHIC AI // STANDBY ]";
    ctx.fillText(statusTag.split("").join(" "), w - pad - 12, pad + 22);
  }
  ctx.restore();

  // Side floating waveform & Phosphorus-15 cerebral core panels (when viewport wide enough)
  if (w > 620) {
    const pw = Math.min(185, w * 0.20);
    const px = pad + 12;
    const py = head.cy - 58;
    ctx.fillStyle = "rgba(6, 24, 48, 0.42)";
    ctx.strokeStyle = "rgba(41, 227, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.fillRect(px, py, pw, 112);
    ctx.strokeRect(px, py, pw, 112);

    ctx.fillStyle = "rgba(232, 251, 255, 0.78)";
    ctx.font = '11px "Cascadia Mono", "Consolas", monospace';
    ctx.fillText("[ VOCAL WAVEFORM ]", px + 10, py + 18);

    ctx.beginPath();
    for (let i = 0; i < 64; i++) {
      const wx = px + 10 + (i / 63) * (pw - 20);
      const wy = py + 62 + sync.wave[i] * 30;
      if (i === 0) ctx.moveTo(wx, wy);
      else ctx.lineTo(wx, wy);
    }
    ctx.strokeStyle = sync.speaking ? "#ff38b8" : "#29e3ff";
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = "rgba(41, 227, 255, 0.75)";
    ctx.fillText(`JAW ${(head.mouthState.open * 100).toFixed(0)}%  RMS ${(sync.rms * 100).toFixed(0)}%`, px + 10, py + 100);

    // Right-side Phosphorus-15 Cerebral Atom readout + leader line to brain cavity
    const rpx = w - pad - 12 - pw;
    const rpy = head.cy - 98;
    ctx.fillStyle = "rgba(6, 24, 48, 0.42)";
    ctx.strokeStyle = "rgba(41, 227, 255, 0.35)";
    ctx.lineWidth = 1;
    ctx.fillRect(rpx, rpy, pw, 94);
    ctx.strokeRect(rpx, rpy, pw, 94);

    // Subtle holographic callout leader line from cortex core to panel
    const anchorX = brainAtom.origin.sx + head.scale * 0.30;
    const anchorY = brainAtom.origin.sy - head.scale * 0.04;
    if (anchorX < rpx - 12) {
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(anchorX + 18, rpy + 24);
      ctx.lineTo(rpx, rpy + 24);
      ctx.strokeStyle = "rgba(41, 227, 255, 0.38)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#ff38b8";
      ctx.beginPath();
      ctx.arc(anchorX, anchorY, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(232, 251, 255, 0.82)";
    ctx.fillText("[ 15-P // PHOSPHORUS ]", rpx + 10, rpy + 18);
    ctx.fillStyle = "rgba(41, 227, 255, 0.78)";
    ctx.fillText("SHELLS  2 · 8 · 5  (e15)", rpx + 10, rpy + 42);
    ctx.fillStyle = "rgba(255, 118, 218, 0.82)";
    ctx.fillText("NUCLEUS 15p + 16n (31P)", rpx + 10, rpy + 62);
    ctx.fillStyle = "rgba(41, 227, 255, 0.75)";
    const atpFlux = Math.min(999, Math.round(100 + brainAtom.excitation * 185));
    ctx.fillText(`ATP FLUX ${atpFlux}%`, rpx + 10, rpy + 82);
  }

  // Sweeping scanline + horizontal scanlines
  const sweepY = ((t * 115) % (h + 120)) - 60;
  const sweepGrad = ctx.createLinearGradient(0, sweepY - 32, 0, sweepY + 32);
  sweepGrad.addColorStop(0, "rgba(41, 227, 255, 0)");
  sweepGrad.addColorStop(0.5, "rgba(41, 227, 255, 0.11)");
  sweepGrad.addColorStop(1, "rgba(41, 227, 255, 0)");
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(0, sweepY - 32, w, 64);

  ctx.fillStyle = "rgba(4, 14, 28, 0.24)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1.4);
  }

  // Vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.30, w * 0.5, h * 0.5, Math.max(w, h) * 0.74);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,3,10,0.68)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
