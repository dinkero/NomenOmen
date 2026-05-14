// ---------------------------------------------------------------------------
// SessionTopBar — slim top bar overlay for the VTT game session — Redesigned
//
// Glassmorphism panel with animated status indicators, role badges,
// and polished map selector. A "Leave Session" back button sits top-right.
// ---------------------------------------------------------------------------

import {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  type CSSProperties,
  type ReactNode,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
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
  tokenPanel?: ReactNode;
  gridPanel?: ReactNode;
  /** Whether a game session is currently active. */
  sessionActive?: boolean;
  /** ISO-8601 timestamp when the session started (shown in player top bar). */
  sessionStartedAt?: string | null;
  /** DM callback: start the game session. */
  onSessionStart?: () => void;
  /** DM callback: end the game session. */
  onSessionEnd?: () => void;
  /** DM callback: trigger Long Rest for all characters. */
  onLongRestAll?: () => void;
  /** DM callback: trigger Short Rest for all characters. */
  onShortRestAll?: () => void;
  /** Bestiary panel content — rendered in a tray below the top bar. */
  bestiaryPanel?: ReactNode;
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

/** Moon icon for Long Rest */
function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

/** Campfire icon for Short Rest */
function CampfireIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <path d="M12 2C10 5 8 7 8 10a4 4 0 0 0 8 0c0-3-2-5-4-8z" />
      <path d="M4 20h16" />
      <path d="M8 20l2-6" />
      <path d="M16 20l-2-6" />
      <path d="M12 14v6" />
    </svg>
  );
}

/** Skull icon for Bestiary */
function BestiaryIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
      <circle cx="12" cy="10" r="5" />
      <path d="M9 15v3h6v-3" />
      <path d="M10 10h.01M14 10h.01" />
      <path d="M10 13s.5 1 2 1 2-1 2-1" />
    </svg>
  );
}

// ── Rest Confirm Modal ────────────────────────────────────────────────────────

type RestType = 'long' | 'short';

interface RestConfirmProps {
  type: RestType;
  onConfirm: () => void;
  onCancel: () => void;
}

