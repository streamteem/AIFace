// 10-rig-3d.js — Seeded PRNG, 3D perspective camera, articulated cybernetic head mesh,
// 920-point anatomical cloud, and 22-viseme morph targets.

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Standard 22 SAPI/Disney visemes (0..21) -> { open, wide, round, press, teeth }
const VISEME_TARGETS = [
  { open: 0.00, wide:  0.00, round: 0.00, press: 0.08, teeth: 0.00 }, // 0: silence
  { open: 0.78, wide:  0.34, round: 0.00, press: 0.00, teeth: 0.35 }, // 1: ae, ax, ah
  { open: 0.92, wide:  0.22, round: 0.10, press: 0.00, teeth: 0.30 }, // 2: aa
  { open: 0.74, wide: -0.45, round: 0.68, press: 0.00, teeth: 0.20 }, // 3: ao
  { open: 0.50, wide:  0.62, round: 0.00, press: 0.00, teeth: 0.55 }, // 4: ey, eh, uh
  { open: 0.46, wide:  0.12, round: 0.30, press: 0.00, teeth: 0.35 }, // 5: er
  { open: 0.34, wide:  0.88, round: 0.00, press: 0.00, teeth: 0.72 }, // 6: y, iy, ih
  { open: 0.30, wide: -0.85, round: 0.92, press: 0.00, teeth: 0.05 }, // 7: w, uw
  { open: 0.62, wide: -0.68, round: 0.82, press: 0.00, teeth: 0.15 }, // 8: ow
  { open: 0.84, wide: -0.18, round: 0.38, press: 0.00, teeth: 0.25 }, // 9: aw
  { open: 0.66, wide: -0.52, round: 0.72, press: 0.00, teeth: 0.20 }, // 10: oy
  { open: 0.82, wide:  0.46, round: 0.00, press: 0.00, teeth: 0.40 }, // 11: ay
  { open: 0.44, wide:  0.18, round: 0.00, press: 0.00, teeth: 0.30 }, // 12: h
  { open: 0.38, wide: -0.34, round: 0.48, press: 0.00, teeth: 0.25 }, // 13: r
  { open: 0.42, wide:  0.28, round: 0.00, press: 0.00, teeth: 0.48 }, // 14: l
  { open: 0.18, wide:  0.56, round: 0.00, press: 0.00, teeth: 0.86 }, // 15: s, z
  { open: 0.28, wide: -0.44, round: 0.62, press: 0.00, teeth: 0.64 }, // 16: sh, ch, jh, zh
  { open: 0.26, wide:  0.34, round: 0.00, press: 0.00, teeth: 0.70 }, // 17: th, dh
  { open: 0.14, wide:  0.26, round: 0.00, press: 0.64, teeth: 0.55 }, // 18: f, v
  { open: 0.28, wide:  0.32, round: 0.00, press: 0.00, teeth: 0.62 }, // 19: d, t, n
  { open: 0.34, wide:  0.16, round: 0.08, press: 0.00, teeth: 0.42 }, // 20: k, g, ng
  { open: 0.00, wide:  0.06, round: 0.05, press: 1.00, teeth: 0.00 }  // 21: p, b, m
];

function visemeTarget(id) {
  return VISEME_TARGETS[id] || VISEME_TARGETS[0];
}

