import { AudioSynth } from './audio.js';

export type Vec2 = { x: number; y: number };
export type RockSize = 'large' | 'medium' | 'small';
export type BulletOwner = 'player' | 'saucer';
export type GameMode = 'title' | 'howto' | 'playing' | 'paused' | 'gameover';

export interface Ship {
  pos: Vec2;
  vel: Vec2;
  angle: number; // radians, clockwise from +x
  radius: number;
  alive: boolean;
  invulnerable: number;
}

export interface Bullet {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  owner: BulletOwner;
  lifetime: number;
}

export interface Rock {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  size: RockSize;
  angle: number;
  spin: number;
  poly: Vec2[];
}

export interface Saucer {
  pos: Vec2;
  vel: Vec2;
  radius: number;
  lifetime: number;
  distance: number;
  fireTimer: number;
  weaveTimer: number;
  targetVy: number;
}

export interface MenuItem {
  label: string;
  action: () => void;
}

const WIDTH = 1280;
const HEIGHT = 720;
const STAR = { x: 640, y: 360 };
const CORE_RADIUS = 30;
const MU = 4_500_000;
const SOFTEN = 90;

const SHIP_RADIUS = 14;
const BULLET_RADIUS = 3;
const SAUCER_RADIUS = 18;

const ROCK_SPEED: Record<RockSize, [number, number]> = {
  large: [60, 110],
  medium: [90, 150],
  small: [130, 210],
};
const ROCK_SCORE: Record<RockSize, number> = {
  large: 20,
  medium: 50,
  small: 100,
};
const SAUCER_SCORE = 200;

const STEP = 1 / 120;
const DEG = Math.PI / 180;

function rand(min: number, max: number) {
  return Math.random() * (max - min) + min;
}
function randInt(min: number, max: number) {
  return Math.floor(rand(min, max + 1));
}
function wrap(v: number, max: number) {
  const w = v % max;
  return w < 0 ? w + max : w;
}
function wrapDist(a: number, b: number, max: number) {
  const d = (b - a + max) % max;
  if (d > max / 2) return d - max;
  return d;
}
function dist(a: Vec2, b: Vec2) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function mag(v: Vec2) {
  return Math.hypot(v.x, v.y);
}
function normalize(v: Vec2): Vec2 {
  const m = mag(v);
  if (m === 0) return { x: 0, y: 0 };
  return { x: v.x / m, y: v.y / m };
}
function rotateClockwise(v: Vec2, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: c * v.x + s * v.y, y: -s * v.x + c * v.y };
}
function angleToVector(angle: number): Vec2 {
  return { x: Math.cos(angle), y: Math.sin(angle) };
}
function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function rockPolygon(radius: number): Vec2[] {
  const count = randInt(7, 10);
  const verts: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = radius * rand(0.75, 1.18);
    verts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return verts;
}

function createRock(size: RockSize, pos: Vec2, vel: Vec2): Rock {
  const radius = size === 'large' ? 46 : size === 'medium' ? 26 : 14;
  return {
    pos,
    vel,
    radius,
    size,
    angle: rand(0, Math.PI * 2),
    spin: rand(-1.2, 1.2),
    poly: rockPolygon(radius),
  };
}

function waveScale(wave: number) {
  return 1 + Math.min(0.4, 0.04 * (wave - 1));
}

export class Game {
  width = WIDTH;
  height = HEIGHT;
  star = { ...STAR, radius: CORE_RADIUS };

  mode: GameMode = 'title';
  score = 0;
  lives = 3;
  wave = 1;
  nextExtraLife = 10000;

  ship: Ship = {
    pos: { x: 640, y: 560 },
    vel: { x: 0, y: 0 },
    angle: 270 * DEG,
    radius: SHIP_RADIUS,
    alive: true,
    invulnerable: 0,
  };

  bullets: Bullet[] = [];
  rocks: Rock[] = [];
  saucer: Saucer | null = null;

  saucerTimer = 18;
  fireCooldown = 0;
  respawnTimer = 0;

  waveBannerTimer = 0;
  waveBannerWave = 1;
  extraLifeTimer = 0;

  private timeAccumulator = 0;

  titleRocks: Rock[] = [];
  titleShip: Ship = {
    pos: { x: 640, y: 560 },
    vel: { x: 0, y: 0 },
    angle: 270 * DEG,
    radius: SHIP_RADIUS,
    alive: true,
    invulnerable: 0,
  };

