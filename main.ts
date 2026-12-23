// Sunberry Grand Prix, entered for make.fun's kart racer bounty.
// The game is the static site under game/ (plain ES modules on a canvas,
// no network, no build step). This program hands it in: it copies game/
// and screenshots/ to the output directory and writes dossier.json, the
// summary the judge reads, using the vendored make.fun library.
//
// Play it locally:  node serve.ts   then open http://localhost:8080
// Hand it in:       mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Screenshots are staged renders of the game itself (?shot=grid etc.).

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the scorer enforces: keep the dossier text and screenshots inside
// them here so a local run fails loudly instead of the grader silently.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Sunberry Grand Prix dossier written (${dossier.length} bytes) to ${join(out, 'dossier.json')}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
