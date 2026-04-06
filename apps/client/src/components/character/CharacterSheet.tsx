// ---------------------------------------------------------------------------
// CharacterSheet — full Milestone 2 character sheet with tabbed panels
// ---------------------------------------------------------------------------

import { useState } from 'react';
import {
  ABILITY_NAMES,
  ABILITY_LABELS,
  ABILITY_ABBREVIATIONS,
  SKILL_NAMES,
  SKILL_ABILITY,
  CURRENCY_LABELS,
  CURRENCY_ABBREVIATIONS,
  abilityModifier,
  skillBonus,
} from '@nomenomen/shared';
import type {
  Character,
  CharacterAbilityScores,
  CharacterClass,
  CharacterSkill,
  CharacterSpell,
  CharacterSpellSlot,
  CharacterResource,
  CharacterCurrencies,
  CharacterFeature,
  CharacterItem,
  CharacterAttack,
  CharacterProficiency,
  SrdSpell,
  UpdateCharacterInput,
  UpdateCurrenciesInput,
  CreateAttackInput,
  CreateResourceInput,
  CreateFeatureInput,
  AddItemInput,
} from '../../types';
import {
  useUpdateCharacter,
  useUpdateCurrencies,
  useShortRest,
  useLongRest,
  useCastSpell,
  useRemoveSpell,
  useUpdateSpellSlot,
  useCreateAttack,
  useDeleteAttack,
  useCreateResource,
  useUpdateResource,
  useDeleteResource,
  useCreateFeature,
  useUpdateFeature,
  useDeleteFeature,
  useAddItem,
  useUpdateItem,
  useDeleteItem,
  useDeleteProficiency,
} from '../../hooks/useCharacters';
import { formatModifier } from '../../utils/format';
import { ApiRequestError } from '../../services/api';
import { CharacterAvatar } from './CharacterAvatar';

type TabId =
  | 'stats'
  | 'skills'
  | 'combat'
  | 'spells'
  | 'inventory'
  | 'features'
  | 'notes';

interface CharacterSheetProps {
  character: Character;
  abilityScores: CharacterAbilityScores;
  classes: CharacterClass[];
  skills?: CharacterSkill[];
  spells?: CharacterSpell[];
  srdSpellMap?: Record<string, SrdSpell>;
  spellSlots?: CharacterSpellSlot[];
  resources?: CharacterResource[];
  currencies?: CharacterCurrencies;
  features?: CharacterFeature[];
  items?: CharacterItem[];
  attacks?: CharacterAttack[];
  proficiencies?: CharacterProficiency[];
}

// ── Input widget helpers ────────────────────────────────────────────────────

function inputCls() {
  return 'rounded border border-[var(--color-border)] bg-[var(--color-bg)] px-2 py-1 text-sm outline-none focus:border-[var(--color-primary)]';
}

function btnPrimary(extra = '') {
  return `rounded-md bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[var(--color-primary-hover)] disabled:opacity-50 ${extra}`;
}

function btnSecondary(extra = '') {
  return `rounded-md border border-[var(--color-border)] px-3 py-1.5 text-xs transition hover:bg-[var(--color-surface-alt)] ${extra}`;
}

function btnDanger(extra = '') {
  return `rounded-md bg-[var(--color-danger)] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[var(--color-danger-hover)] ${extra}`;
}

// ── Main component ──────────────────────────────────────────────────────────

