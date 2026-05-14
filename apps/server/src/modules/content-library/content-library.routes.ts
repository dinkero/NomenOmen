// ---------------------------------------------------------------------------
// Content Library Routes — 5etools campaign content API
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import * as contentLibraryService from './content-library.service.js';
import { getIO } from '../realtime/realtime.server.js';
import { campaignRoom } from '../realtime/realtime.types.js';
import {
  WS_EVENTS,
  contentImportRequestSchema,
  contentBrowseQuerySchema,
  contentOverrideRequestSchema,
} from '@nomenomen/shared';
import type { ContentType } from '@nomenomen/shared';

interface CampaignParams {
  id: string;
}

interface ContentTypeParams {
  id: string;
  type: string;
}

interface ContentDetailParams {
  id: string;
  type: string;
  contentId: string;
}

interface SourceParams {
  id: string;
  source: string;
}

const uploadSourceBodySchema = z.object({
  source: z.string().min(1).max(50),
  fileContent: z.string().min(1),
});

type UploadSourceBody = z.infer<typeof uploadSourceBodySchema>;

export default async function contentLibraryRoutes(app: FastifyInstance) {
  app.addHook('preHandler', app.authenticate);

  // ── Available sources ────────────────────────────────────────────────────

  /**
   * GET /api/v1/campaigns/:id/content/available-sources
   * List 5etools source books available for import (reads from FIVETOOLS_DATA_DIR).
   * Any campaign member can view.
   */
  app.get<{ Params: CampaignParams }>('/:id/content/available-sources', async (request, reply) => {
    // No campaign membership check — available sources are global, not per-campaign.
    // The service doesn't filter by campaign here; DM can call without extra auth.
    const sources = await contentLibraryService.getAvailableSources();
    return reply.send({ sources });
  });

  // ── Imported sources ─────────────────────────────────────────────────────

  /**
   * GET /api/v1/campaigns/:id/content/imported-sources
   * List source books already imported into this campaign.
   */
  app.get<{ Params: CampaignParams }>(
    '/:id/content/imported-sources',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId } = request.params;
      const sources = await contentLibraryService.getImportedSources(userId, campaignId);
      return reply.send({ sources });
    },
  );

  // ── Import from 5etools data directory ───────────────────────────────────

  /**
   * POST /api/v1/campaigns/:id/content/import
   * DM imports one or more source books from the FIVETOOLS_DATA_DIR.
   * Body: { sources: string[] }
   * Emits CONTENT_IMPORT_STARTED → CONTENT_IMPORT_PROGRESS → CONTENT_IMPORT_COMPLETED
   */
  app.post<{ Params: CampaignParams }>('/:id/content/import', async (request, reply) => {
    const userId = request.user.sub;
    const { id: campaignId } = request.params;
    const body = contentImportRequestSchema.parse(request.body);

    try {
      const io = getIO();
      io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_IMPORT_STARTED, {
        campaignId,
        sources: body.sources,
      });
    } catch {
      // Socket.io may not be initialised in test environments
    }

    const results = await contentLibraryService.importSourceBooks(
      userId,
      campaignId,
      body.sources,
      (progress) => {
        try {
          const io = getIO();
          io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_IMPORT_PROGRESS, {
            campaignId: progress.campaignId,
            source: progress.source,
            contentType: progress.contentType,
            processed: progress.processed,
            total: progress.total,
          });
        } catch {
          // Ignore socket errors during progress emission
        }
      },
    );

    // Emit completion for each source
    try {
      const io = getIO();
      for (const result of results) {
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_IMPORT_COMPLETED, {
          campaignId,
          source: result.source,
          counts: result.counts,
        });
      }
    } catch {
      // Socket.io may not be initialised in test environments
    }

    return reply.status(200).send({
      results: results.map((r) => ({
        source: r.source,
        counts: r.counts,
        importedAt: new Date().toISOString(),
      })),
    });
  });

  // ── Import from uploaded 5etools JSON file ───────────────────────────────

  /**
   * POST /api/v1/campaigns/:id/content/import/upload
   * DM uploads a 5etools JSON data file for import.
   * Accepts multipart/form-data with fields: source (string), file (JSON).
   * Falls back to JSON body { source, fileContent } for non-multipart clients.
   */
  app.post<{ Params: CampaignParams }>(
    '/:id/content/import/upload',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId } = request.params;

      let source: string;
      let fileContent: string;

      const contentType = request.headers['content-type'] ?? '';
      if (contentType.includes('multipart/form-data')) {
        // Handle multipart upload
        const parts = request.parts();
        let fileBuffer: Buffer | null = null;
        let sourcePart: string | null = null;

        for await (const part of parts) {
          if (part.type === 'field' && part.fieldname === 'source') {
            sourcePart = String(part.value);
          } else if (part.type === 'file' && part.fieldname === 'file') {
            const chunks: Buffer[] = [];
            for await (const chunk of part.file) {
              chunks.push(chunk);
            }
            fileBuffer = Buffer.concat(chunks);
          }
        }

        if (!sourcePart) throw new Error('Missing "source" field in multipart upload');
        if (!fileBuffer) throw new Error('Missing "file" field in multipart upload');
        source = sourcePart;
        fileContent = fileBuffer.toString('utf-8');
      } else {
        // JSON body fallback
        const body = uploadSourceBodySchema.parse(request.body);
        source = body.source;
        fileContent = body.fileContent;
      }

      const result = await contentLibraryService.importFromUpload(
        userId,
        campaignId,
        fileContent,
        source,
      );

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_IMPORT_COMPLETED, {
          campaignId,
          source,
          counts: result.counts,
        });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.status(200).send({
        source,
        counts: result.counts,
        importedAt: new Date().toISOString(),
      });
    },
  );

  // ── Remove a source ───────────────────────────────────────────────────────

  /**
   * DELETE /api/v1/campaigns/:id/content/sources/:source
   * DM removes a source book and all its content from the campaign.
   * Emits CONTENT_SOURCE_REMOVED to the campaign room.
   */
  app.delete<{ Params: SourceParams }>(
    '/:id/content/sources/:source',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId, source } = request.params;

      await contentLibraryService.removeSource(userId, campaignId, source);

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_SOURCE_REMOVED, {
          campaignId,
          source,
        });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.status(204).send();
    },
  );

  // ── Browse content by type ────────────────────────────────────────────────

  /**
   * GET /api/v1/campaigns/:id/content/:type
   * Browse campaign content by type with optional search and filters.
   * Query params: search, source, page, limit, and type-specific filters.
   */
  app.get<{ Params: ContentTypeParams }>('/:id/content/:type', async (request, reply) => {
    const userId = request.user.sub;
    const { id: campaignId, type } = request.params;
    const query = contentBrowseQuerySchema.parse(request.query);

    const result = await contentLibraryService.browseContent(
      userId,
      campaignId,
      type as ContentType,
      query,
    );
    return reply.send(result);
  });

  // ── Get single content entry ──────────────────────────────────────────────

  /**
   * GET /api/v1/campaigns/:id/content/:type/:contentId
   * Get a single content entry by ID (resolved with overrides applied).
   */
  app.get<{ Params: ContentDetailParams }>(
    '/:id/content/:type/:contentId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId, contentId } = request.params;

      const content = await contentLibraryService.getContentDetail(
        userId,
        campaignId,
        contentId,
      );
      return reply.send({ content });
    },
  );

  // ── DM override ───────────────────────────────────────────────────────────

  /**
   * PATCH /api/v1/campaigns/:id/content/:type/:contentId/override
   * DM creates or updates a custom override on a content entry.
   * Body: { overrideData: Record<string, unknown> }
   * Emits CONTENT_OVERRIDE_UPDATED to campaign room.
   */
  app.patch<{ Params: ContentDetailParams }>(
    '/:id/content/:type/:contentId/override',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId, contentId } = request.params;
      const body = contentOverrideRequestSchema.parse(request.body);

      const content = await contentLibraryService.upsertOverride(
        userId,
        campaignId,
        contentId,
        body.overrideData,
      );

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_OVERRIDE_UPDATED, {
          campaignId,
          contentId: content.id,
          contentType: content.contentType,
          name: content.name,
        });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.send({ content });
    },
  );

  /**
   * DELETE /api/v1/campaigns/:id/content/:type/:contentId/override
   * DM removes a custom override, reverting to original imported data.
   * Emits CONTENT_OVERRIDE_UPDATED to campaign room.
   */
  app.delete<{ Params: ContentDetailParams }>(
    '/:id/content/:type/:contentId/override',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id: campaignId, contentId } = request.params;

      const content = await contentLibraryService.deleteOverride(userId, campaignId, contentId);

      try {
        const io = getIO();
        io.to(campaignRoom(campaignId)).emit(WS_EVENTS.CONTENT_OVERRIDE_UPDATED, {
          campaignId,
          contentId: content.id,
          contentType: content.contentType,
          name: content.name,
        });
      } catch {
        // Socket.io may not be initialised in test environments
      }

      return reply.send({ content });
    },
  );
}
