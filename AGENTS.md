# drumstudio-construction — Contractor 3D/2D Construction Blueprints

## Role & Scope
- Contractor-facing 3D/2D layout and elevation blueprint system for Drum Studio (`5.90 m x 3.60 m x 2.90 m` / `6.42 ping`).
- Owns all on-site construction points, electrical/lighting runs, AC placement, ceiling/wall acoustic panel elevations, and flooring boundaries across 6 trades (01–06).
- Public GitHub Pages repo (`sp4x87pkpk/drumstudio-construction`, `main` branch). Always verify locally before requesting user approval to push.

## Sibling Boundaries
- **`../drumstudio/`**: Owns conceptual design, interior palette/mood visualization (`Emmet's Place`), equipment models, and acoustic theory research. **Do not** add marketing prose, palette experiments, or non-construction visuals here.
- Keep contractor pages strictly objective: dimensions, distances, coordinates, and boundaries only. **No emoji, exclamation marks, or promotional wording.**

## Architecture & Key Files
- `construction-data.js` — **Single source of truth** for room geometry and all 6 trade specifications. Edit this file first so all pages stay in sync.
- `construction-engine.js` — Shared Three.js 3D viewer and SVG 2D orthographic elevation/plan engine.
- `construction-style.css` — Responsive desktop/mobile engineering blueprint styling.
- `index.html` — Overview hub with trade switcher and shareable links.
- Trade pages: `trade-paint.html` (01), `trade-electrical.html` (02), `trade-ac.html` (03), `trade-ceiling-acoustic.html` (04), `trade-wall-acoustic.html` (05), `trade-floor.html` (06).

## How to Run / Verify
```bash
python3 -m http.server 8081
# Open http://localhost:8081/index.html and verify each trade-*.html page
```

## Current Status & Next Actions (2026-11-29)
- **Status**: All 6 trade pages (01 Paint through 06 Floor, including Trade 05 wall acoustic panels: 10 standard + 7 custom) are built and live on GitHub Pages. Working tree clean.
- **Next Actions**:
  1. Cross-check Trade 04/05 acoustic panel dimensions against final site measurement and `drumstudio` procurement list.
  2. Update `construction-data.js` as on-site contractor feedback or point adjustments occur (electrical outlets, track lighting, AC lines).
