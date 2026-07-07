# Shatter

Shatter is a neon, top-down space-rock shooter that runs entirely in the browser.
Pilot a small ship around a central gravity well, shatter drifting rocks into
smaller pieces, survive waves, and dodge an enemy saucer — all with momentum,
curved shots, and no backend.

## Install

```bash
npm ci
```

## Development

```bash
npm run dev
```

Then open the local URL Vite prints (usually `http://localhost:5173/`).

## Production build

```bash
npm run build
```

The static site is output to `dist/` and can be served by any static file
server, for example:

```bash
npx vite preview --port 4173
```

## Controls

### Menus / pause / game-over

- `Up` / `Down` or `W` / `S` — move selection
- `Enter` or `Space` — confirm
- `Esc` — back / resume

### In game

- `Left` / `Right` or `A` / `D` — rotate the ship
- `Up` or `W` — thrust
- `Space` — fire
- `Esc` or `P` — pause
- `M` — mute/unmute audio

## Notes

- All graphics are drawn in code with Canvas 2D — no image assets or runtime
  network calls are required.
- Audio is synthesized with the Web Audio API and only starts after you interact.
- The build requires only Node.js and npm-installed dependencies.
