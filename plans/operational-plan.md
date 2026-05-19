# Operational Plan — Closing All Remaining Gaps

**Date**: 2026-05-19
**Status**: Active
**Scope**: Everything identified in `5etools-gap-analysis.md` that is NOT yet addressed by the completed content system (`5etools-content-system.md` Phases 0-6)

---

## What's Done (not repeated here)

The 5etools Content System Phases 0-6 are **complete**:
- Parser library (18 files in `packages/shared/src/parsers/5etools/`)
- DB schema (`campaign_content` + `campaign_content_sources`)
- Server import engine with all endpoints
- Real-time sync via Socket.IO
- Client content library UI (browser, search, filters, detail panel, stat blocks)
- SRD seed from 5etools data
- Test campaign with 5 high-level characters

---

## Remaining Gaps — Organized by Work Stream

### Work Stream Overview

| # | Work Stream | Gap Analysis Refs | Priority | Effort |
|---|---|---|---|---|
| **WS-1** | Content Library Integration (Phase 7) | §3, §4, §7 | CRITICAL | Large |
| **WS-2** | Combat Engine | §1, §5, §6 | HIGH | Very Large |
| **WS-3** | Structured Entry Rendering | §3 (feature storage), §12 #20 | HIGH | Medium |
| **WS-4** | 2024 Rule Updates | §11 | MEDIUM | Medium |
| **WS-5** | DM Toolkit (Encounter Builder, Loot, References) | §9, §10, §12 #11-15 | MEDIUM | Large |
| **WS-6** | Campaign Options (Variant Rules) | §8 | MEDIUM | Medium |
| **WS-7** | Missing Content Categories | §9 | LOW-MEDIUM | Small-Medium |

---

## WS-1: Content Library Integration (Phase 7)

**Why**: The content library exists but nothing uses it. Character creation, level-up, spell management, and bestiary browsing all still use hardcoded data or raw SRD tables. This is the single highest-impact stream.

### WS-1.1: Content Pickers (foundation for everything else)

Create reusable picker components in `apps/client/src/components/content/pickers/`:

| Picker | Purpose | Content Type | Key Filters |
|---|---|---|---|
| `RacePicker.tsx` | Character creation race selection | `race` | Source, size |
| `ClassPicker.tsx` | Character creation / multiclass | `class` | Source |
| `SubclassPicker.tsx` | Level-up subclass selection | `subclass` | Parent class, source |
| `BackgroundPicker.tsx` | Character creation background | `background` | Source |
| `SpellPicker.tsx` | Spell selection (class-filtered) | `spell` | Class, level, school, concentration, ritual |
| `FeatPicker.tsx` | ASI/feat choice at level-up | `feat` | Prerequisites met |
| `ItemPicker.tsx` | Starting equipment, shop stock | `item`, `base_item` | Type, rarity, attunement |
| `OptionalFeaturePicker.tsx` | Invocations, Maneuvers, Metamagic, Fighting Styles | `optional_feature` | `featureType` code (EI, MV:B, MM, FS:F, etc.), prerequisites |

**Each picker must**:
1. Query campaign content first, SRD fallback if no campaign content for that type
2. Support search + type-specific filters
3. Show a detail panel on selection (spell card, stat block, etc.)
4. Return the selected entity for the parent form to consume
5. Be usable as a modal dialog or inline panel

**Dependencies**: Content library hooks (`useContentBrowse`) — already exist.

### WS-1.2: Character Creation Wizard Upgrade

Rewrite `CharacterCreateWizard.tsx` to use content pickers and auto-apply data from content library.

| Step | Current | Target |
|---|---|---|
| **Race** | Hardcoded `RACE_NAMES` | `RacePicker` → auto-apply: speed (all modes), size, darkvision, damage resistances/immunities, condition immunities, innate spellcasting (add to spell list), skill proficiencies, weapon/tool proficiencies, languages, creature type |
| **Class** | Hardcoded `CLASS_NAMES` | `ClassPicker` → auto-apply: hit die, saving throw proficiencies, armor/weapon/tool proficiencies, skill choices (N from list), starting equipment choices (A/B/C from `startingEquipment`), level-1 features, starting spells/cantrips (for casters) |
| **Subclass** | Not present | New step at appropriate level (class-dependent) using `SubclassPicker` |
| **Background** | SRD-only, skills-only | `BackgroundPicker` → auto-apply: 2 skill proficiencies, tool proficiency, language, starting equipment, background feature |
| **Equipment** | Text hint only | `ItemPicker` for starting equipment choices; items actually added to character inventory |
| **Abilities** | Working | Add Point Buy calculator (27-point system), keep Standard Array and Manual |
| **HP** | Not calculated | Auto-calculate: max hit die at level 1 + CON modifier |
| **Review** | Working | Show all auto-applied proficiencies, equipment, features |

