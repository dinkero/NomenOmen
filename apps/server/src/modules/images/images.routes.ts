// ---------------------------------------------------------------------------
// Image proxy/cache routes — serves 5etools images with local disk caching
// ---------------------------------------------------------------------------
// GET /api/v1/images/5etools/*
//
// On first request: fetches from 5e.tools CDN, caches to uploads/5etools/,
// then serves the file. On subsequent requests: serves directly from disk.
//
// This avoids bundling ~650 MB of token images in the repo while keeping
// gameplay reliable — once a token is cached, it works even if the CDN is down.
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { resolve, dirname } from 'path';
import { existsSync, mkdirSync, createWriteStream, createReadStream, statSync } from 'fs';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { env } from '../../config/index.js';

const FIVETOOLS_CDN = 'https://5e.tools/img';

/** Allowed path prefixes to prevent arbitrary URL proxying */
const ALLOWED_PREFIXES = ['bestiary/tokens/', 'bestiary/', 'items/'];

function isAllowedPath(imgPath: string): boolean {
  return ALLOWED_PREFIXES.some((p) => imgPath.startsWith(p));
}

/** Sanitize path to prevent directory traversal */
function sanitizePath(imgPath: string): string | null {
  // Block directory traversal
  if (imgPath.includes('..') || imgPath.includes('\0')) return null;
  // Normalize slashes
  const normalized = imgPath.replace(/\\/g, '/');
  // Must be an allowed prefix
  if (!isAllowedPath(normalized)) return null;
  // Must end with a known image extension
  if (!/\.(webp|png|jpg|jpeg|gif|svg)$/i.test(normalized)) return null;
  return normalized;
}

export default async function imagesRoutes(app: FastifyInstance) {
  // No auth required — these are static image assets.
  // The wildcard route captures everything after /api/v1/images/5etools/

  app.get<{ Params: { '*': string } }>('/5etools/*', async (request, reply) => {
    const rawPath = request.params['*'];
    if (!rawPath) {
      return reply.status(400).send({ error: 'Missing image path' });
    }

    const imgPath = sanitizePath(decodeURIComponent(rawPath));
    if (!imgPath) {
      return reply.status(400).send({ error: 'Invalid image path' });
    }

    const config = env();
    const cacheDir = resolve(process.cwd(), config.UPLOAD_DIR, '5etools');
    const cachedFile = resolve(cacheDir, imgPath);

    // Prevent path traversal beyond cache dir
    if (!cachedFile.startsWith(cacheDir)) {
      return reply.status(400).send({ error: 'Invalid path' });
    }

    // Serve from cache if available
    if (existsSync(cachedFile)) {
      const stat = statSync(cachedFile);
      const ext = cachedFile.split('.').pop()?.toLowerCase();
      const mime =
        ext === 'webp'
          ? 'image/webp'
          : ext === 'png'
            ? 'image/png'
            : ext === 'svg'
              ? 'image/svg+xml'
              : ext === 'gif'
                ? 'image/gif'
                : 'image/jpeg';

      return reply
        .header('Content-Type', mime)
        .header('Content-Length', stat.size)
        .header('Cache-Control', 'public, max-age=31536000, immutable')
        .header('X-Cache', 'HIT')
        .send(createReadStream(cachedFile));
    }

    // Fetch from CDN
    const cdnUrl = `${FIVETOOLS_CDN}/${imgPath}`;
    let response: Response;

    try {
      response = await fetch(cdnUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (NomenOmen VTT)',
          Accept: 'image/webp,image/*,*/*',
        },
      });
    } catch (err) {
      app.log.error({ err, cdnUrl }, 'Failed to fetch image from 5e.tools CDN');
      return reply.status(502).send({ error: 'Failed to fetch image from upstream' });
    }

    if (!response.ok || !response.body) {
      return reply.status(response.status === 404 ? 404 : 502).send({
        error: response.status === 404 ? 'Image not found' : 'Upstream error',
      });
    }

    // Ensure cache directory exists
    mkdirSync(dirname(cachedFile), { recursive: true });

    // Write to disk and stream to client simultaneously
    const contentType = response.headers.get('content-type') ?? 'image/webp';

    try {
      // We need to tee the stream: one copy to disk, one to the client.
      // Strategy: write to disk first, then serve from disk.
      // This is simpler and avoids partial-file issues on error.
      const fileStream = createWriteStream(cachedFile);
      await pipeline(Readable.fromWeb(response.body as import('stream/web').ReadableStream), fileStream);

      const stat = statSync(cachedFile);
      return reply
        .header('Content-Type', contentType)
        .header('Content-Length', stat.size)
        .header('Cache-Control', 'public, max-age=31536000, immutable')
        .header('X-Cache', 'MISS')
        .send(createReadStream(cachedFile));
    } catch (err) {
      // Clean up partial file
      try {
        const { unlinkSync } = await import('fs');
        unlinkSync(cachedFile);
      } catch {
        /* ignore cleanup errors */
      }
      app.log.error({ err, cdnUrl }, 'Error caching image');
      return reply.status(502).send({ error: 'Failed to cache image' });
    }
  });
}
