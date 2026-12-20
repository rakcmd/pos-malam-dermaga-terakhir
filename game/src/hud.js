// Flight HUD and lit cockpit gauges: ALTITUDE ft, SPEED kt, HEADING with a
// compass strip, fuel and hull bars, beacon combo, mail pouches and score.
// All labels are English; guidance text sits on dark panels at the edges so
// nothing crosses the objective in the upper-center of the frame.

"use strict";

function drawHudPanel(ctx, x, y, w, h) {
  ctx.fillStyle = "rgba(8,12,34,0.82)";
  ctx.strokeStyle = "rgba(120,200,255,0.55)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
}

// One lit cockpit gauge with a live needle, tick labels and a glass highlight.
function drawLitGauge(ctx, cx, cy, radius, value01, label, unit, warnBelow) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = "#0d1430";
  ctx.fill();
  ctx.strokeStyle = "#7fd4ff";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 4, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,214,120,0.7)";
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i <= 8; i++) {
    const a = Math.PI * 0.75 + (i / 8) * Math.PI * 1.5;
    const x1 = cx + Math.cos(a) * (radius - 9), y1 = cy + Math.sin(a) * (radius - 9);
    const x2 = cx + Math.cos(a) * (radius - 5), y2 = cy + Math.sin(a) * (radius - 5);
    ctx.strokeStyle = "#cfe9ff";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  }
  const needleAngle = Math.PI * 0.75 + clampNumber(value01, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = warnBelow !== undefined && value01 < warnBelow ? "#ff5d5d" : "#ffd678";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 11), cy + Math.sin(needleAngle) * (radius - 11));
  ctx.stroke();
  ctx.fillStyle = "#ffe9b0";
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "bold 10px Arial";
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy + radius - 12);
  ctx.font = "9px Arial";
  ctx.fillStyle = "#9fd0ff";
  ctx.fillText(unit, cx, cy + radius - 3);
  ctx.restore();
}

function drawCompassStrip(ctx, headingDeg) {
  const cx = 640, y = 26, w = 360;
  drawHudPanel(ctx, cx - w / 2, 8, w, 34);
  ctx.save();
  ctx.beginPath(); ctx.rect(cx - w / 2 + 4, 10, w - 8, 30); ctx.clip();
  ctx.font = "bold 11px Arial";
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 15) {
    const deg = ((Math.round(headingDeg) + d) % 360 + 360) % 360;
    const x = cx + d * 2.6;
    const label = deg === 0 ? "N" : deg === 90 ? "E" : deg === 180 ? "S" : deg === 270 ? "W" : String(deg).padStart(3, "0");
    ctx.fillStyle = d === 0 ? "#ffd678" : "#cfe9ff";
    ctx.fillText(label, x, y + 4);
    ctx.fillRect(x - 0.5, y + 8, 1, 5);
  }
  ctx.restore();
  ctx.fillStyle = "#ffd678";
  ctx.beginPath(); ctx.moveTo(cx - 6, 44); ctx.lineTo(cx + 6, 44); ctx.lineTo(cx, 36); ctx.fill();
}

function drawBar(ctx, x, y, w, label, pct, color, warnPct) {
  ctx.font = "bold 11px Arial";
  ctx.textAlign = "left";
  ctx.fillStyle = "#eaf6ff";
  ctx.fillText(label, x, y - 3);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(x, y, w, 10);
  ctx.fillStyle = pct < warnPct ? "#ff5d5d" : color;
  ctx.fillRect(x, y, (w * clampNumber(pct, 0, 100)) / 100, 10);
  ctx.strokeStyle = "rgba(207,233,255,0.6)";
  ctx.strokeRect(x, y, w, 10);
  ctx.fillStyle = "#eaf6ff";
  ctx.fillText(Math.round(pct) + "%", x + w + 6, y + 9);
}