export function CharacterSheet({
  character,
  abilityScores,
  classes,
  skills = [],
  spells = [],
  srdSpellMap = {},
  spellSlots = [],
  resources = [],
  currencies,
  features = [],
  items = [],
  attacks = [],
  proficiencies = [],
}: CharacterSheetProps) {
  const [activeTab, setActiveTab] = useState<TabId>('stats');
  const [editing, setEditing] = useState(false);

  // Editable header fields
  const [name, setName] = useState(character.name);
  const [hpCurrent, setHpCurrent] = useState(character.hitPointsCurrent);
  const [hpMax, setHpMax] = useState(character.hitPointsMax);
  const [hpTemp, setHpTemp] = useState(character.hitPointsTemp);
  const [ac, setAc] = useState(character.armorClass);
  const [notes, setNotes] = useState(character.notes ?? '');

  const updateMutation = useUpdateCharacter();
  const shortRestMutation = useShortRest(character.id);
  const longRestMutation = useLongRest(character.id);

  const errorMessage =
    updateMutation.error instanceof ApiRequestError
      ? updateMutation.error.message
      : null;

  const handleSave = async () => {
    const input: UpdateCharacterInput = {};
    if (name !== character.name) input.name = name;
    if (hpCurrent !== character.hitPointsCurrent)
      input.hitPointsCurrent = hpCurrent;
    if (hpMax !== character.hitPointsMax) input.hitPointsMax = hpMax;
    if (hpTemp !== character.hitPointsTemp) input.hitPointsTemp = hpTemp;
    if (ac !== character.armorClass) input.armorClass = ac;
    if (notes !== (character.notes ?? '')) input.notes = notes || undefined;
    if (Object.keys(input).length > 0) {
      try {
        await updateMutation.mutateAsync({ id: character.id, input });
      } catch {
        return;
      }
    }
    setEditing(false);
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: 'stats', label: 'Stats' },
    { id: 'skills', label: 'Skills' },
    { id: 'combat', label: 'Combat' },
    { id: 'spells', label: 'Spells' },
    { id: 'inventory', label: 'Inventory' },
    { id: 'features', label: 'Features' },
    { id: 'notes', label: 'Notes & Prof.' },
  ];

  return (
    <div className="space-y-4">
      {/* ── Header ── */}
      <div className="flex items-start justify-between gap-4 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-4">
        {/* Portrait */}
        <CharacterAvatar
          name={character.name}
          portraitUrl={character.portraitUrl}
          size="lg"
          editable
          onUpload={(dataUrl) => {
            updateMutation.mutate({ id: character.id, input: { portraitUrl: dataUrl } });
          }}
        />

        <div className="flex-1 min-w-0">
          {editing ? (
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={`mb-1 text-xl font-bold w-full ${inputCls()}`}
            />
          ) : (
            <h1 className="text-2xl font-bold truncate">{character.name}</h1>
          )}
          <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-sm text-[var(--color-text-muted)]">
            {character.race && (
              <span>
                {character.race}
                {character.subrace ? ` (${character.subrace})` : ''}
              </span>
            )}
            {classes.length > 0 && (
              <span>
                ·{' '}
                {classes
                  .map((c) => `${c.className} ${c.level}`)
                  .join(' / ')}
              </span>
            )}
            {character.background && (
              <span>· {character.background}</span>
            )}
            {character.alignment && (
              <span>· {character.alignment}</span>
            )}
          </div>
          <div className="text-xs text-[var(--color-text-muted)] mt-0.5">
            Level {character.level} · {character.experiencePoints} XP ·{' '}
            Proficiency {formatModifier(character.proficiencyBonus)}
            {character.inspiration && (
              <span className="ml-2 rounded bg-yellow-700/40 px-1.5 py-0.5 text-yellow-300 text-xs">
                ✦ Inspired
              </span>
            )}
          </div>
        </div>

        {/* Combat quick-bar */}
        <div className="flex flex-wrap gap-2 items-center">
          {/* HP */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-center min-w-[64px]">
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase tracking-wide">HP</div>
            {editing ? (
              <div className="flex items-center gap-0.5 justify-center mt-0.5">
                <input
                  type="number"
                  value={hpCurrent}
                  onChange={(e) => setHpCurrent(Number(e.target.value))}
                  className={`w-10 text-center ${inputCls()}`}
                />
                <span className="text-xs">/</span>
                <input
                  type="number"
                  value={hpMax}
                  onChange={(e) => setHpMax(Number(e.target.value))}
                  className={`w-10 text-center ${inputCls()}`}
                />
              </div>
            ) : (
              <div className="text-base font-bold">
                {character.hitPointsCurrent}
                <span className="text-[var(--color-text-muted)] text-xs font-normal">
                  /{character.hitPointsMax}
                </span>
              </div>
            )}
            {(editing ? hpTemp : character.hitPointsTemp) > 0 || editing ? (
              <div className="text-[10px] text-blue-400">
                {editing ? (
                  <input
                    type="number"
                    value={hpTemp}
                    onChange={(e) => setHpTemp(Number(e.target.value))}
                    className={`w-14 text-center ${inputCls()}`}
                    placeholder="Temp"
                  />
                ) : (
                  `+${character.hitPointsTemp} temp`
                )}
              </div>
            ) : null}
          </div>

          {/* AC */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-center min-w-[52px]">
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase tracking-wide">AC</div>
            {editing ? (
              <input
                type="number"
                value={ac}
                onChange={(e) => setAc(Number(e.target.value))}
                className={`w-14 text-center ${inputCls()}`}
              />
            ) : (
              <div className="text-base font-bold">{character.armorClass}</div>
            )}
          </div>

          {/* Initiative */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-center min-w-[52px]">
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase tracking-wide">Init</div>
            <div className="text-base font-bold">
              {formatModifier(character.initiativeBonus)}
            </div>
          </div>

          {/* Speed */}
          <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-center min-w-[52px]">
            <div className="text-[10px] text-[var(--color-text-muted)] uppercase tracking-wide">Speed</div>
            <div className="text-base font-bold">{character.speed.walk}ft</div>
          </div>
        </div>

        {/* Edit / Save / Cancel */}
        <div className="flex gap-2 shrink-0">
          {editing ? (
            <>
              <button
                onClick={handleSave}
                disabled={updateMutation.isPending}
                className={btnPrimary()}
              >
                {updateMutation.isPending ? 'Saving…' : 'Save'}
              </button>
              <button onClick={() => setEditing(false)} className={btnSecondary()}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() =>
                  shortRestMutation.mutate(undefined)
                }
                disabled={shortRestMutation.isPending}
                className={btnSecondary()}
                title="Short Rest"
              >
                {shortRestMutation.isPending ? '…' : '🌙 Short'}
              </button>
              <button
                onClick={() => longRestMutation.mutate()}
                disabled={longRestMutation.isPending}
                className={btnSecondary()}
                title="Long Rest"
              >
                {longRestMutation.isPending ? '…' : '💤 Long'}
              </button>
              <button onClick={() => setEditing(true)} className={btnSecondary()}>
                Edit
              </button>
            </>
          )}
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-md bg-red-900/50 px-4 py-3 text-sm text-red-300">
          {errorMessage}
        </div>
      )}

      {/* ── Tabs ── */}
      <div className="flex gap-1 border-b border-[var(--color-border)] overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 transition whitespace-nowrap ${
              activeTab === t.id
                ? 'border-[var(--color-primary)] text-[var(--color-primary)]'
                : 'border-transparent text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Tab panels ── */}
      <div className="min-h-[300px]">
        {activeTab === 'stats' && (
          <StatsPanel abilityScores={abilityScores} character={character} />
        )}
        {activeTab === 'skills' && (
          <SkillsPanel
            abilityScores={abilityScores}
            skills={skills}
            proficiencyBonus={character.proficiencyBonus}
          />
        )}
        {activeTab === 'combat' && (
          <CombatPanel
            characterId={character.id}
            attacks={attacks}
            resources={resources}
            abilityScores={abilityScores}
            proficiencyBonus={character.proficiencyBonus}
          />
        )}
        {activeTab === 'spells' && (
          <SpellsPanel
            characterId={character.id}
            spells={spells}
            srdSpellMap={srdSpellMap}
            spellSlots={spellSlots}
            abilityScores={abilityScores}
            proficiencyBonus={character.proficiencyBonus}
            classes={classes}
          />
        )}
        {activeTab === 'inventory' && (
          <InventoryPanel
            characterId={character.id}
            items={items}
            currencies={currencies}
          />
        )}
        {activeTab === 'features' && (
          <FeaturesPanel characterId={character.id} features={features} />
        )}
        {activeTab === 'notes' && (
          <NotesPanel
            character={character}
            notes={notes}
            setNotes={setNotes}
            editing={editing}
            proficiencies={proficiencies}
            characterId={character.id}
          />
        )}
      </div>
    </div>
  );
}