**Files to modify**:
- `apps/client/src/pages/CharacterCreateWizard.tsx` — major rewrite
- `packages/shared/src/rules/` — add race/class data application logic

### WS-1.3: Level-Up System

Build a level-up flow (does not exist today).

| Component | Purpose |
|---|---|
| **Level-up trigger** | Button on character sheet, opens level-up wizard |
| **HP increase** | Roll or take average for new hit die + CON modifier |
| **ASI / Feat choice** | At class-defined levels (4/8/12/16/19 by default), present choice: +2 to one ability / +1 to two abilities / select a feat via `FeatPicker` |
| **Subclass selection** | At class-defined subclass level (3 for most, 1-2 for some), use `SubclassPicker` |
| **New class features** | Auto-grant features for the new level from content library class data |
| **Optional feature choices** | At levels defined by `optionalfeatureProgression`, present `OptionalFeaturePicker` with correct `featureType` filter |
| **Spell progression** | For casters: new spell slots auto-calculated, new spells known/prepared count updated, `SpellPicker` for new spells |
| **Resource scaling** | Update class resource maximums from `classTableGroups` (e.g., Superiority Dice count, Rage count, Sorcery Points) |
| **Proficiency bonus** | Auto-update based on total character level |
| **Multiclass validation** | Check ability score prerequisites from class data before allowing multiclass level |

**Files to create**:
- `apps/client/src/components/character/LevelUpWizard.tsx`
- `apps/client/src/hooks/useLevelUp.ts`
- `apps/server/src/modules/characters/level-up.service.ts` — server-side validation + application
- `packages/shared/src/rules/level-up.ts` — level-up calculation rules

### WS-1.4: Spell System Integration

Wire the spell system to use campaign content.

| Feature | Details |
|---|---|
| **Spell browser** | Replace current SRD spell list with campaign content + SRD fallback |
| **Spell slot calculation** | Auto-calculate from class data: full caster (Wizard/Cleric/etc), half caster (Paladin/Ranger), third caster (Eldritch Knight/Arcane Trickster), pact magic (Warlock), multiclass aggregation |
| **Prepared vs known** | Track per class rules: Wizards prepare from spellbook, Sorcerers know fixed list, Clerics prepare from full list |
| **Upcasting** | Display upcast damage/effects from spell `higherLevel` data |
| **Ritual casting** | Flag ritual spells, allow casting without slot expenditure for ritual casters |
| **Concentration tracking** | Maintain concentration status on character; auto-prompt CON save when taking damage (links to WS-2) |
| **Spell detail cards** | `SpellCard.tsx` component for rich spell display |

**Files to create/modify**:
- `apps/client/src/components/content/SpellCard.tsx` — new
- `apps/client/src/components/character/SpellManager.tsx` — new or major upgrade
- `packages/shared/src/rules/spellcasting.ts` — slot calculation, multiclass spell slots

### WS-1.5: Bestiary Integration

| Feature | Details |
|---|---|
| **Monster browser** | Campaign content monsters with CR/type/size filters |
| **Quick-add to map** | From bestiary → create token on active map |
| **Stat block rendering** | `StatBlockClassic.tsx` already exists — wire to content library data |
| **Encounter add** | Link bestiary to encounter builder (WS-5) |

### WS-1.6: Race Data Completeness

The seeder currently discards critical race data. Fix `seed-srd-from-5etools.ts` and `race-parser.ts`:

