// ---------------------------------------------------------------------------
// SRD service — read-only reference data — Milestone 2
// ---------------------------------------------------------------------------

import { apiFetch } from './api';
import type {
  SrdSpellListResponse,
  SrdSpellResponse,
  SrdItemListResponse,
  SrdItemResponse,
  SrdClassListResponse,
  SrdClassResponse,
  SrdMonsterListResponse,
  SrdMonsterResponse,
} from '../types';

export interface SrdSpellQuery {
  level?: number;
  school?: string;
  class?: string;
  concentration?: boolean;
  ritual?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface SrdItemQuery {
  type?: string;
  rarity?: string;
  search?: string;
  page?: number;
  limit?: number;
}

// ── Spells ──────────────────────────────────────────────────────────────────

export function listSpells(query?: SrdSpellQuery): Promise<SrdSpellListResponse> {
  const params = new URLSearchParams();
  if (query) {
    if (query.level !== undefined) params.set('level', String(query.level));
    if (query.school) params.set('school', query.school);
    if (query.class) params.set('class', query.class);
    if (query.concentration !== undefined) params.set('concentration', String(query.concentration));
    if (query.ritual !== undefined) params.set('ritual', String(query.ritual));
    if (query.search) params.set('search', query.search);
    if (query.page !== undefined) params.set('page', String(query.page));
    if (query.limit !== undefined) params.set('limit', String(query.limit));
  }
  const qs = params.toString();
  return apiFetch<SrdSpellListResponse>(`/srd/spells${qs ? `?${qs}` : ''}`);
}

export function getSpell(id: string): Promise<SrdSpellResponse> {
  return apiFetch<SrdSpellResponse>(`/srd/spells/${id}`);
}

// ── Items ────────────────────────────────────────────────────────────────────

export function listItems(query?: SrdItemQuery): Promise<SrdItemListResponse> {
  const params = new URLSearchParams();
  if (query) {
    if (query.type) params.set('type', query.type);
    if (query.rarity) params.set('rarity', query.rarity);
    if (query.search) params.set('search', query.search);
    if (query.page !== undefined) params.set('page', String(query.page));
    if (query.limit !== undefined) params.set('limit', String(query.limit));
  }
  const qs = params.toString();
  return apiFetch<SrdItemListResponse>(`/srd/items${qs ? `?${qs}` : ''}`);
}

export function getItem(id: string): Promise<SrdItemResponse> {
  return apiFetch<SrdItemResponse>(`/srd/items/${id}`);
}

// ── Classes ──────────────────────────────────────────────────────────────────

export function listSrdClasses(): Promise<SrdClassListResponse> {
  return apiFetch<SrdClassListResponse>('/srd/classes');
}

export function getSrdClass(id: string): Promise<SrdClassResponse> {
  return apiFetch<SrdClassResponse>(`/srd/classes/${id}`);
}

// ── Races ────────────────────────────────────────────────────────────────────

export function listSrdRaces(search?: string): Promise<{ races: unknown[] }> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiFetch<{ races: unknown[] }>(`/srd/races${qs}`);
}

// ── Backgrounds ──────────────────────────────────────────────────────────────

export function listSrdBackgrounds(search?: string): Promise<{ backgrounds: unknown[] }> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  return apiFetch<{ backgrounds: unknown[] }>(`/srd/backgrounds${qs}`);
}

export function getSrdBackground(id: string): Promise<{ background: unknown }> {
  return apiFetch<{ background: unknown }>(`/srd/backgrounds/${id}`);
}

// ── Class Features ────────────────────────────────────────────────────────────

export interface SrdClassFeature {
  id: string;
  classId: string;
  subclassName: string | null;
  name: string;
  level: number;
  description: string | null;
  hasUses: boolean;
  usesFormula: string | null;
  recharge: string;
}

export function listClassFeatures(
  classId: string,
  opts?: { level?: number },
): Promise<{ features: SrdClassFeature[] }> {
  const params = new URLSearchParams();
  if (opts?.level !== undefined) params.set('level', String(opts.level));
  const qs = params.toString();
  return apiFetch<{ features: SrdClassFeature[] }>(
    `/srd/classes/${classId}/features${qs ? `?${qs}` : ''}`,
  );
}

// ── Subclasses ────────────────────────────────────────────────────────────────

export interface SrdSubclass {
  id: string;
  classId: string;
  name: string;
  description: string | null;
  subclassLevel: number;
}

export function listSubclasses(classId: string): Promise<{ subclasses: SrdSubclass[] }> {
  return apiFetch<{ subclasses: SrdSubclass[] }>(`/srd/classes/${classId}/subclasses`);
}

// ── Monsters ─────────────────────────────────────────────────────────────────

export interface SrdMonsterQuery {
  search?: string;
  cr?: string;
  type?: string;
  page?: number;
  limit?: number;
}

export function listMonsters(query?: SrdMonsterQuery): Promise<SrdMonsterListResponse> {
  const params = new URLSearchParams();
  if (query) {
    if (query.search) params.set('search', query.search);
    if (query.cr) params.set('cr', query.cr);
    if (query.type) params.set('type', query.type);
    if (query.page !== undefined) params.set('page', String(query.page));
    if (query.limit !== undefined) params.set('limit', String(query.limit));
  }
  const qs = params.toString();
  return apiFetch<SrdMonsterListResponse>(`/srd/monsters${qs ? `?${qs}` : ''}`);
}

export function getMonster(id: string): Promise<SrdMonsterResponse> {
  return apiFetch<SrdMonsterResponse>(`/srd/monsters/${id}`);
}
