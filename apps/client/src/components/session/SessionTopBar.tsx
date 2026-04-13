// ---------------------------------------------------------------------------
// SessionTopBar — slim top bar overlay for the VTT game session — Redesigned
//
// Glassmorphism panel with animated status indicators, role badges,
// and polished map selector. A "Leave Session" back button sits top-right.
// ---------------------------------------------------------------------------

import { useState, useEffect, type CSSProperties } from 'react';
import { useNavigate } from 'react-router';
import type { SessionInfo, OverlayPanelId } from './types';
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
  maps?: GameMap[];
  onMapChange?: (mapId: string | null) => void;
  onSettingsClick?: () => void;
  dmMapInfo?: DmMapInfo;
  openPanels?: Set<OverlayPanelId>;
  onTogglePanel?: (id: OverlayPanelId) => void;
}

function MapIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
      <line x1="9" y1="3" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="21" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function LeaveIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function TokensIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
    >
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="3" x2="12" y2="8" />
      <line x1="12" y1="16" x2="12" y2="21" />
      <line x1="3" y1="12" x2="8" y2="12" />
      <line x1="16" y1="12" x2="21" y2="12" />
    </svg>
  );
}

function GridIconTop() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      className="h-3.5 w-3.5"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
    </svg>
  );
}

export function SessionTopBar({
  session,
  maps,
  onMapChange,
  onSettingsClick,
  dmMapInfo,
  openPanels,
  onTogglePanel,
}: SessionTopBarProps) {
  const navigate = useNavigate();
  const [pulse, setPulse] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Subtle online pulse every 4s
  useEffect(() => {
    const t = setInterval(() => {
      setPulse(true);
      setTimeout(() => setPulse(false), 600);
    }, 4000);
    return () => clearInterval(t);
  }, []);

  const handleBack = () => {
    setLeaving(true);
    setTimeout(() => {
      navigate(`/campaigns/${session.campaignId}`, { replace: true });
    }, 220);
  };

  const selectedMapName = maps?.find((m) => m.id === session.mapId)?.name ?? session.mapName;

  return (
    <header className="session-topbar">
      {/* ── Left cluster ─────────────────────────────────────────────── */}
      <div className="session-topbar-left">
        {/* Campaign / map title */}
        <div className="session-topbar-titles">
          <span className="session-topbar-campaign">{session.campaignName}</span>
          <span className="session-topbar-mapname">
            <MapIcon />
            {selectedMapName || '—'}
          </span>
        </div>

        {/* Vertical divider */}
        <div className="session-topbar-sep" />

        {/* Role badge */}
        {session.isDm ? (
          <span className="session-topbar-badge session-topbar-badge--dm">
            <span className="session-topbar-badge-orb session-topbar-badge-orb--dm" />
            Dungeon Master
          </span>
        ) : (
          <span className="session-topbar-badge session-topbar-badge--player">
            <span className="session-topbar-badge-orb session-topbar-badge-orb--player" />
            Player
          </span>
        )}

        {/* DM map selector */}
        {session.isDm && maps && maps.length > 0 && onMapChange && (
          <>
            <div className="session-topbar-sep hidden sm:block" />
            <div className="session-topbar-map-selector hidden sm:flex">
              <span className="session-topbar-map-label">
                <MapIcon />
                Map
              </span>
              <div className="session-topbar-map-select-wrapper">
                <select
                  value={session.mapId ?? ''}
                  onChange={(e) => onMapChange(e.target.value || null)}
                  className="session-topbar-map-select"
                  title="Change active map (DM only)"
                  onFocus={() => setMapOpen(true)}
                  onBlur={() => setMapOpen(false)}
                >
                  <option value="">— None —</option>
                  {maps.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <span
                  className={`session-topbar-map-caret ${mapOpen ? 'session-topbar-map-caret--open' : ''}`}
                >
                  <svg viewBox="0 0 10 6" fill="currentColor" className="h-2 w-2">
                    <path d="M0 0l5 6 5-6z" />
                  </svg>
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* ── Right cluster ─────────────────────────────────────────────── */}
      <div className="session-topbar-right">
        {/* DM tool toggle buttons — Tokens & Grid */}
        {session.isDm && onTogglePanel && openPanels && (
          <>
            <button
              onClick={() => onTogglePanel('tokens')}
              title={`${openPanels.has('tokens') ? 'Close' : 'Open'} Tokens`}
              aria-pressed={openPanels.has('tokens')}
              className={`session-topbar-tool-btn ${openPanels.has('tokens') ? 'session-topbar-tool-btn--active' : ''}`}
              style={
                openPanels.has('tokens')
                  ? ({ '--tool-color': '#f59e0b' } as CSSProperties)
                  : undefined
              }
            >
              <TokensIcon />
              <span className="hidden sm:inline">Tokens</span>
            </button>
            <button
              onClick={() => onTogglePanel('grid')}
              title={`${openPanels.has('grid') ? 'Close' : 'Open'} Grid`}
              aria-pressed={openPanels.has('grid')}
              className={`session-topbar-tool-btn ${openPanels.has('grid') ? 'session-topbar-tool-btn--active' : ''}`}
              style={
                openPanels.has('grid')
                  ? ({ '--tool-color': '#60a5fa' } as CSSProperties)
                  : undefined
              }
            >
              <GridIconTop />
              <span className="hidden sm:inline">Grid</span>
            </button>
            <div className="session-topbar-sep" />
          </>
        )}

        {/* DM grid info strip */}
        {session.isDm && dmMapInfo && (
          <div className="session-topbar-dm-info hidden sm:flex">
            <span className="session-topbar-dm-stat">
              <span className="session-topbar-dm-stat-label">Grid</span>
              {dmMapInfo.gridWidth}×{dmMapInfo.gridHeight}
            </span>
            <span className="session-topbar-dm-dot" />
            <span className="session-topbar-dm-stat">
              <span className="session-topbar-dm-stat-label">Cell</span>
              {dmMapInfo.gridCellPx}px
            </span>
            <span className="session-topbar-dm-dot" />
            <span className="session-topbar-dm-stat">
              {dmMapInfo.tokenCount} token{dmMapInfo.tokenCount !== 1 ? 's' : ''}
            </span>
            {dmMapInfo.gridEditing && (
              <>
                <span className="session-topbar-dm-dot" />
                <span className="session-topbar-dm-editing">● Grid Edit</span>
              </>
            )}
          </div>
        )}

        {/* Online status */}
        <div className="session-topbar-status">
          <span
            className={`session-topbar-status-dot ${pulse ? 'session-topbar-status-dot--pulse' : ''}`}
          />
          <span className="session-topbar-status-text hidden sm:inline">Live</span>
        </div>

        {/* Settings */}
        {onSettingsClick && (
          <>
            <div className="session-topbar-sep" />
            <button
              onClick={onSettingsClick}
              title="Session settings"
              className="session-topbar-icon-btn"
            >
              <SettingsIcon />
            </button>
          </>
        )}

        {/* Vertical separator */}
        <div className="session-topbar-sep" />

        {/* ── Leave Session button (top-right) ──────────────────────── */}
        <button
          onClick={handleBack}
          title="Leave session — back to campaign lobby"
          type="button"
          className={`session-topbar-leave ${leaving ? 'session-topbar-leave--leaving' : ''}`}
        >
          <LeaveIcon />
          <span className="hidden sm:inline">Leave</span>
        </button>
      </div>
    </header>
  );
}
