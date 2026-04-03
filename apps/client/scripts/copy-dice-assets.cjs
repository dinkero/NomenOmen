/**
 * copy-dice-assets.cjs
 *
 * Copies the static assets shipped by @3d-dice/dice-box into
 * apps/client/public/assets/dice-box so Vite can serve them at runtime.
 *
 * Run via: node scripts/copy-dice-assets.cjs
 * (called from the `copy-dice-assets` npm script in package.json)
 *
 * Written as a plain CommonJS (.cjs) file so it works regardless of the
 * "type": "module" field in the client package.json, and avoids the
 * require.resolve-on-a-directory bug present in the previous inline script.
 */

'use strict';

const path = require('path');
const fs   = require('fs');

// ── Locate the dice-box package ─────────────────────────────────────────────
// require.resolve() on the package MAIN (a .js file) gives a reliable path
// even under pnpm's symlinked node_modules layout.
let diceBoxMain;
try {
  diceBoxMain = require.resolve('@3d-dice/dice-box');
} catch (err) {
  // Package not yet installed (e.g. running from a workspace where the dep
  // hasn't been linked yet).  This is non-fatal: the assets are already
  // committed to public/ and will be served directly.
  console.warn(
    '[copy-dice-assets] @3d-dice/dice-box not found in node_modules – skipping copy.',
    err.message
  );
  process.exit(0);
}

// diceBoxMain is something like …/node_modules/@3d-dice/dice-box/dist/dice-box.es.js
// The dist/ directory is one level up from that file.
const distDir   = path.dirname(diceBoxMain);              // …/dist
const assetsDir = path.join(distDir, 'assets');           // …/dist/assets
const destDir   = path.join(__dirname, '..', 'public', 'assets', 'dice-box');

// ── Guard: source assets must actually exist ─────────────────────────────────
if (!fs.existsSync(assetsDir)) {
  console.warn(
    `[copy-dice-assets] Expected assets dir not found at ${assetsDir} – skipping copy.`
  );
  process.exit(0);
}

// ── Ensure destination exists ────────────────────────────────────────────────
fs.mkdirSync(destDir, { recursive: true });

// ── Copy assets/ subtree (ammo wasm, themes, …) ─────────────────────────────
console.log(`[copy-dice-assets] Copying ${assetsDir} → ${destDir}`);
fs.cpSync(assetsDir, destDir, { recursive: true });

// ── Copy worker JS files from dist/ root ────────────────────────────────────
const workerFiles = ['Dice.min.js', 'world.offscreen.min.js'];
for (const file of workerFiles) {
  const src = path.join(distDir, file);
  const dst = path.join(destDir, file);
  if (fs.existsSync(src)) {
    console.log(`[copy-dice-assets] Copying ${file}`);
    fs.copyFileSync(src, dst);
  } else {
    console.warn(`[copy-dice-assets] Worker file not found, skipping: ${src}`);
  }
}

console.log('[copy-dice-assets] Done.');
