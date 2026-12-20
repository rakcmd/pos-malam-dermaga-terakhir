// Pseudo-3D night renderer: a 3/4 chase view over a neon coastline. The
// seaplane flies large in the lower third, banked toward the objective,
// while beacon gates, mail docks, fog banks and the water landing lane are
// projected with a fixed focal length so staging can be computed exactly.

"use strict";

const VIEW_W = 1280;
const VIEW_H = 480;

// Project a world point (x lateral, y altitude, z along route) to screen.
// Returns null behind the camera. Focal 560: a gate of radius 38 at 460 m
// reads about 92 px wide, whole and clear in the upper-center.
function projectPoint(state, wx, wy, wz) {
  const dz = wz - state.plane.z;
  if (dz < 6) return null;
  const camX = state.camX;
  const camY = state.plane.y + 14;
  const sx = VIEW_W / 2 + ((wx - camX) * WORLD.focal) / dz + state.camShear * (1 - Math.min(1, dz / 900));
  const sy = WORLD.horizonY - ((wy - camY) * WORLD.focal) / dz;
  return { x: sx, y: sy, scale: WORLD.focal / dz, dz };
}

function drawNightSky(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, WORLD.horizonY + 30);
  grad.addColorStop(0, "#0a1030");
  grad.addColorStop(0.55, "#1b2452");
  grad.addColorStop(1, "#3a2b63");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, WORLD.horizonY + 34);
  // Moon with halo
  const coast = state.coast;
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.fillStyle = "#cfe4ff";
  ctx.beginPath(); ctx.arc(coast.moonX, coast.moonY, 34, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f4f8ff";
  ctx.beginPath(); ctx.arc(coast.moonX, coast.moonY, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#d9e6fa";
  ctx.beginPath(); ctx.arc(coast.moonX - 6, coast.moonY - 4, 4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(coast.moonX + 7, coast.moonY + 6, 3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Stars with a slow deterministic twinkle
  for (const star of coast.stars) {
    const tw = 0.55 + 0.45 * Math.sin(state.timeSec * 1.6 + star.tw);
    ctx.globalAlpha = tw * state.visibility;
    ctx.fillStyle = "#eaf2ff";
    ctx.beginPath(); ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawSeaAndCoast(ctx, state) {
  const seaGrad = ctx.createLinearGradient(0, WORLD.horizonY, 0, VIEW_H);
  seaGrad.addColorStop(0, "#1c2a5e");
  seaGrad.addColorStop(0.4, "#14204c");
  seaGrad.addColorStop(1, "#0a1233");
  ctx.fillStyle = seaGrad;
  ctx.fillRect(0, WORLD.horizonY, VIEW_W, VIEW_H - WORLD.horizonY);
  // Moon glitter path on the water: a narrow, faint shimmer column
  ctx.save();
  ctx.globalAlpha = 0.08 * state.visibility;
  ctx.fillStyle = "#bcd6ff";
  ctx.beginPath();
  ctx.moveTo(state.coast.moonX - 16, WORLD.horizonY + 4);
  ctx.lineTo(state.coast.moonX + 16, WORLD.horizonY + 4);
  ctx.lineTo(state.coast.moonX + 64, VIEW_H);
  ctx.lineTo(state.coast.moonX - 64, VIEW_H);
  ctx.fill();
  ctx.restore();
  drawShoreline(ctx, state);
  // Wave sparkles drifting past
  ctx.fillStyle = "#8fc3ff";
  for (const sp of state.coast.waveSparkles) {
    const wz = ((sp.z - state.plane.z) % 2400 + 2400) % 2400 + state.plane.z + 40;
    const p = projectPoint(state, sp.x, 0, wz);
    if (!p || p.y > VIEW_H) continue;
    const tw = 0.35 + 0.4 * Math.abs(Math.sin(state.timeSec * 2 + sp.ph));
    ctx.globalAlpha = tw * state.visibility;
    const w = Math.max(2, 9 * p.scale * 0.14);
    ctx.fillRect(p.x - w / 2, p.y, w, 1.6);
  }
  ctx.globalAlpha = 1;
  drawHarborCity(ctx, state);
  drawFerry(ctx, state);
}

// The shoreline landmass: a dark shore band with a neon-lit edge running
// down the left of the frame, so the harbor city sits on recognisable land.
function drawShoreline(ctx, state) {
  const points = [];
  for (let dz = 90; dz <= 2600; dz += 160) {
    const wz = state.plane.z + dz;
    const shoreX = -238 + Math.sin(wz * 0.0016) * 26;
    const p = projectPoint(state, shoreX, 0, wz);
    if (p) points.push(p);
  }
  if (points.length < 2) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, 0.4 + state.visibility * 0.6);
  ctx.fillStyle = "#191239";
  ctx.beginPath();
  ctx.moveTo(0, VIEW_H);
  for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(Math.max(0, points[i].x), Math.min(VIEW_H, points[i].y));
  ctx.lineTo(0, points[points.length - 1].y);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#37e0ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
  ctx.stroke();
  ctx.fillStyle = "#ffd678";
  for (const p of points) {
    ctx.beginPath(); ctx.arc(p.x, p.y - 2, Math.max(1.4, 3 * p.scale * 0.3), 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Harbor city on the left shore: dark towers with lit windows and neon signs.
function drawHarborCity(ctx, state) {
  const sorted = [...state.coast.city].sort((a, b) => b.z - a.z);
  for (const block of sorted) {
    const base = projectPoint(state, block.x, 0, block.z);
    if (!base || base.y > VIEW_H + 40) continue;
    const w = block.w * base.scale * 0.5;
    const h = block.h * base.scale * 0.5;
    if (w < 2) continue;
    ctx.globalAlpha = Math.min(1, 0.35 + state.visibility * 0.65);
    ctx.fillStyle = "#141b3d";
    ctx.fillRect(base.x - w / 2, base.y - h, w, h);
    ctx.fillStyle = block.hue < 0.33 ? "#ff5da2" : block.hue < 0.66 ? "#37e0ff" : "#ffd678";
    ctx.fillRect(base.x - w / 2, base.y - h, w, Math.max(1.5, h * 0.06));
    const cols = Math.max(1, Math.floor(w / 7));
    const rows = Math.max(1, Math.floor(h / 9));
    ctx.fillStyle = "#ffe9a8";
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const litSeed = Math.sin((block.z + c * 13 + r * 7) * 12.9898) * 43758.5453;
        if ((litSeed - Math.floor(litSeed)) < block.lit) {
          ctx.fillRect(base.x - w / 2 + 2 + c * 7, base.y - h + 4 + r * 9, 3, 4);
        }
      }
    }
    // Neon reflection streak under each tower
    ctx.globalAlpha *= 0.3;
    ctx.fillRect(base.x - w / 4, base.y + 2, w / 2, Math.min(26, h * 0.4));
  }
  ctx.globalAlpha = 1;
}

function drawFerry(ctx, state) {
  const ferry = ferryPositionAt(state.timeSec, state.route.length);
  const p = projectPoint(state, ferry.x, 0, ferry.z);
  if (!p || p.dz > 1600) return;
  const w = 120 * p.scale * 0.42;
  const h = 16 * p.scale * 0.42;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.visibility + 0.25);
  ctx.fillStyle = "#101736";
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y);
  ctx.lineTo(p.x + w / 2, p.y);
  ctx.lineTo(p.x + w / 2 - 8, p.y - h);
  ctx.lineTo(p.x - w / 2 + 8, p.y - h);
  ctx.fill();
  ctx.fillStyle = "#ffe9a8";
  const windows = Math.max(3, Math.floor(w / 10));
  for (let i = 0; i < windows; i++) ctx.fillRect(p.x - w / 2 + 6 + i * 10, p.y - h + 3, 5, 4);
  ctx.fillStyle = ferry.dir > 0 ? "#37e0ff" : "#ff5da2";
  ctx.fillRect(p.x - 2, p.y - h - 5, 4, 4);
  ctx.strokeStyle = "rgba(160,210,255,0.5)";
  ctx.beginPath();
  ctx.moveTo(p.x - ferry.dir * w / 2, p.y + 2);
  ctx.lineTo(p.x - ferry.dir * (w / 2 + 40 * p.scale * 0.4), p.y + 6);
  ctx.stroke();
  ctx.restore();
}

// A lighthouse tower with a rotating light cone; the cone's triangle is the
// beacon gate the pilot flies through.
function drawLighthouse(ctx, state, tower) {
  const base = projectPoint(state, tower.x, 0, tower.z);
  const top = projectPoint(state, tower.x, tower.topY, tower.z);
  if (!base || !top) return;
  const w = Math.max(3, 14 * base.scale * 0.5);
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.visibility + 0.3);
  ctx.fillStyle = "#e8eefc";
  ctx.beginPath();
  ctx.moveTo(base.x - w / 2, base.y);
  ctx.lineTo(base.x + w / 2, base.y);
  ctx.lineTo(top.x + w / 4, top.y);
  ctx.lineTo(top.x - w / 4, top.y);
  ctx.fill();
  ctx.fillStyle = "#ff5d5d";
  ctx.fillRect(top.x - w / 3, top.y + (base.y - top.y) * 0.32, w * 0.66, Math.max(2, (base.y - top.y) * 0.16));
  ctx.fillStyle = "#ffd678";
  ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2.5, w * 0.3), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// Beacon gate: a glowing triangle of lighthouse light with corner lamps and
// a distance label placed below the triangle, clear of the plane's nose.
function drawBeaconGate(ctx, state, gate, isNext) {
  const center = projectPoint(state, gate.x, gate.y, gate.z);
  if (!center) return;
  const r = WORLD.gateRadius * center.scale;
  if (r < 4) return;
  ctx.save();
  const glow = isNext ? 0.95 : 0.5;
  ctx.globalAlpha = glow * Math.min(1, state.visibility + 0.35);
  ctx.strokeStyle = gate.passed ? "#7df0c8" : "#37e0ff";
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.shadowColor = "#37e0ff";
  ctx.shadowBlur = isNext ? 18 : 6;
  ctx.beginPath();
  ctx.moveTo(center.x, center.y - r);
  ctx.lineTo(center.x + r * 0.92, center.y + r * 0.72);
  ctx.lineTo(center.x - r * 0.92, center.y + r * 0.72);
  ctx.closePath();
  ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.globalAlpha *= 0.16;
  ctx.fillStyle = "#37e0ff";
  ctx.fill();
  ctx.globalAlpha = glow;
  for (const [lx, ly] of [[center.x, center.y - r], [center.x + r * 0.92, center.y + r * 0.72], [center.x - r * 0.92, center.y + r * 0.72]]) {
    ctx.fillStyle = "#fff3c4";
    ctx.beginPath(); ctx.arc(lx, ly, Math.max(2, r * 0.07), 0, Math.PI * 2); ctx.fill();
  }
  if (isNext && r > 22) {
    const distM = Math.max(0, Math.round(gate.z - state.plane.z));
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(6,10,30,0.9)";
    const label = "BEACON GATE " + distM + " m";
    ctx.strokeText(label, center.x, center.y + r + 20);
    ctx.fillStyle = "#aef3ff";
    ctx.fillText(label, center.x, center.y + r + 20);
  }
  ctx.restore();
}

// A lit floating mail dock: pontoon, lamp ring and the dock's name.
function drawMailDock(ctx, state, dock) {
  const p = projectPoint(state, dock.x, 0, dock.z);
  if (!p) return;
  const w = WORLD.dockRadius * 2 * p.scale * 0.6;
  if (w < 5) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, state.visibility + 0.3);
  ctx.fillStyle = "#1a2350";
  ctx.fillRect(p.x - w / 2, p.y - 3, w, Math.max(2, w * 0.08));
  ctx.strokeStyle = dock.delivered ? "#7df0c8" : "#ffd678";
  ctx.lineWidth = Math.max(1.5, w * 0.03);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w / 2, w * 0.14, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#ffd678";
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.arc(p.x + i * w * 0.22, p.y - w * 0.05, Math.max(1.6, w * 0.025), 0, Math.PI * 2); ctx.fill();
  }
  if (p.dz < 900 && w > 26 && state.visibility > 0.7) {
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(6,10,30,0.9)";
    const label = dock.delivered ? dock.name + " ✓" : "MAIL DOCK — " + dock.name;
    ctx.strokeText(label, p.x, p.y - w * 0.22);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText(label, p.x, p.y - w * 0.22);
  }
  ctx.restore();
}