| Data to Add | Impact |
|---|---|
| Damage resistances | 37 races affected (Dwarf: poison, Tiefling: fire) |
| Innate spellcasting | 29 races + 51 subraces (Tiefling, Drow, High Elf) |
| Skill proficiencies | 58 races (Half-Orc: Intimidation, Half-Elf: 2 of choice) |
| Languages | All races (column exists, currently always `[]`) |
| Subraces | 98 subrace entries (column exists, currently always `[]`) |
| Weapon/tool proficiencies | Dwarf, Elf weapon proficiencies |
| Multi-modal speed | fly/swim/climb for Aarakocra, Triton, etc. |
| Creature type | 39 races (Fey, Construct, Undead variants) |
| Damage/condition immunities | Elf: sleep, Warforged: disease |

**Files to modify**:
- `packages/shared/src/parsers/5etools/race-parser.ts` — extract all missing fields
- `apps/server/src/db/seed/seed-srd-from-5etools.ts` — store extracted fields
- `apps/server/src/db/schema/srd-races.ts` — add columns if needed (or store in existing JSONB)

### WS-1.7: Class Feature Enrichment

Fix the class feature storage gap (the "single largest gap" per gap analysis):

| Gap | Fix |
|---|---|
| Flat `text` column losing structure | Store `entries[]` as structured JSONB alongside flat text |
| Missing `source`/`srd` flags | Add to parser + seed |
| Missing `isClassFeatureVariant` | Add TCE optional replacement feature flag |
| Missing `header` hierarchy | Store sub-feature nesting level |
| Missing feature choices | Parse `type: "options"` → link to optional features |
| Missing `optionalfeatureProgression` | Store on class record; drive level-up picker |
| Missing `classTableGroups` | Store resource scaling tables on class record |
| Missing `multiclassing` requirements | Store prerequisites + proficienciesGained on class record |
| Missing `startingEquipment` | Store A/B/C equipment choice structure on class record |

**Files to modify**:
- `packages/shared/src/parsers/5etools/class-parser.ts` — extract all missing fields
- `apps/server/src/db/seed/seed-srd-from-5etools.ts` — store all extracted fields
- `apps/server/src/db/schema/srd-classes.ts` — enrich schema or add JSONB metadata

### WS-1.8: Conditions Integration

- Condition tooltips in combat tracker and character sheet pull from campaign content
- Effect tracking based on condition mechanical `effects` JSON (display → enforcement is WS-2)

---

## WS-2: Combat Engine

**Why**: Combat is the core gameplay loop. Currently all resolution is manual: no attack rolls against AC, no damage application, no death save automation, no condition enforcement.

### WS-2.1: Attack Resolution System

**Server-side** (`apps/server/src/modules/realtime/` or new `combat/` module):

| Feature | Implementation |
|---|---|
| **Roll attack** | d20 + attack bonus vs target AC; account for advantage/disadvantage |
| **Apply damage** | Deduct from temp HP first, then current HP; respect resistances/vulnerabilities/immunities |
| **Critical hits** | Natural 20 = double damage dice |
| **Miss/hit broadcast** | Socket event with roll result, target, outcome |

**Shared types** (`packages/shared/src/types/combat.ts`):

```typescript
interface AttackRoll {
  attackerId: string;
  targetId: string;
  attackBonus: number;
  damageExpression: string;
  damageType: string;
  advantageState: 'normal' | 'advantage' | 'disadvantage';
  isCritical?: boolean;
}

interface AttackResult {
  roll: number;
  total: number;
  targetAC: number;
  hit: boolean;
  critical: boolean;
  damage?: { total: number; type: string; applied: number };
}
```

**Socket events**:
- `combat:attack_roll` (C→S) — player/DM initiates attack
- `combat:attack_result` (S→C) — broadcast result to session
- `combat:damage_applied` (S→C) — HP change on target token

### WS-2.2: Death Saving Throws

| Feature | Rule |
|---|---|
| Auto-prompt | When a creature starts its turn at 0 HP, auto-prompt a death save |
| Roll resolution | d20 ≥ 10 = success, < 10 = failure |
| Natural 1 | Counts as 2 failures |
| Natural 20 | Regain 1 HP, reset death saves |
| 3 successes | Stabilize (unconscious but stable) |
| 3 failures | Dead |
| Damage at 0 HP | Each hit = 1 failure; critical = 2 failures |
| Massive damage | If remaining damage ≥ max HP, instant death |

