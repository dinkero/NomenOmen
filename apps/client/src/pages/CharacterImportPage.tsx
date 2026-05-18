// ---------------------------------------------------------------------------
// CharacterImportPage — upload a PDF or JSON character file and create a character
//
// Flow:
//   1. Drop or select a file (.pdf or .json)
//   2. Server parses it → preview with confidence score + extracted data summary
//   3. User reviews / edits parsed fields
//   4. Confirm → character created (with spells/items/features/attacks) → redirect to sheet
// ---------------------------------------------------------------------------

import { useState, useRef, type ReactNode } from 'react';
import { useNavigate, Link } from 'react-router';
import * as characterService from '../services/character.service';
import type { PdfImportPreview } from '../services/character.service';

type Step = 'upload' | 'preview' | 'done';

const ABILITY_KEYS = [
  'strength',
  'dexterity',
  'constitution',
  'intelligence',
  'wisdom',
  'charisma',
] as const;

function FieldInput({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string | number | null | undefined;
  onChange: (v: string) => void;
  type?: 'text' | 'number';
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <label className="text-[10px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
        {label}
      </label>
      <input
        type={type}
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className="rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-sm outline-none focus:border-[var(--color-primary)]"
      />
    </div>
  );
}

function CollapsibleSection({
  title,
  count,
  children,
  defaultOpen = false,
}: {
  title: string;
  count?: number;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)]">
      <button
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium transition hover:bg-[var(--color-surface-alt)]"
      >
        <span>
          {title}
          {count != null && (
            <span className="ml-1.5 text-xs text-[var(--color-text-muted)]">({count})</span>
          )}
        </span>
        <span className="text-xs text-[var(--color-text-muted)]">{open ? '▲' : '▼'}</span>
      </button>
      {open && <div className="border-t border-[var(--color-border)] px-3 py-2">{children}</div>}
    </div>
  );
}

