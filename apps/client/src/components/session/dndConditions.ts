// ---------------------------------------------------------------------------
// D&D 5e Standard Conditions — used for token condition tracking
//
// Sources: Player's Handbook (2014 & 2024), System Reference Document 5.1
// All 15 official conditions included plus exhaustion with levels.
// ---------------------------------------------------------------------------

export interface DndCondition {
  /** Unique identifier stored in token.conditions array as "cond:{id}" */
  id: string;
  /** Display name shown in UI */
  label: string;
  /** Short description of mechanical effect */
  description: string;
  /** Emoji icon for compact display */
  icon: string;
  /** CSS hex color for visual indicator on token border */
  color: string;
  /** PixiJS hex color number for canvas rendering */
  pixiColor: number;
  /** Severity for visual ordering (1=low, 3=high) */
  severity: 1 | 2 | 3;
}

/** Tag prefix used to store DnD conditions in the token.conditions string array. */
export const CONDITION_TAG_PREFIX = 'cond:';

/** All 15 official D&D 5e conditions + exhaustion levels */
export const DND_CONDITIONS: DndCondition[] = [
  // ── High severity (life-threatening / combat-ending) ─────────────────────
  {
    id: 'unconscious',
    label: 'Unconscious',
    description: 'Incapacitated, drops held items, falls prone. Fails Str/Dex saves. Attackers have advantage. Auto-crit from melee within 5 ft.',
    icon: '💀',
    color: '#6b7280',
    pixiColor: 0x6b7280,
    severity: 3,
  },
  {
    id: 'petrified',
    label: 'Petrified',
    description: 'Transformed into stone. Incapacitated, weight×10. Fails Str/Dex saves. Resistance to all damage. Immune to poison/disease.',
    icon: '🪨',
    color: '#9ca3af',
    pixiColor: 0x9ca3af,
    severity: 3,
  },
  {
    id: 'paralyzed',
    label: 'Paralyzed',
    description: 'Incapacitated, cannot move/speak. Fails Str/Dex saves. Attackers have advantage. Auto-crit from melee within 5 ft.',
    icon: '⚡',
    color: '#fbbf24',
    pixiColor: 0xfbbf24,
    severity: 3,
  },
  {
    id: 'stunned',
    label: 'Stunned',
    description: 'Incapacitated, cannot move, can only speak haltingly. Fails Str/Dex saves. Attackers have advantage.',
    icon: '🌀',
    color: '#a855f7',
    pixiColor: 0xa855f7,
    severity: 3,
  },
  {
    id: 'incapacitated',
    label: 'Incapacitated',
    description: 'Cannot take actions or reactions.',
    icon: '🚫',
    color: '#ef4444',
    pixiColor: 0xef4444,
    severity: 3,
  },
  // ── Medium severity (significant combat disadvantage) ─────────────────────
  {
    id: 'charmed',
    label: 'Charmed',
    description: 'Cannot attack the charmer. Charmer has advantage on social ability checks against this creature.',
    icon: '💜',
    color: '#ec4899',
    pixiColor: 0xec4899,
    severity: 2,
  },
  {
    id: 'frightened',
    label: 'Frightened',
    description: 'Disadvantage on ability checks and attacks while source of fear is in sight. Cannot move closer to the source.',
    icon: '😱',
    color: '#f97316',
    pixiColor: 0xf97316,
    severity: 2,
  },
  {
    id: 'poisoned',
    label: 'Poisoned',
    description: 'Disadvantage on attack rolls and ability checks.',
    icon: '☠️',
    color: '#84cc16',
    pixiColor: 0x84cc16,
    severity: 2,
  },
  {
    id: 'blinded',
    label: 'Blinded',
    description: 'Cannot see. Fails sight checks. Attackers have advantage. This creature has disadvantage on attacks.',
    icon: '👁️',
    color: '#6366f1',
    pixiColor: 0x6366f1,
    severity: 2,
  },
  {
    id: 'deafened',
    label: 'Deafened',
    description: 'Cannot hear. Fails hearing checks.',
    icon: '🔇',
    color: '#8b5cf6',
    pixiColor: 0x8b5cf6,
    severity: 2,
  },
  {
    id: 'restrained',
    label: 'Restrained',
    description: 'Speed becomes 0. Attacks against have advantage. This creature has disadvantage on attacks. Disadvantage on Dex saves.',
    icon: '⛓️',
    color: '#92400e',
    pixiColor: 0x92400e,
    severity: 2,
  },
  {
    id: 'grappled',
    label: 'Grappled',
    description: 'Speed becomes 0. Condition ends if grappler is incapacitated or creature is moved beyond grapple range.',
    icon: '🤜',
    color: '#d97706',
    pixiColor: 0xd97706,
    severity: 2,
  },
  // ── Low severity (minor penalties) ────────────────────────────────────────
  {
    id: 'prone',
    label: 'Prone',
    description: 'Crawling (halved movement). Attackers within 5 ft have advantage; ranged attacks have disadvantage. Melee attacks disadvantage.',
    icon: '⬇️',
    color: '#3b82f6',
    pixiColor: 0x3b82f6,
    severity: 1,
  },
  {
    id: 'invisible',
    label: 'Invisible',
    description: 'Impossible to see without magic. Attacks against have disadvantage. This creature has advantage on attacks.',
    icon: '👻',
    color: '#e2e8f0',
    pixiColor: 0xe2e8f0,
    severity: 1,
  },
  {
    id: 'exhaustion',
    label: 'Exhaustion',
    description: 'Level 1: Disadv. on ability checks. L2: Speed halved. L3: Disadv. on attacks & saves. L4: HP max halved. L5: Speed=0. L6: Death.',
    icon: '😴',
    color: '#f59e0b',
    pixiColor: 0xf59e0b,
    severity: 2,
  },
];

/** Look up a condition definition by its id. */
export function getConditionById(id: string): DndCondition | undefined {
  return DND_CONDITIONS.find((c) => c.id === id);
}

/** Extract the list of active DnD condition IDs from a token conditions array. */
export function getActiveConditions(conditions: string[]): string[] {
  return conditions
    .filter((c) => c.startsWith(CONDITION_TAG_PREFIX))
    .map((c) => c.slice(CONDITION_TAG_PREFIX.length));
}

/** Check if a specific condition is active. */
export function hasCondition(conditions: string[], conditionId: string): boolean {
  return conditions.includes(`${CONDITION_TAG_PREFIX}${conditionId}`);
}

/** Toggle a condition on/off in the conditions array. Returns new array. */
export function toggleCondition(conditions: string[], conditionId: string): string[] {
  const tag = `${CONDITION_TAG_PREFIX}${conditionId}`;
  if (conditions.includes(tag)) {
    return conditions.filter((c) => c !== tag);
  }
  return [...conditions, tag];
}

/** Remove all DnD conditions from an array (preserves other tags like npc_status). */
export function clearAllConditions(conditions: string[]): string[] {
  return conditions.filter((c) => !c.startsWith(CONDITION_TAG_PREFIX));
}

/** Get active DndCondition objects from a conditions array, sorted by severity desc. */
export function getActiveConditionObjects(conditions: string[]): DndCondition[] {
  return getActiveConditions(conditions)
    .map(getConditionById)
    .filter((c): c is DndCondition => c !== undefined)
    .sort((a, b) => b.severity - a.severity);
}
