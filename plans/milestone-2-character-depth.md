# NomenOmen — Milestone 2: Character Depth — Implementation Plan

> **Goal:** Complete character sheet with all D&D 5e features: skills, proficiencies, spells, inventory, equipment, currency, class features, resources, attacks, level-up wizard, and PDF import from D&D Beyond.

---

## Current State (Milestone 1 Baseline)

### What exists today

| Layer | Files | Covers |
|-------|-------|--------|
| **DB schema** | `characters.ts`, `character-ability-scores.ts`, `character-classes.ts` | Core character record, six ability scores + save proficiency booleans, multiclass entries |
| **Backend service** | `characters.service.ts`, `characters.routes.ts` | CRUD: list, create, get, update, delete — single transaction create with ability scores + optional class |
| **Shared types** | `character.ts`, `character.schema.ts`, `abilities.ts` | `Character`, `CharacterAbilityScores`, `CharacterClass` types; Zod create/update schemas; `abilityModifier()`, `proficiencyBonus()` |
| **Shared constants** | `ability-scores.ts`, `classes.ts`, `races.ts` | `ABILITY_NAMES`, `CLASS_NAMES`/`CLASS_HIT_DICE`, `RACE_NAMES`/`RACE_BASE_SPEED`/`RACE_SIZE` |
| **Frontend** | `CharacterSheet.tsx`, `CharacterCreateWizard.tsx`, `useCharacters.ts`, `character.service.ts` | View/edit sheet (name, HP, AC, ability scores, notes); basic create wizard (name, race, class, ability scores); TanStack Query hooks |

### What is missing for Milestone 2

- **9 new character DB tables:** `character_skills`, `character_proficiencies`, `character_currencies`, `character_resources`, `character_spells`, `character_spell_slots`, `character_items`, `character_features`, `character_attacks`
- **9 SRD reference DB tables:** `classes`, `class_features`, `subclasses`, `races`, `backgrounds`, `spells`, `items`, `feats`, `conditions_reference`
- **SRD seed data** pipeline and scripts
- **New API endpoints:** spellbook CRUD, attacks CRUD, level-up, short/long rest, spell casting, PDF import, SRD reference browsers
- **New rules engine modules:** `skills.ts`, `spells.ts`, `rest.ts`, `multiclass.ts`, `saves.ts`
- **Enhanced character sheet UI** with skills, spells, inventory, features, attacks panels
- **Full character creation wizard** with 7 steps
- **Level-up wizard**
- **PDF import flow**

---

## Phased Implementation Plan

The work is broken into **6 phases** with clear dependency ordering. Each phase completes a vertical slice through shared → backend → frontend.

```mermaid
flowchart TB
    P1[Phase 1: SRD Reference Data Layer] --> P2[Phase 2: Character Sub-Tables]
    P2 --> P3[Phase 3: Skills + Proficiencies + Currency]
    P2 --> P4[Phase 4: Spells + Spell Slots]
    P2 --> P5[Phase 5: Inventory + Equipment + Attacks + Features]
    P3 --> P6[Phase 6: Level-Up + Rest Mechanics + PDF Import]
    P4 --> P6
    P5 --> P6
```

---

### Phase 1 — SRD Reference Data Layer

**Purpose:** Create the foundation of read-only reference data that all other phases depend on.

**Depends on:** Nothing (can start immediately)

#### 1A. Shared — SRD types and constants

| Action | File | Details |
|--------|------|---------|
| Create | `packages/shared/src/types/srd.ts` | Interfaces: `SrdClass`, `SrdClassFeature`, `SrdSubclass`, `SrdRace`, `SrdBackground`, `SrdSpell`, `SrdItem`, `SrdFeat`, `SrdCondition` |
| Create | `packages/shared/src/schemas/srd.schema.ts` | Zod schemas for each SRD entity and list/filter query params |
| Create | `packages/shared/src/constants/skills.ts` | `SKILL_NAMES`, `SKILL_ABILITY_MAP` mapping each of 18 skills to its governing ability |
| Create | `packages/shared/src/constants/backgrounds.ts` | `BACKGROUND_NAMES` constant array |
| Modify | `packages/shared/src/constants/index.ts` | Export new constants |
| Modify | `packages/shared/src/types/index.ts` | Export new SRD types |
| Modify | `packages/shared/src/schemas/index.ts` | Export new SRD schemas |
| Modify | `packages/shared/src/index.ts` | Re-export everything through the barrel |

