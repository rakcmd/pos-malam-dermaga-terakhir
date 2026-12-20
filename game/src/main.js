// Game loop, input and screens: title with how-to-fly, the dense 6-route
// campaign map, pause, route-complete and game-over. Keyboard, mouse aim and
// touch drag all fly the same seaplane through the same rules.

"use strict";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const ROUTE_SEED = 20261220;

const game = {
  screen: "title", // title | map | flying | paused | complete | gameover
  campaign: createCampaignState(),
  selectedRoute: 0,
  state: null,
  keys: {},
  mouseAim: null,
  touch: null,
  lastMs: 0,
  frame: 0,
};

function loadCampaign() {
  try {
    const raw = localStorage.getItem("pos-malam-campaign");
    if (raw) game.campaign = JSON.parse(raw);
  } catch (err) { /* storage unavailable: keep the fresh campaign */ }
}

function saveCampaign() {
  try { localStorage.setItem("pos-malam-campaign", JSON.stringify(game.campaign)); } catch (err) { /* ignore */ }
}

// Start one route: fresh plane, seeded gates/docks/hazards, landing lane at
// the far end, score and combo reset.
function startRoute(routeIndex) {
  const route = ROUTES[routeIndex];
  const layout = layoutGatesAndDocks(route, ROUTE_SEED);
  const hazards = layoutHazards(route, ROUTE_SEED);
  const coast = buildCoastline(routeIndex, ROUTE_SEED);
  game.state = {
    route, routeIndex, coast,
    plane: createPlaneState(),
    gates: layout.gates, docks: layout.docks, hazards,
    lighthouses: placeLighthouses(layout.gates),
    lane: { x: 0, z: route.length },
    pouchesInFlight: [],
    combo: { count: 0, multiplier: 1 },
    score: 0, gatePoints: 0, deliveries: 0,
    timeSec: 0, windKt: route.windKt,
    camX: 0, camShear: 0, visibility: 1, inFog: false,
    floater: null, warning: null, approach: false,
    objective: null, finished: false,
  };
  game.state.objective = nextObjective(game.state.plane, game.state.gates, game.state.docks, game.state.lane);
  game.screen = "flying";
  NightAudio.init();
}

function readInput() {
  const k = game.keys;
  const input = { pitch: 0, roll: 0, throttleDelta: 0 };
  if (k.ArrowUp || k.KeyW) input.pitch += 1;
  if (k.ArrowDown || k.KeyS) input.pitch -= 1;
  if (k.ArrowLeft || k.KeyA) input.roll -= 1;
  if (k.ArrowRight || k.KeyD) input.roll += 1;
  if (k.ShiftLeft || k.ShiftRight || k.Equal) input.throttleDelta += 1;
  if (k.ControlLeft || k.ControlRight || k.Minus) input.throttleDelta -= 1;
  if (game.mouseAim) {
    input.roll += clampNumber((game.mouseAim.x - 640) / 320, -1, 1);
    input.pitch += clampNumber((300 - game.mouseAim.y) / 220, -1, 1);
  }
  if (game.touch) {
    input.roll += clampNumber((game.touch.x - game.touch.startX) / 140, -1, 1);
    input.pitch += clampNumber((game.touch.startY - game.touch.y) / 120, -1, 1);
    if (game.touch.throttleUp) input.throttleDelta += 1;
    if (game.touch.throttleDown) input.throttleDelta -= 1;
  }
  input.pitch = clampNumber(input.pitch, -1, 1);
  input.roll = clampNumber(input.roll, -1, 1);
  return input;
}

function showFloater(text, color) {
  game.state.floater = { text, color: color || "#ffd678", ttl: 1.6 };
}

