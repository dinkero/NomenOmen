// ---------------------------------------------------------------------------
// Pre-download all 5etools bestiary images (tokens + fluff artwork)
// ---------------------------------------------------------------------------
// Downloads all monster token and fluff artwork images from the 5e.tools CDN
// into uploads/5etools/, which is the same cache directory used by the image
// proxy route (/api/v1/images/5etools/*). Once downloaded, images are served
// directly from disk without any CDN dependency.
//
// Run: pnpm --filter @nomenomen/server db:download-images
// Requires: FIVETOOLS_DATA_DIR env var (or auto-detected 5etools-v2.28.0/data)
// ---------------------------------------------------------------------------

import dotenv from 'dotenv';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  existsSync,
  readdirSync,
  readFileSync,
  mkdirSync,
  createWriteStream,
  statSync,
  unlinkSync,
} from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── .env loading ─────────────────────────────────────────────────────────────

const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../../.env'),
  resolve(__dirname, '../../../../.env'),
  resolve(__dirname, '../../../../../.env'),
];
for (const p of envCandidates) {
  if (existsSync(p)) {
    dotenv.config({ path: p, override: false });
    break;
  }
}

if (!process.env['FIVETOOLS_DATA_DIR']) {
  const defaultPath = resolve(__dirname, '../../../../../5etools-v2.28.0/data');
  if (existsSync(defaultPath)) {
    process.env['FIVETOOLS_DATA_DIR'] = defaultPath;
    console.log(`  Auto-detected 5etools data at: ${defaultPath}`);
  }
}

// ── Config ───────────────────────────────────────────────────────────────────

const FIVETOOLS_DATA_DIR = process.env['FIVETOOLS_DATA_DIR'];
if (!FIVETOOLS_DATA_DIR || !existsSync(FIVETOOLS_DATA_DIR)) {
  console.error(`❌ FIVETOOLS_DATA_DIR not set or not found: ${FIVETOOLS_DATA_DIR}`);
  process.exit(1);
}

const UPLOAD_DIR = process.env['UPLOAD_DIR'] || 'uploads';
const CACHE_DIR = resolve(process.cwd(), UPLOAD_DIR, '5etools');
const FIVETOOLS_CDN = 'https://5e.tools/img';
const CONCURRENCY = 10;
const RETRY_COUNT = 3;
const RETRY_DELAY_MS = 2000;

// ── Helpers ──────────────────────────────────────────────────────────────────