**Files to create/modify**:
- `packages/shared/src/rules/death-saves.ts` — pure logic
- Server: auto-trigger via combat turn advancement socket event
- Client: death save roll UI in initiative tracker

### WS-2.3: Concentration Checks

| Trigger | Rule |
|---|---|
| Caster takes damage | DC = max(10, damage ÷ 2); CON saving throw |
| Caster incapacitated | Concentration automatically broken |
| Caster casts another concentration spell | Previous concentration dropped |

**Implementation**:
- Track concentration status as a character flag (spell ID + caster ID)
- On `combat:damage_applied` event, if target is concentrating → auto-prompt CON save
- On failed save → emit `combat:concentration_broken` event
- Client: visual indicator on concentrating caster token

### WS-2.4: Condition Effect Enforcement

All 15 conditions have `effects` JSON in the DB. Build an enforcement layer:

| Condition | Mechanical Effects to Enforce |
|---|---|
| **Blinded** | Disadvantage on attacks; attacks against have advantage |
| **Charmed** | Can't attack charmer; charmer has advantage on social checks |
| **Deafened** | Auto-fail hearing-based checks |
| **Frightened** | Disadvantage on checks/attacks while source visible; can't move closer |
| **Grappled** | Speed = 0 |
| **Incapacitated** | Can't take actions or reactions |
| **Invisible** | Advantage on attacks; attacks against have disadvantage |
| **Paralyzed** | Incapacitated + auto-fail STR/DEX saves + melee hits auto-crit |
| **Petrified** | As Paralyzed + resistance to all damage + immune to poison/disease |
| **Poisoned** | Disadvantage on attacks and ability checks |
| **Prone** | Disadvantage on attacks; melee against has advantage; ranged against has disadvantage |
| **Restrained** | Speed = 0; disadvantage on attacks; attacks against have advantage; disadvantage on DEX saves |
| **Stunned** | Incapacitated + auto-fail STR/DEX saves |
| **Unconscious** | Incapacitated + drop what held + Prone + auto-fail STR/DEX saves + melee auto-crit |

**Architecture**:
- `packages/shared/src/rules/conditions.ts` — pure functions: `getAttackModifiers(conditions[])`, `getSaveModifiers(conditions[])`, `getSpeedModifier(conditions[])`, `canTakeActions(conditions[])`
- Combat engine calls these before resolving any roll
- Client shows active modifiers in dice roll UI

### WS-2.5: Turn-Based Movement (optional, medium priority)

- Enforce speed limit per turn based on character speed and active conditions
- Dash action doubles available movement
- Difficult terrain costs double
- Track remaining movement in combat state

### WS-2.6: Opportunity Attacks (optional, medium priority)

- Detect when a token moves out of a hostile creature's reach
- Prompt reaction from the creature whose reach was exited
- Disengage action suppresses opportunity attacks

---

## WS-3: Structured Entry Rendering

**Why**: All class features, race traits, spell descriptions, and monster abilities are stored as flat text. 5etools data has rich structured entries with dice references, cross-links, tables, and nested lists. Losing this structure degrades every piece of content display.

### WS-3.1: Rich Entry Renderer

Create a React component that renders 5etools `entries[]` structures:

| Entry Type | Rendering |
|---|---|
| `string` | Paragraph text |
| `{ type: "entries" }` | Nested section with header |
| `{ type: "list" }` | Bullet list |
| `{ type: "table" }` | HTML table |
| `{ type: "item" }` | Definition item (bold name + description) |
| `{ type: "inset" }` | Indented callout box |
| `{ type: "options" }` | Feature choice list |
| `{@spell X}` | Link to spell (clickable, opens SpellCard) |
| `{@damage NdN}` | Highlighted damage expression (clickable to roll) |
| `{@hit +N}` | Attack bonus badge |
| `{@dc N}` | DC badge |
| `{@condition X}` | Condition link with tooltip |
| `{@item X}` | Item link |
| `{@creature X}` | Monster link |

**Files to create**:
- `apps/client/src/components/content/EntryRenderer.tsx` — recursive React component
- `apps/client/src/components/content/TagRenderer.tsx` — handles `{@tag}` inline markup
- `packages/shared/src/parsers/5etools/entries.ts` — upgrade `entriesToText()` to also support `entriesToStructured()` returning a JSON tree the renderer can consume

