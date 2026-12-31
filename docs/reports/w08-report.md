# Window 08 (w08) Engineering Report — Smart AI Bots (`work/w08-ai-bots`)

## Summary
Implemented the complete M1–M6 autonomous AI combatant system for **Green Grassland Royale (青青草原大乱斗)** strictly inside the W08 write zone (`src/modules/w08-ai-bots/**`, `tests/w08-ai-bots/**`, `docs/reports/w08-report.md`).

All 9 iconic Sheep & Wolf characters (`CHARACTER_ROSTER`) now drop, loot, navigate across all 8 POIs and river bridges, strafe/jump in gunfights, **panic-build Fortnite defensive walls, ramps, and 1×1 bunkers when shot at**, heal behind cover, rotate inside the shrinking storm ring, and scale cleanly to 32+ concurrent combatants at 60 FPS.

---

## Implemented Modules (`src/modules/w08-ai-bots/`)

| File | Responsibility |
| :--- | :--- |
| `aiTypes.ts` | Internal AI state machine types, personality profile schema, waypoint graph nodes, threat memory records, scheduler & respawn queue types, and simulation metrics. |
| `navGraph.ts` | 35-node `GrasslandNavGraph` connecting all 8 `POI_ZONES`, Goat Village & Wolf Castle sub-sites, 3 Qingqing River bridges/crossings, and meadow transit corridors; A* pathfinding, safe-zone node selection, solid-only raycasting (`raycastSolid`), 3-feeler local raycast obstacle avoidance + low-obstacle vault/auto-jump, and stuck-recovery jumping + lateral detouring within `< 0.9s`. |
| `personalities.ts` | Vivid tactical profiles for all 6 archetypes (`skirmisher`, `rusher`, `camper`, `trapper`, `berserker`, `support`) and per-character overrides across all 9 characters (`xiyangyang`, `meiyangyang`, `lanyangyang`, `feiyangyang`, `nuanyangyang`, `manyangyang`, `huitailang`, `hongtailang`, `xiaohuihui`), plus distance-based weapon selection (`selectBestWeaponForDistance`). |
| `perception.ts` | Mode-aware hostility rules (`isHostileTarget` enforcing zero TDM friendly-fire), sightline cone + proximity awareness + `ctx.collisions` occlusion raycast, gunfire hearing (`weapon:fired`), and instant damage reflex (`combat:damage` → hit flash, turn-toward-attacker, urgent panic-build queue). |
| `tacticalBuilder.ts` | Reactive Fortnite panic-building (`executePanicBuild`) and aggressive ramp-rushing (`executeRampRush`) via `ctx.services.building?.placePiece(...)`. Supports `wall`, `wall_ramp`, `bunker_1x1` (3 walls + interior ramp for 慢羊羊/灰太狼), and `ramp_rush` (for 沸羊羊), with material preference, deduction, and `sandboxSettings.infiniteMaterials` support. |
| `behaviorTree.ts` | 8-tier hierarchical tactical behavior tree: (1) BR Glider Drop, (2) Reactive Panic-Build, (3) Storm Ring Inward Rotation, (4) Heal/Shield Behind Cover (`audio:play` `shield_drink`), (5) Personality-Driven Combat Engagement (velocity aim lead, jitter, burst cadence, friendly line-of-fire safety, strafing/jumping/crouch-ambush), (6) Loot & Supply Drop Seeking (`ctx.lootAnchors`, `supply:drop`), (7) TDM Faction Push & Support Escort, (8) POI Patrol. |
| `scheduler.ts` | Staggered AI Think Scheduler (`6` round-robin bot thinks/frame + immediate urgent damage-reflex fast-path) paired with smooth 60-FPS per-frame locomotion, horizontal solid collision resolution, gravity/gliding physics, terrain & world clamping, and `ICharacterRigInstance` transform/animation/glider sync. |
| `index.ts` | `createW08AIBotsModule()` implementing `IAIService` (`spawnBotsForMatch`, `spawnCustomBot`, `clearBots`, `getBotCount`), event subscriptions (`match:start`, `match:snapshot`, `storm:updated`, `weapon:fired`, `combat:damage`, `combat:eliminated`, `supply:drop`, `sandbox:command`), and clean `dispose()` teardown. |

---

## Verification & Performance Metrics

- **Verification Script**: `node scripts/verify-window.mjs w08` — **100% PASS**
  - Ownership Guard: **0 violations** (strictly within W08 allowed paths)
  - TypeScript Strict Check (`tsc --noEmit`): **0 errors**
  - Vitest Suite (`vitest run`): **17 / 17 tests passed** (12 W08 AI tests + 5 core contract tests)
  - Vite Production Build (`vite build`): **PASS**
- **32-Bot Stress Benchmark (Node/jsdom)**:
  - 60 simulated frames (1.0s game time) with **32 concurrent BR bots** completed in **~10 ms total (~0.17 ms/frame)** — well below the 1.5 ms/frame AI CPU budget.
- **Test Coverage (`tests/w08-ai-bots/aiBots.test.ts`)**:
  1. 8-POI waypoint graph connectivity, Goat Village ↔ Wolf Castle river-bridge A* routing, and storm safe-zone node selection.
  2. All 9 roster characters mapped cleanly to all 6 distinct AI personality archetypes.
  3. Mode-aware spawning across Battle Royale (airborne glider drop & landing), TDM (balanced Sheep vs Wolf), and Sandbox (`clear_bots`, `spawn_bot`).
  4. Zero TDM friendly-fire verification (including stray friendly damage guard) + hostile opposing-faction engagement.
  5. Storm-ring inward rotation when positioned outside `storm.currentRadius`.
  6. Reactive Fortnite panic-building (`building.placePiece`) on `combat:damage` with material deduction, plus zero-material guard.
  7. Stuck-recovery jumping & steering change within `< 1.5s` when boxed against solid wall colliders.
  8. Sightline occlusion raycast, behind-cover medkit + shield healing, BR chest loot pickup (`loot:picked` / `chest:opened`), and TDM 5s auto-respawn.
  9. Gunfire hearing (`weapon:fired`) turning reaction when shot behind a bot's FOV cone.
  10. Sandbox `botAutoRespawn` toggle (`false` vs `true`) and `infiniteMaterials` panic-building.
  11. Trapper 1×1 multi-piece bunker construction (3 walls + ramp) and `supply:drop` contestation.
  12. 32-bot concurrent staggered scheduler scaling & finite world-bounds stability.

---

## Integration Notes for Other Windows
- **W04 (`characters`)**: W08 creates/removes rigs via `ctx.services.characters`, updates `rig.root.position`, `rig.root.rotation.y`, `setAnimState`, `setGliderVisible`, and `triggerHitFlash` without double-calling `rig.update(dt)`.
- **W06 (`building`)**: Panic-building and ramp-rushing call `ctx.services.building?.placePiece(...)` with threat-aligned yaw and optional chaining for headless resilience.
- **W07 (`weapons`)**: Bots equip via `giveWeapon` and fire via `fireWeapon(botId, eyeOrigin, aimDir)` with velocity lead and human-like spread; gunfire hearing listens to `weapon:fired`, and damage reflexes listen to `combat:damage`.
- **W09 (`modes`)**: Consumes `match:start`, `match:snapshot`, `storm:updated`, `supply:drop`, and `sandbox:command` (`spawn_bot`, `clear_bots`, `botAutoRespawn`).
