// ---------------------------------------------------------------------------
// EncounterBuilder — Main encounter composition UI (Phase E)
//
// Sections: name, party info, monster list, add-monster form,
//           DifficultyMeter, notes/environment, save button.
// Uses analyzeEncounter from @nomenomen/shared for live calculations.
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback } from 'react';
import { analyzeEncounter, crToXp } from '@nomenomen/shared';
import type { EncounterAnalysis } from '@nomenomen/shared';
import { DifficultyMeter } from './DifficultyMeter';
import { MonsterSlot } from './MonsterSlot';
import type { EncounterMonster } from './MonsterSlot';

// ── CR options for the quick-add form ───────────────────────────────────────

const CR_OPTIONS = [
  '0', '1/8', '1/4', '1/2',
  '1', '2', '3', '4', '5', '6', '7', '8', '9', '10',
  '11', '12', '13', '14', '15', '16', '17', '18', '19', '20',
  '21', '22', '23', '24', '25', '26', '27', '28', '29', '30',
];

// ── Props ───────────────────────────────────────────────────────────────────

interface EncounterBuilderProps {
  campaignId: string;
  partyLevels: number[];
  onSave?: (encounter: {
    name: string;
    monsters: EncounterMonster[];
    environment: string;
    notes: string;
    analysis: EncounterAnalysis;
  }) => void;
}

// ── Component ───────────────────────────────────────────────────────────────

