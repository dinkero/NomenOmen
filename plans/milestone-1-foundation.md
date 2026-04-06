# NomenOmen — Milestone 1: Foundation Implementation Plan

> **Source documents:** [architecture.md](architecture.md) · [implementation-roadmap.md](implementation-roadmap.md)  
> **Scope:** User auth, campaign CRUD, character CRUD, monorepo scaffolding, Docker stack, basic React UI shell.  
> **Explicitly excluded:** PDF import, combat, maps, real-time/WebSockets, SRD seeding, spells, inventory, chat, ambiance.

---

## 1. Repository & File Structure (Milestone 1 Subset)

Only the files/directories that **must exist at the end of M1** are listed.  
Directories marked with `(stub)` contain an `index.ts` barrel export but no real logic yet — they exist only to establish the package boundary for future milestones.

```
nomenomen/
├── apps/
│   ├── client/                              # React SPA (Vite)
│   │   ├── src/
│   │   │   ├── app/
│   │   │   │   ├── App.tsx                  # Root component, providers, router
│   │   │   │   ├── routes.tsx               # React Router 7 route definitions
│   │   │   │   └── providers.tsx            # QueryClientProvider, AuthProvider
│   │   │   ├── components/
│   │   │   │   ├── ui/                      # Radix-based primitives: Button, Input, Card, Dialog, etc.
│   │   │   │   ├── layout/
│   │   │   │   │   ├── AppShell.tsx         # Sidebar + top bar + main content
│   │   │   │   │   ├── Sidebar.tsx
│   │   │   │   │   └── TopBar.tsx
│   │   │   │   ├── auth/
│   │   │   │   │   ├── LoginForm.tsx
│   │   │   │   │   ├── RegisterForm.tsx
│   │   │   │   │   └── ProtectedRoute.tsx
│   │   │   │   ├── campaign/
│   │   │   │   │   ├── CampaignCard.tsx
│   │   │   │   │   ├── CampaignList.tsx
│   │   │   │   │   ├── CreateCampaignDialog.tsx
│   │   │   │   │   ├── JoinCampaignDialog.tsx
│   │   │   │   │   └── CampaignPlayerList.tsx
│   │   │   │   └── character/
│   │   │   │       ├── CharacterCard.tsx
│   │   │   │       ├── CharacterList.tsx
│   │   │   │       ├── CharacterSheet.tsx   # View/edit mode
│   │   │   │       └── CharacterCreateWizard.tsx  # Basic: name, race, class, abilities
│   │   │   ├── hooks/
│   │   │   │   ├── useAuth.ts
│   │   │   │   ├── useCampaigns.ts
│   │   │   │   └── useCharacters.ts
│   │   │   ├── stores/
│   │   │   │   └── authStore.ts             # Zustand – JWT tokens + current user
│   │   │   ├── services/
│   │   │   │   ├── api.ts                   # Axios/fetch wrapper with token injection
│   │   │   │   ├── auth.service.ts
│   │   │   │   ├── campaign.service.ts
│   │   │   │   └── character.service.ts
│   │   │   ├── pages/
│   │   │   │   ├── LoginPage.tsx
│   │   │   │   ├── RegisterPage.tsx
│   │   │   │   ├── DashboardPage.tsx        # Lists campaigns + characters
│   │   │   │   ├── CampaignPage.tsx         # Campaign detail: player list
│   │   │   │   ├── CharacterPage.tsx        # Full character sheet
│   │   │   │   └── CharacterCreatePage.tsx  # Creation wizard
│   │   │   ├── utils/
│   │   │   │   └── format.ts
│   │   │   └── types/
│   │   │       └── index.ts                 # Re-exports from @nomenomen/shared
│   │   ├── public/
│   │   ├── index.html
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.ts
│   │   ├── postcss.config.js
│   │   ├── tsconfig.json
│   │   └── package.json
│   │
│   └── server/                              # Fastify backend
│       ├── src/
│       │   ├── app.ts                       # Fastify instance, plugin registration, CORS, error handler
│       │   ├── server.ts                    # Entry point – listen on port
│       │   ├── config/
│       │   │   ├── env.ts                   # Zod-validated environment variables
│       │   │   └── index.ts
│       │   ├── modules/
│       │   │   ├── auth/
│       │   │   │   ├── auth.routes.ts       # POST register, login, refresh, logout; GET me
│       │   │   │   ├── auth.service.ts      # bcrypt hash/compare, JWT sign/verify, refresh token logic
│       │   │   │   ├── auth.schema.ts       # Zod schemas for request/response bodies
│       │   │   │   └── auth.middleware.ts    # Fastify preHandler: verify JWT, attach user to request
│       │   │   ├── campaigns/
│       │   │   │   ├── campaigns.routes.ts  # CRUD + join + players
│       │   │   │   ├── campaigns.service.ts
│       │   │   │   └── campaigns.schema.ts
│       │   │   └── characters/
│       │   │       ├── characters.routes.ts # CRUD only (no spells/attacks/level-up yet)
│       │   │       ├── characters.service.ts
│       │   │       └── characters.schema.ts
│       │   ├── db/
│       │   │   ├── index.ts                 # Drizzle client + connection pool
│       │   │   ├── schema/
│       │   │   │   ├── users.ts
│       │   │   │   ├── campaigns.ts
│       │   │   │   ├── campaign-players.ts
│       │   │   │   ├── characters.ts
│       │   │   │   ├── character-ability-scores.ts
│       │   │   │   ├── character-classes.ts
│       │   │   │   └── index.ts             # Barrel re-export
│       │   │   └── migrations/              # Drizzle-generated SQL migrations
│       │   ├── plugins/
│       │   │   ├── auth.plugin.ts           # Registers auth decorator on Fastify
│       │   │   ├── cors.plugin.ts
│       │   │   └── swagger.plugin.ts        # Optional: Fastify Swagger for API docs
│       │   └── utils/
│       │       ├── errors.ts                # Custom AppError classes
│       │       └── crypto.ts                # bcrypt + JWT helpers
│       ├── drizzle.config.ts
│       ├── tsconfig.json
│       └── package.json
│
├── packages/
│   └── shared/                              # @nomenomen/shared
│       ├── src/
│       │   ├── types/
│       │   │   ├── user.ts
│       │   │   ├── campaign.ts
│       │   │   ├── character.ts
│       │   │   └── index.ts
│       │   ├── schemas/
│       │   │   ├── auth.schema.ts           # Zod: RegisterInput, LoginInput, etc.
│       │   │   ├── campaign.schema.ts       # Zod: CreateCampaign, JoinCampaign, etc.
│       │   │   ├── character.schema.ts      # Zod: CreateCharacter, UpdateCharacter, AbilityScores
│       │   │   └── index.ts
│       │   ├── constants/
│       │   │   ├── ability-scores.ts        # STR/DEX/CON/INT/WIS/CHA names + abbreviations
│       │   │   └── index.ts
│       │   ├── rules/                       # (stub) — M1 only needs ability modifier calc
│       │   │   ├── abilities.ts             # abilityModifier(score): floor((score - 10) / 2)
│       │   │   └── index.ts
│       │   └── index.ts                     # Package entry
│       ├── package.json
│       └── tsconfig.json
│
├── docker/
│   ├── Dockerfile.client                    # Multi-stage: pnpm install → vite build → nginx serve
│   ├── Dockerfile.server                    # Multi-stage: pnpm install → tsc build → node start
│   └── nginx.conf                           # Reverse proxy: /api → server:3001, / → client static
│
├── docker-compose.yml                       # Full stack
├── docker-compose.dev.yml                   # Dev: only postgres + redis + minio; apps run natively
├── turbo.json                               # Turborepo pipeline config
├── package.json                             # pnpm workspace root
├── pnpm-workspace.yaml                      # Workspace globs
├── .env.example                             # All env vars with safe defaults
├── .gitignore
├── .eslintrc.cjs                            # or eslint.config.js (flat config)
├── .prettierrc
└── README.md
```

