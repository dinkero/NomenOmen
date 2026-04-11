// ---------------------------------------------------------------------------
// Token Presets — draggable token palette definitions for the DM Token Bar
//
// Icons:  react-icons/gi  (Game Icons — CC BY 3.0, https://game-icons.net)
//         react-icons/fa6 (Font Awesome 6 — CC BY 4.0, https://fontawesome.com)
//
// Attribution (include in app credits / license file):
//   Game Icons by Lorc, Delapouite and contributors — https://game-icons.net — CC BY 3.0
//   Font Awesome icons — https://fontawesome.com — CC BY 4.0
// ---------------------------------------------------------------------------

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { IconType } from 'react-icons';
import type { TokenType } from '@nomenomen/shared';
import type { CreatureSizeValue } from './DmTokenPanel';

// ── Game Icons ─────────────────────────────────────────────────────────────
import {
  GiGoblinHead,
  GiOrcHead,
  GiSkeletonInside,
  GiShamblingZombie,
  GiSpikedDragonHead,
  GiWolfHead,
  GiBearFace,
  GiSpiderFace,
  GiBat,
  GiRat,
  GiSnake,
  GiGhost,
  GiDevilMask,
  GiTroll,
  GiOgre,
  GiMinotaur,
  GiVampireDracula,
  GiDeathSkull,
  GiFireSpellCast,
  GiGolemHead,
  GiVisoredHelm,
  GiWizardStaff,
  GiNinjaHeroicStance,
  GiAngelWings,
  GiBowArrow,
  GiChest,
  GiCampfire,
  GiWolfTrap,
  GiBarrel,
  GiDoorway,
  GiIonicColumn,
  GiSwordAltar,
  GiTorch,
  GiRock,
  GiCrystalize,
} from 'react-icons/gi';

// ── Font Awesome 6 (supplementary) ────────────────────────────────────────
import { FaDiceD20, FaCrown, FaHatWizard } from 'react-icons/fa6';

// ── Preset type ────────────────────────────────────────────────────────────

export type TokenPresetCategory = 'creature' | 'player' | 'object';

export interface TokenPreset {
  /** Unique identifier, e.g. 'goblin'. */
  id: string;
  /** Display name shown below the circle and in the tooltip header. */
  label: string;
  /** Tooltip description — a short sentence about the creature/object. */
  description: string;
  /** react-icons component used as the circle icon. */
  icon: IconType;
  /** Hex colour for the icon fill inside the circle. */
  iconColor: string;
  /** Category tab this preset appears in. */
  category: TokenPresetCategory;
  /** Token type persisted to the server. */
  tokenType: TokenType;
  /** D&D 5e size preset — maps to width/height via CREATURE_SIZE_PRESETS. */
  defaultSize: CreatureSizeValue;
}

// ── Creature presets (tokenType: 'npc') ────────────────────────────────────

