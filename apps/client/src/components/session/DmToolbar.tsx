// ---------------------------------------------------------------------------
// DmToolbar — DM tool palette on the right edge of the map viewport
//
// Contains canvas-drawing tools (select, wall, fog, light, eraser, ping)
// plus DM action buttons: Long Rest All, Short Rest All, and Bestiary.
// Grid settings live in the bottom dock, not here.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type React from 'react';
import type { DmTool } from './types';

interface DmToolConfig {
  id: DmTool;
  icon: React.ReactNode;
  label: string;
  shortcut: string;
  color: string;
}

const SelectIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="M5 3l14 9-7 1-4 7z" />
  </svg>
);

const WallIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4">
    <rect x="3" y="3" width="18" height="4" rx="1" fill="currentColor" fillOpacity={0.3} />
    <rect x="3" y="10" width="18" height="4" rx="1" fill="currentColor" fillOpacity={0.3} />
    <rect x="3" y="17" width="18" height="4" rx="1" fill="currentColor" fillOpacity={0.3} />
    <line x1="8" y1="7" x2="8" y2="10" />
    <line x1="16" y1="14" x2="16" y2="17" />
  </svg>
);

const FogIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4">
    <path d="M3 12h18M3 8h14M3 16h14" />
    <path d="M17 12a4 4 0 0 0 4-4" strokeDasharray="2 2" />
  </svg>
);

const LightIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <circle cx="12" cy="12" r="4" />
    <line x1="12" y1="2" x2="12" y2="6" />
    <line x1="12" y1="18" x2="12" y2="22" />
    <line x1="4.22" y1="4.22" x2="7.05" y2="7.05" />
    <line x1="16.95" y1="16.95" x2="19.78" y2="19.78" />
    <line x1="2" y1="12" x2="6" y2="12" />
    <line x1="18" y1="12" x2="22" y2="12" />
    <line x1="4.22" y1="19.78" x2="7.05" y2="16.95" />
    <line x1="16.95" y1="7.05" x2="19.78" y2="4.22" />
  </svg>
);

const EraserIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21" />
    <path d="M22 21H7" />
    <path d="m5 11 9 9" />
  </svg>
);

const PingIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <circle cx="12" cy="12" r="3" />
    <circle cx="12" cy="12" r="7" strokeOpacity={0.5} />
    <circle cx="12" cy="12" r="11" strokeOpacity={0.25} />
  </svg>
);

/** Moon icon for Long Rest */
const MoonIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
  </svg>
);

/** Campfire icon for Short Rest */
const CampfireIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="M12 2C10 5 8 7 8 10a4 4 0 0 0 8 0c0-3-2-5-4-8z" />
    <path d="M4 20h16" />
    <path d="M8 20l2-6" />
    <path d="M16 20l-2-6" />
    <path d="M12 14v6" />
  </svg>
);

/** Book/skull icon for Bestiary */
const BestiaryIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <circle cx="12" cy="10" r="5" />
    <path d="M9 15v3h6v-3" />
    <path d="M10 10h.01M14 10h.01" />
    <path d="M10 13s.5 1 2 1 2-1 2-1" />
  </svg>
);

// Grid is intentionally NOT in this list — it lives in the bottom dock.
const TOOLS: DmToolConfig[] = [
  { id: 'select',  icon: <SelectIcon />,  label: 'Select / Move',   shortcut: 'S', color: '#a78bfa' },
  { id: 'wall',    icon: <WallIcon />,    label: 'Draw Wall',        shortcut: 'W', color: '#f87171' },
  { id: 'fog',     icon: <FogIcon />,     label: 'Fog of War',       shortcut: 'F', color: '#94a3b8' },
  { id: 'light',   icon: <LightIcon />,   label: 'Light Source',     shortcut: 'L', color: '#fbbf24' },
  { id: 'eraser',  icon: <EraserIcon />,  label: 'Erase Elements',   shortcut: 'E', color: '#f472b6' },
  { id: 'ping',    icon: <PingIcon />,    label: 'Ping Location',    shortcut: 'P', color: '#34d399' },
];

