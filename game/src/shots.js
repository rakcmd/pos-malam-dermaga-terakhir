// Screenshot staging: each shot drives the real game rules to a computed
// pose (projection math with focal 560, not guesswork), pins the pose, and
// renders one real frame. Hero: beacon gate 460 m ahead reads ~92 px wide,
// whole in the upper-center, plane large and banked in the lower third.

"use strict";

function pinPose(state, pose) {
  Object.assign(state.plane, pose);
  state.camX = pose.x;
  state.camShear = -pose.bankDeg * 1.1;
  state.objective = nextObjective(state.plane, state.gates, state.docks, state.lane);
  state.visibility = visibilityFactor(state.plane, state.hazards.fogBanks);
  state.inFog = fogAt(state.plane, state.hazards.fogBanks) !== null;
}

function runRuleSteps(steps) {
  for (let i = 0; i < steps; i++) stepGame(1 / 60);
}

function stageHeroShot() {
  startRoute(0);
  const state = game.state;
  const gate = state.gates[0];
  // Gate 460 m ahead: screen radius 38*560/460 = 46 px, top at y=138,
  // clear of the floater at y=118 and of the plane's nose near y=300.
  // Plane sits 38 right of the gate line, banked left and climbing toward
  // it: gate 0 lands at (594,184), gate 1 at (661,174) — outside the main
  // triangle, adding depth without entering it.
  pinPose(state, {
    x: gate.x + 38, y: gate.y - 24, z: gate.z - 460,
    headingDeg: -4, speedKt: 118, throttle: 0.68, pitch: 0.34, bankDeg: -20,
    fuelPct: 86, hullPct: 100, pouches: 3, floatsDown: false, stalled: false,
  });
  state.score = 1150;
  state.gatePoints = 650;
  state.deliveries = 1;
  state.docks[0].delivered = true;
  state.combo = { count: 2, multiplier: 3 };
  state.timeSec = 38;
  state.floater = { text: "MAIL DELIVERED +500", color: "#ffd678", ttl: 1.6 };
  state.warning = null;
  state.approach = false;
  runRuleSteps(6);
  pinPose(state, {
    x: gate.x + 38, y: gate.y - 24, z: gate.z - 460,
    headingDeg: -4, speedKt: 118, throttle: 0.68, pitch: 0.34, bankDeg: -20,
    fuelPct: 86, hullPct: 100, pouches: 3, floatsDown: false, stalled: false,
  });
  state.floater = { text: "MAIL DELIVERED +500", color: "#ffd678", ttl: 1.6 };
  state.timeSec = 38;
  renderFlightFrame(ctx, state);
}

function stageFogShot() {
  startRoute(3);
  const state = game.state;
  // Find a fog bank with a beacon gate just past its far edge, then sit
  // inside the bank 470 m short of that gate so its glow pierces the fog.
  let bank = state.hazards.fogBanks[0];
  let gate = state.gates.find((g) => g.z > bank.z1 + 60) || state.gates[2];
  for (const candidate of state.hazards.fogBanks) {
    const g = state.gates.find((gg) => gg.z > candidate.z1 + 40 && gg.z < candidate.z1 + 620);
    if (g) { bank = candidate; gate = g; break; }
  }
  for (const g of state.gates) {
    if (g.z < gate.z) { g.passed = true; }
  }
  pinPose(state, {
    x: gate.x - 52, y: gate.y - 16, z: Math.max(bank.z0 + 60, gate.z - 470),
    headingDeg: 3, speedKt: 96, throttle: 0.55, pitch: 0.12, bankDeg: 16,
    fuelPct: 64, hullPct: 57, pouches: 2, floatsDown: false, stalled: false,
  });
  state.score = 2250;
  state.gatePoints = 1250;
  state.deliveries = 2;
  state.docks[0].delivered = true;
  state.docks[1].delivered = true;
  state.combo = { count: 3, multiplier: 4 };
  state.timeSec = 74;
  state.floater = null;
  state.warning = "THICK FOG — HULL STRAIN, FOLLOW THE BEACON GLOW";
  state.approach = false;
  renderFlightFrame(ctx, state);
}

function stageRoutesShot() {
  game.campaign = {
    stars: [3, 2, 1, 0, 0, 0],
    bestScore: [4120, 3680, 2950, 0, 0, 0],
    unlocked: 4,
    totalScore: 10750,
  };
  game.selectedRoute = 2;
  drawRouteMapScreen();
}

function stageLandingShot() {
  startRoute(0);
  const state = game.state;
  for (const g of state.gates) g.passed = true;
  for (const d of state.docks) d.delivered = true;
  // Short final: 230 m out at glide height 13. The light trapezoid reads
  // ~165 px wide and ~34 px tall, PAPI beside the threshold, floats down.
  pinPose(state, {
    x: state.lane.x - 4, y: 13, z: state.lane.z - 230,
    headingDeg: 1, speedKt: 74, throttle: 0.34, pitch: -0.08, bankDeg: 2,
    fuelPct: 41, hullPct: 82, pouches: 0, floatsDown: true, stalled: false,
  });
  state.score = 3346;
  state.gatePoints = 1346;
  state.deliveries = 4;
  state.combo = { count: 4, multiplier: 5 };
  state.timeSec = 88;
  state.floater = null;
  state.warning = null;
  state.approach = true;
  renderFlightFrame(ctx, state);
}

(function runScreenshotStaging() {
  const params = new URLSearchParams(location.search);
  const shot = params.get("shot");
  if (!shot) return;
  if (shot === "hero") stageHeroShot();
  else if (shot === "fog") stageFogShot();
  else if (shot === "routes") stageRoutesShot();
  else if (shot === "landing") stageLandingShot();
  game.screen = "shot"; // freeze the live loop after staging (startRoute sets "flying")
  window.__shotReady = true;
})();
