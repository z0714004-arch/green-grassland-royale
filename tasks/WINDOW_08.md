# WINDOW 08 — Smart AI Bots: Sheep Squad & Wolf Pack Tactics (7-Hour Mission)

- **Window ID**: `w08`
- **Branch**: `work/w08-ai-bots`
- **Worktree**: `.worktrees/w08-ai-bots`
- **Exclusive Write Zone**: `src/modules/w08-ai-bots/**`, `tests/w08-ai-bots/**`, `docs/reports/w08-report.md`

## Mission Goal
Make 青青草原 feel ALIVE with **24–36 smart, hilarious, tactical AI combatants** (all 9 iconic Sheep & Wolf characters!) that play like real Fortnite players: dropping onto POIs, looting chests, rotating inside the shrinking storm ring, strafing & jumping in gunfights, **panic-building Fortnite defensive walls & ramps when shot at**, drinking shield potions behind cover, and fighting with distinct character personalities!

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): AI Brain Architecture & Spatial Waypoint Graph
- Split `src/modules/w08-ai-bots/` into `aiTypes.ts`, `navGraph.ts`, `perception.ts`, `behaviorTree.ts`, `tacticalBuilder.ts`, `personalities.ts`, `index.ts`.
- Build a lightweight navigation waypoint graph connecting all 8 `POI_ZONES`, river bridges, and open meadow paths + local raycast obstacle avoidance & auto-jump over low walls/slopes so bots never get stuck on Goat Village fences or Wolf Castle rocks!

### M2 (Hour 1–2.5): 6 Character Personality Archetypes & Perception System
- Map every `CHARACTER_ROSTER` archetype to vivid tactical behavior:
  - `skirmisher` (喜羊羊 / 小灰灰): Agile strafer, jumps often, flanks high ground.
  - `rusher` (沸羊羊): Aggressive shotgun/SMG pusher, builds ramp-rushes toward enemies!
  - `camper` (懒羊羊): Seeks cozy indoor cover/bushes, ambushes with sniper/AR, heals early.
  - `trapper` (慢羊羊 / 灰太狼): Builds fortified 1×1 bunkers, uses RPG / freeze gun / shock grenades!
  - `berserker` (红太狼): Relentless high-aggression pursuer with frying pan / SMG bursts!
  - `support` (美羊羊 / 暖羊羊): Sticks near faction teammates in TDM, focuses medium-range cover fire.
- Perception: sightline cone + raycast occlusion check against `ctx.collisions`, gunfire hearing (`weapon:fired` events), and damage reflex (`combat:damage` triggers instant turn-toward-attacker!).

### M3 (Hour 2.5–4): Reactive Fortnite Panic-Building & Combat Execution
- When an AI takes damage or engages in open terrain and has materials, trigger `tacticalBuilder`:
  - Instantly places a protective **Wall** facing the threat + optional **Ramp** behind it via `ctx.services.building?.placePiece(...)`!
- Smart weapon firing via `ctx.services.weapons?.fireWeapon(...)` with realistic human-like aim lead, distance-based weapon preference, burst cadence, and storm-damage awareness (bots sprint straight toward `storm.nextCenter` when near or outside the ring!).

### M4 (Hour 4–5.2): Loot Seeking, Healing & Mode-Aware Team Logic
- **Battle Royale**: Free-for-all (or Sheep/Wolf squads), bots drop from high altitude using gliders (`isGliding = true` → descend smoothly), seek nearby `ctx.lootAnchors`, upgrade weapons, rotate into safe zone, duel to the last survivor!
- **TDM (羊族 vs 狼族)**: Never target same `faction`; sheep bots defend/push from Goat Village toward River Market/Wolf Castle, wolf bots assault from Wolf Castle! Respawn dead bots cleanly after 5s!
- **Sandbox**: Support `sandbox:command` (`spawn_bot`, `clear_bots`) and `botAutoRespawn` toggle for live combat practice!

### M5 (Hour 5.2–6.2): Staggered AI Tick Scheduler & 60-FPS Scaling
- Stagger expensive perception/pathing updates across frames (e.g., 4–6 bots think per frame while all bots smoothly interpolate movement & animations every frame) so 32 simultaneous bots consume < 1.5ms CPU/frame!
- Smoothly update each bot's `ICharacterRigInstance` (`root.position`, `rotation.y`, `setAnimState`, `setGliderVisible`).

### M6 (Hour 6.2–7): AI Simulation Tests & Verification
- Tests in `tests/w08-ai-bots/`:
  - Spawning bots in BR, TDM, and Sandbox modes registers valid `CombatantState` entries.
  - TDM friendly-fire check: sheep bots never target sheep allies; wolf bots never target wolf allies.
  - Storm rotation test: bot outside `storm.currentRadius` steers inward toward `storm.currentCenter`.
  - Panic-build test: bot taking `combat:damage` invokes `building.placePiece` when materials > 0.
  - Stuck-recovery test: bot facing a wall changes steering/jumps within 1.5s.
- Run `npm run verify:window -- w08` and write `docs/reports/w08-report.md`.
