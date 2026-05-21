// ---------------------------------------------------------------------------
// Combat engine event handlers — Phase C
// ---------------------------------------------------------------------------

import type { NomenOmenSocket, NomenOmenIO } from './realtime.types.js';
import { campaignRoom } from './realtime.types.js';
import {
  WS_EVENTS as EV,
  resolveDeathSave,
  initialDeathSaveState,
  concentrationDC,
  combatAttackRollPayloadSchema,
  combatDeathSaveRollPayloadSchema,
  combatConcentrationSetPayloadSchema,
} from '@nomenomen/shared';
import type {
  CombatDeathSaveState,
  ConcentrationState,
  AttackResult,
  DeathSaveResult,
} from '@nomenomen/shared';

import { rollDice } from './dice.js';

// ── In-memory combat state (per map) ───────────────────────────────────────
// Note: These are module-scoped, so each server instance has its own copy.
// For horizontal scaling, this would need to be in Redis.

/** mapId → { characterId → CombatDeathSaveState } */
const mapDeathSaves = new Map<string, Record<string, CombatDeathSaveState>>();

/** mapId → { casterId → ConcentrationState } */
const mapConcentration = new Map<string, Record<string, ConcentrationState>>();

// ── Debug helper ────────────────────────────────────────────────────────────

function debugCombat(stage: string, details: Record<string, unknown>): void {
  if (process.env.NODE_ENV === 'production') return;
  console.debug(`[combat] ${stage}`, details);
}

// ── Error helper ────────────────────────────────────────────────────────────

function emitError(socket: NomenOmenSocket, code: string, message: string): void {
  socket.emit(EV.ERROR, { code, message });
}

/**
 * Register combat event handlers on a socket.
 */
