// ---------------------------------------------------------------------------
// Characters routes — Milestone 1
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import { createCharacterSchema, updateCharacterSchema } from '@nomenomen/shared';

import * as charactersService from './characters.service.js';

// Route param/body types
interface CharacterParams {
  id: string;
}

interface CreateCharacterBody {
  name: string;
  race?: string;
  subrace?: string;
  background?: string;
  alignment?: string;
  className?: string;
  subclassName?: string;
  abilityScores?: {
    strength?: number;
    dexterity?: number;
    constitution?: number;
    intelligence?: number;
    wisdom?: number;
    charisma?: number;
  };
}

interface UpdateCharacterBody {
  name?: string;
  race?: string;
  subrace?: string;
  background?: string;
  alignment?: string;
  level?: number;
  experiencePoints?: number;
  hitPointsMax?: number;
  hitPointsCurrent?: number;
  hitPointsTemp?: number;
  armorClass?: number;
  speed?: { walk: number; fly?: number; swim?: number; climb?: number; burrow?: number };
  initiativeBonus?: number;
  proficiencyBonus?: number;
  inspiration?: boolean;
  deathSaveSuccesses?: number;
  deathSaveFailures?: number;
  heroicInspiration?: boolean;
  resistances?: string[];
  vulnerabilities?: string[];
  immunities?: string[];
  notes?: string;
  abilityScores?: {
    strength?: number;
    dexterity?: number;
    constitution?: number;
    intelligence?: number;
    wisdom?: number;
    charisma?: number;
  };
  saveProficiencies?: {
    strengthSaveProficient?: boolean;
    dexteritySaveProficient?: boolean;
    constitutionSaveProficient?: boolean;
    intelligenceSaveProficient?: boolean;
    wisdomSaveProficient?: boolean;
    charismaSaveProficient?: boolean;
  };
}

export default async function charactersRoutes(app: FastifyInstance) {
  // All character routes require authentication
  app.addHook('preHandler', app.authenticate);

  // ── GET /characters ────────────────────────────────────────────────────────
  app.get('/', async (request, reply) => {
    const userId = request.user.sub;
    const result = await charactersService.listCharacters(userId);
    return reply.send(result);
  });

  // ── POST /characters ───────────────────────────────────────────────────────
  app.post<{ Body: CreateCharacterBody }>('/', async (request, reply) => {
    const userId = request.user.sub;
    const body = createCharacterSchema.parse(request.body);
    const result = await charactersService.createCharacter(userId, body);
    return reply.status(201).send(result);
  });

  // ── GET /characters/:id ────────────────────────────────────────────────────
  app.get<{ Params: CharacterParams }>('/:id', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const result = await charactersService.getCharacter(userId, id);
    return reply.send(result);
  });

  // ── PATCH /characters/:id ──────────────────────────────────────────────────
  app.patch<{ Params: CharacterParams; Body: UpdateCharacterBody }>(
    '/:id',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = updateCharacterSchema.parse(request.body);
      const result = await charactersService.updateCharacter(userId, id, body);
      return reply.send(result);
    },
  );

  // ── DELETE /characters/:id ─────────────────────────────────────────────────
  app.delete<{ Params: CharacterParams }>('/:id', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    try {
      await charactersService.deleteCharacter(userId, id);
      return reply.status(204).send();
    } catch (err) {
      app.log.error({ err, characterId: id, userId }, 'Character delete failed');
      throw err;
    }
  });
}
