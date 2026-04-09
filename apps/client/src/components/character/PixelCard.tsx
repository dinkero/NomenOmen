// ---------------------------------------------------------------------------
// PixelCard — interactive pixel-border selection card for NomenOmen
// Inspired by reactbits.dev/components/pixel-card
// Features: pixel-dot border pattern on hover, arcane glow, selection state
// ---------------------------------------------------------------------------

import { useRef, useCallback, type ReactNode } from 'react';

interface PixelCardProps {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
  gap?: number;
  speed?: number;
  colors?: string[];
  disabled?: boolean;
  /** Extra glow color when selected */
  accentColor?: 'violet' | 'gold' | 'crimson' | 'teal';
}

const ACCENT_MAP = {
  violet: {
    glow: 'rgba(124,92,191,0.55)',
    border: '#7c5cbf',
    dot: '#9370db',
    selectedBg: 'rgba(124,92,191,0.10)',
    ring: 'rgba(124,92,191,0.35)',
  },
  gold: {
    glow: 'rgba(201,168,76,0.45)',
    border: '#c9a84c',
    dot: '#e2bc5e',
    selectedBg: 'rgba(201,168,76,0.08)',
    ring: 'rgba(201,168,76,0.30)',
  },
  crimson: {
    glow: 'rgba(220,60,60,0.45)',
    border: '#dc3c3c',
    dot: '#e05252',
    selectedBg: 'rgba(220,60,60,0.08)',
    ring: 'rgba(220,60,60,0.30)',
  },
  teal: {
    glow: 'rgba(45,180,140,0.45)',
    border: '#2db48c',
    dot: '#3db87a',
    selectedBg: 'rgba(45,180,140,0.08)',
    ring: 'rgba(45,180,140,0.30)',
  },
};

// Draw animated pixel dots around the card perimeter
function drawPixelBorder(
  canvas: HTMLCanvasElement,
  colors: string[],
  gap: number,
  _speed: number,
  frameRef: { current: number },
  tick: number,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  const dotSize = 2;

  ctx.clearRect(0, 0, W, H);

  // Build perimeter points
  const points: { x: number; y: number }[] = [];
  for (let x = 0; x <= W; x += gap) points.push({ x, y: 0 });
  for (let y = gap; y <= H; y += gap) points.push({ x: W, y });
  for (let x = W - gap; x >= 0; x -= gap) points.push({ x, y: H });
  for (let y = H - gap; y >= 0; y -= gap) points.push({ x: 0, y });

  points.forEach((pt, i) => {
    const colorIndex = Math.floor((i + tick) / 3) % colors.length;
    const alpha = 0.3 + 0.7 * Math.abs(Math.sin((i + tick) * 0.15));
    const color = colors[colorIndex];
    if (!color) return;
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, dotSize, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;
}

export function PixelCard({
  selected = false,
  onClick,
  children,
  className = '',
  gap = 12,
  speed = 1,
  colors,
  disabled = false,
  accentColor = 'violet',
}: PixelCardProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLButtonElement>(null);
  const rafRef = useRef<number>(0);
  const tickRef = useRef(0);
  const accent = ACCENT_MAP[accentColor];

  const resolvedColors = colors ?? [accent.dot, '#e8e4d9', accent.dot];

  const startAnimation = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    canvas.width = container.offsetWidth;
    canvas.height = container.offsetHeight;

    const animate = () => {
      tickRef.current += speed;
      drawPixelBorder(canvas, resolvedColors, gap, speed, rafRef, tickRef.current);
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
  }, [resolvedColors, gap, speed]);

  const stopAnimation = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  return (
    <button
      ref={containerRef}
      onClick={onClick}
      disabled={disabled}
      onMouseEnter={startAnimation}
      onMouseLeave={() => {
        if (!selected) stopAnimation();
      }}
      className={className}
      style={{
        position: 'relative',
        cursor: disabled ? 'not-allowed' : 'pointer',
        borderRadius: '8px',
        border: `1px solid ${selected ? accent.border : 'var(--color-border)'}`,
        background: selected
          ? accent.selectedBg
          : 'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
        padding: '0.75rem 1rem',
        textAlign: 'left',
        transition: 'border-color 0.25s ease, box-shadow 0.25s ease, background 0.25s ease',
        boxShadow: selected
          ? `0 0 0 1px ${accent.ring}, 0 0 18px ${accent.glow}, inset 0 0 20px ${accent.selectedBg}`
          : undefined,
        opacity: disabled ? 0.5 : 1,
        overflow: 'hidden',
      }}
      onFocus={startAnimation}
      onBlur={() => {
        if (!selected) stopAnimation();
      }}
    >
      {/* Pixel-dot canvas overlay */}
      <canvas
        ref={canvasRef}
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity: selected ? 0.9 : 0.7,
        }}
      />

      {/* Corner rune marks */}
      {selected && (
        <>
          {[
            { top: 3, left: 3 },
            { top: 3, right: 3 },
            { bottom: 3, left: 3 },
            { bottom: 3, right: 3 },
          ].map((pos, i) => (
            <span
              key={i}
              aria-hidden
              style={{
                position: 'absolute',
                width: 6,
                height: 6,
                background: accent.dot,
                borderRadius: '1px',
                opacity: 0.9,
                boxShadow: `0 0 6px ${accent.glow}`,
                ...pos,
              }}
            />
          ))}
        </>
      )}

      {/* Card content sits above canvas */}
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </button>
  );
}
