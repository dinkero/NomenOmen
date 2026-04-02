// ---------------------------------------------------------------------------
// FloatingPanel — reusable draggable, dismissible overlay container
//
// Usage:
//   <FloatingPanel title="Chat" icon="💬" onClose={() => setOpen(false)}
//                  defaultPosition={{ x: 20, y: 400 }} width={340}>
//     {children}
//   </FloatingPanel>
//
// • Dragging is handled via the title-bar handle (pointer events).
// • Closing is done via the × button (calls onClose).
// • No portal — the panel lives inside the map's relative container so
//   z-index stacking is contained to the session viewport.
// ---------------------------------------------------------------------------

import { useState, useRef, useCallback, type ReactNode } from 'react';

export interface FloatingPanelProps {
  title: string;
  icon?: string;
  /** Width of the panel in pixels. Defaults to 280. */
  width?: number;
  /** Initial position relative to the containing element (top-left). */
  defaultPosition?: { x: number; y: number };
  /** Called when the × button is clicked. */
  onClose: () => void;
  /** Extra class names added to the outer wrapper. */
  className?: string;
  children: ReactNode;
  /** If set, renders a fixed height for the panel body. Overflows scroll. */
  bodyHeight?: number | string;
}

export function FloatingPanel({
  title,
  icon,
  width = 280,
  defaultPosition = { x: 20, y: 60 },
  onClose,
  className = '',
  children,
  bodyHeight,
}: FloatingPanelProps) {
  const [pos, setPos] = useState(defaultPosition);
  const dragging = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const startPos = useRef({ x: 0, y: 0 });

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    // Only drag from the handle (the bar itself, not child buttons)
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    dragging.current = true;
    origin.current = { x: e.clientX, y: e.clientY };
    startPos.current = { ...pos };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }, [pos]);

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return;
    const dx = e.clientX - origin.current.x;
    const dy = e.clientY - origin.current.y;
    setPos({ x: startPos.current.x + dx, y: startPos.current.y + dy });
  }, []);

  const handlePointerUp = useCallback(() => {
    dragging.current = false;
  }, []);

  const bodyStyle: React.CSSProperties = bodyHeight
    ? { height: typeof bodyHeight === 'number' ? `${bodyHeight}px` : bodyHeight, overflowY: 'auto' }
    : {};

  return (
    <div
      className={`absolute z-30 flex flex-col overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] shadow-2xl ${className}`}
      style={{ width, left: pos.x, top: pos.y }}
    >
      {/* ── Drag handle / title bar ─────────────────────────────────────── */}
      <div
        className="flex h-8 shrink-0 cursor-grab items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-alt)] px-2 select-none active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        <div className="flex items-center gap-1.5">
          {icon && <span className="text-sm leading-none">{icon}</span>}
          <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
            {title}
          </span>
        </div>
        <button
          onClick={onClose}
          title="Close panel"
          className="flex h-5 w-5 items-center justify-center rounded text-[var(--color-text-muted)] transition hover:bg-[var(--color-border)] hover:text-[var(--color-text)]"
        >
          ✕
        </button>
      </div>

      {/* ── Panel body ──────────────────────────────────────────────────── */}
      <div className="flex flex-col" style={bodyStyle}>
        {children}
      </div>
    </div>
  );
}
