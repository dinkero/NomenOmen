# NomenOmen

NomenOmen is a browser-based virtual tabletop for Dungeons & Dragons 5e. The Dungeon Master prepares maps and encounters, and players join the same live session with their own characters. The project targets the 2024 rules; content compatibility is still in progress.

[Gameplay](#gameplay) · [Quick start](#quick-start) · [Development](#development) · [Docker](#docker)

## Gameplay

### Dungeon Master view

Run an encounter on the battle map, manage turn order and hit points, and narrate the scene in the shared chat.

![Dungeon Master view of The Lantern Crypt with party and enemy tokens, the initiative tracker, and chat with dice controls](docs/screenshots/dm-session.webp)

### Player view

Follow the same encounter while keeping your character's stats, spells, skills, and inventory within reach.

![Player view of The Lantern Crypt with the same initiative tracker and Elara Stormweaver's expanded character panel](docs/screenshots/player-session.webp)

Both screenshots were captured in the running app during a local demo session.

## What you can do

- **Prepare the table:** upload battle maps, configure the grid, place tokens, and set up fog of war, walls, and lighting.
- **Run a live session:** synchronize the map across browsers, track initiative, and share chat messages and dice rolls.
- **Manage characters:** track hit points, features, spell slots, and equipment from a character sheet or the in-session panel.
- **Build a campaign:** invite players, prepare encounters, and manage a campaign-specific content library.

## Quick start

You need Node.js 20 or later (22 recommended), pnpm 9.15.4, and Docker with Compose v2. Run the following from a clean checkout. If you already have a `.env`, keep it instead of copying over it.

```bash
git clone https://github.com/dinkero/NomenOmen.git
cd NomenOmen
pnpm install --frozen-lockfile
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d --wait
pnpm --filter @nomenomen/shared build
```

For a **new, empty development database**, initialize it from the current schema. The migration journal does not yet cover every schema change, so `db:migrate` alone is not sufficient for a fresh setup. Review and confirm the proposed SQL when prompted; do not use this direct schema push on a database you need to preserve.

```bash
pnpm --filter @nomenomen/server exec tsx node_modules/drizzle-kit/bin.cjs push
pnpm --filter @nomenomen/server db:seed-users
pnpm --filter @nomenomen/server db:seed
pnpm --filter @nomenomen/server db:seed-test
pnpm dev
```

Open <http://localhost:3000> and sign in with a [local demo account](apps/server/src/db/seed/seed-users.ts). Use **Thorin** to open _Legends of the Forgotten Realms_ as the DM. In **Maps**, create a map, upload a [sample map](maps/Shadow_Map_1600x.webp), and set it as active. Open the session and click **Start** in the top bar. Use a separate browser profile to sign in as **Arwen** and join as a player. Do not seed these demo accounts on a shared or production deployment.

## Development

| Workspace                            | Role                                                                                                                     |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| [`apps/client`](apps/client)         | React 19, Vite, and PixiJS tabletop. Vite proxies API requests, uploads, and Socket.IO to the local server.              |
| [`apps/server`](apps/server)         | Fastify 5 REST API and Socket.IO server. Drizzle uses PostgreSQL for persistent data; Redis supports real-time sessions. |
| [`packages/shared`](packages/shared) | Shared TypeScript types, Zod schemas, and D&D rules utilities.                                                           |

| Command                                      | Purpose                                                               |
| -------------------------------------------- | --------------------------------------------------------------------- |
| `pnpm dev`                                   | Run the client on port 3000 and the API on port 3001.                 |
| `pnpm build`                                 | Build all workspaces with Turborepo.                                  |
| `pnpm format:check`                          | Check repository formatting with Prettier.                            |
| `pnpm --filter @nomenomen/server db:studio`  | Browse the development database.                                      |
| `pnpm --filter @nomenomen/server db:migrate` | Apply journaled [Drizzle migrations](apps/server/src/db/migrations/). |

See [`.env.example`](.env.example) for local connection settings. The API health endpoint is <http://localhost:3001/health>. For more detail, see the [architecture notes](plans/architecture.md) and the [roadmap](plans/dndapka-roadmap.md).

## Docker

Use [`docker-compose.dev.yml`](docker-compose.dev.yml) for local development: it starts PostgreSQL, Redis, and MinIO while the client and server run through `pnpm dev`. Stop the infrastructure with `docker compose -f docker-compose.dev.yml down` to keep your data volumes.

[`docker-compose.yml`](docker-compose.yml) also builds and runs the client and API in containers. The current [Nginx config](docker/nginx.conf) proxies REST and health requests, but not `/socket.io/` or `/uploads/`. Use the local development setup for gameplay unless the deployment proxy also handles those routes. Container startup does not provision the database schema; initialize it separately and replace local default credentials before exposing the stack.

## License

Private project; not currently open source.
