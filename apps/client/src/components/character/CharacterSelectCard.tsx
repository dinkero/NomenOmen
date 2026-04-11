// ---------------------------------------------------------------------------
// CharacterSelectCard — selectable character card for campaign character picker
// Uses PixelCard canvas animation with a clear selected-state overlay.
// ---------------------------------------------------------------------------

import type { Character } from '../../types';
import { PixelCard } from './PixelCard';

interface CharacterSelectCardProps {
  character: Character;
  selected: boolean;
  onSelect: (characterId: string) => void;
  disabled?: boolean;
}

// Stable accent per name (same logic as CharacterCard)
const ACCENT_COLORS = ['#7c5cbf', '#c9a84c', '#3db87a', '#e05252', '#3d8bbf'];
function nameAccent(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return ACCENT_COLORS[Math.abs(h) % ACCENT_COLORS.length] ?? '#7c5cbf';
}

const PIXEL_PALETTES: Record<string, string> = {
  '#7c5cbf': '#c0a0ff,#e0c8ff,#d4b0ff,#ffe8a0',
  '#c9a84c': '#ffe080,#ffd040,#fff0a0,#e0c8ff',
  '#3db87a': '#80ffb0,#a0ffc8,#c0ffe0,#c0a0ff',
  '#e05252': '#ff9090,#ffb0b0,#ffd0d0,#ffe080',
  '#3d8bbf': '#80c8ff,#a0d8ff,#c0e8ff,#c0a0ff',
};

