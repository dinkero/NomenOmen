// ---------------------------------------------------------------------------
// SRD Seed Data — D&D 5e Races (all 9 core)
// ---------------------------------------------------------------------------

export interface RaceSeedData {
  name: string;
  size: 'small' | 'medium';
  speed: number;
  abilityBonuses: Record<string, number>;
  traits: Array<{ name: string; description: string }>;
  languages: string[];
  darkvision: number;
  subraces: Array<{
    name: string;
    abilityBonuses: Record<string, number>;
    traits: Array<{ name: string; description: string }>;
  }>;
  description: string;
}

export const races: RaceSeedData[] = [
  {
    name: 'Dwarf',
    size: 'medium',
    speed: 25,
    abilityBonuses: { constitution: 2 },
    traits: [
      {
        name: 'Darkvision',
        description:
          'Accustomed to life underground, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.',
      },
      {
        name: 'Dwarven Resilience',
        description:
          'You have advantage on saving throws against poison, and you have resistance against poison damage.',
      },
      {
        name: 'Dwarven Combat Training',
        description:
          'You have proficiency with the battleaxe, handaxe, light hammer, and warhammer.',
      },
      {
        name: 'Tool Proficiency',
        description:
          "You gain proficiency with the artisan's tools of your choice: smith's tools, brewer's supplies, or mason's tools.",
      },
      {
        name: 'Stonecunning',
        description:
          'Whenever you make an Intelligence (History) check related to the origin of stonework, you are considered proficient in the History skill and add double your proficiency bonus to the check.',
      },
    ],
    languages: ['Common', 'Dwarvish'],
    darkvision: 60,
    subraces: [
      {
        name: 'Hill Dwarf',
        abilityBonuses: { wisdom: 1 },
        traits: [
          {
            name: 'Dwarven Toughness',
            description:
              'Your hit point maximum increases by 1, and it increases by 1 every time you gain a level.',
          },
        ],
      },
      {
        name: 'Mountain Dwarf',
        abilityBonuses: { strength: 2 },
        traits: [
          {
            name: 'Dwarven Armor Training',
            description: 'You have proficiency with light and medium armor.',
          },
        ],
      },
    ],
    description:
      'Bold and hardy, dwarves are known as skilled warriors, miners, and workers of stone and metal.',
  },
  {
    name: 'Elf',
    size: 'medium',
    speed: 30,
    abilityBonuses: { dexterity: 2 },
    traits: [
      {
        name: 'Darkvision',
        description:
          'Accustomed to twilit forests and the night sky, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light, and in darkness as if it were dim light.',
      },
      {
        name: 'Keen Senses',
        description: 'You have proficiency in the Perception skill.',
      },
      {
        name: 'Fey Ancestry',
        description:
          'You have advantage on saving throws against being charmed, and magic can\'t put you to sleep.',
      },
      {
        name: 'Trance',
        description:
          "Elves don't need to sleep. Instead, they meditate deeply, remaining semiconscious, for 4 hours a day.",
      },
    ],
    languages: ['Common', 'Elvish'],
    darkvision: 60,
    subraces: [
      {
        name: 'High Elf',
        abilityBonuses: { intelligence: 1 },
        traits: [
          {
            name: 'Cantrip',
            description:
              'You know one cantrip of your choice from the wizard spell list. Intelligence is your spellcasting ability for it.',
          },
          {
            name: 'Elf Weapon Training',
            description:
              'You have proficiency with the longsword, shortsword, shortbow, and longbow.',
          },
          {
            name: 'Extra Language',
            description: 'You can speak, read, and write one extra language of your choice.',
          },
        ],
      },
      {
        name: 'Wood Elf',
        abilityBonuses: { wisdom: 1 },
        traits: [
          {
            name: 'Elf Weapon Training',
            description:
              'You have proficiency with the longsword, shortsword, shortbow, and longbow.',
          },
          {
            name: 'Fleet of Foot',
            description: 'Your base walking speed increases to 35 feet.',
          },
          {
            name: 'Mask of the Wild',
            description:
              'You can attempt to hide even when you are only lightly obscured by foliage, heavy rain, falling snow, mist, and other natural phenomena.',
          },
        ],
      },
      {
        name: 'Dark Elf (Drow)',
        abilityBonuses: { charisma: 1 },
        traits: [
          {
            name: 'Superior Darkvision',
            description:
              'Your darkvision has a radius of 120 feet.',
          },
          {
            name: 'Sunlight Sensitivity',
            description:
              'You have disadvantage on attack rolls and on Wisdom (Perception) checks that rely on sight when you, the target of your attack, or whatever you are trying to perceive is in direct sunlight.',
          },
          {
            name: 'Drow Magic',
            description:
              'You know the dancing lights cantrip. At 3rd level, you can cast faerie fire once per day. At 5th level, you can also cast darkness once per day.',
          },
          {
            name: 'Drow Weapon Training',
            description:
              'You have proficiency with rapiers, shortswords, and hand crossbows.',
          },
        ],
      },
    ],
    description:
      'Elves are a magical people of otherworldly grace, living in places of ethereal beauty.',
  },
  {
    name: 'Halfling',
    size: 'small',
    speed: 25,
    abilityBonuses: { dexterity: 2 },
    traits: [
      {
        name: 'Lucky',
        description:
          "When you roll a 1 on the d20 for an attack roll, ability check, or saving throw, you can reroll the die and must use the new roll.",
      },
      {
        name: 'Brave',
        description:
          'You have advantage on saving throws against being frightened.',
      },
      {
        name: 'Halfling Nimbleness',
        description:
          'You can move through the space of any creature that is of a size larger than yours.',
      },
    ],
    languages: ['Common', 'Halfling'],
    darkvision: 0,
    subraces: [
      {
        name: 'Lightfoot',
        abilityBonuses: { charisma: 1 },
        traits: [
          {
            name: 'Naturally Stealthy',
            description:
              'You can attempt to hide even when you are obscured only by a creature that is at least one size larger than you.',
          },
        ],
      },
      {
        name: 'Stout',
        abilityBonuses: { constitution: 1 },
        traits: [
          {
            name: 'Stout Resilience',
            description:
              'You have advantage on saving throws against poison, and you have resistance against poison damage.',
          },
        ],
      },
    ],
    description:
      'The comforts of home are the goals of most halflings\' lives: a place to settle in peace and quiet.',
  },
  {
    name: 'Human',
    size: 'medium',
    speed: 30,
    abilityBonuses: {
      strength: 1,
      dexterity: 1,
      constitution: 1,
      intelligence: 1,
      wisdom: 1,
      charisma: 1,
    },
    traits: [
      {
        name: 'Extra Language',
        description:
          'You can speak, read, and write one extra language of your choice.',
      },
    ],
    languages: ['Common', 'One extra language of choice'],
    darkvision: 0,
    subraces: [],
    description:
      'Humans are the most adaptable and ambitious people among the common races.',
  },
  {
    name: 'Dragonborn',
    size: 'medium',
    speed: 30,
    abilityBonuses: { strength: 2, charisma: 1 },
    traits: [
      {
        name: 'Draconic Ancestry',
        description:
          'You have draconic ancestry of a particular type. Choose a type: Black (acid, 5 by 30 ft. line), Blue (lightning, 5 by 30 ft. line), Brass (fire, 5 by 30 ft. line), Bronze (lightning, 5 by 30 ft. line), Copper (acid, 5 by 30 ft. line), Gold (fire, 15 ft. cone), Green (poison, 15 ft. cone), Red (fire, 15 ft. cone), Silver (cold, 15 ft. cone), White (cold, 15 ft. cone).',
      },
      {
        name: 'Breath Weapon',
        description:
          'You can use your action to exhale destructive energy. When you use your breath weapon, each creature in the area of the exhalation must make a saving throw, the type of which is determined by your draconic ancestry.',
      },
      {
        name: 'Damage Resistance',
        description:
          'You have resistance to the damage type associated with your draconic ancestry.',
      },
    ],
    languages: ['Common', 'Draconic'],
    darkvision: 0,
    subraces: [],
    description:
      'Dragonborn look very much like dragons standing erect in humanoid form, though they lack wings or a tail.',
  },
  {
    name: 'Gnome',
    size: 'small',
    speed: 25,
    abilityBonuses: { intelligence: 2 },
    traits: [
      {
        name: 'Darkvision',
        description:
          'Accustomed to life underground, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light.',
      },
      {
        name: 'Gnome Cunning',
        description:
          'You have advantage on all Intelligence, Wisdom, and Charisma saving throws against magic.',
      },
    ],
    languages: ['Common', 'Gnomish'],
    darkvision: 60,
    subraces: [
      {
        name: 'Forest Gnome',
        abilityBonuses: { dexterity: 1 },
        traits: [
          {
            name: 'Natural Illusionist',
            description:
              'You know the minor illusion cantrip. Intelligence is your spellcasting ability for it.',
          },
          {
            name: 'Speak with Small Beasts',
            description:
              'Through sounds and gestures, you can communicate simple ideas with Small or smaller beasts.',
          },
        ],
      },
      {
        name: 'Rock Gnome',
        abilityBonuses: { constitution: 1 },
        traits: [
          {
            name: "Artificer's Lore",
            description:
              "Whenever you make an Intelligence (History) check related to magic items, alchemical objects, or technological devices, you can add twice your proficiency bonus, instead of any proficiency bonus you normally apply.",
          },
          {
            name: 'Tinker',
            description:
              "You have proficiency with artisan's tools (tinker's tools). Using those tools, you can spend 1 hour and 10 gp worth of materials to construct a Tiny clockwork device.",
          },
        ],
      },
    ],
    description:
      'A gnome\'s energy and enthusiasm for living shines through every inch of his or her tiny body.',
  },
  {
    name: 'Half-Elf',
    size: 'medium',
    speed: 30,
    abilityBonuses: { charisma: 2 },
    traits: [
      {
        name: 'Darkvision',
        description:
          'Thanks to your elf blood, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light.',
      },
      {
        name: 'Fey Ancestry',
        description:
          'You have advantage on saving throws against being charmed, and magic can\'t put you to sleep.',
      },
      {
        name: 'Skill Versatility',
        description:
          'You gain proficiency in two skills of your choice.',
      },
      {
        name: 'Ability Score Increase (Flexible)',
        description:
          'Two different ability scores of your choice increase by 1 (in addition to the Charisma +2).',
      },
    ],
    languages: ['Common', 'Elvish', 'One extra language of choice'],
    darkvision: 60,
    subraces: [],
    description:
      'Walking in two worlds but truly belonging to neither, half-elves combine what some say are the best qualities of their elf and human parents.',
  },
  {
    name: 'Half-Orc',
    size: 'medium',
    speed: 30,
    abilityBonuses: { strength: 2, constitution: 1 },
    traits: [
      {
        name: 'Darkvision',
        description:
          'Thanks to your orc blood, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light.',
      },
      {
        name: 'Menacing',
        description: 'You gain proficiency in the Intimidation skill.',
      },
      {
        name: 'Relentless Endurance',
        description:
          'When you are reduced to 0 hit points but not killed outright, you can drop to 1 hit point instead. You can\'t use this feature again until you finish a long rest.',
      },
      {
        name: 'Savage Attacks',
        description:
          'When you score a critical hit with a melee weapon attack, you can roll one of the weapon\'s damage dice one additional time and add it to the extra damage of the critical hit.',
      },
    ],
    languages: ['Common', 'Orc'],
    darkvision: 60,
    subraces: [],
    description:
      'Whether united under the leadership of a mighty warlock or having proved their might as a raider or a mercenary, half-orcs have carved a place for themselves in a world that often rejects them.',
  },
  {
    name: 'Tiefling',
    size: 'medium',
    speed: 30,
    abilityBonuses: { intelligence: 1, charisma: 2 },
    traits: [
      {
        name: 'Darkvision',
        description:
          'Thanks to your infernal heritage, you have superior vision in dark and dim conditions. You can see in dim light within 60 feet of you as if it were bright light.',
      },
      {
        name: 'Hellish Resistance',
        description: 'You have resistance to fire damage.',
      },
      {
        name: 'Infernal Legacy',
        description:
          'You know the thaumaturgy cantrip. Once you reach 3rd level, you can cast the hellish rebuke spell as a 2nd-level spell once with this trait. Once you reach 5th level, you can also cast the darkness spell once with this trait. Charisma is your spellcasting ability for these spells.',
      },
    ],
    languages: ['Common', 'Infernal'],
    darkvision: 60,
    subraces: [],
    description:
      'To be greeted with stares and whispers, to suffer violence and insult on the street, to see mistrust and fear in every eye: this is the lot of the tiefling.',
  },
];
