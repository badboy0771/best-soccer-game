// main.ts — hand-in script for "The Merapi Derby", a five-a-side football game
// (Merapi FC in red against Kancil United in teal) built for the make.fun
// best-soccer-game bounty.
//
// In plain terms, this file takes the finished game that lives in game/ next
// to it, together with the screenshots/ folder, copies both into the hand-in
// directory, and then asks the vendored make.fun library to assemble
// dossier.json — the summary the judge actually reads. The grader runs this
// file with its working directory set to `/` (read-only), so nothing here ever
// writes to a relative path: every write goes under the directory named by
// MAKEFUN_OUTPUT_DIR, falling back to /output.
//
// Run it locally like this:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and serve the game itself with `node serve.ts`, then open http://localhost:8080.

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

// Where this file lives, and where the hand-in goes.
const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = resolveOutputDir();

function resolveOutputDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
}

// The game itself: plain static files a desktop browser loads offline, no
// library and no network request, so the whole folder is copied as-is.
function copyGameFiles(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(projectRoot, 'game'), join(outputDir, 'game'), { recursive: true });
}

// The match screenshots, first by name being the cover image. The folder may
// be absent while the game is still being built, so only copy when it exists.
function copyScreenshots(): void {
  const shotsOut = join(outputDir, 'screenshots');
  mkdirSync(shotsOut, { recursive: true });
  const shotsIn = join(projectRoot, 'screenshots');
  if (existsSync(shotsIn)) cpSync(shotsIn, shotsOut, { recursive: true });
}

// The caps the scorer enforces (see the kit's reference/gate.json). Only
// text_max_bytes changes how many bytes the dossier itself may hold; the rest
// mirror refusals the scorer would make anyway — more than 4 screenshots or
// one over 256 KiB, more than 993 files or 48 MiB inside game/, or a path
// under game/ longer than 1000 bytes — so a local run surfaces them here
// before anything is submitted.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// The hand-in itself, in order: copy the game, copy the screenshots, then
// build the dossier from what was just copied. These calls sit after the
// caps above because writeDossier reads them.
copyGameFiles();
copyScreenshots();
writeDossier();

function writeDossier(): void {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    // buildDossier gives up at the first problem it meets, so re-walk the
    // entry ourselves to list every refusal at once, print them, and fail.
    // A local run is where this gets read; the grader keeps a run's output.
    console.error(formatRefusalReport(outputDir, 'game', caps, err));
    process.exitCode = 1;
  }
}

// ---- listing every refusal, not just the first one ----
//
// buildDossier stops at the first thing it refuses, which is unhelpful when
// several things are wrong at once. The helpers below re-walk the hand-in the
// same way the library does and gather every problem into one list, so the
// report on stderr names them all in a single run. They only read directory
// listings, file sizes, and the first 8 bytes of each screenshot.

function formatCount(value: number): string {
  return value.toLocaleString('en-US');
}

