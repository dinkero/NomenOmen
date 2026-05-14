# Plan: 5etools Data Import & Campaign Content System

## Goal

Build a comprehensive system that:
1. Seeds the app with **free SRD 5.2 content** (339 spells, 9 races, 12 classes, 92 base items, 474 magic items, 17 feats) from 5etools data as the baseline
2. Allows DMs to **import full 5etools source books** into their campaigns for expanded content
3. Stores imported content **per-campaign** with real-time sync to all players
4. Supports **DM overrides** of imported content (homebrew modifications)
5. Includes a **fully seeded test campaign** with all 5etools data, 5 high-level characters covering all scenarios

---

## Decisions (Confirmed)

| Decision | Choice |
|---|---|
| **Baseline content** | Free SRD 5.2 content only (`srd52: true` or `basicRules2024: true` from 5etools) |
| **Import granularity** | Full book import (all content types from selected source) |
| **Storage strategy** | Per-campaign duplication (full data isolation) |
| **Content editability** | Editable with override (original preserved, DM creates overlay) |
| **Migration strategy** | Dual-source fallback (campaign content first, global SRD fallback) |
| **5etools data location** | Configurable path via env var (e.g., `FIVETOOLS_DATA_DIR`) |
| **Test seed** | Pre-seeded campaign for Thorin (DM) + 5 players with max-level characters |

---

## Current State Analysis

### What exists today
- **10 global SRD tables** with ~260 hand-curated records (62 spells, 56 items, 12 classes, 9 races, 16 backgrounds, 38 feats, 15 conditions, 20 monsters)
- **6 seeded users**: Thorin, Arwen, Gandalf, Legolas, Samwise, Daenerys
- **Basic custom content import** (`POST /custom-content/import`) — paste-JSON, 5 types only
- **Server-side 5etools parsers** in `custom-content.service.ts` for spells/items/classes/subclasses
- **Client-side 5etools normalizer** in `StatBlock5etools.tsx` for monster rendering
- **No campaign scoping** on SRD tables — all reference data is global
- **No seeded campaigns or characters**

### SRD 5.2 Free Content (from 5etools `srd52: true`)
| Category | Count | Source |
|---|---|---|
| Spells | 339 | `spells-xphb.json` |
| Races | 9 | `races.json` (Dragonborn, Dwarf, Elf, Gnome, Goliath, Halfling, Human, Orc, Tiefling) |
| Classes | 12 (each with 1 SRD subclass) | `class-*.json` |
| Base items | 92 | `items-base.json` |
| Magic/misc items | 474 | `items.json` |
| Feats | 17 | `feats.json` |
| Conditions | ~15 | `conditionsdiseases.json` |
| Backgrounds | TBD (check `srd52` flag) | `backgrounds.json` |
| Monsters | TBD (check `srd52` flag) | `bestiary-xmm.json` |

---

## Architecture

### Two-Tier Content System

```
┌─────────────────────────────────────────────────────────┐
│                     GLOBAL SRD                          │
│  (seeded from 5etools srd52:true entries)               │
│  Free D&D content available to ALL campaigns            │
│  Stored in existing srd_* tables                        │
├─────────────────────────────────────────────────────────┤
│              CAMPAIGN CONTENT LIBRARY                   │
│  (imported by DM from 5etools source books)             │
│  Per-campaign, stored in campaign_content table         │
│  Supports DM overrides (editable overlay)               │
├─────────────────────────────────────────────────────────┤
│              CHARACTER RESOLUTION                       │
│  campaign_content → srd_* fallback                     │
│  Existing FK refs to srd_* tables stay valid            │
└─────────────────────────────────────────────────────────┘
```

### Data Model

**`campaign_content`** — Single JSONB-heavy table for all imported content:

```sql
campaign_content (
  id              UUID PK DEFAULT gen_random_uuid(),
  campaign_id     UUID FK → campaigns.id (CASCADE) NOT NULL,
  content_type    TEXT NOT NULL,  -- enum: see below
  source          TEXT NOT NULL,  -- book code: PHB, XPHB, XGE, etc.
  name            TEXT NOT NULL,
  data            JSONB NOT NULL, -- full normalized entity
  override_data   JSONB,         -- DM's modifications (overlay on top of data)
  edition         TEXT,           -- 'classic' | 'one'
  is_srd          BOOLEAN DEFAULT false,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now(),
  
  UNIQUE(campaign_id, content_type, name, source)
)
-- Indexes:
--   (campaign_id, content_type)  — primary query pattern
--   (campaign_id, source)        — source book operations
--   (name)                       — name search across campaigns
```

