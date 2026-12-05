// 38-particles-fx.js — Modular 3D subsystems for Style 2 ("glowing-3d-explainer"):
//   1. "neural-connectome": 3D geodesic constellation web + 6 cortex-to-lip/eye synaptic tracts
//   2. "vortex-swarm":      Helical neck particle vortex + mouth-origin 3D vocal ripples + rising embers
//   3. "brain-nebula":      Two-hemisphere 3D bioluminescent cortical star-cloud (Broca/Wernicke speech glow)
//   4. "astrolabe-rings":   True 3D depth-split gyroscopic astrolabe rings + racing markers + parallax stars
//   5. "all":               Combines all four subsystems in unified 3D depth order.

const PARTICLE_MODES = {
  "all":               { label: "3D: All Combined",    badge: "FULL NEURAL ASTROLABE" },
  "neural-connectome": { label: "3D: Neural Web",      badge: "3D NEURAL CONNECTOME" },
  "vortex-swarm":      { label: "3D: Swarm & Ripples", badge: "SONIC SWARM & VORTEX" },
  "brain-nebula":      { label: "3D: Brain Nebula",    badge: "BIOLUMINESCENT CORTEX" },
  "astrolabe-rings":   { label: "3D: 3D Astrolabe",    badge: "3D ASTROLABE GIMBAL" }
};

const PARTICLE_MODE_ORDER = [
  "all",
  "neural-connectome",
  "vortex-swarm",
  "brain-nebula",
  "astrolabe-rings"
];