#### 1B. Backend — SRD DB schema and migration

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/db/schema/srd-classes.ts` | `classes` table per architecture spec |
| Create | `apps/server/src/db/schema/srd-class-features.ts` | `class_features` table |
| Create | `apps/server/src/db/schema/srd-subclasses.ts` | `subclasses` table |
| Create | `apps/server/src/db/schema/srd-races.ts` | `races` table |
| Create | `apps/server/src/db/schema/srd-backgrounds.ts` | `backgrounds` table |
| Create | `apps/server/src/db/schema/srd-spells.ts` | `spells` table (30+ columns per architecture) |
| Create | `apps/server/src/db/schema/srd-items.ts` | `items` table |
| Create | `apps/server/src/db/schema/srd-feats.ts` | `feats` table |
| Create | `apps/server/src/db/schema/srd-conditions.ts` | `conditions_reference` table |
| Modify | `apps/server/src/db/schema/index.ts` | Export all 9 new SRD tables |
| Create | `apps/server/src/db/migrations/0002_srd_tables.sql` | Generated via `drizzle-kit generate` |

#### 1C. Backend — SRD seed data

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/db/seed/` | New directory for seed scripts |
| Create | `apps/server/src/db/seed/data/classes.json` | SRD class data (12 classes) |
| Create | `apps/server/src/db/seed/data/class-features.json` | SRD class features |
| Create | `apps/server/src/db/seed/data/subclasses.json` | SRD subclasses |
| Create | `apps/server/src/db/seed/data/races.json` | SRD race data (9 races + subraces) |
| Create | `apps/server/src/db/seed/data/backgrounds.json` | SRD backgrounds (15+) |
| Create | `apps/server/src/db/seed/data/spells.json` | SRD spells (~320) |
| Create | `apps/server/src/db/seed/data/items.json` | SRD items (~450 mundane + magic) |
| Create | `apps/server/src/db/seed/data/feats.json` | SRD feats (20+) |
| Create | `apps/server/src/db/seed/data/conditions.json` | 15 conditions |
| Create | `apps/server/src/db/seed/seed-srd.ts` | Main seed script — validates JSON through Zod, upserts into DB, tags `is_srd = true` |
| Modify | `apps/server/package.json` | Add `"seed"` script: `tsx src/db/seed/seed-srd.ts` |

#### 1D. Backend — SRD API routes and service

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/modules/srd/srd.service.ts` | Read-only query functions: `listClasses`, `listRaces`, `listSpells`, `listItems`, `listBackgrounds`, `listFeats`, `listConditions`, individual getters by ID; support search/filter params |
| Create | `apps/server/src/modules/srd/srd.routes.ts` | `GET /srd/classes`, `/srd/races`, `/srd/spells`, `/srd/items`, `/srd/backgrounds`, `/srd/feats`, `/srd/conditions` + `:id` detail routes |
| Modify | `apps/server/src/app.ts` | Register `srdRoutes` under `prefix: '/api/v1/srd'` |

#### 1E. Frontend — SRD hooks and services

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/services/srd.service.ts` | API client functions for each SRD endpoint |
| Create | `apps/client/src/hooks/useSrd.ts` | TanStack Query hooks: `useSrdClasses`, `useSrdRaces`, `useSrdSpells`, `useSrdItems`, `useSrdBackgrounds`, `useSrdFeats`, `useSrdConditions`; support filtering/search |

---

### Phase 2 — Character Sub-Tables (DB + Shared Types)

**Purpose:** Add all 9 new character relationship tables and their shared types/schemas.

**Depends on:** Phase 1 (FK references to SRD `spells` and `items` tables)

#### 2A. Shared — Extended character types