---

## 2. Package Boundaries & Dependencies

### 2.1 Monorepo Workspace Layout

| Package | Path | Workspace Name |
|---|---|---|
| Root | `/` | `nomenomen` (private) |
| Shared library | `packages/shared` | `@nomenomen/shared` |
| Server app | `apps/server` | `@nomenomen/server` |
| Client app | `apps/client` | `@nomenomen/client` |

### 2.2 Root `package.json`

```jsonc
{
  "private": true,
  "name": "nomenomen",
  "scripts": {
    "dev": "turbo run dev",
    "build": "turbo run build",
    "lint": "turbo run lint",
    "test": "turbo run test",
    "format": "prettier --write \"**/*.{ts,tsx,json,md}\""
  },
  "devDependencies": {
    "turbo": "^2.x",
    "prettier": "^3.x",
    "eslint": "^9.x",
    "typescript": "^5.7"
  }
}
```

### 2.3 `turbo.json`

```jsonc
{
  "$schema": "https://turbo.build/schema.json",
  "globalDependencies": [".env"],
  "tasks": {
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },
    "dev": {
      "cache": false,
      "persistent": true
    },
    "lint": {},
    "test": {}
  }
}
```

### 2.4 `pnpm-workspace.yaml`

```yaml
packages:
  - "apps/*"
  - "packages/*"
```