Content types: `spell`, `monster`, `item`, `base_item`, `class`, `subclass`, `class_feature`, `subclass_feature`, `race`, `background`, `feat`, `condition`, `optional_feature`, `deity`, `action`, `variant_rule`, `vehicle`, `trap_hazard`, `reward`, `loot_table`, `encounter_table`

**`campaign_content_sources`** — Tracks which books are imported per campaign:

```sql
campaign_content_sources (
  id              UUID PK DEFAULT gen_random_uuid(),
  campaign_id     UUID FK → campaigns.id (CASCADE) NOT NULL,
  source          TEXT NOT NULL,
  source_name     TEXT NOT NULL,
  source_group    TEXT,           -- 'core' | 'supplement' | 'adventure'
  imported_at     TIMESTAMPTZ DEFAULT now(),
  content_counts  JSONB,         -- { spell: 120, monster: 300, ... }
  
  UNIQUE(campaign_id, source)
)
```

**Override system**: When a DM edits imported content, the edit is stored in `override_data` JSONB. The client merges `{...data, ...override_data}` at read time. This preserves the original import and allows clean re-imports. The `updated_at` timestamp tracks when overrides were last changed.

---

## Implementation Phases

### Phase 0: 5etools Parser Library
> Location: `packages/shared/src/parsers/5etools/`
> Dependency: None — foundation for everything

Extract and consolidate 5etools parsing from existing scattered code (`custom-content.service.ts`, `StatBlock5etools.tsx`) into a shared parser library.

**Files to create:**

| File | Purpose |
|---|---|
| `types.ts` | Raw 5etools input types for all entity types |
| `normalized-types.ts` | Normalized output types (what gets stored in JSONB `data`) |
| `entries.ts` | Recursive `entriesToText()` / `entriesToMarkdown()` — handles `{@tag}` markup |
| `copy-resolver.ts` | Resolve `_copy` template inheritance within a dataset |
| `source-registry.ts` | Map source codes → book names, groups, editions (built from `adventures.json` + `books.json`) |
| `spell-parser.ts` | Parse 5etools spell → normalized spell (casting time, range, components, duration, damage, scaling) |
| `spell-source-parser.ts` | Parse `sources.json` → spell-to-class mapping |
| `monster-parser.ts` | Parse 5etools monster → normalized stat block |
| `item-parser.ts` | Parse items + base item resolution |
| `class-parser.ts` | Parse classes, subclasses, class features, subclass features |
| `race-parser.ts` | Parse races with traits, subraces, ability bonuses |
| `background-parser.ts` | Parse backgrounds with proficiencies, features |
| `feat-parser.ts` | Parse feats with prerequisites, benefits |
| `condition-parser.ts` | Parse conditions/diseases with mechanical effects |
| `optional-feature-parser.ts` | Parse optional features with `featureType` codes |
| `deity-parser.ts` | Parse deity entries |
| `misc-parsers.ts` | Actions, variant rules, vehicles, traps, rewards, loot/encounter tables |
| `index.ts` | Barrel export |

**Key parsing challenges to handle:**
- `entries` arrays are recursive trees (strings, objects with `type: "entries"/"list"/"table"/"item"/"inset"`)
- `{@tag}` markup: `{@spell Fireball}`, `{@damage 2d6}`, `{@hit +5}`, `{@dc 15}`, `{@condition Frightened}`
- Polymorphic fields: `ac` can be `number`, `number[]`, or `{ac, from}[]`
- `_copy` inheritance requires resolving from within the same dataset
- `baseItem` references cross-file resolution (`items.json` → `items-base.json`)
- Spell→class is in a separate file (`sources.json`), not in spell data

### Phase 1: Database Schema & Migration
> Dependency: Phase 0 types

