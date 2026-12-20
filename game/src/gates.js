// Beacon gates and mail pouch drops: flying through a lighthouse light cone
// builds the beacon combo; pressing Space drops a mail pouch onto a lit dock.

"use strict";

// Lay out the beacon gates and mail docks for one route from its seed. Gates
// alternate across the corridor so the pilot must work the bank, and each
// dock sits a short hop past a gate so a combo can chain into a delivery.
function layoutGatesAndDocks(route, seed) {
  const rand = makeSeededRandom(seed * 31 + route.index * 104729);
  const gates = [];
  const spacing = route.length / (route.gates + 1);
  for (let i = 0; i < route.gates; i++) {
    gates.push({
      z: spacing * (i + 1),
      x: Math.round((rand() * 2 - 1) * 120),
      y: 46 + Math.round(rand() * 62),
      passed: false,
      missed: false,
    });
  }
  const docks = [];
  for (let i = 0; i < 4; i++) {
    const nearGate = gates[Math.min(gates.length - 1, i * 2 + 1)];
    docks.push({
      z: nearGate.z + 260 + rand() * 120,
      x: clampNumber(nearGate.x + (rand() * 2 - 1) * 90, -200, 200),
      delivered: false,
      name: route.dockNames[i],
    });
  }
  return { gates, docks };
}

// Beacon combo scoring: consecutive clean gates multiply the points, a miss
// resets the chain. Returns an event object when the plane crosses a gate.
function checkBeaconGateCrossing(plane, gates, combo) {
  for (const gate of gates) {
    if (gate.passed || gate.missed) continue;
    if (plane.z < gate.z) return null;
    const dx = plane.x - gate.x;
    const dy = plane.y - gate.y;
    const inside = dx * dx + dy * dy <= WORLD.gateRadius * WORLD.gateRadius;
    if (inside) {
      gate.passed = true;
      combo.count += 1;
      combo.multiplier = Math.min(5, 1 + combo.count);
      return { type: "gate", points: 150 * combo.multiplier, combo: combo.count };
    }
    gate.missed = true;
    combo.count = 0;
    combo.multiplier = 1;
    return { type: "gateMissed", points: 0, combo: 0 };
  }
  return null;
}

// Mail pouch drop: the pouch falls with the plane's forward speed and a
// parachute drift; it scores when it lands inside a lit dock's radius.
function dropMailPouch(plane, pouchesInFlight) {
  if (plane.pouches <= 0) return null;
  plane.pouches -= 1;
  const pouch = { x: plane.x, y: plane.y - 4, z: plane.z + 6, vz: plane.speedKt * 0.9, vy: 0 };
  pouchesInFlight.push(pouch);
  return pouch;
}

function stepMailPouches(pouchesInFlight, docks, windKt, dt) {
  const events = [];
  for (let i = pouchesInFlight.length - 1; i >= 0; i--) {
    const pouch = pouchesInFlight[i];
    pouch.vy = Math.min(pouch.vy + 22 * dt, 15); // parachute caps the fall
    pouch.y -= pouch.vy * dt;
    pouch.z += pouch.vz * dt;
    pouch.vz *= 1 - dt * 0.55;
    pouch.x += windKt * 0.22 * dt;
    if (pouch.y <= 2) {
      pouchesInFlight.splice(i, 1);
      const dock = docks.find((d) => !d.delivered &&
        Math.abs(d.z - pouch.z) < WORLD.dockRadius && Math.abs(d.x - pouch.x) < WORLD.dockRadius);
      if (dock) {
        dock.delivered = true;
        events.push({ type: "mailDelivered", dock: dock.name, points: 500 });
      } else {
        events.push({ type: "mailMissed", points: 0 });
      }
    }
  }
  return events;
}

// The next objective the HUD guides toward: nearest unpassed gate, else the
// nearest undelivered dock, else the final water landing lane.
function nextObjective(plane, gates, docks, lane) {
  const gate = gates.find((g) => !g.passed && !g.missed);
  if (gate) return { kind: "BEACON GATE", x: gate.x, y: gate.y, z: gate.z };
  const dock = docks.find((d) => !d.delivered);
  if (dock) return { kind: "MAIL DOCK", x: dock.x, y: 8, z: dock.z };
  return { kind: "WATER LANDING", x: lane.x, y: 4, z: lane.z };
}
