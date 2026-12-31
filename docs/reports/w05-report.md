# Window 05 (w05) Completion Report — Player Controller, 3rd-Person Camera & High-Freedom Mobility

- **Window ID**: `w05`
- **Branch**: `work/w05-player-mobility`
- **Ownership Scope**: `src/modules/w05-player-mobility/**`, `tests/w05-player-mobility/**`, `docs/reports/w05-report.md`

## Completed Milestones (M1–M6)

### M1: Modular 3D Capsule Physics & Multi-Surface Collision (`characterPhysics.ts`)
- Full 3D capsule (`radius = 0.42m`, standing `1.85m`, crouch/slide `1.15m`) vs AABB collision against `ctx.collisions` (`building_static`, `building_player`, `destructible_prop`, `vehicle`) combined with `sampleTerrainHeight(x, z)`.
- **Smooth Ramp Traversal (`sampleRampHeight`)**: Supports player-built ramps (via `userData.kind === 'ramp'`, `slopeAxis`, or `ctx.services.building.getAllPieces()` lookup) so players walk and sprint seamlessly up/down sloped surfaces without snagging.
- **Auto Step-Up & Wall Sliding**: Automatically steps up curbs/stairs `<= 0.65m` when headroom is clear, blocks taller ledges cleanly, and projects horizontal velocity onto collision tangents for snag-free wall sliding.
- **River Wading & Swimming**: Detects `WATER_LEVEL` submersion with wading drag, swimming buoyancy float, splashdown dampening, and jump-out-of-water recovery.
- **Material-Aware Footsteps**: Emits `footstep_grass`, `footstep_wood`, `footstep_stone`, and `footstep_metal` audio events scaled by stride and stance.

### M2: Pro 3rd-Person Fortnite Camera Rig (`cameraRig.ts`)
- Over-the-shoulder camera with smooth `KeyH` left/right shoulder swap.
- **Right-Click ADS Zoom**: Smoothly narrows FOV (`68° -> 44°`), tightens spring-arm distance (`6.0m -> 2.85m`) and shoulder offset (`1.15m -> 0.78m`), sets `player.isAiming`, and computes crosshair-converged aiming rays (`computeAimDirection`) so shots from the character muzzle converge accurately onto the center reticle.
- **Spring-Arm Wall Collision**: Raycasts from the character pivot to desired camera position against occluding colliders (skipping characters/triggers/water/own vehicle) with rapid pull-in and terrain floor guarding so the camera never clips inside walls or roofs.
- **Trauma Shake & Recoil**: Handles `camera:shake`, per-weapon recoil kicks on `weapon:fired`, and distance-attenuated explosion shake on `combat:explosion`.
- **Dynamic Speed FOV**: Scales smoothly for sprint (`75°`), slide/jetpack/zipline boost (`80°`), and vehicle turbo (`82°`).

### M3: Tactical Movement — Sprint, Slide, Ledge Mantle & Glider (`characterPhysics.ts`)
- **Sprint & Stamina (`ShiftLeft`/`ShiftRight`)**: Recharging stamina (`100` max) with sprint FOV surge and sandbox-friendly consumption.
- **Crouch & Downhill Power Slide (`ControlLeft`/`AltLeft`)**: Preserves `KeyC` exclusively for W06 Ramp; sliding while sprinting launches a dust-trailing power slide accelerated by downhill terrain normals (`sampleTerrainNormal`) with slide-jump momentum boost.
- **Ledge Mantle / Vault (`Space`)**: Detects climbable ledges (`1.0m–2.3m` above feet with clear top headroom) and smoothly vaults the character onto roofs and balconies.
- **High-Freedom Glider Redeploy (`Space` in air)**: Anytime `>= 3.5m` above ground, toggles glider with `rig.setGliderVisible`, `player:gliderToggled`, and `audio:play: 'glider_open'`.

### M4: Launch Pads, Ziplines, Jetpack & Grapple Hook (`mobilityGadgets.ts`)
- **Launch Pads**: Detects overlap with `ctx.launchPads`, catapults skyward, auto-enables Glider, emits `launch:triggered`, `audio:play: 'launch_pad'`, and camera shake (renders glowing energy pads and seeds fallback pads only if none exist).
- **Ziplines**: Syncs procedural 3D steel cables, end pylons, and glowing pulley rings for all `ctx.ziplineAnchors`; `KeyE` latches and rides at `21.5 m/s` with trolley sparks, while `Space` jumps off with carry momentum.
- **Jetpack (`KeyJ`)**: Rechargeable vertical/directional thruster with pooled glowing exhaust puffs and rapid ground recharge.
- **Grapple Hook**: Listens to `weapon:fired` for `grapple_launcher`, raycasts colliders + terrain hills up to `54m`, renders a live 3D energy cable & claw tip, and reels/swings the player dynamically with early `Space` sling-vault release.

### M5: 2 Drivable 3D Procedural Vehicles (`vehicleModels.ts`, `vehicleSystem.ts`)
- **`sheep_buggy` (羊村装甲越野车)**: White/sky-blue armored chassis, yellow tubular roll cage, curved sheep-horn front bullbar, glowing headlights/taillights, rear spoiler, dual boost thrusters with animated flame cones, and 4 articulated knobby wheels (front 2 steer, all 4 spin).
- **`wolf_steam_car` (灰太狼蒸汽飞车)**: Dark-steel & crimson gothic armor, pressurized copper boiler with brass bands, angled smokestack, wolf-fang grille, glowing purple nitro pipes, dual rear cannons with purple boost flames, and 4 spiked-hubcap wheels.
- **Full Driving & Lifecycle**: Auto-spawns 4 starter vehicles (preferring `ctx.lootAnchors` with `tier === 'vehicle'`, falling back to Goat Village Gate/Plaza and Wolf Castle Courtyard/Drawbridge), `KeyE` enter/exit with obstructed-exit safety checks, `W/S` throttle/brake, `A/D` steer, `Shift` turbo nitro, `Space` handbrake drift, slope alignment, ramp jumping, high-speed structure ramming, and safe driver ejection on destruction.

### M6: Integration & Verification (`index.ts`, `tests/w05-player-mobility/*`)
- Full `IPlayerService` implementation (`getPlayerId`, `teleport`, `setCharacter`, `spawnVehicle`, `applyExternalImpulse`).
- EventBus integration for `sandbox:command` (`spawn_vehicle`), `camera:shake`, `weapon:fired`, `combat:damage` (knockback), `combat:explosion` (radial knockback + shake), and `match:start`.
- Exposes live mobility telemetry in `player.meta` (`stamina`, `jetpackFuel`, `isCrouching`, `isSliding`, `isSwimming`, `isZiplining`, `isGrappling`, `vehicleSpeedKmh`, `vehicleNitro`, `interactPrompt`) for W10 HUD consumption.
- Zero per-frame `THREE.Vector3` / `THREE.Material` allocations in hot update loops; shared materials via `getStylizedMaterial` and complete resource cleanup in `dispose()`.

## Verification Summary
- **Ownership Guard**: 0 violations (strictly within `src/modules/w05-player-mobility/**`, `tests/w05-player-mobility/**`, `docs/reports/w05-report.md`).
- **TypeScript (`tsc --noEmit`)**: 0 errors under strict mode.
- **Vitest**: 14/14 passing across 3 test suites (9 W05 unit/integration tests + 5 core contract tests).
- **Production Build (`vite build`)**: Built cleanly (`dist/assets/index-*.js`, ~2.1s).
