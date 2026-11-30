// Emberfall — crafting: recipes, costs, and the structures they build.
// One job: spend one resource to buy safety from another threat — a torch
// for light, a fire for a wall of light, a wall for time, a pyre for rescue.

import { RECIPES, STRUCTURES } from './config.js';

/** Does the pack hold everything this recipe costs? */
export function canAfford(inventory, recipe) {
  return Object.entries(recipe.cost).every(([item, count]) => (inventory[item] ?? 0) >= count);
}

/** The missing items for a recipe, as "2 wood" pieces, for the hint line. */
export function missingFor(inventory, recipe) {
  return Object.entries(recipe.cost)
    .filter(([item, count]) => (inventory[item] ?? 0) < count)
    .map(([item, count]) => `${count - (inventory[item] ?? 0)} ${item}`);
}

/**
 * Craft a recipe at the player's side. Structures land on free ground
 * beside the player; a torch goes straight into the pack's light slot.
 * Returns a message for the log, or null when it cannot be built.
 */
export function craft(game, recipeId) {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return null;
  const inv = game.inventory;
  if (!canAfford(inv, recipe)) {
    const missing = missingFor(inv, recipe).join(', ');
    game.log(`Need ${missing} more for a ${recipe.name}.`);
    return null;
  }
  const p = game.player;
  // Find free ground beside the player: try a ring of spots, take the first
  // that is not inside a node, a structure, or the pond.
  let spot = null;
  if (recipe.build !== 'torch') {
    const radius = STRUCTURES[recipe.build].radius;
    for (let a = 0; a < 12 && !spot; a += 1) {
      const ang = (a / 12) * Math.PI * 2;
      const x = p.x + Math.cos(ang) * 64;
      const y = p.y + Math.sin(ang) * 64;
      if (freeSpot(game, x, y, radius + 8)) spot = { x, y };
    }
    if (!spot) {
      game.log('No room to build here — step into the open.');
      return null;
    }
  }
  for (const [item, count] of Object.entries(recipe.cost)) inv[item] -= count;
  if (recipe.build === 'torch') {
    inv.torch = (inv.torch ?? 0) + 1;
    game.log('Torch lit. Its light walks with you now.');
    game.addParticles(p.x, p.y - 10, 10, '#ff9a2e', 90);
    game.playBlip(440);
    return 'torch';
  }
  const structure = {
    kind: recipe.build,
    x: spot.x,
    y: spot.y,
    hp: STRUCTURES[recipe.build].hp,
    maxHp: STRUCTURES[recipe.build].hp,
    lit: recipe.build !== 'wall',
    born: game.time,
  };
  game.structures.push(structure);
  game.addParticles(spot.x, spot.y, 14, '#ff9a2e', 120);
  game.playBlip(392);
  if (recipe.build === 'campfire') {
    game.log('Campfire built. Its light holds the wolves back.');
  } else if (recipe.build === 'wall') {
    game.log('Palisade raised. It will buy you time tonight.');
  } else if (recipe.build === 'pyre') {
    game.log('Signal pyre built — and lit! Hold on until the ship sees it!');
    game.pyreLitAt = game.time;
  }
  return recipe.build;
}

function freeSpot(game, x, y, radius) {
  if (x < 60 || y < 60 || x > 2540 || y > 1840) return false;
  for (const node of game.world.nodes) {
    if (Math.hypot(node.x - x, node.y - y) < radius + 22) return false;
  }
  for (const s of game.structures) {
    if (Math.hypot(s.x - x, s.y - y) < radius + 30) return false;
  }
  const pond = game.world.pond;
  const dx = (x - pond.x) / pond.rx;
  const dy = (y - pond.y) / pond.ry;
  return dx * dx + dy * dy > 1.15;
}
