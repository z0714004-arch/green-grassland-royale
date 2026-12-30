# WINDOW 05 — Player Controller, 3rd-Person Camera & High-Freedom Mobility (7-Hour Mission)

- **Window ID**: `w05`
- **Branch**: `work/w05-player-mobility`
- **Worktree**: `.worktrees/w05-player-mobility`
- **Exclusive Write Zone**: `src/modules/w05-player-mobility/**`, `tests/w05-player-mobility/**`, `docs/reports/w05-report.md`

## Mission Goal
Deliver ultra-responsive, joyful **Fortnite-grade 3rd-person controls** AND **high-freedom mobility toys** across 青青草原: butter-smooth over-the-shoulder camera (shoulder swap, ADS zoom, collision spring-arm, recoil/explosion camera shake), capsule collision against terrain + static buildings + player-built ramps/floors, sprint/crouch/tactical slide/ledge mantle, **Glider redeploy**, **Grapple Hook physics swing**, **Launch Pads**, **Zipline riding**, **Jetpack**, and **2 fully drivable 3D vehicles** (**羊村装甲越野车** & **灰太狼蒸汽飞车**)!

## Reserved Controls (per `ARCHITECTURE.md`)
- `WASD` move, `Space` jump / double-tap air glider / exit zipline, `Shift` sprint, `ControlLeft`/`KeyC` (when not in build mode, or `AltLeft`) crouch & sprint-slide!
- `Right-Click` ADS zoom, `KeyH` swap camera shoulder (right ↔ left), `KeyE` interact (enter/exit vehicle, grab zipline, open nearby chest/pickup), `KeyJ` Jetpack boost burst (recharging fuel).
- Note: Keep `Q/Z/X/C/V/T/F` cleanly non-conflicting when `player.isBuildingMode === true` (W06 owns build keys; use `ControlLeft` / `AltLeft` for crouch/slide so `KeyC` never clashes with W06 Ramp!).

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Modular Physics Controller & Accurate Multi-Surface Collision
- Split `src/modules/w05-player-mobility/` into `cameraRig.ts`, `characterPhysics.ts`, `mobilityGadgets.ts`, `vehicleSystem.ts`, `vehicleModels.ts`, `index.ts`.
- Upgrade player physics from pure terrain height to **full 3D capsule-vs-AABB collision** against `ctx.collisions` (`building_static`, `building_player`, `destructible_prop`, `vehicle`) + `sampleTerrainHeight(x, z)`:
  - Smooth walking UP player-built ramps, Goat Village stairs, Wolf Castle stairs, and bridges!
  - Auto step-up for steps ≤ 0.65m and clean wall sliding without snagging!
  - River swimming/wading physics when `y < WATER_LEVEL`.

### M2 (Hour 1–2.2): Pro 3rd-Person Fortnite Camera Rig
- Over-the-shoulder camera with smooth `KeyH` left/right shoulder switching.
- Right-click **ADS (Aim Down Sights)** smooth FOV zoom (`68° -> 44°`), tighter shoulder offset, and aiming reticle alignment so bullets fired from camera center converge accurately onto crosshairs!
- **Spring-arm camera collision**: raycast from player head to desired camera pos against `ctx.collisions` so the camera NEVER clips behind walls or roofs inside Goat Village/Wolf Castle!
- Subscribe to `camera:shake` and `weapon:fired` events for juicy micro-recoil & explosion trauma shake.

### M3 (Hour 2.2–3.5): Tactical Movement — Sprint, Slide, Ledge Mantle & Glider
- **Sprint + Stamina bar** (or generous high-freedom stamina) with subtle FOV surge (`68° -> 75°`).
- **Tactical Slide**: pressing `ControlLeft` while sprinting launches a juicy downhill-boosted power slide with dust trail and `slide` animation!
- **Ledge Mantle / Vault**: pressing `Space` near a wall/ledge edge (1.0m–2.3m above feet with clear space on top) smoothly vaults the character onto the roof/balcony!
- **High-Freedom Glider Redeploy**: anytime > 3.5m above ground, press `Space` to open/close Glider (calls `rig.setGliderVisible(true)` and emits `player:gliderToggled` + `audio:play: 'glider_open'`), allowing effortless swooping from Wolf Castle or Cliff Observatory!

### M4 (Hour 3.5–5): Launch Pads, Ziplines, Jetpack & Grapple Hook
- **Launch Pads**: detect overlap with `ctx.launchPads` (populated by W01/W02/W03) -> catapult player skyward + auto-enable glider + emit `launch:triggered` & `audio:play: 'launch_pad'`.
- **Ziplines**: when near any `ctx.ziplineAnchors`, pressing `KeyE` latches player onto the cable, zipping swiftly end-to-end with sparks/lean and jump-off freedom at any moment!
- **Jetpack (`KeyJ`)**: rechargeable vertical/directional thrust pack with glowing exhaust puffs for creative vertical combat.
- **Grapple Hook integration**: when active weapon is `grapple_launcher` and player fires (`weapon:fired`), shoot a visible 3D rope to the raycast hit point and reel/swing the player dynamically toward it!

### M5 (Hour 5–6.2): 2 Drivable 3D Stylized Vehicles (羊村装甲越野车 & 灰太狼蒸汽飞车)
- Build detailed procedural 3D meshes for:
  1. **`sheep_buggy` (羊村装甲越野车)**: White-blue off-road buggy with spinning knobby wheels, roll cage, sheep-horn bumper, headlights, rear boost thruster!
  2. **`wolf_steam_car` (灰太狼蒸汽飞车)**: Dark-steel gothic roadster with giant copper boiler, puffing smokestack, spiked hubcaps, glowing purple nitro pipes!
- Implement `IPlayerService.spawnVehicle(kind, position)` + auto-spawn 4 starter vehicles at `ctx.lootAnchors` where `tier === 'vehicle'` (or fallback near Goat Village Gate & Wolf Castle Courtyard).
- Full arcade driving physics: `W/S` throttle/brake, `A/D` steer, `Shift` turbo nitro boost with flame exhaust, `Space` handbrake drift, `E` enter/exit seamlessly, vehicle chassis tilts on slopes & jumps off ramps!

### M6 (Hour 6.2–7): Integration Polish & Unit Tests
- Handle `sandbox:command` (`spawn_vehicle`) and external impulses (`applyExternalImpulse` from explosions/shock grenades).
- Write thorough unit tests in `tests/w05-player-mobility/`:
  - Capsule collision resolves floor/wall/ramp contact cleanly without falling through builds.
  - Camera spring-arm pulls in when obstructed by a wall collider.
  - Launch pad & zipline triggers produce expected velocity/position transitions.
  - Vehicle spawn, enter, accelerate, steer, and exit lifecycle works headlessly.
- Run `npm run verify:window -- w05` and write `docs/reports/w05-report.md`.