function drawObstaclesAndBirds(ctx, state) {
  for (const obstacle of state.hazards.obstacles) {
    const base = projectPoint(state, obstacle.x, 0, obstacle.z);
    const top = projectPoint(state, obstacle.x, obstacle.height, obstacle.z);
    if (!base || !top || base.dz > 1400) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.visibility + 0.3);
    ctx.strokeStyle = "#c8d6ff";
    ctx.lineWidth = Math.max(1.5, 4 * base.scale * 0.4);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    if (obstacle.kind === "HARBOR CRANE") {
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x + 30 * base.scale * 0.4, top.y + 4); ctx.stroke();
    }
    ctx.fillStyle = "#ff5d5d";
    ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, 4 * base.scale * 0.4), 0, Math.PI * 2); ctx.fill();
    if (base.dz < 700) {
      ctx.font = "bold 11px Arial";
      ctx.textAlign = "center";
      ctx.fillStyle = "#ffb3b3";
      ctx.fillText(obstacle.kind, top.x, top.y - 8);
    }
    ctx.restore();
  }
  ctx.strokeStyle = "#eaf2ff";
  ctx.lineWidth = 2;
  for (const bird of state.hazards.birds) {
    if (bird.hit) continue;
    const bx = bird.x + Math.sin(state.timeSec * 0.9 + bird.phase) * 26;
    const p = projectPoint(state, bx, bird.y, bird.z);
    if (!p || p.dz > 1100) continue;
    const flap = Math.sin(state.timeSec * 7 + bird.phase) * 4 * p.scale * 0.3;
    const s = Math.max(3, 10 * p.scale * 0.35);
    ctx.save();
    ctx.globalAlpha = Math.min(1, state.visibility + 0.25);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y + flap);
    ctx.quadraticCurveTo(p.x, p.y - s * 0.4, p.x + s, p.y + flap);
    ctx.stroke();
    ctx.restore();
  }
}

