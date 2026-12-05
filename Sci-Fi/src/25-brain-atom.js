// 25-brain-atom.js — Animated 3D Phosphorus (31_15 P) Cerebral Atom for Holographic Sci-Fi
// Element 15: Phosphorus (shells 2·8·5 = 15 electrons, 15 protons + 16 neutrons = 31 nucleons).
// Historically known in neuroscience as "the element of thought" ("Ohne Phosphor, kein Gedanke"):
// first isolated from brain tissue (1719), powers neuronal ATP, myelin phospholipids, and synaptic
// signaling, and literally means "Light-Bearer" (Greek Phosphoros).

const BRAIN_ATOM_DATA = (function buildPhosphorusAtom() {
  const center = { x: 0.0, y: 0.565, z: -0.025 };
  const rng = mulberry32(15031);

  // 31 nucleons in 31P nucleus: 15 protons + 16 neutrons in a compact 3D golden-spiral cluster
  const nucleons = [];
  const totalNucleons = 31;
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < totalNucleons; i++) {
    const u = (i + 0.5) / totalNucleons;
    const ny = 1 - 2 * u;
    const radAtY = Math.sqrt(Math.max(0, 1 - ny * ny));
    const theta = goldenAngle * i + (rng() - 0.5) * 0.25;
    // Concentric nuclear shell packing (inner core + outer skin)
    const shellR = i < 7 ? 0.018 + rng() * 0.014 : 0.036 + rng() * 0.024;
    nucleons.push({
      x: Math.cos(theta) * radAtY * shellR,
      y: ny * shellR,
      z: Math.sin(theta) * radAtY * shellR,
      isProton: i % 2 === 0 && nucleons.filter((n) => n.isProton).length < 15,
      size: 0.88 + rng() * 0.30
    });
  }

  // Exact 15-electron configuration of Phosphorus (1s2 | 2s2 2p6 | 3s2 3p3 -> 2 · 8 · 5):
  //   - K-shell (n=1): 1 inner ring (2 electrons)
  //   - L-shell (n=2): 2 crossed subshell rings (4 + 4 = 8 electrons)
  //   - M-shell (n=3): 3 gyroscopic 60-deg Rutherford/Sommerfeld valence rings (2 + 2 + 1 = 5 electrons)
  const orbitals = [
    {
      shell: 1, rx: 0.112, rz: 0.106,
      tiltX: 0.34, tiltY: 0.18, tiltZ: 0.12,
      speed: 2.65, count: 2, phase0: 0.20,
      ringRgb: "185, 248, 255", coreHex: "#ffffff", glowHex: "#5ef0ff", trailSpan: 0.42, eSize: 2.2
    },
    {
      shell: 2, rx: 0.215, rz: 0.172,
      tiltX: 0.82, tiltY: 0.28, tiltZ: 0.46,
      speed: -1.62, count: 4, phase0: 0.55,
      ringRgb: "41, 227, 255", coreHex: "#e8fbff", glowHex: "#29e3ff", trailSpan: 0.48, eSize: 2.5
    },
    {
      shell: 2, rx: 0.215, rz: 0.172,
      tiltX: -0.78, tiltY: -0.34, tiltZ: -0.52,
      speed: 1.46, count: 4, phase0: 1.15,
      ringRgb: "94, 240, 255", coreHex: "#e8fbff", glowHex: "#29e3ff", trailSpan: 0.48, eSize: 2.5
    },
    {
      shell: 3, rx: 0.352, rz: 0.146,
      tiltX: 0.48, tiltY: 0.10, tiltZ: 0.00,
      speed: 1.18, count: 2, phase0: 0.10,
      ringRgb: "255, 56, 184", coreHex: "#ffffff", glowHex: "#ff38b8", trailSpan: 0.62, eSize: 3.1
    },
    {
      shell: 3, rx: 0.352, rz: 0.146,
      tiltX: -0.44, tiltY: -0.16, tiltZ: Math.PI / 3,
      speed: -1.06, count: 2, phase0: 1.35,
      ringRgb: "41, 227, 255", coreHex: "#ffffff", glowHex: "#29e3ff", trailSpan: 0.62, eSize: 3.1
    },
    {
      shell: 3, rx: 0.352, rz: 0.146,
      tiltX: 0.52, tiltY: 0.22, tiltZ: (Math.PI * 2) / 3,
      speed: 1.32, count: 1, phase0: 2.45,
      ringRgb: "255, 118, 218", coreHex: "#fff6d6", glowHex: "#ff38b8", trailSpan: 0.74, eSize: 3.5
    }
  ];

  // 8 inner-cortex synaptic anchor targets around the cerebral vault
  const cortexNodes = [
    { x: -0.42, y: 0.44, z:  0.42, phase: 0.1 }, // Left prefrontal
    { x:  0.42, y: 0.44, z:  0.42, phase: 1.4 }, // Right prefrontal
    { x: -0.54, y: 0.54, z:  0.04, phase: 2.3 }, // Left temporal/motor
    { x:  0.54, y: 0.54, z:  0.04, phase: 3.6 }, // Right temporal/motor
    { x: -0.38, y: 0.82, z:  0.12, phase: 0.8 }, // Left parietal dome
    { x:  0.38, y: 0.82, z:  0.12, phase: 4.5 }, // Right parietal dome
    { x: -0.34, y: 0.60, z: -0.42, phase: 5.1 }, // Left occipital
    { x:  0.34, y: 0.60, z: -0.42, phase: 2.9 }  // Right occipital
  ];

  return { center, nucleons, orbitals, cortexNodes };
})();