// One fixed simulation step of the real rules; screenshot staging and the
// balance autopilot drive this same function.
function stepGame(dt) {
  const state = game.state;
  if (!state || state.finished) return;
  state.timeSec += dt;
  const input = readInput();
  stepFlightModel(state.plane, input, state.windKt, dt);
  state.camX += (state.plane.x - state.camX) * Math.min(1, dt * 3.2);
  state.camShear = -state.plane.bankDeg * 1.1;

  const gateEvent = checkBeaconGateCrossing(state.plane, state.gates, state.combo);
  if (gateEvent && gateEvent.type === "gate") {
    state.score += gateEvent.points;
    state.gatePoints += gateEvent.points;
    showFloater("BEACON GATE +" + gateEvent.points + "  COMBO x" + state.combo.multiplier, "#7df0c8");
    NightAudio.beaconChime(state.combo.count);
  } else if (gateEvent && gateEvent.type === "gateMissed") {
    showFloater("GATE MISSED — COMBO LOST", "#ffb3b3");
  }

  for (const ev of stepMailPouches(state.pouchesInFlight, state.docks, state.windKt, dt)) {
    if (ev.type === "mailDelivered") {
      state.deliveries += 1;
      state.score += ev.points;
      showFloater("MAIL DELIVERED +" + ev.points, "#ffd678");
      NightAudio.dockBell();
    } else {
      showFloater("POUCH IN THE SEA", "#ffb3b3");
    }
  }

  state.warning = null;
  for (const ev of stepHazards(state.plane, state.hazards, state.timeSec, dt)) {
    if (ev.type === "inFog") state.warning = "THICK FOG — HULL STRAIN, FOLLOW THE BEACON GLOW";
    if (ev.type === "obstacleHit") { state.score += ev.points; showFloater(ev.kind + " STRIKE " + ev.points, "#ff8f8f"); NightAudio.alarm(); }
    if (ev.type === "birdHit") { state.score += ev.points; showFloater("NIGHT BIRD STRIKE " + ev.points, "#ff8f8f"); }
  }
  if (state.plane.stalled) state.warning = "STALL — LOWER THE NOSE, ADD THROTTLE";
  else if (state.plane.fuelPct < 22 && !state.warning) state.warning = "LOW FUEL — LAND AT THE FINAL DOCK";

  state.objective = nextObjective(state.plane, state.gates, state.docks, state.lane);
  state.approach = state.plane.z > state.lane.z - 900;
  if (state.approach && !state.plane.floatsDown) state.warning = "FINAL APPROACH — LOWER FLOATS (G)";
  // Drop-window hint: an undelivered dock inside pouch-lead range ahead gets
  // a clear prompt so deliveries are a timed decision, not a guess.
  if (!state.warning && state.plane.pouches > 0) {
    const dockAhead = state.docks.find((d) => !d.delivered && d.z - state.plane.z > 60 && d.z - state.plane.z < 215);
    if (dockAhead) state.warning = "MAIL DOCK AHEAD — DROP THE POUCH (SPACE)";
  }

  if (state.floater) {
    state.floater.ttl -= dt;
    if (state.floater.ttl <= 0) state.floater = null;
  }

  // Water touchdown verdict: floats down, gentle speed, inside the lane.
  const plane = state.plane;
  if (plane.z >= state.lane.z - 30 && plane.y <= 3.2) {
    const inLane = Math.abs(plane.x - state.lane.x) < 34;
    const gentle = plane.speedKt < 82 && plane.vy > -9;
    if (plane.floatsDown && inLane && gentle) {
      plane.splashed = true;
      NightAudio.splash();
      finishRoute(true);
    } else {
      finishRoute(false, !plane.floatsDown ? "FLOATS WERE UP" : !inLane ? "OUTSIDE THE LIGHT LANE" : "TOO FAST OR TOO STEEP");
    }
  }
  if (plane.z > state.lane.z + 320) finishRoute(false, "FLEW PAST THE LAST DOCK");
  if (plane.hullPct <= 0) finishRoute(false, "HULL GAVE OUT");
  if (plane.y <= 2.2 && plane.z < state.lane.z - 120) finishRoute(false, "DITCHED IN OPEN WATER");
  NightAudio.setEngine(plane.throttle, plane.speedKt);
}

