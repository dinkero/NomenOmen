// ---------------------------------------------------------------------------
// ContentDetailPanel — right-side slide-over panel for content entry details
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { ContentType } from '@nomenomen/shared';
import {
  useContentDetail,
  useContentOverride,
  useRevertOverride,
} from '../../hooks/useContentLibrary';

interface ContentDetailPanelProps {
  campaignId: string;
  contentType: ContentType;
  contentId: string;
  isDm: boolean;
  onClose: () => void;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function asString(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val);
}

function asNumber(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
}

function Badge({ label, variant = 'default' }: { label: string; variant?: 'default' | 'blue' | 'purple' | 'gold' | 'red' }) {
  const colors: Record<string, string> = {
    default: 'bg-[var(--color-surface-alt)] text-[var(--color-text-muted)]',
    blue: 'bg-blue-900/30 text-blue-300',
    purple: 'bg-purple-900/30 text-purple-300',
    gold: 'bg-amber-900/30 text-amber-300',
    red: 'bg-red-900/30 text-red-300',
  };
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-medium ${colors[variant] ?? colors.default}`}
    >
      {label}
    </span>
  );
}

function StatRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <div>
      <span className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
        {label}
      </span>
      <p className="text-sm mt-0.5">{String(value)}</p>
    </div>
  );
}

// ── Content renderers ─────────────────────────────────────────────────────────

function SpellDetail({ data }: { data: Record<string, unknown> }) {
  const level = asNumber(data.level);
  const school = asString(data.school);
  const castingTime = asString(data.castingTime);
  const range = asString(data.range);
  const components = asString(data.components);
  const material = asString(data.material);
  const duration = asString(data.duration);
  const concentration = Boolean(data.concentration);
  const ritual = Boolean(data.ritual);
  const description = asString(data.description);
  const higherLevels = asString(data.higherLevels);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Badge
          label={level === 0 ? 'Cantrip' : `Level ${level}`}
          variant="blue"
        />
        {school && <Badge label={school} />}
        {concentration && <Badge label="Concentration" variant="purple" />}
        {ritual && <Badge label="Ritual" variant="gold" />}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        <StatRow label="Casting Time" value={castingTime} />
        <StatRow label="Range" value={range} />
        <StatRow
          label="Components"
          value={[components, material ? `(${material})` : null].filter(Boolean).join(' ')}
        />
        <StatRow
          label="Duration"
          value={[concentration ? 'Concentration, ' : '', duration].join('')}
        />
      </div>

      {description && (
        <div className="text-sm whitespace-pre-line leading-relaxed">{description}</div>
      )}

      {higherLevels && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-1">
            At Higher Levels
          </p>
          <p className="text-sm">{higherLevels}</p>
        </div>
      )}
    </div>
  );
}

function MonsterDetail({ data }: { data: Record<string, unknown> }) {
  const size = asString(data.size);
  const type = asString(data.type);
  const alignment = asString(data.alignment);
  const ac = data.ac;
  const hp = data.hp;
  const speed = asString(data.speed);
  const str = asNumber(data.str);
  const dex = asNumber(data.dex);
  const con = asNumber(data.con);
  const int = asNumber(data.int);
  const wis = asNumber(data.wis);
  const cha = asNumber(data.cha);
  const cr = asString(data.cr);
  const description = asString(data.description);

  const modStr = (val: number | null) => {
    if (val === null) return '—';
    const mod = Math.floor((val - 10) / 2);
    return `${val} (${mod >= 0 ? '+' : ''}${mod})`;
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {size && <Badge label={size} />}
        {type && <Badge label={type} />}
        {cr && <Badge label={`CR ${cr}`} variant="red" />}
      </div>

      {alignment && (
        <p className="text-xs text-[var(--color-text-muted)] italic">{alignment}</p>
      )}

      <div className="grid grid-cols-3 gap-x-4 gap-y-2">
        {ac !== undefined && ac !== null && (
          <StatRow label="Armor Class" value={typeof ac === 'object' ? JSON.stringify(ac) : String(ac)} />
        )}
        {hp !== undefined && hp !== null && (
          <StatRow label="Hit Points" value={typeof hp === 'object' ? JSON.stringify(hp) : String(hp)} />
        )}
        <StatRow label="Speed" value={speed} />
      </div>

      {(str !== null || dex !== null || con !== null) && (
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-1">
            Ability Scores
          </p>
          <div className="grid grid-cols-6 gap-1 text-center">
            {(
              [
                ['STR', str],
                ['DEX', dex],
                ['CON', con],
                ['INT', int],
                ['WIS', wis],
                ['CHA', cha],
              ] as [string, number | null][]
            ).map(([label, val]) => (
              <div
                key={label}
                className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] p-1"
              >
                <div className="text-[10px] text-[var(--color-text-muted)]">{label}</div>
                <div className="text-xs font-semibold">{modStr(val)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {description && (
        <div className="text-sm whitespace-pre-line leading-relaxed">{description}</div>
      )}
    </div>
  );
}

function ItemDetail({ data }: { data: Record<string, unknown> }) {
  const itemType = asString(data.type);
  const rarity = asString(data.rarity);
  const requiresAttunement = Boolean(data.requiresAttunement);
  const damage = asString(data.damage);
  const damageType = asString(data.damageType);
  const ac = asString(data.ac);
  const weight = data.weight !== undefined ? asString(data.weight) : null;
  const value = asString(data.value);
  const description = asString(data.description);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {itemType && <Badge label={itemType} />}
        {rarity && rarity !== 'none' && (
          <Badge
            label={rarity.charAt(0).toUpperCase() + rarity.slice(1)}
            variant={
              rarity === 'legendary' || rarity === 'artifact'
                ? 'gold'
                : rarity === 'very rare' || rarity === 'rare'
                  ? 'purple'
                  : 'default'
            }
          />
        )}
        {requiresAttunement && <Badge label="Requires Attunement" variant="blue" />}
      </div>

      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {damage && <StatRow label="Damage" value={`${damage}${damageType ? ` ${damageType}` : ''}`} />}
        {ac && <StatRow label="AC" value={ac} />}
        {weight && <StatRow label="Weight" value={`${weight} lb.`} />}
        {value && <StatRow label="Value" value={value} />}
      </div>

      {description && (
        <div className="text-sm whitespace-pre-line leading-relaxed">{description}</div>
      )}
    </div>
  );
}

function GenericDetail({ data }: { data: Record<string, unknown> }) {
  const description = asString(data.description);
  const fluff = asString(data.fluff);
  const entries = data.entries;

  const text = description || fluff || (typeof entries === 'string' ? entries : '');

  return (
    <div className="space-y-3">
      {text && (
        <div className="text-sm whitespace-pre-line leading-relaxed">{text}</div>
      )}
      {!text && (
        <p className="text-sm text-[var(--color-text-muted)] italic">No description available.</p>
      )}
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────

export function ContentDetailPanel({
  campaignId,
  contentType,
  contentId,
  isDm,
  onClose,
}: ContentDetailPanelProps) {
  const { data, isLoading, error } = useContentDetail(campaignId, contentType, contentId);
  const overrideMutation = useContentOverride(campaignId);
  const revertMutation = useRevertOverride(campaignId);

  const [editingOverride, setEditingOverride] = useState(false);
  const [overrideJson, setOverrideJson] = useState('');
  const [jsonError, setJsonError] = useState('');

  const content = data?.content;

  const handleEditOverride = () => {
    setOverrideJson(
      content?.hasOverride
        ? JSON.stringify(content.resolvedData, null, 2)
        : '{}',
    );
    setJsonError('');
    setEditingOverride(true);
  };

  const handleSaveOverride = () => {
    try {
      const parsed = JSON.parse(overrideJson) as Record<string, unknown>;
      overrideMutation.mutate(
        { contentType, contentId, overrideData: parsed },
        { onSuccess: () => setEditingOverride(false) },
      );
      setJsonError('');
    } catch {
      setJsonError('Invalid JSON — please fix before saving.');
    }
  };

  const handleRevert = () => {
    if (confirm('Remove the DM override for this entry? It will revert to the original data.')) {
      revertMutation.mutate({ contentType, contentId });
    }
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40"
        onClick={onClose}
        aria-hidden
      />

      {/* Panel */}
      <div
        className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-lg overflow-y-auto border-l border-[var(--color-border)] bg-[var(--color-bg)] shadow-2xl"
        role="dialog"
        aria-modal="true"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-bg)] px-5 py-3">
          <div className="min-w-0 flex-1">
            {content ? (
              <>
                <h2 className="text-base font-bold truncate">{content.resolvedData.name as string ?? 'Untitled'}</h2>
                <p className="text-xs text-[var(--color-text-muted)] mt-0.5">
                  {content.source}
                  {content.hasOverride && (
                    <span className="ml-2 inline-block rounded bg-amber-900/30 text-amber-300 px-1.5 py-0.5 text-[10px]">
                      DM Override
                    </span>
                  )}
                </p>
              </>
            ) : (
              <h2 className="text-base font-bold">Loading…</h2>
            )}
          </div>
          <button
            onClick={onClose}
            className="ml-4 shrink-0 text-[var(--color-text-muted)] hover:text-[var(--color-text)] text-lg leading-none"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* Body */}
        <div className="px-5 py-4">
          {isLoading && (
            <div className="flex items-center justify-center py-12 text-[var(--color-text-muted)]">
              Loading…
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-800/50 bg-red-900/20 p-4 text-sm text-red-300">
              Failed to load content details.
            </div>
          )}

          {content && (
            <div className="space-y-6">
              {/* Content type renderer */}
              {contentType === 'spell' && (
                <SpellDetail data={content.resolvedData} />
              )}
              {contentType === 'monster' && (
                <MonsterDetail data={content.resolvedData} />
              )}
              {(contentType === 'item' || contentType === 'base_item') && (
                <ItemDetail data={content.resolvedData} />
              )}
              {contentType !== 'spell' &&
                contentType !== 'monster' &&
                contentType !== 'item' &&
                contentType !== 'base_item' && (
                  <GenericDetail data={content.resolvedData} />
                )}

              {/* DM override section */}
              {isDm && (
                <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                    DM Override
                  </p>

                  {!editingOverride ? (
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        onClick={handleEditOverride}
                        className="rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-1.5 text-xs hover:bg-[var(--color-surface-alt)] transition"
                      >
                        {content.hasOverride ? 'Edit Override' : 'Add Override'}
                      </button>
                      {content.hasOverride && (
                        <button
                          onClick={handleRevert}
                          disabled={revertMutation.isPending}
                          className="rounded-md border border-red-800/50 px-3 py-1.5 text-xs text-red-300 hover:bg-red-900/20 transition disabled:opacity-50"
                        >
                          {revertMutation.isPending ? 'Reverting…' : 'Revert Override'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-xs text-[var(--color-text-muted)]">
                        Edit the JSON override. This will be merged on top of the original data.
                      </p>
                      <textarea
                        value={overrideJson}
                        onChange={(e) => {
                          setOverrideJson(e.target.value);
                          setJsonError('');
                        }}
                        rows={12}
                        className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-mono outline-none focus:border-[var(--color-primary)] resize-y"
                        spellCheck={false}
                      />
                      {jsonError && (
                        <p className="text-xs text-red-400">{jsonError}</p>
                      )}
                      {overrideMutation.isError && (
                        <p className="text-xs text-red-400">Failed to save override. Try again.</p>
                      )}
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handleSaveOverride}
                          disabled={overrideMutation.isPending}
                          className="btn-fantasy text-xs px-3 py-1.5 disabled:opacity-50"
                        >
                          {overrideMutation.isPending ? 'Saving…' : 'Save Override'}
                        </button>
                        <button
                          onClick={() => setEditingOverride(false)}
                          className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs hover:bg-[var(--color-surface-alt)] transition"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
