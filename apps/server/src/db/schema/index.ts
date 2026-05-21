// ---------------------------------------------------------------------------
// Drizzle schema barrel — Milestones 1 + 2 + 3-4
// ---------------------------------------------------------------------------

// ── Milestone 1 ────────────────────────────────────────────────────────────
export { users } from './users.js';
export { campaigns } from './campaigns.js';
export { campaignPlayers } from './campaign-players.js';
export { characters } from './characters.js';
export { characterAbilityScores } from './character-ability-scores.js';
export { characterClasses } from './character-classes.js';

// ── Milestone 2 — SRD Reference Tables ─────────────────────────────────────
// SRD tables must be exported before character depth tables that reference them
export { srdClasses } from './srd-classes.js';
export { srdClassFeatures } from './srd-class-features.js';
export { srdSubclasses } from './srd-subclasses.js';
export { srdRaces } from './srd-races.js';
export { srdBackgrounds } from './srd-backgrounds.js';
export { srdSpells } from './srd-spells.js';
export { srdItems } from './srd-items.js';
export { srdFeats } from './srd-feats.js';
export { srdConditions } from './srd-conditions.js';

// ── Milestone 2 — Character Depth Tables ───────────────────────────────────
export { characterSkills } from './character-skills.js';
export { characterProficiencies } from './character-proficiencies.js';
export { characterCurrencies } from './character-currencies.js';
export { characterResources } from './character-resources.js';
export { characterSpells } from './character-spells.js';
export { characterSpellSlots } from './character-spell-slots.js';
export { characterItems } from './character-items.js';
export { characterFeatures } from './character-features.js';
export { characterAttacks } from './character-attacks.js';

// ── Milestones 3-4 (Map / VTT) ────────────────────────────────────────────
export { maps } from './maps.js';
export { mapTokens } from './map-tokens.js';
export { mapFogRegions } from './map-fog-regions.js';
export { mapWalls } from './map-walls.js';
export { lightSources } from './light-sources.js';
export { terrainZones } from './terrain-zones.js';

// ── DM Tools — Monster Bestiary ────────────────────────────────────────────
export { srdMonsters } from './srd-monsters.js';

// ── Milestone 5 (Custom Content / Shop) ──────────────────────────────────
export { campaignShops } from './campaign-shops.js';

// ── Content Library (5etools) ──────────────────────────────────────────────
export { campaignContent } from './campaign-content.js';
export { campaignContentSources } from './campaign-content-sources.js';

// ── Encounter Builder (Phase E) ───────────────────────────────────────────
export { encounters } from './encounters.js';
