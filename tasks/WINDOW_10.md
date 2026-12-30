# WINDOW 10 — Stylized HUD, Menus, Interactive Map, Procedural Audio & QA (7-Hour Mission)

- **Window ID**: `w10`
- **Branch**: `work/w10-hud-audio-qa`
- **Worktree**: `.worktrees/w10-hud-audio-qa`
- **Exclusive Write Zone**: `src/modules/w10-hud-audio-qa/**`, `tests/w10-hud-audio-qa/**`, `docs/reports/w10-report.md`

## Mission Goal
Give **青青草原大乱斗** an unforgettable, crisp, joyful **AAA-indie presentation**:
1. **Stylized Fortnite-Inspired UI & HUD** (injected cleanly into `ctx.hudRoot` with scoped CSS): Main Lobby overlay (pick any of the 9 Sheep/Wolf characters + Battle Royale / TDM / Unlimited Sandbox mode), dynamic Combat HUD (HP & Shield bars, 6-slot Rarity Weapon Hotbar, Wood/Stone/Metal counters, Build Piece & Edit Mode HUD, dynamic expanding Crosshair + Hitmarker/Headshot flash + Directional Damage Arc, Killfeed, Alive/Storm/Score top bar, Vehicle Speedometer, Toast banners, Victory/Defeat summary screen!).
2. **Real-Time 2D Canvas Minimap & `M`-Key Fullscreen Tactical Map**: Renders 青青草原 terrain contours, Qingqing River, all 8 labeled POIs (羊村, 狼堡, etc.), Storm Current & Next Safe Zone circles, Player arrow, Supply Drops, and Teammate/TDM Beacons — click on fullscreen map to drop a tactical Ping!
3. **`B`-Key Creative Sandbox Toolbox Drawer**: One-click UI emitting `sandbox:command` for teleporting to any POI, swapping among all 9 characters, spawning any of the 14 weapons or 2 vehicles, spawning Sheep/Wolf AI squads, toggling God Mode / Infinite Mats / Gravity / Time-of-Day slider, spawning instant Fortnite prefabs, and Copy/Paste Blueprint JSON!
4. **100% Procedural Web Audio Synthesizer (`audioEngine.ts`)**: Zero external audio files — crisp synthesized SFX for EVERY `AudioEventId` (AR/Shotgun/SMG/Sniper/RPG/Minigun/Freeze gunshots, hilarious resonant frying-pan *CLANG!*, footsteps per surface, build wood/stone/metal placement/edit/break, glider wind, explosions, shield drink, victory fanfare) + toggleable adaptive synth Grassland/Combat BGM!
5. **QA & Polish Tools (`qaOverlay.ts`)**: `F3` live performance monitor (FPS sparkline, draw calls, triangles, entity count, collider count) + `F4` Photo-Mode Free-Cam!

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Scoped Design System, Main Menu & Mode/Character Selector
- Split `src/modules/w10-hud-audio-qa/` into `styles.ts`, `mainMenu.ts`, `combatHud.ts`, `minimap.ts`, `sandboxDrawer.ts`, `audioEngine.ts`, `qaOverlay.ts`, `index.ts`.
- Inject clean scoped `<style id="w10-hud-styles">` with vibrant Fortnite-inspired skewed badges, crisp Chinese+English typography, smooth transitions, and `pointer-events` discipline so gameplay mouse-look is never blocked when menus are closed!
- Build Start/Pause Menu: interactive 9-character card selector (faction badges + signature colors), 3-mode selector (大逃杀 / 羊狼团竞 / 无限自由沙盒), Volume/Mute & Mouse Sensitivity sliders, Controls quick-reference!

### M2 (Hour 1–2.5): Dynamic Combat HUD, Hotbars & Juicy Hit Feedback
- Top-right: Alive counter, Kills badge, Storm timer/phase pill, TDM Sheep-vs-Wolf score bar.
- Bottom-left: Crisp layered Shield (cyan) & Health (green) bars with smooth damage-trail animation.
- Bottom-right: Wood / Stone / Metal material counters + Build-piece icon row (`Z/X/C/V`) + 6-slot Weapon Hotbar highlighting active slot & rarity border color + ammo readout!
- Center: Dynamic crosshair (expands on `weapon:fired`, flashes white X on `hitmarker`, gold/red burst on `headshot`!), directional red damage arc, floating killfeed (top-right), and animated center toast banner!

### M3 (Hour 2.5–4): Real-Time Canvas Minimap & `M`-Key Fullscreen Tactical Map
- Render terrain elevation & biome tint + Qingqing River onto an offscreen cached 2D `<canvas>` once at startup using `sampleTerrainHeight` & `sampleBiome` from `@contracts/index` (instant crisp map with zero runtime cost!).
- Composite live Storm ring (purple shaded outside + white next-zone circle), labeled POIs (`羊村`, `狼堡`, etc.), Supply Drop icons, player directional cone, and clicked tactical ping markers onto top-right corner Minimap AND toggleable `M`-key Fullscreen Map!

### M4 (Hour 4–5.2): `B`-Key High-Freedom Sandbox Creative Toolbox
- Sleek slide-in drawer (`B` key, auto-releases pointer lock while open) giving instant 1-click access to EVERY `SandboxCommand`:
  - Teleport buttons for all 8 POIs (`羊村`, `狼堡`, `大风车农场`, `悬崖瞭望台`, etc.)
  - 9 Character instant swap pills
  - 14 Weapon & Gadget instant grant grid
  - Vehicle spawners (羊村装甲越野车 / 灰太狼蒸汽飞车)
  - AI Squad spawner (pick character & faction, spawn 1/5, clear bots)
  - Building Prefab spawners (`1×1堡垒`, `斜坡冲锋`, `羊村碉堡`) & JSON Blueprint modal
  - Live toggles & sliders: God Mode, Infinite Mats/Ammo, Gravity (`0.25x–2.0x`), Time of Day (`0h–24h`)!

### M5 (Hour 5.2–6.2): Procedural Web Audio Engine & Adaptive BGM
- Build a rock-solid Web Audio API synthesizer gracefully guarded for headless/jsdom environments (`typeof AudioContext !== 'undefined'`), unlocked on first user gesture.
- Craft distinct procedural patches for ALL 26 `AudioEventId`s (filtered noise bursts, metallic FM bell/pan clang, low-pass sub-boom explosions, wooden clacks, airy glider noise, ascending victory arpeggio) + optional light upbeat grassland chiptune/marimba BGM loop!

### M6 (Hour 6.2–7): QA Overlay (`F3`/`F4`), Victory Screen & Unit Tests
- Victory Royale ("大吉大利，青青草原第一！") & Defeat summary overlay with Kills, Time Survived, Play Again / Back to Menu buttons.
- `F3` FPS/DrawCalls/Triangles/Entities HUD + `F4` Photo Mode toggle (hides HUD for clean screenshots).
- Write thorough jsdom tests in `tests/w10-hud-audio-qa/`:
  - HUD mounts cleanly into `hudRoot` without throwing in jsdom.
  - Emitting `combat:eliminated`, `combat:damage`, `match:end`, `hud:toast`, `audio:play` updates DOM/state cleanly.
  - Sandbox drawer buttons emit the exact expected `sandbox:command` payloads.
  - Audio engine handles missing `AudioContext` gracefully and respects mute/volume controls.
- Run `npm run verify:window -- w10` and write `docs/reports/w10-report.md`.
