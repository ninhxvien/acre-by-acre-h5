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
| HUD skip `>>|` + AD badge | Removed |
| Storage key | `quarantinecut-player-v1` |
| Icons | New `assets/favicon-64.png` + `assets/apple-touch-icon.png` (virus cut by laser slash) |

No external links, no app-store links, no purchases, no cross-promo, **no advertising anywhere** (no banner / midgame / rewarded video, no ad badges, no ad buttons) → satisfies CrazyGames PEGI-12 / originality rules.
Internal identifier names (`createAcreSim`, `loadAcreDataset`, `__acreDebug`) intentionally unchanged to keep the diff small.

## 2. Platform adapter (`platform.mjs`)

- `createPlatform()` modes:
  - `web` — non-CG hosts (GitHub Pages/local): everything is a safe no-op.
  - `cg` — on `*.crazygames.com` / `*.crazygames.dev`: uses `window.CrazyGames.SDK` loaded by the `<head>` tag (`index.html` loads `https://sdk.crazygames.com/crazygames-sdk-v3.js`; `platform.mjs` re-injects once only if the tag failed) and awaits `SDK.init()`.
  - `mock` — local QA simulator: `?cg=1` (no network, replaces `window.CrazyGames` with a mock). Extra params: `&muteAudio=true`, `&mobile=0`, `&home=1`.
- SDK v3 calls wired:
  - `SDK.game.loadingStart()` at boot → `loadingStop()` when first screen/gameplay is ready.
  - `SDK.game.gameplayStart()` / `gameplayStop()` on real gameplay transitions (level start, revive, settings close→resume; win/lose popup; settings open; home). Never on tab focus changes (CG handles that).
  - `SDK.game.happytime()` on Daily Challenge clear.
  - Mute: reads `SDK.game.settings.muteAudio` + `SDK.game.addSettingsChangeListener` → `audio.setMuted()` (silences SFX + BGM without touching user toggles).
  - System info: `SDK.game.getSystemInfo()` → `platform.isMobile()` drives `body.touch-device` (SDK-based device detection, not `ontouchstart`).
  - Cloud save: `SDK.data.getItem/setItem` with localStorage fallback. `cloud-save.mjs` merges cloud + local on boot (newest `updatedAt` wins; local progress migrates to the Data module on first CrazyGames boot); saves go to both stores, debounced 400 ms and flushed on win / pagehide / tab hide.
- **No advertising code:** `platform.mjs` has no ad module wrappers, mock SDK exposes no `ad`, and there are zero banner/midgame/rewarded calls or ad-related UI in the build.
- Boot loader `#boot-load` (logo + spinner + tip) shows while SDK init + `levels-100.json` load.

## 3. Landing flow

- CrazyGames (`platform.isCG()`): **0-click landing** — boots straight into the player's next campaign level (`?home=1` escapes to Home for QA). Home opens from Settings → HOME.
- Web build (`main`-style hosts): Home screen as before.
- `?level=N` direct link still works everywhere.

## 4. Status (v19 on this branch: P0 + P1 + P2 + P3 done — ready to submit)

- [x] Branch `quarantine-cut`, new name/title/logo/favicon/apple-icon, virus fiction texts, storage key.
- [x] Removed every ad-related element: ADS badge, HUD skip-AD button, NO ADS popup & settings row, `noAds` player setting, ad CSS and all ad code/mocks.
- [x] Real CrazyGames SDK v3 loaded via `<head>` script tag + `platform.mjs` adapter (3 modes) + boot loader + loading/gameplay/happytime hooks + mute sync + cloud save.
- [x] 0-click landing on CG mode; Home hidden unless `?home=1`/web.
- [x] Rotate hint gated to `body.touch-device` (desktop 16:9 iframes never show it).
- [x] P1 wide desktop layout + side panels + HUD Home button + desktop input hint + resized card mode for short landscape iframes.
- [x] P2 cloud save (`cloud-save.mjs` merge + `SDK.data` sync + migration) and "MUTED BY CRAZYGAMES" Settings hint with live mute updates.
- [x] P3 covers (3 sizes), preview videos (landscape 1920×1080 + portrait 1080×1620), screenshots, metadata (`submission/SUBMISSION.md`) and upload zip `dist/quarantine-cut-crazygames-v19.zip`.
- [x] Fonts self-hosted (`assets/fonts/*.woff2`) — the only external request left is the CrazyGames SDK script.
- [x] Tests: `tests/platform.test.mjs`, `tests/cloud-save.test.mjs`, `tests/acre-sim.test.mjs`, `tests/template-state.test.mjs` — 28/28 pass.

## 5. Remaining phases

