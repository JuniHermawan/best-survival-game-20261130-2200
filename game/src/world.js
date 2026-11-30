// Emberfall — the world: generation, nodes, and collision.
// One job: build the clearing (trees, boulders, berry bushes, dry grass, a
// pond) from a seed, and answer "what is solid here?" for the rest of the game.

import { WORLD_W, WORLD_H } from './config.js';
import { makeRng, range, rangeInt, angle } from './random.js';

const MARGIN = 90;
const POND = { x: 1980, y: 420, rx: 230, ry: 150 };

/** A resource node the player can gather from. */
function makeNode(kind, x, y, rng) {
  const hits = kind === 'tree' ? 3 : kind === 'rock' ? 3 : kind === 'bush' ? 2 : 1;
  return {
    kind, x, y, hits, maxHits: hits,
    // Visual variety: each tree, rock and bush draws a little differently.
    variant: rangeInt(rng, 0, 2),
    sway: range(rng, 0, Math.PI * 2),
    scale: range(rng, 0.85, 1.2),
  };
}

function farFromPond(x, y) {
  const dx = (x - POND.x) / POND.rx;
  const dy = (y - POND.y) / POND.ry;
  return dx * dx + dy * dy > 1.25;
}

function scatter(rng, kind, count, minGap, placed) {
  let made = 0;
  let tries = 0;
  while (made < count && tries < count * 40) {
    tries += 1;
    const x = range(rng, MARGIN, WORLD_W - MARGIN);
    const y = range(rng, MARGIN, WORLD_H - MARGIN);
    // Keep the spawn clearing open so the player starts somewhere readable.
    if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 190) continue;
    if (!farFromPond(x, y)) continue;
    let ok = true;
    for (const other of placed) {
      if (Math.hypot(x - other.x, y - other.y) < minGap) { ok = false; break; }
    }
    if (!ok) continue;
    placed.push(makeNode(kind, x, y, rng));
    made += 1;
  }
  return placed;
}

/**
 * Build a fresh world from a seed: resource nodes, decorative tufts and
 * flowers, drifting cloud blobs, and the pond. The same seed always builds
 * the same world.
 */
export function createWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  scatter(rng, 'tree', 64, 110, nodes);
  scatter(rng, 'rock', 26, 120, nodes);
  scatter(rng, 'bush', 30, 100, nodes);
  scatter(rng, 'grass', 46, 70, nodes);

  const tufts = [];
  for (let i = 0; i < 420; i += 1) {
    tufts.push({
      x: range(rng, 30, WORLD_W - 30),
      y: range(rng, 30, WORLD_H - 30),
      a: angle(rng),
      s: range(rng, 0.7, 1.5),
    });
  }
  const flowers = [];
  for (let i = 0; i < 70; i += 1) {
    const x = range(rng, 40, WORLD_W - 40);
    const y = range(rng, 40, WORLD_H - 40);
    if (!farFromPond(x, y)) continue;
    flowers.push({ x, y, hue: rangeInt(rng, 0, 2), s: range(rng, 0.8, 1.3) });
  }
  const clouds = [];
  for (let i = 0; i < 9; i += 1) {
    clouds.push({
      x: range(rng, 0, WORLD_W),
      y: range(rng, 0, WORLD_H * 0.7),
      speed: range(rng, 6, 16),
      scale: range(rng, 0.8, 1.8),
    });
  }
  return { seed, nodes, tufts, flowers, clouds, pond: POND };
}

/** The pond's edge test, used by movement and rendering. */
export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

/** Solid radius of a node kind, for collision. */
export function nodeRadius(node) {
  if (node.kind === 'tree') return 20 * node.scale;
  if (node.kind === 'rock') return 26 * node.scale;
  if (node.kind === 'bush') return 18 * node.scale;
  return 8;
}

/**
 * Push a circle (x, y, radius) out of every solid node and the pond, and
 * clamp it inside the world. Returns the corrected position.
 */
export function collideWorld(world, structures, x, y, radius) {
  let nx = Math.max(radius + 8, Math.min(WORLD_W - radius - 8, x));
  let ny = Math.max(radius + 8, Math.min(WORLD_H - radius - 8, y));
  for (const node of world.nodes) {
    const r = nodeRadius(node) + radius - 6;
    const dx = nx - node.x;
    const dy = ny - node.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < r) {
      nx = node.x + (dx / d) * r;
      ny = node.y + (dy / d) * r;
    }
  }
  for (const s of structures) {
    const solid = s.kind === 'campfire' ? 26 : s.kind === 'pyre' ? 34 : 24;
    const r = solid + radius - 4;
    const dx = nx - s.x;
    const dy = ny - s.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.001 && d < r) {
      nx = s.x + (dx / d) * r;
      ny = s.y + (dy / d) * r;
    }
  }
  if (inPond(world, nx, ny)) {
    // Slide out along the pond's edge: push straight away from its centre.
    const dx = nx - world.pond.x;
    const dy = ny - world.pond.y;
    const len = Math.hypot(dx, dy) || 1;
    nx = world.pond.x + (dx / len) * (world.pond.rx + radius);
    ny = world.pond.y + (dy / len) * (world.pond.ry + radius);
  }
  return { x: nx, y: ny };
}

/** The nearest living node of any kind within `maxDist` of a point. */
export function nearestNode(world, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const node of world.nodes) {
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) { best = node; bestD = d; }
  }
  return best;
}

/** Remove exhausted nodes (0 hits left) from the world. */
export function pruneNodes(world) {
  world.nodes = world.nodes.filter((n) => n.hits > 0);
}
