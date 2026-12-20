// Pos Malam: Last Dock — make.fun hand-in program (Node 22, stdlib only).
// Copies game/ and screenshots/ beside this file into the output directory
// (/output in the grader, MAKEFUN_OUTPUT_DIR locally) and writes dossier.json
// with the kit's buildDossier, under the same caps the gate rebuilds with.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const here = fileURLToPath(new URL(".", import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryIntoOutput(): void {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, "game"), join(outDir, "game"), { recursive: true });
  mkdirSync(join(outDir, "screenshots"), { recursive: true });
  if (existsSync(join(here, "screenshots"))) {
    cpSync(join(here, "screenshots"), join(outDir, "screenshots"), { recursive: true });
  }
}

// Fail loudly before copying when the entry tree is incomplete, so a broken
// hand-in never reaches the dossier step with a confusing downstream error.
function validateEntryTree(): void {
  const indexHtml = join(here, "game", "index.html");
  if (!existsSync(indexHtml)) {
    throw new Error("main.ts: game/index.html is missing");
  }
  const shotsDir = join(here, "screenshots");
  const shots = existsSync(shotsDir)
    ? readdirSync(shotsDir).filter((name) => /\.(png|jpe?g)$/i.test(name))
    : [];
  if (shots.length < 3 || shots.length > 4) {
    throw new Error(`main.ts: screenshots/ must hold 3-4 images, found ${shots.length}`);
  }
  for (const name of shots) {
    const bytes = statSync(join(shotsDir, name)).size;
    if (bytes > caps.screenshots.max_bytes) {
      throw new Error(`main.ts: screenshots/${name} is ${bytes} bytes, over the ${caps.screenshots.max_bytes} cap`);
    }
  }
  const gameScripts = readdirSync(join(here, "game", "src")).filter((name) => name.endsWith(".js"));
  if (gameScripts.length < 5) {
    throw new Error(`main.ts: game/src must hold the game modules, found ${gameScripts.length}`);
  }
}

validateEntryTree();
copyEntryIntoOutput();
try {
  writeFileSync(join(outDir, "dossier.json"), buildDossier(outDir, caps));
  console.log("dossier.json written");
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
