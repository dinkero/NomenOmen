// ---------------------------------------------------------------------------
// FantasyBackground — richer ambient: starfield, nebula clouds, rune glyphs
// ---------------------------------------------------------------------------

import { useMemo } from 'react';

interface Star {
  id: number;
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
  brightness: number;
}

interface FloatingGlyph {
  id: number;
  symbol: string;
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
  opacity: number;
}

const RUNE_SYMBOLS = ['᚛', '᚜', 'ᚑ', 'ᚒ', 'ᚓ', 'ᚔ', '✦', '✧', '⟡', '◈', '⬡', '⬟', '⊕', '⊗'];

function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

export function FantasyBackground() {
  const rand = useMemo(() => seededRandom(42), []);

  const stars: Star[] = useMemo(
    () =>
      Array.from({ length: 80 }, (_, i) => ({
        id: i,
        left: rand() * 100,
        top: rand() * 100,
        size: rand() * 2 + 0.5,
        delay: rand() * 6,
        duration: rand() * 4 + 2,
        brightness: rand() * 0.5 + 0.2,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const glyphs: FloatingGlyph[] = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        id: i,
        symbol: RUNE_SYMBOLS[Math.floor(rand() * RUNE_SYMBOLS.length)] ?? '✦',
        left: rand() * 90 + 5,
        top: rand() * 90 + 5,
        size: rand() * 14 + 12,
        delay: rand() * 8,
        duration: rand() * 10 + 8,
        opacity: rand() * 0.055 + 0.02,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Base deep-void gradient */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--color-bg)',
        }}
      />

      {/* Nebula / ambient light blobs */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 15% 25%, rgba(60,25,110,0.18) 0%, transparent 50%),' +
            'radial-gradient(ellipse at 85% 75%, rgba(25,35,100,0.15) 0%, transparent 48%),' +
            'radial-gradient(ellipse at 55% 10%, rgba(100,70,20,0.07) 0%, transparent 40%),' +
            'radial-gradient(ellipse at 30% 85%, rgba(30,80,60,0.06) 0%, transparent 40%)',
        }}
      />

      {/* Stars */}
      {stars.map((star) => (
        <div
          key={star.id}
          style={{
            position: 'absolute',
            left: `${star.left}%`,
            top: `${star.top}%`,
            width: `${star.size}px`,
            height: `${star.size}px`,
            borderRadius: '50%',
            background: star.size > 1.5
              ? `radial-gradient(circle, rgba(255,245,220,${star.brightness}) 0%, rgba(255,230,180,${star.brightness * 0.3}) 60%, transparent 100%)`
              : `rgba(255,255,255,${star.brightness})`,
            animation: `twinkle ${star.duration}s ${star.delay}s ease-in-out infinite`,
            boxShadow: star.size > 1.8 ? `0 0 ${star.size * 3}px rgba(255,240,200,0.3)` : 'none',
          }}
        />
      ))}

      {/* Floating rune glyphs */}
      {glyphs.map((g) => (
        <div
          key={g.id}
          style={{
            position: 'absolute',
            left: `${g.left}%`,
            top: `${g.top}%`,
            fontSize: `${g.size}px`,
            opacity: g.opacity,
            color: g.id % 3 === 0 ? '#c9a84c' : '#9370db',
            animation: `drift ${g.duration}s ${g.delay}s ease-in-out infinite`,
            userSelect: 'none',
          }}
        >
          {g.symbol}
        </div>
      ))}

      {/* Subtle horizontal scan line — very slow */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          height: '1px',
          background:
            'linear-gradient(90deg, transparent 0%, rgba(124,92,191,0.04) 30%, rgba(201,168,76,0.03) 60%, transparent 100%)',
          animation: 'scan-line 18s 4s linear infinite',
          opacity: 0.6,
        }}
      />

      {/* Bottom + top vignettes */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'linear-gradient(to top, rgba(8,11,18,0.85) 0%, transparent 25%),' +
            'linear-gradient(to bottom, rgba(8,11,18,0.5) 0%, transparent 15%)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