interface DmToolbarProps {
  activeTool: DmTool;
  onToolChange: (tool: DmTool) => void;
  /** Called when DM triggers Long Rest for all characters */
  onLongRestAll?: () => void;
  /** Called when DM triggers Short Rest for all characters */
  onShortRestAll?: () => void;
  /** Called when DM opens the Bestiary panel */
  onOpenBestiary?: () => void;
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

// ── DmToolbar ────────────────────────────────────────────────────────────────

export function DmToolbar({ activeTool, onToolChange, onLongRestAll, onShortRestAll, onOpenBestiary }: DmToolbarProps) {
  const [hoveredTool, setHoveredTool] = useState<DmTool | null>(null);
  const [restConfirm, setRestConfirm] = useState<RestType | null>(null);

  const handleRestConfirm = () => {
    if (restConfirm === 'long') onLongRestAll?.();
    else if (restConfirm === 'short') onShortRestAll?.();
    setRestConfirm(null);
  };

  return (
    <>
      {restConfirm && (
        <RestConfirmModal
          type={restConfirm}
          onConfirm={handleRestConfirm}
          onCancel={() => setRestConfirm(null)}
        />
      )}

      <div
        className="dm-toolbar absolute right-3 top-1/2 z-10 -translate-y-1/2"
        aria-label="DM Tools"
      >
        <div className="dm-toolbar-rail">
          <div className="dm-toolbar-label"><span>DM</span></div>
          <div className="dm-toolbar-divider" />

          {/* Drawing tools */}
          <div className="dm-toolbar-buttons">
            {TOOLS.map((tool) => {
              const isActive = activeTool === tool.id;
              const isHovered = hoveredTool === tool.id;

              return (
                <div key={tool.id} className="dm-tool-wrapper">
                  {isHovered && (
                    <div className="dm-tool-tooltip">
                      <span className="dm-tool-tooltip-name">{tool.label}</span>
                      <kbd className="dm-tool-tooltip-shortcut">{tool.shortcut}</kbd>
                    </div>
                  )}
                  <button
                    onClick={() => onToolChange(tool.id)}
                    onMouseEnter={() => setHoveredTool(tool.id)}
                    onMouseLeave={() => setHoveredTool(null)}
                    title={`${tool.label} (${tool.shortcut})`}
                    aria-pressed={isActive}
                    className={`dm-tool-btn ${isActive ? 'dm-tool-btn--active' : ''}`}
                    style={isActive ? ({ '--tool-color': tool.color } as React.CSSProperties) : undefined}
                  >
                    {isActive && <span className="dm-tool-active-orb" style={{ background: tool.color }} />}
                    <span
                      className={`dm-tool-icon ${isActive ? 'dm-tool-icon--active' : ''}`}
                      style={isActive ? { color: tool.color } : undefined}
                    >
                      {tool.icon}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>

          {/* DM Action buttons */}
          {(onLongRestAll || onShortRestAll || onOpenBestiary) && (
            <>
              <div className="dm-toolbar-divider" />
              <div className="dm-toolbar-buttons">
                {onShortRestAll && (
                  <div className="dm-tool-wrapper">
                    <div className="dm-tool-tooltip dm-tool-tooltip--left">
                      <span className="dm-tool-tooltip-name">Short Rest All</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRestConfirm('short')}
                      className="dm-tool-btn"
                      title="Short Rest — restore short-rest resources for all characters"
                      style={{ color: '#f97316' }}
                    >
                      <span className="dm-tool-icon">
                        <CampfireIcon />
                      </span>
                    </button>
                  </div>
                )}
                {onLongRestAll && (
                  <div className="dm-tool-wrapper">
                    <div className="dm-tool-tooltip dm-tool-tooltip--left">
                      <span className="dm-tool-tooltip-name">Long Rest All</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRestConfirm('long')}
                      className="dm-tool-btn"
                      title="Long Rest — fully restore all characters"
                      style={{ color: '#818cf8' }}
                    >
                      <span className="dm-tool-icon">
                        <MoonIcon />
                      </span>
                    </button>
                  </div>
                )}
                {onOpenBestiary && (
                  <div className="dm-tool-wrapper">
                    <div className="dm-tool-tooltip dm-tool-tooltip--left">
                      <span className="dm-tool-tooltip-name">Bestiary</span>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenBestiary}
                      className="dm-tool-btn"
                      title="Bestiary — browse and spawn monsters"
                      style={{ color: '#e05252' }}
                    >
                      <span className="dm-tool-icon">
                        <BestiaryIcon />
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          <div className="dm-toolbar-divider" />
          <div className="dm-toolbar-active-label">
            {TOOLS.find((t) => t.id === activeTool)?.label.split(' ')[0] ?? ''}
          </div>
        </div>
      </div>
    </>
  );
}
