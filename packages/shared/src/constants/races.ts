// ---------------------------------------------------------------------------
// D&D 5e SRD race constants — Milestone 1
// ---------------------------------------------------------------------------

/** The 9 base races from the 5e SRD. */
export const RACE_NAMES = [
  'Dragonborn',
  'Dwarf',
  'Elf',
  'Gnome',
  'Half-Elf',
  'Half-Orc',
  'Halfling',
  'Human',
  'Tiefling',
] as const;

/** Union type of SRD race names. */
export type RaceName = (typeof RACE_NAMES)[number];

/** Base walking speed per race (in feet). */
export const RACE_BASE_SPEED: Record<RaceName, number> = {
  Dragonborn: 30,
  Dwarf: 25,
  Elf: 30,
  Gnome: 25,
  'Half-Elf': 30,
  'Half-Orc': 30,
  Halfling: 25,
  Human: 30,
  Tiefling: 30,
} as const;

/** Size category per race. */
export const RACE_SIZE: Record<RaceName, 'Small' | 'Medium'> = {
  Dragonborn: 'Medium',
  Dwarf: 'Medium',
  Elf: 'Medium',
  Gnome: 'Small',
  'Half-Elf': 'Medium',
  'Half-Orc': 'Medium',
  Halfling: 'Small',
  Human: 'Medium',
  Tiefling: 'Medium',
} as const;
