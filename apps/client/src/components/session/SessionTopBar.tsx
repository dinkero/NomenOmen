// ---------------------------------------------------------------------------
// SessionTopBar — refined DM command bar for the VTT session
//
// Design: Ultra-clean 44px bar with three zones:
//   Left  → Campaign · Map (click-to-switch) · Session state
//   Center → Icon-pill tool group (Tokens / Grid / Bestiary / Rests)
//   Right  → Leave button only
//
// Removed: DM badge (redundant), grid info strip (moved to Grid btn tooltip),
// "Live" indicator (redundant with session controls), settings button (unused).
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

// ── Icons ─────────────────────────────────────────────────────────────────────

function MapIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
      <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
      <line x1="9" y1="3" x2="9" y2="18" />
      <line x1="15" y1="6" x2="15" y2="21" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg viewBox="0 0 10 6" fill="currentColor" className="stb-chevron-svg">
      <path d="M0 0l5 6 5-6z" />
    </svg>
  );
}

function LeaveIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function TokensIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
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
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="stb-icon">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  );
}

function CampfireIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
      <path d="M12 2C10 5 8 7 8 10a4 4 0 0 0 8 0c0-3-2-5-4-8z" />
      <path d="M4 20h16" />
      <path d="M8 20l2-6" />
      <path d="M16 20l-2-6" />
      <path d="M12 14v6" />
    </svg>
  );
}

function BestiaryIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
      <circle cx="12" cy="10" r="5" />
      <path d="M9 15v3h6v-3" />
      <path d="M10 10h.01M14 10h.01" />
      <path d="M10 13s.5 1 2 1 2-1 2-1" />
    </svg>
  );
}

function SettingsIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="stb-icon">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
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

// ── Tool definition ───────────────────────────────────────────────────────────

interface ToolDef {
  id: OverlayPanelId | 'short-rest' | 'long-rest';
  icon: ReactNode;
  label: string;
  color: string;
  /** Panel ID — if set, this is a toggle-panel tool. Otherwise it's an action. */
  panelId?: OverlayPanelId;
}