  menuIndex = 0;
  howtoScroll = 0; // not used

  keys: Set<string> = new Set();
  pressed: Set<string> = new Set();

  audio: AudioSynth;
  lastThrust = false;
  lastSaucer = false;

  constructor(audio: AudioSynth) {
    this.audio = audio;
    this.initTitle();
  }

  initTitle() {
    this.mode = 'title';
    this.titleRocks = [];
    for (let i = 0; i < 6; i++) {
      const pos = { x: rand(0, WIDTH), y: rand(0, HEIGHT) };
      const a = rand(0, Math.PI * 2);
      const s = rand(30, 80);
      this.titleRocks.push(createRock('large', pos, { x: Math.cos(a) * s, y: Math.sin(a) * s }));
    }
    this.titleShip = {
      pos: { x: 640, y: 560 },
      vel: { x: 0, y: 0 },
      angle: 270 * DEG,
      radius: SHIP_RADIUS,
      alive: true,
      invulnerable: 0,
    };
    this.menuIndex = 0;
  }

  startGame() {
    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.nextExtraLife = 10000;
    this.bullets = [];
    this.rocks = [];
    this.saucer = null;
    this.saucerTimer = 18;
    this.fireCooldown = 0;
    this.respawnTimer = 0;
    this.extraLifeTimer = 0;

    this.spawnShip();
    this.spawnWave(1);
    this.showWaveBanner(1);
    this.timeAccumulator = 0;
    this.mode = 'playing';
  }

  spawnShip() {
    this.ship = {
      pos: { x: 640, y: 560 },
      vel: { x: 0, y: 0 },
      angle: 270 * DEG,
      radius: SHIP_RADIUS,
      alive: true,
      invulnerable: 2.5,
    };
  }

  spawnWave(wave: number) {
    this.wave = wave;
    const count = 3 + wave;
    const scale = waveScale(wave);
    const newRocks: Rock[] = [];
    for (let i = 0; i < count; i++) {
      let pos: Vec2;
      let attempts = 0;
      do {
        pos = { x: rand(0, WIDTH), y: rand(0, HEIGHT) };
        attempts++;
      } while (
        attempts < 100 &&
        (dist(pos, this.ship.pos) < 300 || dist(pos, STAR) < 200)
      );
      const a = rand(0, Math.PI * 2);
      const s = rand(...ROCK_SPEED.large) * scale;
      newRocks.push(createRock('large', pos, { x: Math.cos(a) * s, y: Math.sin(a) * s }));
    }
    this.rocks = this.rocks.concat(newRocks);
  }

  showWaveBanner(wave: number) {
    this.waveBannerWave = wave;
    this.waveBannerTimer = 1.5;
  }

  update(dt: number, input: { keys: Set<string>; pressed: Set<string> }) {
    this.keys = input.keys;
    this.pressed = input.pressed;

    if (this.pressed.has('mute')) this.audio.toggleMute();

    if (this.mode === 'title') this.updateTitle(dt);
    else if (this.mode === 'howto') this.updateHowTo();
    else if (this.mode === 'playing') this.updatePlaying(dt);
    else if (this.mode === 'paused') this.updatePaused();
    else if (this.mode === 'gameover') this.updateGameOver();
  }

  private updateTitle(dt: number) {
    // Menu nav
    const menuLen = 2;
    if (this.pressed.has('up')) this.menuIndex = (this.menuIndex - 1 + menuLen) % menuLen;
    if (this.pressed.has('down')) this.menuIndex = (this.menuIndex + 1) % menuLen;
    if (this.pressed.has('enter') || this.pressed.has('space')) {
      if (this.menuIndex === 0) this.startGame();
      else this.mode = 'howto';
    }

    // Decorative background drift
    for (const rock of this.titleRocks) {
      this.applyGravity(rock, dt);
      rock.pos.x = wrap(rock.pos.x + rock.vel.x * dt, WIDTH);
      rock.pos.y = wrap(rock.pos.y + rock.vel.y * dt, HEIGHT);
      rock.angle += rock.spin * dt;
      this.recycleIfInStar(rock, false);
    }

    this.titleShip.angle += 0.4 * dt;
    if (Math.random() < 0.01) {
      this.titleShip.vel = angleToVector(this.titleShip.angle);
    }
    this.titleShip.vel.x *= 0.98;
    this.titleShip.vel.y *= 0.98;
    this.titleShip.pos.x = wrap(this.titleShip.pos.x + this.titleShip.vel.x * dt, WIDTH);
    this.titleShip.pos.y = wrap(this.titleShip.pos.y + this.titleShip.vel.y * dt, HEIGHT);
  }