| Action | File | Details |
|--------|------|---------|
| Modify | `packages/shared/src/types/character.ts` | Add interfaces: `CharacterSkill`, `CharacterProficiency`, `CharacterCurrencies`, `CharacterResource`, `CharacterSpell`, `CharacterSpellSlots`, `CharacterItem`, `CharacterFeature`, `CharacterAttack`; add `ProficiencyType`, `RechargeType`, `AttackType` enums; extend `CharacterDetailResponse` to include all sub-entities |
| Modify | `packages/shared/src/schemas/character.schema.ts` | Add Zod schemas for each new sub-entity, create/update input schemas for spellbook, attacks, items, etc.; add `characterFullDetailResponseSchema` |
| Modify | `packages/shared/src/index.ts` | Export new types and schemas |

#### 2B. Backend — Character sub-table schemas

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/db/schema/character-skills.ts` | `character_skills` table: composite PK on `character_id + skill_name` |
| Create | `apps/server/src/db/schema/character-proficiencies.ts` | `character_proficiencies` table |
| Create | `apps/server/src/db/schema/character-currencies.ts` | `character_currencies` table: 1:1 with character |
| Create | `apps/server/src/db/schema/character-resources.ts` | `character_resources` table |
| Create | `apps/server/src/db/schema/character-spells.ts` | `character_spells` table with FK to `spells` |
| Create | `apps/server/src/db/schema/character-spell-slots.ts` | `character_spell_slots` table: composite PK on `character_id + slot_level` |
| Create | `apps/server/src/db/schema/character-items.ts` | `character_items` table with optional FK to `items` |
| Create | `apps/server/src/db/schema/character-features.ts` | `character_features` table |
| Create | `apps/server/src/db/schema/character-attacks.ts` | `character_attacks` table |
| Modify | `apps/server/src/db/schema/index.ts` | Export all 9 new tables |
| Create | `apps/server/src/db/migrations/0003_character_depth.sql` | Generated via `drizzle-kit generate` |

#### 2C. Backend — Update `getCharacter` to return full detail

| Action | File | Details |
|--------|------|---------|
| Modify | `apps/server/src/modules/characters/characters.service.ts` | Extend `getCharacter` to JOIN and return all sub-entities (skills, proficiencies, currencies, resources, spells, spell slots, items, features, attacks); update `toCharacterDetailDto` |
| Modify | `apps/client/src/types/index.ts` | Re-export new character sub-entity types from `@nomenomen/shared` |

---

### Phase 3 — Skills, Proficiencies & Currency

**Purpose:** Skill proficiency management, general proficiency tracking (weapons, armor, tools, languages), and currency handling.

**Depends on:** Phase 2

#### 3A. Shared — Rules engine for skills

| Action | File | Details |
|--------|------|---------|
| Create | `packages/shared/src/rules/skills.ts` | `skillModifier(abilityScore, proficiencyBonus, proficient, expertise)`, `passiveScore(modifier)`, `SKILL_ABILITY_MAP` if not already in constants |
| Create | `packages/shared/src/rules/saves.ts` | `savingThrowModifier(abilityScore, proficiencyBonus, proficient)` |
| Modify | `packages/shared/src/rules/index.ts` | Export new modules |
| Modify | `packages/shared/src/index.ts` | Re-export new rules |

#### 3B. Backend — Skills/proficiencies/currency service and routes

| Action | File | Details |
|--------|------|---------|
| Modify | `apps/server/src/modules/characters/characters.service.ts` | Add: `updateSkills(characterId, skills[])`, `updateProficiencies(characterId, proficiencies[])`, `updateCurrencies(characterId, currencies)`; also auto-populate skills on character creation based on class/background choices |
| Modify | `apps/server/src/modules/characters/characters.routes.ts` | This could use the existing `PATCH /characters/:id` route with extended payload, or add sub-resource routes for skills/proficiencies/currencies |

#### 3C. Frontend — Skills and proficiencies panels

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/components/character/SkillsPanel.tsx` | Display 18 skills with proficiency toggles, expertise toggles, calculated modifiers, passive scores |
| Create | `apps/client/src/components/character/ProficienciesPanel.tsx` | Display/edit weapon, armor, tool, language proficiencies grouped by type |
| Create | `apps/client/src/components/character/CurrencyPanel.tsx` | Display/edit CP, SP, EP, GP, PP with conversion helpers |
| Create | `apps/client/src/components/character/SavingThrowsPanel.tsx` | Display all 6 saving throws with proficiency indicators and calculated modifiers |
| Modify | `apps/client/src/components/character/CharacterSheet.tsx` | Integrate new panels as tabbed or accordion sections |