### WS-3.2: Store Structured Entries

Modify parsers and seed to preserve `entries[]` arrays as JSONB alongside flat text:

| Entity | Current Storage | Target |
|---|---|---|
| Class features | `text` column (flat string) | `text` + `entries_json` (JSONB) |
| Race traits | `traits: [{ name, description }]` | `traits: [{ name, description, entries }]` |
| Feat benefits | `benefits` JSON (flat) | `benefits` JSON + `entries` |
| Condition effects | `effects` JSON | Already structured — OK |

---

## WS-4: 2024 Rule Updates

**Why**: The app targets D&D 5e 2024 but several mechanics use 2014 rules.

### WS-4.1: Exhaustion (2024)

| 2014 | 2024 |
|---|---|
| 6-tier with escalating effects | Flat: -2 per level to d20 Tests, -5ft speed per level, death at 10 levels |

**Implementation**: Update `packages/shared/src/rules/` exhaustion logic + character sheet display.

### WS-4.2: Condition Updates (2024)

| Condition | 2024 Change |
|---|---|
| **Grappled** | + Disadvantage on attacks vs non-grappler |
| **Incapacitated** | + Concentration breaks, speechless, initiative disadvantage |
| **Invisible** | + Advantage on initiative |

**Implementation**: Update condition `effects` JSON in seed data + enforcement rules.

### WS-4.3: Bloodied Status

Track when HP ≤ half max HP. Display visual indicator on token and character sheet.

### WS-4.4: Heroic Inspiration (2024)

On natural 1 on d20 Test → automatically gain Heroic Inspiration. Schema field exists; enforce the mechanic in the dice engine.

### WS-4.5: Weapon Mastery (2024)

8 mastery properties: Cleave, Graze, Nick, Push, Sap, Slow, Topple, Vex.

| Property | Effect |
|---|---|
| **Cleave** | Excess damage carries to adjacent target |
| **Graze** | On miss, deal ability modifier damage |
| **Nick** | Extra attack with light weapon (no bonus action) |
| **Push** | Push target 10ft on hit |
| **Sap** | Target has disadvantage on next attack |
| **Slow** | Target speed reduced by 10ft |
| **Topple** | Target makes CON save or falls Prone |
| **Vex** | Next attack against same target has advantage |

**Implementation**: Store on weapon items; apply during attack resolution (WS-2).

---

## WS-5: DM Toolkit

### WS-5.1: Encounter Builder

| Feature | Details |
|---|---|
| **XP budget calculator** | Input party size + levels → calculate Easy/Medium/Hard/Deadly thresholds |
| **Monster search** | Search bestiary from campaign content, drag into encounter |
| **Auto-calculate difficulty** | Sum monster XP × group multiplier vs party budget |
| **2024 budget system** | XDMG encounter budget alternative |
| **Save/load encounters** | Store encounters per campaign |
| **Deploy to map** | Create tokens for all monsters on active map |

**Files to create**:
- `apps/server/src/modules/encounters/` — `encounters.routes.ts`, `encounters.service.ts`
- `apps/server/src/db/schema/encounters.ts` — encounter table
- `apps/client/src/pages/EncounterBuilderPage.tsx`
- `apps/client/src/components/encounters/` — EncounterBuilder, MonsterSlot, DifficultyMeter
- `packages/shared/src/rules/encounters.ts` — XP thresholds, multipliers

### WS-5.2: Loot Table Generator

| Feature | Details |
|---|---|
| **Roll on loot tables** | Individual treasure, hoard treasure (by CR tier) |
| **Gem/art object tables** | Roll for art/gem loot |
| **Magic item tables** | Roll for magic items by rarity |
| **Custom loot tables** | DM creates homebrew tables |
| **Distribute to players** | Add rolled loot to character inventories |

**Data source**: `loot.json` already parsed by content library. Build UI + rolling logic.

### WS-5.3: Actions Reference

Surface the 32 combat/exploration actions from `actions.json` as an in-game quick reference.

