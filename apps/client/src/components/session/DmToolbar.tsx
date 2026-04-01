// ---------------------------------------------------------------------------
// DmToolbar — DM tool toolbar overlaid on the map viewport — Milestones 3-4
// ---------------------------------------------------------------------------

import type { DmTool } from './types';

interface DmToolConfig {
  id: DmTool;
  icon: string;
  label: string;
  shortcut: string;
}

const TOOLS: DmToolConfig[] = [
  { id: 'select', icon: '↖', label: 'Select / Move', shortcut: 'S' },
  { id: 'wall', icon: '▥', label: 'Draw Wall', shortcut: 'W' },
  { id: 'fog', icon: '☁', label: 'Fog of War', shortcut: 'F' },
  { id: 'light', icon: '☀', label: 'Light Source', shortcut: 'L' },
  { id: 'measure', icon: '📏', label: 'Measure', shortcut: 'M' },
  { id: 'ping', icon: '📍', label: 'Ping Location', shortcut: 'P' },
];

interface DmToolbarProps {
  activeTool: DmTool;
  onToolChange: (tool: DmTool) => void;
}

export function DmToolbar({ activeTool, onToolChange }: DmToolbarProps) {
  return (
    <div className="absolute left-2 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-1 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-1.5 shadow-xl">
      {/* Label */}
      <div className="px-1 pb-0.5 text-center text-[8px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
        DM
      </div>

      {/* Tool buttons */}
      {TOOLS.map((tool) => (
        <button
          key={tool.id}
          onClick={() => onToolChange(tool.id)}
          title={`${tool.label} (${tool.shortcut})`}
          className={`flex h-8 w-8 items-center justify-center rounded-md text-sm transition ${
            activeTool === tool.id
              ? 'bg-[var(--color-primary)] text-white shadow-md'
              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]'
          }`}
        >
          {tool.icon}
        </button>
      ))}

      {/* Divider + active label */}
      <div className="mt-0.5 border-t border-[var(--color-border)] pt-0.5 text-center text-[8px] text-[var(--color-text-muted)]">
        {TOOLS.find((t) => t.id === activeTool)?.label.split(' ')[0]}
      </div>
    </div>
  );
}
