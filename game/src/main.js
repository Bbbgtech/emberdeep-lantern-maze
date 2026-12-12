// Emberdeep: the lantern maze. Entry point, input, and the game loop.
import { Sound } from './audio.js';
import { Renderer, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';
import { World } from './world.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || Math.floor(Math.random() * 1e9);
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = new Renderer(canvas);
const sound = new Sound();

let difficulty = 1;
try {
  difficulty = Math.min(2, Math.max(0, Number(localStorage.getItem('emberdeep-difficulty')) || 1));
} catch { /* storage unavailable */ }

let world = new World(seed, difficulty);
let screen = SCREEN_TITLE;
const ui = { difficulty, score: 0, best: null, buttons: [], touch: false, muted: false, snapCamera: true };
try {
  ui.best = JSON.parse(localStorage.getItem('emberdeep-best') || 'null');
} catch { /* storage unavailable */ }

const shot = params.get('shot');
if (shot) {
  world = new World(seed, 1);
  ui.difficulty = 1;
  screen = stageShot(shot, world, ui);
  world.events.length = 0;
}

function announce(text) {
  status.textContent = text;
}

function startRun() {
  world = new World(seed === 1 ? Math.floor(Math.random() * 1e9) : seed, ui.difficulty);
  ui.score = 0;
  screen = SCREEN_PLAY;
  ui.snapCamera = true;
  announce(`Level 1. Find the glowing gate.`);
}

function nextLevel() {
  world.loadLevel(world.level + 1);
  screen = SCREEN_PLAY;
  ui.snapCamera = true;
  announce(`Level ${world.level}. The maze grows.`);
}

function saveBest() {
  const record = { level: world.level, score: ui.score };
  if (!ui.best || record.score > ui.best.score) {
    ui.best = record;
    try {
      localStorage.setItem('emberdeep-best', JSON.stringify(record));
    } catch { /* storage unavailable */ }
  }
}

const KEY_DIRS = {
  ArrowUp: 0, KeyW: 0,
  ArrowRight: 1, KeyD: 1,
  ArrowDown: 2, KeyS: 2,
  ArrowLeft: 3, KeyA: 3,
};
const held = new Set();

window.addEventListener('keydown', (event) => {
  sound.ensure();
  if (event.code in KEY_DIRS) {
    event.preventDefault();
    held.add(KEY_DIRS[event.code]);
    if (screen === SCREEN_PLAY) tryStep(KEY_DIRS[event.code]);
    return;
  }
  if (event.code === 'Enter' || event.code === 'Space') {
    event.preventDefault();
    if (screen === SCREEN_TITLE) startRun();
    else if (screen === SCREEN_WIN) nextLevel();
  } else if (event.code === 'KeyP' || event.code === 'Escape') {
    if (screen === SCREEN_PLAY) screen = SCREEN_PAUSE;
    else if (screen === SCREEN_PAUSE) screen = SCREEN_PLAY;
  } else if (event.code === 'KeyR' && (screen === SCREEN_PLAY || screen === SCREEN_PAUSE)) {
    world.loadLevel(world.level);
    screen = SCREEN_PLAY;
    ui.snapCamera = true;
  } else if (event.code === 'KeyM') {
    ui.muted = sound.toggleMute();
  } else if (screen === SCREEN_TITLE && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    setDifficulty(Number(event.code.slice(-1)) - 1);
  }
});
window.addEventListener('keyup', (event) => {
  if (event.code in KEY_DIRS) held.delete(KEY_DIRS[event.code]);
});

function setDifficulty(index) {
  ui.difficulty = index;
  world = new World(seed, index);
  ui.snapCamera = true;
  try {
    localStorage.setItem('emberdeep-difficulty', String(index));
  } catch { /* storage unavailable */ }
}

function tryStep(dirIndex) {
  if (!world.step(dirIndex)) sound.bump();
}

function pointerCell(event) {
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  const y = event.clientY - rect.top;
  return {
    x: Math.floor((x + renderer.camX) / renderer.tile),
    y: Math.floor((y + renderer.camY) / renderer.tile),
    px: x,
    py: y,
  };
}

let touchStart = null;
canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  if (event.pointerType === 'touch') ui.touch = true;
  const { px, py } = pointerCell(event);
  for (const button of ui.buttons) {
    if (px >= button.x && px <= button.x + button.w && py >= button.y && py <= button.y + button.h) {
      if (button.id.startsWith('diff')) {
        setDifficulty(Number(button.id.slice(4)));
        return;
      }
      const dirs = { up: 0, right: 1, down: 2, left: 3 };
      if (button.id in dirs && screen === SCREEN_PLAY) tryStep(dirs[button.id]);
      return;
    }
  }
  if (screen === SCREEN_TITLE) {
    startRun();
    return;
  }
  if (screen === SCREEN_WIN) {
    nextLevel();
    return;
  }
  if (screen === SCREEN_PAUSE) {
    screen = SCREEN_PLAY;
    return;
  }
  touchStart = { x: event.clientX, y: event.clientY, time: performance.now() };
});
canvas.addEventListener('pointerup', (event) => {
  if (!touchStart || screen !== SCREEN_PLAY) return;
  const dx = event.clientX - touchStart.x;
  const dy = event.clientY - touchStart.y;
  touchStart = null;
  if (Math.hypot(dx, dy) > 36) {
    const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    tryStep(dir);
    return;
  }
  const cell = pointerCell(event);
  if (world.maze.at(cell.x, cell.y) && world.explored.has(`${cell.x},${cell.y}`)) {
    world.walkTo(cell.x, cell.y);
  }
});

window.addEventListener('resize', () => renderer.resize());

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  if (screen === SCREEN_PLAY) {
    // Held keys keep the lantern-bearer walking.
    if (held.size > 0 && world.player.queue.length === 0 && !world.player.moving) {
      tryStep([...held][held.size - 1]);
    }
    world.update(dt);
    for (const event of world.events.splice(0)) {
      if (event === 'step') sound.step();
      if (event === 'shard') {
        sound.shard();
        renderer.burst(world.player.x, world.player.y, '#ffb347');
        announce(`Ember shard gathered, ${world.shardsGot} of ${world.shardsTotal}.`);
      }
      if (event === 'win') {
        sound.win();
        renderer.burst(world.gate.x, world.gate.y, '#ffe9b0');
        ui.score += world.levelScore();
        saveBest();
        screen = SCREEN_WIN;
        announce(`Level ${world.level} cleared in ${world.moves} moves.`);
      }
    }
  }
  ui.buttons = [];
  renderer.draw(world, screen, nowMs / 1000, ui);
  ui.snapCamera = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