### P1 — Portal layout (16:9 desktop + tablet) — DONE (v17)
- **Wide layout** (`(min-width: 900px) and (min-height: 560px) and (min-aspect-ratio: 1/1)`) for CrazyGames desktop/tablet iframes (`1077×606, 1216×684, 1280×720, 1366×768, 1536×864, 1920×1080, 1080×607`): 3-column grid = left info panel (brand, how-to steps, controls) + center game column (max 500px: HUD, board, hint, combo meter) + right panel (live Run Status: level, zones cleared, daily streak, best combo; quick buttons Daily Outbreak / Endless / Settings / Home).
- **Small landscape iframes** (`907×510, 821×462`, h < 560): centered phone-style card widened to `min(420px, 60dvh)` so the board stays large; phone-portrait & narrow windows keep the rounded card layout.
- **HUD Home button** (`#hud-home`, top-left of the play HUD on every layout) → 1-click back to Home (Daily/Endless/Campaign pills), also used by the side panels.
- **Desktop input hint** (`#input-hint`): non-blocking pill "Hold Left Click or Space to draw your laser line", shown once on first non-touch play (hidden on touch devices, localStorage `qc_input_hint_seen`, auto-dismiss 7s or on first press).
- QA at 1280×720, 1920×1080, 1366×768, 1077×606, 907×510: side-panel buttons (Daily popup, Endless notice, Settings, Home), HUD Home, gameplayStart/Stop sequence, 0 console errors.

### P2 — Full Launch SDK extras (cloud save, mute polish — NO ads) — DONE (v18)
- **Cloud save (`cloud-save.mjs`):** `mergeSaves(localRaw, cloudRaw)` is pure/headless-tested. Newest `updatedAt` wins; ties prefer more completed levels. On CrazyGames boot (`?cg=1` locally), `platform.cloudGet('quarantinecut-player-v1')` → merge → write back local if cloud won, upload local if missing/stale (existing localStorage progress migrates into `SDK.data`). `persist()` stamps `updatedAt`, saves locally and debounces `platform.cloudSet` by 400 ms; `handleWin` / Daily clear flush immediately; `pagehide` and hidden `visibilitychange` flush too. Data module key = `quarantinecut-player-v1` (same as local key). If `SDK.data` throws (`dataModuleDisabled`), platform falls back to localStorage and the game keeps saving locally.
- **Mute polish:** `audio.setMuted()` stays synced with `SDK.game.settings.muteAudio` via `addSettingsChangeListener`; Settings shows a gold "MUTED BY CRAZYGAMES" pill and dims the MUSIC/AUDIO/VIBRATE rows while muted, updating live if CrazyGames toggles mute while the popup is open (listener cleaned up on close / panel switch).
- **No ads:** this build intentionally integrates no banner, midgame or rewarded ads. Flows never depend on ads (CONTINUE revive is always free; no ad buttons anywhere). The SDK integration still covers Full Launch lifecycle + mute + data requirements.

### P3 — Submission package — DONE (v19)
- **Covers** (`submission/covers/`, generated by `tools/cover.html` + `tools/render-covers.mjs`): landscape 1920×1080, portrait 800×1200, square 800×800 — identical neon arena / laser slash / virus cast, only the title "QUARANTINE CUT" on the artwork (CG cover rules: no taglines, badges, borders or store icons).
- **Preview videos** (`submission/videos/`, generated by `tools/make-trailer.mjs` using CDP screencast + ffmpeg): `preview-landscape-1920x1080.mp4` (30 fps, 17.4 s) and `preview-portrait-1080x1620.mp4` (30 fps, 16.4 s), H.264, **silent**, opening frame = matching cover, no cursor / black bars / promotional text. Sequence: cover → Level 60 petal cuts combo x6 → Daily Outbreak splash + Stair Field cut (ULTRA!) → Level 33 ZONE CLEAR + Home → cover.
- **Screenshots** (`submission/screenshots/`): 5 landscape 1920×1080 (action, combo 73%, daily calendar, ZONE CLEAR, Home) + 3 portrait 1080×1620 (action, daily field, ZONE CLEAR), all real in-game captures.
- **Metadata** (`submission/SUBMISSION.md`): title, tagline, short + long descriptions, controls, tags, PEGI 12 notes, Data module / Progress Save toggle instructions, orientation, upload checklist + QA evidence.
- **Zip** (`dist/quarantine-cut-crazygames-v19.zip`, built by `tools/build-package.py`): 41 runtime files, 0.73 MB uncompressed / 0.54 MB zipped — excludes `Video/`, `tools/`, `tests/`, `mockup/`, `submission/`, `dist/`, `*.md`, `_qa*`, legacy Acre by Acre art/JSON and `splash.js`. Extracted-zip QA: web Home, CG auto-land, lifecycle calls, mute hint, cloud save, mobile portrait, only external request = CrazyGames SDK, 0 errors / 0 failed requests.
- **Next (manual, on Developer Portal):** upload zip + covers + videos + screenshots, enable Data module / Progress Save, run Preview QA, submit **Basic Launch** (7–21 days / ≥500 plays) → monitor playtime, retention, conversion, CTR → update to **Full Launch** when invited (SDK already fully integrated; ad-free by design).

## 6. Release checklist (this branch)
- Bump version: `node tools/bump-version.mjs <old> <new>` (updates `index.html`, `version.json`, all module imports & tests).
- `node --test tests/*.test.mjs` all green (28 tests).
- Local QA: `/?v=NN` (web/Home) and `/?cg=1&v=NN` (CG simulator: auto-land, hooks in `CrazyGames.SDK.__calls`, mute sync via `CrazyGames.SDK.game.__setMute(true)`).
- Rebuild submission assets if UI/gameplay changed: `tools/render-covers.mjs`, `tools/capture-shots.mjs`, `tools/make-trailer.mjs both`, then `python tools/build-package.py`.