export function CharacterImportPage() {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>('upload');
  const [jobId, setJobId] = useState<string | null>(null);
  const [preview, setPreview] = useState<PdfImportPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Editable preview fields
  const [name, setName] = useState('');
  const [race, setRace] = useState('');
  const [background, setBackground] = useState('');
  const [alignment, setAlignment] = useState('');
  const [className, setClassName] = useState('');
  const [level, setLevel] = useState('1');
  const [hitPointsMax, setHitPointsMax] = useState('');
  const [armorClass, setArmorClass] = useState('');
  const [abilityScores, setAbilityScores] = useState({
    strength: '',
    dexterity: '',
    constitution: '',
    intelligence: '',
    wisdom: '',
    charisma: '',
  });

  const populateFromPreview = (p: PdfImportPreview) => {
    setName(p.name ?? '');
    setRace(p.race ?? '');
    setBackground(p.background ?? '');
    setAlignment(p.alignment ?? '');
    setClassName(p.className ?? '');
    setLevel(String(p.level ?? 1));
    setHitPointsMax(String(p.hitPointsMax ?? ''));
    setArmorClass(String(p.armorClass ?? ''));
    setAbilityScores({
      strength: String(p.abilityScores.strength ?? 10),
      dexterity: String(p.abilityScores.dexterity ?? 10),
      constitution: String(p.abilityScores.constitution ?? 10),
      intelligence: String(p.abilityScores.intelligence ?? 10),
      wisdom: String(p.abilityScores.wisdom ?? 10),
      charisma: String(p.abilityScores.charisma ?? 10),
    });
  };

  const handleFileSelect = async (file: File) => {
    setError(null);
    setLoading(true);
    try {
      const resp = await characterService.submitPdfImport(file);
      setJobId(resp.jobId);

      // If already done (sync processing), fetch the preview
      if (resp.status === 'done' || resp.status === 'failed') {
        const job = await characterService.getPdfImportJob(resp.jobId);
        if (job.job.preview) {
          setPreview(job.job.preview);
          populateFromPreview(job.job.preview);
          setStep('preview');
        } else {
          setError(job.job.error ?? 'Failed to parse PDF');
        }
      } else {
        // Poll for result
        let attempts = 0;
        const poll = async () => {
          attempts++;
          const job = await characterService.getPdfImportJob(resp.jobId);
          if (job.job.status === 'done' && job.job.preview) {
            setPreview(job.job.preview);
            populateFromPreview(job.job.preview);
            setStep('preview');
          } else if (job.job.status === 'failed' || attempts > 20) {
            setError(job.job.error ?? 'Parse timed out');
          } else {
            setTimeout(poll, 500);
          }
        };
        await poll();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirm = async () => {
    if (!jobId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await characterService.confirmPdfImport(jobId, {
        name: name || undefined,
        race: race || undefined,
        background: background || undefined,
        alignment: alignment || undefined,
        className: className || undefined,
        level: level ? Number(level) : undefined,
        hitPointsMax: hitPointsMax ? Number(hitPointsMax) : undefined,
        armorClass: armorClass ? Number(armorClass) : undefined,
        abilityScores: {
          strength: abilityScores.strength ? Number(abilityScores.strength) : null,
          dexterity: abilityScores.dexterity ? Number(abilityScores.dexterity) : null,
          constitution: abilityScores.constitution ? Number(abilityScores.constitution) : null,
          intelligence: abilityScores.intelligence ? Number(abilityScores.intelligence) : null,
          wisdom: abilityScores.wisdom ? Number(abilityScores.wisdom) : null,
          charisma: abilityScores.charisma ? Number(abilityScores.charisma) : null,
        },
      });
      setStep('done');
      setTimeout(() => {
        navigate(`/characters/${result.character.id}`);
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create character');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'done') {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-20">
        <span className="text-5xl">✅</span>
        <p className="text-lg font-semibold">Character created!</p>
        <p className="text-sm text-[var(--color-text-muted)]">Redirecting to character sheet…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          to="/"
          className="rounded-md border border-[var(--color-border)] px-3 py-1.5 text-sm transition hover:bg-[var(--color-surface-alt)]"
        >
          ← Back
        </Link>
        <h1 className="text-2xl font-bold">Import Character</h1>
      </div>

      <p className="text-sm text-[var(--color-text-muted)]">
        Upload a PDF or JSON character file. The parser will extract your stats, spells, equipment, and
        features — review and edit before creating the character.
      </p>

      {error && (
        <div className="rounded-lg border border-red-700/50 bg-red-900/20 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Step 1: Upload */}
      {step === 'upload' && (
        <div
          className="flex cursor-pointer flex-col items-center gap-4 rounded-xl border-2 border-dashed border-[var(--color-border)] bg-[var(--color-surface)] p-12 transition hover:border-[var(--color-primary)] hover:bg-[var(--color-surface-alt)]"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFileSelect(file);
          }}
        >
          <span className="text-5xl">📄</span>
          <p className="text-base font-semibold">
            {loading ? 'Parsing file…' : 'Drop file here or click to browse'}
          </p>
          <p className="text-xs text-[var(--color-text-muted)]">
            Accepts .pdf (form-fillable) or .json character exports
          </p>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,application/pdf,.json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect(file);
            }}
          />
          {loading && (
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-primary)]" />
          )}
        </div>
      )}

      {/* Step 2: Preview & edit */}
      {step === 'preview' && preview && (
        <div className="space-y-4">
          {/* Parse confidence + extracted data summary */}
          <div
            className={`rounded-lg border p-3 text-sm ${
              preview.parseConfidence >= 0.7
                ? 'border-green-700/40 bg-green-900/20 text-green-300'
                : preview.parseConfidence >= 0.4
                  ? 'border-yellow-700/40 bg-yellow-900/20 text-yellow-300'
                  : 'border-red-700/40 bg-red-900/20 text-red-300'
            }`}
          >
            <div className="flex flex-wrap items-center gap-4">
              <span>Parse confidence: <strong>{Math.round(preview.parseConfidence * 100)}%</strong></span>
              {(preview.spells?.length ?? 0) > 0 && (
                <span className="text-[var(--color-text-muted)] text-xs">✦ {preview.spells!.length} spells</span>
              )}
              {(preview.attacks?.length ?? 0) > 0 && (
                <span className="text-[var(--color-text-muted)] text-xs">✦ {preview.attacks!.length} attacks</span>
              )}
              {(preview.parsedFeatures?.length ?? preview.features?.length ?? 0) > 0 && (
                <span className="text-[var(--color-text-muted)] text-xs">✦ {preview.parsedFeatures?.length ?? preview.features!.length} features</span>
              )}
              {(preview.items?.length ?? 0) > 0 && (
                <span className="text-[var(--color-text-muted)] text-xs">✦ {preview.items!.length} items</span>
              )}
              {(preview.skillProficiencies?.length ?? 0) > 0 && (
                <span className="text-[var(--color-text-muted)] text-xs">✦ {preview.skillProficiencies!.length} skills</span>
              )}
              {(preview.resources?.length ?? 0) > 0 && (
                <span className="text-[var(--color-text-muted)] text-xs">✦ {preview.resources!.length} resources</span>
              )}
            </div>
            {preview.warnings.length > 0 && (
              <ul className="mt-1 list-inside list-disc text-xs opacity-80">
                {preview.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Editable fields */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
            <p className="mb-3 text-sm font-semibold">Character Details — Review & Edit</p>

            <div className="grid grid-cols-2 gap-3">
              <FieldInput label="Name *" value={name} onChange={setName} />
              <FieldInput label="Race" value={race} onChange={setRace} />
              <FieldInput label="Class" value={className} onChange={setClassName} />
              <FieldInput label="Level" value={level} onChange={setLevel} type="number" />
              <FieldInput label="Background" value={background} onChange={setBackground} />
              <FieldInput label="Alignment" value={alignment} onChange={setAlignment} />
              <FieldInput label="Max HP" value={hitPointsMax} onChange={setHitPointsMax} type="number" />
              <FieldInput label="AC" value={armorClass} onChange={setArmorClass} type="number" />
            </div>

            {/* Ability scores */}
            <p className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
              Ability Scores
            </p>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {ABILITY_KEYS.map((key) => (
                <FieldInput
                  key={key}
                  label={key.slice(0, 3).toUpperCase()}
                  value={abilityScores[key]}
                  onChange={(v) =>
                    setAbilityScores((prev) => ({ ...prev, [key]: v }))
                  }
                  type="number"
                />
              ))}
            </div>
          </div>

          {/* ── Extracted data summary sections ── */}

          {/* Save Proficiencies */}
          {preview.saveProficiencies && (
            <CollapsibleSection title="Saving Throw Proficiencies" count={
              Object.values(preview.saveProficiencies).filter(Boolean).length
            }>
              <div className="flex flex-wrap gap-2">
                {(Object.entries(preview.saveProficiencies) as [string, boolean][])
                  .filter(([, v]) => v)
                  .map(([k]) => (
                    <span key={k} className="rounded bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs capitalize">
                      {k}
                    </span>
                  ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Skill Proficiencies */}
          {(preview.skillProficiencies?.length ?? 0) > 0 && (
            <CollapsibleSection title="Skill Proficiencies" count={preview.skillProficiencies!.length}>
              <div className="flex flex-wrap gap-2">
                {preview.skillProficiencies!.map((sk) => (
                  <span key={sk.skillName} className="rounded bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs">
                    {sk.skillName.replace(/_/g, ' ')}
                    {sk.expertise && <span className="ml-1 text-[var(--color-primary)]">(E)</span>}
                  </span>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Spells */}
          {(preview.spells?.length ?? 0) > 0 && (
            <CollapsibleSection title="Spells" count={preview.spells!.length}>
              <div className="space-y-1">
                {/* Group by level */}
                {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
                  .filter((lvl) => preview.spells!.some((s) => s.level === lvl))
                  .map((lvl) => (
                    <div key={lvl}>
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mt-1">
                        {lvl === 0 ? 'Cantrips' : `Level ${lvl}`}
                        {preview.spellSlots?.find((s) => s.level === lvl) &&
                          ` (${preview.spellSlots.find((s) => s.level === lvl)!.total} slots)`}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {preview.spells!
                          .filter((s) => s.level === lvl)
                          .map((s) => (
                            <span
                              key={s.name}
                              className={`rounded px-2 py-0.5 text-xs ${
                                s.prepared || s.alwaysPrepared
                                  ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)]'
                                  : 'bg-[var(--color-surface-alt)] text-[var(--color-text-muted)]'
                              }`}
                              title={[
                                s.school,
                                s.concentration && 'Concentration',
                                s.ritual && 'Ritual',
                                s.alwaysPrepared && 'Always Prepared',
                              ]
                                .filter(Boolean)
                                .join(' | ')}
                            >
                              {s.name}
                              {s.concentration && <span className="ml-0.5 opacity-60">C</span>}
                              {s.ritual && <span className="ml-0.5 opacity-60">R</span>}
                            </span>
                          ))}
                      </div>
                    </div>
                  ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Attacks */}
          {(preview.attacks?.length ?? 0) > 0 && (
            <CollapsibleSection title="Attacks" count={preview.attacks!.length}>
              <div className="space-y-1">
                {preview.attacks!.map((a, i) => (
                  <div key={i} className="flex items-center gap-3 rounded bg-[var(--color-surface-alt)] px-2 py-1 text-xs">
                    <span className="font-medium">{a.name}</span>
                    <span className="text-[var(--color-text-muted)]">{a.attackBonus} to hit</span>
                    <span>{a.damage} {a.damageType ?? ''}</span>
                    {a.range && <span className="text-[var(--color-text-muted)]">({a.range})</span>}
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Features */}
          {(preview.parsedFeatures?.length ?? preview.features?.length ?? 0) > 0 && (
            <CollapsibleSection title="Features" count={preview.parsedFeatures?.length ?? preview.features?.length ?? 0}>
              <div className="space-y-1">
                {(preview.parsedFeatures ?? []).map((f, i) => (
                  <div key={i} className="rounded bg-[var(--color-surface-alt)] px-2 py-1 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{f.name}</span>
                      {f.source && (
                        <span className="rounded bg-[var(--color-bg)] px-1 py-0.5 text-[10px] text-[var(--color-text-muted)] capitalize">
                          {f.source}
                        </span>
                      )}
                      {f.actionType && f.actionType !== 'passive' && (
                        <span className="rounded bg-[var(--color-bg)] px-1 py-0.5 text-[10px] text-[var(--color-text-muted)]">
                          {f.actionType.replace(/_/g, ' ')}
                        </span>
                      )}
                      {f.usesMax != null && (
                        <span className="text-[var(--color-text-muted)]">
                          ({f.usesMax} uses / {f.recharge?.replace(/_/g, ' ') ?? 'N/A'})
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {!preview.parsedFeatures?.length && preview.features?.map((f, i) => (
                  <div key={i} className="rounded bg-[var(--color-surface-alt)] px-2 py-1 text-xs whitespace-pre-line">
                    {f.slice(0, 200)}{f.length > 200 ? '…' : ''}
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Items */}
          {(preview.items?.length ?? 0) > 0 && (
            <CollapsibleSection title="Inventory" count={preview.items!.length}>
              <div className="space-y-1">
                {preview.items!.map((item, i) => (
                  <div key={i} className="flex items-center gap-2 rounded bg-[var(--color-surface-alt)] px-2 py-1 text-xs">
                    <span className="font-medium">{item.name}</span>
                    {item.quantity > 1 && <span className="text-[var(--color-text-muted)]">x{item.quantity}</span>}
                    {item.type && <span className="text-[var(--color-text-muted)]">{item.type}</span>}
                    {item.equipped && <span className="text-green-400 text-[10px]">Equipped</span>}
                    {item.attuned && <span className="text-purple-400 text-[10px]">Attuned</span>}
                    {item.rarity && <span className="text-[10px] capitalize text-[var(--color-text-muted)]">{item.rarity}</span>}
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Resources */}
          {(preview.resources?.length ?? 0) > 0 && (
            <CollapsibleSection title="Resources" count={preview.resources!.length}>
              <div className="space-y-1">
                {preview.resources!.map((r, i) => (
                  <div key={i} className="flex items-center gap-2 rounded bg-[var(--color-surface-alt)] px-2 py-1 text-xs">
                    <span className="font-medium">{r.name}</span>
                    <span className="text-[var(--color-text-muted)]">{r.current}/{r.max}</span>
                    <span className="text-[10px] text-[var(--color-text-muted)]">{r.recharge.replace(/_/g, ' ')}</span>
                  </div>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Proficiencies */}
          {(preview.proficiencies?.length ?? 0) > 0 && (
            <CollapsibleSection title="Proficiencies" count={preview.proficiencies!.length}>
              <div className="space-y-0.5">
                {preview.proficiencies!.map((p, i) => (
                  <p key={i} className="text-xs">{p}</p>
                ))}
              </div>
            </CollapsibleSection>
          )}

          {/* Currencies */}
          {preview.currencies && (preview.currencies.cp > 0 || preview.currencies.sp > 0 || preview.currencies.ep > 0 || preview.currencies.gp > 0 || preview.currencies.pp > 0) && (
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Currencies</p>
              <div className="flex gap-4 text-xs">
                {preview.currencies.cp > 0 && <span>{preview.currencies.cp} CP</span>}
                {preview.currencies.sp > 0 && <span>{preview.currencies.sp} SP</span>}
                {preview.currencies.ep > 0 && <span>{preview.currencies.ep} EP</span>}
                {preview.currencies.gp > 0 && <span>{preview.currencies.gp} GP</span>}
                {preview.currencies.pp > 0 && <span>{preview.currencies.pp} PP</span>}
              </div>
            </div>
          )}

          {/* Defenses */}
          {(preview.defenses?.length ?? 0) > 0 && (
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">Defenses</p>
              <div className="flex flex-wrap gap-2">
                {preview.defenses!.map((d, i) => (
                  <span key={i} className="rounded bg-[var(--color-surface-alt)] px-2 py-0.5 text-xs">{d}</span>
                ))}
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex gap-3">
            <button
              onClick={() => {
                setStep('upload');
                setPreview(null);
                setJobId(null);
                setError(null);
              }}
              className="rounded-md border border-[var(--color-border)] px-4 py-2 text-sm transition hover:bg-[var(--color-surface-alt)]"
            >
              ← Try another file
            </button>
            <button
              onClick={handleConfirm}
              disabled={!name.trim() || loading}
              className="rounded-md bg-[var(--color-primary)] px-6 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {loading ? 'Creating character…' : '✓ Create Character'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