// Sculpted anatomical head surface function: maps (lat v in -1..1, lon u in -PI..PI) -> 3D point
function evalHeadSurface(v, u) {
  // v: -1.0 (neck base) -> -0.58 (chin) -> 0.0 (eye line) -> +1.0 (crown)
  const y = v * 1.18;
  const sinU = Math.sin(u);
  const cosU = Math.cos(u); // +1 = front face, -1 = back of skull

  let rx = 0.76;
  let rz = 0.86;

  if (v < -0.60) {
    // Neck cylinder flaring slightly at collar
    const t = (v + 1.0) / 0.40; // 0 at bottom, 1 at jaw under-plane
    rx = 0.36 + 0.05 * (1 - t) + 0.06 * t;
    rz = 0.40 + 0.06 * (1 - t);
    return { x: rx * sinU, y: y - 0.04, z: rz * cosU - 0.12, region: "neck" };
  }

  // Cranium & jaw envelope
  if (v >= 0.0) {
    const dome = Math.sqrt(Math.max(0.02, 1 - Math.pow(v * 0.97, 2)));
    rx = 0.77 * dome;
    rz = 0.88 * dome;
  } else {
    // Lower face tapers from cheekbones (v=0) down to chin (v=-0.60)
    const jt = Math.min(1, (-v) / 0.60);
    const frontFactor = Math.max(0, cosU);
    rx = 0.77 * (1 - 0.46 * Math.pow(jt, 1.25)) - 0.06 * jt * frontFactor;
    rz = 0.86 * (1 - 0.34 * Math.pow(jt, 1.35));
  }

  let x = rx * sinU;
  let z = rz * cosU;

  // Facial sculpting on front hemisphere (cosU > 0)
  if (cosU > 0.05) {
    const faceMask = Math.pow(cosU, 1.4);
    // Flatten front face plane slightly for sculptural planes
    z -= 0.06 * faceMask * Math.exp(-Math.pow(v - 0.05, 2) * 3.0);
    // Brow ridge prominence around v = 0.16
    const browBand = Math.exp(-Math.pow((v - 0.165) / 0.075, 2)) * Math.exp(-Math.pow(u / 0.68, 2));
    z += 0.075 * browBand;
    // Eye socket recession around v = 0.05, |u| = 0.34
    const eyeSocket =
      Math.exp(-Math.pow((v - 0.045) / 0.085, 2)) *
      (Math.exp(-Math.pow((u - 0.34) / 0.17, 2)) + Math.exp(-Math.pow((u + 0.34) / 0.17, 2)));
    z -= 0.095 * eyeSocket;
    // Cheekbone (zygomatic) lift around v = -0.10, |u| = 0.52
    const cheek =
      Math.exp(-Math.pow((v + 0.10) / 0.13, 2)) *
      (Math.exp(-Math.pow((u - 0.50) / 0.22, 2)) + Math.exp(-Math.pow((u + 0.50) / 0.22, 2)));
    z += 0.065 * cheek;
    x += Math.sign(u) * 0.035 * cheek;
    // Nose bridge & tip ridge along u = 0, v in [-0.20, +0.14]
    const noseU = Math.exp(-Math.pow(u / 0.13, 2));
    if (v > -0.24 && v < 0.18) {
      const noseProfile = Math.max(0, 1 - Math.abs((v + 0.08) / 0.24));
      const tipBoost = Math.exp(-Math.pow((v + 0.14) / 0.065, 2));
      z += (0.11 * noseProfile + 0.095 * tipBoost) * noseU;
    }
    // Chin prominence around v = -0.53, u = 0
    const chin = Math.exp(-Math.pow((v + 0.52) / 0.08, 2)) * Math.exp(-Math.pow(u / 0.24, 2));
    z += 0.065 * chin;
  }

  let region = "cranium";
  if (v < -0.22 && Math.abs(u) < 0.85) region = "jaw";
  else if (Math.abs(v - 0.05) < 0.12 && Math.abs(u) < 0.65) region = "eye";
  else if (v > 0.11 && v < 0.24 && Math.abs(u) < 0.68) region = "brow";

  return { x, y, z, region, v, u };
}

