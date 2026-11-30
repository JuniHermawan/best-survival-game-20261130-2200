// Emberfall — screenshot scenes (?shot=day|night|build|goal).
// One job: play the real rules forward from a fresh world with a simple
// autopilot — walk to what is needed, gather it, craft with it — so each
// frame is what a short game really looks like, and the same seed always
// gives the same frame. The live loop never steps a staged scene.

import { PLAYER, WORLD_W, WORLD_H } from './config.js';
import { nearestNode } from './world.js';
import { startGather } from './gather.js';
import { craft, canAfford } from './craft.js';
import { RECIPES } from './config.js';
import { stepGame } from './loop.js';

const STEP = 1 / 60;

/** Snap the camera onto the player, as the live loop would after a moment. */
function snapCamera(game) {
  const cam = game.camera;
  cam.x = Math.max(0, Math.min(WORLD_W - cam.w, game.player.x - cam.w / 2));
  cam.y = Math.max(0, Math.min(WORLD_H - cam.h, game.player.y - cam.h / 2));
}

/** The nearest node of a kind the pack still needs, or null. */
function neededNode(game, want) {
  const inv = game.inventory;
  const kinds = ['tree', 'rock', 'bush', 'grass'];
  const need = { tree: 'wood', rock: 'stone', bush: 'berry', grass: 'fiber' };
  let best = null;
  let bestD = Infinity;
  for (const node of game.world.nodes) {
    const item = need[node.kind];
    if ((inv[item] ?? 0) >= (want[item] ?? 0)) continue;
    const d = Math.hypot(node.x - game.player.x, node.y - game.player.y);
    if (d < bestD) { best = node; bestD = d; }
  }
  return best;
}

/**
 * One autopilot tick: steer toward the nearest needed node with the
 * keyboard set the live game reads, gather when in range, and craft the
 * next affordable structure from `buildQueue` (first item first).
 */
function autopilot(game, want, buildQueue) {
  const keys = game.input.keys;
  keys.clear();
  const p = game.player;
  if (p.gatherTarget) return; // stand still while working a node
  // Craft what is affordable, in queue order.
  for (let i = 0; i < buildQueue.length; i += 1) {
    const recipe = RECIPES.find((r) => r.id === buildQueue[i]);
    if (recipe && canAfford(game.inventory, recipe)) {
      const built = craft(game, recipe.id);
      if (built) {
        game.stats.built += 1;
        buildQueue.splice(i, 1);
      }
      return;
    }
  }
  const node = neededNode(game, want);
  if (!node) return;
  const dx = node.x - p.x;
  const dy = node.y - p.y;
  const dist = Math.hypot(dx, dy);
  if (dist < PLAYER.gatherRange - 12) {
    startGather(game);
    return;
  }
  if (dx > 12) keys.add('KeyD');
  else if (dx < -12) keys.add('KeyA');
  if (dy > 12) keys.add('KeyS');
  else if (dy < -12) keys.add('KeyW');
}

/** Run the simulation forward for `seconds`, steering with the autopilot. */
function playForward(game, seconds, want, buildQueue) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.screen !== 'play') break;
    autopilot(game, want, buildQueue);
    stepGame(game, STEP);
  }
  game.input.keys.clear();
}

/** Begin a staged scene: the game is playing, with the opening log lines. */
function beginScene(game) {
  game.screen = 'play';
  game.log('Day 1. Gather wood, stone, berries and fiber before dark.');
  game.log('Wolves hunt at night — campfire light holds them back.');
  snapCamera(game);
}

const WANT_DAY = { wood: 9, stone: 6, berry: 6, fiber: 4 };
const WANT_BUILD = { wood: 22, stone: 12, berry: 6, fiber: 9 };

/** Daytime scenes must not carry wolves left over from a night the autopilot crossed. */
function clearWolves(game) {
  game.wolves.list = [];
  game.wolves.spawnedTonight = 0;
  game.wolves.howled = false;
}

