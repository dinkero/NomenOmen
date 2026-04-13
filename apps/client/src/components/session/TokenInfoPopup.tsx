// ---------------------------------------------------------------------------
// TokenInfoPopup — Shown when a player clicks on a token on the canvas.
//
// Visibility rules:
//   • Player's own token  → shows HP as "X / Y HP" (exact)
//   • NPC / mob token     → shows health bar only (no exact numbers)
//   • DM                  → not shown (DM uses DmTokenEditPanel instead)
//
// Also shows active D&D conditions on the token if any.
// ---------------------------------------------------------------------------

import type { CanvasToken } from '../map/types';
import type { TokenHpEntry } from '@nomenomen/shared';
import { hpGradientColor } from './DmCombatHpSetupModal';
import { getActiveConditionObjects } from './dndConditions';

interface TokenInfoPopupProps {
  token: CanvasToken;
  /** HP override for this token (from sessionStore.tokenHpMap). */
  tokenHp?: TokenHpEntry;
  /** Whether this token belongs to the current player. */
  isOwnToken: boolean;
  onClose: () => void;
}

export function TokenInfoPopup({ token, tokenHp, isOwnToken, onClose }: TokenInfoPopupProps) {
  const hp = tokenHp ?? token.hp;
  const hasHp = hp && hp.max > 0;
  const pct = hasHp ? Math.max(0, Math.min(1, hp.current / hp.max)) : 0;
  const barColor = hasHp ? hpGradientColor(pct) : '#888';

  const activeConditions = getActiveConditionObjects((token.conditions as string[]) ?? []);
  const hasConditions = activeConditions.length > 0;

  // Health label for bar (qualitative — players don't see exact mob HP)
  function healthLabel(p: number): string {
    if (p > 0.75) return 'Healthy';
    if (p > 0.5) return 'Wounded';
    if (p > 0.25) return 'Bloodied';
    if (p > 0) return 'Near Death';
    return 'Dead';
  }

  return (
    <div
      className="absolute right-12 top-14 z-30 w-[230px] rounded-lg border shadow-xl"
      style={{
        background: 'var(--color-surface)',
        borderColor: 'var(--color-border)',
      }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between border-b px-3 py-2"
        style={{ borderColor: 'var(--color-border)' }}
      >
        <div className="min-w-0 flex-1">
          <p
            className="text-[10px] font-semibold uppercase tracking-wide"
            style={{ color: 'var(--color-text-muted)' }}
          >
            {token.tokenType === 'character' ? 'Player' : 'Creature'}
          </p>
          <p className="truncate text-xs font-medium" style={{ color: 'var(--color-text)' }}>
            {token.label}
          </p>
        </div>
        <button
          onClick={onClose}
          className="ml-2 flex h-5 w-5 shrink-0 items-center justify-center rounded text-xs hover:bg-[var(--color-surface-alt)]"
          style={{ color: 'var(--color-text-muted)' }}
        >
          ✕
        </button>
      </div>

      {/* Body */}
      <div className="p-3 space-y-2">
        {hasHp ? (
          <>
            {/* HP bar */}
            <div
              className="h-2.5 w-full overflow-hidden rounded-full"
              style={{ background: 'var(--color-border)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${pct * 100}%`, background: barColor }}
              />
            </div>

            {isOwnToken ? (
              /* Own character: show exact HP */
              <p
                className="text-center text-xs font-semibold"
                style={{ color: 'var(--color-text)' }}
              >
                {hp.current} / {hp.max} HP
              </p>
            ) : (
              /* NPC / mob: show qualitative label only */
              <p className="text-center text-xs font-medium" style={{ color: barColor }}>
                {healthLabel(pct)}
              </p>
            )}
          </>
        ) : (
          <p className="text-center text-xs italic" style={{ color: 'var(--color-text-muted)' }}>
            No HP data
          </p>
        )}

        {/* ── Active conditions ────────────────────────────────────────── */}
        {hasConditions && (
          <div
            className="rounded-md p-2 space-y-1.5"
            style={{
              background: 'rgba(239,68,68,0.06)',
              border: '1px solid rgba(239,68,68,0.18)',
            }}
          >
            <p
              className="text-[9px] font-bold uppercase tracking-widest"
              style={{ color: 'rgba(248,113,113,0.7)' }}
            >
              Conditions
            </p>
            <div className="flex flex-wrap gap-1">
              {activeConditions.map((cond) => (
                <div
                  key={cond.id}
                  title={cond.description}
                  className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold cursor-help"
                  style={{
                    background: `${cond.color}18`,
                    border: `1px solid ${cond.color}44`,
                    color: cond.color,
                  }}
                >
                  <span className="text-sm leading-none">{cond.icon}</span>
                  <span>{cond.label}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
