// ---------------------------------------------------------------------------
// SRD Seed Data — D&D 5e Conditions (all 15)
// ---------------------------------------------------------------------------

export interface ConditionSeedData {
  name: string;
  description: string;
  effects: Record<string, unknown>;
}

export const conditions: ConditionSeedData[] = [
  {
    name: 'Blinded',
    description:
      'A blinded creature can\'t see and automatically fails any ability check that requires sight. Attack rolls against the creature have advantage, and the creature\'s attack rolls have disadvantage.',
    effects: {
      cannotSee: true,
      autoFailSightChecks: true,
      attacksAgainstHaveAdvantage: true,
      ownAttacksHaveDisadvantage: true,
    },
  },
  {
    name: 'Charmed',
    description:
      'A charmed creature can\'t attack the charmer or target the charmer with harmful abilities or magical effects. The charmer has advantage on any ability check to interact socially with the creature.',
    effects: {
      cannotAttackCharmer: true,
      charmerHasSocialAdvantage: true,
    },
  },
  {
    name: 'Deafened',
    description:
      'A deafened creature can\'t hear and automatically fails any ability check that requires hearing.',
    effects: {
      cannotHear: true,
      autoFailHearingChecks: true,
    },
  },
  {
    name: 'Exhaustion',
    description:
      'Some special abilities and environmental hazards, such as starvation and the long-term effects of freezing or scorching temperatures, can lead to a special condition called exhaustion. Exhaustion is measured in six levels: 1=Disadvantage on ability checks; 2=Speed halved; 3=Disadvantage on attack rolls and saving throws; 4=Hit point maximum halved; 5=Speed reduced to 0; 6=Death.',
    effects: {
      leveled: true,
      levels: {
        1: { disadvantageOnAbilityChecks: true },
        2: { speedHalved: true },
        3: { disadvantageOnAttackRolls: true, disadvantageOnSavingThrows: true },
        4: { hitPointMaxHalved: true },
        5: { speedZero: true },
        6: { dead: true },
      },
    },
  },
  {
    name: 'Frightened',
    description:
      'A frightened creature has disadvantage on ability checks and attack rolls while the source of its fear is within line of sight. The creature can\'t willingly move closer to the source of its fear.',
    effects: {
      disadvantageOnAbilityChecks: true,
      disadvantageOnAttackRolls: true,
      cannotMoveCloserToSource: true,
      conditionalOnLineOfSight: true,
    },
  },
  {
    name: 'Grappled',
    description:
      'A grappled creature\'s speed becomes 0, and it can\'t benefit from any bonus to its speed. The condition ends if the grappler is incapacitated. The condition also ends if an effect removes the grappled creature from the reach of the grappler or grappling effect.',
    effects: {
      speedZero: true,
      noSpeedBonus: true,
      endsIfGrapplerIncapacitated: true,
    },
  },
  {
    name: 'Incapacitated',
    description:
      "An incapacitated creature can't take actions or reactions.",
    effects: {
      cannotTakeActions: true,
      cannotTakeReactions: true,
    },
  },
  {
    name: 'Invisible',
    description:
      'An invisible creature is impossible to see without the aid of magic or a special sense. For the purpose of hiding, the creature is heavily obscured. The creature\'s location can be detected by any noise it makes or any tracks it leaves. Attack rolls against the creature have disadvantage, and the creature\'s attack rolls have advantage.',
    effects: {
      cannotBeSeen: true,
      heavilyObscured: true,
      attacksAgainstHaveDisadvantage: true,
      ownAttacksHaveAdvantage: true,
    },
  },
  {
    name: 'Paralyzed',
    description:
      'A paralyzed creature is incapacitated and can\'t move or speak. The creature automatically fails Strength and Dexterity saving throws. Attack rolls against the creature have advantage. Any attack that hits the creature is a critical hit if the attacker is within 5 feet of the creature.',
    effects: {
      incapacitated: true,
      cannotMove: true,
      cannotSpeak: true,
      autoFailStrengthSaves: true,
      autoFailDexteritySaves: true,
      attacksAgainstHaveAdvantage: true,
      meleeHitsAreCritical: true,
    },
  },
  {
    name: 'Petrified',
    description:
      'A petrified creature is transformed, along with any nonmagical object it is wearing or carrying, into a solid inanimate substance (usually stone). Its weight increases by a factor of ten, and it ceases aging. The creature is incapacitated, can\'t move or speak, and is unaware of its surroundings. Attack rolls against the creature have advantage. The creature automatically fails Strength and Dexterity saving throws. The creature has resistance to all damage. The creature is immune to poison and disease, although a poison or disease already in its system is suspended, not neutralized.',
    effects: {
      incapacitated: true,
      cannotMove: true,
      cannotSpeak: true,
      unawareOfSurroundings: true,
      attacksAgainstHaveAdvantage: true,
      autoFailStrengthSaves: true,
      autoFailDexteritySaves: true,
      resistanceToAllDamage: true,
      immuneToPoison: true,
      immuneToDisease: true,
    },
  },
  {
    name: 'Poisoned',
    description:
      'A poisoned creature has disadvantage on attack rolls and ability checks.',
    effects: {
      disadvantageOnAttackRolls: true,
      disadvantageOnAbilityChecks: true,
    },
  },
  {
    name: 'Prone',
    description:
      'A prone creature\'s only movement option is to crawl, unless it stands up and thereby ends the condition. Standing up costs half its movement speed. The creature has disadvantage on attack rolls. An attack roll against the creature has advantage if the attacker is within 5 feet of the creature. Otherwise, the attack roll has disadvantage.',
    effects: {
      movementRestrictedToCrawl: true,
      standUpCostsHalfMovement: true,
      disadvantageOnAttackRolls: true,
      meleeAttacksAgainstHaveAdvantage: true,
      rangedAttacksAgainstHaveDisadvantage: true,
    },
  },
  {
    name: 'Restrained',
    description:
      "A restrained creature's speed becomes 0, and it can't benefit from any bonus to its speed. Attack rolls against the creature have advantage, and the creature's attack rolls have disadvantage. The creature has disadvantage on Dexterity saving throws.",
    effects: {
      speedZero: true,
      attacksAgainstHaveAdvantage: true,
      ownAttacksHaveDisadvantage: true,
      disadvantageOnDexteritySaves: true,
    },
  },
  {
    name: 'Stunned',
    description:
      "A stunned creature is incapacitated, can't move, and can speak only falteringly. The creature automatically fails Strength and Dexterity saving throws. Attack rolls against the creature have advantage.",
    effects: {
      incapacitated: true,
      cannotMove: true,
      canSpeakFalteringly: true,
      autoFailStrengthSaves: true,
      autoFailDexteritySaves: true,
      attacksAgainstHaveAdvantage: true,
    },
  },
  {
    name: 'Unconscious',
    description:
      "An unconscious creature is incapacitated, can't move or speak, and is unaware of its surroundings. The creature drops whatever it's holding and falls prone. The creature automatically fails Strength and Dexterity saving throws. Attack rolls against the creature have advantage. Any attack that hits the creature is a critical hit if the attacker is within 5 feet of the creature.",
    effects: {
      incapacitated: true,
      cannotMove: true,
      cannotSpeak: true,
      unawareOfSurroundings: true,
      dropsHeldItems: true,
      fallsProne: true,
      autoFailStrengthSaves: true,
      autoFailDexteritySaves: true,
      attacksAgainstHaveAdvantage: true,
      meleeHitsAreCritical: true,
    },
  },
];