const brainAtomAnim = {
  lastTime: null,
  phase: 0
};

function evalOrbitalPoint3D(orb, angle, precessYaw, precessPitch) {
  // Base ellipse in orbital XZ plane
  let x = Math.cos(angle) * orb.rx;
  let y = 0;
  let z = Math.sin(angle) * orb.rz;

  // Tilt X
  const cx = Math.cos(orb.tiltX + precessPitch), sx = Math.sin(orb.tiltX + precessPitch);
  let y1 = y * cx - z * sx;
  let z1 = y * sx + z * cx;
  let x1 = x;

  // Roll Z (creates the 0 / 60 / 120 deg atomic rosette)
  const cz = Math.cos(orb.tiltZ), sz = Math.sin(orb.tiltZ);
  let x2 = x1 * cz - y1 * sz;
  let y2 = x1 * sz + y1 * cz;
  let z2 = z1;

  // Precess Yaw Y
  const cy = Math.cos(orb.tiltY + precessYaw), sy = Math.sin(orb.tiltY + precessYaw);
  return {
    x: BRAIN_ATOM_DATA.center.x + x2 * cy + z2 * sy,
    y: BRAIN_ATOM_DATA.center.y + y2,
    z: BRAIN_ATOM_DATA.center.z - x2 * sy + z2 * cy
  };
}

