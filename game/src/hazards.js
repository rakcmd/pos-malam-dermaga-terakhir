// Night hazards: thick fog banks that cut visibility and strain the hull,
// ship masts and harbor cranes to thread between, and night birds on the lane.

"use strict";

// Fog banks, mast/crane obstacles and bird flocks for one route, seeded so
// every run of the entry sees the same sky.
function layoutHazards(route, seed) {
  const rand = makeSeededRandom(seed * 17 + route.index * 6151);
  const fogBanks = [];
  for (let i = 0; i < route.fogCells; i++) {
    const z0 = 500 + rand() * (route.length - 1400);
    fogBanks.push({ z0, z1: z0 + 320 + rand() * 260, density: 0.55 + rand() * 0.4 });
  }
  const obstacles = [];
  const obstacleCount = 3 + route.index;
  for (let i = 0; i < obstacleCount; i++) {
    obstacles.push({
      z: 700 + rand() * (route.length - 1600),
      x: Math.round((rand() * 2 - 1) * 170),
      height: 34 + rand() * 30,
      kind: rand() < 0.5 ? "SHIP MAST" : "HARBOR CRANE",
      hit: false,
    });
  }
  const birds = [];
  for (let i = 0; i < 3 + route.index; i++) {
    birds.push({
      z: 600 + rand() * (route.length - 1200),
      x: Math.round((rand() * 2 - 1) * 150),
      y: 40 + rand() * 60,
      phase: rand() * 6.28,
      hit: false,
    });
  }
  return { fogBanks, obstacles, birds };
}

// Fog damage model: inside a bank the hull takes steady strain and the view
// closes in; the beacon glow at the bank edge is the pilot's only guide.
function fogAt(plane, fogBanks) {
  for (const bank of fogBanks) {
    if (plane.z >= bank.z0 && plane.z <= bank.z1) return bank;
  }
  return null;
}

function stepHazards(plane, hazards, timeSec, dt) {
  const events = [];
  const bank = fogAt(plane, hazards.fogBanks);
  if (bank) {
    plane.hullPct = Math.max(0, plane.hullPct - bank.density * 2.6 * dt);
    events.push({ type: "inFog", density: bank.density });
  }
  for (const obstacle of hazards.obstacles) {
    if (obstacle.hit) continue;
    if (Math.abs(plane.z - obstacle.z) < 14 && Math.abs(plane.x - obstacle.x) < 13 && plane.y < obstacle.height) {
      obstacle.hit = true;
      plane.hullPct = Math.max(0, plane.hullPct - 18);
      events.push({ type: "obstacleHit", kind: obstacle.kind, points: -200 });
    }
  }
  for (const bird of hazards.birds) {
    if (bird.hit) continue;
    const bx = bird.x + Math.sin(timeSec * 0.9 + bird.phase) * 26;
    if (Math.abs(plane.z - bird.z) < 12 && Math.abs(plane.x - bx) < 11 && Math.abs(plane.y - bird.y) < 11) {
      bird.hit = true;
      plane.hullPct = Math.max(0, plane.hullPct - 9);
      events.push({ type: "birdHit", points: -100 });
    }
  }
  return events;
}

// Visibility factor the renderer uses: 1 in clear night air, dropping toward
// 0.25 inside the thickest fog so distant lights fade but beacons still glow.
function visibilityFactor(plane, fogBanks) {
  const bank = fogAt(plane, fogBanks);
  if (!bank) return 1;
  return 1 - bank.density * 0.72;
}