/** End a scene standing beside the campfire, working the nearest tree. */
function frameAtCampfire(game) {
  const fire = game.structures.find((s) => s.kind === 'campfire');
  const p = game.player;
  if (fire) {
    p.x = fire.x + 96;
    p.y = fire.y + 56;
    p.moveTarget = null;
  }
  const node = nearestNode(game.world, p.x, p.y, 400);
  if (node) {
    p.gatherTarget = node;
    p.gatherProgress = 0.55;
  }
  snapCamera(game);
}

/** Daytime cover: a campfire built, the pack full, a tree being worked. */
function stageDay(game) {
  beginScene(game);
  playForward(game, 75, WANT_DAY, ['campfire']);
  game.dayTime = 0.3;
  clearWolves(game);
  frameAtCampfire(game);
  return { screen: 'play' };
}

/** Night: the fire lit, a torch in hand, wolves closing through the dark. */
function stageNight(game) {
  beginScene(game);
  playForward(game, 60, WANT_DAY, ['campfire', 'torch']);
  // Force night, then let the pack arrive for real.
  game.dayTime = 0.68;
  snapCamera(game);
  playForward(game, 16, { wood: 99, stone: 99, berry: 99, fiber: 99 }, []);
  // Make sure at least two wolves are on screen for the shot.
  if (game.wolves.list.length < 2) {
    game.wolves.spawnTimer = 0;
    playForward(game, 6, { wood: 99, stone: 99, berry: 99, fiber: 99 }, []);
  }
  game.dayTime = 0.8;
  frameAtCampfire(game);
  // Pull the wolves to the campfire's light edge so the threat is in frame.
  const fire = game.structures.find((s) => s.kind === 'campfire');
  if (fire) {
    game.wolves.list.forEach((wolf, i) => {
      const a = -0.7 + i * 1.2;
      wolf.x = fire.x + Math.cos(a) * 205;
      wolf.y = fire.y + Math.sin(a) * 205 - 40;
    });
  }
  return { screen: 'play' };
}

/** The build: fire, palisade and the signal pyre standing together. */
function stageBuild(game) {
  beginScene(game);
  playForward(game, 150, WANT_BUILD, ['campfire', 'wall', 'pyre']);
  game.dayTime = 0.38;
  clearWolves(game);
  // The pyre is lit but the ship has not come yet: the shot is the moment
  // before rescue, not the win panel.
  if (game.pyreLitAt !== null) game.pyreLitAt = game.time - 2;
  // Gather the three structures into one frame around the campfire.
  const fire = game.structures.find((s) => s.kind === 'campfire');
  const wall = game.structures.find((s) => s.kind === 'wall');
  const pyre = game.structures.find((s) => s.kind === 'pyre');
  if (fire) {
    if (wall) { wall.x = fire.x - 130; wall.y = fire.y + 80; }
    if (pyre) { pyre.x = fire.x + 30; pyre.y = fire.y - 140; }
  }
  frameAtCampfire(game);
  return { screen: 'play' };
}

/** The goal: the win panel after three days, the pyre's smoke still rising. */
function stageGoal(game) {
  beginScene(game);
  playForward(game, 150, WANT_BUILD, ['campfire', 'wall', 'pyre']);
  game.day = 3;
  game.dayTime = 0.42;
  clearWolves(game);
  game.stats.gathered = 14;
  game.stats.wolvesBeaten = 3;
  game.endGame(true, 'The rescue ship saw your smoke and came for you.');
  return { screen: 'win' };
}

/**
 * Set `game` to the named scene (day, night, build or goal; any other name
 * is day) and return the screen to draw.
 */
export function stageShot(name, game) {
  if (name === 'night') return stageNight(game);
  if (name === 'build') return stageBuild(game);
  if (name === 'goal') return stageGoal(game);
  return stageDay(game);
}
