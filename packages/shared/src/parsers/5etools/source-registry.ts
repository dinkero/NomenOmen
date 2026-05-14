// Built-in source code → display name map (common ones)
// Full list loaded from 5etools books.json/adventures.json at runtime
export const KNOWN_SOURCES: Record<string, { name: string; group: 'core' | 'supplement' | 'adventure' | 'other'; edition?: 'classic' | 'one' }> = {
  'PHB': { name: "Player's Handbook (2014)", group: 'core', edition: 'classic' },
  'DMG': { name: "Dungeon Master's Guide (2014)", group: 'core', edition: 'classic' },
  'MM': { name: "Monster Manual (2014)", group: 'core', edition: 'classic' },
  'XPHB': { name: "Player's Handbook (2024)", group: 'core', edition: 'one' },
  'XDMG': { name: "Dungeon Master's Guide (2024)", group: 'core', edition: 'one' },
  'XMM': { name: "Monster Manual (2024)", group: 'core', edition: 'one' },
  'SRD': { name: 'SRD 5.1', group: 'core', edition: 'classic' },
  'XGE': { name: "Xanathar's Guide to Everything", group: 'supplement', edition: 'classic' },
  'TCE': { name: "Tasha's Cauldron of Everything", group: 'supplement', edition: 'classic' },
  'VGM': { name: "Volo's Guide to Monsters", group: 'supplement', edition: 'classic' },
  'SCAG': { name: "Sword Coast Adventurer's Guide", group: 'supplement', edition: 'classic' },
  'MToF': { name: "Mordenkainen's Tome of Foes", group: 'supplement', edition: 'classic' },
  'FTD': { name: "Fizban's Treasury of Dragons", group: 'supplement', edition: 'classic' },
  'SAiS': { name: 'Spelljammer: Adventures in Space', group: 'supplement', edition: 'classic' },
  'ToA': { name: 'Tomb of Annihilation', group: 'adventure', edition: 'classic' },
  'CoS': { name: 'Curse of Strahd', group: 'adventure', edition: 'classic' },
  'PaBTSO': { name: 'Phandelver and Below: The Shattered Obelisk', group: 'adventure', edition: 'one' },
  'GotSF': { name: 'Giants of the Star Forge', group: 'adventure', edition: 'one' },
  'ERLW': { name: "Eberron: Rising from the Last War", group: 'supplement', edition: 'classic' },
  'EGW': { name: "Explorer's Guide to Wildemount", group: 'supplement', edition: 'classic' },
  'MOT': { name: 'Mythic Odysseys of Theros', group: 'supplement', edition: 'classic' },
  'WBtW': { name: "The Wild Beyond the Witchlight", group: 'adventure', edition: 'classic' },
  'LLK': { name: "Locathah Rising", group: 'adventure', edition: 'classic' },
  // Additional common sources
  'AI': { name: "Acquisitions Incorporated", group: 'supplement', edition: 'classic' },
  'GGR': { name: "Guildmasters' Guide to Ravnica", group: 'supplement', edition: 'classic' },
  'MTF': { name: "Mordenkainen's Tome of Foes", group: 'supplement', edition: 'classic' },
  'OGA': { name: "One Grung Above", group: 'supplement', edition: 'classic' },
  'PSA': { name: "Plane Shift: Amonkhet", group: 'supplement', edition: 'classic' },
  'PSD': { name: "Plane Shift: Dominaria", group: 'supplement', edition: 'classic' },
  'PSI': { name: "Plane Shift: Innistrad", group: 'supplement', edition: 'classic' },
  'PSK': { name: "Plane Shift: Kaladesh", group: 'supplement', edition: 'classic' },
  'PSX': { name: "Plane Shift: Ixalan", group: 'supplement', edition: 'classic' },
  'PSZ': { name: "Plane Shift: Zendikar", group: 'supplement', edition: 'classic' },
  'SCC': { name: "Strixhaven: A Curriculum of Chaos", group: 'supplement', edition: 'classic' },
  'UA': { name: "Unearthed Arcana", group: 'other' },
  'UATFTYP': { name: "Unearthed Arcana: Tales from the Yawning Portal", group: 'other' },
  'HotDQ': { name: "Hoard of the Dragon Queen", group: 'adventure', edition: 'classic' },
  'RoT': { name: "The Rise of Tiamat", group: 'adventure', edition: 'classic' },
  'PotA': { name: "Princes of the Apocalypse", group: 'adventure', edition: 'classic' },
  'OotA': { name: "Out of the Abyss", group: 'adventure', edition: 'classic' },
  'SKT': { name: "Storm King's Thunder", group: 'adventure', edition: 'classic' },
  'TftYP': { name: "Tales from the Yawning Portal", group: 'adventure', edition: 'classic' },
  'DiA': { name: "Baldur's Gate: Descent into Avernus", group: 'adventure', edition: 'classic' },
  'IDRotF': { name: "Icewind Dale: Rime of the Frostmaiden", group: 'adventure', edition: 'classic' },
  'CM': { name: "Candlekeep Mysteries", group: 'adventure', edition: 'classic' },
  'JttRC': { name: "Journeys through the Radiant Citadel", group: 'adventure', edition: 'classic' },
  'SjA': { name: "Spelljammer Academy", group: 'adventure', edition: 'classic' },
  'LDU': { name: "Lairs of Doom: Underdark", group: 'adventure', edition: 'classic' },
  'DoD': { name: "Domains of Delight", group: 'supplement', edition: 'classic' },
  'BAM': { name: "Boo's Astral Menagerie", group: 'supplement', edition: 'classic' },
  'HAT-TG': { name: "Honor Among Thieves: Thieves' Gallery", group: 'supplement', edition: 'classic' },
  'SADS': { name: "Sigil and the Outlands", group: 'supplement', edition: 'classic' },
  'BMT': { name: "The Book of Many Things", group: 'supplement', edition: 'classic' },
  'MPMM': { name: "Mordenkainen Presents: Monsters of the Multiverse", group: 'supplement', edition: 'classic' },
  'BGG': { name: "Bigby Presents: Glory of the Giants", group: 'supplement', edition: 'classic' },
};

/**
 * Get the display name for a source code.
 * Returns the code itself if not found in the registry.
 */
export function getSourceName(source: string): string {
  return KNOWN_SOURCES[source]?.name ?? source;
}

/**
 * Get the group category for a source code.
 */
export function getSourceGroup(source: string): 'core' | 'supplement' | 'adventure' | 'other' {
  return KNOWN_SOURCES[source]?.group ?? 'other';
}

/**
 * Determine if content is SRD / Basic Rules (freely distributable).
 */
export function isSrdContent(entity: {
  srd?: boolean;
  srd52?: boolean;
  basicRules?: boolean;
  basicRules2024?: boolean;
}): boolean {
  return !!(entity.srd || entity.srd52 || entity.basicRules || entity.basicRules2024);
}
