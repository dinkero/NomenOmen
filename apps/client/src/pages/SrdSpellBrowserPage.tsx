// ---------------------------------------------------------------------------
// SrdSpellBrowserPage — browse and search SRD spells — Milestone 2
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { Link } from 'react-router';
import { SPELL_SCHOOLS, CLASS_NAMES } from '@nomenomen/shared';
import type { SrdSpell } from '../types';
import { useSrdSpells } from '../hooks/useSrd';

const LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const LEVEL_LABELS: Record<number, string> = {
  0: 'Cantrip',
  1: '1st',
  2: '2nd',
  3: '3rd',
  4: '4th',
  5: '5th',
  6: '6th',
  7: '7th',
  8: '8th',
  9: '9th',
};

export function SrdSpellBrowserPage() {
  const [search, setSearch] = useState('');
  const [levelFilter, setLevelFilter] = useState<number | undefined>();
  const [schoolFilter, setSchoolFilter] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [concentrationFilter, setConcentrationFilter] = useState<boolean | undefined>();
  const [ritualFilter, setRitualFilter] = useState<boolean | undefined>();
  const [page, setPage] = useState(1);
  const [selectedSpell, setSelectedSpell] = useState<SrdSpell | null>(null);

  const limit = 20;

  const query = useSrdSpells({
    search: search || undefined,
    level: levelFilter,
    school: schoolFilter || undefined,
    class: classFilter || undefined,
    concentration: concentrationFilter,
    ritual: ritualFilter,
    page,
    limit,
  });

  const spells = query.data?.spells ?? [];
  const total = query.data?.total ?? 0;
  const totalPages = Math.ceil(total / limit);

  const resetFilters = () => {
    setSearch('');
    setLevelFilter(undefined);
    setSchoolFilter('');
    setClassFilter('');
    setConcentrationFilter(undefined);
    setRitualFilter(undefined);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Spell Browser</h1>
          <p className="text-sm text-[var(--color-text-muted)]">
            Browse D&amp;D 5e SRD spells
          </p>
        </div>
        <Link
          to="/"
          className="text-sm text-[var(--color-text-muted)] hover:text-[var(--color-text)]"
        >
          ← Dashboard
        </Link>
      </div>

      <div className="flex gap-4">
        {/* Filters sidebar */}
        <aside className="w-52 shrink-0 space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              Search
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Spell name…"
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--color-primary)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              Level
            </label>
            <select
              value={levelFilter ?? ''}
              onChange={(e) => {
                setLevelFilter(
                  e.target.value === '' ? undefined : Number(e.target.value),
                );
                setPage(1);
              }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]"
            >
              <option value="">All levels</option>
              {LEVELS.map((l) => (
                <option key={l} value={l}>
                  {LEVEL_LABELS[l]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              School
            </label>
            <select
              value={schoolFilter}
              onChange={(e) => {
                setSchoolFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]"
            >
              <option value="">All schools</option>
              {SPELL_SCHOOLS.map((s) => (
                <option key={s} value={s} className="capitalize">
                  {s.charAt(0).toUpperCase() + s.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--color-text-muted)] mb-1 uppercase tracking-wide">
              Class
            </label>
            <select
              value={classFilter}
              onChange={(e) => {
                setClassFilter(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-2 py-1.5 text-sm outline-none focus:border-[var(--color-primary)]"
            >
              <option value="">All classes</option>
              {CLASS_NAMES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wide">
              Filters
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={concentrationFilter === true}
                onChange={(e) => {
                  setConcentrationFilter(e.target.checked ? true : undefined);
                  setPage(1);
                }}
              />
              Concentration only
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={ritualFilter === true}
                onChange={(e) => {
                  setRitualFilter(e.target.checked ? true : undefined);
                  setPage(1);
                }}
              />
              Ritual only
            </label>
          </div>

          <button
            onClick={resetFilters}
            className="w-full rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs hover:bg-[var(--color-surface-alt)] transition"
          >
            Reset Filters
          </button>
        </aside>

        {/* Main content */}
        <div className="flex-1 min-w-0 space-y-3">
          {/* Results header */}
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--color-text-muted)]">
              {query.isLoading
                ? 'Loading…'
                : `${total} spell${total !== 1 ? 's' : ''} found`}
            </p>
            {totalPages > 1 && (
              <div className="flex items-center gap-2 text-sm">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
                >
                  ‹
                </button>
                <span>
                  {page} / {totalPages}
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="px-2 py-1 rounded border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
                >
                  ›
                </button>
              </div>
            )}
          </div>

          {/* Spell grid */}
          {query.isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-[var(--color-text-muted)]">Loading spells…</div>
            </div>
          ) : spells.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-[var(--color-text-muted)]">No spells match your filters.</div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {spells.map((spell) => (
                <SpellCard
                  key={spell.id}
                  spell={spell}
                  selected={selectedSpell?.id === spell.id}
                  onClick={() =>
                    setSelectedSpell(
                      selectedSpell?.id === spell.id ? null : spell,
                    )
                  }
                />
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center gap-1 pt-2">
              <button
                onClick={() => setPage(1)}
                disabled={page === 1}
                className="px-2 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
              >
                «
              </button>
              {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
                const p = Math.max(1, Math.min(totalPages - 6, page - 3)) + i;
                return (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={`w-8 h-8 rounded text-xs ${
                      p === page
                        ? 'bg-[var(--color-primary)] text-white'
                        : 'border border-[var(--color-border)] hover:bg-[var(--color-surface-alt)]'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
              <button
                onClick={() => setPage(totalPages)}
                disabled={page === totalPages}
                className="px-2 py-1 rounded border border-[var(--color-border)] text-xs hover:bg-[var(--color-surface-alt)] disabled:opacity-50"
              >
                »
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Spell detail modal */}
      {selectedSpell && (
        <SpellDetailModal
          spell={selectedSpell}
          onClose={() => setSelectedSpell(null)}
        />
      )}
    </div>
  );
}

// ── Spell card ───────────────────────────────────────────────────────────────

function SpellCard({
  spell,
  selected,
  onClick,
}: {
  spell: SrdSpell;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`text-left rounded-lg border p-3 transition w-full ${
        selected
          ? 'border-[var(--color-primary)] bg-[var(--color-primary)]/10'
          : 'border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-primary)]/50 hover:bg-[var(--color-surface-alt)]'
      }`}
    >
      <div className="flex items-start justify-between gap-1">
        <span className="font-medium text-sm">{spell.name}</span>
        <span className="shrink-0 rounded text-[10px] bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[var(--color-text-muted)]">
          {spell.level === 0 ? 'Cantrip' : `Lv ${spell.level}`}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
        {spell.school && (
          <span className="text-[10px] text-[var(--color-text-muted)] capitalize">
            {spell.school}
          </span>
        )}
        {spell.concentration && (
          <span className="rounded text-[10px] bg-blue-900/30 text-blue-300 px-1">C</span>
        )}
        {spell.ritual && (
          <span className="rounded text-[10px] bg-purple-900/30 text-purple-300 px-1">R</span>
        )}
      </div>
      <div className="mt-1 text-xs text-[var(--color-text-muted)] truncate">
        {spell.castingTime} · {spell.range}
      </div>
      {spell.classes.length > 0 && (
        <div className="mt-1 text-[10px] text-[var(--color-text-muted)] truncate">
          {spell.classes.join(', ')}
        </div>
      )}
    </button>
  );
}

// ── Spell detail modal ────────────────────────────────────────────────────────

function SpellDetailModal({
  spell,
  onClose,
}: {
  spell: SrdSpell;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="relative max-w-2xl w-full max-h-[80vh] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[var(--color-text-muted)] hover:text-[var(--color-text)] text-lg"
        >
          ✕
        </button>

        {/* Title + level/school */}
        <div className="mb-4">
          <h2 className="text-xl font-bold">{spell.name}</h2>
          <p className="text-sm text-[var(--color-text-muted)] mt-0.5">
            {spell.level === 0
              ? 'Cantrip'
              : `${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th'][spell.level]}-level`}
            {spell.school ? ` ${spell.school}` : ''}
            {spell.ritual ? ' (ritual)' : ''}
          </p>
        </div>

        {/* Cast time / range / components / duration */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mb-4 text-sm">
          {[
            { label: 'Casting Time', value: spell.castingTime },
            { label: 'Range', value: spell.range },
            {
              label: 'Components',
              value: [
                spell.components,
                spell.material ? `(${spell.material})` : null,
              ]
                .filter(Boolean)
                .join(' '),
            },
            {
              label: 'Duration',
              value: [
                spell.concentration ? 'Concentration, ' : '',
                spell.duration,
              ].join(''),
            },
          ].map(({ label, value }) =>
            value ? (
              <div key={label}>
                <span className="font-semibold text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                  {label}
                </span>
                <p className="text-sm">{value}</p>
              </div>
            ) : null,
          )}
        </div>

        {/* Description */}
        {spell.description && (
          <div className="mb-3 text-sm whitespace-pre-line leading-relaxed">
            {spell.description}
          </div>
        )}

        {/* At higher levels */}
        {spell.higherLevels && (
          <div className="mb-3">
            <p className="font-semibold text-sm text-[var(--color-text-muted)] mb-1">
              At Higher Levels.
            </p>
            <p className="text-sm">{spell.higherLevels}</p>
          </div>
        )}

        {/* Classes */}
        {spell.classes.length > 0 && (
          <div className="mt-3 pt-3 border-t border-[var(--color-border)]">
            <span className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">
              Available to:{' '}
            </span>
            <span className="text-sm">{spell.classes.join(', ')}</span>
          </div>
        )}
      </div>
    </div>
  );
}
