// ---------------------------------------------------------------------------
// LanguagesReference — Static reference table for D&D 5e languages
//
// Collapsible categories: Standard, Exotic, Secret.
// No API calls — pure static display.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';

interface Language {
  name: string;
  speakers: string;
  script: string;
}

interface LanguageCategory {
  id: string;
  label: string;
  color: string;
  languages: Language[];
}

const CATEGORIES: LanguageCategory[] = [
  {
    id: 'standard',
    label: 'Standard Languages',
    color: '#60a5fa',
    languages: [
      { name: 'Common', speakers: 'Humans, most civilized races', script: 'Common' },
      { name: 'Dwarvish', speakers: 'Dwarves', script: 'Dwarvish' },
      { name: 'Elvish', speakers: 'Elves', script: 'Elvish' },
      { name: 'Giant', speakers: 'Ogres, Giants', script: 'Dwarvish' },
      { name: 'Gnomish', speakers: 'Gnomes', script: 'Dwarvish' },
      { name: 'Goblin', speakers: 'Goblinoids', script: 'Dwarvish' },
      { name: 'Halfling', speakers: 'Halflings', script: 'Common' },
      { name: 'Orc', speakers: 'Orcs', script: 'Dwarvish' },
    ],
  },
  {
    id: 'exotic',
    label: 'Exotic Languages',
    color: '#a78bfa',
    languages: [
      { name: 'Abyssal', speakers: 'Demons', script: 'Infernal' },
      { name: 'Celestial', speakers: 'Celestials', script: 'Celestial' },
      { name: 'Draconic', speakers: 'Dragons, Dragonborn', script: 'Draconic' },
      { name: 'Deep Speech', speakers: 'Aboleths, Cloakers', script: '—' },
      { name: 'Infernal', speakers: 'Devils', script: 'Infernal' },
      { name: 'Primordial', speakers: 'Elementals', script: 'Dwarvish' },
      { name: 'Sylvan', speakers: 'Fey creatures', script: 'Elvish' },
      { name: 'Undercommon', speakers: 'Underdark traders', script: 'Elvish' },
    ],
  },
  {
    id: 'secret',
    label: 'Secret Languages',
    color: '#f87171',
    languages: [
      { name: 'Druidic', speakers: 'Druids (class feature)', script: 'Druidic' },
      { name: "Thieves' Cant", speakers: 'Rogues (class feature)', script: '—' },
    ],
  },
];

export function LanguagesReference() {
  const [openSections, setOpenSections] = useState<Set<string>>(
    () => new Set(CATEGORIES.map((c) => c.id)),
  );

  const toggle = useCallback((id: string) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  return (
    <div className="flex flex-col h-full overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)]">
      <div className="px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">Languages Reference</h3>
      </div>

      <div className="flex-1 overflow-y-auto">
        {CATEGORIES.map((cat) => (
          <div key={cat.id} className="border-b border-[var(--color-border)]">
            <button
              type="button"
              onClick={() => toggle(cat.id)}
              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--color-bg-hover)] transition-colors"
              style={{ color: cat.color }}
            >
              <svg viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4 shrink-0 transition-transform duration-200" style={{ transform: openSections.has(cat.id) ? 'rotate(90deg)' : 'rotate(0deg)' }}>
                <path fillRule="evenodd" d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z" clipRule="evenodd" />
              </svg>
              <span>{cat.label}</span>
              <span className="ml-auto text-xs font-normal opacity-60">{cat.languages.length}</span>
            </button>

            {openSections.has(cat.id) && (
              <div className="px-3 pb-2">
                <div className="grid grid-cols-[1fr_1fr_auto] gap-x-3 gap-y-0.5 text-xs">
                  <div className="font-semibold text-[var(--color-text-secondary)] pb-1">Language</div>
                  <div className="font-semibold text-[var(--color-text-secondary)] pb-1">Typical Speakers</div>
                  <div className="font-semibold text-[var(--color-text-secondary)] pb-1">Script</div>
                  {cat.languages.map((lang) => (
                    <>
                      <div key={`${lang.name}-name`} className="text-[var(--color-text-primary)] font-medium">{lang.name}</div>
                      <div key={`${lang.name}-speakers`} className="text-[var(--color-text-secondary)]">{lang.speakers}</div>
                      <div key={`${lang.name}-script`} className="text-[var(--color-text-secondary)]">{lang.script}</div>
                    </>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
