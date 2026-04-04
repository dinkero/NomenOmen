// ---------------------------------------------------------------------------
// PartyPanel — left-docked sidebar: party list + initiative tracker
//
// Previously a floating, draggable overlay (FloatingPanel wrapper).
// Now docked flush against the left edge of the viewport, spanning from
// below the SessionTopBar (top: 44px / h-11) to above the SessionDock
// (bottom: 40px).
//
// The panel supports a "collapsed" state — when collapsed, the body slides
// fully off-screen to the left and a narrow vertical grip tab remains visible
// at the left edge, allowing the user to re-expand without using the dock.
//
// Collapse mechanics:
//   • The panel width is W = 224px (w-56).
//   • The grip tab width is T = 16px (w-4), attached to the right side of the
//     panel via absolute positioning relative to the sidebar container.
//   • When collapsed: sidebar translates -W left → only the grip tab peeks out
//     at the edge (panel body is off-screen; tab stays at left: W - T via the
//     translate of the whole sidebar which includes the tab).
//   • Actually: the outer `<aside>` wraps both the panel body AND the grip tab.
//     The entire aside translates -W+T (i.e., -(W - T)) so the tab edge stays
//     flush with the viewport left edge.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { PartyMember, InitiativeEntry } from './types';

// Panel content width in px — matches Tailwind w-56 (224px)
const PANEL_W = 224;
// Grip tab width in px — matches Tailwind w-4 (16px)
const GRIP_W = 16;

// ── Helpers ──────────────────────────────────────────────────────────────────

function hpColor(current: number, max: number): string {
  if (max <= 0) return 'bg-gray-500';
  const pct = current / max;
  if (pct > 0.5) return 'bg-green-500';
  if (pct > 0.25) return 'bg-yellow-400';
  return 'bg-red-500';
}

function hpPct(current: number, max: number): number {
  if (max <= 0) return 0;
  return Math.min(100, Math.max(0, (current / max) * 100));
}

// ── Sub-components ────────────────────────────────────────────────────────────

interface HpBarProps {
  current: number;
  max: number;
}

function HpBar({ current, max }: HpBarProps) {
  return (
    <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
      <div
        className={`h-full rounded-full transition-all ${hpColor(current, max)}`}
        style={{ width: `${hpPct(current, max)}%` }}
      />
    </div>
  );
}

interface PartyMemberRowProps {
  member: PartyMember;
  isSelected: boolean;
  onSelect: (id: string) => void;
}