function computeBrainAtomFrame(head, sync, t) {
  let dt = brainAtomAnim.lastTime === null ? 1 / 60 : t - brainAtomAnim.lastTime;
  brainAtomAnim.lastTime = t;
  if (!Number.isFinite(dt) || dt < 0 || dt > 0.2) dt = 1 / 60;

  // Smooth synaptic acceleration when speaking without any phase jump
  const excitation = (sync.speaking ? 0.45 : 0) + sync.rms * 1.55 + sync.high * 0.45;
  brainAtomAnim.phase += dt * (1.0 + excitation);
  const ph = brainAtomAnim.phase;

  const proj = head.project3D;
  const c = BRAIN_ATOM_DATA.center;
  const origin = proj(c.x, c.y, c.z);

  const precessYaw = Math.sin(t * 0.31) * 0.22 + t * 0.14;
  const precessPitch = Math.cos(t * 0.23) * 0.12;

  // Project 31 tumbling nucleons
  const nucYaw = ph * 0.55;
  const nucPitch = ph * 0.38;
  const cny = Math.cos(nucYaw), sny = Math.sin(nucYaw);
  const cnx = Math.cos(nucPitch), snx = Math.sin(nucPitch);
  const breathe = 1 + sync.rms * 0.18 + Math.sin(ph * 3.2) * 0.04;

  const nucleons = BRAIN_ATOM_DATA.nucleons.map((n) => {
    const x1 = n.x * cny + n.z * sny;
    const z1 = -n.x * sny + n.z * cny;
    const y2 = n.y * cnx - z1 * snx;
    const z2 = n.y * snx + z1 * cnx;
    const p = proj(c.x + x1 * breathe, c.y + y2 * breathe, c.z + z2 * breathe);
    return { sx: p.sx, sy: p.sy, wz: p.wz, persp: p.persp, isProton: n.isProton, size: n.size };
  });
  nucleons.sort((a, b) => a.wz - b.wz);

  // Project 6 orbitals + all 15 electrons with 3D comet trails
  const ringSegs = 56;
  const rings = [];
  const electrons = [];

  for (let oi = 0; oi < BRAIN_ATOM_DATA.orbitals.length; oi++) {
    const orb = BRAIN_ATOM_DATA.orbitals[oi];
    const pts = new Array(ringSegs + 1);
    for (let s = 0; s <= ringSegs; s++) {
      const ang = (s / ringSegs) * Math.PI * 2;
      const p3 = evalOrbitalPoint3D(orb, ang, precessYaw, precessPitch);
      pts[s] = proj(p3.x, p3.y, p3.z);
    }
    rings.push({ orb, pts });

    const dir = Math.sign(orb.speed) || 1;
    for (let ei = 0; ei < orb.count; ei++) {
      const headAng = orb.phase0 + (ei / orb.count) * Math.PI * 2 + ph * orb.speed;
      const head3 = evalOrbitalPoint3D(orb, headAng, precessYaw, precessPitch);
      const headP = proj(head3.x, head3.y, head3.z);

      const trailSteps = 12;
      const trail = new Array(trailSteps);
      for (let ts = 0; ts < trailSteps; ts++) {
        const frac = ts / (trailSteps - 1);
        const ta = headAng - dir * orb.trailSpan * (1 - frac);
        const tp3 = evalOrbitalPoint3D(orb, ta, precessYaw, precessPitch);
        trail[ts] = proj(tp3.x, tp3.y, tp3.z);
      }

      electrons.push({
        orb,
        sx: headP.sx,
        sy: headP.sy,
        wz: headP.wz,
        persp: headP.persp,
        trail
      });
    }
  }

  // Project 8 cortical synapse filaments & traveling ATP thought-pulses
  const synapses = BRAIN_ATOM_DATA.cortexNodes.map((node, idx) => {
    const endP = proj(node.x, node.y, node.z);
    const midP = proj(
      (c.x + node.x) * 0.52,
      (c.y + node.y) * 0.5 + 0.055 * Math.sin(t * 1.6 + node.phase),
      (c.z + node.z) * 0.52
    );
    const pulseT = (ph * 0.58 + idx * 0.29) % 1;
    const omt = 1 - pulseT;
    const px = omt * omt * origin.sx + 2 * omt * pulseT * midP.sx + pulseT * pulseT * endP.sx;
    const py = omt * omt * origin.sy + 2 * omt * pulseT * midP.sy + pulseT * pulseT * endP.sy;
    return { endP, midP, px, py, pulseT };
  });

  return { origin, nucleons, rings, electrons, synapses, excitation };
}

function drawOrbitalHalf(ctx, rings, zPivot, drawFront, scale, excitation) {
  for (let r = 0; r < rings.length; r++) {
    const { orb, pts } = rings[r];
    const baseAlpha = orb.shell === 3 ? 0.58 : orb.shell === 2 ? 0.36 : 0.44;
    const alpha = Math.min(0.92, (drawFront ? baseAlpha : baseAlpha * 0.48) + excitation * 0.12);
    ctx.strokeStyle = `rgba(${orb.ringRgb}, ${alpha.toFixed(3)})`;
    ctx.lineWidth = (orb.shell === 3 ? 1.55 : 1.05) * (drawFront ? 1.15 : 0.85) * Math.max(0.75, scale / 180);

    ctx.beginPath();
    let penDown = false;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const isFront = p.wz >= zPivot;
      if (isFront === drawFront) {
        if (!penDown) {
          ctx.moveTo(p.sx, p.sy);
          penDown = true;
        } else {
          ctx.lineTo(p.sx, p.sy);
        }
      } else {
        penDown = false;
      }
    }
    ctx.stroke();
  }
}

