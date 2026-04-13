// ---------------------------------------------------------------------------
// TokenConditionTooltip — HTML overlay tooltip displayed when hovering over
// a token that has active D&D conditions.
//
// Rendered as a portal-like absolute-positioned div on top of the map canvas,
// positioned at the mouse cursor position provided by the parent.
// ---------------------------------------------------------------------------

import { useEffect, useRef } from 'react';
import { getActiveConditionObjects } from './dndConditions';

export interface TokenHoverInfo {
  tokenId: string;
  tokenLabel: string;
  conditions: string[];
  /** Screen position to anchor the tooltip near. */
  screenX: number;
  screenY: number;
}

interface TokenConditionTooltipProps {
  hover: TokenHoverInfo | null;
  /** Container bounds used to keep tooltip in-screen. */
  containerRect?: DOMRect | null;
}

export function TokenConditionTooltip({ hover, containerRect }: TokenConditionTooltipProps) {
  const tooltipRef = useRef<HTMLDivElement>(null);

  // Adjust position to keep tooltip within container bounds
  useEffect(() => {
    if (!hover || !tooltipRef.current || !containerRect) return;
    const el = tooltipRef.current;
    const elW = el.offsetWidth;
    const elH = el.offsetHeight;
    const MARGIN = 12;

    let left = hover.screenX - containerRect.left + 16;
    let top = hover.screenY - containerRect.top - elH / 2;

    // Clamp to container
    if (left + elW + MARGIN > containerRect.width) {
      left = hover.screenX - containerRect.left - elW - 16;
    }
    if (top < MARGIN) top = MARGIN;
    if (top + elH + MARGIN > containerRect.height) {
      top = containerRect.height - elH - MARGIN;
    }

    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }, [hover, containerRect]);

  if (!hover) return null;

  const activeConditions = getActiveConditionObjects(hover.conditions);
  const hasAnyConditions = activeConditions.length > 0;

  // Also check for NPC status to show disposition
  const npcStatusTag = hover.conditions.find((c) => c.startsWith('npc_status:'));
  const npcStatus = npcStatusTag?.split(':')[1] ?? null;

  if (!hasAnyConditions && !npcStatus) return null;

  const severityLabel = (s: number) => (s === 3 ? 'Severe' : s === 2 ? 'Moderate' : 'Minor');
  const severityColor = (s: number) =>
    s === 3 ? '#f87171' : s === 2 ? '#fb923c' : '#a3e635';

  return (
    <div
      ref={tooltipRef}
      className="pointer-events-none absolute z-50"
      style={{
        // Initial position — adjusted by effect above
        left: hover.screenX,
        top: hover.screenY,
        maxWidth: '240px',
        minWidth: '180px',
      }}
      role="tooltip"
      aria-label={`Conditions on ${hover.tokenLabel}`}
    >
      <div
        className="rounded-lg shadow-2xl overflow-hidden"
        style={{
          background: 'rgba(10, 8, 20, 0.96)',
          border: '1px solid rgba(255,255,255,0.12)',
          backdropFilter: 'blur(12px)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center gap-2 px-3 py-2"
          style={{ borderBottom: '1px solid rgba(255,255,255,0.08)' }}
        >
          <div
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]"
            style={{ background: 'rgba(239,68,68,0.2)', color: '#f87171' }}
          >
            ⚠
          </div>
          <div className="min-w-0">
            <p
              className="truncate text-xs font-semibold"
              style={{ color: 'rgba(255,255,255,0.9)' }}
            >
              {hover.tokenLabel}
            </p>
            <p className="text-[10px]" style={{ color: 'rgba(255,255,255,0.4)' }}>
              {activeConditions.length} active condition{activeConditions.length !== 1 ? 's' : ''}
            </p>
          </div>
        </div>

        {/* Condition list */}
        {activeConditions.length > 0 && (
          <div className="px-3 py-2 space-y-1.5">
            {activeConditions.map((cond) => (
              <div key={cond.id} className="flex items-start gap-2">
                {/* Color dot + icon */}
                <div className="flex shrink-0 items-center gap-1 pt-0.5">
                  <div
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ background: cond.color, boxShadow: `0 0 6px ${cond.color}88` }}
                  />
                  <span className="text-sm leading-none">{cond.icon}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: cond.color }}
                    >
                      {cond.label}
                    </span>
                    <span
                      className="text-[9px] font-bold uppercase tracking-wider rounded px-1"
                      style={{
                        background: `${severityColor(cond.severity)}18`,
                        color: severityColor(cond.severity),
                      }}
                    >
                      {severityLabel(cond.severity)}
                    </span>
                  </div>
                  <p
                    className="mt-0.5 text-[10px] leading-tight"
                    style={{ color: 'rgba(255,255,255,0.5)' }}
                  >
                    {cond.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Quick reference: condition icons row */}
        {activeConditions.length > 1 && (
          <div
            className="flex flex-wrap gap-1 px-3 pb-2"
            style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}
          >
            {activeConditions.map((cond) => (
              <div
                key={cond.id}
                className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold"
                style={{
                  background: `${cond.color}18`,
                  border: `1px solid ${cond.color}44`,
                  color: cond.color,
                }}
              >
                <span>{cond.icon}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