function readJson<T>(filePath: string): T | null {
  try {
    if (!existsSync(filePath)) return null;
    return JSON.parse(readFileSync(filePath, 'utf-8')) as T;
  } catch {
    return null;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * 5e.tools CDN strips diacritics and removes quotes from filenames.
 * This function produces the CDN-safe filename while preserving the
 * original name for the local cache path.
 */
function cleanNameForCdn(name: string): string {
  return name
    .replace(/[""]/g, '') // remove smart quotes
    .replace(/"/g, '') // remove regular quotes
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip diacritics
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE');
}

// ── Image collection ─────────────────────────────────────────────────────────

interface ImageTask {
  /** Relative path within uploads/5etools/ (used as local cache key) */
  localPath: string;
  /** Full CDN URL to download from */
  cdnUrl: string;
  /** Description for logging */
  label: string;
}

function collectBestiaryTokens(): ImageTask[] {
  const bestiaryDir = join(FIVETOOLS_DATA_DIR!, 'bestiary');
  if (!existsSync(bestiaryDir)) {
    console.warn('  ⚠ No bestiary directory found');
    return [];
  }

  const files = readdirSync(bestiaryDir).filter(
    (f) => f.startsWith('bestiary-') && f.endsWith('.json'),
  );
  const tasks: ImageTask[] = [];

  for (const file of files) {
    const data = readJson<{ monster?: Record<string, unknown>[] }>(join(bestiaryDir, file));
    if (!data?.monster) continue;

    for (const m of data.monster) {
      if (!m['hasToken'] || !m['name'] || !m['source']) continue;

      const name = String(m['name']);
      const source = String(m['source']);
      const cleanName = cleanNameForCdn(name);

      tasks.push({
        localPath: `bestiary/tokens/${source}/${name}.webp`,
        cdnUrl: `${FIVETOOLS_CDN}/bestiary/tokens/${encodeURIComponent(source)}/${encodeURIComponent(cleanName)}.webp`,
        label: `${source}/${name}`,
      });
    }
  }

  return tasks;
}

function collectFluffArtwork(): ImageTask[] {
  const bestiaryDir = join(FIVETOOLS_DATA_DIR!, 'bestiary');
  if (!existsSync(bestiaryDir)) return [];

  const files = readdirSync(bestiaryDir).filter(
    (f) => f.startsWith('fluff-bestiary-') && f.endsWith('.json'),
  );
  const tasks: ImageTask[] = [];
  const seen = new Set<string>();

  for (const file of files) {
    const data = readJson<{ monsterFluff?: Record<string, unknown>[] }>(join(bestiaryDir, file));
    if (!data?.monsterFluff) continue;

    for (const fluff of data.monsterFluff) {
      const images = fluff['images'] as Record<string, unknown>[] | undefined;
      if (!images?.length) continue;

      for (const img of images) {
        const href = img['href'] as Record<string, unknown> | undefined;
        if (!href || href['type'] !== 'internal') continue;
        const imgPath = href['path'] as string | undefined;
        if (!imgPath || seen.has(imgPath)) continue;
        seen.add(imgPath);

        tasks.push({
          localPath: imgPath,
          cdnUrl: `${FIVETOOLS_CDN}/${imgPath}`,
          label: imgPath,
        });
      }
    }
  }

  return tasks;
}

// ── Downloader ───────────────────────────────────────────────────────────────

async function downloadOne(task: ImageTask, attempt = 1): Promise<'ok' | 'skipped' | 'error'> {
  const filePath = resolve(CACHE_DIR, task.localPath);

  // Skip if already cached
  if (existsSync(filePath)) {
    return 'skipped';
  }

  mkdirSync(dirname(filePath), { recursive: true });

  try {
    const res = await fetch(task.cdnUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (NomenOmen VTT)',
        Accept: 'image/webp,image/*,*/*',
      },
    });

    if (!res.ok || !res.body) {
      throw new Error(`HTTP ${res.status}`);
    }

    const fileStream = createWriteStream(filePath);
    await pipeline(Readable.fromWeb(res.body as import('stream/web').ReadableStream), fileStream);
    return 'ok';
  } catch (err) {
    // Clean up partial file
    try {
      unlinkSync(filePath);
    } catch {
      /* ignore */
    }

    if (attempt < RETRY_COUNT) {
      await sleep(RETRY_DELAY_MS * attempt);
      return downloadOne(task, attempt + 1);
    }

    const msg = err instanceof Error ? err.message : String(err);
    console.error(`\n  ✗ ${task.label}: ${msg}`);
    return 'error';
  }
}

async function downloadAll(tasks: ImageTask[], label: string): Promise<{ ok: number; skipped: number; errors: number }> {
  let idx = 0;
  let ok = 0;
  let skipped = 0;
  let errors = 0;
  const total = tasks.length;
  const startTime = Date.now();

  function printProgress(): void {
    const done = ok + skipped + errors;
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(0);
    const pct = ((done / total) * 100).toFixed(1);
    process.stdout.write(
      `\r  ${label}: ${done}/${total} (${pct}%) [${ok} new, ${skipped} cached, ${errors} err] ${elapsed}s   `,
    );
  }

  async function worker(): Promise<void> {
    while (idx < total) {
      const i = idx++;
      const result = await downloadOne(tasks[i]!);
      if (result === 'ok') ok++;
      else if (result === 'skipped') skipped++;
      else errors++;
      printProgress();
    }
  }

  const workers = Array.from({ length: CONCURRENCY }, () => worker());
  await Promise.all(workers);
  console.log(''); // newline after progress

  return { ok, skipped, errors };
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  console.log('╔══════════════════════════════════════════════════════════════╗');
  console.log('║         5etools Image Pre-Download                         ║');
  console.log('╚══════════════════════════════════════════════════════════════╝');
  console.log(`  Data dir:  ${FIVETOOLS_DATA_DIR}`);
  console.log(`  Cache dir: ${CACHE_DIR}`);
  console.log(`  CDN:       ${FIVETOOLS_CDN}`);
  console.log(`  Workers:   ${CONCURRENCY}`);
  console.log('');

  mkdirSync(CACHE_DIR, { recursive: true });

  // 1. Bestiary tokens
  console.log('Collecting bestiary tokens...');
  const tokenTasks = collectBestiaryTokens();
  console.log(`  Found ${tokenTasks.length} tokens`);

  // 2. Fluff artwork
  console.log('Collecting fluff artwork...');
  const fluffTasks = collectFluffArtwork();
  console.log(`  Found ${fluffTasks.length} unique artwork images`);
  console.log('');

  // Download tokens
  console.log('── Downloading bestiary tokens ──────────────────────────────');
  const tokenResult = await downloadAll(tokenTasks, 'Tokens');

  // Download fluff
  console.log('── Downloading fluff artwork ────────────────────────────────');
  const fluffResult = await downloadAll(fluffTasks, 'Artwork');

  // Summary
  console.log('');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('───────────────────────────────────────────────────────────────');
  console.log(`  Tokens:  ${tokenResult.ok} new, ${tokenResult.skipped} cached, ${tokenResult.errors} errors (${tokenTasks.length} total)`);
  console.log(`  Artwork: ${fluffResult.ok} new, ${fluffResult.skipped} cached, ${fluffResult.errors} errors (${fluffTasks.length} total)`);

  // Calculate total cache size
  let totalSize = 0;
  function walkDir(dir: string): void {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walkDir(full);
      else totalSize += statSync(full).size;
    }
  }
  walkDir(CACHE_DIR);
  const sizeMB = (totalSize / 1024 / 1024).toFixed(1);
  console.log(`  Cache:   ${sizeMB} MB on disk`);
  console.log('═══════════════════════════════════════════════════════════════');

  const totalErrors = tokenResult.errors + fluffResult.errors;
  if (totalErrors > 0) {
    console.log(`\n  ⚠ ${totalErrors} images failed to download. Re-run to retry.`);
    process.exit(1);
  }

  console.log('\n  ✓ All images downloaded. The proxy route will serve them from disk.');
  process.exit(0);
}

main().catch((e) => {
  console.error('Fatal error:', e);
  process.exit(1);
});
