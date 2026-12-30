# WINDOW 04 — 9 Iconic Characters 3D Models, Rigging & Animations (7-Hour Mission)

- **Window ID**: `w04`
- **Branch**: `work/w04-characters`
- **Worktree**: `.worktrees/w04-characters`
- **Exclusive Write Zone**: `src/modules/w04-characters/**`, `tests/w04-characters/**`, `docs/reports/w04-report.md`

## Mission Goal
Bring the beloved cast of **喜羊羊与灰太狼** to life in crisp, expressive, immediately recognizable 3D! Build high-craft procedural 3D character models, articulated hierarchical skeletons, expressive CanvasTexture faces, signature accessories/back-blings/gliders, and a silky-smooth Fortnite-style procedural animation state machine for ALL 9 characters in `CHARACTER_ROSTER`:
1. **喜羊羊 (xiyangyang)** — Fluffy white wool hair puff with signature swirl curl, rounded sheep horns, sky-blue neck ribbon + gleaming golden bell (铃铛), red-white speed sneakers!
2. **美羊羊 (meiyangyang)** — Rosy pink twin bows on curved horns, delicate wool curls, pink scarf & boots, eyelashes & rosy cheeks!
3. **懒羊羊 (lanyangyang)** — Iconic swirled soft-serve ice-cream tuft ("便便头") on top of head, chubby cute silhouette, yellow bib with star/clover emblem!
4. **沸羊羊 (feiyangyang)** — Tanned/warm-brown wool skin tone, athletic broader shoulders, sky-blue sweatband/wristbands, energetic fierce eyebrows, sporty sneakers!
5. **暖羊羊 (nuanyangyang)** — Taller warm-hearted build, red/pink heart shoulder-bag/bow, fluffy wool bangs, cheerful expression!
6. **慢羊羊 (manyangyang)** — Wise elder village chief: round spectacles (眼镜), bushy white beard, iconic sprouting green **智慧草 (wisdom grass leaf)** on top of head that sways/glows when aiming or thinking, lab-coat vest!
7. **灰太狼 (huitailang)** — Lean lupine silhouette, pointy wolf ears (one notched!), iconic **patched orange-yellow flat cap (补丁破帽)**, facial scar across left cheek, bushy tail, purple-grey scarf, tattered vest!
8. **红太狼 (hongtailang)** — Tall regal wolf silhouette, gleaming **golden crown (皇冠)**, iconic **flowing red royal robe with white fur trim**, fierce glam eyes & eyelashes!
9. **小灰灰 (xiaohuihui)** — Adorable compact young wolf cub (`scale: 0.82`), oversized cute fluffy wolf ears, big sparkling eyes, sky-blue scarf, energetic bouncy stride!

## 7-Hour 6-Milestone Roadmap

### M1 (Hour 0–1): Articulated Humanoid-Cartoon Rig Architecture
- Split `src/modules/w04-characters/` cleanly into `rigSkeleton.ts`, `faceTextures.ts`, `sheepModels.ts`, `wolfModels.ts`, `accessoriesAndGliders.ts`, `animationController.ts`, `index.ts`.
- Build a true hierarchical joint rig (`hips -> spine -> chest -> neck -> head`, `left/right shoulder -> upperArm -> foreArm -> hand`, `left/right thigh -> shin -> foot`, plus `tail` for wolves and `woolTuft/grass` secondary-motion bone!).
- Expose accurate `rightHandSocket` (attached to right hand bone so weapons move naturally with arm animations!), `backSocket` (attached to chest back for back-bling/jetpack), and `headSocket` (attached to head for headshots/hats/emotes).

### M2 (Hour 1–2.5): Expressive Procedural Face Textures & 6 Sheep Models
- Generate crisp cached `CanvasTexture` face maps per character (big glossy anime/cartoon eyes, pupils, eyebrows, sheep/wolf snout, rosy cheeks, Weslie confident grin, Paddi sleepy smile, Wolffy cheeky fang + cheek scar, Wolnie fierce glam lashes).
- Build detailed 3D wool-cluster hair/body silhouettes, curled horns, ears, footwear, and signature items for all 6 sheep (`xiyangyang`, `meiyangyang`, `lanyangyang`, `feiyangyang`, `nuanyangyang`, `manyangyang`).

### M3 (Hour 2.5–3.8): 3 Wolf Models + Custom Gliders & Back-Blings
- Build detailed 3D lupine snouts, ears, bushy animated tails, Wolffy's patched hat & vest, Wolnie's golden crown & red fur-trimmed robe, Wilie's adorable cub proportions.
- Build **faction-themed 3D Gliders** attached above each rig when `setGliderVisible(true)`:
  - Sheep Faction: **羊村风车云朵滑翔翼** (spinning mini propellers + fluffy cloud wings).
  - Wolf Faction: **灰太狼机械蝙蝠飞翼** (metal frame + crimson bat-wing canvas + exhaust pipes).
- Add character-specific back-blings (e.g., Slowy's mini potion backpack, Weslie's aero wing pack, Wolffy's mini tool kit).

### M4 (Hour 3.8–5.2): Full 17-State Procedural Animation Machine & Smooth Blending
- Implement smooth quaternion/euler interpolation across ALL `CharacterAnimState` values in `src/contracts/types.ts`:
  - `idle` (breathing + ear/tail/wisdom-grass subtle sway)
  - `walk`, `run`, `sprint` (dynamic opposite arm/leg swing, forward lean, ear/tail bounce)
  - `jump`, `fall`, `glide` (arms raised grasping glider handles, legs trailing gently)
  - `crouch`, `slide` (low tactical knee-slide lean with leg extended)
  - `aim`, `shoot`, `reload` (two-handed rifle hold aim posture, crisp recoil kickback, magazine swap motion)
  - `harvest` (two-handed wide swing for pickaxe/frying pan!)
  - `build` (left hand holding glowing blueprint tablet while right hand gestures)
  - `emote` (joyful Fortnite victory dance — hops, arm pumps, spins!)
  - `knocked` (dramatic cartoon dazed drop with spinning stars above head) & `victory` (celebratory jump & wave).

### M5 (Hour 5.2–6.2): Hit Flash, Shield Shimmer, Material Pooling & Performance
- Implement clean `triggerHitFlash()` (emissive flash without breaking shared textures), optional low-HP/shield visual feedback, and geometry/material sharing across multiple instances of the same `characterId` so 30+ simultaneous bots + player run effortlessly at 60 FPS!
- Ensure `dispose()` properly releases per-instance materials without corrupting cached shared geometries/textures.

### M6 (Hour 6.2–7): Rig Verification & Unit Tests
- Write comprehensive tests in `tests/w04-characters/`:
  - All 9 `CharacterId`s construct without throwing, with valid `rightHandSocket`, `backSocket`, `headSocket` attached inside the rig hierarchy.
  - Every `CharacterAnimState` updates smoothly over simulated frames without `NaN` transforms.
  - `setGliderVisible(true/false)` toggles glider visibility cleanly.
  - Creating & disposing 30 rigs leaves zero leaks in `ICharacterService`.
- Run `npm run verify:window -- w04` and document full model breakdown in `docs/reports/w04-report.md`.
