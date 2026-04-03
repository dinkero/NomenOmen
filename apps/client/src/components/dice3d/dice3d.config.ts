// ---------------------------------------------------------------------------
// dice3d.config.ts — Shared constants for the 3D dice rendering layer
// ---------------------------------------------------------------------------

/** localStorage key for the user's 3D dice enabled preference */
export const DICE_3D_ENABLED_KEY = 'baldur:dice3d:enabled';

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
  // Increased scale for bigger dice that fill more of the overlay
  scale: 8,
  gravity: 1.5,
  spinForce: 4,
  throwForce: 6,
  theme: 'default',
} as const;

/**
 * How long (ms) to wait for the server dice:roll response before giving up
 * on the 3D animation and showing only the chat result.
 */
export const DICE_ROLL_TIMEOUT_MS = 8_000;

/**
 * How long (ms) the result banner is displayed after dice settle.
 * After this the overlay auto-dismisses. Set to 5 seconds per user request.
 */
export const DICE_RESULT_DISMISS_MS = 5_000;
