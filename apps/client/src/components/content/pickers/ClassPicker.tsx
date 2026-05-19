// ---------------------------------------------------------------------------
// ClassPicker — content picker for D&D classes
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react';
import type { CampaignContentResolved } from '@nomenomen/shared';
import { ContentPickerBase, PickerSelect, useSourceFilter } from './ContentPickerBase';
import type { PickerSelection } from './ContentPickerBase';

// ── Types ──────────────────────────────────────────────────────────────────

interface ClassPickerProps {
  campaignId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelect: (cls: PickerSelection) => void;
  inline?: boolean;
}

// ── Helpers ────────────────────────────────────────────────────────────────

function getHitDie(data: Record<string, unknown>): number | null {
  const hd = data.hd;
  if (typeof hd === 'number') return hd;
  if (typeof hd === 'object' && hd !== null) {
    const faces = (hd as Record<string, unknown>).faces;
    if (typeof faces === 'number') return faces;
  }
  return null;
}

function isSpellcaster(data: Record<string, unknown>): boolean {
  // Check spellcastingAbility or casterProgression
  if (data.spellcastingAbility) return true;
  if (data.casterProgression) return true;
  // Check if there are any spell-related class features
  const features = data.classFeatures;
  if (Array.isArray(features)) {
    const featureNames = features
      .flat()
      .filter((f): f is Record<string, unknown> => typeof f === 'object' && f !== null)
      .map((f) => (f.classFeature as string) ?? '')
      .join(' ')
      .toLowerCase();
    if (featureNames.includes('spellcasting')) return true;
  }
  return false;
}

function getSpellcastingAbility(data: Record<string, unknown>): string | null {
  const sca = data.spellcastingAbility;
  if (typeof sca === 'string') {
    const map: Record<string, string> = {
      str: 'Strength', dex: 'Dexterity', con: 'Constitution',
      int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma',
    };
    return map[sca] ?? sca.toUpperCase();
  }
  return null;
}

function getSavingThrows(data: Record<string, unknown>): string[] {
  const profs = data.proficiency;
  if (!Array.isArray(profs)) return [];
  const abbrevMap: Record<string, string> = {
    str: 'STR', dex: 'DEX', con: 'CON', int: 'INT', wis: 'WIS', cha: 'CHA',
  };
  return profs.map((p) => abbrevMap[String(p)] ?? String(p).toUpperCase());
}

function getArmorProficiencies(data: Record<string, unknown>): string[] {
  const sp = data.startingProficiencies;
  if (typeof sp !== 'object' || sp === null) return [];
  const armor = (sp as Record<string, unknown>).armor;
  if (!Array.isArray(armor)) return [];
  return armor.map((a) => {
    if (typeof a === 'string') return a;
    if (typeof a === 'object' && a !== null) {
      const full = (a as Record<string, unknown>).full;
      if (typeof full === 'string') return full;
      const proficiency = (a as Record<string, unknown>).proficiency;
      if (typeof proficiency === 'string') return proficiency;
    }
    return String(a);
  });
}

function getWeaponProficiencies(data: Record<string, unknown>): string[] {
  const sp = data.startingProficiencies;
  if (typeof sp !== 'object' || sp === null) return [];
  const weapons = (sp as Record<string, unknown>).weapons;
  if (!Array.isArray(weapons)) return [];
  return weapons.map((w) => {
    if (typeof w === 'string') return w;
    if (typeof w === 'object' && w !== null) {
      const full = (w as Record<string, unknown>).full;
      if (typeof full === 'string') return full;
    }
    return String(w);
  });
}

function getSkillChoices(data: Record<string, unknown>): { from: string[]; count: number } | null {
  const sp = data.startingProficiencies;
  if (typeof sp !== 'object' || sp === null) return null;
  const skills = (sp as Record<string, unknown>).skills;
  if (!Array.isArray(skills)) return null;
  for (const entry of skills) {
    if (typeof entry === 'object' && entry !== null) {
      const choose = entry as Record<string, unknown>;
      const from = choose.from;
      const count = choose.count;
      if (Array.isArray(from) && typeof count === 'number') {
        return {
          from: from.map((s) => {
            if (typeof s === 'string') return s;
            if (typeof s === 'object' && s !== null) {
              return (s as Record<string, unknown>).skill as string ?? String(s);
            }
            return String(s);
          }),
          count,
        };
      }
    }
  }
  return null;
}

function getFeaturePreview(data: Record<string, unknown>, maxLevel: number = 3): string[] {
  const features = data.classFeatures;
  if (!Array.isArray(features)) return [];
  const results: string[] = [];
  for (const entry of features.flat()) {
    if (typeof entry === 'object' && entry !== null) {
      const cf = (entry as Record<string, unknown>).classFeature;
      if (typeof cf === 'string') {
        // Format: "Feature Name|Class|Source|Level"
        const parts = cf.split('|');
        const featureName = parts[0];
        const level = parts[3] ? parseInt(parts[3], 10) : null;
        if (level && level <= maxLevel && featureName) {
          results.push(`Lv${level}: ${featureName}`);
        }
      }
    } else if (typeof entry === 'string') {
      // String format: "Feature Name|Class|Source|Level"
      const parts = entry.split('|');
      const featureName = parts[0];
      const level = parts[3] ? parseInt(parts[3], 10) : null;
      if (level && level <= maxLevel && featureName) {
        results.push(`Lv${level}: ${featureName}`);
      }
    }
  }
  return results;
}