// ── Stats Panel ─────────────────────────────────────────────────────────────

function StatsPanel({
  abilityScores,
  character,
}: {
  abilityScores: CharacterAbilityScores;
  character: Character;
}) {
  return (
    <div className="space-y-6">
      {/* Ability Scores */}
      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Ability Scores
        </h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {ABILITY_NAMES.map((ability) => {
            const score = abilityScores[ability];
            const mod = abilityModifier(score);
            const saveKey = `${ability}SaveProficient` as keyof CharacterAbilityScores;
            const saveProficient = abilityScores[saveKey] as boolean;
            const saveMod = mod + (saveProficient ? character.proficiencyBonus : 0);
            return (
              <div
                key={ability}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-center"
              >
                <div className="text-[10px] font-medium uppercase tracking-wide text-[var(--color-text-muted)]">
                  {ABILITY_LABELS[ability]}
                </div>
                <div className="text-3xl font-bold mt-1">{score}</div>
                <div className="text-sm text-[var(--color-primary)] font-semibold">
                  {formatModifier(mod)}
                </div>
                <div className="mt-1 text-[10px] text-[var(--color-text-muted)]">
                  Save{' '}
                  <span className={saveProficient ? 'text-green-400' : ''}>
                    {formatModifier(saveMod)}
                    {saveProficient ? ' ●' : ' ○'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Other speeds */}
      {(character.speed.fly ||
        character.speed.swim ||
        character.speed.climb ||
        character.speed.burrow) && (
        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Additional Speeds
          </h2>
          <div className="flex flex-wrap gap-3">
            {character.speed.fly && (
              <StatChip label="Fly" value={`${character.speed.fly} ft`} />
            )}
            {character.speed.swim && (
              <StatChip label="Swim" value={`${character.speed.swim} ft`} />
            )}
            {character.speed.climb && (
              <StatChip label="Climb" value={`${character.speed.climb} ft`} />
            )}
            {character.speed.burrow && (
              <StatChip label="Burrow" value={`${character.speed.burrow} ft`} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-center">
      <div className="text-xs text-[var(--color-text-muted)]">{label}</div>
      <div className="font-semibold text-sm">{value}</div>
    </div>
  );
}

// ── Skills Panel ─────────────────────────────────────────────────────────────

function SkillsPanel({
  abilityScores,
  skills,
  proficiencyBonus,
}: {
  abilityScores: CharacterAbilityScores;
  skills: CharacterSkill[];
  proficiencyBonus: number;
}) {
  const skillMap = Object.fromEntries(
    skills.map((s) => [s.skillName, s]),
  ) as Record<string, CharacterSkill>;

  const scores: Record<string, number> = {
    strength: abilityScores.strength,
    dexterity: abilityScores.dexterity,
    constitution: abilityScores.constitution,
    intelligence: abilityScores.intelligence,
    wisdom: abilityScores.wisdom,
    charisma: abilityScores.charisma,
  };

  return (
    <div>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        Skills
      </h2>
      <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        {SKILL_NAMES.map((skillName) => {
          const ability = SKILL_ABILITY[skillName];
          const entry = skillMap[skillName];
          const proficient = entry?.proficient ?? false;
          const expertise = entry?.expertise ?? false;
          const base = abilityModifier(scores[ability] ?? 10);
          const bonus = expertise
            ? base + proficiencyBonus * 2
            : proficient
            ? base + proficiencyBonus
            : base;

          return (
            <div
              key={skillName}
              className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-[var(--color-surface-alt)]"
            >
              <span
                className={`w-3 h-3 rounded-full border flex-shrink-0 ${
                  expertise
                    ? 'bg-yellow-400 border-yellow-400'
                    : proficient
                    ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                    : 'border-[var(--color-border)]'
                }`}
              />
              <span className="flex-1 text-sm capitalize">
                {skillName.replace(/_/g, ' ')}
              </span>
              <span className="text-xs text-[var(--color-text-muted)] uppercase">
                {ABILITY_ABBREVIATIONS[ability as keyof typeof ABILITY_ABBREVIATIONS]}
              </span>
              <span className="text-sm font-semibold w-8 text-right">
                {formatModifier(bonus)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-[var(--color-text-muted)]">
        ● Proficient · ◆ Expertise (yellow)
      </p>
    </div>
  );
}

// ── Combat Panel ─────────────────────────────────────────────────────────────

function CombatPanel({
  characterId,
  attacks,
  resources,
  abilityScores,
  proficiencyBonus,
}: {
  characterId: string;
  attacks: CharacterAttack[];
  resources: CharacterResource[];
  abilityScores: CharacterAbilityScores;
  proficiencyBonus: number;
}) {
  const [showAddAttack, setShowAddAttack] = useState(false);
  const [showAddResource, setShowAddResource] = useState(false);
  const createAttackMutation = useCreateAttack(characterId);
  const deleteAttackMutation = useDeleteAttack(characterId);
  const createResourceMutation = useCreateResource(characterId);
  const updateResourceMutation = useUpdateResource(characterId);
  const deleteResourceMutation = useDeleteResource(characterId);

  // New attack form
  const [atkName, setAtkName] = useState('');
  const [atkType, setAtkType] = useState('melee_weapon');
  const [atkAbility, setAtkAbility] = useState('str');
  const [atkProficient, setAtkProficient] = useState(true);
  const [atkDmgDice, setAtkDmgDice] = useState('1d6');
  const [atkDmgType, setAtkDmgType] = useState('');
  const [atkMagicBonus, setAtkMagicBonus] = useState(0);

  // New resource form
  const [resName, setResName] = useState('');
  const [resMax, setResMax] = useState(1);
  const [resRecharge, setResRecharge] = useState<'short_rest' | 'long_rest' | 'dawn'>('long_rest');

  const scores: Record<string, number> = {
    str: abilityScores.strength,
    dex: abilityScores.dexterity,
    con: abilityScores.constitution,
    int: abilityScores.intelligence,
    wis: abilityScores.wisdom,
    cha: abilityScores.charisma,
  };

  const calcAttackBonus = (atk: CharacterAttack) => {
    const abilityMod = abilityModifier(scores[atk.ability] ?? 10);
    return abilityMod + (atk.proficient ? proficiencyBonus : 0) + atk.magicBonus;
  };

  const handleAddAttack = async () => {
    if (!atkName) return;
    const input: CreateAttackInput = {
      name: atkName,
      attackType: atkType,
      ability: atkAbility,
      proficient: atkProficient,
      damageDice: atkDmgDice,
      damageType: atkDmgType || undefined,
      magicBonus: atkMagicBonus,
    };
    await createAttackMutation.mutateAsync(input);
    setAtkName('');
    setShowAddAttack(false);
  };

  const handleAddResource = async () => {
    if (!resName) return;
    const input: CreateResourceInput = {
      name: resName,
      max: resMax,
      current: resMax,
      recharge: resRecharge,
    };
    await createResourceMutation.mutateAsync(input);
    setResName('');
    setShowAddResource(false);
  };

  return (
    <div className="space-y-6">
      {/* Attacks */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Attacks
          </h2>
          <button
            onClick={() => setShowAddAttack(!showAddAttack)}
            className={btnSecondary()}
          >
            + Add Attack
          </button>
        </div>

        {showAddAttack && (
          <div className="mb-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Attack name"
                value={atkName}
                onChange={(e) => setAtkName(e.target.value)}
                className={`col-span-2 ${inputCls()}`}
              />
              <select
                value={atkType}
                onChange={(e) => setAtkType(e.target.value)}
                className={inputCls()}
              >
                <option value="melee_weapon">Melee Weapon</option>
                <option value="ranged_weapon">Ranged Weapon</option>
                <option value="melee_spell">Melee Spell</option>
                <option value="ranged_spell">Ranged Spell</option>
              </select>
              <select
                value={atkAbility}
                onChange={(e) => setAtkAbility(e.target.value)}
                className={inputCls()}
              >
                {['str', 'dex', 'con', 'int', 'wis', 'cha'].map((a) => (
                  <option key={a} value={a}>
                    {a.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                placeholder="Damage (e.g. 1d8)"
                value={atkDmgDice}
                onChange={(e) => setAtkDmgDice(e.target.value)}
                className={inputCls()}
              />
              <input
                placeholder="Damage type (e.g. piercing)"
                value={atkDmgType}
                onChange={(e) => setAtkDmgType(e.target.value)}
                className={inputCls()}
              />
              <input
                type="number"
                placeholder="Magic bonus"
                value={atkMagicBonus}
                onChange={(e) => setAtkMagicBonus(Number(e.target.value))}
                className={inputCls()}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={atkProficient}
                  onChange={(e) => setAtkProficient(e.target.checked)}
                />
                Proficient
              </label>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAddAttack}
                disabled={createAttackMutation.isPending}
                className={btnPrimary()}
              >
                Add
              </button>
              <button
                onClick={() => setShowAddAttack(false)}
                className={btnSecondary()}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {attacks.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">No attacks configured.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface)] text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Type</th>
                  <th className="px-3 py-2 text-center">Attack</th>
                  <th className="px-3 py-2 text-center">Damage</th>
                  <th className="px-3 py-2 text-center">Range</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {attacks.map((atk) => (
                  <tr key={atk.id} className="hover:bg-[var(--color-surface-alt)]">
                    <td className="px-3 py-2 font-medium">{atk.name}</td>
                    <td className="px-3 py-2 text-[var(--color-text-muted)] capitalize">
                      {atk.attackType.replace(/_/g, ' ')}
                    </td>
                    <td className="px-3 py-2 text-center font-semibold text-[var(--color-primary)]">
                      {formatModifier(calcAttackBonus(atk))}
                    </td>
                    <td className="px-3 py-2 text-center">
                      {atk.damageDice}
                      {atk.damageType && (
                        <span className="text-[var(--color-text-muted)]">
                          {' '}{atk.damageType}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center text-[var(--color-text-muted)]">
                      {atk.reachRange ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => deleteAttackMutation.mutate(atk.id)}
                        className="text-[var(--color-danger)] hover:text-red-400 text-xs"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Class Resources */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Class Resources
          </h2>
          <button
            onClick={() => setShowAddResource(!showAddResource)}
            className={btnSecondary()}
          >
            + Add Resource
          </button>
        </div>

        {showAddResource && (
          <div className="mb-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Resource name (e.g. Ki Points)"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                className={`col-span-2 ${inputCls()}`}
              />
              <input
                type="number"
                placeholder="Max"
                value={resMax}
                onChange={(e) => setResMax(Number(e.target.value))}
                className={inputCls()}
                min={1}
              />
              <select
                value={resRecharge}
                onChange={(e) =>
                  setResRecharge(
                    e.target.value as 'short_rest' | 'long_rest' | 'dawn',
                  )
                }
                className={inputCls()}
              >
                <option value="short_rest">Short Rest</option>
                <option value="long_rest">Long Rest</option>
                <option value="dawn">Dawn</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAddResource}
                disabled={createResourceMutation.isPending}
                className={btnPrimary()}
              >
                Add
              </button>
              <button onClick={() => setShowAddResource(false)} className={btnSecondary()}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {resources.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">No resources tracked.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {resources.map((res) => (
              <ResourceCard
                key={res.id}
                resource={res}
                onUse={() =>
                  updateResourceMutation.mutate({
                    resourceId: res.id,
                    input: { current: Math.max(0, res.current - 1) },
                  })
                }
                onRestore={() =>
                  updateResourceMutation.mutate({
                    resourceId: res.id,
                    input: { current: Math.min(res.max, res.current + 1) },
                  })
                }
                onDelete={() => deleteResourceMutation.mutate(res.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ResourceCard({
  resource,
  onUse,
  onRestore,
  onDelete,
}: {
  resource: CharacterResource;
  onUse: () => void;
  onRestore: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
      <div className="flex items-center justify-between mb-2">
        <div>
          <span className="font-medium text-sm">{resource.name}</span>
          <span className="ml-2 text-xs text-[var(--color-text-muted)]">
            ({resource.recharge.replace(/_/g, ' ')})
          </span>
        </div>
        <button onClick={onDelete} className="text-[var(--color-danger)] text-xs hover:text-red-400">✕</button>
      </div>
      <div className="flex items-center gap-3">
        <div className="flex gap-1">
          {Array.from({ length: resource.max }).map((_, i) => (
            <div
              key={i}
              className={`w-4 h-4 rounded-sm border ${
                i < resource.current
                  ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                  : 'border-[var(--color-border)]'
              }`}
            />
          ))}
        </div>
        <span className="text-sm font-semibold">
          {resource.current}/{resource.max}
        </span>
        <div className="ml-auto flex gap-1">
          <button onClick={onUse} className={btnSecondary('!px-2')} disabled={resource.current === 0}>
            −
          </button>
          <button onClick={onRestore} className={btnSecondary('!px-2')} disabled={resource.current === resource.max}>
            +
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Spells Panel ──────────────────────────────────────────────────────────────

function SpellsPanel({
  characterId,
  spells,
  srdSpellMap,
  spellSlots,
  abilityScores,
  proficiencyBonus,
  classes,
}: {
  characterId: string;
  spells: CharacterSpell[];
  srdSpellMap: Record<string, SrdSpell>;
  spellSlots: CharacterSpellSlot[];
  abilityScores: CharacterAbilityScores;
  proficiencyBonus: number;
  classes: CharacterClass[];
}) {
  const castSpellMutation = useCastSpell(characterId);
  const removeSpellMutation = useRemoveSpell(characterId);
  const updateSlotMutation = useUpdateSpellSlot(characterId);

  const slotMap = Object.fromEntries(
    spellSlots.map((s) => [s.slotLevel, s]),
  ) as Record<number, CharacterSpellSlot>;

  // Group spells by level
  const byLevel: Record<number, CharacterSpell[]> = {};
  for (const spell of spells) {
    const srdSpell = srdSpellMap[spell.spellId];
    const lvl = srdSpell?.level ?? 0;
    if (!byLevel[lvl]) byLevel[lvl] = [];
    byLevel[lvl].push(spell);
  }

  const levels = Object.keys(byLevel)
    .map(Number)
    .sort((a, b) => a - b);

  return (
    <div className="space-y-4">
      {/* Spell slots */}
      {spellSlots.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Spell Slots
          </h2>
          <div className="flex flex-wrap gap-3">
            {spellSlots.map((slot) => (
              <div
                key={slot.slotLevel}
                className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-center min-w-[56px]"
              >
                <div className="text-[10px] text-[var(--color-text-muted)]">
                  {slot.slotLevel === 0 ? 'Cantrip' : `Lv ${slot.slotLevel}`}
                </div>
                <div className="text-base font-bold mt-0.5">
                  {slot.total - slot.used}
                  <span className="text-xs text-[var(--color-text-muted)]">/{slot.total}</span>
                </div>
                <div className="flex gap-0.5 justify-center mt-1">
                  <button
                    onClick={() =>
                      updateSlotMutation.mutate({
                        slotLevel: slot.slotLevel,
                        used: Math.min(slot.total, slot.used + 1),
                      })
                    }
                    className="text-[10px] px-1 rounded hover:bg-[var(--color-surface-alt)]"
                    disabled={slot.used >= slot.total}
                  >
                    −
                  </button>
                  <button
                    onClick={() =>
                      updateSlotMutation.mutate({
                        slotLevel: slot.slotLevel,
                        used: Math.max(0, slot.used - 1),
                      })
                    }
                    className="text-[10px] px-1 rounded hover:bg-[var(--color-surface-alt)]"
                    disabled={slot.used === 0}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Spell list */}
      {levels.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">
          No spells in spellbook. Use the SRD Browser to find spells.
        </p>
      ) : (
        levels.map((lvl) => (
          <div key={lvl}>
            <h3 className="mb-2 text-sm font-semibold text-[var(--color-text-muted)]">
              {lvl === 0 ? 'Cantrips' : `Level ${lvl} Spells`}
            </h3>
            <div className="space-y-1">
              {(byLevel[lvl] ?? []).map((spell) => {
                const srd = srdSpellMap[spell.spellId];
                return (
                  <div
                    key={spell.id}
                    className="flex items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm truncate">
                          {srd?.name ?? spell.spellId}
                        </span>
                        {srd?.concentration && (
                          <span className="text-[10px] rounded bg-blue-900/40 text-blue-300 px-1">C</span>
                        )}
                        {srd?.ritual && (
                          <span className="text-[10px] rounded bg-purple-900/40 text-purple-300 px-1">R</span>
                        )}
                        {spell.prepared && (
                          <span className="text-[10px] rounded bg-green-900/40 text-green-300 px-1">Prep</span>
                        )}
                      </div>
                      {srd && (
                        <div className="text-xs text-[var(--color-text-muted)]">
                          {srd.castingTime} · {srd.range} · {srd.duration}
                          {srd.school && ` · ${srd.school}`}
                        </div>
                      )}
                    </div>
                    {lvl > 0 && slotMap[lvl] && (
                      <button
                        onClick={() =>
                          castSpellMutation.mutate({
                            spellId: spell.spellId,
                            slotLevel: lvl,
                          })
                        }
                        disabled={
                          castSpellMutation.isPending ||
                          (slotMap[lvl]?.used ?? 0) >= (slotMap[lvl]?.total ?? 0)
                        }
                        className={btnPrimary('!text-[10px] !px-2 !py-1')}
                        title="Cast"
                      >
                        Cast
                      </button>
                    )}
                    <button
                      onClick={() => removeSpellMutation.mutate(spell.id)}
                      className="text-[var(--color-danger)] hover:text-red-400 text-xs ml-1"
                    >
                      ✕
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// ── Inventory Panel ───────────────────────────────────────────────────────────

function InventoryPanel({
  characterId,
  items,
  currencies,
}: {
  characterId: string;
  items: CharacterItem[];
  currencies?: CharacterCurrencies;
}) {
  const addItemMutation = useAddItem(characterId);
  const updateItemMutation = useUpdateItem(characterId);
  const deleteItemMutation = useDeleteItem(characterId);
  const updateCurrenciesMutation = useUpdateCurrencies(characterId);

  const [showAddItem, setShowAddItem] = useState(false);
  const [customName, setCustomName] = useState('');
  const [qty, setQty] = useState(1);

  const [editCurrencies, setEditCurrencies] = useState(false);
  const [cp, setCp] = useState(currencies?.copper ?? 0);
  const [sp, setSp] = useState(currencies?.silver ?? 0);
  const [ep, setEp] = useState(currencies?.electrum ?? 0);
  const [gp, setGp] = useState(currencies?.gold ?? 0);
  const [pp, setPp] = useState(currencies?.platinum ?? 0);

  const handleAddItem = async () => {
    if (!customName) return;
    const input: AddItemInput = { customName, quantity: qty };
    await addItemMutation.mutateAsync(input);
    setCustomName('');
    setQty(1);
    setShowAddItem(false);
  };

  const handleSaveCurrencies = async () => {
    const input: UpdateCurrenciesInput = {
      copper: cp,
      silver: sp,
      electrum: ep,
      gold: gp,
      platinum: pp,
    };
    await updateCurrenciesMutation.mutateAsync(input);
    setEditCurrencies(false);
  };

  const currencyFields = [
    { key: 'copper', label: 'CP', value: cp, set: setCp, actual: currencies?.copper },
    { key: 'silver', label: 'SP', value: sp, set: setSp, actual: currencies?.silver },
    { key: 'electrum', label: 'EP', value: ep, set: setEp, actual: currencies?.electrum },
    { key: 'gold', label: 'GP', value: gp, set: setGp, actual: currencies?.gold },
    { key: 'platinum', label: 'PP', value: pp, set: setPp, actual: currencies?.platinum },
  ];

  return (
    <div className="space-y-6">
      {/* Currencies */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Currency
          </h2>
          {editCurrencies ? (
            <div className="flex gap-2">
              <button onClick={handleSaveCurrencies} className={btnPrimary()}>
                Save
              </button>
              <button onClick={() => setEditCurrencies(false)} className={btnSecondary()}>
                Cancel
              </button>
            </div>
          ) : (
            <button onClick={() => setEditCurrencies(true)} className={btnSecondary()}>
              Edit
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-3">
          {currencyFields.map(({ key, label, value, set, actual }) => (
            <div
              key={key}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-2 text-center min-w-[56px]"
            >
              <div className="text-[10px] text-[var(--color-text-muted)] uppercase">{label}</div>
              {editCurrencies ? (
                <input
                  type="number"
                  value={value}
                  onChange={(e) => set(Number(e.target.value))}
                  className={`w-14 text-center mt-0.5 ${inputCls()}`}
                  min={0}
                />
              ) : (
                <div className="text-base font-bold mt-0.5">{actual ?? 0}</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Items */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Inventory
          </h2>
          <button onClick={() => setShowAddItem(!showAddItem)} className={btnSecondary()}>
            + Add Item
          </button>
        </div>

        {showAddItem && (
          <div className="mb-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2">
            <div className="flex gap-2">
              <input
                placeholder="Item name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className={`flex-1 ${inputCls()}`}
              />
              <input
                type="number"
                placeholder="Qty"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                className={`w-16 ${inputCls()}`}
                min={1}
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={handleAddItem}
                disabled={addItemMutation.isPending}
                className={btnPrimary()}
              >
                Add
              </button>
              <button onClick={() => setShowAddItem(false)} className={btnSecondary()}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {items.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">Inventory is empty.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--color-border)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface)] text-xs uppercase tracking-wide text-[var(--color-text-muted)]">
                <tr>
                  <th className="px-3 py-2 text-left">Item</th>
                  <th className="px-3 py-2 text-center">Qty</th>
                  <th className="px-3 py-2 text-center">Equipped</th>
                  <th className="px-3 py-2 text-center">Attuned</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {items.map((item) => (
                  <tr key={item.id} className="hover:bg-[var(--color-surface-alt)]">
                    <td className="px-3 py-2 font-medium">
                      {item.customName ?? item.itemId ?? '—'}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() =>
                            updateItemMutation.mutate({
                              itemId: item.id,
                              input: {
                                quantity: Math.max(0, item.quantity - 1),
                              },
                            })
                          }
                          className="w-5 h-5 rounded hover:bg-[var(--color-surface-alt)] text-xs"
                        >
                          −
                        </button>
                        <span className="w-6 text-center">{item.quantity}</span>
                        <button
                          onClick={() =>
                            updateItemMutation.mutate({
                              itemId: item.id,
                              input: { quantity: item.quantity + 1 },
                            })
                          }
                          className="w-5 h-5 rounded hover:bg-[var(--color-surface-alt)] text-xs"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={item.equipped}
                        onChange={(e) =>
                          updateItemMutation.mutate({
                            itemId: item.id,
                            input: { equipped: e.target.checked },
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 text-center">
                      <input
                        type="checkbox"
                        checked={item.attuned}
                        onChange={(e) =>
                          updateItemMutation.mutate({
                            itemId: item.id,
                            input: { attuned: e.target.checked },
                          })
                        }
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => deleteItemMutation.mutate(item.id)}
                        className="text-[var(--color-danger)] hover:text-red-400 text-xs"
                      >
                        ✕
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Features Panel ────────────────────────────────────────────────────────────

function FeaturesPanel({
  characterId,
  features,
}: {
  characterId: string;
  features: CharacterFeature[];
}) {
  const createFeatureMutation = useCreateFeature(characterId);
  const updateFeatureMutation = useUpdateFeature(characterId);
  const deleteFeatureMutation = useDeleteFeature(characterId);

  const [showAdd, setShowAdd] = useState(false);
  const [fname, setFname] = useState('');
  const [fdesc, setFdesc] = useState('');
  const [fsource, setFsource] = useState('');
  const [fusesMax, setFusesMax] = useState<number | ''>('');
  const [frecharge, setFrecharge] = useState<'short_rest' | 'long_rest' | 'dawn'>('long_rest');

  const handleAdd = async () => {
    if (!fname) return;
    const input: CreateFeatureInput = {
      name: fname,
      description: fdesc || undefined,
      source: fsource || undefined,
      usesMax: fusesMax !== '' ? Number(fusesMax) : undefined,
      recharge: frecharge,
    };
    await createFeatureMutation.mutateAsync(input);
    setFname('');
    setFdesc('');
    setFsource('');
    setFusesMax('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Features & Traits
        </h2>
        <button onClick={() => setShowAdd(!showAdd)} className={btnSecondary()}>
          + Add Feature
        </button>
      </div>

      {showAdd && (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 space-y-2">
          <input
            placeholder="Feature name"
            value={fname}
            onChange={(e) => setFname(e.target.value)}
            className={`w-full ${inputCls()}`}
          />
          <textarea
            placeholder="Description (optional)"
            value={fdesc}
            onChange={(e) => setFdesc(e.target.value)}
            rows={2}
            className={`w-full ${inputCls()}`}
          />
          <div className="grid grid-cols-3 gap-2">
            <input
              placeholder="Source (class/race/feat)"
              value={fsource}
              onChange={(e) => setFsource(e.target.value)}
              className={inputCls()}
            />
            <input
              type="number"
              placeholder="Max uses (blank = unlimited)"
              value={fusesMax}
              onChange={(e) =>
                setFusesMax(e.target.value === '' ? '' : Number(e.target.value))
              }
              className={inputCls()}
              min={1}
            />
            <select
              value={frecharge}
              onChange={(e) =>
                setFrecharge(e.target.value as 'short_rest' | 'long_rest' | 'dawn')
              }
              className={inputCls()}
            >
              <option value="short_rest">Short Rest</option>
              <option value="long_rest">Long Rest</option>
              <option value="dawn">Dawn</option>
            </select>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={createFeatureMutation.isPending}
              className={btnPrimary()}
            >
              Add
            </button>
            <button onClick={() => setShowAdd(false)} className={btnSecondary()}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {features.length === 0 ? (
        <p className="text-sm text-[var(--color-text-muted)]">No features tracked.</p>
      ) : (
        <div className="space-y-3">
          {features.map((feat) => (
            <div
              key={feat.id}
              className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm">{feat.name}</span>
                    {feat.source && (
                      <span className="text-xs text-[var(--color-text-muted)] capitalize">
                        [{feat.source}]
                      </span>
                    )}
                  </div>
                  {feat.description && (
                    <p className="mt-1 text-xs text-[var(--color-text-muted)] whitespace-pre-wrap">
                      {feat.description}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => deleteFeatureMutation.mutate(feat.id)}
                  className="text-[var(--color-danger)] hover:text-red-400 text-xs shrink-0"
                >
                  ✕
                </button>
              </div>

              {feat.usesMax !== null && (
                <div className="mt-2 flex items-center gap-2">
                  <div className="flex gap-1">
                    {Array.from({ length: feat.usesMax }).map((_, i) => (
                      <div
                        key={i}
                        className={`w-4 h-4 rounded-sm border ${
                          i < (feat.usesRemaining ?? 0)
                            ? 'bg-[var(--color-primary)] border-[var(--color-primary)]'
                            : 'border-[var(--color-border)]'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-xs text-[var(--color-text-muted)]">
                    {feat.usesRemaining ?? 0}/{feat.usesMax}
                  </span>
                  <div className="ml-auto flex gap-1">
                    <button
                      onClick={() =>
                        updateFeatureMutation.mutate({
                          featureId: feat.id,
                          input: {
                            usesRemaining: Math.max(
                              0,
                              (feat.usesRemaining ?? 0) - 1,
                            ),
                          },
                        })
                      }
                      className={btnSecondary('!px-2')}
                      disabled={(feat.usesRemaining ?? 0) === 0}
                    >
                      −
                    </button>
                    <button
                      onClick={() =>
                        updateFeatureMutation.mutate({
                          featureId: feat.id,
                          input: {
                            usesRemaining: Math.min(
                              feat.usesMax!,
                              (feat.usesRemaining ?? 0) + 1,
                            ),
                          },
                        })
                      }
                      className={btnSecondary('!px-2')}
                      disabled={(feat.usesRemaining ?? 0) >= feat.usesMax!}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Notes & Proficiencies Panel ───────────────────────────────────────────────

function NotesPanel({
  character,
  notes,
  setNotes,
  editing,
  proficiencies,
  characterId,
}: {
  character: Character;
  notes: string;
  setNotes: (v: string) => void;
  editing: boolean;
  proficiencies: CharacterProficiency[];
  characterId: string;
}) {
  const deleteProf = useDeleteProficiency(characterId);

  const byType = proficiencies.reduce<Record<string, CharacterProficiency[]>>(
    (acc, p) => {
      if (!acc[p.type]) acc[p.type] = [];
      (acc[p.type] as CharacterProficiency[]).push(p);
      return acc;
    },
    {},
  );

  return (
    <div className="space-y-6">
      {/* Notes */}
      <div>
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Notes
        </h2>
        {editing ? (
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={6}
            className={`w-full ${inputCls()}`}
          />
        ) : (
          <p className="whitespace-pre-wrap text-sm text-[var(--color-text-muted)]">
            {character.notes || 'No notes yet.'}
          </p>
        )}
      </div>

      {/* Proficiencies */}
      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          Proficiencies & Languages
        </h2>
        {proficiencies.length === 0 ? (
          <p className="text-sm text-[var(--color-text-muted)]">None listed.</p>
        ) : (
          <div className="space-y-3">
            {Object.entries(byType).map(([type, profs]) => (
              <div key={type}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-text-muted)] mb-1 capitalize">
                  {type}
                </h3>
                <div className="flex flex-wrap gap-2">
                  {profs.map((p) => (
                    <span
                      key={p.id}
                      className="flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-0.5 text-xs"
                    >
                      {p.name}
                      <button
                        onClick={() => deleteProf.mutate(p.id)}
                        className="text-[var(--color-danger)] hover:text-red-400 ml-0.5"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
