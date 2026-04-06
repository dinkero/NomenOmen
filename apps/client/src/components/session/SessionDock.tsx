// ---------------------------------------------------------------------------
// SessionDock — bottom dock bar for toggling floating overlay panels
//
// Renders a compact strip at the bottom of the session viewport.
// Each button toggles its corresponding floating panel.
// DM-only buttons are only rendered for the DM.
//
// Buttons:
//   👥 Party     — party list + initiative tracker (everyone)
//   📜 Sheet     — character sheet / party sheet (everyone)
//   💬 Chat      — chat + dice roller (everyone)
//   🗺 Maps      — map switcher (DM only)
//   🎭 Tokens    — token spawner/manager (DM only)
//   ⊞  Grid      — grid settings (DM only)
// ---------------------------------------------------------------------------

import type { OverlayPanelId } from './types';

interface SessionDockProps {
  openPanels: Set<OverlayPanelId>;
  onTogglePanel: (id: OverlayPanelId) => void;
  isDm: boolean;
  /** Campaign/map name shown as the left caption. */
  mapName: string;
}

interface DockButton {
  id: OverlayPanelId;
  icon: string;
  label: string;
  dmOnly: boolean;
}

// Note: 'chat' is intentionally excluded — the chat widget has its own
// always-visible collapsed/expanded toggle in the bottom-right corner.
// Note: 'sheet' is intentionally excluded — character info is shown in the GameplayHud overlay.
// Note: 'maps' is excluded — DM map switching is available via SessionTopBar.
const DOCK_BUTTONS: DockButton[] = [
  { id: 'party', icon: '👥', label: 'Party', dmOnly: false },
  { id: 'tokens', icon: '🎭', label: 'Tokens', dmOnly: true },
  { id: 'grid', icon: '⊞', label: 'Grid', dmOnly: true },
];

export function SessionDock({ openPanels, onTogglePanel, isDm, mapName }: SessionDockProps) {
  // Players don't get the bottom dock at all — they interact via the HUD and chat widget
  if (!isDm) return null;

  const visibleButtons = DOCK_BUTTONS.filter((b) => !b.dmOnly || isDm);

  return (
    <div
      className="absolute bottom-0 left-1/2 z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-t-lg border border-b-0 border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-95 px-2 py-1 shadow-xl backdrop-blur-sm"
      aria-label="Session dock"
    >
      {/* Current map name */}
      <span className="mr-2 hidden max-w-[120px] truncate text-[10px] font-semibold text-[var(--color-text-muted)] sm:block">
        {mapName}
      </span>

      {/* Separator */}
      <span className="mr-1 hidden h-4 w-px bg-[var(--color-border)] sm:block" />

      {/* Panel toggle buttons */}
      {visibleButtons.map((btn) => {
        const isOpen = openPanels.has(btn.id);
        return (
          <button
            key={btn.id}
            onClick={() => onTogglePanel(btn.id)}
            title={`${isOpen ? 'Close' : 'Open'} ${btn.label}`}
            aria-pressed={isOpen}
            className={`flex h-7 items-center gap-1 rounded-md px-2 text-xs transition ${
              isOpen
                ? 'bg-[var(--color-primary)] text-white shadow-md'
                : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
            }`}
          >
            <span className="text-sm leading-none">{btn.icon}</span>
            <span className="hidden text-[10px] font-medium sm:block">{btn.label}</span>
          </button>
        );
      })}
    </div>
  );
}