---

### Phase 4 — Spells & Spell Slots

**Purpose:** Full spellbook management including known/prepared/spellbook spells and spell slot tracking.

**Depends on:** Phase 2 (character_spells + character_spell_slots tables), Phase 1 (SRD spells reference)

#### 4A. Shared — Spell rules engine

| Action | File | Details |
|--------|------|---------|
| Create | `packages/shared/src/rules/spells.ts` | `calculateSpellSlots(classes[])`, `calculatePactMagicSlots(warlockLevel)`, `canPrepareSpell(characterClass, spell)`, `spellcastingAbility(className)`, `spellSaveDC(abilityMod, profBonus)`, `spellAttackBonus(abilityMod, profBonus)`, multiclass slot calculation |
| Create | `packages/shared/src/rules/multiclass.ts` | `multiclassSpellSlotTable`, `calculateMulticlassCasterLevel(classes[])`, multiclass prerequisites check |
| Modify | `packages/shared/src/rules/index.ts` | Export new modules |

#### 4B. Backend — Spellbook API

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/modules/characters/spellbook.service.ts` | `getSpellbook(characterId)`, `addSpell(characterId, spellId, options)`, `removeSpell(characterId, spellId)`, `updateSpell(characterId, spellId, patch)` — handles prepared/unprepared toggling; `castSpell(characterId, spellId, slotLevel)` — deducts spell slot, validates available slot, tracks concentration |
| Modify | `apps/server/src/modules/characters/characters.routes.ts` | Add routes: `GET /:id/spellbook`, `POST /:id/spellbook`, `PATCH /:id/spellbook/:spellId`, `DELETE /:id/spellbook/:spellId`, `POST /:id/cast-spell/:spellId` |

#### 4C. Frontend — Spell management UI

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/components/character/SpellbookPanel.tsx` | Display spells grouped by level, prepared/known indicators, cast buttons; spell slot tracker showing used/total per level |
| Create | `apps/client/src/components/character/SpellSearchDialog.tsx` | Search SRD spells filtered by class/level; add to spellbook |
| Create | `apps/client/src/components/character/SpellSlotTracker.tsx` | Visual slot tracker with click-to-expend/recover |
| Create | `apps/client/src/hooks/useSpellbook.ts` | TanStack Query hooks for spellbook CRUD |
| Create | `apps/client/src/services/spellbook.service.ts` | API client for spellbook endpoints |
| Modify | `apps/client/src/components/character/CharacterSheet.tsx` | Add Spells tab with SpellbookPanel |

---

### Phase 5 — Inventory, Equipment, Attacks & Features

**Purpose:** Item management, equipment slots, weapon attack generation, and class feature tracking.

**Depends on:** Phase 2 (character_items, character_attacks, character_features tables), Phase 1 (SRD items reference)

#### 5A. Backend — Inventory and attacks API

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/modules/characters/inventory.service.ts` | `getInventory(characterId)`, `addItem(characterId, input)`, `removeItem(characterId, itemId)`, `updateItem(characterId, itemId, patch)` — handles equip/unequip, attunement toggling; auto-generate attacks when equipping weapons |
| Create | `apps/server/src/modules/characters/attacks.service.ts` | `getAttacks(characterId)`, `addAttack(characterId, input)`, `updateAttack(characterId, attackId, patch)`, `removeAttack(characterId, attackId)` |
| Create | `apps/server/src/modules/characters/features.service.ts` | `getFeatures(characterId)`, `addFeature(characterId, input)`, `useFeature(characterId, featureId)` — decrement uses |
| Modify | `apps/server/src/modules/characters/characters.routes.ts` | Add sub-resource routes: `GET/POST /:id/inventory`, `PATCH/DELETE /:id/inventory/:itemId`, `GET/POST /:id/attacks`, `PATCH/DELETE /:id/attacks/:attackId` |

#### 5B. Frontend — Inventory, attacks, and features panels

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/components/character/InventoryPanel.tsx` | Display items with equipped/attuned indicators, weight tracking, add item from SRD search or custom |
| Create | `apps/client/src/components/character/EquipmentSlotsPanel.tsx` | Visual equipment slots: head, body, hands, feet, rings, etc. |
| Create | `apps/client/src/components/character/AttacksPanel.tsx` | Display attacks with calculated to-hit and damage, support custom attacks |
| Create | `apps/client/src/components/character/FeaturesPanel.tsx` | Display class features with use tracking (current/max), recharge indicators |
| Create | `apps/client/src/hooks/useInventory.ts` | TanStack Query hooks for inventory CRUD |
| Create | `apps/client/src/hooks/useAttacks.ts` | TanStack Query hooks for attacks |
| Create | `apps/client/src/services/inventory.service.ts` | API client for inventory endpoints |
| Create | `apps/client/src/services/attacks.service.ts` | API client for attacks endpoints |
| Modify | `apps/client/src/components/character/CharacterSheet.tsx` | Add Inventory, Attacks, and Features tabs |

