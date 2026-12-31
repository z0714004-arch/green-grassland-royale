# Window 04 Report — 9 Iconic Characters 3D Models, Rigging & Animations

- **Window ID**: `w04`
- **Branch**: `work/w04-characters`
- **Exclusive Directories**: `src/modules/w04-characters/**`, `tests/w04-characters/**`, `docs/reports/w04-report.md`
- **Status**: All Milestones **M1–M6** Complete & Verified (100% PASS)

---

## 1. Architecture & File Breakdown

| File | Responsibility |
| :--- | :--- |
| `src/modules/w04-characters/resourcePool.ts` | Module-level `BufferGeometry` pool (`getSharedGeometry`), shared stylized PBR materials (`getW04Material`), and per-instance `InstanceMaterialTracker` for isolated hit-flash/glow/shield disposal. |
| `src/modules/w04-characters/rigSkeleton.ts` | Articulated hierarchical humanoid-cartoon rig (`rigRoot -> hips -> spine -> chest -> neck -> head`, full L/R arm & leg chains, `tailBase -> tailTip`, `leftEarBone`/`rightEarBone`, `crestBone`), nested gameplay sockets (`rightHandSocket`, `backSocket`, `headSocket`), `gliderAnchor`, `buildTabletGroup`, `knockedStarsGroup`, and translucent `shieldAuraMesh`. |
| `src/modules/w04-characters/faceTextures.ts` | Cached 256×256 procedural `CanvasTexture` expressive cartoon face generator for all 9 characters with graceful headless/jsdom 2D-context guard and exported `paintCharacterFace()` renderer. |
| `src/modules/w04-characters/sheepModels.ts` | Procedural 3D anatomy, wool puffs, curved segmented horns, floppy ears, curved face plates, footwear, and iconic signature props for all 6 sheep characters. |
| `src/modules/w04-characters/wolfModels.ts` | Procedural 3D lupine torso, projecting 3D snouts, upright pointed ears, 2-segment bushy tails, wolf boots, and iconic signature props for all 3 wolf characters. |
| `src/modules/w04-characters/accessoriesAndGliders.ts` | Faction-themed 3D Gliders (Sheep Windmill-Cloud Glider with spinning 4-blade propellers; Wolf Mechanical Bat-Wing Glider with pulsing exhaust pipes & rotating brass gear) + unique 3D Back-Blings for all 9 characters. |
| `src/modules/w04-characters/animationController.ts` | Zero-allocation 17-state procedural animation state machine with smooth exponential damping, secondary motion (ears, tails, hair swirl, wisdom grass glow), glider deployment, build blueprint tablet, knocked dazed stars, hit-flash decay, and shield/low-HP feedback. |
| `src/modules/w04-characters/index.ts` | `createCharacterRig` factory and `createW04CharactersModule()` registering `ctx.services.characters`, listening to `combat:damage` for automatic hit-flash feedback, and syncing combatant shield/HP aura state. |
| `tests/w04-characters/characters.test.ts` | Comprehensive Vitest unit & integration test suite covering all 9 characters, nested sockets, all 17 animation states, procedural face painter, gliders, hit-flash isolation, and 36-rig stress/disposal leak checks. |

---

## 2. Complete 9-Character Model Showcase