function finishRoute(landed, reason) {
  const state = game.state;
  state.finished = true;
  state.result = {
    landed, reason: reason || "",
    deliveries: state.deliveries,
    gatePoints: state.gatePoints,
    hullPct: Math.round(state.plane.hullPct),
    timeSec: Math.round(state.timeSec),
  };
  state.breakdown = scoreBreakdown(state.result, state.route);
  state.stars = computeRouteStars(state.result, state.route);
  if (landed) {
    const i = state.routeIndex;
    game.campaign.stars[i] = Math.max(game.campaign.stars[i], state.stars);
    game.campaign.bestScore[i] = Math.max(game.campaign.bestScore[i], state.breakdown.total);
    game.campaign.totalScore += state.breakdown.total;
    game.campaign.unlocked = Math.max(game.campaign.unlocked, Math.min(6, i + 2));
    saveCampaign();
    NightAudio.fanfare();
    game.screen = "complete";
  } else {
    game.screen = "gameover";
  }
}

function dropPouchAction() {
  if (game.screen !== "flying") return;
  if (dropMailPouch(game.state.plane, game.state.pouchesInFlight)) NightAudio.pouchDrop();
  else showFloater("NO POUCHES LEFT", "#ffb3b3");
}

// ---------- Screens ----------

function drawTitleScreen() {
  const demo = buildDemoState(0);
  renderFlightFrame(ctx, demo);
  ctx.fillStyle = "rgba(5,8,26,0.55)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHudPanel(ctx, 290, 66, 700, 348);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 44px Arial";
  ctx.fillText("POS MALAM", 640, 128);
  ctx.fillStyle = "#aef3ff";
  ctx.font = "bold 20px Arial";
  ctx.fillText("LAST DOCK — NIGHT MAIL SEAPLANE", 640, 158);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "15px Arial";
  ctx.fillText("Fly the night mail along a neon coastline: thread lighthouse beacon gates,", 640, 192);
  ctx.fillText("drop 4 mail pouches on lit docks, cross thick fog and crane alleys,", 640, 214);
  ctx.fillText("then land on the water at the final dock. Six routes, three stars each.", 640, 236);
  ctx.font = "bold 14px Arial";
  ctx.fillStyle = "#7df0c8";
  ctx.fillText("HOW TO FLY", 640, 268);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "13px Arial";
  ctx.fillText("Arrows / WASD — pitch and bank      Shift / Ctrl — throttle", 640, 290);
  ctx.fillText("Space or Click — drop mail pouch      G — lower floats      P — pause", 640, 310);
  ctx.fillText("Mouse aim and touch drag also steer. Watch ALTITUDE, SPEED, HEADING.", 640, 330);
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 18px Arial";
  ctx.fillText("PRESS ENTER OR CLICK TO OPEN THE ROUTE MAP", 640, 378);
}

