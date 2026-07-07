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

async function main() {
  await fs.mkdir(PROOF, { recursive: true });

  // Clean up any stale videos from previous runs
  for (const f of await fs.readdir(PROOF)) {
    if (f.endsWith('.webm')) await fs.unlink(path.join(PROOF, f));
  }

  const server = await serveStatic(ROOT, PORT);

  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    recordVideo: { dir: PROOF, size: { width: 1280, height: 720 } },
  });
  const page = await context.newPage();

  const consoleErrors = [];
  page.on('console', (msg) => {
    const text = msg.text();
    if (msg.type() === 'error') consoleErrors.push(text);
  });
  page.on('pageerror', (err) => consoleErrors.push(err.message));

  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForTimeout(800);

  // Title screenshot
  await page.screenshot({ path: path.join(PROOF, 'title.png') });

  // Start game
  await page.keyboard.press('Enter');
  // Wait for the initial invulnerability window to end so the ship is visible
  await page.waitForTimeout(2800);

  // Turn to face right, then fire away from the star so bullets stay visible
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Space');
    await page.waitForTimeout(200);
  }
  await page.waitForTimeout(300);

  // Gameplay screenshot
  await page.screenshot({ path: path.join(PROOF, 'gameplay.png') });

  // Demonstrate gravity in the recorded clip: fire across the star
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(300);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);

  // Drive a little to show gravity in the recorded clip
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.down('ArrowLeft');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Space');
  await page.waitForTimeout(100);
  await page.keyboard.press('Space');
  await page.waitForTimeout(1000);

  // Speed-run to game over: reduce to one life and no invulnerability,
  // then steer the ship into the nearest rock.
  await page.evaluate(() => {
    const g = window.__shatter;
    g.lives = 1;
    g.ship.invulnerable = 0;
    if (g.saucer) g.saucer = null;
    g.bullets = g.bullets.filter((b) => b.owner !== 'saucer');
  });

  for (let i = 0; i < 200; i++) {
    const info = await page.evaluate(() => {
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
    await page.keyboard.down(turnKey);
    await page.waitForTimeout(40);
    await page.keyboard.up(turnKey);
    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(90);
    await page.keyboard.up('ArrowUp');
  }

  await page.waitForFunction(() => window.__shatter.mode === 'gameover', { timeout: 15000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(PROOF, 'game-over.png') });

  await context.close();
  await browser.close();
  server.close();

  // Move the recorded video to the required fixed path
  const files = await fs.readdir(PROOF);
  const video = files.find((f) => f.endsWith('.webm'));
  if (video) {
    await fs.rename(path.join(PROOF, video), path.join(PROOF, 'gravity.webm'));
  } else {
    console.error('No recorded gravity video found');
  }

  if (consoleErrors.length) {
    console.error('Console errors detected:', consoleErrors);
    process.exit(1);
  }
  console.log('Proof captured successfully');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