function isDir(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function readDirSafe(path: string, shown: string, problems: string[]) {
  try {
    return readdirSync(path, { withFileTypes: true });
  } catch {
    problems.push(`dossier: ${shown} cannot be read`);
    return [];
  }
}

// Every problem buildDossier would raise for `dir` under `caps`, one line
// each: a cap (`dossier cap:`) naming the path over it and what was measured,
// or another rule a file breaks (`dossier:`). `root` is the folder the kit
// hands in, game or app.
function collectDossierProblems(dir: string, root: 'game' | 'app', caps: DossierCaps): string[] {
  const problems: string[] = [];
  const capFor = (kind: 'max_files' | 'max_bytes' | 'path_max_bytes'): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${kind}`];

  checkGameTree(dir, root, capFor, problems);
  checkShots(dir, caps, problems);
  return problems;
}

// Walks the game tree the way buildDossier walks it — every file, directory
// and link counts as an entry, and the files' sizes are added up — and notes
// each cap or rule it breaks.
function checkGameTree(
  dir: string,
  root: 'game' | 'app',
  capFor: (kind: 'max_files' | 'max_bytes' | 'path_max_bytes') => number | undefined,
  problems: string[],
): void {
  const tree = join(dir, root);
  if (!isDir(tree)) {
    problems.push(`dossier: ${root}/ is missing or not a directory (it is a directory of static files, its index.html at its root)`);
    return;
  }

  const files: { path: string; bytes: number }[] = [];
  const directories: string[] = [];
  const overlong: string[] = [];
  const perTop = new Map<string, number>();
  let entries = 0;
  const maxEntries = capFor('max_files') ?? Infinity;
  const maxTreeBytes = capFor('max_bytes') ?? Infinity;
  const maxPathBytes = capFor('path_max_bytes') ?? GAME_PATH_MAX_BYTES;

  // Recurse depth-first; `rel` is the path below the tree root, '' at the top.
  const walk = (rel: string): void => {
    const shown = rel === '' ? `${root}/` : `${root}/${rel}/`;
    const abs = rel === '' ? tree : join(tree, rel);
    for (const entry of readDirSafe(abs, shown, problems)) {
      const relPath = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (Buffer.byteLength(relPath) > maxPathBytes) {
        overlong.push(`dossier cap: ${root}/${relPath} is a path of ${formatCount(Buffer.byteLength(relPath))} bytes (max ${formatCount(maxPathBytes)})`);
      }
      entries += 1;
      const top = relPath.split('/')[0]!;
      const st = lstatSync(join(tree, relPath));
      if (st.isDirectory()) {
        directories.push(relPath);
        walk(relPath);
      } else if (st.isFile()) {
        files.push({ path: relPath, bytes: st.size });
      } else {
        problems.push(`dossier: ${root}/${relPath} is a symbolic link or special file (${root}/ holds plain files and directories only)`);
      }
      // Entries below the root, grouped by their top-level folder, so an
      // over-cap count can point at where the bulk of the files sit.
      if (rel !== '') perTop.set(top, (perTop.get(top) ?? 0) + 1);
    }
  };
  walk('');

  problems.push(...overlong.slice(0, 5));
  if (overlong.length > 5) {
    problems.push(`dossier cap: ... and ${formatCount(overlong.length - 5)} more paths under ${root}/ over ${formatCount(maxPathBytes)} bytes`);
  }
  if (entries > maxEntries) {
    const busiest = [...perTop].sort((a, b) => b[1] - a[1]).slice(0, 3)
      .map(([top, count]) => `${root}/${top}/ (${formatCount(count)})`);
    problems.push(`dossier cap: ${root}/ has ${formatCount(entries)} files and directories (max ${formatCount(maxEntries)})${busiest.length > 0 ? `; the most in ${busiest.join(', ')}` : ''}`);
  }
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  if (totalBytes > maxTreeBytes) {
    const biggest = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 3)
      .map((f) => `${root}/${f.path} (${formatCount(f.bytes)} bytes)`);
    problems.push(`dossier cap: ${root}/'s files come to ${formatCount(totalBytes)} bytes (max ${formatCount(maxTreeBytes)}); the largest: ${biggest.join(', ')}`);
  }
  const index = files.find((f) => f.path === 'index.html');
  if (directories.includes('index.html')) {
    problems.push(`dossier: ${root}/index.html is a directory, not the page`);
  } else if (index === undefined) {
    problems.push(`dossier: ${root}/index.html is missing (the page a browser opens, at ${root}/'s root)`);
  } else if (index.bytes > INDEX_HTML_MAX_BYTES) {
    problems.push(`dossier cap: ${root}/index.html is ${formatCount(index.bytes)} bytes (max ${formatCount(INDEX_HTML_MAX_BYTES)})`);
  }
}

// screenshots/: its plain files whose names do not start with '.', in name
// order, the way buildDossier reads them. Only the first 8 bytes of each
// image are opened, just enough to tell a PNG from a JPEG.
function checkShots(dir: string, caps: DossierCaps, problems: string[]): void {
  const shotsDir = join(dir, 'screenshots');
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    problems.push('dossier: screenshots/ is missing or not a directory (it holds your PNG or JPEG screenshots, the first by name the cover)');
    return;
  }
  const shots = readDirSafe(shotsDir, 'screenshots/', problems)
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (shots.length === 0) problems.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) {
    problems.push(`dossier cap: screenshots/ has ${formatCount(shots.length)} files (max ${formatCount(maxShots)}): ${shots.join(', ')}`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const path = join(shotsDir, name);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
      problems.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
    }
    const bytes = lstatSync(path).size;
    if (bytes > maxShotBytes) {
      problems.push(`dossier cap: screenshots/${name} is ${formatCount(bytes)} bytes (max ${formatCount(maxShotBytes)})`);
    }
    const head = Buffer.alloc(8);
    const fd = openSync(path, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    const isPng = head.equals(pngMagic);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    if (!isPng && !isJpeg) {
      problems.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG (screenshots/ holds only the images: keep a file such as shots.json beside it)`);
    }
  }
}

// What main.ts prints on stderr when buildDossier refuses: every refusal the
// walk above finds, then buildDossier's own words.
function formatRefusalReport(dir: string, root: 'game' | 'app', caps: DossierCaps, err: Error): string {
  let problems: string[] = [];
  try {
    problems = collectDossierProblems(dir, root, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name what it refused.
  }
  if (problems.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  const head = `main.ts: no dossier.json written: buildDossier refuses this entry (${problems.length === 1 ? '1 reason' : `${problems.length} reasons`}):`;
  return [
    head,
    ...problems.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
