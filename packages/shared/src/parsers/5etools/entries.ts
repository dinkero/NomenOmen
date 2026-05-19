/**
 * Return the entries array as-is for structured storage.
 * Performs basic validation/cleanup but preserves the full structure.
 * This is for storing in JSONB alongside the flat text version.
 */
export function entriesToStructured(entries: unknown[]): unknown[] | undefined {
  if (!entries || !Array.isArray(entries) || entries.length === 0) return undefined;
  return entries;
}

/**
 * Convert 5etools entries array to plain text.
 * Handles all entry types recursively and strips {@tag} markup.
 */
export function entriesToText(entries: unknown[], depth = 0): string {
  // Guard against null/undefined/non-array input
  if (!entries || !Array.isArray(entries)) return '';

  const parts: string[] = [];

  for (const entry of entries) {
    if (entry === null || entry === undefined) {
      continue;
    }

    if (typeof entry === 'number' || typeof entry === 'boolean') {
      parts.push(String(entry));
      continue;
    }

    if (typeof entry === 'string') {
      parts.push(stripTags(entry));
      continue;
    }

    if (typeof entry !== 'object') {
      continue;
    }

    const e = entry as Record<string, unknown>;
    const type = e['type'] as string | undefined;

    switch (type) {
      case 'entries':
      case 'entry':
      case 'section': {
        const name = e['name'] as string | undefined;
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        const text = entriesToText(subEntries, depth + 1);
        if (name) {
          parts.push(`${name}: ${text}`);
        } else {
          parts.push(text);
        }
        break;
      }

      case 'list': {
        const items = (e['items'] as unknown[] | undefined) ?? [];
        const listParts: string[] = [];
        for (const item of items) {
          if (typeof item === 'string') {
            listParts.push(`• ${stripTags(item)}`);
          } else if (typeof item === 'object' && item !== null) {
            const itemObj = item as Record<string, unknown>;
            const itemName = itemObj['name'] as string | undefined;
            const itemEntries = (itemObj['entries'] as unknown[] | undefined) ?? [];
            const itemText = entriesToText(itemEntries, depth + 1);
            if (itemName) {
              listParts.push(`• ${itemName}: ${itemText}`);
            } else {
              listParts.push(`• ${itemText}`);
            }
          }
        }
        parts.push(listParts.join('\n'));
        break;
      }

      case 'table': {
        const caption = e['caption'] as string | undefined;
        const colLabels = (e['colLabels'] as string[] | undefined) ?? [];
        const rows = (e['rows'] as unknown[][] | undefined) ?? [];
        const tableParts: string[] = [];
        if (caption) {
          tableParts.push(caption);
        }
        if (colLabels.length > 0) {
          tableParts.push(colLabels.map(stripTags).join(' | '));
        }
        for (const row of rows) {
          const cells = row.map((cell) => {
            if (typeof cell === 'string') return stripTags(cell);
            if (typeof cell === 'object' && cell !== null) {
              const cellObj = cell as Record<string, unknown>;
              // Table cells can be {type: "cell", roll: {...}} or have entries
              if (cellObj['type'] === 'cell') {
                const roll = cellObj['roll'] as Record<string, unknown> | undefined;
                if (roll) {
                  const min = roll['min'] as number | undefined;
                  const max = roll['max'] as number | undefined;
                  const exact = roll['exact'] as number | undefined;
                  if (exact !== undefined) return String(exact);
                  if (min !== undefined && max !== undefined) return `${min}-${max}`;
                }
              }
              const cellEntries = (cellObj['entries'] as unknown[] | undefined) ?? [];
              if (cellEntries.length > 0) return entriesToText(cellEntries, depth + 1);
            }
            return String(cell);
          });
          tableParts.push(cells.join(' | '));
        }
        parts.push(tableParts.join('\n'));
        break;
      }

      case 'item': {
        const name = e['name'] as string | undefined;
        const itemEntries = (e['entries'] as unknown[] | undefined) ?? [];
        const text = entriesToText(itemEntries, depth + 1);
        if (name) {
          parts.push(`${name}: ${text}`);
        } else {
          parts.push(text);
        }
        break;
      }

      case 'inset':
      case 'insetReadaloud': {
        const name = e['name'] as string | undefined;
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        const text = entriesToText(subEntries, depth + 1);
        if (name) {
          parts.push(`[${name}] ${text}`);
        } else {
          parts.push(text);
        }
        break;
      }

      case 'quote': {
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        const by = e['by'] as string | undefined;
        const text = entriesToText(subEntries, depth + 1);
        if (by) {
          parts.push(`"${text}" — ${by}`);
        } else {
          parts.push(`"${text}"`);
        }
        break;
      }

      case 'abilityDc': {
        const name = e['name'] as string | undefined;
        const attributes = (e['attributes'] as string[] | undefined) ?? [];
        const attrStr = attributes.join('/').toUpperCase();
        parts.push(`${name ?? 'Spell'} save DC = 8 + proficiency bonus + ${attrStr} modifier`);
        break;
      }

      case 'abilityAttackMod': {
        const name = e['name'] as string | undefined;
        const attributes = (e['attributes'] as string[] | undefined) ?? [];
        const attrStr = attributes.join('/').toUpperCase();
        parts.push(`${name ?? 'Spell'} attack modifier = proficiency bonus + ${attrStr} modifier`);
        break;
      }

      case 'options': {
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        parts.push(entriesToText(subEntries, depth + 1));
        break;
      }

      case 'optfeature': {
        const name = e['name'] as string | undefined;
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        const text = entriesToText(subEntries, depth + 1);
        if (name) {
          parts.push(`${name}: ${text}`);
        } else {
          parts.push(text);
        }
        break;
      }

      case 'refClassFeature':
      case 'refSubclassFeature':
      case 'refOptionalfeature':
        // Reference markers — skip
        break;

      case 'image':
      case 'gallery':
        // Skip image/gallery entries
        break;

      case 'hr':
        // Horizontal rule — skip
        break;

      case 'spellcasting': {
        const name = e['name'] as string | undefined;
        const intro = (e['intro'] as unknown[] | undefined) ?? [];
        const outro = (e['outro'] as unknown[] | undefined) ?? [];
        const spellcastingParts: string[] = [];
        if (name) spellcastingParts.push(name);
        if (intro.length > 0) spellcastingParts.push(entriesToText(intro, depth + 1));
        if (outro.length > 0) spellcastingParts.push(entriesToText(outro, depth + 1));
        parts.push(spellcastingParts.join('\n'));
        break;
      }

      case 'bonus':
      case 'bonusSpeed': {
        const value = e['value'] as number | undefined;
        if (value !== undefined) {
          parts.push(value > 0 ? `+${value}` : String(value));
        }
        break;
      }

      case 'dice': {
        // {type: "dice", toRoll: [{number, faces}]}
        const toRoll = e['toRoll'] as Array<{ number: number; faces: number }> | undefined;
        if (toRoll) {
          parts.push(toRoll.map(r => `${r.number}d${r.faces}`).join('+'));
        }
        break;
      }

      case 'link': {
        const text = e['text'] as string | undefined;
        if (text) parts.push(stripTags(text));
        break;
      }

      case 'flowchart':
      case 'flowBlock':
        // Skip complex visual structures
        break;

      case 'abilityGeneric': {
        const name = e['name'] as string | undefined;
        const text = e['text'] as string | undefined;
        const textParts: string[] = [];
        if (name) textParts.push(name);
        if (text) textParts.push(stripTags(text));
        const subEntries = (e['entries'] as unknown[] | undefined) ?? [];
        if (subEntries.length > 0) textParts.push(entriesToText(subEntries, depth + 1));
        if (textParts.length > 0) parts.push(textParts.join(': '));
        break;
      }

      case 'statblock':
      case 'statblockInline':
        // Skip stat blocks (they reference other entities)
        break;

      default: {
        // Fallback: try to extract any text or entries we can
        if (e['entries'] && Array.isArray(e['entries'])) {
          parts.push(entriesToText(e['entries'] as unknown[], depth + 1));
        } else if (e['items'] && Array.isArray(e['items'])) {
          parts.push(entriesToText(e['items'] as unknown[], depth + 1));
        } else if (typeof e['text'] === 'string') {
          parts.push(stripTags(e['text']));
        }
        break;
      }
    }
  }

  return parts.filter(Boolean).join('\n\n');
}