**1.1** Create `apps/server/src/db/schema/campaign-content.ts`
**1.2** Create `apps/server/src/db/schema/campaign-content-sources.ts`  
**1.3** Update `apps/server/src/db/schema/index.ts` — export new tables
**1.4** Generate Drizzle migration: `pnpm --filter @nomenomen/server db:migrate`
**1.5** Add types to `packages/shared/src/types/content-library.ts`:
  - `CampaignContent`, `CampaignContentSource` response types
  - `ContentType` union type (all 21 content type strings)
  - `ContentImportRequest`, `ContentImportProgress`, `ContentBrowseQuery` DTOs
  - `ContentOverrideRequest` for DM edits
**1.6** Add Zod schemas to `packages/shared/src/schemas/content-library.schema.ts`

### Phase 2: Server — Content Import Engine
> Location: `apps/server/src/modules/content-library/`
> Dependency: Phase 0, Phase 1

**2.1** `content-library.routes.ts` — API endpoints:

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/campaigns/:id/content/available-sources` | DM | List 5etools source books available for import |
| `GET` | `/campaigns/:id/content/imported-sources` | Member | List sources already imported |
| `POST` | `/campaigns/:id/content/import` | DM | Import selected source books (body: `{ sources: string[] }`) |
| `POST` | `/campaigns/:id/content/import/upload` | DM | Upload raw 5etools JSON file for import |
| `DELETE` | `/campaigns/:id/content/sources/:source` | DM | Remove a source book's content |
| `GET` | `/campaigns/:id/content/:type` | Member | Browse content by type (search, pagination, filters) |
| `GET` | `/campaigns/:id/content/:type/:contentId` | Member | Get single content entry with override applied |
| `PATCH` | `/campaigns/:id/content/:contentId/override` | DM | Create/update DM override |
| `DELETE` | `/campaigns/:id/content/:contentId/override` | DM | Remove DM override (revert to original) |

**2.2** `content-library.service.ts` — Business logic:

**Source discovery:**
- Read `FIVETOOLS_DATA_DIR` env var (defaults to `./5etools-v2.28.0/data`)
- Scan `adventures.json` + `books.json` for available source manifest
- For each source, check which data types are available (via `index.json` files + top-level data files)

**Import pipeline:**
```
importSourceBooks(campaignId, sources[])
  → For each source:
    → Discover data files for this source
    → For spells: load spells-{source}.json + sources.json for class mapping
    → For classes: load class-{name}.json, extract class + subclass + features
    → For monsters: load bestiary-{source}.json
    → For items: load items.json filtered by source + items-base.json for inheritance
    → For races/backgrounds/feats/etc: load respective file, filter by source
    → Resolve _copy templates
    → Resolve baseItem inheritance
    → Batch upsert into campaign_content (chunks of 100)
    → Track counts per content_type
    → Record in campaign_content_sources
