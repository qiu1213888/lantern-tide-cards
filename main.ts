// Lantern Tide entry program (Node 22, standard library only).
//
// The game lives beside this file in game/ as plain static files that a
// desktop browser plays offline. Running this program copies game/ and
// screenshots/ into the output directory and writes dossier.json there
// with the vendored make.fun library, which is the summary the judge
// reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Serve the game itself locally with `node serve.ts`.

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Preflight the screenshots before copying anything: the entry needs
// 3 or 4 real renders, each at most 256 KiB, and failing here with a
// plain message beats a refused dossier later.
const shotsDir = join(here, 'screenshots');
const shots = existsSync(shotsDir)
  ? readdirSync(shotsDir).filter((name) => /\.(jpe?g|png)$/i.test(name)).sort()
  : [];
if (shots.length < 3 || shots.length > 4) {
  console.error(`Lantern Tide: expected 3 or 4 screenshots, found ${shots.length}`);
  process.exit(1);
}
for (const name of shots) {
  const bytes = statSync(join(shotsDir, name)).size;
  if (bytes > 262144) {
    console.error(`Lantern Tide: screenshot ${name} is ${bytes} bytes, over the 256 KiB cap`);
    process.exit(1);
  }
}

if (!existsSync(join(here, 'game', 'index.html'))) {
  console.error('Lantern Tide: game/index.html is missing');
  process.exit(1);
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

// Caps mirror the scorer's own limits: at most 4 screenshots of 256 KiB,
// a bounded game tree, and a dossier text budget the library enforces.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Lantern Tide: dossier written (${dossier.length} bytes, ${shots.length} screenshots)`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`Lantern Tide: dossier refused: ${err.message}`);
  process.exitCode = 1;
}
