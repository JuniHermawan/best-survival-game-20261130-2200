// Emberfall — gathering: chopping, mining, picking, and swinging.
// One job: turn a click (or the E key) near a node or a wolf into work done,
// with progress, particles, and the loot landing in the pack.

import { GATHER, PLAYER } from './config.js';
import { nearestNode, pruneNodes } from './world.js';
import { hurtWolf } from './creatures.js';

/** Start working the nearest node within reach of the player. */
export function startGather(game) {
  const p = game.player;
  const node = nearestNode(game.world, p.x, p.y, PLAYER.gatherRange);
  if (!node) return false;
  p.gatherTarget = node;
  p.gatherProgress = 0;
  return true;
}

/** Stop whatever the player is working on. */
export function stopGather(game) {
  game.player.gatherTarget = null;
  game.player.gatherProgress = 0;
}

/**
 * Step an in-progress gather: each completed hit shakes the node, drops a
 * particle burst, and on the last hit pays out the yield and clears the node.
 */
export function stepGather(game, dt) {
  const p = game.player;
  const node = p.gatherTarget;
  if (!node || node.hits <= 0) { stopGather(game); return; }
  const def = GATHER[node.kind];
  const dist = Math.hypot(node.x - p.x, node.y - p.y);
  if (dist > PLAYER.gatherRange + 30) { stopGather(game); return; }
  p.gatherProgress += dt / def.seconds;
  if (p.gatherProgress < 1) return;
  p.gatherProgress = 0;
  node.hits -= 1;
  const color = node.kind === 'tree' ? '#7a5a33' : node.kind === 'rock' ? '#9a9aa2' : node.kind === 'bush' ? '#c23b4e' : '#d8c08a';
  game.addParticles(node.x, node.y - 10, 8, color, 110);
  game.playBlip(node.kind === 'rock' ? 180 : 320);
  if (node.hits > 0) return;
  game.stats.gathered += 1;
  for (const [item, count] of Object.entries(def.yield)) {
    game.inventory[item] = (game.inventory[item] ?? 0) + count;
    game.addFloater(node.x, node.y - 30, `+${count} ${item}`, '#ffe9a8');
  }
  game.log(`${def.name} gathered: +${Object.entries(def.yield).map(([k, v]) => `${v} ${k}`).join(', ')}.`);
  pruneNodes(game.world);
  stopGather(game);
}

/**
 * The player's swing: a click near a wolf hits it; a click near a node
 * starts gathering; a click on empty ground sets a walk target.
 * `worldX, worldY` are the click's world coordinates.
 */
export function clickAction(game, worldX, worldY) {
  const p = game.player;
  if (p.swingTimer < PLAYER.swingCooldown) return;
  // Nearest wolf in swing range takes the hit.
  let wolf = null;
  let bestD = PLAYER.swingRange + 24;
  for (const w of game.wolves.list) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < bestD) { wolf = w; bestD = d; }
  }
  p.swingTimer = 0;
  p.swingAge = 0;
  p.facing = worldX >= p.x ? 1 : -1;
  if (wolf) {
    game.playBlip(520);
    if (hurtWolf(game, wolf, PLAYER.swingDamage)) {
      game.log('You drive a wolf off with your hatchet!');
    }
    return;
  }
  const node = nearestNode(game.world, worldX, worldY, 70);
  const nodeDist = node ? Math.hypot(node.x - p.x, node.y - p.y) : Infinity;
  if (node && nodeDist < PLAYER.gatherRange + 30) {
    p.gatherTarget = node;
    p.gatherProgress = 0;
    return;
  }
  p.moveTarget = { x: worldX, y: worldY };
}
