// LAST EMBER v2 — tuning constants for the whole game.
// One place holds every number a designer would tweak: the day length, the
// drain rates, the crafting costs, the wolves, and the alpha that hunts from
// the second night on. Nothing here is read from anywhere else.
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2400, height: 1800 };

// A full day is 120 seconds: 75 s of light, then dusk, then 45 s of night.
export const DAY_LENGTH = 120;
export const DAYLIGHT = { dawnEnd: 8, duskStart: 70, nightStart: 88, nightEnd: 118 };

export const PLAYER = {
  radius: 14,
  speed: 175,
  gatherRange: 70,
  throwRange: 380,
  maxHealth: 100,
  maxHunger: 100,
};

export const HUNGER = {
  drainPerSecond: 0.65,
  berry: 18,
  mushroom: 10,
  herbHeal: 15, // herbs heal health, they do not feed hunger
  meat: 12,
  cookedMeat: 45,
  starveDamagePerSecond: 2,
  regenPerSecond: 1.2,
  shelterNightRegen: 1.0, // health per second while resting near a shelter at night
  sleepHungerCost: 25, // hunger lost for sleeping the night away in a shelter
  sleepHeal: 20, // health gained for sleeping the night away in a shelter
};

export const COSTS = {
  campfireWood: 5,
  campfireStone: 3,
  torchWood: 2,
  fireFuelPerWood: 60,
  campfireFuel: 150,
  axeWood: 2,
  axeStone: 2,
  shelterWood: 8,
  shelterStone: 4,
};

export const WOLF = {
  hp: 3,
  speed: 132,
  chaseRange: 330,
  biteRange: 32,
  biteDamage: 12,
  biteCooldown: 1.4,
  fireFleeRange: 230,
  shelterFleeRange: 160,
  meatDrop: 2,
};

// The alpha: bigger, darker, red-eyed, and it only hunts from the second night.
export const ALPHA = {
  hp: 6,
  speed: 150,
  chaseRange: 380,
  biteRange: 36,
  biteDamage: 18,
  biteCooldown: 1.6,
  meatDrop: 4,
  scale: 1.35,
};

export const WORLD_GEN = {
  trees: 48,
  bushes: 18,
  rocks: 16,
  boulders: 6, // of the rocks above, this many are big boulders (3 hits, +4 stone)
  mushrooms: 14,
  glowshrooms: 4, // of the mushrooms above, this many glow blue after dark
  herbs: 12, // healing sprigs, new in v2
  flowers: 90,
  grassTufts: 380,
  pebbles: 40, // small ground dressing: pebbles and twigs
  willows: 3, // drooping willows ring the pond
  deadTrees: 5, // bare grey trees, spooky after dark
  lilies: 5,
  reeds: 8,
  fish: 2,
  pond: { x: 1780, y: 420, rx: 230, ry: 130 },
  clearings: [
    { x: 1200, y: 900, r: 190 },
    { x: 480, y: 480, r: 140 },
    { x: 1980, y: 1320, r: 150 },
  ],
};

export const ITEMS = [
  { id: 'wood', name: 'Wood', key: '1' },
  { id: 'stone', name: 'Stone', key: '2' },
  { id: 'berry', name: 'Berries', key: '3' },
  { id: 'mushroom', name: 'Mushroom', key: '4' },
  { id: 'herb', name: 'Herbs', key: '5' },
  { id: 'meat', name: 'Wolf Meat', key: '6' },
  { id: 'cooked', name: 'Cooked Meal', key: '7' },
  { id: 'torch', name: 'Torch', key: '8' },
];