| Feature | Details |
|---|---|
| **Actions panel** | Sidebar/modal during combat showing available actions |
| **Action details** | Full mechanical description for each action |
| **Quick reference** | Categorized: Action, Bonus Action, Reaction, Free, Movement |
| **2024 actions** | Include Study, Influence (2024 additions) |

**Implementation**: Content library already stores actions. Build a dedicated `ActionsReference.tsx` component, accessible from combat tracker.

### WS-5.4: Languages Reference

Surface `languages.json` data (186 languages with speakers, scripts, type).

**Implementation**: Small reference table. Useful during character creation (language selection) and world-building.

### WS-5.5: Deities Reference

Surface `deities.json` data (563 deities with pantheons, domains, symbols).

**Implementation**: Reference browser. Useful for Cleric domain selection and world-building.

---

## WS-6: Campaign Options (Variant Rules)

**Why**: No campaign can currently enable/disable optional rules like Flanking, Gritty Realism, or Spell Points.

### WS-6.1: Campaign Settings Schema

Add a `campaign_settings` JSONB column to the `campaigns` table (or separate table):

```typescript
interface CampaignSettings {
  // Combat
  flanking: boolean;              // Advantage on melee from opposite sides
  diagonalMovement: 'standard' | 'alternating'; // 5ft vs 5/10/5/10
  massiveDamage: boolean;         // System Shock on big hits
  lingering_injuries: boolean;    // Wounds from massive damage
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
  pointBuy: boolean;              // Allow point buy in creation
  featsEnabled: boolean;          // Allow feats at ASI levels
  multiclassEnabled: boolean;     // Allow multiclassing

  // 2024 rules
  use2024Rules: boolean;          // Master toggle for 2024 rule updates
}
```

### WS-6.2: Campaign Settings UI

DM-only settings page accessible from campaign management.

### WS-6.3: Rules Engine Integration

Each variant rule affects specific mechanics:
- **Flanking** → WS-2 attack resolution (check token positions)
- **Rest variant** → rest mechanic (adjust duration/recovery)
- **Spell Points** → spell slot system (alternative resource pool)
- **Encumbrance** → inventory system (weight tracking + speed penalties)

---

## WS-7: Missing Content Categories

These are content types that have parsers but no dedicated UI or structured storage beyond the `campaign_content` JSONB table.

### WS-7.1: Already Handled by Content Library

These are importable and browsable via `ContentBrowser.tsx`:
- Optional Features (browsable, needs picker integration — WS-1.1)
- Actions (browsable, needs reference panel — WS-5.3)
- Deities (browsable, needs reference page — WS-5.5)
- Variant Rules (browsable, needs campaign settings link — WS-6)
- Conditions/Diseases (browsable, needs enforcement — WS-2.4)
- Rewards/Boons (browsable, usable as-is for DM reference)
- Traps & Hazards (browsable, usable as-is for DM reference)
- Vehicles (browsable, usable as-is for DM reference)
- Loot Tables (browsable, needs roller UI — WS-5.2)

### WS-7.2: Not Yet Parsed or Imported

| Category | File | Entries | Action Needed |
|---|---|---|---|
| Languages | `languages.json` | 186 | Create parser + add to content library import pipeline |
| Objects | `objects.json` | 37 | Create parser (AC/HP for siege weapons) |
| Bastions | `bastions.json` | 53 | Create parser (2024 DMG facility management) |
| Cults & Boons | `cultsboons.json` | 42 | Create parser (DM reference) |
| Skills (structured) | `skills.json` | 18 | Currently hardcoded in shared; consider importing for rich descriptions |

**Priority**: Languages = MEDIUM (needed for character creation), rest = LOW.

---

## Implementation Order

### Phase A: Foundation (WS-1.1, WS-1.6, WS-1.7, WS-3)

**Rationale**: Content pickers, race data, class feature enrichment, and structured rendering are prerequisites for everything else.

| Step | Task | Estimated Effort |
|---|---|---|
| A.1 | Fix race parser + seeder to capture all missing data (WS-1.6) | 1-2 days |
| A.2 | Enrich class parser + seeder with feature choices, progressions, multiclass data (WS-1.7) | 2-3 days |
| A.3 | Build `EntryRenderer.tsx` + `TagRenderer.tsx` (WS-3.1) | 2-3 days |
| A.4 | Store structured entries alongside flat text (WS-3.2) | 1 day |
| A.5 | Build all 8 content pickers (WS-1.1) | 3-4 days |
| A.6 | Build `SpellCard.tsx` + `ClassDetail.tsx` (missing Phase 4 components) | 1-2 days |