---

### Phase 6 — Level-Up, Rest Mechanics & PDF Import

**Purpose:** Game mechanics for character advancement and resting, plus the D&D Beyond PDF import pipeline.

**Depends on:** Phases 3, 4, and 5 (needs skills, spells, features, resources all working)

#### 6A. Shared — Rest and level-up rules

| Action | File | Details |
|--------|------|---------|
| Create | `packages/shared/src/rules/rest.ts` | `shortRestEffects(character)` — list recoverable resources; `longRestEffects(character)` — full HP, reset slots, reset features; `hitDiceRecovery(totalLevel)` — half total rounded down |
| Create | `packages/shared/src/rules/leveling.ts` | `xpThresholds` table (level → XP required), `canLevelUp(currentXP, currentLevel)`, `levelUpOptions(className, newLevel)` — returns available features, ASI/feat choices, spell slots changes, HP increase |
| Modify | `packages/shared/src/rules/index.ts` | Export new modules |

#### 6B. Backend — Level-up and rest endpoints

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/modules/characters/levelup.service.ts` | `levelUp(characterId, input)` — validates XP/milestone, increments class level, updates proficiency bonus, adds new features/resources, adjusts spell slots, optionally adds new class (multiclass); `applyASI(characterId, choices)` |
| Modify | `apps/server/src/modules/characters/characters.service.ts` | Add `shortRest(characterId, hitDiceToSpend)` — roll hit dice healing, reset short-rest resources; `longRest(characterId)` — full HP, reset all spell slots and resources, reduce exhaustion |
| Modify | `apps/server/src/modules/characters/characters.routes.ts` | Add routes: `POST /:id/level-up`, `POST /:id/short-rest`, `POST /:id/long-rest` |

#### 6C. Backend — PDF import pipeline

| Action | File | Details |
|--------|------|---------|
| Create | `apps/server/src/modules/characters/pdf-import.service.ts` | `startImport(userId, pdfBuffer)` — parse D&D Beyond PDF, extract character data, create import job; `getImportStatus(jobId)` — return parsed preview; `confirmImport(jobId)` — create character from parsed data |
| Modify | `apps/server/src/modules/characters/characters.routes.ts` | Add routes: `POST /import-pdf` (multipart upload), `GET /import-pdf/:jobId`, `POST /import-pdf/:jobId/confirm` |
| Create | `apps/server/src/modules/characters/pdf-parser.ts` | PDF parsing utility — extract text from D&D Beyond character sheet PDF, map to character structure |

#### 6D. Frontend — Level-up wizard

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/components/character/LevelUpWizard.tsx` | Multi-step wizard: choose class (or multiclass), roll/average HP, select ASI or feat, choose new spells, select subclass if applicable |
| Create | `apps/client/src/hooks/useLevelUp.ts` | Mutation hook for level-up endpoint |
| Modify | `apps/client/src/components/character/CharacterSheet.tsx` | Add Level Up button (visible when XP qualifies or DM-triggered) |

