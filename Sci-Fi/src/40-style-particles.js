// 40-style-particles.js — Style 2: "glowing-3d-explainer"
// Upgraded 3D particle construct with selectable modes ("all", "neural-connectome",
// "vortex-swarm", "brain-nebula", "astrolabe-rings"), true 3D surface-normal gold/cobalt
// shading, spherical vocal shockwaves, and responsive wide + side-panel telemetry chips.

function drawParticlePoint(ctx, pt, head, sync, t, ph, useSwarm, useBrain) {
  const shimmer = 0.76 + 0.24 * Math.sin(t * 3.1 + pt.phase);

  if (pt.region === "halo") {
    const rHalo = pt.size * pt.persp * 0.88;
    ctx.fillStyle = `rgba(98, 184, 255, ${(0.30 * shimmer).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, rHalo, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Optional 3D spherical vocal shockwave radiating from the mouth (0, -0.335, 0.82)
  let sx = pt.sx;
  let sy = pt.sy;
  let rippleBoost = 0;
  if (useSwarm) {
    const dMouth = Math.hypot(pt.lx, pt.ly + 0.335, pt.lz - 0.82);
    const vocalEnergy = sync.rms * 1.15 + head.mouthState.open * 0.42 + (sync.speaking ? 0.12 : 0.03);
    const wave = Math.pow(Math.max(0, Math.sin(dMouth * 15.0 - ph * 6.4)), 3);
    rippleBoost = wave * vocalEnergy * Math.exp(-dMouth * 0.72);
    const disp = rippleBoost * head.scale * 0.024 * pt.persp;
    sx += pt.wnx * disp;
    sy -= pt.wny * disp;
  }

  // Cranial window attenuation so the 3D two-hemisphere brain cloud shines clearly inside
  let winFactor = 1.0;
  if (useBrain && pt.ly > 0.19 && pt.wnz > 0.18) {
    const u = Math.min(1, (pt.ly - 0.19) / 0.24) * Math.min(1, (pt.wnz - 0.18) / 0.32);
    winFactor = 1 - u * 0.82;
  }

  // True 3D surface-normal lighting: warm champagne-gold key + electric cobalt Fresnel rim
  const key = pt.keyDot;
  const rim = pt.rim;
  const rDot = pt.size * pt.persp * (1.06 + sync.rms * 0.18 + rippleBoost * 0.65);

  if (key > 0.42 || rippleBoost > 0.22) {
    const hot = Math.min(1, (key - 0.32) * 1.15 + rippleBoost * 0.9);
    const g = Math.round(208 + hot * 40);
    const b = Math.round(76 + hot * 145);
    const alpha = Math.min(0.98, (0.44 + key * 0.50 + rippleBoost * 0.45) * shimmer * winFactor);
    ctx.fillStyle = `rgba(255, ${g}, ${b}, ${alpha.toFixed(3)})`;
  } else if (rim > 0.42) {
    // Grazing 3D silhouette -> crisp electric ice-blue rim light (kept strong around skull)
    const alpha = Math.min(0.95, (0.32 + rim * 0.58) * shimmer);
    ctx.fillStyle = `rgba(88, 182, 255, ${alpha.toFixed(3)})`;
  } else {
    // Mid/shadow sculptural planes -> deep sapphire-cobalt
    const depthNorm = Math.max(0, Math.min(1, (pt.wz + 0.95) / 1.85));
    const alpha = (0.18 + depthNorm * 0.36) * shimmer * winFactor;
    ctx.fillStyle = `rgba(56, 138, 240, ${alpha.toFixed(3)})`;
  }

  ctx.beginPath();
  ctx.arc(sx, sy, rDot, 0, Math.PI * 2);
  ctx.fill();

  // Pinpoint white-gold specular spark on prominent front hero particles
  if ((pt.size > 2.05 && key > 0.58 && winFactor > 0.6) || rippleBoost > 0.42) {
    ctx.fillStyle = `rgba(255, 252, 232, ${(0.55 * shimmer).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, rDot * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawMinimal3DHaloRing(ctx, head, sync, t, zPivot, drawFront) {
  const proj = head.project3D;
  const segs = 64;
  ctx.strokeStyle = drawFront
    ? `rgba(255, 212, 71, ${(0.22 + sync.rms * 0.25).toFixed(3)})`
    : "rgba(77, 168, 255, 0.14)";
  ctx.lineWidth = drawFront ? 1.3 : 0.95;
  ctx.beginPath();
  let pen = false;
  for (let k = 0; k <= segs; k++) {
    const a = (k / segs) * Math.PI * 2 + t * 0.14;
    const r = 1.20 + (sync.wave[k % 64] || 0) * 0.06;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const pr = proj(x, -z * 0.32 - 0.04, z * 0.94 - 0.04);
    if ((pr.wz >= zPivot) === drawFront) {
      if (!pen) { ctx.moveTo(pr.sx, pr.sy); pen = true; }
      else ctx.lineTo(pr.sx, pr.sy);
    } else {
      pen = false;
    }
  }
  ctx.stroke();
}

function renderGlowingParticles(ctx, w, h, head, sync, state) {
  const t = state.time;
  const mode = PARTICLE_MODES[state.particleMode] ? state.particleMode : "all";
  const useAll = mode === "all";
  const useConnectome = useAll || mode === "neural-connectome";
  const useSwarm = useAll || mode === "vortex-swarm";
  const useBrain = useAll || mode === "brain-nebula";
  const useAstrolabe = useAll || mode === "astrolabe-rings";

  const ph = stepParticleFxPhase(t, sync);
  const zPivot = head.project3D(0, 0, -0.04).wz;

  // 1. Deep-space backdrop + starfield + volumetric core bloom
  ctx.fillStyle = "#030409";
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  drawParticlesStarfield(ctx, w, h, head, sync, t, useAstrolabe);

  const coreBloom = ctx.createRadialGradient(
    head.cx, head.cy - head.scale * 0.06, 8,
    head.cx, head.cy, head.scale * 1.48
  );
  coreBloom.addColorStop(0, `rgba(77, 168, 255, ${(0.15 + sync.rms * 0.11).toFixed(3)})`);
  coreBloom.addColorStop(0.52, `rgba(255, 212, 71, ${(0.045 + sync.rms * 0.04).toFixed(3)})`);
  coreBloom.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = coreBloom;
  ctx.fillRect(0, 0, w, h);

  // 2. Rear halves of 3D astrolabe / orbital rings (behind head)
  if (useAstrolabe) {
    drawAstrolabeHalf(ctx, head, sync, t, ph, zPivot, false);
  } else {
    drawMinimal3DHaloRing(ctx, head, sync, t, zPivot, false);
  }

  // 3. Collar helical particle accretion vortex (Swarm mode)
  if (useSwarm) {
    drawVortexStream(ctx, head, sync, ph);
  }

  // 4. Rear hemisphere of 3D particle cloud
  for (let i = 0; i < head.points.length; i++) {
    const pt = head.points[i];
    if (pt.wz >= zPivot) break;
    drawParticlePoint(ctx, pt, head, sync, t, ph, useSwarm, useBrain);
  }

  // 5. Interior 3D Bioluminescent Two-Hemisphere Brain Cloud (Brain Nebula mode)
  if (useBrain) {
    drawBrainNebula(ctx, head, sync, t, ph);
  }

  // 6. 3D Geodesic Neural Connectome + Synaptic Tracts (Neural Web mode)
  if (useConnectome) {
    drawNeuralConnectome(ctx, head, sync, ph, useBrain);
  }

  // 7. Front hemisphere of 3D particle cloud (normal-shaded + syllable ripples)
  for (let i = 0; i < head.points.length; i++) {
    const pt = head.points[i];
    if (pt.wz < zPivot) continue;
    drawParticlePoint(ctx, pt, head, sync, t, ph, useSwarm, useBrain);
  }

  // 8. Rising golden & ice-blue stardust embers (Swarm mode)
  if (useSwarm) {
    drawRisingEmbers(ctx, head, sync, t, ph);
  }

  // 9. Sculpted glowing yellow (#ffd447) & ice-blue (#4da8ff) facial features
  ctx.shadowColor = "#ffd447";
  ctx.shadowBlur = 15;
  ctx.strokeStyle = "#ffd447";
  ctx.lineWidth = 2.1;
  strokePoly(ctx, head.browL, false);
  strokePoly(ctx, head.browR, false);

  ctx.strokeStyle = "rgba(77, 168, 255, 0.88)";
  ctx.shadowColor = "#4da8ff";
  ctx.lineWidth = 1.65;
  strokePoly(ctx, head.noseBridge, false);
  strokePoly(ctx, head.noseWings, false);

  for (const eye of [head.eyeL, head.eyeR]) {
    ctx.shadowColor = "#4da8ff";
    ctx.strokeStyle = "#88cbff";
    ctx.lineWidth = 1.85;
    strokePoly(ctx, eye.lid, true);

    if (eye.open > 0.18) {
      const ir = eye.radius * 0.54 * eye.open;
      ctx.shadowColor = "#ffd447";
      ctx.fillStyle = "#ffd447";
      ctx.beginPath();
      ctx.arc(eye.iris.sx, eye.iris.sy, ir, 0, Math.PI * 2);
      ctx.fill();

      // Hot specular catchlight for lifelike focus
      ctx.shadowBlur = 0;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(eye.iris.sx - ir * 0.28, eye.iris.sy - ir * 0.28, Math.max(1.1, ir * 0.30), 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 15;
    }
  }

  // Glowing yellow 22-viseme lip contours
  ctx.shadowColor = "#ffd447";
  ctx.shadowBlur = 18;
  ctx.strokeStyle = "#ffd447";
  ctx.lineWidth = 2.5;
  strokePoly(ctx, head.upperOuter, false);
  strokePoly(ctx, head.lowerOuter, false);

  ctx.strokeStyle = "rgba(255, 245, 196, 0.84)";
  ctx.lineWidth = 1.3;
  strokePoly(ctx, head.innerMouth, true);
  ctx.shadowBlur = 0;

  // 10. Front halves of 3D astrolabe / orbital rings (passing in front of collar/chin)
  if (useAstrolabe) {
    drawAstrolabeHalf(ctx, head, sync, t, ph, zPivot, true);
  } else {
    drawMinimal3DHaloRing(ctx, head, sync, t, zPivot, true);
  }
  ctx.restore();

  // 11. Signature glowing-3d-explainer HUD: progress bar, dual counters & responsive label chips
  ctx.save();
  const compact = w < 560;
  const topY = compact ? 12 : 18;
  const barX = compact ? 14 : Math.max(24, w * 0.05);
  const barW = w - barX * 2;
  ctx.fillStyle = "rgba(255, 255, 255, 0.10)";
  ctx.fillRect(barX, topY, barW, 3);

  const prog = sync.speaking ? sync.progress : ((t * 0.08) % 1);
  ctx.shadowColor = "#ffd447";
  ctx.shadowBlur = 10;
  ctx.fillStyle = "#ffd447";
  ctx.fillRect(barX, topY, barW * prog, 3);
  ctx.shadowBlur = 0;

  const totalWords = state.utterance?.words?.length || 0;
  const spokenWords = sync.activeWordIdx >= 0 ? sync.activeWordIdx + 1 : totalWords;
  const colGap = compact ? 68 : 90;
  ctx.font = compact
    ? '700 19px "Cascadia Mono", "Consolas", monospace'
    : '700 28px "Cascadia Mono", "Consolas", monospace';
  ctx.fillStyle = "#ffd447";
  ctx.shadowColor = "rgba(255, 212, 71, 0.55)";
  ctx.shadowBlur = 12;
  ctx.fillText(String(spokenWords).padStart(2, "0"), barX, topY + (compact ? 26 : 38));

  ctx.fillStyle = "#4da8ff";
  ctx.shadowColor = "rgba(77, 168, 255, 0.55)";
  ctx.fillText(`V${String(sync.visemeId).padStart(2, "0")}`, barX + colGap, topY + (compact ? 26 : 38));

  ctx.shadowBlur = 0;
  ctx.font = compact
    ? '9px "Cascadia Mono", "Consolas", monospace'
    : '10.5px "Cascadia Mono", "Consolas", monospace';
  ctx.fillStyle = "rgba(249, 247, 236, 0.65)";
  ctx.fillText("WORDS", barX, topY + (compact ? 38 : 53));
  ctx.fillText("VISEME", barX + colGap, topY + (compact ? 38 : 53));

  const modeBadge = PARTICLE_MODES[mode].badge;
  if (!compact) {
    const drawChip = (anchorX, anchorY, chipX, chipY, label, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(anchorX, anchorY);
      ctx.lineTo(chipX, chipY);
      ctx.stroke();

      ctx.font = '600 10.5px "Cascadia Mono", "Consolas", monospace';
      const tw = ctx.measureText(label).width + 16;
      const rx = chipX < anchorX ? chipX - tw : chipX;
      ctx.fillStyle = "rgba(8, 11, 20, 0.86)";
      ctx.fillRect(rx, chipY - 11, tw, 22);
      ctx.strokeRect(rx, chipY - 11, tw, 22);
      ctx.fillStyle = color;
      ctx.fillText(label, rx + 8, chipY + 4);
    };

    const crownAnchor = head.project3D(-0.28, 0.62, 0.25);
    drawChip(
      crownAnchor.sx - 6,
      crownAnchor.sy,
      Math.max(195, head.cx - head.scale * 1.12),
      head.cy - head.scale * 0.58,
      modeBadge,
      "#ffd447"
    );
    drawChip(
      head.eyeR.lid[3].sx + 8,
      head.eyeR.lid[3].sy,
      Math.min(w - 170, head.cx + head.scale * 1.16),
      head.cy - head.scale * 0.34,
      useBrain ? "BROCA + OPTIC CORTEX" : "OPTIC GAZE RIG",
      "#4da8ff"
    );
    drawChip(
      head.upperOuter[6].sx + 8,
      head.upperOuter[6].sy,
      Math.min(w - 188, head.cx + head.scale * 1.16),
      head.cy + head.scale * 0.42,
      sync.speaking ? "22-VISEME SYNC LIVE" : "3D CLOUD READY",
      "#ffd447"
    );
  } else {
    // Compact side-panel mode chip (top-right) so narrow side panels never look bare
    ctx.font = '600 9.5px "Cascadia Mono", "Consolas", monospace';
    const label = `[ ${modeBadge} ]`;
    const tw = ctx.measureText(label).width + 12;
    const rx = w - barX - tw;
    const ry = topY + 10;
    ctx.fillStyle = "rgba(8, 11, 20, 0.84)";
    ctx.strokeStyle = "rgba(255, 212, 71, 0.55)";
    ctx.lineWidth = 1;
    ctx.fillRect(rx, ry, tw, 19);
    ctx.strokeRect(rx, ry, tw, 19);
    ctx.fillStyle = "#ffd447";
    ctx.fillText(label, rx + 6, ry + 13);

    const sub = sync.speaking ? "SYNC LIVE" : "READY";
    ctx.fillStyle = "rgba(124, 196, 255, 0.86)";
    ctx.textAlign = "right";
    ctx.fillText(sub, w - barX, ry + 31);
    ctx.textAlign = "left";
  }
  ctx.restore();
}
