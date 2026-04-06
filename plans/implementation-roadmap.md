# NomenOmen — Implementation Roadmap

## Lightweight Docker-First Development Plan

> This document provides a phased implementation plan for the NomenOmen D&D VTT platform.  
> For full technical specifications, refer to [architecture.md](architecture.md) and [spell-visualization.md](spell-visualization.md).

---

## Overview

The full architecture describes a comprehensive platform with 21 major sections, 30+ database tables, 100+ API endpoints, and extensive features. Building everything at once would be overwhelming.

This roadmap breaks implementation into **6 milestones**, each delivering a usable product increment that can run in Docker.

---

## Quick Start: Minimal Docker Stack

```yaml
# docker-compose.yml - Start with this
version: '3.8'
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: nomenomen
      POSTGRES_PASSWORD: nomenomen_dev
      POSTGRES_DB: nomenomen
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  minio:
    image: minio/minio:latest
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: minioadmin
      MINIO_ROOT_PASSWORD: minioadmin
    volumes:
      - minio_data:/data
    ports:
      - "9000:9000"
      - "9001:9001"

  server:
    build:
      context: .
      dockerfile: docker/Dockerfile.server
    environment:
      DATABASE_URL: postgres://nomenomen:nomenomen_dev@postgres:5432/nomenomen
      REDIS_URL: redis://redis:6379
      MINIO_ENDPOINT: minio:9000
      MINIO_ACCESS_KEY: minioadmin
      MINIO_SECRET_KEY: minioadmin
      JWT_SECRET: dev-secret-change-in-production
    ports:
      - "3001:3001"
    depends_on:
      - postgres
      - redis
      - minio

  client:
    build:
      context: .
      dockerfile: docker/Dockerfile.client
    ports:
      - "3000:3000"
    depends_on:
      - server

volumes:
  postgres_data:
  minio_data:
```

---

## Milestone 1: Foundation (Sprint 1-2)

**Goal:** User auth, basic campaign/character CRUD, no gameplay yet.

### Deliverables
- [ ] Monorepo setup (Turborepo)
- [ ] Database schema (core tables only)
- [ ] User authentication (register, login, JWT)
- [ ] Campaign CRUD (create, list, join via invite code)
- [ ] Character CRUD (create, list, view, edit)
- [ ] Basic React UI shell with routing
- [ ] Docker Compose stack running

### Database Tables (from architecture.md Section 5)
```
users
campaigns
campaign_players
characters
character_ability_scores
character_classes
```

### API Endpoints (from architecture.md Section 11)
```
POST /auth/register
POST /auth/login
POST /auth/refresh
GET  /auth/me

GET    /campaigns
POST   /campaigns
GET    /campaigns/:id
POST   /campaigns/:id/join
DELETE /campaigns/:id

GET    /characters
POST   /characters
GET    /characters/:id
PATCH  /characters/:id
DELETE /characters/:id
```

### UI Screens
- Login / Register pages
- Dashboard (list campaigns + characters)
- Campaign view (player list)
- Character sheet (view/edit)
- Character creation wizard (basic: name, race, class, abilities)

### Skip for Now
- PDF import
- All combat features
- Maps
- Real-time (WebSockets)
- SRD data seeding
- Spell management
- Inventory
- Chat

---

## Milestone 2: Character Depth (Sprint 3-4)

**Goal:** Complete character sheet with all D&D 5e features.

### Deliverables
- [ ] Full character data model
- [ ] SRD seed data (classes, races, backgrounds, spells, items)
- [ ] Skill proficiencies and saving throws
- [ ] Spell management (cantrips, slots, prepared)
- [ ] Inventory and equipment
- [ ] Currency tracking
- [ ] Class features and resources
- [ ] Level-up wizard
- [ ] PDF import from D&D Beyond

### Database Tables (add to M1)
```
character_skills
character_proficiencies
character_currencies
character_resources
character_spells
character_spell_slots
character_items
character_features
character_attacks

# SRD reference tables
classes
class_features
subclasses
races
backgrounds
spells
items
feats
conditions_reference
```