**Build gate**: All three packages must build + typecheck + lint after each step.

### Phase B: Character Lifecycle (WS-1.2, WS-1.3, WS-1.4)

**Rationale**: Character creation and level-up are the most impactful user-facing features.

| Step | Task | Estimated Effort |
|---|---|---|
| B.1 | Rewrite character creation wizard with content pickers (WS-1.2) | 4-5 days |
| B.2 | Build level-up wizard (WS-1.3) | 4-5 days |
| B.3 | Build spell system integration (WS-1.4) | 3-4 days |
| B.4 | Build bestiary integration with quick-add-to-map (WS-1.5) | 2 days |

**Build gate**: Full build + typecheck + lint after each step. Manual test with test campaign characters.

### Phase C: Combat Engine (WS-2)

**Rationale**: Combat automation is the largest remaining gap but requires Phase A/B data foundation.

| Step | Task | Estimated Effort |
|---|---|---|
| C.1 | Define shared combat types + socket events (WS-2.1 types) | 1 day |
| C.2 | Build attack resolution engine (WS-2.1) | 3-4 days |
| C.3 | Build death save automation (WS-2.2) | 1-2 days |
| C.4 | Build concentration check system (WS-2.3) | 1-2 days |
| C.5 | Build condition effect enforcement (WS-2.4) | 3-4 days |
| C.6 | Turn-based movement enforcement (WS-2.5) — optional | 2-3 days |
| C.7 | Opportunity attack detection (WS-2.6) — optional | 2 days |

**Build gate**: Full build + typecheck + lint after each step. Test with combat scenarios in test campaign.

### Phase D: 2024 Rules + Campaign Options (WS-4, WS-6)

| Step | Task | Estimated Effort |
|---|---|---|
| D.1 | Update exhaustion to 2024 rules (WS-4.1) | 1 day |
| D.2 | Update condition effects for 2024 (WS-4.2) | 1 day |
| D.3 | Add Bloodied status (WS-4.3) | 0.5 day |
| D.4 | Heroic Inspiration on nat 1 (WS-4.4) | 0.5 day |
| D.5 | Weapon Mastery properties (WS-4.5) | 2-3 days |
| D.6 | Campaign settings schema + UI (WS-6.1, WS-6.2) | 2 days |
| D.7 | Wire variant rules to mechanics (WS-6.3) | 3-4 days |

### Phase E: DM Toolkit (WS-5)

| Step | Task | Estimated Effort |
|---|---|---|
| E.1 | Actions reference panel (WS-5.3) | 1-2 days |
| E.2 | Encounter builder (WS-5.1) | 4-5 days |
| E.3 | Loot table generator (WS-5.2) | 2-3 days |
| E.4 | Languages reference (WS-5.4) | 0.5 day |
| E.5 | Deities reference (WS-5.5) | 0.5 day |

### Phase F: Remaining Content Categories (WS-7.2)

| Step | Task | Estimated Effort |
|---|---|---|
| F.1 | Languages parser + import | 0.5 day |
| F.2 | Objects parser | 0.5 day |
| F.3 | Bastions parser (2024 DMG) | 1-2 days |
| F.4 | Cults & Boons parser | 0.5 day |

---

## Dependency Graph

