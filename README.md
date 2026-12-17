# Acre by Acre — Neon Area Puzzle (H5)

HTML5 mobile-first edition of **Acre by Acre: Area Puzzle**, built with a 120 Hz pure-logic simulation (`core/polygon.mjs`, `core/acre-sim.mjs`, `core/enemies.mjs`) and a 60 FPS Canvas 2D Soft-Neon renderer (`core/neon-render.mjs`).

## Features
- **1,000 Arenas + 183 Polygon Shapes:** 100 campaign levels, Daily Challenge, Endless mode, plus level jump up to Lv. 1000 (including Lv. 653, 786, 843 NIGHTMARE, 874, 933).
- **Accurate Core Rules:** Perimeter patrol, 1-finger hold inward-normal beam (`0.40 × 1.50 × SlowFactorAt`), `0.06s` release delay recall, continuous collision checks, `Polygon.Split`, and dual independent win conditions (`>= 90%` OR remaining area `<= 0.022`).
- **18 Drifter Types:** Basic, Spike, Baton/Linkpair, Crawler, Conveyor, Bounce, Chase/Charger, Orbit/BigOrbit, Cannon/ConveyorCannon, Ghost, Snake, Spawner, and Spider-Web Slow Zone.
- **Eye Care Mode:** Soft-Neon mode enabled by default for long-session eye comfort (toggleable in Settings/Pause), auto-focus border dim while firing beam.
- **Complete Meta & Audio:** Slow-Mo & Shield boosters, Revive, Lives regen, Coins, Daily 7-day rewards, Shop, Profile, Web Audio synthwave SFX/BGM.

## Local Run & Tests
```bash
node --test tests/*.test.mjs
python tools/serve.py 8196
```