### API Endpoints (add to M1)
```
# Character extensions
GET    /characters/:id/spellbook
POST   /characters/:id/spellbook
PATCH  /characters/:id/spellbook/:spellId
GET    /characters/:id/attacks
POST   /characters/:id/attacks
POST   /characters/:id/level-up
POST   /characters/:id/short-rest
POST   /characters/:id/long-rest

# PDF import
POST   /characters/import-pdf
GET    /characters/import-pdf/:jobId
POST   /characters/import-pdf/:jobId/confirm

# SRD reference
GET /srd/classes
GET /srd/races
GET /srd/spells
GET /srd/items
GET /srd/backgrounds
GET /srd/feats
GET /srd/conditions
```

### UI Screens
- Enhanced character sheet
  - Ability scores panel
  - Skills panel
  - Spell management panel
  - Inventory panel with equipment slots
  - Features panel with resource tracking
  - Attacks panel
- Character creation wizard (full)
- Level-up wizard
- PDF import flow with review screen
- SRD reference browsers (spells, monsters, items)

### Skip for Now
- Combat
- Maps
- Real-time multiplayer
- NPCs
- Journal
- Chat

---

## Milestone 3: Maps & Tokens (Sprint 5-6)

**Goal:** Interactive battle maps without combat mechanics.

### Deliverables
- [ ] Map creation with image upload
- [ ] PixiJS canvas integration
- [ ] Grid rendering (square + hex)
- [ ] Token placement and drag movement
- [ ] Token configuration (size, image, HP bar)
- [ ] Fog of war (reveal/hide regions)
- [ ] Wall drawing tool
- [ ] Door placement
- [ ] Light source placement
- [ ] Dynamic lighting (ray-casting)
- [ ] Terrain zones (difficult terrain)
- [ ] Map scenes (save/load states)

### Database Tables (add)
```
maps
map_tokens
map_fog_regions
map_walls
light_sources
terrain_zones
map_scenes
```

### API Endpoints (add)
```
GET    /campaigns/:id/maps
POST   /campaigns/:id/maps
GET    /maps/:id
PATCH  /maps/:id
DELETE /maps/:id
POST   /maps/:id/tokens
PATCH  /maps/:id/tokens/:id
DELETE /maps/:id/tokens/:id
POST   /maps/:id/walls
DELETE /maps/:id/walls/:id
POST   /maps/:id/lights
PATCH  /maps/:id/lights/:id
DELETE /maps/:id/lights/:id
POST   /maps/:id/terrain
DELETE /maps/:id/terrain/:id
PATCH  /maps/:id/fog
GET    /maps/:id/scenes
POST   /maps/:id/scenes
POST   /maps/:id/scenes/:id/load
POST   /maps/:id/activate
```

### UI Screens
- Map editor (DM)
  - Toolbar: select, wall, door, light, fog, terrain, measure, ping
  - Layer toggles
  - Scene manager
- Map viewer (Players)
  - Limited by fog of war
  - Token interaction
- Map upload modal
- Token configuration modal

### Skip for Now
- Combat mechanics
- Real-time sync (changes are per-page refresh)
- Initiative
- Spell AoE templates
- Chat

---

## Milestone 4: Real-Time Multiplayer (Sprint 7-8)

**Goal:** Live synchronization — all players see the same state.

### Deliverables
- [ ] Socket.io server integration
- [ ] Redis pub/sub for scaling
- [ ] Room management (campaign, map, encounter)
- [ ] Token movement sync
- [ ] Fog reveal sync
- [ ] Map change sync
- [ ] Player presence (online/offline)
- [ ] Reconnection handling
- [ ] Chat system (messages, whispers, emotes)
- [ ] Dice roller with shared results
- [ ] Roll history

### Database Tables (add)
```
chat_messages
roll_log
```

### WebSocket Events (from architecture.md Section 7.3)
```
player:join
player:leave
token:move
token:add
token:remove
fog:reveal
map:change
chat:message
chat:whisper
roll:result
sync:full_state
```

### API Endpoints (add)
```
GET  /campaigns/:id/chat
POST /dice/roll
GET  /campaigns/:id/rolls
```

### UI Updates
- Real-time token updates on map
- Online player indicators
- Chat panel with tabs (Chat, Rolls)
- Dice roller component
- Connection status indicator
- Reconnection toast

### Skip for Now
- Combat tracker
- Initiative
- Damage/healing
- Conditions
- Spell effects

---

## Milestone 5: Combat Engine (Sprint 9-12)

**Goal:** Full D&D 5e combat with automation.