```

**Cross-reference resolution:**
1. **Spell→class**: Load `spells/sources.json`, build lookup map, inject `classes[]` into each spell's data
2. **Base items**: Load `items-base.json` into memory, for each magic item with `baseItem` field, merge base properties
3. **`_copy` templates**: Sort entities topologically, resolve copies before storing
4. **Optional features**: Preserve `featureType` codes; class→optional feature join happens at query time

**Content querying:**
- Filter by `campaign_id + content_type` (indexed)
- Support name search (ILIKE), source filter, and type-specific filters via JSONB:
  - Spells: level, school, concentration, ritual, classes
  - Monsters: CR range, type, size, environment
  - Items: rarity, type (weapon/armor/wondrous), requires attunement
  - Feats: prerequisite text search
- Return merged `{...data, ...override_data}` when override exists
- Pagination: LIMIT/OFFSET with total count

**2.3** Register routes in `apps/server/src/app.ts`

**2.4** Backward compatibility: Update `custom-content.service.ts` to delegate to `content-library.service.ts`

### Phase 3: Real-Time Synchronization
> Dependency: Phase 2

**3.1** Add socket events to `packages/shared/src/types/realtime.ts`:

| Event | Direction | Payload | Audience |
|---|---|---|---|
| `content:import_started` | S→C | `{ campaignId, sources[], types[] }` | Campaign room |
| `content:import_progress` | S→C | `{ campaignId, source, type, processed, total }` | DM only |
| `content:import_completed` | S→C | `{ campaignId, source, counts: Record<string, number> }` | Campaign room |
| `content:source_removed` | S→C | `{ campaignId, source }` | Campaign room |
| `content:override_updated` | S→C | `{ campaignId, contentId, type, name }` | Campaign room |

**3.2** Server: emit events from `content-library.service.ts` via `getIO()`
**3.3** Client `useSessionSocket.ts`: handle new events, invalidate TanStack Query content keys
**3.4** Add Zod schemas for new event payloads

### Phase 4: Client — Content Library UI
> Dependency: Phase 2, Phase 3

**4.1** `apps/client/src/services/content-library.service.ts` — API client functions
**4.2** `apps/client/src/hooks/useContentLibrary.ts` — TanStack Query hooks:
  - `useAvailableSources(campaignId)`, `useImportedSources(campaignId)`
  - `useImportSources()` mutation
  - `useRemoveSource()` mutation
  - `useContentBrowse(campaignId, type, filters)` with pagination
  - `useContentDetail(campaignId, type, contentId)`
  - `useContentOverride()` mutation
  - `useRevertOverride()` mutation

**4.3** New pages/components:

| Component | Purpose |
|---|---|
| `ContentLibraryPage.tsx` | `/campaigns/:id/content` — source book management + content browser |
| `SourceBookSelector.tsx` | Grouped checkbox list (core/supplement/adventure) with import button + progress |
| `ImportedSourcesList.tsx` | Shows imported sources with counts and remove button |
| `ContentBrowser.tsx` | Tabbed browser: Spells / Monsters / Items / Classes / Races / Backgrounds / Feats / Conditions / etc. |
| `ContentSearchBar.tsx` | Name search + type-specific filter controls |
| `ContentDetailPanel.tsx` | Full detail view with override editing for DMs |
| `SpellCard.tsx` | 5e-styled spell detail card |
| `MonsterStatBlock.tsx` | Upgrade existing `StatBlock5etools.tsx` to use campaign content |
| `ItemCard.tsx` | Item detail card |
| `ClassDetail.tsx` | Class overview with features and subclasses |

**4.4** Content picker dialogs (reusable, for character creation/level-up):

| Picker | Used in |
|---|---|
| `SpellPicker.tsx` | Character spell selection (filtered by class) |
| `FeatPicker.tsx` | Level up feat choice |
| `RacePicker.tsx` | Character creation race selection |
| `BackgroundPicker.tsx` | Character creation background selection |
| `ClassPicker.tsx` | Character creation / multiclass class selection |
| `ItemPicker.tsx` | Shop stock, starting equipment |
| `SubclassPicker.tsx` | Level up subclass selection |
| `OptionalFeaturePicker.tsx` | Invocations, fighting styles, maneuvers, etc. |

**4.5** Update routes in `apps/client/src/app/routes.tsx` — add `/campaigns/:id/content`
**4.6** Update `Sidebar.tsx` — add Content Library nav link (when in campaign context)
**4.7** Upgrade existing SRD browsers to show campaign content + SRD fallback

### Phase 5: SRD Seed Upgrade
> Dependency: Phase 0 (parsers)

Replace the manually-curated seed data files with 5etools-sourced SRD content.

**5.1** Create `apps/server/src/db/seed/seed-srd-from-5etools.ts`:
  - Read 5etools data files
  - Filter entries where `srd52 === true || basicRules2024 === true`
  - Parse through Phase 0 parsers
  - Upsert into existing `srd_*` tables
  - This replaces the hand-maintained `data/spells.ts`, `data/classes.ts`, etc.

**5.2** Update `seed.ts` to call the new 5etools-based seeder
**5.3** Keep old seed files as fallback (in case 5etools data dir not available)

### Phase 6: Test Campaign Seed
> Dependency: Phase 0-5

Create a comprehensive test campaign with all data imported and high-level characters.

**6.1** Create `apps/server/src/db/seed/seed-test-campaign.ts`:

**Campaign:**
- Name: "Legends of the Forgotten Realms" (or similar)
- DM: Thorin
- All 5etools source books imported (full content library)
- Status: active

**Players & Characters (5 characters, all level 20, diverse builds):**

| User | Character | Build | Why this build |
|---|---|---|---|
| **Arwen** | Level 20 Wizard (Evoker) | Full caster, all 9 spell levels, prepared spells, ritual caster, arcane recovery | Tests full spellcasting, concentration, spell slots, cantrip scaling |
| **Gandalf** | Level 14 Fighter (Champion) / Level 6 Warlock (Fiend) | Multiclass melee+caster, Extra Attack, Action Surge, Pact Magic + Fighter slots, Eldritch Invocations | Tests multiclassing, separate spell slot pools, optional features, martial + caster hybrid |
| **Legolas** | Level 20 Ranger (Hunter) | Half-caster, TWF/Archery, favored enemies, spells known, fighting styles | Tests half-caster progression, fighting style optional features, ranger-specific mechanics |
| **Samwise** | Level 15 Cleric (Life Domain) / Level 5 Paladin (Oath of Devotion) | Multiclass divine casters, Channel Divinity, Lay on Hands, Divine Smite, heavy armor | Tests divine multiclass, shared spell list, Channel Divinity from both classes, healing mechanics |
| **Daenerys** | Level 20 Sorcerer (Draconic Sorcery) | Full caster, Metamagic, Sorcery Points, fire-themed, dragon ancestry | Tests sorcery points, metamagic optional features, resource tracking, damage type themed |

**Each character includes:**
- Full ability scores (using standard array or point buy, optimized for build)
- All proficiencies (skills, tools, weapons, armor, saving throws, languages)
- Full spell lists (prepared/known as appropriate for class)
- Equipment (weapons, armor, magic items from campaign content)
- Class resources (Ki, Rage, Sorcery Points, Channel Divinity, etc.)
- All class features and subclass features for their level
- Feats (selected from campaign content library)
- Background with proficiencies
- Death save tracking (clean slate)
- HP calculated correctly (max at level 1, average or rolled for subsequent)
- Resistances/immunities from racial/class features

**6.2** Wire into seed system: `pnpm --filter @nomenomen/server db:seed-test`

**6.3** Ensure the test campaign exercises:
- [ ] All 9 spell levels + cantrips
- [ ] Full caster, half caster, third caster (via Eldritch Knight subclass on Fighter would test this, but Champion is SRD — may need adjustment), pact magic
- [ ] Multiclassing with 2+ classes
- [ ] Multiclass spell slot calculation
- [ ] All SRD subclasses used
- [ ] Optional features (Eldritch Invocations, Fighting Styles, Metamagic)
- [ ] Class resources with different recharge types (short rest, long rest, dawn)
- [ ] Martial weapons + ranged + melee
- [ ] Heavy/medium/light armor + unarmored
- [ ] Concentration spells
- [ ] Ritual spells
- [ ] Healing spells + healing class features
- [ ] Conditions application (from spells/features)
- [ ] Magic items with attunement
- [ ] All races represented across characters
- [ ] Multiple backgrounds

### Phase 7: Integration with Existing Systems
> Dependency: Phases 0-6 + ongoing per-feature

This phase wires the content library into existing app features. Each sub-item maps to existing ETAP roadmap items.

**7.1** Character Creation Wizard integration:
- Race picker → campaign content races
- Class picker → campaign content classes
- Background picker → campaign content backgrounds  
- Starting equipment → campaign content base items
- Starting spells → campaign content spells (class-filtered)
- Auto-assign proficiencies from class/race/background data

**7.2** Level Up integration:
- Feat picker → campaign content feats
- Spell picker → campaign content spells (new spells for level)
- Subclass picker → campaign content subclasses (at appropriate level)
- Optional feature picker → campaign content optional features (by featureType)
- Auto-grant class features for the new level

**7.3** Spell system integration:
- Spell browser → campaign content spells
- Spell slot auto-calculation from class data
- Upcasting rules from spell data
- Prepared vs known spell tracking

**7.4** Shop system integration:
- DM adds items from campaign content to shop stock
- Item detail cards from campaign content

**7.5** Bestiary integration:
- Monster browser → campaign content monsters
- Quick-add to map from bestiary
- Stat block rendering from campaign content

**7.6** Conditions integration:
- Condition tooltips from campaign content conditions
- Effect tracking based on condition mechanical data

---

## Revised Roadmap (replaces `plans/dndapka-roadmap.md`)

### How content library maps to existing ETAPs

| ETAP | Status after content library |
|---|---|
| **ETAP 1** (Critical bugs) | ✅ Complete |
| **ETAP 2** (5.5e compliance) | **Dissolved** — importing XPHB/XDMG/XMM source books gives full 2024 content. No manual audit needed. |
| **ETAP 3** (Character creator) | **Unblocked** — content pickers for race/class/background/equipment/spells |
| **ETAP 4** (Character sheet) | **Partially unblocked** — feat import, spell data, item descriptions from content library |
| **ETAP 5** (Spells) | **Unblocked** — full spell database with class filtering and upcasting |
| **ETAP 6** (Multiclassing) | **Data ready** — class prereqs, proficiency gains, spell slot tables from 5etools |
| **ETAP 7** (Map & tokens) | No change — map features independent of content system |
| **ETAP 8** (DM Tools) | **Unblocked** — full bestiary with all monsters and stat blocks |
| **ETAP 9** (Summons) | **Enhanced** — summon stat blocks from content library |
| **ETAP 10** (Nice to have) | **Enhanced** — item database for marketplace |

### New implementation order

```
1. ETAP 1 ✅ (done)
2. Content Library Phases 0-4 (parser, schema, server, realtime, client UI)
3. Content Library Phase 5 (SRD seed upgrade)
4. Content Library Phase 6 (test campaign seed)
5. ETAP 3 — Character creator (now uses content pickers)
6. ETAP 4 — Character sheet (spell slots, resources, feats from content)
7. ETAP 5 — Spells (full spell system with content library)
8. ETAP 6 — Multiclassing (class data from content library)
9. Content Library Phase 7 (integration with above ETAPs — done incrementally)
10. ETAP 7 — Map & tokens
11. ETAP 8 — DM Tools (bestiary from content library)
12. ETAP 9-10 — Summons, nice-to-have
```

---

## File Changes Summary

### New files (30+)

| Category | Files |
|---|---|
| **Parsers** (shared) | `packages/shared/src/parsers/5etools/` — 17 files (types, entries, copy-resolver, source-registry, spell/monster/item/class/race/background/feat/condition/optional-feature/deity/misc parsers, spell-source-parser, index) |
| **Types** (shared) | `packages/shared/src/types/content-library.ts` |
| **Schemas** (shared) | `packages/shared/src/schemas/content-library.schema.ts` |
| **DB schema** | `apps/server/src/db/schema/campaign-content.ts`, `campaign-content-sources.ts` |
| **Server module** | `apps/server/src/modules/content-library/content-library.routes.ts`, `content-library.service.ts` |
| **Seed** | `apps/server/src/db/seed/seed-srd-from-5etools.ts`, `seed-test-campaign.ts` |
| **Client services** | `apps/client/src/services/content-library.service.ts` |
| **Client hooks** | `apps/client/src/hooks/useContentLibrary.ts` |
| **Client pages** | `apps/client/src/pages/ContentLibraryPage.tsx` |
| **Client components** | `apps/client/src/components/content/` — SourceBookSelector, ImportedSourcesList, ContentBrowser, ContentSearchBar, ContentDetailPanel, SpellCard, ItemCard, ClassDetail, MonsterStatBlock |
| **Client pickers** | `apps/client/src/components/content/pickers/` — SpellPicker, FeatPicker, RacePicker, BackgroundPicker, ClassPicker, ItemPicker, SubclassPicker, OptionalFeaturePicker |

### Modified files (12)

| File | Change |
|---|---|
| `apps/server/src/db/schema/index.ts` | Export new tables |
| `apps/server/src/app.ts` | Register content-library routes |
| `apps/server/src/db/seed/seed.ts` | Call 5etools SRD seeder |
| `packages/shared/src/types/realtime.ts` | Add content sync events + payloads |
| `packages/shared/src/types/index.ts` | Export content-library types |
| `packages/shared/src/schemas/realtime.schema.ts` | Add Zod schemas for content events |
| `packages/shared/src/schemas/index.ts` | Export content-library schemas |
| `apps/server/src/modules/realtime/realtime.handlers.ts` | Handle content socket events |
| `apps/client/src/hooks/useSessionSocket.ts` | Handle content sync events, invalidate queries |
| `apps/client/src/app/routes.tsx` | Add content library route |
| `apps/client/src/components/layout/Sidebar.tsx` | Add Content Library nav link |
| `apps/server/src/modules/custom-content/custom-content.service.ts` | Delegate to content-library |

### Migration
- 1 new Drizzle migration file for `campaign_content` + `campaign_content_sources` tables

---

## Technical Details

### Environment Configuration

```env
# Path to 5etools data directory (required for import feature)
FIVETOOLS_DATA_DIR=./5etools-v2.28.0/data

