// ---------------------------------------------------------------------------
// FantasyBackground — animated starfield + floating rune particles
// Rendered behind the main content as a decorative layer.
// ---------------------------------------------------------------------------

import { useMemo } from 'react';

interface Star {
  id: number;
  left: number;
  top: number;
  size: number;
  delay: number;
  duration: number;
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

const RUNE_SYMBOLS = ['᚛', '᚜', 'ᚑ', 'ᚒ', 'ᚓ', 'ᚔ', '✦', '✧', '⟡', '◈', '⬡', '⬟'];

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
      Array.from({ length: 60 }, (_, i) => ({
        id: i,
        left: rand() * 100,
        top: rand() * 100,
        size: rand() * 1.5 + 0.5,
        delay: rand() * 5,
        duration: rand() * 3 + 2,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const glyphs: FloatingGlyph[] = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => ({
        id: i,
        symbol: RUNE_SYMBOLS[Math.floor(rand() * RUNE_SYMBOLS.length)] ?? '✦',
        left: rand() * 90 + 5,
        top: rand() * 90 + 5,
        size: rand() * 10 + 10,
        delay: rand() * 6,
        duration: rand() * 8 + 8,
        opacity: rand() * 0.06 + 0.03,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {/* Deep space gradient */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(ellipse at 20% 20%, rgba(60,30,100,0.18) 0%, transparent 55%),' +
            'radial-gradient(ellipse at 80% 80%, rgba(30,40,90,0.15) 0%, transparent 50%),' +
            'radial-gradient(ellipse at 50% 50%, rgba(10,8,20,0.6) 0%, transparent 100%)',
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
            background: `rgba(255,255,255,${0.3 + star.size * 0.2})`,
            animation: `twinkle ${star.duration}s ${star.delay}s ease-in-out infinite`,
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
            color: '#9370db',
            animation: `drift ${g.duration}s ${g.delay}s ease-in-out infinite`,
            userSelect: 'none',
          }}
        >
          {g.symbol}
        </div>
      ))}

      {/* Bottom vignette */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'linear-gradient(to top, rgba(8,11,18,0.8) 0%, transparent 30%)',
        }}
      />
    </div>
  );
}
