// ---------------------------------------------------------------------------
// dice3d.config.ts — Shared constants for the 3D dice rendering layer
// ---------------------------------------------------------------------------

/** localStorage key for the user's 3D dice enabled preference */
export const DICE_3D_ENABLED_KEY = 'nomenomen:dice3d:enabled';

/**
 * Path to the static dice-box assets directory.
 * The assets live in apps/client/public/assets/dice-box/
 * and are served at /assets/dice-box/ in dev and prod.
 */
export const DICE_BOX_ASSET_PATH = '/assets/dice-box/';

/** CSS selector of the container element for the dice-box canvas. */
export const DICE_BOX_SELECTOR = '#dice3d-canvas-container';

/** dice-box initialization options */
export const DICE_BOX_CONFIG = {
  assetPath: DICE_BOX_ASSET_PATH,
  // Large dice dominating the center of the viewport.
  // dice-box scale is roughly: default ≈ 6; 10 is noticeably large.
  // Reduced by 30% from 10 → 7 per UX request.
  scale: 7,
  // Gentle physics so dice stay on screen and settle quickly
  gravity: 1,
  spinForce: 4,
  throwForce: 3,
  theme: 'default',
  // offscreen:false keeps the canvas in the main thread and ensures it
  // sizes correctly to the container element's CSS dimensions.
  offscreen: false,
} as const;

/**
 * How long (ms) to wait for the server dice:roll response before giving up
 * on the 3D animation and showing only the chat result.
 */
export const DICE_ROLL_TIMEOUT_MS = 8_000;

/**
 * How long (ms) the result banner is displayed after dice settle.
 * After this the overlay auto-dismisses. Reduced to 2 seconds per UX request.
 */
export const DICE_RESULT_DISMISS_MS = 2_000;
