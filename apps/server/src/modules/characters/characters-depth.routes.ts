// ---------------------------------------------------------------------------
// Characters depth routes — Milestone 2
// Extends /characters/:id with spellbook, attacks, hotbar, level-up, rests.
// ---------------------------------------------------------------------------

import type { FastifyInstance } from 'fastify';
import {
  addSpellSchema,
  updateSpellSchema,
  updateSpellSlotSchema,
  createAttackSchema,
  updateAttackSchema,
  createResourceSchema,
  updateResourceSchema,
  updateCurrenciesSchema,
  createFeatureSchema,
  updateFeatureSchema,
  addItemSchema,
  updateItemSchema,
  addProficiencySchema,
  upsertSkillsSchema,
} from '@nomenomen/shared';

import * as depthService from './characters-depth.service.js';

interface CharacterParams {
  id: string;
}

interface SubItemParams extends CharacterParams {
  itemId: string;
}

interface SpellEntryParams extends CharacterParams {
  spellId: string; // spell entry UUID (not SRD spell ID)
}

interface CastSpellParams {
  id: string;
  spellId: string; // SRD spell ID
}

interface AttackParams extends CharacterParams {
  attackId: string;
}

interface ResourceParams extends CharacterParams {
  resourceId: string;
}

interface FeatureParams extends CharacterParams {
  featureId: string;
}

interface ProficiencyParams extends CharacterParams {
  proficiencyId: string;
}

