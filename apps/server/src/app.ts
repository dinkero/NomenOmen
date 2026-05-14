// ---------------------------------------------------------------------------
// Fastify application factory — Milestones 1–2
// ---------------------------------------------------------------------------

import Fastify from 'fastify';
import type { FastifyInstance, FastifyError } from 'fastify';
import { ZodError } from 'zod';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { mkdirSync, existsSync, readFileSync } from 'fs';

import { env } from './config/index.js';
import { AppError } from './utils/errors.js';

// Plugins
import corsPlugin from './plugins/cors.plugin.js';
import authPlugin from './plugins/auth.plugin.js';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import rateLimit from '@fastify/rate-limit';
import { getRedis } from './db/redis.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Route modules
import authRoutes from './modules/auth/auth.routes.js';
import campaignsRoutes from './modules/campaigns/campaigns.routes.js';
import charactersRoutes from './modules/characters/characters.routes.js';
import characterDepthRoutes from './modules/characters/characters-depth.routes.js';
import pdfImportRoutes from './modules/characters/pdf-import.routes.js';
import mapsRoutes from './modules/maps/maps.routes.js';
import srdRoutes from './modules/srd/srd.routes.js';
import customContentRoutes from './modules/custom-content/custom-content.routes.js';
import shopRoutes from './modules/shop/shop.routes.js';
import contentLibraryRoutes from './modules/content-library/content-library.routes.js';
import imagesRoutes from './modules/images/images.routes.js';

/**
 * Build and return the Fastify application instance.
 */
