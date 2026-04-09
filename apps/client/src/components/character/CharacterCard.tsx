// ---------------------------------------------------------------------------
// CharacterCard — ReactBits PixelCard shape with character portrait filling
// the card and stats overlaid at the bottom, exactly like the preview.
// ---------------------------------------------------------------------------

import { Link } from 'react-router';
import type { Character } from '../../types';
import { CharacterAvatar } from './CharacterAvatar';
import { PixelCard } from './PixelCard';

interface CharacterCardProps {
  character: Character;
}

// Stable accent per name
const ACCENT_COLORS = ['#7c5cbf', '#c9a84c', '#3db87a', '#e05252', '#3d8bbf'];
function nameAccent(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return ACCENT_COLORS[Math.abs(h) % ACCENT_COLORS.length] ?? '#7c5cbf';
}

// Pixel palettes — must be BRIGHT for mix-blend-mode:screen to show over portrait
const PIXEL_PALETTES: Record<string, string> = {
  '#7c5cbf': '#c0a0ff,#e0c8ff,#d4b0ff,#ffe8a0',
  '#c9a84c': '#ffe080,#ffd040,#fff0a0,#e0c8ff',
  '#3db87a': '#80ffb0,#a0ffc8,#c0ffe0,#c0a0ff',
  '#e05252': '#ff9090,#ffb0b0,#ffd0d0,#ffe080',
  '#3d8bbf': '#80c8ff,#a0d8ff,#c0e8ff,#c0a0ff',
};