### Deliverables
- [ ] Encounter creation
- [ ] Initiative rolling and ordering
- [ ] Turn tracker with round counter
- [ ] Action economy tracking (action, bonus, reaction, movement)
- [ ] Attack resolution (roll, hit/miss, damage)
- [ ] Damage types and resistances
- [ ] Cover calculation
- [ ] Saving throws
- [ ] Condition application and automation
- [ ] Death saves
- [ ] Concentration tracking
- [ ] Spell casting with AoE templates
- [ ] Legendary and lair actions
- [ ] Combat log
- [ ] XP distribution
- [ ] Creature spawner (SRD monsters)
- [ ] Token templates
- [ ] Encounter templates
- [ ] Player hotbar

### Database Tables (add)
```
creatures
creature_actions
creature_traits
encounters
combatants
condition_effects
combat_log
token_templates
encounter_templates
player_hotbar
map_aoe_templates
npcs
```

### WebSocket Events (add)
```
combat:start
combat:next_turn
combat:end
hp:change
condition:add
condition:remove
spell:cast
spell:target
reaction:prompt
reaction:respond
legendary:prompt
legendary:use
lair:action
aoe:place
aoe:remove
```

### API Endpoints (add)
```
POST   /campaigns/:id/encounters
GET    /encounters/:id
POST   /encounters/:id/start
POST   /encounters/:id/next-turn
POST   /encounters/:id/end
POST   /encounters/:id/combatants
DELETE /encounters/:id/combatants/:id
POST   /encounters/:id/attack
POST   /encounters/:id/damage
POST   /encounters/:id/heal
POST   /encounters/:id/condition
POST   /encounters/:id/save
POST   /encounters/:id/death-save
POST   /encounters/:id/ready-action
POST   /encounters/:id/delay-turn

GET    /srd/monsters
GET    /srd/monsters/:id

GET    /campaigns/:id/token-templates
POST   /campaigns/:id/token-templates
POST   /token-templates/:id/spawn

GET    /campaigns/:id/encounter-templates
POST   /campaigns/:id/encounter-templates
POST   /encounter-templates/:id/deploy

GET    /characters/:id/hotbar
PATCH  /characters/:id/hotbar
```

### UI Screens
- Combat tracker panel
  - Initiative order
  - Current turn indicator
  - HP bars
  - Condition icons
- Attack/action resolution dialogs
- Spell targeting mode (AoE preview)
- Damage/healing dialogs
- Death save UI
- DM creature spawner panel
- Player hotbar
- Combat log panel

### Rules Engine (from architecture.md Section 9)
Implement all rules modules in `packages/shared/src/rules/`:
```
abilities.ts
attacks.ts
conditions.ts
cover.ts
damage.ts
death-saves.ts
dice.ts
initiative.ts
movement.ts
saves.ts
skills.ts
spells.ts
actions.ts
```

---

## Milestone 6: Polish & Production (Sprint 13-16)

**Goal:** Production-ready with all remaining features.

### Deliverables
- [ ] Session management (start/end, notes, recap)
- [ ] Location/world building
- [ ] Journal and handouts
- [ ] Ambiance/music system
- [ ] NPC tracker
- [ ] Encounter builder with CR balance
- [ ] User settings
- [ ] Campaign settings
- [ ] Undo/redo system
- [ ] Admin panel
- [ ] Logging and monitoring
- [ ] Backup system
- [ ] Azure deployment (optional)
- [ ] Performance optimization
- [ ] Error handling
- [ ] Loading states
- [ ] Onboarding/tutorial
- [ ] Keyboard shortcuts

### Database Tables (add)
```
sessions
locations
journal_entries
ambiance_tracks
ambiance_playlists
user_settings
campaign_settings
action_history
audit_log
```

### API Endpoints (add)
```
# Sessions
GET    /campaigns/:id/sessions
POST   /campaigns/:id/sessions
POST   /sessions/:id/start
POST   /sessions/:id/end

# Locations
GET    /campaigns/:id/locations
POST   /campaigns/:id/locations

# Journal
GET    /campaigns/:id/journal
POST   /campaigns/:id/journal

# NPCs
GET    /campaigns/:id/npcs
POST   /campaigns/:id/npcs

# Ambiance
GET    /campaigns/:id/ambiance/tracks
POST   /campaigns/:id/ambiance/tracks
GET    /campaigns/:id/ambiance/playlists
POST   /campaigns/:id/ambiance/playlists

# Settings
GET    /users/:id/settings
PATCH  /users/:id/settings
GET    /campaigns/:id/settings
PATCH  /campaigns/:id/settings

# Admin
GET    /admin/dashboard
GET    /admin/users
GET    /admin/campaigns
GET    /admin/audit-log
GET    /admin/health
POST   /admin/backups/trigger

# Undo
POST   /campaigns/:id/undo
POST   /campaigns/:id/redo

# Export/Import
POST   /campaigns/:id/export
POST   /campaigns/import
```