const PARTICLE_FX_DATA = (function buildParticleFxData() {
  const rng = mulberry32(38040);

  // 1. Precompute clean 3D nearest-neighbor constellation edges across the 820 surface particles
  const surfaceCount = 820;
  const edgeSet = new Set();
  const constellationEdges = [];
  const degree = new Uint8Array(surfaceCount);

  for (let i = 0; i < surfaceCount; i++) {
    const pi = RIG_DATA.cloud[i];
    if (!pi || pi.region === "halo") continue;
    let best1 = -1, best2 = -1, best3 = -1;
    let d1 = 0.162, d2 = 0.162, d3 = 0.162;

    for (let j = 0; j < surfaceCount; j++) {
      if (i === j) continue;
      const pj = RIG_DATA.cloud[j];
      const d = Math.hypot(pi.x - pj.x, pi.y - pj.y, pi.z - pj.z);
      if (d < 0.064 || d >= d3) continue;
      if (d < d1) {
        d3 = d2; best3 = best2;
        d2 = d1; best2 = best1;
        d1 = d;  best1 = j;
      } else if (d < d2) {
        d3 = d2; best3 = best2;
        d2 = d;  best2 = j;
      } else {
        d3 = d;  best3 = j;
      }
    }

    for (const [nb, dist] of [[best1, d1], [best2, d2], [best3, d3]]) {
      if (nb < 0 || degree[i] >= 3 || degree[nb] >= 4) continue;
      const a = Math.min(i, nb), b = Math.max(i, nb);
      const key = a * 1024 + b;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        degree[i]++;
        degree[nb]++;
        constellationEdges.push({ a, b, dist });
      }
    }
  }

  // 6 anatomical 3D neural tracts (cortex -> lips, eyes, and temporal hubs)
  const neuralTracts = [
    {
      kind: "speech", color: "255, 212, 71", core: "#fff8d6", speed: 1.15, phase: 0.05,
      pts: [[-0.30, 0.52, 0.32], [-0.26, 0.20, 0.56], [-0.21, -0.09, 0.73], [-0.15, -0.325, 0.80]]
    },
    {
      kind: "speech", color: "255, 212, 71", core: "#fff8d6", speed: 1.15, phase: 0.52,
      pts: [[0.30, 0.52, 0.32], [0.26, 0.20, 0.56], [0.21, -0.09, 0.73], [0.15, -0.325, 0.80]]
    },
    {
      kind: "optic", color: "77, 168, 255", core: "#e8f6ff", speed: 0.78, phase: 0.18,
      pts: [[-0.16, 0.60, 0.06], [-0.23, 0.34, 0.46], [-0.265, 0.062, 0.745]]
    },
    {
      kind: "optic", color: "77, 168, 255", core: "#e8f6ff", speed: 0.78, phase: 0.68,
      pts: [[0.16, 0.60, 0.06], [0.23, 0.34, 0.46], [0.265, 0.062, 0.745]]
    },
    {
      kind: "cortex", color: "255, 212, 71", core: "#fff4c2", speed: 0.64, phase: 0.33,
      pts: [[-0.07, 0.76, 0.16], [-0.36, 0.62, 0.14], [-0.50, 0.34, 0.02], [-0.34, 0.14, 0.58]]
    },
    {
      kind: "cortex", color: "77, 168, 255", core: "#dff2ff", speed: 0.64, phase: 0.83,
      pts: [[0.07, 0.76, 0.16], [0.36, 0.62, 0.14], [0.50, 0.34, 0.02], [0.34, 0.14, 0.58]]
    }
  ];

  // 2. Two-hemisphere 3D bioluminescent brain cloud (340 gyri-clustered cortical star neurons)
  const brainNeurons = [];
  for (let i = 0; i < 340; i++) {
    const hemi = i % 2 === 0 ? -1 : 1;
    const u = rng(), v = rng(), w = rng();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const rad = 0.52 + 0.48 * Math.cbrt(w);
    // Gyri/sulci folding modulation
    const fold = 1 + 0.09 * Math.sin(theta * 5 + phi * 4);
    const lx = hemi * (0.042 + Math.abs(Math.sin(phi) * Math.cos(theta)) * 0.45 * rad * fold);
    const ly = 0.49 + Math.cos(phi) * 0.31 * rad * fold;
    const lz = -0.03 + Math.sin(phi) * Math.sin(theta) * 0.53 * rad * fold;

    let lobe = "parietal";
    if (hemi < 0 && lx < -0.18 && ly < 0.50 && lz > 0.12) lobe = "broca";
    else if (Math.abs(lx) > 0.28 && ly < 0.47 && lz < 0.14) lobe = "wernicke";
    else if (lz > 0.20) lobe = "prefrontal";

    brainNeurons.push({
      x: lx, y: ly, z: lz,
      hemi, lobe,
      size: 0.85 + rng() * 1.55,
      phase: rng() * Math.PI * 2
    });
  }

  // Intra-hemispheric cortical axons + corpus callosum midline commissure
  const brainAxons = [];
  for (let i = 0; i < brainNeurons.length; i += 2) {
    let best = -1, bestD = 0.165;
    for (let j = i + 2; j < brainNeurons.length; j += 2) {
      const a = brainNeurons[i], b = brainNeurons[j];
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (d > 0.05 && d < bestD) { bestD = d; best = j; }
    }
    if (best >= 0) brainAxons.push([i, best]);
  }
  const callosumArcs = [];
  for (let k = 0; k < 18; k++) {
    const z = -0.26 + (k / 17) * 0.54;
    const y = 0.51 + Math.sin(((k / 17) - 0.15) * Math.PI) * 0.09;
    callosumArcs.push({ z, y, phase: rng() * Math.PI * 2 });
  }

  // 3. Helical collar vortex motes (84) & rising stardust embers (56)
  const vortexMotes = [];
  for (let i = 0; i < 84; i++) {
    vortexMotes.push({
      arm: i % 3,
      seed: rng(),
      radJitter: (rng() - 0.5) * 0.08,
      size: 0.9 + rng() * 1.6,
      gold: rng() < 0.58
    });
  }
  const embers = [];
  for (let i = 0; i < 56; i++) {
    const ang = (rng() * 2 - 1) * Math.PI;
    const baseR = 0.52 + rng() * 0.34;
    embers.push({
      bx: Math.sin(ang) * baseR,
      by: -0.15 + rng() * 1.05,
      bz: Math.cos(ang) * baseR,
      speed: 0.16 + rng() * 0.24,
      seed: rng(),
      phase: rng() * Math.PI * 2,
      size: 0.85 + rng() * 1.65,
      gold: rng() < 0.65
    });
  }

  // 4. Deep-space 3D parallax starfield (135 stars) & 3 gyroscopic astrolabe rings
  const stars = [];
  const palette = ["255, 244, 214", "214, 236, 255", "255, 212, 71", "124, 196, 255"];
  for (let i = 0; i < 135; i++) {
    stars.push({
      u: rng(),
      v: rng(),
      depth: 0.18 + rng() * 0.82,
      size: 0.55 + rng() * 1.45,
      twinkle: rng() * Math.PI * 2,
      rgb: palette[Math.floor(rng() * palette.length)]
    });
  }

  const astrolabeRings = [
    {
      rx: 1.18, rz: 1.18, tiltX: 0.44, tiltZ: -0.18, precessSpeed: 0.16,
      waveAmp: 0.095, rgb: "255, 212, 71", markerHex: "#ffd447", coreHex: "#ffffff",
      markerSpeed: 0.72, dotted: false, ticks: 24
    },
    {
      rx: 1.30, rz: 1.30, tiltX: -0.66, tiltZ: 0.46, precessSpeed: -0.12,
      waveAmp: 0.035, rgb: "77, 168, 255", markerHex: "#4da8ff", coreHex: "#e6f5ff",
      markerSpeed: -0.54, dotted: false, ticks: 16
    },
    {
      rx: 1.42, rz: 1.42, tiltX: 0.18, tiltZ: 0.82, precessSpeed: 0.07,
      waveAmp: 0.0, rgb: "160, 208, 255", markerHex: null, coreHex: null,
      markerSpeed: 0, dotted: true, ticks: 8
    }
  ];

  return {
    constellationEdges,
    neuralTracts,
    brainNeurons,
    brainAxons,
    callosumArcs,
    vortexMotes,
    embers,
    stars,
    astrolabeRings
  };
})();

