# AI_COOK_001

Deterministic Three.js recreation of the 53.5 s hot-chocolate stand spot. Timing, layout and camera come from `src/data/*.json`. Art in `public/assets/` is original procedural work from the artist. The reference video, its extracted frames, and its audio are not part of this repository and are not used as textures.

## Commands

```bash
npm install
npm run dev          # http://localhost:5173
npm test
npm run build
npm run preview
npm run capture      # 285 reference timestamps → captures/frames/
npm run capture:video
npm run compare -- --ref /path/to/AI_COOK_001.mp4 --ref-frames /path/to/reference/frames
```

`capture` expects `npm run build` first (`vite preview` serves `dist/`).

## URL parameters

| Param | Effect |
|---|---|
| `?t=12.5` | Freeze at 12.5 s |
| `?play=1&from=10&rate=0.5` | Play from 10 s at half speed |
| `?debug=1` | World grid, layout boxes, time HUD |
| `?debug=1&model=hero` | Turntable of one model JSON |
| `?capture=1` | Exposes `window.__scene = { ready, seek, duration, fps }` |

## Assets

Drop artist files into `public/assets/textures/` and `public/assets/models/`. The loader reads those paths. A missing texture falls back to a flat palette colour; a missing model falls back to a capsule of the declared size. Do not edit the delivered PNGs or JSON.

Pad numbers are rotated 90° clockwise on the decal so they read along world +Z. See `docs/decisions.md`.

## Compare

`tools/compare.mjs` writes `captures/compare/`:

- `pairs/<name>.jpg` — reference, build, absolute difference
- `sheets/sheet_01.jpg` … `sheet_09.jpg` — 6 s contact sheets at 5 fps
- `report.md` — SSIM by beat, hero-blob delta, §7 colour ΔE, letterbox samples
- `side_by_side.mp4` — when `captures/build.mp4` and `--ref` are both present

`captures/` is gitignored.