### 2.5 `@nomenomen/shared` Dependencies

| Dependency | Version | Purpose |
|---|---|---|
| `zod` | ^3.x | Runtime schema validation shared between client & server |
| `typescript` | ^5.7 | Build-time |

No runtime framework dependencies. This package is pure TypeScript types, Zod schemas, and small utility functions.

### 2.6 `@nomenomen/server` Dependencies

| Dependency | Version | Purpose |
|---|---|---|
| **`fastify`** | ^5.x | HTTP framework |
| **`@fastify/cors`** | ^10.x | CORS plugin |
| **`@fastify/jwt`** | ^9.x | JWT plugin for Fastify (wraps `fast-jwt`) |
| **`@fastify/cookie`** | ^11.x | Cookie handling for refresh tokens |
| **`@fastify/swagger`** | ^9.x | API docs (optional but recommended) |
| **`@fastify/swagger-ui`** | ^5.x | Swagger UI |
| `drizzle-orm` | ^0.40.x | Type-safe ORM |
| `drizzle-kit` | ^0.30.x | Migration generation (devDep) |
| `postgres` | ^3.x | PostgreSQL driver (`postgres.js`) — Drizzle's recommended driver |
| `zod` | ^3.x | Request/response validation |
| `bcrypt` | ^5.x | Password hashing |
| `@types/bcrypt` | ^5.x | Type defs (devDep) |
| `pino` | ^9.x | Structured logging |
| `pino-pretty` | ^13.x | Dev log formatting (devDep) |
| `ioredis` | ^5.x | Redis client for refresh token storage |
| `nanoid` | ^5.x | Invite code generation |
| `@nomenomen/shared` | `workspace:*` | Shared types and schemas |

### 2.7 `@nomenomen/client` Dependencies

| Dependency | Version | Purpose |
|---|---|---|
| **`react`** | ^19.x | UI framework |
| **`react-dom`** | ^19.x | DOM rendering |
| **`react-router`** | ^7.x | Client routing |
| `@tanstack/react-query` | ^5.x | Server state / data fetching |
| `zustand` | ^5.x | Client state management |
| `zod` | ^3.x | Client-side form validation |
| `tailwindcss` | ^4.x | Utility CSS |
| `@radix-ui/react-dialog` | ^1.x | Modal dialogs |
| `@radix-ui/react-dropdown-menu` | ^2.x | Dropdown menus |
| `@radix-ui/react-label` | ^2.x | Form labels |
| `@radix-ui/react-slot` | ^1.x | Slot pattern for composition |
| `@radix-ui/react-tabs` | ^1.x | Tab navigation |
| `@radix-ui/react-toast` | ^1.x | Toast notifications |
| `class-variance-authority` | ^0.7 | Component variant styling (CVA) |
| `clsx` | ^2.x | Class name merging |
| `tailwind-merge` | ^3.x | Tailwind class deduplication |
| `lucide-react` | ^0.400 | Icon library |
| `vite` | ^6.x | Build tool (devDep) |
| `@vitejs/plugin-react` | ^4.x | React plugin for Vite (devDep) |
| `@nomenomen/shared` | `workspace:*` | Shared types and schemas |

---

## 3. Database Entities — Milestone 1

Six tables total. All primary keys are UUIDs. All timestamps use `TIMESTAMPTZ`.