  private recycleIfInStar(rock: Rock, replace: boolean) {
    if (dist(rock.pos, STAR) < CORE_RADIUS + rock.radius) {
      // Fake destruction for title rocks: just respawn at edge
      if (replace) {
        // handled elsewhere
      }
      rock.pos = { x: rand(0, WIDTH), y: rand(0, HEIGHT) };
      const a = rand(0, Math.PI * 2);
      const s = rand(...ROCK_SPEED.large);
      rock.vel = { x: Math.cos(a) * s, y: Math.sin(a) * s };
    }
  }

  private updateHowTo() {
    if (this.pressed.has('enter') || this.pressed.has('space') || this.pressed.has('escape')) {
      this.mode = 'title';
    }
  }

  private updatePaused() {
    const menuLen = 3;
    if (this.pressed.has('up')) this.menuIndex = (this.menuIndex - 1 + menuLen) % menuLen;
    if (this.pressed.has('down')) this.menuIndex = (this.menuIndex + 1) % menuLen;
    if (this.pressed.has('escape')) this.mode = 'playing';
    if (this.pressed.has('enter') || this.pressed.has('space')) {
      if (this.menuIndex === 0) this.mode = 'playing';
      else if (this.menuIndex === 1) this.startGame();
      else this.initTitle();
    }
  }

  private updateGameOver() {
    const menuLen = 2;
    if (this.pressed.has('up')) this.menuIndex = (this.menuIndex - 1 + menuLen) % menuLen;
    if (this.pressed.has('down')) this.menuIndex = (this.menuIndex + 1) % menuLen;
    if (this.pressed.has('enter') || this.pressed.has('space')) {
      if (this.menuIndex === 0) this.startGame();
      else this.initTitle();
    }
  }

  private updatePlaying(dt: number) {
    const playingInput = { keys: this.keys, pressed: this.pressed };
    if (this.pressed.has('escape') || this.pressed.has('pause')) {
      this.mode = 'paused';
      this.menuIndex = 0;
      return;
    }

    this.timeAccumulator += dt;
    while (this.timeAccumulator >= STEP) {
      this.fixedUpdate(playingInput);
      this.timeAccumulator -= STEP;
    }
  }

  private fixedUpdate(input: { keys: Set<string>; pressed: Set<string> }) {
    const dt = STEP;

    // Wave banner & extra-life indicator
    if (this.waveBannerTimer > 0) this.waveBannerTimer -= dt;
    if (this.extraLifeTimer > 0) this.extraLifeTimer -= dt;

    // Audio thrust
    const thrusting = input.keys.has('up') || input.keys.has('w');
    if (thrusting !== this.lastThrust) {
      this.audio.thrust(thrusting);
      this.lastThrust = thrusting;
    }

    // Respawn
    if (!this.ship.alive && this.lives > 0) {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.spawnShip();
      }
    }

    // Update ship
    if (this.ship.alive) {
      const turnLeft = input.keys.has('left') || input.keys.has('a');
      const turnRight = input.keys.has('right') || input.keys.has('d');
      const thrust = input.keys.has('up') || input.keys.has('w');

      const turnSpeed = 300 * DEG; // rad/s
      if (turnLeft) this.ship.angle -= turnSpeed * dt;
      if (turnRight) this.ship.angle += turnSpeed * dt;

      if (thrust) {
        const dir = angleToVector(this.ship.angle);
        const acc = 480 * dt;
        this.ship.vel.x += dir.x * acc;
        this.ship.vel.y += dir.y * acc;
      }

      const speed = mag(this.ship.vel);
      if (speed > 680) {
        const s = 680 / speed;
        this.ship.vel.x *= s;
        this.ship.vel.y *= s;
      }

      const drag = Math.pow(0.5, dt / 3.0);
      this.ship.vel.x *= drag;
      this.ship.vel.y *= drag;

      this.ship.pos.x = wrap(this.ship.pos.x + this.ship.vel.x * dt, WIDTH);
      this.ship.pos.y = wrap(this.ship.pos.y + this.ship.vel.y * dt, HEIGHT);

      this.resolveShipCoreCollision();

      if (this.ship.invulnerable > 0) this.ship.invulnerable -= dt;

      // Fire
      this.fireCooldown -= dt;
      if (input.keys.has('space') && this.fireCooldown <= 0) {
        const playerBullets = this.bullets.filter((b) => b.owner === 'player').length;
        if (playerBullets < 4) {
          this.fireBullet();
          this.fireCooldown = 0.18;
        }
      }
    }

