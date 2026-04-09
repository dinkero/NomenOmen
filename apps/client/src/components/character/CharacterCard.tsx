// ---------------------------------------------------------------------------
// CharacterCard — PixelCard-styled character card for NomenOmen
// ---------------------------------------------------------------------------

import { useRef, useCallback } from 'react';
import { Link } from 'react-router';
import type { Character } from '../../types';
import { CharacterAvatar } from './CharacterAvatar';

interface CharacterCardProps {
  character: Character;
}

const ACCENT_COLORS = ['#7c5cbf', '#c9a84c', '#3db87a', '#e05252', '#9370db'];

// Map race to a stable accent
function raceAccent(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return ACCENT_COLORS[Math.abs(hash) % ACCENT_COLORS.length] ?? '#7c5cbf';
}

function drawPixelBorder(
  canvas: HTMLCanvasElement,
  color: string,
  tick: number,
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const gap = 14;
  const dotSize = 1.8;

  ctx.clearRect(0, 0, W, H);

  const points: { x: number; y: number }[] = [];
  for (let x = 0; x <= W; x += gap) points.push({ x, y: 0 });
  for (let y = gap; y <= H; y += gap) points.push({ x: W, y });
  for (let x = W - gap; x >= 0; x -= gap) points.push({ x, y: H });
  for (let y = H - gap; y >= 0; y -= gap) points.push({ x: 0, y });

  points.forEach((pt, i) => {
    const alpha = 0.25 + 0.75 * Math.abs(Math.sin((i + tick) * 0.13));
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, dotSize, 0, Math.PI * 2);
    ctx.fill();
  });

  ctx.globalAlpha = 1;
}

export function CharacterCard({ character }: CharacterCardProps) {
  const accent = raceAccent(character.name);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number>(0);
  const tickRef = useRef(0);
  const isHoveringRef = useRef(false);

  const startAnimation = useCallback(() => {
    if (isHoveringRef.current) return;
    isHoveringRef.current = true;
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    canvas.width = container.offsetWidth;
    canvas.height = container.offsetHeight;

    const animate = () => {
      if (!isHoveringRef.current) return;
      tickRef.current += 0.9;
      drawPixelBorder(canvas, accent, tickRef.current);
      rafRef.current = requestAnimationFrame(animate);
    };
    rafRef.current = requestAnimationFrame(animate);
  }, [accent]);

  const stopAnimation = useCallback(() => {
    isHoveringRef.current = false;
    cancelAnimationFrame(rafRef.current);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  return (
    <Link
      to={`/characters/${character.id}`}
      style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
    >
      <div
        ref={containerRef}
        onMouseEnter={startAnimation}
        onMouseLeave={stopAnimation}
        onFocus={startAnimation}
        onBlur={stopAnimation}
        style={{
          position: 'relative',
          background: 'linear-gradient(145deg, var(--color-surface) 0%, var(--color-surface-alt) 100%)',
          border: '1px solid var(--color-border)',
          borderRadius: 8,
          padding: '0.875rem 1.125rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.875rem',
          cursor: 'pointer',
          overflow: 'hidden',
          transition: 'border-color 0.25s ease, box-shadow 0.25s ease, transform 0.2s ease',
        }}
        className="character-card-hover"
      >
        {/* Pixel canvas overlay */}
        <canvas
          ref={canvasRef}
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            opacity: 0.8,
          }}
        />

        {/* Subtle top-left accent line */}
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: 40,
          height: 1,
          background: `linear-gradient(90deg, ${accent}, transparent)`,
          opacity: 0.6,
        }} />

        {/* Portrait */}
        <div style={{ position: 'relative', flexShrink: 0 }}>
          <div
            style={{
              position: 'absolute',
              inset: -3,
              borderRadius: '50%',
              border: `1px solid ${accent}40`,
              animation: 'rune-spin 12s linear infinite',
            }}
            aria-hidden
          />
          <CharacterAvatar name={character.name} portraitUrl={character.portraitUrl} size="sm" />
        </div>

        {/* Info */}
        <div style={{ flex: 1, minWidth: 0, position: 'relative', zIndex: 1 }}>
          <h3 style={{
            fontFamily: 'var(--font-display)',
            fontSize: '0.88rem',
            fontWeight: 600,
            letterSpacing: '0.05em',
            marginBottom: '0.2rem',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            color: 'var(--color-text)',
          }}>
            {character.name}
          </h3>

          <div style={{
            display: 'flex',
            gap: '0.4rem',
            alignItems: 'center',
            fontSize: '0.7rem',
            color: 'var(--color-text-dim)',
            fontFamily: 'var(--font-display)',
            letterSpacing: '0.04em',
            marginBottom: '0.4rem',
          }}>
            {character.race && <span style={{ color: 'var(--color-text-muted)' }}>{character.race}</span>}
            {character.race && <span style={{ opacity: 0.3, fontSize: '0.5rem' }}>◆</span>}
            <span>Lv {character.level}</span>
          </div>

          {/* Stat pills */}
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <span style={{
              fontSize: '0.63rem',
              padding: '0.1rem 0.45rem',
              borderRadius: 3,
              background: 'rgba(61,184,122,0.08)',
              color: 'var(--color-success)',
              border: '1px solid rgba(61,184,122,0.2)',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.04em',
            }}>
              HP {character.hitPointsCurrent}/{character.hitPointsMax}
            </span>
            <span style={{
              fontSize: '0.63rem',
              padding: '0.1rem 0.45rem',
              borderRadius: 3,
              background: `${accent}14`,
              color: accent,
              border: `1px solid ${accent}35`,
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.04em',
            }}>
              AC {character.armorClass}
            </span>
          </div>
        </div>

        {/* Arrow */}
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--color-text-dim)"
          strokeWidth="2"
          style={{ flexShrink: 0, position: 'relative', zIndex: 1, transition: 'stroke 0.2s ease, transform 0.2s ease' }}
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </div>
    </Link>
  );
}
