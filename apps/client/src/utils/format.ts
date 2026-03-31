// ---------------------------------------------------------------------------
// Formatting utilities — Milestone 1
// ---------------------------------------------------------------------------

/**
 * Format an ISO-8601 date string for display.
 */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format an ability modifier as a signed string (e.g. "+2" or "-1").
 */
export function formatModifier(mod: number): string {
  return mod >= 0 ? `+${mod}` : `${mod}`;
}

/**
 * Capitalize the first letter of a string.
 */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