```
Phase A (Foundation)
  ├─ A.1 Race data ──────────────────────┐
  ├─ A.2 Class feature enrichment ───────┤
  ├─ A.3 Entry renderer ─────────────────┤
  ├─ A.4 Structured entry storage ───────┤
  │       (depends on A.3)               │
  ├─ A.5 Content pickers ───────────────→│ Phase B (Character Lifecycle)
  │       (depends on A.1, A.2)          │   ├─ B.1 Char creation (depends on A.*)
  └─ A.6 SpellCard + ClassDetail ────────┤   ├─ B.2 Level-up (depends on A.*, B.1)
                                         │   ├─ B.3 Spell system (depends on A.5, A.6)
                                         │   └─ B.4 Bestiary (depends on A.5)
                                         │
                                         ├─→ Phase C (Combat Engine)
                                         │     ├─ C.1 Types (independent)
                                         │     ├─ C.2 Attack resolution (depends on C.1)
                                         │     ├─ C.3 Death saves (depends on C.1)
                                         │     ├─ C.4 Concentration (depends on C.2, B.3)
                                         │     ├─ C.5 Condition enforcement (depends on C.1, A.1)
                                         │     ├─ C.6 Movement (depends on C.1) [optional]
                                         │     └─ C.7 Opportunity attacks (depends on C.6) [optional]
                                         │
Phase D (2024 Rules + Settings)          │
  ├─ D.1-D.4 Rule updates ──────────────┤ (can parallel with Phase C)
  ├─ D.5 Weapon mastery (depends on C.2) │
  └─ D.6-D.7 Campaign settings ─────────┘
                                         
Phase E (DM Toolkit)                      (can parallel with Phase C/D)
  ├─ E.1 Actions reference (independent)
  ├─ E.2 Encounter builder (depends on B.4 bestiary)
  ├─ E.3 Loot generator (independent)
  └─ E.4-E.5 References (independent)

Phase F (Content Categories)              (independent, can happen anytime)
```

---

## ETAP Mapping

This operational plan supersedes the original ETAP structure from `dndapka-roadmap.md`:

| Original ETAP | Operational Plan Coverage |
|---|---|
| ETAP 1 (Critical bugs) | ✅ Complete |
| ETAP 2 (5.5e compliance) | Dissolved → WS-4 (2024 Rules) |
| ETAP 3 (Character creator) | Phase B.1 (WS-1.2) |
| ETAP 4 (Character sheet) | Phase B.2 (WS-1.3) + Phase B.3 (WS-1.4) |
| ETAP 5 (Spells) | Phase B.3 (WS-1.4) |
| ETAP 6 (Multiclassing) | Phase B.1/B.2 (multiclass in creation + level-up) |
| ETAP 7 (Map/tokens) | Phase C.5-C.7 (combat on map) |
| ETAP 8 (DM Tools) | Phase E (WS-5) + Phase B.4 (WS-1.5) |
| ETAP 9 (Summons) | Not in scope — defer to post-Phase E |
| ETAP 10 (Nice to have) | Phase E.3 (loot), Phase F (content categories) |
| Content Library Phase 7 | Phases A + B (WS-1 integration) |

---

## Total Effort Estimate

| Phase | Effort |
|---|---|
| Phase A: Foundation | 10-15 days |
| Phase B: Character Lifecycle | 13-16 days |
| Phase C: Combat Engine | 13-18 days |
| Phase D: 2024 Rules + Settings | 10-12 days |
| Phase E: DM Toolkit | 8-11 days |
| Phase F: Content Categories | 2-4 days |
| **Total** | **56-76 days** |

---

## Build Gate Checkpoints

After every step in every phase:

```bash
pnpm --filter @nomenomen/shared build
pnpm --filter @nomenomen/server build
pnpm --filter @nomenomen/client build
pnpm --filter @nomenomen/server typecheck
pnpm --filter @nomenomen/client typecheck
pnpm --filter @nomenomen/server lint
pnpm --filter @nomenomen/client lint
```

After any DB schema changes:
```bash
pnpm --filter @nomenomen/server db:migrate
```

---

## Risk Register

| Risk | Impact | Mitigation |
|---|---|---|
| Combat engine scope creep | High — could absorb all dev time | Ship WS-2.1-2.4 (core automation) first; WS-2.5-2.6 are explicitly optional |
| Race/class parser changes break existing seed data | Medium | Run full seed after parser changes; verify with test campaign |
| Structured entry renderer complexity | Medium — 5etools entry format is deeply recursive | Start with common types (entries, list, table, item); add exotic types incrementally |
| Level-up wizard complexity for multiclass | High — spell slot aggregation, feature overlap, prerequisite validation | Build single-class level-up first; add multiclass as a follow-up |
| Variant rules creating combinatorial explosion | Medium | Campaign settings are flags; each flag has a single, isolated code path |
| Performance of condition enforcement in combat | Low — condition checks are O(n) per combatant | Conditions are small arrays; compute on each roll, no caching needed |
