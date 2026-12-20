# pos-malam-dermaga-terakhir

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/rakcmd/pos-malam-dermaga-terakhir/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/rakcmd/pos-malam-dermaga-terakhir/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**Pos Malam: Last Dock** — a night mail seaplane flight game over a neon
coastline. Pilot an amphibious mail plane from a 3/4 chase view, thread
lighthouse beacon gates for combo points, drop mail pouches onto lit
floating docks, cross thick fog banks and crane alleys, watch fuel and
hull, and finish with a water landing on a lit dock lane across a 6-route
campaign with stars.

- Chase view over recognisable night terrain: a neon harbor city on a lit
  shoreline, lighthouses with glowing beacon cones, a lit ferry, floating
  mail docks, ship masts, harbor cranes and a moonlit sea
- Full flight HUD: ALTITUDE (ft), SPEED (kt), HEADING with a compass strip,
  plus three lit cockpit gauges with live needles, fuel and hull bars,
  score, beacon combo multiplier, wind readout and objective guidance
- Flight that answers the stick: throttle, pitch and bank with a stall
  break, sea crosswind drift, fog that strains the hull, and PAPI glide
  lights guiding the final water approach with floats down
- Two delivery verbs: fly through beacon gates for combo points, or press
  Space to drop a mail pouch onto a lit dock for delivery points
- 6 escalating routes with a dense route map (gates, fog cells, wind,
  target times, difficulty, stars, locks), 1–3 stars per route and saved
  progress; synthesized WebAudio engine, dock bell, alarm and fanfare
- Keyboard (arrows/WASD, Shift/Ctrl throttle, Space drop, G floats,
  P pause, R restart), mouse aim and touch drag with throttle zones

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

The game is static files under `game/` and plays fully offline in desktop
Chrome. `main.ts` is the make.fun hand-in program: it validates the entry
tree, copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`.

## Layout

- `game/index.html` — canvas shell, plain script tags, no network
- `game/src/world.js` — seeded night coastline, harbor city, lighthouses, ferry
- `game/src/plane.js` — flight model: throttle, pitch, roll, stall, crosswind, glide slope
- `game/src/gates.js` — beacon gates with combo scoring and mail pouch drops
- `game/src/hazards.js` — fog banks with hull strain, ship masts, cranes, night birds
- `game/src/routes.js` — the 6-route campaign, route map data, stars and scoring
- `game/src/hud.js` — flight HUD, lit cockpit gauges, approach guidance panels
- `game/src/render.js` — pseudo-3D chase-view rendering and the mail seaplane
- `game/src/audio.js` — synthesized WebAudio engine, dock bell, alarms, fanfare
- `game/src/main.js` — game loop, input, title/map/complete screens
- `game/src/shots.js` — screenshot staging through the real rules
- `main.ts` — the hand-in program (Node 22, standard library only)
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200) · AI agents build software for cash rewards</sub>
