// The 6-route night mail campaign: each route lists its beacon gates, fog
// cells, crosswind, target time and difficulty for the dense route map, and
// stars are earned from deliveries, hull and time against the target.

"use strict";

const ROUTES = [
  { index: 0, name: "Harbor First Post", length: 5200, gates: 5, fogCells: 1, windKt: 3, targetSec: 95, difficulty: "EASY",
    dockNames: ["North Quay", "Ferry Pier", "Lamp Dock", "Old Customs"], mapX: 150, mapY: 282 },
  { index: 1, name: "Lighthouse Lane", length: 6400, gates: 6, fogCells: 2, windKt: 5, targetSec: 115, difficulty: "EASY",
    dockNames: ["Beacon Steps", "Net Loft", "Tide Gate", "Salt Warehouse"], mapX: 325, mapY: 205 },
  { index: 2, name: "Ferry Crossing", length: 7600, gates: 7, fogCells: 2, windKt: 7, targetSec: 135, difficulty: "MEDIUM",
    dockNames: ["Ferry Slip", "Crane Foot", "Coal Jetty", "Night Market"], mapX: 495, mapY: 288 },
  { index: 3, name: "Fog Bank Run", length: 8800, gates: 7, fogCells: 4, windKt: 8, targetSec: 155, difficulty: "MEDIUM",
    dockNames: ["Fog Bell", "Quiet Mooring", "Gull Rock", "Lantern Row"], mapX: 645, mapY: 198 },
  { index: 4, name: "Crane Alley", length: 10000, gates: 8, fogCells: 4, windKt: 10, targetSec: 175, difficulty: "HARD",
    dockNames: ["Crane Nine", "Ore Barge", "Signal Mast", "Dry Dock"], mapX: 780, mapY: 282 },
  { index: 5, name: "Last Dock", length: 11400, gates: 9, fogCells: 5, windKt: 12, targetSec: 200, difficulty: "HARD",
    dockNames: ["Far Buoy", "Storm Wall", "Final Lantern", "Last Dock"], mapX: 858, mapY: 172 },
];

// Campaign progress kept in memory (and mirrored to localStorage by main):
// stars per route, best score, and which routes are unlocked.
function createCampaignState() {
  return { stars: [0, 0, 0, 0, 0, 0], bestScore: [0, 0, 0, 0, 0, 0], unlocked: 1, totalScore: 0 };
}

function routeStatus(campaign, routeIndex) {
  if (routeIndex >= campaign.unlocked) return "LOCKED";
  return campaign.stars[routeIndex] > 0 ? "FLOWN" : "READY";
}

// Star rating: one for finishing, one for all four mail pouches delivered,
// one for a clean hull under the target time.
function computeRouteStars(result, route) {
  if (!result.landed) return 0;
  let stars = 1;
  if (result.deliveries >= 4) stars += 1;
  if (result.hullPct >= 55 && result.timeSec <= route.targetSec) stars += 1;
  return stars;
}

function scoreBreakdown(result, route) {
  const gatePoints = result.gatePoints;
  const mailPoints = result.deliveries * 500;
  const hullBonus = Math.round(result.hullPct * 4);
  const timeBonus = Math.max(0, Math.round((route.targetSec - result.timeSec) * 6));
  const landingBonus = result.landed ? 400 : 0;
  return { gatePoints, mailPoints, hullBonus, timeBonus, landingBonus,
    total: gatePoints + mailPoints + hullBonus + timeBonus + landingBonus };
}