export function CharacterCard({ character }: CharacterCardProps) {
  const accent       = nameAccent(character.name);
  const pixelColors  = PIXEL_PALETTES[accent] ?? '#7c5cbf,#9370db,#c9a84c';

  const hpPct =
    character.hitPointsMax > 0
      ? Math.max(0, Math.min(100, (character.hitPointsCurrent / character.hitPointsMax) * 100))
      : 0;
  const hpColor =
    hpPct > 60 ? '#3db87a' : hpPct > 30 ? '#e0a030' : '#e05252';

  return (
    <Link
      to={`/characters/${character.id}`}
      style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
      tabIndex={-1}
    >
      <PixelCard
        colors={pixelColors}
        gap={5}
        speed={35}
        noFocus={false}
      >
        {/* ── Portrait fills the whole card ────────────────────────────── */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 0,
            borderRadius: 'inherit',
            overflow: 'hidden',
            isolation: 'auto',
          }}
        >
          {character.portraitUrl ? (
            <img
              src={character.portraitUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            /* No portrait → rich dark gradient with rune glyph */
            <div
              style={{
                width: '100%',
                height: '100%',
                background: `radial-gradient(ellipse at 50% 35%, ${accent}22 0%, #0e1320 65%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {/* Big initial letter as placeholder art */}
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '6rem',
                  fontWeight: 700,
                  color: accent,
                  opacity: 0.18,
                  lineHeight: 1,
                  userSelect: 'none',
                  letterSpacing: '-0.02em',
                }}
              >
                {character.name.charAt(0).toUpperCase()}
              </span>
              {/* Spinning rune rings */}
              <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                <div style={{ position: 'relative', width: 160, height: 160 }}>
                  <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${accent}25`, animation: 'rune-spin 20s linear infinite' }} />
                  <div style={{ position: 'absolute', inset: 20, borderRadius: '50%', border: `1px dashed ${accent}15`, animation: 'rune-spin 14s linear infinite reverse' }} />
                  <div style={{ position: 'absolute', inset: 40, borderRadius: '50%', border: `1px solid ${accent}10`, animation: 'rune-spin 9s linear infinite' }} />
                </div>
              </div>
            </div>
          )}

          {/* Gradient overlay — dark at bottom for text legibility */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: `linear-gradient(
                to bottom,
                transparent 0%,
                transparent 35%,
                rgba(8,11,18,0.55) 55%,
                rgba(8,11,18,0.92) 78%,
                rgba(8,11,18,0.98) 100%
              )`,
            }}
          />

          {/* Accent colour bleed at top */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 80,
              background: `linear-gradient(to bottom, ${accent}18, transparent)`,
            }}
          />
        </div>

        {/* ── Content — sits above canvas (z-index:2) via .pixel-card-content ── */}
        <div className="pixel-card-content">

          {/* Level badge — top right corner */}
          <div
            style={{
              position: 'absolute',
              top: 16,
              right: 16,
              width: 38,
              height: 38,
              borderRadius: '50%',
              background: `${accent}22`,
              border: `1px solid ${accent}60`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(4px)',
            }}
          >
            <span style={{ fontSize: '0.55rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', color: accent, opacity: 0.8, lineHeight: 1 }}>LV</span>
            <span style={{ fontSize: '0.95rem', fontFamily: 'var(--font-display)', fontWeight: 700, color: accent, lineHeight: 1.1 }}>{character.level}</span>
          </div>

          {/* Race tag — top left */}
          {character.race && (
            <div
              style={{
                position: 'absolute',
                top: 16,
                left: 16,
                padding: '0.2rem 0.6rem',
                borderRadius: 999,
                background: 'rgba(8,11,18,0.55)',
                border: '1px solid rgba(255,255,255,0.08)',
                backdropFilter: 'blur(4px)',
                fontSize: '0.62rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.12em',
                color: 'rgba(232,228,217,0.7)',
                textTransform: 'uppercase',
              }}
            >
              {character.race}
            </div>
          )}

          {/* Bottom info block */}
          <div style={{ width: '100%' }}>
            {/* Name */}
            <h3
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.2rem',
                fontWeight: 700,
                letterSpacing: '0.07em',
                color: '#f0ece0',
                marginBottom: '0.3rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                textShadow: '0 2px 12px rgba(0,0,0,0.8)',
              }}
            >
              {character.name}
            </h3>

            {/* HP bar */}
            <div style={{ marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                <span style={{ fontSize: '0.58rem', fontFamily: 'var(--font-display)', letterSpacing: '0.15em', color: 'rgba(232,228,217,0.45)', textTransform: 'uppercase' }}>
                  Hit Points
                </span>
                <span style={{ fontSize: '0.65rem', fontFamily: 'var(--font-display)', letterSpacing: '0.04em', color: hpColor }}>
                  {character.hitPointsCurrent}/{character.hitPointsMax}
                </span>
              </div>
              <div style={{ height: 3, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div
                  className="hp-bar-fill"
                  style={{
                    height: '100%',
                    width: `${hpPct}%`,
                    borderRadius: 999,
                    background: `linear-gradient(90deg, ${hpColor}, ${hpColor}bb)`,
                    boxShadow: `0 0 6px ${hpColor}80`,
                  }}
                />
              </div>
            </div>

            {/* Stat chips row */}
            <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <span
                style={{
                  fontSize: '0.65rem',
                  padding: '0.2rem 0.65rem',
                  borderRadius: 6,
                  background: 'rgba(61,184,122,0.12)',
                  color: '#3db87a',
                  border: '1px solid rgba(61,184,122,0.3)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.08em',
                  backdropFilter: 'blur(4px)',
                }}
              >
                AC {character.armorClass}
              </span>
              {character.speed != null && (
                <span
                  style={{
                    fontSize: '0.65rem',
                    padding: '0.2rem 0.65rem',
                    borderRadius: 6,
                    background: `${accent}18`,
                    color: accent,
                    border: `1px solid ${accent}45`,
                    fontFamily: 'var(--font-display)',
                    letterSpacing: '0.08em',
                    backdropFilter: 'blur(4px)',
                  }}
                >
                  {typeof character.speed === 'object'
                    ? `${(character.speed as { walk?: number }).walk ?? 30} ft`
                    : `${character.speed} ft`}
                </span>
              )}
              <span
                style={{
                  fontSize: '0.65rem',
                  padding: '0.2rem 0.65rem',
                  borderRadius: 6,
                  background: 'rgba(201,168,76,0.1)',
                  color: '#c9a84c',
                  border: '1px solid rgba(201,168,76,0.25)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.08em',
                  backdropFilter: 'blur(4px)',
                }}
              >
                Init {character.initiativeBonus >= 0 ? '+' : ''}{character.initiativeBonus}
              </span>
            </div>
          </div>
        </div>
      </PixelCard>
    </Link>
  );
}
