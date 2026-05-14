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

---

## 4. Definition of Done

**A task is NOT complete until ALL of the following pass:**

### 4.1 Build Gate (mandatory — no exceptions)
```bash
pnpm --filter @nomenomen/shared build       # shared types first
pnpm --filter @nomenomen/server build       # server must compile
pnpm --filter @nomenomen/client build       # client must compile
```
If any build fails: **stop, fix all errors, rebuild before proceeding.**

### 4.2 Type Safety Gate
```bash
pnpm --filter @nomenomen/server typecheck   # or tsc --noEmit
pnpm --filter @nomenomen/client typecheck
```
Zero TypeScript errors allowed. No `any` casts unless justified in a comment.

### 4.3 Lint Gate
```bash
pnpm --filter @nomenomen/server lint
pnpm --filter @nomenomen/client lint
```
Zero lint errors. Warnings may be noted but must not block.

### 4.4 Schema / Migration Gate (DB changes only)
```bash
pnpm --filter @nomenomen/server db:migrate
```
Every schema change MUST have a corresponding Drizzle migration file. Never modify existing migrations — always create new ones.

### 4.5 Integration Sanity
- New server routes have Zod request validation
- New socket events are typed in `packages/shared/src/types/`
- New DB tables/columns have corresponding Drizzle schema in `apps/server/src/db/schema/`
- New client features use TanStack Query for server state (no direct fetch calls in components)
- PixiJS map changes do not break existing layer rendering

---

## 5. Autonomous Execution Rules

These rules govern long-running, unattended sessions:

### 5.1 Planning First
Before writing any code:
1. Read relevant architecture docs via MCP
2. List ALL files that will be created or modified
3. Identify all dependencies (DB → shared types → server → client order)
4. Check the roadmap (`plans/dndapka-roadmap.md`) for task context

### 5.2 Dependency Order
Always implement in this order to avoid build failures:
1. **DB schema** (`apps/server/src/db/schema/`) + migration
2. **Shared types/schemas** (`packages/shared/src/`)
3. **Server service** (`{module}.service.ts`)
4. **Server routes** (`{module}.routes.ts`) with Zod validation
5. **Client hooks/services** (`hooks/`, `services/`)
6. **Client components/pages** (`components/`, `pages/`)
7. **Realtime events** (if needed) — add to shared types first

### 5.3 Error Recovery Loop
If a build/typecheck/lint fails:
1. Read the full error output carefully
2. Fix the root cause (not symptoms)
3. Re-run the failing check
4. Only proceed once the check is green
5. Never skip a check or suppress errors with `// @ts-ignore` unless absolutely necessary and commented

### 5.4 Incremental Commits (for Agent Manager sessions)
After each logical unit (e.g. "DB schema done", "server routes done", "client component done"):
- Verify the build gate passes for that layer
- Continue to the next layer
- Do NOT write all code then try to fix everything at once

### 5.5 What NOT to Do
- Do NOT use `any` type without a `// TODO: tighten type` comment
- Do NOT hardcode IDs, secrets, or environment-specific values
- Do NOT modify existing migrations — create new ones
- Do NOT break existing Socket.IO event contracts without updating shared types
- Do NOT import directly between `apps/client` and `apps/server` — use `packages/shared`
- Do NOT commit `.env` files or secrets
- **NEVER revert, undo, reset, or discard changes without explicit user approval.** This includes but is not limited to: `git revert`, `git reset`, `git checkout -- <file>`, `git restore`, `git clean`, `git stash drop`, deleting or overwriting files to restore previous versions, or any other operation that discards work. If a revert or rollback seems necessary, explain the situation and wait for the user to approve before proceeding.

---

## 6. Task Tracking (long sessions)

For multi-hour sessions, use TodoWrite to track:
- Each planned file (pending → in_progress → completed)
- Each build gate checkpoint
- Any errors encountered and their resolution

Update task status in real-time. Mark as completed immediately after each step.