// Fog banks: layered translucent walls with a beacon glow at the near edge.
// Inside a bank the wall is at full strength; the next beacon gate is drawn
// again after the fog so its light visibly pierces the murk.
function drawFogBanks(ctx, state) {
  for (const bank of state.hazards.fogBanks) {
    if (bank.z1 < state.plane.z - 40) continue;
    const inside = state.plane.z >= bank.z0 && state.plane.z <= bank.z1;
    const dz = Math.max(20, bank.z0 - state.plane.z);
    const strength = inside ? bank.density * 0.88 : clampNumber(1 - dz / 900, 0.12, 0.92) * bank.density;
    ctx.save();
    ctx.globalAlpha = strength;
    const grad = ctx.createLinearGradient(0, WORLD.horizonY - 60, 0, VIEW_H);
    grad.addColorStop(0, "rgba(196,210,240,0.05)");
    grad.addColorStop(0.5, "rgba(196,210,240,0.85)");
    grad.addColorStop(1, "rgba(170,188,228,0.95)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, WORLD.horizonY - 60, VIEW_W, VIEW_H - WORLD.horizonY + 60);
    ctx.restore();
  }
  if (state.inFog) {
    ctx.save();
    const vignette = ctx.createRadialGradient(640, 240, 180, 640, 240, 620);
    vignette.addColorStop(0, "rgba(255,70,70,0)");
    vignette.addColorStop(1, "rgba(255,40,40,0.22)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.restore();
  }
}

// Water landing lane: a wide trapezoid of dock edge lights with a threshold
// row, an approach light string and labeled PAPI glide lights beside it.
function drawWaterLandingLane(ctx, state) {
  const lane = state.lane;
  const laneDz = lane.z - state.plane.z;
  if (laneDz > 2200) return; // the lane resolves only on approach, never as horizon clutter
  const halfW = 34;
  const nearL = projectPoint(state, lane.x - halfW, 0, lane.z);
  const nearR = projectPoint(state, lane.x + halfW, 0, lane.z);
  const farL = projectPoint(state, lane.x - halfW, 0, lane.z + 240);
  const farR = projectPoint(state, lane.x + halfW, 0, lane.z + 240);
  if (!nearL || !nearR || !farL || !farR) return;
  ctx.save();
  ctx.fillStyle = "rgba(55,224,255,0.13)";
  ctx.beginPath();
  ctx.moveTo(nearL.x, nearL.y); ctx.lineTo(nearR.x, nearR.y);
  ctx.lineTo(farR.x, farR.y); ctx.lineTo(farL.x, farL.y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#37e0ff";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Edge lights down both sides of the lane
  for (let i = 0; i <= 8; i++) {
    const z = lane.z + i * 30;
    for (const side of [-1, 1]) {
      const p = projectPoint(state, lane.x + side * halfW, 0, z);
      if (!p) continue;
      ctx.fillStyle = "#aef3ff";
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.8, 4.4 * p.scale * 0.4), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Threshold row of white lights across the near end
  for (let i = -3; i <= 3; i++) {
    const p = projectPoint(state, lane.x + i * 9, 0, lane.z);
    if (!p) continue;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(2, 5 * p.scale * 0.4), 0, Math.PI * 2); ctx.fill();
  }
  // Approach light string on the centerline before the threshold
  for (let i = 1; i <= 5; i++) {
    const p = projectPoint(state, lane.x, 0, lane.z - i * 34);
    if (!p || p.dz < 95) continue;
    ctx.fillStyle = "#ffd678";
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(8, Math.max(1.8, 4.6 * p.scale * 0.4)), 0, Math.PI * 2); ctx.fill();
  }
  // PAPI glide lights: four lamps left of the threshold, white/red by path
  const verdict = glideSlopeVerdict(state.plane, lane);
  const whites = verdict === "HIGH" ? 4 : verdict === "LOW" ? 0 : 2;
  const papiBase = projectPoint(state, lane.x - halfW - 16, 0, lane.z + 6);
  if (papiBase) {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i < whites ? "#ffffff" : "#ff4040";
      ctx.beginPath();
      ctx.arc(papiBase.x + i * Math.max(7, 13 * papiBase.scale * 0.4), papiBase.y, Math.max(2.6, 6 * papiBase.scale * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(6,10,30,0.9)";
    ctx.strokeText("PAPI", papiBase.x + 18, papiBase.y - 14);
    ctx.fillStyle = "#ffe9a8";
    ctx.fillText("PAPI", papiBase.x + 18, papiBase.y - 14);
  }
  if (laneDz < 1200) {
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(6,10,30,0.9)";
    ctx.strokeText("WATER LANDING", farL.x + (farR.x - farL.x) / 2, farL.y - 10);
    ctx.fillStyle = "#aef3ff";
    ctx.fillText("WATER LANDING", farL.x + (farR.x - farL.x) / 2, farL.y - 10);
  }
  ctx.restore();
}

// The amphibious mail seaplane in 3/4 chase view: large in the lower third,
// banked with the turn, floats and a slung mail pouch clearly visible, prop
// disc and nav lights lit. It never covers the objective above it.
function drawSeaplane(ctx, state) {
  const plane = state.plane;
  const cx = 640 + state.camShear * 0.55;
  const cy = 352 - plane.pitch * 16;
  const bankRad = (plane.bankDeg * Math.PI) / 180 * 0.62;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(bankRad);
  const s = 1.0;
  // Wake spray when skimming low
  if (plane.y < 9 && !plane.splashed) {
    ctx.fillStyle = "rgba(200,230,255,0.5)";
    ctx.beginPath(); ctx.ellipse(0, 66 * s, 120 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Main wing (upper surface visible in 3/4 view) with panel shading
  ctx.fillStyle = "#3b7fe0";
  ctx.beginPath();
  ctx.moveTo(-176 * s, 2 * s); ctx.lineTo(-30 * s, -24 * s); ctx.lineTo(30 * s, -24 * s); ctx.lineTo(176 * s, 2 * s);
  ctx.lineTo(164 * s, 18 * s); ctx.lineTo(-164 * s, 18 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2a5fb4";
  ctx.beginPath();
  ctx.moveTo(-164 * s, 18 * s); ctx.lineTo(164 * s, 18 * s); ctx.lineTo(158 * s, 24 * s); ctx.lineTo(-158 * s, 24 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(220,238,255,0.55)";
  ctx.lineWidth = 1.4 * s;
  for (const px of [-120, -70, 70, 120]) {
    ctx.beginPath(); ctx.moveTo(px * s, -6 * s); ctx.lineTo((px + 6) * s, 16 * s); ctx.stroke();
  }
  ctx.fillStyle = "#ffd678";
  ctx.fillRect(-176 * s, 2 * s, 28 * s, 7 * s);
  ctx.fillRect(148 * s, 2 * s, 28 * s, 7 * s);
  // Wing struts down to the floats
  ctx.strokeStyle = "#aebfe4";
  ctx.lineWidth = 3.4 * s;
  const floatTopY = (plane.floatsDown ? 64 : 54) * s;
  ctx.beginPath(); ctx.moveTo(-86 * s, 14 * s); ctx.lineTo(-40 * s, floatTopY - 4 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(86 * s, 14 * s); ctx.lineTo(40 * s, floatTopY - 4 * s); ctx.stroke();
  // Fuselage: rear 3/4 body tapering to the nose and prop disc ahead,
  // shaded on the left flank so the hull reads as a built shape.
  ctx.fillStyle = "#f2f6ff";
  ctx.beginPath();
  ctx.moveTo(-35 * s, 44 * s);
  ctx.quadraticCurveTo(-42 * s, -6 * s, -20 * s, -35 * s);
  ctx.quadraticCurveTo(0, -54 * s, 20 * s, -35 * s);
  ctx.quadraticCurveTo(42 * s, -6 * s, 35 * s, 44 * s);
  ctx.quadraticCurveTo(0, 58 * s, -35 * s, 44 * s);
  ctx.fill();
  ctx.fillStyle = "#c3d2f2";
  ctx.beginPath();
  ctx.moveTo(-35 * s, 44 * s);
  ctx.quadraticCurveTo(-42 * s, -6 * s, -20 * s, -35 * s);
  ctx.quadraticCurveTo(-8 * s, -20 * s, -10 * s, 20 * s);
  ctx.quadraticCurveTo(-14 * s, 46 * s, -35 * s, 44 * s);
  ctx.fill();
  ctx.fillStyle = "#ff9f43";
  ctx.beginPath();
  ctx.moveTo(-36 * s, 26 * s); ctx.lineTo(36 * s, 26 * s); ctx.lineTo(33 * s, 38 * s); ctx.lineTo(-33 * s, 38 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2e6fd8";
  ctx.beginPath();
  ctx.moveTo(-33 * s, 38 * s); ctx.lineTo(33 * s, 38 * s); ctx.lineTo(30 * s, 48 * s); ctx.lineTo(-30 * s, 48 * s);
  ctx.closePath(); ctx.fill();
  // Cabin windows glowing along the flank
  ctx.fillStyle = "#ffe9a8";
  for (const wx of [-24, 24]) {
    ctx.beginPath(); ctx.arc(wx * s, 8 * s, 3.2 * s, 0, Math.PI * 2); ctx.fill();
  }
  // Cockpit canopy with frame lines and lit instrument glow
  ctx.fillStyle = "#9fe8ff";
  ctx.beginPath();
  ctx.moveTo(-18 * s, -31 * s); ctx.quadraticCurveTo(0, -47 * s, 18 * s, -31 * s);
  ctx.lineTo(14 * s, -13 * s); ctx.lineTo(-14 * s, -13 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#2a5fb4";
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.moveTo(0, -45 * s); ctx.lineTo(0, -14 * s); ctx.stroke();
  ctx.fillStyle = "#ffd678";
  ctx.beginPath(); ctx.arc(-6 * s, -20 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6 * s, -20 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
  // Propeller disc at the nose (far end of the 3/4 view), blades turning
  ctx.save();
  ctx.globalAlpha = 0.26;
  ctx.fillStyle = "#cfe9ff";
  ctx.beginPath(); ctx.ellipse(0, -54 * s, 44 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.7;
  ctx.strokeStyle = "#eaf6ff";
  ctx.lineWidth = 2 * s;
  const bladeAngle = state.timeSec * 22;
  ctx.beginPath();
  ctx.moveTo(Math.cos(bladeAngle) * -40 * s, -54 * s + Math.sin(bladeAngle) * 8 * s);
  ctx.lineTo(Math.cos(bladeAngle) * 40 * s, -54 * s - Math.sin(bladeAngle) * 8 * s);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#ffd678";
  ctx.beginPath(); ctx.arc(0, -54 * s, 4.4 * s, 0, Math.PI * 2); ctx.fill();
  // Tail fin and stabilizers toward the camera
  ctx.fillStyle = "#3b7fe0";
  ctx.beginPath();
  ctx.moveTo(-56 * s, 44 * s); ctx.lineTo(56 * s, 44 * s); ctx.lineTo(48 * s, 55 * s); ctx.lineTo(-48 * s, 55 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#2e6fd8";
  ctx.beginPath();
  ctx.moveTo(-8 * s, 42 * s); ctx.lineTo(0, 8 * s); ctx.lineTo(10 * s, 42 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ff5da2";
  ctx.beginPath();
  ctx.moveTo(-3 * s, 20 * s); ctx.lineTo(0, 8 * s); ctx.lineTo(5 * s, 20 * s);
  ctx.closePath(); ctx.fill();
  // Amphibious floats: lowered on approach, tucked in cruise, stepped hulls
  const floatY = plane.floatsDown ? 64 * s : 54 * s;
  ctx.strokeStyle = "#8fa8d8";
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath(); ctx.moveTo(-24 * s, 42 * s); ctx.lineTo(-40 * s, floatY - 5 * s); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(24 * s, 42 * s); ctx.lineTo(40 * s, floatY - 5 * s); ctx.stroke();
  ctx.fillStyle = "#ffd678";
  for (const side of [-1, 1]) {
    const fx = side * 40 * s;
    ctx.beginPath();
    ctx.moveTo(fx - 34 * s, floatY);
    ctx.lineTo(fx + 34 * s, floatY);
    ctx.lineTo(fx + 26 * s, floatY + 7 * s);
    ctx.lineTo(fx + 8 * s, floatY + 7 * s);
    ctx.lineTo(fx + 4 * s, floatY + 12 * s);
    ctx.lineTo(fx - 24 * s, floatY + 12 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e0a83c";
    ctx.fillRect(fx - 34 * s, floatY, 68 * s, 3 * s);
    ctx.fillStyle = "#ffd678";
  }
  // Mail pouch slung between the floats, clear of the objective above
  if (plane.pouches > 0) {
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(0, 50 * s); ctx.lineTo(0, 61 * s); ctx.stroke();
    ctx.fillStyle = "#ff9f43";
    ctx.beginPath();
    ctx.moveTo(-13 * s, 61 * s); ctx.lineTo(13 * s, 61 * s); ctx.lineTo(9 * s, 79 * s); ctx.lineTo(-9 * s, 79 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#7a3b00";
    ctx.font = "bold 9px Arial";
    ctx.textAlign = "center";
    ctx.fillText("MAIL", 0, 73 * s);
  }
  // Navigation lights: red left, green right, white tail strobe
  ctx.fillStyle = "#ff4040";
  ctx.beginPath(); ctx.arc(-174 * s, 6 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#37ff9a";
  ctx.beginPath(); ctx.arc(174 * s, 6 * s, 4 * s, 0, Math.PI * 2); ctx.fill();
  if (Math.sin(state.timeSec * 5) > 0.6) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(0, 52 * s, 3.4 * s, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Splash crown on touchdown
  if (plane.splashed) {
    ctx.save();
    ctx.fillStyle = "rgba(220,240,255,0.85)";
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.ellipse(cx + i * 26, cy + 74, 10, 16 - Math.abs(i) * 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawPouchesInFlight(ctx, state) {
  for (const pouch of state.pouchesInFlight) {
    const p = projectPoint(state, pouch.x, pouch.y, pouch.z);
    if (!p) continue;
    const s = Math.max(3, 12 * p.scale * 0.4);
    ctx.save();
    ctx.fillStyle = "#ff9f43";
    ctx.fillRect(p.x - s / 2, p.y, s, s * 0.8);
    ctx.strokeStyle = "#ffe9a8";
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - s * 0.7); ctx.lineTo(p.x, p.y); ctx.lineTo(p.x + s, p.y - s * 0.7);
    ctx.stroke();
    ctx.restore();
  }
}

// Render one flight frame: sky, sea, coast, gates, hazards, lane, plane, HUD.
function renderFlightFrame(ctx, state) {
  state.visibility = visibilityFactor(state.plane, state.hazards.fogBanks);
  state.inFog = fogAt(state.plane, state.hazards.fogBanks) !== null;
  drawNightSky(ctx, state);
  drawSeaAndCoast(ctx, state);
  const sortedGates = [...state.gates].sort((a, b) => b.z - a.z);
  for (const tower of state.lighthouses) drawLighthouse(ctx, state, tower);
  for (const dock of state.docks) drawMailDock(ctx, state, dock);
  drawObstaclesAndBirds(ctx, state);
  const nextGate = state.gates.find((g) => !g.passed && !g.missed);
  for (const gate of sortedGates) drawBeaconGate(ctx, state, gate, gate === nextGate);
  drawWaterLandingLane(ctx, state);
  drawPouchesInFlight(ctx, state);
  drawFogBanks(ctx, state);
  if (nextGate && state.inFog) drawBeaconGate(ctx, state, nextGate, true); // beacon glow pierces fog
  drawSeaplane(ctx, state);
  drawFlightHud(ctx, state);
}
