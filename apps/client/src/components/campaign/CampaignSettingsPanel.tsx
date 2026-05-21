// ---------------------------------------------------------------------------
// CampaignSettingsPanel — DM-only variant rules configuration — Phase D
//
// Accepts settings + onUpdate callback. The actual persistence layer will be
// wired when we update the campaign routes (out of scope for this task).
// ---------------------------------------------------------------------------

import { useCallback } from 'react';
import type { CampaignSettings } from '@nomenomen/shared';

interface Props {
  settings: CampaignSettings;
  onUpdate: (settings: CampaignSettings) => void;
}

/* ── tiny helpers ─────────────────────────────────────────────────────────── */

function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 transition-colors hover:border-[var(--color-primary)]/40">
      <div className="min-w-0">
        <span className="block text-xs font-medium text-[var(--color-text)]">{label}</span>
        <span className="block text-[10px] leading-tight text-[var(--color-text-muted)]">
          {hint}
        </span>
      </div>
      <div className="relative flex-shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <div className="h-5 w-9 rounded-full bg-[var(--color-border)] transition-colors peer-checked:bg-[var(--color-primary)]" />
        <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4" />
      </div>
    </label>
  );
}

function SectionHeader({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="flex items-center gap-2 pt-2 pb-1">
      <span className="text-sm">{icon}</span>
      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        {title}
      </h3>
    </div>
  );
}

/* ── main component ───────────────────────────────────────────────────────── */

export function CampaignSettingsPanel({ settings, onUpdate }: Props) {
  const patch = useCallback(
    (delta: Partial<CampaignSettings>) => onUpdate({ ...settings, ...delta }),
    [settings, onUpdate],
  );

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-primary)]/20 text-xl">
          ⚙
        </div>
        <div>
          <h2 className="text-sm font-semibold text-[var(--color-text)]">Campaign Settings</h2>
          <p className="text-xs text-[var(--color-text-muted)]">
            Variant rules &amp; house rules for this campaign
          </p>
        </div>
      </div>

      {/* ── Combat Rules ──────────────────────────────────────────────── */}
      <SectionHeader icon="⚔" title="Combat Rules" />
      <div className="flex flex-col gap-2">
        <Toggle
          label="Flanking"
          hint="Advantage on melee attacks from opposite sides"
          checked={settings.flanking}
          onChange={(v) => patch({ flanking: v })}
        />
        <Toggle
          label="Massive Damage"
          hint="System Shock when a single hit deals half max HP"
          checked={settings.massiveDamage}
          onChange={(v) => patch({ massiveDamage: v })}
        />
        <Toggle
          label="Lingering Injuries"
          hint="Wounds from massive damage or dropping to 0 HP"
          checked={settings.lingeringInjuries}
          onChange={(v) => patch({ lingeringInjuries: v })}
        />
        <Toggle
          label="Cleaving"
          hint="Excess melee damage carries over to adjacent foes"
          checked={settings.cleaving}
          onChange={(v) => patch({ cleaving: v })}
        />

        {/* Diagonal movement — select */}
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5">
          <label className="mb-1.5 block text-xs font-medium text-[var(--color-text)]">
            Diagonal Movement
          </label>
          <select
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1.5 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]/30"
            value={settings.diagonalMovement}
            onChange={(e) =>
              patch({ diagonalMovement: e.target.value as CampaignSettings['diagonalMovement'] })
            }
          >
            <option value="standard">Standard (5 ft per diagonal)</option>
            <option value="alternating">Alternating (5 / 10 / 5 / 10 ft)</option>
          </select>
        </div>
      </div>

      {/* ── Rest Variant ──────────────────────────────────────────────── */}
      <SectionHeader icon="🏕" title="Rest Variant" />
      <div className="flex flex-col gap-1.5 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
        {(
          [
            ['standard', 'Standard', 'Short rest 1 hr · Long rest 8 hr'],
            ['gritty_realism', 'Gritty Realism', 'Short rest 8 hr · Long rest 7 days'],
            ['epic_heroism', 'Epic Heroism', 'Short rest 5 min · Long rest 1 hr'],
          ] as const
        ).map(([value, label, desc]) => (
          <label
            key={value}
            className="flex cursor-pointer items-center gap-3 rounded px-2 py-1.5 transition-colors hover:bg-[var(--color-surface-alt)]"
          >
            <input
              type="radio"
              name="restVariant"
              className="accent-[var(--color-primary)]"
              checked={settings.restVariant === value}
              onChange={() => patch({ restVariant: value })}
            />
            <div className="min-w-0">
              <span className="block text-xs font-medium text-[var(--color-text)]">{label}</span>
              <span className="block text-[10px] text-[var(--color-text-muted)]">{desc}</span>
            </div>
          </label>
        ))}
      </div>

      {/* ── Magic Rules ───────────────────────────────────────────────── */}
      <SectionHeader icon="✨" title="Magic Rules" />
      <div className="flex flex-col gap-2">
        <Toggle
          label="Spell Points"
          hint="Replace spell slots with a point pool"
          checked={settings.spellPoints}
          onChange={(v) => patch({ spellPoints: v })}
        />
        <Toggle
          label="Hero Points"
          hint="Spendable d6 bonuses for heroic moments"
          checked={settings.heroPoints}
          onChange={(v) => patch({ heroPoints: v })}
        />
      </div>

      {/* ── Character Rules ───────────────────────────────────────────── */}
      <SectionHeader icon="📜" title="Character Rules" />
      <div className="flex flex-col gap-2">
        <Toggle
          label="Feats"
          hint="Allow feats at Ability Score Improvement levels"
          checked={settings.featsEnabled}
          onChange={(v) => patch({ featsEnabled: v })}
        />
        <Toggle
          label="Multiclassing"
          hint="Allow characters to take levels in multiple classes"
          checked={settings.multiclassEnabled}
          onChange={(v) => patch({ multiclassEnabled: v })}
        />

        {/* Encumbrance — select */}
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5">
          <label className="mb-1.5 block text-xs font-medium text-[var(--color-text)]">
            Encumbrance
          </label>
          <select
            className="w-full rounded border border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 py-1.5 text-xs text-[var(--color-text)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--color-primary)]/30"
            value={settings.encumbrance}
            onChange={(e) =>
              patch({ encumbrance: e.target.value as CampaignSettings['encumbrance'] })
            }
          >
            <option value="none">None (no tracking)</option>
            <option value="standard">Standard (STR × 15 lb)</option>
            <option value="variant">Variant (tiered penalties)</option>
          </select>
        </div>
      </div>

      {/* ── 2024 Rules ────────────────────────────────────────────────── */}
      <SectionHeader icon="📖" title="2024 Rules" />
      <Toggle
        label="Use 2024 Rules"
        hint="Master toggle for D&amp;D 2024 rule updates"
        checked={settings.use2024Rules}
        onChange={(v) => patch({ use2024Rules: v })}
      />
    </div>
  );
}
