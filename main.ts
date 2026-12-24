// BotArena entry program (Node 22, standard library only).
// Hands the app in: copies game/ (static files, game/index.html at its root, no build step,
// no network request) and screenshots/ (4 real captures, first by name is the cover) to
// /output, then writes /output/dossier.json with the vendored make.fun game library.
// Locally:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:  node serve.ts   then open http://localhost:8080
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The gate's caps: dossier text 160 KiB; at most 4 screenshots of 256 KiB each;
// game/ at most 993 entries and 48 MiB, paths at most 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('BotArena: game/, screenshots/ and dossier.json written to ' + out);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('BotArena: dossier refused: ' + err.message);
  process.exitCode = 1;
}
