// ---------------------------------------------------------------------------
// DifficultyMeter — Visual encounter difficulty indicator
// Shows difficulty as a colored badge + XP bar relative to budget thresholds
// ---------------------------------------------------------------------------

import type { EncounterBudget, EncounterDifficulty } from '@nomenomen/shared';

// ── Difficulty colours ──────────────────────────────────────────────────────

const DIFFICULTY_COLORS: Record<EncounterDifficulty, { bg: string; text: string; glow: string }> = {
  trivial: { bg: '#374151', text: '#9ca3af', glow: 'rgba(156,163,175,0.2)' },
  easy:    { bg: '#064e3b', text: '#6ee7b7', glow: 'rgba(110,231,183,0.25)' },
  medium:  { bg: '#713f12', text: '#fde047', glow: 'rgba(253,224,71,0.25)' },
  hard:    { bg: '#7c2d12', text: '#fb923c', glow: 'rgba(251,146,60,0.25)' },
  deadly:  { bg: '#7f1d1d', text: '#fca5a5', glow: 'rgba(252,165,165,0.3)' },
};

const DIFFICULTY_LABELS: Record<EncounterDifficulty, string> = {
  trivial: 'Trivial',
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
  deadly: 'Deadly',
};

// ── Props ───────────────────────────────────────────────────────────────────

interface DifficultyMeterProps {
  difficulty: EncounterDifficulty;
  budget: EncounterBudget;
  adjustedXp: number;
}

// ── Component ───────────────────────────────────────────────────────────────

export function DifficultyMeter({ difficulty, budget, adjustedXp }: DifficultyMeterProps) {
  const colors = DIFFICULTY_COLORS[difficulty];
  const maxXp = budget.deadly * 1.5; // allow some overflow beyond deadly
  const fillPct = Math.min(100, (adjustedXp / Math.max(maxXp, 1)) * 100);

  // Threshold markers as percentages
  const thresholds = [
    { label: 'Easy', xp: budget.easy, color: '#6ee7b7' },
    { label: 'Medium', xp: budget.medium, color: '#fde047' },
    { label: 'Hard', xp: budget.hard, color: '#fb923c' },
    { label: 'Deadly', xp: budget.deadly, color: '#fca5a5' },
  ];

  return (
    <div className="space-y-2">
      {/* Badge */}
      <div className="flex items-center justify-between">
        <span
          className="rounded px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider"
          style={{
            backgroundColor: colors.bg,
            color: colors.text,
            boxShadow: `0 0 8px ${colors.glow}`,
          }}
        >
          {DIFFICULTY_LABELS[difficulty]}
        </span>
        <span className="font-mono text-xs" style={{ color: 'var(--color-text-muted)' }}>
          {adjustedXp.toLocaleString()} XP (adjusted)
        </span>
      </div>

      {/* XP bar */}
      <div className="relative h-3 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--color-surface)' }}>
        {/* Fill */}
        <div
          className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
          style={{
            width: `${fillPct}%`,
            backgroundColor: colors.text,
            boxShadow: `0 0 6px ${colors.glow}`,
          }}
        />
        {/* Threshold markers */}
        {thresholds.map((t) => {
          const pct = (t.xp / Math.max(maxXp, 1)) * 100;
          if (pct > 100) return null;
          return (
            <div
              key={t.label}
              className="absolute top-0 h-full w-px opacity-60"
              style={{ left: `${pct}%`, backgroundColor: t.color }}
              title={`${t.label}: ${t.xp.toLocaleString()} XP`}
            />
          );
        })}
      </div>
    </div>
  );
}