const particleFxAnim = { lastTime: null, phase: 0 };

function stepParticleFxPhase(t, sync) {
  let dt = particleFxAnim.lastTime === null ? 1 / 60 : t - particleFxAnim.lastTime;
  particleFxAnim.lastTime = t;
  if (!Number.isFinite(dt) || dt < 0 || dt > 0.25) {
    // Deterministic fallback for ?frame=N jumps
    particleFxAnim.phase = t * (1.0 + (sync.speaking ? 0.45 : 0) + sync.rms * 0.9);
    return particleFxAnim.phase;
  }
  const boost = (sync.speaking ? 0.55 : 0) + sync.rms * 1.45 + sync.high * 0.35;
  particleFxAnim.phase += dt * (1.0 + boost);
  return particleFxAnim.phase;
}

function evalAstrolabe3D(ring, ang, t, waveVal) {
  const r = ring.rx + waveVal * ring.waveAmp;
  const x0 = Math.cos(ang) * r;
  const z0 = Math.sin(ang) * r;
  const cx = Math.cos(ring.tiltX), sx = Math.sin(ring.tiltX);
  const y1 = -z0 * sx;
  const z1 = z0 * cx;
  const cz = Math.cos(ring.tiltZ), sz = Math.sin(ring.tiltZ);
  const x2 = x0 * cz - y1 * sz;
  const y2 = x0 * sz + y1 * cz;
  const yaw = t * ring.precessSpeed;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  return {
    x: x2 * cy + z1 * sy,
    y: y2 - 0.03,
    z: -x2 * sy + z1 * cy - 0.04
  };
}

function samplePolyline3D(pts, u) {
  const segCount = pts.length - 1;
  const scaled = Math.max(0, Math.min(0.9999, u)) * segCount;
  const idx = Math.floor(scaled);
  const f = scaled - idx;
  const a = pts[idx], b = pts[idx + 1];
  return [
    a[0] + (b[0] - a[0]) * f,
    a[1] + (b[1] - a[1]) * f,
    a[2] + (b[2] - a[2]) * f
  ];
}