function PartyMemberRow({ member, isSelected, onSelect }: PartyMemberRowProps) {
  return (
    <button
      onClick={() => onSelect(member.id)}
      className={`w-full rounded-md px-2 py-2 text-left transition ${
        isSelected
          ? 'bg-[var(--color-primary)] bg-opacity-20 ring-1 ring-[var(--color-primary)]'
          : 'hover:bg-[var(--color-surface-alt)]'
      }`}
    >
      <div className="flex items-center gap-2">
        {/* Portrait / initial — own character gets a ring highlight */}
        <div
          className={`flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-surface-alt)] text-xs font-bold text-[var(--color-primary)] ${
            member.isOwn ? 'ring-2 ring-[var(--color-primary)]' : ''
          }`}
        >
          {member.portraitUrl ? (
            <img
              src={member.portraitUrl}
              alt={member.name}
              className="h-full w-full object-cover"
            />
          ) : (
            member.name.charAt(0).toUpperCase()
          )}
        </div>

        {/* Name + class */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`truncate text-xs font-semibold ${
                member.isOwn ? 'text-[var(--color-primary)]' : 'text-[var(--color-text)]'
              }`}
            >
              {member.name}
            </span>
            <div className="flex shrink-0 items-center gap-1">
              {member.isOwn && (
                <span className="rounded bg-[var(--color-primary)] bg-opacity-20 px-1 py-0 text-[8px] font-bold uppercase tracking-wide text-[var(--color-primary)]">
                  You
                </span>
              )}
              <span className="text-[10px] text-[var(--color-text-muted)]">
                AC {member.ac}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <span className="truncate text-[10px] text-[var(--color-text-muted)]">
              {member.className !== '—'
                ? `${member.className} ${member.level}`
                : 'No character'}
            </span>
          </div>
          {/* HP bar */}
          <div className="mt-1 flex items-center gap-1.5">
            <HpBar current={member.hpCurrent} max={member.hpMax} />
            <span className="shrink-0 text-[10px] text-[var(--color-text-muted)]">
              {member.hpCurrent}/{member.hpMax}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

interface InitiativeRowProps {
  entry: InitiativeEntry;
  index: number;
}

function InitiativeRow({ entry, index }: InitiativeRowProps) {
  return (
    <div
      className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition ${
        entry.isActive
          ? 'bg-[var(--color-primary)] bg-opacity-20 ring-1 ring-[var(--color-primary)]'
          : 'hover:bg-[var(--color-surface-alt)]'
      }`}
    >
      {/* Turn order number */}
      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--color-surface-alt)] text-[10px] font-bold text-[var(--color-text-muted)]">
        {index + 1}
      </span>

      {/* Portrait / initial */}
      <div className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--color-surface)] text-[10px] font-bold">
        {entry.portraitUrl ? (
          <img
            src={entry.portraitUrl}
            alt={entry.name}
            className="h-full w-full object-cover"
          />
        ) : (
          <span className={entry.isPlayer ? 'text-[var(--color-primary)]' : 'text-[var(--color-text-muted)]'}>
            {entry.name.charAt(0).toUpperCase()}
          </span>
        )}
      </div>

      {/* Name + HP */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span
            className={`truncate font-medium ${
              entry.isActive ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'
            }`}
          >
            {entry.name}
          </span>
          <span className="shrink-0 text-[10px] font-semibold text-amber-400">
            {entry.initiative}
          </span>
        </div>
        <HpBar current={entry.hpCurrent} max={entry.hpMax} />
      </div>

      {/* Active turn indicator */}
      {entry.isActive && (
        <span className="shrink-0 text-[10px] text-[var(--color-primary)]">▶</span>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface PartyPanelProps {
  party: PartyMember[];
  initiative: InitiativeEntry[];
  selectedMemberId?: string | null;
  onSelectMember?: (id: string) => void;
  /** DM can advance the initiative turn. */
  onNextTurn?: () => void;
  isDm?: boolean;
  /**
   * Kept for API compatibility with MapPage's handleClosePanel — not rendered
   * as a button. The dock's Party toggle handles full unmount; the grip tab
   * handles expand/collapse within the mounted panel.
   */
  onClose?: () => void;
}

export function PartyPanel({
  party,
  initiative,
  selectedMemberId,
  onSelectMember,
  onNextTurn,
  isDm = false,
  onClose: _onClose,
}: PartyPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  /*
   * Layout:
   *   The outer <aside> is PANEL_W + GRIP_W wide and slides left/right.
   *   • Expanded:  translateX(0)               → panel body flush left, grip visible on right
   *   • Collapsed: translateX(-(PANEL_W))px)   → panel body fully off-screen,
   *                                               grip tab peeks out at the left edge
   *
   * The outer wrapper clips overflow so sliding content doesn't bleed
   * into the rest of the viewport.
   */
  const translateX = collapsed ? -(PANEL_W) : 0;

  return (
    <aside
      className="absolute left-0 top-11 bottom-10 z-30 flex overflow-visible"
      style={{
        width: PANEL_W + GRIP_W,
        transform: `translateX(${translateX}px)`,
        transition: 'transform 300ms ease-in-out',
      }}
    >
      {/* ── Panel body ────────────────────────────────────────────────────── */}
      <div
        className="flex flex-col overflow-hidden border-r border-[var(--color-border)] bg-[var(--color-surface)] bg-opacity-95 shadow-[4px_0_24px_rgba(0,0,0,0.35)] backdrop-blur-sm"
        style={{ width: PANEL_W }}
      >
        {/* ── Panel header ────────────────────────────────────────────── */}
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-surface-alt)] px-3">
          <div className="flex items-center gap-1.5">
            <span className="text-sm leading-none">👥</span>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
              Party
            </span>
            {isDm && (
              <span className="rounded bg-amber-500 bg-opacity-20 px-1 py-0 text-[8px] font-bold uppercase tracking-wide text-amber-400">
                DM
              </span>
            )}
          </div>
          {/* No close/collapse button in the header — use the grip tab on the right edge */}
        </div>

        {/* ── Scrollable body ─────────────────────────────────────────── */}
        <div className="flex flex-1 flex-col overflow-y-auto">

          {/* ── Party list ──────────────────────────────────────────── */}
          <section className="flex flex-col">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
                Members
              </span>
              <span className="text-[10px] text-[var(--color-text-muted)]">
                {party.length} {party.length === 1 ? 'member' : 'members'}
              </span>
            </div>

            <div className="px-2 pb-1">
              {party.length === 0 ? (
                <p className="px-1 text-[10px] text-[var(--color-text-muted)]">
                  No party members yet.
                </p>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {party.map((m) => (
                    <PartyMemberRow
                      key={m.id}
                      member={m}
                      isSelected={selectedMemberId === m.id}
                      onSelect={onSelectMember ?? (() => {})}
                    />
                  ))}
                </div>
              )}
              {isDm && party.length > 0 && (
                <p className="mt-1 px-1 text-[9px] text-[var(--color-text-muted)] opacity-60">
                  Click a member to view their sheet
                </p>
              )}
            </div>
          </section>

          {/* Divider */}
          <div className="mx-3 border-t border-[var(--color-border)]" />

          {/* ── Initiative tracker ──────────────────────────────────── */}
          <section className="flex flex-col">
            <div className="flex items-center justify-between px-3 py-2">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-muted)]">
                Initiative
              </span>
              {isDm && onNextTurn && initiative.length > 0 && (
                <button
                  onClick={onNextTurn}
                  title="Next turn"
                  className="rounded border border-[var(--color-border)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)] transition hover:bg-[var(--color-surface-alt)] hover:text-[var(--color-text)]"
                >
                  Next ▶
                </button>
              )}
            </div>

            <div className="px-2 pb-2">
              {initiative.length === 0 ? (
                <p className="px-1 text-[10px] text-[var(--color-text-muted)]">
                  Combat not started.
                </p>
              ) : (
                <div className="flex flex-col gap-0.5">
                  {initiative.map((entry, idx) => (
                    <InitiativeRow key={entry.id} entry={entry} index={idx} />
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* ── Collapse / expand grip tab ─────────────────────────────────────
          Sits flush to the right of the panel body.
          Click to toggle collapsed state.
          Rounded only on the right side so it looks like a tab growing
          from the panel edge.
      ──────────────────────────────────────────────────────────────────── */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        title={collapsed ? 'Expand party panel' : 'Collapse party panel'}
        className="flex flex-col items-center justify-center gap-1 rounded-r-md border-r border-t border-b border-[var(--color-border)] bg-[var(--color-surface-alt)] bg-opacity-90 text-[var(--color-text-muted)] shadow-md transition hover:bg-[var(--color-surface)] hover:text-[var(--color-text)]"
        style={{ width: GRIP_W }}
      >
        <span className="text-[9px] leading-none">
          {collapsed ? '▶' : '◀'}
        </span>
      </button>
    </aside>
  );
}