// The full in-flight HUD. The center of the frame stays clear for the
// objective: panels hug the left, right and bottom edges only.
function drawFlightHud(ctx, state) {
  const plane = state.plane;
  const altitudeFt = Math.round(plane.y * 22);
  const heading = ((Math.round(plane.headingDeg) % 360) + 360) % 360;

  drawHudPanel(ctx, 12, 12, 212, 118);
  ctx.textAlign = "left";
  ctx.font = "bold 13px Arial";
  ctx.fillStyle = "#ffd678";
  ctx.fillText("ALTITUDE", 24, 36);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px Arial";
  ctx.fillText(altitudeFt + " ft", 24, 60);
  ctx.font = "bold 13px Arial";
  ctx.fillStyle = "#ffd678";
  ctx.fillText("SPEED", 24, 84);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px Arial";
  ctx.fillText(Math.round(plane.speedKt) + " kt", 24, 108);
  ctx.font = "bold 12px Arial";
  ctx.fillStyle = plane.stalled ? "#ff5d5d" : "#9fd0ff";
  ctx.fillText(plane.stalled ? "STALL — NOSE DOWN" : "HEADING " + String(heading).padStart(3, "0") + "°", 24, 124);

  drawHudPanel(ctx, 1056, 12, 212, 118);
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 13px Arial";
  ctx.fillText("SCORE", 1068, 36);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 22px Arial";
  ctx.fillText(String(state.score), 1068, 60);
  ctx.font = "bold 13px Arial";
  ctx.fillStyle = "#7df0c8";
  ctx.fillText("BEACON COMBO x" + state.combo.multiplier, 1068, 84);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "bold 12px Arial";
  ctx.fillText("MAIL POUCHES " + plane.pouches + " / 4", 1068, 106);
  ctx.fillText("DELIVERED " + state.deliveries + " / 4", 1068, 124);

  drawBar(ctx, 16, 150, 150, "FUEL", plane.fuelPct, "#ffb347", 22);
  drawBar(ctx, 16, 182, 150, "HULL", plane.hullPct, "#7df0c8", 35);
  if (plane.fuelPct < 22) {
    ctx.fillStyle = "#ff5d5d";
    ctx.font = "bold 12px Arial";
    ctx.fillText("LOW FUEL", 16, 210);
  }

  drawCompassStrip(ctx, plane.headingDeg);

  // Objective guidance on a dark panel under the compass: distance and a
  // steering arrow, never drawn across the objective itself.
  const obj = state.objective;
  const distM = Math.max(0, Math.round(obj.z - plane.z));
  drawHudPanel(ctx, 500, 52, 280, 40);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 14px Arial";
  ctx.fillText(obj.kind + "  " + distM + " m", 640, 70);
  const steer = obj.x - plane.x;
  ctx.fillStyle = "#7df0c8";
  ctx.font = "bold 12px Arial";
  ctx.fillText(Math.abs(steer) < 18 ? "ON LINE — HOLD COURSE" : steer > 0 ? "STEER RIGHT ▸" : "◂ STEER LEFT", 640, 87);

  // Three lit cockpit gauges along the bottom edge, clear of the plane.
  drawLitGauge(ctx, 108, 412, 46, plane.y / 190, "ALT", "x100 ft");
  drawLitGauge(ctx, 228, 412, 46, plane.speedKt / FLIGHT.maxSpeedKt, "SPEED", "knots", 0.28);
  drawLitGauge(ctx, 348, 412, 46, plane.throttle, "THROTTLE", "power");

  ctx.textAlign = "right";
  ctx.fillStyle = "#9fd0ff";
  ctx.font = "bold 12px Arial";
  const windLabel = state.windKt >= 0 ? "WIND → " + state.windKt + " kt" : "WIND ← " + Math.abs(state.windKt) + " kt";
  ctx.fillText(windLabel, 1264, 150);
  ctx.fillText(state.route.name.toUpperCase(), 1264, 168);
  ctx.fillText("TIME " + formatTime(state.timeSec) + " / " + formatTime(state.route.targetSec), 1264, 186);

  if (state.floater) drawFloater(ctx, state.floater);
  if (state.warning) drawWarningPanel(ctx, state.warning);
  if (state.approach) drawApproachPanel(ctx, state);
}

// One clean floater per moment, pinned high and clear of the objective zone.
function drawFloater(ctx, floater) {
  ctx.save();
  ctx.globalAlpha = clampNumber(floater.ttl / 0.6, 0, 1);
  ctx.font = "bold 24px Arial";
  ctx.textAlign = "center";
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(6,10,30,0.9)";
  ctx.strokeText(floater.text, 640, 118);
  ctx.fillStyle = floater.color || "#ffd678";
  ctx.fillText(floater.text, 640, 118);
  ctx.restore();
}

function drawWarningPanel(ctx, warning) {
  drawHudPanel(ctx, 440, 428, 400, 36);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffb3b3";
  ctx.font = "bold 15px Arial";
  ctx.fillText(warning, 640, 451);
}

// Final-approach panel: glide verdict, float state and touchdown speed, with
// the PAPI lights themselves drawn in the world beside the water lane.
function drawApproachPanel(ctx, state) {
  const verdict = glideSlopeVerdict(state.plane, state.lane);
  drawHudPanel(ctx, 920, 330, 344, 92);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 14px Arial";
  ctx.fillText("WATER LANDING — " + verdict, 934, 354);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "bold 12px Arial";
  ctx.fillText("FLOATS " + (state.plane.floatsDown ? "DOWN" : "UP — PRESS G"), 934, 374);
  ctx.fillText("PAPI: 2 WHITE + 2 RED = ON GLIDE", 934, 392);
  ctx.fillText("TOUCHDOWN UNDER 82 kt", 934, 410);
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return m + ":" + String(s).padStart(2, "0");
}