    // Update bullets
    const keptBullets: Bullet[] = [];
    for (const b of this.bullets) {
      this.applyGravity(b, dt);
      b.pos.x = wrap(b.pos.x + b.vel.x * dt, WIDTH);
      b.pos.y = wrap(b.pos.y + b.vel.y * dt, HEIGHT);
      b.lifetime -= dt;
      if (b.lifetime > 0 && dist(b.pos, STAR) >= CORE_RADIUS + b.radius) {
        keptBullets.push(b);
      }
    }
    this.bullets = keptBullets;

    // Update rocks
    for (const rock of this.rocks) {
      this.applyGravity(rock, dt);
      rock.pos.x = wrap(rock.pos.x + rock.vel.x * dt, WIDTH);
      rock.pos.y = wrap(rock.pos.y + rock.vel.y * dt, HEIGHT);
      rock.angle += rock.spin * dt;
    }
    // Rock-star recycling
    const recycled: Rock[] = [];
    const survivingRocks: Rock[] = [];
    for (const rock of this.rocks) {
      if (dist(rock.pos, STAR) < CORE_RADIUS + rock.radius) {
        recycled.push(rock);
      } else {
        survivingRocks.push(rock);
      }
    }
    this.rocks = survivingRocks;
    for (const rock of recycled) {
      this.rocks.push(this.spawnEdgeRock(rock.size, false));
    }

    // Update saucer
    this.updateSaucer(dt, input);

    // Collisions
    this.handleCollisions();

