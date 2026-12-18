# Quarantine Cut — CrazyGames Build Spec

Branch: `quarantine-cut` (forked from `main` = Acre by Acre H5, untouched).
Game: **Quarantine Cut** — tagline *"Draw the line. Cut them off. Claim the clean zone."*
Genre: arcade / area puzzle / territory (one-finger, portrait-first, also 16:9 desktop layout).

## 1. Rebrand & virus fiction

| Old (Acre by Acre) | New (Quarantine Cut) |
|---|---|
| Title `Acre by Acre — Neon Area Puzzle` | `Quarantine Cut — Neon Virus Arcade` |
| Logo "Acre by Acre" + ADS badge | "QUARANTINE CUT" SVG wordmark (cyan QUARANTINE, gold CUT, laser slash, virus particle, clean orb) — no ADS badge |
| Drifters / enemies | **Viruses** (same neon spiky particles: spiky, swirl, S-strain, pin, baton, crawler, web-spinner, cannon…) |
| Player orb + beam | **Antibody orb** + **sterile laser line** |
| Claimed area | **Clean zone** (claimed side); trapped viruses are **isolated/purged** → white ghost outlines |
| 3 droplets | 3 **antibodies** (same glossy droplets, label "Antibodies") |
| Win text | Level → **ZONE CLEAR!**, Daily final → **DAILY CLEAR!** |
| Daily splash | `DAILY OUTBREAK!!` + date `MM-DD` |
| Settings | MUSIC / AUDIO / VIBRATE, HOW TO PLAY, SUPPORT, HOME, RESTORE PURCHASES, `QUARANTINE CUT v1.0` (NO ADS row + popup removed) |
| HUD skip `>>|` + AD badge | Removed (no fake ad buttons on CrazyGames) |
| Storage key | `quarantinecut-player-v1` |
| Icons | New `assets/favicon-64.png` + `assets/apple-touch-icon.png` (virus cut by laser slash) |

No external links, no app-store links, no purchases, no cross-promo → satisfies CrazyGames PEGI-12 / originality rules.
Internal identifier names (`createAcreSim`, `loadAcreDataset`, `__acreDebug`) intentionally unchanged to keep the diff small.

## 2. Platform adapter (`platform.mjs`)

- `createPlatform()` modes:
  - `web` — non-CG hosts (GitHub Pages/local): everything is a safe no-op.
  - `cg` — on `*.crazygames.com` / `*.crazygames.dev`: injects `https://sdk.crazygames.com/crazygames-sdk-v3.js`, `await SDK.init()`.
  - `mock` — local QA simulator: `?cg=1` (no network). Extra params: `&muteAudio=true`, `&ad=finish|error|cooldown|disabled`, `&mobile=0`, `&home=1`.
- SDK v3 calls wired:
  - `SDK.game.loadingStart()` at boot → `loadingStop()` when first screen/gameplay is ready.
  - `SDK.game.gameplayStart()` / `gameplayStop()` on real gameplay transitions (level start, revive, settings close→resume; win/lose popup; settings open; home). Never on tab focus changes (CG handles that).
  - `SDK.game.happytime()` on Daily Challenge clear.
  - Mute: reads `SDK.game.settings.muteAudio` + `SDK.game.addSettingsChangeListener` → `audio.setMuted()` (silences SFX + BGM without touching user toggles).
  - Ads: `SDK.ad.requestAd('rewarded'|'midgame', { adStarted, adFinished, adError })` wrapped in promises; error codes (`adsDisabled`, `unfilled`, `adblock`, `adCooldown`, `other`) are surfaced, never thrown.
  - Cloud save: `SDK.data.getItem/setItem` with localStorage fallback (wired to player save in P2).
- Boot loader `#boot-load` (logo + spinner + tip) shows while SDK init + `levels-100.json` load.

## 3. Landing flow

- CrazyGames (`platform.isCG()`): **0-click landing** — boots straight into the player's next campaign level (`?home=1` escapes to Home for QA). Home opens from Settings → HOME.
- Web build (`main`-style hosts): Home screen as before.
- `?level=N` direct link still works everywhere.

