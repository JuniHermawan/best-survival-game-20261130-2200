// Emberfall — weather and atmosphere: rain, drifting clouds, fireflies.
// One job: the mood of the world — a sky that changes with the day, rain
// that comes and goes, and the small lights that only show after dark.

import { makeRng, range } from './random.js';
import { DAY_FRACTION } from './config.js';

/** A fresh sky: rain clock, raindrops, and fireflies waiting for dark. */
export function createWeather(seed) {
  const rng = makeRng(seed ^ 0x5f3759df);
  return {
    // 0 = clear, 1 = full rain. Drifts toward a target that flips now and then.
    rain: 0,
    rainTarget: 0,
    rainTimer: range(rng, 20, 45),
    drops: [],
    fireflies: [],
    rng,
  };
}

/** Step the sky one frame: rain fades in and out, drops fall, fireflies wake. */
export function stepWeather(game, dt) {
  const w = game.weather;
  w.rainTimer -= dt;
  if (w.rainTimer <= 0) {
    w.rainTimer = range(w.rng, 25, 60);
    w.rainTarget = w.rainTarget > 0.5 ? 0 : 1;
  }
  w.rain += (w.rainTarget - w.rain) * Math.min(1, dt * 0.4);
  // Keep the drop field full in proportion to the rain.
  const cam = game.camera;
  const want = Math.floor(w.rain * 90);
  while (w.drops.length < want) {
    w.drops.push({
      x: cam.x + w.rng() * (cam.w + 200) - 100,
      y: cam.y + w.rng() * cam.h,
      speed: range(w.rng, 520, 760),
    });
  }
  while (w.drops.length > want) w.drops.pop();
  for (const drop of w.drops) {
    drop.y += drop.speed * dt;
    drop.x -= drop.speed * 0.18 * dt;
    if (drop.y > cam.y + cam.h + 20) {
      drop.y = cam.y - 20;
      drop.x = cam.x + w.rng() * (cam.w + 200) - 100;
    }
  }
  // Fireflies only show at night, drifting near the ground.
  const night = game.dayTime >= DAY_FRACTION;
  const wantFlies = night ? 26 : 0;
  while (w.fireflies.length < wantFlies) {
    w.fireflies.push({
      x: game.player.x + range(w.rng, -420, 420),
      y: game.player.y + range(w.rng, -300, 300),
      phase: range(w.rng, 0, Math.PI * 2),
      speed: range(w.rng, 8, 26),
    });
  }
  while (w.fireflies.length > wantFlies) w.fireflies.pop();
  for (const fly of w.fireflies) {
    fly.phase += dt * 2;
    fly.x += Math.sin(fly.phase * 0.7) * fly.speed * dt;
    fly.y += Math.cos(fly.phase * 0.5) * fly.speed * dt;
  }
  // Clouds drift with the wind, wrapping around the world.
  for (const cloud of game.world.clouds) {
    cloud.x += cloud.speed * dt;
    if (cloud.x > 2700) cloud.x = -200;
  }
}

/**
 * The sky's light right now: 1 at noon, 0 at midnight, with a warm dawn
 * and a red dusk at the edges of the day.
 */
export function daylight(game) {
  const t = game.dayTime;
  if (t < DAY_FRACTION) {
    // Day: bright at midday, dimmer toward dawn and dusk.
    const dayT = t / DAY_FRACTION;
    return 0.55 + 0.45 * Math.sin(dayT * Math.PI);
  }
  const nightT = (t - DAY_FRACTION) / (1 - DAY_FRACTION);
  return 0.12 + 0.1 * Math.sin(nightT * Math.PI);
}

/** The dusk tint strength: 0 by day, rising at the day's edges. */
export function duskStrength(game) {
  const t = game.dayTime;
  const edge = Math.min(Math.abs(t - 0), Math.abs(t - DAY_FRACTION));
  if (t < DAY_FRACTION) return Math.max(0, 0.5 - edge * 6) * 0.9;
  return 0;
}
