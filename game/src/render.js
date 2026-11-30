// Emberfall — rendering: the world, the night, and the HUD.
// One job: draw everything the player sees — ground, pond, trees, the
// wanderer, the wolves, firelight and darkness — and a HUD drawn in the
// same hand-painted style as the world.

import { COLORS, DAY_FRACTION, PLAYER, RECIPES, STRUCTURES, WOLF, VIEW_W, VIEW_H, WORLD_W, WORLD_H } from './config.js';
import { daylight, duskStrength } from './weather.js';
import { isNight, lightSources } from './creatures.js';
import { canAfford } from './craft.js';
import { nodeRadius } from './world.js';

let lightCanvas = null;

/** Round a rectangle path. */
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** A soft shadow ellipse under a thing standing on the ground. */
function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx, game) {
  const cam = game.camera;
  ctx.fillStyle = COLORS.grass;
  ctx.fillRect(cam.x - 20, cam.y - 20, cam.w + 40, cam.h + 40);
  // Mown patches of lighter and darker grass, seeded by position.
  for (let gx = Math.floor((cam.x - 120) / 160); gx <= (cam.x + cam.w + 120) / 160; gx += 1) {
    for (let gy = Math.floor((cam.y - 120) / 160); gy <= (cam.y + cam.h + 120) / 160; gy += 1) {
      const hash = Math.sin(gx * 127.1 + gy * 311.7) * 43758.5453;
      const frac = hash - Math.floor(hash);
      if (frac < 0.5) continue;
      ctx.fillStyle = frac < 0.75 ? COLORS.grassLight : COLORS.grassDark;
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.ellipse(gx * 160 + 80, gy * 160 + 80, 95, 62, frac * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // A worn dirt path across the clearing.
  ctx.strokeStyle = COLORS.dirt;
  ctx.lineWidth = 46;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.moveTo(-40, WORLD_H * 0.62);
  ctx.bezierCurveTo(600, WORLD_H * 0.55, 1200, WORLD_H * 0.72, 1700, WORLD_H * 0.6);
  ctx.bezierCurveTo(2100, WORLD_H * 0.5, 2400, WORLD_H * 0.62, WORLD_W + 40, WORLD_H * 0.55);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawPond(ctx, game, time) {
  const pond = game.world.pond;
  ctx.fillStyle = COLORS.waterDark;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx + 10, pond.ry + 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.water;
  ctx.beginPath();
  ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // Shimmer lines that drift with time.
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i += 1) {
    const yy = pond.y - pond.ry * 0.5 + i * pond.ry * 0.33;
    const wobble = Math.sin(time * 1.4 + i * 2.1) * 14;
    ctx.beginPath();
    ctx.moveTo(pond.x - pond.rx * 0.55 + wobble, yy);
    ctx.lineTo(pond.x + pond.rx * 0.5 + wobble, yy);
    ctx.stroke();
  }
}

function drawTufts(ctx, game, time) {
  const cam = game.camera;
  ctx.strokeStyle = '#3c6b2c';
  ctx.lineWidth = 2;
  for (const tuft of game.world.tufts) {
    if (tuft.x < cam.x - 20 || tuft.x > cam.x + cam.w + 20 || tuft.y < cam.y - 20 || tuft.y > cam.y + cam.h + 20) continue;
    const sway = Math.sin(time * 1.2 + tuft.a) * 2;
    ctx.beginPath();
    for (let b = -1; b <= 1; b += 1) {
      ctx.moveTo(tuft.x + b * 4, tuft.y);
      ctx.lineTo(tuft.x + b * 5 + sway, tuft.y - 11 * tuft.s);
    }
    ctx.stroke();
  }
  for (const flower of game.world.flowers) {
    if (flower.x < cam.x - 20 || flower.x > cam.x + cam.w + 20 || flower.y < cam.y - 20 || flower.y > cam.y + cam.h + 20) continue;
    ctx.fillStyle = ['#e8e36a', '#e87ab0', '#ffffff'][flower.hue];
    ctx.beginPath();
    ctx.arc(flower.x, flower.y - 6, 3.5 * flower.s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNode(ctx, game, node, time) {
  const bob = Math.sin(time * 2 + node.sway) * 1.5;
  if (node.kind === 'tree') {
    const s = node.scale;
    shadow(ctx, node.x, node.y + 8, 22 * s, 7 * s);
    ctx.fillStyle = '#6b4a26';
    ctx.fillRect(node.x - 5 * s, node.y - 18 * s, 10 * s, 20 * s);
    // Three layered triangles: light crown, mid, dark base.
    ctx.fillStyle = COLORS.pineLight;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y - 78 * s);
    ctx.lineTo(node.x - 26 * s, node.y - 34 * s);
    ctx.lineTo(node.x + 26 * s, node.y - 34 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.pine;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y - 58 * s);
    ctx.lineTo(node.x - 33 * s, node.y - 12 * s);
    ctx.lineTo(node.x + 33 * s, node.y - 12 * s);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.pineDark;
    ctx.beginPath();
    ctx.moveTo(node.x, node.y - 38 * s);
    ctx.lineTo(node.x - 38 * s, node.y + 6 * s);
    ctx.lineTo(node.x + 38 * s, node.y + 6 * s);
    ctx.closePath();
    ctx.fill();
    // Chop marks show how much of the tree is left.
    if (node.hits < node.maxHits) {
      ctx.fillStyle = '#e8d8a8';
      ctx.fillRect(node.x - 8, node.y - 14, 4 + (node.maxHits - node.hits) * 3, 8);
    }
  } else if (node.kind === 'rock') {
    const s = node.scale;
    shadow(ctx, node.x, node.y + 8, 26 * s, 8 * s);
    ctx.fillStyle = COLORS.rockDark;
    ctx.beginPath();
    ctx.ellipse(node.x, node.y, 28 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = COLORS.rock;
    ctx.beginPath();
    ctx.ellipse(node.x - 3 * s, node.y - 4 * s, 22 * s, 15 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9b9c0';
    ctx.beginPath();
    ctx.ellipse(node.x - 8 * s, node.y - 9 * s, 9 * s, 5 * s, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'bush') {
    const s = node.scale;
    shadow(ctx, node.x, node.y + 6, 20 * s, 6 * s);
    ctx.fillStyle = '#2f6b2a';
    ctx.beginPath();
    ctx.arc(node.x - 10 * s, node.y - 4 * s, 12 * s, 0, Math.PI * 2);
    ctx.arc(node.x + 10 * s, node.y - 4 * s, 12 * s, 0, Math.PI * 2);
    ctx.arc(node.x, node.y - 12 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    if (node.hits > 0) {
      ctx.fillStyle = COLORS.berry;
      for (let i = 0; i < 3 + node.hits; i += 1) {
        const a = (i / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(node.x + Math.cos(a) * 11 * s, node.y - 6 * s + Math.sin(a) * 7 * s, 3.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Dry grass: a pale tuft worth fiber.
    const s = node.scale;
    ctx.strokeStyle = '#d8c08a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let b = -2; b <= 2; b += 1) {
      ctx.moveTo(node.x + b * 4, node.y);
      ctx.lineTo(node.x + b * 6 + bob, node.y - 16 * s);
    }
    ctx.stroke();
  }
}

function drawStructure(ctx, game, s, time) {
  if (s.kind === 'wall') {
    shadow(ctx, s.x, s.y + 10, 26, 7);
    ctx.fillStyle = '#7a5a33';
    ctx.fillRect(s.x - 26, s.y - 26, 52, 30);
    ctx.fillStyle = '#8f6d40';
    for (let i = 0; i < 4; i += 1) {
      const lx = s.x - 24 + i * 13;
      ctx.fillRect(lx, s.y - 34, 9, 38);
      ctx.beginPath();
      ctx.moveTo(lx, s.y - 34);
      ctx.lineTo(lx + 4.5, s.y - 42);
      ctx.lineTo(lx + 9, s.y - 34);
      ctx.closePath();
      ctx.fill();
    }
    // Damage shows as cracks.
    if (s.hp < s.maxHp * 0.6) {
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x - 10, s.y - 26);
      ctx.lineTo(s.x - 2, s.y - 12);
      ctx.lineTo(s.x - 12, s.y - 2);
      ctx.stroke();
    }
  } else if (s.kind === 'campfire') {
    shadow(ctx, s.x, s.y + 8, 26, 7);
    ctx.fillStyle = COLORS.rockDark;
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(s.x + Math.cos(a) * 22, s.y + Math.sin(a) * 10, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    const flick = Math.sin(time * 9 + s.x) * 3 + Math.sin(time * 13) * 2;
    ctx.fillStyle = COLORS.fire;
    ctx.beginPath();
    ctx.moveTo(s.x - 12, s.y + 4);
    ctx.quadraticCurveTo(s.x - 8, s.y - 26 + flick, s.x, s.y - 30 + flick);
    ctx.quadraticCurveTo(s.x + 8, s.y - 26 + flick, s.x + 12, s.y + 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.fireCore;
    ctx.beginPath();
    ctx.moveTo(s.x - 6, s.y + 4);
    ctx.quadraticCurveTo(s.x - 4, s.y - 14 + flick, s.x, s.y - 16 + flick);
    ctx.quadraticCurveTo(s.x + 4, s.y - 14 + flick, s.x + 6, s.y + 4);
    ctx.closePath();
    ctx.fill();
  } else if (s.kind === 'pyre') {
    shadow(ctx, s.x, s.y + 10, 34, 8);
    ctx.fillStyle = '#5d4120';
    ctx.save();
    ctx.translate(s.x, s.y);
    for (let i = 0; i < 5; i += 1) {
      ctx.rotate(Math.PI / 5);
      ctx.fillRect(-4, -30, 8, 34);
    }
    ctx.restore();
    const flick = Math.sin(time * 8) * 4;
    ctx.fillStyle = COLORS.fire;
    ctx.beginPath();
    ctx.moveTo(s.x - 16, s.y - 6);
    ctx.quadraticCurveTo(s.x - 10, s.y - 44 + flick, s.x, s.y - 50 + flick);
    ctx.quadraticCurveTo(s.x + 10, s.y - 44 + flick, s.x + 16, s.y - 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.fireCore;
    ctx.beginPath();
    ctx.moveTo(s.x - 8, s.y - 6);
    ctx.quadraticCurveTo(s.x - 5, s.y - 30 + flick, s.x, s.y - 34 + flick);
    ctx.quadraticCurveTo(s.x + 5, s.y - 30 + flick, s.x + 8, s.y - 6);
    ctx.closePath();
    ctx.fill();
    // Smoke rising from the pyre — the signal itself.
    ctx.fillStyle = 'rgba(220, 220, 220, 0.5)';
    for (let i = 0; i < 4; i += 1) {
      const rise = ((time * 22 + i * 26) % 110);
      ctx.globalAlpha = 0.5 * (1 - rise / 110);
      ctx.beginPath();
      ctx.arc(s.x + Math.sin(time + i * 1.7) * 10, s.y - 60 - rise, 7 + rise * 0.12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

function drawPlayer(ctx, game, time) {
  const p = game.player;
  const bob = p.moving ? Math.sin(p.walkPhase) * 2 : 0;
  shadow(ctx, p.x, p.y + 12, 15, 5);
  // Cloak.
  ctx.fillStyle = COLORS.playerCloak;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y - 22 + bob);
  ctx.quadraticCurveTo(p.x - 15, p.y - 6, p.x - 13, p.y + 12);
  ctx.lineTo(p.x + 13, p.y + 12);
  ctx.quadraticCurveTo(p.x + 15, p.y - 6, p.x, p.y - 22 + bob);
  ctx.closePath();
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = COLORS.playerHood;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 20 + bob, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89a';
  ctx.beginPath();
  ctx.arc(p.x + p.facing * 3, p.y - 19 + bob, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#20201e';
  ctx.beginPath();
  ctx.arc(p.x + p.facing * 4 - 2, p.y - 20 + bob, 1.3, 0, Math.PI * 2);
  ctx.arc(p.x + p.facing * 4 + 2.5, p.y - 20 + bob, 1.3, 0, Math.PI * 2);
  ctx.fill();
  // Hatchet in hand, swinging when the player swings.
  const swing = p.swingAge < 0.3 ? Math.sin((p.swingAge / 0.3) * Math.PI) * -1.2 * p.facing : 0;
  ctx.save();
  ctx.translate(p.x + p.facing * 12, p.y - 2 + bob);
  ctx.rotate(p.facing * 0.5 + swing);
  ctx.fillStyle = '#6b4a26';
  ctx.fillRect(-2, -4, 4, 16);
  ctx.fillStyle = '#b9b9c0';
  ctx.fillRect(-8, -8, 16, 7);
  ctx.restore();
  // Hurt flash.
  if (p.hurtTimer < 0.25) {
    ctx.fillStyle = `rgba(255, 60, 40, ${0.5 * (1 - p.hurtTimer / 0.25)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 6, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  // Gathering progress ring over the node being worked.
  if (p.gatherTarget) {
    const n = p.gatherTarget;
    ctx.strokeStyle = 'rgba(255, 233, 168, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(n.x, n.y - 34, 16, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
    ctx.stroke();
  }
}

function drawWolf(ctx, game, wolf, time) {
  const bob = Math.sin(time * 8 + wolf.phase) * 1.5;
  shadow(ctx, wolf.x, wolf.y + 10, 15, 5);
  const flash = wolf.flash > 0;
  ctx.fillStyle = flash ? '#8a2a2a' : COLORS.wolf;
  // Body, low and long, built for the hunt.
  ctx.beginPath();
  ctx.ellipse(wolf.x, wolf.y + bob * 0.3, 20, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  const dir = game.player.x >= wolf.x ? 1 : -1;
  // Head with ears.
  ctx.beginPath();
  ctx.arc(wolf.x + dir * 18, wolf.y - 6 + bob * 0.3, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(wolf.x + dir * 14, wolf.y - 12 + bob * 0.3);
  ctx.lineTo(wolf.x + dir * 11, wolf.y - 20 + bob * 0.3);
  ctx.lineTo(wolf.x + dir * 18, wolf.y - 13 + bob * 0.3);
  ctx.closePath();
  ctx.fill();
  // Tail.
  ctx.beginPath();
  ctx.moveTo(wolf.x - dir * 18, wolf.y + bob * 0.3);
  ctx.quadraticCurveTo(wolf.x - dir * 30, wolf.y - 8 + bob, wolf.x - dir * 28, wolf.y + 4);
  ctx.closePath();
  ctx.fill();
  // Glowing eyes — the first thing you see in the dark.
  ctx.fillStyle = WOLF ? COLORS.wolfEye : '#ff5a3c';
  ctx.beginPath();
  ctx.arc(wolf.x + dir * 21, wolf.y - 8 + bob * 0.3, 2.2, 0, Math.PI * 2);
  ctx.arc(wolf.x + dir * 15, wolf.y - 8 + bob * 0.3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  // Health pips when hurt.
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(wolf.x - 16, wolf.y - 30, 32, 5);
    ctx.fillStyle = '#ff5a3c';
    ctx.fillRect(wolf.x - 15, wolf.y - 29, 30 * (wolf.hp / wolf.maxHp), 3);
  }
}

function drawParticles(ctx, game) {
  for (const part of game.particles) {
    ctx.globalAlpha = Math.max(0, part.life / part.maxLife);
    ctx.fillStyle = part.color;
    ctx.fillRect(part.x - 2, part.y - 2, 4, 4);
  }
  ctx.globalAlpha = 1;
  // Floating text: +2 wood, -9, and so on.
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.max(0, f.life / f.maxLife);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
}

function drawNight(ctx, game) {
  const w = game.camera.w;
  const h = game.camera.h;
  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
  }
  if (lightCanvas.width !== w || lightCanvas.height !== h) {
    lightCanvas.width = w;
    lightCanvas.height = h;
  }
  const lctx = lightCanvas.getContext('2d');
  const day = daylight(game);
  // Darkness grows as daylight fades; at noon there is none at all.
  const darkness = Math.max(0, 0.88 - day * 1.05);
  if (darkness <= 0.01) return;
  lctx.clearRect(0, 0, w, h);
  lctx.fillStyle = `rgba(8, 12, 34, ${darkness})`;
  lctx.fillRect(0, 0, w, h);
  // Punch a hole of light for every light source, in screen space.
  lctx.globalCompositeOperation = 'destination-out';
  const cam = game.camera;
  for (const light of lightSources(game)) {
    const sx = light.x - cam.x;
    const sy = light.y - cam.y;
    const r = light.radius;
    const grad = lctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    grad.addColorStop(0, 'rgba(0,0,0,0.95)');
    grad.addColorStop(0.7, 'rgba(0,0,0,0.55)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lctx.fillStyle = grad;
    lctx.beginPath();
    lctx.arc(sx, sy, r, 0, Math.PI * 2);
    lctx.fill();
  }
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(lightCanvas, 0, 0);
  // Warm firelight tint over the lit ground.
  const flicker = 0.05 + Math.sin(game.time * 7) * 0.015;
  ctx.fillStyle = `rgba(255, 150, 50, ${flicker * darkness})`;
  ctx.fillRect(0, 0, w, h);
}

function drawWeatherFx(ctx, game) {
  const cam = game.camera;
  // Drifting clouds soften the sun.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.20)';
  for (const cloud of game.world.clouds) {
    const sx = cloud.x - cam.x;
    const sy = cloud.y - cam.y;
    if (sx < -260 || sx > cam.w + 260 || sy < -120 || sy > cam.h + 120) continue;
    ctx.beginPath();
    ctx.ellipse(sx, sy, 120 * cloud.scale, 34 * cloud.scale, 0, 0, Math.PI * 2);
    ctx.ellipse(sx + 60 * cloud.scale, sy + 12 * cloud.scale, 80 * cloud.scale, 26 * cloud.scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Rain streaks.
  if (game.weather.rain > 0.05) {
    ctx.strokeStyle = `rgba(180, 200, 255, ${0.45 * game.weather.rain})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of game.weather.drops) {
      ctx.moveTo(drop.x - cam.x, drop.y - cam.y);
      ctx.lineTo(drop.x - cam.x + 6, drop.y - cam.y + 16);
    }
    ctx.stroke();
  }
  // Fireflies after dark.
  if (isNight(game)) {
    for (const fly of game.weather.fireflies) {
      const glow = 0.4 + 0.6 * Math.abs(Math.sin(fly.phase));
      ctx.fillStyle = `rgba(190, 255, 120, ${glow})`;
      ctx.beginPath();
      ctx.arc(fly.x - cam.x, fly.y - cam.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/**
 * After the night darkness is drawn, the wolves' eyes shine through it:
 * glowing red dots are the first thing you see in the dark, and the only
 * fair warning of a wolf outside the light.
 */
function drawNightEyes(ctx, game) {
  if (!isNight(game)) return;
  const cam = game.camera;
  for (const wolf of game.wolves.list) {
    const dir = game.player.x >= wolf.x ? 1 : -1;
    const bob = Math.sin(game.time * 8 + wolf.phase) * 1.5;
    const ex = wolf.x + dir * 18 - cam.x;
    const ey = wolf.y - 7 + bob * 0.3 - cam.y;
    ctx.save();
    ctx.shadowColor = '#ff5a3c';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ff7a5e';
    ctx.beginPath();
    ctx.arc(ex + dir * 3, ey, 3, 0, Math.PI * 2);
    ctx.arc(ex - dir * 3, ey, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawOffscreenWarnings(ctx, game) {
  // Red edge arrows point at wolves the camera cannot see yet.
  const cam = game.camera;
  const w = cam.w;
  const h = cam.h;
  ctx.fillStyle = '#ff5a3c';
  ctx.strokeStyle = '#ff5a3c';
  ctx.lineWidth = 3;
  for (const wolf of game.wolves.list) {
    const sx = wolf.x - cam.x;
    const sy = wolf.y - cam.y;
    if (sx > -20 && sx < w + 20 && sy > -20 && sy < h + 20) continue;
    const cx = Math.max(30, Math.min(w - 30, sx));
    const cy = Math.max(30, Math.min(h - 30, sy));
    const ang = Math.atan2(sy - cy, sx - cx);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// ---------------------------------------------------------------- the HUD

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.fillStyle = fill;
  roundRect(ctx, x + 2, y + 2, Math.max(0, (w - 4) * Math.min(1, Math.max(0, frac))), h - 4, 4);
  ctx.fill();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + h / 2 + 4);
  if (text) {
    ctx.textAlign = 'right';
    ctx.fillText(text, x + w - 8, y + h / 2 + 4);
  }
}

function drawHud(ctx, game) {
  const p = game.player;
  const w = game.camera.w;
  // Top-left panel: the wanderer's body.
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 12, 12, 300, 86, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.lineWidth = 1.5;
  roundRect(ctx, 12, 12, 300, 86, 10);
  ctx.stroke();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 17px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('EMBERFALL', 24, 34);
  ctx.font = '12px Georgia, serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText(`Day ${game.day} — ${isNight(game) ? 'Night' : 'Day'}`, 230, 34);
  bar(ctx, 24, 44, 276, 16, p.hp / PLAYER.maxHp, '#c23b4e', '♥ Health', `${Math.ceil(p.hp)}`);
  bar(ctx, 24, 66, 276, 16, p.hunger / PLAYER.maxHunger, '#e08a2e', '🍖 Hunger', `${Math.ceil(p.hunger)}`);

  // Day dial: a little sun/moon arc under the panel.
  const dialX = 162;
  const dialY = 116;
  ctx.fillStyle = COLORS.hudPanel;
  ctx.beginPath();
  ctx.arc(dialX, dialY, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  ctx.stroke();
  const t = game.dayTime;
  const ang = Math.PI * (1 - t);
  const orbX = dialX + Math.cos(ang) * 17;
  const orbY = dialY - Math.sin(ang) * 17;
  ctx.fillStyle = isNight(game) ? '#e8e4c8' : '#ffd76a';
  ctx.beginPath();
  ctx.arc(orbX, orbY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = COLORS.hudDim;
  ctx.font = '11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(isNight(game) ? 'night' : 'day', dialX, dialY + 40);

  // Top-right: the goal.
  const goal = game.pyreLitAt !== null
    ? 'The ship is coming — stay alive!'
    : 'Build a Signal Pyre to be rescued';
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, w - 312, 12, 300, 40, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  roundRect(ctx, w - 312, 12, 300, 40, 10);
  ctx.stroke();
  ctx.fillStyle = game.pyreLitAt !== null ? '#ffd76a' : COLORS.hudText;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ ' + goal, w - 162, 37);

  // Bottom-left: the pack.
  const items = [
    ['🪵', 'Wood', game.inventory.wood],
    ['🪨', 'Stone', game.inventory.stone],
    ['🫐', 'Berries', game.inventory.berry],
    ['🌾', 'Fiber', game.inventory.fiber],
    ['🍖', 'Meat', game.inventory.meat],
  ];
  const slot = 62;
  const invW = items.length * slot + 12;
  const invY = game.camera.h - 76;
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, 12, invY, invW, 64, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  roundRect(ctx, 12, invY, invW, 64, 10);
  ctx.stroke();
  ctx.textAlign = 'center';
  items.forEach(([icon, name, count], i) => {
    const x = 12 + 12 + i * slot + slot / 2;
    ctx.font = '22px Georgia, serif';
    ctx.fillText(icon, x, invY + 28);
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillStyle = count > 0 ? COLORS.hudText : COLORS.hudDim;
    ctx.fillText(String(count), x, invY + 50);
    ctx.font = '10px Georgia, serif';
    ctx.fillStyle = COLORS.hudDim;
    ctx.fillText(name, x, invY + 62 - 4);
  });

  // Bottom-right: the craft bench.
  const cw = 340;
  const ch = 26 + RECIPES.length * 34;
  const cx = w - cw - 12;
  const cy = game.camera.h - ch - 12;
  ctx.fillStyle = COLORS.hudPanel;
  roundRect(ctx, cx, cy, cw, ch, 10);
  ctx.fill();
  ctx.strokeStyle = COLORS.hudBorder;
  roundRect(ctx, cx, cy, cw, ch, 10);
  ctx.stroke();
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('Craft  [1–4]  ·  Eat [Space]  ·  Gather [E / click]', cx + 12, cy + 19);
  RECIPES.forEach((recipe, i) => {
    const y = cy + 28 + i * 34;
    const ok = canAfford(game.inventory, recipe);
    ctx.fillStyle = ok ? COLORS.hudText : COLORS.hudDim;
    ctx.font = '13px Georgia, serif';
    const cost = Object.entries(recipe.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
    const costWidth = ctx.measureText(cost).width;
    ctx.fillText(`[${recipe.key}] ${recipe.name}`, cx + 12, y + 12);
    ctx.textAlign = 'right';
    ctx.fillText(cost, cx + cw - 12, y + 12);
    if (!ok) {
      ctx.fillStyle = 'rgba(255, 90, 60, 0.8)';
      ctx.font = '11px Georgia, serif';
      ctx.fillText('— not enough', cx + cw - 12 - costWidth - 8, y + 12);
    }
    ctx.textAlign = 'left';
  });

  // The log: the last few lines, fading.
  ctx.font = '13px Georgia, serif';
  ctx.textAlign = 'left';
  let ly = invY - 14;
  for (let i = game.logLines.length - 1; i >= 0; i -= 1) {
    const line = game.logLines[i];
    const age = game.time - line.at;
    if (age > 7) continue;
    ctx.globalAlpha = Math.max(0, 1 - (age - 4) / 3);
    ctx.fillStyle = '#fff3cf';
    ctx.fillText(line.text, 16, ly);
    ly -= 19;
  }
  ctx.globalAlpha = 1;

  // Pause veil.
  if (game.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, w, game.camera.h);
    ctx.fillStyle = COLORS.hudText;
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', w / 2, game.camera.h / 2 - 10);
    ctx.font = '15px Georgia, serif';
    ctx.fillText('Press P to carry on', w / 2, game.camera.h / 2 + 20);
  }
}

function drawTitle(ctx, game) {
  const w = game.camera.w;
  const h = game.camera.h;
  ctx.fillStyle = 'rgba(10, 14, 10, 0.72)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 64px Georgia, serif';
  ctx.fillText('EMBERFALL', w / 2, h / 2 - 90);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = 'italic 20px Georgia, serif';
  ctx.fillText('A tiny survival tale: gather by day, fear the dark, light the pyre.', w / 2, h / 2 - 52);
  ctx.font = '16px Georgia, serif';
  const lines = [
    'WASD / arrows — walk    ·    Click a tree, rock or bush — gather it',
    'E — gather near you    ·    Space — eat berries or meat    ·    1–4 — craft',
    'Wolves hunt at night. Campfire light holds them back.',
    'Build the Signal Pyre (10 wood, 6 stone, 4 fiber) to be rescued.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 + 6 + i * 28));
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Click anywhere to begin', w / 2, h / 2 + 150);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = COLORS.hudDim;
  ctx.fillText('Survive the night. Mind your hunger. Light the way home.', w / 2, h / 2 + 182);
}

function drawEnd(ctx, game, won, reason) {
  const w = game.camera.w;
  const h = game.camera.h;
  ctx.fillStyle = won ? 'rgba(20, 40, 24, 0.78)' : 'rgba(24, 8, 8, 0.78)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#ffd76a' : '#ff6a5e';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText(won ? 'RESCUED!' : 'THE GLOOM TAKES YOU', w / 2, h / 2 - 70);
  ctx.fillStyle = COLORS.hudText;
  ctx.font = '19px Georgia, serif';
  ctx.fillText(reason, w / 2, h / 2 - 28);
  ctx.font = '16px Georgia, serif';
  ctx.fillText(`You survived ${game.day} day${game.day === 1 ? '' : 's'} · gathered ${game.stats.gathered} things · built ${game.stats.built} structures · drove off ${game.stats.wolvesBeaten} wolves`, w / 2, h / 2 + 10);
  ctx.fillStyle = '#ffd76a';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('Press R to wander again', w / 2, h / 2 + 58);
}

/** Draw one frame of the game onto the canvas. */
export function render(game) {
  const canvas = game.canvas;
  const ctx = game.ctx;
  const w = game.camera.w;
  const h = game.camera.h;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(-game.camera.x, -game.camera.y);
  drawGround(ctx, game);
  drawPond(ctx, game, game.time);
  drawTufts(ctx, game, game.time);
  // Painter's order: everything that stands, sorted by its feet.
  const drawables = [];
  for (const node of game.world.nodes) drawables.push({ y: node.y, draw: () => drawNode(ctx, game, node, game.time) });
  for (const s of game.structures) drawables.push({ y: s.y + 10, draw: () => drawStructure(ctx, game, s, game.time) });
  for (const wolf of game.wolves.list) drawables.push({ y: wolf.y + 10, draw: () => drawWolf(ctx, game, wolf, game.time) });
  drawables.push({ y: game.player.y + 12, draw: () => drawPlayer(ctx, game, game.time) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  drawParticles(ctx, game);
  ctx.restore();

  // Dusk tint, then night darkness with firelight cut out.
  const dusk = duskStrength(game);
  if (dusk > 0.01) {
    ctx.fillStyle = `rgba(24, 16, 48, ${dusk})`;
    ctx.fillRect(0, 0, w, h);
  }
  drawNight(ctx, game);
  drawNightEyes(ctx, game);
  drawWeatherFx(ctx, game);
  drawOffscreenWarnings(ctx, game);

  if (game.screen === 'play') drawHud(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'over') drawEnd(ctx, game, false, game.endReason);
  if (game.screen === 'win') drawEnd(ctx, game, true, game.endReason);
}