function drawElectronsHalf(ctx, electrons, zPivot, drawFront, scale) {
  const sFactor = Math.max(0.72, Math.min(1.45, scale / 165));
  for (let i = 0; i < electrons.length; i++) {
    const e = electrons[i];
    if ((e.wz >= zPivot) !== drawFront) continue;

    // Luminous graduated comet trail
    const tr = e.trail;
    for (let k = 1; k < tr.length; k++) {
      const u = k / (tr.length - 1);
      ctx.beginPath();
      ctx.moveTo(tr[k - 1].sx, tr[k - 1].sy);
      ctx.lineTo(tr[k].sx, tr[k].sy);
      const tAlpha = (drawFront ? 0.68 : 0.34) * u * u;
      ctx.strokeStyle = `rgba(${e.orb.ringRgb}, ${tAlpha.toFixed(3)})`;
      ctx.lineWidth = e.orb.eSize * sFactor * (0.35 + 0.75 * u);
      ctx.stroke();
    }

    // Electron outer bloom + hot core
    const rad = e.orb.eSize * sFactor * e.persp * (drawFront ? 1.08 : 0.82);
    const halo = ctx.createRadialGradient(e.sx, e.sy, 0, e.sx, e.sy, rad * 3.2);
    halo.addColorStop(0, e.orb.coreHex);
    halo.addColorStop(0.35, e.orb.glowHex);
    halo.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(e.sx, e.sy, rad * 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = e.orb.coreHex;
    ctx.beginPath();
    ctx.arc(e.sx, e.sy, rad * 0.82, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderBrainAtomBack(ctx, atom, head, sync) {
  const { origin, nucleons, rings, electrons, synapses, excitation } = atom;
  const auraR = head.scale * (0.48 + sync.rms * 0.10);

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // 1. Deep cerebral bioluminescent nebula inside skull vault
  const aura = ctx.createRadialGradient(origin.sx, origin.sy, auraR * 0.04, origin.sx, origin.sy, auraR);
  aura.addColorStop(0, `rgba(190, 250, 255, ${(0.32 + sync.rms * 0.22).toFixed(3)})`);
  aura.addColorStop(0.24, `rgba(41, 227, 255, ${(0.22 + excitation * 0.08).toFixed(3)})`);
  aura.addColorStop(0.58, `rgba(255, 56, 184, ${(0.10 + sync.high * 0.10).toFixed(3)})`);
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(origin.sx, origin.sy, auraR, 0, Math.PI * 2);
  ctx.fill();

  // 2. Cortical synapse tendrils & traveling ATP thought-sparks
  const synAlpha = 0.13 + Math.min(0.26, excitation * 0.14);
  ctx.lineWidth = 0.9;
  for (let i = 0; i < synapses.length; i++) {
    const s = synapses[i];
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(41, 227, 255, ${synAlpha.toFixed(3)})`
      : `rgba(255, 56, 184, ${(synAlpha * 0.85).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(origin.sx, origin.sy);
    ctx.quadraticCurveTo(s.midP.sx, s.midP.sy, s.endP.sx, s.endP.sy);
    ctx.stroke();

    // Traveling synaptic packet
    const pFade = Math.sin(s.pulseT * Math.PI);
    const pr = Math.max(1.3, head.scale * 0.011) * (0.7 + sync.rms * 0.8);
    ctx.fillStyle = `rgba(232, 251, 255, ${(pFade * (0.42 + excitation * 0.25)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.px, s.py, pr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Rear orbital ring halves & rear electrons (behind nucleus)
  drawOrbitalHalf(ctx, rings, origin.wz, false, head.scale, excitation);
  drawElectronsHalf(ctx, electrons, origin.wz, false, head.scale);

  // 4. 3D 31P Nucleus Cluster (15 cyan-white protons + 16 neon-magenta neutrons)
  const nucBaseR = Math.max(2.1, head.scale * 0.021);
  for (let i = 0; i < nucleons.length; i++) {
    const n = nucleons[i];
    const nr = nucBaseR * n.size * n.persp;
    const g = ctx.createRadialGradient(n.sx - nr * 0.28, n.sy - nr * 0.28, nr * 0.1, n.sx, n.sy, nr * 1.35);
    if (n.isProton) {
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.45, "#4df0ff");
      g.addColorStop(1, "rgba(18, 95, 165, 0.15)");
    } else {
      g.addColorStop(0, "#ffd6f5");
      g.addColorStop(0.48, "#ff38b8");
      g.addColorStop(1, "rgba(96, 16, 128, 0.15)");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.sx, n.sy, nr * 1.25, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function renderBrainAtomFront(ctx, atom, head, sync) {
  const { origin, rings, electrons, excitation } = atom;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  // Hot nuclear core glint shining through the translucent holographic cranium
  const glintR = head.scale * (0.085 + sync.rms * 0.035);
  const glint = ctx.createRadialGradient(origin.sx, origin.sy, 0, origin.sx, origin.sy, glintR);
  glint.addColorStop(0, `rgba(255, 255, 255, ${(0.55 + sync.rms * 0.30).toFixed(3)})`);
  glint.addColorStop(0.45, "rgba(41, 227, 255, 0.22)");
  glint.addColorStop(1, "rgba(255, 56, 184, 0)");
  ctx.fillStyle = glint;
  ctx.beginPath();
  ctx.arc(origin.sx, origin.sy, glintR, 0, Math.PI * 2);
  ctx.fill();

  // Front orbital ring halves & front electrons with glowing trails
  drawOrbitalHalf(ctx, rings, origin.wz, true, head.scale, excitation);
  drawElectronsHalf(ctx, electrons, origin.wz, true, head.scale);

  ctx.restore();
}