### Sheep Faction (羊村)
1. **喜羊羊 (`xiyangyang`, scale `1.00`)**: Fluffy snow-white multi-puff wool crown, front swirl curl on `crestBone`, cream curved horns, sky-blue neck ribbon with flowing tails + gleaming golden bell (`铃铛`), red-and-white aerodynamic speed sneakers, **Aero Wing Pack** back-bling, confident anime eyes & grin.
2. **美羊羊 (`meiyangyang`, scale `0.96`)**: Delicate pastel wool curls, curved pink horns with sculpted twin rosy ribbon bows, pink knitted neck scarf with hanging tail, fluffy-cuffed pink boots, **Rosy Ribbon Bow-Pack** back-bling, fluttery lashes & sparkling rosy cheeks.
3. **懒羊羊 (`lanyangyang`, scale `0.94`)**: Adorable chubby torso/hip silhouette, iconic 3-tier swirled soft-serve ice-cream tuft ("便便头") with secondary bounce on `crestBone`, bright yellow bib with clover/star emblem, yellow booties, **Snack Pillow Pack** back-bling, sleepy half-lidded eyes & `ω` smile.
4. **沸羊羊 (`feiyangyang`, scale `1.06`)**: Warm tanned cocoa wool/skin tone, broader athletic shoulders, sky-blue forehead sweatband + matching forearm wristbands, sporty orange collar trim & high-top sneakers, **Athletic Barbell Sports Pack** back-bling, thick angled eyebrows & nose bandage.
5. **暖羊羊 (`nuanyangyang`, scale `1.12`)**: Taller warm-hearted silhouette, fluffy wool bangs with rosy bow, diagonal golden crossbody strap with sculpted 3D crimson **Heart Shoulder-Bag**, warm coral boots, **Heart Ribbon Back-Charm**, gentle lashes & open cheerful smile.
6. **慢羊羊 (`manyangyang`, scale `0.95`)**: Wise elder village chief with 3D round golden spectacles & translucent lenses, bushy multi-puff white beard, white lab-coat vest with golden buttons, sprouting green **智慧草 (wisdom grass)** on `crestBone` that sways and glows bright emerald when aiming/building/shooting/celebrating, **Alchemist Mini Potion Backpack** with glowing flasks.

### Wolf Faction (狼堡)
7. **灰太狼 (`huitailang`, scale `1.12`)**: Lean slate-grey lupine build, projecting snout & bushy 2-segment tail, unmistakable **notched left wolf ear**, **patched orange-yellow flat cap (补丁破帽)** with stitched brown patch & curved brim, 3D + painted cheek scar & cheeky white fang, purple-grey scarf, tattered dark-slate vest with jagged hem & brass buckles, **Mini Invention Tool Kit** back-bling.
8. **红太狼 (`hongtailang`, scale `1.10`)**: Tall regal wolf silhouette, gleaming **5-point metallic golden crown (皇冠)** studded with ruby gems, **flowing crimson royal robe** with dramatic high collar & plush snow-white fur shoulder wrap and hem, crimson royal boots, **Crimson Capelet Clasp** back-bling, dramatic glam winged lashes & crimson lipstick smirk.
9. **小灰灰 (`xiaohuihui`, scale `0.82`)**: Compact adorable wolf cub proportions with expressive oversized head and upright fluffy ears, forehead cub fur tuft, **sky-blue striped knotted scarf**, bouncy cub tail, **Starry Cub Backpack**, giant sparkling puppy-wolf eyes.

---

## 3. Faction Gliders & 17-State Animation System

- **Gliders** (attached to `gliderAnchor`, smoothly scaling in on `setGliderVisible(true)`):
  - **Sheep — 羊村风车云朵滑翔翼**: Layered sculpted cloud wings, sky-blue spar, gold trapeze & hanging bell charm, and twin 4-blade wingtip windmill propellers that spin continuously while gliding.
  - **Wolf — 灰太狼机械蝙蝠飞翼**: Riveted iron skeletal bat wings with scalloped crimson/plum canvas panels, spinning central brass gear hub, and twin rear exhaust pipes with pulsing ember flames.
- **17 Procedural Animation States**: `idle`, `walk`, `run`, `sprint`, `jump`, `fall`, `glide`, `crouch`, `slide`, `aim`, `shoot`, `reload`, `harvest`, `build` (reveals glowing holographic blueprint tablet in left hand), `emote` (Fortnite dance hops & arm pumps), `knocked` (dazed collapse with orbiting golden stars), and `victory` (celebratory jump & wave).
- **Performance & Memory Safety**:
  - Zero per-frame object allocations inside `update(dt)`.
  - All `BufferGeometry` objects, `CanvasTexture` face maps, and static stylized materials are cached and reused across instances — spawning 36 simultaneous characters creates **0 additional geometries** after the 9 character archetypes warm the pool.
  - Per-instance flash/glow/shield materials are tracked in `InstanceMaterialTracker` and cleanly disposed in `dispose()` without mutating or corrupting shared caches.

---

## 4. Verification Results

- **Ownership Guard**: `0` forbidden files touched (verified on clean commit).
- **TypeScript Strict (`tsc --noEmit`)**: `0` errors (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`).
- **Vitest (`npm test`)**: **13/13 tests passed** (`tests/w04-characters/characters.test.ts`: 8 tests; `tests/core/contracts.test.ts`: 5 tests).
- **Vite Production Build (`vite build`)**: Passed cleanly.
