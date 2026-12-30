# WINDOW 07 — 14+ Weapons, IP Gadgets, Ballistics & Loot System (7-Hour Mission)

- **Window ID**: `w07`
- **Branch**: `work/w07-weapons-combat`
- **Worktree**: `.worktrees/w07-weapons-combat`
- **Exclusive Write Zone**: `src/modules/w07-weapons-combat/**`, `tests/w07-weapons-combat/**`, `docs/reports/w07-report.md`

## Mission Goal
Build an exhilarating, tactile **Fortnite gunplay + 喜羊羊与灰太狼 super-gadget combat sandbox**! Implement all 14 weapons/gadgets from `WeaponId` in `src/contracts/types.ts`, attach crisp 3D procedural weapon models to character `rightHandSocket`, deliver crisp hitscan + ballistic projectile combat, headshot crits, explosions, status effects, floating 3D/screen damage numbers, glowing rarity-colored loot drops, and openable treasure chests across 青青草原!

## Full 14-Item Arsenal (`WeaponId`)
1. `harvest_pan` — **灰太狼平底锅** (Melee harvest tool + right-click/timed bullet-deflect spark + hilarious *CLANG* knockback!)
2. `grassland_ar` — **草原突击步枪** (Crisp automatic hitscan rifle with first-shot accuracy & bloom)
3. `wool_pump_shotgun` — **绵羊泵动霰弹枪** (8-pellet devastating close-range burst + high headshot crit)
4. `breeze_smg` — **疾风冲锋枪** (High fire-rate shredder for builds & CQB)
5. `bell_sniper` — **金铃狙击步枪** (High-velocity ballistic round with slight drop, massive 2.5x headshot!)
6. `radish_rpg` — **萝卜火箭炮** (Spinning glowing carrot-rocket projectile with smoke trail & radial blast destroying builds + knockback!)
7. `wolf_minigun` — **狼堡加特林** (Spin-up barrel rotation + hail of tracers)
8. `bubble_freeze_gun` — **慢羊羊泡泡冻结枪** (Fires iridescent cryo-bubbles that slow/encase targets in translucent ice!)
9. `wind_shock_grenade` — **风铃震荡手雷** (Bouncing grenade that blasts combatants skyward + smashes through walls without self-damage — awesome Fortnite impulse-jumping!)
10. `gravity_bomb` — **重力反转炸弹** (Creates a 5s glowing low-gravity vortex sphere pulling/floating nearby players & bots!)
11. `grapple_launcher` — **草原抓钩枪** (Fires grapple anchor line — coordinates with W05 via `weapon:fired`!)
12. `grass_medkit` — **青草急救包** (Channeled heal restoring +75 HP)
13. `clover_shield_potion` — **四叶草护盾药水** (Restores +50 Shield with cyan glow particles)
14. `grass_cake` — **青草蛋糕** (Fast instant bite restoring +25 HP & +25 Shield!)

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Complete Weapon Catalog, Rarity Scaling & 5-Slot Hotbar Inventory
- Split `src/modules/w07-weapons-combat/` into `weaponCatalog.ts`, `weaponModels.ts`, `inventoryManager.ts`, `ballistics.ts`, `combatVfx.ts`, `lootChests.ts`, `index.ts`.
- Define all 14 `WeaponDef` entries + rarity multipliers (`common` 1.0x → `legendary` 1.32x, color coded grey/green/blue/purple/gold).
- Manage 6-slot loadout per combatant (Slot 1: `harvest_pan` + Slots 2–6 weapons/consumables), `1`–`6` & Mouse Wheel switching, `R` reload with reload timer, and `G` quick gadget throw.

### M2 (Hour 1–2.5): Procedural 3D Weapon Models Attached to `rightHandSocket`
- Build distinct stylized 3D meshes for all 14 items (iron frying pan with red handle, scoped sniper, carrot-shaped RPG rocket, spinning 6-barrel minigun, translucent bubble blaster, glowing shield potion flask, layered green grass cake!) mounted cleanly onto `rig.rightHandSocket` with kickback recoil animation!

### M3 (Hour 2.5–4): Hybrid Hitscan + Ballistics, Headshot Detection & Shield/HP Resolution
- Accurate combatant hit detection (capsule body + upper head sphere for `isHeadshot = true`!).
- Shield absorbs damage before HP; emits `combat:damage`, `audio:play` (`hitmarker` / `headshot`), and when HP ≤ 0 sets `alive = false`, increments killer's `kills`, and emits `combat:eliminated` + `audio:play: 'elimination'`!
- Ballistic projectile simulation for `bell_sniper`, `radish_rpg`, `bubble_freeze_gun`, `wind_shock_grenade`, `gravity_bomb` with gravity arc, detonation on impact/fuse, radial `combat:explosion` event, and impulse knockback!

### M4 (Hour 4–5.2): High-Impact Combat VFX (Tracers, Muzzle Flashes, Explosions & Ice/Gravity Zones)
- Pooled glowing bullet tracer streaks, muzzle flash bursts, impact sparks/wood chips, expanding stylized cartoon explosion fireballs & shockwave rings, cryo-bubble freeze shell around frozen targets, and floating purple gravity vortex dome!

### M5 (Hour 5.2–6.2): World Loot Drops, Glowing Treasure Chests & Supply Crates
- Populate golden glowing **青青草原宝箱 (Loot Chests)** at every `ctx.lootAnchors` with `tier === 'chest'` (populated by W02/W03) and floating rotating rarity-beam floor pickups at `tier === 'floor'`.
- Pressing `KeyE` near a chest opens its lid with sparkling fountain animation, ejecting 1 weapon + 1 consumable + ammo/materials + emits `chest:opened` & `audio:play: 'chest_open'`!
- Listen to `supply:drop` (from W09) to drop legendary loot when opened, and `sandbox:command` (`spawn_weapon`) to grant/spawn any requested weapon instantly!

### M6 (Hour 6.2–7): Combat Verification & Unit Tests
- Tests in `tests/w07-weapons-combat/`: all 14 weapon defs valid, rarity damage scaling, shield-before-HP damage + elimination event, RPG explosion damaging nearby builds & combatants, reload/ammo consumption (and `infiniteAmmo` override), chest opening spawning loot.
- Run `npm run verify:window -- w07` and complete `docs/reports/w07-report.md`.
