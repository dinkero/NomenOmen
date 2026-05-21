// ---------------------------------------------------------------------------
// Campaign Settings / Variant Rules — D&D 5e — Phase D
// ---------------------------------------------------------------------------

export interface CampaignSettings {
  // Combat
  flanking: boolean;              // Advantage on melee from opposite sides
  diagonalMovement: 'standard' | 'alternating'; // 5ft vs 5/10/5/10
  massiveDamage: boolean;         // System Shock on big hits
  lingeringInjuries: boolean;     // Wounds from massive damage
  cleaving: boolean;              // Excess melee damage carries over

  // Rest
  restVariant: 'standard' | 'gritty_realism' | 'epic_heroism';
  // standard: short=1hr, long=8hr
  // gritty: short=8hr, long=7days
  // epic: short=5min, long=1hr

  // Magic
  spellPoints: boolean;           // Replace slots with point pool
  heroPoints: boolean;            // Spendable d6 bonuses

  // Character
  encumbrance: 'none' | 'standard' | 'variant';
  featsEnabled: boolean;          // Allow feats at ASI levels
  multiclassEnabled: boolean;     // Allow multiclassing

  // 2024 rules
  use2024Rules: boolean;          // Master toggle for 2024 rule updates
}

export function defaultCampaignSettings(): CampaignSettings {
  return {
    flanking: false,
    diagonalMovement: 'standard',
    massiveDamage: false,
    lingeringInjuries: false,
    cleaving: false,
    restVariant: 'standard',
    spellPoints: false,
    heroPoints: false,
    encumbrance: 'none',
    featsEnabled: true,
    multiclassEnabled: true,
    use2024Rules: true,
  };
}