// Precompute static base lattice & point cloud once at startup
const RIG_DATA = (function buildBaseRig() {
  const latSteps = [-0.96, -0.78, -0.60, -0.52, -0.40, -0.29, -0.18, -0.07, 0.04, 0.16, 0.29, 0.44, 0.60, 0.76, 0.90, 0.99];
  const lonCount = 24;
  const gridVerts = [];
  const tris = [];

  for (let r = 0; r < latSteps.length; r++) {
    const v = latSteps[r];
    for (let c = 0; c < lonCount; c++) {
      const u = -Math.PI + (c / lonCount) * Math.PI * 2;
      const p = evalHeadSurface(v, u);
      const jawWeight = v > -0.60 && v < -0.24 && Math.cos(u) > -0.1
        ? Math.max(0, Math.min(1, ((-v - 0.24) / 0.30) * Math.max(0, Math.cos(u) + 0.15)))
        : 0;
      gridVerts.push({ ...p, jawWeight, r, c });
    }
  }

  for (let r = 0; r < latSteps.length - 1; r++) {
    for (let c = 0; c < lonCount; c++) {
      const cn = (c + 1) % lonCount;
      const i00 = r * lonCount + c;
      const i10 = (r + 1) * lonCount + c;
      const i01 = r * lonCount + cn;
      const i11 = (r + 1) * lonCount + cn;
      tris.push([i00, i01, i11]);
      tris.push([i00, i11, i10]);
    }
  }

  // Build 920 seeded anatomical + orbital point cloud particles
  const rng = mulberry32(20261201);
  const cloud = [];
  for (let i = 0; i < 820; i++) {
    // Bias density toward the front facial features
    const frontBias = rng() < 0.68;
    const u = frontBias ? (rng() * 2 - 1) * 1.35 : (rng() * 2 - 1) * Math.PI;
    const v = frontBias ? -0.62 + rng() * 1.48 : -0.95 + rng() * 1.93;
    const vc = Math.max(-0.96, Math.min(0.99, v));
    const p = evalHeadSurface(vc, u);

    // Outward 3D surface normal via finite differences on evalHeadSurface
    const eps = 0.014;
    const pu = evalHeadSurface(vc, u + eps);
    const pv = evalHeadSurface(Math.min(0.995, vc + eps), u);
    const tux = pu.x - p.x, tuy = pu.y - p.y, tuz = pu.z - p.z;
    const tvx = pv.x - p.x, tvy = pv.y - p.y, tvz = pv.z - p.z;
    let nx = tvy * tuz - tvz * tuy;
    let ny = tvz * tux - tvx * tuz;
    let nz = tvx * tuy - tvy * tux;
    if (nx * p.x + ny * (p.y * 0.25) + nz * (p.z + 0.08) < 0) {
      nx = -nx; ny = -ny; nz = -nz;
    }
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen; ny /= nLen; nz /= nLen;

    const jawWeight = v > -0.60 && v < -0.24 && Math.cos(u) > 0
      ? Math.max(0, Math.min(1, ((-v - 0.24) / 0.30) * Math.cos(u)))
      : 0;
    cloud.push({
      x: p.x, y: p.y, z: p.z,
      nx, ny, nz,
      jawWeight,
      size: 0.8 + rng() * 1.7,
      phase: rng() * Math.PI * 2,
      region: p.region
    });
  }
  // Ambient orbital data motes around the head
  for (let i = 0; i < 100; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 1.05 + rng() * 0.75;
    const y = -0.95 + rng() * 2.0;
    cloud.push({
      x: Math.cos(ang) * rad,
      y,
      z: Math.sin(ang) * rad,
      nx: Math.cos(ang), ny: 0.15, nz: Math.sin(ang),
      jawWeight: 0,
      size: 0.7 + rng() * 1.5,
      phase: rng() * Math.PI * 2,
      region: "halo"
    });
  }

  return { gridVerts, tris, cloud, latSteps, lonCount };
})();

function rotateAndProject(px, py, pz, rot, cx, cy, scale) {
  // Roll (Z), Pitch (X), Yaw (Y)
  let x1 = px * rot.cz - py * rot.sz;
  let y1 = px * rot.sz + py * rot.cz;
  let z1 = pz;

  let y2 = y1 * rot.cx - z1 * rot.sx;
  let z2 = y1 * rot.sx + z1 * rot.cx;
  let x2 = x1;

  let x3 = x2 * rot.cy + z2 * rot.sy;
  let z3 = -x2 * rot.sy + z2 * rot.cy;
  let y3 = y2 + rot.bobY;

  const camDist = 3.85;
  const persp = camDist / Math.max(1.2, camDist - z3);
  return {
    sx: cx + x3 * scale * persp,
    sy: cy - y3 * scale * persp,
    wx: x3, wy: y3, wz: z3,
    persp
  };
}

