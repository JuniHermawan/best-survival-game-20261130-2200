// Emberfall — main: the game loop, the day clock, and the rules that bind
// the modules together. One job: own the game object, step it, and hand it
// to the renderer sixty times a second.

import { RECIPES, VIEW_W, VIEW_H, WORLD_W, WORLD_H } from './config.js';
import { createWorld } from './world.js';
import { createPlayer, eatFood } from './player.js';
import { createWolves } from './creatures.js';
import { createWeather } from './weather.js';
import { createInput } from './input.js';
import { startGather, stopGather, clickAction } from './gather.js';
import { craft } from './craft.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { stepGame } from './loop.js';

const STEP = 1 / 60;

/** Read the seed from the URL (?seed=7) or fall back to a fixed one. */
function seedFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed'));
  return Number.isFinite(seed) && seed > 0 ? Math.floor(seed) : 20261130;
}

/** Build the whole game object: world, player, wolves, weather, HUD state. */
export function createGame(canvas) {
  const seed = seedFromUrl();
  const game = {
    canvas,
    ctx: canvas.getContext('2d'),
    seed,
    world: createWorld(seed),
    player: createPlayer(),
    wolves: createWolves(),
    weather: createWeather(seed),
    input: createInput(canvas),
    structures: [],
    inventory: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, torch: 0 },
    particles: [],
    floaters: [],
    logLines: [],
    stats: { gathered: 0, built: 0, wolvesBeaten: 0 },
    camera: { x: 0, y: 0, w: VIEW_W, h: VIEW_H },
    screen: 'title', // title | play | over | win
    paused: false,
    time: 0,
    day: 1,
    dayTime: 0.08, // start just after dawn
    pyreLitAt: null,
    endReason: '',
    muted: false,
    audio: null,
  };
  game.input.onKey = (code) => onKey(game, code);
  game.input.onClick = () => onClick(game);
  game.log = (text) => {
    game.logLines.push({ text, at: game.time });
    if (game.logLines.length > 6) game.logLines.shift();
  };
  game.addParticles = (x, y, count, color, speed) => {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      game.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: 0.5 + Math.random() * 0.4,
        maxLife: 0.9,
        color,
      });
    }
  };
  game.addFloater = (x, y, text, color) => {
    game.floaters.push({ x, y, text, color, life: 1.4, maxLife: 1.4 });
  };
  game.endGame = (won, reason) => {
    if (game.screen !== 'play') return;
    game.screen = won ? 'win' : 'over';
    game.endReason = reason;
    stopGather(game);
  };
  game.playBlip = (freq) => {
    if (game.muted) return;
    try {
      game.audio = game.audio ?? new (window.AudioContext || window.webkitAudioContext)();
      const ctx = game.audio;
      if (ctx.state === 'suspended') void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.15);
    } catch {
      // No audio device, no problem: the game plays silent.
    }
  };
  return game;
}

/** Resize the canvas to the window and keep the camera honest. */
function resize(game) {
  const w = Math.max(640, window.innerWidth);
  const h = Math.max(480, window.innerHeight);
  game.canvas.width = w;
  game.canvas.height = h;
  game.camera.w = w;
  game.camera.h = h;
}

/** Keep the camera centred on the player, clamped to the world. */
function updateCamera(game) {
  const cam = game.camera;
  const p = game.player;
  const tx = Math.max(0, Math.min(WORLD_W - cam.w, p.x - cam.w / 2));
  const ty = Math.max(0, Math.min(WORLD_H - cam.h, p.y - cam.h / 2));
  cam.x += (tx - cam.x) * 0.12;
  cam.y += (ty - cam.y) * 0.12;
}

/** Single-press keys: craft, eat, gather, pause, restart. */
function onKey(game, code) {
  if (game.screen === 'title') {
    if (code === 'Enter' || code === 'Space') startPlay(game);
    return;
  }
  if (game.screen === 'over' || game.screen === 'win') {
    if (code === 'KeyR') location.reload();
    return;
  }
  if (code === 'KeyP') {
    game.paused = !game.paused;
    return;
  }
  if (game.paused) return;
  if (code === 'Space') {
    const msg = eatFood(game);
    if (msg) game.log(msg);
    else game.log('Nothing to eat — pick berries from a bush first.');
    return;
  }
  if (code === 'KeyE') {
    if (!startGather(game)) game.log('Nothing to gather nearby — walk up to a tree, rock, bush or grass tuft.');
    return;
  }
  const recipe = RECIPES.find((r) => r.key === code.replace('Digit', ''));
  if (recipe) {
    const built = craft(game, recipe.id);
    if (built) game.stats.built += 1;
  }
}

function onClick(game) {
  if (game.screen === 'title') {
    startPlay(game);
    return;
  }
  if (game.screen === 'over' || game.screen === 'win') return;
  if (game.paused) return;
  const cam = game.camera;
  const wx = game.input.mouse.x + cam.x;
  const wy = game.input.mouse.y + cam.y;
  clickAction(game, wx, wy);
}

function startPlay(game) {
  game.screen = 'play';
  game.log('Day 1. Gather wood, stone, berries and fiber before dark.');
  game.log('Wolves hunt at night — campfire light holds them back.');
}

/** Boot the game: resize, stage a screenshot scene if asked, then loop. */
function main() {
  const canvas = document.getElementById('game');
  const game = createGame(canvas);
  window.__emberfall = game; // playtest hook: lets a script drive the game
  resize(game);
  window.addEventListener('resize', () => resize(game));
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot) {
    const staged = stageShot(shot, game);
    game.screen = staged.screen;
    // Snap the camera onto the player so the staged frame is framed at once.
    const cam = game.camera;
    cam.x = Math.max(0, Math.min(WORLD_W - cam.w, game.player.x - cam.w / 2));
    cam.y = Math.max(0, Math.min(WORLD_H - cam.h, game.player.y - cam.h / 2));
  }
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!shot) {
      acc += dt;
      while (acc >= STEP) {
        stepGame(game, STEP);
        acc -= STEP;
      }
      updateCamera(game);
    }
    render(game);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main();
