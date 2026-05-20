// ---------------------------------------------------------------------------
// ActionsReference — Quick-reference panel for D&D 5e combat/exploration actions
//
// Pure static data display — no API calls. Each category is collapsible.
// Uses Tailwind + CSS variables consistent with the session UI.
// ---------------------------------------------------------------------------

import { useState, useCallback } from 'react';

// ── Action data ──────────────────────────────────────────────────────────────

interface ActionEntry {
  name: string;
  description: string;
}

interface ActionCategory {
  id: string;
  label: string;
  color: string;
  actions: ActionEntry[];
}

const CATEGORIES: ActionCategory[] = [
  {
    id: 'actions',
    label: 'Actions',
    color: '#a78bfa',
    actions: [
      { name: 'Attack', description: 'Make one melee or ranged attack (more with Extra Attack).' },
      { name: 'Cast a Spell', description: 'Cast a spell with a casting time of 1 action.' },
      { name: 'Dash', description: 'Gain extra movement equal to your speed for this turn.' },
      { name: 'Disengage', description: 'Your movement does not provoke opportunity attacks this turn.' },
      { name: 'Dodge', description: 'Attacks against you have disadvantage; Dex saves have advantage.' },
      { name: 'Help', description: 'Give an ally advantage on their next ability check or attack roll.' },
      { name: 'Hide', description: 'Make a Dexterity (Stealth) check to become hidden.' },
      { name: 'Ready', description: 'Prepare an action to trigger on a specific condition (uses reaction).' },
      { name: 'Search', description: 'Make a Wisdom (Perception) or Intelligence (Investigation) check.' },
      { name: 'Study', description: '(2024) Make an Intelligence check to recall lore about a creature, object, or location.' },
      { name: 'Influence', description: '(2024) Make a Charisma check to alter a creature\'s attitude.' },
      { name: 'Use an Object', description: 'Interact with a second object or use a special object feature.' },
    ],
  },
  {
    id: 'bonus',
    label: 'Bonus Actions',
    color: '#fbbf24',
    actions: [
      { name: 'Two-Weapon Fighting', description: 'When you Attack with a light melee weapon, make one attack with another light weapon in your off hand (no ability modifier to damage unless negative).' },
      { name: 'Class Features', description: 'Many class features use a bonus action (e.g. Cunning Action, Rage, Healing Word, Spiritual Weapon, Misty Step).' },
      { name: 'Bonus Action Spells', description: 'Cast a spell with a casting time of 1 bonus action. You can only cast a cantrip with your action on the same turn.' },
    ],
  },
  {
    id: 'reactions',
    label: 'Reactions',
    color: '#f87171',
    actions: [
      { name: 'Opportunity Attack', description: 'Make one melee attack when a hostile creature you can see leaves your reach.' },
      { name: 'Readied Action', description: 'Execute the action you prepared with the Ready action when the trigger occurs.' },
      { name: 'Cast a Spell', description: 'Cast a reaction spell (e.g. Shield, Counterspell, Absorb Elements).' },
      { name: 'Class Features', description: 'Some class features grant reactions (e.g. Uncanny Dodge, Deflect Missiles, Sentinel feat).' },
    ],
  },
  {
    id: 'free',
    label: 'Free Actions',
    color: '#34d399',
    actions: [
      { name: 'Drop an Item', description: 'Drop a held item to the ground (no action required).' },
      { name: 'Speak', description: 'Utter a brief phrase or sentence during your turn.' },
      { name: 'Object Interaction', description: 'Interact with one object for free (draw a weapon, open a door, pick up an item).' },
    ],
  },
  {
    id: 'movement',
    label: 'Movement',
    color: '#60a5fa',
    actions: [
      { name: 'Move', description: 'Move up to your speed. Can split movement before and after actions.' },
      { name: 'Stand from Prone', description: 'Costs half your movement speed. Provokes opportunity attacks.' },
      { name: 'Crawl', description: 'While prone, every 1 ft of movement costs 1 extra foot.' },
      { name: 'Climb / Swim', description: 'Each foot of climbing or swimming costs 1 extra foot of movement (2 extra in difficult terrain) unless you have a climbing or swimming speed.' },
      { name: 'Difficult Terrain', description: 'Each foot of movement in difficult terrain costs 1 extra foot.' },
      { name: 'Jump', description: 'Long jump: Str score ft (running) or half (standing). High jump: 3 + Str mod ft (running) or half (standing).' },
    ],
  },
];

// ── Chevron icon ─────────────────────────────────────────────────────────────

function ChevronIcon({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-4 w-4 shrink-0 transition-transform duration-200"
      style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}
    >
      <path
        fillRule="evenodd"
        d="M7.21 14.77a.75.75 0 01.02-1.06L11.168 10 7.23 6.29a.75.75 0 111.04-1.08l4.5 4.25a.75.75 0 010 1.08l-4.5 4.25a.75.75 0 01-1.06-.02z"
        clipRule="evenodd"
      />
    </svg>
  );
}

// ── Category section ─────────────────────────────────────────────────────────

interface CategorySectionProps {
  category: ActionCategory;
  isOpen: boolean;
  onToggle: () => void;
}

function CategorySection({ category, isOpen, onToggle }: CategorySectionProps) {
  return (
    <div className="border-b border-[var(--color-border)]">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-semibold hover:bg-[var(--color-bg-hover)] transition-colors"
        style={{ color: category.color }}
      >
        <ChevronIcon open={isOpen} />
        <span>{category.label}</span>
        <span className="ml-auto text-xs font-normal opacity-60">
          {category.actions.length}
        </span>
      </button>

      {isOpen && (
        <div className="px-3 pb-2 space-y-1.5">
          {category.actions.map((action) => (
            <div key={action.name} className="rounded px-2 py-1.5 bg-[var(--color-bg-elevated)]">
              <div className="text-xs font-semibold text-[var(--color-text-primary)]">
                {action.name}
              </div>
              <div className="text-xs text-[var(--color-text-secondary)] leading-snug mt-0.5">
                {action.description}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function ActionsReference() {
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

  const allOpen = openSections.size === CATEGORIES.length;

  const toggleAll = useCallback(() => {
    setOpenSections(allOpen ? new Set() : new Set(CATEGORIES.map((c) => c.id)));
  }, [allOpen]);

  return (
    <div className="flex flex-col h-full overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-bg-primary)]">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)]">
        <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
          Actions Reference
        </h3>
        <button
          type="button"
          onClick={toggleAll}
          className="text-xs text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors"
        >
          {allOpen ? 'Collapse All' : 'Expand All'}
        </button>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto">
        {CATEGORIES.map((cat) => (
          <CategorySection
            key={cat.id}
            category={cat}
            isOpen={openSections.has(cat.id)}
            onToggle={() => toggle(cat.id)}
          />
        ))}
      </div>
    </div>
  );
}
