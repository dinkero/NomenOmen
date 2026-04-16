# NomenOmen — Agent Instructions

D&D 5e (2024) VTT Platform. Monorepo: `apps/client` · `apps/server` · `packages/shared`

---

## 1. Context Loading (start of session)

**Skip if user's message already contains sufficient context for the task.**

Otherwise, run in parallel:

```
memory_read_graph                              # project topology (always)
qdrant_qdrant-find "<task keywords>"           # semantic details (targeted)
obsidian_obsidian_get_file_contents "<note>"   # architecture doc (if needed)
```

### Query routing

| Task area          | Qdrant keywords            | Obsidian note                      |
| ------------------ | -------------------------- | ---------------------------------- |
| HUD / session UI   | `session HUD gameplay`     | `NomenOmen/Client Architecture.md` |
| Map / tokens       | `map PixiJS tokens layers` | `NomenOmen/Map System.md`          |
| Database           | `schema tables drizzle`    | `NomenOmen/Database Schema.md`     |
| Realtime / sockets | `realtime socket dice`     | `NomenOmen/Realtime System.md`     |
| Server routes      | `server modules routes`    | `NomenOmen/Server Architecture.md` |
| Types / schemas    | `shared types zod`         | `NomenOmen/Shared Package.md`      |
| Planning           | `plans roadmap`            | `NomenOmen/Project Plans Index.md` |
| General overview   | `project overview`         | `NomenOmen/Project Overview.md`    |

**Do not load all notes.** Load only what the task requires.

---

## 2. Context Storing (after significant work)

Update MCP stores when you: create/rename/delete files, change architecture, add CSS systems, modify DB schema, or complete a feature.

### What to store

| Store            | What                                             | Format                                                 |
| ---------------- | ------------------------------------------------ | ------------------------------------------------------ |
| **Memory graph** | Architecture changes, new patterns               | One-line observation via `memory_add_observations`     |
| **Qdrant**       | Component details, CSS classes, file-level notes | Paragraph via `qdrant_qdrant-store`                    |
| **Obsidian**     | Structured docs, changelog entries               | Append markdown via `obsidian_obsidian_append_content` |

### What NOT to store

- Code details readable from source
- Generic framework knowledge
- Temporary debug info
- Anything trivially re-explained

### Changelog

Always append to `NomenOmen/Project Plans Index.md` changelog table after completing UI/feature work.

---

## 3. Reference

### Paths

```
apps/server/src/modules/{auth,campaigns,characters,maps,realtime,srd}/
apps/server/src/db/schema/
apps/client/src/{pages,components,stores,hooks,services}/
apps/client/src/index.css
packages/shared/src/{types,schemas,constants,rules}/
plans/
```

### Commands

```bash
pnpm dev                                    # all
pnpm --filter @nomenomen/client dev         # client :3000
pnpm --filter @nomenomen/server dev         # server :3001
pnpm --filter @nomenomen/server db:migrate  # migrations
pnpm --filter @nomenomen/server db:studio   # Drizzle UI
docker compose -f docker-compose.dev.yml up -d
```

### Patterns

- Server: `{module}.routes.ts` + `{module}.service.ts`
- Client: Pages → Components → Hooks → Services → Stores
- Realtime: Socket.IO + Redis, JWT socket auth
- Map: PixiJS 8, layers (Grid/Token/Fog/Light/Wall/Ping)
