// ---------------------------------------------------------------------------
// CombatantCard — visual card for the initiative turn transition overlay.
// Mirrors the CharacterSelectCard aesthetic (PixelCard + portrait + stats)
// but works from an InitiativeEntry (may be a PC or NPC).
// ---------------------------------------------------------------------------

import { PixelCard } from '../character/PixelCard';
import type { InitiativeEntry } from './types';
import { NPC_STATUS_COLORS } from './types';
import { hpGradientColor } from './DmCombatHpSetupModal';

interface CombatantCardProps {
  entry: InitiativeEntry;
}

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

// For NPC entries we use their npcStatus-keyed colour instead of the name accent
function npcAccent(entry: InitiativeEntry): string {
  if (!entry.isPlayer && entry.npcStatus) {
    return NPC_STATUS_COLORS[entry.npcStatus];
  }
  return entry.color ?? nameAccent(entry.name);
}

export function CombatantCard({ entry }: CombatantCardProps) {
  const accent = entry.isPlayer ? nameAccent(entry.name) : npcAccent(entry);
  const pixelColors = PIXEL_PALETTES[accent] ?? '#c0a0ff,#ffe080,#80ffb0';

  const hpPct =
    entry.hpMax > 0 ? Math.max(0, Math.min(100, (entry.hpCurrent / entry.hpMax) * 100)) : 0;
  const hpColor = hpGradientColor(hpPct / 100);

  // Derive a short role label
  const roleLabel = entry.isPlayer ? 'Player' : (entry.npcStatus ?? 'NPC');

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 12,
        boxShadow: `0 0 0 2px ${accent}, 0 0 40px ${accent}50, 0 12px 40px rgba(0,0,0,0.5)`,
        animation: 'combatant-card-enter 0.55s cubic-bezier(0.22,1,0.36,1) both',
      }}
    >
      <PixelCard colors={pixelColors} gap={5} speed={40} noFocus={true}>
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
          {entry.portraitUrl ? (
            <img
              src={entry.portraitUrl}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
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
              <span
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: '6rem',
                  fontWeight: 700,
                  color: accent,
                  opacity: 0.18,
                  lineHeight: 1,
                  userSelect: 'none',
                }}
              >
                {entry.name.charAt(0).toUpperCase()}
              </span>
              {/* Spinning rune rings */}
              <div
                aria-hidden
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                }}
              >
                <div style={{ position: 'relative', width: 160, height: 160 }}>
                  <div
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: '50%',
                      border: `1px solid ${accent}25`,
                      animation: 'rune-spin 20s linear infinite',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 20,
                      borderRadius: '50%',
                      border: `1px dashed ${accent}15`,
                      animation: 'rune-spin 14s linear infinite reverse',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: 40,
                      borderRadius: '50%',
                      border: `1px solid ${accent}10`,
                      animation: 'rune-spin 9s linear infinite',
                    }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Dark gradient overlay */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: `linear-gradient(
                to bottom,
                transparent 0%,
                transparent 30%,
                rgba(8,11,18,0.5) 52%,
                rgba(8,11,18,0.9) 75%,
                rgba(8,11,18,0.97) 100%
              )`,
            }}
          />
          {/* Accent bleed top */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: 90,
              background: `linear-gradient(to bottom, ${accent}20, transparent)`,
            }}
          />
        </div>

        {/* Selected active shimmer overlay */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 1,
            borderRadius: 'inherit',
            pointerEvents: 'none',
            background: `linear-gradient(135deg, ${accent}18 0%, transparent 60%)`,
            border: `1px solid ${accent}50`,
          }}
        />

        {/* Card content */}
        <div className="pixel-card-content">
          {/* "YOUR TURN" badge — top-center */}
          <div
            style={{
              position: 'absolute',
              top: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              zIndex: 3,
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
              background: accent,
              borderRadius: 999,
              padding: '0.22rem 0.8rem',
              fontSize: '0.6rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.14em',
              color: '#fff',
              fontWeight: 700,
              boxShadow: `0 0 14px ${accent}90`,
              textTransform: 'uppercase' as const,
              whiteSpace: 'nowrap',
              animation: 'twinkle 2s ease-in-out infinite',
            }}
          >
            {entry.isPlayer ? '⚔ Your Turn' : '☠ NPC Turn'}
          </div>

          {/* Role / Status tag — top left */}
          <div
            style={{
              position: 'absolute',
              top: 14,
              left: 14,
              padding: '0.2rem 0.55rem',
              borderRadius: 999,
              background: 'rgba(8,11,18,0.55)',
              border: '1px solid rgba(255,255,255,0.08)',
              backdropFilter: 'blur(4px)',
              fontSize: '0.6rem',
              fontFamily: 'var(--font-display)',
              letterSpacing: '0.12em',
              color: entry.isPlayer ? 'rgba(232,228,217,0.7)' : accent,
              textTransform: 'uppercase' as const,
            }}
          >
            {roleLabel}
          </div>

          {/* Initiative badge — top right */}
          <div
            style={{
              position: 'absolute',
              top: 14,
              right: 14,
              width: 38,
              height: 38,
              borderRadius: '50%',
              background: `${accent}22`,
              border: `1px solid ${accent}`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backdropFilter: 'blur(4px)',
            }}
          >
            <span
              style={{
                fontSize: '0.48rem',
                fontFamily: 'var(--font-display)',
                letterSpacing: '0.1em',
                color: accent,
                opacity: 0.8,
                lineHeight: 1,
              }}
            >
              INIT
            </span>
            <span
              style={{
                fontSize: '0.9rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 700,
                color: accent,
                lineHeight: 1.1,
              }}
            >
              {entry.initiative}
            </span>
          </div>

          {/* Bottom info */}
          <div style={{ width: '100%' }}>
            {/* Name */}
            <h3
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '1.25rem',
                fontWeight: 700,
                letterSpacing: '0.07em',
                color: '#f0ece0',
                marginBottom: '0.3rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                textShadow: '0 2px 12px rgba(0,0,0,0.9)',
              }}
            >
              {entry.name}
            </h3>

            {/* HP bar */}
            {entry.hpMax > 0 && (
              <div style={{ marginBottom: '0.7rem' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: '0.2rem',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.55rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.15em',
                      color: 'rgba(232,228,217,0.45)',
                      textTransform: 'uppercase' as const,
                    }}
                  >
                    Hit Points
                  </span>
                  <span
                    style={{
                      fontSize: '0.62rem',
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.04em',
                      color: hpColor,
                    }}
                  >
                    {entry.hpCurrent}/{entry.hpMax}
                    {(entry.hpTemp ?? 0) > 0 && (
                      <span style={{ color: '#60a5fa', marginLeft: 4 }}>+{entry.hpTemp}</span>
                    )}
                  </span>
                </div>
                <div
                  style={{
                    height: 3,
                    borderRadius: 999,
                    background: 'rgba(255,255,255,0.08)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${hpPct}%`,
                      borderRadius: 999,
                      background: `linear-gradient(90deg, ${hpColor}, ${hpColor}bb)`,
                      boxShadow: `0 0 6px ${hpColor}80`,
                      transition: 'width 0.4s ease',
                    }}
                  />
                </div>
              </div>
            )}

            {/* Stat chips */}
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' as const }}>
              <span
                style={{
                  fontSize: '0.6rem',
                  padding: '0.18rem 0.55rem',
                  borderRadius: 6,
                  background: 'rgba(61,184,122,0.12)',
                  color: '#3db87a',
                  border: '1px solid rgba(61,184,122,0.3)',
                  fontFamily: 'var(--font-display)',
                  letterSpacing: '0.08em',
                  backdropFilter: 'blur(4px)',
                }}
              >
                AC {entry.ac}
              </span>

              {/* Conditions */}
              {(entry.conditions ?? [])
                .filter((c) => !c.startsWith('npc_status:'))
                .slice(0, 2)
                .map((cond) => (
                  <span
                    key={cond}
                    style={{
                      fontSize: '0.6rem',
                      padding: '0.18rem 0.55rem',
                      borderRadius: 6,
                      background: `${accent}18`,
                      color: accent,
                      border: `1px solid ${accent}45`,
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.08em',
                      backdropFilter: 'blur(4px)',
                    }}
                  >
                    {cond}
                  </span>
                ))}
            </div>
          </div>
        </div>
      </PixelCard>
    </div>
  );
}