// Dense campaign map: every route shows gates, fog cells, wind, target time,
// difficulty, stars earned and status; a detail panel covers the selection.
function drawRouteMapScreen() {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#0c1233");
  grad.addColorStop(1, "#16225c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Coastline curve with harbor lights
  ctx.strokeStyle = "rgba(120,200,255,0.35)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(40, 400);
  ctx.bezierCurveTo(300, 300, 520, 380, 760, 250);
  ctx.bezierCurveTo(920, 170, 1080, 200, 1240, 110);
  ctx.stroke();
  ctx.fillStyle = "#ffd678";
  const rand = makeSeededRandom(99);
  for (let i = 0; i < 60; i++) {
    ctx.globalAlpha = 0.4 + rand() * 0.6;
    ctx.fillRect(40 + rand() * 900, 90 + rand() * 320, 2.5, 2.5);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 26px Arial";
  ctx.fillText("NIGHT MAIL ROUTE MAP", 36, 44);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "bold 13px Arial";
  ctx.fillText("CAMPAIGN SCORE " + game.campaign.totalScore + "    STARS " + game.campaign.stars.reduce((a, b) => a + b, 0) + " / 18", 36, 66);

  // Route lines colored by status
  for (let i = 0; i < ROUTES.length - 1; i++) {
    const a = ROUTES[i], b = ROUTES[i + 1];
    const status = routeStatus(game.campaign, i + 1);
    ctx.strokeStyle = status === "LOCKED" ? "rgba(150,160,200,0.4)" : "#37e0ff";
    ctx.lineWidth = 3;
    ctx.setLineDash(status === "LOCKED" ? [7, 7] : []);
    ctx.beginPath(); ctx.moveTo(a.mapX, a.mapY); ctx.lineTo(b.mapX, b.mapY); ctx.stroke();
  }
  ctx.setLineDash([]);

  for (let i = 0; i < ROUTES.length; i++) {
    const route = ROUTES[i];
    const status = routeStatus(game.campaign, i);
    const selected = i === game.selectedRoute;
    ctx.beginPath();
    ctx.arc(route.mapX, route.mapY, selected ? 17 : 13, 0, Math.PI * 2);
    ctx.fillStyle = status === "LOCKED" ? "#39406e" : status === "FLOWN" ? "#7df0c8" : "#ffd678";
    ctx.fill();
    ctx.strokeStyle = selected ? "#ffffff" : "#7fd4ff";
    ctx.lineWidth = selected ? 3 : 1.5;
    ctx.stroke();
    ctx.fillStyle = "#0b1030";
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), route.mapX, route.mapY + 4);
    if (selected) drawPlaneMarker(route.mapX, route.mapY - 30);
    // Per-route stats block under each node
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px Arial";
    ctx.fillText(route.name, route.mapX, route.mapY + 34);
    ctx.fillStyle = "#cfe9ff";
    ctx.font = "11px Arial";
    ctx.fillText("GATES " + route.gates + " · FOG " + route.fogCells + " · WIND " + route.windKt + " kt", route.mapX, route.mapY + 49);
    ctx.fillText("TARGET " + formatTime(route.targetSec) + " · " + route.difficulty, route.mapX, route.mapY + 63);
    ctx.fillStyle = "#ffd678";
    ctx.font = "bold 13px Arial";
    ctx.fillText(starText(game.campaign.stars[i]), route.mapX, route.mapY + 79);
    ctx.fillStyle = status === "LOCKED" ? "#ffb3b3" : "#7df0c8";
    ctx.font = "bold 11px Arial";
    ctx.fillText(status, route.mapX, route.mapY + 93);
  }

  // Legend with status-colored dots
  drawHudPanel(ctx, 36, 404, 452, 62);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 12px Arial";
  ctx.fillText("LEGEND", 50, 424);
  const legendItems = [["#ffd678", "READY"], ["#7df0c8", "FLOWN"], ["#39406e", "LOCKED (finish the route before)"]];
  let lx = 118;
  ctx.font = "11px Arial";
  for (const [color, label] of legendItems) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(lx, 420, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#eaf6ff";
    ctx.fillText(label, lx + 9, 424);
    lx += 16 + ctx.measureText(label).width + 18;
  }
  ctx.fillText("Stars: finish · all 4 pouches · clean hull under target time", 50, 446);

  // Selected route detail panel
  const sel = ROUTES[game.selectedRoute];
  drawHudPanel(ctx, 960, 84, 288, 330);
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 16px Arial";
  ctx.fillText("ROUTE " + (game.selectedRoute + 1) + " — " + sel.name.toUpperCase(), 976, 112);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "13px Arial";
  const lines = [
    "Beacon gates: " + sel.gates,
    "Fog cells: " + sel.fogCells,
    "Crosswind: " + sel.windKt + " kt",
    "Target time: " + formatTime(sel.targetSec),
    "Difficulty: " + sel.difficulty,
    "Stars earned: " + game.campaign.stars[game.selectedRoute] + " / 3",
    "Best score: " + game.campaign.bestScore[game.selectedRoute],
    "Status: " + routeStatus(game.campaign, game.selectedRoute),
    "",
    "Mail docks:",
    "· " + sel.dockNames[0],
    "· " + sel.dockNames[1],
    "· " + sel.dockNames[2],
    "· " + sel.dockNames[3],
  ];
  lines.forEach((line, i) => ctx.fillText(line, 976, 140 + i * 18));
  ctx.fillStyle = "#7df0c8";
  ctx.font = "bold 13px Arial";
  ctx.fillText("← → SELECT · ENTER FLY", 976, 396);
}

