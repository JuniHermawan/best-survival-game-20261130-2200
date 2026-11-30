// Emberfall — the gloom wolves: night spawns, hunting, and fear of light.
// One job: the threat. Wolves arrive after dark, circle campfire light, and
// tear at anything they can reach — walls, then the player.

import { WOLF, STRUCTURES, DAY_FRACTION } from './config.js';
import { makeRng, range, angle } from './random.js';
import { hurtPlayer } from './player.js';

/** A fresh wolf pack state: no wolves yet, howl clock running. */
export function createWolves() {
  return {
    list: [],
    // Wolves spawn in waves; this counts down to the next one.
    spawnTimer: 6,
    // How many wolves this night has already sent.
    spawnedTonight: 0,
    howled: false,
  };
}

/** How many wolves a night may send, growing with the day count. */
export function wolvesPerNight(day) {
  return Math.min(2 + day, 7);
}

/** Is the clock inside the night part of the day? */
export function isNight(game) {
  return game.dayTime >= DAY_FRACTION;
}

/**
 * The light sources a wolf fears: campfires, the pyre, and a lit torch.
 * The player's own little lantern lights the ground for seeing, but it is
 * far too weak to hold a wolf back — that safety has to be built or carried.
 */
export function fearLights(game) {
  const lights = [];
  for (const s of game.structures) {
    if (s.kind === 'campfire' || s.kind === 'pyre') {
      lights.push({ x: s.x, y: s.y, radius: STRUCTURES[s.kind].lightRadius });
    }
  }
  if (game.inventory.torch > 0) {
    lights.push({ x: game.player.x, y: game.player.y, radius: STRUCTURES.torch.lightRadius });
  }
  return lights;
}

/**
 * Every light that cuts a hole in the night for the renderer: the feared
 * lights, plus the player's own little lantern when no torch is carried.
 */
export function lightSources(game) {
  const lights = fearLights(game);
  if (game.inventory.torch <= 0) {
    lights.push({ x: game.player.x, y: game.player.y, radius: 60 });
  }
  return lights;
}

/** Is a point inside any feared light (with a small fear margin)? */
export function inLight(game, x, y) {
  for (const light of fearLights(game)) {
    if (Math.hypot(x - light.x, y - light.y) < light.radius - WOLF.lightFear) return true;
  }
  return false;
}

function spawnWolf(game) {
  const cam = game.camera;
  const rng = makeRng((game.seed ^ (game.day * 7919) ^ (game.wolves.spawnedTonight * 104729)) >>> 0);
  // Appear just outside the camera's view, on a random side.
  const side = Math.floor(rng() * 4);
  const margin = WOLF.spawnMargin;
  let x;
  let y;
  if (side === 0) { x = cam.x - margin + rng() * 40; y = cam.y + rng() * cam.h; }
  else if (side === 1) { x = cam.x + cam.w + margin - rng() * 40; y = cam.y + rng() * cam.h; }
  else if (side === 2) { y = cam.y - margin + rng() * 40; x = cam.x + rng() * cam.w; }
  else { y = cam.y + cam.h + margin - rng() * 40; x = cam.x + rng() * cam.w; }
  const wolf = {
    x, y,
    hp: WOLF.hp,
    maxHp: WOLF.hp,
    // Stalk: circle at the light's edge. Hunt: close in. Flee: driven off.
    state: 'hunt',
    attackTimer: range(rng, 0, 0.8),
    // The wall this wolf is chewing on, if any.
    chewTarget: null,
    chewTimer: 0,
    phase: range(rng, 0, Math.PI * 2),
    flash: 0,
  };
  game.wolves.list.push(wolf);
  game.wolves.spawnedTonight += 1;
  return wolf;
}

