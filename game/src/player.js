// Emberfall — the player: movement, hunger, health, and eating.
// One job: the wanderer's body and belly, and what happens to them over time.

import { PLAYER, FOOD, WORLD_W, WORLD_H } from './config.js';
import { collideWorld } from './world.js';

/** A fresh player standing in the middle of the clearing. */
export function createPlayer() {
  return {
    x: WORLD_W / 2,
    y: WORLD_H / 2 + 60,
    vx: 0,
    vy: 0,
    facing: 1, // -1 left, 1 right; flips with movement
    moving: false,
    hp: PLAYER.maxHp,
    hunger: PLAYER.maxHunger,
    // Seconds since the last swing; gates the attack cooldown.
    swingTimer: 0,
    swingAge: 99,
    // Seconds since the last hit taken; drives the red flash.
    hurtTimer: 99,
    // Where a mouse click told the player to walk (null when none).
    moveTarget: null,
    // Gathering progress on the node being worked, 0..1.
    gatherTarget: null,
    gatherProgress: 0,
    // Steps walked, for the bob animation.
    walkPhase: 0,
  };
}

/**
 * Step the player one frame: keyboard and click-to-move steering, hunger
 * drain, starvation, and slow recovery while well fed. Returns nothing;
 * `keys` is the set of held keys, `dt` seconds since the last frame.
 */
export function stepPlayer(game, dt) {
  const p = game.player;
  const keys = game.input.keys;
  let mx = 0;
  let my = 0;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1;
  if (keys.has('KeyW') || keys.has('ArrowUp')) my -= 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) my += 1;

  // A mouse click sets a walk target; any key press cancels it.
  if (mx !== 0 || my !== 0) p.moveTarget = null;
  if (p.moveTarget) {
    const dx = p.moveTarget.x - p.x;
    const dy = p.moveTarget.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 10) {
      p.moveTarget = null;
    } else {
      mx = dx / d;
      my = dy / d;
    }
  }
  const len = Math.hypot(mx, my) || 1;
  const speed = PLAYER.speed * (p.gatherTarget ? 0 : 1);
  p.vx = (mx / len) * speed;
  p.vy = (my / len) * speed;
  p.moving = mx !== 0 || my !== 0;
  if (p.moving) {
    if (Math.abs(p.vx) > 4) p.facing = p.vx > 0 ? 1 : -1;
    p.walkPhase += dt * 11;
  }

  const next = collideWorld(game.world, game.structures, p.x + p.vx * dt, p.y + p.vy * dt, PLAYER.radius);
  p.x = next.x;
  p.y = next.y;

  p.swingTimer += dt;
  p.swingAge += dt;
  p.hurtTimer += dt;

  // Hunger always falls; when it hits zero the body starts eating itself.
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - PLAYER.starveDrain * dt);
  } else if (p.hunger > PLAYER.regenHungerAt && p.hp < PLAYER.maxHp) {
    p.hp = Math.min(PLAYER.maxHp, p.hp + PLAYER.regenRate * dt);
  }
}

/** Hurt the player: lose health and flash red. Returns true when it kills. */
export function hurtPlayer(game, amount) {
  const p = game.player;
  if (p.hp <= 0) return true;
  p.hp = Math.max(0, p.hp - amount);
  p.hurtTimer = 0;
  game.addFloater(p.x, p.y - 26, `-${Math.round(amount)}`, '#ff6a5e');
  return p.hp <= 0;
}

/**
 * Eat the best food on hand: berries first, then wolf meat. Returns a
 * message for the log, or null when the pack is empty.
 */
export function eatFood(game) {
  const inv = game.inventory;
  const p = game.player;
  let kind = null;
  if (inv.berry > 0) kind = 'berry';
  else if (inv.meat > 0) kind = 'meat';
  if (!kind) return null;
  inv[kind] -= 1;
  const food = FOOD[kind];
  p.hunger = Math.min(PLAYER.maxHunger, p.hunger + food.hunger);
  p.hp = Math.min(PLAYER.maxHp, p.hp + food.hp);
  game.addFloater(p.x, p.y - 26, `+${food.hunger} hunger`, '#ffd76a');
  return `Ate ${food.name.toLowerCase()} (+${food.hunger} hunger${food.hp ? `, +${food.hp} health` : ''}).`;
}