function starText(stars) {
  return "★".repeat(stars) + "☆".repeat(3 - stars) + " " + stars + "/3";
}

function drawPlaneMarker(x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#2a5fb4";
  ctx.lineWidth = 1.4;
  // Top-view seaplane: nose up, straight wing, twin floats, tailplane
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.quadraticCurveTo(4, -6, 4, 2);
  ctx.lineTo(4, 9); ctx.lineTo(-4, 9); ctx.lineTo(-4, 2);
  ctx.quadraticCurveTo(-4, -6, 0, -13);
  ctx.fill(); ctx.stroke();
  ctx.fillRect(-17, -2, 34, 5);
  ctx.strokeRect(-17, -2, 34, 5);
  ctx.fillRect(-9, 9, 18, 4);
  ctx.fillStyle = "#ffd678";
  ctx.fillRect(-11, -4, 4, 14);
  ctx.fillRect(7, -4, 4, 14);
  ctx.restore();
}

function drawCompleteScreen() {
  renderFlightFrame(ctx, game.state);
  const b = game.state.breakdown;
  drawHudPanel(ctx, 880, 120, 364, 270);
  ctx.textAlign = "left";
  ctx.fillStyle = "#7df0c8";
  ctx.font = "bold 22px Arial";
  ctx.fillText("MAIL DELIVERED — SPLASHDOWN!", 896, 152);
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 20px Arial";
  ctx.fillText(starText(game.state.stars), 896, 182);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "13px Arial";
  ctx.fillText("Beacon gates: " + b.gatePoints, 896, 210);
  ctx.fillText("Mail pouches: " + game.state.result.deliveries + "/4 · " + b.mailPoints, 896, 230);
  ctx.fillText("Hull bonus: " + b.hullBonus, 896, 250);
  ctx.fillText("Time bonus: " + b.timeBonus, 896, 270);
  ctx.fillText("Water landing: " + b.landingBonus, 896, 290);
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 17px Arial";
  ctx.fillText("ROUTE SCORE " + b.total, 896, 320);
  ctx.fillStyle = "#7df0c8";
  ctx.font = "bold 13px Arial";
  ctx.fillText("ENTER — ROUTE MAP · R — FLY AGAIN", 896, 352);
}

function drawGameOverScreen() {
  renderFlightFrame(ctx, game.state);
  ctx.fillStyle = "rgba(20,4,10,0.45)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawHudPanel(ctx, 390, 140, 500, 200);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ff8f8f";
  ctx.font = "bold 26px Arial";
  ctx.fillText("SORTIE LOST", 640, 186);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "bold 15px Arial";
  ctx.fillText(game.state.result.reason, 640, 216);
  ctx.font = "13px Arial";
  ctx.fillText("Pouches delivered: " + game.state.result.deliveries + "/4 · Score " + game.state.breakdown.total, 640, 244);
  ctx.fillStyle = "#ffd678";
  ctx.font = "bold 14px Arial";
  ctx.fillText("R — TRY AGAIN · ENTER — ROUTE MAP", 640, 292);
}

function drawPauseOverlay() {
  renderFlightFrame(ctx, game.state);
  ctx.fillStyle = "rgba(5,8,26,0.5)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 30px Arial";
  ctx.fillText("PAUSED", 640, 230);
  ctx.font = "bold 14px Arial";
  ctx.fillStyle = "#aef3ff";
  ctx.fillText("P — RESUME · R — RESTART ROUTE · M — ROUTE MAP", 640, 262);
}

// A calm demo state behind the title screen, built from the real rules.
function buildDemoState(routeIndex) {
  const route = ROUTES[routeIndex];
  const layout = layoutGatesAndDocks(route, ROUTE_SEED);
  const plane = createPlaneState();
  plane.z = layout.gates[0].z - 460;
  plane.x = layout.gates[0].x - 30;
  plane.y = layout.gates[0].y - 8;
  plane.bankDeg = 18;
  plane.pitch = 0.3;
  plane.speedKt = 116;
  const state = {
    route, routeIndex, coast: buildCoastline(routeIndex, ROUTE_SEED), plane,
    gates: layout.gates, docks: layout.docks, hazards: layoutHazards(route, ROUTE_SEED),
    lighthouses: placeLighthouses(layout.gates), lane: { x: 0, z: route.length },
    pouchesInFlight: [], combo: { count: 1, multiplier: 2 }, score: 500, gatePoints: 300,
    deliveries: 1, timeSec: 24, windKt: route.windKt, camX: plane.x, camShear: -plane.bankDeg * 1.1,
    visibility: 1, inFog: false, floater: null, warning: null, approach: false, finished: false,
  };
  state.objective = nextObjective(plane, state.gates, state.docks, state.lane);
  return state;
}

