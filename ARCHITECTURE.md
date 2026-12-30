# ARCHITECTURE.md — Green Grassland Royale (青青草原大乱斗)

## 1. System Topology

```
index.html + src/app/main.ts
        │
        ▼
  GameApp (FROZEN) ──► WorldContext (FROZEN: Scene, Camera, Renderer, EventBus, CollisionRegistry, InputManager)
        │
        ▼
  ModuleBootstrap (FROZEN init order)
    ├── W01: World Terrain, River, Biome Foliage & Day/Night Atmosphere
    ├── W02: Goat Village (羊村) Full 3D Architecture & Props
    ├── W03: Wolf Castle (狼堡) & 5 Secondary Grassland Landmarks
    ├── W04: 9 Iconic Characters 3D Models, Rigging & Animation State Machine
    ├── W06: Fortnite Free Building, Grid Editing, Structural Collapse & Harvesting
    ├── W07: 14+ Weapons, IP Gadgets, Ballistics, Explosions & Loot Chests
    ├── W05: 3rd-Person Fortnite Controller, Mobility Gadgets & Drivable Vehicles
    ├── W08: Smart Sheep/Wolf AI Bots (Nav, Combat, Panic-Building, Squad Tactics)
    ├── W09: Game Modes (BR Storm/Airship, TDM, Unlimited Sandbox) & Net Protocol
    └── W10: Stylized HUD/Menus, Interactive Map, Procedural Web Audio & QA Overlay
```

## 2. World Coordinate Map (`1000m × 1000m`)

```
                       N (-Z = -500)
          ┌───────────────────────────────────────┐
          │         Cliff Observatory             │
          │          (-30, y=30, -285)            │
          │                                       │
          │   [羊村 Goat Village]      [蘑菇营地]   │
          │   (-170, y=8, -110)     (185,10,-190) │
          │       (W02)                 (W03)     │
W (-500)  │                  ~~~ River ~~~        │  E (+500)
          │         [中央草坪]  [河畔集市]          │
          │        (-35,4,20)  (30,3,-15)         │
          │                                       │
          │   [大风车农场]           [狼堡 Castle]  │
          │  (-230,12,175)         (210,22,165)   │
          │     (W03)                 (W03)       │
          │               [狼族前哨]               │
          │              (50,14,260)              │
          └───────────────────────────────────────┘
                       S (+Z = +500)
```

## 3. Inter-Module Communication Patterns

1. **Direct Service Calls (`ctx.services.*`)**:
   - Always use optional chaining (`ctx.services.building?.placePiece(...)`) so each module remains resilient in headless unit tests.
2. **Spatial & World Registries (shared on `ctx`)**:
   - `ctx.collisions`: Register static buildings (`building_static`), destructible props (`destructible_prop`), player builds (`building_player`), and vehicles (`vehicle`).
   - `ctx.lootAnchors`: W02 & W03 push floor/chest/vehicle spawn anchors; W07 & W09 spawn chests/loot/vehicles at those exact coordinates.
   - `ctx.ziplineAnchors` & `ctx.launchPads`: W01/W02/W03 push tactical ziplines & jump pads; W05 activates them when the player interacts or steps on them.
   - `ctx.combatants`: Shared live state map for local player (`player-local`) and all AI bots (`bot-*`).
3. **Typed EventBus (`ctx.events`)**:
   - Combat: `weapon:fired`, `combat:damage`, `combat:eliminated`, `combat:explosion`
   - Building: `build:placed`, `build:edited`, `build:destroyed`, `harvest:gained`
   - Match & Sandbox: `match:start`, `match:snapshot`, `match:end`, `storm:updated`, `supply:drop`, `sandbox:command`
   - Feedback: `audio:play`, `camera:shake`, `hud:toast`, `debug:metrics`

## 4. Keybind Reservation Table (Avoid Input Collisions)

| Owner | Reserved Keys / Mouse | Purpose |
| :--- | :--- | :--- |
| **W05 (Player & Mobility)** | `WASD`, `Space`, `Shift`, `Alt` / `Ctrl` (crouch/slide), `E` (interact/vehicle/zipline), `Right-Click` (ADS), `H` (shoulder swap), `J` (jetpack/boost) | Movement, camera, vehicles, mobility |
| **W06 (Building)** | `Q` (toggle build mode), `Z` (Wall), `X` (Floor), `C` (Ramp), `V` (Roof), `T` (cycle Wood/Stone/Metal), `F` (edit piece), `R` (rotate piece while in build mode), `Left-Click` (place in build mode) | Fortnite building & grid editing |
| **W07 (Weapons)** | `1`–`6` + `Mouse Wheel` (hotbar slots), `Left-Click` (fire/harvest in combat mode), `R` (reload in combat mode), `G` (quick grenade/gadget) | Combat, weapons & harvesting |
| **W09 (Modes)** | `Space` during `airship_drop` phase (eject from airship) | Battle Royale airship drop |
| **W10 (HUD & QA)** | `M` (fullscreen map), `B` (Sandbox Creative Toolbox), `Tab` (scoreboard/inventory), `Esc` (pause menu), `F3` (perf/debug overlay), `F4` (photo free-cam) | UI overlays & debug |

## 5. Post-Sprint Integration

After all 10 windows finish their 7-hour runs:
1. Run `npm run worktree:status` to confirm all 10 branches have clean commits.
2. Run `npm run worktree:merge` to automatically create `integration/v1`, merge all 10 `work/w01..w10` branches (expected: **0 conflicts**), run full `tsc --noEmit`, `vitest`, and `vite build`.
3. Launch `npm run dev` to playtest the complete 青青草原大乱斗!