/**
 * Strip 5etools {@tag text|...} markup to plain text.
 * Examples:
 *   {@spell Fireball} → "Fireball"
 *   {@damage 2d6} → "2d6"
 *   {@hit +5} → "+5"
 *   {@dc 15} → "DC 15"
 *   {@condition Frightened} → "Frightened"
 *   {@item Longsword} → "Longsword"
 */
export function stripTags(text: string): string {
  if (!text || typeof text !== 'string') return '';
  // Process tags iteratively until no more remain (handles nesting)
  let result = text;
  let prev = '';
  let iterations = 0;
  const maxIterations = 20; // prevent infinite loops with malformed tags
  while (prev !== result && iterations < maxIterations) {
    prev = result;
    result = result.replace(/\{@(\w+)\s*([^}]*)\}/g, (_match, tag: string, content: string) => {
      return resolveTag(tag.toLowerCase(), content.trim());
    });
    iterations++;
  }
  return result;
}

function resolveTag(tag: string, content: string): string {
  // Split on | to get parts
  const parts = content.split('|');
  const first = parts[0]?.trim() ?? '';

  switch (tag) {
    // Dice / numbers
    case 'damage':
    case 'dice':
    case 'hit':
      return first;

    case 'dc':
      return `DC ${first}`;

    case 'chance':
      return `${first}%`;

    case 'scaledice':
    case 'scaledamage':
      // {@scaledice 1d6|1-9|1d6;2d6} → first part is base
      return first;

    case 'recharge': {
      const n = parseInt(first, 10);
      if (!isNaN(n)) {
        return n === 6 ? '(Recharge 6)' : `(Recharge ${n}-6)`;
      }
      return `(Recharge ${first})`;
    }

    // Attack types
    case 'atk': {
      const types = first.split(',').map(s => s.trim().toLowerCase());
      const hasMelee = types.some(t => t.startsWith('m'));
      const hasRanged = types.some(t => t.startsWith('r'));
      const isWeapon = types.some(t => t.endsWith('w'));
      const isSpell = types.some(t => t.endsWith('s'));

      if (hasMelee && hasRanged) {
        if (isWeapon) return 'Melee or Ranged Weapon Attack';
        if (isSpell) return 'Melee or Ranged Spell Attack';
        return 'Melee or Ranged Attack';
      }
      if (hasMelee) {
        if (isSpell) return 'Melee Spell Attack';
        return 'Melee Weapon Attack';
      }
      if (hasRanged) {
        if (isSpell) return 'Ranged Spell Attack';
        return 'Ranged Weapon Attack';
      }
      return 'Attack';
    }

    // Content references — return display name (first part before |)
    case 'spell':
    case 'item':
    case 'creature':
    case 'monster':
    case 'class':
    case 'subclass':
    case 'feat':
    case 'background':
    case 'race':
    case 'condition':
    case 'disease':
    case 'status':
    case 'skill':
    case 'sense':
    case 'action':
    case 'language':
    case 'deity':
    case 'hazard':
    case 'object':
    case 'vehicle':
    case 'vehupgrade':
    case 'reward':
    case 'optfeature':
    case 'table':
    case 'variantrule':
    case 'adventure':
    case 'book':
    case 'trap':
    case 'quickref':
    case 'filter':
    case 'classfeature':
    case 'subclassfeature':
    case 'psionic':
    case 'card':
    case 'deck':
    case 'charoption':
    case 'legendarygroup':
    case 'itemmastery':
    case 'itemtype':
    case 'itementry':
    case 'itemgroup':
    case 'magicvariant':
    case 'baseitem':
      return first;

    // Formatting
    case 'bold':
    case 'b':
    case 'italic':
    case 'i':
    case 'u':
    case 's':
    case 'sup':
    case 'sub':
    case 'note':
    case 'tip':
    case 'color':
    case 'highlight':
    case 'kbd':
    case 'comic':
    case 'comicH1':
    case 'comicH2':
    case 'comicH3':
    case 'comicH4':
    case 'comicNote':
      return first;

    // Header / divider markers
    case 'h':
    case 'hr':
      return '';

    // Misc
    case 'area':
      return first;

    case 'loader':
      return first;

    case '5etools':
    case 'homestbrew':
      return first;

    default:
      // Unknown tag — return the first part (the display text)
      return first;
  }
}