## 4. P0 status (this branch, v15)

- [x] Branch `quarantine-cut`, new name/title/logo/favicon/apple-icon, virus fiction texts, storage key.
- [x] Remove ADS badge, HUD skip-AD button, NO ADS popup & settings row.
- [x] `platform.mjs` (3 modes) + boot loader + loading/gameplay/happytime hooks + mute sync + ad/cloud helpers.
- [x] 0-click landing on CG mode; Home hidden unless `?home=1`/web.
- [x] Rotate hint gated to `body.touch-device` (desktop 16:9 iframes never show it).
- [x] Tests: `tests/platform.test.mjs` (host detection, web no-ops, mock CG lifecycle/mute/ads/cloud), 19/19 pass.

## 5. Remaining phases

### P1 — Portal layout (16:9 desktop + mobile)
- Wide layout for desktop iframes (`907×510, 1216×684, 1366×768, 1920×1080`): center portrait board column + neon side panels (title/controls/how-to + daily/endless shortcuts) + HUD readable at DPR 1.
- Test all CG reference sizes (`800×450`, `1080×607` tablet, mobile portrait) + `?cg=1&home=1`.
- Mouse hold / Space hint for desktop (`Hold Left Click or Space`), first-run overlay (shown once, localStorage flag).
- Hide `/` orient locks properly: do not rely on `ontouchstart`; use `platform.isMobile()` (SDK `getSystemInfo`) — already the source for `body.touch-device`.

### P2 — Full Launch SDK (ads, cloud save, mute)
- **Rewarded CONTINUE** (out of antibodies): only in `cg` mode when `platform.adsSupported()`; button must say "WATCH AD · CONTINUE" with video icon, same size/color for "NO THANKS" (no delay/hiding), alternative free option (coins or 1 free revive per level), not offered on every death (cap e.g. 1 rewarded revive per level, reset on level change). `adFinished` → revive; `adError` → do NOT revive, show message or fall back to NO THANKS.
- **Midgame ads**: request after `handleWin` when leaving a cleared level (not on nav buttons), never combined with a rewarded ad, pause + mute triggered inside `adStarted` (not before request), unmute/resume on `adFinished`/`adError`; ignore `adCooldown`/`adsDisabled` silently.
- **Cloud save**: on boot `platform.cloudGet('quarantinecut-save')` → merge with local player (newest `updatedAt` wins), persist to both `savePlayer()` and `platform.cloudSet`.
- Audio during ads: `audio.setMuted(true)` in `adStarted`, restore in `adFinished`/`adError` (restore respects CG mute setting).
- QA: `?cg=1&ad=finish|error|cooldown|disabled`.

### P3 — Submission package
- Cover 16:9 (1280×720+) + square/thumbnail per Developer Portal, 3–5 screenshots, 15–30s trailer (combo, ULTRA!, virus purge, ZONE CLEAR!).
- Metadata: title `Quarantine Cut`, short + long description (keywords: area puzzle, territory, neon, virus, one finger, hyper casual), controls, tags (`Arcade`, `Puzzle`, `Casual`, `Neon`, `1 Player`, `Mobile`), orientation portrait (mobile), languages English.
- Zip: `index.html`, `*.mjs`, `*.css`, `version.json`, `core/levels-100.json`, `assets/*` (exclude `Video/`, `tools/`, `tests/`, `*.md`, `_qa*`). Check < 20 MB (currently ~1.3 MB → eligible for mobile homepage).
- Submit **Basic Launch** → 7–21 days / ≥500 plays, monitor avg playtime, retention, conversion, CTR → Full Launch integration (P2) when invited.

## 6. Release checklist (this branch)
- Bump version: `version.json` + `V = 'NN'` in `index.html` + every `?v=NN` in module imports & fetch (see README).
- `node --test tests/*.test.mjs` all green.
- Local QA: `/?v=NN` (web/Home) and `/?cg=1&v=NN` (CG simulator: auto-land, hooks in `CrazyGames.SDK.__calls`, mute sync via `CrazyGames.SDK.game.__setMute(true)`).