export async function buildApp(): Promise<FastifyInstance> {
  const config = env();

  const app = Fastify({
    logger: {
      level: config.LOG_LEVEL,
      transport:
        config.NODE_ENV === 'development'
          ? {
              target: 'pino-pretty',
              options: {
                translateTime: 'HH:MM:ss Z',
                ignore: 'pid,hostname',
              },
            }
          : undefined,
    },
  });

  // ── Global error handler ───────────────────────────────────────────────────

  app.setErrorHandler((error: FastifyError | AppError | ZodError, _request, reply) => {
    const log = app.log;

    // Zod validation errors
    if (error instanceof ZodError) {
      const details = error.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      }));
      return reply.status(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: 'Validation failed',
        details,
      });
    }

    // Custom application errors
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        statusCode: error.statusCode,
        error: error.name,
        message: error.message,
        details: error.details,
      });
    }

    // Fastify errors (e.g., validation, 404)
    const statusCode = (error as FastifyError).statusCode ?? 500;
    if (statusCode >= 500) {
      log.error(error);
    }

    return reply.status(statusCode).send({
      statusCode,
      error: (error as FastifyError).code ?? 'InternalServerError',
      message: error.message,
    });
  });

  // ── Disable caching for all API responses ─────────────────────────────────
  // Prevents reverse proxies (nginx, load balancers) from caching API responses.
  // Exception: image proxy routes set their own Cache-Control headers.
  app.addHook('onSend', (_request, reply, _payload, done) => {
    if (_request.url.startsWith('/api/') && !_request.url.startsWith('/api/v1/images/')) {
      reply.header('Cache-Control', 'no-store');
    }
    done();
  });

  // ── Plugins ────────────────────────────────────────────────────────────────

  // Global rate limiter — Redis-backed so limits survive restarts and scale
  // across multiple server instances. Default: 200 req / 1 min / IP (generous
  // for normal use). The login route overrides this with a much tighter limit.
  await app.register(rateLimit, {
    global: true,
    max: 200,
    timeWindow: '1 minute',
    redis: getRedis(),
    keyGenerator: (request) =>
      request.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ?? request.ip,
    errorResponseBuilder: (_request, context) => ({
      statusCode: 429,
      error: 'Too Many Requests',
      message: `Rate limit exceeded. Try again in ${Math.ceil(context.ttl / 1000)} seconds.`,
    }),
  });

  await app.register(corsPlugin);
  await app.register(authPlugin);
  // Register multipart for PDF/image file uploads (pdf-import route)
  await app.register(multipart, {
    limits: {
      fileSize: 20 * 1024 * 1024, // 20 MB limit
    },
  });

  // ── Static file serving for uploads ──────────────────────────────────────
  // decorateReply: true here so reply.sendFile() is available for SPA fallback.
  // The client dist registration below uses decorateReply: false to avoid conflict.
  const uploadDir = resolve(__dirname, '..', config.UPLOAD_DIR);
  mkdirSync(uploadDir, { recursive: true });
  await app.register(fastifyStatic, {
    root: uploadDir,
    prefix: '/uploads/',
  });

  // ── Health check ───────────────────────────────────────────────────────────

  app.get('/health', async () => ({ status: 'ok' }));

  // ── Browser/crawler automatic requests ────────────────────────────────────
  // These paths are requested automatically by browsers, iOS, and crawlers on
  // every page load. Without explicit routes they hit setNotFoundHandler and
  // return 404 — which can trigger firewall block rules.

  // favicon — return empty 204 (no content) so browsers stop asking for it
  app.get('/favicon.ico', (_request, reply) => reply.code(204).send());

  // Touch icons — iOS Safari requests these automatically
  app.get('/apple-touch-icon.png', (_request, reply) => reply.code(204).send());
  app.get('/apple-touch-icon-precomposed.png', (_request, reply) => reply.code(204).send());

  // Web manifest — requested by PWA-capable browsers
  app.get('/manifest.json', (_request, reply) => reply.code(204).send());

  // robots.txt — crawlers and some infra tools
  app.get('/robots.txt', (_request, reply) =>
    reply.code(200).type('text/plain').send('User-agent: *\nDisallow:\n'),
  );

  // sitemap — occasional crawler request
  app.get('/sitemap.xml', (_request, reply) => reply.code(204).send());

  // ── API routes ─────────────────────────────────────────────────────────────

  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(campaignsRoutes, { prefix: '/api/v1/campaigns' });
  await app.register(charactersRoutes, { prefix: '/api/v1/characters' });
  // Milestone 2: character depth endpoints (spellbook, attacks, hotbar, rests, etc.)
  await app.register(characterDepthRoutes, { prefix: '/api/v1/characters' });
  // Milestone 2: PDF import endpoints
  await app.register(pdfImportRoutes, { prefix: '/api/v1/characters' });
  await app.register(mapsRoutes, { prefix: '/api/v1' });
  // Milestone 2: SRD read-only reference endpoints
  await app.register(srdRoutes, { prefix: '/api/v1/srd' });
  // Milestone 5: Custom content import (5etools JSON)
  await app.register(customContentRoutes, { prefix: '/api/v1/custom-content' });
  // Milestone 5: Item shop system
  await app.register(shopRoutes, { prefix: '/api/v1/campaigns' });
  // Phase 2: 5etools content library
  await app.register(contentLibraryRoutes, { prefix: '/api/v1/campaigns' });
  // Image proxy/cache — serves 5etools images with local disk caching
  await app.register(imagesRoutes, { prefix: '/api/v1/images' });

  // ── Serve React frontend (production build) ────────────────────────────────
  // In production, serve the compiled client from apps/client/dist/.
  // All non-API routes fall back to index.html for client-side routing.
  const clientDist = resolve(__dirname, '..', '..', '..', 'apps', 'client', 'dist');
  const indexHtml = resolve(clientDist, 'index.html');
  if (existsSync(clientDist) && existsSync(indexHtml)) {
    await app.register(fastifyStatic, {
      root: clientDist,
      prefix: '/',
      decorateReply: false,
      index: 'index.html',
      wildcard: false,
    });

    // SPA fallback — serve index.html for client-side routes.
    // Requests for files with extensions that are not found (e.g. stale Vite
    // chunks after a deploy) return 410 Gone instead of 404.
    // Using 410 avoids triggering WAF/firewall rules that count 404 floods.
    // Non-extension paths (SPA routes) always get 200 + index.html.
    app.setNotFoundHandler(async (request, reply) => {
      const url = request.url.split('?')[0] ?? request.url;
      const hasExtension = /\.[a-zA-Z0-9]+$/.test(url);
      if (hasExtension) {
        return reply.code(410).send({ statusCode: 410, error: 'Gone' });
      }
      const html = readFileSync(indexHtml, 'utf-8');
      return reply.code(200).type('text/html').send(html);
    });
  } else {
    // Dev fallback when client is not built
    app.get('/', async () => ({ status: 'ok' }));
  }

  return app;
}