export function CharacterSelectCard({ character, selected, onSelect, disabled }: CharacterSelectCardProps) {
  const accent      = nameAccent(character.name);
  const pixelColors = PIXEL_PALETTES[accent] ?? '#7c5cbf,#9370db,#c9a84c';

  const hpPct =
    character.hitPointsMax > 0
      ? Math.max(0, Math.min(100, (character.hitPointsCurrent / character.hitPointsMax) * 100))
      : 0;
  const hpColor = hpPct > 60 ? '#3db87a' : hpPct > 30 ? '#e0a030' : '#e05252';

  const handleClick = () => {
    if (!disabled) onSelect(selected ? '' : character.id);
  };

  return (
    <div
      role="radio"
      aria-checked={selected}
      tabIndex={disabled ? -1 : 0}
      onClick={handleClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleClick(); } }}
      style={{
        cursor: disabled ? 'not-allowed' : 'pointer',
        outline: 'none',
        opacity: disabled ? 0.5 : 1,
        position: 'relative',
        borderRadius: 12,
        // Glow ring when selected
        boxShadow: selected
          ? `0 0 0 2px ${accent}, 0 0 28px ${accent}60, 0 8px 32px rgba(0,0,0,0.4)`
          : '0 4px 16px rgba(0,0,0,0.3)',
        transition: 'box-shadow 0.25s ease, transform 0.18s ease',
        transform: selected ? 'translateY(-3px) scale(1.01)' : 'translateY(0) scale(1)',
      }}
      className="char-select-card"
    >
      <PixelCard
        colors={pixelColors}
        gap={5}
        speed={35}
        noFocus={true}
      >
        {/* Portrait background */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 0,
            borderRadius: 'inherit',
            overflow: 'hidden',
          }}
        >
          {character.portraitUrl ? (
            <img
              src={character.portraitUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            <div
              style={{
                width: '100%', height: '100%',
                background: `radial-gradient(ellipse at 50% 35%, ${accent}22 0%, #0e1320 65%)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}
            >
              <span style={{
                fontFamily: 'var(--font-display)', fontSize: '5rem', fontWeight: 700,
                color: accent, opacity: 0.18, lineHeight: 1, userSelect: 'none',
              }}>
                {character.name.charAt(0).toUpperCase()}
              </span>
              <div aria-hidden style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
                <div style={{ position: 'relative', width: 130, height: 130 }}>
                  <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${accent}25`, animation: 'rune-spin 20s linear infinite' }} />
                  <div style={{ position: 'absolute', inset: 16, borderRadius: '50%', border: `1px dashed ${accent}15`, animation: 'rune-spin 14s linear infinite reverse' }} />
                  <div style={{ position: 'absolute', inset: 32, borderRadius: '50%', border: `1px solid ${accent}10`, animation: 'rune-spin 9s linear infinite' }} />
                </div>
              </div>
            </div>
          )}

          {/* Dark gradient overlay for readability */}
          <div style={{
            position: 'absolute', inset: 0,
            background: `linear-gradient(to bottom, transparent 0%, transparent 35%, rgba(8,11,18,0.55) 55%, rgba(8,11,18,0.92) 78%, rgba(8,11,18,0.98) 100%)`,
          }} />
          <div style={{
            position: 'absolute', top: 0, left: 0, right: 0, height: 80,
            background: `linear-gradient(to bottom, ${accent}18, transparent)`,
          }} />
        </div>

        {/* Selected overlay shimmer */}
        {selected && (
          <div
            aria-hidden
            style={{
              position: 'absolute', inset: 0, zIndex: 1, borderRadius: 'inherit', pointerEvents: 'none',
              background: `linear-gradient(135deg, ${accent}14 0%, transparent 60%)`,
              border: `1px solid ${accent}50`,
            }}
          />
        )}

        {/* Content */}
        <div className="pixel-card-content">
          {/* Level badge */}
          <div style={{
            position: 'absolute', top: 14, right: 14,
            width: 36, height: 36, borderRadius: '50%',
            background: selected ? `${accent}30` : `${accent}22`,
            border: `1px solid ${selected ? accent : accent + '60'}`,
            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
            backdropFilter: 'blur(4px)',
            transition: 'background 0.25s, border-color 0.25s',
          }}>
            <span style={{ fontSize: '0.5rem', fontFamily: 'var(--font-display)', letterSpacing: '0.1em', color: accent, opacity: 0.8, lineHeight: 1 }}>LV</span>
            <span style={{ fontSize: '0.9rem', fontFamily: 'var(--font-display)', fontWeight: 700, color: accent, lineHeight: 1.1 }}>{character.level}</span>
          </div>

          {/* Race tag */}
          {character.race && (
            <div style={{
              position: 'absolute', top: 14, left: 14,
              padding: '0.2rem 0.55rem', borderRadius: 999,
              background: 'rgba(8,11,18,0.55)',
              border: '1px solid rgba(255,255,255,0.08)',
              backdropFilter: 'blur(4px)',
              fontSize: '0.6rem', fontFamily: 'var(--font-display)',
              letterSpacing: '0.12em', color: 'rgba(232,228,217,0.7)',
              textTransform: 'uppercase' as const,
            }}>
              {character.race}
            </div>
          )}

          {/* Selected check badge */}
          {selected && (
            <div
              aria-hidden
              style={{
                position: 'absolute', top: 14, left: '50%', transform: 'translateX(-50%)',
                zIndex: 3,
                display: 'flex', alignItems: 'center', gap: '0.3rem',
                background: accent, borderRadius: 999,
                padding: '0.2rem 0.65rem',
                fontSize: '0.6rem', fontFamily: 'var(--font-display)', letterSpacing: '0.12em',
                color: '#fff', fontWeight: 700,
                boxShadow: `0 0 12px ${accent}80`,
                animation: 'twinkle 2s ease-in-out infinite',
              }}
            >
              ✓ Selected
            </div>
          )}

          {/* Bottom info */}
          <div style={{ width: '100%' }}>
            <h3 style={{
              fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 700,
              letterSpacing: '0.07em', color: '#f0ece0', marginBottom: '0.3rem',
              overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
              textShadow: '0 2px 12px rgba(0,0,0,0.8)',
            }}>
              {character.name}
            </h3>

            {/* HP bar */}
            <div style={{ marginBottom: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.2rem' }}>
                <span style={{ fontSize: '0.55rem', fontFamily: 'var(--font-display)', letterSpacing: '0.15em', color: 'rgba(232,228,217,0.45)', textTransform: 'uppercase' as const }}>HP</span>
                <span style={{ fontSize: '0.62rem', fontFamily: 'var(--font-display)', letterSpacing: '0.04em', color: hpColor }}>
                  {character.hitPointsCurrent}/{character.hitPointsMax}
                </span>
              </div>
              <div style={{ height: 3, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                <div style={{
                  height: '100%', width: `${hpPct}%`, borderRadius: 999,
                  background: `linear-gradient(90deg, ${hpColor}, ${hpColor}bb)`,
                  boxShadow: `0 0 6px ${hpColor}80`,
                  transition: 'width 0.4s ease',
                }} />
              </div>
            </div>

            {/* Stat chips */}
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' as const }}>
              <span style={{
                fontSize: '0.6rem', padding: '0.18rem 0.55rem', borderRadius: 6,
                background: 'rgba(61,184,122,0.12)', color: '#3db87a',
                border: '1px solid rgba(61,184,122,0.3)',
                fontFamily: 'var(--font-display)', letterSpacing: '0.08em',
                backdropFilter: 'blur(4px)',
              }}>AC {character.armorClass}</span>

              {character.speed != null && (
                <span style={{
                  fontSize: '0.6rem', padding: '0.18rem 0.55rem', borderRadius: 6,
                  background: `${accent}18`, color: accent,
                  border: `1px solid ${accent}45`,
                  fontFamily: 'var(--font-display)', letterSpacing: '0.08em',
                  backdropFilter: 'blur(4px)',
                }}>
                  {typeof character.speed === 'object'
                    ? `${(character.speed as { walk?: number }).walk ?? 30} ft`
                    : `${character.speed} ft`}
                </span>
              )}

              <span style={{
                fontSize: '0.6rem', padding: '0.18rem 0.55rem', borderRadius: 6,
                background: 'rgba(201,168,76,0.1)', color: '#c9a84c',
                border: '1px solid rgba(201,168,76,0.25)',
                fontFamily: 'var(--font-display)', letterSpacing: '0.08em',
                backdropFilter: 'blur(4px)',
              }}>Init {character.initiativeBonus >= 0 ? '+' : ''}{character.initiativeBonus}</span>
            </div>
          </div>
        </div>
      </PixelCard>
    </div>
  );
}
