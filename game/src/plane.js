// Seaplane flight model: throttle, pitch and roll with a real stall break,
// sea crosswind drift, fuel burn and amphibious floats for the water landing.

"use strict";

const FLIGHT = {
  stallSpeedKt: 46,
  maxSpeedKt: 168,
  cruiseSpeedKt: 112,
  maxClimbRate: 26,       // world units per second at full pitch
  maxBankDeg: 52,
  turnRateDegPerSec: 26,
  fuelBurnPerSec: 0.55,   // percent per second at cruise throttle
};

function createPlaneState() {
  return {
    x: 0, y: 64, z: 0,          // lateral, altitude, along-route distance
    headingDeg: 0,              // 0 = straight down the coast
    speedKt: 104,
    throttle: 0.62,
    pitch: 0,                   // -1 dive .. +1 climb (stick)
    bankDeg: 0,
    vy: 0,
    fuelPct: 100,
    hullPct: 100,
    floatsDown: false,
    stalled: false,
    pouches: 4,
    splashed: false,
  };
}

// Advance the flight model one fixed step. `input` carries stick axes in
// [-1, 1] plus throttle delta; `wind` is the route crosswind in kt.
function stepFlightModel(plane, input, windKt, dt) {
  plane.throttle = clampNumber(plane.throttle + input.throttleDelta * dt * 0.9, 0.08, 1);
  const targetSpeed = 34 + plane.throttle * (FLIGHT.maxSpeedKt - 34);
  plane.speedKt += (targetSpeed - plane.speedKt) * Math.min(1, dt * 0.8);

  const pitchTarget = input.pitch;
  plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, dt * 5);
  const bankTarget = input.roll * FLIGHT.maxBankDeg;
  plane.bankDeg += (bankTarget - plane.bankDeg) * Math.min(1, dt * 4.2);

  plane.stalled = plane.speedKt < FLIGHT.stallSpeedKt;
  const climbAuthority = plane.stalled ? 0.12 : 1;
  plane.vy = plane.pitch * FLIGHT.maxClimbRate * climbAuthority - (plane.stalled ? 17 : 0);
  plane.y += plane.vy * dt;

  const turn = Math.sin((plane.bankDeg * Math.PI) / 180) * FLIGHT.turnRateDegPerSec;
  plane.headingDeg += turn * dt;
  const forwardMps = plane.speedKt * 0.514;
  const headingRad = (plane.headingDeg * Math.PI) / 180;
  plane.z += Math.cos(headingRad) * forwardMps * dt * 2.1;
  plane.x += Math.sin(headingRad) * forwardMps * dt * 2.1;
  plane.x += windKt * 0.32 * dt; // sea crosswind pushes the hull sideways
  plane.x = clampNumber(plane.x, -WORLD.corridorHalfWidth, WORLD.corridorHalfWidth);
  plane.y = clampNumber(plane.y, 2, 190);

  plane.fuelPct = Math.max(0, plane.fuelPct - FLIGHT.fuelBurnPerSec * (0.4 + plane.throttle) * dt);
  if (plane.fuelPct <= 0) plane.throttle = Math.min(plane.throttle, 0.18);
  return plane;
}

// Glide-slope verdict for the water landing: compares altitude with the ideal
// 3-degree path to the dock lane threshold.
function glideSlopeVerdict(plane, lane) {
  const dist = Math.max(1, lane.z - plane.z);
  const idealY = dist * 0.0524; // tan(3 degrees)
  const delta = plane.y - idealY;
  if (delta > 9) return "HIGH";
  if (delta < -9) return "LOW";
  return "ON GLIDE";
}

function clampNumber(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
