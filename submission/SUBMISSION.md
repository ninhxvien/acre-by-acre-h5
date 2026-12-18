# Quarantine Cut — CrazyGames Submission Package (v19)

Ad-free HTML5 build with the official **CrazyGames HTML5 SDK v3** (lifecycle, mute, system info, cloud save).
Everything needed to submit the game is in this folder + `../dist/quarantine-cut-crazygames-v19.zip`.

## 1. Upload files

| Requirement | File | Spec |
|---|---|---|
| Game build (HTML5 zip) | `../dist/quarantine-cut-crazygames-v19.zip` | 41 files, 0.73 MB uncompressed / 0.54 MB zipped, 100% relative paths |
| Cover — landscape | `covers/cover-landscape-1920x1080.png` | 16:9, 1920×1080, PNG |
| Cover — portrait | `covers/cover-portrait-800x1200.png` | 2:3, 800×1200, PNG |
| Cover — square | `covers/cover-square-800x800.png` | 1:1, 800×800, PNG |
| Preview video — landscape | `videos/preview-landscape-1920x1080.mp4` | 1920×1080, 30 fps, 17.4 s, H.264, **no audio**, 2.3 MB |
| Preview video — portrait | `videos/preview-portrait-1080x1620.mp4` | 1080×1620 (2:3), 30 fps, 16.4 s, H.264, **no audio**, 2.1 MB |
| Screenshots (landscape) | `screenshots/landscape-01-action.png` … `landscape-05-home.png` | 1920×1080, 5 images |
| Screenshots (portrait) | `screenshots/portrait-01-action.png` … `portrait-03-clear.png` | 1080×1620, 3 images |

Covers: only the game title "QUARANTINE CUT" appears on the artwork (no taglines, badges, borders or store icons); all three sizes share the same neon arena / laser slash / cartoon virus visual.
Preview videos: silent, no cursor, no black screens or black bars, no promotional text; the first frame of each video is its matching static cover.

Screenshot list:
- `landscape-01-action.png` — Level 33 (VERY HARD), laser cutting the tree arena, 24%, "HUGE!"
- `landscape-02-combo.png` — Level 33 at 73%, purged virus ghosts, "HUGE! COMBO x3"
- `landscape-03-daily-calendar.png` — Daily Challenge calendar with today highlighted
- `landscape-04-clear.png` — "ZONE CLEAR!" 100% win moment
- `landscape-05-home.png` — Home (Level 34, Daily Challenge, Endless locked at Lv 51)
- `portrait-01-action.png` — mobile portrait action, 49%, "NICE! COMBO x4"
- `portrait-02-daily-play.png` — Daily 12-18, Stair Field, 36% mid-cut
- `portrait-03-clear.png` — mobile portrait "ZONE CLEAR!" win moment

## 2. Developer Portal metadata

- **Title:** Quarantine Cut
- **Tagline:** Draw the line. Cut them off. Claim the clean zone.
- **Short description:** Hold to fire a laser line across the neon arena. Slice it in two, claim the clean zone, trap and purge the viruses, and sterilize 90% of the arena to clear the level!
- **Long description:**
  > Quarantine Cut is a fast one-finger neon arcade puzzle. An antibody orb patrols the border of an infected arena. Hold to fire a sterile laser line straight across the zone — when the line reaches the far border, the arena is cut in two and the clean side joins your territory. Every virus trapped inside the claimed zone is isolated and purged in a flash.
  >
  > Slice wisely: if a virus touches your laser mid-cut you lose one of your three antibodies. Sterilize 90% of the arena to clear the level!
  >
  > • 100 handcrafted levels with 100+ neon shapes, from simple squares to the Hex Vault, with HARD / VERY HARD / NIGHTMARE badges
  > • Daily Outbreak — a fresh 3-field challenge every day with a calendar and streak
  > • Endless Mode (unlocks at Level 51)
  > • Combo chains with HUGE! / GREAT! / ULTRA! callouts, purged-virus ghost outlines, juicy neon VFX and an original soundtrack
  > • One-finger portrait play on mobile and a dedicated 16:9 desktop layout with side panels
  > • Instant load (under 1 MB), cloud save through CrazyGames, no ads
- **Controls:**
  - Desktop: Hold **Left Click** or **Space** to draw the laser line inward; release early to retract. The antibody orb patrols the border automatically. Mouse/touchpad and keyboard only.
  - Mobile / tablet: Touch and hold anywhere on the arena to draw the line; release to retract.
