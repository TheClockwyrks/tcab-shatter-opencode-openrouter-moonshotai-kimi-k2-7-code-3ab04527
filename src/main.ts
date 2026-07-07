import { Game } from './game.js';
import { Renderer } from './render.js';
import { AudioSynth } from './audio.js';

const CANVAS_WIDTH = 1280;
const CANVAS_HEIGHT = 720;

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;

const audio = new AudioSynth();
const game = new Game(audio);
const renderer = new Renderer(ctx, CANVAS_WIDTH, CANVAS_HEIGHT);

(window as any).__shatter = game;

const keys = new Set<string>();
const pressedThisFrame = new Set<string>();
let lastTime = 0;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(window.innerWidth / CANVAS_WIDTH, window.innerHeight / CANVAS_HEIGHT);
  canvas.style.width = `${CANVAS_WIDTH * scale}px`;
  canvas.style.height = `${CANVAS_HEIGHT * scale}px`;
  canvas.width = Math.floor(CANVAS_WIDTH * scale * dpr);
  canvas.height = Math.floor(CANVAS_HEIGHT * scale * dpr);
  renderer.setScale(scale * dpr);
}

window.addEventListener('resize', resize);
resize();

function normalizeKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower === 'arrowleft') return 'left';
  if (lower === 'arrowright') return 'right';
  if (lower === 'arrowup') return 'up';
  if (lower === 'arrowdown') return 'down';
  if (lower === ' ') return 'space';
  if (lower === 'enter') return 'enter';
  if (lower === 'escape') return 'escape';
  if (lower === 'p') return 'pause';
  if (lower === 'm') return 'mute';
  return lower;
}

window.addEventListener('keydown', (e) => {
  audio.resume();
  const k = normalizeKey(e.key);
  if (!keys.has(k)) pressedThisFrame.add(k);
  keys.add(k);

  if (['space', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
    e.preventDefault();
  }
});

window.addEventListener('keyup', (e) => {
  const k = normalizeKey(e.key);
  keys.delete(k);
  // Keep pressedThisFrame until consumed by game update; do not remove here.
});

function frame(now: number) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  game.update(dt, { keys, pressed: pressedThisFrame });
  renderer.render(game);

  pressedThisFrame.clear();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
