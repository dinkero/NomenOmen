# 5etools Rules Gap Analysis — NomenOmen VTT

**Date**: 2026-05-18
**5etools version**: v2.28.0
**Scope**: All 5etools data categories vs current app implementation

---

## Executive Summary

The app has strong foundations in **character management** (85%), **spellcasting** (90%), **dice rolling** (95%), **rest mechanics** (90%), and **map/VTT** (90%). The major gaps fall into three buckets:

1. **Rules automation** — combat resolution, condition effects, concentration checks, death saves
2. **Data completeness** — race features, class feature choices, subclass depth, variant rules
3. **Missing content categories** — actions reference, diseases, vehicles, traps, loot tables, deities, downtime, bastions

---

## Table of Contents

1. [Combat System Gaps](#1-combat-system-gaps)
2. [Character System Gaps](#2-character-system-gaps)
3. [Class & Subclass Feature Gaps](#3-class--subclass-feature-gaps)
4. [Race Data Gaps](#4-race-data-gaps)
5. [Condition & Disease Gaps](#5-condition--disease-gaps)
6. [Actions Reference (Missing Entirely)](#6-actions-reference-missing-entirely)
7. [Optional Features (Missing Entirely)](#7-optional-features-missing-entirely)
8. [Variant Rules (Missing Entirely)](#8-variant-rules-missing-entirely)
9. [Missing Content Categories](#9-missing-content-categories)
10. [Encounter & Exploration Gaps](#10-encounter--exploration-gaps)
11. [2024 Rules (XPHB/XDMG) Gaps](#11-2024-rules-xphbxdmg-gaps)
12. [Priority Matrix](#12-priority-matrix)

---

## 1. Combat System Gaps

**Current completeness: 65%**

### What IS implemented
- Initiative tracker (set, broadcast, in-memory persistence)
- Combat lifecycle (start/end via socket)
- Token HP management (current/max/temp, DM-controlled)
- Condition tracking (15 conditions, toggle, timed with round expiry)
- Action economy types (action/bonus_action/reaction — typed, client-local)
- Dice rolling (full expression engine, 3D dice, two-phase protocol)

### What is NOT implemented

| Gap | 5etools Data Available | Priority |
|-----|----------------------|----------|
| **Attack resolution (to-hit vs AC)** | Actions reference defines Attack action mechanics, weapon properties | HIGH |
| **Damage application to targets** | Monster/character HP tracked but no auto-deduction | HIGH |
| **Death saving throws** | Values tracked (0-3) but no auto-roll on turn at 0 HP, no auto-stabilize at 3 successes, no auto-death at 3 failures | HIGH |
| **Concentration checks on damage** | Concentration flag on spells exists but no forced CON save (DC 10 or half damage) | HIGH |
| **Condition mechanical effects** | All 15 conditions stored with structured `effects` JSON but not enforced (advantage/disadvantage on rolls, speed 0, auto-fail saves, etc.) | MEDIUM |
| **Opportunity attacks** | Not detected when tokens move out of reach | MEDIUM |
| **Turn-based movement enforcement** | Tokens can be moved freely; no speed limit per turn | MEDIUM |
| **Cover/line-of-sight bonuses** | Walls block vision for fog-of-war but no +2/+5 AC for half/three-quarters cover | LOW |
| **Two-weapon fighting** | No bonus action attack automation | LOW |
| **Grapple/Shove** | No contested check automation | LOW |

### Data available in 5etools but not used
- `actions.json`: 32 unique combat actions with full mechanical rules (Attack, Dash, Dodge, Disengage, Help, Hide, Ready, Grapple, Shove, etc.)
- Attack properties on items (finesse, heavy, light, reach, thrown, two-handed, versatile)
- Monster action entries with `attackBonus` and `damage` fields

---

## 2. Character System Gaps

**Current completeness: 85%**

### What IS implemented
- 6 ability scores with modifier calculation
- Proficiency bonus by level (auto-calculated)
- HP (max/current/temp), AC, speed, initiative
- Death saves (tracked, not automated)
- All 18 skills with proficiency/expertise
- Saving throw proficiencies
- Character classes (all 12 + Artificer) with multiclass support
- Spell slots (full/half/third/pact + multiclass aggregation)
- Features & resources with recharge tracking
- Inventory with SRD linking, attunement
- Currency (5 denominations with conversion)
- Attacks (data model, no resolution)
- Proficiencies (weapon/armor/tool/language)
- Character creation wizard

### What is NOT implemented

| Gap | 5etools Data Available | Priority |
|-----|----------------------|----------|
| **Ability Score Improvement automation** | Class features at levels 4/8/12/16/19 (varies by class) — 5etools marks these as features | HIGH |
| **Feat mechanical application** | 38 feats seeded with `benefits` JSON but not auto-applied to character stats | HIGH |
| **Hit dice tracking per class** | DB schema exists but spent dice not tracked during short rests | MEDIUM |
| **Multiclass proficiency gain rules** | 5etools encodes `proficienciesGained` per class (different from starting profs) | MEDIUM |
| **Encumbrance** | 5etools has item weights; variant rule defines speed penalties | LOW |
| **Attunement limit enforcement** | Items track `attuned` boolean but 3-item max not enforced | LOW |
| **Starting equipment choices** | 5etools has full A/B/C equipment choice structure per class; not imported | MEDIUM |
| **Point buy / standard array** | Variant rule exists in 5etools; no character creation option | LOW |

---

## 3. Class & Subclass Feature Gaps

**This is the single largest gap in the app.**

### What 5etools has per class (that the app lacks)

| Data | 5etools | App | Gap |
|------|---------|-----|-----|
| `optionalfeatureProgression` | When and how many options to choose (Fighting Styles at L1, Maneuvers at L3/7/10/15) | **Missing entirely** | CRITICAL |
| `featProgression` (2024) | Feat category + level progression | **Missing entirely** | HIGH |
| `classTableGroups` | Level-indexed resource scaling (Second Wind uses, Weapon Mastery count, cantrips known, spells known) | **Missing entirely** | HIGH |
| `multiclassing` requirements | `{ requirements: { or: [{ str: 13, dex: 13 }] }, proficienciesGained: {...} }` | **Missing entirely** | HIGH |
| `startingEquipment` | Rich A/B/C choice structure with item refs and gold alternative | **Missing entirely** | MEDIUM |
| `subclassTitle` | "Martial Archetype", "Arcane Tradition", etc. | **Missing** | LOW |
| Source/edition tracking | PHB vs XPHB, classic vs 2024 | **Missing** | MEDIUM |

### Class feature storage gaps

| Field | 5etools | App `class_features_ref` | Gap |
|-------|---------|-------------------------|-----|
| Description | Rich `entries[]` with nested objects, dice refs, cross-refs, option lists | Flat `text` column | MAJOR — loses all structure |
| `source` / `srd` flags | Per-feature SRD/basicRules booleans | **Missing** | Can't filter SRD content |
| `isClassFeatureVariant` | TCE optional replacement features | **Missing** | Can't distinguish base vs optional |
| `header` (hierarchy) | 1 = sub-feature, 2 = sub-sub-feature | **Missing** | Features rendered flat |
| Feature choices (`type: "options"`) | "Choose N from list" with refs to optional features | **Missing** | No choice system at all |
| ASI identification | Features that grant ASI/feat choice | No `isASI` flag | Can't programmatically identify ASI levels |

### Feature choice system (completely absent)

The app has **zero infrastructure** for:
- "Choose N from list" mechanics (Fighting Styles, Maneuvers, Eldritch Invocations, Metamagic)
- References to `optionalfeatures.json` data
- Feature replacement rules (swap a maneuver when you learn new ones)
- Level-gated feature unlocks

### Subclass gaps

5etools has full subclass objects with:
- Subclass-specific spellcasting (`casterProgression`, `cantripProgression`, `spellsKnownProgression`)
- `additionalSpells` (expanded spell lists)
- `subclassTableGroups` (spell slot tables for Eldritch Knight, Arcane Trickster)
- `optionalfeatureProgression` (subclass-specific choices)
- `subclassFeatures` (ordered feature list per level)

The app has a `subclasses_ref` table but it's thin — no spellcasting data, no resource progressions, no feature choice progressions.

---

## 4. Race Data Gaps

**Current completeness: 50% (data present but incomplete)**

### What the seeder imports
- Name, size (first value), walking speed, darkvision, ability bonuses
- Traits (flattened from `entries[]` to `[{ name, description }]`)

### What the seeder discards (despite 5etools having structured data)

| Feature | 5etools Coverage | App Status | Gap |
|---------|-----------------|------------|-----|
| **Damage resistances** | 37 races (e.g., Dwarf: poison, Tiefling: fire) | Not stored | **CRITICAL** |
| **Innate spellcasting** | 29 races + 51 subraces (Tiefling, Drow, High Elf, etc.) | Not stored | **CRITICAL** |
| **Skill proficiencies** | 58 races (Half-Orc: Intimidation, Half-Elf: 2 of choice) | Not stored | **HIGH** |
| **Languages** | Structured data for all races | Column exists, **always seeded as `[]`** | **HIGH** |
| **Subraces** | 98 subrace entries (Hill Dwarf, High Elf, Drow, etc.) | Column exists, **always seeded as `[]`** | **HIGH** |
| **Weapon proficiencies** | 5 races + 10 subraces (Dwarf, Elf weapons) | Not stored | MEDIUM |
| **Tool proficiencies** | 10 races (Dwarf: smith/brewer/mason choice) | Not stored | MEDIUM |
| **Multi-modal speed** | fly/swim/climb for Aarakocra, Triton, etc. | Single integer (walk only) | MEDIUM |
| **Creature type** | 39 races (Fey, Construct, Undead variants) | Not stored | MEDIUM |
| **Damage immunities** | 5 races | Not stored | MEDIUM |
| **Condition immunities** | 7 races (Elf: sleep, Warforged: disease) | Not stored | MEDIUM |
| **Size choice** | Newer races: `["S","M"]` | Single string | LOW |
| **Trait tags** | 83 races (Natural Weapon, Powerful Build, Magic Resistance) | Not stored | LOW |
| **Age/height/weight** | 66 races with age, 35 with height/weight | Not stored | LOW (flavor) |

### Impact
Character creation for races like Tiefling, Drow, Half-Elf, and Half-Orc is significantly degraded. Players must manually track resistances, innate spells, and skill proficiencies that should be auto-applied.

---

## 5. Condition & Disease Gaps

### Conditions: Complete but not enforced

All 15 standard conditions are seeded with structured `effects` JSON, but the effects are **display-only**. The app does not:
- Grant advantage/disadvantage on rolls based on active conditions
- Set speed to 0 for Grappled/Restrained/Paralyzed/Petrified/Stunned/Unconscious
- Auto-fail STR/DEX saves for Paralyzed/Petrified/Stunned/Unconscious
- Make melee hits auto-crit against Paralyzed/Unconscious targets
- Block actions for Incapacitated creatures

### Diseases: Not structured

5etools has **28 diseases** with full mechanics (DCs, damage, ability score reductions, exhaustion progression, cure conditions). The content library imports them as raw JSON blobs, but they lack the structured `effects` field that the 15 core conditions have. No disease tracking on characters.

### Statuses not tracked

| Status | Source | Effect | App Status |
|--------|--------|--------|------------|
| **Bloodied** | XPHB 2024 | HP <= half max | Not tracked |
| **Concentration** | PHB/XPHB | Maintaining spell; break on damage/incapacitated | Tracked as spell flag, not as character status |
| **Surprised** | PHB/XPHB | Disadvantage on initiative (2024) / Can't act first round (2014) | Not tracked |

---

## 6. Actions Reference (Missing Entirely)

5etools `actions.json` defines **32 unique combat/exploration actions** with full mechanical rules. The app has **no actions reference system**.

### Actions with mechanical rules that should be surfaced

| Action | Type | Key Mechanic |
|--------|------|-------------|
| **Attack** | Action | Make melee/ranged attack; Extra Attack; equip/unequip weapon per attack (2024) |
| **Cast a Spell / Magic** | Action | Casting time rules, longer spells need concentration + action each turn |
| **Dash** | Action | Extra movement = speed |
| **Disengage** | Action | No opportunity attacks for rest of turn |
| **Dodge** | Action | Attacks against have disadvantage; advantage on DEX saves |
| **Help** | Action | Give ally advantage on check or attack roll |
| **Hide** | Action | DC 15 Stealth (2024); gain Invisible condition |
| **Ready** | Action | Hold action for trigger; readied spells need concentration |
| **Search** | Action | Perception/Investigation/Survival check |
| **Study** | Action (2024) | Arcana/History/Investigation/Nature/Religion recall |
| **Influence** | Action (2024) | Social interaction: Deception/Intimidation/Performance/Persuasion |
| **Grapple** | Special | Athletics vs Athletics/Acrobatics; target gets Grappled condition |
| **Shove** | Special | Athletics vs Athletics/Acrobatics; Prone or push 5ft |
| **Opportunity Attack** | Reaction | Melee attack when creature leaves reach |
| **Two-Weapon Fighting** | Bonus Action | Extra attack with Light weapon |
| **Stabilize** | Action | DC 10 Medicine on creature at 0 HP |

### DMG variant actions (also missing)
- **Disarm** — contested weapon attack to force item drop
- **Climb onto Bigger Creature** — Athletics/Acrobatics contest; advantage on attacks
- **Mark** — advantage on opportunity attacks against marked target
- **Overrun** — Athletics contest to move through hostile space
- **Tumble** — Acrobatics contest to move through hostile space
- **Shove Aside** — push target sideways instead of away

---

## 7. Optional Features (Missing Entirely)

5etools `optionalfeatures.json` defines **213 class-specific feature choices**. The app has no optional features table, no choice UI, and no way to present these during level-up.

| Category | Code | Count | Class |
|----------|------|-------|-------|
| Eldritch Invocations | `EI` | 82 | Warlock |
| Battle Master Maneuvers | `MV:B` | 43 | Fighter (Battle Master) |
| Metamagic Options | `MM` | 20 | Sorcerer |
| Elemental Disciplines | `ED` | 17 | Monk (Way of Four Elements) |
| Artificer Infusions | `AI` | 16 | Artificer |
| Fighting Styles (Fighter) | `FS:F` | 11 | Fighter |
| Arcane Shot Options | `AS` | 8 | Fighter (Arcane Archer) |
| Fighting Styles (Ranger) | `FS:R` | 7 | Ranger |
| Fighting Styles (Paladin) | `FS:P` | 7 | Paladin |
| Rune Knight Runes | `RN` | 6 | Fighter (Rune Knight) |
| Pact Boons | `PB` | 4 | Warlock |

### Key data per optional feature
- Prerequisites (level, spell, pact, item requirements)
- Resource consumption (Superiority Die, Sorcery Points, Arcane Shot)
- Granted spells (54 features grant additional spells)
- SRD flags for filtering

---

## 8. Variant Rules (Missing Entirely)

5etools `variantrules.json` defines **76 variant/optional rules** across combat, healing, magic, character creation, skills, downtime, social, and exploration. The app has none of these as configurable campaign options.

### High-value variant rules for a VTT

| Rule | Source | What it does |
|------|--------|-------------|
| **Flanking** | DMG | Advantage on melee attacks from opposite sides |
| **Gritty Realism** | DMG | Short rest = 8 hours, long rest = 7 days |
| **Spell Points** | DMG | Replace spell slots with point pool |
| **Hero Points** | DMG | Spendable d6 bonuses |
| **Encumbrance** | PHB | Detailed weight tracking with speed penalties |
| **Injuries** | DMG | Lingering wounds from massive damage |
| **Massive Damage** | DMG | System Shock on big hits |
| **Diagonal Movement** | DMG | 5ft/10ft alternating diagonals |
| **Point Buy** | PHB | 27-point ability score purchase system |
| **Proficiency Dice** | DMG | Replace flat bonus with die roll |
| **Cleaving Through Creatures** | DMG | Excess melee damage carries to adjacent targets |

### Downtime activities (22 total)

**DMG downtime (9):** Building a Stronghold, Carousing, Crafting a Magic Item, Gaining Renown, Sacred Rites, Running a Business, Selling Magic Items, Sowing Rumors, Training to Gain Levels

**XGE downtime (13):** Buying Magic Items, Carousing (revised), Crafting, Crime, Gambling, Pit Fighting, Relaxation, Religious Service, Research, Scribing Spell Scrolls, Selling Magic Items, Training, Work

---

## 9. Missing Content Categories

These 5etools data categories have **no representation in the app** (no DB table, no API, no UI):

| Category | File | Entries | VTT Priority | Description |
|----------|------|---------|-------------|-------------|
| **Actions** | `actions.json` | 32 unique | HIGH | Combat/exploration action reference |
| **Optional Features** | `optionalfeatures.json` | 213 | HIGH | Class feature choices (Invocations, Maneuvers, Metamagic) |
| **Languages** | `languages.json` | 186 | MEDIUM | Standard/exotic/rare/secret languages with speakers and scripts |
| **Loot Tables** | `loot.json` | 100+ tables | MEDIUM | Individual/hoard/gem/art/magic item random generation |
| **Deities** | `deities.json` | 563 | MEDIUM | Pantheons, domains, symbols — useful for Cleric domain selection |
| **Rewards** | `rewards.json` | 272 | MEDIUM | Blessings, Boons, Charms, Curses, Draconic Gifts |
| **Traps & Hazards** | `trapshazards.json` | 110 | LOW-MEDIUM | Simple/complex traps, environmental hazards |
| **Vehicles** | `vehicles.json` | 39 + 31 upgrades | LOW | Ships, war machines, spelljammers |
| **Objects** | `objects.json` | 37 | LOW | Siege weapons, destructible objects with AC/HP |
| **Bastions** | `bastions.json` | 53 facilities | LOW | 2024 DMG bastion facilities |
| **Cults & Boons** | `cultsboons.json` | 30 cults + 12 boons | LOW | DM reference for cult organizations |
| **Psionics** | `psionics.json` | 52 | VERY LOW | UA playtest content, never officially published |

### Content library parsers that exist but have no dedicated UI

The content library already has parsers for some of these (optional_feature, deity, action, variant_rule, vehicle, trap_hazard, reward, loot_table), but they import into the generic `campaign_content` JSONB blob with no structured schema or dedicated browsing UI.

---

## 10. Encounter & Exploration Gaps

### Encounter building (not implemented)

5etools + DMG provide:
- XP thresholds per character level (Easy/Medium/Hard/Deadly)
- Monster XP by CR
- Encounter multipliers for group size
- Random encounter tables per environment
- 2024 XDMG encounter budget system

The app has: **Nothing.** No encounter builder, no CR calculator, no XP budget tool, no random encounter generator.

### Exploration rules (not implemented)

Available in 5etools variant rules but not in the app:
- Travel pace (fast/normal/slow) with stealth/perception modifiers
- Navigation checks (Survival)
- Foraging (Survival)
- Weather tables
- Lighting rules (bright/dim/darkness) — partially implemented via light sources on maps, but no mechanical effect on Perception/Stealth
- Terrain types (difficult terrain costs double movement) — terrain zones exist on map but no movement cost enforcement

### Social interaction (not implemented)

5etools 2024 adds the **Influence** action and **Study** action with structured skill-to-purpose mappings. The app has chat and dice rolling but no structured social encounter tools.

---

## 11. 2024 Rules (XPHB/XDMG) Gaps

The app is nominally targeting D&D 5e 2024 but many implementations use 2014 rules:

| Rule | 2014 (PHB) | 2024 (XPHB) | App Status |
|------|-----------|-------------|------------|
| **Exhaustion** | 6-tier system (speed halved → death) | Flat -2 per level to d20 tests, -5ft speed per level, death at 10 | Uses **2014** |
| **Grappled** | Speed 0 only | + disadvantage on attacks vs non-grappler | Uses **2014** |
| **Incapacitated** | Can't take actions/reactions | + concentration breaks, speechless, initiative disadvantage | Uses **2014** |
| **Invisible** | Advantage on attacks, disadvantage on attacks against | + advantage on initiative | Uses **2014** |
| **Hide** | DM-set DC Stealth | Fixed DC 15 Stealth; gain Invisible condition | Uses **2014** |
| **Surprised** | Can't move/act/react first turn | Disadvantage on initiative roll | Uses **2014** |
| **Bloodied** | Doesn't exist | Status at <= half HP | **Not tracked** |
| **Heroic Inspiration** | DM-granted | Auto on natural 1 | Schema exists, mechanic not enforced |
| **Weapon Mastery** | Doesn't exist | Per-weapon special properties (Cleave, Graze, Nick, Push, Sap, Slow, Topple, Vex) | **Not implemented** |
| **Bastions** | Doesn't exist | Full facility management subsystem | **Not implemented** |
| **Crafting** (revised) | Basic DMG rules | Expanded in XDMG | **Not implemented** |

---

## 12. Priority Matrix

### CRITICAL (blocks core gameplay loops)

| # | Gap | Effort | Impact |
|---|-----|--------|--------|
| 1 | **Class feature choice system** (Optional Features + progression) | Large | Players can't select Fighting Styles, Maneuvers, Invocations, Metamagic during level-up |
| 2 | **Race data completeness** (resistances, innate spells, proficiencies, languages, subraces) | Medium | Character creation produces incomplete characters for most races |
| 3 | **Actions reference** (combat action rules) | Small-Medium | No in-game reference for what actions are available during combat |

### HIGH (significantly degrades experience)

| # | Gap | Effort | Impact |
|---|-----|--------|--------|
| 4 | **Attack resolution** (to-hit rolls, damage application) | Large | All combat resolution is manual |
| 5 | **Death saving throw automation** | Small | Must be manually tracked at 0 HP |
| 6 | **Concentration check automation** | Small | Must be manually tracked when concentrating caster takes damage |
| 7 | **ASI/Feat automation at level-up** | Medium | No UI to choose ASI or feat at appropriate levels |
| 8 | **Resource progression tables** (cantrips known, spells known, class resource scaling) | Medium | No way to know how many maneuvers/invocations/cantrips you should have at level N |
| 9 | **Subclass spellcasting data** (Eldritch Knight, Arcane Trickster slot tables) | Medium | Third-caster subclasses can't auto-calculate spell slots |
| 10 | **Condition effect enforcement** | Large | Conditions displayed but have no mechanical effect on rolls |

### MEDIUM (valuable but not blocking)

| # | Gap | Effort | Impact |
|---|-----|--------|--------|
| 11 | Loot table generator | Medium | DM must manually create treasure |
| 12 | Encounter builder (XP budget, CR calculator) | Medium | DM must manually balance encounters |
| 13 | Languages reference | Small | Incomplete character creation |
| 14 | Deities reference | Small | Cleric domain selection lacks context |
| 15 | Variant rules as campaign options | Medium | Can't enable flanking, gritty realism, etc. per campaign |
| 16 | 2024 rule updates (Exhaustion, Grappled, etc.) | Medium | Rules don't match current PHB |
| 17 | Starting equipment choices | Medium | No equipment selection during character creation |
| 18 | Multiclassing prerequisites + proficiency gain data | Small | Stored in shared rules but not in class reference data |
| 19 | Rewards/Boons/Blessings | Small | DM tool for supernatural gifts |
| 20 | Structured entry rendering | Large | All feature descriptions are flat text, losing dice refs, cross-links, tables |

### LOW (nice-to-have)

| # | Gap | Effort | Impact |
|---|-----|--------|--------|
| 21 | Traps & hazards reference | Small | DM reference tool |
| 22 | Vehicles | Small | Niche campaign use |
| 23 | Objects (siege weapons) | Small | Niche combat use |
| 24 | Bastions (2024 DMG) | Large | Entirely new subsystem |
| 25 | Downtime activities | Medium | Between-session gameplay |
| 26 | Weapon Mastery (2024) | Medium | New combat mechanic |
| 27 | Cults & Boons | Small | DM reference |
| 28 | Psionics | Tiny | UA content, not official |

---

## Appendix A: 5etools Data File Inventory

| File | Entries | DB Table | API | UI | Content Library Parser |
|------|---------|----------|-----|-----|----------------------|
| `spells/*.json` | ~339 SRD | `srd_spells` | Yes | Yes | Yes |
| `bestiary/*.json` | ~300+ SRD | `srd_monsters` | Yes | Yes | Yes |
| `items.json` + `items-base.json` | ~566 SRD | `srd_items` | Yes | Yes | Yes |
| `class/*.json` | 12 SRD classes | `classes_ref` | Yes | Yes | Yes |
| `class/*.json` (features) | ~hundreds | `class_features_ref` | Yes | Partial | Yes |
| `class/*.json` (subclasses) | ~50+ SRD | `subclasses_ref` | Yes | Partial | Yes |
| `races.json` | 9 SRD + 98 subraces | `races_ref` | Yes | Yes | Yes |
| `backgrounds.json` | ~16 seeded | `backgrounds_ref` | Yes | Yes | Yes |
| `feats.json` | ~17 SRD | Feats table | Yes | Yes | Yes |
| `conditionsdiseases.json` | 15 conditions + 28 diseases | Conditions table | Yes | Yes | Partial |
| `optionalfeatures.json` | 213 | **None** | **No** | **No** | Yes (parser exists) |
| `actions.json` | 32 unique | **None** | **No** | **No** | Yes (parser exists) |
| `variantrules.json` | 76 rules | **None** | **No** | **No** | Yes (parser exists) |
| `deities.json` | 563 | **None** | **No** | **No** | Yes (parser exists) |
| `languages.json` | 186 | **None** | **No** | **No** | **No** |
| `loot.json` | 100+ tables | **None** | **No** | **No** | Yes (parser exists) |
| `rewards.json` | 272 | **None** | **No** | **No** | Yes (parser exists) |
| `trapshazards.json` | 110 | **None** | **No** | **No** | Yes (parser exists) |
| `vehicles.json` | 70 | **None** | **No** | **No** | Yes (parser exists) |
| `objects.json` | 37 | **None** | **No** | **No** | **No** |
| `bastions.json` | 53 | **None** | **No** | **No** | **No** |
| `cultsboons.json` | 42 | **None** | **No** | **No** | **No** |
| `psionics.json` | 52 | **None** | **No** | **No** | **No** |
| `skills.json` | 18 unique | **None** (hardcoded in shared) | **No** | **No** | **No** |

## Appendix B: Seeder Gaps (seed-srd-from-5etools.ts)

The 5etools seeder (`apps/server/src/db/seed/seed-srd-from-5etools.ts`) currently imports:
- Spells, Monsters, Items (base + magic), Races, Backgrounds, Feats, Conditions, Classes, Subclasses

### Data discarded during import

| Entity | Fields Lost |
|--------|-------------|
| **Races** | resistances, immunities, innate spellcasting, skill/weapon/tool proficiencies, languages (hardcoded `[]`), subraces (hardcoded `[]`), multi-modal speed, creature type, trait tags |
| **Classes** | optionalfeatureProgression, featProgression, classTableGroups, multiclassing requirements + proficienciesGained, startingEquipment, subclassTitle |
| **Class Features** | structured entries (flattened to text), source/SRD flags, isClassFeatureVariant, header hierarchy, feature choices/options |
| **Conditions** | 2024 (XPHB) rule updates; disease entries lack structured effects |
| **Items** | Some 5etools-specific fields (weaponCategory, baseItem, bonusWeapon, bonusAc, etc.) |

---

## Appendix C: Content Library Parser Coverage

Parsers exist in `packages/shared/src/parsers/5etools/` for:
- `spell`, `monster`, `item`, `base_item`, `class`, `subclass`, `class_feature`, `subclass_feature`
- `race`, `background`, `feat`, `condition`
- `optional_feature`, `deity`, `action`, `variant_rule`
- `vehicle`, `trap_hazard`, `reward`, `loot_table`, `encounter_table`

These parsers normalize 5etools JSON into app types and store them in the `campaign_content` table as JSONB blobs. This is a good foundation — the data can be imported per-campaign, but most categories lack:
1. Dedicated DB tables with indexed, queryable columns
2. Dedicated API endpoints with filtering
3. Dedicated UI for browsing, searching, and using the content
4. Mechanical integration (auto-applying effects to characters, encounters, combat)