    // Wave clear
    if (this.rocks.length === 0 && this.mode === 'playing') {
      this.wave++;
      this.spawnWave(this.wave);
      this.showWaveBanner(this.wave);
    }
  }

  private applyGravity(body: { pos: Vec2; vel: Vec2 }, dt: number) {
    const dx = STAR.x - body.pos.x;
    const dy = STAR.y - body.pos.y;
    const d = Math.hypot(dx, dy);
    const dEff = Math.max(d, SOFTEN);
    const a = MU / (dEff * dEff);
    if (d > 0) {
      body.vel.x += (dx / d) * a * dt;
      body.vel.y += (dy / d) * a * dt;
    }
  }

  private resolveShipCoreCollision() {
    const dx = this.ship.pos.x - STAR.x;
    const dy = this.ship.pos.y - STAR.y;
    const d = Math.hypot(dx, dy);
    const hitDist = this.star.radius + this.ship.radius;
    if (d < hitDist && d > 0) {
      const nx = dx / d;
      const ny = dy / d;
      this.ship.pos.x = STAR.x + nx * hitDist;
      this.ship.pos.y = STAR.y + ny * hitDist;
      // Remove inward radial velocity
      const radial = this.ship.vel.x * nx + this.ship.vel.y * ny;
      if (radial < 0) {
        this.ship.vel.x -= radial * nx;
        this.ship.vel.y -= radial * ny;
      }
    }
  }

  private fireBullet() {
    const dir = angleToVector(this.ship.angle);
    const bv = {
      x: this.ship.vel.x + dir.x * 520,
      y: this.ship.vel.y + dir.y * 520,
    };
    this.bullets.push({
      pos: { x: this.ship.pos.x + dir.x * 20, y: this.ship.pos.y + dir.y * 20 },
      vel: bv,
      radius: BULLET_RADIUS,
      owner: 'player',
      lifetime: 1.5,
    });
    this.audio.fire();
  }

  private spawnEdgeRock(size: RockSize, scale: boolean): Rock {
    const side = randInt(0, 3);
    let pos: Vec2;
    let inDir: Vec2;
    const R = size === 'large' ? 46 : size === 'medium' ? 26 : 14;
    if (side === 0) {
      pos = { x: -R - 10, y: rand(0, HEIGHT) };
      inDir = { x: 1, y: 0 };
    } else if (side === 1) {
      pos = { x: WIDTH + R + 10, y: rand(0, HEIGHT) };
      inDir = { x: -1, y: 0 };
    } else if (side === 2) {
      pos = { x: rand(0, WIDTH), y: -R - 10 };
      inDir = { x: 0, y: 1 };
    } else {
      pos = { x: rand(0, WIDTH), y: HEIGHT + R + 10 };
      inDir = { x: 0, y: -1 };
    }
    const spread = rand(-0.5, 0.5);
    const dir = normalize({ x: inDir.x + spread, y: inDir.y + spread });
    const speed = rand(...ROCK_SPEED[size]) * (scale ? waveScale(this.wave) : 1);
    return createRock(size, pos, { x: dir.x * speed, y: dir.y * speed });
  }

  private updateSaucer(dt: number, input: { keys: Set<string>; pressed: Set<string> }) {
    // Spawn / despawn timer
    if (this.saucer) {
      this.lastSaucer = true;
      this.saucer.pos.x += this.saucer.vel.x * dt;
      this.saucer.pos.y += this.saucer.vel.y * dt;
      this.saucer.pos.x = wrap(this.saucer.pos.x, WIDTH);
      this.saucer.pos.y = wrap(this.saucer.pos.y, HEIGHT);
      this.saucer.distance += Math.abs(this.saucer.vel.x) * dt;
      this.saucer.lifetime -= dt;

      // Avoid core
      const dx = this.saucer.pos.x - STAR.x;
      const dy = this.saucer.pos.y - STAR.y;
      const d = Math.hypot(dx, dy);
      if (d < 160) {
        this.saucer.targetVy = (dy > 0 ? 1 : -1) * 120;
      }

      // Weave
      this.saucer.weaveTimer -= dt;
      if (this.saucer.weaveTimer <= 0) {
        this.saucer.targetVy = rand(-100, 100);
        this.saucer.weaveTimer = rand(0.8, 1.3);
      }

      const accel = 360;
      this.saucer.vel.y += clamp(this.saucer.targetVy - this.saucer.vel.y, -accel * dt, accel * dt);
      // Horizontal speed maintained
      const sign = Math.sign(this.saucer.vel.x) || 1;
      this.saucer.vel.x = sign * 140;

      // Fire
      this.saucer.fireTimer -= dt;
      if (this.saucer.fireTimer <= 0 && this.ship.alive) {
        const aim = normalize({ x: this.ship.pos.x - this.saucer.pos.x, y: this.ship.pos.y - this.saucer.pos.y });
        const error = rand(-10, 10) * DEG;
        const dir = rotateClockwise(aim, error);
        const bv = {
          x: this.saucer.vel.x + dir.x * 300,
          y: this.saucer.vel.y + dir.y * 300,
        };
        this.bullets.push({
          pos: { x: this.saucer.pos.x, y: this.saucer.pos.y },
          vel: bv,
          radius: BULLET_RADIUS,
          owner: 'saucer',
          lifetime: 1.4,
        });
        this.saucer.fireTimer = 1.6;
      }

      if (this.saucer.lifetime <= 0 || this.saucer.distance >= 1.5 * WIDTH) {
        this.saucer = null;
        this.audio.saucer(false);
        this.lastSaucer = false;
        this.saucerTimer = rand(25, 35);
      }
    } else {
      if (this.lastSaucer) {
        this.audio.saucer(false);
        this.lastSaucer = false;
      }
      if (this.mode === 'playing' && this.ship.alive) {
        this.saucerTimer -= dt;
        if (this.saucerTimer <= 0) {
          this.spawnSaucer();
        }
      }
    }
  }

  private spawnSaucer() {
    const side = Math.random() < 0.5 ? -1 : 1;
    const y = rand(0, HEIGHT);
    const x = side === -1 ? -SAUCER_RADIUS - 10 : WIDTH + SAUCER_RADIUS + 10;
    this.saucer = {
      pos: { x, y },
      vel: { x: side * 140, y: rand(-60, 60) },
      radius: SAUCER_RADIUS,
      lifetime: 12,
      distance: 0,
      fireTimer: 1.2,
      weaveTimer: 1.0,
      targetVy: rand(-100, 100),
    };
    this.audio.saucer(true);
  }

  private handleCollisions() {
    if (!this.ship.alive) return; // collisions handled after respawn

    // Bullet vs rock / saucer / star (star already handled in update)
    const newBullets: Bullet[] = [];
    const destroyedRocks = new Map<Rock, Vec2>();
    let saucerDestroyed = false;

    for (const b of this.bullets) {
      let keep = true;
      if (b.owner === 'player') {
        // rocks
        for (const rock of this.rocks) {
          if (destroyedRocks.has(rock)) continue;
          if (this.collide(b, rock)) {
            destroyedRocks.set(rock, normalize(b.vel));
            keep = false;
            break;
          }
        }
        if (keep && this.saucer && this.collide(b, this.saucer)) {
          saucerDestroyed = true;
          keep = false;
        }
      } else {
        // saucer bullet hits only ship
        if (this.ship.alive && this.ship.invulnerable <= 0 && this.collide(b, this.ship)) {
          this.killShip();
          keep = false;
        } else {
          keep = true;
        }
      }
      if (keep) newBullets.push(b);
    }
    this.bullets = newBullets;

    if (saucerDestroyed) {
      this.saucer = null;
      this.audio.saucer(false);
      this.lastSaucer = false;
      this.addScore(SAUCER_SCORE);
      this.saucerTimer = rand(25, 35);
      this.audio.explode();
    }

    // Split / score destroyed rocks
    const remainingRocks: Rock[] = [];
    for (const rock of this.rocks) {
      if (destroyedRocks.has(rock)) {
        this.addScore(ROCK_SCORE[rock.size]);
        this.audio.shatter();
        if (rock.size !== 'small') {
          const newSize: RockSize = rock.size === 'large' ? 'medium' : 'small';
          const bulletDir = destroyedRocks.get(rock)!;
          const perp = normalize({ x: -bulletDir.y, y: bulletDir.x });
          const kick = 90;
          remainingRocks.push(
            createRock(newSize, { ...rock.pos }, { x: rock.vel.x + perp.x * kick, y: rock.vel.y + perp.y * kick })
          );
          remainingRocks.push(
            createRock(newSize, { ...rock.pos }, { x: rock.vel.x - perp.x * kick, y: rock.vel.y - perp.y * kick })
          );
        }
      } else {
        remainingRocks.push(rock);
      }
    }
    this.rocks = remainingRocks;

    // Ship vs rock
    if (this.ship.alive && this.ship.invulnerable <= 0) {
      for (const rock of this.rocks) {
        if (this.collide(this.ship, rock)) {
          this.killShip();
          break;
        }
      }
    }

    // Ship vs saucer
    if (this.ship.alive && this.ship.invulnerable <= 0 && this.saucer && this.collide(this.ship, this.saucer)) {
      this.killShip();
    }
  }

  private collide(a: { pos: Vec2; radius: number }, b: { pos: Vec2; radius: number }) {
    const dx = wrapDist(a.pos.x, b.pos.x, WIDTH);
    const dy = wrapDist(a.pos.y, b.pos.y, HEIGHT);
    const r = a.radius + b.radius;
    return dx * dx + dy * dy < r * r;
  }

  private killShip() {
    this.ship.alive = false;
    this.lives--;
    this.audio.destroy();
    this.audio.thrust(false);
    this.lastThrust = false;
    if (this.lives > 0) {
      this.respawnTimer = 0.5;
    } else {
      this.mode = 'gameover';
      this.menuIndex = 0;
      if (this.saucer) {
        this.saucer = null;
        this.audio.saucer(false);
        this.lastSaucer = false;
      }
    }
  }

  private addScore(points: number) {
    this.score += points;
    if (this.score >= this.nextExtraLife) {
      this.lives++;
      this.nextExtraLife += 10000;
      this.extraLifeTimer = 2.0;
    }
  }

  // Public menu helpers for renderer
  getTitleMenu(): { items: string[]; selected: number } {
    return { items: ['PLAY', 'HOW TO PLAY'], selected: this.menuIndex };
  }

  getPauseMenu(): { items: string[]; selected: number } {
    return { items: ['RESUME', 'RESTART', 'QUIT TO MENU'], selected: this.menuIndex };
  }

  getGameOverMenu(): { items: string[]; selected: number } {
    return { items: ['PLAY AGAIN', 'MENU'], selected: this.menuIndex };
  }
}
