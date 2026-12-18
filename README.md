# Quarantine Cut — Neon Virus Arcade (H5 / CrazyGames build)

Branch `quarantine-cut` of the Acre by Acre codebase, rebranded and re-themed as **Quarantine Cut** for CrazyGames:
hold to draw a sterile laser line across the neon arena, slice it to **claim clean zones**, **isolate / purge viruses** caught on the claimed side, and sterilize 90% of the arena to clear the level.

Tagline: *Draw the line. Cut them off. Claim the clean zone.*

## What's inside
- **Virus fiction:** enemies are neon viruses (spiky, swirl, S-strain, pin, baton, crawler, web-spinner, cannon, ghost, chaser…), the player is an antibody orb firing a sterile laser line, claimed area is the clean zone, trapped viruses become fading ghost outlines. 3 antibody droplets per run.
- **Gameplay (original APK v1.0 rules):** perimeter patrol (0.31 u/s) + hold anywhere to fire inward-normal beam (0.48 u/s, 0.06s release delay, recall 0.82 u/s, edge launch clamped `[0.02, 0.98]`). `Polygon.Split`: one side with viruses → keep virus side; both/neither → claim smaller piece. **Win at captured ≥ 90% or remaining area ≤ 0.022** (remaining merged, HUD shows 100%, viruses purged).
- **Content:** 100 campaign levels + Daily Outbreak (3 video-faithful fields: Stair Field → Bite Cookie → Twin Stadium) + Endless (unlocks at Level 51); 103 shapes incl. Daily shapes; Level 21 Hex Vault; difficulty badges HARD / VERY HARD / NIGHTMARE; combo + praise words (`HUGE!`, `ULTRA!`, `COMBO xN`); web slow zones, cannon rails, crawler worms, broken-beam hit VFX, SO CLOSE! / REVIVE!, ZONE CLEAR! / DAILY CLEAR!.
- **CrazyGames portal layer (`platform.mjs`):**
  - Real **CrazyGames HTML5 SDK v3**: `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js">` in `<head>`, `await SDK.init()` on the boot loader, `loadingStart/Stop`, `gameplayStart/Stop`, `happytime`, mute sync via `game.settings.muteAudio` + `addSettingsChangeListener` (Settings shows "MUTED BY CRAZYGAMES"), system info, cloud save via `SDK.data` (`cloud-save.mjs`: newest-save merge, local migration, debounced writes, flush on win/pagehide).
  - **Ad-free build:** no banners, no midgame ads, no rewarded video, no ad badges/skip-AD buttons, no "No Ads" purchase popup — nothing in the UI or code sells or shows ads.
  - Local simulator `?cg=1` (no network, replaces `window.CrazyGames` with a mock); plain web mode elsewhere (no-ops).
  - 0-click landing into gameplay on CrazyGames (`?home=1` to inspect Home locally); no external links.
- **Desktop / CrazyGames 16:9:** wide 3-column layout (info + how-to | game column | Run Status + Daily/Endless/Settings/Home shortcuts), HUD Home button on every layout, one-time mouse/keyboard hint, `min(420px, 60dvh)` card for short landscape iframes.
- **Mobile:** hold-anywhere touch, safe areas, short-screen compact layout, auto-pause/resume on visibility, rotate hint only on touch phones in landscape (`body.touch-device`), DPR cap 2, idle overlay skip, small favicon + apple-touch icon.
- **Self-contained assets:** fonts (Fredoka, Nunito, Titan One) are self-hosted (`assets/fonts/*.woff2`); the only external request is the CrazyGames SDK script.

## Local Run & QA
```bash
node --test tests/*.test.mjs
python tools/serve.py 8196
# web mode (Home):
#   http://127.0.0.1:8196/?v=19
# CrazyGames simulator (auto-lands in gameplay, mock SDK):
#   http://127.0.0.1:8196/?cg=1&v=19
#   QA params: &home=1  &muteAudio=true  &mobile=0
```
Wide layout QA: open the page inside an iframe of a standard CrazyGames size (e.g. 1280×720, 1366×768, 1920×1080, 1077×606) with `?cg=1&mobile=0&v=19`; short landscape sizes (907×510) use the widened centered card.
In the mock simulator: `window.CrazyGames.SDK.__calls` lists SDK lifecycle calls (`init`, `loadingStart`, `loadingStop`, `gameplayStart`, `gameplayStop`, `happytime`) and `window.CrazyGames.SDK.game.__setMute(true)` toggles CG mute. Cloud save is stored under `localStorage['cg:quarantinecut-player-v1']` (mock Data module). `window.__acreDebug.platformInfo()` reports `{ cg, mock, mobile, muted, gameplayOn }`; `__acreDebug.getPlayer()` / `flushSave()` inspect and flush saves.
Version bump helper: `node tools/bump-version.mjs 19 20`.

## Releasing (cache busting)
GitHub Pages / any CDN caches files ~10 min, so every deploy must bump the version in ALL places:
1. `index.html`: `?v=NN` on style.css / popups.css / app.mjs, `favicon/apple-icon` query and the `V = 'NN'` guard.
2. `version.json`: `{"v":NN}` (in-page guard reloads stale tabs).
3. Every module import + levels JSON fetch (`?v=NN` in `*.mjs`, `core/*.mjs`) so fresh HTML never mixes with cached old modules.

## CrazyGames submission
See `QUARANTINE_CUT_CRAZYGAMES_SPEC.md` for the full plan and `submission/SUBMISSION.md` for the ready-to-upload package:
- `submission/covers/` — cover-landscape-1920x1080.png, cover-portrait-800x1200.png, cover-square-800x800.png
- `submission/videos/` — preview-landscape-1920x1080.mp4 (17.4 s), preview-portrait-1080x1620.mp4 (16.4 s), silent, cover as opening frame
- `submission/screenshots/` — 5 landscape 1920×1080 + 3 portrait 1080×1620
- `dist/quarantine-cut-crazygames-v19.zip` — 41 runtime files, 0.73 MB uncompressed / 0.54 MB zipped

No ads are integrated anywhere; the game can go through Basic Launch (ads disabled by CrazyGames) and Full Launch (ads simply remain absent — the SDK integration for lifecycle/mute/data still satisfies Full requirements). Regenerate assets with `tools/render-covers.mjs`, `tools/capture-shots.mjs`, `tools/make-trailer.mjs both`, `tools/build-package.py`.

Main branch (`main`) still hosts the original Acre by Acre H5 on GitHub Pages — untouched by changes on this branch.