- **Category / tags:** Arcade, Puzzle, Casual · area puzzle, territory, neon, virus, one finger, hyper casual, 1 player, mobile
- **Devices:** Desktop, Mobile, Tablet (pure Canvas 2D + DOM, runs on 4 GB Chromebooks, Chrome/Edge/Safari)
- **Orientation:** Portrait on mobile; landscape is fully supported on desktop/tablet (16:9 wide layout). If the portal asks for a single mobile orientation, choose **Portrait**.
- **Languages:** English
- **Age rating:** PEGI 12 — arcade virus-popping only, no blood/gore, no chat or user content, no purchases, no external links
- **Monetization / Ads:** **None.** No banner, midgame or rewarded ads are integrated or referenced anywhere (ad-free build). CONTINUE revive is always free. The SDK integration still covers Full Launch lifecycle, mute and cloud save requirements.
- **Multiplayer / In-game purchases:** No / No
- **Progress save (Dashboard toggle):** Select **“Yes, using the Data Module from the CrazyGames SDK”** — the game calls `SDK.data.getItem/setItem` with key `quarantinecut-player-v1` and falls back to localStorage only if the Data module is disabled. Progress, settings, daily streak and coins are saved; newest save wins on boot; existing localStorage progress is migrated on first CrazyGames launch.
- **External requests:** only `https://sdk.crazygames.com/crazygames-sdk-v3.js` (loaded in `<head>`, awaited with `SDK.init()`). Fonts (Fredoka, Nunito, Titan One), audio and images are self-hosted in the zip.
- **Landing flow:** CrazyGames players land **directly in gameplay** (0 clicks) on their next campaign level, with a boot loader while `SDK.init()` and the level set load. Home is reachable from the HUD Home button and Settings → HOME. Web builds (non-CG hosts) still open on Home.

### SDK v3 calls used
- `SDK.init()` during boot loader
- `SDK.game.loadingStart()` → `loadingStop()` on first ready screen
- `SDK.game.gameplayStart()` / `gameplayStop()` on real gameplay transitions only (level start, win/lose popup, settings open/close, home, revive) — never on tab focus changes
- `SDK.game.happytime()` on Daily Challenge clear
- `SDK.game.settings.muteAudio` + `SDK.game.addSettingsChangeListener()` → audio muted, Settings shows “MUTED BY CRAZYGAMES”
- `SDK.game.getSystemInfo()` → device detection (`platform.isMobile()` drives the touch layout)
- `SDK.data.getItem()` / `setItem()` → cloud save

## 3. Submission steps

1. Create the game in the CrazyGames Developer Portal (title **Quarantine Cut**).
2. Upload `../dist/quarantine-cut-crazygames-v19.zip` (or unpack-free HTML5 upload).
3. Upload the 3 covers, the 2 preview videos and the screenshots above.
4. Fill in the metadata; enable the **Data module / Progress Save** toggle; set orientation to portrait (with landscape supported).
5. Run the Portal **Preview / QA tool**:
   - new player lands straight in Level 1 gameplay;
   - `gameplayStart` fires after `loadingStop`; settings open/close toggles `gameplayStop`/`gameplayStart`;
   - CrazyGames mute switch silences audio and shows “MUTED BY CRAZYGAMES”;
   - progress survives reload and syncs through the Data module;
   - mobile viewport is playable in portrait with touch-hold; desktop 16:9 sizes show the wide layout with no overlap.
6. Submit **Basic Launch** (7–21 days, ≥ 500 plays, ads disabled by CrazyGames). Watch average playtime, retention, gameplay conversion and CTR.
7. When invited to **Full Launch**, upload the same v19 zip (SDK is already fully integrated: direct landing, lifecycle, mute, Data module) — no ads are needed, the build is intentionally ad-free.

## 4. QA evidence (v19)

- Unit tests: `node --test tests/*.test.mjs` → 28/28 pass (sim rules, flow state, player, platform adapter, cloud-save merge).
- Zip extracted and served fresh: web mode opens Home; `?cg=1` lands directly in Level 1; SDK calls `init → loadingStop → gameplayStart`; settings mute hint and cloud save round-trip verified; mobile 432×648 uses the touch portrait layout; **0 console errors, 0 failed requests**, only external request is the CrazyGames SDK script.
- Wide layout checked at 1920×1080, 1366×768, 1280×720, 1077×606, 907×510; mobile portrait checked at 1080×1620.
- Build size: 0.73 MB uncompressed (well under the 20 MB mobile-homepage limit), 41 files (limit 1500).

## 5. Regenerating assets

Run from the `acre-by-acre/` folder with `python tools/serve.py 8196` running:

```bash
node tools/render-covers.mjs             # submission/covers/*.png  (uses tools/cover.html)
node tools/capture-shots.mjs             # submission/screenshots/*.png
node tools/make-trailer.mjs both         # submission/videos/*.mp4  (needs ffmpeg on PATH)
python tools/build-package.py            # dist/quarantine-cut-crazygames-v<NN>.zip
node tools/bump-version.mjs 19 20        # bump cache-busting version everywhere
```
