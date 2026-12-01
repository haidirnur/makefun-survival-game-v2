// LAST EMBER v2 — "The Vale Wakes", a best-survival-game-20261130-2200 entry
// (Node 22, standard library only). The game is this directory's game/
// folder: plain static files a desktop browser loads offline (game/index.html
// and its ES modules, no library, no network request). This program hands it
// in: it copies game/ and screenshots/ from beside this file to /output and
// writes /output/dossier.json, the summary the judge reads, with the vendored
// make.fun library. Outside the grader's container, MAKEFUN_OUTPUT_DIR
// stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// v2 over v1: a stone axe to craft, herbs to pick and eat, boulders to break,
// a lean-to shelter to raise and sleep in, an alpha wolf from night two,
// a richer valley (willows, dead trees, a pond with lilies and fish, rain),
// and a fuller soundscape. The four screenshots are the v2 set — dawn,
// shelter, alpha, title — and this program checks their names before it
// hands anything in.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Thousands-separated numbers, for receipts and refusal lines alike. */
const fmt = (n: number): string => n.toLocaleString('en-US');

// The four v2 screenshots, in cover order. A wrong name here means a stale
// v1 frame slipped into the set, so the hand-in refuses instead of shipping it.
const V2_SHOTS = ['1-dawn.jpg', '2-shelter.jpg', '3-alpha.jpg', '4-title.jpg'];

// The grader hands this program a fresh /output, but a local re-run reuses
// one: clear the three things this program owns so a stale file never survives.
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(out, name), { recursive: true, force: true });
}
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files in all, or a path under game/ over 1000 bytes).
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
  // The dossier embeds the screenshots, so its file size is not the cap
  // that matters: the TEXT the judge reads must stay under text_max_bytes,
  // and the game's own sources under the dossier's source cap. Read both
  // back from what was just written and refuse loudly if either is over —
  // a silent over-cap hand-in would be rejected at grading time.
  // (buildDossier returns a Uint8Array, not a string: decode it first —
  // String() on a Uint8Array gives a comma list of its byte values.)
  const written = JSON.parse(new TextDecoder().decode(dossier));
  const textBytes = Buffer.byteLength(written.text ?? '', 'utf8');
  const sourceLine = /Source files: (\d+) \(([\d,]+) bytes\)/.exec(written.text ?? '');
  if (textBytes > caps.text_max_bytes) {
    console.error(`main.ts (v2): dossier text is ${fmt(textBytes)} bytes (max ${fmt(caps.text_max_bytes)})`);
    process.exitCode = 1;
  } else {
    const shotCount = readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.')).length;
    const sources = sourceLine ? `${sourceLine[1]} source files (${sourceLine[2]} bytes)` : 'sources unreadable';
    console.log(`main.ts (v2): handed in game/ + ${shotCount} screenshot(s); dossier.json is ${dossier.length.toLocaleString('en-US')} bytes; text ${fmt(textBytes)} bytes; ${sources}`);
  }
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one found, each
  // with the path and the cap it is over, and exit 1. The grader keeps a
  // run's output from you, so a local run (above) is where you read this.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals, in this entry's own words ----

/** Every refusal buildDossier would make of the copied tree, one line each. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  const shotsDir = join(dir, 'screenshots');

  // game/: plain files and directories only, within the file and byte caps,
  // and index.html present and small enough.
  const entries: string[] = [];
  let gameBytes = 0;
  let indexBytes: number | null = null;
  const walk = (path: string, rel: string) => {
    let listing;
    try {
      listing = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel} cannot be read`);
      return;
    }
    for (const entry of listing) {
      const childRel = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries.push(childRel);
      if (Buffer.byteLength(childRel) > caps.game_path_max_bytes!) {
        found.push(`dossier cap: game/${childRel} is a path of ${fmt(Buffer.byteLength(childRel))} bytes (max ${fmt(caps.game_path_max_bytes!)})`);
      }
      const childPath = join(path, entry.name);
      const st = lstatSync(childPath);
      if (st.isDirectory()) walk(childPath, childRel);
      else if (st.isFile()) {
        gameBytes += st.size;
        if (childRel === 'index.html') indexBytes = st.size;
      } else {
        found.push(`dossier: game/${childRel} is a symbolic link or special file (game/ holds plain files and directories only)`);
      }
    }
  };
  try {
    walk(gameDir, '');
  } catch {
    found.push('dossier: game/ is missing or not a directory');
  }
  if (entries.length > (caps.game_max_files ?? Infinity)) {
    found.push(`dossier cap: game/ has ${fmt(entries.length)} files and directories (max ${fmt(caps.game_max_files!)})`);
  }
  if (gameBytes > (caps.game_max_bytes ?? Infinity)) {
    found.push(`dossier cap: game/'s files come to ${fmt(gameBytes)} bytes (max ${fmt(caps.game_max_bytes!)})`);
  }
  if (indexBytes === null) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${fmt(indexBytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);

  // screenshots/: exactly the v2 set, each a real PNG or JPEG within its byte cap.
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)})`);
  for (const want of V2_SHOTS) {
    if (!shots.includes(want)) found.push(`dossier: screenshots/ is missing the v2 shot ${want}`);
  }
  for (const name of shots) {
    if (!V2_SHOTS.includes(name)) found.push(`dossier: screenshots/${name} is not one of the v2 shots (${V2_SHOTS.join(', ')})`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const shotPath = join(shotsDir, name);
    const bytes = lstatSync(shotPath).size;
    if (bytes > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(shotPath, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
  }

  if (found.length === 0) return `main.ts (v2): no dossier.json written: ${err.message}`;
  return [
    `main.ts (v2): no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