export function EncounterBuilder({ campaignId: _campaignId, partyLevels, onSave }: EncounterBuilderProps) {
  // ── State ─────────────────────────────────────────────────────────────────
  const [name, setName] = useState('');
  const [monsters, setMonsters] = useState<EncounterMonster[]>([]);
  const [environment, setEnvironment] = useState('');
  const [notes, setNotes] = useState('');

  // Quick-add form state
  const [addName, setAddName] = useState('');
  const [addCr, setAddCr] = useState('1');

  // ── Live analysis ─────────────────────────────────────────────────────────
  const monsterCRs = useMemo(
    () => monsters.flatMap((m) => Array.from({ length: m.count }, () => m.cr)),
    [monsters],
  );

  const analysis = useMemo(
    () => analyzeEncounter(partyLevels, monsterCRs),
    [partyLevels, monsterCRs],
  );

  // ── Handlers ──────────────────────────────────────────────────────────────
  const handleAddMonster = useCallback(() => {
    const trimmed = addName.trim();
    if (!trimmed) return;

    // Merge if same name+cr already exists
    setMonsters((prev) => {
      const idx = prev.findIndex((m) => m.name === trimmed && m.cr === addCr);
      if (idx >= 0) {
        const existing = prev[idx];
        if (!existing) return prev;
        const updated = [...prev];
        updated[idx] = { ...existing, count: existing.count + 1 };
        return updated;
      }
      return [...prev, { name: trimmed, cr: addCr, count: 1 }];
    });
    setAddName('');
  }, [addName, addCr]);

  const handleUpdateMonster = useCallback((index: number, updated: EncounterMonster) => {
    setMonsters((prev) => prev.map((m, i) => (i === index ? updated : m)));
  }, []);

  const handleRemoveMonster = useCallback((index: number) => {
    setMonsters((prev) => prev.filter((_, i) => i !== index));
  }, []);

  const handleSave = useCallback(() => {
    if (!name.trim() || monsters.length === 0) return;
    onSave?.({ name: name.trim(), monsters, environment, notes, analysis });
  }, [name, monsters, environment, notes, analysis, onSave]);

  const canSave = name.trim().length > 0 && monsters.length > 0;

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Header */}
      <h2 className="text-lg font-semibold" style={{ fontFamily: 'var(--font-display)', color: 'var(--color-gold)' }}>
        Encounter Builder
      </h2>

      {/* Encounter name */}
      <div>
        <label className="mb-1 block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
          Encounter Name
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Ambush at the Bridge"
          className="w-full rounded-lg border px-3 py-2 text-sm outline-none transition-colors focus:border-[var(--color-primary)]"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderColor: 'var(--color-border)',
            color: 'var(--color-text)',
          }}
        />
      </div>

      {/* Party info */}
      <div
        className="rounded-lg border p-3"
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="mb-1 text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
          Party ({partyLevels.length} characters)
        </div>
        <div className="flex flex-wrap gap-1.5">
          {partyLevels.map((level, i) => (
            <span
              key={i}
              className="rounded px-2 py-0.5 font-mono text-xs"
              style={{ backgroundColor: 'var(--color-primary-subtle)', color: 'var(--color-primary-hover)' }}
            >
              Lv {level}
            </span>
          ))}
        </div>
        <div className="mt-2 flex gap-4 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          <span>Easy: {analysis.budget.easy.toLocaleString()}</span>
          <span>Medium: {analysis.budget.medium.toLocaleString()}</span>
          <span>Hard: {analysis.budget.hard.toLocaleString()}</span>
          <span>Deadly: {analysis.budget.deadly.toLocaleString()}</span>
        </div>
      </div>

      {/* Monster list */}
      <div className="space-y-2">
        <div className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
          Monsters ({analysis.monsterCount})
        </div>
        {monsters.length === 0 ? (
          <p className="py-4 text-center text-sm italic" style={{ color: 'var(--color-text-dim)' }}>
            No monsters added yet. Use the form below to add creatures.
          </p>
        ) : (
          <div className="space-y-1.5">
            {monsters.map((m, i) => (
              <MonsterSlot
                key={`${m.name}-${m.cr}-${i}`}
                monster={m}
                onUpdate={(updated) => handleUpdateMonster(i, updated)}
                onRemove={() => handleRemoveMonster(i)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Add monster form */}
      <div
        className="flex flex-wrap items-end gap-2 rounded-lg border p-3"
        style={{ backgroundColor: 'var(--color-surface)', borderColor: 'var(--color-border)' }}
      >
        <div className="min-w-0 flex-1">
          <label className="mb-1 block text-xs" style={{ color: 'var(--color-text-muted)' }}>Name</label>
          <input
            type="text"
            value={addName}
            onChange={(e) => setAddName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddMonster()}
            placeholder="Monster name"
            className="w-full rounded border px-2 py-1.5 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-surface-alt)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          />
        </div>
        <div className="w-24">
          <label className="mb-1 block text-xs" style={{ color: 'var(--color-text-muted)' }}>CR</label>
          <select
            value={addCr}
            onChange={(e) => setAddCr(e.target.value)}
            className="w-full rounded border px-2 py-1.5 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-surface-alt)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          >
            {CR_OPTIONS.map((cr) => (
              <option key={cr} value={cr}>
                CR {cr} ({crToXp(cr).toLocaleString()} XP)
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={handleAddMonster}
          disabled={!addName.trim()}
          className="rounded-lg px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-40"
          style={{
            backgroundColor: 'var(--color-primary)',
            color: '#fff',
          }}
        >
          Add
        </button>
      </div>

      {/* Difficulty meter */}
      {monsters.length > 0 && (
        <DifficultyMeter
          difficulty={analysis.difficulty}
          budget={analysis.budget}
          adjustedXp={analysis.adjustedXp}
        />
      )}

      {/* XP summary */}
      {monsters.length > 0 && (
        <div className="flex gap-4 text-xs" style={{ color: 'var(--color-text-muted)' }}>
          <span>Raw XP: {analysis.totalXp.toLocaleString()}</span>
          <span>Multiplier: ×{analysis.multiplier}</span>
          <span>Adjusted: {analysis.adjustedXp.toLocaleString()}</span>
        </div>
      )}

      {/* Environment & Notes */}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
            Environment
          </label>
          <textarea
            value={environment}
            onChange={(e) => setEnvironment(e.target.value)}
            placeholder="Terrain, lighting, hazards..."
            rows={3}
            className="w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
            DM Notes / Tactics
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Tactics, triggers, rewards..."
            rows={3}
            className="w-full resize-none rounded-lg border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-text)',
            }}
          />
        </div>
      </div>

      {/* Save button */}
      <button
        type="button"
        onClick={handleSave}
        disabled={!canSave}
        className="w-full rounded-lg px-4 py-2.5 text-sm font-semibold uppercase tracking-wider transition-colors disabled:opacity-40"
        style={{
          backgroundColor: canSave ? 'var(--color-gold)' : 'var(--color-surface-alt)',
          color: canSave ? '#080b12' : 'var(--color-text-dim)',
        }}
      >
        Save Encounter
      </button>
    </div>
  );
}