function computeHeadFrame(pose, width, height) {
  const dockEl = typeof document !== "undefined" ? document.getElementById("hud-dock") : null;
  const dockH = (dockEl && dockEl.offsetParent !== null) ? dockEl.offsetHeight + 16 : 0;
  const topClear = width < 520 ? 44 : 52;
  const availH = Math.max(130, height - dockH - topClear);

  const cx = width * 0.5 + (pose.panX || 0) * width;
  const cy = topClear + availH * 0.41 + (pose.panY || 0) * availH;
  const scale = Math.min(width * 0.36, availH * 0.315) * (pose.zoom || 1);

  const rot = {
    cy: Math.cos(pose.yaw), sy: Math.sin(pose.yaw),
    cx: Math.cos(pose.pitch), sx: Math.sin(pose.pitch),
    cz: Math.cos(pose.roll), sz: Math.sin(pose.roll),
    bobY: pose.bobY || 0
  };

  const jawDrop = pose.mouth.open * 0.145 * (1 - pose.mouth.press * 0.85);
  const jawBack = pose.mouth.open * 0.035;

  // Project mesh vertices
  const pVerts = new Array(RIG_DATA.gridVerts.length);
  for (let i = 0; i < RIG_DATA.gridVerts.length; i++) {
    const v = RIG_DATA.gridVerts[i];
    const wy = v.y - jawDrop * v.jawWeight;
    const wz = v.z - jawBack * v.jawWeight;
    pVerts[i] = rotateAndProject(v.x, wy, wz, rot, cx, cy, scale);
  }

  // Light vectors (normalized)
  const keyL = { x: -0.48, y: 0.56, z: 0.67 };
  const rimL = { x: 0.74, y: 0.28, z: -0.61 };

  const projectedTris = [];
  for (let i = 0; i < RIG_DATA.tris.length; i++) {
    const [a, b, c] = RIG_DATA.tris[i];
    const va = pVerts[a], vb = pVerts[b], vc = pVerts[c];
    const ux = vb.wx - va.wx, uy = vb.wy - va.wy, uz = vb.wz - va.wz;
    const vx = vc.wx - va.wx, vy = vc.wy - va.wy, vz = vc.wz - va.wz;
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const nLen = Math.hypot(nx, ny, nz) || 1;
    nx /= nLen; ny /= nLen; nz /= nLen;

    // Cull back-facing triangles (keep faint rear silhouette option separate)
    if (nz < -0.12) continue;

    const keyDot = Math.max(0, nx * keyL.x + ny * keyL.y + nz * keyL.z);
    const rimDot = Math.max(0, nx * rimL.x + ny * rimL.y + nz * rimL.z);
    const rim = Math.pow(1 - Math.max(0, nz), 1.8);
    const depth = (va.wz + vb.wz + vc.wz) / 3;
    const meanY = (RIG_DATA.gridVerts[a].y + RIG_DATA.gridVerts[b].y + RIG_DATA.gridVerts[c].y) / 3;

    projectedTris.push({
      ax: va.sx, ay: va.sy,
      bx: vb.sx, by: vb.sy,
      cx: vc.sx, cy: vc.sy,
      nz, keyDot, rimDot, rim, depth, meanY,
      region: RIG_DATA.gridVerts[a].region
    });
  }
  projectedTris.sort((p, q) => p.depth - q.depth);

  // Project articulated 3D facial features (eyes, brows, nose, 22-viseme lips, collar rings)
  const proj3 = (x, y, z) => rotateAndProject(x, y, z, rot, cx, cy, scale);
  const projLoop = (pts) => pts.map((p) => proj3(p[0], p[1], p[2]));

  // Eyes & blink
  const blink = pose.blink;
  const eyeOpenH = 0.046 * (1 - blink * 0.94);
  const buildEye = (side) => {
    const ex = side * 0.265;
    const ey = 0.062;
    const ez = 0.745;
    const lid = projLoop([
      [ex - side * 0.115, ey - 0.008, ez - 0.045],
      [ex - side * 0.055, ey + eyeOpenH, ez + 0.012],
      [ex + side * 0.045, ey + eyeOpenH * 0.92, ez + 0.015],
      [ex + side * 0.115, ey - 0.004, ez - 0.038],
      [ex + side * 0.045, ey - eyeOpenH * 0.78, ez + 0.010],
      [ex - side * 0.055, ey - eyeOpenH * 0.75, ez + 0.008]
    ]);
    const iris = proj3(
      ex + pose.gazeX * 0.032,
      ey + pose.gazeY * 0.020,
      ez + 0.022
    );
    return { lid, iris, open: 1 - blink, radius: scale * 0.038 * iris.persp };
  };

  // Expressive brows
  const browLift = 0.028 * pose.browLift;
  const buildBrow = (side) =>
    projLoop([
      [side * 0.115, 0.165 + browLift * 0.65, 0.805],
      [side * 0.235, 0.205 + browLift * 1.15, 0.800],
      [side * 0.355, 0.185 + browLift * 0.85, 0.742],
      [side * 0.425, 0.142 + browLift * 0.40, 0.665]
    ]);

  // Sculpted 3D nose contour
  const noseBridge = projLoop([
    [0.0, 0.155, 0.815],
    [0.0, 0.020, 0.875],
    [0.0, -0.145, 0.945],
    [0.0, -0.195, 0.885]
  ]);
  const noseWings = projLoop([
    [-0.088, -0.188, 0.835],
    [-0.042, -0.198, 0.895],
    [0.0, -0.152, 0.945],
    [0.042, -0.198, 0.895],
    [0.088, -0.188, 0.835]
  ]);

  // 22-Viseme 3D Articulated Mouth
  const m = pose.mouth;
  const mHalfW = 0.185 * (1 + m.wide * 0.28 - m.round * 0.30) * (1 - m.press * 0.08);
  const mOpen = m.open * 0.125 * (1 - m.press * 0.95);
  const puckerZ = m.round * 0.055;
  const smileY = m.wide * 0.022;
  const my = -0.335;
  const mz = 0.815 + puckerZ;

  const upperOuter = projLoop([
    [-mHalfW, my + smileY - jawDrop * 0.18, mz - 0.065],
    [-mHalfW * 0.55, my + 0.030 + mOpen * 0.16, mz + 0.012],
    [-mHalfW * 0.20, my + 0.042 + mOpen * 0.20, mz + 0.032],
    [0.0, my + 0.032 + mOpen * 0.18, mz + 0.036],
    [mHalfW * 0.20, my + 0.042 + mOpen * 0.20, mz + 0.032],
    [mHalfW * 0.55, my + 0.030 + mOpen * 0.16, mz + 0.012],
    [mHalfW, my + smileY - jawDrop * 0.18, mz - 0.065]
  ]);

  const lowerOuter = projLoop([
    [mHalfW, my + smileY - jawDrop * 0.18, mz - 0.065],
    [mHalfW * 0.58, my - 0.030 - mOpen * 0.88 - jawDrop * 0.45, mz + 0.006],
    [0.0, my - 0.042 - mOpen * 1.02 - jawDrop * 0.52, mz + 0.026],
    [-mHalfW * 0.58, my - 0.030 - mOpen * 0.88 - jawDrop * 0.45, mz + 0.006],
    [-mHalfW, my + smileY - jawDrop * 0.18, mz - 0.065]
  ]);

  const innerMouth = projLoop([
    [-mHalfW * 0.86, my + smileY * 0.8 - jawDrop * 0.18, mz - 0.045],
    [-mHalfW * 0.38, my + 0.008 + mOpen * 0.12, mz + 0.018],
    [0.0, my + 0.006 + mOpen * 0.12, mz + 0.022],
    [mHalfW * 0.38, my + 0.008 + mOpen * 0.12, mz + 0.018],
    [mHalfW * 0.86, my + smileY * 0.8 - jawDrop * 0.18, mz - 0.045],
    [mHalfW * 0.42, my - 0.006 - mOpen * 0.82 - jawDrop * 0.42, mz + 0.012],
    [0.0, my - 0.010 - mOpen * 0.92 - jawDrop * 0.48, mz + 0.018],
    [-mHalfW * 0.42, my - 0.006 - mOpen * 0.82 - jawDrop * 0.42, mz + 0.012]
  ]);

  // Collar holographic emitter rings
  const collarRings = [-0.88, -1.04, -1.18].map((ry, idx) => {
    const rad = 0.42 + idx * 0.15;
    const pts = [];
    for (let k = 0; k <= 28; k++) {
      const a = (k / 28) * Math.PI * 2 + pose.time * (idx % 2 === 0 ? 0.25 : -0.2);
      pts.push(proj3(Math.cos(a) * rad, ry, Math.sin(a) * rad - 0.10));
    }
    return pts;
  });

  // Project 920-point particle cloud with rotated 3D normals & O(1) index lookup
  const pointsById = new Array(RIG_DATA.cloud.length);
  const points = new Array(RIG_DATA.cloud.length);
  for (let i = 0; i < RIG_DATA.cloud.length; i++) {
    const c = RIG_DATA.cloud[i];
    let px = c.x, py = c.y, pz = c.z;
    if (c.region === "halo") {
      const spin = pose.time * 0.22 + c.phase * 0.3;
      const ca = Math.cos(spin), sa = Math.sin(spin);
      px = c.x * ca - c.z * sa;
      pz = c.x * sa + c.z * ca;
      py = c.y + Math.sin(pose.time * 1.2 + c.phase) * 0.04;
    } else {
      py -= jawDrop * c.jawWeight;
      pz -= jawBack * c.jawWeight;
    }
    const pr = rotateAndProject(px, py, pz, rot, cx, cy, scale);

    // Rotate particle normal for 3D key/rim shading
    const nx1 = c.nx * rot.cz - c.ny * rot.sz;
    const ny1 = c.nx * rot.sz + c.ny * rot.cz;
    const nz1 = c.nz;
    const ny2 = ny1 * rot.cx - nz1 * rot.sx;
    const nz2 = ny1 * rot.sx + nz1 * rot.cx;
    const wnx = nx1 * rot.cy + nz2 * rot.sy;
    const wnz = -nx1 * rot.sy + nz2 * rot.cy;
    const wny = ny2;

    const keyDot = Math.max(0, wnx * keyL.x + wny * keyL.y + wnz * keyL.z);
    const rimDot = Math.max(0, wnx * rimL.x + wny * rimL.y + wnz * rimL.z);
    const rim = Math.pow(1 - Math.max(0, wnz), 1.65);

    const ptObj = {
      idx: i,
      lx: px, ly: py, lz: pz,
      wx: pr.wx, wy: pr.wy, wz: pr.wz,
      wnx, wny, wnz,
      keyDot, rimDot, rim,
      sx: pr.sx, sy: pr.sy, persp: pr.persp,
      size: c.size, phase: c.phase, region: c.region
    };
    pointsById[i] = ptObj;
    points[i] = ptObj;
  }
  points.sort((a, b) => a.wz - b.wz);

  return {
    cx, cy, scale,
    project3D: proj3,
    tris: projectedTris,
    points,
    pointsById,
    eyeL: buildEye(-1),
    eyeR: buildEye(1),
    browL: buildBrow(-1),
    browR: buildBrow(1),
    noseBridge,
    noseWings,
    upperOuter,
    lowerOuter,
    innerMouth,
    collarRings,
    mouthState: m
  };
}
