// Night coastline world: seeded harbor city, lighthouses with rotating beacon
// cones, a lit ferry, floating mail docks, cranes and a moonlit sea. Every
// placement comes from a fixed seed so the harness double run is identical.

"use strict";

// Small deterministic PRNG (mulberry32): the only randomness source allowed.
function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Route geography constants shared by rendering, staging and balance tests.
const WORLD = {
  focal: 560,            // pseudo-3D focal length in pixels
  horizonY: 196,         // screen row of the horizon line
  seaLevelY: 0,          // world altitude of the water surface
  corridorHalfWidth: 260,
  gateRadius: 38,        // beacon gate radius in world units
  dockRadius: 54,        // mail dock drop radius in world units
};

// Build one route's coastline: city blocks on the left shore, open sea on the
// right, lighthouses marking each beacon gate, docks floating on the water.
function buildCoastline(routeIndex, seed) {
  const rand = makeSeededRandom(seed + routeIndex * 7919);
  const city = [];
  for (let i = 0; i < 54; i++) {
    city.push({
      z: 100 + i * 128 + rand() * 60,
      x: -285 - rand() * 150,
      w: 30 + rand() * 40,
      h: 32 + rand() * 68,
      lit: 0.35 + rand() * 0.55,
      hue: rand(),
    });
  }
  const stars = [];
  for (let i = 0; i < 130; i++) {
    stars.push({ x: rand() * 1280, y: rand() * 170, r: 0.6 + rand() * 1.3, tw: rand() * 6.28 });
  }
  const waveSparkles = [];
  for (let i = 0; i < 90; i++) {
    waveSparkles.push({ z: 60 + rand() * 2400, x: -240 + rand() * 560, ph: rand() * 6.28 });
  }
  return { city, stars, waveSparkles, moonX: 988 + routeIndex * 8, moonY: 58 };
}

// Lighthouse placement: one tower under each beacon gate so the light cone the
// pilot flies through is visibly anchored to a real tower on the shore rocks.
function placeLighthouses(gates) {
  return gates.map((gate, i) => ({
    x: gate.x + (i % 2 === 0 ? -64 : 64),
    z: gate.z + 30,
    topY: 46,
    phase: i * 1.7,
  }));
}

// The night ferry crosses the harbor lane slowly; its lit windows and wake
// give the sea a moving landmark the pilot can judge drift against.
function ferryPositionAt(timeSec, routeLength) {
  const span = routeLength * 0.55;
  const t = ((timeSec * 9) % (span * 2)) / span;
  const ping = t < 1 ? t : 2 - t;
  return { x: -180 + ping * 360, z: 1500 + Math.sin(timeSec * 0.05) * 40, dir: t < 1 ? 1 : -1 };
}
