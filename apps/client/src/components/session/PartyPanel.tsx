// ---------------------------------------------------------------------------
// PartyPanel — left-docked sidebar: party list + initiative tracker
//
// Docked flush against the left edge of the viewport, spanning from below
// the SessionTopBar (top: 44px) to above the SessionDock (bottom: 40px).
//
// Collapse mechanics:
//   • Panel body width W = 224px.
//   • Grip tab width T = 16px (sits flush to the right of the body).
//   • The outer <aside> is W + T wide and translates left/right.
//   • Collapsed: translateX(-W) → only the grip tab peeks out.
// ---------------------------------------------------------------------------

import { useState, useRef } from 'react';
import type { PartyMember, InitiativeEntry } from './types';
import { NPC_STATUS_COLORS } from './types';
import { hpGradientColor } from './DmCombatHpSetupModal';

const PANEL_W = 224;
const GRIP_W = 16;

// ── Helpers ──────────────────────────────────────────────────────────────────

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
  const pct = hpPct(current, max) / 100;
  const color = hpGradientColor(pct);
  return (
    <div className="party-panel-hp-track">
      <div className="party-panel-hp-fill" style={{ width: `${pct * 100}%`, background: color }} />
    </div>
  );
}

function SegmentedHpBar({ current, max }: HpBarProps) {
  const pct = hpPct(current, max);
  const filledCount = Math.ceil(pct / 20);
  // Use a single colour for all filled segments based on overall HP%
  const fillColor = hpGradientColor(pct / 100);

  return (
    <div className="party-panel-hp-segments">
      {Array.from({ length: 5 }, (_, i) => {
        return (
          <div
            key={i}
            className={`party-panel-hp-segment ${i < filledCount ? '' : 'bg-[var(--color-border)]'}`}
            style={i < filledCount ? { background: fillColor } : undefined}
          />
        );
      })}
    </div>
  );
}

interface PartyMemberRowProps {
  member: PartyMember;
  isSelected: boolean;
  onSelect: (id: string) => void;
  /** When true the row shows a sheet-inspect affordance for the DM. */
  viewerIsDm?: boolean;
}