// ── Render functions ───────────────────────────────────────────────────────

function renderClassItem(item: CampaignContentResolved, _isSelected: boolean) {
  const data = item.resolvedData;
  const hd = getHitDie(data);
  const caster = isSpellcaster(data);

  return (
    <div>
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium truncate">{item.name}</span>
        <span className="shrink-0 rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-[10px] text-[var(--color-text-muted)]">
          {item.source}
        </span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 flex-wrap text-xs text-[var(--color-text-muted)]">
        {hd && <span>d{hd} Hit Die</span>}
        {caster && (
          <span className="inline-flex items-center gap-0.5 text-purple-400">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5z" />
              <path d="M2 17l10 5 10-5" />
              <path d="M2 12l10 5 10-5" />
            </svg>
            Spellcaster
          </span>
        )}
      </div>
    </div>
  );
}

function renderClassDetail(data: Record<string, unknown>) {
  const hd = getHitDie(data);
  const saves = getSavingThrows(data);
  const caster = isSpellcaster(data);
  const scAbility = getSpellcastingAbility(data);
  const armorProfs = getArmorProficiencies(data);
  const weaponProfs = getWeaponProficiencies(data);
  const skills = getSkillChoices(data);
  const features = getFeaturePreview(data, 5);

  const labelCls = 'text-xs font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mb-1';
  const sectionCls = 'space-y-1';

  return (
    <div className="space-y-4 text-sm">
      {/* Quick stats */}
      <div className="grid grid-cols-2 gap-3">
        {hd && (
          <div className={sectionCls}>
            <p className={labelCls}>Hit Die</p>
            <p className="text-lg font-semibold">d{hd}</p>
          </div>
        )}
        {saves.length > 0 && (
          <div className={sectionCls}>
            <p className={labelCls}>Saving Throws</p>
            <div className="flex gap-1">
              {saves.map((s) => (
                <span key={s} className="rounded bg-[var(--color-surface-alt)] px-1.5 py-0.5 text-xs font-medium">
                  {s}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Spellcasting */}
      {caster && (
        <div className={sectionCls}>
          <p className={labelCls}>Spellcasting</p>
          <p className="text-xs">
            {scAbility ? `${scAbility}-based spellcasting` : 'This class has spellcasting abilities'}
          </p>
        </div>
      )}

      {/* Armor Proficiencies */}
      {armorProfs.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Armor Proficiencies</p>
          <p className="text-xs capitalize">{armorProfs.join(', ')}</p>
        </div>
      )}

      {/* Weapon Proficiencies */}
      {weaponProfs.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Weapon Proficiencies</p>
          <p className="text-xs capitalize">{weaponProfs.join(', ')}</p>
        </div>
      )}

      {/* Skill Choices */}
      {skills && (
        <div className={sectionCls}>
          <p className={labelCls}>Skill Proficiencies</p>
          <p className="text-xs">
            Choose {skills.count} from: <span className="capitalize">{skills.from.join(', ')}</span>
          </p>
        </div>
      )}

      {/* Feature Preview */}
      {features.length > 0 && (
        <div className={sectionCls}>
          <p className={labelCls}>Early Features</p>
          <ul className="space-y-0.5">
            {features.map((f, i) => (
              <li key={i} className="flex items-start gap-1.5 text-xs">
                <span className="text-[var(--color-primary)] mt-0.5 shrink-0">&#9670;</span>
                {f}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

// ── Component ──────────────────────────────────────────────────────────────

export function ClassPicker({ campaignId, isOpen, onClose, onSelect, inline }: ClassPickerProps) {
  const [sourceFilter, setSourceFilter] = useState('');
  const sources = useSourceFilter(campaignId);

  const sourceOptions = useMemo(
    () => sources.map((s) => ({ value: s.source, label: s.sourceName })),
    [sources],
  );

  const filters = useMemo(() => {
    const f: Record<string, string | undefined> = {};
    if (sourceFilter) f.source = sourceFilter;
    return f;
  }, [sourceFilter]);

  const filterControls = (
    <PickerSelect
      label="Source"
      value={sourceFilter}
      onChange={setSourceFilter}
      options={sourceOptions}
      placeholder="All sources"
    />
  );

  return (
    <ContentPickerBase
      campaignId={campaignId}
      contentType="class"
      title="Choose a Class"
      isOpen={isOpen}
      onClose={onClose}
      onSelect={onSelect}
      inline={inline}
      filters={filters}
      filterControls={filterControls}
      renderItem={renderClassItem}
      renderDetail={renderClassDetail}
    />
  );
}