export const CREATURE_PRESETS: TokenPreset[] = [
  {
    id: 'goblin',
    label: 'Goblin',
    description: 'A small, cunning humanoid that lurks in dark places and ambushes the unwary.',
    icon: GiGoblinHead,
    iconColor: '#8bc34a',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'small',
  },
  {
    id: 'orc',
    label: 'Orc',
    description: 'A fierce, green-skinned warrior driven by an insatiable thirst for conquest.',
    icon: GiOrcHead,
    iconColor: '#4caf50',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'skeleton',
    label: 'Skeleton',
    description: 'An undead warrior animated by dark necromantic energy.',
    icon: GiSkeletonInside,
    iconColor: '#e0e0e0',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'zombie',
    label: 'Zombie',
    description: 'A shambling corpse driven by insatiable hunger for the living.',
    icon: GiShamblingZombie,
    iconColor: '#7b8a6e',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'dragon',
    label: 'Dragon',
    description: 'A fearsome, fire-breathing wyrm of ancient and terrifying power.',
    icon: GiSpikedDragonHead,
    iconColor: '#f44336',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'huge',
  },
  {
    id: 'wolf',
    label: 'Wolf',
    description: 'A cunning predator that hunts in coordinated packs.',
    icon: GiWolfHead,
    iconColor: '#9e9e9e',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'bear',
    label: 'Bear',
    description: 'A massive, territorial beast with crushing strength.',
    icon: GiBearFace,
    iconColor: '#795548',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'spider',
    label: 'Giant Spider',
    description: 'A venomous arachnid of monstrous proportions that spins deadly webs.',
    icon: GiSpiderFace,
    iconColor: '#4a148c',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'bat',
    label: 'Bat',
    description: 'A nocturnal flying creature with keen echolocation.',
    icon: GiBat,
    iconColor: '#424242',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'tiny',
  },
  {
    id: 'rat',
    label: 'Giant Rat',
    description: 'A disease-carrying rodent of unusual size found in sewers and dungeons.',
    icon: GiRat,
    iconColor: '#6d4c41',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'small',
  },
  {
    id: 'snake',
    label: 'Serpent',
    description: 'A slithering reptile with a venomous, deadly bite.',
    icon: GiSnake,
    iconColor: '#2e7d32',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'ghost',
    label: 'Ghost',
    description: 'A spectral undead presence bound to the mortal realm by unfinished business.',
    icon: GiGhost,
    iconColor: '#b3e5fc',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'demon',
    label: 'Demon',
    description: 'A malevolent fiend summoned from the lower planes of existence.',
    icon: GiDevilMask,
    iconColor: '#b71c1c',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'troll',
    label: 'Troll',
    description: 'A regenerating brute that fears only fire and acid.',
    icon: GiTroll,
    iconColor: '#33691e',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'ogre',
    label: 'Ogre',
    description: 'A towering, dim-witted giant with a voracious appetite.',
    icon: GiOgre,
    iconColor: '#827717',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'minotaur',
    label: 'Minotaur',
    description: 'A bull-headed guardian prowling endless labyrinths.',
    icon: GiMinotaur,
    iconColor: '#5d4037',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'vampire',
    label: 'Vampire',
    description: 'An ancient undead noble who feeds on the blood of the living.',
    icon: GiVampireDracula,
    iconColor: '#880e4f',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'lich',
    label: 'Lich',
    description: 'An undead archmage who transcended mortality through forbidden magic.',
    icon: GiDeathSkull,
    iconColor: '#4a148c',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'elemental',
    label: 'Elemental',
    description: 'A being of pure elemental energy — fire, water, earth, or air.',
    icon: GiFireSpellCast,
    iconColor: '#ff6f00',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'golem',
    label: 'Golem',
    description: 'A magical construct of stone, iron, or clay, animated by arcane power.',
    icon: GiGolemHead,
    iconColor: '#78909c',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'knight',
    label: 'Knight',
    description: 'An armoured warrior of great valour, sworn to a noble cause.',
    icon: GiVisoredHelm,
    iconColor: '#c0c0c0',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'mage',
    label: 'Mage',
    description: 'A practitioner of powerful arcane arts wielding devastating spells.',
    icon: GiWizardStaff,
    iconColor: '#7b1fa2',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'rogue',
    label: 'Rogue',
    description: 'A stealthy, cunning operative who strikes from the shadows.',
    icon: GiNinjaHeroicStance,
    iconColor: '#37474f',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'cleric',
    label: 'Cleric',
    description: 'A divine spellcaster blessed with healing power from the gods.',
    icon: GiAngelWings,
    iconColor: '#ffd54f',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'archer',
    label: 'Archer',
    description: 'A skilled ranged combatant who never misses a mark.',
    icon: GiBowArrow,
    iconColor: '#689f38',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
  {
    id: 'boss',
    label: 'Boss',
    description: 'A powerful leader or elite enemy commanding lesser minions.',
    icon: FaCrown,
    iconColor: '#ffd700',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'large',
  },
  {
    id: 'wizard',
    label: 'Wizard',
    description: 'A mysterious spellcaster in a pointed hat, wielding arcane knowledge.',
    icon: FaHatWizard,
    iconColor: '#9c27b0',
    category: 'creature',
    tokenType: 'npc',
    defaultSize: 'medium',
  },
];

// ── Object presets (tokenType: 'object') ───────────────────────────────────

export const OBJECT_PRESETS: TokenPreset[] = [
  {
    id: 'chest',
    label: 'Treasure Chest',
    description: 'A sturdy container that may hold precious valuables — or a trap.',
    icon: GiChest,
    iconColor: '#ffa000',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'campfire',
    label: 'Campfire',
    description: 'A crackling fire providing warmth, light, and a sense of safety.',
    icon: GiCampfire,
    iconColor: '#ff6d00',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'trap',
    label: 'Trap',
    description: 'A concealed mechanical hazard waiting to snap shut on the unwary.',
    icon: GiWolfTrap,
    iconColor: '#b71c1c',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'barrel',
    label: 'Barrel',
    description: 'A wooden storage container — who knows what is inside?',
    icon: GiBarrel,
    iconColor: '#8d6e63',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'door',
    label: 'Door',
    description: 'A passage entrance that may be locked, trapped, or hiding secrets.',
    icon: GiDoorway,
    iconColor: '#a1887f',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'pillar',
    label: 'Pillar',
    description: 'A structural stone column providing cover in combat.',
    icon: GiIonicColumn,
    iconColor: '#bdbdbd',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'altar',
    label: 'Altar',
    description: 'A sacred or profane ritual site radiating magical energy.',
    icon: GiSwordAltar,
    iconColor: '#ce93d8',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'medium',
  },
  {
    id: 'torch',
    label: 'Torch',
    description: 'A wall-mounted light source illuminating the darkness.',
    icon: GiTorch,
    iconColor: '#ffab00',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'tiny',
  },
  {
    id: 'boulder',
    label: 'Boulder',
    description: 'A large natural stone formation that blocks paths and provides cover.',
    icon: GiRock,
    iconColor: '#757575',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'medium',
  },
  {
    id: 'crystal',
    label: 'Crystal',
    description: 'A magical gemstone formation pulsing with arcane energy.',
    icon: GiCrystalize,
    iconColor: '#4fc3f7',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'small',
  },
  {
    id: 'custom',
    label: 'Custom Token',
    description: 'A generic token — rename it after placing on the map.',
    icon: FaDiceD20,
    iconColor: '#ff9800',
    category: 'object',
    tokenType: 'object',
    defaultSize: 'medium',
  },
];

// ── Combined registry ──────────────────────────────────────────────────────

export const ALL_PRESETS: TokenPreset[] = [...CREATURE_PRESETS, ...OBJECT_PRESETS];

/** Look up a preset by ID. */
export function getPresetById(id: string): TokenPreset | undefined {
  return ALL_PRESETS.find((p) => p.id === id);
}

// ── SVG data-URL helpers ───────────────────────────────────────────────────
//
// Convert a react-icons component to a `data:image/svg+xml;base64,...` URL
// that PixiJS can load as a texture via Assets.load().
//
// We render at a high internal resolution (256 px) so the icon remains crisp
// when PixiJS scales the sprite up to fill a grid cell.  The SVG only carries
// the icon paths on a transparent background — the coloured circle, border,
// and glow are painted by TokenSprite._render() using PixiJS Graphics so they
// match the token-panel circles exactly.

/**
 * Render a react-icons component to a high-resolution SVG data URL.
 *
 * The output is a 256 × 256 SVG containing only the icon paths on a
 * transparent background.  TokenSprite draws the coloured circle underneath
 * and clips the sprite to a circle mask, so the final result mirrors the
 * token-panel circles exactly.
 *
 * We preserve the original icon viewBox so coordinate systems don't shift.
 */
export function presetToImageUrl(preset: TokenPreset, size = 256): string {
  // Render the icon SVG element to a static markup string.
  const innerSvg = renderToStaticMarkup(
    createElement(preset.icon, { color: preset.iconColor, size }),
  );

  // react-icons uses fill="currentColor" / stroke="currentColor" on its paths.
  // PixiJS does not resolve CSS `color` inheritance when loading SVG textures,
  // so `currentColor` is treated as black.  We must replace every occurrence
  // with the literal hex colour so the paths render correctly on the canvas.
  const resolvedSvg = innerSvg
    .replace(/fill="currentColor"/g, `fill="${preset.iconColor}"`)
    .replace(/stroke="currentColor"/g, `stroke="${preset.iconColor}"`);

  // Extract the inner content of the <svg> element (paths / groups).
  const pathsMatch = resolvedSvg.match(/<svg[^>]*>([\s\S]*?)<\/svg>/);
  const inner = pathsMatch ? pathsMatch[1] : resolvedSvg;

  // Preserve the icon's original viewBox so paths render correctly.
  const viewBoxMatch = resolvedSvg.match(/viewBox="([^"]+)"/);
  const viewBox = viewBoxMatch ? viewBoxMatch[1] : `0 0 ${size} ${size}`;

  // Build a self-contained, high-resolution SVG with explicit fill/stroke colours.
  const wrapped = [
    `<svg xmlns="http://www.w3.org/2000/svg"`,
    ` width="${size}" height="${size}"`,
    ` viewBox="${viewBox}"`,
    ` fill="${preset.iconColor}"`,
    ` shape-rendering="geometricPrecision"`,
    ` text-rendering="optimizeLegibility"`,
    `>`,
    inner,
    `</svg>`,
  ].join('');

  // Base64-encode and return as a data URL.
  const b64 = btoa(unescape(encodeURIComponent(wrapped)));
  return `data:image/svg+xml;base64,${b64}`;
}

/**
 * Look up a preset by ID and return its high-resolution SVG data URL,
 * or null if the preset is not found.
 */
export function getPresetImageUrl(presetId: string, size = 256): string | null {
  const preset = getPresetById(presetId);
  if (!preset) return null;
  return presetToImageUrl(preset, size);
}
