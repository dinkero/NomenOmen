// ---------------------------------------------------------------------------
// SRD routes — Milestone 2
// Read-only endpoints under /api/v1/srd/
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { srdSpellQuerySchema, srdItemQuerySchema } from '@nomenomen/shared';
import * as srdService from './srd.service.js';

interface IdParam {
  id: string;
}

interface SearchQuery {
  search?: string;
}

export default async function srdRoutes(app: FastifyInstance) {
  // SRD endpoints are public (no auth required) — reference data only.
  // Auth can be added per-endpoint if needed in future milestones.

  // ── Spells ─────────────────────────────────────────────────────────────────

  /**
   * GET /srd/spells
   * Query: level, school, class, concentration, ritual, search, page, limit
   */
  app.get('/spells', async (request, reply) => {
    const query = srdSpellQuerySchema.parse(request.query);
    const result = await srdService.listSpells(query);
    return reply.send(result);
  });

  /**
   * GET /srd/spells/:id
   */
  app.get<{ Params: IdParam }>('/spells/:id', async (request, reply) => {
    const result = await srdService.getSpell(request.params.id);
    return reply.send(result);
  });

  // ── Items ──────────────────────────────────────────────────────────────────

  /**
   * GET /srd/items
   * Query: type, rarity, search, page, limit
   */
  app.get('/items', async (request, reply) => {
    const query = srdItemQuerySchema.parse(request.query);
    const result = await srdService.listItems(query);
    return reply.send(result);
  });

  /**
   * GET /srd/items/:id
   */
  app.get<{ Params: IdParam }>('/items/:id', async (request, reply) => {
    const result = await srdService.getItem(request.params.id);
    return reply.send(result);
  });

  // ── Classes ────────────────────────────────────────────────────────────────

  /**
   * GET /srd/classes
   */
  app.get('/classes', async (_request, reply) => {
    const result = await srdService.listClasses();
    return reply.send(result);
  });

  /**
   * GET /srd/classes/:id
   */
  app.get<{ Params: IdParam }>('/classes/:id', async (request, reply) => {
    const result = await srdService.getClass(request.params.id);
    return reply.send(result);
  });

  /**
   * GET /srd/classes/:id/features
   * Query: level (optional — filter to features unlocked at exactly this level)
   */
  app.get<{ Params: IdParam; Querystring: { level?: string } }>(
    '/classes/:id/features',
    async (request, reply) => {
      const level = request.query.level !== undefined ? Number(request.query.level) : undefined;
      const result = await srdService.listClassFeatures(request.params.id, { level });
      return reply.send(result);
    },
  );

  /**
   * GET /srd/classes/:id/subclasses
   * Returns all subclasses for the given class ID.
   */
  app.get<{ Params: IdParam }>('/classes/:id/subclasses', async (request, reply) => {
    const result = await srdService.listSubclasses(request.params.id);
    return reply.send(result);
  });

  // ── Races ──────────────────────────────────────────────────────────────────

  /**
   * GET /srd/races
   * Query: search
   */
  app.get<{ Querystring: SearchQuery }>('/races', async (request, reply) => {
    const result = await srdService.listRaces(request.query);
    return reply.send(result);
  });

  /**
   * GET /srd/races/:id
   */
  app.get<{ Params: IdParam }>('/races/:id', async (request, reply) => {
    const result = await srdService.getRace(request.params.id);
    return reply.send(result);
  });

  // ── Backgrounds ────────────────────────────────────────────────────────────

  /**
   * GET /srd/backgrounds
   * Query: search
   */
  app.get<{ Querystring: SearchQuery }>('/backgrounds', async (request, reply) => {
    const result = await srdService.listBackgrounds(request.query);
    return reply.send(result);
  });

  /**
   * GET /srd/backgrounds/:id
   */
  app.get<{ Params: IdParam }>('/backgrounds/:id', async (request, reply) => {
    const result = await srdService.getBackground(request.params.id);
    return reply.send(result);
  });

  // ── Feats ──────────────────────────────────────────────────────────────────

  /**
   * GET /srd/feats
   * Query: search
   */
  app.get<{ Querystring: SearchQuery }>('/feats', async (request, reply) => {
    const result = await srdService.listFeats(request.query);
    return reply.send(result);
  });

  /**
   * GET /srd/feats/:id
   */
  app.get<{ Params: IdParam }>('/feats/:id', async (request, reply) => {
    const result = await srdService.getFeat(request.params.id);
    return reply.send(result);
  });

  // ── Conditions ─────────────────────────────────────────────────────────────

  /**
   * GET /srd/conditions
   * Query: search
   */
  app.get<{ Querystring: SearchQuery }>('/conditions', async (request, reply) => {
    const result = await srdService.listConditions(request.query);
    return reply.send(result);
  });

  /**
   * GET /srd/conditions/:id
   */
  app.get<{ Params: IdParam }>('/conditions/:id', async (request, reply) => {
    const result = await srdService.getCondition(request.params.id);
    return reply.send(result);
  });

  // ── Monsters ───────────────────────────────────────────────────────────────

  /**
   * GET /srd/monsters
   * Query: search, cr, type, page, limit
   */
  app.get<{
    Querystring: { search?: string; cr?: string; type?: string; page?: string; limit?: string };
  }>('/monsters', async (request, reply) => {
    const { search, cr, type, page, limit } = request.query;
    const result = await srdService.listMonsters({
      search,
      cr,
      type,
      page: page ? Number(page) : 1,
      limit: limit ? Math.min(Number(limit), 100) : 20,
    });
    return reply.send(result);
  });

  /**
   * GET /srd/monsters/:id
   */
  app.get<{ Params: IdParam }>('/monsters/:id', async (request, reply) => {
    const result = await srdService.getMonster(request.params.id);
    return reply.send(result);
  });
}
