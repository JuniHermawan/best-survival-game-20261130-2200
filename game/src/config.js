// Emberfall — tuning and content tables.
// One job: every number and recipe the rest of the game balances on, in one place.

export const VIEW_W = 1200;
export const VIEW_H = 720;

export const WORLD_W = 2600;
export const WORLD_H = 1900;

// A full day is 120 seconds: 75 s of daylight, 45 s of night.
export const DAY_LENGTH = 120;
export const DAY_FRACTION = 0.625; // dayTime < this is day, the rest is night

export const PLAYER = {
  radius: 16,
  speed: 210,
  maxHp: 100,
  maxHunger: 100,
  // Hunger drains this much per second; a full belly lasts about three minutes.
  hungerDrain: 0.55,
  // Starving drains health this fast.
  starveDrain: 2.2,
  // Health slowly returns while well fed.
  regenRate: 1.6,
  regenHungerAt: 55,
  gatherRange: 92,
  swingRange: 78,
  swingArc: 1.15,
  swingDamage: 1,
  swingCooldown: 0.45,
  lanternRadius: 130,
};

export const GATHER = {
  // Seconds of work each node kind takes per hit, and what it yields.
  tree: { seconds: 0.9, hits: 3, yield: { wood: 2 }, name: 'Pine' },
  rock: { seconds: 1.1, hits: 3, yield: { stone: 2 }, name: 'Boulder' },
  bush: { seconds: 0.6, hits: 2, yield: { berry: 3 }, name: 'Berry bush' },
  grass: { seconds: 0.5, hits: 1, yield: { fiber: 2 }, name: 'Dry grass' },
};

// Crafting recipes: key, name, cost, what it builds, and the trade-off it asks for.
export const RECIPES = [
  {
    key: '1', id: 'torch', name: 'Torch',
    cost: { wood: 2, fiber: 1 },
    blurb: 'Light that walks with you. Wolves keep their distance.',
    build: 'torch',
  },
  {
    key: '2', id: 'campfire', name: 'Campfire',
    cost: { wood: 5, stone: 3 },
    blurb: 'A ring of stones and flame. Wolves will not cross its light.',
    build: 'campfire',
  },
  {
    key: '3', id: 'wall', name: 'Palisade',
    cost: { wood: 4 },
    blurb: 'A wooden wall. Wolves must chew through it first.',
    build: 'wall',
  },
  {
    key: '4', id: 'pyre', name: 'Signal Pyre',
    cost: { wood: 10, stone: 6, fiber: 4 },
    blurb: 'Pile it high and light it — the rescue ship sees the smoke.',
    build: 'pyre',
  },
];

export const STRUCTURES = {
  campfire: { radius: 26, lightRadius: 230, hp: 60 },
  wall: { radius: 24, hp: 40 },
  pyre: { radius: 34, lightRadius: 300, hp: 120 },
  torch: { lightRadius: 170 },
};

export const WOLF = {
  radius: 15,
  hp: 3,
  speed: 132,
  nightSpeed: 168,
  damage: 7,
  attackRange: 34,
  attackCooldown: 1.4,
  // How close to a light's edge a wolf dares to come.
  lightFear: 14,
  // Wolves spawn this far outside the camera view at night.
  spawnMargin: 120,
};

export const FOOD = {
  berry: { hunger: 26, hp: 0, name: 'Berries' },
  meat: { hunger: 42, hp: 6, name: 'Wolf meat' },
};

export const WIN = {
  // Seconds after the pyre is lit before the rescue ship arrives.
  rescueDelay: 12,
  // Days survived shown on the win panel.
  label: 'RESCUED',
};

export const COLORS = {
  grass: '#4d7a3a',
  grassDark: '#42682f',
  grassLight: '#5d8f45',
  dirt: '#8a6b46',
  dirtDark: '#75593a',
  pine: '#2e5d33',
  pineDark: '#24492a',
  pineLight: '#3d7a44',
  rock: '#8d8d94',
  rockDark: '#6f6f77',
  berry: '#c23b4e',
  water: '#3f7fa8',
  waterDark: '#2f6488',
  night: 'rgba(8, 12, 34, 0.82)',
  dusk: 'rgba(24, 16, 48, 0.45)',
  dawn: 'rgba(255, 170, 90, 0.16)',
  fire: '#ff9a2e',
  fireCore: '#ffd76a',
  wolf: '#3a3a46',
  wolfEye: '#ff5a3c',
  playerCloak: '#c96f2e',
  playerHood: '#8a4a1d',
  hudPanel: 'rgba(20, 24, 18, 0.78)',
  hudBorder: '#d8c08a',
  hudText: '#f2e8c9',
  hudDim: '#b8ab7e',
};
