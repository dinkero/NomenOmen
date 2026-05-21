// ---------------------------------------------------------------------------
// DeitiesReference — Deity browser for D&D 5e pantheons
//
// Static data grouped by pantheon. Search/filter by name or domain.
// No API calls — can be wired to content library later.
// ---------------------------------------------------------------------------

import { useState, useMemo, useCallback } from 'react';

interface Deity {
  name: string;
  alignment: string;
  domains: string;
  symbol: string;
}

interface Pantheon {
  id: string;
  label: string;
  color: string;
  deities: Deity[];
}

const PANTHEONS: Pantheon[] = [
  {
    id: 'forgotten-realms',
    label: 'Forgotten Realms',
    color: '#a78bfa',
    deities: [
      { name: 'Tyr', alignment: 'LG', domains: 'Order, War', symbol: 'Balanced scales on a warhammer' },
      { name: 'Helm', alignment: 'LN', domains: 'Life, Light, Twilight', symbol: 'Staring eye on upright gauntlet' },
      { name: 'Mystra', alignment: 'NG', domains: 'Arcana, Knowledge', symbol: 'Circle of seven stars' },
      { name: 'Selune', alignment: 'CG', domains: 'Knowledge, Life, Twilight', symbol: "Pair of eyes surrounded by seven stars" },
      { name: 'Tempus', alignment: 'N', domains: 'War', symbol: 'Upright flaming sword' },
      { name: 'Kelemvor', alignment: 'LN', domains: 'Death, Grave', symbol: 'Upright skeletal arm holding scales' },
      { name: 'Shar', alignment: 'NE', domains: 'Death, Trickery', symbol: 'Black disk with deep purple border' },
      { name: 'Lolth', alignment: 'CE', domains: 'Trickery, War', symbol: 'Spider' },
      { name: 'Chauntea', alignment: 'NG', domains: 'Life, Nature', symbol: 'Sheaf of grain or blooming rose' },
      { name: 'Lathander', alignment: 'NG', domains: 'Life, Light', symbol: 'Road traveling into a sunrise' },
    ],
  },
  {
    id: 'greyhawk',
    label: 'Greyhawk',
    color: '#60a5fa',
    deities: [
      { name: 'Pelor', alignment: 'NG', domains: 'Life, Light', symbol: 'Sun' },
      { name: 'Heironeous', alignment: 'LG', domains: 'War', symbol: 'Lightning bolt' },
      { name: 'St. Cuthbert', alignment: 'LN', domains: 'Knowledge, Order', symbol: 'Circle with a starburst' },
      { name: 'Nerull', alignment: 'NE', domains: 'Death', symbol: 'Skull with a scythe or sickle' },
      { name: 'Vecna', alignment: 'NE', domains: 'Arcana, Knowledge', symbol: 'Hand with eye in the palm' },
      { name: 'Obad-Hai', alignment: 'N', domains: 'Nature, Tempest', symbol: 'Oak leaf and acorn' },
      { name: 'Rao', alignment: 'LG', domains: 'Knowledge, Peace', symbol: 'White heart of wood' },
    ],
  },
  {
    id: 'dragonlance',
    label: 'Dragonlance',
    color: '#fbbf24',
    deities: [
      { name: 'Paladine', alignment: 'LG', domains: 'Life, War', symbol: 'Silver triangle' },
      { name: 'Mishakal', alignment: 'LG', domains: 'Knowledge, Life', symbol: 'Blue infinity sign' },
      { name: 'Takhisis', alignment: 'CE', domains: 'Death, Trickery', symbol: 'Black crescent' },
      { name: 'Gilean', alignment: 'N', domains: 'Knowledge', symbol: 'Open book' },
      { name: 'Chemosh', alignment: 'LE', domains: 'Death', symbol: 'Yellow skull' },
    ],
  },
  {
    id: 'eberron',
    label: 'Eberron (Sovereign Host)',
    color: '#34d399',
    deities: [
      { name: 'Dol Arrah', alignment: 'LG', domains: 'Light, War', symbol: 'Rising sun' },
      { name: 'Boldrei', alignment: 'LG', domains: 'Life', symbol: 'Fire in a stone hearth' },
      { name: 'Olladra', alignment: 'NG', domains: 'Life, Trickery', symbol: 'Domino' },
      { name: 'The Traveler', alignment: 'CN', domains: 'Forge, Knowledge, Trickery', symbol: 'Four crossed bones' },
      { name: 'The Devourer', alignment: 'NE', domains: 'Tempest', symbol: 'Closed bundle of five sharpened bones' },
    ],
  },
];

export function DeitiesReference() {
  const [search, setSearch] = useState('');
  const [openSections, setOpenSections] = useState<Set<string>>(
    () => new Set(PANTHEONS.map((p) => p.id)),
  );

  const toggle = useCallback((id: string) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    if (!q) return PANTHEONS;
    return PANTHEONS.map((p) => ({
      ...p,
      deities: p.deities.filter(
        (d) => d.name.toLowerCase().includes(q) || d.domains.toLowerCase().includes(q),
      ),
    })).filter((p) => p.deities.length > 0);
  }, [search]);

  return (
    <div className="flex flex-col h-full overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)]">
      <div className="px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Deities Reference</h3>
      </div>

      {/* Search */}
      <div className="px-3 py-2 border-b border-[var(--color-border)]">
        <input
          type="text"
          placeholder="Search by name or domain..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded bg-[var(--color-bg-elevated)] border border-[var(--color-border)] px-2 py-1 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-secondary)]"
        />
      </div>

      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <p className="text-xs text-[var(--color-text-secondary)] italic text-center py-4">No matching deities found.</p>
        )}
        {filtered.map((pan) => (
          <div key={pan.id} className="border-b border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => toggle(pan.id)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--color-bg-hover)] transition-colors"
              style={{ color: pan.color }}
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 shrink-0 transition-transform duration-200" style={{ transform: openSections.has(pan.id) ? 'rotate(90deg)' : 'rotate(0deg)' }}>
                <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
              </svg>
              <span>{pan.label}</span>
              <span className="ml-auto text-xs font-normal opacity-60">{pan.deities.length}</span>
            </button>

            {openSections.has(pan.id) && (
              <div className="px-3 pb-2 space-y-1">
                {pan.deities.map((d) => (
                  <div key={d.name} className="rounded px-2 py-1.5 bg-[var(--color-bg-elevated)]">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--color-text-primary)]">{d.name}</span>
                      <span className="text-[10px] px-1 rounded bg-[var(--color-bg-secondary)] text-[var(--color-text-secondary)]">{d.alignment}</span>
                    </div>
                    <div className="text-[10px] text-[var(--color-text-secondary)] mt-0.5">
                      <span className="font-medium">Domains:</span> {d.domains}
                    </div>
                    <div className="text-[10px] text-[var(--color-text-secondary)]">
                      <span className="font-medium">Symbol:</span> {d.symbol}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
