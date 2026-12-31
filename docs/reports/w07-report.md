# Window 07 (w07) Implementation Report — Weapons, IP Gadgets, Ballistics & Loot System

- **Window ID**: `w07`
- **Branch**: `work/w07-weapons-combat`
- **Status**: All M1–M6 Milestones Complete & Verified

## 1. Module Architecture (`src/modules/w07-weapons-combat/`)

| File | Responsibility |
| :--- | :--- |
| `weaponCatalog.ts` | Complete 14-item `WeaponDef` catalog, 5-tier rarity scaling (`common` 1.0x -> `legendary` 1.32x, reload speed scaling, color palettes), audio mapping, and weighted floor/chest/supply loot tables. |
| `inventoryManager.ts` | 6-slot hotbar loadout per combatant (Slot 1 reserved for `harvest_pan` + Slots 2–6 weapons/gadgets/consumables), `1`–`6` & mouse wheel switching, `R` reload timer, `G` quick gadget lookup, timed right-click pan deflect window, channeled & instant consumables, and `combatant.meta` HUD sync. |
| `weaponModels.ts` | Stylized procedural 3D cartoon-PBR meshes for all 14 items with shared `getStylizedMaterial` materials, rarity accent trims, `muzzleAnchor`, 6-barrel rotating `spinnerGroup` on `wolf_minigun`, `rig.rightHandSocket` mounting, recoil kickback, pan swing, and deflect guard poses. |
| `ballistics.ts` | Hybrid hitscan + ballistic projectile engine: upright capsule body + upper head-sphere headshot detection, cover occlusion via `ctx.collisions.raycast`, shield-before-HP damage resolution, elimination & kill attribution, `harvest_pan` harvesting + bullet/projectile deflect, RPG radial blast against builds & combatants, cryo-bubble freeze slow, zero-damage shockwave launching, 5s low-gravity vortex zones, and grapple anchor impulse pulling. |
| `combatVfx.ts` | Pooled zero-allocation-hot-loop VFX: 48 glowing bullet tracers, 24 crossed-plane muzzle flashes, 72 ballistic impact sparks, 16 expanding cartoon explosions with shockwave rings, translucent cryo-bubble freeze shells, rotating purple low-gravity vortex domes, grapple tether beams, and pooled screen-projected floating damage/heal/`CLANG!` numbers. |
| `lootChests.ts` | Golden **青青草原宝箱** treasure chests at `ctx.lootAnchors` (`tier: 'chest'`), floating rotating rarity-beam floor pickups (`tier: 'floor'`), parachuting legendary supply crates (`supply:drop`), `KeyE` chest opening fountain (1 weapon + 1 consumable + ammo/materials), floor pickup interaction, and `[E]` HUD prompt. |
| `index.ts` | Registers `ctx.services.weapons`, wires `supply:drop`, `sandbox:command` (`spawn_weapon`), `player:characterChanged`, and `match:start` events, and coordinates per-frame input and subsystem updates. |

## 2. Full 14-Item Arsenal Implemented

1. `harvest_pan` (**灰太狼平底锅**) — Melee knockback *CLANG!*, prop/build harvesting (`harvest:gained`), and right-click timed bullet/projectile deflect.
2. `grassland_ar` (**草原突击步枪**) — Automatic hitscan rifle with first-shot ADS accuracy and dynamic bloom.
3. `wool_pump_shotgun` (**绵羊泵动霰弹枪**) — 8-pellet spread burst with 1.85x headshot multiplier and knockback.
4. `breeze_smg` (**疾风冲锋枪**) — High fire-rate (11.5/s) CQB and build shredder.
5. `bell_sniper` (**金铃狙击步枪**) — High-velocity ballistic round (`175 m/s`, gravity drop) with 2.5x headshot crit.
6. `radish_rpg` (**萝卜火箭炮**) — Spinning glowing carrot-rocket with smoke puffs and 7.5m radial blast destroying nearby builds (`damagePiece`) & launching combatants.
7. `wolf_minigun` (**狼堡加特林**) — 6-barrel rotating spinner assembly (`minigun-barrel-spinner`) with high-volume crimson tracers.
8. `bubble_freeze_gun` (**慢羊羊泡泡冻结枪**) — Fires translucent cryo-bubbles that encase victims in ice shells and slow movement by 65% for 3.5s.
9. `wind_shock_grenade` (**风铃震荡手雷**) — Bouncing grenade launching all nearby combatants skyward with zero HP/shield damage while smashing player builds (`launch:triggered`).
10. `gravity_bomb` (**重力反转炸弹**) — Detonates into a 5-second glowing purple low-gravity vortex dome lifting nearby combatants.
11. `grapple_launcher` (**草原抓钩枪**) — Fires a taut grapple tether beam and launches the shooter toward the hit anchor (`weapon:fired` + `launch:triggered`).
12. `grass_medkit` (**青草急救包**) — Channeled heal (2.6s) restoring +75 HP.
13. `clover_shield_potion` (**四叶草护盾药水**) — Channeled drink (1.5s) restoring +50 Shield with cyan sparkle bursts.
14. `grass_cake` (**青草蛋糕**) — Instant bite restoring +25 HP & +25 Shield.

## 3. Inter-Module Integration Notes

- **W02 / W03**: Automatically consumes all `ctx.lootAnchors` (`chest`, `floor`, `supply`), including anchors pushed after init.
- **W04**: Mounts 3D weapons onto `rig.rightHandSocket`, triggers `rig.triggerHitFlash()` on damage, and re-attaches automatically on `player:characterChanged`.
- **W05**: Respects `isBuildingMode`, uses `ctx.services.player?.applyExternalImpulse(...)` for knockback/shock/gravity/grapple impulses, and emits `weapon:fired` / `launch:triggered`.
- **W06**: Damages `building_player` colliders via `ctx.services.building?.damagePiece(...)`, respects `KeyR` ownership in build mode, and grants materials via `harvest:gained`.
- **W09 / W10**: Handles `supply:drop`, `sandbox:command` (`spawn_weapon`), `match:start`, `sandboxSettings.infiniteAmmo` & `godMode`, and publishes live slot/ammo/reload/status metadata on `combatant.meta` for HUD rendering.

## 4. Verification Summary

- **Ownership Guard**: Passed (0 forbidden files touched).
- **TypeScript Strict Check** (`tsc --noEmit`): Passed with 0 errors.
- **Vitest Suite**: 13/13 tests passed (5 frozen contract tests + 8 comprehensive W07 tests covering M1–M5).
- **Vite Production Build**: Passed cleanly.
