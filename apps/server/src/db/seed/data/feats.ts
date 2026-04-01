// ---------------------------------------------------------------------------
// SRD Seed Data — D&D 5e Feats (common + PHB feats)
// ---------------------------------------------------------------------------

export interface FeatSeedData {
  name: string;
  description: string;
  prerequisite: string | null;
  abilityIncrease: Record<string, number> | null;
  benefits: Record<string, unknown>;
}

export const feats: FeatSeedData[] = [
  {
    name: 'Alert',
    description:
      'Always on the lookout for danger, you gain the following benefits: +5 bonus to initiative, you can\'t be surprised while you are conscious, other creatures don\'t gain advantage on attack rolls against you as a result of being hidden from you.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      initiativeBonus: 5,
      cannotBeSurprised: true,
      hiddenCreatureNoAdvantageOnAttacks: true,
    },
  },
  {
    name: 'Athlete',
    description:
      'You have undergone extensive physical training to gain the following benefits: Increase your Strength or Dexterity score by 1, to a maximum of 20. When you are prone, standing up uses only 5 feet of your movement. Climbing doesn\'t cost you extra movement. You can make a running long jump or a running high jump after moving only 5 feet on foot, rather than 10 feet.',
    prerequisite: null,
    abilityIncrease: { strengthOrDexterity: 1 },
    benefits: {
      proneStandUpCost: 5,
      climbingNoCost: true,
      runningJumpAfter5Feet: true,
    },
  },
  {
    name: 'Actor',
    description:
      'Skilled at mimicry and dramatics, you gain the following benefits: Increase your Charisma score by 1, to a maximum of 20. You have advantage on Charisma (Deception) and Charisma (Performance) checks when trying to pass yourself off as a different person. You can mimic the speech of another person or the sounds made by other creatures.',
    prerequisite: null,
    abilityIncrease: { charisma: 1 },
    benefits: {
      advantageOnDeceptionToImpersonate: true,
      advantageOnPerformanceToImpersonate: true,
      canMimicSpeech: true,
    },
  },
  {
    name: 'Charger',
    description:
      'When you use your action to Dash, you can use a bonus action to make one melee weapon attack or to shove a creature. If you move at least 10 feet in a straight line immediately before taking this bonus action, you either gain a +5 bonus to the attack\'s damage roll (if you chose to make a melee attack and hit) or push the target up to 10 feet away from you (if you chose to shove and you succeed).',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      chargeAttackBonus: true,
      chargeAttackDamageBonus: 5,
      chargeShovePushDistance: 10,
    },
  },
  {
    name: 'Crossbow Expert',
    description:
      'Thanks to extensive practice with the crossbow, you gain the following benefits: You ignore the loading quality of crossbows with which you are proficient. Being within 5 feet of a hostile creature doesn\'t impose disadvantage on your ranged attack rolls. When you use the Attack action and attack with a one-handed weapon, you can use a bonus action to attack with a hand crossbow you are holding.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      ignoreCrossbowLoading: true,
      noDisadvantageInMelee: true,
      bonusHandCrossbowAttack: true,
    },
  },
  {
    name: 'Defensive Duelist',
    description:
      'When you are wielding a finesse weapon with which you are proficient and another creature hits you with a melee attack, you can use your reaction to add your proficiency bonus to your AC for that attack, potentially causing the attack to miss you.',
    prerequisite: 'Dexterity 13 or higher',
    abilityIncrease: null,
    benefits: {
      reactionToAddProficiencyToAC: true,
      requiresFinesseWeapon: true,
    },
  },
  {
    name: 'Dual Wielder',
    description:
      'You master fighting with two weapons, gaining the following benefits: You gain a +1 bonus to AC while you are wielding a separate melee weapon in each hand. You can use two-weapon fighting even when the one-handed melee weapons you are wielding aren\'t light. You can draw or stow two one-handed weapons when you would normally be able to draw or stow only one.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      acBonusWhileDualWielding: 1,
      twoWeaponFightingWithNonLightWeapons: true,
      drawOrStowTwoWeapons: true,
    },
  },
  {
    name: 'Dungeon Delver',
    description:
      'Alert to the hidden traps and secret doors found in many dungeons, you gain the following benefits: Advantage on Wisdom (Perception) and Intelligence (Investigation) checks made to detect the presence of secret doors. Advantage on saving throws made to avoid or resist traps. You have resistance to the damage dealt by traps. You can search for traps while traveling at a normal pace, instead of only at a slow pace.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      advantageOnTrapDetection: true,
      advantageSavingThrowsAgainstTraps: true,
      resistanceTrapDamage: true,
      searchTrapsAtNormalPace: true,
    },
  },
  {
    name: 'Durable',
    description:
      'Hardy and resilient, you gain the following benefits: Increase your Constitution score by 1, to a maximum of 20. When you roll a Hit Die to regain hit points, the minimum number of hit points you regain from the roll equals twice your Constitution modifier (minimum of 2).',
    prerequisite: null,
    abilityIncrease: { constitution: 1 },
    benefits: {
      minHitDieHeal: 'twice_constitution_modifier',
    },
  },
  {
    name: 'Elemental Adept',
    description:
      'When you gain this feat, choose one of the following damage types: acid, cold, fire, lightning, or thunder. Spells you cast ignore resistance to damage of the chosen type. In addition, when you roll damage for a spell you cast that deals damage of that type, you can treat any 1 on a damage die as a 2.',
    prerequisite: 'The ability to cast at least one spell',
    abilityIncrease: null,
    benefits: {
      ignoreElementalResistance: true,
      treatDamageDie1As2: true,
      chooseDamageType: ['acid', 'cold', 'fire', 'lightning', 'thunder'],
    },
  },
  {
    name: 'Grappler',
    description:
      'You\'ve developed the skills necessary to hold your own in close-quarters grappling. You gain the following benefits: You have advantage on attack rolls against a creature you are grappling. You can use your action to try to pin a creature grappled by you. To do so, make another grapple check. If you succeed, you and the creature are both restrained until the grapple ends.',
    prerequisite: 'Strength 13 or higher',
    abilityIncrease: null,
    benefits: {
      advantageAttacksAgainstGrappled: true,
      canPinGrappledCreature: true,
    },
  },
  {
    name: 'Great Weapon Master',
    description:
      'You\'ve learned to put the weight of a weapon to your advantage, letting its momentum empower your strikes. You gain the following benefits: On your turn, when you score a critical hit with a melee weapon or reduce a creature to 0 hit points with one, you can make one melee weapon attack as a bonus action. Before you make a melee attack with a heavy weapon that you are proficient with, you can choose to take a -5 penalty to the attack roll. If the attack hits, you add +10 to the attack\'s damage.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      bonusAttackOnCritOrKill: true,
      powerAttack: { attackPenalty: -5, damageBonuOnHit: 10 },
    },
  },
  {
    name: 'Healer',
    description:
      'You are an able physician, allowing you to mend wounds quickly and get your allies back in the fight. You gain the following benefits: When you use a healer\'s kit to stabilize a dying creature, that creature also regains 1 hit point. As an action, you can spend one use of a healer\'s kit to tend to a creature and restore 1d6 + 4 hit points to it, plus additional hit points equal to the creature\'s maximum number of Hit Dice. The creature can\'t regain hit points from this feat again until it finishes a short or long rest.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      stabilizeRestores1HP: true,
      healAction: { formula: '1d6+4+maxHitDice', recharge: 'short_rest' },
    },
  },
  {
    name: 'Heavily Armored',
    description:
      'You have trained to use heavy armor effectively, gaining the following benefits: Increase your Strength score by 1, to a maximum of 20. You gain proficiency with heavy armor.',
    prerequisite: 'Proficiency with medium armor',
    abilityIncrease: { strength: 1 },
    benefits: {
      gainHeavyArmorProficiency: true,
    },
  },
  {
    name: 'Heavy Armor Master',
    description:
      'You can use your armor to deflect strikes that would kill others. You gain the following benefits: Increase your Strength score by 1, to a maximum of 20. While you are wearing heavy armor, bludgeoning, piercing, and slashing damage that you take from nonmagical weapons is reduced by 3.',
    prerequisite: 'Proficiency with heavy armor',
    abilityIncrease: { strength: 1 },
    benefits: {
      damageReductionFromNonmagicalWeapons: 3,
      damageTypes: ['bludgeoning', 'piercing', 'slashing'],
      requiresHeavyArmor: true,
    },
  },
  {
    name: 'Inspiring Leader',
    description:
      'You can spend 10 minutes inspiring your companions, shoring up their resolve to fight. When you do so, choose up to six friendly creatures (which can include yourself) within 30 feet of you who can see or hear you and who can understand you. Each creature can gain temporary hit points equal to your level + your Charisma modifier. A creature can\'t gain temporary hit points from this feat again until it has finished a short or long rest.',
    prerequisite: 'Charisma 13 or higher',
    abilityIncrease: null,
    benefits: {
      grantTemporaryHitPoints: 'level_plus_charisma_modifier',
      maxTargets: 6,
      recharge: 'short_rest',
    },
  },
  {
    name: 'Keen Mind',
    description:
      'You have a mind that can track time, direction, and detail with uncanny precision. You gain the following benefits: Increase your Intelligence score by 1, to a maximum of 20. You always know which way is north. You always know the number of hours left before the next sunrise or sunset. You can accurately recall anything you have seen or heard within the past month.',
    prerequisite: null,
    abilityIncrease: { intelligence: 1 },
    benefits: {
      alwaysKnowNorth: true,
      alwaysKnowSunriseSunset: true,
      perfectRecallOneMonth: true,
    },
  },
  {
    name: 'Lightly Armored',
    description:
      'You have trained to master the use of light armor, gaining the following benefits: Increase your Strength or Dexterity score by 1, to a maximum of 20. You gain proficiency with light armor.',
    prerequisite: null,
    abilityIncrease: { strengthOrDexterity: 1 },
    benefits: {
      gainLightArmorProficiency: true,
    },
  },
  {
    name: 'Lucky',
    description:
      'You have inexplicable luck that seems to kick in at just the right moment. You have 3 luck points. Whenever you make an attack roll, an ability check, or a saving throw, you can spend one luck point to roll an additional d20. You can choose to spend one of your luck points after you roll the die, but before the outcome is determined.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      luckPoints: 3,
      recharge: 'long_rest',
      rerollAttacks: true,
      rerollAbilityChecks: true,
      rerollSavingThrows: true,
    },
  },
  {
    name: 'Mage Slayer',
    description:
      'You have practiced techniques useful in melee combat against spellcasters, gaining the following benefits: When a creature within 5 feet of you casts a spell, you can use your reaction to make a melee weapon attack against that creature. When you damage a creature that is concentrating on a spell, that creature has disadvantage on the saving throw it makes to maintain its concentration. You have advantage on saving throws against spells cast by creatures within 5 feet of you.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      reactionAttackOnNearbySpellcast: true,
      disadvantageOnConcentrationFromYourDamage: true,
      advantageAgainstNearbySpells: true,
    },
  },
  {
    name: 'Magic Initiate',
    description:
      'Choose a class: bard, cleric, druid, sorcerer, warlock, or wizard. You learn two cantrips of your choice from that class\'s spell list. In addition, choose one 1st-level spell to learn from that same list. Using this feat, you can cast the spell once at its lowest level, and you must finish a long rest before you can cast it in this way again.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      learnTwoCantrips: true,
      learnOneLevelOneSpell: true,
      castOneLevelOneSpellPerLongRest: true,
      chooseClass: ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'],
    },
  },
  {
    name: 'Martial Adept',
    description:
      'You have martial training that allows you to perform special combat maneuvers. You gain the following benefits: You learn two maneuvers of your choice from among those available to the Battle Master archetype in the fighter class. If a maneuver you use requires your target to make a saving throw to resist the maneuver\'s effects, the saving throw DC equals 8 + your proficiency bonus + your Strength or Dexterity modifier (your choice). You gain one superiority die, which is a d6 (this die is added to any superiority dice you have from another source). This die is used to fuel your maneuvers. A superiority die is expended when you use it. You regain your expended superiority dice when you finish a short or long rest.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      learnTwoManeuvers: true,
      gainOneSuperiorityDie: '1d6',
      recharge: 'short_rest',
    },
  },
  {
    name: 'Medium Armor Master',
    description:
      'You have practiced moving in medium armor to gain the following benefits: Wearing medium armor doesn\'t impose disadvantage on your Dexterity (Stealth) checks. When you wear medium armor, you can add 3, rather than 2, to your AC if you have a Dexterity of 16 or higher.',
    prerequisite: 'Proficiency with medium armor',
    abilityIncrease: null,
    benefits: {
      noStealthDisadvantage: true,
      improvedDexBonus: { condition: 'dexterity_16_plus', bonus: 3 },
    },
  },
  {
    name: 'Mobile',
    description:
      'You are exceptionally speedy and agile. You gain the following benefits: Your speed increases by 10 feet. When you use the Dash action, difficult terrain doesn\'t cost you extra movement on that turn. When you make a melee attack against a creature, you don\'t provoke opportunity attacks from that creature for the rest of the turn, whether or not you hit.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      speedIncrease: 10,
      noDifficultTerrainWhenDashing: true,
      noOpportunityAttackFromAttackedTarget: true,
    },
  },
  {
    name: 'Moderately Armored',
    description:
      'You have trained to master the use of medium armor and shields, gaining the following benefits: Increase your Strength or Dexterity score by 1, to a maximum of 20. You gain proficiency with medium armor and shields.',
    prerequisite: 'Proficiency with light armor',
    abilityIncrease: { strengthOrDexterity: 1 },
    benefits: {
      gainMediumArmorProficiency: true,
      gainShieldProficiency: true,
    },
  },
  {
    name: 'Mounted Combatant',
    description:
      'You are a dangerous foe to face while mounted. While you are mounted and aren\'t incapacitated, you gain the following benefits: You have advantage on melee attack rolls against any unmounted creature that is smaller than your mount. You can force an attack targeted at your mount to target you instead. If your mount is subjected to an effect that allows it to make a Dexterity saving throw to take only half damage, it instead takes no damage if it succeeds on the saving throw, and only half damage if it fails.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      advantageAgainstSmallerUnmountedCreatures: true,
      redirectAttacksToSelf: true,
      mountEvasion: true,
    },
  },
  {
    name: 'Observant',
    description:
      'Quick to notice details of your environment, you gain the following benefits: Increase your Intelligence or Wisdom score by 1, to a maximum of 20. If you can see a creature\'s mouth while it is speaking a language you understand, you can interpret what it\'s saying by reading its lips. You have a +5 bonus to your passive Wisdom (Perception) and passive Intelligence (Investigation) scores.',
    prerequisite: null,
    abilityIncrease: { intelligenceOrWisdom: 1 },
    benefits: {
      lipReading: true,
      passivePerceptionBonus: 5,
      passiveInvestigationBonus: 5,
    },
  },
  {
    name: 'Polearm Master',
    description:
      'You can keep your enemies at bay with reach weapons. You gain the following benefits: When you take the Attack action and attack with only a glaive, halberd, or quarterstaff, you can use a bonus action to make a melee attack with the opposite end of the weapon; this attack deals bludgeoning damage (1d4). While you are wielding a glaive, halberd, pike, or quarterstaff, other creatures provoke an opportunity attack from you when they enter the reach you have with that weapon.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      bonusAttackWithButt: '1d4_bludgeoning',
      opportunityAttackOnEnteringReach: true,
    },
  },
  {
    name: 'Resilient',
    description:
      'Choose one ability score. You gain the following benefits: Increase the chosen ability score by 1, to a maximum of 20. You gain proficiency in saving throws using the chosen ability.',
    prerequisite: null,
    abilityIncrease: { chosenAbility: 1 },
    benefits: {
      gainSavingThrowProficiency: 'chosen_ability',
    },
  },
  {
    name: 'Ritual Caster',
    description:
      'You have learned a number of spells that you can cast as rituals. These spells are written in a ritual book, which you must have in hand while casting one of them. When you choose this feat, you acquire a ritual book holding two 1st-level spells of your choice.',
    prerequisite: 'Intelligence or Wisdom 13 or higher',
    abilityIncrease: null,
    benefits: {
      gainRitualBook: true,
      startWithTwoSpells: true,
      canCastAsRitual: true,
      chooseClass: ['bard', 'cleric', 'druid', 'sorcerer', 'warlock', 'wizard'],
    },
  },
  {
    name: 'Savage Attacker',
    description:
      'Once per turn when you roll damage for a melee weapon attack, you can reroll the weapon\'s damage dice and use either total.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      rerollMeleeDamage: true,
      useBetterRoll: true,
      oncePerturn: true,
    },
  },
  {
    name: 'Sentinel',
    description:
      'You have mastered techniques to take advantage of every drop in any enemy\'s guard, gaining the following benefits: When you hit a creature with an opportunity attack, the creature\'s speed becomes 0 for the rest of the turn. Creatures within 5 feet of you provoke opportunity attacks from you even if they take the Disengage action before leaving your reach. When a creature within 5 feet of you makes an attack against a target other than you (and that target doesn\'t have this feat), you can use your reaction to make a melee weapon attack against the attacking creature.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      opportunityAttackStopsMovement: true,
      opportunityAttackIgnoresDisengage: true,
      reactionAttackWhenCreatureAttacksOtherTarget: true,
    },
  },
  {
    name: 'Sharpshooter',
    description:
      'You have mastered ranged weapons and can make shots that others find impossible. You gain the following benefits: Attacking at long range doesn\'t impose disadvantage on your ranged weapon attack rolls. Your ranged weapon attacks ignore half cover and three-quarters cover. Before you make an attack with a ranged weapon that you are proficient with, you can choose to take a -5 penalty to the attack roll. If the attack hits, you add +10 to the attack\'s damage.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      noDisadvantageAtLongRange: true,
      ignoreHalfAndThreeQuartersCover: true,
      powerShot: { attackPenalty: -5, damageBonus: 10 },
    },
  },
  {
    name: 'Shield Master',
    description:
      'You use shields not just for protection but also for offense. You gain the following benefits while you are wielding a shield: If you take the Attack action on your turn, you can use a bonus action to try to shove a creature within 5 feet of you with your shield. If you aren\'t incapacitated, you can add your shield\'s AC bonus to any Dexterity saving throw you make against a spell or other harmful effect that targets only you. If you are subjected to an effect that allows you to make a Dexterity saving throw to take only half damage, you can use your reaction to take no damage if you succeed on the saving throw.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      bonusShoveWithShield: true,
      addShieldACToDexxSaves: true,
      evasionWithShield: true,
    },
  },
  {
    name: 'Skilled',
    description:
      'You gain proficiency in any combination of three skills or tools of your choice.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      gainThreeProficiencies: true,
      chooseSkillsOrTools: true,
    },
  },
  {
    name: 'Skulker',
    description:
      'You are expert at slinking through shadows. You gain the following benefits: You can try to hide when you are lightly obscured from the creature from which you are hiding. When you are hidden from a creature and miss it with a ranged weapon attack, making the attack doesn\'t reveal your position. Dim light doesn\'t impose disadvantage on your Wisdom (Perception) checks that rely on sight.',
    prerequisite: 'Dexterity 13 or higher',
    abilityIncrease: null,
    benefits: {
      hideWhenLightlyObscured: true,
      missedRangedAttackDoesntRevealPosition: true,
      noDimLightPerceptionDisadvantage: true,
    },
  },
  {
    name: 'Spell Sniper',
    description:
      'You have learned techniques to enhance your attacks with certain kinds of spells, gaining the following benefits: When you cast a spell that requires you to make an attack roll, the spell\'s range is doubled. Your ranged spell attacks ignore half cover and three-quarters cover. You learn one cantrip that requires an attack roll. Choose the cantrip from the bard, cleric, druid, sorcerer, warlock, or wizard spell list.',
    prerequisite: 'The ability to cast at least one spell',
    abilityIncrease: null,
    benefits: {
      doubleSpellRange: true,
      ignoreCoverOnSpellAttacks: true,
      learnOneAttackCantrip: true,
    },
  },
  {
    name: 'Tavern Brawler',
    description:
      'Accustomed to rough-and-tumble fighting using whatever weapons happen to be at hand, you gain the following benefits: Increase your Strength or Constitution score by 1, to a maximum of 20. You are proficient with improvised weapons. Your unarmed strike uses a d4 for damage. When you hit a creature with an unarmed strike or an improvised weapon on your turn, you can use a bonus action to attempt to grapple the target.',
    prerequisite: null,
    abilityIncrease: { strengthOrConstitution: 1 },
    benefits: {
      improvisedWeaponProficiency: true,
      unarmedStrikeDamage: '1d4',
      bonusGrappleOnUnarmedHit: true,
    },
  },
  {
    name: 'Tough',
    description:
      'Your hit point maximum increases by an amount equal to twice your level when you gain this feat. Whenever you gain a level thereafter, your hit point maximum increases by an additional 2 hit points.',
    prerequisite: null,
    abilityIncrease: null,
    benefits: {
      hpBonusOnGain: 'twice_level',
      hpBonusPerLevel: 2,
    },
  },
  {
    name: 'War Caster',
    description:
      'You have practiced casting spells in the midst of combat, learning techniques that grant you the following benefits: You have advantage on Constitution saving throws that you make to maintain your concentration on a spell when you take damage. You can perform the somatic components of spells even when you have weapons or a shield in one or both hands. When a hostile creature\'s movement provokes an opportunity attack from you, you can use your reaction to cast a spell at the creature, rather than making an opportunity attack.',
    prerequisite: 'The ability to cast at least one spell',
    abilityIncrease: null,
    benefits: {
      advantageOnConcentrationSaves: true,
      castWithWeaponsInHands: true,
      castSpellAsOpportunityAttack: true,
    },
  },
  {
    name: 'Weapon Master',
    description:
      'You have practiced extensively with a variety of weapons, gaining the following benefits: Increase your Strength or Dexterity score by 1, to a maximum of 20. You gain proficiency with four weapons of your choice. Each one must be a simple or a martial weapon.',
    prerequisite: null,
    abilityIncrease: { strengthOrDexterity: 1 },
    benefits: {
      gainFourWeaponProficiencies: true,
    },
  },
];