#### 6E. Frontend — Rest actions

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/components/character/RestDialog.tsx` | Short rest dialog: choose hit dice to spend, show recovered resources; Long rest confirmation dialog |
| Modify | `apps/client/src/hooks/useCharacters.ts` | Add `useShortRest`, `useLongRest` mutation hooks |
| Modify | `apps/client/src/services/character.service.ts` | Add `shortRest`, `longRest` API functions |

#### 6F. Frontend — PDF import flow

| Action | File | Details |
|--------|------|---------|
| Create | `apps/client/src/components/character/PdfImportFlow.tsx` | Upload PDF, show progress, display parsed preview for user confirmation/editing before creating character |
| Create | `apps/client/src/hooks/usePdfImport.ts` | Mutation hooks for import endpoints |
| Create | `apps/client/src/services/pdf-import.service.ts` | API client for PDF import |

#### 6G. Frontend — Enhanced character creation wizard

| Action | File | Details |
|--------|------|---------|
| Modify | `apps/client/src/components/character/CharacterCreateWizard.tsx` | Expand from 1-page form to 7-step wizard: Race → Class → Ability Scores → Background → Equipment → Spells (if caster) → Details; each step pulls from SRD reference data |

---

## Complete File Manifest

### New Files (~55 files)

#### Shared Package (`packages/shared/src/`)
1. `types/srd.ts`
2. `schemas/srd.schema.ts`
3. `constants/skills.ts`
4. `constants/backgrounds.ts`
5. `rules/skills.ts`
6. `rules/saves.ts`
7. `rules/spells.ts`
8. `rules/multiclass.ts`
9. `rules/rest.ts`
10. `rules/leveling.ts`

#### Backend Schema (`apps/server/src/db/schema/`)
11. `srd-classes.ts`
12. `srd-class-features.ts`
13. `srd-subclasses.ts`
14. `srd-races.ts`
15. `srd-backgrounds.ts`
16. `srd-spells.ts`
17. `srd-items.ts`
18. `srd-feats.ts`
19. `srd-conditions.ts`
20. `character-skills.ts`
21. `character-proficiencies.ts`
22. `character-currencies.ts`
23. `character-resources.ts`
24. `character-spells.ts`
25. `character-spell-slots.ts`
26. `character-items.ts`
27. `character-features.ts`
28. `character-attacks.ts`

#### Backend Seed (`apps/server/src/db/seed/`)
29. `seed-srd.ts`
30. `data/classes.json`
31. `data/class-features.json`
32. `data/subclasses.json`
33. `data/races.json`
34. `data/backgrounds.json`
35. `data/spells.json`
36. `data/items.json`
37. `data/feats.json`
38. `data/conditions.json`

#### Backend Modules (`apps/server/src/modules/`)
39. `srd/srd.service.ts`
40. `srd/srd.routes.ts`
41. `characters/spellbook.service.ts`
42. `characters/inventory.service.ts`
43. `characters/attacks.service.ts`
44. `characters/features.service.ts`
45. `characters/levelup.service.ts`
46. `characters/pdf-import.service.ts`
47. `characters/pdf-parser.ts`

#### Frontend Services (`apps/client/src/services/`)
48. `srd.service.ts`
49. `spellbook.service.ts`
50. `inventory.service.ts`
51. `attacks.service.ts`
52. `pdf-import.service.ts`

#### Frontend Hooks (`apps/client/src/hooks/`)
53. `useSrd.ts`
54. `useSpellbook.ts`
55. `useInventory.ts`
56. `useAttacks.ts`
57. `useLevelUp.ts`
58. `usePdfImport.ts`

#### Frontend Components (`apps/client/src/components/character/`)
59. `SkillsPanel.tsx`
60. `SavingThrowsPanel.tsx`
61. `ProficienciesPanel.tsx`
62. `CurrencyPanel.tsx`
63. `SpellbookPanel.tsx`
64. `SpellSearchDialog.tsx`
65. `SpellSlotTracker.tsx`
66. `InventoryPanel.tsx`
67. `EquipmentSlotsPanel.tsx`
68. `AttacksPanel.tsx`
69. `FeaturesPanel.tsx`
70. `LevelUpWizard.tsx`
71. `RestDialog.tsx`
72. `PdfImportFlow.tsx`

#### Migrations
73. `apps/server/src/db/migrations/0002_*.sql` (SRD tables)
74. `apps/server/src/db/migrations/0003_*.sql` (character depth tables)

### Modified Files (~15 files)

1. `packages/shared/src/types/character.ts`
2. `packages/shared/src/types/index.ts`
3. `packages/shared/src/schemas/character.schema.ts`
4. `packages/shared/src/schemas/index.ts`
5. `packages/shared/src/constants/index.ts`
6. `packages/shared/src/rules/index.ts`
7. `packages/shared/src/index.ts`
8. `apps/server/src/db/schema/index.ts`
9. `apps/server/src/app.ts`
10. `apps/server/src/modules/characters/characters.service.ts`
11. `apps/server/src/modules/characters/characters.routes.ts`
12. `apps/server/package.json`
13. `apps/client/src/types/index.ts`
14. `apps/client/src/components/character/CharacterSheet.tsx`
15. `apps/client/src/components/character/CharacterCreateWizard.tsx`
16. `apps/client/src/hooks/useCharacters.ts`
17. `apps/client/src/services/character.service.ts`

---

## Dependency Graph

```mermaid
flowchart LR
    subgraph Phase 1 - SRD Data
        S1[Shared SRD Types] --> B1[DB SRD Schema + Migration]
        B1 --> B2[SRD Seed Data]
        B1 --> B3[SRD API Service + Routes]
        B3 --> F1[SRD Frontend Hooks]
    end

    subgraph Phase 2 - Character Sub-Tables
        S2[Shared Character Types Ext] --> B4[DB Character Sub-Tables]
        B4 --> B5[Extended getCharacter]
    end

    subgraph Phase 3 - Skills + Prof + Currency
        SR3[Rules: skills + saves] --> B6[Skills/Prof/Currency Service]
        B6 --> F2[Skills/Prof/Currency UI Panels]
    end

    subgraph Phase 4 - Spells
        SR4[Rules: spells + multiclass] --> B7[Spellbook Service + Routes]
        B7 --> F3[Spellbook UI + Search]
    end

    subgraph Phase 5 - Items + Attacks + Features
        B8[Inventory/Attacks/Features Services] --> F4[Inventory/Attacks/Features UI]
    end

    subgraph Phase 6 - Level-Up + Rest + PDF
        SR6[Rules: rest + leveling] --> B9[Level-Up + Rest Services]
        B9 --> F5[Level-Up Wizard + Rest Dialog]
        B10[PDF Import Service] --> F6[PDF Import Flow]
        F7[Full Create Wizard 7 Steps]
    end

    B1 --> S2
    B5 --> B6
    B5 --> B7
    B5 --> B8
    F1 --> F3
    F1 --> F4
    F1 --> F7
    B6 --> B9
    B7 --> B9
    B8 --> B9