/** One wolf's step: stalk, chew a wall, or attack the player. */
function stepWolf(game, wolf, dt) {
  const p = game.player;
  wolf.attackTimer += dt;
  wolf.flash = Math.max(0, wolf.flash - dt * 4);
  wolf.phase += dt * 6;

  const dx = p.x - wolf.x;
  const dy = p.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;
  const ux = dx / dist;
  const uy = dy / dist;

  // A wall between wolf and player gets chewed first.
  let wall = null;
  for (const s of game.structures) {
    if (s.kind !== 'wall') continue;
    const wd = Math.hypot(s.x - wolf.x, s.y - wolf.y);
    if (wd < 44) { wall = s; break; }
  }
  if (wall) {
    wolf.chewTarget = wall;
    wolf.chewTimer += dt;
    if (wolf.chewTimer > 0.9) {
      wolf.chewTimer = 0;
      wall.hp -= 1;
      game.addParticles(wall.x, wall.y, 4, '#c9a86a', 60);
      if (wall.hp <= 0) {
        game.structures = game.structures.filter((s) => s !== wall);
        game.log('A wolf tore down your palisade!');
      }
    }
    return;
  }
  wolf.chewTarget = null;

  const speed = isNight(game) ? WOLF.nightSpeed : WOLF.speed;
  const lit = inLight(game, wolf.x, wolf.y);
  if (lit) {
    // Light burns the gloom: back away from the nearest feared light.
    const lights = fearLights(game);
    let nearest = lights[0];
    let nd = Infinity;
    for (const light of lights) {
      const d = Math.hypot(light.x - wolf.x, light.y - wolf.y);
      if (d < nd) { nd = d; nearest = light; }
    }
    const away = Math.hypot(wolf.x - nearest.x, wolf.y - nearest.y) || 1;
    wolf.x += ((wolf.x - nearest.x) / away) * speed * 0.7 * dt;
    wolf.y += ((wolf.y - nearest.y) / away) * speed * 0.7 * dt;
    return;
  }

  if (dist > WOLF.attackRange) {
    // Close in, with a slight weave so the pack does not stack.
    const weave = Math.sin(wolf.phase) * 0.35;
    const px = -uy * weave;
    const py = ux * weave;
    wolf.x += (ux + px) * speed * dt;
    wolf.y += (uy + py) * speed * dt;
  } else if (wolf.attackTimer > WOLF.attackCooldown) {
    wolf.attackTimer = -0.9; // a bite, then a pause: the pack must not shred a player in seconds
    game.addParticles(p.x, p.y, 6, '#ff6a5e', 90);
    if (hurtPlayer(game, WOLF.damage)) {
      game.endGame(false, 'Torn apart by gloom wolves.');
    } else {
      game.log('A wolf bites you!');
    }
  }
}

/**
 * Step the whole pack: spawn waves through the night, clear them at dawn,
 * and step each wolf. `dt` is seconds since the last frame.
 */
export function stepWolves(game, dt) {
  const night = isNight(game);
  if (!night) {
    if (game.wolves.list.length > 0) {
      game.wolves.list = [];
      game.log('Dawn breaks. The wolves melt back into the gloom.');
    }
    game.wolves.spawnedTonight = 0;
    game.wolves.howled = false;
    game.wolves.spawnTimer = 4;
    return;
  }
  if (!game.wolves.howled) {
    game.wolves.howled = true;
    game.log('Night falls. Somewhere in the dark, something howls...');
  }
  game.wolves.spawnTimer -= dt;
  const quota = wolvesPerNight(game.day);
  if (game.wolves.spawnTimer <= 0 && game.wolves.spawnedTonight < quota) {
    spawnWolf(game);
    game.wolves.spawnTimer = range(makeRng((game.seed + game.day * 31 + game.wolves.spawnedTonight) >>> 0), 5, 9);
  }
  for (const wolf of game.wolves.list) stepWolf(game, wolf, dt);
  // Drop the dead; a kill leaves meat behind.
  const dead = game.wolves.list.filter((w) => w.hp <= 0);
  for (const wolf of dead) {
    game.stats.wolvesBeaten += 1;
    game.inventory.meat += 1;
    game.addFloater(wolf.x, wolf.y - 20, '+1 wolf meat', '#ffb08a');
    game.addParticles(wolf.x, wolf.y, 14, '#5a5a6e', 120);
    game.log('Wolf driven off — it left meat behind.');
  }
  game.wolves.list = game.wolves.list.filter((w) => w.hp > 0);
}

/** Hurt a wolf; returns true when the blow kills it. */
export function hurtWolf(game, wolf, amount) {
  wolf.hp -= amount;
  wolf.flash = 1;
  game.addParticles(wolf.x, wolf.y, 5, '#ff5a3c', 80);
  return wolf.hp <= 0;
}
