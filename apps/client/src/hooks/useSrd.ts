// ---------------------------------------------------------------------------
// useSrd — TanStack Query hooks for SRD reference data — Milestone 2
// ---------------------------------------------------------------------------

import { useQuery } from '@tanstack/react-query';
import * as srdService from '../services/srd.service';
import type { SrdSpellQuery, SrdItemQuery, SrdMonsterQuery } from '../services/srd.service';

// ── Spells ──────────────────────────────────────────────────────────────────

export function useSrdSpells(query?: SrdSpellQuery) {
  return useQuery({
    queryKey: ['srd', 'spells', query],
    queryFn: () => srdService.listSpells(query),
  });
}

export function useSrdSpell(id: string) {
  return useQuery({
    queryKey: ['srd', 'spells', id],
    queryFn: () => srdService.getSpell(id),
    enabled: !!id,
  });
}

// ── Items ────────────────────────────────────────────────────────────────────

export function useSrdItems(query?: SrdItemQuery) {
  return useQuery({
    queryKey: ['srd', 'items', query],
    queryFn: () => srdService.listItems(query),
  });
}

export function useSrdItem(id: string) {
  return useQuery({
    queryKey: ['srd', 'items', id],
    queryFn: () => srdService.getItem(id),
    enabled: !!id,
  });
}

// ── Classes ──────────────────────────────────────────────────────────────────

export function useSrdClasses() {
  return useQuery({
    queryKey: ['srd', 'classes'],
    queryFn: srdService.listSrdClasses,
    staleTime: 60 * 60 * 1000, // Reference data rarely changes
  });
}

export function useSrdClass(id: string) {
  return useQuery({
    queryKey: ['srd', 'classes', id],
    queryFn: () => srdService.getSrdClass(id),
    enabled: !!id,
    staleTime: 60 * 60 * 1000,
  });
}

// ── Races ────────────────────────────────────────────────────────────────────

export function useSrdRaces(search?: string) {
  return useQuery({
    queryKey: ['srd', 'races', search],
    queryFn: () => srdService.listSrdRaces(search),
    staleTime: 60 * 60 * 1000,
  });
}

// ── Backgrounds ──────────────────────────────────────────────────────────────

export function useSrdBackgrounds(search?: string) {
  return useQuery({
    queryKey: ['srd', 'backgrounds', search],
    queryFn: () => srdService.listSrdBackgrounds(search),
    staleTime: 60 * 60 * 1000,
  });
}

export function useSrdBackground(id: string) {
  return useQuery({
    queryKey: ['srd', 'backgrounds', id],
    queryFn: () => srdService.getSrdBackground(id),
    enabled: !!id,
    staleTime: 60 * 60 * 1000,
  });
}

// ── Class Features ────────────────────────────────────────────────────────────

export function useSrdClassFeatures(classId: string, opts?: { level?: number }) {
  return useQuery({
    queryKey: ['srd', 'classes', classId, 'features', opts],
    queryFn: () => srdService.listClassFeatures(classId, opts),
    enabled: !!classId,
    staleTime: 60 * 60 * 1000, // reference data
  });
}

// ── Class Subclasses ──────────────────────────────────────────────────────────

export function useSrdSubclasses(classId: string) {
  return useQuery({
    queryKey: ['srd', 'classes', classId, 'subclasses'],
    queryFn: () => srdService.listSubclasses(classId),
    enabled: !!classId,
    staleTime: 60 * 60 * 1000,
  });
}

// ── Monsters ─────────────────────────────────────────────────────────────────

export function useSrdMonsters(query?: SrdMonsterQuery) {
  return useQuery({
    queryKey: ['srd', 'monsters', query],
    queryFn: () => srdService.listMonsters(query),
    staleTime: 10 * 60 * 1000,
  });
}

export function useSrdMonster(id: string) {
  return useQuery({
    queryKey: ['srd', 'monsters', id],
    queryFn: () => srdService.getMonster(id),
    enabled: !!id,
    staleTime: 10 * 60 * 1000,
  });
}
