// 50-style-retro.js — Style 3: "retro-futurism"
// 1960s space-age poster in gouache & airbrush: rounded chrome shapes in teal, cream (#fff3dc),
// and atomic orange (#ff8a1f), halftone print grain, red/cyan edge fringes, scanlines, vignette.

let RETRO_HALFTONE = null;

function getHalftonePattern(ctx) {
  if (RETRO_HALFTONE) return RETRO_HALFTONE;
  const tile = document.createElement("canvas");
  tile.width = 12;
  tile.height = 12;
  const tc = tile.getContext("2d");
  tc.fillStyle = "rgba(255, 243, 220, 0.055)";
  tc.beginPath();
  tc.arc(3, 3, 1.35, 0, Math.PI * 2);
  tc.arc(9, 9, 1.35, 0, Math.PI * 2);
  tc.fill();
  tc.fillStyle = "rgba(8, 28, 32, 0.08)";
  tc.beginPath();
  tc.arc(9, 3, 1.1, 0, Math.PI * 2);
  tc.arc(3, 9, 1.1, 0, Math.PI * 2);
  tc.fill();
  RETRO_HALFTONE = ctx.createPattern(tile, "repeat");
  return RETRO_HALFTONE;
}

function renderRetroFuturism(ctx, w, h, head, sync, state) {
  const t = state.time;

  // 1. 1960s airbrush teal & warm atomic horizon backdrop
  const bg = ctx.createRadialGradient(
    head.cx, head.cy - head.scale * 0.1, head.scale * 0.25,
    head.cx, head.cy, Math.max(w, h) * 0.80
  );
  bg.addColorStop(0, "#1f6c75");
  bg.addColorStop(0.48, "#10434b");
  bg.addColorStop(1, "#072026");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Optimistic space-age sunburst discs & atomic orbital rings behind the head
  ctx.save();
  ctx.beginPath();
  ctx.arc(head.cx, head.cy - head.scale * 0.06, head.scale * (1.14 + sync.rms * 0.05), 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 138, 31, 0.16)";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#ff8a1f";
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(head.cx, head.cy - head.scale * 0.06, head.scale * 0.96, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255, 243, 220, 0.10)";
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "rgba(255, 243, 220, 0.55)";
  ctx.stroke();

  // Tilted mid-century atomic orbit ellipse + 4-point space stars
  ctx.save();
  ctx.translate(head.cx, head.cy + head.scale * 0.08);
  ctx.rotate(-0.26);
  ctx.beginPath();
  ctx.ellipse(0, 0, head.scale * 1.55, head.scale * 0.36, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 243, 220, 0.48)";
  ctx.lineWidth = 2.0;
  ctx.stroke();

  const orbAngle = t * 0.75;
  const ox = Math.cos(orbAngle) * head.scale * 1.55;
  const oy = Math.sin(orbAngle) * head.scale * 0.36;
  ctx.beginPath();
  ctx.arc(ox, oy, 7, 0, Math.PI * 2);
  ctx.fillStyle = "#ff8a1f";
  ctx.fill();
  ctx.strokeStyle = "#fff3dc";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  const drawStar4 = (sx, sy, sr, col) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(sx, sy - sr);
    ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy + sr);
    ctx.quadraticCurveTo(sx, sy, sx - sr, sy);
    ctx.quadraticCurveTo(sx, sy, sx, sy - sr);
    ctx.fill();
  };
  drawStar4(head.cx - head.scale * 1.32, head.cy - head.scale * 0.72, 13, "#fff3dc");
  drawStar4(head.cx + head.scale * 1.26, head.cy - head.scale * 0.54, 10, "#ff8a1f");
  ctx.restore();

  // 2. Red & cyan chromatic edge fringe silhouettes (±3px offset behind gouache bust)
  ctx.save();
  for (const [dx, col] of [[-3.2, "rgba(255, 62, 48, 0.30)"], [3.2, "rgba(45, 226, 230, 0.30)"]]) {
    ctx.fillStyle = col;
    for (let i = 0; i < head.tris.length; i += 2) {
      const tri = head.tris[i];
      if (tri.rim < 0.35) continue;
      ctx.beginPath();
      ctx.moveTo(tri.ax + dx, tri.ay);
      ctx.lineTo(tri.bx + dx, tri.by);
      ctx.lineTo(tri.cx + dx, tri.cy);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();

  // 3. Gouache & airbrush rounded chrome planes in teal, cream (#fff3dc), and orange (#ff8a1f)
  ctx.save();
  for (let i = 0; i < head.tris.length; i++) {
    const tri = head.tris[i];
    // Posterized chrome shading bands (gouache poster feel)
    let r, g, b;
    if (tri.rimDot > 0.42) {
      // Atomic orange rim bounce
      const k = Math.min(1, (tri.rimDot - 0.42) * 1.9);
      r = Math.round(215 + k * 40);
      g = Math.round(108 + k * 34);
      b = Math.round(32 + k * 10);
    } else if (tri.keyDot > 0.62) {
      // Warm cream chrome specular highlight
      r = 252; g = 240; b = 214;
    } else if (tri.keyDot > 0.34) {
      // Mid-tone optimistic seafoam chrome
      r = 74; g = 178; b = 176;
    } else if (tri.keyDot > 0.14) {
      // Deep poster teal
      r = 26; g = 104; b = 114;
    } else {
      // Rich shadow teal
      r = 12; g = 52; b = 60;
    }

    const col = `rgb(${r},${g},${b})`;
    ctx.fillStyle = col;
    ctx.strokeStyle = col;
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(tri.ax, tri.ay);
    ctx.lineTo(tri.bx, tri.by);
    ctx.lineTo(tri.cx, tri.cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Collar chrome rings in cream & orange
  for (let i = 0; i < head.collarRings.length; i++) {
    ctx.strokeStyle = i === 1 ? "#ff8a1f" : "#fff3dc";
    ctx.lineWidth = i === 0 ? 3.0 : 2.0;
    strokePoly(ctx, head.collarRings[i], false);
  }

  // 4. Stylised 1960s poster brows, eyes, nose & 22-viseme gouache mouth
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Brows in deep teal + cream highlight
  ctx.strokeStyle = "#072026";
  ctx.lineWidth = 4.5;
  strokePoly(ctx, head.browL, false);
  strokePoly(ctx, head.browR, false);
  ctx.strokeStyle = "#fff3dc";
  ctx.lineWidth = 2.0;
  strokePoly(ctx, head.browL, false);
  strokePoly(ctx, head.browR, false);

  // Nose ridge plane
  ctx.strokeStyle = "#fff3dc";
  ctx.lineWidth = 2.4;
  strokePoly(ctx, head.noseBridge, false);
  ctx.strokeStyle = "#082930";
  ctx.lineWidth = 2.2;
  strokePoly(ctx, head.noseWings, false);

  // Space-age cream & atomic-orange eyes
  for (const eye of [head.eyeL, head.eyeR]) {
    ctx.fillStyle = "#fff3dc";
    fillPoly(ctx, eye.lid);
    ctx.strokeStyle = "#072026";
    ctx.lineWidth = 2.8;
    strokePoly(ctx, eye.lid, true);

    if (eye.open > 0.16) {
      const r = eye.radius * Math.min(1, eye.open * 1.1);
      ctx.beginPath();
      ctx.arc(eye.iris.sx, eye.iris.sy, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ff8a1f";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eye.iris.sx, eye.iris.sy, r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = "#072026";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(eye.iris.sx - r * 0.28, eye.iris.sy - r * 0.28, r * 0.20, 0, Math.PI * 2);
      ctx.fillStyle = "#fff3dc";
      ctx.fill();
    }
  }

  // Gouache atomic-orange & cream 22-viseme lips
  ctx.fillStyle = "#072026";
  fillPoly(ctx, head.innerMouth);

  if (head.mouthState.open > 0.12 && head.mouthState.teeth > 0.2) {
    // Stylized cream upper vocal bar (clean graphic poster look, never uncanny)
    ctx.strokeStyle = "#fff3dc";
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(head.innerMouth[1].sx, head.innerMouth[1].sy + 2);
    ctx.lineTo(head.innerMouth[2].sx, head.innerMouth[2].sy + 2);
    ctx.lineTo(head.innerMouth[3].sx, head.innerMouth[3].sy + 2);
    ctx.stroke();
  }

  ctx.strokeStyle = "#ff8a1f";
  ctx.lineWidth = 5.2;
  strokePoly(ctx, head.upperOuter, false);
  strokePoly(ctx, head.lowerOuter, false);

  ctx.strokeStyle = "#fff3dc";
  ctx.lineWidth = 1.8;
  strokePoly(ctx, head.upperOuter, false);
  ctx.restore();

  // 5. Poster lettering (#fff3dc with deep teal stroke), halftone grain, scanlines & vignette
  ctx.save();
  const title = sync.speaking ? "ASTRO-VOX // TRANSMITTING" : "ASTRO-VOX // READY";
  const titlePx = Math.min(18, Math.max(11, Math.floor(w * 0.05)));
  ctx.font = `800 ${titlePx}px "Bahnschrift", "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.lineWidth = titlePx < 14 ? 3.5 : 5;
  ctx.strokeStyle = "#072026";
  ctx.strokeText(title, w * 0.5, titlePx < 14 ? 26 : 36);
  ctx.fillStyle = "#fff3dc";
  ctx.fillText(title, w * 0.5, titlePx < 14 ? 26 : 36);

  // Halftone print grain
  const pat = getHalftonePattern(ctx);
  if (pat) {
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }

  // Subtle vintage scanlines
  ctx.fillStyle = "rgba(7, 26, 31, 0.16)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1.2);
  }

  // Poster vignette
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.76);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4,16,20,0.62)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
