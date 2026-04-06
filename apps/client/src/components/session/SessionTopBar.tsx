// ---------------------------------------------------------------------------
// SessionTopBar — slim top bar overlay for the VTT game session — Phase 2
//
// Rendered as `absolute` positioned at the top of the map viewport container
// so the PixiJS canvas fills the full viewport height behind it.
// Backdrop-blur and semi-transparent background keep it legible over the map.
// ---------------------------------------------------------------------------

import { useNavigate } from 'react-router';
import type { SessionInfo } from './types';
import type { GameMap } from '../../types';

/** DM diagnostic stats shown in the top bar. */
export interface DmMapInfo {
  gridWidth: number;
  gridHeight: number;
  gridCellPx: number;
  gridOffsetX: number;
  gridOffsetY: number;
  tokenCount: number;
  gridEditing: boolean;
}

interface SessionTopBarProps {
  session: SessionInfo;
  /** Full list of campaign maps — shown in the DM map selector. */
  maps?: GameMap[];
  /** Called when the DM selects a different active map. */
  onMapChange?: (mapId: string | null) => void;
  /** Called when the settings button is clicked. */
  onSettingsClick?: () => void;
  /** DM-only diagnostic info shown in the top bar. */
  dmMapInfo?: DmMapInfo;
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
  dmMapInfo,
}: SessionTopBarProps) {
  const navigate = useNavigate();

  // Use navigate() instead of <Link> so the navigation is programmatic.
  // `replace: true` replaces the current history entry so the browser Back
  // button doesn't loop back into the session, and ensures React Router
  // performs a clean route transition (unmounts MapPage, mounts CampaignPage).
  const handleBack = () => {
    navigate(`/campaigns/${session.campaignId}`, { replace: true });
  };

  return (
    <header className="absolute left-0 right-0 top-0 z-20 flex h-11 items-center justify-between gap-3 border-b border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-90 px-3 backdrop-blur-sm">
      {/* ── Left: back button + names ──────────────────────────────────── */}
      <div className="flex min-w-0 items-center gap-3">
        <button
          onClick={handleBack}
          className="shrink-0 rounded border border-[var(--color-border)] px-2 py-1 text-xs transition hover:bg-[var(--color-surface-alt)]"
          title="Back to campaign"
          type="button"
        >
          ←
        </button>

        {/* Campaign + map name */}
        <div className="flex min-w-0 flex-col">
          <span className="truncate text-[10px] text-[var(--color-text-muted)]">
            {session.campaignName}
          </span>
          <span className="truncate text-xs font-semibold leading-tight">{session.mapName}</span>
        </div>

        {/* Separator */}
        <span className="hidden h-5 w-px bg-[var(--color-border)] sm:block" />

        {/* Role badge — DM gets a highlighted indicator */}
        {session.isDm ? (
          <span className="hidden shrink-0 items-center gap-1 sm:flex">
            <span className="rounded bg-amber-500 bg-opacity-20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-100">
              DM
            </span>
          </span>
        ) : (
          <Badge label="Role:" value="Player" />
        )}

        {/* DM-only: active map selector — moved here for quick access */}
        {session.isDm && maps && maps.length > 0 && onMapChange && (
          <>
            <span className="hidden h-5 w-px bg-[var(--color-border)] sm:block" />
            <div className="hidden items-center gap-1.5 sm:flex">
              <span className="text-[10px] text-amber-400 opacity-80">⊞ Map:</span>
              <select
                value={session.mapId ?? ''}
                onChange={(e) => onMapChange(e.target.value || null)}
                className="rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-0.5 text-xs text-[var(--color-text)] outline-none focus:border-[var(--color-primary)]"
                title="Change active map (DM only)"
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

      {/* ── Right: DM diagnostic info + status + settings ──────────────── */}
      <div className="flex shrink-0 items-center gap-2">
        {/* DM diagnostic: grid + token info */}
        {session.isDm && dmMapInfo && (
          <div className="hidden items-center gap-2 text-[10px] text-[var(--color-text-muted)] sm:flex">
            <span className="h-4 w-px bg-[var(--color-border)]" />
            <span className="font-medium text-yellow-100 opacity-70">DM</span>
            <span>
              {dmMapInfo.gridWidth}×{dmMapInfo.gridHeight}
            </span>
            <span>cell {dmMapInfo.gridCellPx}px</span>
            {dmMapInfo.gridOffsetX || dmMapInfo.gridOffsetY ? (
              <span>
                offset ({dmMapInfo.gridOffsetX},{dmMapInfo.gridOffsetY})
              </span>
            ) : null}
            <span>
              {dmMapInfo.tokenCount} token{dmMapInfo.tokenCount !== 1 ? 's' : ''}
            </span>
            {dmMapInfo.gridEditing && <span className="text-amber-400">● Grid editing</span>}
          </div>
        )}

        {/* Online indicator */}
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