// ---------- Input wiring ----------

window.addEventListener("keydown", (event) => {
  game.keys[event.code] = true;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.code === "Space") dropPouchAction();
  if (event.code === "KeyG" && game.state) game.state.plane.floatsDown = !game.state.plane.floatsDown;
  if (event.code === "KeyP") {
    if (game.screen === "flying") game.screen = "paused";
    else if (game.screen === "paused") game.screen = "flying";
  }
  if (event.code === "KeyR" && game.state) startRoute(game.state.routeIndex);
  if (event.code === "KeyM" && (game.screen === "paused" || game.screen === "complete" || game.screen === "gameover")) game.screen = "map";
  if (game.screen === "title" && event.code === "Enter") game.screen = "map";
  if (game.screen === "map") {
    if (event.code === "ArrowRight") game.selectedRoute = Math.min(5, game.selectedRoute + 1);
    if (event.code === "ArrowLeft") game.selectedRoute = Math.max(0, game.selectedRoute - 1);
    if (event.code === "Enter" && routeStatus(game.campaign, game.selectedRoute) !== "LOCKED") startRoute(game.selectedRoute);
  }
  if ((game.screen === "complete" || game.screen === "gameover") && event.code === "Enter") game.screen = "map";
});
window.addEventListener("keyup", (event) => { game.keys[event.code] = false; });

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return { x: ((event.clientX - rect.left) / rect.width) * VIEW_W, y: ((event.clientY - rect.top) / rect.height) * VIEW_H };
}
canvas.addEventListener("mousemove", (event) => { game.mouseAim = canvasPoint(event); });
canvas.addEventListener("mousedown", (event) => {
  NightAudio.init();
  if (game.screen === "title") { game.screen = "map"; return; }
  if (game.screen === "map") {
    const p = canvasPoint(event);
    for (let i = 0; i < ROUTES.length; i++) {
      if (Math.hypot(p.x - ROUTES[i].mapX, p.y - ROUTES[i].mapY) < 34) {
        game.selectedRoute = i;
        if (routeStatus(game.campaign, i) !== "LOCKED") startRoute(i);
      }
    }
    return;
  }
  dropPouchAction();
});
canvas.addEventListener("touchstart", (event) => {
  const p = canvasPoint(event.touches[0]);
  game.touch = { x: p.x, y: p.y, startX: p.x, startY: p.y, throttleUp: p.x > 1150 && p.y < 240, throttleDown: p.x > 1150 && p.y >= 240 };
  if (game.screen === "title") game.screen = "map";
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchmove", (event) => {
  if (!game.touch) return;
  const p = canvasPoint(event.touches[0]);
  game.touch.x = p.x; game.touch.y = p.y;
  event.preventDefault();
}, { passive: false });
canvas.addEventListener("touchend", () => { game.touch = null; });

function frameLoop(nowMs) {
  const dt = Math.min(0.05, (nowMs - game.lastMs) / 1000 || 0.016);
  game.lastMs = nowMs;
  game.frame += 1;
  if (game.screen === "flying") {
    stepGame(dt);
    renderFlightFrame(ctx, game.state);
  } else if (game.screen === "title") drawTitleScreen();
  else if (game.screen === "map") drawRouteMapScreen();
  else if (game.screen === "paused") drawPauseOverlay();
  else if (game.screen === "complete") drawCompleteScreen();
  else if (game.screen === "gameover") drawGameOverScreen();
  requestAnimationFrame(frameLoop);
}

loadCampaign();
requestAnimationFrame(frameLoop);
