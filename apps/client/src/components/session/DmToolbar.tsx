// ---------------------------------------------------------------------------
// DmToolbar — DM tool palette on the right edge of the map viewport
//
// Positioned on the right side of the canvas (Owlbear Rodeo style) so it
// doesn't conflict with the left party panel or token spawn panel.
// Includes a "Grid" tool entry that toggles the DmGridPanel.
// ---------------------------------------------------------------------------

import type { DmTool } from './types';

interface DmToolConfig {
  id: DmTool;
  icon: string;
  label: string;
  shortcut: string;
}

const TOOLS: DmToolConfig[] = [
  { id: 'select',  icon: '↖',  label: 'Select / Move',  shortcut: 'S' },
  { id: 'wall',    icon: '▥',  label: 'Draw Wall',       shortcut: 'W' },
  { id: 'fog',     icon: '☁',  label: 'Fog of War',      shortcut: 'F' },
  { id: 'light',   icon: '☀',  label: 'Light Source',    shortcut: 'L' },
  { id: 'measure', icon: '📏', label: 'Measure',          shortcut: 'M' },
  { id: 'ping',    icon: '📍', label: 'Ping Location',    shortcut: 'P' },
  { id: 'grid',    icon: '⊞',  label: 'Grid Settings',   shortcut: 'G' },
];

interface DmToolbarProps {
  activeTool: DmTool;
  onToolChange: (tool: DmTool) => void;
}

export function DmToolbar({ activeTool, onToolChange }: DmToolbarProps) {
  return (
    <div
      className="absolute right-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-95 p-1.5 shadow-xl"
      aria-label="DM Tools"
    >
      {/* Header label */}
      <div className="px-1 pb-1 text-center text-[8px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
        DM
      </div>

      {/* Tool buttons */}
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          onClick={() => onToolChange(tool.id)}
          title={`${tool.label} (${tool.shortcut})`}
          aria-pressed={activeTool === tool.id}
          className={`flex h-8 w-8 items-center justify-center rounded-md text-sm transition ${
            activeTool === tool.id
              ? 'bg-[var(--color-primary)] text-white shadow-md'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
          }`}
        >
          {tool.icon}
        </button>
      ))}

      {/* Active tool label */}
      <div className="mt-0.5 border-t border-[var(--color-border)] pt-1 text-center text-[8px] text-[var(--color-text-muted)]">
        {TOOLS.find((t) => t.id === activeTool)?.label.split(' ')[0]}
      </div>
    </div>
  );
}
