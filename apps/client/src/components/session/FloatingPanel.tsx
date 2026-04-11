// ---------------------------------------------------------------------------
// FloatingPanel — reusable draggable, dismissible overlay container
// Redesigned with glassmorphism, animated slide-in, and polished header.
// ---------------------------------------------------------------------------

import { useState, useRef, useCallback, useEffect, type ReactNode } from 'react';

export interface FloatingPanelProps {
  title: string;
  icon?: string;
  width?: number;
  defaultPosition?: { x: number; y: number };
  onClose: () => void;
  className?: string;
  children: ReactNode;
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
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const dragging = useRef(false);
  const origin = useRef({ x: 0, y: 0 });
  const startPos = useRef({ x: 0, y: 0 });

  // Mount animation
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const handleClose = useCallback(() => {
    setClosing(true);
    setTimeout(onClose, 220);
  }, [onClose]);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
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
      className={`floating-panel ${mounted ? 'floating-panel--visible' : ''} ${closing ? 'floating-panel--closing' : ''} ${className}`}
      style={{ width, left: pos.x, top: pos.y }}
    >
      {/* ── Drag handle / title bar ─────────────────────────────────── */}
      <div
        className="floating-panel-header"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
      >
        {/* Drag grip dots */}
        <span className="floating-panel-grip" aria-hidden>
          <span /><span /><span /><span /><span /><span />
        </span>

        <div className="floating-panel-title">
          {icon && <span className="floating-panel-icon">{icon}</span>}
          <span className="floating-panel-title-text">{title}</span>
        </div>

        <button
          onClick={handleClose}
          title="Close panel"
          className="floating-panel-close"
        >
          <svg viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-3 w-3">
            <line x1="1" y1="1" x2="13" y2="13" />
            <line x1="13" y1="1" x2="1" y2="13" />
          </svg>
        </button>
      </div>

      {/* ── Accent line under header ────────────────────────────────── */}
      <div className="floating-panel-accent-line" />

      {/* ── Panel body ──────────────────────────────────────────────── */}
      <div className="floating-panel-body flex flex-col" style={bodyStyle}>
        {children}
      </div>
    </div>
  );
}