```

---

## Major Risks & Mitigations

### Risk 1: SRD Data Volume and Accuracy
- **Problem:** ~320 spells, ~450 items, ~12 classes with features across 20 levels. JSON data preparation is labor-intensive and error-prone.
- **Mitigation:** Use the existing open-source `5e-bits/5e-srd-api` JSON dataset as starting point. Validate all seed data through Zod schemas before inserting. Build idempotent upsert seed scripts.

### Risk 2: Spell Table Complexity
- **Problem:** The `spells` table has 30+ columns including JSONB fields for scaling, AoE, conditions. This is the most complex single table in the system.
- **Mitigation:** Start with core fields (name, level, school, casting_time, range, components, duration, description, classes). Add combat-related fields (damage, save, AoE) as stubs that will be fully utilized in Milestone 5.

### Risk 3: Character Detail Response Payload Size
- **Problem:** `getCharacter` will need to JOIN across 12+ tables. Large payload for characters with many spells/items.
- **Mitigation:** Consider lazy-loading sub-entities (spellbook, inventory) via separate API calls rather than returning everything in one response. The frontend already has separate hooks prepared for this pattern.

### Risk 4: Multiclass Spell Slot Calculation
- **Problem:** The D&D 5e multiclass spellcasting rules are complex (full/half/third casters summed differently, Warlock Pact Magic is separate).
- **Mitigation:** Implement the multiclass spell slot table as a pure function in `packages/shared/src/rules/multiclass.ts`. Unit-test extensively against known correct values. Keep Pact Magic slots completely separate.

### Risk 5: PDF Import Reliability
- **Problem:** D&D Beyond PDF format can change. PDF parsing is inherently fragile.
- **Mitigation:** Phase 6 deliberately puts PDF import last. Implement as a best-effort feature with a mandatory human review/confirmation step. Use the import preview screen to let users correct any parsing errors before committing.

### Risk 6: Character Creation Wizard Rewrite
- **Problem:** Expanding from a single-page form to a 7-step wizard is a significant UI refactor.
- **Mitigation:** Build each step as an independent component. The existing wizard can remain functional during development — the enhanced version replaces it at the end of Phase 6.

### Risk 7: Migration on Existing Data
- **Problem:** Adding 18 new tables with foreign keys to existing `characters` table while production data may exist.
- **Mitigation:** All new character sub-tables use `ON DELETE CASCADE` from `characters.id`. New tables start empty. Existing characters will simply have no skills/spells/items until edited. SRD tables are new and independent.

---

## Integration Points

1. **Shared → Backend:** All Zod schemas in `@nomenomen/shared` are used server-side for request validation. All TypeScript types are used for service function signatures and DTOs.

2. **Shared → Frontend:** The same Zod schemas can optionally be used client-side for form validation. All types are re-exported through `apps/client/src/types/index.ts`.

3. **SRD Data → Character Creation:** The create wizard (Phase 6G) reads from SRD API endpoints to populate dropdowns for race, class, background, spells, and equipment.

4. **SRD Data → Spellbook:** The spell search dialog (Phase 4C) queries SRD spells filtered by class name and level.

5. **Character Sub-Tables → Character Detail:** The `getCharacter` endpoint (or separate sub-endpoints) must compose a full view from 12+ tables.

6. **Rules Engine → Both Layers:** Pure functions in `packages/shared/src/rules/` are used both server-side (for validation and computation) and client-side (for display calculations).

7. **Drizzle Migrations:** Must be generated and applied in sequence: `0002_srd_tables.sql` before `0003_character_depth.sql` (because `character_spells` has FK to `spells`, `character_items` has FK to `items`).

---

## Recommended Orchestration Sequence

For an orchestrator spawning subtasks, the recommended sequence is:

1. **Subtask 1:** Phase 1A + 1B (shared SRD types + DB schema) — can be done together
2. **Subtask 2:** Phase 1C (seed data JSON files + seed script) — depends on subtask 1
3. **Subtask 3:** Phase 1D + 1E (SRD API routes + frontend hooks) — depends on subtask 1
4. **Subtask 4:** Phase 2A + 2B (shared character types extension + DB sub-tables) — depends on subtask 1
5. **Subtask 5:** Phase 2C (extend getCharacter) — depends on subtask 4
6. **Subtask 6:** Phase 3A (rules: skills + saves) — can run in parallel with subtask 5
7. **Subtask 7:** Phase 3B + 3C (skills/proficiencies/currency backend + frontend) — depends on subtasks 5, 6
8. **Subtask 8:** Phase 4A (rules: spells + multiclass) — can run in parallel with subtask 7
9. **Subtask 9:** Phase 4B + 4C (spellbook backend + frontend) — depends on subtasks 5, 8
10. **Subtask 10:** Phase 5A + 5B (inventory/attacks/features backend + frontend) — depends on subtask 5
11. **Subtask 11:** Phase 6A + 6B (rest + level-up rules + backend) — depends on subtasks 7, 9, 10
12. **Subtask 12:** Phase 6D + 6E (level-up wizard + rest dialog frontend) — depends on subtask 11
13. **Subtask 13:** Phase 6C + 6F (PDF import backend + frontend) — depends on subtask 5
14. **Subtask 14:** Phase 6G (full 7-step create wizard) — depends on subtasks 3, 7, 9, 10

**Parallelism opportunities:**
- Subtasks 6 and 8 can run concurrently (both are shared rules modules)
- Subtasks 7, 9, and 10 can run concurrently once subtask 5 is done
- Subtask 13 (PDF import) can run in parallel with subtasks 11/12
