// ---------------------------------------------------------------------------
// SessionTopBar — top bar for the VTT game session — Milestones 3-4
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { SessionInfo } from './types';
import type { GameMap } from '../../types';

interface SessionTopBarProps {
  session: SessionInfo;
  /** Full list of campaign maps — shown in the DM map selector. */
  maps?: GameMap[];
  /** Called when the DM selects a different active map. */
  onMapChange?: (mapId: string | null) => void;
  /** Called when the settings button is clicked. */
  onSettingsClick?: () => void;
}

/** Compact badge used in the top bar. */
function Badge({ label, value }: { label: string; value: string }) {
  return (
    <span className="hidden items-center gap-1 text-xs text-[var(--color-text-muted)] sm:flex">
      <span className="text-[var(--color-text-muted)] opacity-60">{label}</span>
      <span className="font-medium text-[var(--color-text)]">{value}</span>
    </span>
  );
}

export function SessionTopBar({
  session,
  maps,
  onMapChange,
  onSettingsClick,
}: SessionTopBarProps) {
  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-3">
      {/* ── Left: back link + names ─────────────────────────────────────── */}
      <div className="flex min-w-0 items-center gap-3">
        <Link
          to={`/campaigns/${session.campaignId}`}
          className="shrink-0 rounded border border-[var(--color-border)] px-2 py-1 text-xs transition hover:bg-[var(--color-surface-alt)]"
          title="Back to campaign"
        >
          ←
        </Link>

        {/* Campaign name */}
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-xs text-[var(--color-text-muted)]">
            {session.campaignName}
          </span>
          <span className="truncate text-sm font-semibold leading-tight">
            {session.mapName}
          </span>
        </div>

        {/* Separator */}
        <span className="hidden h-5 w-px bg-[var(--color-border)] sm:block" />

        {/* Role badge */}
        <Badge label="Role:" value={session.isDm ? 'DM' : 'Player'} />

        {/* DM-only: active map selector */}
        {session.isDm && maps && maps.length > 0 && onMapChange && (
          <>
            <span className="hidden h-5 w-px bg-[var(--color-border)] sm:block" />
            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="text-[10px] text-[var(--color-text-muted)]">Map:</span>
              <select
                value={session.mapId ?? ''}
                onChange={(e) => onMapChange(e.target.value || null)}
                className="rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
                title="Change active map"
              >
                <option value="">— None —</option>
                {maps.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </div>

      {/* ── Right: actions ─────────────────────────────────────────────── */}
      <div className="flex shrink-0 items-center gap-2">
        {/* Online indicator — placeholder count */}
        <span className="hidden items-center gap-1 text-xs text-green-400 sm:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
          Online
        </span>

        {onSettingsClick && (
          <button
            onClick={onSettingsClick}
            title="Session settings"
            className="flex h-7 w-7 items-center justify-center rounded border border-[var(--color-border)] text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
          >
            ⚙
          </button>
        )}
      </div>
    </header>
  );
}
