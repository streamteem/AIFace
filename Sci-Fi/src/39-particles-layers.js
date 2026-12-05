// 39-particles-layers.js — Pure Canvas 2D 3D-projected layer renderers for Style 2 ("glowing-3d-explainer").
// Consumes PARTICLE_FX_DATA from 38-particles-fx.js.

function drawParticlesStarfield(ctx, w, h, head, sync, t, fullStarfield) {
  // Subtle cosmic depth washes
  const wash1 = ctx.createRadialGradient(
    w * 0.72, h * 0.24, 10,
    w * 0.72, h * 0.24, Math.max(w, h) * 0.58
  );
  wash1.addColorStop(0, `rgba(42, 102, 204, ${fullStarfield ? 0.14 : 0.07})`);
  wash1.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = wash1;
  ctx.fillRect(0, 0, w, h);

  const wash2 = ctx.createRadialGradient(
    w * 0.26, h * 0.68, 10,
    w * 0.26, h * 0.68, Math.max(w, h) * 0.52
  );
  wash2.addColorStop(0, `rgba(255, 196, 58, ${(fullStarfield ? 0.065 : 0.03) + sync.rms * 0.03})`);
  wash2.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = wash2;
  ctx.fillRect(0, 0, w, h);

  if (!fullStarfield) return;

  // 135 3D parallax deep-space stars
  const origin = head.project3D(0, 0, 0);
  const panShiftX = (origin.sx - w * 0.5) * -0.22;
  const panShiftY = (origin.sy - h * 0.42) * -0.22;

  const stars = PARTICLE_FX_DATA.stars;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const driftX = t * 3.2 * s.depth;
    const driftY = Math.sin(t * 0.18 + s.twinkle) * 5 * s.depth;
    const sx = ((s.u * w + panShiftX * s.depth + driftX) % w + w) % w;
    const sy = ((s.v * h + panShiftY * s.depth + driftY) % h + h) % h;
    const tw = 0.52 + 0.48 * Math.sin(t * (1.4 + s.depth * 1.8) + s.twinkle);
    const alpha = (0.18 + 0.62 * s.depth) * tw;
    const r = s.size * (0.65 + 0.55 * s.depth);

    ctx.fillStyle = `rgba(${s.rgb}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();

    // Subtle 4-point diffraction cross on bright foreground stars
    if (s.size > 1.68 && s.depth > 0.55) {
      const arm = r * 3.4;
      ctx.strokeStyle = `rgba(${s.rgb}, ${(alpha * 0.42).toFixed(3)})`;
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(sx - arm, sy); ctx.lineTo(sx + arm, sy);
      ctx.moveTo(sx, sy - arm); ctx.lineTo(sx, sy + arm);
      ctx.stroke();
    }
  }
}

function drawAstrolabeHalf(ctx, head, sync, t, ph, zPivot, drawFront) {
  const proj = head.project3D;
  const rings = PARTICLE_FX_DATA.astrolabeRings;
  const segs = 72;
  const scaleFactor = Math.max(0.75, Math.min(1.35, head.scale / 170));

  for (let ri = 0; ri < rings.length; ri++) {
    const ring = rings[ri];
    const baseAlpha = ri === 0 ? 0.36 + sync.rms * 0.32 : ri === 1 ? 0.28 + sync.rms * 0.16 : 0.17;
    const alpha = Math.min(0.92, drawFront ? baseAlpha : baseAlpha * 0.46);

    ctx.save();
    if (ring.dotted) ctx.setLineDash([2.5, 5.5]);
    ctx.strokeStyle = `rgba(${ring.rgb}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = (ri === 0 ? 1.65 : 1.15) * (drawFront ? 1.12 : 0.85) * scaleFactor;

    ctx.beginPath();
    let pen = false;
    for (let k = 0; k <= segs; k++) {
      const a = (k / segs) * Math.PI * 2;
      const wv = ring.waveAmp > 0 ? (sync.wave[k % 64] || 0) : 0;
      const p3 = evalAstrolabe3D(ring, a, t, wv);
      const pr = proj(p3.x, p3.y, p3.z);
      if ((pr.wz >= zPivot) === drawFront) {
        if (!pen) { ctx.moveTo(pr.sx, pr.sy); pen = true; }
        else ctx.lineTo(pr.sx, pr.sy);
      } else {
        pen = false;
      }
    }
    ctx.stroke();
    ctx.restore();

    // Degree tick marks along 3D ring
    const tickAlpha = alpha * 0.72;
    ctx.strokeStyle = `rgba(${ring.rgb}, ${tickAlpha.toFixed(3)})`;
    ctx.lineWidth = 1.0 * scaleFactor;
    ctx.beginPath();
    for (let tk = 0; tk < ring.ticks; tk++) {
      const ta = (tk / ring.ticks) * Math.PI * 2;
      const inner3 = evalAstrolabe3D(ring, ta, t, -0.22);
      const outer3 = evalAstrolabe3D(ring, ta, t, tk % 4 === 0 ? 0.42 : 0.22);
      const pi = proj(inner3.x, inner3.y, inner3.z);
      if ((pi.wz >= zPivot) !== drawFront) continue;
      const po = proj(outer3.x, outer3.y, outer3.z);
      ctx.moveTo(pi.sx, pi.sy);
      ctx.lineTo(po.sx, po.sy);
    }
    ctx.stroke();

    // Racing comparison marker + swept comet arc (glowing-3d-explainer signature motif)
    if (ring.markerHex) {
      const mAng = ph * ring.markerSpeed + ri * 1.9;
      const dir = Math.sign(ring.markerSpeed) || 1;
      const trailSteps = 14;
      for (let ts = 1; ts <= trailSteps; ts++) {
        const u0 = (ts - 1) / trailSteps;
        const u1 = ts / trailSteps;
        const a0 = mAng - dir * 0.55 * (1 - u0);
        const a1 = mAng - dir * 0.55 * (1 - u1);
        const p0 = proj(...Object.values(evalAstrolabe3D(ring, a0, t, 0)));
        const p1 = proj(...Object.values(evalAstrolabe3D(ring, a1, t, 0)));
        if ((p1.wz >= zPivot) !== drawFront) continue;
        ctx.strokeStyle = `rgba(${ring.rgb}, ${((drawFront ? 0.72 : 0.36) * u1 * u1).toFixed(3)})`;
        ctx.lineWidth = (1.2 + 2.6 * u1) * scaleFactor;
        ctx.beginPath();
        ctx.moveTo(p0.sx, p0.sy);
        ctx.lineTo(p1.sx, p1.sy);
        ctx.stroke();
      }

      const m3 = evalAstrolabe3D(ring, mAng, t, 0);
      const mp = proj(m3.x, m3.y, m3.z);
      if ((mp.wz >= zPivot) === drawFront) {
        const mr = (3.4 + sync.rms * 1.6) * scaleFactor * mp.persp;
        const halo = ctx.createRadialGradient(mp.sx, mp.sy, 0, mp.sx, mp.sy, mr * 3.4);
        halo.addColorStop(0, ring.coreHex);
        halo.addColorStop(0.35, ring.markerHex);
        halo.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(mp.sx, mp.sy, mr * 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = ring.coreHex;
        ctx.beginPath();
        ctx.arc(mp.sx, mp.sy, mr * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function drawVortexStream(ctx, head, sync, ph) {
  const proj = head.project3D;
  const motes = PARTICLE_FX_DATA.vortexMotes;
  const sFactor = Math.max(0.75, Math.min(1.35, head.scale / 170));

  for (let i = 0; i < motes.length; i++) {
    const m = motes[i];
    const u = (m.seed + ph * 0.20) % 1; // 0 at base funnel, 1 merging into collar/jaw
    const uPrev = Math.max(0, u - 0.042);

    const posAt = (val) => {
      const y = -1.26 + val * 0.62;
      const rad = (0.68 * (1 - val) + 0.33 * val) + m.radJitter + sync.rms * 0.04;
      const ang = (m.arm / 3) * Math.PI * 2 + val * 5.4 - ph * 1.15;
      return proj(Math.cos(ang) * rad, y, Math.sin(ang) * rad - 0.09);
    };

    const pNow = posAt(u);
    const pTail = posAt(uPrev);
    const fade = Math.sin(u * Math.PI);
    const alpha = fade * (0.34 + sync.rms * 0.36);
    const rgb = m.gold ? "255, 212, 71" : "77, 168, 255";

    ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.75).toFixed(3)})`;
    ctx.lineWidth = m.size * sFactor * 0.9;
    ctx.beginPath();
    ctx.moveTo(pTail.sx, pTail.sy);
    ctx.lineTo(pNow.sx, pNow.sy);
    ctx.stroke();

    ctx.fillStyle = m.gold
      ? `rgba(255, 240, 185, ${Math.min(0.95, alpha * 1.25).toFixed(3)})`
      : `rgba(145, 208, 255, ${Math.min(0.95, alpha * 1.15).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pNow.sx, pNow.sy, m.size * sFactor * pNow.persp * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBrainNebula(ctx, head, sync, t, ph) {
  const proj = head.project3D;
  const center = proj(0, 0.54, -0.02);
  const auraR = head.scale * (0.50 + sync.rms * 0.12);
  const sFactor = Math.max(0.75, Math.min(1.35, head.scale / 170));

  // 1. Rich two-hemisphere bioluminescent cerebral core glow
  const glow = ctx.createRadialGradient(center.sx, center.sy, auraR * 0.04, center.sx, center.sy, auraR);
  glow.addColorStop(0, `rgba(255, 232, 138, ${(0.34 + sync.rms * 0.28).toFixed(3)})`);
  glow.addColorStop(0.38, `rgba(77, 168, 255, ${(0.26 + (sync.speaking ? 0.10 : 0)).toFixed(3)})`);
  glow.addColorStop(0.75, "rgba(38, 96, 210, 0.09)");
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(center.sx, center.sy, auraR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Sculpted 3D Left & Right Cerebral Hemisphere Gyri Fold Contours
  for (const hemi of [-1, 1]) {
    for (let band = 0; band < 4; band++) {
      const lat = 0.34 + band * 0.12;
      const rx = 0.42 - band * 0.065;
      const rz = 0.44 - band * 0.055;
      ctx.beginPath();
      for (let s = 0; s <= 28; s++) {
        const u = (s / 28) * Math.PI; // front pole -> back pole
        const gyriWiggle = Math.sin(u * 7 + band * 1.9 + ph * 0.8) * 0.022;
        const x = hemi * (0.045 + Math.sin(u) * rx + gyriWiggle);
        const y = lat + Math.sin(u) * 0.13 + Math.cos(u * 5 + band) * 0.015;
        const z = Math.cos(u) * rz - 0.02;
        const pr = proj(x, y, z);
        if (s === 0) ctx.moveTo(pr.sx, pr.sy);
        else ctx.lineTo(pr.sx, pr.sy);
      }
      const isBrocaHemi = hemi < 0 && band <= 1;
      const foldAlpha = isBrocaHemi
        ? 0.24 + sync.rms * 0.36 + (sync.speaking ? 0.14 : 0)
        : 0.18 + 0.08 * Math.sin(ph * 2.0 + band + hemi);
      ctx.strokeStyle = isBrocaHemi
        ? `rgba(255, 216, 92, ${foldAlpha.toFixed(3)})`
        : `rgba(98, 188, 255, ${foldAlpha.toFixed(3)})`;
      ctx.lineWidth = (isBrocaHemi ? 1.35 : 1.0) * sFactor;
      ctx.stroke();
    }
  }

  // 3. Corpus callosum cross-hemisphere commissural bridges + traveling sparks
  const arcs = PARTICLE_FX_DATA.callosumArcs;
  ctx.lineWidth = 1.0 * sFactor;
  for (let k = 0; k < arcs.length; k++) {
    const a = arcs[k];
    const pL = proj(-0.18, a.y, a.z);
    const pM = proj(0.0, a.y + 0.048, a.z);
    const pR = proj(0.18, a.y, a.z);
    const pulse = 0.5 + 0.5 * Math.sin(ph * 3.4 + a.phase);
    ctx.strokeStyle = `rgba(255, 216, 92, ${(0.16 + pulse * 0.28 + sync.rms * 0.20).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(pL.sx, pL.sy);
    ctx.quadraticCurveTo(pM.sx, pM.sy, pR.sx, pR.sy);
    ctx.stroke();

    if (k % 3 === 0) {
      const u = (ph * 0.65 + k * 0.19) % 1;
      const inv = 1 - u;
      const sx = inv * inv * pL.sx + 2 * inv * u * pM.sx + u * u * pR.sx;
      const sy = inv * inv * pL.sy + 2 * inv * u * pM.sy + u * u * pR.sy;
      ctx.fillStyle = "rgba(255, 250, 220, 0.85)";
      ctx.beginPath();
      ctx.arc(sx, sy, 1.7 * sFactor, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 4. Project 340 cortical star-neurons + micro-axons
  const raw = PARTICLE_FX_DATA.brainNeurons;
  const pNodes = new Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const n = raw[i];
    const pr = proj(n.x, n.y + 0.03, n.z);
    pNodes[i] = { ...pr, n };
  }

  const axons = PARTICLE_FX_DATA.brainAxons;
  ctx.lineWidth = 0.8;
  for (let i = 0; i < axons.length; i++) {
    const pa = pNodes[axons[i][0]];
    const pb = pNodes[axons[i][1]];
    const speechActive = pa.n.lobe === "broca" || pa.n.lobe === "wernicke";
    const alpha = speechActive
      ? 0.14 + sync.rms * 0.34 + (sync.speaking ? 0.12 : 0)
      : 0.09 + 0.06 * Math.sin(ph * 1.8 + pa.n.phase);
    ctx.strokeStyle = speechActive
      ? `rgba(255, 212, 71, ${alpha.toFixed(3)})`
      : `rgba(77, 168, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(pa.sx, pa.sy);
    ctx.lineTo(pb.sx, pb.sy);
    ctx.stroke();
  }

  pNodes.sort((a, b) => a.wz - b.wz);
  for (let i = 0; i < pNodes.length; i++) {
    const p = pNodes[i];
    const n = p.n;
    const wave = 0.5 + 0.5 * Math.sin(ph * 2.5 - n.z * 5.2 + n.phase);

    let act = 0.30 + 0.48 * wave;
    let isGold = wave > 0.58;
    if (n.lobe === "broca") {
      act = Math.min(1.45, act + (sync.speaking ? 0.48 : 0.12) + sync.rms * 1.30);
      if (sync.speaking || wave > 0.32) isGold = true;
    } else if (n.lobe === "wernicke") {
      act = Math.min(1.35, act + (sync.speaking ? 0.34 : 0.08) + sync.high * 1.20);
      if (sync.speaking && wave > 0.32) isGold = true;
    } else if (n.lobe === "prefrontal") {
      act += 0.22 * Math.sin(t * 2.1 + n.phase);
    }

    const r = n.size * sFactor * p.persp * (0.78 + act * 0.44);
    const alpha = Math.max(0.18, Math.min(0.98, act * 0.84));
    ctx.fillStyle = isGold
      ? (act > 0.92 ? `rgba(255, 250, 224, ${alpha.toFixed(3)})` : `rgba(255, 214, 78, ${alpha.toFixed(3)})`)
      : `rgba(108, 192, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Six luminous cortical lobe hub beacons (Broca, Wernicke, Prefrontal, Parietal)
  const hubs = [
    { x: -0.26, y: 0.46, z:  0.26, gold: true,  boost: 0.55 + sync.rms * 0.95 }, // Broca's hub
    { x:  0.26, y: 0.46, z:  0.26, gold: false, boost: 0.35 + sync.rms * 0.55 }, // Right frontal
    { x: -0.15, y: 0.66, z:  0.14, gold: false, boost: 0.40 + 0.25 * Math.sin(ph * 2.2) },
    { x:  0.15, y: 0.66, z:  0.14, gold: true,  boost: 0.40 + 0.25 * Math.cos(ph * 2.2) },
    { x: -0.34, y: 0.52, z: -0.06, gold: true,  boost: 0.35 + sync.high * 0.85 }, // Left Wernicke
    { x:  0.34, y: 0.52, z: -0.06, gold: false, boost: 0.35 + sync.high * 0.70 }
  ];
  for (let hIdx = 0; hIdx < hubs.length; hIdx++) {
    const hb = hubs[hIdx];
    const hp = proj(hb.x, hb.y, hb.z);
    const hr = (3.2 + hb.boost * 2.8) * sFactor * hp.persp;
    const hg = ctx.createRadialGradient(hp.sx, hp.sy, 0, hp.sx, hp.sy, hr * 3.2);
    hg.addColorStop(0, "#ffffff");
    hg.addColorStop(0.35, hb.gold ? "#ffd447" : "#4da8ff");
    hg.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.arc(hp.sx, hp.sy, hr * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNeuralConnectome(ctx, head, sync, ph, dimUpperWindow) {
  const byId = head.pointsById;
  const edges = PARTICLE_FX_DATA.constellationEdges;

  // 1. Geodesic 3D constellation web across surface particles
  ctx.lineWidth = 0.85;
  for (let i = 0; i < edges.length; i++) {
    const e = edges[i];
    const pa = byId[e.a];
    const pb = byId[e.b];
    if (!pa || !pb) continue;
    const meanNz = (pa.wnz + pb.wnz) * 0.5;
    if (meanNz < -0.15) continue;

    let winAtten = 1.0;
    if (dimUpperWindow && (pa.ly + pb.ly) * 0.5 > 0.22 && meanNz > 0.18) {
      winAtten = 0.28;
    }

    const pulse = 0.5 + 0.5 * Math.sin(ph * 2.6 - (pa.ly + pb.ly) * 2.2 + pa.phase);
    const keyMean = (pa.keyDot + pb.keyDot) * 0.5;
    const alpha = (0.07 + 0.14 * Math.max(0, meanNz) + 0.09 * pulse + sync.rms * 0.10) * winAtten;

    ctx.strokeStyle = keyMean > 0.36
      ? `rgba(255, 212, 71, ${alpha.toFixed(3)})`
      : `rgba(77, 168, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(pa.sx, pa.sy);
    ctx.lineTo(pb.sx, pb.sy);
    ctx.stroke();
  }

  // 2. 6 Anatomical 3D neural tracts + traveling action-potential sparks (cortex -> lips & eyes)
  const proj = head.project3D;
  const tracts = PARTICLE_FX_DATA.neuralTracts;
  const sFactor = Math.max(0.75, Math.min(1.35, head.scale / 170));
  const jawDrop = head.mouthState.open * 0.145 * (1 - head.mouthState.press * 0.85);

  for (let ti = 0; ti < tracts.length; ti++) {
    const tr = tracts[ti];
    // Adjust final lip anchor dynamically with jaw opening for speech tracts
    const pts3 = tr.pts.map((p, idx) =>
      tr.kind === "speech" && idx === tr.pts.length - 1
        ? [p[0], p[1] - jawDrop * 0.45, p[2]]
        : p
    );

    // Subtle tract guide filament
    ctx.strokeStyle = `rgba(${tr.color}, ${(tr.kind === "speech" ? 0.20 + sync.rms * 0.28 : 0.16).toFixed(3)})`;
    ctx.lineWidth = 1.15 * sFactor;
    ctx.beginPath();
    for (let s = 0; s <= 18; s++) {
      const p3 = samplePolyline3D(pts3, s / 18);
      const pr = proj(p3[0], p3[1], p3[2]);
      if (s === 0) ctx.moveTo(pr.sx, pr.sy);
      else ctx.lineTo(pr.sx, pr.sy);
    }
    ctx.stroke();

    // 2 staggered traveling synaptic sparks per tract
    const sparkSpeed = tr.speed * (tr.kind === "speech" ? (sync.speaking ? 1.35 : 0.55) : 0.85);
    for (let sp = 0; sp < 2; sp++) {
      const headU = (ph * sparkSpeed * 0.42 + tr.phase + sp * 0.5) % 1;
      const tailSteps = 7;
      for (let k = 1; k <= tailSteps; k++) {
        const u0 = Math.max(0, headU - (1 - (k - 1) / tailSteps) * 0.16);
        const u1 = Math.max(0, headU - (1 - k / tailSteps) * 0.16);
        if (u1 <= u0) continue;
        const a0 = proj(...samplePolyline3D(pts3, u0));
        const a1 = proj(...samplePolyline3D(pts3, u1));
        const frac = k / tailSteps;
        ctx.strokeStyle = `rgba(${tr.color}, ${(0.68 * frac * frac).toFixed(3)})`;
        ctx.lineWidth = (0.9 + 2.1 * frac) * sFactor;
        ctx.beginPath();
        ctx.moveTo(a0.sx, a0.sy);
        ctx.lineTo(a1.sx, a1.sy);
        ctx.stroke();
      }

      const hp = proj(...samplePolyline3D(pts3, headU));
      const sr = (2.1 + (tr.kind === "speech" ? sync.rms * 1.8 : 0.5)) * sFactor * hp.persp;
      ctx.fillStyle = tr.core;
      ctx.beginPath();
      ctx.arc(hp.sx, hp.sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawRisingEmbers(ctx, head, sync, t, ph) {
  const proj = head.project3D;
  const embers = PARTICLE_FX_DATA.embers;
  const sFactor = Math.max(0.75, Math.min(1.35, head.scale / 170));

  for (let i = 0; i < embers.length; i++) {
    const e = embers[i];
    const life = (e.seed + ph * e.speed * 0.42) % 1;
    const fade = Math.sin(life * Math.PI);
    const curlX = Math.sin(t * 1.5 + e.phase + life * 4.0) * 0.085 * life;
    const curlZ = Math.cos(t * 1.3 + e.phase + life * 3.5) * 0.085 * life;
    const rise = life * (0.46 + sync.rms * 0.24);

    const x = e.bx * (1 + life * 0.14) + curlX;
    const y = e.by + rise;
    const z = e.bz * (1 + life * 0.14) + curlZ;

    const pNow = proj(x, y, z);
    const pTail = proj(x - curlX * 0.28, y - 0.045 - sync.rms * 0.03, z - curlZ * 0.28);
    const alpha = fade * (0.38 + sync.rms * 0.42);
    const rgb = e.gold ? "255, 216, 92" : "98, 184, 255";

    ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.65).toFixed(3)})`;
    ctx.lineWidth = e.size * sFactor * 0.72;
    ctx.beginPath();
    ctx.moveTo(pTail.sx, pTail.sy);
    ctx.lineTo(pNow.sx, pNow.sy);
    ctx.stroke();

    ctx.fillStyle = e.gold
      ? `rgba(255, 246, 205, ${Math.min(0.95, alpha * 1.2).toFixed(3)})`
      : `rgba(195, 232, 255, ${Math.min(0.95, alpha * 1.1).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pNow.sx, pNow.sy, e.size * sFactor * pNow.persp * 0.85, 0, Math.PI * 2);
    ctx.fill();
  }
}
