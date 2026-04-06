# NomenOmen — D&D 5e (2024) Virtual Tabletop Platform

> A fully-featured, real-time multiplayer D&D 5e Virtual Tabletop built with
> React 19, Fastify 5, Drizzle ORM, PostgreSQL, Redis, and TypeScript.

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start (Local Development)](#quick-start-local-development)
- [Project Structure](#project-structure)
- [Available Scripts](#available-scripts)
- [Docker Services](#docker-services)
- [Environment Variables](#environment-variables)
- [Full-Stack Docker Deployment](#full-stack-docker-deployment)
- [Database Migrations](#database-migrations)
- [Architecture Overview](#architecture-overview)

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| **Node.js** | ≥ 20 (22 recommended) | Runtime |
| **pnpm** | 9.x | Package manager (workspace-aware) |
| **Docker** | ≥ 24 | Infrastructure containers |
| **Docker Compose** | v2 (plugin) | Service orchestration |

> **Tip:** If you have `corepack` enabled (`corepack enable`), pnpm will be
> activated automatically from the `packageManager` field in [`package.json`](package.json).

---

## Quick Start (Local Development)

```bash
# 1. Clone the repository
git clone <repo-url>
cd nomenomen

# 2. Install dependencies
pnpm install

# 3. Create your local environment file
cp .env.example .env

# 4. Start infrastructure (PostgreSQL 16, Redis 7, MinIO)
docker compose -f docker-compose.dev.yml up -d

# 5. Run database migrations
pnpm --filter @nomenomen/server db:migrate

# 6. Start the development servers (client + server via Turborepo)
pnpm dev
```

After step 6 the services are available at:

| Service | URL | Notes |
|---------|-----|-------|
| **Client (Vite)** | <http://localhost:3000> | Hot-reload, proxies `/api` → server |
| **Server (Fastify)** | <http://localhost:3001> | API at `/api/v1/*`, health at `/health` |
| **PostgreSQL** | `localhost:5432` | User `nomenomen`, DB `nomenomen` |
| **Redis** | `localhost:6379` | No auth |
| **MinIO Console** | <http://localhost:9001> | Login: `minioadmin` / `minioadmin` |
| **MinIO S3 API** | <http://localhost:9000> | Not consumed in M1 |

---

## Project Structure

```
nomenomen/
├── apps/
│   ├── client/          # React 19 SPA (Vite, Tailwind 4, Radix UI)
│   └── server/          # Fastify 5 API (Drizzle ORM, bcrypt, ioredis)
├── packages/
│   └── shared/          # @nomenomen/shared — types, Zod schemas, constants, rules
├── docker/
│   ├── Dockerfile.client   # Multi-stage: pnpm → vite build → nginx
│   ├── Dockerfile.server   # Multi-stage: pnpm → tsc build → node
│   └── nginx.conf          # SPA serving + /api reverse proxy
├── docker-compose.yml      # Full-stack (server + client + postgres + redis + minio)
├── docker-compose.dev.yml  # Infra only (postgres + redis + minio)
├── turbo.json              # Turborepo pipeline config
├── pnpm-workspace.yaml     # Workspace globs: apps/*, packages/*
├── tsconfig.base.json      # Shared TypeScript compiler options
├── .env.example            # All environment variables with defaults
└── README.md
```

### Workspace Packages

| Package | Path | Name |
|---------|------|------|
| Root | `/` | `nomenomen` (private) |
| Shared library | `packages/shared` | `@nomenomen/shared` |
| Backend | `apps/server` | `@nomenomen/server` |
| Frontend | `apps/client` | `@nomenomen/client` |

---

## Available Scripts

All root-level scripts are powered by [Turborepo](https://turbo.build/):

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start all apps in development mode (hot-reload) |
| `pnpm build` | Build all packages and apps for production |
| `pnpm lint` | Lint all packages |
| `pnpm test` | Run all test suites |
| `pnpm format` | Format all files with Prettier |
| `pnpm format:check` | Check formatting without writing |

### Server-specific scripts

```bash
pnpm --filter @nomenomen/server dev          # Watch-mode server (tsx)
pnpm --filter @nomenomen/server build        # Compile TypeScript → dist/
pnpm --filter @nomenomen/server start        # Run compiled server
pnpm --filter @nomenomen/server db:generate  # Generate Drizzle migration
pnpm --filter @nomenomen/server db:migrate   # Apply migrations
pnpm --filter @nomenomen/server db:push      # Push schema directly (dev shortcut)
pnpm --filter @nomenomen/server db:studio    # Open Drizzle Studio GUI
```

### Client-specific scripts

```bash
pnpm --filter @nomenomen/client dev      # Vite dev server (port 3000)
pnpm --filter @nomenomen/client build    # Production build → dist/
pnpm --filter @nomenomen/client preview  # Preview production build locally
```

---

## Docker Services

### Development Stack (`docker-compose.dev.yml`)

For local development — runs **only infrastructure** services. Applications are
started natively with `pnpm dev`.

```bash
docker compose -f docker-compose.dev.yml up -d     # Start
docker compose -f docker-compose.dev.yml down       # Stop
docker compose -f docker-compose.dev.yml down -v    # Stop + delete volumes
```

| Service | Image | Container Name | Host Port(s) | Healthcheck |
|---------|-------|----------------|---------------|-------------|
| PostgreSQL 16 | `postgres:16-alpine` | `nomenomen-postgres` | `5432` | `pg_isready` |
| Redis 7 | `redis:7-alpine` | `nomenomen-redis` | `6379` | `redis-cli ping` |
| MinIO | `minio/minio:latest` | `nomenomen-minio` | `9000` (S3), `9001` (Console) | `mc ready local` |

### Full Stack (`docker-compose.yml`)

Builds and runs the **entire application** in containers — ideal for
integration testing or staging previews.

```bash
docker compose up --build              # Build + start all services
docker compose down                    # Stop
docker compose down -v                 # Stop + delete volumes
```

| Service | Image / Build | Container Name | Host Port | Healthcheck |
|---------|---------------|----------------|-----------|-------------|
| PostgreSQL 16 | `postgres:16-alpine` | `nomenomen-postgres` | `5432` | `pg_isready` |
| Redis 7 | `redis:7-alpine` | `nomenomen-redis` | `6379` | `redis-cli ping` |
| MinIO | `minio/minio:latest` | `nomenomen-minio` | `9000`, `9001` | `mc ready local` |
| Server (Fastify) | `docker/Dockerfile.server` | `nomenomen-server` | `3001` | `wget /health` |
| Client (Nginx) | `docker/Dockerfile.client` | `nomenomen-client` | `3000` → `80` | `wget /` |

The client container uses nginx to serve the Vite-built SPA **and** reverse-proxy
`/api/*` and `/health` to the server container on port 3001.

---

## Environment Variables

All variables are documented in [`.env.example`](.env.example). Copy it before starting:

```bash
cp .env.example .env
```

| Variable | Default | Used By | Description |
|----------|---------|---------|-------------|
| `PORT` | `3001` | Server | Fastify listen port |
| `NODE_ENV` | `development` | Server | `development` / `production` / `test` |
| `LOG_LEVEL` | `debug` | Server | Pino log level |
| `POSTGRES_USER` | `nomenomen` | Docker, Server | PostgreSQL user |
| `POSTGRES_PASSWORD` | `nomenomen_dev` | Docker, Server | PostgreSQL password |
| `POSTGRES_DB` | `nomenomen` | Docker, Server | PostgreSQL database name |
| `POSTGRES_PORT` | `5432` | Docker | Host-mapped PostgreSQL port |
| `DATABASE_URL` | `postgres://nomenomen:nomenomen_dev@localhost:5432/nomenomen` | Server | Full connection string (assembled in Docker compose) |
| `REDIS_URL` | `redis://localhost:6379` | Server | Redis connection string |
| `REDIS_PORT` | `6379` | Docker | Host-mapped Redis port |
| `JWT_SECRET` | `dev-secret-change-in-production` | Server | JWT signing key (≥ 16 chars) |
| `JWT_ACCESS_EXPIRY` | `15m` | Server | Access token lifetime |
| `JWT_REFRESH_EXPIRY` | `7d` | Server | Refresh token lifetime |
| `CORS_ORIGIN` | `http://localhost:3000` | Server | Allowed CORS origin |
| `MINIO_ENDPOINT` | `localhost` | Server (future) | MinIO host |
| `MINIO_PORT` | `9000` | Docker | MinIO S3 API port |
| `MINIO_CONSOLE_PORT` | `9001` | Docker | MinIO web console port |
| `MINIO_ACCESS_KEY` | `minioadmin` | Docker | MinIO root access key |
| `MINIO_SECRET_KEY` | `minioadmin` | Docker | MinIO root secret key |
| `VITE_API_URL` | `http://localhost:3001/api/v1` | Client | API base URL for SPA |
| `CLIENT_PORT` | `3000` | Docker | Host-mapped nginx port |

> **Note:** In the full-stack `docker-compose.yml`, `DATABASE_URL` and
> `REDIS_URL` are assembled from the individual variables and pointed at
> Docker service hostnames (`postgres`, `redis`) instead of `localhost`.

---

## Full-Stack Docker Deployment

```bash
# 1. Create .env (or use defaults)
cp .env.example .env

# 2. Build images and start all containers
docker compose up --build -d

# 3. Run database migrations inside the server container
docker compose exec server node_modules/.bin/drizzle-kit migrate \
  --config apps/server/drizzle.config.ts

# 4. Open the app
open http://localhost:3000
```

To tear down:

```bash
docker compose down        # Keep data volumes
docker compose down -v     # Remove data volumes too
```

---

## Database Migrations

Migrations are managed by [Drizzle Kit](https://orm.drizzle.team/kit-docs/overview)
and stored in [`apps/server/src/db/migrations/`](apps/server/src/db/migrations/).

```bash
# Generate a new migration from schema changes
pnpm --filter @nomenomen/server db:generate

# Apply pending migrations
pnpm --filter @nomenomen/server db:migrate

# Push schema directly (dev shortcut, skips migration files)
pnpm --filter @nomenomen/server db:push

# Browse data in Drizzle Studio
pnpm --filter @nomenomen/server db:studio
```

---

## Architecture Overview

```
┌──────────────────────────┐
│   Browser (React SPA)    │
│   localhost:3000          │
└────────┬─────────────────┘
         │ /api/*
         ▼
┌──────────────────────────┐
│   Fastify Server         │
│   localhost:3001          │
│   REST API + JWT Auth    │
└────┬───────────┬─────────┘
     │           │
     ▼           ▼
┌─────────┐ ┌─────────┐
│PostgreSQL│ │  Redis  │
│  :5432   │ │  :6379  │
└─────────┘ └─────────┘
```

- **Modular Monolith** — Single deployable Node.js server with cleanly separated
  modules (`auth`, `campaigns`, `characters`).
- **Server-Authoritative** — All state changes validated on the server.
- **Shared Package** — `@nomenomen/shared` provides TypeScript types, Zod schemas,
  D&D 5e constants, and rule utilities shared between client and server.

For the full architecture document see [`plans/architecture.md`](plans/architecture.md).
For the implementation roadmap see [`plans/implementation-roadmap.md`](plans/implementation-roadmap.md).

---

## License

Private — not yet open-sourced.
