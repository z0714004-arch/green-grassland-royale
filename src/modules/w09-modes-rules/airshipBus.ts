import * as THREE from 'three';
import {
  sampleTerrainHeight,
  type CombatantState,
  type IWorldContext,
  type Vec3,
} from '@contracts/index';
import {
  createStripedCanvasTexture,
  getStylizedMaterial,
  SeededRandom,
} from '@core/index';

export const AIRSHIP_CRUISE_Y = 145;
export const AIRSHIP_AUTO_GLIDER_ALTITUDE = 45;
export const AIRSHIP_FLIGHT_DURATION_SEC = 34;

export interface AirshipState {
  active: boolean;
  progress: number;
  position: Vec3;
  startPos: Vec3;
  endPos: Vec3;
  yaw: number;
  playerEjected: boolean;
  autoGliderDeployed: boolean;
  playerLanded: boolean;
}

/**
 * 慢羊羊天空飞艇 (Slowy's Sky Airship Battle Bus)
 * Cruises linearly across the 1000m Green Green Grassland at y=145 during BR airship_drop.
 * Players press Space at any moment to eject and skydive; glider auto-deploys below y=45.
 */
export class AirshipBus {
  readonly group: THREE.Group;
  private readonly propellerLeft: THREE.Group;
  private readonly propellerRight: THREE.Group;
  private readonly bannerMesh: THREE.Mesh;
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];

  private rng: SeededRandom;
  private active = false;
  private progress = 0;
  private durationSec = AIRSHIP_FLIGHT_DURATION_SEC;
  private startPos: Vec3 = { x: -420, y: AIRSHIP_CRUISE_Y, z: -360 };
  private endPos: Vec3 = { x: 420, y: AIRSHIP_CRUISE_Y, z: 360 };
  private currentPos: Vec3 = { x: -420, y: AIRSHIP_CRUISE_Y, z: -360 };
  private yaw = 0;
  private bobTime = 0;

  private playerEjected = false;
  private autoGliderDeployed = false;
  private playerLanded = false;

  constructor(seed = 9001) {
    this.rng = new SeededRandom(seed);
    this.group = new THREE.Group();
    this.group.name = 'w09-slowy-airship-bus';
    this.group.visible = false;

    const built = this.buildAirshipMesh();
    this.propellerLeft = built.propellerLeft;
    this.propellerRight = built.propellerRight;
    this.bannerMesh = built.bannerMesh;
  }

  private trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.ownedGeometries.push(geo);
    return geo;
  }

  private buildAirshipMesh(): {
    propellerLeft: THREE.Group;
    propellerRight: THREE.Group;
    bannerMesh: THREE.Mesh;
  } {
    const hullMat = getStylizedMaterial('w09-airship-hull', {
      color: '#f8fafc',
      roughness: 0.62,
      metalness: 0.05,
    });
    const creamMat = getStylizedMaterial('w09-airship-cream', {
      color: '#fef3c7',
      roughness: 0.7,
    });
    const accentBlueMat = getStylizedMaterial('w09-airship-blue', {
      color: '#0ea5e9',
      roughness: 0.45,
      metalness: 0.15,
    });
    const goldMat = getStylizedMaterial('w09-airship-gold', {
      color: '#facc15',
      roughness: 0.38,
      metalness: 0.35,
    });
    const woodMat = getStylizedMaterial('w09-airship-wood', {
      color: '#92400e',
      roughness: 0.82,
    });
    const darkMetalMat = getStylizedMaterial('w09-airship-metal', {
      color: '#334155',
      roughness: 0.4,
      metalness: 0.65,
    });
    const leafMat = getStylizedMaterial('w09-airship-leaf', {
      color: '#22c55e',
      roughness: 0.5,
      emissive: '#166534',
      emissiveIntensity: 0.25,
    });
    const glowWindowMat = getStylizedMaterial('w09-airship-window', {
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const eyeMat = getStylizedMaterial('w09-airship-eye', {
      color: '#0f172a',
      roughness: 0.2,
    });

    // Main sheep-blimp hull (oriented along +Z forward)
    const hullGeo = this.trackGeo(new THREE.SphereGeometry(1, 24, 16));
    const hull = new THREE.Mesh(hullGeo, hullMat);
    hull.scale.set(9.2, 7.6, 20.5);
    hull.position.set(0, 6.5, 0);
    this.group.add(hull);

    // Decorative sky-blue equatorial stripe band
    const bandGeo = this.trackGeo(new THREE.TorusGeometry(9.25, 0.55, 10, 32));
    const bandMid = new THREE.Mesh(bandGeo, accentBlueMat);
    bandMid.scale.set(1, 0.83, 1);
    bandMid.position.set(0, 6.5, 0);
    this.group.add(bandMid);

    // Woolly sheep forehead puffs on the nose
    const puffGeo = this.trackGeo(new THREE.SphereGeometry(2.3, 12, 10));
    const puffOffsets: ReadonlyArray<readonly [number, number, number]> = [
      [0, 12.2, 14.2],
      [-2.8, 11.4, 14.6],
      [2.8, 11.4, 14.6],
      [-1.5, 13.0, 12.4],
      [1.5, 13.0, 12.4],
    ];
    for (const [px, py, pz] of puffOffsets) {
      const puff = new THREE.Mesh(puffGeo, creamMat);
      puff.position.set(px, py, pz);
      this.group.add(puff);
    }

    // Slowy's signature sprout grass leaf on top of the blimp!
    const stemGeo = this.trackGeo(new THREE.CylinderGeometry(0.28, 0.38, 3.6, 8));
    const stem = new THREE.Mesh(stemGeo, leafMat);
    stem.position.set(0, 15.6, 12.0);
    stem.rotation.x = 0.2;
    this.group.add(stem);

    const leafGeo = this.trackGeo(new THREE.SphereGeometry(1.6, 10, 8));
    const leafL = new THREE.Mesh(leafGeo, leafMat);
    leafL.scale.set(1.5, 0.35, 0.8);
    leafL.position.set(-1.7, 17.1, 12.5);
    leafL.rotation.z = 0.38;
    this.group.add(leafL);

    const leafR = new THREE.Mesh(leafGeo, leafMat);
    leafR.scale.set(1.5, 0.35, 0.8);
    leafR.position.set(1.7, 17.1, 12.5);
    leafR.rotation.z = -0.38;
    this.group.add(leafR);

    // Slowy's cute curved golden horns & round glasses on nose
    const hornGeo = this.trackGeo(new THREE.TorusGeometry(2.6, 0.68, 8, 18, Math.PI * 1.15));
    const hornL = new THREE.Mesh(hornGeo, goldMat);
    hornL.position.set(-6.2, 10.6, 12.5);
    hornL.rotation.set(0.3, 0.4, 2.2);
    this.group.add(hornL);

    const hornR = new THREE.Mesh(hornGeo, goldMat);
    hornR.position.set(6.2, 10.6, 12.5);
    hornR.rotation.set(0.3, -0.4, -0.9);
    this.group.add(hornR);

    const glassesGeo = this.trackGeo(new THREE.TorusGeometry(1.7, 0.24, 8, 18));
    const glassL = new THREE.Mesh(glassesGeo, goldMat);
    glassL.position.set(-2.3, 7.6, 19.2);
    this.group.add(glassL);

    const glassR = new THREE.Mesh(glassesGeo, goldMat);
    glassR.position.set(2.3, 7.6, 19.2);
    this.group.add(glassR);

    const eyeGeo = this.trackGeo(new THREE.SphereGeometry(0.65, 10, 8));
    const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
    eyeL.position.set(-2.3, 7.6, 19.3);
    this.group.add(eyeL);

    const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
    eyeR.position.set(2.3, 7.6, 19.3);
    this.group.add(eyeR);

    // 4 Tail stabilizer fins
    const finGeo = this.trackGeo(new THREE.BoxGeometry(0.45, 5.4, 7.5));
    const topFin = new THREE.Mesh(finGeo, accentBlueMat);
    topFin.position.set(0, 12.2, -16.5);
    this.group.add(topFin);

    const bottomFin = new THREE.Mesh(finGeo, accentBlueMat);
    bottomFin.position.set(0, 0.8, -16.5);
    this.group.add(bottomFin);

    const leftFin = new THREE.Mesh(finGeo, goldMat);
    leftFin.rotation.z = Math.PI / 2;
    leftFin.position.set(-8.2, 6.5, -16.5);
    this.group.add(leftFin);

    const rightFin = new THREE.Mesh(finGeo, goldMat);
    rightFin.rotation.z = Math.PI / 2;
    rightFin.position.set(8.2, 6.5, -16.5);
    this.group.add(rightFin);

    // Hanging wooden & brass Gondola underneath (player rides here)
    const gondolaGeo = this.trackGeo(new THREE.BoxGeometry(5.6, 3.6, 11.4));
    const gondola = new THREE.Mesh(gondolaGeo, woodMat);
    gondola.position.set(0, -4.4, 0.5);
    this.group.add(gondola);

    const windowGeo = this.trackGeo(new THREE.BoxGeometry(5.85, 1.35, 2.2));
    for (const wz of [-3.0, 0.5, 4.0]) {
      const win = new THREE.Mesh(windowGeo, glowWindowMat);
      win.position.set(0, -3.9, wz);
      this.group.add(win);
    }

    // Suspension cables connecting hull to gondola
    const strutGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.14, 4.4, 6));
    const strutCoords: ReadonlyArray<readonly [number, number]> = [
      [-2.3, -4.2],
      [2.3, -4.2],
      [-2.3, 4.8],
      [2.3, 4.8],
    ];
    for (const [sx, sz] of strutCoords) {
      const strut = new THREE.Mesh(strutGeo, darkMetalMat);
      strut.position.set(sx, -1.2, sz);
      this.group.add(strut);
    }

    // Outrigger arms + Twin Spinning Propellers
    const armGeo = this.trackGeo(new THREE.BoxGeometry(11.6, 0.6, 0.9));
    const arm = new THREE.Mesh(armGeo, darkMetalMat);
    arm.position.set(0, -3.4, -2.0);
    this.group.add(arm);

    const hubGeo = this.trackGeo(new THREE.CylinderGeometry(0.75, 0.9, 1.9, 10));
    const bladeGeo = this.trackGeo(new THREE.BoxGeometry(0.55, 5.2, 0.18));

    const makePropeller = (xOffset: number): THREE.Group => {
      const nacelle = new THREE.Mesh(hubGeo, accentBlueMat);
      nacelle.rotation.x = Math.PI / 2;
      nacelle.position.set(xOffset, -3.4, -2.0);
      this.group.add(nacelle);

      const spinner = new THREE.Group();
      spinner.position.set(xOffset, -3.4, -3.1);

      const blade1 = new THREE.Mesh(bladeGeo, goldMat);
      const blade2 = new THREE.Mesh(bladeGeo, goldMat);
      blade2.rotation.z = Math.PI / 2;
      spinner.add(blade1, blade2);
      this.group.add(spinner);
      return spinner;
    };

    const propellerLeft = makePropeller(-5.9);
    const propellerRight = makePropeller(5.9);

    // Trailing celebration banner flag behind the gondola
    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);
    const bannerTex = isJsdom
      ? null
      : createStripedCanvasTexture('#38bdf8', '#facc15', 6);
    if (bannerTex) {
      this.ownedTextures.push(bannerTex);
    }
    const bannerMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      ...(bannerTex ? { map: bannerTex } : {}),
      roughness: 0.6,
      side: THREE.DoubleSide,
    });
    this.ownedMaterials.push(bannerMat);

    const bannerGeo = this.trackGeo(new THREE.PlaneGeometry(1.0, 4.2));
    bannerGeo.rotateY(Math.PI / 2);
    const bannerMesh = new THREE.Mesh(bannerGeo, bannerMat);
    bannerMesh.scale.set(1, 0.75, 7.5);
    bannerMesh.position.set(0, -3.8, -10.5);
    this.group.add(bannerMesh);

    return { propellerLeft, propellerRight, bannerMesh };
  }

  /**
   * Starts a fresh linear Battle Royale flight path across the 1000m map at y=145.
   */
  startFlight(ctx: IWorldContext, seed?: number): void {
    if (seed !== undefined) {
      this.rng = new SeededRandom(seed);
    }
    const angle = this.rng.range(0, Math.PI * 2);
    const radius = 430;
    const lateralJitter = this.rng.range(-75, 75);
    const perpX = -Math.sin(angle) * lateralJitter;
    const perpZ = Math.cos(angle) * lateralJitter;

    this.startPos = {
      x: Math.cos(angle) * radius + perpX,
      y: AIRSHIP_CRUISE_Y,
      z: Math.sin(angle) * radius + perpZ,
    };
    this.endPos = {
      x: -Math.cos(angle) * radius + perpX,
      y: AIRSHIP_CRUISE_Y,
      z: -Math.sin(angle) * radius + perpZ,
    };
    this.currentPos = { ...this.startPos };
    this.yaw = Math.atan2(
      this.endPos.x - this.startPos.x,
      this.endPos.z - this.startPos.z,
    );

    this.progress = 0;
    this.bobTime = 0;
    this.active = true;
    this.playerEjected = false;
    this.autoGliderDeployed = false;
    this.playerLanded = false;

    this.group.visible = true;
    this.syncTransform();

    // Seat local player inside the airship gondola immediately
    const player = this.getLocalPlayer(ctx);
    if (player) {
      this.pinPlayerToAirship(ctx, player);
    }
  }

  stop(): void {
    this.active = false;
    this.playerEjected = false;
    this.autoGliderDeployed = false;
    this.playerLanded = false;
    this.group.visible = false;
  }

  /**
   * Ejects the local player from the airship into freefall skydiving.
   * Returns true if ejection occurred on this call.
   */
  ejectPlayer(ctx: IWorldContext): boolean {
    if (!this.active || this.playerEjected) return false;
    this.playerEjected = true;
    this.autoGliderDeployed = false;
    this.playerLanded = false;

    const player = this.getLocalPlayer(ctx);
    if (player) {
      const dropPos: Vec3 = {
        x: this.currentPos.x,
        y: this.currentPos.y - 7.5,
        z: this.currentPos.z,
      };
      const forwardX = Math.sin(this.yaw);
      const forwardZ = Math.cos(this.yaw);

      ctx.services.player?.teleport(dropPos);
      player.position.x = dropPos.x;
      player.position.y = dropPos.y;
      player.position.z = dropPos.z;
      player.velocity.x = forwardX * 10;
      player.velocity.y = -4.0;
      player.velocity.z = forwardZ * 10;
      player.isGliding = false;
      player.animState = 'fall';

      const rig = ctx.services.characters?.getRig(player.id);
      if (rig) {
        rig.root.position.set(dropPos.x, dropPos.y, dropPos.z);
        rig.setGliderVisible(false);
      }
    }

    ctx.events.emit('audio:play', {
      id: 'jump',
      position: { ...this.currentPos },
      volume: 0.9,
    });
    ctx.events.emit('hud:toast', {
      text: '已从慢羊羊飞艇跳伞！高度低于 45m 将自动展开滑翔伞！',
      tone: 'info',
    });
    return true;
  }

  /**
   * Steps airship movement, spinning propellers, Space-key ejection, and y<=45 auto-glider.
   * Returns true on the exact frame the player ejects (so ModeDirector transitions to active).
   */
  update(ctx: IWorldContext, dt: number): { ejectedThisFrame: boolean } {
    if (!this.active) {
      return { ejectedThisFrame: false };
    }

    this.bobTime += dt;
    this.progress = Math.min(1, this.progress + dt / this.durationSec);

    // Linear interpolation along flight corridor
    this.currentPos.x =
      this.startPos.x + (this.endPos.x - this.startPos.x) * this.progress;
    this.currentPos.y = AIRSHIP_CRUISE_Y + Math.sin(this.bobTime * 1.6) * 1.1;
    this.currentPos.z =
      this.startPos.z + (this.endPos.z - this.startPos.z) * this.progress;

    this.syncTransform();

    // Spin twin propellers & wave banner flag
    this.propellerLeft.rotation.z += dt * 24;
    this.propellerRight.rotation.z -= dt * 24;
    this.bannerMesh.rotation.y = Math.sin(this.bobTime * 6.5) * 0.14;

    let ejectedThisFrame = false;
    const player = this.getLocalPlayer(ctx);

    if (!this.playerEjected) {
      if (ctx.input.wasPressed('Space') || this.progress >= 1) {
        ejectedThisFrame = this.ejectPlayer(ctx);
      } else if (player && player.alive) {
        this.pinPlayerToAirship(ctx, player);
      }
    } else if (player && player.alive && !this.playerLanded) {
      const groundY = sampleTerrainHeight(player.position.x, player.position.z);
      const heightAboveGround = player.position.y - groundY;

      if (
        !this.autoGliderDeployed &&
        (player.position.y <= AIRSHIP_AUTO_GLIDER_ALTITUDE ||
          heightAboveGround <= AIRSHIP_AUTO_GLIDER_ALTITUDE)
      ) {
        this.autoGliderDeployed = true;
        if (!player.isGliding) {
          player.isGliding = true;
          player.animState = 'glide';
          const rig = ctx.services.characters?.getRig(player.id);
          rig?.setGliderVisible(true);
          ctx.events.emit('player:gliderToggled', { active: true });
          ctx.events.emit('audio:play', {
            id: 'glider_open',
            position: { ...player.position },
          });
        }
      }

      if (heightAboveGround <= 1.5) {
        this.playerLanded = true;
      }
    }

    // Hide airship once it finishes crossing the map (after player has ejected)
    if (this.progress >= 1 && this.playerEjected) {
      this.group.visible = false;
      if (this.playerLanded) {
        this.active = false;
      }
    }

    return { ejectedThisFrame };
  }

  getState(): AirshipState {
    return {
      active: this.active,
      progress: this.progress,
      position: { ...this.currentPos },
      startPos: { ...this.startPos },
      endPos: { ...this.endPos },
      yaw: this.yaw,
      playerEjected: this.playerEjected,
      autoGliderDeployed: this.autoGliderDeployed,
      playerLanded: this.playerLanded,
    };
  }

  private getLocalPlayer(ctx: IWorldContext): CombatantState | undefined {
    const pid = ctx.services.player?.getPlayerId();
    if (pid) {
      const found = ctx.combatants.get(pid);
      if (found) return found;
    }
    for (const c of ctx.combatants.values()) {
      if (c.isPlayer) return c;
    }
    return undefined;
  }

  private pinPlayerToAirship(ctx: IWorldContext, player: CombatantState): void {
    const ridePos: Vec3 = {
      x: this.currentPos.x,
      y: this.currentPos.y - 4.4,
      z: this.currentPos.z,
    };
    ctx.services.player?.teleport(ridePos);
    player.position.x = ridePos.x;
    player.position.y = ridePos.y;
    player.position.z = ridePos.z;
    player.velocity.x = 0;
    player.velocity.y = 0;
    player.velocity.z = 0;
    player.isGliding = false;
    player.animState = 'idle';

    const rig = ctx.services.characters?.getRig(player.id);
    if (rig) {
      rig.root.position.set(ridePos.x, ridePos.y, ridePos.z);
      rig.setGliderVisible(false);
    }
  }

  private syncTransform(): void {
    this.group.position.set(this.currentPos.x, this.currentPos.y, this.currentPos.z);
    this.group.rotation.y = this.yaw;
  }

  dispose(): void {
    for (const geo of this.ownedGeometries) geo.dispose();
    for (const mat of this.ownedMaterials) mat.dispose();
    for (const tex of this.ownedTextures) tex.dispose();
    this.ownedGeometries.length = 0;
    this.ownedMaterials.length = 0;
    this.ownedTextures.length = 0;
  }
}
