// ---------------------------------------------------------------------------
// LootGenerator — Roll treasure tables for D&D 5e encounters
//
// Uses shared loot rules. Pure client-side rolling — no API calls.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';
import {
  rollIndividualTreasure,
  rollHoardTreasure,
  formatCoins,
  totalGpValue,
} from '@nomenomen/shared';
import type { LootResult } from '@nomenomen/shared';

type TreasureType = 'individual' | 'hoard';
type CoinKey = 'cp' | 'sp' | 'ep' | 'gp' | 'pp';

const CR_OPTIONS = Array.from({ length: 31 }, (_, i) => i);

const COIN_LABELS: { key: CoinKey; label: string; color: string }[] = [
  { key: 'pp', label: 'PP', color: '#e2e8f0' },
  { key: 'gp', label: 'GP', color: '#fbbf24' },
  { key: 'ep', label: 'EP', color: '#a3a3a3' },
  { key: 'sp', label: 'SP', color: '#cbd5e1' },
  { key: 'cp', label: 'CP', color: '#d97706' },
];

export function LootGenerator() {
  const [cr, setCr] = useState(1);
  const [type, setType] = useState<TreasureType>('individual');
  const [result, setResult] = useState<LootResult | null>(null);

  const roll = useCallback(() => {
    const loot = type === 'individual' ? rollIndividualTreasure(cr) : rollHoardTreasure(cr);
    setResult(loot);
  }, [cr, type]);

  return (
    <div className="flex flex-col h-full overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)]">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
          Loot Generator
        </h3>
      </div>

      {/* Controls */}
      <div className="px-3 py-2 space-y-2 border-b border-[var(--color-border)]">
        {/* CR selector */}
        <div className="flex items-center gap-2">
          <label className="text-xs text-[var(--color-text-secondary)] w-20 shrink-0">
            Challenge Rating
          </label>
          <select
            value={cr}
            onChange={(e) => setCr(Number(e.target.value))}
            className="flex-1 rounded bg-[var(--color-bg-elevated)] border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
          >
            {CR_OPTIONS.map((c) => (
              <option key={c} value={c}>CR {c}</option>
            ))}
          </select>
        </div>

        {/* Treasure type */}
        <div className="flex items-center gap-2">
          <label className="text-xs text-[var(--color-text-secondary)] w-20 shrink-0">
            Treasure Type
          </label>
          <div className="flex gap-1">
            {(['individual', 'hoard'] as TreasureType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
                  type === t
                    ? 'bg-[var(--color-accent)] text-white'
                    : 'bg-[var(--color-bg-elevated)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)]'
                }`}
              >
                {t === 'individual' ? 'Individual' : 'Hoard'}
              </button>
            ))}
          </div>
        </div>

        {/* Roll button */}
        <button
          type="button"
          onClick={roll}
          className="w-full rounded bg-[var(--color-accent)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 transition-opacity"
        >
          Roll Treasure
        </button>
      </div>

      {/* Results */}
      <div className="flex-1 overflow-y-auto px-3 py-2">
        {result === null ? (
          <p className="text-xs text-[var(--color-text-secondary)] italic text-center py-4">
            Select CR and type, then roll for treasure.
          </p>
        ) : (
          <div className="space-y-2">
            {/* Coins */}
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--color-text-primary)]">Coins</div>
              <div className="grid grid-cols-5 gap-1">
                {COIN_LABELS.map(({ key, label, color }) => {
                  const value = result[key] as number;
                  return (
                    <div
                      key={key}
                      className="rounded bg-[var(--color-bg-elevated)] px-2 py-1.5 text-center"
                    >
                      <div className="text-[10px] font-medium" style={{ color }}>{label}</div>
                      <div className="text-xs font-bold text-[var(--color-text-primary)]">
                        {value.toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="text-[10px] text-[var(--color-text-secondary)] text-right">
                {formatCoins(result)} ({totalGpValue(result).toFixed(1)} gp equivalent)
              </div>
            </div>

            {/* Gems / Art Objects / Magic Items — placeholder for future */}
            {result.gems.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">Gems</div>
                {result.gems.map((g, i) => (
                  <div key={i} className="text-xs text-[var(--color-text-secondary)] rounded bg-[var(--color-bg-elevated)] px-2 py-1">
                    {g.description} ({g.value} gp)
                  </div>
                ))}
              </div>
            )}

            {result.artObjects.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">Art Objects</div>
                {result.artObjects.map((a, i) => (
                  <div key={i} className="text-xs text-[var(--color-text-secondary)] rounded bg-[var(--color-bg-elevated)] px-2 py-1">
                    {a.description} ({a.value} gp)
                  </div>
                ))}
              </div>
            )}

            {result.magicItems.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--color-text-primary)]">Magic Items</div>
                {result.magicItems.map((m, i) => (
                  <div key={i} className="text-xs text-[var(--color-text-secondary)] rounded bg-[var(--color-bg-elevated)] px-2 py-1">
                    {m}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