export function registerCombatHandlers(io: NomenOmenIO, socket: NomenOmenSocket): void {
  const userId = socket.data.userId;

  // ── combat:attack_roll ─────────────────────────────────────────────────────
  socket.on(EV.COMBAT_ATTACK_ROLL, (payload) => {
    try {
      const data = combatAttackRollPayloadSchema.parse(payload);
      debugCombat('RECV combat:attack_roll', { ...data, userId, socketId: socket.id });

      // Roll d20 with advantage/disadvantage using dice.ts
      let rollExpression = '1d20';
      if (data.advantageState === 'advantage') {
        rollExpression = '2d20kh1';
      } else if (data.advantageState === 'disadvantage') {
        rollExpression = '2d20kl1';
      }

      const d20Result = rollDice(rollExpression);
      const roll = d20Result.total; // This is the kept die for adv/dis
      const critical = data.isCritical === true || roll === 20;
      const fumble = roll === 1;
      const total = roll + data.attackBonus;

      // For now, AC is not passed in payload — client handles hit determination
      // We broadcast the roll result and let the client determine hit based on target AC
      const targetAC = 10; // Placeholder — client will compare against actual target AC

      const hit = critical || (!fumble && total >= targetAC);

      let damage: AttackResult['damage'];
      if (hit && data.damageExpression) {
        // Roll damage, doubling dice on critical hits
        const dmgResult = rollDice(data.damageExpression);
        let dmgTotal = dmgResult.total;

        // On critical, roll dice again (PHB: double the dice)
        if (critical) {
          const critExtra = rollDice(data.damageExpression);
          // Only add the dice portion (subtract the modifier which was already included)
          dmgTotal += critExtra.total - critExtra.modifier;
        }

        damage = {
          total: dmgTotal,
          type: data.damageType,
          applied: dmgTotal, // Resistances/immunities handled client-side
          resisted: false,
          immune: false,
        };
      }

      const result: AttackResult = {
        attackerId: data.attackerId,
        targetId: data.targetId,
        roll,
        total,
        targetAC,
        hit,
        critical,
        fumble,
        damage,
        weaponName: data.weaponName,
        advantageState: data.advantageState,
      };

      debugCombat('BROADCAST combat:attack_result', { ...result, mapId: data.mapId });

      // Find the campaign room from the map room membership
      const rooms = Array.from(socket.rooms);
      const campaignRoomId = rooms.find((r) => r.startsWith('campaign:'));
      if (campaignRoomId) {
        io.to(campaignRoomId).emit(EV.COMBAT_ATTACK_RESULT, result);
      }
    } catch (err) {
      console.error('[combat] attack_roll error:', err);
      emitError(socket, 'COMBAT_ERROR', err instanceof Error ? err.message : 'Attack roll failed');
    }
  });

  // ── combat:death_save_roll ─────────────────────────────────────────────────
  socket.on(EV.COMBAT_DEATH_SAVE_ROLL, (payload) => {
    try {
      const data = combatDeathSaveRollPayloadSchema.parse(payload);
      debugCombat('RECV combat:death_save_roll', { ...data, userId, socketId: socket.id });

      const d20Result = rollDice('1d20');
      const roll = d20Result.total;

      // Get or initialize death save state for this character
      const mapStates = mapDeathSaves.get(data.mapId) ?? {};
      const existing = mapStates[data.characterId];
      const currentRulesState = existing
        ? { successes: existing.successes, failures: existing.failures, stable: existing.stable, dead: existing.dead }
        : initialDeathSaveState();

      // Resolve the death save using the shared rules engine
      const resolved = resolveDeathSave(currentRulesState, roll);
      const newState: CombatDeathSaveState = {
        characterId: data.characterId,
        successes: resolved.successes,
        failures: resolved.failures,
        stable: resolved.stable,
        dead: resolved.dead,
      };

      // Update in-memory state
      mapStates[data.characterId] = newState;
      mapDeathSaves.set(data.mapId, mapStates);

      const result: DeathSaveResult = {
        characterId: data.characterId,
        roll,
        isSuccess: roll >= 10,
        isCriticalSuccess: roll === 20,
        isCriticalFailure: roll === 1,
        failureCount: resolved.failures,
        state: newState,
      };

      debugCombat('BROADCAST combat:death_save_result', { ...result, mapId: data.mapId });

      const rooms = Array.from(socket.rooms);
      const campaignRoomId = rooms.find((r) => r.startsWith('campaign:'));
      if (campaignRoomId) {
        io.to(campaignRoomId).emit(EV.COMBAT_DEATH_SAVE_RESULT, result);
      }
    } catch (err) {
      console.error('[combat] death_save_roll error:', err);
      emitError(socket, 'COMBAT_ERROR', err instanceof Error ? err.message : 'Death save failed');
    }
  });

  // ── combat:concentration_set ───────────────────────────────────────────────
  socket.on(EV.COMBAT_CONCENTRATION_SET, (payload) => {
    try {
      const data = combatConcentrationSetPayloadSchema.parse(payload);
      debugCombat('RECV combat:concentration_set', { ...data, userId, socketId: socket.id });

      const mapStates = mapConcentration.get(data.mapId) ?? {};

      // If spellName is empty, this is a concentration drop
      if (!data.spellName || data.spellName.trim() === '') {
        const existing = mapStates[data.casterId];
        delete mapStates[data.casterId];
        mapConcentration.set(data.mapId, mapStates);

        debugCombat('BROADCAST combat:concentration_broken', {
          casterId: data.casterId,
          spellName: existing?.spellName ?? '',
        });

        const rooms = Array.from(socket.rooms);
        const campaignRoomId = rooms.find((r) => r.startsWith('campaign:'));
        if (campaignRoomId) {
          io.to(campaignRoomId).emit(EV.COMBAT_CONCENTRATION_BROKEN, {
            casterId: data.casterId,
            spellName: existing?.spellName ?? '',
          });
        }
      } else {
        // Setting new concentration (breaks any existing concentration)
        const state: ConcentrationState = {
          casterId: data.casterId,
          spellName: data.spellName,
          spellId: data.spellId,
        };
        mapStates[data.casterId] = state;
        mapConcentration.set(data.mapId, mapStates);

        debugCombat('BROADCAST combat:concentration_set', { ...state });

        const rooms = Array.from(socket.rooms);
        const campaignRoomId = rooms.find((r) => r.startsWith('campaign:'));
        if (campaignRoomId) {
          // Rebroadcast the concentration state (could also emit a dedicated ack event)
          io.to(campaignRoomId).emit(EV.COMBAT_CONCENTRATION_SET as any, state);
        }
      }
    } catch (err) {
      console.error('[combat] concentration_set error:', err);
      emitError(
        socket,
        'COMBAT_ERROR',
        err instanceof Error ? err.message : 'Concentration update failed',
      );
    }
  });
}

// ── Exported state accessors (for map:state responses) ─────────────────────

export function getDeathSaveStates(mapId: string): Record<string, CombatDeathSaveState> {
  return mapDeathSaves.get(mapId) ?? {};
}

export function getConcentrationStates(mapId: string): Record<string, ConcentrationState> {
  return mapConcentration.get(mapId) ?? {};
}

export function clearCombatState(mapId: string): void {
  mapDeathSaves.delete(mapId);
  mapConcentration.delete(mapId);
}

// Export concentrationDC for use in damage handling elsewhere
export { concentrationDC };
