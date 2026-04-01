// ---------------------------------------------------------------------------
// SRD Seed Data — D&D 5e Backgrounds (15+)
// ---------------------------------------------------------------------------

export interface BackgroundSeedData {
  name: string;
  skillProficiencies: string[];
  toolProficiencies: string[];
  languages: string[];
  equipment: Array<{ name: string; quantity: number; notes?: string }>;
  featureName: string;
  featureDescription: string;
  personalityTraits: string[];
  ideals: string[];
  bonds: string[];
  flaws: string[];
}

export const backgrounds: BackgroundSeedData[] = [
  {
    name: 'Acolyte',
    skillProficiencies: ['insight', 'religion'],
    toolProficiencies: [],
    languages: ['two of your choice'],
    equipment: [
      { name: 'Holy symbol', quantity: 1 },
      { name: 'Prayer book or prayer wheel', quantity: 1 },
      { name: 'Incense', quantity: 5 },
      { name: 'Vestments', quantity: 1 },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 15 gp' },
    ],
    featureName: 'Shelter of the Faithful',
    featureDescription:
      'As an acolyte, you command the respect of those who share your faith, and you can perform the religious ceremonies of your deity. You and your adventuring companions can expect to receive free healing and care at a temple, shrine, or other established presence of your faith.',
    personalityTraits: [
      'I idolize a particular hero of my faith, and constantly refer to that person\'s deeds and example.',
      'I can find common ground between the fiercest enemies, empathizing with them and always working toward peace.',
      'I see omens in every event and action. The gods try to speak to us, we just need to listen.',
      'Nothing can shake my optimistic attitude.',
    ],
    ideals: [
      'Tradition. The ancient traditions of worship and sacrifice must be preserved and upheld.',
      'Charity. I always try to help those in need, no matter what the personal cost.',
      'Change. We must help bring about the changes the gods are constantly working in the world.',
      'Power. I hope to one day rise to the top of my faith\'s religious hierarchy.',
    ],
    bonds: [
      'I would die to recover an ancient relic of my faith that was lost long ago.',
      'I will someday get revenge on the corrupt temple hierarchy who branded me a heretic.',
      'I owe my life to the priest who took me in when my parents died.',
    ],
    flaws: [
      'I judge others harshly, and myself even more severely.',
      'I put too much trust in those who wield power within my temple\'s hierarchy.',
      'My piety sometimes leads me to blindly trust those that profess faith in my god.',
    ],
  },
  {
    name: 'Criminal',
    skillProficiencies: ['deception', 'stealth'],
    toolProficiencies: ["one type of gaming set", "thieves' tools"],
    languages: [],
    equipment: [
      { name: 'Crowbar', quantity: 1 },
      { name: 'Dark common clothes', quantity: 1, notes: 'including a hood' },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 15 gp' },
    ],
    featureName: 'Criminal Contact',
    featureDescription:
      'You have a reliable and trustworthy contact who acts as your liaison to a network of other criminals. You know how to get messages to and from your contact, even over great distances; specifically, you know the local messengers, corrupt caravan masters, and seedy sailors who can deliver messages for you.',
    personalityTraits: [
      'I always have a plan for what to do when things go wrong.',
      'I am always calm, no matter what the situation. I never raise my voice or let my emotions control me.',
      'The first thing I do in a new place is note the locations of everything valuable—or where such things could be hidden.',
      'I would rather make a new friend than a new enemy.',
    ],
    ideals: [
      'Honor. I don\'t steal from others in the trade.',
      'Freedom. Chains are meant to be broken, as are those who would forge them.',
      'Charity. I steal from the wealthy so that I can help people in need.',
      'Redemption. There\'s a spark of good in everyone.',
    ],
    bonds: [
      'I\'m trying to pay off an old debt I owe to a generous benefactor.',
      'My ill-gotten gains go to support my family.',
      'Something important was taken from me, and I aim to steal it back.',
    ],
    flaws: [
      'When I see something valuable, I can\'t think about anything but how to steal it.',
      'When faced with a choice between money and my friends, I usually choose the money.',
      'If there\'s a plan, I\'ll forget it. If I don\'t forget it, I\'ll ignore it.',
    ],
  },
  {
    name: 'Folk Hero',
    skillProficiencies: ['animal_handling', 'survival'],
    toolProficiencies: ['one type of artisan\'s tools', 'vehicles (land)'],
    languages: [],
    equipment: [
      { name: "Artisan's tools", quantity: 1, notes: 'one type of your choice' },
      { name: 'Shovel', quantity: 1 },
      { name: 'Iron pot', quantity: 1 },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 10 gp' },
    ],
    featureName: 'Rustic Hospitality',
    featureDescription:
      'Since you come from the ranks of the common folk, you fit in among them with ease. You can find a place to hide, rest, or recuperate among other commoners, unless you have shown yourself to be a danger to them.',
    personalityTraits: [
      'I judge people by their actions, not their words.',
      'If someone is in trouble, I\'m always ready to lend help.',
      'When I set my mind to something, I follow through no matter what gets in my way.',
      'I have a strong sense of fair play and always try to find the most equitable solution to arguments.',
    ],
    ideals: [
      'Respect. People deserve to be treated with dignity and respect.',
      'Fairness. No one should get preferential treatment before the law, and no one is above the law.',
      'Freedom. Tyrants must not be allowed to oppress the people.',
      'Might. If I become strong, I can protect the weak.',
    ],
    bonds: [
      'I have a family, but I have no idea where they are. One day, I hope to see them again.',
      'I worked the land, I love the land, and I will protect the land.',
      'A proud noble once gave me a horrible beating, and I will take my revenge on any bully I encounter.',
    ],
    flaws: [
      'The tyrant who rules my land will stop at nothing to see me killed.',
      'I\'m convinced of the significance of my destiny, and blind to my shortcomings and the risk of failure.',
      'The people who knew me when I was young know my shameful secret, so I can never go home again.',
    ],
  },
  {
    name: 'Noble',
    skillProficiencies: ['history', 'persuasion'],
    toolProficiencies: ['one type of gaming set'],
    languages: ['one of your choice'],
    equipment: [
      { name: 'Fine clothes', quantity: 1 },
      { name: 'Signet ring', quantity: 1 },
      { name: 'Scroll of pedigree', quantity: 1 },
      { name: 'Purse', quantity: 1, notes: 'containing 25 gp' },
    ],
    featureName: 'Position of Privilege',
    featureDescription:
      'Thanks to your noble birth, people are inclined to think the best of you. You are welcome in high society, and people assume you have the right to be wherever you are.',
    personalityTraits: [
      'My eloquent flattery makes everyone I talk to feel like the most wonderful and important person in the world.',
      'The common folk love me for my kindness and generosity.',
      'No one could doubt by looking at my regal bearing that I am a cut above the unwashed masses.',
      'I take great pains to always look my best and follow the latest fashions.',
    ],
    ideals: [
      'Respect. Respect is due to me because of my position, but all people regardless of station deserve to be treated with dignity.',
      'Responsibility. It is my duty to respect the authority of those above me, just as those below me must respect mine.',
      'Independence. I must prove that I can handle myself without the coddling of my family.',
      'Noble Obligation. It is my duty to protect and care for the people beneath me.',
    ],
    bonds: [
      'I will face any challenge to win the approval of my family.',
      'My house\'s alliance with another noble family must be sustained at all costs.',
      'Nothing is more important than the other members of my family.',
    ],
    flaws: [
      'I secretly believe that everyone is beneath me.',
      'I hide a truly scandalous secret that could ruin my family forever.',
      'I too often hear veiled insults and threats in every word addressed to me, and I\'m quick to anger.',
    ],
  },
  {
    name: 'Sage',
    skillProficiencies: ['arcana', 'history'],
    toolProficiencies: [],
    languages: ['two of your choice'],
    equipment: [
      { name: 'Bottle of black ink', quantity: 1 },
      { name: 'Quill', quantity: 1 },
      { name: 'Small knife', quantity: 1 },
      { name: 'Letter from dead colleague', quantity: 1, notes: 'posing a question you have not yet been able to answer' },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 10 gp' },
    ],
    featureName: 'Researcher',
    featureDescription:
      'When you attempt to learn or recall a piece of lore, if you do not know that information, you often know where and from whom you can obtain it. Usually, this information comes from a library, scriptorium, university, or a sage or other learned person or creature.',
    personalityTraits: [
      'I use polysyllabic words that convey the impression of great erudition.',
      'I\'ve read every book in the world\'s greatest libraries—or I like to boast that I have.',
      'I\'m used to helping out those who aren\'t as smart as I am, and I patiently explain anything and everything to others.',
      'There\'s nothing I like more than a good mystery.',
    ],
    ideals: [
      'Knowledge. The path to power and self-improvement is through knowledge.',
      'Beauty. What is beautiful points us beyond itself toward what is true.',
      'Logic. Emotions must not cloud our logical thinking.',
      'No Limits. Nothing should fetter the infinite possibility inherent in all existence.',
    ],
    bonds: [
      'It is my duty to protect my students.',
      'I have an ancient text that holds terrible secrets that must not fall into the wrong hands.',
      'I work to preserve a library, university, scriptorium, or monastery.',
    ],
    flaws: [
      'I am easily distracted by the promise of information.',
      'Most people scream and run when they see a demon. I stop and take notes on its anatomy.',
      'Unlocking an ancient mystery is worth the price of a civilization.',
    ],
  },
  {
    name: 'Soldier',
    skillProficiencies: ['athletics', 'intimidation'],
    toolProficiencies: ['one type of gaming set', 'vehicles (land)'],
    languages: [],
    equipment: [
      { name: 'Insignia of rank', quantity: 1 },
      { name: 'Trophy from fallen enemy', quantity: 1 },
      { name: 'Bone dice or deck of cards', quantity: 1 },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 10 gp' },
    ],
    featureName: 'Military Rank',
    featureDescription:
      'You have a military rank from your career as a soldier. Soldiers loyal to your former military organization still recognize your authority and influence, and they defer to you if they are of a lower rank.',
    personalityTraits: [
      'I\'m always polite and respectful.',
      'I\'m haunted by memories of war. I dream of the faces of those I\'ve killed.',
      'I\'ve lost too many friends, and I\'m slow to make new ones.',
      'I\'m full of inspiring and cautionary tales from my military experience relevant to almost every combat situation.',
    ],
    ideals: [
      'Greater Good. Our lot is to lay down our lives in defense of others.',
      'Responsibility. I do what I must and obey just authority.',
      'Independence. When people follow orders blindly, they embrace a kind of tyranny.',
      'Might. In life as in war, the stronger force wins.',
    ],
    bonds: [
      'I would still lay down my life for the people I served with.',
      'Someone saved my life on the battlefield. To this day, I will never leave a friend behind.',
      'My honor is my life.',
    ],
    flaws: [
      'The monstrous enemy we faced in battle still leaves me quivering with fear.',
      'I have little respect for anyone who is not a proven warrior.',
      'I made a terrible mistake in battle that cost many lives—and I would do anything to keep that mistake secret.',
    ],
  },
  {
    name: 'Urchin',
    skillProficiencies: ['sleight_of_hand', 'stealth'],
    toolProficiencies: ["disguise kit", "thieves' tools"],
    languages: [],
    equipment: [
      { name: 'Small knife', quantity: 1 },
      { name: 'Map of the city you grew up in', quantity: 1 },
      { name: 'Pet mouse', quantity: 1 },
      { name: 'Token to remember your parents by', quantity: 1 },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 10 gp' },
    ],
    featureName: 'City Secrets',
    featureDescription:
      'You know the secret patterns and flow to cities and can find passages through the urban sprawl that others would miss. When you are not in combat, you (and companions you lead) can travel between any two locations in the city twice as fast as your speed would normally allow.',
    personalityTraits: [
      'I hide scraps of food and trinkets away in my pockets.',
      'I ask a lot of questions.',
      'I like to squeeze into small places where no one else can get to me.',
      'I sleep with my back to a wall or tree, with everything I own wrapped in a bundle in my arms.',
    ],
    ideals: [
      'Respect. All people, rich or poor, deserve respect.',
      'Community. We have to take care of each other, because no one else is going to do it.',
      'Change. The low are lifted up, and the high and mighty are brought down. Change is the nature of things.',
      'Retribution. The rich need to be shown what life and death are like in the gutters.',
    ],
    bonds: [
      'My town or city is my home, and I\'ll fight to defend it.',
      'I sponsor an orphanage to keep others from enduring what I was forced to endure.',
      'I owe my survival to another urchin who taught me to live on the streets.',
    ],
    flaws: [
      'If I\'m outnumbered, I will run away from a fight.',
      'Gold seems like a lot of money to me, and I\'ll do just about anything for more of it.',
      'I will never fully trust anyone other than myself.',
    ],
  },
  {
    name: 'Hermit',
    skillProficiencies: ['medicine', 'religion'],
    toolProficiencies: ['herbalism kit'],
    languages: ['one of your choice'],
    equipment: [
      { name: 'Scroll case stuffed full of notes from your studies or prayers', quantity: 1 },
      { name: 'Winter blanket', quantity: 1 },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Herbalism kit', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 5 gp' },
    ],
    featureName: 'Discovery',
    featureDescription:
      'The quiet seclusion of your extended hermitage gave you access to a unique and powerful discovery. The exact nature of this revelation depends on the nature of your seclusion.',
    personalityTraits: [
      'I\'ve been isolated for so long that I rarely speak, preferring gestures and the occasional grunt.',
      'I am utterly serene, even in the face of disaster.',
      'The leader of my community had something wise to say on every topic, and I am eager to share that wisdom.',
      'I feel tremendous empathy for all who suffer.',
    ],
    ideals: [
      'Greater Good. My gifts are meant to be shared with all, not used for my own benefit.',
      'Logic. Emotions must not cloud our sense of what is right and true.',
      'Free Thinking. Inquiry and curiosity are the pillars of progress.',
      'Power. Solitude and contemplation are paths toward mystical or magical power.',
    ],
    bonds: [
      'Nothing is more important than the other members of my hermitage, order, or association.',
      'I entered seclusion to hide from the ones who might still be hunting me. I must someday confront them.',
      'I\'m still seeking the enlightenment I pursued in my seclusion, and it still eludes me.',
    ],
    flaws: [
      'Now that I\'ve returned to the world, I enjoy its delights a little too much.',
      'I harbor dark, bloodthirsty thoughts that my isolation and meditation failed to quell.',
      'I am dogmatic in my thoughts and philosophy.',
    ],
  },
  {
    name: 'Outlander',
    skillProficiencies: ['athletics', 'survival'],
    toolProficiencies: ['one type of musical instrument'],
    languages: ['one of your choice'],
    equipment: [
      { name: 'Staff', quantity: 1 },
      { name: 'Hunting trap', quantity: 1 },
      { name: 'Trophy from an animal you killed', quantity: 1 },
      { name: 'Traveler\'s clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 10 gp' },
    ],
    featureName: 'Wanderer',
    featureDescription:
      'You have an excellent memory for maps and geography, and you can always recall the general layout of terrain, settlements, and other features around you. In addition, you can find food and fresh water for yourself and up to five other people each day, provided that the land offers berries, small game, water, and so forth.',
    personalityTraits: [
      'I\'m driven by a wanderlust that led me away from home.',
      'I watch over my friends as if they were a litter of newborn pups.',
      'I once ran twenty-five miles without stopping to warn my clan of an approaching orc horde. I\'d do it again if I had to.',
      'I have a lesson for every situation, drawn from observing nature.',
    ],
    ideals: [
      'Change. Life is like the seasons, in constant change, and we must change with it.',
      'Greater Good. It is each person\'s responsibility to make the most happiness for the whole tribe.',
      'Honor. If I dishonor myself, I dishonor my whole clan.',
      'Might. The strongest are meant to rule.',
    ],
    bonds: [
      'My family, clan, or tribe is the most important thing in my life, even when they are far from me.',
      'An injury to the unspoiled wilderness of my home is an injury to me.',
      'I will bring terrible wrath down on the evildoers who destroyed my homeland.',
    ],
    flaws: [
      'I am too enamored of ale, wine, and other intoxicants.',
      'There\'s no room for caution in a life lived to the fullest.',
      'I remember every insult I\'ve received and nurse a silent resentment toward anyone who\'s ever wronged me.',
    ],
  },
  {
    name: 'Entertainer',
    skillProficiencies: ['acrobatics', 'performance'],
    toolProficiencies: ['disguise kit', 'one type of musical instrument'],
    languages: [],
    equipment: [
      { name: 'Musical instrument', quantity: 1, notes: 'one of your choice' },
      { name: 'The favor of an admirer', quantity: 1, notes: 'love letter, lock of hair, or trinket' },
      { name: 'Costume', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 15 gp' },
    ],
    featureName: 'By Popular Demand',
    featureDescription:
      'You can always find a place to perform, usually in an inn or tavern but possibly with a circus, at a theater, or even in a noble\'s court. At such a place, you receive free lodging and food of a modest or comfortable standard (depending on the quality of the establishment).',
    personalityTraits: [
      'I know a story relevant to almost every situation.',
      'Whenever I come to a new place, I collect local rumors and spread gossip.',
      'I\'m a hopeless romantic, always searching for that "special someone."',
      'Nobody stays angry at me or around me for long, since I can defuse any amount of tension.',
    ],
    ideals: [
      'Beauty. When I perform, I make the world better than it was.',
      'Tradition. The stories, legends, and songs of the past must never be forgotten, for they teach us who we are.',
      'Creativity. The world is in need of new ideas and bold action.',
      'Honesty. Art should reflect the soul; it should come from within and reveal who we really are.',
    ],
    bonds: [
      'My instrument is my most treasured possession, and it reminds me of someone I love.',
      'Someone stole my precious instrument, and someday I\'ll get it back.',
      'I want to be famous, whatever it takes.',
    ],
    flaws: [
      'I\'ll do anything to win fame and renown.',
      'I\'m a sucker for a pretty face.',
      'A scandal prevents me from ever going home again. That kind of trouble seems to follow me around.',
    ],
  },
  {
    name: 'Guild Artisan',
    skillProficiencies: ['insight', 'persuasion'],
    toolProficiencies: ["one type of artisan's tools"],
    languages: ['one of your choice'],
    equipment: [
      { name: "Artisan's tools", quantity: 1, notes: 'one type of your choice' },
      { name: 'Letter of introduction from your guild', quantity: 1 },
      { name: 'Traveler\'s clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 15 gp' },
    ],
    featureName: 'Guild Membership',
    featureDescription:
      'As an established and respected member of a guild, you can rely on certain benefits that membership provides. Your fellow guild members will provide you with lodging and food if necessary, and pay for your funeral if needed.',
    personalityTraits: [
      'I believe that anything worth doing is worth doing right. I can\'t help it—I\'m a perfectionist.',
      'I\'m a snob who looks down on those who can\'t appreciate fine art.',
      'I always want to know how things work and what makes people tick.',
      'I\'m full of witty aphorisms and have a proverb for every occasion.',
    ],
    ideals: [
      'Community. It is the duty of all civilized people to strengthen the bonds of community and the security of civilization.',
      'Generosity. My talents were given to me so that I could use them to benefit the world.',
      'Freedom. Everyone should be free to pursue his or her own livelihood.',
      'Aspiration. I work hard to be the best there is at my craft.',
    ],
    bonds: [
      'The workshop where I learned my trade is the most important place in the world to me.',
      'I created a great work for someone, and then found them unworthy to receive it. I\'m still looking for someone worthy.',
      'I will get revenge on the evil forces that destroyed my place of business and ruined my livelihood.',
    ],
    flaws: [
      'I\'ll do anything to get my hands on something rare or priceless.',
      'I\'m quick to assume that someone is trying to cheat me.',
      'No one must ever learn that I once stole money from guild coffers.',
    ],
  },
  {
    name: 'Charlatan',
    skillProficiencies: ['deception', 'sleight_of_hand'],
    toolProficiencies: ['disguise kit', 'forgery kit'],
    languages: [],
    equipment: [
      { name: 'Fine clothes', quantity: 1 },
      { name: 'Disguise kit', quantity: 1 },
      { name: 'Tools of the con', quantity: 1, notes: 'ten stoppered bottles filled with colored liquid, a set of weighted dice, a deck of marked cards, or a signet ring of an imaginary duke' },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 15 gp' },
    ],
    featureName: 'False Identity',
    featureDescription:
      'You have created a second identity that includes documentation, established acquaintances, and disguises that allow you to assume that persona. Additionally, you can forge documents including official papers and personal letters, as long as you have seen an example of the kind of document or the handwriting you are trying to copy.',
    personalityTraits: [
      'I fall in and out of love easily, and am always pursuing someone.',
      'I have a joke for every occasion, especially occasions where humor is inappropriate.',
      'Flattery is my preferred trick for getting what I want.',
      'I\'m a born gambler who can\'t resist taking a risk for a potential payoff.',
    ],
    ideals: [
      'Independence. I am a free spirit—no one tells me what to do.',
      'Fairness. I never target people who can\'t afford to lose a few coins.',
      'Charity. I distribute the money I acquire to the people who really need it.',
      'Creativity. I never run the same con twice.',
    ],
    bonds: [
      'I fleeced the wrong person and must work to ensure that this individual never crosses paths with me or those I care about.',
      'I owe everything to my mentor—a horrible person who\'s probably rotting in jail somewhere.',
      'Somewhere out there, I have a child who doesn\'t know me. I\'m making the world better for him or her.',
    ],
    flaws: [
      'I can\'t resist a pretty face.',
      'I\'m always in debt. I spend my ill-gotten gains on decadent luxuries faster than I bring them in.',
      'I\'m convinced that no one could ever fool me the way I fool others.',
    ],
  },
  {
    name: 'Far Traveler',
    skillProficiencies: ['insight', 'perception'],
    toolProficiencies: ['one type of musical instrument or gaming set', 'one of your choice'],
    languages: ['one of your choice'],
    equipment: [
      { name: 'Traveler\'s clothes', quantity: 1 },
      { name: 'One item of jewelry worth 10 gp', quantity: 1, notes: 'from your homeland' },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 5 gp' },
    ],
    featureName: 'All Eyes on You',
    featureDescription:
      'Your accent, mannerisms, figures of speech, and perhaps even your appearance all mark you as foreign. Curious glances are directed your way wherever you go, which can be an advantage or a hindrance depending on the situation.',
    personalityTraits: [
      'I have different assumptions from those around me concerning personal space, blithely invading others\' space in innocence, or ignorant of how it could be misinterpreted.',
      'I have my own ideas about what is and is not food, and I find the eating habits of those around me fascinating, confusing, or revolting.',
      'I have a strong code of honor or sense of propriety that others don\'t seem to have.',
      'I express affection or contempt in ways that are unfamiliar to others.',
    ],
    ideals: [
      'Open. I try to help those who are in need, no matter what the personal cost.',
      'Reserved. As someone new to these strange lands, I am cautious and respectful in my dealings.',
      'Cultural Exchange. One of the best ways to understand each other is to share our cultures.',
      'Cunning. Caution in all things. Better to observe and wait than to blunder forward.',
    ],
    bonds: [
      'So few people know anything about my homeland; I cherish the few who are willing to learn.',
      'I am homesick at times, and long for the comforts and friends I left behind.',
      'I have seen great evil in my homeland, and I fear it will one day reach this land.',
    ],
    flaws: [
      'I am secretly (or not so secretly) convinced of the superiority of my own culture over that of this foreign land.',
      'I pretend not to understand the local language in order to avoid interactions I don\'t want to have.',
      'I have a weakness for the exotic beauty of the people of these lands.',
    ],
  },
  {
    name: 'Haunted One',
    skillProficiencies: ['arcana', 'investigation'],
    toolProficiencies: [],
    languages: ['one exotic language (Abyssal, Celestial, Deep Speech, Draconic, Infernal, Primordial, Sylvan, or Undercommon)'],
    equipment: [
      { name: 'Monster hunter\'s pack', quantity: 1 },
      { name: 'Trinket of special significance', quantity: 1 },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 1 sp' },
    ],
    featureName: 'Heart of Darkness',
    featureDescription:
      'Those who look into your eyes can see that you have faced unimaginable horror and that you are no stranger to darkness. Though they might fear you, commoners will extend you every courtesy and do their utmost to help you. Unless you have shown yourself to be a danger to them, they will even take up arms to fight alongside you, should you find yourself facing an enemy alone.',
    personalityTraits: [
      'I don\'t run from evil. Evil runs from me.',
      'I like to read and memorize poetry. It keeps me calm and brings me fleeting moments of happiness.',
      'I spend money freely and live life with gusto, knowing that tomorrow I might be dead.',
      'I live for the thrill of the hunt.',
    ],
    ideals: [
      'I try to always keep a light about me. Darkness is my enemy.',
      'I hunt monsters, and I become the very thing I hunt if I\'m not careful.',
      'I know that fear is a powerful tool. I just hope it never turns on me.',
      'Protecting others is what drives me. I couldn\'t save everyone from the evil I\'ve seen, but I can save those in front of me.',
    ],
    bonds: [
      'I keep my thoughts and discoveries in a journal. My journal is my legacy.',
      'I would sacrifice my life and soul to protect the innocent.',
      'I\'ve seen the evil that lurks in the shadows. I will not tolerate it.',
    ],
    flaws: [
      'I have certain rituals that I must follow every day. I can never break them.',
      'I assume the worst in people.',
      'I tend to assess my own worth through comparison to others. I have something to prove.',
    ],
  },
  {
    name: 'Knight',
    skillProficiencies: ['history', 'persuasion'],
    toolProficiencies: ['one type of gaming set'],
    languages: ['one of your choice'],
    equipment: [
      { name: 'Fine clothes', quantity: 1 },
      { name: 'Signet ring', quantity: 1 },
      { name: 'Scroll of pedigree', quantity: 1 },
      { name: 'Purse', quantity: 1, notes: 'containing 25 gp' },
    ],
    featureName: 'Retainers',
    featureDescription:
      'You have the service of three retainers loyal to your family. These retainers can be attendants or messengers, and one might be a majordomo. Your retainers are commoners who can perform mundane tasks for you, but they do not fight for you, will not follow you into obviously dangerous areas (such as dungeons), and will leave if they are frequently endangered or abused.',
    personalityTraits: [
      'My eloquent flattery makes everyone I talk to feel like the most wonderful and important person in the world.',
      'The common folk love me for my kindness and generosity.',
      'No one could doubt by looking at my regal bearing that I am a cut above the unwashed masses.',
      'I take great pains to always look my best and follow the latest fashions.',
    ],
    ideals: [
      'Respect. Respect is due to me because of my position, but all people regardless of station deserve to be treated with dignity.',
      'Responsibility. It is my duty to respect the authority of those above me, just as those below me must respect mine.',
      'Independence. I must prove that I can handle myself without the coddling of my family.',
      'Noble Obligation. It is my duty to protect and care for the people beneath me.',
    ],
    bonds: [
      'I will face any challenge to win the approval of my family.',
      'My house\'s alliance with another noble family must be sustained at all costs.',
      'Nothing is more important than the other members of my family.',
    ],
    flaws: [
      'I secretly believe that everyone is beneath me.',
      'I hide a truly scandalous secret that could ruin my family forever.',
      'I too often hear veiled insults and threats in every word addressed to me, and I\'m quick to anger.',
    ],
  },
  {
    name: 'Pirate',
    skillProficiencies: ['athletics', 'perception'],
    toolProficiencies: ["navigator's tools", 'vehicles (water)'],
    languages: [],
    equipment: [
      { name: 'Belaying pin (club)', quantity: 1 },
      { name: '50 feet of silk rope', quantity: 1 },
      { name: 'Lucky charm', quantity: 1, notes: 'such as a rabbit foot or a small stone with a hole in the center, or you may describe a different lucky charm' },
      { name: 'Common clothes', quantity: 1 },
      { name: 'Belt pouch', quantity: 1, notes: 'containing 10 gp' },
    ],
    featureName: 'Bad Reputation',
    featureDescription:
      'If you spend time in a civilized settlement, you can get away with minor criminal offenses, such as refusing to pay for food at a tavern or breaking down doors at a local shop, since most people will not report your activity to the authorities.',
    personalityTraits: [
      'My friends know they can rely on me, no matter what.',
      'I work hard so that I can play hard when the work is done.',
      'I enjoy sailing into new ports and making new friends over a flagon of ale.',
      'I stretch the truth for the sake of a good story.',
    ],
    ideals: [
      'Respect. The thing that keeps a ship together is mutual respect between captain and crew.',
      'Fairness. We all do the work, so we all share in the rewards.',
      'Freedom. The sea is freedom—the freedom to go anywhere and do anything.',
      'Mastery. I\'m a predator, and the other ships on the sea are my prey.',
    ],
    bonds: [
      'I\'m loyal to my captain first, everything else second.',
      'The ship is most important—crewmates and captains come and go.',
      'I\'ll always remember my first ship.',
    ],
    flaws: [
      'I follow orders, even if I think they\'re wrong.',
      'I\'ll say anything to avoid having to do extra work.',
      'Once someone questions my courage, I never back down no matter how dangerous the situation.',
    ],
  },
];
