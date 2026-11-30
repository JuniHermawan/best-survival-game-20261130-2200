// Emberfall — the simulation step: one fixed tick of the whole game.
// One job: advance the clock and every system exactly once, so the live
// loop and the screenshot staging run the same rules.

import { DAY_LENGTH, WIN } from './config.js';
import { stepPlayer } from './player.js';
import { stepWolves } from './creatures.js';
import { stepWeather } from './weather.js';
import { stepGather, stopGather } from './gather.js';

/**
 * Step the game one tick (dt seconds). Does nothing unless the game is
 * being played and is not paused. Particles and floaters age here too.
 */
export function stepGame(game, dt) {
  if (game.screen !== 'play' || game.paused) return;
  game.time += dt;
  game.dayTime += dt / DAY_LENGTH;
  if (game.dayTime >= 1) {
    game.dayTime -= 1;
    game.day += 1;
    game.log(`Day ${game.day} dawns. The pyre still waits.`);
  }
  stepPlayer(game, dt);
  stepGather(game, dt);
  stepWolves(game, dt);
  stepWeather(game, dt);
  // Campfires burn down slowly; a fire with no fuel gutters out.
  for (const s of game.structures) {
    if (s.kind === 'campfire') {
      s.hp -= dt * 0.08;
      if (s.hp <= 0) {
        game.structures = game.structures.filter((x) => x !== s);
        game.log('Your campfire burned out.');
      }
    }
  }
  // The pyre's rescue clock.
  if (game.pyreLitAt !== null && game.time - game.pyreLitAt > WIN.rescueDelay) {
    game.endGame(true, 'The rescue ship saw your smoke and came for you.');
  }
  // Death by hunger or by wolves.
  if (game.player.hp <= 0 && game.screen === 'play') {
    game.endGame(false, game.player.hunger <= 0 ? 'Hunger took you before the wolves could.' : 'Torn apart by gloom wolves.');
  }
  for (const part of game.particles) {
    part.x += part.vx * dt;
    part.y += part.vy * dt;
    part.vy += 160 * dt;
    part.life -= dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const f of game.floaters) {
    f.y -= 26 * dt;
    f.life -= dt;
  }
  game.floaters = game.floaters.filter((f) => f.life > 0);
}