export default async function characterDepthRoutes(app: FastifyInstance) {
  // All routes require authentication
  app.addHook('preHandler', app.authenticate);

  // ── Full character detail ──────────────────────────────────────────────────
  app.get<{ Params: CharacterParams }>('/:id/full', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const result = await depthService.getFullCharacter(userId, id);
    return reply.send(result);
  });

  // ── Skills ─────────────────────────────────────────────────────────────────
  app.put<{ Params: CharacterParams; Body: unknown }>(
    '/:id/skills',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = upsertSkillsSchema.parse(request.body);
      const result = await depthService.upsertSkills(userId, id, body);
      return reply.send({ skills: result });
    },
  );

  // ── Spellbook ──────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>('/:id/spellbook', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const spells = await depthService.getSpellbook(userId, id);
    return reply.send({ spells });
  });

  app.post<{ Params: CharacterParams; Body: unknown }>(
    '/:id/spellbook',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = addSpellSchema.parse(request.body);
      const result = await depthService.addSpell(userId, id, body);
      return reply.status(201).send(result);
    },
  );

  app.patch<{ Params: SpellEntryParams; Body: unknown }>(
    '/:id/spellbook/:spellId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, spellId } = request.params;
      const body = updateSpellSchema.parse(request.body);
      const result = await depthService.updateSpell(userId, id, spellId, body);
      return reply.send(result);
    },
  );

  app.delete<{ Params: SpellEntryParams }>(
    '/:id/spellbook/:spellId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, spellId } = request.params;
      await depthService.removeSpell(userId, id, spellId);
      return reply.status(204).send();
    },
  );

  // ── Cast spell ─────────────────────────────────────────────────────────────

  /**
   * POST /characters/:id/cast-spell/:spellId
   * Body: { slotLevel?: number }
   * Consumes a spell slot and returns updated slot state.
   */
  app.post<{
    Params: CastSpellParams;
    Body: { slotLevel?: number };
  }>('/:id/cast-spell/:spellId', async (request, reply) => {
    const userId = request.user.sub;
    const { id, spellId } = request.params;
    const { slotLevel } = request.body ?? {};
    const result = await depthService.castSpell(userId, id, spellId, slotLevel);
    return reply.send(result);
  });

  // ── Spell slots ────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>(
    '/:id/spell-slots',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const slots = await depthService.getSpellSlots(userId, id);
      return reply.send({ spellSlots: slots });
    },
  );

  app.patch<{ Params: CharacterParams; Body: unknown }>(
    '/:id/spell-slots',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = updateSpellSlotSchema.parse(request.body);
      const result = await depthService.updateSpellSlot(userId, id, body);
      return reply.send(result);
    },
  );

  // ── Attacks ────────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>('/:id/attacks', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const attacks = await depthService.getAttacks(userId, id);
    return reply.send({ attacks });
  });

  app.post<{ Params: CharacterParams; Body: unknown }>(
    '/:id/attacks',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = createAttackSchema.parse(request.body);
      const result = await depthService.createAttack(userId, id, body);
      return reply.status(201).send(result);
    },
  );

  app.patch<{ Params: AttackParams; Body: unknown }>(
    '/:id/attacks/:attackId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, attackId } = request.params;
      const body = updateAttackSchema.parse(request.body);
      const result = await depthService.updateAttack(userId, id, attackId, body);
      return reply.send(result);
    },
  );

  app.delete<{ Params: AttackParams }>(
    '/:id/attacks/:attackId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, attackId } = request.params;
      await depthService.deleteAttack(userId, id, attackId);
      return reply.status(204).send();
    },
  );

  // ── Hotbar ─────────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>('/:id/hotbar', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const result = await depthService.getHotbar(userId, id);
    return reply.send(result);
  });

  app.patch<{
    Params: CharacterParams;
    Body: { slots: depthService.HotbarSlot[] };
  }>('/:id/hotbar', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const { slots } = request.body ?? { slots: [] };
    if (!Array.isArray(slots)) {
      return reply.status(400).send({ message: 'slots must be an array' });
    }
    const result = await depthService.updateHotbar(userId, id, slots);
    return reply.send(result);
  });

  // ── Level up ───────────────────────────────────────────────────────────────

  app.post<{
    Params: CharacterParams;
    Body: { classId?: string; hpRoll?: number; conScore?: number };
  }>('/:id/level-up', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const result = await depthService.levelUp(userId, id, request.body ?? {});
    return reply.send(result);
  });

  // ── Multiclass: add a new class ────────────────────────────────────────────

  app.post<{
    Params: CharacterParams;
    Body: { className: string; hpRoll?: number; conScore?: number };
  }>('/:id/multiclass', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const { className, hpRoll, conScore } = request.body ?? {};
    if (!className || typeof className !== 'string') {
      return reply.status(400).send({ message: 'className is required' });
    }
    const result = await depthService.addMulticlass(userId, id, {
      className,
      hpRoll,
      conScore,
    });
    return reply.status(201).send(result);
  });

  // ── Short rest ─────────────────────────────────────────────────────────────

  app.post<{
    Params: CharacterParams;
    Body: { hitDice?: { size: number; roll: number }[] };
  }>('/:id/short-rest', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const result = await depthService.shortRest(userId, id, request.body ?? {});
    return reply.send(result);
  });

  // ── Long rest ──────────────────────────────────────────────────────────────

  app.post<{ Params: CharacterParams }>(
    '/:id/long-rest',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const result = await depthService.longRest(userId, id);
      return reply.send(result);
    },
  );

  // ── Resources ──────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>(
    '/:id/resources',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const resources = await depthService.getResources(userId, id);
      return reply.send({ resources });
    },
  );

  app.post<{ Params: CharacterParams; Body: unknown }>(
    '/:id/resources',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = createResourceSchema.parse(request.body);
      const result = await depthService.createResource(userId, id, body);
      return reply.status(201).send(result);
    },
  );

  app.patch<{ Params: ResourceParams; Body: unknown }>(
    '/:id/resources/:resourceId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, resourceId } = request.params;
      const body = updateResourceSchema.parse(request.body);
      const result = await depthService.updateResource(userId, id, resourceId, body);
      return reply.send(result);
    },
  );

  app.delete<{ Params: ResourceParams }>(
    '/:id/resources/:resourceId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, resourceId } = request.params;
      await depthService.deleteResource(userId, id, resourceId);
      return reply.status(204).send();
    },
  );

  // ── Currencies ─────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>(
    '/:id/currencies',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const result = await depthService.getCurrencies(userId, id);
      return reply.send(result);
    },
  );

  app.patch<{ Params: CharacterParams; Body: unknown }>(
    '/:id/currencies',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = updateCurrenciesSchema.parse(request.body);
      const result = await depthService.updateCurrencies(userId, id, body);
      return reply.send(result);
    },
  );

  // ── Features ───────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>(
    '/:id/features',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const features = await depthService.getFeatures(userId, id);
      return reply.send({ features });
    },
  );

  app.post<{ Params: CharacterParams; Body: unknown }>(
    '/:id/features',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = createFeatureSchema.parse(request.body);
      const result = await depthService.createFeature(userId, id, body);
      return reply.status(201).send(result);
    },
  );

  app.patch<{ Params: FeatureParams; Body: unknown }>(
    '/:id/features/:featureId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, featureId } = request.params;
      const body = updateFeatureSchema.parse(request.body);
      const result = await depthService.updateFeature(userId, id, featureId, body);
      return reply.send(result);
    },
  );

  app.delete<{ Params: FeatureParams }>(
    '/:id/features/:featureId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, featureId } = request.params;
      await depthService.deleteFeature(userId, id, featureId);
      return reply.status(204).send();
    },
  );

  // ── Items ──────────────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>('/:id/items', async (request, reply) => {
    const userId = request.user.sub;
    const { id } = request.params;
    const items = await depthService.getItems(userId, id);
    return reply.send({ items });
  });

  app.post<{ Params: CharacterParams; Body: unknown }>(
    '/:id/items',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = addItemSchema.parse(request.body);
      const result = await depthService.addItem(userId, id, body);
      return reply.status(201).send(result);
    },
  );

  app.patch<{ Params: SubItemParams; Body: unknown }>(
    '/:id/items/:itemId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, itemId } = request.params;
      const body = updateItemSchema.parse(request.body);
      const result = await depthService.updateItem(userId, id, itemId, body);
      return reply.send(result);
    },
  );

  app.delete<{ Params: SubItemParams }>(
    '/:id/items/:itemId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, itemId } = request.params;
      await depthService.deleteItem(userId, id, itemId);
      return reply.status(204).send();
    },
  );

  // ── Proficiencies ──────────────────────────────────────────────────────────

  app.get<{ Params: CharacterParams }>(
    '/:id/proficiencies',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const proficiencies = await depthService.getProficiencies(userId, id);
      return reply.send({ proficiencies });
    },
  );

  app.post<{ Params: CharacterParams; Body: unknown }>(
    '/:id/proficiencies',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id } = request.params;
      const body = addProficiencySchema.parse(request.body);
      const result = await depthService.addProficiency(userId, id, body);
      return reply.status(201).send(result);
    },
  );

  app.delete<{ Params: ProficiencyParams }>(
    '/:id/proficiencies/:proficiencyId',
    async (request, reply) => {
      const userId = request.user.sub;
      const { id, proficiencyId } = request.params;
      await depthService.deleteProficiency(userId, id, proficiencyId);
      return reply.status(204).send();
    },
  );
}
