/**
 * Resolve _copy inheritance within a dataset.
 * Entities with _copy.name reference another entity in the same array.
 * The copy replaces itself with the referenced entity's data, then applies _mod overrides.
 *
 * Note: Full deep _mod application (add/remove entries, etc.) is complex and is handled
 * server-side with the full dataset. Here we do a best-effort shallow merge so parsers
 * receive a usable object even without the full resolution pipeline.
 */
export function resolveCopies<T extends {
  name: string;
  source?: string;
  _copy?: { name: string; source?: string; _mod?: Record<string, unknown> };
}>(entities: T[]): T[] {
  // Build lookup map: "name||source" → entity
  const byKey = new Map<string, T>();
  for (const entity of entities) {
    const key = makeKey(entity.name, entity.source);
    byKey.set(key, entity);
  }

  return entities.map((entity) => {
    if (!entity._copy) return entity;

    const copyRef = entity._copy;
    const sourceKey = makeKey(copyRef.name, copyRef.source ?? entity.source);
    const base = byKey.get(sourceKey);

    if (!base) {
      // Referenced entity not found in this array — return as-is (unresolved)
      return entity;
    }

    // Shallow merge: base fields overridden by entity's own fields,
    // then _copy._mod is applied on top.
    const merged: T = {
      ...base,
      ...Object.fromEntries(
        Object.entries(entity).filter(([k]) => k !== '_copy' && entity[k as keyof T] !== undefined)
      ),
    } as T;

    // Apply _mod overrides (shallow only — full resolution requires server-side logic)
    if (copyRef._mod) {
      applyMod(merged as Record<string, unknown>, copyRef._mod);
    }

    // Remove the _copy marker from the resolved entity
    delete (merged as Record<string, unknown>)['_copy'];

    return merged;
  });
}

function makeKey(name: string, source?: string): string {
  return `${name.toLowerCase()}||${(source ?? '').toLowerCase()}`;
}

/**
 * Apply a _mod object to a target entity.
 * Supports the most common _mod operations used in 5etools:
 *   - { "entries": { "mode": "appendArr", "items": [...] } }
 *   - { "entries": { "mode": "prependArr", "items": [...] } }
 *   - { "entries": { "mode": "insertArr", "index": n, "items": [...] } }
 *   - { "entries": { "mode": "removeArr", "names": [...] } }
 *   - { "entries": { "mode": "replaceArr", "replace": {...}, "with": {...} } }
 *   - { "*": { "mode": "...", ... } }  (wildcard field)
 *   - Direct value overrides: { "field": value }
 */
function applyMod(target: Record<string, unknown>, mod: Record<string, unknown>): void {
  for (const [field, modValue] of Object.entries(mod)) {
    if (field === '_') continue; // internal marker

    if (typeof modValue === 'object' && modValue !== null && !Array.isArray(modValue)) {
      const modObj = modValue as Record<string, unknown>;
      const mode = modObj['mode'] as string | undefined;

      if (mode) {
        const targetField = field === '*' ? null : field;
        applyModOperation(target, targetField, mode, modObj);
      } else {
        // Direct object merge
        if (typeof target[field] === 'object' && target[field] !== null && !Array.isArray(target[field])) {
          target[field] = { ...(target[field] as Record<string, unknown>), ...modObj };
        } else {
          target[field] = modValue;
        }
      }
    } else {
      // Direct value override
      target[field] = modValue;
    }
  }
}

function applyModOperation(
  target: Record<string, unknown>,
  field: string | null,
  mode: string,
  modObj: Record<string, unknown>
): void {
  const key = field ?? Object.keys(target).find(k => Array.isArray(target[k])) ?? 'entries';
  const arr = target[key];

  switch (mode) {
    case 'appendArr': {
      const items = modObj['items'] as unknown[] | undefined ?? [];
      if (Array.isArray(arr)) {
        target[key] = [...arr, ...items];
      } else {
        target[key] = [...items];
      }
      break;
    }

    case 'prependArr': {
      const items = modObj['items'] as unknown[] | undefined ?? [];
      if (Array.isArray(arr)) {
        target[key] = [...items, ...arr];
      } else {
        target[key] = [...items];
      }
      break;
    }

    case 'insertArr': {
      const items = modObj['items'] as unknown[] | undefined ?? [];
      const index = modObj['index'] as number | undefined ?? 0;
      if (Array.isArray(arr)) {
        const copy = [...arr];
        copy.splice(index, 0, ...items);
        target[key] = copy;
      } else {
        target[key] = [...items];
      }
      break;
    }

    case 'removeArr': {
      const names = modObj['names'] as string[] | undefined ?? [];
      if (Array.isArray(arr)) {
        target[key] = arr.filter((item) => {
          if (typeof item === 'object' && item !== null) {
            const itemName = (item as Record<string, unknown>)['name'] as string | undefined;
            return !names.includes(itemName ?? '');
          }
          return true;
        });
      }
      break;
    }

    case 'replaceArr': {
      const replace = modObj['replace'] as Record<string, unknown> | undefined;
      const withItem = modObj['with'] as unknown;
      if (Array.isArray(arr) && replace) {
        target[key] = arr.map((item) => {
          if (typeof item === 'object' && item !== null) {
            const itemObj = item as Record<string, unknown>;
            const matches = Object.entries(replace).every(([k, v]) => itemObj[k] === v);
            if (matches) return withItem;
          }
          return item;
        });
      }
      break;
    }

    case 'replaceTxt': {
      // Replace text within string entries — skip (complex, server handles)
      break;
    }

    case 'addSkills':
    case 'addSenses':
    case 'addSpells':
    case 'removeSpells':
    case 'replaceSpells':
    case 'addImmunities':
    case 'addResistances':
    case 'addVulnerabilities':
    case 'addConditionImmunities':
    case 'addTraitTags':
    case 'addActionTags':
    case 'addLanguageTags':
    case 'addCreatureTypeTag':
    case 'addMiscTag':
    case 'addAttackBonus':
    case 'scalarAddHit':
    case 'scalarAddDc':
    case 'scalarMultXp':
    case 'scalarMultHp': {
      // These require complex domain logic — leave for server-side resolution
      break;
    }

    default:
      // Unknown mode — ignore
      break;
  }
}
