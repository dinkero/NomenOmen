# NomenOmen - Agent Instructions

## Project Overview

NomenOmen is a D&D 5e (2024) Virtual Tabletop Platform. Monorepo with pnpm workspaces + Turborepo.

- **Client**: `apps/client` - React 19 SPA (Vite 6, Tailwind CSS 4, PixiJS 8, Radix UI, Zustand 5, TanStack React Query, Socket.IO, @3d-dice/dice-box)
- **Server**: `apps/server` - Fastify 5 API (Drizzle ORM, PostgreSQL 16, Redis 7, Socket.IO, JWT auth)
- **Shared**: `packages/shared` - TypeScript types, Zod schemas, D&D 5e constants & rules

## MCP Server Bootstrap Protocol

**At the start of EVERY conversation**, before doing any work, you MUST:

1. **Query the memory graph** (`memory_read_graph` or `memory_search_nodes`) to load structured project entities, architecture details, and relationships.
2. **Query qdrant** (`qdrant_qdrant-find` with relevant search terms) to retrieve detailed context about the specific area you're working on.
3. **Query obsidian** (`obsidian_obsidian_simple_search` or `obsidian_obsidian_list_files_in_vault`) if the vault is available, for any project notes.

This eliminates the need for the user to re-explain the project. The memory graph has entities for: NomenOmen, @nomenomen/server, @nomenomen/client, @nomenomen/shared, DatabaseSchema, RealtimeSystem, MapSystem, Dice3DSystem, ProjectPlans, KiloConfig, and AdamDorosz (user).

Qdrant has semantic memories covering: project overview, server architecture, client architecture, database schema, shared package, map system, realtime system, session UI, project plans, and user preferences.

Obsidian vault has 8 notes in `NomenOmen/` folder:

- Project Overview, Server Architecture, Client Architecture, Database Schema, Shared Package, Realtime System, Map System, Project Plans Index

## MCP Server Usage During Work

- **memory graph**: Use `memory_search_nodes` to find specific entities/architecture details. Update with `memory_add_observations` when you discover new project details or make significant changes.
- **qdrant**: Use `qdrant_qdrant-find` for semantic search when you need context about a specific feature, file, or concept. Store new discoveries with `qdrant_qdrant-store`.
- **obsidian**: Use `obsidian_obsidian_get_file_contents` with paths like `NomenOmen/Server Architecture.md` to read specific notes. Check `obsidian_obsidian_list_files_in_dir` with `NomenOmen` to see available notes.

## Key Paths

| Area              | Path                                                                              |
| ----------------- | --------------------------------------------------------------------------------- |
| Server modules    | `apps/server/src/modules/{auth,campaigns,characters,maps,realtime,srd}/`          |
| DB schema         | `apps/server/src/db/schema/` (31 tables)                                          |
| Client pages      | `apps/client/src/pages/`                                                          |
| Client components | `apps/client/src/components/{auth,campaign,character,dice3d,layout,map,session}/` |
| Client stores     | `apps/client/src/stores/` (authStore, chatWidgetStore, dice3dStore, sessionStore) |
| Client hooks      | `apps/client/src/hooks/`                                                          |
| Client services   | `apps/client/src/services/`                                                       |
| Shared types      | `packages/shared/src/types/`                                                      |
| Shared schemas    | `packages/shared/src/schemas/`                                                    |
| Shared constants  | `packages/shared/src/constants/`                                                  |
| Shared rules      | `packages/shared/src/rules/`                                                      |
| Plan documents    | `plans/` (24 feature plans and architecture docs)                                 |

## Dev Commands

```bash
pnpm dev                                    # Start all (client + server)
pnpm --filter @nomenomen/server dev         # Server only
pnpm --filter @nomenomen/client dev         # Client only
pnpm --filter @nomenomen/server db:migrate  # Run migrations
pnpm --filter @nomenomen/server db:generate # Generate migration
pnpm --filter @nomenomen/server db:studio   # Drizzle Studio
pnpm --filter @nomenomen/server db:seed     # Seed database
docker compose -f docker-compose.dev.yml up -d  # Start infra
```

## Architecture Pattern

- Server: Modular monolith with `routes + service` pattern per module
- Client: Pages -> Components -> Hooks -> Services -> Stores
- Shared: Types + Zod schemas + Constants + Rule utilities
- Real-time: Socket.IO with Redis adapter, JWT socket auth
- Map rendering: PixiJS 8 WebGL with layer system (Grid, Token, Fog, Light, Wall, Ping)
