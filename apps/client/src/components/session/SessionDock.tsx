// ---------------------------------------------------------------------------
// SessionDock — bottom dock bar for toggling floating overlay panels.
//
// When the Grid panel is open it renders as an inline tray that slides up
// directly above the dock, visually attached — not a separate floating window.
// ---------------------------------------------------------------------------

import { useState, type ReactNode } from 'react';
import type React from 'react';
import type { OverlayPanelId } from './types';

interface SessionDockProps {
  openPanels: Set<OverlayPanelId>;
  onTogglePanel: (id: OverlayPanelId) => void;
  isDm: boolean;
  mapName: string;
  /** When provided and the 'grid' panel is open, renders as a tray above the dock. */
  gridPanel?: ReactNode;
}

interface DockButton {
  id: OverlayPanelId;
  icon: React.ReactNode;
  label: string;
  dmOnly: boolean;
  color: string;
}

function PartyIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

function TokensIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
      <line x1="12" y1="3" x2="12" y2="8" />
      <line x1="12" y1="16" x2="12" y2="21" />
      <line x1="3" y1="12" x2="8" y2="12" />
      <line x1="16" y1="12" x2="21" y2="12" />
    </svg>
  );
}

function GridIconDock() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4">
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <line x1="9" y1="3" x2="9" y2="21" />
      <line x1="15" y1="3" x2="15" y2="21" />
      <line x1="3" y1="9" x2="21" y2="9" />
      <line x1="3" y1="15" x2="21" y2="15" />
    </svg>
  );
}

const DOCK_BUTTONS: DockButton[] = [
  { id: 'party',  icon: <PartyIcon />,    label: 'Party',  dmOnly: false, color: '#a78bfa' },
  { id: 'tokens', icon: <TokensIcon />,   label: 'Tokens', dmOnly: true,  color: '#f59e0b' },
  { id: 'grid',   icon: <GridIconDock />, label: 'Grid',   dmOnly: true,  color: '#60a5fa' },
];

export function SessionDock({ openPanels, onTogglePanel, isDm, mapName, gridPanel }: SessionDockProps) {
  const [hovered, setHovered] = useState<OverlayPanelId | null>(null);

  if (!isDm) return null;

  const visibleButtons = DOCK_BUTTONS.filter((b) => !b.dmOnly || isDm);
  const gridOpen = openPanels.has('grid') && !!gridPanel;

  return (
    <div className="session-dock-root" aria-label="Session dock">
      {/* ── Grid tray — slides up from above the dock ─────────────── */}
      {gridOpen && (
        <div className="session-dock-grid-tray">
          {gridPanel}
        </div>
      )}

      {/* ── Dock bar ──────────────────────────────────────────────── */}
      <div className="session-dock">
        {/* Map name chip */}
        <div className="session-dock-mapname hidden sm:flex">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" className="h-3 w-3 shrink-0 opacity-60">
            <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21" />
            <line x1="9" y1="3" x2="9" y2="18" />
            <line x1="15" y1="6" x2="15" y2="21" />
          </svg>
          <span>{mapName || 'No Map'}</span>
        </div>

        <div className="session-dock-sep hidden sm:block" />

        {visibleButtons.map((btn) => {
          const isOpen = openPanels.has(btn.id);
          const isHov = hovered === btn.id;

          return (
            <div key={btn.id} className="session-dock-btn-wrapper">
              {isHov && (
                <div className="session-dock-tooltip">
                  {isOpen ? 'Close' : 'Open'} {btn.label}
                </div>
              )}
              <button
                onClick={() => onTogglePanel(btn.id)}
                onMouseEnter={() => setHovered(btn.id)}
                onMouseLeave={() => setHovered(null)}
                title={`${isOpen ? 'Close' : 'Open'} ${btn.label}`}
                aria-pressed={isOpen}
                className={`session-dock-btn ${isOpen ? 'session-dock-btn--active' : ''}`}
                style={isOpen ? ({ '--dock-color': btn.color, '--dock-glow': btn.color + '44' } as React.CSSProperties) : undefined}
              >
                <span className="session-dock-btn-icon" style={isOpen ? { color: btn.color } : undefined}>
                  {btn.icon}
                </span>
                <span className="session-dock-btn-label hidden sm:inline">{btn.label}</span>
                {isOpen && <span className="session-dock-btn-indicator" style={{ background: btn.color }} />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