### 3.1 Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ campaigns : creates
    users ||--o{ characters : owns
    users }o--o{ campaigns : joins
    campaigns ||--o{ campaign_players : has
    users ||--o{ campaign_players : participates
    characters ||--|| character_ability_scores : has
    characters ||--o{ character_classes : has
    campaign_players }o--o| characters : assigns
```

### 3.2 Table Definitions

#### `users`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK, default `gen_random_uuid()` | |
| `email` | `VARCHAR(255)` | UNIQUE, NOT NULL | |
| `username` | `VARCHAR(50)` | NOT NULL | Display name |
| `password_hash` | `VARCHAR(255)` | NOT NULL | bcrypt |
| `avatar_url` | `TEXT` | nullable | |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

**Indexes:** unique on `email`, index on `username`.

#### `campaigns`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK | |
| `name` | `VARCHAR(255)` | NOT NULL | |
| `description` | `TEXT` | nullable | |
| `dm_user_id` | `UUID` | FK → `users.id`, NOT NULL | Campaign creator/DM |
| `invite_code` | `VARCHAR(20)` | UNIQUE, NOT NULL | Generated via `nanoid` |
| `status` | `TEXT` | NOT NULL, default `'active'` | Enum: `active`, `paused`, `completed` |
| `settings` | `JSONB` | NOT NULL, default `'{}'` | House rules, variant toggles |
| `leveling_mode` | `TEXT` | NOT NULL, default `'xp'` | Enum: `xp`, `milestone` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

**Indexes:** index on `dm_user_id`, unique on `invite_code`.

> Note: `current_session` column from the architecture doc is deferred to M6 when sessions are implemented.

#### `campaign_players`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `campaign_id` | `UUID` | FK → `campaigns.id`, ON DELETE CASCADE | |
| `user_id` | `UUID` | FK → `users.id`, ON DELETE CASCADE | |
| `character_id` | `UUID` | FK → `characters.id`, nullable | Assigned character |
| `role` | `TEXT` | NOT NULL, default `'player'` | Enum: `dm`, `player` |
| `joined_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

**PK:** composite `(campaign_id, user_id)`.  
**Indexes:** index on `user_id`.

#### `characters`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK | |
| `user_id` | `UUID` | FK → `users.id`, NOT NULL | Owner |
| `name` | `VARCHAR(255)` | NOT NULL | |
| `race` | `VARCHAR(100)` | nullable | |
| `subrace` | `VARCHAR(100)` | nullable | |
| `background` | `VARCHAR(100)` | nullable | |
| `alignment` | `VARCHAR(50)` | nullable | |
| `level` | `INT` | NOT NULL, default `1` | |
| `experience_points` | `INT` | NOT NULL, default `0` | |
| `hit_points_max` | `INT` | NOT NULL, default `0` | |
| `hit_points_current` | `INT` | NOT NULL, default `0` | |
| `hit_points_temp` | `INT` | NOT NULL, default `0` | |
| `armor_class` | `INT` | NOT NULL, default `10` | |
| `speed` | `JSONB` | NOT NULL, default `'{"walk":30}'` | |
| `initiative_bonus` | `INT` | NOT NULL, default `0` | |
| `proficiency_bonus` | `INT` | NOT NULL, default `2` | |
| `inspiration` | `BOOLEAN` | NOT NULL, default `false` | |
| `portrait_url` | `TEXT` | nullable | |
| `notes` | `TEXT` | nullable | |
| `source` | `TEXT` | NOT NULL, default `'manual'` | Enum: `manual`, `pdf_import` |
| `created_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |
| `updated_at` | `TIMESTAMPTZ` | NOT NULL, default `now()` | |

**Indexes:** index on `user_id`.

> Columns `hit_dice_total`, `hit_dice_used`, `death_saves`, `raw_pdf_data` from the architecture doc are deferred — they are not needed for basic character CRUD.

#### `character_ability_scores`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `character_id` | `UUID` | PK, FK → `characters.id`, ON DELETE CASCADE | One-to-one |
| `strength` | `INT` | NOT NULL, default `10` | |
| `dexterity` | `INT` | NOT NULL, default `10` | |
| `constitution` | `INT` | NOT NULL, default `10` | |
| `intelligence` | `INT` | NOT NULL, default `10` | |
| `wisdom` | `INT` | NOT NULL, default `10` | |
| `charisma` | `INT` | NOT NULL, default `10` | |
| `strength_save_proficient` | `BOOLEAN` | NOT NULL, default `false` | |
| `dexterity_save_proficient` | `BOOLEAN` | NOT NULL, default `false` | |
| `constitution_save_proficient` | `BOOLEAN` | NOT NULL, default `false` | |
| `intelligence_save_proficient` | `BOOLEAN` | NOT NULL, default `false` | |
| `wisdom_save_proficient` | `BOOLEAN` | NOT NULL, default `false` | |
| `charisma_save_proficient` | `BOOLEAN` | NOT NULL, default `false` | |

#### `character_classes`
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | PK | |
| `character_id` | `UUID` | FK → `characters.id`, ON DELETE CASCADE | |
| `class_name` | `VARCHAR(100)` | NOT NULL | Free-text in M1; linked to SRD in M2 |
| `subclass_name` | `VARCHAR(100)` | nullable | |
| `level` | `INT` | NOT NULL, default `1` | |
| `is_primary` | `BOOLEAN` | NOT NULL, default `true` | |

**Indexes:** index on `character_id`.

---

## 4. API Surface — Milestone 1

All endpoints are prefixed with `/api/v1/`. All protected endpoints require `Authorization: Bearer <accessToken>`.

### 4.1 Authentication

| Method | Path | Auth | Request Body | Response | Notes |
|---|---|---|---|---|---|
| `POST` | `/auth/register` | Public | `{ email, username, password }` | `{ user, accessToken, refreshToken }` | Creates user + auto-login |
| `POST` | `/auth/login` | Public | `{ email, password }` | `{ user, accessToken, refreshToken }` | |
| `POST` | `/auth/refresh` | Public | `{ refreshToken }` | `{ accessToken }` | Rotates refresh token |
| `POST` | `/auth/logout` | Auth | — | `204` | Invalidates refresh token in Redis |
| `GET` | `/auth/me` | Auth | — | `{ user }` | Current user profile |

**JWT Configuration:**
- Access token: 15-minute expiry, signed with `JWT_SECRET`
- Refresh token: 7-day expiry, stored in Redis with key `refresh:<userId>:<tokenId>`
- Token payload: `{ sub: userId, email, username }`

### 4.2 Campaigns

| Method | Path | Auth | Request Body | Response | Notes |
|---|---|---|---|---|---|
| `GET` | `/campaigns` | Auth | — | `{ campaigns[] }` | Campaigns where user is DM or player |
| `POST` | `/campaigns` | Auth | `{ name, description? }` | `{ campaign }` | Creator becomes DM |
| `GET` | `/campaigns/:id` | Auth | — | `{ campaign, players[] }` | Must be member |
| `PATCH` | `/campaigns/:id` | Auth | `{ name?, description?, status? }` | `{ campaign }` | DM only |
| `DELETE` | `/campaigns/:id` | Auth | — | `204` | DM only; cascades |
| `POST` | `/campaigns/:id/join` | Auth | `{ inviteCode }` | `{ campaignPlayer }` | Validates invite code matches campaign |
| `GET` | `/campaigns/:id/players` | Auth | — | `{ players[] }` | Must be member |
| `DELETE` | `/campaigns/:id/players/:userId` | Auth | — | `204` | DM only; cannot remove self |

### 4.3 Characters

| Method | Path | Auth | Request Body | Response | Notes |
|---|---|---|---|---|---|
| `GET` | `/characters` | Auth | — | `{ characters[] }` | Current users characters |
| `POST` | `/characters` | Auth | `{ name, race?, class?, abilityScores?, ... }` | `{ character }` | Creates character + ability scores + class row |
| `GET` | `/characters/:id` | Auth | — | `{ character, abilityScores, classes[] }` | Owner only |
| `PATCH` | `/characters/:id` | Auth | Partial character fields | `{ character }` | Owner only |
| `DELETE` | `/characters/:id` | Auth | — | `204` | Owner only; cascades |

### 4.4 Error Response Format

All errors follow a consistent envelope:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": "Validation failed",
  "details": [
    { "field": "email", "message": "Invalid email format" }
  ]
}
```

---

## 5. Setup Sequencing Constraints

The following is the **critical-path ordering** for M1 implementation. Steps within the same phase can be parallelized; steps across phases have hard dependencies.

```mermaid
flowchart TD
    A[Phase 0: Monorepo Scaffold] --> B[Phase 1: Shared Package]
    A --> C[Phase 2: Docker Infrastructure]
    B --> D[Phase 3: Database Schema + Migrations]
    C --> D
    D --> E[Phase 4: Server - Auth Module]
    E --> F[Phase 5: Server - Campaigns Module]
    E --> G[Phase 5: Server - Characters Module]
    F --> H[Phase 6: Client - Auth UI + API Layer]
    G --> H
    H --> I[Phase 7: Client - Dashboard + Campaign UI]
    H --> J[Phase 7: Client - Character Sheet + Create Wizard]
    I --> K[Phase 8: Docker Full-Stack + Integration Test]
    J --> K
```

### Phase 0 — Monorepo Scaffold
1. Initialize pnpm workspace (`pnpm init` + `pnpm-workspace.yaml`)
2. Create `turbo.json` with build/dev/lint/test pipelines
3. Create root `package.json` with workspace scripts
4. Create root config files: `.gitignore`, `.prettierrc`, `.eslintrc.cjs`, `tsconfig.base.json`
5. Create directory structure: `apps/client/`, `apps/server/`, `packages/shared/`, `docker/`
6. Create `.env.example` with all required environment variables

### Phase 1 — Shared Package (`@nomenomen/shared`)
1. Initialize `packages/shared/package.json` with name `@nomenomen/shared`
2. Create `tsconfig.json` extending root base
3. Implement shared types: `User`, `Campaign`, `CampaignPlayer`, `Character`, `CharacterAbilityScores`, `CharacterClass`
4. Implement Zod schemas: `registerSchema`, `loginSchema`, `createCampaignSchema`, `joinCampaignSchema`, `createCharacterSchema`, `updateCharacterSchema`, `abilityScoresSchema`
5. Implement `constants/ability-scores.ts`
6. Implement `rules/abilities.ts` — `abilityModifier()` function

### Phase 2 — Docker Infrastructure
1. Create `docker-compose.dev.yml` with PostgreSQL 16, Redis 7, and MinIO services
2. Create `docker-compose.yml` with full stack including server + client containers
3. Create `docker/Dockerfile.server` (multi-stage build)
4. Create `docker/Dockerfile.client` (multi-stage build with nginx)
5. Create `docker/nginx.conf` (reverse proxy config)
6. Verify `docker compose -f docker-compose.dev.yml up -d` starts cleanly

### Phase 3 — Database Schema + Migrations
1. Initialize `apps/server/package.json` with Drizzle + Fastify dependencies
2. Create `apps/server/drizzle.config.ts`
3. Create `apps/server/src/config/env.ts` — Zod-validated env loading
4. Create `apps/server/src/db/index.ts` — Drizzle client with `postgres.js` driver
5. Define Drizzle schema files for all 6 tables (see Section 3)
6. Generate and apply initial migration: `pnpm --filter server db:generate && pnpm --filter server db:migrate`

### Phase 4 — Server: Auth Module
1. Create `apps/server/src/app.ts` — Fastify instance with CORS, error handler, logger
2. Create `apps/server/src/server.ts` — entry point
3. Implement `plugins/auth.plugin.ts` — JWT verification decorator
4. Implement `modules/auth/auth.schema.ts` — request/response Zod schemas
5. Implement `modules/auth/auth.service.ts` — register, login, refresh, logout, getMe
6. Implement `modules/auth/auth.middleware.ts` — `authenticate` preHandler
7. Implement `modules/auth/auth.routes.ts` — route registration
8. Add Redis client setup for refresh token storage
9. Write integration tests for all auth endpoints

### Phase 5 — Server: Campaigns & Characters Modules (parallelizable)
**Campaigns:**
1. Implement `modules/campaigns/campaigns.schema.ts`
2. Implement `modules/campaigns/campaigns.service.ts` — CRUD, join, players
3. Implement `modules/campaigns/campaigns.routes.ts` — register routes with auth middleware
4. Write integration tests

**Characters:**
1. Implement `modules/characters/characters.schema.ts`
2. Implement `modules/characters/characters.service.ts` — CRUD with ability scores and classes
3. Implement `modules/characters/characters.routes.ts`
4. Write integration tests

### Phase 6 — Client: Auth UI + API Layer
1. Initialize `apps/client/package.json` with React 19 + Vite + Tailwind 4 + Radix
2. Configure Vite: proxy `/api` to server in dev mode
3. Set up Tailwind CSS 4, base theme, and dark mode support
4. Build base UI components: `Button`, `Input`, `Card`, `Dialog`, `Label`, `Toast`
5. Create `services/api.ts` — fetch wrapper with automatic token refresh
6. Create `stores/authStore.ts` — Zustand store for JWT + user
7. Create `hooks/useAuth.ts` — wraps TanStack Query for auth operations
8. Create `LoginPage`, `RegisterPage`, `ProtectedRoute`
9. Set up React Router with public/protected route split
10. Set up `QueryClientProvider` and `AuthProvider`

### Phase 7 — Client: Dashboard, Campaigns, Characters (parallelizable)
**Dashboard + Campaigns:**
1. Create `DashboardPage` — lists user campaigns + characters
2. Create `CampaignList`, `CampaignCard` components
3. Create `CreateCampaignDialog`, `JoinCampaignDialog`
4. Create `CampaignPage` — shows campaign detail + player list
5. Create `hooks/useCampaigns.ts` with TanStack Query

**Characters:**
1. Create `CharacterList`, `CharacterCard` components
2. Create `CharacterCreateWizard` — multi-step: name/race → class → ability scores → review
3. Create `CharacterSheet` — view/edit toggle
4. Create `CharacterPage` — wraps `CharacterSheet`
5. Create `hooks/useCharacters.ts` with TanStack Query

### Phase 8 — Docker Full-Stack Verification
1. Build and run `docker compose up --build`
2. Verify all services start and connect
3. Run full integration test suite against Docker stack
4. Verify client can register, login, create campaigns, join, create characters

---

## 6. Environment Variables

All env vars for M1 (documented in `.env.example`):

```env
# Server
PORT=3001
NODE_ENV=development
LOG_LEVEL=debug

# Database
DATABASE_URL=postgres://nomenomen:nomenomen_dev@localhost:5432/nomenomen

# Redis
REDIS_URL=redis://localhost:6379

# JWT
JWT_SECRET=dev-secret-change-in-production
JWT_ACCESS_EXPIRY=15m
JWT_REFRESH_EXPIRY=7d

# MinIO (file storage — not used in M1 but present for Docker stack)
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin

# Client
VITE_API_URL=http://localhost:3001/api/v1
```

---

## 7. Key Design Decisions for M1

1. **Drizzle enums as TEXT columns** — Use `text` type with TypeScript union constraints rather than PostgreSQL `ENUM` to simplify migrations. Validate at the Zod schema layer.

2. **Character creation creates 3 records atomically** — `characters` + `character_ability_scores` + `character_classes` within a single DB transaction.

3. **No session management in M1** — The `sessions` table and `current_session` campaign column are deferred to M6.

4. **No file uploads in M1** — MinIO runs in the Docker stack for forward-compatibility but no endpoints use it.

5. **Invite code = nanoid(10)** — Short, URL-safe, unique. Stored on the campaign, validated during join.

6. **Auth middleware pattern** — Fastify `preHandler` hook that decodes JWT and attaches `request.user = { id, email, username }`. All protected routes use this.

7. **Authorization model for M1** — Two levels only:
   - **Campaign DM** — can edit/delete campaign, manage players
   - **Campaign Member** — can view campaign, view other players
   - **Character Owner** — only the creating user can view/edit/delete their characters

8. **Refresh tokens in Redis** — Key pattern: `refresh:<userId>:<tokenId>`, value: `{ tokenId, userAgent, createdAt }`. On logout, delete. On refresh, rotate (delete old, create new).

---

## 8. Testing Strategy for M1

| Layer | Tool | Scope |
|---|---|---|
| Shared package unit tests | Vitest | `abilityModifier()`, Zod schema validation |
| Server integration tests | Vitest + Supertest (via `light-my-request`) | All 17 API endpoints against test DB |
| Client component tests | Vitest + React Testing Library | Login form, character create wizard |
| E2E smoke test | Playwright | Register → Login → Create Campaign → Create Character |

Server integration tests should use a separate `nomenomen_test` database, wiped between test suites via `TRUNCATE`.
