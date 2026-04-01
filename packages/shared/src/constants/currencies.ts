// ---------------------------------------------------------------------------
// D&D 5e SRD currency constants — Milestone 2
// ---------------------------------------------------------------------------

/** The five D&D 5e currency denominations, in ascending value order. */
export const CURRENCY_TYPES = [
  'copper',
  'silver',
  'electrum',
  'gold',
  'platinum',
] as const;

/** Union type of all currency denomination names. */
export type CurrencyType = (typeof CURRENCY_TYPES)[number];

/** Display labels for each currency denomination. */
export const CURRENCY_LABELS: Record<CurrencyType, string> = {
  copper: 'Copper (cp)',
  silver: 'Silver (sp)',
  electrum: 'Electrum (ep)',
  gold: 'Gold (gp)',
  platinum: 'Platinum (pp)',
} as const;

/** Abbreviations used in item cost strings. */
export const CURRENCY_ABBREVIATIONS: Record<CurrencyType, string> = {
  copper: 'cp',
  silver: 'sp',
  electrum: 'ep',
  gold: 'gp',
  platinum: 'pp',
} as const;

/**
 * Conversion ratios relative to copper pieces (1 cp = 1).
 * Per the 5e SRD: 1 sp = 10 cp, 1 ep = 50 cp, 1 gp = 100 cp, 1 pp = 1000 cp.
 */
export const CURRENCY_TO_CP: Record<CurrencyType, number> = {
  copper: 1,
  silver: 10,
  electrum: 50,
  gold: 100,
  platinum: 1000,
} as const;
