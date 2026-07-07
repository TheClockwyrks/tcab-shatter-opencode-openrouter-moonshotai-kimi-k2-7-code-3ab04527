import { Game, Ship, Rock, Bullet, Saucer, GameMode } from './game.js';

const PALETTE = {
  bg: '#060910',
  ship: '#6cf0ff',
  thrust: '#ffd166',
  bullet: '#f2f5f7',
  rock: '#9aa7bd',
  starCore: '#ffd27a',
  starHalo: '#ff7b3d',
  saucer: '#ff5c8a',
  text: '#e6edf3',
  text2: '#8a94a6',
  faint: '#4a5567',
};

function setFont(ctx: CanvasRenderingContext2D, size: number, family = "'Courier New', Courier, monospace") {
  ctx.font = `${size}px ${family}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

export class Renderer {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  scale = 1;

  constructor(ctx: CanvasRenderingContext2D, width: number, height: number) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
  }

  setScale(scale: number) {
    this.scale = scale;
  }

  render(game: Game) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.bg;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);

    const mode = game.mode;

    // Back layer: star
    this.drawStar(game);

    // Title mode uses decorative demo objects
    if (mode === 'title') {
      for (const rock of game.titleRocks) this.drawRock(rock, 0.35);
      if (game.titleShip.alive) this.drawShip(game.titleShip, 0.35, false);
    } else {
      for (const rock of game.rocks) this.drawRock(rock, mode === 'gameover' ? 0.35 : 1);
      for (const b of game.bullets) this.drawBullet(b);
      if (game.saucer) this.drawSaucer(game.saucer, mode === 'gameover' ? 0.35 : 1);
      const thrusting = game.keys.has('up') || game.keys.has('w');
      if (game.ship.alive) this.drawShip(game.ship, mode === 'gameover' ? 0.35 : 1, thrusting);
    }

    if (mode === 'playing') {
      this.drawHUD(game);
      if (game.waveBannerTimer > 0) this.drawWaveBanner(game);
      if (game.extraLifeTimer > 0) this.drawExtraLife(game);
      this.drawMute(game);
    }

    if (mode === 'title') this.drawTitle(game);
    else if (mode === 'howto') this.drawHowToPlay();
    else if (mode === 'paused') this.drawPause(game);
    else if (mode === 'gameover') this.drawGameOver(game);
  }

  private drawStar(game: Game) {
    const ctx = this.ctx;
    const { x, y } = game.star;

    // Large halo glow
    const halo = ctx.createRadialGradient(x, y, 0, x, y, 120);
    halo.addColorStop(0, 'rgba(255, 123, 61, 0.55)');
    halo.addColorStop(0.35, 'rgba(255, 123, 61, 0.18)');
    halo.addColorStop(1, 'rgba(255, 123, 61, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(x, y, 120, 0, Math.PI * 2);
    ctx.fill();

    // Core
    ctx.shadowBlur = 25;
    ctx.shadowColor = PALETTE.starCore;
    ctx.fillStyle = PALETTE.starCore;
    ctx.beginPath();
    ctx.arc(x, y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }

  private drawShip(ship: Ship, alpha = 1, thrusting = false) {
    const ctx = this.ctx;
    const blink = ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0;

    this.wrapDraw(ship.pos.x, ship.pos.y, 32, (x, y) => {
      if (blink) return;

      const alphaStr = Math.floor(alpha * 255).toString(16).padStart(2, '0');
      const color = PALETTE.ship + alphaStr;

      ctx.translate(x, y);
      ctx.rotate(-ship.angle); // canvas rotates counter-clockwise; our angles are clockwise

      ctx.shadowBlur = 12;
      ctx.shadowColor = PALETTE.ship;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.fillStyle = PALETTE.ship + '18';
      ctx.beginPath();
      ctx.moveTo(17, 0);
      ctx.lineTo(-13, 13);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-13, -13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Thrust flame
      if (thrusting) {
        ctx.shadowBlur = 10;
        ctx.shadowColor = PALETTE.thrust;
        ctx.fillStyle = PALETTE.thrust + 'cc';
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-28, 6);
        ctx.lineTo(-32 - Math.random() * 8, 0);
        ctx.lineTo(-28, -6);
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  private drawRock(rock: Rock, alpha = 1) {
    const ctx = this.ctx;
    this.wrapDraw(rock.pos.x, rock.pos.y, rock.radius + 6, (x, y) => {
      ctx.translate(x, y);
      ctx.rotate(-rock.angle);

      const alphaStr = Math.floor(alpha * 255).toString(16).padStart(2, '0');
      ctx.strokeStyle = PALETTE.rock + alphaStr;
      ctx.lineWidth = 2;
      ctx.shadowBlur = alpha >= 0.8 ? 10 : 0;
      ctx.shadowColor = PALETTE.rock;
      ctx.fillStyle = PALETTE.rock + '10';
      ctx.beginPath();
      for (let i = 0; i < rock.poly.length; i++) {
        const v = rock.poly[i];
        if (i === 0) ctx.moveTo(v.x, v.y);
        else ctx.lineTo(v.x, v.y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }

  private drawBullet(b: Bullet) {
    const ctx = this.ctx;
    const speed = Math.hypot(b.vel.x, b.vel.y);
    const len = Math.min(70, speed * 0.12);
    const dir = speed > 0 ? { x: b.vel.x / speed, y: b.vel.y / speed } : { x: 1, y: 0 };

    this.wrapDraw(b.pos.x, b.pos.y, b.radius + len + 4, (x, y) => {
      ctx.shadowBlur = 8;
      ctx.shadowColor = PALETTE.bullet;
      ctx.strokeStyle = PALETTE.bullet + '99';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - dir.x * len, y - dir.y * len);
      ctx.stroke();

      ctx.fillStyle = PALETTE.bullet;
      ctx.beginPath();
      ctx.arc(x, y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private drawSaucer(saucer: Saucer, alpha = 1) {
    const ctx = this.ctx;
    this.wrapDraw(saucer.pos.x, saucer.pos.y, 30, (x, y) => {
      ctx.translate(x, y);

      const alphaStr = Math.floor(alpha * 255).toString(16).padStart(2, '0');
      ctx.strokeStyle = PALETTE.saucer + alphaStr;
      ctx.fillStyle = PALETTE.saucer + '15';
      ctx.lineWidth = 2;
      ctx.shadowBlur = alpha >= 0.8 ? 14 : 0;
      ctx.shadowColor = PALETTE.saucer;

      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, -4, 10, Math.PI, 0);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(-20, 0);
      ctx.lineTo(20, 0);
      ctx.stroke();
    });
  }

  private drawHUD(game: Game) {
    const ctx = this.ctx;

    // Score
    setFont(ctx, 44);
    ctx.fillStyle = PALETTE.text;
    ctx.shadowBlur = 8;
    ctx.shadowColor = PALETTE.text;
    ctx.textAlign = 'left';
    ctx.fillText(String(game.score), 40, 66);

    // Lives (reserve ships)
    const reserve = Math.max(0, game.lives - 1);
    ctx.shadowBlur = 6;
    ctx.shadowColor = PALETTE.ship;
    ctx.strokeStyle = PALETTE.ship;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < reserve; i++) {
      const x = 44 + i * 28;
      const y = 96;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(0.55, 0.55);
      ctx.beginPath();
      ctx.moveTo(10, 0);
      ctx.lineTo(-8, 7);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-8, -7);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    ctx.shadowBlur = 0;
  }

  private drawWaveBanner(game: Game) {
    const ctx = this.ctx;
    setFont(ctx, 60);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ship;
    ctx.shadowBlur = 16;
    ctx.shadowColor = PALETTE.ship;
    ctx.fillText(`WAVE ${game.waveBannerWave}`, this.width / 2, this.height / 2 + 20);
    ctx.shadowBlur = 0;
  }

  private drawExtraLife(game: Game) {
    const ctx = this.ctx;
    setFont(ctx, 28);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.thrust;
    ctx.shadowBlur = 10;
    ctx.shadowColor = PALETTE.thrust;
    ctx.fillText('+1 LIFE', this.width / 2, this.height / 2 - 40);
    ctx.shadowBlur = 0;
  }

  private drawMute(game: Game) {
    if (game.audio.isMuted()) {
      const ctx = this.ctx;
      setFont(ctx, 14);
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.faint;
      ctx.fillText('MUTED', this.width - 24, this.height - 20);
    }
  }

  private drawTitle(game: Game) {
    const ctx = this.ctx;

    // Slight vignette to keep text readable
    const grad = ctx.createRadialGradient(this.width / 2, this.height / 2, 200, this.width / 2, this.height / 2, 800);
    grad.addColorStop(0, 'rgba(6, 9, 16, 0.0)');
    grad.addColorStop(1, 'rgba(6, 9, 16, 0.65)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.textAlign = 'center';

    setFont(ctx, 96);
    ctx.fillStyle = PALETTE.ship;
    ctx.shadowBlur = 28;
    ctx.shadowColor = PALETTE.ship;
    ctx.letterSpacing = '0.12em';
    ctx.fillText('SHATTER', this.width / 2, this.height / 2 - 90);

    setFont(ctx, 22);
    ctx.fillStyle = PALETTE.text;
    ctx.shadowBlur = 0;
    ctx.letterSpacing = '0.38em';
    ctx.fillText('GRAVITY WELL SHOOTER', this.width / 2, this.height / 2 - 35);
    ctx.letterSpacing = '0';

    const menu = game.getTitleMenu();
    const x = this.width / 2;
    const startY = this.height / 2 + 55;
    const gap = 44;

    setFont(ctx, 28);
    for (let i = 0; i < menu.items.length; i++) {
      const y = startY + i * gap;
      const selected = i === menu.selected;
      ctx.fillStyle = selected ? PALETTE.ship : PALETTE.text;
      ctx.shadowBlur = selected ? 12 : 0;
      ctx.shadowColor = selected ? PALETTE.ship : 'transparent';
      ctx.letterSpacing = '0.2em';
      const text = menu.items[i];
      const w = ctx.measureText(text).width;
      ctx.fillText(text, x, y);
      if (selected) {
        ctx.fillStyle = PALETTE.ship;
        ctx.fillText('▶', x - w / 2 - 48, y - 2);
        ctx.fillText('◀', x + w / 2 + 38, y - 2);
      }
    }
    ctx.letterSpacing = '0';
    ctx.shadowBlur = 0;

    setFont(ctx, 16);
    ctx.fillStyle = PALETTE.faint;
    ctx.fillText('▲ ▼ MOVE              ENTER SELECT', this.width / 2, this.height - 40);
  }

  private drawHowToPlay() {
    const ctx = this.ctx;
    this.drawPanel();

    const x = this.width / 2;
    let y = 180;

    ctx.textAlign = 'center';
    setFont(ctx, 42);
    ctx.fillStyle = PALETTE.ship;
    ctx.shadowBlur = 16;
    ctx.shadowColor = PALETTE.ship;
    ctx.fillText('HOW TO PLAY', x, y);
    ctx.shadowBlur = 0;

    y += 60;
    setFont(ctx, 20);
    ctx.fillStyle = PALETTE.text;
    const lines = [
      'Pilot with momentum. Turn LEFT / RIGHT or A / D.',
      'Thrust UP or W to accelerate. Space fires.',
      'The star at the center pulls rocks and bullets.',
      'Curve shots around the well to hit far-side rocks.',
      'Large rocks split into Mediums; Mediums into Smalls.',
      'Clear every rock to advance to a faster wave.',
      'The pink saucer hunts you every so often — shoot it for points.',
      'The star core is solid but not lethal: slide around it.',
      '',
      'Press ENTER or ESC to return.',
    ];
    for (const line of lines) {
      ctx.fillText(line, x, y);
      y += 32;
    }
  }

  private drawPause(game: Game) {
    const ctx = this.ctx;
    this.drawPanel();

    const x = this.width / 2;

    ctx.textAlign = 'center';
    setFont(ctx, 42);
    ctx.fillStyle = PALETTE.ship;
    ctx.shadowBlur = 16;
    ctx.shadowColor = PALETTE.ship;
    ctx.fillText('PAUSED', x, 235);
    ctx.shadowBlur = 0;

    const menu = game.getPauseMenu();
    const startY = 320;
    const gap = 46;
    setFont(ctx, 28);
    for (let i = 0; i < menu.items.length; i++) {
      const y = startY + i * gap;
      const selected = i === menu.selected;
      ctx.fillStyle = selected ? PALETTE.ship : PALETTE.text2;
      ctx.shadowBlur = selected ? 12 : 0;
      ctx.shadowColor = selected ? PALETTE.ship : 'transparent';
      const text = menu.items[i];
      const w = ctx.measureText(text).width;
      ctx.fillText(text, x, y);
      if (selected) {
        ctx.fillStyle = PALETTE.ship;
        ctx.fillText('▶', x - w / 2 - 36, y - 2);
        ctx.fillText('◀', x + w / 2 + 24, y - 2);
      }
    }
    ctx.shadowBlur = 0;
  }

  private drawGameOver(game: Game) {
    const ctx = this.ctx;
    this.drawPanel();

    const x = this.width / 2;

    ctx.textAlign = 'center';
    setFont(ctx, 18);
    ctx.fillStyle = PALETTE.text2;
    ctx.letterSpacing = '0.35em';
    ctx.fillText('SHATTER', x, 185);
    ctx.letterSpacing = '0';

    setFont(ctx, 52);
    ctx.fillStyle = PALETTE.ship;
    ctx.shadowBlur = 18;
    ctx.shadowColor = PALETTE.ship;
    ctx.fillText('GAME OVER', x, 245);
    ctx.shadowBlur = 0;

    setFont(ctx, 34);
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`SCORE  ${game.score}`, x, 310);

    setFont(ctx, 22);
    ctx.fillStyle = PALETTE.text2;
    ctx.fillText(`WAVE  ${game.wave}`, x, 355);

    const menu = game.getGameOverMenu();
    const startY = 420;
    const gap = 46;
    setFont(ctx, 28);
    for (let i = 0; i < menu.items.length; i++) {
      const y = startY + i * gap;
      const selected = i === menu.selected;
      ctx.fillStyle = selected ? PALETTE.ship : PALETTE.text2;
      ctx.shadowBlur = selected ? 12 : 0;
      ctx.shadowColor = selected ? PALETTE.ship : 'transparent';
      const text = menu.items[i];
      const w = ctx.measureText(text).width;
      ctx.fillText(text, x, y);
      if (selected) {
        ctx.fillStyle = PALETTE.ship;
        ctx.fillText('▶', x - w / 2 - 36, y - 2);
        ctx.fillText('◀', x + w / 2 + 24, y - 2);
      }
    }
    ctx.shadowBlur = 0;
  }

  private wrapDraw(x: number, y: number, radius: number, drawAt: (x: number, y: number) => void) {
    const ctx = this.ctx;
    const wx = x % this.width;
    const wy = y % this.height;
    const cx = wx < 0 ? wx + this.width : wx;
    const cy = wy < 0 ? wy + this.height : wy;
    const ox: number[] = [0];
    const oy: number[] = [0];
    if (cx < radius) ox.push(this.width);
    if (cx > this.width - radius) ox.push(-this.width);
    if (cy < radius) oy.push(this.height);
    if (cy > this.height - radius) oy.push(-this.height);
    for (const dx of ox) {
      for (const dy of oy) {
        ctx.save();
        drawAt(cx + dx, cy + dy);
        ctx.restore();
      }
    }
  }

  private drawPanel() {
    const ctx = this.ctx;
    const w = 560;
    const h = 380;
    const x = (this.width - w) / 2;
    const y = (this.height - h) / 2;

    ctx.fillStyle = 'rgba(10, 14, 22, 0.9)';
    ctx.strokeStyle = PALETTE.faint;
    ctx.lineWidth = 1;
    this.roundRect(x, y, w, h, 18);
    ctx.fill();
    ctx.stroke();
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