// ── Component ─────────────────────────────────────────────────────────────────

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
  const [leaving, setLeaving] = useState(false);
  const [mapDropOpen, setMapDropOpen] = useState(false);
  const [restConfirm, setRestConfirm] = useState<RestType | null>(null);
  const [hoveredTool, setHoveredTool] = useState<string | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const mapDropRef = useRef<HTMLDivElement | null>(null);

  // Tray anchor refs
  const tokenBtnRef = useRef<HTMLButtonElement | null>(null);
  const gridBtnRef = useRef<HTMLButtonElement | null>(null);
  const bestiaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const [tokenTrayLeft, setTokenTrayLeft] = useState<number | null>(null);
  const [gridTrayLeft, setGridTrayLeft] = useState<number | null>(null);
  const [bestiaryTrayLeft, setBestiaryTrayLeft] = useState<number | null>(null);

  const tokensOpen = !!(session.isDm && openPanels?.has('tokens') && tokenPanel);
  const gridOpen = !!(session.isDm && openPanels?.has('grid') && gridPanel);
  const bestiaryOpen = !!(session.isDm && openPanels?.has('bestiary') && bestiaryPanel);

  const handleRestConfirm = () => {
    if (restConfirm === 'long') onLongRestAll?.();
    else if (restConfirm === 'short') onShortRestAll?.();
    setRestConfirm(null);
  };

  const handleBack = () => {
    setLeaving(true);
    setTimeout(() => {
      navigate(`/campaigns/${session.campaignId}`, { replace: true });
    }, 220);
  };

  // Close map dropdown when clicking outside
  useEffect(() => {
    if (!mapDropOpen) return;
    const handler = (e: MouseEvent) => {
      if (mapDropRef.current && !mapDropRef.current.contains(e.target as Node)) {
        setMapDropOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [mapDropOpen]);

  // Tray position anchoring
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

  const selectedMapName = maps?.find((m) => m.id === session.mapId)?.name ?? session.mapName;
  const hasMultipleMaps = session.isDm && maps && maps.length > 1 && onMapChange;

  // Build grid tooltip for the grid button
  const gridTooltip = dmMapInfo
    ? `Grid ${dmMapInfo.gridWidth}×${dmMapInfo.gridHeight} · ${dmMapInfo.gridCellPx}px · ${dmMapInfo.tokenCount} token${dmMapInfo.tokenCount !== 1 ? 's' : ''}${dmMapInfo.gridEditing ? ' · Editing' : ''}`
    : 'Grid';

  // Build tool definitions
  const tools: ToolDef[] = [];
  if (session.isDm && onTogglePanel && openPanels) {
    tools.push({ id: 'tokens', icon: <TokensIcon />, label: 'Tokens', color: '#f59e0b', panelId: 'tokens' });
    tools.push({ id: 'grid', icon: <GridIconTop />, label: gridTooltip, color: '#60a5fa', panelId: 'grid' });
    if (bestiaryPanel) {
      tools.push({ id: 'bestiary', icon: <BestiaryIcon />, label: 'Bestiary', color: '#e05252', panelId: 'bestiary' });
    }
    if (onShortRestAll) {
      tools.push({ id: 'short-rest', icon: <CampfireIcon />, label: 'Short Rest', color: '#f97316' });
    }
    if (onLongRestAll) {
      tools.push({ id: 'long-rest', icon: <MoonIcon />, label: 'Long Rest', color: '#818cf8' });
    }
  }

  const handleToolClick = (tool: ToolDef) => {
    if (tool.panelId && onTogglePanel) {
      onTogglePanel(tool.panelId);
    } else if (tool.id === 'short-rest') {
      setRestConfirm('short');
    } else if (tool.id === 'long-rest') {
      setRestConfirm('long');
    }
  };

  const isToolActive = (tool: ToolDef) => {
    return tool.panelId ? openPanels?.has(tool.panelId) ?? false : false;
  };

  return (
    <>
      <header ref={headerRef} className={`stb ${leaving ? 'stb--leaving' : ''}`}>
        {/* ── Left: Identity + Session state ──────────────────────────── */}
        <div className="stb-left">
          {/* Campaign name as small label */}
          <span className="stb-campaign">{session.campaignName}</span>

          {/* Thin separator dot */}
          <span className="stb-dot" />

          {/* Map name — clickable if DM has multiple maps */}
          {hasMultipleMaps ? (
            <div ref={mapDropRef} className="stb-map-trigger-wrap">
              <button
                type="button"
                className={`stb-map-trigger ${mapDropOpen ? 'stb-map-trigger--open' : ''}`}
                onClick={() => setMapDropOpen(!mapDropOpen)}
                title="Switch map"
              >
                <MapIcon />
                <span className="stb-map-name">{selectedMapName || 'No Map'}</span>
                <ChevronIcon />
              </button>

              {/* Dropdown */}
              {mapDropOpen && (
                <div className="stb-map-dropdown">
                  <div className="stb-map-dropdown-label">Switch Map</div>
                  {maps!.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`stb-map-dropdown-item ${m.id === session.mapId ? 'stb-map-dropdown-item--active' : ''}`}
                      onClick={() => {
                        onMapChange!(m.id);
                        setMapDropOpen(false);
                      }}
                    >
                      <MapIcon />
                      <span>{m.name}</span>
                      {m.id === session.mapId && <span className="stb-map-check">&#10003;</span>}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="stb-map-dropdown-item stb-map-dropdown-item--none"
                    onClick={() => {
                      onMapChange!(null);
                      setMapDropOpen(false);
                    }}
                  >
                    <span className="stb-map-none-dash">—</span>
                    <span>No Map</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <span className="stb-map-static">
              <MapIcon />
              <span className="stb-map-name">{selectedMapName || 'No Map'}</span>
            </span>
          )}

          {/* Session state indicator (DM) */}
          {session.isDm && (onSessionStart || onSessionEnd) && (
            <>
              <span className="stb-dot" />
              {sessionActive ? (
                <button
                  type="button"
                  className="stb-session-btn stb-session-btn--end"
                  onClick={onSessionEnd}
                  title="End session — clears chat history"
                >
                  <span className="stb-session-orb stb-session-orb--live" />
                  <span className="hidden sm:inline">End</span>
                </button>
              ) : (
                <button
                  type="button"
                  className="stb-session-btn stb-session-btn--start"
                  onClick={onSessionStart}
                  title="Start session — players will be notified"
                >
                  <span className="stb-session-orb stb-session-orb--idle" />
                  <span className="hidden sm:inline">Start</span>
                </button>
              )}
            </>
          )}

          {/* Session status badge (Player) */}
          {!session.isDm && (
            <>
              <span className="stb-dot" />
              <div
                className={`stb-player-badge ${sessionActive ? 'stb-player-badge--active' : 'stb-player-badge--waiting'}`}
                title={
                  sessionActive
                    ? sessionStartedAt
                      ? `Session started at ${new Date(sessionStartedAt).toLocaleTimeString()}`
                      : 'Session active'
                    : 'Waiting for DM to start the session'
                }
              >
                <span className="stb-session-orb stb-session-orb--badge" />
                <span className="hidden sm:inline">
                  {sessionActive ? 'Active' : 'Waiting'}
                </span>
              </div>
            </>
          )}
        </div>

        {/* ── Center: DM tool pill group ───────────────────────────────── */}
        {tools.length > 0 && (
          <div className="stb-tools" aria-label="DM tools">
            {tools.map((tool) => {
              const active = isToolActive(tool);
              return (
                <div key={tool.id} className="stb-tool-wrap">
                  <button
                    ref={
                      tool.panelId === 'tokens' ? tokenBtnRef :
                      tool.panelId === 'grid' ? gridBtnRef :
                      tool.panelId === 'bestiary' ? bestiaryBtnRef :
                      undefined
                    }
                    type="button"
                    className={`stb-tool ${active ? 'stb-tool--active' : ''}`}
                    style={{ '--tc': tool.color } as CSSProperties}
                    onClick={() => handleToolClick(tool)}
                    onMouseEnter={() => setHoveredTool(tool.id)}
                    onMouseLeave={() => setHoveredTool(null)}
                    title={tool.label}
                    aria-pressed={active}
                  >
                    {tool.icon}
                    {/* Grid editing indicator */}
                    {tool.panelId === 'grid' && dmMapInfo?.gridEditing && (
                      <span className="stb-tool-editing-dot" />
                    )}
                  </button>
                  {/* Tooltip on hover */}
                  {hoveredTool === tool.id && (
                    <div className="stb-tool-tip">{tool.label}</div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Right: Leave ────────────────────────────────────────────── */}
        <div className="stb-right">
          {/* DM grid info — compact, only shown on large screens */}
          {session.isDm && dmMapInfo && (
            <span className="stb-grid-info hidden lg:inline">
              {dmMapInfo.gridWidth}×{dmMapInfo.gridHeight} · {dmMapInfo.tokenCount} tkn
            </span>
          )}

          {onSettingsClick && (
            <button
              type="button"
              className="stb-icon-btn"
              onClick={onSettingsClick}
              title="Settings"
            >
              <SettingsIcon />
            </button>
          )}

          <button
            type="button"
            className={`stb-leave ${leaving ? 'stb-leave--out' : ''}`}
            onClick={handleBack}
            title="Leave session"
          >
            <LeaveIcon />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>

        {/* ── Tray zones ──────────────────────────────────────────────── */}
        {tokensOpen && (
          <div className="stb-tray">
            <div className="stb-tray-anchor" style={tokenTrayLeft !== null ? { left: `${tokenTrayLeft}px` } : undefined}>
              {tokenPanel}
            </div>
          </div>
        )}
        {gridOpen && (
          <div className="stb-tray">
            <div className="stb-tray-anchor" style={gridTrayLeft !== null ? { left: `${gridTrayLeft}px` } : undefined}>
              {gridPanel}
            </div>
          </div>
        )}
        {bestiaryOpen && (
          <div className="stb-tray">
            <div className="stb-tray-anchor" style={bestiaryTrayLeft !== null ? { left: `${bestiaryTrayLeft}px` } : undefined}>
              {bestiaryPanel}
            </div>
          </div>
        )}
      </header>

      {/* Rest confirmation modal */}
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