function PartyMemberRow({ member, isSelected, onSelect, viewerIsDm }: PartyMemberRowProps) {
  const playerName = member.playerName ?? member.name;
  const characterName = member.characterName ?? null;

  // DMs can inspect any player's character sheet; rows without a characterId are
  // not inspectable.
  const canInspect = viewerIsDm && !member.isDm && !!member.characterId;

  const avatarContent = member.portraitUrl ? (
    <img
      src={member.portraitUrl}
      alt={characterName ?? playerName}
      className="h-full w-full object-cover"
    />
  ) : member.isDm ? (
    <svg viewBox="0 0 16 16" fill="none" className="h-4 w-4 opacity-80">
      <path
        d="M8 1L10.5 6H15L11 9.5L12.5 15L8 12L3.5 15L5 9.5L1 6H5.5L8 1Z"
        fill="currentColor"
        opacity="0.5"
      />
      <path d="M8 3L10 7H14L10.5 9.5L12 14L8 11.5L4 14L5.5 9.5L2 7H6L8 3Z" fill="currentColor" />
    </svg>
  ) : (
    <span style={{ fontFamily: 'var(--font-display)', fontSize: 11 }}>
      {playerName.charAt(0).toUpperCase()}
    </span>
  );

  return (
    <button
      onClick={() => onSelect(member.id)}
      className={`party-panel-member ${isSelected ? 'party-panel-member--selected' : ''} ${canInspect ? 'party-panel-member--inspectable' : ''}`}
      title={canInspect ? `Inspect ${characterName ?? playerName}'s sheet` : undefined}
      disabled={viewerIsDm && member.isDm}
    >
      {/* Avatar */}
      <div
        className={`party-panel-avatar ${member.isOwn ? 'party-panel-avatar--own' : ''} ${isSelected && canInspect ? 'party-panel-avatar--inspecting' : ''}`}
      >
        {avatarContent}
      </div>

      {/* Name block */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className="truncate text-xs font-semibold"
            style={{
              color: member.isOwn ? 'var(--color-text)' : 'var(--color-text-muted)',
              fontFamily: 'var(--font-ui)',
            }}
          >
            {playerName}
          </span>
          {member.isDm && (
            <span
              className="shrink-0 rounded px-1 py-px"
              style={{
                background: 'rgba(201,168,76,0.12)',
                border: '1px solid rgba(201,168,76,0.3)',
                color: '#fcd34d',
                fontFamily: 'var(--font-ui)',
                fontSize: 7,
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}
            >
              DM
            </span>
          )}
        </div>
        <div
          className="truncate italic"
          style={{
            fontSize: 10,
            color: 'var(--color-text-muted)',
            fontFamily: 'var(--font-body)',
          }}
        >
          {member.isDm ? 'Dungeon Master' : (characterName ?? 'No character')}
        </div>
        {/* HP bar + exact numbers — visible to all users for non-DM members */}
        {!member.isDm && member.hpMax > 0 && (
          <>
            <HpBar current={member.hpCurrent} max={member.hpMax} />
            <span className="text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
              {member.hpCurrent}/{member.hpMax} HP
              {(member.hpTemp ?? 0) > 0 && (
                <span style={{ color: '#60a5fa', marginLeft: 4 }}>+{member.hpTemp} THP</span>
              )}
            </span>
          </>
        )}
      </div>

      {/* Eye icon hint — shown on inspectable rows when selected or on hover */}
      {canInspect && (
        <svg
          viewBox="0 0 16 16"
          fill="none"
          className="party-panel-member-eye shrink-0"
          style={{
            width: 12,
            height: 12,
            color: isSelected ? 'var(--color-primary)' : 'var(--color-text-muted)',
            opacity: isSelected ? 1 : 0.5,
            flexShrink: 0,
          }}
          aria-hidden
        >
          <ellipse cx="8" cy="8" rx="7" ry="5" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="8" cy="8" r="2.5" fill="currentColor" />
        </svg>
      )}
    </button>
  );
}

interface InitiativeRowProps {
  entry: InitiativeEntry;
  index: number;
  isDm?: boolean;
  onSetInitiative?: (id: string, value: number) => void;
  onUpdateHp?: (id: string, current: number, max: number) => void;
}

function InitiativeRow({ entry, index, isDm, onSetInitiative, onUpdateHp }: InitiativeRowProps) {
  const [editingInit, setEditingInit] = useState(false);
  const [initDraft, setInitDraft] = useState('');
  const initInputRef = useRef<HTMLInputElement>(null);

  // HP inline editing state (DM only)
  const [editingHp, setEditingHp] = useState(false);
  const [hpCurrentDraft, setHpCurrentDraft] = useState('');
  const [hpMaxDraft, setHpMaxDraft] = useState('');
  const hpCurrentRef = useRef<HTMLInputElement>(null);

  function startEditInit() {
    if (!isDm || !onSetInitiative) return;
    setInitDraft(String(entry.initiative));
    setEditingInit(true);
    setTimeout(() => initInputRef.current?.select(), 0);
  }

  function commitEditInit() {
    const parsed = parseInt(initDraft, 10);
    if (!isNaN(parsed) && onSetInitiative) onSetInitiative(entry.id, parsed);
    setEditingInit(false);
  }

  function handleInitKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') commitEditInit();
    if (e.key === 'Escape') setEditingInit(false);
  }

  function startEditHp() {
    // Player HP is set by the player via their HUD — DM cannot override it here.
    if (!isDm || !onUpdateHp || entry.isPlayer) return;
    setHpCurrentDraft(String(entry.hpCurrent));
    setHpMaxDraft(String(entry.hpMax));
    setEditingHp(true);
    setTimeout(() => hpCurrentRef.current?.select(), 0);
  }

  function commitEditHp() {
    const current = Math.max(0, parseInt(hpCurrentDraft, 10) || 0);
    const max = Math.max(1, parseInt(hpMaxDraft, 10) || entry.hpMax);
    if (onUpdateHp) onUpdateHp(entry.id, Math.min(current, max), max);
    setEditingHp(false);
  }

  function handleHpKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') commitEditHp();
    if (e.key === 'Escape') setEditingHp(false);
  }

  // NPC border color based on status
  const npcBorderColor =
    !entry.isPlayer && entry.npcStatus ? NPC_STATUS_COLORS[entry.npcStatus] : null;

  // Player entries: show exact HP numbers (current / max + temp) to everyone.
  // NPC entries: bar for players; DM can also see/edit exact numbers.
  const hpBar =
    entry.hpMax > 0 ? (
      <div>
        {entry.isPlayer ? (
          <>
            <HpBar current={entry.hpCurrent} max={entry.hpMax} />
            {/* Exact numbers + temp HP — visible to all users for player entries */}
            <span className="text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
              {entry.hpCurrent}/{entry.hpMax} HP
              {(entry.hpTemp ?? 0) > 0 && (
                <span style={{ color: '#60a5fa', marginLeft: 4 }}>+{entry.hpTemp} THP</span>
              )}
            </span>
          </>
        ) : (
          <>
            <SegmentedHpBar current={entry.hpCurrent} max={entry.hpMax} />
            {isDm &&
              (editingHp ? (
                <div className="mt-0.5 flex items-center gap-1">
                  <input
                    ref={hpCurrentRef}
                    type="number"
                    value={hpCurrentDraft}
                    onChange={(e) => setHpCurrentDraft(e.target.value)}
                    onKeyDown={handleHpKeyDown}
                    onBlur={(e) => {
                      // Only commit if focus is leaving the entire edit group
                      // (i.e. not moving to the max-HP input).
                      if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                        commitEditHp();
                      }
                    }}
                    className="w-10 rounded px-0.5 text-center text-[9px] font-semibold outline-none"
                    style={{
                      background: 'rgba(10,14,24,0.9)',
                      border: '1px solid rgba(40,168,70,0.6)',
                      color: 'var(--color-text)',
                    }}
                  />
                  <span className="text-[9px]" style={{ color: 'var(--color-text-muted)' }}>
                    /
                  </span>
                  <input
                    type="number"
                    value={hpMaxDraft}
                    onChange={(e) => setHpMaxDraft(e.target.value)}
                    onKeyDown={handleHpKeyDown}
                    onBlur={(e) => {
                      if (!e.currentTarget.parentElement?.contains(e.relatedTarget)) {
                        commitEditHp();
                      }
                    }}
                    className="w-10 rounded px-0.5 text-center text-[9px] font-semibold outline-none"
                    style={{
                      background: 'rgba(10,14,24,0.9)',
                      border: '1px solid rgba(40,168,70,0.6)',
                      color: 'var(--color-text)',
                    }}
                  />
                </div>
              ) : (
                <span
                  className="cursor-pointer text-[9px] hover:underline"
                  style={{ color: 'var(--color-text-muted)' }}
                  title="Click to edit HP"
                  onClick={startEditHp}
                >
                  {entry.hpCurrent}/{entry.hpMax} HP
                </span>
              ))}
          </>
        )}
      </div>
    ) : null;

  return (
    <div
      className={`party-panel-initiative-row ${entry.isActive ? 'party-panel-initiative-row--active' : ''}`}
      style={
        npcBorderColor ? { borderLeft: `3px solid ${npcBorderColor}`, paddingLeft: 4 } : undefined
      }
    >
      {/* Turn badge */}
      <span className="party-panel-turn-badge">{index + 1}</span>

      {/* Mini portrait */}
      <div
        className="flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full text-[10px] font-bold"
        style={{
          backgroundColor: entry.portraitUrl
            ? '#000'
            : entry.isPlayer
              ? (entry.color ?? '#5b8dd9')
              : '#ffffff',
          boxShadow: `0 0 0 2px ${npcBorderColor ?? entry.color ?? '#5b8dd9'}`,
        }}
      >
        {entry.portraitUrl ? (
          <img
            src={entry.portraitUrl}
            alt={entry.name}
            className="h-full w-full object-cover"
            style={entry.isPlayer ? undefined : { filter: 'brightness(0) invert(1)' }}
          />
        ) : (
          <span className="text-white drop-shadow-sm">{entry.name.charAt(0).toUpperCase()}</span>
        )}
      </div>

      {/* Name + HP */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1">
          <span
            className="truncate text-[10px] font-medium"
            style={{ color: entry.isActive ? 'var(--color-text)' : 'var(--color-text-muted)' }}
          >
            {entry.name}
          </span>

          {/* Initiative score */}
          {editingInit ? (
            <input
              ref={initInputRef}
              type="number"
              value={initDraft}
              onChange={(e) => setInitDraft(e.target.value)}
              onBlur={commitEditInit}
              onKeyDown={handleInitKeyDown}
              className="w-8 shrink-0 rounded px-0.5 text-center text-[10px] font-semibold outline-none"
              style={{
                background: 'rgba(10,14,24,0.8)',
                border: '1px solid rgba(201,168,76,0.6)',
                color: '#fcd34d',
              }}
            />
          ) : (
            <span
              className={`shrink-0 text-[10px] font-bold ${isDm && onSetInitiative ? 'cursor-pointer hover:underline' : ''}`}
              style={{ color: '#fcd34d', fontFamily: 'var(--font-display)' }}
              title={isDm ? 'Click to override initiative' : undefined}
              onClick={isDm ? startEditInit : undefined}
            >
              {entry.initiative}
            </span>
          )}
        </div>
        {hpBar}
      </div>

      {/* Active indicator */}
      {entry.isActive && (
        <svg
          viewBox="0 0 8 10"
          className="h-2.5 w-2 shrink-0"
          style={{ color: 'var(--color-primary)' }}
        >
          <path d="M0 0L8 5L0 10Z" fill="currentColor" />
        </svg>
      )}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

interface PartyPanelProps {
  party: PartyMember[];
  initiative: InitiativeEntry[];
  combatActive?: boolean;
  selectedMemberId?: string | null;
  onSelectMember?: (id: string) => void;
  onNextTurn?: () => void;
  onRollInitiative?: () => void;
  onSetInitiative?: (id: string, value: number) => void;
  /** DM callback to update HP for a combatant directly in the initiative panel. */
  onUpdateCombatantHp?: (id: string, current: number, max: number) => void;
  onStartCombat?: () => void;
  onEndCombat?: () => void;
  isDm?: boolean;
  onClose?: () => void;
}

export function PartyPanel({
  party,
  initiative,
  combatActive = false,
  selectedMemberId,
  onSelectMember,
  onNextTurn,
  onRollInitiative,
  onSetInitiative,
  onUpdateCombatantHp,
  onStartCombat,
  onEndCombat,
  isDm = false,
  onClose: _onClose,
}: PartyPanelProps) {
  const [collapsed, setCollapsed] = useState(false);

  const translateX = collapsed ? -PANEL_W : 0;

  return (
    <aside
      className="absolute left-0 top-11 bottom-10 z-30 flex overflow-visible"
      style={{
        width: PANEL_W + GRIP_W,
        transform: `translateX(${translateX}px)`,
        transition: 'transform 300ms cubic-bezier(0.22,1,0.36,1)',
      }}
    >
      {/* ── Panel body ────────────────────────────────────────────────────── */}
      <div className="party-panel" style={{ width: PANEL_W }}>
        {/* ── Header ──────────────────────────────────────────────────── */}
        <div className="party-panel-header">
          {/* Crossed-swords icon */}
          <svg
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: 'rgba(201,168,76,0.65)' }}
          >
            <path
              d="M1 1L6 6M10 10L15 15M15 1L1 15"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <circle cx="8" cy="8" r="1.5" fill="currentColor" opacity="0.5" />
          </svg>
          <span className="party-panel-title">Party</span>
          {isDm && (
            <span
              className="rounded px-1.5 py-px shrink-0"
              style={{
                background: 'rgba(201,168,76,0.1)',
                border: '1px solid rgba(201,168,76,0.25)',
                color: '#fcd34d',
                fontFamily: 'var(--font-ui)',
                fontSize: 7,
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
              }}
            >
              DM
            </span>
          )}
        </div>

        {/* Accent line */}
        <div className="party-panel-accent" />

        {/* ── Scrollable body ─────────────────────────────────────────── */}
        <div className="flex flex-1 flex-col overflow-y-auto">
          {/* ── Members section ─────────────────────────────────────── */}
          <section className="flex flex-col px-2 pt-2 pb-1">
            <div className="flex items-center justify-between px-1 pb-1.5">
              <span className="party-panel-section-label">Members</span>
              <span
                style={{
                  fontSize: 9,
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-ui)',
                  opacity: 0.7,
                }}
              >
                {party.length} {party.length === 1 ? 'member' : 'members'}
              </span>
            </div>

            {party.length === 0 ? (
              <p
                className="px-1 italic"
                style={{
                  fontSize: 10,
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-body)',
                }}
              >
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
                    viewerIsDm={isDm}
                  />
                ))}
              </div>
            )}

            {isDm && party.some((m) => !m.isDm && m.characterId) && (
              <p
                className="mt-1.5 px-1 italic opacity-50"
                style={{
                  fontSize: 9,
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-body)',
                }}
              >
                Click a player to inspect their live HUD
              </p>
            )}
          </section>

          {/* Divider */}
          <div
            className="mx-3 my-1"
            style={{
              height: 1,
              background:
                'linear-gradient(90deg, transparent 0%, rgba(30,40,64,0.9) 20%, rgba(30,40,64,0.9) 80%, transparent 100%)',
            }}
          />

          {/* ── Initiative section ─────────────────────────────────── */}
          <section className="flex flex-col px-2 pb-3">
            {/* Section header */}
            <div className="flex items-center gap-2 px-1 pt-1 pb-1.5">
              <span className="party-panel-section-label">Initiative</span>
              {combatActive && <span className="party-panel-combat-badge">Combat</span>}
            </div>

            {/* DM action buttons */}
            {isDm && (
              <div className="flex flex-wrap items-center gap-1.5 px-1 pb-2">
                {!combatActive && onStartCombat && (
                  <button
                    onClick={onStartCombat}
                    className="party-panel-action-btn party-panel-action-btn--start"
                    title="Start combat"
                  >
                    Start Combat
                  </button>
                )}
                {combatActive && (
                  <>
                    {onRollInitiative && (
                      <button
                        onClick={onRollInitiative}
                        className="party-panel-action-btn party-panel-action-btn--roll"
                        title="Roll initiative for all NPCs"
                      >
                        ⚄ Roll
                      </button>
                    )}
                    {onNextTurn && initiative.length > 0 && (
                      <button
                        onClick={onNextTurn}
                        className="party-panel-action-btn party-panel-action-btn--next"
                        title="Next turn"
                      >
                        Next ▶
                      </button>
                    )}
                    {onEndCombat && (
                      <button
                        onClick={onEndCombat}
                        className="party-panel-action-btn party-panel-action-btn--end ml-auto"
                        title="End combat"
                      >
                        End
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Initiative entries */}
            {!combatActive ? (
              <p
                className="px-1 italic"
                style={{
                  fontSize: 10,
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-body)',
                }}
              >
                {isDm ? 'Press Start to begin combat.' : 'Combat not started.'}
              </p>
            ) : initiative.length === 0 ? (
              <p
                className="px-1 italic"
                style={{
                  fontSize: 10,
                  color: 'var(--color-text-muted)',
                  fontFamily: 'var(--font-body)',
                }}
              >
                {isDm ? 'Press Roll to set initiative.' : 'Waiting for initiative…'}
              </p>
            ) : (
              <div className="flex flex-col gap-0.5">
                {initiative.map((entry, idx) => (
                  <InitiativeRow
                    key={entry.id}
                    entry={entry}
                    index={idx}
                    isDm={isDm}
                    onSetInitiative={onSetInitiative}
                    onUpdateHp={onUpdateCombatantHp}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* ── Grip tab ──────────────────────────────────────────────────────── */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        title={collapsed ? 'Expand party panel' : 'Collapse party panel'}
        className="party-panel-grip"
        style={{ width: GRIP_W }}
      >
        {/* 6-dot grip */}
        <span className="party-panel-grip-dots" aria-hidden>
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </span>
        {/* Arrow chevron */}
        <svg
          viewBox="0 0 6 10"
          fill="none"
          className="h-2.5 w-1.5"
          style={{
            color: 'var(--color-text-muted)',
            transform: collapsed ? 'rotate(0deg)' : 'rotate(180deg)',
            transition: 'transform 300ms',
          }}
        >
          <path
            d="M1 1L5 5L1 9"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </aside>
  );
}
