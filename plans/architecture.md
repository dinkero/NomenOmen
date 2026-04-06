# NomenOmen — D&D 5e (2024) Virtual Tabletop Platform

## Architecture Document

**Version:** 1.0  
**Date:** 2026-03-31  
**Status:** Draft  

---

## Table of Contents

1. [Vision & Goals](#1-vision--goals)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Tech Stack](#3-tech-stack)
4. [System Components](#4-system-components)
5. [Data Models](#5-data-models)
6. [PDF Import Pipeline](#6-pdf-import-pipeline)
7. [Real-Time Engine](#7-real-time-engine)
8. [Map & VTT System](#8-map--vtt-system)
9. [Combat & Rules Engine](#9-combat--rules-engine)
10. [SRD Data System](#10-srd-data-system)
11. [API Design](#11-api-design)
12. [Authentication & Authorization](#12-authentication--authorization)
13. [File Storage](#13-file-storage)
14. [Project Structure](#14-project-structure)
15. [Implementation Phases](#15-implementation-phases)
16. [Azure Cloud Deployment](#16-azure-cloud-deployment)
17. [Logging, Monitoring & Observability](#17-logging-monitoring--observability)
18. [Backup & Disaster Recovery](#18-backup--disaster-recovery)
19. [Settings & Configuration](#19-settings--configuration)
20. [Admin Panel](#20-admin-panel)
21. [Development Setup & Testing](#21-development-setup--testing)

---

## 1. Vision & Goals

**NomenOmen** is a fully-featured, real-time multiplayer D&D 5e (2024 revision) Virtual Tabletop platform. It enables a Dungeon Master and players to run complete campaigns entirely within the browser.

### Core Capabilities

**Character & Player Experience:**
- **Character Management** — Create, edit, level up, and import characters from D&D Beyond PDFs
- **Campaign Management** — Organize sessions, notes, NPCs, locations, and lore
- **Real-Time Multiplayer** — All players see the same state simultaneously via WebSockets
- **Interactive Battle Maps** — 2D grid maps with image backgrounds, token placement, movement, fog of war, and dynamic lighting
- **Full Combat Engine** — Initiative tracking, HP management, damage/healing, conditions, death saves, concentration, saving throws — all automated per 5e 2024 rules
- **Action Economy** — Full turn structure: Action, Bonus Action, Reaction, Free Object Interaction, Movement tracking per turn
- **Movement System** — Movement types (walk, fly, swim, climb, burrow), difficult terrain, opportunity attacks, dash/disengage
- **Cover & Range** — Half/three-quarters/full cover, ranged attack disadvantage rules, reach vs range
- **SRD Database** — Built-in monsters, spells, items, conditions, class features, races, backgrounds, and feats from the 5e SRD
- **Dice Roller** — Full dice expression engine with advantage/disadvantage, modifiers, and roll history
- **Monster/NPC Builder** — Create custom creatures with stat blocks
- **NPC Tracker** — Quest givers, merchants, and story NPCs separate from combat creatures
- **Encounter Builder** — Build and balance encounters with CR calculations and XP budgets
- **Spell Management** — Spell slot tracking, concentration, spell effects automation, AoE templates on map
- **Class Resources** — Ki points, Rage, Channel Divinity, Bardic Inspiration, Sorcery Points, Wild Shape, and any custom resource
- **Inventory & Equipment** — Item tracking, attunement slots, encumbrance, currency/gold management
- **Proficiency Tracking** — Weapons, armor, tools, languages, and saving throws
- **Ability Checks** — Skill checks, tool checks, contested checks with advantage/disadvantage
- **XP & Leveling** — XP tracking, milestone leveling option, level-up wizard with multiclass support
- **Journal & Notes** — Shared and private notes, handouts, session logs
- **Chat System** — In-game chat with whisper/private messages (DM-to-player)
- **Ambiance System** — Sound effects and music board for atmosphere

**Smooth Gameplay UX:**
- **Player Hotbar** — Customizable quick-action bar for one-click attacks, spells, and abilities
- **Quick Stats Popup** — Hover over any token to see HP, AC, conditions without opening full sheet
- **Combat Log** — Scrollable history of all actions, damage, and saves during combat
- **Damage Preview** — "This will deal approximately 24 damage (8d6)" before confirming
- **Target Highlighting** — Valid targets highlighted when selecting an action
- **Distance Display** — Live distance shown when hovering over tokens during combat
- **Advantage/Disadvantage Toggle** — One-click toggle before any roll
- **Concentration Indicator** — Clear visual showing who's concentrating on what spell
- **Turn Timer** — Optional configurable timer to keep combat moving
- **Ready/Delay Turn** — Standard combat option to hold action or change initiative position
- **Undo System** — Recover from misclicks (HP changes, token moves, dice rolls)
- **Group Rolls** — DM can request "Everyone roll Perception" with auto-collected results
- **Mass Saving Throws** — When 10 goblins need to save vs Fireball, auto-roll all at once
- **Player Ready Indicator** — Shows when players are ready for their turn
- **Reaction Queue** — Smart prompts for Shield, Counterspell, Opportunity Attacks

**DM Quality of Life:**
- **Token Templates** — Save configured tokens (Goblin with HP, attacks, token image) for instant spawn
- **Encounter Templates** — Save "4 Goblins + 1 Hobgoblin" as reusable encounter preset
- **Map Scene Presets** — Quick-switch between prepared map states ("Town Day" vs "Town Night")
- **Drag-and-Drop Spawning** — Drag creature from bestiary directly onto map
- **Initiative Bulk Add** — Add multiple identical creatures to initiative at once
- **Condition Presets** — Save common condition combos ("Prone + Restrained")
- **NPC Voice Notes** — Quick reference for NPC voices/personalities during RP
- **Session Recap Generator** — Auto-summarize key events from roll log and combat log
- **Split Damage Types** — Handle "6 slashing + 2d6 fire" attacks properly
- **Flanking Toggle** — Optional variant rule support with visual indicator
- **Mark Target** — Visual indicator on who the current attacker is targeting

---

## 2. High-Level Architecture

```mermaid
graph TB
    subgraph Client [Browser Client - React SPA]
        UI[UI Layer - React + Tailwind]
        Canvas[Map Canvas - PixiJS]
        WS_C[WebSocket Client]
        Store[State Management - Zustand]
    end

    subgraph Gateway [API Gateway - Nginx]
        LB[Load Balancer / Reverse Proxy]
    end

    subgraph Backend [Backend Services - Node.js]
        API[REST API - Fastify]
        WS_S[WebSocket Server - Socket.io]
        RulesEngine[D&D 5e Rules Engine]
        PDFParser[PDF Import Service]
        MapEngine[Map / Lighting Engine]
    end

    subgraph Data [Data Layer]
        PG[(PostgreSQL - Primary DB)]
        Redis[(Redis - Sessions + PubSub)]
        S3[(MinIO/S3 - File Storage)]
    end

    Client -->|HTTPS| Gateway
    Gateway -->|HTTP| API
    Gateway -->|WSS| WS_S
    API --> PG
    API --> Redis
    API --> S3
    WS_S --> Redis
    WS_S --> PG
    RulesEngine --> PG
    PDFParser --> PG
    MapEngine --> PG
    MapEngine --> S3
```

### Architecture Style

- **Modular Monolith** — A single deployable Node.js application with clearly separated internal modules. This avoids microservice complexity while maintaining clean boundaries. Modules can be extracted to services later if needed.
- **Event-Driven Real-Time** — WebSocket connections managed through Socket.io with Redis PubSub for horizontal scaling.
- **Server-Authoritative** — All game state changes are validated and applied on the server. Clients send intents; server resolves outcomes.

---

## 3. Tech Stack

### Frontend
| Technology | Purpose |
|---|---|
| **React 19** | UI framework |
| **TypeScript** | Type safety across the entire codebase |
| **Vite** | Build tool and dev server |
| **Zustand** | Lightweight state management |
| **TanStack Query** | Server state, caching, and data fetching |
| **PixiJS 8** | Hardware-accelerated 2D canvas for maps |
| **Tailwind CSS 4** | Utility-first styling |
| **Radix UI** | Accessible headless UI primitives |
| **Socket.io Client** | Real-time WebSocket communication |
| **React Router 7** | Client-side routing |
| **Zod** | Runtime schema validation (shared with backend) |

### Backend
| Technology | Purpose |
|---|---|
| **Node.js 22** | Runtime |
| **TypeScript** | Type safety |
| **Fastify** | High-performance HTTP framework |
| **Socket.io** | WebSocket server with rooms and namespaces |
| **Drizzle ORM** | Type-safe SQL query builder and migrations |
| **Zod** | Request/response validation |
| **pdf-parse / pdf.js** | PDF text extraction for D&D Beyond imports |
| **Sharp** | Image processing for map tiles and tokens |
| **Bull + BullMQ** | Job queue for async tasks like PDF processing |
| **Passport.js** | Authentication strategies |
| **pino** | Structured logging |

### Data & Infrastructure
| Technology | Purpose |
|---|---|
| **PostgreSQL 16** | Primary relational database (Azure Database for PostgreSQL in production) |
| **Redis 7** | Session store, WebSocket PubSub, caching (Azure Cache for Redis in production) |
| **MinIO** (local) / **Azure Blob Storage** (production) | Map images, token art, character portraits, PDFs |
| **Docker + Docker Compose** | Containerized local development |
| **Azure Container Apps** | Production compute (Fastify + Socket.io server) |
| **Azure Static Web Apps** | Production frontend hosting |
| **Azure Front Door** | CDN, WAF, SSL termination |
| **Bicep** | Infrastructure as Code for Azure resources |
| **GitHub Actions** | CI/CD pipeline |

### Shared
| Technology | Purpose |
|---|---|
| **Turborepo** | Monorepo management |
| **Shared TypeScript package** | Common types, Zod schemas, dice parser, rules constants |

---

## 4. System Components

### 4.1 Component Diagram

```mermaid
graph LR
    subgraph Frontend
        CharSheet[Character Sheet UI]
        CharCreator[Character Creator / Level-Up Wizard]
        PDFImport[PDF Import UI]
        MapView[Map Viewport]
        CombatTracker[Combat Tracker]
        DiceRoller[Dice Roller]
        CampaignDash[Campaign Dashboard]
        EncounterBuilder[Encounter Builder]
        SpellBook[Spell Book]
        Inventory[Inventory Manager]
        Journal[Journal / Notes]
        CreatureBuilder[Creature Builder]
        NPCTracker[NPC Tracker]
        ChatPanel[Chat / Whisper Panel]
        AmbianceBoard[Ambiance / Music Board]
        AbilityChecker[Ability Check Roller]
    end

    subgraph Backend Modules
        AuthMod[Auth Module]
        CharMod[Character Module]
        CampaignMod[Campaign Module]
        CombatMod[Combat Module]
        MovementMod[Movement / Cover Module]
        MapMod[Map Module]
        SpellMod[Spell Module]
        CreatureMod[Creature Module]
        NPCMod[NPC Module]
        ItemMod[Item Module]
        DiceMod[Dice Module]
        PDFMod[PDF Import Module]
        SRDMod[SRD Data Module]
        ChatMod[Chat Module]
        AmbianceMod[Ambiance Module]
        RTMod[Real-Time Module]
    end
```

### 4.2 Module Responsibilities

| Module | Responsibility |
|---|---|
| **Auth** | User registration, login, JWT tokens, session management, role-based access |
| **Character** | CRUD for player characters, ability scores, HP, level-up, class features, proficiencies, currencies, resources, multiclass |
| **Campaign** | Campaign creation, player invitations, session scheduling, shared state, XP/milestone tracking |
| **Combat** | Initiative, turn order, action economy (action/bonus/reaction tracking), attacks, damage resolution, conditions, death saves, legendary/lair actions |
| **Movement** | Movement validation, speed tracking, difficult terrain, opportunity attack triggers, cover calculation, range checking |
| **Map** | Map CRUD, layers, grid configuration, fog of war state, dynamic lighting, tokens, terrain zones, walls, doors |
| **Spell** | Spell database, spell slot management, concentration tracking, spell effect resolution, AoE templates on map |
| **Creature** | Monster stat blocks, custom creature builder, SRD creature data, legendary/lair action definitions |
| **NPC** | Non-combat NPC management — quest givers, merchants, allies, story characters |
| **Item** | Equipment, magic items, inventory management, attunement, encumbrance, weapon properties |
| **Dice** | Dice expression parser, roll execution, roll history, advantage/disadvantage, contested rolls |
| **PDF Import** | D&D Beyond PDF parsing, field extraction, character data mapping |
| **SRD Data** | Seed data for spells, monsters, items, conditions, class features, races, backgrounds, feats |
| **Chat** | In-game messaging, whisper/private messages, emotes, system messages, roll result sharing |
| **Ambiance** | Audio track management, playlists, music/sfx playback control, volume sync |
| **Real-Time** | WebSocket connection management, room-based broadcasting, state synchronization, reconnection |

---

## 5. Data Models

### 5.1 Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ CHARACTER : owns
    USER ||--o{ CAMPAIGN : creates
    USER }o--o{ CAMPAIGN : "joins as player"
    CAMPAIGN ||--o{ SESSION : contains
    CAMPAIGN ||--o{ MAP : has
    CAMPAIGN ||--o{ ENCOUNTER : has
    CAMPAIGN ||--o{ JOURNAL_ENTRY : has
    CAMPAIGN ||--o{ NPC : has
    CAMPAIGN ||--o{ CHAT_MESSAGE : has
    CAMPAIGN ||--o{ AMBIANCE_TRACK : has
    CAMPAIGN ||--o{ AMBIANCE_PLAYLIST : has
    CAMPAIGN ||--o{ LOCATION : "has world locations"

    SESSION ||--o| MAP : "active map"
    SESSION ||--o| ENCOUNTER : "active encounter"

    CHARACTER ||--o{ CHARACTER_CLASS : "has classes"
    CHARACTER ||--o{ CHARACTER_SPELL : "knows spells"
    CHARACTER ||--o{ CHARACTER_ITEM : "carries items"
    CHARACTER ||--o{ CHARACTER_FEATURE : "has features"
    CHARACTER ||--|| CHARACTER_STATS : "has ability scores"
    CHARACTER ||--o{ CHARACTER_PROFICIENCY : "has proficiencies"
    CHARACTER ||--|| CHARACTER_CURRENCY : "has gold"
    CHARACTER ||--o{ CHARACTER_RESOURCE : "has resources like Ki or Rage"
    CHARACTER ||--o{ CHARACTER_SKILL : "has skills"
    CHARACTER ||--o{ CHARACTER_ATTACK : "has attacks"
    CHARACTER_SPELL }o--|| SPELL : "references"

    MAP ||--o{ MAP_LAYER : contains
    MAP ||--o{ MAP_TOKEN : has
    MAP ||--o{ LIGHT_SOURCE : has
    MAP ||--o{ FOG_REGION : has
    MAP ||--o{ MAP_WALL : has
    MAP ||--o{ TERRAIN_ZONE : has
    MAP ||--o{ MAP_AOE_TEMPLATE : has
    MAP_TOKEN ||--o| CHARACTER : "linked to"
    MAP_TOKEN ||--o| CREATURE : "linked to"
    MAP_AOE_TEMPLATE ||--o| SPELL : "spell effect"

    LOCATION ||--o| MAP : "associated map"
    LOCATION ||--o| LOCATION : "parent location"

    ENCOUNTER ||--o{ COMBATANT : includes
    ENCOUNTER ||--|| COMBAT_STATE : "has state"
    COMBATANT ||--o| CHARACTER : "is a"
    COMBATANT ||--o| CREATURE : "is a"
    COMBATANT ||--o| MAP_TOKEN : "token on map"
    COMBATANT ||--o{ CONDITION_EFFECT : "affected by"

    NPC ||--o| CREATURE : "optional stat block"

    CREATURE ||--o{ CREATURE_ACTION : "has actions"
    CREATURE ||--o{ CREATURE_TRAIT : "has traits"

    SPELL }o--o{ CLASS : "available to classes"
    ITEM ||--o{ ITEM_PROPERTY : "has properties"
```

### 5.2 Core Tables

#### `users`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| email | VARCHAR(255) | Unique email |
| username | VARCHAR(50) | Display name |
| password_hash | VARCHAR(255) | bcrypt hash |
| avatar_url | TEXT | Profile image |
| created_at | TIMESTAMPTZ | Registration time |
| updated_at | TIMESTAMPTZ | Last modified |

#### `campaigns`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(255) | Campaign name |
| description | TEXT | Campaign description |
| dm_user_id | UUID | FK to users — the DM |
| settings | JSONB | House rules, variant rules toggles |
| invite_code | VARCHAR(20) | Unique join code |
| status | ENUM | active, paused, completed |
| leveling_mode | ENUM | xp, milestone |
| current_session | INT | Current session number |
| created_at | TIMESTAMPTZ | - |
| updated_at | TIMESTAMPTZ | - |

#### `sessions`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| session_number | INT | Session number in campaign |
| title | VARCHAR(255) | Session title |
| scheduled_for | TIMESTAMPTZ | When session is planned (nullable) |
| started_at | TIMESTAMPTZ | When session actually started (nullable) |
| ended_at | TIMESTAMPTZ | When session ended (nullable) |
| summary | TEXT | Post-session recap |
| dm_notes | TEXT | Private DM notes for the session |
| status | ENUM | planned, in_progress, completed |
| active_map_id | UUID | FK to maps — map shown during session (nullable) |
| active_encounter_id | UUID | FK to encounters — current encounter (nullable) |

#### `locations`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| parent_id | UUID | FK to locations for nesting (nullable) |
| name | VARCHAR(255) | Location name |
| type | ENUM | world, continent, region, city, district, building, room, dungeon, wilderness, other |
| description | TEXT | Location description |
| image_url | TEXT | Location image |
| map_id | UUID | FK to maps (nullable — associated battle map) |
| notes | TEXT | DM notes |
| visible_to_players | BOOLEAN | Players can see in location list |

#### `campaign_players`
| Column | Type | Description |
|---|---|---|
| campaign_id | UUID | FK to campaigns |
| user_id | UUID | FK to users |
| character_id | UUID | FK to characters (nullable) |
| role | ENUM | dm, player |
| joined_at | TIMESTAMPTZ | - |

#### `characters`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| user_id | UUID | FK to users — owner |
| name | VARCHAR(255) | Character name |
| race | VARCHAR(100) | Species/race |
| subrace | VARCHAR(100) | Subrace if applicable |
| background | VARCHAR(100) | Background name |
| alignment | VARCHAR(50) | Alignment |
| level | INT | Total character level |
| experience_points | INT | XP (if using XP progression) |
| hit_points_max | INT | Max HP |
| hit_points_current | INT | Current HP |
| hit_points_temp | INT | Temporary HP |
| hit_dice_total | JSONB | e.g. {d8: 5, d10: 3} |
| hit_dice_used | JSONB | Used hit dice |
| armor_class | INT | Calculated AC |
| speed | JSONB | {walk: 30, fly: 0, swim: 0, ...} |
| initiative_bonus | INT | Initiative modifier |
| proficiency_bonus | INT | Proficiency bonus |
| inspiration | BOOLEAN | Has inspiration |
| death_saves | JSONB | {successes: 0, failures: 0} |
| portrait_url | TEXT | Character image |
| notes | TEXT | Player notes |
| source | ENUM | manual, pdf_import |
| raw_pdf_data | JSONB | Original parsed PDF data for reference |
| created_at | TIMESTAMPTZ | - |
| updated_at | TIMESTAMPTZ | - |

#### `character_ability_scores`
| Column | Type | Description |
|---|---|---|
| character_id | UUID | FK to characters |
| strength | INT | STR score |
| dexterity | INT | DEX score |
| constitution | INT | CON score |
| intelligence | INT | INT score |
| wisdom | INT | WIS score |
| charisma | INT | CHA score |
| strength_save_proficient | BOOLEAN | Save proficiency |
| dexterity_save_proficient | BOOLEAN | Save proficiency |
| constitution_save_proficient | BOOLEAN | Save proficiency |
| intelligence_save_proficient | BOOLEAN | Save proficiency |
| wisdom_save_proficient | BOOLEAN | Save proficiency |
| charisma_save_proficient | BOOLEAN | Save proficiency |

#### `character_proficiencies`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| type | ENUM | weapon, armor, tool, language, other |
| name | VARCHAR(100) | e.g. Martial Weapons, Heavy Armor, Thieves Tools, Common, Elvish |
| source | VARCHAR(100) | Where proficiency comes from (class, race, background, feat) |

#### `character_currencies`
| Column | Type | Description |
|---|---|---|
| character_id | UUID | FK to characters |
| copper | INT | CP |
| silver | INT | SP |
| electrum | INT | EP |
| gold | INT | GP |
| platinum | INT | PP |

#### `character_resources`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| name | VARCHAR(100) | e.g. Ki Points, Rage, Bardic Inspiration, Sorcery Points, Channel Divinity, Wild Shape |
| current | INT | Current uses remaining |
| max | INT | Maximum uses |
| recharge | ENUM | short_rest, long_rest, dawn, none |
| source | VARCHAR(100) | Class/subclass source |

#### `character_classes`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| class_name | VARCHAR(100) | Class name |
| subclass_name | VARCHAR(100) | Subclass (nullable) |
| level | INT | Levels in this class |
| is_primary | BOOLEAN | Is this the starting class |

#### `character_skills`
| Column | Type | Description |
|---|---|---|
| character_id | UUID | FK to characters |
| skill_name | VARCHAR(50) | e.g. Athletics, Stealth |
| proficient | BOOLEAN | Has proficiency |
| expertise | BOOLEAN | Has expertise (double prof) |

#### `character_spells`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| spell_id | UUID | FK to spells |
| known | BOOLEAN | Permanently known (Sorcerer, Bard, Ranger, etc.) |
| in_spellbook | BOOLEAN | In spellbook (Wizard) |
| prepared | BOOLEAN | Currently prepared (Wizard, Cleric, Druid, Paladin) |
| always_prepared | BOOLEAN | Always prepared (domain/subclass spells, racial spells) |
| source | VARCHAR(50) | Class, race, subclass, item, feat |
| source_class_id | UUID | FK to character_classes (for multiclass spellcasting) |

#### `character_attacks`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| name | VARCHAR(255) | Attack name (e.g. Longsword, Unarmed Strike) |
| item_id | UUID | FK to character_items (nullable for natural attacks) |
| attack_type | ENUM | melee_weapon, ranged_weapon, melee_spell, ranged_spell |
| ability | ENUM | str, dex, con, int, wis, cha | Which ability modifier to use |
| proficient | BOOLEAN | Proficient with this attack |
| magic_bonus | INT | +1/+2/+3 magical bonus |
| damage_dice | VARCHAR(50) | e.g. 1d8, 2d6 |
| damage_type | VARCHAR(50) | Slashing, Piercing, Fire, etc. |
| damage_ability | ENUM | str, dex, con, int, wis, cha, none | Ability added to damage |
| reach_range | VARCHAR(100) | e.g. 5 ft, 20/60 ft |
| properties | JSONB | finesse, versatile, two-handed, etc. |
| notes | TEXT | Additional notes |

#### `character_spell_slots`
| Column | Type | Description |
|---|---|---|
| character_id | UUID | FK to characters |
| slot_level | INT | 1-9 |
| total | INT | Max slots at this level |
| used | INT | Slots expended |

#### `character_items`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| item_id | UUID | FK to items (nullable for custom) |
| custom_name | VARCHAR(255) | Override name |
| quantity | INT | Stack count |
| equipped | BOOLEAN | Currently equipped |
| attuned | BOOLEAN | Attuned (for magic items) |
| notes | TEXT | Item-specific notes |

#### `character_features`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| name | VARCHAR(255) | Feature name |
| description | TEXT | Feature description |
| source | VARCHAR(100) | Class, race, feat, background |
| uses_max | INT | Max uses (nullable if unlimited) |
| uses_current | INT | Remaining uses |
| recharge | ENUM | short_rest, long_rest, dawn, none |

#### `maps`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| name | VARCHAR(255) | Map name |
| width | INT | Grid width in cells |
| height | INT | Grid height in cells |
| cell_size | INT | Pixels per grid cell |
| grid_type | ENUM | square, hex |
| grid_visible | BOOLEAN | Show grid overlay |
| background_image_url | TEXT | Background map image |
| is_active | BOOLEAN | Currently displayed to players |
| settings | JSONB | Grid color, opacity, snap settings |
| created_at | TIMESTAMPTZ | - |
| updated_at | TIMESTAMPTZ | - |

#### `map_tokens`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| character_id | UUID | FK to characters (nullable) |
| creature_id | UUID | FK to creatures (nullable) |
| label | VARCHAR(100) | Display label |
| x | FLOAT | Grid x position |
| y | FLOAT | Grid y position |
| size | ENUM | tiny, small, medium, large, huge, gargantuan |
| image_url | TEXT | Token image |
| visible_to_players | BOOLEAN | Hidden by DM or visible |
| conditions | JSONB | Active conditions array |
| current_hp | INT | Token HP override |
| max_hp | INT | Token max HP |
| elevation | INT | Elevation in feet |
| has_darkvision | BOOLEAN | Token can see in dark |
| darkvision_range | INT | Darkvision range in feet |
| vision_type | ENUM | normal, darkvision, blindsight, truesight, tremorsense |

#### `map_fog_regions`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| polygon | JSONB | Array of coordinate points |
| revealed | BOOLEAN | Has been revealed |

#### `light_sources`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| token_id | UUID | FK to map_tokens (nullable) |
| x | FLOAT | Position x |
| y | FLOAT | Position y |
| bright_radius | INT | Bright light radius in feet |
| dim_radius | INT | Dim light radius in feet |
| color | VARCHAR(7) | Hex color |
| enabled | BOOLEAN | Is active |

#### `map_walls`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| x1 | FLOAT | Start x |
| y1 | FLOAT | Start y |
| x2 | FLOAT | End x |
| y2 | FLOAT | End y |
| blocks_light | BOOLEAN | Blocks dynamic lighting |
| blocks_movement | BOOLEAN | Blocks token movement |
| is_door | BOOLEAN | Can be toggled open/closed |
| is_open | BOOLEAN | Current door state |

#### `map_aoe_templates`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| spell_id | UUID | FK to spells (nullable — can be used for non-spell effects too) |
| caster_token_id | UUID | FK to map_tokens — who placed it (nullable) |
| shape | ENUM | cone, sphere, cube, line, cylinder |
| origin_x | FLOAT | Starting point x |
| origin_y | FLOAT | Starting point y |
| direction | FLOAT | Direction angle in degrees (for cones/lines) |
| size | INT | Size in feet (radius for sphere, length for cone/line, side for cube) |
| height | INT | Height in feet (for cylinders, walls) |
| color | VARCHAR(7) | Hex color for rendering |
| visible_to_players | BOOLEAN | Show to players |
| persistent | BOOLEAN | Stays on map (e.g. Wall of Fire) vs one-time display |
| duration_rounds | INT | How many rounds it lasts (nullable) |
| created_at | TIMESTAMPTZ | When placed |

#### `terrain_zones`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| polygon | JSONB | Array of coordinate points |
| type | ENUM | difficult_terrain, hazard, water, lava, magical, obscured |
| movement_cost | FLOAT | Movement multiplier (2.0 for difficult terrain) |
| damage | VARCHAR(50) | Damage expression if hazard (nullable) |
| damage_type | VARCHAR(50) | Fire, Cold, etc. (nullable) |
| save_dc | INT | Save DC to avoid damage (nullable) |
| save_ability | VARCHAR(3) | STR, DEX, etc. (nullable) |
| description | VARCHAR(255) | DM description |
| color | VARCHAR(7) | Overlay color |
| visible_to_players | BOOLEAN | Show terrain overlay to players |

#### `encounters`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| map_id | UUID | FK to maps (nullable) |
| name | VARCHAR(255) | Encounter name |
| status | ENUM | preparing, active, completed |
| round | INT | Current round number |
| current_turn_index | INT | Index in initiative order |
| settings | JSONB | Encounter-specific rules |
| created_at | TIMESTAMPTZ | - |
| updated_at | TIMESTAMPTZ | - |

#### `combatants`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| encounter_id | UUID | FK to encounters |
| character_id | UUID | FK to characters (nullable) |
| creature_id | UUID | FK to creatures (nullable) |
| token_id | UUID | FK to map_tokens (nullable) |
| name | VARCHAR(255) | Display name |
| initiative_roll | INT | Rolled initiative |
| initiative_modifier | INT | Initiative bonus |
| hit_points_current | INT | Current HP in this encounter |
| hit_points_max | INT | Max HP |
| hit_points_temp | INT | Temp HP |
| armor_class | INT | AC |
| is_player | BOOLEAN | Is a player character |
| is_visible | BOOLEAN | Visible to players |
| sort_order | INT | Tiebreaker for initiative |
| status | ENUM | active, dead, unconscious, removed |
| movement_remaining | INT | Feet of movement left this turn |
| action_used | BOOLEAN | Has used action this turn |
| bonus_action_used | BOOLEAN | Has used bonus action this turn |
| reaction_used | BOOLEAN | Has used reaction this round |
| attacks_made | INT | Attacks made this turn |
| attacks_allowed | INT | Max attacks per action (Extra Attack etc.) |

#### `condition_effects`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| combatant_id | UUID | FK to combatants |
| condition_name | VARCHAR(50) | Blinded, Stunned, etc. |
| duration_rounds | INT | Remaining rounds (nullable for indefinite) |
| source | VARCHAR(255) | What caused it |
| save_dc | INT | DC to end (nullable) |
| save_ability | VARCHAR(3) | STR, DEX, etc. (nullable) |
| save_end_of_turn | BOOLEAN | Save at end of affected creatures turn |

#### `creatures` (SRD + custom)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns (null for SRD) |
| name | VARCHAR(255) | Creature name |
| size | ENUM | tiny, small, medium, large, huge, gargantuan |
| type | VARCHAR(50) | Beast, Fiend, Undead, etc. |
| alignment | VARCHAR(50) | - |
| armor_class | INT | AC |
| armor_description | VARCHAR(100) | e.g. natural armor |
| hit_points | INT | Average HP |
| hit_dice | VARCHAR(20) | e.g. 8d10+24 |
| speed | JSONB | Movement speeds |
| ability_scores | JSONB | {str, dex, con, int, wis, cha} |
| saving_throws | JSONB | Proficient saves with bonuses |
| skills | JSONB | Skill bonuses |
| damage_resistances | TEXT | - |
| damage_immunities | TEXT | - |
| damage_vulnerabilities | TEXT | - |
| condition_immunities | TEXT | - |
| senses | TEXT | Darkvision, etc. |
| languages | TEXT | - |
| challenge_rating | FLOAT | CR |
| experience_points | INT | XP value |
| is_srd | BOOLEAN | From SRD data |
| is_legendary | BOOLEAN | Has legendary actions |
| legendary_actions_count | INT | Number of legendary actions per round |
| source | VARCHAR(100) | Source book reference |
| image_url | TEXT | Creature art |

#### `creature_actions`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| creature_id | UUID | FK to creatures |
| name | VARCHAR(255) | Action name |
| description | TEXT | Full text |
| action_type | ENUM | action, bonus_action, reaction, legendary, lair |
| attack_bonus | INT | To-hit modifier (nullable) |
| damage | VARCHAR(100) | Damage expression e.g. 2d6+4 |
| damage_type | VARCHAR(50) | Slashing, Fire, etc. |
| reach_range | VARCHAR(100) | Reach or range |
| save_dc | INT | Save DC (nullable) |
| save_ability | VARCHAR(3) | Save ability (nullable) |
| recharge | VARCHAR(20) | e.g. 5-6, short rest |

#### `spells` (SRD + custom)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(255) | Spell name |
| level | INT | 0 for cantrips, 1-9 |
| school | VARCHAR(50) | Evocation, Abjuration, etc. |
| casting_time | VARCHAR(100) | 1 action, 1 minute, etc. |
| casting_time_type | ENUM | action, bonus_action, reaction, minute, hour, other |
| range | VARCHAR(100) | Self, 120 feet, Touch, etc. |
| range_feet | INT | Numeric range in feet (nullable) |
| components | VARCHAR(20) | V, S, M |
| material | TEXT | Material components description |
| material_cost | INT | Material cost in GP (nullable, for consumed components) |
| material_consumed | BOOLEAN | Material is consumed |
| duration | VARCHAR(100) | Instantaneous, Concentration up to 1 minute |
| duration_rounds | INT | Duration in rounds (nullable) |
| concentration | BOOLEAN | Requires concentration |
| ritual | BOOLEAN | Can be cast as ritual |
| description | TEXT | Full spell text |
| higher_levels | TEXT | At higher levels text |
| damage | VARCHAR(100) | Base damage expression |
| damage_scaling | JSONB | Cantrip scaling: {5: "2d10", 11: "3d10", 17: "4d10"} or slot scaling |
| damage_type | VARCHAR(50) | Damage type |
| healing | VARCHAR(100) | Healing expression (nullable) |
| healing_scaling | JSONB | Healing at higher levels |
| save_ability | VARCHAR(3) | Save ability (nullable) |
| save_effect | VARCHAR(100) | Effect on save (half damage, no effect, etc.) |
| attack_type | ENUM | melee_spell, ranged_spell, none (nullable) |
| aoe_shape | ENUM | cone, sphere, cube, line, cylinder, wall, ring (nullable) |
| aoe_size | INT | AoE size in feet (nullable) |
| conditions_applied | JSONB | Conditions this spell can apply |
| classes | JSONB | Array of class names that can cast this spell |
| vfx_category | VARCHAR(50) | Visual effect category (see spell-visualization.md) |
| vfx_data | JSONB | Full visual config: colors, animation, particles, vision-blocking, etc. |
| is_srd | BOOLEAN | From SRD data |
| source | VARCHAR(100) | Source reference |

> **For complete spell visualization details, see [Spell Visualization System](spell-visualization.md)** — covers all 320+ SRD spells categorized by visual effect type, cloud/obscurement rendering, persistent zone mechanics, wall spells, summoning, buff/debuff overlays, and rendering layers.

#### `items` (SRD + custom)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(255) | Item name |
| type | ENUM | weapon, armor, potion, scroll, wondrous, adventuring_gear, tool, etc. |
| rarity | ENUM | common, uncommon, rare, very_rare, legendary, artifact |
| description | TEXT | Full description |
| weight | FLOAT | Weight in pounds |
| cost | VARCHAR(50) | e.g. 50 gp |
| requires_attunement | BOOLEAN | - |
| attunement_requirement | TEXT | e.g. by a spellcaster |
| properties | JSONB | Weapon properties, AC bonus, etc. |
| damage | VARCHAR(50) | Weapon damage e.g. 1d8 |
| damage_type | VARCHAR(50) | Slashing, etc. |
| is_srd | BOOLEAN | From SRD data |
| is_magic | BOOLEAN | Is a magic item |

#### `classes` (SRD reference data)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(100) | Class name (Fighter, Wizard, etc.) |
| hit_die | INT | Hit die size (d6, d8, d10, d12) |
| primary_ability | VARCHAR(50) | Primary ability score |
| saving_throw_proficiencies | JSONB | Array of save proficiencies |
| armor_proficiencies | JSONB | Armor types |
| weapon_proficiencies | JSONB | Weapon types |
| tool_proficiencies | JSONB | Tool options |
| skill_choices | JSONB | {choose: 2, from: [Athletics, ...]} |
| spellcasting_ability | VARCHAR(3) | INT, WIS, CHA, or null |
| is_spellcaster | BOOLEAN | Has spellcasting |
| spell_progression | ENUM | full, half, third, pact, none |
| description | TEXT | Class description |

#### `class_features` (SRD)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| class_id | UUID | FK to classes |
| subclass_name | VARCHAR(100) | Subclass (nullable for base class features) |
| name | VARCHAR(255) | Feature name |
| level | INT | Level gained |
| description | TEXT | Feature description |
| has_uses | BOOLEAN | Has limited uses |
| uses_formula | VARCHAR(50) | e.g. "proficiency_bonus", "charisma_modifier", "3" |
| recharge | ENUM | short_rest, long_rest, dawn, none |

#### `subclasses` (SRD)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| class_id | UUID | FK to classes |
| name | VARCHAR(100) | Subclass name |
| description | TEXT | Subclass flavor text |
| subclass_level | INT | Level when subclass is chosen (1, 2, or 3) |

#### `races` (SRD reference data)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(100) | Race/species name |
| size | ENUM | small, medium |
| speed | INT | Base walking speed |
| ability_bonuses | JSONB | Default ability increases |
| traits | JSONB | Array of racial trait names and descriptions |
| languages | JSONB | Default languages |
| darkvision | INT | Darkvision range in feet (0 if none) |
| subraces | JSONB | Available subraces |
| description | TEXT | Race description |

#### `backgrounds` (SRD)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(100) | Background name |
| skill_proficiencies | JSONB | Granted skill proficiencies |
| tool_proficiencies | JSONB | Granted tool proficiencies |
| languages | JSONB | Granted languages |
| equipment | JSONB | Starting equipment |
| feature_name | VARCHAR(255) | Background feature name |
| feature_description | TEXT | Background feature description |
| personality_traits | JSONB | Suggested personality traits |
| ideals | JSONB | Suggested ideals |
| bonds | JSONB | Suggested bonds |
| flaws | JSONB | Suggested flaws |

#### `feats` (SRD)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(255) | Feat name |
| description | TEXT | Full feat text |
| prerequisite | TEXT | Prerequisites (nullable) |
| ability_increase | JSONB | Ability score increase options (nullable) |
| benefits | JSONB | Mechanical benefits (for automation) |

#### `conditions_reference` (SRD)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| name | VARCHAR(50) | Condition name |
| description | TEXT | Full condition rules text |
| effects | JSONB | Mechanical effects for automation |

#### `journal_entries`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| author_id | UUID | FK to users |
| title | VARCHAR(255) | Entry title |
| content | TEXT | Rich text / markdown content |
| type | ENUM | note, handout, session_log, lore |
| visible_to | JSONB | Array of user IDs or "all" |
| pinned | BOOLEAN | Pinned to top |
| created_at | TIMESTAMPTZ | - |
| updated_at | TIMESTAMPTZ | - |

#### `npcs`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| name | VARCHAR(255) | NPC name |
| description | TEXT | Appearance, personality |
| role | VARCHAR(100) | Quest giver, merchant, ally, villain, etc. |
| location | VARCHAR(255) | Where they can be found |
| race | VARCHAR(100) | NPC species |
| stat_block_id | UUID | FK to creatures (nullable, for combat-capable NPCs) |
| portrait_url | TEXT | NPC portrait image |
| notes | TEXT | DM-only notes |
| visible_to_players | BOOLEAN | Whether players can see this NPC in the NPC list |
| is_alive | BOOLEAN | Status |
| created_at | TIMESTAMPTZ | - |
| updated_at | TIMESTAMPTZ | - |

#### `chat_messages`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| sender_id | UUID | FK to users |
| sender_name | VARCHAR(255) | Display name (character or user) |
| content | TEXT | Message content |
| type | ENUM | message, whisper, emote, system, roll_result |
| recipient_id | UUID | FK to users (for whispers, nullable) |
| character_id | UUID | FK to characters (if speaking as character, nullable) |
| created_at | TIMESTAMPTZ | - |

#### `ambiance_tracks`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| name | VARCHAR(255) | Track name (e.g. Tavern, Battle, Forest) |
| url | TEXT | Audio file URL (stored in blob storage) |
| type | ENUM | music, sfx, ambiance |
| duration | INT | Duration in seconds |
| volume | FLOAT | Default volume 0.0-1.0 |

#### `ambiance_playlists`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| name | VARCHAR(255) | Playlist name (e.g. Combat Music, Exploration) |
| tracks | JSONB | Ordered array of track IDs |
| loop | BOOLEAN | Loop playlist |
| shuffle | BOOLEAN | Shuffle order |

#### `player_hotbar`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| character_id | UUID | FK to characters |
| slot_index | INT | Hotbar slot position (0-9) |
| type | ENUM | attack, spell, feature, item, macro, custom_roll |
| reference_id | UUID | FK to character_attacks, spells, character_features, etc. |
| label | VARCHAR(100) | Display label override |
| icon | VARCHAR(255) | Custom icon URL (nullable) |
| dice_expression | VARCHAR(100) | Custom roll expression (for custom_roll type) |

#### `token_templates`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| creature_id | UUID | FK to creatures |
| label | VARCHAR(100) | Default label (e.g. "Goblin") |
| image_url | TEXT | Token image |
| size | ENUM | tiny, small, medium, large, huge, gargantuan |
| has_darkvision | BOOLEAN | - |
| darkvision_range | INT | In feet |
| show_hp_bar | BOOLEAN | Show HP bar to players |
| color_ring | VARCHAR(7) | Token border color for easy identification |
| notes | TEXT | DM notes for this template |

#### `encounter_templates`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| name | VARCHAR(255) | Template name (e.g. "Goblin Ambush") |
| creatures | JSONB | Array of {creature_id, count, token_template_id, name_pattern} |
| difficulty | VARCHAR(50) | Easy, Medium, Hard, Deadly |
| total_xp | INT | Calculated total XP |
| notes | TEXT | DM notes |

#### `combat_log`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| encounter_id | UUID | FK to encounters |
| round | INT | Round number |
| turn_index | INT | Turn position |
| actor_name | VARCHAR(255) | Who performed the action |
| action_type | ENUM | attack, damage, heal, save, condition_add, condition_remove, spell_cast, death_save, movement, reaction, legendary_action, lair_action, other |
| description | TEXT | Human-readable description (e.g. "Gandalf hit Goblin A with Longsword for 12 slashing damage") |
| details | JSONB | Structured data: {roll, target, damage, etc.} |
| is_private | BOOLEAN | DM-only log entry |
| created_at | TIMESTAMPTZ | - |

#### `action_history` (Undo system)
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| user_id | UUID | FK to users who performed the action |
| entity_type | VARCHAR(50) | combatant, token, character, map, etc. |
| entity_id | UUID | ID of affected entity |
| action_type | VARCHAR(50) | hp_change, token_move, condition_change, etc. |
| previous_state | JSONB | State before the change |
| new_state | JSONB | State after the change |
| undone | BOOLEAN | Whether this action has been undone |
| created_at | TIMESTAMPTZ | - |

#### `condition_presets`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns (nullable for system-wide) |
| name | VARCHAR(100) | Preset name (e.g. "Web Effect") |
| conditions | JSONB | Array of {condition_name, duration_rounds, save_dc, save_ability} |

#### `map_scenes`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| name | VARCHAR(255) | Scene name (e.g. "Day", "Night", "After Explosion") |
| fog_state | JSONB | Snapshot of fog regions and revealed state |
| token_positions | JSONB | Snapshot of token positions |
| light_state | JSONB | Snapshot of light sources |
| wall_state | JSONB | Snapshot of walls and door states |
| terrain_state | JSONB | Snapshot of terrain zones |
| is_default | BOOLEAN | Default scene when map loads |

#### `roll_log`
| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| campaign_id | UUID | FK to campaigns |
| user_id | UUID | FK to users |
| character_name | VARCHAR(255) | Who rolled |
| expression | VARCHAR(100) | e.g. 1d20+5 |
| result | INT | Final result |
| details | JSONB | Individual die results |
| roll_type | VARCHAR(50) | attack, save, check, damage, initiative, custom |
| advantage | ENUM | normal, advantage, disadvantage |
| is_private | BOOLEAN | DM-only roll |
| created_at | TIMESTAMPTZ | - |

---

## 6. PDF Import Pipeline

### 6.1 Overview

D&D Beyond exports character sheets as PDFs with structured form fields. The import pipeline extracts this data and maps it to our character model.

```mermaid
flowchart LR
    A[User uploads PDF] --> B[Validate file type and size]
    B --> C[Queue PDF processing job]
    C --> D[Extract text + form fields]
    D --> E[Parse and map fields to schema]
    E --> F[Resolve SRD references - spells/items/features]
    F --> G[Create character draft]
    G --> H[User reviews and confirms import]
    H --> I[Save final character]
```

### 6.2 Technical Approach

1. **Upload** — User uploads a PDF via the UI. File is stored in MinIO/S3 and a BullMQ job is enqueued.
2. **Extraction** — The worker uses `pdf-parse` (built on `pdf.js`) to extract:
   - Form field data (D&D Beyond PDFs have structured AcroForm fields)
   - Text content as fallback for non-form PDFs
3. **Field Mapping** — A dedicated mapper translates D&D Beyond field names to our schema:
   - `CharacterName` → `characters.name`
   - `STR` / `STRmod` → `character_ability_scores.strength`
   - `ClassLevel` → parsed into `character_classes` entries
   - Spell lists → matched against `spells` SRD table
   - Equipment → matched against `items` SRD table
4. **Fuzzy Matching** — For spells, items, and features, we use normalized string matching (lowercase, trim, remove punctuation) against SRD data. Unmatched entries are flagged for user review.
5. **Review Screen** — Before finalizing, the user sees:
   - All parsed data in an editable character sheet preview
   - Highlighted fields that need manual review (unmatched spells, items, etc.)
   - Option to correct or fill in missing data
6. **Finalization** — On confirmation, the character and all related records are created in a single transaction.

### 6.3 Supported PDF Formats

| Format | Support Level |
|---|---|
| D&D Beyond official export | Full — structured form fields |
| D&D Beyond legacy format | Best effort — text extraction + heuristics |
| Generic fillable 5e PDFs | Partial — common field name patterns |
| Scanned/image PDFs | Not supported (would require OCR) |

---

## 7. Real-Time Engine

### 7.1 Architecture

```mermaid
flowchart TB
    subgraph Clients
        P1[Player 1 Browser]
        P2[Player 2 Browser]
        DM[DM Browser]
    end

    subgraph Server
        SIO[Socket.io Server]
        AUTH[Auth Middleware]
        ROOMS[Room Manager]
        SYNC[State Synchronizer]
    end

    subgraph Backing
        REDIS[Redis PubSub]
        DB[(PostgreSQL)]
    end

    P1 <-->|WSS| SIO
    P2 <-->|WSS| SIO
    DM <-->|WSS| SIO

    SIO --> AUTH
    AUTH --> ROOMS
    ROOMS --> SYNC
    SYNC --> REDIS
    SYNC --> DB
```

### 7.2 Room Model

Each campaign session creates a Socket.io room. Events are scoped to rooms:

- `campaign:{campaignId}` — Main campaign room
- `map:{mapId}` — Map-specific updates
- `encounter:{encounterId}` — Combat-specific updates

### 7.3 Event Types

| Event | Direction | Description |
|---|---|---|
| `player:join` | Client → Server | Player connects to campaign session |
| `player:leave` | Client → Server | Player disconnects |
| `token:move` | Client → Server → All | Token moved on map |
| `token:add` | DM → Server → All | New token placed |
| `token:remove` | DM → Server → All | Token removed |
| `fog:reveal` | DM → Server → All | Fog of war region revealed |
| `fog:hide` | DM → Server → All | Fog region hidden |
| `combat:start` | DM → Server → All | Encounter begins |
| `combat:next_turn` | DM → Server → All | Advance initiative |
| `combat:end` | DM → Server → All | Encounter ends |
| `roll:result` | Client → Server → All | Dice roll with result |
| `roll:private` | Client → Server → DM | Private DM roll |
| `hp:change` | Any → Server → All | HP modification |
| `condition:add` | Any → Server → All | Condition applied |
| `condition:remove` | Any → Server → All | Condition removed |
| `spell:cast` | Client → Server → All | Spell cast with slot deduction |
| `map:change` | DM → Server → All | Active map changed |
| `character:update` | Client → Server → All | Character data changed |
| `chat:message` | Client → Server → All | In-game chat |
| `chat:whisper` | Client → Server → DM+Target | Private message |
| `chat:emote` | Client → Server → All | Character emote/action |
| `reaction:prompt` | Server → Client | Prompt for opportunity attack, Counterspell, etc. |
| `reaction:respond` | Client → Server → All | Player responds to reaction prompt |
| `legendary:prompt` | Server → DM | Prompt DM for legendary action after player turn |
| `legendary:use` | DM → Server → All | DM uses legendary action |
| `lair:action` | DM → Server → All | Lair action at initiative 20 |
| `movement:start` | Client → Server → All | Token begins moving (show movement trail) |
| `movement:end` | Client → Server → All | Token finishes move (validate movement cost) |
| `cover:calculate` | Client → Server → Client | Request cover calculation between two positions |
| `ambiance:play` | DM → Server → All | Play music/sfx track or playlist |
| `ambiance:stop` | DM → Server → All | Stop audio playback |
| `ambiance:volume` | DM → Server → All | Adjust volume |
| `npc:reveal` | DM → Server → All | Reveal NPC to players |
| `terrain:add` | DM → Server → All | Add difficult terrain zone |
| `terrain:remove` | DM → Server → All | Remove terrain zone |
| `aoe:place` | Any → Server → All | Place AoE template on map |
| `aoe:remove` | Any → Server → All | Remove AoE template |
| `session:start` | DM → Server → All | Session started |
| `session:end` | DM → Server → All | Session ended |
| `spell:target` | Client → Server → All | Player is targeting spell (show preview) |
| `spell:confirm` | Client → Server → All | Spell cast with targets |
| `concentration:drop` | Server → All | Concentration ended (notification) |
| `location:reveal` | DM → Server → All | Reveal location to players |
| `wall:add` | DM → Server → All | Wall segment added for lighting |
| `wall:remove` | DM → Server → All | Wall segment removed |
| `light:update` | DM → Server → All | Light source changed |
| `rest:short` | DM → Server → All | Initiate short rest for party |
| `rest:long` | DM → Server → All | Initiate long rest for party |
| `xp:award` | DM → Server → All | Award XP to party |
| `hotbar:use` | Client → Server → All | Player uses hotbar action |
| `combat:log` | Server → All | Combat log entry (visible to all/DM) |
| `combat:ready_action` | Client → Server → All | Player readies an action |
| `combat:delay` | Client → Server → All | Player delays turn |
| `group_roll:request` | DM → Server → Players | Request group roll |
| `group_roll:result` | Client → Server → DM | Player submits group roll result |
| `group_roll:complete` | Server → All | All results collected, show summary |
| `mass_save:roll` | Server → All | Mass save results for multiple creatures |
| `turn:timer` | Server → All | Turn timer tick (seconds remaining) |
| `turn:timeout` | Server → All | Turn timer expired |
| `target:mark` | Client → Server → All | Player marks target token |
| `undo:action` | DM → Server → All | Action undone |
| `undo:redo` | DM → Server → All | Action redone |
| `scene:load` | DM → Server → All | Map scene being loaded |
| `damage:preview` | Client → Server → Client | Request damage calculation preview |
| `ready:status` | Client → Server → DM | Player ready status for their turn |
| `sync:full_state` | Server → Client | Full state on reconnection |

### 7.4 State Synchronization Strategy

1. **Optimistic Updates** — Clients apply changes immediately for responsiveness
2. **Server Validation** — Server validates all actions (e.g., is it your turn? do you have spell slots?)
3. **Authoritative Correction** — If server rejects an action, client rolls back
4. **Reconnection** — On reconnect, client receives full state snapshot via `sync:full_state`
5. **Conflict Resolution** — Last-write-wins for most fields; turn-based actions are serialized through the combat engine

---

## 8. Map & VTT System

### 8.1 Rendering Architecture

```mermaid
graph TB
    subgraph PixiJS Canvas
        BG[Background Layer - Map Image]
        GRID[Grid Overlay Layer]
        WALLS[Walls Layer - DM only]
        FOG[Fog of War Layer]
        LIGHT[Dynamic Lighting Layer]
        TOKENS[Token Layer]
        EFFECTS[Effects/Aura Layer]
        UI_LAYER[UI Overlay - Measurements/Pings]
    end

    BG --> GRID
    GRID --> WALLS
    WALLS --> FOG
    FOG --> LIGHT
    LIGHT --> TOKENS
    TOKENS --> EFFECTS
    EFFECTS --> UI_LAYER
```

### 8.2 Features

#### Grid System
- Square and hexagonal grid support
- Configurable cell size (5ft default for 5e)
- Grid snapping for token placement
- Distance measurement tool (Euclidean and grid-based)
- Area-of-effect templates (cone, sphere, cube, line, cylinder)

#### Token System
- Drag-and-drop token movement with grid snapping
- Token size categories: Tiny (1/4 cell) through Gargantuan (4x4 cells)
- HP bars displayed on tokens (configurable visibility)
- Condition icons displayed on tokens
- Token elevation indicators
- Token rotation
- Token auras (e.g., Paladin aura, Spirit Guardians)
- Right-click context menu for quick actions

#### Fog of War
- Polygon-based fog regions drawn by DM
- Reveal/hide operations
- Players only see revealed areas
- Explored vs unexplored distinction (dimming previously seen areas)

#### Dynamic Lighting
- Ray-casting from token positions using wall data
- Light sources with bright and dim radius
- Token vision (darkvision, blindsight, etc.)
- Wall segments that block light
- Doors that can be opened/closed to affect lighting
- Real-time shadow calculation on the client using PixiJS shaders
- Performance: spatial indexing of walls for efficient ray-casting

#### Map Tools (DM)
- Pan and zoom (mouse wheel + drag)
- Wall drawing tool (click-to-place segments)
- Door placement on walls
- Light source placement
- Fog of war brush (reveal/hide)
- Measurement tool
- Ping tool (temporary marker visible to all)
- Token spawner from creature/NPC library

### 8.3 Performance Considerations

- **Viewport culling** — Only render tokens and walls within the visible viewport
- **Level of Detail** — Simplify rendering at low zoom levels
- **Batched updates** — Coalesce rapid token movements into fewer WebSocket messages
- **Web Workers** — Offload ray-casting calculations to a Web Worker
- **Tile-based backgrounds** — Large maps split into tiles loaded on demand

---

## 9. Combat & Rules Engine

### 9.1 Combat Flow

```mermaid
stateDiagram-v2
    [*] --> Preparing: DM creates encounter
    Preparing --> RollInitiative: DM starts combat
    RollInitiative --> ActiveCombat: All initiatives rolled
    
    state ActiveCombat {
        [*] --> StartOfTurn
        StartOfTurn --> ProcessStartEffects: Apply start-of-turn effects
        ProcessStartEffects --> PlayerAction: Await action
        PlayerAction --> ResolveAction: Action submitted
        ResolveAction --> ProcessEndEffects: Apply end-of-turn effects
        ProcessEndEffects --> NextTurn: Advance turn
        NextTurn --> StartOfTurn: Next combatants turn
        NextTurn --> NewRound: All combatants acted
        NewRound --> StartOfTurn: Increment round
    }
    
    ActiveCombat --> CombatEnd: DM ends combat or all enemies defeated
    CombatEnd --> [*]: XP distributed - state saved
```

### 9.2 Action Economy

Each combatant's turn consists of the following, tracked by the combat engine:

| Resource | Per Turn | Description |
|---|---|---|
| **Movement** | Speed in feet (e.g. 30ft) | Can be split before/after actions. Tracked by movement remaining. |
| **Action** | 1 | Attack, Cast a Spell, Dash, Disengage, Dodge, Help, Hide, Ready, Search, Use an Object |
| **Bonus Action** | 1 | Class features, certain spells (e.g. Healing Word, Misty Step) |
| **Reaction** | 1 per round | Opportunity attacks, Shield, Counterspell, Readied actions |
| **Free Object Interaction** | 1 | Draw/sheathe weapon, open door, pick up item |

The combat state for each combatant tracks:

```typescript
interface TurnState {
  movementRemaining: number    // feet of movement left this turn
  actionUsed: boolean
  bonusActionUsed: boolean
  reactionUsed: boolean        // resets at start of your turn
  freeInteractionUsed: boolean
  hasExtraAttack: boolean      // from class features
  attacksMade: number          // track multi-attack usage
  attacksAllowed: number       // 1 base, 2 with Extra Attack, etc.
  concentratingOn: string | null
}
```

### 9.3 Movement System

#### Movement Rules
- Each combatant has a speed (walk, fly, swim, climb, burrow) tracked in feet
- Movement can be split: move 15ft → attack → move 15ft remaining
- **Dash**: Action to double movement for the turn
- **Disengage**: Action to prevent opportunity attacks for the turn
- **Difficult Terrain**: Costs 2x movement per foot (tracked per map cell)
- **Standing from Prone**: Costs half total movement
- **Opportunity Attacks**: Triggered when leaving an enemy's reach without Disengaging (automated prompt)

#### Movement on Map
- Movement is validated server-side against remaining movement budget
- Path validation checks for walls, difficult terrain, and other obstacles
- Movement cost displayed in real-time as player drags token
- Movement trail shown during turn (faded path line)

#### Difficult Terrain Zones
Stored on the map as regions:

| Column | Type | Description |
|---|---|---|
| id | UUID | Primary key |
| map_id | UUID | FK to maps |
| polygon | JSONB | Array of coordinate points |
| type | ENUM | difficult_terrain, hazard, water, lava, magical |
| damage | VARCHAR(50) | Damage expression if hazard (nullable) |
| damage_type | VARCHAR(50) | Fire, Cold, etc. (nullable) |
| description | VARCHAR(255) | DM description |
| visible_to_players | BOOLEAN | Show terrain overlay to players |

### 9.4 Cover System

| Cover Type | AC Bonus | DEX Save Bonus | Description |
|---|---|---|---|
| Half Cover | +2 | +2 | Half the target is obscured (low wall, furniture, another creature) |
| Three-Quarters Cover | +5 | +5 | Only a quarter of the target is exposed (portcullis, arrow slit) |
| Full Cover | Cannot be targeted directly | Cannot be targeted directly | Completely concealed |

Cover is calculated automatically based on:
- Line-of-sight from attacker to target
- Wall segments and tokens between attacker and target
- DM can manually override cover for specific attacks

### 9.5 Ranged Combat Rules

- **Normal vs Long Range**: Disadvantage on attacks beyond normal range
- **Close Range**: Disadvantage on ranged attacks when hostile creature is within 5ft
- **Range Validation**: Server checks distance between attacker and target against weapon range

### 9.6 Rules Engine Features

The rules engine is a pure TypeScript module with no side effects that can be shared between client (for preview/UI) and server (for authoritative resolution).

#### Attack Resolution
1. Roll d20 + attack modifier
2. Compare to target AC
3. Critical hit on natural 20, critical miss on natural 1
4. Roll damage dice (double on crit)
5. Apply damage type vs resistances/immunities/vulnerabilities
6. Deduct HP, check for unconscious/death

#### Saving Throws
1. Determine DC and ability
2. Roll d20 + save modifier
3. Apply proficiency if proficient
4. Apply advantage/disadvantage from conditions
5. Resolve success/failure effects

#### Additional Combat Options
| Option | Action Type | Mechanics |
|---|---|---|
| **Two-Weapon Fighting** | Bonus Action | When you Attack with a light melee weapon, you can use bonus action to attack with a different light melee weapon in other hand. No ability modifier to damage unless negative. |
| **Grapple** | Action (replaces 1 attack) | Athletics check vs target's Athletics or Acrobatics. On success: target is Grappled (speed 0). |
| **Shove** | Action (replaces 1 attack) | Athletics check vs target's Athletics or Acrobatics. On success: knock prone OR push 5ft away. |
| **Object Interaction** | Free (1/turn) | Draw/sheathe weapon, open door, pick up item, hand item to ally. |
| **Improvised Weapon** | Action | Non-weapon object: 1d4 damage, proficiency only if similar to real weapon. |
| **Unarmed Strike** | Action | 1 + STR modifier bludgeoning damage. |
| **Thrown Weapon** | Action | Uses STR (or DEX if finesse) + proficiency if proficient. |
| **Versatile Weapon** | — | Use one-handed (standard die) or two-handed (larger die). |

#### Exhaustion Levels (D&D 2024)
| Level | Effect |
|---|---|
| 1 | Disadvantage on ability checks |
| 2 | Speed halved |
| 3 | Disadvantage on attacks and saves |
| 4 | HP maximum halved |
| 5 | Speed reduced to 0 |
| 6 | Death |

*Note: D&D 2024 changed exhaustion to be simpler — each level applies a cumulative -2 penalty to d20 rolls. The system supports both 2014 and 2024 rules via campaign settings.*

#### Condition Automation
| Condition | Automated Effects |
|---|---|
| Blinded | Disadvantage on attacks, attacks against have advantage |
| Charmed | Cannot attack charmer |
| Deafened | Auto-fail hearing-based checks |
| Frightened | Disadvantage on checks/attacks while source visible |
| Grappled | Speed becomes 0 |
| Incapacitated | Cannot take actions or reactions |
| Invisible | Advantage on attacks, attacks against have disadvantage |
| Paralyzed | Auto-fail STR/DEX saves, attacks within 5ft auto-crit |
| Petrified | Resistance to all damage, auto-fail STR/DEX saves |
| Poisoned | Disadvantage on attacks and ability checks |
| Prone | Disadvantage on attacks, melee attacks against have advantage, ranged have disadvantage |
| Restrained | Disadvantage on attacks and DEX saves, attacks against have advantage |
| Stunned | Auto-fail STR/DEX saves, attacks against have advantage |
| Unconscious | Falls prone, auto-fail STR/DEX, attacks have advantage, melee auto-crit within 5ft |
| Exhaustion | Levels 1-6 with cumulative effects |

#### Death Saves
- Triggered when PC drops to 0 HP
- Auto-tracked: successes and failures
- Natural 20: regain 1 HP
- Natural 1: two failures
- Taking damage at 0 HP: automatic failure (crit = two failures)
- 3 successes: stabilize
- 3 failures: death

#### Concentration
- Tracked per caster
- Casting a new concentration spell auto-drops previous
- Taking damage triggers CON save (DC = max of 10 or half damage taken)
- Failed save auto-drops concentration

#### Spell Slot Management
- Automatic deduction when casting
- Prevent casting if no slots available
- Pact Magic slots tracked separately for Warlocks
- Sorcery point conversion for Sorcerers
- Arcane Recovery for Wizards

#### Reactions
- **Opportunity Attacks**: Automatically prompted when a creature leaves another's reach without Disengaging
- **Shield Spell**: When hit by an attack, caster can use reaction to cast Shield (+5 AC until start of next turn)
- **Counterspell**: When a creature within 60ft casts a spell, prompted for Counterspell reaction
- **Readied Actions**: Player can Ready an action with a trigger condition; system prompts when trigger occurs
- **Hellish Rebuke, Absorb Elements**: Reaction spells triggered by taking damage
- Reaction tracking: each combatant gets 1 per round, resets at start of their turn

#### Legendary Actions
- Creatures with legendary actions can take them at the end of another creature's turn
- Track remaining legendary actions per round (reset at start of creature's turn)
- Each legendary action costs 1-3 actions from the pool
- System prompts DM after each player turn if legendary actions are available

#### Lair Actions
- Lair actions occur at initiative count 20 (losing ties)
- System automatically inserts a "Lair" entry in initiative order
- DM selects which lair action to use when it's the lair's turn
- Cannot repeat the same lair action two rounds in a row

#### Multiclass Support
- Characters can have multiple class entries via `character_classes` table
- Total level = sum of all class levels
- Proficiency bonus based on total character level
- Spell slots calculated using multiclass spellcaster table (sum caster levels)
- Each class tracks its own subclass and class-specific features
- Level-up wizard enforces multiclass ability score prerequisites

#### Rest Mechanics
- **Short Rest**: 
  - Spend hit dice to heal (roll + CON modifier per die)
  - Recover class features that recharge on short rest (tracked via `character_resources`)
  - Warlock spell slots (Pact Magic) recover on short rest
  - Second Wind, Action Surge, etc.
- **Long Rest**: 
  - Full HP recovery
  - Reset hit dice (recover up to half total, rounded down)
  - Reset all spell slots
  - Reset all short-rest and long-rest features
  - Reset death save counters
  - Remove exhaustion by 1 level
  - DM can trigger long rest for entire party

#### XP and Leveling
- **XP Mode**: XP earned from combat (divided among party), quests, and milestones
- **Milestone Mode**: DM manually triggers level-ups
- **Level-Up Wizard**: Guided flow for choosing:
  - Class to level up (or new multiclass)
  - New hit die roll (or take average)
  - Ability Score Improvement or Feat selection
  - New spells known/prepared
  - Subclass selection (at appropriate levels)
  - New proficiencies (if any)

#### Ability Checks
- **Skill Checks**: d20 + ability modifier + proficiency (if proficient) + expertise (if applicable)
- **Tool Checks**: d20 + ability modifier + proficiency (if proficient with tool)
- **Contested Checks**: Two creatures roll opposing checks (e.g. Grapple: Athletics vs Athletics/Acrobatics)
- **Group Checks**: Multiple PCs make the same check; succeed if at least half pass
- **Passive Checks**: 10 + modifier (used for Passive Perception, Passive Investigation, Passive Insight)
- **Advantage/Disadvantage**: Stacks with conditions, DM can manually apply

---

## 10. SRD Data System

### 10.1 Data Sources

The 5e SRD (Systems Reference Document) provides free-to-use game content. We will seed the database with:

| Category | Approximate Count |
|---|---|
| Spells | ~320 spells |
| Monsters | ~325 creatures |
| Magic Items | ~250 items |
| Mundane Items | ~200 items |
| Conditions | 15 conditions |
| Classes | 12 base classes with subclasses |
| Races/Species | 9 base races with subraces |
| Backgrounds | 15+ backgrounds |
| Feats | 20+ feats |

### 10.2 Data Pipeline

```mermaid
flowchart LR
    A[5e SRD JSON source] --> B[Validate against Zod schemas]
    B --> C[Transform to DB format]
    C --> D[Drizzle seed scripts]
    D --> E[(PostgreSQL)]
```

- Source data from open 5e SRD JSON repositories (e.g., `5e-bits/5e-srd-api`)
- Validated and transformed through TypeScript scripts
- Loaded via Drizzle ORM seed commands
- Tagged with `is_srd = true` to distinguish from user-created content
- SRD data is read-only; users can clone and modify to create custom versions

---

## 11. API Design

### 11.1 REST Endpoints

All endpoints prefixed with `/api/v1/`.

#### Authentication
| Method | Path | Description |
|---|---|---|
| POST | `/auth/register` | Create account |
| POST | `/auth/login` | Login, receive JWT |
| POST | `/auth/refresh` | Refresh JWT token |
| POST | `/auth/logout` | Invalidate session |
| GET | `/auth/me` | Get current user |

#### Campaigns
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns` | List users campaigns |
| POST | `/campaigns` | Create campaign |
| GET | `/campaigns/:id` | Get campaign details |
| PATCH | `/campaigns/:id` | Update campaign |
| DELETE | `/campaigns/:id` | Delete campaign |
| POST | `/campaigns/:id/join` | Join via invite code |
| GET | `/campaigns/:id/players` | List players |
| DELETE | `/campaigns/:id/players/:userId` | Remove player |

#### Sessions
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/sessions` | List campaign sessions |
| POST | `/campaigns/:id/sessions` | Create session |
| GET | `/sessions/:id` | Get session details |
| PATCH | `/sessions/:id` | Update session (start, end, notes, summary) |
| DELETE | `/sessions/:id` | Delete session |
| POST | `/sessions/:id/start` | Start session (sets started_at) |
| POST | `/sessions/:id/end` | End session (sets ended_at) |

#### Locations
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/locations` | List campaign locations (tree structure) |
| POST | `/campaigns/:id/locations` | Create location |
| GET | `/locations/:id` | Get location details |
| PATCH | `/locations/:id` | Update location |
| DELETE | `/locations/:id` | Delete location |

#### Characters
| Method | Path | Description |
|---|---|---|
| GET | `/characters` | List users characters |
| POST | `/characters` | Create character |
| GET | `/characters/:id` | Get full character sheet |
| PATCH | `/characters/:id` | Update character |
| DELETE | `/characters/:id` | Delete character |
| POST | `/characters/import-pdf` | Upload PDF for import |
| GET | `/characters/import-pdf/:jobId` | Check import job status |
| POST | `/characters/import-pdf/:jobId/confirm` | Confirm parsed data |
| POST | `/characters/:id/level-up` | Level up character |
| POST | `/characters/:id/short-rest` | Short rest |
| POST | `/characters/:id/long-rest` | Long rest |
| GET | `/characters/:id/attacks` | List character attacks |
| POST | `/characters/:id/attacks` | Add attack |
| PATCH | `/characters/:id/attacks/:attackId` | Update attack |
| DELETE | `/characters/:id/attacks/:attackId` | Remove attack |
| GET | `/characters/:id/spellbook` | List spells (known, prepared, spellbook) |
| POST | `/characters/:id/spellbook` | Add spell to character |
| PATCH | `/characters/:id/spellbook/:spellId` | Update spell (prepare/unprepare) |
| DELETE | `/characters/:id/spellbook/:spellId` | Remove spell |
| POST | `/characters/:id/cast-spell/:spellId` | Cast spell (deduct slot, track concentration) |
| GET | `/characters/:id/hotbar` | Get player hotbar configuration |
| PATCH | `/characters/:id/hotbar` | Update hotbar slots |

#### Token Templates
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/token-templates` | List token templates |
| POST | `/campaigns/:id/token-templates` | Create token template |
| PATCH | `/token-templates/:id` | Update token template |
| DELETE | `/token-templates/:id` | Delete token template |
| POST | `/token-templates/:id/spawn` | Spawn token on map from template |

#### Encounter Templates
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/encounter-templates` | List encounter templates |
| POST | `/campaigns/:id/encounter-templates` | Create encounter template |
| PATCH | `/encounter-templates/:id` | Update encounter template |
| DELETE | `/encounter-templates/:id` | Delete encounter template |
| POST | `/encounter-templates/:id/deploy` | Deploy encounter (create creatures + add to initiative) |

#### Maps
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/maps` | List campaign maps |
| POST | `/campaigns/:id/maps` | Create map |
| GET | `/maps/:id` | Get map with all layers |
| PATCH | `/maps/:id` | Update map settings |
| DELETE | `/maps/:id` | Delete map |
| POST | `/maps/:id/tokens` | Add token to map |
| PATCH | `/maps/:id/tokens/:tokenId` | Update token |
| DELETE | `/maps/:id/tokens/:tokenId` | Remove token |
| POST | `/maps/:id/walls` | Add wall segment |
| DELETE | `/maps/:id/walls/:wallId` | Remove wall |
| PATCH | `/maps/:id/fog` | Update fog regions |
| POST | `/maps/:id/lights` | Add light source |
| PATCH | `/maps/:id/lights/:lightId` | Update light |
| DELETE | `/maps/:id/lights/:lightId` | Remove light |
| GET | `/maps/:id/aoe-templates` | List active AoE templates |
| POST | `/maps/:id/aoe-templates` | Create AoE template (spell effect area) |
| DELETE | `/maps/:id/aoe-templates/:id` | Remove AoE template |
| GET | `/maps/:id/terrain` | List terrain zones |
| POST | `/maps/:id/terrain` | Create terrain zone |
| PATCH | `/maps/:id/terrain/:id` | Update terrain zone |
| DELETE | `/maps/:id/terrain/:id` | Remove terrain zone |
| POST | `/maps/:id/activate` | Set map as active for campaign |
| POST | `/maps/:id/duplicate` | Clone map for variations |

#### Encounters / Combat
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/encounters` | List encounters |
| POST | `/campaigns/:id/encounters` | Create encounter |
| GET | `/encounters/:id` | Get encounter state |
| POST | `/encounters/:id/start` | Roll initiative, start combat |
| POST | `/encounters/:id/next-turn` | Advance to next turn |
| POST | `/encounters/:id/end` | End encounter |
| POST | `/encounters/:id/combatants` | Add combatant |
| DELETE | `/encounters/:id/combatants/:cId` | Remove combatant |
| POST | `/encounters/:id/attack` | Resolve attack action |
| POST | `/encounters/:id/damage` | Apply damage |
| POST | `/encounters/:id/heal` | Apply healing |
| POST | `/encounters/:id/condition` | Add/remove condition |
| POST | `/encounters/:id/save` | Roll saving throw |
| POST | `/encounters/:id/death-save` | Roll death save |
| POST | `/encounters/:id/ready-action` | Ready an action with trigger description |
| POST | `/encounters/:id/delay-turn` | Delay turn (change initiative position) |
| POST | `/encounters/:id/group-roll` | Request group roll (DM: "everyone roll Perception") |
| POST | `/encounters/:id/mass-save` | Mass saving throw for multiple combatants |
| GET | `/encounters/:id/combat-log` | Get combat log |
| POST | `/encounters/:id/bulk-add` | Add multiple creatures from template |

#### Undo / History
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/history` | Get recent action history |
| POST | `/campaigns/:id/undo` | Undo last action |
| POST | `/campaigns/:id/redo` | Redo undone action |

#### Map Scenes
| Method | Path | Description |
|---|---|---|
| GET | `/maps/:id/scenes` | List map scenes |
| POST | `/maps/:id/scenes` | Save current map state as scene |
| POST | `/maps/:id/scenes/:sceneId/load` | Load a saved scene |
| DELETE | `/maps/:id/scenes/:sceneId` | Delete scene |

#### Condition Presets
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/condition-presets` | List condition presets |
| POST | `/campaigns/:id/condition-presets` | Create condition preset |
| DELETE | `/condition-presets/:id` | Delete preset |

#### NPCs
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/npcs` | List campaign NPCs |
| POST | `/campaigns/:id/npcs` | Create NPC |
| GET | `/npcs/:id` | Get NPC details |
| PATCH | `/npcs/:id` | Update NPC |
| DELETE | `/npcs/:id` | Delete NPC |

#### Chat
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/chat` | Get chat history (paginated) |
| GET | `/campaigns/:id/chat/whispers` | Get private messages for current user |

#### Ambiance
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/ambiance/tracks` | List audio tracks |
| POST | `/campaigns/:id/ambiance/tracks` | Upload audio track |
| DELETE | `/ambiance/tracks/:id` | Delete track |
| GET | `/campaigns/:id/ambiance/playlists` | List playlists |
| POST | `/campaigns/:id/ambiance/playlists` | Create playlist |
| PATCH | `/ambiance/playlists/:id` | Update playlist |
| DELETE | `/ambiance/playlists/:id` | Delete playlist |

#### SRD Data (Read-only)
| Method | Path | Description |
|---|---|---|
| GET | `/srd/spells` | List/search spells |
| GET | `/srd/spells/:id` | Get spell details |
| GET | `/srd/monsters` | List/search monsters |
| GET | `/srd/monsters/:id` | Get monster details |
| GET | `/srd/items` | List/search items |
| GET | `/srd/items/:id` | Get item details |
| GET | `/srd/conditions` | List all conditions |
| GET | `/srd/classes` | List classes and features |
| GET | `/srd/races` | List races |
| GET | `/srd/backgrounds` | List backgrounds |
| GET | `/srd/feats` | List feats |

#### Dice
| Method | Path | Description |
|---|---|---|
| POST | `/dice/roll` | Roll dice expression |
| GET | `/campaigns/:id/rolls` | Get roll history |

#### Journal
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/journal` | List journal entries |
| POST | `/campaigns/:id/journal` | Create entry |
| PATCH | `/journal/:id` | Update entry |
| DELETE | `/journal/:id` | Delete entry |

#### Creatures (Custom)
| Method | Path | Description |
|---|---|---|
| GET | `/campaigns/:id/creatures` | List custom creatures |
| POST | `/campaigns/:id/creatures` | Create creature |
| GET | `/creatures/:id` | Get creature |
| PATCH | `/creatures/:id` | Update creature |
| DELETE | `/creatures/:id` | Delete creature |
| POST | `/creatures/:id/clone` | Clone SRD creature for customization |

---

## 12. Authentication & Authorization

### 12.1 Auth Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    participant DB as Database
    participant R as Redis

    C->>S: POST /auth/login {email, password}
    S->>DB: Find user by email
    DB-->>S: User record
    S->>S: Verify bcrypt hash
    S->>S: Generate JWT access token - 15min
    S->>R: Store refresh token - 7 days
    S-->>C: {accessToken, refreshToken}
    
    C->>S: GET /api/... Authorization: Bearer {accessToken}
    S->>S: Verify JWT
    S-->>C: Response

    C->>S: POST /auth/refresh {refreshToken}
    S->>R: Validate refresh token
    R-->>S: Valid
    S->>S: Generate new access token
    S-->>C: {accessToken}
```

### 12.2 Authorization Model

| Role | Scope | Permissions |
|---|---|---|
| **User** | Global | Manage own characters, join campaigns |
| **Player** | Campaign | View maps, move own token, roll dice, edit own character |
| **DM** | Campaign | Full control: maps, encounters, NPCs, fog, all tokens, kick players |
| **Admin** | System | User management, system configuration |

### 12.3 WebSocket Authentication

- On connection, client sends JWT in handshake auth headers
- Server validates JWT before allowing room join
- Token refresh handled via HTTP; new token sent to Socket.io on next reconnect

---

## 13. File Storage

### 13.1 Storage Structure

```
nomenomen-storage/
  maps/
    {campaignId}/
      {mapId}/
        background.webp          # Original map image
        background_thumb.webp     # Thumbnail
  tokens/
    {tokenId}.webp               # Token art
  portraits/
    {characterId}.webp           # Character portraits
  creatures/
    {creatureId}.webp            # Creature art
  npcs/
    {npcId}.webp                 # NPC portraits
  audio/
    {campaignId}/
      {trackId}.mp3              # Ambiance/music tracks
  pdfs/
    {jobId}.pdf                  # Uploaded D&D Beyond PDFs (temporary)
```

### 13.2 Image Processing

All uploaded images are processed via Sharp:
- Converted to WebP for size optimization
- Resized to max dimensions (maps: 4096x4096, tokens: 512x512)
- Thumbnails generated for list views
- EXIF data stripped

---

## 14. Project Structure

```
nomenomen/
├── apps/
│   ├── client/                         # React SPA
│   │   ├── src/
│   │   │   ├── app/                    # App shell, routing, providers
│   │   │   ├── components/             # Shared UI components
│   │   │   │   ├── ui/                 # Base components (buttons, modals, etc.)
│   │   │   │   ├── character/          # Character sheet components
│   │   │   │   ├── campaign/           # Campaign components
│   │   │   │   ├── combat/             # Combat tracker components
│   │   │   │   ├── map/                # Map/VTT components
│   │   │   │   │   ├── canvas/         # PixiJS canvas components
│   │   │   │   │   ├── tools/          # Map tools (walls, fog, measure)
│   │   │   │   │   └── tokens/         # Token components
│   │   │   │   ├── dice/               # Dice roller components
│   │   │   │   ├── spells/             # Spell book components
│   │   │   │   ├── creatures/          # Creature/monster components
│   │   │   │   └── journal/            # Journal components
│   │   │   ├── hooks/                  # Custom React hooks
│   │   │   ├── stores/                 # Zustand stores
│   │   │   ├── services/               # API client and WebSocket service
│   │   │   ├── pages/                  # Route page components
│   │   │   ├── utils/                  # Client utilities
│   │   │   └── types/                  # Client-specific types
│   │   ├── public/
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.ts
│   │   └── tsconfig.json
│   │
│   └── server/                         # Fastify backend
│       ├── src/
│       │   ├── app.ts                  # Fastify app setup
│       │   ├── server.ts               # Entry point
│       │   ├── config/                 # Environment config
│       │   ├── modules/                # Feature modules
│       │   │   ├── auth/
│       │   │   │   ├── auth.routes.ts
│       │   │   │   ├── auth.service.ts
│       │   │   │   ├── auth.schema.ts
│       │   │   │   └── auth.middleware.ts
│       │   │   ├── characters/
│       │   │   │   ├── characters.routes.ts
│       │   │   │   ├── characters.service.ts
│       │   │   │   ├── characters.schema.ts
│       │   │   │   └── pdf-import.service.ts
│       │   │   ├── campaigns/
│       │   │   ├── maps/
│       │   │   ├── encounters/
│       │   │   ├── combat/
│       │   │   ├── spells/
│       │   │   ├── creatures/
│       │   │   ├── items/
│       │   │   ├── dice/
│       │   │   ├── journal/
│       │   │   └── srd/
│       │   ├── realtime/               # Socket.io handlers
│       │   │   ├── socket.ts           # Socket.io server setup
│       │   │   ├── handlers/           # Event handlers per domain
│       │   │   └── middleware/         # Socket auth middleware
│       │   ├── db/                     # Database layer
│       │   │   ├── schema/             # Drizzle schema definitions
│       │   │   ├── migrations/         # SQL migrations
│       │   │   ├── seeds/              # SRD data seed scripts
│       │   │   └── index.ts            # DB connection
│       │   ├── jobs/                   # BullMQ job processors
│       │   │   └── pdf-import.job.ts
│       │   ├── plugins/                # Fastify plugins
│       │   └── utils/                  # Server utilities
│       ├── drizzle.config.ts
│       └── tsconfig.json
│
├── packages/
│   └── shared/                         # Shared TypeScript package
│       ├── src/
│       │   ├── types/                  # Shared type definitions
│       │   │   ├── character.ts        # Character types
│       │   │   ├── combat.ts           # Combat/encounter types
│       │   │   ├── map.ts              # Map/token types
│       │   │   ├── spell.ts            # Spell types
│       │   │   ├── creature.ts         # Creature types
│       │   │   ├── campaign.ts         # Campaign types
│       │   │   ├── events.ts           # WebSocket event types
│       │   │   └── index.ts
│       │   ├── schemas/                # Zod validation schemas
│       │   │   ├── character.schema.ts
│       │   │   ├── combat.schema.ts
│       │   │   ├── map.schema.ts
│       │   │   ├── spell.schema.ts
│       │   │   └── index.ts
│       │   ├── rules/                  # D&D 5e rules engine
│       │   │   ├── abilities.ts        # Ability score calculations, modifiers
│       │   │   ├── attacks.ts          # Attack resolution, crits, ranged penalties
│       │   │   ├── conditions.ts       # Condition effects and interactions
│       │   │   ├── cover.ts            # Cover calculations (half, 3/4, full)
│       │   │   ├── damage.ts           # Damage calculation, resistances, vulnerabilities
│       │   │   ├── death-saves.ts      # Death save logic
│       │   │   ├── dice.ts             # Dice expression parser/roller
│       │   │   ├── initiative.ts       # Initiative logic
│       │   │   ├── movement.ts         # Movement cost, difficult terrain, opportunity attacks
│       │   │   ├── multiclass.ts       # Multiclass spell slots, prerequisites
│       │   │   ├── rest.ts             # Short/long rest mechanics
│       │   │   ├── saves.ts            # Saving throw logic
│       │   │   ├── skills.ts           # Skill check logic, contests, passive checks
│       │   │   ├── spells.ts           # Spell mechanics, concentration, slots
│       │   │   ├── actions.ts          # Action economy (action, bonus, reaction tracking)
│       │   │   ├── leveling.ts         # Level-up calculations, XP thresholds
│       │   │   ├── encounter-balance.ts # CR calculations, XP budgets
│       │   │   └── index.ts
│       │   └── constants/              # Game constants
│       │       ├── conditions.ts       # All 15 conditions
│       │       ├── skills.ts           # All 18 skills with ability mappings
│       │       ├── damage-types.ts     # All damage types
│       │       ├── ability-scores.ts   # Ability score names and abbreviations
│       │       ├── xp-thresholds.ts    # XP per level, encounter difficulty thresholds
│       │       ├── spell-slots.ts      # Spell slot tables (full, half, third, pact)
│       │       ├── sizes.ts            # Creature size categories
│       │       └── index.ts
│       ├── package.json
│       └── tsconfig.json
│
├── docker/
│   ├── Dockerfile.client
│   ├── Dockerfile.server
│   └── nginx.conf
│
├── infra/                              # Azure Infrastructure as Code
│   ├── main.bicep                      # Orchestrates all modules
│   ├── modules/
│   │   ├── containerApp.bicep          # ACA environment + app
│   │   ├── postgresql.bicep            # PostgreSQL Flexible Server
│   │   ├── redis.bicep                 # Azure Cache for Redis
│   │   ├── storage.bicep               # Blob Storage account
│   │   ├── staticWebApp.bicep          # Static Web Apps
│   │   ├── containerRegistry.bicep     # ACR
│   │   ├── keyVault.bicep              # Key Vault
│   │   └── monitoring.bicep            # Log Analytics + App Insights
│   └── parameters/
│       ├── dev.bicepparam
│       ├── staging.bicepparam
│       └── prod.bicepparam
│
├── .github/
│   └── workflows/
│       ├── ci.yml                      # Test on PR
│       ├── deploy-staging.yml          # Deploy to staging
│       └── deploy-production.yml       # Deploy to production
│
├── docker-compose.yml                  # Full stack: app + PG + Redis + MinIO
├── docker-compose.dev.yml              # Dev overrides with hot reload
├── turbo.json                          # Turborepo config
├── package.json                        # Root workspace config
├── .env.example
└── README.md
```

---

## 15. Implementation Phases

### Phase 1 — Foundation
- Project scaffolding (Turborepo monorepo, Docker Compose)
- Database schema and migrations (Drizzle ORM)
- Authentication system (register, login, JWT, sessions)
- Basic UI shell with routing and layout
- User management

### Phase 2 — Character System
- Character creation wizard (guided flow through race, class, abilities, skills, equipment)
- Full character sheet UI (view and edit all stats)
- Ability score calculations and modifier display
- Skill proficiency and expertise management
- Proficiency tracking (weapons, armor, tools, languages)
- Character feature tracking with uses/recharge
- Class resource tracking (Ki, Rage, Bardic Inspiration, Sorcery Points, etc.)
- Currency/gold management (CP, SP, EP, GP, PP)
- PDF import pipeline (D&D Beyond character sheets)
- Character portrait upload
- Passive scores display (Perception, Investigation, Insight)

### Phase 3 — Campaign Management
- Campaign CRUD with settings (house rules, variant rules)
- Invite system (unique invite codes)
- Player roster management (assign characters to campaigns)
- Campaign dashboard (overview of sessions, players, maps)
- Session scheduling and notes
- NPC tracker (quest givers, merchants, allies, villains)
- XP tracking (with option to switch to milestone leveling)

### Phase 4 — SRD Data & Content
- SRD seed data pipeline (JSON → Zod validation → DB seed)
- Spell database (~320 spells) with search, filters, and full text
- Monster database (~325 creatures) with stat block display
- Item/equipment database (~450 items) with properties
- Class and subclass reference data with features per level
- Race/species reference data with traits
- Background reference data
- Feat reference data
- Conditions reference with mechanical effects
- Custom creature builder (clone SRD + modify)
- Custom item builder
- Custom spell builder (homebrew)

### Phase 5 — Map & VTT
- Map creation with image upload (background art)
- PixiJS 8 canvas integration with GPU-accelerated rendering
- Grid system (square + hexagonal) with configurable cell size
- Token placement, drag-and-drop movement with grid snapping
- Token sizing (Tiny through Gargantuan)
- Pan, zoom, and viewport management
- Fog of war (polygon-based reveal/hide by DM)
- Wall drawing tool (blocks light and/or movement)
- Door system (toggle open/closed, affects lighting)
- Dynamic lighting with ray-casting from light sources
- Token vision (darkvision, blindsight, truesight, tremorsense)
- Light source placement and configuration (bright/dim radius, color)
- Difficult terrain zones (DM draws, shows cost overlay)
- Measurement tool (distance between points)
- Area-of-effect templates (cone, sphere, cube, line, cylinder) linked to spells
- Token HP bars, condition icons, elevation indicators
- Token auras (visual radius overlays)
- Ping tool (temporary visible marker)
- Map layers (background, grid, walls, fog, lighting, tokens, effects, UI)

### Phase 6 — Real-Time Multiplayer
- Socket.io server setup with Redis PubSub adapter
- Room management (campaign rooms, map rooms, encounter rooms)
- Token movement synchronization with validation
- Map state sync (fog, tokens, walls, lights)
- Chat system (messages, emotes, system messages)
- Whisper/private messaging (DM ↔ player)
- Dice roller with shared roll results
- Connection/reconnection handling with full state recovery
- State reconciliation and conflict resolution
- Player presence indicators (online/offline)

### Phase 7 — Combat Engine
- Encounter creation and setup (add PCs + monsters)
- Initiative rolling and sorting (with tiebreakers)
- Turn order display with active turn highlighting
- Action economy tracking (action, bonus action, reaction, movement per turn)
- Attack resolution with full automation (d20 + modifier vs AC)
- Damage and healing application with type checking (resistances/immunities/vulnerabilities)
- Ranged attack rules (disadvantage at long range, close-range penalty)
- Cover calculation (half, three-quarters, full) based on map geometry
- Movement validation (speed budget, difficult terrain, opportunity attack triggers)
- Condition tracking with automated mechanical effects (all 15 conditions)
- Death saves (auto-track successes/failures, nat 20/1 rules)
- Concentration tracking with auto-save on damage
- Spell casting with slot deduction, AoE targeting on map
- Reactions system (opportunity attacks, Shield, Counterspell prompts)
- Legendary actions (DM prompt after each player turn)
- Lair actions (initiative count 20 insertion)
- Multiattack / Extra Attack tracking
- XP distribution after encounter

### Phase 8 — Advanced Character Features
- Inventory and equipment management with drag-and-drop
- Encumbrance calculation (variant rules option)
- Attunement tracking (max 3 items)
- Level-up wizard with multiclass support
- Multiclass spell slot calculation
- Feat selection at ASI levels
- Short rest automation (hit dice spending, resource recovery)
- Long rest automation (full HP, slot recovery, exhaustion reduction)
- Character copying/templates (for DM NPC building)

### Phase 9 — Social & Utility Features
- Journal and handout system (shared + private notes)
- Ambiance/music system (upload tracks, create playlists, DM-controlled playback)
- Encounter builder with CR balancing and XP budget calculator
- Roll history with statistics and filtering
- Campaign export/import (full data backup)
- In-game calendar/time tracking (optional)

### Phase 10 — Polish & Optimization
- Performance optimization (map rendering, WebSocket message batching)
- Viewport culling for large maps
- Web Worker for ray-casting calculations
- Responsive design for tablet support
- Accessibility improvements (keyboard navigation, screen reader support)
- Error handling and edge cases
- Loading states and skeleton screens
- Keyboard shortcuts (combat actions, map tools)
- Tutorial/onboarding flow for new users
- Azure deployment pipeline and infrastructure setup

---

## 17. Logging, Monitoring & Observability

### 17.1 Logging Architecture

```mermaid
flowchart LR
    subgraph Application
        API[Fastify API - pino logger]
        WS[Socket.io Server - pino logger]
        JOBS[BullMQ Workers - pino logger]
    end

    subgraph Azure Monitor
        LAW[Log Analytics Workspace]
        AI[Application Insights]
        ALERTS[Alert Rules]
        DASH[Azure Dashboard]
    end

    API -->|structured JSON logs| LAW
    WS -->|structured JSON logs| LAW
    JOBS -->|structured JSON logs| LAW
    API -->|telemetry| AI
    WS -->|telemetry| AI
    AI --> ALERTS
    LAW --> DASH
    AI --> DASH
```

### 17.2 Structured Logging with Pino

All backend logging uses **pino** for high-performance structured JSON logging:

```typescript
// Every log entry includes:
interface LogEntry {
  level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal'
  time: number              // Unix timestamp
  msg: string               // Human-readable message
  requestId: string         // Unique request/event ID
  userId: string | null     // Authenticated user
  campaignId: string | null // Campaign context
  module: string            // Which module generated the log
  action: string            // What action was performed
  duration: number          // Processing time in ms
  error?: {                 // Error details (when applicable)
    message: string
    stack: string
    code: string
  }
}
```

### 17.3 Log Categories

| Category | Level | What's Logged | Example |
|---|---|---|---|
| **HTTP Requests** | info | Method, URL, status, duration, user | `POST /api/v1/encounters/123/attack 200 45ms user:abc` |
| **WebSocket Events** | info | Event type, room, user, data summary | `token:move room:map-456 user:abc {x:5,y:3}` |
| **Authentication** | info/warn | Login, logout, failed attempts, token refresh | `Login success user:abc` / `Login failed: invalid password email:foo@bar.com` |
| **Combat Actions** | info | Attack, damage, save, condition changes | `Attack: Thorin → Goblin1 d20+8=21 vs AC15 HIT 11dmg` |
| **Spell Casting** | info | Spell name, caster, targets, slot used | `SpellCast: Gandalf casts Fireball (3rd) at [5,3] affecting 4 targets` |
| **PDF Import** | info/warn | Upload, parsing stages, field mapping, errors | `PDF Import: job-789 extracted 45 fields, 3 unmatched spells` |
| **Database Queries** | debug | Query, params, duration (slow query > 100ms = warn) | `SELECT characters WHERE id=$1 [abc] 12ms` |
| **File Uploads** | info | File type, size, destination | `Upload: map image 4.2MB → maps/campaign-123/map-456/background.webp` |
| **Errors** | error | Unhandled exceptions, failed operations | Full stack trace + context |
| **Security** | warn | Rate limit hits, CORS violations, auth failures | `Rate limit exceeded: 429 IP:1.2.3.4 endpoint:/auth/login` |
| **WebSocket Connections** | info | Connect, disconnect, reconnect, room join/leave | `WS Connect: user:abc rooms:[campaign-123, map-456]` |
| **Game State Changes** | info | HP changes, condition changes, initiative changes | `HP Change: Goblin1 12→1 (−11 slashing by Thorin)` |

### 17.4 Application Insights Integration

Azure Application Insights provides:

| Feature | Configuration |
|---|---|
| **Request Tracking** | Auto-track all HTTP requests with duration, status, dependencies |
| **Dependency Tracking** | Auto-track PostgreSQL queries, Redis calls, Blob Storage operations |
| **Exception Tracking** | Auto-capture unhandled errors with stack traces |
| **Custom Events** | Track game-specific events (combat start, spell cast, session start) |
| **Custom Metrics** | Active WebSocket connections, combat turns per minute, PDF import success rate |
| **Live Metrics** | Real-time dashboard showing requests/sec, failure rate, response time |
| **Distributed Tracing** | Track a request from frontend → API → database → WebSocket broadcast |
| **Availability Tests** | Ping health endpoint every 5 minutes from multiple Azure regions |

### 17.5 Health Check Endpoint

```
GET /api/v1/health

Response:
{
  "status": "healthy",
  "version": "1.2.3",
  "uptime": "4d 12h 30m",
  "checks": {
    "database": { "status": "healthy", "latency": "3ms" },
    "redis": { "status": "healthy", "latency": "1ms" },
    "blobStorage": { "status": "healthy" },
    "websocket": { "status": "healthy", "connections": 24 }
  },
  "metrics": {
    "activeSessions": 3,
    "activeUsers": 12,
    "activeEncounters": 1
  }
}
```

### 17.6 Alert Rules

| Alert | Condition | Severity | Action |
|---|---|---|---|
| High Error Rate | > 5% of requests return 5xx in 5min | Critical | Email + Azure notification |
| Slow Response | Average response time > 500ms for 5min | Warning | Email |
| Database Down | Health check fails for database | Critical | Email + PagerDuty/Teams |
| Redis Down | Health check fails for Redis | Critical | Email |
| High Memory Usage | Container memory > 80% for 10min | Warning | Email |
| WebSocket Disconnection Spike | > 50% of connections drop in 1min | Critical | Email |
| Failed PDF Imports | > 3 consecutive failures | Warning | Email |
| Authentication Brute Force | > 10 failed logins from same IP in 5min | Warning | Auto-block IP + Email |

### 17.7 Audit Log

Security-sensitive actions are logged to a separate audit table:

```sql
CREATE TABLE audit_log (
  id          UUID PRIMARY KEY,
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_id     UUID REFERENCES users(id),
  action      VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id   UUID,
  ip_address  INET,
  user_agent  TEXT,
  details     JSONB,
  success     BOOLEAN
);
```

| Audited Actions |
|---|
| User login / logout / failed login |
| Password change / reset |
| Campaign create / delete |
| Character create / delete |
| Player invite / kick |
| Admin actions |
| Data export / import |

### 17.8 Frontend Error Tracking

```typescript
// React Error Boundary wraps entire app
// Catches render errors and reports to Application Insights

// Window error handler catches unhandled errors
window.addEventListener('error', (event) => {
  appInsights.trackException({ exception: event.error })
})

// Promise rejection handler
window.addEventListener('unhandledrejection', (event) => {
  appInsights.trackException({ exception: event.reason })
})
```

Frontend tracks:
- React component render errors
- API call failures (4xx, 5xx, network errors)
- WebSocket connection failures and reconnections
- PixiJS rendering errors (map canvas)
- User actions leading to errors (breadcrumb trail)

---

## 18. Backup & Disaster Recovery

### 18.1 Backup Strategy

```mermaid
flowchart TB
    subgraph Daily Backups
        PG[PostgreSQL] -->|Automated daily| PG_BACKUP[Azure Backup - 30 day retention]
        BLOB[Blob Storage] -->|Geo-redundant| BLOB_GRS[GRS Replication - paired region]
        REDIS[Redis] -->|RDB snapshots| REDIS_BACKUP[Azure Redis backup]
    end

    subgraph Point-in-Time Recovery
        PG -->|Continuous WAL archiving| PITR[Point-in-Time Restore up to 35 days]
    end

    subgraph Long-Term Archive
        PG_BACKUP -->|Monthly| LTS[Azure Blob Cold Storage - 1 year retention]
    end

    subgraph User-Initiated Export
        EXPORT[Campaign Export] -->|On-demand| USER_ZIP[ZIP download with all data]
    end
```

### 18.2 Database Backups

| Backup Type | Frequency | Retention | Recovery Time |
|---|---|---|---|
| **Automated Full Backup** | Daily at 02:00 UTC | 30 days | < 1 hour |
| **Point-in-Time Recovery (PITR)** | Continuous (WAL archiving) | 35 days | < 30 minutes to any point |
| **Monthly Archive** | 1st of each month | 12 months | < 2 hours |
| **Pre-Migration Snapshot** | Before each deployment | Until next deployment | < 30 minutes |

Azure Database for PostgreSQL Flexible Server provides:
- Automated backups with configurable retention (up to 35 days)
- Point-in-time restore to any second within retention window
- Geo-redundant backup storage (data copied to paired Azure region)

### 18.3 Blob Storage Backup

| Strategy | How |
|---|---|
| **Geo-Redundant Storage (GRS)** | All blobs automatically replicated to Azure paired region |
| **Soft Delete** | Deleted blobs recoverable for 30 days |
| **Blob Versioning** | Previous versions of overwritten blobs kept for 14 days |
| **Immutable Blobs** | Critical data (audit logs) stored with immutability policy |

### 18.4 Redis Backup

| Strategy | How |
|---|---|
| **RDB Snapshots** | Azure Redis auto-snapshots every 6 hours |
| **AOF Persistence** | For Standard/Premium tier, append-only file for point-in-time recovery |
| **Non-Critical** | Redis is a cache/session store — can be rebuilt from PostgreSQL if lost |

### 18.5 User-Initiated Campaign Export

Users (DM) can export their entire campaign as a downloadable ZIP file:

```
campaign-export-lost-mines-2026-03-31.zip
├── campaign.json           # Campaign metadata, settings
├── characters/
│   ├── thorin.json         # Full character data
│   ├── elara.json
│   └── gandalf.json
├── maps/
│   ├── cave-entrance/
│   │   ├── map.json        # Grid, walls, lights, fog, terrain
│   │   ├── background.webp # Map image
│   │   └── tokens.json     # Token positions
│   └── town-square/
│       └── ...
├── encounters/
│   ├── cave-ambush.json    # Encounter template data
│   └── ...
├── creatures/
│   └── custom-creatures.json # Custom monsters
├── npcs/
│   └── npcs.json           # All NPC data
├── journal/
│   └── entries.json        # All journal entries
├── sessions/
│   └── sessions.json       # Session history with recaps
├── locations/
│   └── locations.json      # World locations tree
├── chat-history/
│   └── chat.json           # Full chat log
├── combat-logs/
│   └── encounters.json     # All combat logs
└── audio/
    └── tracks.json         # Audio track metadata (files too large to include)
```

**API Endpoint:** `POST /api/v1/campaigns/:id/export` → returns download URL

**Import:** `POST /api/v1/campaigns/import` → upload ZIP → creates new campaign from backup

### 18.6 Disaster Recovery Plan

| Scenario | Recovery Steps | RTO | RPO |
|---|---|---|---|
| **Database corruption** | Restore from PITR to moment before corruption | < 30 min | ~0 (continuous backup) |
| **Accidental data deletion** | PITR restore of specific tables | < 1 hour | ~0 |
| **Azure region outage** | Failover to geo-redundant backup in paired region | < 2 hours | < 1 hour |
| **Application bug corrupts data** | Roll back deployment + restore database | < 1 hour | < 5 minutes |
| **Blob storage loss** | GRS auto-failover to paired region | Automatic | ~0 |
| **Redis failure** | Redis restarts + sessions rebuild from DB | < 5 minutes | Session data only |
| **Complete account compromise** | Restore from monthly archive + security audit | < 4 hours | < 24 hours |

### 18.7 Backup Monitoring

| Check | Frequency | Alert On Failure |
|---|---|---|
| Database backup completed | Daily | Email + Critical alert |
| PITR WAL archiving healthy | Hourly | Email |
| Blob GRS replication lag | Every 15 min | Warning if > 15 min lag |
| Export endpoint functional | Daily (automated test) | Warning |
| Monthly archive created | Monthly | Email |

---

## 19. Settings & Configuration

### 19.1 User Settings (per user)

```sql
CREATE TABLE user_settings (
  user_id                 UUID PRIMARY KEY REFERENCES users(id),
  -- Display
  theme                   ENUM DEFAULT 'dark',           -- dark, light, auto
  language                VARCHAR(10) DEFAULT 'en',       -- en, pl, de, es, fr
  font_size               ENUM DEFAULT 'medium',          -- small, medium, large
  color_blind_mode        ENUM DEFAULT 'none',            -- none, protanopia, deuteranopia, tritanopia
  -- Notifications
  sound_enabled           BOOLEAN DEFAULT true,
  sound_volume            FLOAT DEFAULT 0.7,              -- 0.0-1.0
  turn_notification       BOOLEAN DEFAULT true,
  whisper_notification    BOOLEAN DEFAULT true,
  combat_sounds           BOOLEAN DEFAULT true,
  -- Dice
  dice_animation          BOOLEAN DEFAULT true,           -- Show dice roll animation
  dice_auto_roll          BOOLEAN DEFAULT false,          -- Auto-roll on attack instead of prompting
  show_roll_formula       BOOLEAN DEFAULT true,           -- Show full formula in results
  -- Map
  grid_opacity            FLOAT DEFAULT 0.3,              -- Grid line opacity
  token_hp_display        ENUM DEFAULT 'bar',             -- bar, numbers, both, none
  show_movement_range     BOOLEAN DEFAULT true,
  show_distance_on_hover  BOOLEAN DEFAULT true,
  -- Performance
  particle_effects        BOOLEAN DEFAULT true,           -- Enable spell particle effects
  animation_quality       ENUM DEFAULT 'high',            -- low, medium, high
  hardware_acceleration   BOOLEAN DEFAULT true,           -- GPU rendering
  -- Chat
  chat_timestamps         BOOLEAN DEFAULT true,
  chat_compact_mode       BOOLEAN DEFAULT false,          -- Compact vs full chat messages
  emoji_reactions         BOOLEAN DEFAULT true
);
```

### 19.2 Campaign Settings (per campaign, set by DM)

```sql
CREATE TABLE campaign_settings (
  campaign_id             UUID PRIMARY KEY REFERENCES campaigns(id),
  -- Rules Variants
  variant_encumbrance     BOOLEAN DEFAULT false,          -- Use variant encumbrance rules
  variant_flanking        BOOLEAN DEFAULT false,          -- Flanking gives advantage
  variant_critical_hits   ENUM DEFAULT 'double_dice',     -- double_dice, double_all, max_plus_roll
  variant_healing         ENUM DEFAULT 'standard',        -- standard, slow_healing, healer_kit_dependency
  variant_rest            ENUM DEFAULT 'standard',        -- standard, gritty_realism (short=8hr, long=7days)
  allow_feats             BOOLEAN DEFAULT true,
  allow_multiclass        BOOLEAN DEFAULT true,
  starting_level          INT DEFAULT 1,
  ability_score_method    ENUM DEFAULT 'point_buy',       -- point_buy, standard_array, roll_4d6
  -- Leveling
  leveling_mode           ENUM DEFAULT 'milestone',       -- xp, milestone
  xp_sharing              ENUM DEFAULT 'split',           -- split, individual
  -- Map Defaults
  default_grid_type       ENUM DEFAULT 'square',          -- square, hex
  default_cell_size       INT DEFAULT 5,                  -- feet per grid cell
  show_grid               BOOLEAN DEFAULT true,
  snap_to_grid            BOOLEAN DEFAULT true,
  -- Token Display
  player_hp_visibility    ENUM DEFAULT 'full',            -- full (exact numbers), bar_only, percentage, hidden
  monster_hp_visibility   ENUM DEFAULT 'bar_only',        -- full, bar_only, percentage, hidden
  show_monster_ac         BOOLEAN DEFAULT false,           -- Show AC to players
  show_monster_names      BOOLEAN DEFAULT true,
  -- Combat
  turn_timer_enabled      BOOLEAN DEFAULT false,
  turn_timer_seconds      INT DEFAULT 60,
  auto_sort_initiative    BOOLEAN DEFAULT true,
  auto_roll_npc_saves     BOOLEAN DEFAULT true,            -- Auto-roll saves for NPCs
  auto_roll_npc_attacks   BOOLEAN DEFAULT true,            -- Auto-roll attacks for NPCs
  death_saves_visible     ENUM DEFAULT 'dm_only',          -- dm_only, all_players, hidden
  -- Chat
  allow_ooc_in_combat     BOOLEAN DEFAULT true,
  dice_roll_visibility    ENUM DEFAULT 'public',           -- public, can_whisper
  -- Ambiance
  ambiance_sync           BOOLEAN DEFAULT true,            -- Sync music to all players
  ambiance_volume_default FLOAT DEFAULT 0.5
);
```

### 19.3 Settings UI

**User Settings Panel (accessible from ⚙️ icon):**
```
┌─────────────────────────────────────────┐
│ ⚙️ SETTINGS                             │
├─────────────────────────────────────────┤
│ APPEARANCE                              │
│ Theme:        [Dark ▾]                  │
│ Font Size:    [Medium ▾]               │
│ Color Blind:  [None ▾]                 │
│                                         │
│ SOUND                                   │
│ Sound Enabled: [✓]                     │
│ Volume:       [████████░░] 80%         │
│ Turn Alerts:  [✓]                      │
│ Combat SFX:   [✓]                      │
│                                         │
│ DICE                                    │
│ Animations:   [✓]                      │
│ Auto-Roll:    [☐]                      │
│ Show Formula: [✓]                      │
│                                         │
│ MAP                                     │
│ Grid Opacity: [███░░░░░░░] 30%         │
│ HP Display:   [Bar + Numbers ▾]        │
│ Movement Range: [✓]                    │
│ Hover Distance: [✓]                    │
│                                         │
│ PERFORMANCE                             │
│ Particles:    [✓]                      │
│ Quality:      [High ▾]                 │
│ GPU Accel:    [✓]                      │
│                                         │
│                    [Save] [Reset]       │
└─────────────────────────────────────────┘
```

**DM Campaign Settings Panel:**
```
┌─────────────────────────────────────────┐
│ ⚙️ CAMPAIGN SETTINGS (DM Only)          │
├─────────────────────────────────────────┤
│ RULES                                   │
│ Encumbrance Variant: [☐]              │
│ Flanking Advantage:  [☐]              │
│ Critical Hits:       [Double Dice ▾]   │
│ Allow Feats:         [✓]              │
│ Allow Multiclass:    [✓]              │
│ Ability Scores:      [Point Buy ▾]    │
│                                         │
│ LEVELING                                │
│ Mode:           [Milestone ▾]          │
│ XP Sharing:     [Split Among Party ▾]  │
│                                         │
│ COMBAT                                  │
│ Turn Timer:     [☐] [60 sec ▾]        │
│ Auto-Sort Init: [✓]                   │
│ Auto NPC Saves: [✓]                   │
│ Death Saves:    [DM Only ▾]           │
│                                         │
│ DISPLAY                                 │
│ Player HP:      [Full Numbers ▾]       │
│ Monster HP:     [Bar Only ▾]          │
│ Show Monster AC: [☐]                  │
│ Show Names:      [✓]                  │
│                                         │
│                    [Save] [Reset]       │
└─────────────────────────────────────────┘
```

---

## 20. Admin Panel

### 20.1 Admin Dashboard

The admin panel is accessible only to users with the `admin` role. It provides system management and oversight.

**Admin Dashboard Layout:**
```
┌──────────────────────────────────────────────────────────────┐
│ 🔧 NomenOmen ADMIN                    │ admin@nomenomen.io │ Logout │
├───────────┬──────────────────────────────────────────────────┤
│           │                                                  │
│ SIDEBAR   │  SYSTEM OVERVIEW                                 │
│           │  ─────────────────────────────────────────────    │
│ 📊 Dashboard│ Active Users: 24    │ Active Sessions: 5       │
│ 👥 Users    │ Total Users: 156    │ Total Campaigns: 43      │
│ 🎮 Campaigns│ WebSocket Conns: 24 │ Active Encounters: 2     │
│ 📈 Analytics│                                                │
│ 📋 Audit Log│ SERVER HEALTH                                  │
│ 🗄️ Database │ CPU: ██████░░░░ 62% │ Memory: ████░░░░░░ 43%  │
│ 💾 Backups  │ DB Connections: 12/100  │ Redis Memory: 45MB   │
│ ⚙️ Config   │ Uptime: 14d 6h 23m │ Last Deploy: 2d ago      │
│ 📜 Logs     │                                                │
│ 🔒 Security │ RECENT ACTIVITY                                │
│             │ • User "john" created campaign "Dragon Heist"   │
│             │ • PDF import completed for "Elara" (45 fields)  │
│             │ • 3 failed login attempts from 1.2.3.4          │
│             │ • Backup completed: 2.3GB database snapshot     │
│             │ • User "mike" reported: "map not loading"       │
└───────────┴──────────────────────────────────────────────────┘
```

### 20.2 Admin Panel Features

#### 👥 User Management
| Feature | Description |
|---|---|
| **User List** | Searchable, sortable table of all users (username, email, created, last login, role, status) |
| **User Details** | View user profile, campaigns, characters, login history |
| **Role Management** | Assign/remove admin role |
| **Disable Account** | Temporarily disable a user (blocks login) |
| **Delete Account** | Permanently delete user and all their data (GDPR compliance) |
| **Password Reset** | Force password reset for a user |
| **Impersonate** | (Dev only) Login as user for debugging |

#### 🎮 Campaign Management
| Feature | Description |
|---|---|
| **Campaign List** | All campaigns with DM, player count, last active, status |
| **Campaign Details** | View players, characters, maps, sessions, storage used |
| **Force Close** | End stuck sessions or encounters |
| **Transfer Ownership** | Change DM of a campaign |
| **Delete Campaign** | Remove campaign and all associated data |
| **Storage Usage** | Maps, tokens, audio per campaign |

#### 📈 Analytics
| Feature | Description |
|---|---|
| **Active Users** | Daily/weekly/monthly active users graph |
| **Session Stats** | Average session duration, sessions per week |
| **Combat Stats** | Average encounter duration, most used spells, most common monsters |
| **PDF Imports** | Success rate, common parsing errors, import volume |
| **Storage** | Total storage used, breakdown by type (maps, tokens, audio, PDFs) |
| **Performance** | API response time trends, WebSocket latency, database query times |

#### 📋 Audit Log
| Feature | Description |
|---|---|
| **Filterable Log** | Search by user, action type, date range, entity |
| **Action Types** | Login, account changes, campaign CRUD, character CRUD, admin actions |
| **Export** | Download audit log as CSV for compliance |

#### 🗄️ Database Management
| Feature | Description |
|---|---|
| **Migration Status** | Current schema version, pending migrations |
| **Table Statistics** | Row counts, table sizes, index usage |
| **Slow Queries** | List of queries exceeding threshold (>100ms) |
| **Connection Pool** | Active/idle connections, wait queue |
| **Run Migration** | Apply pending migrations (with confirmation) |

#### 💾 Backup Management
| Feature | Description |
|---|---|
| **Backup Status** | Last backup time, next scheduled, backup size |
| **Manual Backup** | Trigger immediate full backup |
| **Backup History** | List of all backups with size, duration, status |
| **Restore** | Initiate restore from specific backup (with warnings) |
| **Export Campaign** | Admin-initiated campaign export for any campaign |
| **Verify Backup** | Test restore to verify backup integrity |

#### ⚙️ System Configuration
| Feature | Description |
|---|---|
| **Feature Flags** | Toggle features on/off (e.g. new spell VFX, chat reactions) |
| **Rate Limits** | Configure rate limits per endpoint |
| **File Size Limits** | Max upload sizes for maps, tokens, audio |
| **Maintenance Mode** | Put system in maintenance mode (shows message to users) |
| **MOTD** | Set message of the day shown on login |
| **SRD Data** | Manage SRD data versions, re-seed if needed |

#### 📜 Log Viewer
| Feature | Description |
|---|---|
| **Real-Time Logs** | Live tail of application logs with filtering |
| **Log Search** | Search logs by level, module, user, time range |
| **Error Drilldown** | Click error → see full stack trace, request context, user info |
| **Export** | Download logs as JSON/CSV |

#### 🔒 Security
| Feature | Description |
|---|---|
| **Failed Logins** | Recent failed login attempts with IP, email, timestamp |
| **Blocked IPs** | Manage IP blocklist |
| **Active Sessions** | View/revoke active JWT sessions |
| **CORS Config** | Manage allowed origins |
| **Rate Limit Status** | IPs currently being rate limited |

### 20.3 Admin API Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/admin/dashboard` | Dashboard metrics |
| GET | `/admin/users` | List all users (paginated, searchable) |
| GET | `/admin/users/:id` | User details |
| PATCH | `/admin/users/:id` | Update user (role, status) |
| DELETE | `/admin/users/:id` | Delete user |
| POST | `/admin/users/:id/reset-password` | Force password reset |
| POST | `/admin/users/:id/disable` | Disable account |
| GET | `/admin/campaigns` | List all campaigns |
| GET | `/admin/campaigns/:id` | Campaign details |
| DELETE | `/admin/campaigns/:id` | Delete campaign |
| POST | `/admin/campaigns/:id/transfer` | Transfer DM ownership |
| GET | `/admin/audit-log` | Filterable audit log |
| GET | `/admin/analytics` | Analytics data |
| GET | `/admin/health` | Detailed system health |
| GET | `/admin/database/stats` | Database statistics |
| GET | `/admin/database/slow-queries` | Slow query log |
| POST | `/admin/database/migrate` | Run pending migrations |
| GET | `/admin/backups` | Backup history |
| POST | `/admin/backups/trigger` | Manual backup |
| POST | `/admin/backups/:id/restore` | Restore from backup |
| GET | `/admin/config` | Current system config |
| PATCH | `/admin/config` | Update config |
| GET | `/admin/feature-flags` | List feature flags |
| PATCH | `/admin/feature-flags/:flag` | Toggle feature flag |
| GET | `/admin/logs` | Search application logs |
| GET | `/admin/logs/stream` | SSE stream of real-time logs |
| GET | `/admin/security/failed-logins` | Failed login attempts |
| GET | `/admin/security/blocked-ips` | Blocked IP list |
| POST | `/admin/security/block-ip` | Block an IP |
| DELETE | `/admin/security/block-ip/:ip` | Unblock an IP |
| GET | `/admin/security/sessions` | Active sessions |
| DELETE | `/admin/security/sessions/:id` | Revoke session |

---

## 21. Development Setup & Testing

### 20.1 Local Development Setup

```bash
# Prerequisites: Node.js 22+, Docker, pnpm

# 1. Clone repository
git clone https://github.com/your-org/nomenomen.git
cd nomenomen

# 2. Install dependencies
pnpm install

# 3. Start infrastructure (PostgreSQL, Redis, MinIO)
docker compose -f docker-compose.dev.yml up -d

# 4. Setup environment
cp .env.example .env.local

# 5. Run database migrations
pnpm --filter server db:migrate

# 6. Seed SRD data
pnpm --filter server db:seed

# 7. Start development servers
pnpm dev   # Starts client (Vite) + server (Fastify) concurrently
```

### 20.2 Testing Strategy

| Test Type | Tools | What's Tested | Coverage Target |
|---|---|---|---|
| **Unit Tests** | Vitest | Rules engine (dice, combat, spells, conditions), utility functions | 90%+ |
| **Integration Tests** | Vitest + Supertest | API endpoints, database operations, auth flows | 80%+ |
| **WebSocket Tests** | Vitest + Socket.io Client | Real-time events, room management, state sync | 75%+ |
| **Component Tests** | Vitest + React Testing Library | UI components, character sheet, combat tracker | 70%+ |
| **E2E Tests** | Playwright | Full user flows (create character, run combat, cast spells) | Critical paths |
| **Visual Regression** | Playwright screenshots | Map rendering, token display, spell effects | Key screens |
| **Performance Tests** | k6 | API response times, WebSocket throughput, concurrent users | Benchmarks |
| **PDF Import Tests** | Vitest | Parser accuracy against sample D&D Beyond PDFs | 100% of sample set |

### 20.3 Database Migrations

Using Drizzle ORM migration system:

```bash
# Generate migration from schema changes
pnpm --filter server db:generate

# Apply migrations
pnpm --filter server db:migrate

# Rollback last migration
pnpm --filter server db:rollback

# View migration status
pnpm --filter server db:status
```

Migration files are versioned in `apps/server/src/db/migrations/` and committed to git.

---

## Appendix A: Complete UI/UX Design

### A.1 Player Combat Screen — Full Layout

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│ 🎮 NomenOmen │ Lost Mines of Phandelver │ Session 12 │ Round 3   │ 🔊🔇 ⚙️ 📖 👤 │
├────────────┼───────────────────────────────────────────────────┼─────────────────┤
│ INITIATIVE │                                                   │ RIGHT PANEL     │
│ ─────────  │              MAP VIEWPORT                         │ (Collapsible)   │
│ Round: 3   │              (PixiJS Canvas)                      │                 │
│            │                                                   │ [📋Sheet] [🎒]  │
│ ▶ Thorin   │  ┌─────┬─────┬─────┬─────┬─────┐                │ [📖Spells][⚔️]  │
│   20 init  │  │     │     │  🧙 │     │     │                │                 │
│            │  │     │  G1 │     │     │     │                │ ── YOUR TURN ── │
│   Goblin 1 │  │     │ ♥3  │     │     │     │                │ Movement: 20/30 │
│   18 init  │  │     │     │     │     │     │                │ Action:    ☐    │
│   ♥ 3/12   │  ├─────┼─────┼─────┼─────┼─────┤                │ Bonus:     ☐    │
│            │  │     │     │     │ G2  │     │                │ Reaction:  ☐    │
│   Goblin 2 │  │     │     │     │ ♥7  │     │                │                 │
│   15 init  │  │  ⚔️ │     │     │     │     │                │ HP: 32/45       │
│   ♥ 7/12   │  │Thorin     │     │     │     │                │ ████████░░ 71%  │
│            │  │ ♥32 │     │     │     │     │                │ AC: 18          │
│   Elara    │  ├─────┼─────┼─────┼─────┼─────┤                │ Temp HP: 5      │
│   12 init  │  │     │     │     │     │     │                │                 │
│            │  │     │  🏹 │     │     │     │                │ CONCENTRATING:  │
│   Gandalf  │  │     │Elara│     │     │     │                │ 🔮 Bless        │
│   8 init   │  │     │ ♥28 │     │     │     │                │ (3 rounds left) │
│   🔮conc   │  └─────┴─────┴─────┴─────┴─────┘                │                 │
│            │                                                   │ CONDITIONS:     │
│            │  Distance to Goblin 2: 15ft                       │ (none)          │
│            │  [Movement range shown as blue overlay]           │                 │
├────────────┼───────────────────────────────────────────────────│ SPELL SLOTS:    │
│ HOTBAR     │                                                   │ 1st: ●●●○       │
│ [1]⚔️Long  │ [2]🛡️Shield [3]🔥Fire  [4]❤️Heal [5]🏃Dash     │ 2nd: ●●○        │
│ [6]🎯Hunt  │ [7]📌Mark   [8]      [9]      [0]               │ 3rd: ●○         │
├────────────┼───────────────────────────────────────────────────│                 │
│ CHAT / COMBAT LOG  [💬Chat] [⚔️Combat] [🎲Rolls]             │ RESOURCES:      │
│ ──────────────────────────────────────────────────             │ Ki Points: 3/5  │
│ ⚔️ Round 3 - Thorins Turn                                    │ Second Wind: ●  │
│ 💬 DM: The goblins snarl and raise their scimitars            │                 │
│ ⚔️ Goblin 1 attacks Thorin: d20+4=17 vs AC 18 — MISS!        │ [End Turn ▶]   │
│ ⚔️ Goblin 2 attacks Gandalf: d20+4=14 vs AC 13 — HIT!        │ [Ready Action]  │
│    → 5 slashing damage. Gandalf: 23/38 HP                     │ [Delay Turn]    │
│ 🔮 Concentration: Gandalf CON save DC 10: 14 — Success!       │                 │
│ ⚔️ It is now Thorins turn.                                    │ Turn Timer:     │
│ > Type message...                            [Send] [🎲Roll]  │ ⏱️ 0:45         │
└────────────────────────────────────────────────────────────────┴─────────────────┘
```

### A.2 What's Visible On Each Token (On Map)

```
     Token — Goblin 1                Token — Thorin (Player)
    ┌──────────────┐               ┌──────────────┐
    │   😈 (icon)   │               │   ⚔️ (icon)   │
    │   "Goblin 1"  │               │   "Thorin"    │
    │              │               │              │
    │  [HP Bar]    │               │  [HP Bar]    │
    │  ████░░ 3/12 │               │  ██████░ 32/45│
    │              │               │              │
    │  Conditions: │               │  Conditions: │
    │  🔥 (if any)  │               │  🛡️ (if any)  │
    └──────────────┘               └──────────────┘
    │ Border: Red   │               │ Border: Blue  │
    │ (enemy)       │               │ (friendly)    │
    │ If current    │               │ If current    │
    │ turn: Glow    │               │ turn: Glow    │
    └───────────────┘               └───────────────┘
```

**Token displays (always visible):**
- Token image/icon
- Name label
- HP bar (color-coded: green > yellow > red)
- HP numbers (DM sees exact, players see % unless DM allows)
- Active condition icons (small icons below token)
- Concentration icon (🔮 glow) if concentrating
- Elevation badge (if not ground level, shows "↑10ft")
- Size indicator (token physically takes 1x1, 2x2, 3x3, 4x4 cells)

**Token displays (on hover - Quick Stats Popup):**
```
┌─────────────────────────────┐
│ Goblin               CR 1/4 │
│ Small Humanoid              │
│ ─────────────────────────── │
│ AC: 15 (leather + shield)   │
│ HP: 3/12                    │
│ Speed: 30ft                 │
│ ─────────────────────────── │
│ STR 8  DEX 14  CON 10      │
│ INT 10 WIS 8   CHA 8       │
│ ─────────────────────────── │
│ Conditions: None            │
│ Concentrating: None         │
│ ─────────────────────────── │
│ 🔍 View Full Stats          │
└─────────────────────────────┘
```

**Token right-click context menu:**
```
┌─────────────────────────────┐
│ 📋 View Character/Stats     │
│ ⚔️ Attack this target       │
│ 🎯 Mark as target           │
│ ─────────────────────────── │
│ ❤️ Adjust HP (+/-)          │
│ 🔄 Add Condition...         │
│ 💀 Apply Damage...          │
│ 💚 Apply Healing...         │
│ ─────────────────────────── │
│ 📏 Measure distance to...   │
│ 👁️ Toggle visibility (DM)   │
│ 🗑️ Remove token (DM)        │
└─────────────────────────────┘
```

### A.3 Right Panel — Tabs Detail

The right panel has multiple tabs. Players and DM see different tabs:

**Tab: 📋 Character Sheet (Player)**
```
┌─────────────────────────────┐
│ THORIN IRONFORGE        Lv5 │
│ Dwarf Fighter (Champion)    │
│ ─────────────────────────── │
│ HP: 32/45  [+][-]  Temp: 5  │
│ AC: 18     Prof: +3         │
│ ─────────────────────────── │
│ STR 18 (+4)  ● Save +7     │
│ DEX 12 (+1)    Save +1     │
│ CON 16 (+3)  ● Save +6     │
│ INT 10 (+0)    Save +0     │
│ WIS 13 (+1)    Save +1     │
│ CHA  8 (-1)    Save -1     │
│ ─────────────────────────── │
│ SKILLS                      │
│ ● Athletics      +7        │
│   Perception     +1        │
│   (Passive: 11)            │
│ ● Intimidation   +2        │
│ ─────────────────────────── │
│ SPEED                       │
│ Walk: 25ft  Swim: 0ft      │
│ ─────────────────────────── │
│ DEATH SAVES                 │
│ ✓ ○ ○   ✗ ○ ○             │
│ ─────────────────────────── │
│ FEATURES                    │
│ • Second Wind (1/short rest)│
│   [Use] Remaining: 1       │
│ • Action Surge (1/short)    │
│   [Use] Remaining: 1       │
│ • Improved Critical         │
│   Crit on 19 or 20         │
└─────────────────────────────┘
```

**Tab: 🎒 Inventory (Hidden by default, opens on click)**
```
┌─────────────────────────────┐
│ INVENTORY              🎒   │
│ ─────────────────────────── │
│ EQUIPPED                    │
│ ⚔️ Longsword +1 (attuned)   │
│    1d8+5 slashing           │
│ 🛡️ Shield (+2 AC)           │
│ 🦺 Chain Mail (AC 16)       │
│ ─────────────────────────── │
│ BACKPACK                    │
│ • Healing Potion x3         │
│ • Rope, hempen (50ft)       │
│ • Torch x5                  │
│ • Rations x10               │
│ • Bedroll                   │
│ ─────────────────────────── │
│ ATTUNEMENT (1/3)            │
│ 🔮 Longsword +1             │
│ ○ (empty)                   │
│ ○ (empty)                   │
│ ─────────────────────────── │
│ CURRENCY                    │
│ 💰 42 GP  15 SP  8 CP       │
│ ─────────────────────────── │
│ Weight: 85/270 lbs          │
│ ████░░░░░░░ 31%             │
│ [+ Add Item]                │
└─────────────────────────────┘
```

**Tab: 📖 Spells (for casters)**
```
┌─────────────────────────────┐
│ SPELLS                 📖   │
│ Spellcasting: WIS (+6 atk)  │
│ Spell Save DC: 14           │
│ ─────────────────────────── │
│ SLOTS                       │
│ 1st: ●●●○  2nd: ●●○        │
│ 3rd: ●○    4th: (none)     │
│ ─────────────────────────── │
│ 🔮 Concentrating: Bless     │
│    (3 rounds remaining)     │
│    [Drop Concentration]     │
│ ─────────────────────────── │
│ CANTRIPS                    │
│ • Sacred Flame   [Cast]     │
│ • Guidance       [Cast]     │
│ ─────────────────────────── │
│ PREPARED (✓) / KNOWN        │
│ 1ST LEVEL                   │
│ ✓ Bless          [Cast]     │
│ ✓ Healing Word   [Cast] BA  │
│ ✓ Guiding Bolt   [Cast]     │
│ ✓ Shield of Faith[Cast] BA  │
│   Cure Wounds               │
│   Detect Magic (R)          │
│ ─────────────────────────── │
│ 2ND LEVEL                   │
│ ✓ Spiritual Weapon [Cast] BA│
│ ✓ Hold Person     [Cast] C  │
│   Lesser Restoration        │
│ ─────────────────────────── │
│ [Manage Prepared Spells]    │
│                             │
│ C=Concentration  BA=Bonus   │
│ R=Ritual                    │
└─────────────────────────────┘
```

**Tab: ⚔️ Attacks**
```
┌─────────────────────────────┐
│ ATTACKS                 ⚔️   │
│ ─────────────────────────── │
│ ⚔️ Longsword +1              │
│   +8 to hit │ 1d8+5 slash   │
│   Reach 5ft │ Versatile     │
│   [Attack]                  │
│ ─────────────────────────── │
│ 🏹 Longbow                   │
│   +4 to hit │ 1d8+1 pierce  │
│   Range 150/600ft           │
│   [Attack]                  │
│ ─────────────────────────── │
│ 👊 Unarmed Strike            │
│   +7 to hit │ 5 bludgeon    │
│   Reach 5ft                 │
│   [Attack]                  │
└─────────────────────────────┘
```

### A.4 DM Screen — Additional Panels

**DM Monster Spawner Panel (Side drawer):**
```
┌─────────────────────────────────┐
│ CREATURE LIBRARY           🔍   │
│ ─────────────────────────────── │
│ [🔎 Search creatures...       ] │
│ ─────────────────────────────── │
│ FILTERS                        │
│ [CR ▾] [Type ▾] [Size ▾]      │
│ [☐ SRD Only] [☐ Custom Only]  │
│ ─────────────────────────────── │
│ RESULTS                        │
│ ┌─────────────────────────────┐│
│ │ 😈 Goblin           CR 1/4  ││
│ │    Small Humanoid           ││
│ │    HP: 7  AC: 15            ││
│ │    [Spawn ▾] [x1][x2][x4]  ││
│ │    [+ Add to Encounter]     ││
│ │    [📋 View Stat Block]     ││
│ └─────────────────────────────┘│
│ ┌─────────────────────────────┐│
│ │ 👹 Hobgoblin         CR 1/2 ││
│ │    Medium Humanoid          ││
│ │    HP: 11  AC: 18           ││
│ │    [Spawn ▾] [x1][x2][x4]  ││
│ └─────────────────────────────┘│
│ ┌─────────────────────────────┐│
│ │ 🐉 Bugbear           CR 1   ││
│ │    Medium Humanoid          ││
│ │    HP: 27  AC: 16           ││
│ │    [Spawn ▾] [x1][x2][x4]  ││
│ └─────────────────────────────┘│
│ ─────────────────────────────── │
│ QUICK SPAWN                    │
│ [Creature: Goblin       ▾]    │
│ [Count: 4               ▾]    │
│ [🎯 Click map to place]       │
│ [Auto-add to initiative: ☑]   │
│ ─────────────────────────────── │
│ SAVED TEMPLATES                │
│ • Goblin Patrol (3 Gob + 1 Hob)│
│   [Deploy]                     │
│ • Cave Ambush (4 Gob + 1 Bug)  │
│   [Deploy]                     │
│ [+ Create Template]            │
└─────────────────────────────────┘
```

**DM sees this when clicking a monster token — Stat Block Panel:**
```
┌─────────────────────────────────┐
│ GOBLIN                   CR 1/4 │
│ Small Humanoid, Neutral Evil    │
│ ─────────────────────────────── │
│ AC: 15 (leather armor, shield)  │
│ HP: ██░░ 3/7   [+][-][Set]     │
│ Speed: 30ft                     │
│ ─────────────────────────────── │
│ STR  DEX  CON  INT  WIS  CHA   │
│  8   14   10   10    8    8    │
│ (-1) (+2) (+0) (+0) (-1) (-1)  │
│ ─────────────────────────────── │
│ Skills: Stealth +6              │
│ Senses: Darkvision 60ft        │
│ Languages: Common, Goblin       │
│ ─────────────────────────────── │
│ Nimble Escape: Disengage or     │
│ Hide as bonus action            │
│ ─────────────────────────────── │
│ ACTIONS (click to use)          │
│ ─────────────────────────────── │
│ ⚔️ Scimitar                      │
│   +4 to hit, reach 5ft         │
│   1d6+2 slashing               │
│   [🎯 Attack → Select Target]  │
│ ─────────────────────────────── │
│ 🏹 Shortbow                     │
│   +4 to hit, range 80/320ft    │
│   1d6+2 piercing               │
│   [🎯 Attack → Select Target]  │
│ ─────────────────────────────── │
│ [💀 Kill] [👁️ Hide] [🗑️ Remove] │
│ [🔄 Add Condition...]          │
└─────────────────────────────────┘
```

**DM Map Toolbar (Top of map, DM only):**
```
┌──────────────────────────────────────────────────────────────────┐
│ 🔲Select │ 🧱Wall │ 🚪Door │ 💡Light │ 🌫️Fog │ 🌿Terrain │ 📏Measure │ 📌Ping │
│ 👁️Vision │ 🎬Scenes │ 🔊Ambiance │ ⚔️Encounter: [Start] [End]            │
└──────────────────────────────────────────────────────────────────┘
```

**DM Encounter Controls (When combat is active):**
```
┌─────────────────────────────────┐
│ ⚔️ ENCOUNTER: Cave Ambush       │
│ Round 3 — Thorins Turn          │
│ ─────────────────────────────── │
│ [⏭️ Next Turn] [⏮️ Prev Turn]   │
│ [⏱️ Timer: ON/OFF]              │
│ [➕ Add Combatant]              │
│ [📦 Spawn from Template ▾]     │
│ [🏁 End Encounter]              │
│ ─────────────────────────────── │
│ [💰 Award XP] [🎲 Group Roll]  │
│ [🔄 Sort Initiative]           │
│ [↩️ Undo Last Action]          │
└─────────────────────────────────┘
```

### A.5 DM Monster Spawning Flow

**Flow 1: Quick Spawn from Library**
1. DM opens Creature Library panel (sidebar button)
2. Types "goblin" in search bar → results filter in real-time
3. Sees "Goblin CR 1/4" with preview (HP, AC, key stats)
4. Clicks [x4] → "Click map to place 4 Goblins"
5. DM clicks on map 4 times → Goblin 1, Goblin 2, Goblin 3, Goblin 4 appear as tokens
6. If combat is active: "Add to initiative? [Yes] [No]" → auto-rolls initiative for all 4

**Flow 2: Deploy Encounter Template**
1. DM clicks "Spawn from Template" dropdown
2. Selects "Cave Ambush: 4 Goblins + 1 Bugbear"
3. All 5 tokens appear near DM's cursor
4. DM drags them to desired positions
5. Click "Add all to initiative" → 5 initiative rolls happen instantly
6. Tokens auto-named: Goblin 1, Goblin 2, Goblin 3, Goblin 4, Bugbear

**Flow 3: Drag from Bestiary**
1. DM opens Creature Library panel
2. Drags "Goblin" entry directly onto map
3. Token appears at drop location with full stats
4. Hover shows quick stats; click opens full stat block

### A.6 On-Token Information — What Shows When

| Element | Always Visible | On Hover | On Click | DM Only |
|---|---|---|---|---|
| Token Image | ✅ | - | - | - |
| Name Label | ✅ | - | - | - |
| HP Bar (color) | ✅ | - | - | - |
| HP Numbers | Configurable (DM choice) | ✅ Exact | ✅ Full sheet | DM always sees exact |
| AC | - | ✅ | ✅ Full sheet | DM always sees |
| Condition Icons | ✅ (small icons) | ✅ (names) | ✅ (full details) | - |
| Concentration Glow | ✅ | ✅ Spell name | ✅ Full info | - |
| Elevation Badge | ✅ if > 0 | - | - | - |
| Movement Range | During your turn | - | - | - |
| Threat Zones | During your turn | - | - | ✅ |
| Token Border Color | ✅ Friendly=Blue, Enemy=Red, Neutral=Yellow | - | - | - |
| Active Turn Glow | ✅ (pulsing glow) | - | - | - |
| Death Save Status | - | ✅ for PCs | ✅ | - |
| Temp HP | - | ✅ | ✅ | - |

### A.7 Typical Combat Turn — Player Perspective

1. **Turn notification appears:** "It's your turn, Thorin!" with a soft sound effect. Map centers on your token.
2. **Right panel shows:** Turn state (Movement: 30ft, Action: ☐, Bonus: ☐, Reaction: ☐)
3. **Timer starts** (if enabled): 60 seconds countdown in bottom-right corner
4. **Movement phase:** Player drags their token.
   - Blue circle shows total movement range
   - Green path line shows movement trail
   - Remaining movement counter updates: "20ft remaining"
   - Cells with difficult terrain show "2x" overlay
   - Threatened squares (within enemy reach) glow orange
   - If leaving threatened square: popup "Opportunity attack! Disengage? [Yes][No]"
5. **Action — Attack:** Player clicks "Longsword" on hotbar (slot 1)
   - Map enters targeting mode
   - Valid targets highlight with red borders
   - Distance to each target displayed
   - "15ft — In reach ✅" or "35ft — Out of range ❌"
   - Player clicks Goblin 2
6. **Attack Roll animation:** Dice roll in center of screen
   - "Attack: d20 + 8 = [13] + 8 = 21 vs AC 15 — **HIT!**"
   - Hit flashes green, miss flashes red
7. **Damage:** "Damage: 1d8 + 5 = [6] + 5 = 11 slashing"
   - Goblin HP bar shrinks with animation
   - Floating damage number "−11" appears over goblin
   - Combat log updates
   - If Goblin drops to 0: token grays out, "💀 Goblin 2 is dead!"
8. **Bonus Action:** Player clicks spell tab → selects "Healing Word" (marked "BA")
   - Targets: self or ally within 60ft
   - Player clicks self
   - "Healing: 1d4 + 4 = [3] + 4 = 7 HP recovered"
   - Floating "+7" appears over Thorin in green
   - Spell slot deducted: 1st level ●●○○
9. **End Turn:** Player clicks "End Turn ▶" button
   - Any end-of-turn condition saves trigger
   - Next combatant is highlighted
   - If next is an NPC: DM gets notification

### A.8 DM Running Monsters — Detailed Flow

1. **Turn notification:** "Goblin Shaman's turn" — stat block auto-opens in right panel
2. **DM sees full stat block** with clickable action buttons
3. **DM reviews situation:** Hover over potential targets to see AC, distance, conditions
4. **DM clicks "Fire Bolt" action button:**
   - Valid targets highlight (within 120ft, line of sight)
   - DM clicks Gandalf
   - Cover check: "Gandalf has half cover (+2 AC) from the pillar"
   - Adjusted AC shown: "Target AC: 15 (13 base + 2 cover)"
5. **Auto-roll:** Server rolls attack
   - "Goblin Shaman: Fire Bolt → d20 + 4 = 17 vs AC 15 — **HIT!**"
   - "1d10 fire = 7 damage"
6. **Concentration check auto-triggered:**
   - System detects Gandalf is concentrating on Bless
   - Player Gandalf sees popup: "Make a Concentration save"
   - "CON save DC 10 needed" → Gandalf player clicks [Roll]
   - "d20 + 3 = 14 — **Success!** Bless maintained."
7. **DM moves Goblin Shaman** behind pillar with drag
   - Cover status updates for future attacks against it
8. **DM clicks "Next Turn"** or hotkey (Space bar)

### A.9 Session Start to Finish

**Before Session (DM Prep):**
1. DM opens campaign dashboard → sees map list, NPC list, encounter templates
2. DM uploads new map image → uses wall tool to trace walls, place doors and lights
3. DM opens Creature Library → searches "Goblin" → creates token template → saves as "Standard Goblin"
4. DM creates encounter template: "Cave Entrance: 3x Goblin, 1x Hobgoblin Captain"
5. DM creates map scenes: "Cave — Dark" (all fog) and "Cave — Explored" (some fog revealed)
6. DM writes session notes: "Players arrive at cave entrance. If stealth fails, alarm triggers encounter."

**Session Start:**
1. DM clicks "Start Session" → selects "Session 13"
2. Players see notification: "Session 13 is starting!"
3. Players join → "Welcome back! Previously on Lost Mines of Phandelver..."
4. Previous session recap shown in chat (DM-written or auto-generated)
5. DM loads "Forest Path" map → players see forest with ambient music auto-playing

**Exploration Phase:**
1. DM types narration in chat: "You follow the trail through the dense forest..."
2. Player requests Perception check → clicks hotbar or types `/roll d20+3 Perception`
3. Results visible to all: "Thorin rolls Perception: d20+3 = 16"
4. DM: "You notice broken branches... roll Investigation to examine"
5. DM can request group rolls: "Everyone roll Stealth" → all players get popup → results collected
6. DM reveals fog of war with brush as party explores
7. DM switches ambiance from "Forest" to "Cave Entrance" playlist
8. Map switch: DM clicks "Cave Map" → all players see new map

**Combat Triggered:**
1. DM clicks "Deploy Encounter: Cave Entrance" → 4 creature tokens appear → auto-initiative rolled
2. "⚔️ COMBAT STARTED — Round 1" appears in chat
3. Initiative order shown in left panel
4. Players and DM take turns as described in A.7 and A.8
5. Combat log tracks every action, damage, save, condition

**Mid-Combat Events:**
- Player uses Fireball → AoE template appears on map → mass saves → damage applied
- Monster drops to 0 HP → token grays out → "💀 Goblin 1 defeated!"
- Player drops to 0 HP → death save tracking starts → dramatic moment
- Reaction prompts pop up when relevant (Counterspell, Shield, OA)

**Combat Ends:**
1. Last enemy falls → DM clicks "End Encounter"
2. "⚔️ COMBAT ENDED — 4 rounds, 0 casualties"
3. XP popup: "Party earns 500 XP (125 per character). Award? [Yes]"
4. Loot popup: "Enemies carried: 15 GP, 2 Healing Potions. Distribute? [Open Loot]"

**Short Rest:**
1. DM clicks "Short Rest" → all players prompted
2. Players see: "Short Rest — Spend Hit Dice?" with slider for how many
3. "Thorin spends 1d10+3 hit dice → heals 9 HP"
4. Features with short rest recharge reset (Second Wind, Action Surge)
5. Warlock spell slots recover
6. Chat shows: "The party takes a short rest..."

**Long Rest:**
1. DM clicks "Long Rest" → all players auto-healed to max HP
2. Spell slots reset, all features reset, hit dice recover (half)
3. Exhaustion reduced by 1
4. Chat: "The party rests for 8 hours. Everyone is fully restored."

**Session End:**
1. DM clicks "End Session"
2. Auto-summary generated: key combat moments, notable rolls, XP earned
3. DM writes recap: "The party cleared the cave entrance. Next: explore deeper chambers."
4. Session saved with state — next session picks up exactly where they left off

### A.10 Chat & Player Interaction System

The chat panel sits at the **bottom-left of the screen** with three switchable tabs: 💬 Chat, ⚔️ Combat Log, and 🎲 Roll History.

**Full Chat Panel Layout:**
```
┌──────────────────────────────────────────────────────────────┐
│  [💬 Chat] [⚔️ Combat] [🎲 Rolls]                    [📌Pin] │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  🟢 DM: Welcome back, adventurers! Last time you had just    │
│     entered the Cragmaw Hideout...                           │
│                                                              │
│  🟢 Thorin (as character): I draw my sword and take the lead │
│                                                              │
│  🔵 Elara → DM (whisper): I secretly check for traps         │
│  🔵 DM → Elara (whisper): Roll Perception with advantage     │
│                                                              │
│  🟡 SYSTEM: Elara rolls Perception (advantage):              │
│     d20+5 = [18, 12] → 18+5 = 23                            │
│                                                              │
│  🔵 DM → Elara (whisper): You spot a tripwire across the     │
│     hallway, 10 feet ahead.                                  │
│                                                              │
│  🟢 Elara (as character): Hold on, everyone! I see a trap.   │
│                                                              │
│  🟣 Gandalf (emote): *examines the tripwire closely*         │
│                                                              │
│  🟡 SYSTEM: DM requests: Everyone roll Stealth               │
│     [🎲 Roll Stealth]  ← clickable button for each player    │
│                                                              │
│  🟡 Thorin: Stealth d20+0 = 7                               │
│  🟡 Elara: Stealth d20+7 = 22                               │
│  🟡 Gandalf: Stealth d20+2 = 14                             │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│ Speaking as: [Thorin ▾]  To: [Everyone ▾]                    │
│ ┌──────────────────────────────────────────────┐ [🎲] [📎]  │
│ │ Type a message or /command...                │ [Send ▶]   │
│ └──────────────────────────────────────────────┘             │
└──────────────────────────────────────────────────────────────┘
```

**Chat Features:**

| Feature | How It Works |
|---|---|
| **Speak as Character** | Dropdown to speak as your character (shows character name + portrait) or as yourself |
| **Whisper** | Select "To: [Player name]" or "To: [DM]" — only sender and recipient see the message |
| **Emote** | Type `/me examines the room` → shows as "*Thorin examines the room*" in purple italic |
| **Dice in Chat** | Type `/roll 1d20+5 Perception` → inline roll result with details |
| **Inline Roll** | Type `[[1d20+5]]` anywhere in message → auto-rolls and shows result inline |
| **OOC (Out of Character)** | Type `/ooc` prefix for out-of-character discussion (different color/style) |
| **NPC Voice** | DM can "speak as" any NPC: Select NPC from dropdown → shows NPC name + portrait |
| **Link to Handout** | Type `/handout [name]` → creates clickable link to journal entry |
| **Share Item** | Drag item from inventory to chat → shows item card preview |
| **Share Spell** | Drag spell to chat → shows spell card preview |
| **Clickable Rolls** | Group roll requests show as clickable buttons for each player |
| **Timestamps** | Subtle timestamp on each message (hover to see exact time) |
| **Scroll to Bottom** | Auto-scrolls on new messages, button to jump to latest if scrolled up |
| **Pin Messages** | DM can pin important messages (quest info, rules reminders) |
| **Message History** | Full searchable history persisted in database |

**Chat Commands:**
```
/roll 1d20+5           → Roll dice with expression
/roll 1d20+5 Stealth   → Roll with label
/r 2d6+3               → Short form of /roll
/whisper [name] [msg]  → Private message
/w [name] [msg]        → Short form of /whisper
/me [action]           → Emote as character
/ooc [message]         → Out-of-character message
/desc [text]           → DM narrative description (styled differently)
/handout [name]        → Link to a journal handout
/initiative            → Roll initiative for your character
```

**Combat Log Tab:**
```
┌──────────────────────────────────────────────────────────────┐
│  [💬 Chat] [⚔️ Combat] [🎲 Rolls]                           │
├──────────────────────────────────────────────────────────────┤
│  ── Round 3 ─────────────────────────────────────────────    │
│                                                              │
│  ⚔️ Thorins Turn                                            │
│  │ 🦶 Moved 15ft (15/30 remaining)                          │
│  │ ⚔️ Longsword → Goblin 2                                  │
│  │   Attack: d20+8 = [13]+8 = 21 vs AC 15 — HIT            │
│  │   Damage: 1d8+5 = [6]+5 = 11 slashing                   │
│  │   💀 Goblin 2 drops to 0 HP — DEAD                       │
│  │ 💚 Healing Word (BA) → Self                              │
│  │   Healing: 1d4+4 = [3]+4 = 7 HP                         │
│  │   Thorin: 32 → 39 HP                                    │
│  │   📉 Spell slot used: 1st level (2/4 remaining)          │
│  └ End of turn                                               │
│                                                              │
│  ⚔️ Goblin Shamans Turn                                     │
│  │ 🔥 Fire Bolt → Gandalf                                   │
│  │   Attack: d20+4 = [14]+4 = 18 vs AC 15 — HIT            │
│  │   Half cover: AC 15 (13 base + 2 cover)                  │
│  │   Damage: 1d10 = [7] fire                                │
│  │   Gandalf: 30 → 23 HP                                    │
│  │ 🔮 Concentration Check triggered                          │
│  │   Gandalf CON save DC 10: d20+3 = [14] = 17 — SUCCESS   │
│  │   Bless maintained                                        │
│  └ End of turn                                               │
│                                                              │
│  ── Round 4 ─────────────────────────────────────────────    │
│  ...                                                         │
└──────────────────────────────────────────────────────────────┘
```

**Roll History Tab:**
```
┌──────────────────────────────────────────────────────────────┐
│  [💬 Chat] [⚔️ Combat] [🎲 Rolls]     [Filter ▾] [🔍 Search]│
├──────────────────────────────────────────────────────────────┤
│  🎲 Thorin — Attack Roll                          2 min ago  │
│     d20+8 = [13]+8 = 21                                     │
│                                                              │
│  🎲 Thorin — Damage Roll                          2 min ago  │
│     1d8+5 = [6]+5 = 11 slashing                             │
│                                                              │
│  🎲 Thorin — Healing                              1 min ago  │
│     1d4+4 = [3]+4 = 7                                       │
│                                                              │
│  🎲 Goblin Shaman — Attack Roll (DM)              1 min ago  │
│     d20+4 = [14]+4 = 18                                     │
│                                                              │
│  🎲 Gandalf — CON Save                            1 min ago  │
│     d20+3 = [14]+3 = 17 (DC 10: SUCCESS)                    │
│                                                              │
│  🔒 DM — Secret Roll                              30 sec ago │
│     (Hidden from players)                                    │
│                                                              │
│  STATISTICS (this session)                                   │
│  Total rolls: 47 │ Nat 20s: 2 │ Nat 1s: 1                   │
│  Average d20: 11.3 │ Highest: 20 │ Lowest: 1                │
└──────────────────────────────────────────────────────────────┘
```

### A.11 Player-to-Player Interactions

Beyond chat, here are all the ways players interact with each other during gameplay:

**During Exploration:**

| Interaction | How |
|---|---|
| **Trade items** | Player A drags item from inventory → drops on Player B's token or portrait in party panel → Trade request popup for Player B → Accept/Decline |
| **Give gold** | Same drag-and-drop, or right-click character → "Send Gold" → enter amount |
| **Share spell info** | Drag spell from spell list → drop in chat → everyone sees spell card |
| **Point at map location** | Hold Ctrl + click = ping (visible to all for 3 seconds) |
| **Share notes** | In journal, set visibility to specific players or "all" |
| **Request help** | Right-click another player's token → "Request Help" → gives advantage on next check |

**During Combat:**

| Interaction | How |
|---|---|
| **Heal ally** | Select healing spell/potion → click ally token → healing applied |
| **Buff ally** | Cast buff spell → select ally as target → buff icon appears on their token |
| **Aid another** | Use Help action → select ally → they get advantage on next attack/check |
| **Coordinate movement** | Players can see each other's movement ranges during their own turn |
| **Call out targets** | Right-click enemy → "Mark Target" → visible marker for party |
| **Share potions** | Drag potion from inventory → drop on adjacent ally token |

**Social Interactions:**

| Interaction | How |
|---|---|
| **Player status** | Green dot = online, Yellow dot = idle, Red dot = disconnected |
| **Typing indicator** | "Thorin is typing..." appears in chat when someone is composing a message |
| **Read receipts** | Whisper messages show ✓ when delivered, ✓✓ when read |
| **Emoji reactions** | Hover any chat message → react with 👍 ⚔️ 🎲 😂 💀 |
| **Character link** | Click any character name in chat → opens their public character sheet |

### A.12 Notification System

Players receive notifications for important events:

| Event | Notification Type | Where |
|---|---|---|
| It's your turn | 🔔 Sound + screen flash + banner | Top center |
| Someone whispers you | 🔔 Subtle sound + chat tab badge | Chat panel |
| DM requests group roll | 🔔 Sound + modal popup | Center screen |
| Reaction available (OA, Shield, etc.) | 🔔 Urgent sound + floating prompt | Near your token |
| Your concentration is threatened | 🔔 Sound + save prompt | Center screen |
| You drop to 0 HP | 💀 Dramatic sound + death save UI | Right panel |
| Another player drops to 0 HP | ⚠️ Notification in chat | Chat panel |
| Someone joins/leaves session | 🟢/🔴 System message | Chat panel |
| DM changes map | 🗺️ Loading screen briefly | Full screen |
| Combat starts | ⚔️ Combat music starts + banner | Top center |
| Combat ends | 🏁 Victory/end banner | Top center |
| XP awarded | 🎉 XP popup | Center screen |
| Level up available | ⬆️ Persistent badge | Character sheet tab |

### A.13 Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Space` | End turn (during your combat turn) |
| `Enter` | Focus chat input |
| `Escape` | Cancel current action / close panel |
| `1-0` | Use hotbar slot 1-10 |
| `Tab` | Cycle through targets |
| `Shift+Click` | Measure distance to clicked point |
| `Ctrl+Click` | Ping map location |
| `Ctrl+Z` | Undo last action (DM) |
| `Ctrl+Shift+Z` | Redo (DM) |
| `M` | Toggle map movement / pan |
| `G` | Toggle grid visibility |
| `F` | Fog of war tool (DM) |
| `W` | Wall drawing tool (DM) |
| `N` | Next turn (DM) |
| `/` | Open chat command palette |

### A.14 What's Still Missing? — Gap Checklist

After this complete review, here is what's been accounted for:

**✅ Covered:**
- All character creation, management, and progression
- Complete combat system with all 5e rules
- Map with dynamic lighting, fog, walls, terrain
- All spell types with visual effects
- Vision-blocking spells (clouds, darkness)
- Real-time multiplayer synchronization
- Chat with whispers, emotes, commands, OOC
- DM creature spawner with search and templates
- Player hotbar and quick actions
- Inventory, equipment, currency
- NPC management
- Journal and handouts
- Session management
- Ambiance/music
- Undo/redo system
- Azure cloud deployment

**⚠️ Nice-to-Have (Future Phases):**
- Dice tray with 3D physics dice animation (currently just 2D result display)
- Drawing tools (freehand drawing on map for DM to sketch things)
- Map grid snap calculator for unusual movement (flying diagonals)
- Character art generator integration (AI)
- Campaign wiki/encyclopedia
- Schedule integration (calendar for next session)
- Mobile companion app (for reference during in-person games)
- Replay system (watch back combat encounters)
- Analytics dashboard (DPS per character, combat statistics)
- Localization (i18n for non-English groups)

---

## Appendix B: Technical Validation

This section validates that the architecture is technically sound and covers all gameplay needs.

### A.1 Character Creation Flow

**User Journey:**
1. User clicks "Create Character" → guided wizard begins
2. **Step 1 — Race:** Select from SRD `races` table → racial traits and ability bonuses stored
3. **Step 2 — Class:** Select from SRD `classes` table → creates `character_classes` entry, saves proficiencies to `character_proficiencies`
4. **Step 3 — Ability Scores:** Point buy, standard array, or roll → stored in `character_ability_scores`
5. **Step 4 — Background:** Select from `backgrounds` table → adds skill proficiencies, equipment, languages
6. **Step 5 — Equipment:** Select starting gear or take gold → `character_items` and `character_currencies` populated
7. **Step 6 — Spells (if caster):** Select cantrips and spells based on class rules → `character_spells` entries
8. **Step 7 — Details:** Name, portrait, personality → saved to `characters` table

**What makes it work:**
- All reference data exists in SRD tables
- `character_proficiencies` tracks all proficiency sources
- `character_resources` handles class-specific resources (set up based on class)
- `character_attacks` auto-generates weapon attacks from equipped items

### A.2 Combat Turn Flow

**User Journey — Player Turn:**
1. **Turn Starts:** Server sends `combat:your_turn` event → client highlights current combatant
2. **Movement:** Player drags token → client shows movement trail and remaining feet → server validates via `movement.ts` rules module
3. **Action — Attack:**
   a. Player selects attack from `character_attacks`
   b. Player selects target token
   c. Server calculates: d20 + ability mod + proficiency + magic bonus vs target AC
   d. Server applies cover bonus from `cover.ts` (checks map walls between attacker/target)
   e. On hit: roll damage, apply resistances/immunities from creature `damage_resistances`
   f. Broadcast `hp:change` event
4. **Bonus Action:** Similar flow — options populated from `character_features` and `character_spells` (bonus action spells)
5. **End Turn:** Player clicks "End Turn" → server processes end-of-turn condition saves → broadcasts `combat:next_turn`

**What makes it work:**
- All attack data in `character_attacks` with modifiers pre-calculated
- `combatants` table tracks turn state (action_used, movement_remaining, etc.)
- Rules engine modules are pure functions — same code runs on client (preview) and server (authoritative)
- WebSocket events keep all clients synchronized

### A.3 Spell Casting Flow

**User Journey — Casting Fireball:**
1. Player opens spellbook → sees prepared spells from `character_spells` where `prepared = true`
2. Player selects Fireball (3rd level evocation)
3. Client shows available spell slots from `character_spell_slots`
4. Player chooses 3rd level slot (or upcast with higher)
5. Player clicks map to place AoE origin point
6. Client sends `spell:target` → all clients see 20ft radius sphere preview via `map_aoe_templates`
7. Client calculates affected tokens (any token center within radius)
8. Player confirms → server:
   a. Deducts spell slot (`character_spell_slots.used += 1`)
   b. Each target rolls DEX save (server rolls for NPCs, prompts players)
   c. Server calculates damage: 8d6 fire (or 9d6 at 4th level via `damage_scaling` JSONB)
   d. Applies half damage on successful save (from `spell.save_effect`)
   e. Broadcasts `hp:change` for each target
   f. Creates persistent `map_aoe_templates` entry if spell has duration

**What makes it work:**
- `spells` table has all targeting info (aoe_shape, aoe_size)
- `damage_scaling` JSONB handles cantrip scaling and upcasting
- `spell.save_effect` tells engine what happens on save
- AoE template rendering handled by PixiJS client using same shape/size data

### A.4 Concentration Tracking

**Automatic handling:**
1. When player casts concentration spell → server sets `combatant.concentrating_on = spell.id`
2. If caster already concentrating → server auto-drops previous spell (removes AoE, ends conditions)
3. When caster takes damage:
   a. Server calculates CON save DC: max(10, damage / 2)
   b. Server prompts player to roll CON save
   c. If failed: drops concentration, removes all spell effects
   d. Broadcasts `concentration:drop` event

**What makes it work:**
- `combatants` table has `concentrating_on` field
- Rules engine `spells.ts` module handles concentration logic
- Linked to condition/AoE cleanup automatically

### A.5 Dynamic Lighting Calculation

**How it works:**
1. DM draws walls on map → stored in `map_walls` (x1, y1, x2, y2, blocks_light)
2. Token has vision type (normal, darkvision, blindsight) from `map_tokens`
3. Client runs ray-casting algorithm:
   a. Cast rays from token position to edges of viewport
   b. Check intersection with all walls (`blocks_light = true`)
   c. Build visibility polygon
   d. Apply fog shader outside visibility polygon
4. Light sources (`light_sources` table) create additional visible areas
5. Darkvision: treats dim light as bright, darkness as dim (grayscale shader)

**Performance:**
- Ray-casting runs in Web Worker to avoid blocking UI
- Spatial indexing of walls (quadtree) for fast intersection tests
- Only recalculate when token moves or walls change

### A.6 PDF Import Accuracy

**D&D Beyond PDF Structure:**
- Official PDFs have AcroForm fields with consistent naming
- Example field mappings:
  - `CharacterName` → `characters.name`
  - `ClassLevel` → parsed for `character_classes` entries
  - `STR` → `character_ability_scores.strength`
  - `HPMax` → `characters.hit_points_max`
  - Spell lists → matched against `spells` table by name

**Fuzzy Matching:**
- Normalize spell/item names (lowercase, remove punctuation)
- Match against SRD data
- Flag unmatched entries for user review
- Store original parsed data in `characters.raw_pdf_data` for debugging

### A.7 Real-Time Synchronization

**Why Socket.io + Redis works:**
1. **Multiple server instances:** Redis PubSub adapter allows horizontal scaling
2. **Room-based broadcasting:** Events scoped to campaign/map/encounter rooms
3. **Optimistic updates:** Client applies change immediately, server validates and broadcasts
4. **Conflict resolution:** Server is authoritative — rejected actions rolled back on client
5. **Reconnection:** On reconnect, client receives `sync:full_state` with complete current state

**State Consistency:**
- All state changes go through server
- Server persists to PostgreSQL (source of truth)
- Redis caches hot data (current combat state)
- Clients receive delta updates via WebSocket

---

## Appendix C: Complete Gameplay Checklist

This checklist validates that every aspect of D&D 5e (2024) gameplay is covered:

### Character Lifecycle
- [x] Character creation (race, class, abilities, background, equipment, spells)
- [x] PDF import from D&D Beyond
- [x] Character sheet (full view and edit)
- [x] Level-up wizard with multiclass support
- [x] Ability scores and modifiers
- [x] Skills with proficiency and expertise
- [x] Saving throw proficiencies
- [x] Weapon/armor/tool/language proficiencies
- [x] Hit Points (max, current, temp)
- [x] Hit dice tracking and spending
- [x] Armor class calculation
- [x] Movement speeds (walk, fly, swim, climb, burrow)
- [x] Passive scores (Perception, Investigation, Insight)
- [x] Death saves
- [x] Inspiration
- [x] Character portrait

### Class Features & Resources
- [x] Class features per level (from SRD class_features table)
- [x] Subclass selection and features
- [x] Ki Points (Monk)
- [x] Rage uses (Barbarian)
- [x] Bardic Inspiration (Bard)
- [x] Channel Divinity (Cleric/Paladin)
- [x] Wild Shape (Druid)
- [x] Action Surge / Second Wind (Fighter)
- [x] Sorcery Points (Sorcerer)
- [x] Arcane Recovery (Wizard)
- [x] Pact Magic slots (Warlock)
- [x] Generic resource tracker for any custom resource

### Spellcasting
- [x] Full spell database (~320 SRD spells)
- [x] Spell slots per class level
- [x] Cantrips (no slot, scale by character level)
- [x] Known spells (Sorcerer, Bard, Ranger, Warlock)
- [x] Spellbook (Wizard — more spells than prepared)
- [x] Prepared spells (Wizard, Cleric, Druid, Paladin)
- [x] Always-prepared spells (domain/subclass)
- [x] Multiclass spellcasting (combined slots)
- [x] Pact Magic (separate short-rest slots)
- [x] Ritual casting
- [x] Concentration tracking with save on damage
- [x] Spell targeting on map (AoE templates)
- [x] Damage scaling (cantrips and upcasting)
- [x] Healing spells
- [x] Conditions applied by spells
- [x] Material components with cost

### Combat
- [x] Initiative rolling and sorting
- [x] Turn order with round tracking
- [x] Action economy (action, bonus action, reaction, movement, free interaction)
- [x] Melee weapon attacks (STR or DEX for finesse)
- [x] Ranged weapon attacks (DEX, disadvantage at long range, close-range penalty)
- [x] Spell attacks (melee and ranged)
- [x] Extra Attack / Multiattack
- [x] Critical hits (double dice)
- [x] Critical miss (natural 1)
- [x] Damage types (13 types)
- [x] Damage resistances / immunities / vulnerabilities
- [x] Saving throws with proficiency
- [x] All 15 conditions with automated effects
- [x] Condition duration tracking
- [x] Death saves (nat 20 = 1 HP, nat 1 = 2 fails)
- [x] Opportunity attacks (reaction)
- [x] Cover (half, three-quarters, full)
- [x] Difficult terrain (2x movement cost)
- [x] Legendary actions
- [x] Lair actions (initiative 20)
- [x] Concentration saves on damage
- [x] Grapple and Shove (contested checks)
- [x] Dodge, Dash, Disengage, Help, Hide, Ready actions
- [x] Two-Weapon Fighting (bonus action attack with light weapon)
- [x] Object Interaction (free action once per turn)
- [x] Exhaustion levels 1-6 with cumulative effects
- [x] XP distribution after encounters

### Inventory & Equipment
- [x] Full item database (~450 SRD items)
- [x] Weapon properties (finesse, versatile, two-handed, thrown, etc.)
- [x] Armor and shield AC
- [x] Magic items with attunement (max 3)
- [x] Currency (CP, SP, EP, GP, PP)
- [x] Encumbrance (optional variant)
- [x] Custom items

### Map & VTT
- [x] Image backgrounds
- [x] Square and hex grids
- [x] Token placement and drag movement
- [x] Token sizes (Tiny to Gargantuan)
- [x] Fog of war (reveal/hide)
- [x] Dynamic lighting (ray-casting)
- [x] Walls and doors
- [x] Light sources (bright/dim radius)
- [x] Token vision (darkvision, blindsight, truesight, tremorsense)
- [x] Difficult terrain zones
- [x] Environmental hazards
- [x] AoE spell templates (cone, sphere, cube, line, cylinder)
- [x] Measurement tool
- [x] Pan, zoom, viewport
- [x] HP bars and condition icons on tokens
- [x] Token elevation
- [x] Token auras
- [x] Ping tool

### Campaign Management
- [x] Campaign creation and settings
- [x] Player invitations (invite code)
- [x] Session scheduling and tracking
- [x] Session notes and recaps
- [x] World locations (hierarchical)
- [x] NPC tracker (non-combat)
- [x] Monster/creature database
- [x] Custom creature builder
- [x] Encounter builder with CR balance
- [x] Journal and handouts
- [x] XP and milestone leveling

### Social & Utility
- [x] In-game chat
- [x] Whisper/private messages (DM ↔ player)
- [x] Dice roller with roll history
- [x] Ambiance/music playback
- [x] Short rest automation
- [x] Long rest automation
- [x] Roll log with statistics

### Smooth Gameplay — Player UX
- [x] Player hotbar (customizable quick-action bar)
- [x] Quick stats popup on token hover
- [x] Combat log (scrollable history)
- [x] Damage preview before confirming attack
- [x] Target highlighting for valid targets
- [x] Distance display when hovering tokens
- [x] One-click advantage/disadvantage toggle
- [x] Concentration indicator (visual)
- [x] Turn timer (optional)
- [x] Ready/Delay turn actions
- [x] Undo system for misclicks
- [x] Group rolls (DM requests, players respond)
- [x] Mass saving throws (auto-roll for many creatures)
- [x] Player ready status indicator
- [x] Reaction queue with smart prompts

### Smooth Gameplay — DM Tools
- [x] Token templates (save configured tokens)
- [x] Encounter templates (save creature combos)
- [x] Map scene presets (save/load map states)
- [x] Drag-and-drop spawning from bestiary
- [x] Initiative bulk add (multiple creatures at once)
- [x] Condition presets (save condition combos)
- [x] NPC voice notes
- [x] Session recap generator
- [x] Split damage types support
- [x] Flanking toggle (optional variant)
- [x] Mark target visual indicator

---

## Appendix D: Key Technical Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Monolith vs Microservices | Modular Monolith | Simpler deployment, faster development, extract services later if needed |
| ORM | Drizzle | Type-safe, lightweight, great migration support, no heavy abstraction |
| Map Rendering | PixiJS | GPU-accelerated 2D, excellent performance for large maps, mature ecosystem |
| State Management | Zustand | Minimal boilerplate, works well with WebSocket-driven state |
| WebSockets | Socket.io | Rooms, reconnection, fallback transport, Redis adapter for scaling |
| HTTP Framework | Fastify | Fastest Node.js framework, schema-based validation, plugin architecture |
| Auth | JWT + Refresh Token | Stateless auth with secure rotation, Redis-backed refresh tokens |
| File Storage | MinIO / Azure Blob | S3-compatible locally, Azure Blob Storage in production |
| Build System | Turborepo | Efficient monorepo builds with caching, works with npm workspaces |
| Validation | Zod | Runtime + compile-time validation, shared between client and server |

## Appendix E: Non-Functional Requirements

| Requirement | Target |
|---|---|
| Concurrent players per campaign | Up to 8 |
| Map size | Up to 100x100 grid (500ft x 500ft) |
| WebSocket latency | < 100ms for token moves |
| PDF import time | < 10 seconds |
| Image upload size | Max 10MB per file |
| Database response time | < 50ms for common queries |
| Browser support | Chrome, Firefox, Safari, Edge (latest 2 versions) |

---

## 16. Azure Cloud Deployment

### 16.1 Azure Service Mapping

Every component in the architecture maps directly to a managed Azure service:

```mermaid
graph TB
    subgraph Azure Cloud
        subgraph Frontend Hosting
            SWA[Azure Static Web Apps]
            CDN[Azure CDN / Front Door]
        end

        subgraph Compute
            ACA[Azure Container Apps - API + WebSocket Server]
        end

        subgraph Data Services
            APGSQL[Azure Database for PostgreSQL Flexible Server]
            AREDIS[Azure Cache for Redis]
            ABLOB[Azure Blob Storage]
        end

        subgraph DevOps
            ACR[Azure Container Registry]
            GHA[GitHub Actions CI/CD]
            KEYVAULT[Azure Key Vault]
            MONITOR[Azure Monitor + App Insights]
        end
    end

    subgraph Users
        Browser[Player/DM Browsers]
    end

    Browser -->|HTTPS| CDN
    CDN --> SWA
    Browser -->|HTTPS + WSS| ACA
    ACA --> APGSQL
    ACA --> AREDIS
    ACA --> ABLOB
    GHA --> ACR
    ACR --> ACA
    ACA --> KEYVAULT
    ACA --> MONITOR
```

### 16.2 Service Details

| Local Component | Azure Service | SKU / Tier | Purpose |
|---|---|---|---|
| React SPA (Vite build) | **Azure Static Web Apps** | Free / Standard | Host static frontend, custom domain, SSL |
| Nginx reverse proxy | **Azure Front Door** or **Azure CDN** | Standard | Global CDN, SSL termination, routing |
| Fastify + Socket.io server | **Azure Container Apps** | Consumption / Dedicated | Serverless containers with WebSocket support, auto-scale |
| PostgreSQL 16 | **Azure Database for PostgreSQL - Flexible Server** | Burstable B1ms (dev) / General Purpose (prod) | Managed PostgreSQL with automatic backups |
| Redis 7 | **Azure Cache for Redis** | Basic C0 (dev) / Standard C1 (prod) | Session store, WebSocket PubSub, caching |
| MinIO / S3 | **Azure Blob Storage** | Hot tier | Map images, token art, PDFs, character portraits |
| BullMQ (job queue) | **Azure Container Apps Jobs** | Consumption | Async PDF processing jobs triggered on demand |
| Docker Registry | **Azure Container Registry** | Basic | Store Docker images for deployment |
| Environment secrets | **Azure Key Vault** | Standard | Securely store DB passwords, JWT secrets, API keys |
| Logging / Monitoring | **Azure Monitor + Application Insights** | Pay-as-you-go | Logs, metrics, distributed tracing, alerts |

### 16.3 Why Azure Container Apps

**Azure Container Apps (ACA)** is the ideal compute choice for NomenOmen because:

1. **WebSocket Support** — ACA natively supports WebSocket connections (required for Socket.io), unlike Azure App Service which has limitations
2. **Scale to Zero** — In Consumption plan, scales down to zero when idle (cost saving for hobby/small deployments)
3. **Auto-scaling** — Scales based on HTTP traffic or custom metrics
4. **Container-native** — Runs Docker containers directly, same as local development
5. **Built-in Ingress** — HTTPS ingress with custom domains, no need for separate load balancer
6. **Multiple Revisions** — Blue/green deployments out of the box
7. **Dapr Integration** — Optional pub/sub and state management via Dapr sidecar

### 16.4 Azure Blob Storage Configuration

Replace MinIO with Azure Blob Storage in production:

```
nomenomen-storage (Azure Storage Account)
├── maps (Container)
│   └── {campaignId}/{mapId}/background.webp
├── tokens (Container)
│   └── {tokenId}.webp
├── portraits (Container)
│   └── {characterId}.webp
├── creatures (Container)
│   └── {creatureId}.webp
└── pdfs (Container - with lifecycle policy to auto-delete after 24h)
    └── {jobId}.pdf
```

The `@azure/storage-blob` SDK is used in the server. We abstract the storage behind an interface so MinIO (local dev) and Azure Blob (production) share the same API:

```typescript
interface FileStorageService {
  upload(container: string, path: string, data: Buffer): Promise<string>
  download(container: string, path: string): Promise<Buffer>
  delete(container: string, path: string): Promise<void>
  getSignedUrl(container: string, path: string, expiresIn: number): Promise<string>
}
```

### 16.5 CI/CD Pipeline

```mermaid
flowchart LR
    A[Push to main] --> B[GitHub Actions]
    B --> C[Run tests]
    C --> D[Build Docker images]
    D --> E[Push to Azure Container Registry]
    E --> F[Deploy to Azure Container Apps]
    B --> G[Build React SPA]
    G --> H[Deploy to Azure Static Web Apps]
```

**GitHub Actions workflow:**

1. **On push to `main`:**
   - Run unit and integration tests
   - Build server Docker image → push to ACR
   - Deploy new revision to Azure Container Apps
   - Build client static assets → deploy to Azure Static Web Apps
2. **On pull request:**
   - Run tests only (no deploy)
   - Preview deployment to staging environment (optional)

### 16.6 Environment Configuration

| Environment | Compute | Database | Redis | Storage |
|---|---|---|---|---|
| **Local Dev** | Docker Compose | PostgreSQL container | Redis container | MinIO container |
| **Staging** | ACA (Consumption) | PostgreSQL Flex (Burstable B1ms) | Redis Basic C0 | Blob Storage |
| **Production** | ACA (Dedicated) | PostgreSQL Flex (General Purpose D2s) | Redis Standard C1 | Blob Storage + CDN |

### 16.7 Estimated Azure Costs (Monthly)

> Note: These are rough estimates for a small deployment with ~50 active users.

| Service | Estimated Cost |
|---|---|
| Azure Container Apps (Consumption) | $10-30 |
| PostgreSQL Flexible (Burstable B1ms) | $15-25 |
| Azure Cache for Redis (Basic C0) | $15 |
| Azure Blob Storage (10GB) | $1-2 |
| Azure Static Web Apps (Free tier) | $0 |
| Azure Container Registry (Basic) | $5 |
| Azure Key Vault | $0-1 |
| Azure Monitor (basic) | $0-5 |
| **Total** | **~$50-80/month** |

### 16.8 Infrastructure as Code

We will use **Bicep** (Azure-native IaC) to define all infrastructure:

```
infra/
├── main.bicep                    # Orchestrates all modules
├── modules/
│   ├── containerApp.bicep        # ACA environment + app
│   ├── postgresql.bicep          # PostgreSQL Flexible Server
│   ├── redis.bicep               # Azure Cache for Redis
│   ├── storage.bicep             # Blob Storage account
│   ├── staticWebApp.bicep        # Static Web Apps
│   ├── containerRegistry.bicep   # ACR
│   ├── keyVault.bicep            # Key Vault
│   └── monitoring.bicep          # Log Analytics + App Insights
├── parameters/
│   ├── dev.bicepparam
│   ├── staging.bicepparam
│   └── prod.bicepparam
└── README.md
```

### 16.9 Networking & Security

```mermaid
graph TB
    Internet[Internet] --> FD[Azure Front Door - WAF + CDN]
    FD --> SWA[Static Web Apps - Frontend]
    FD --> ACA[Container Apps - Backend]
    
    subgraph VNET [Azure Virtual Network]
        ACA --> PG[PostgreSQL - Private Endpoint]
        ACA --> REDIS[Redis - Private Endpoint]
        ACA --> BLOB[Blob Storage - Private Endpoint]
    end
    
    ACA --> KV[Key Vault - Managed Identity]
```

**Security measures:**
- **Azure Front Door** with Web Application Firewall (WAF) for DDoS protection
- **Virtual Network** with private endpoints for database, Redis, and Blob Storage (not exposed to internet)
- **Managed Identity** for Container Apps to access Key Vault (no secrets in environment variables)
- **SSL/TLS** everywhere (enforced by Front Door and ACA ingress)
- **CORS** configured on the API to only allow the frontend domain
- **Rate limiting** on authentication endpoints