### UI Screens
- Session manager
- World/location tree
- Journal editor
- Ambiance player (DM)
- NPC list
- Encounter builder
- User settings panel
- Campaign settings panel (DM)
- Admin dashboard
- Backup management
- Onboarding wizard

---

## Sprint Summary

| Milestone | Sprints | Focus | Playable? |
|---|---|---|---|
| M1: Foundation | 1-2 | Auth, campaigns, basic characters | No - data entry only |
| M2: Character Depth | 3-4 | Full character sheet, SRD data | No - but great for prep |
| M3: Maps & Tokens | 5-6 | VTT maps, fog of war, lighting | Partial - can use maps offline |
| M4: Real-Time | 7-8 | Multiplayer sync, chat, dice | Partial - RP sessions work |
| M5: Combat | 9-12 | Full combat engine | **Yes - fully playable** |
| M6: Polish | 13-16 | Settings, admin, export, UX | Production ready |

---

## Recommended Team Structure

For efficient parallel development:

| Stream | Milestones | Skills |
|---|---|---|
| **Backend API** | M1 → M2 → M4 → M5 | Node.js, PostgreSQL, Socket.io |
| **Frontend UI** | M1 → M2 → M4 → M5 | React, TypeScript, Tailwind |
| **VTT/Canvas** | M3 → M5 | PixiJS, WebGL, geometry |
| **Rules Engine** | M2 → M5 | D&D 5e expertise, TypeScript |
| **DevOps** | M1 → M6 | Docker, CI/CD, Azure |

---

## Docker Development Workflow

### Daily Development
```bash
# Start infrastructure
docker compose up -d postgres redis minio

# Run server in dev mode (hot reload)
cd apps/server && pnpm dev

# Run client in dev mode (Vite)
cd apps/client && pnpm dev
```

### Full Stack Test
```bash
# Build and run everything in Docker
docker compose up --build
```

### Database Operations
```bash
# Run migrations
docker compose exec server pnpm db:migrate

# Seed SRD data
docker compose exec server pnpm db:seed

# Access psql
docker compose exec postgres psql -U nomenomen -d nomenomen
```

### Reset Environment
```bash
docker compose down -v  # Removes volumes
docker compose up -d
docker compose exec server pnpm db:migrate
docker compose exec server pnpm db:seed
```

---

## Feature Flags for Gradual Rollout

Use feature flags to enable incomplete features in dev without affecting production:

```typescript
// config/feature-flags.ts
export const featureFlags = {
  // M2
  pdfImport: process.env.FF_PDF_IMPORT === 'true',
  spellManagement: process.env.FF_SPELLS === 'true',
  
  // M3
  dynamicLighting: process.env.FF_LIGHTING === 'true',
  fogOfWar: process.env.FF_FOG === 'true',
  
  // M4
  realTimeSync: process.env.FF_REALTIME === 'true',
  chat: process.env.FF_CHAT === 'true',
  
  // M5
  combatTracker: process.env.FF_COMBAT === 'true',
  spellAoE: process.env.FF_SPELL_AOE === 'true',
  conditions: process.env.FF_CONDITIONS === 'true',
  
  // M6
  ambiance: process.env.FF_AMBIANCE === 'true',
  adminPanel: process.env.FF_ADMIN === 'true',
}
```

---

## MVP Definition

**Minimum Viable Product = Milestones 1-5**

At the end of M5, you have:
- User accounts and campaigns
- Full character sheets with D&D 5e mechanics
- Interactive maps with dynamic lighting
- Real-time multiplayer with chat
- Complete combat system
- SRD monsters and spells

This is enough to run full D&D sessions. M6 adds polish and admin features for production deployment.

---

## References

- [Full Architecture](architecture.md) — Complete technical specification
- [Spell Visualization](spell-visualization.md) — Spell VFX system details