function RestConfirmModal({ type, onConfirm, onCancel }: RestConfirmProps) {
  const isLong = type === 'long';
  return (
    <div className="dm-rest-modal-overlay">
      <div className="dm-rest-modal">
        <div className="dm-rest-modal-icon" style={{ color: isLong ? '#818cf8' : '#f97316' }}>
          {isLong ? <MoonIcon /> : <CampfireIcon />}
        </div>
        <h3 className="dm-rest-modal-title">
          {isLong ? 'Long Rest (All)' : 'Short Rest (All)'}
        </h3>
        <div className="dm-rest-modal-effects">
          {isLong ? (
            <ul>
              <li>HP fully restored to maximum</li>
              <li>All spell slots restored</li>
              <li>All class resources recharged</li>
              <li>Long-rest features recharged</li>
              <li>Death saving throws reset</li>
            </ul>
          ) : (
            <ul>
              <li>Short-rest resources recharged</li>
              <li>Warlock pact slots restored</li>
              <li>Short-rest features recharged</li>
              <li>HP recovery requires spending hit dice</li>
            </ul>
          )}
        </div>
        <p className="dm-rest-modal-note">
          This applies to all player characters in the campaign.
        </p>
        <div className="dm-rest-modal-actions">
          <button
            type="button"
            onClick={onConfirm}
            className="dm-rest-modal-confirm"
            style={{ background: isLong ? 'rgba(129,140,248,0.2)' : 'rgba(249,115,22,0.2)', borderColor: isLong ? '#818cf8' : '#f97316', color: isLong ? '#818cf8' : '#f97316' }}
          >
            Confirm {isLong ? 'Long' : 'Short'} Rest
          </button>
          <button type="button" onClick={onCancel} className="dm-rest-modal-cancel">
            Cancel
          </button>
        </div>
      </div>
    </div>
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
  tokenPanel,
  gridPanel,
  sessionActive = false,
  sessionStartedAt,
  onSessionStart,
  onSessionEnd,
  onLongRestAll,
  onShortRestAll,
  bestiaryPanel,
}: SessionTopBarProps) {
  const navigate = useNavigate();
  const [pulse, setPulse] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const headerRef = useRef<HTMLElement | null>(null);
  const tokenBtnRef = useRef<HTMLButtonElement | null>(null);
  const gridBtnRef = useRef<HTMLButtonElement | null>(null);
  const bestiaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const [tokenTrayLeft, setTokenTrayLeft] = useState<number | null>(null);
  const [gridTrayLeft, setGridTrayLeft] = useState<number | null>(null);
  const [bestiaryTrayLeft, setBestiaryTrayLeft] = useState<number | null>(null);
  const [restConfirm, setRestConfirm] = useState<RestType | null>(null);

  const handleRestConfirm = () => {
    if (restConfirm === 'long') onLongRestAll?.();
    else if (restConfirm === 'short') onShortRestAll?.();
    setRestConfirm(null);
  };

  const tokensOpen = !!(session.isDm && openPanels?.has('tokens') && tokenPanel);
  const gridOpen = !!(session.isDm && openPanels?.has('grid') && gridPanel);
  const bestiaryOpen = !!(session.isDm && openPanels?.has('bestiary') && bestiaryPanel);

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

  useLayoutEffect(() => {
    const updateTrayAnchors = () => {
      const headerRect = headerRef.current?.getBoundingClientRect();
      if (!headerRect) {
        setTokenTrayLeft(null);
        setGridTrayLeft(null);
        setBestiaryTrayLeft(null);
        return;
      }

      const tokenRect = tokenBtnRef.current?.getBoundingClientRect();
      const gridRect = gridBtnRef.current?.getBoundingClientRect();
      const bestiaryRect = bestiaryBtnRef.current?.getBoundingClientRect();

      setTokenTrayLeft(tokenRect ? tokenRect.left + tokenRect.width / 2 - headerRect.left : null);
      setGridTrayLeft(gridRect ? gridRect.left + gridRect.width / 2 - headerRect.left : null);
      setBestiaryTrayLeft(bestiaryRect ? bestiaryRect.left + bestiaryRect.width / 2 - headerRect.left : null);
    };

    updateTrayAnchors();
    window.addEventListener('resize', updateTrayAnchors);
    return () => window.removeEventListener('resize', updateTrayAnchors);
  }, [tokensOpen, gridOpen, bestiaryOpen, openPanels]);

  return (
    <>
    <header ref={headerRef} className="session-topbar">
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

      {/* ── Center cluster (DM tools) ─────────────────────────────────── */}
      {session.isDm && onTogglePanel && openPanels && (
        <div className="session-topbar-center-tools" aria-label="Session tools">
          <button
            ref={tokenBtnRef}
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
            ref={gridBtnRef}
            onClick={() => onTogglePanel('grid')}
            title={`${openPanels.has('grid') ? 'Close' : 'Open'} Grid`}
            aria-pressed={openPanels.has('grid')}
            className={`session-topbar-tool-btn ${openPanels.has('grid') ? 'session-topbar-tool-btn--active' : ''}`}
            style={
              openPanels.has('grid') ? ({ '--tool-color': '#60a5fa' } as CSSProperties) : undefined
            }
          >
            <GridIconTop />
            <span className="hidden sm:inline">Grid</span>
          </button>

          {/* ── DM action buttons (bestiary, rests) ─────────────── */}
          {bestiaryPanel && onTogglePanel && (
            <button
              ref={bestiaryBtnRef}
              onClick={() => onTogglePanel('bestiary')}
              title={`${bestiaryOpen ? 'Close' : 'Open'} Bestiary`}
              aria-pressed={bestiaryOpen}
              className={`session-topbar-tool-btn ${bestiaryOpen ? 'session-topbar-tool-btn--active' : ''}`}
              style={
                bestiaryOpen
                  ? ({ '--tool-color': '#e05252' } as CSSProperties)
                  : ({ '--tool-color': '#e05252' } as CSSProperties)
              }
            >
              <BestiaryIcon />
              <span className="hidden sm:inline">Bestiary</span>
            </button>
          )}

          {onShortRestAll && (
            <button
              onClick={() => setRestConfirm('short')}
              title="Short Rest — restore short-rest resources for all characters"
              className="session-topbar-tool-btn"
              style={{ '--tool-color': '#f97316' } as CSSProperties}
            >
              <CampfireIcon />
              <span className="hidden sm:inline">Short Rest</span>
            </button>
          )}

          {onLongRestAll && (
            <button
              onClick={() => setRestConfirm('long')}
              title="Long Rest — fully restore all characters"
              className="session-topbar-tool-btn"
              style={{ '--tool-color': '#818cf8' } as CSSProperties}
            >
              <MoonIcon />
              <span className="hidden sm:inline">Long Rest</span>
            </button>
          )}
        </div>
      )}

      {tokensOpen && (
        <div className="session-topbar-token-tray">
          <div
            className="session-topbar-token-tray-anchor"
            style={tokenTrayLeft !== null ? { left: `${tokenTrayLeft}px` } : undefined}
          >
            {tokenPanel}
          </div>
        </div>
      )}

      {gridOpen && (
        <div className="session-topbar-grid-tray">
          <div
            className="session-topbar-grid-tray-anchor"
            style={gridTrayLeft !== null ? { left: `${gridTrayLeft}px` } : undefined}
          >
            {gridPanel}
          </div>
        </div>
      )}

      {bestiaryOpen && (
        <div className="session-topbar-bestiary-tray">
          <div
            className="session-topbar-bestiary-tray-anchor"
            style={bestiaryTrayLeft !== null ? { left: `${bestiaryTrayLeft}px` } : undefined}
          >
            {bestiaryPanel}
          </div>
        </div>
      )}

      {/* ── Right cluster ─────────────────────────────────────────────── */}
      <div className="session-topbar-right">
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

        {/* ── Session status badge (players) ─────────────────────────── */}
        {!session.isDm && (
          <>
            <div className="session-topbar-sep" />
            <div
              className={`session-topbar-session-badge ${sessionActive ? 'session-topbar-session-badge--active' : 'session-topbar-session-badge--waiting'}`}
              title={
                sessionActive
                  ? sessionStartedAt
                    ? `Session started at ${new Date(sessionStartedAt).toLocaleTimeString()}`
                    : 'Session active'
                  : 'Waiting for DM to start the session'
              }
            >
              <span className="session-topbar-session-dot" />
              <span className="hidden sm:inline">
                {sessionActive ? 'Session Active' : 'Waiting…'}
              </span>
            </div>
          </>
        )}

        {/* ── DM session controls ─────────────────────────────────────── */}
        {session.isDm && (onSessionStart || onSessionEnd) && (
          <>
            <div className="session-topbar-sep" />
            {sessionActive ? (
              <button
                onClick={onSessionEnd}
                title="End the game session — clears chat history"
                type="button"
                className="session-topbar-session-end-btn"
              >
                <span className="session-topbar-session-dot session-topbar-session-dot--active" />
                <span className="hidden sm:inline">End Session</span>
              </button>
            ) : (
              <button
                onClick={onSessionStart}
                title="Start the game session — players will be notified"
                type="button"
                className="session-topbar-session-start-btn"
              >
                <span className="session-topbar-session-dot session-topbar-session-dot--idle" />
                <span className="hidden sm:inline">Start Session</span>
              </button>
            )}
          </>
        )}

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

    {/* Rest confirmation modal — portaled to body to escape header's
        backdrop-filter containing block which clips fixed children */}
    {restConfirm && createPortal(
      <RestConfirmModal
        type={restConfirm}
        onConfirm={handleRestConfirm}
        onCancel={() => setRestConfirm(null)}
      />,
      document.body,
    )}
    </>
  );
}
