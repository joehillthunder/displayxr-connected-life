# CLAUDE.md

Connected Life 3D: promotional concept tour (robotics, cars, smart home, mobile on one network) for glasses-free
3D via the DisplayXR inline-3D SDK; also runs 2D. Live at https://joehillthunder.github.io/displayxr-connected-life/.

## Ground rules

- **Unofficial concept, clearly labelled.** It talks about e& but must not look like an official e& page: no e&
  logo, brand artwork or brand colours; keep the "Unofficial … not affiliated with or endorsed by e&" footer.
  Metrics are marked "illustrative"; don't present invented numbers as real e& figures.
- **No build step.** Plain ES modules; three 0.161 + `@displayxr/inline3d` 1.45.1 from jsDelivr (import map in
  `index.html`). Everything is procedural, no asset files.
- **Deploy = push to `main`** (Pages from the main root, `.nojekyll`).

## Layout

| File | Role |
|---|---|
| `js/main.js` | Chapters + copy, camera flights, tour (sim-time waits), UI panel/nav, input, URL params |
| `js/world.js` | Ground, stars, lights, central tower (`TOWER_TIP`), hex district platforms, persistent tower beams |
| `js/fx.js` | Pulse rings and packet beams (the visual language for "the network did this") |
| `js/robotics.js` `cars.js` `home.js` `mobile.js` | One district each: `features`, `view(id)`, `run(id)` → seconds, `update(dt, t)` |
| `js/stage.js` | DisplayXR stage from Sunset Shores (attach pattern, convergence on the camera target, per-eye bloom) |

To add a feature: add it to the district's `features`, a camera entry in `view()`, a branch in `run()` returning
its duration, and its animation in `update()`. The tour picks it up automatically.

## Testing

Serve the folder and drive headless Chrome over CDP (swiftshader is slow): `?notour&lite`, then
`life.begin(false); life.go('cars'); life.simulate(4); life.run('hazard'); life.simulate(3)` and screenshot.
`life.simulate(200)` with `?auto` runs a whole tour loop.