# If not set, import from file system is disabled; only upload-based import works
```

### Import Pipeline Architecture

```
DM clicks "Import" for selected sources
  → POST /campaigns/:id/content/import { sources: ["XPHB", "XGE"] }
  → Server validates DM role
  → For each source:
    → Emit content:import_started
    → Discover data files (index.json + top-level files)
    → Load cross-reference data (sources.json, items-base.json)
    → For each content type found:
      → Read & parse JSON through type parser
      → Resolve _copy templates
      → Resolve baseItem inheritance
      → Inject spell→class mapping
      → Batch upsert into campaign_content (100 per batch)
      → Emit content:import_progress after each batch
    → Record in campaign_content_sources with counts
    → Emit content:import_completed
  → All players' content caches auto-invalidate
```

### Override System

When DM edits a content entry:
```
PATCH /campaigns/:id/content/:contentId/override
Body: { override_data: { hp: { average: 200 }, name: "Super Goblin" } }

→ Stored in override_data JSONB column
→ Client reads: { ...data, ...override_data }
→ DELETE .../override reverts to original
→ Re-import does NOT overwrite override_data
```

### Query Resolution (Dual-Source Fallback)

For character-facing queries (spells, items, classes):
```
1. Query campaign_content WHERE campaign_id = :id AND content_type = :type
2. If no campaign content exists for this type, fall back to srd_* table
3. If both exist, union results with campaign content taking priority
4. Existing character FK refs to srd_* tables remain valid
```

### Data Scale Estimates

| Scenario | Records in campaign_content |
|---|---|
| SRD-only campaign (no imports) | 0 (uses global SRD tables) |
| PHB + DMG + MM (core) | ~4,000 |
| Core + XGE + TCE + VGtM | ~8,000 |
| All source books (test campaign) | ~30,000-50,000 |

At ~2KB average per JSONB row, a full import is ~60-100MB per campaign. Acceptable for per-campaign isolation with proper indexing.

### Real-Time Sync Events

```
content:import_started   → Campaign room → Show "DM is importing content..." toast
content:import_progress  → DM only       → Update progress bar
content:import_completed → Campaign room → Invalidate content queries, show "New content available" toast
content:source_removed   → Campaign room → Invalidate content queries
content:override_updated → Campaign room → Invalidate specific content entry
```

---

## Risk Mitigation

| Risk | Mitigation |
|---|---|
| 5etools format varies across books | Comprehensive parser tests with sample data from multiple sources |
| Large imports slow down server | Batch processing (100/chunk), async with progress events, no blocking main thread |
| JSONB query performance at scale | Composite indexes on `(campaign_id, content_type)`, consider GIN index on `data` for deep JSONB queries |
| Test campaign seed is complex | Build incrementally — seed campaign first, then add characters one at a time, validate each |
| Override conflicts on re-import | `override_data` is separate column, re-import only touches `data` column |
| Backward compatibility with existing characters | Dual-source fallback ensures existing FK refs to srd_* tables keep working |

---

## Pre-Implementation Step

**First action when implementation begins:** Copy this plan to `plans/5etools-content-system.md` and update `plans/dndapka-roadmap.md` with the revised implementation order from the "Revised Roadmap" section above.

---

## Build Gate Checkpoints

After each phase, verify:
```bash
pnpm --filter @nomenomen/shared build
pnpm --filter @nomenomen/server build  
pnpm --filter @nomenomen/client build
pnpm --filter @nomenomen/server typecheck
pnpm --filter @nomenomen/client typecheck
pnpm --filter @nomenomen/server lint
pnpm --filter @nomenomen/client lint
```

After Phase 1 (schema changes):
```bash
pnpm --filter @nomenomen/server db:migrate
```

After Phase 5-6 (seed changes):
```bash
pnpm --filter @nomenomen/server db:seed
pnpm --filter @nomenomen/server db:seed-test  # new command
```
