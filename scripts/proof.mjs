import { chromium } from 'playwright';
import http from 'http';
import fs from 'fs/promises';
import path from 'path';

const ROOT = path.resolve(import.meta.dirname, '../dist');
const PROOF = path.resolve(import.meta.dirname, '../proof');
const PORT = 8765;

const MIME = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(root, port) {
  const server = http.createServer(async (req, res) => {
    let file = path.join(root, req.url === '/' ? 'index.html' : req.url);
    file = path.normalize(file);
    if (!file.startsWith(root)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }
    try {
      const stat = await fs.stat(file);
      if (stat.isDirectory()) {
        file = path.join(file, 'index.html');
      }
      const data = await fs.readFile(file);
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  return new Promise((resolve) => {
    server.listen(port, () => resolve(server));
  });
}

function collectErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function main() {
  await fs.mkdir(PROOF, { recursive: true });

  // Clean up any stale videos from previous runs
  for (const f of await fs.readdir(PROOF)) {
    if (f.endsWith('.webm')) await fs.unlink(path.join(PROOF, f));
  }

  const server = await serveStatic(ROOT, PORT);
  const browser = await chromium.launch({ args: ['--no-sandbox'] });

  // ----- First context: screenshots + game over (no video) -----
  const ctx1 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page1 = await ctx1.newPage();
  const errors1 = collectErrors(page1);

  await page1.goto(`http://localhost:${PORT}/`);
  await page1.waitForTimeout(800);

  // Title screenshot
  await page1.screenshot({ path: path.join(PROOF, 'title.png') });

  // Start game
  await page1.keyboard.press('Enter');
  // Wait for the initial invulnerability window to end so the ship is visible
  await page1.waitForTimeout(2800);

  // Put the ship in a clear spot facing right and fire for the gameplay shot
  await page1.evaluate(() => {
    const g = window.__shatter;
    g.ship.pos = { x: 640, y: 560 };
    g.ship.vel = { x: 0, y: 0 };
    g.ship.angle = 0;
    g.ship.invulnerable = 0;
    g.fireCooldown = 0;
  });
  await page1.keyboard.down('Space');
  await page1.waitForTimeout(120);
  await page1.keyboard.up('Space');
  await page1.waitForTimeout(150);

  // Gameplay screenshot
  await page1.screenshot({ path: path.join(PROOF, 'gameplay.png') });

  // Speed-run to game over: reduce to one life and no invulnerability,
  // then steer the ship into the nearest rock.
  await page1.evaluate(() => {
    const g = window.__shatter;
    g.lives = 1;
    g.ship.invulnerable = 0;
    if (g.saucer) g.saucer = null;
    g.bullets = g.bullets.filter((b) => b.owner !== 'saucer');
  });

  for (let i = 0; i < 200; i++) {
    const info = await page1.evaluate(() => {
      const g = window.__shatter;
      if (g.mode !== 'playing') return { mode: g.mode };
      const ship = g.ship;
      let nearest = null;
      let best = Infinity;
      for (const r of g.rocks) {
        const d = Math.hypot(r.pos.x - ship.pos.x, r.pos.y - ship.pos.y);
        if (d < best) {
          best = d;
          nearest = r;
        }
      }
      return {
        mode: 'playing',
        sx: ship.pos.x,
        sy: ship.pos.y,
        rx: nearest?.pos.x ?? ship.pos.x,
        ry: nearest?.pos.y ?? ship.pos.y,
        angle: ship.angle,
      };
    });

    if (info.mode !== 'playing') break;

    const dx = info.rx - info.sx;
    const dy = info.ry - info.sy;
    const desired = Math.atan2(dy, dx);
    let diff = desired - info.angle;
    while (diff <= -Math.PI) diff += 2 * Math.PI;
    while (diff > Math.PI) diff -= 2 * Math.PI;

    const turnKey = diff > 0 ? 'ArrowRight' : 'ArrowLeft';
    await page1.keyboard.down(turnKey);
    await page1.waitForTimeout(40);
    await page1.keyboard.up(turnKey);
    await page1.keyboard.down('ArrowUp');
    await page1.waitForTimeout(90);
    await page1.keyboard.up('ArrowUp');
  }

  await page1.waitForFunction(() => window.__shatter.mode === 'gameover', { timeout: 15000 });
  await page1.waitForTimeout(400);
  await page1.screenshot({ path: path.join(PROOF, 'game-over.png') });
  await ctx1.close();

  // ----- Second context: short gravity clip -----
  const ctx2 = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: PROOF, size: { width: 1280, height: 720 } },
  });
  const page2 = await ctx2.newPage();
  const errors2 = collectErrors(page2);

  await page2.goto(`http://localhost:${PORT}/`);
  await page2.waitForTimeout(500);
  await page2.keyboard.press('Enter');
  await page2.waitForTimeout(2600); // invulnerability ended

  // Place the ship to one side of the star and fire across it so the bullet bends
  await page2.evaluate(() => {
    const g = window.__shatter;
    g.ship.pos = { x: 220, y: 300 };
    g.ship.vel = { x: 0, y: 0 };
    g.ship.angle = 0;
    g.ship.invulnerable = 0;
  });
  await page2.keyboard.press('Space');
  await page2.waitForTimeout(3500);

  await page2.close();
  await ctx2.close();

  // Playwright names the video file; save it to the required fixed path
  const files = await fs.readdir(PROOF);
  const video = files.find((f) => f.endsWith('.webm'));
  if (video) {
    await fs.rename(path.join(PROOF, video), path.join(PROOF, 'gravity.webm'));
  } else {
    console.error('No recorded gravity video found');
  }

  await browser.close();
  server.close();

  const allErrors = [...errors1, ...errors2];
  if (allErrors.length) {
    console.error('Console errors detected:', allErrors);
    process.exit(1);
  }
  console.log('Proof captured successfully');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
