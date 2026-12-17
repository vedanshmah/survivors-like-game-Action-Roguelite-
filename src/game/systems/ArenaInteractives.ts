import * as THREE from 'three';
import { ARENA_HALF_SIZE, ARENA_INTERACTIVE_CONFIG } from '../data/biomes';
import { BiomeId } from '../types';
import { ArenaObstacle } from '../world/ArenaWorld';

export interface DestructibleProp {
  active: boolean;
  x: number;
  z: number;
  hp: number;
  bobPhase: number;
}

export interface VolatileCrystal {
  active: boolean;
  x: number;
  z: number;
  armed: boolean;
  armTimer: number;
}

export interface SpeedPadState {
  x: number;
  z: number;
  cooldown: number;
}

export interface EnvHazard {
  active: boolean;
  x: number;
  z: number;
  age: number;
  telegraphSec: number;
  radius: number;
}

export interface InteractivesCallbacks {
  onDestructibleBreak: (x: number, z: number) => void;
  onVolatileDetonate: (x: number, z: number, radius: number, baseDmg: number, knockback: number) => void;
  onSpeedPadTrigger: (x: number, z: number) => void;
  onObeliskCaptured: (x: number, z: number) => void;
  onHazardTrigger: (biomeId: BiomeId, x: number, z: number, radius: number) => void;
}

export class ArenaInteractives {
  readonly destructibles: DestructibleProp[] = [];
  readonly crystals: VolatileCrystal[] = [];
  readonly speedPads: SpeedPadState[] = [];
  readonly hazards: EnvHazard[] = [];

  private readonly destMesh: THREE.InstancedMesh;
  private readonly crystalMesh: THREE.InstancedMesh;
  private readonly crystalRingMesh: THREE.InstancedMesh;
  private readonly padMesh: THREE.InstancedMesh;
  private readonly hazardRingMesh: THREE.InstancedMesh;
  private readonly hazardFillMesh: THREE.InstancedMesh;
  private readonly obeliskGroup: THREE.Group;
  private readonly obeliskRingMesh: THREE.Mesh;

  private readonly dummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  private biomeId: BiomeId = 'sunken_ruins';
  private obstacles: ArenaObstacle[] = [];
  private destRespawnTimer = 0;
  private crystalRespawnTimer = 0;
  private hazardTimer = 5.5;

  // Obelisk event state
  private obeliskActive = false;
  private obeliskX = 0;
  private obeliskZ = 0;
  private obeliskTimeLeft = 0;
  private obeliskCaptureProgress = 0;
  private obeliskNextSpawnSec: number = ARENA_INTERACTIVE_CONFIG.obelisk.firstSpawnSec;

  constructor(private readonly scene: THREE.Scene) {
    const ic = ARENA_INTERACTIVE_CONFIG;

    // 1. Destructible Loot Props InstancedMesh
    const dGeo = new THREE.CylinderGeometry(0.45, 0.56, 1.05, 6);
    const dMat = new THREE.MeshStandardMaterial({
      color: '#d97706',
      emissive: '#92400e',
      emissiveIntensity: 0.35,
      flatShading: true,
      roughness: 0.6,
    });
    this.destMesh = new THREE.InstancedMesh(dGeo, dMat, ic.destructibles.maxActive);
    this.destMesh.frustumCulled = false;
    this.destMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < ic.destructibles.maxActive; i++) {
      this.destMesh.setMatrixAt(i, this.zeroMatrix);
      this.destructibles.push({ active: false, x: 0, z: 0, hp: 1, bobPhase: Math.random() * 6 });
    }
    scene.add(this.destMesh);

    // 2. Volatile Detonator Crystals + Armed Warning Rings
    const cGeo = new THREE.OctahedronGeometry(0.75, 0);
    const cMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      emissive: '#f43f5e',
      emissiveIntensity: 0.85,
      flatShading: true,
      roughness: 0.2,
    });
    this.crystalMesh = new THREE.InstancedMesh(cGeo, cMat, ic.volatileCrystals.maxActive);
    this.crystalMesh.frustumCulled = false;
    this.crystalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const crGeo = new THREE.RingGeometry(ic.volatileCrystals.blastRadius - 0.24, ic.volatileCrystals.blastRadius, 32);
    crGeo.rotateX(-Math.PI / 2);
    const crMat = new THREE.MeshBasicMaterial({
      color: '#fb7185',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.crystalRingMesh = new THREE.InstancedMesh(crGeo, crMat, ic.volatileCrystals.maxActive);
    this.crystalRingMesh.frustumCulled = false;
    this.crystalRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < ic.volatileCrystals.maxActive; i++) {
      this.crystalMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystals.push({ active: false, x: 0, z: 0, armed: false, armTimer: 0 });
    }
    scene.add(this.crystalMesh, this.crystalRingMesh);

    // 3. Ley-Line Speed Pads
    const pGeo = new THREE.RingGeometry(1.15, ic.speedPads.triggerRadius, 18);
    pGeo.rotateX(-Math.PI / 2);
    const pMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.padMesh = new THREE.InstancedMesh(pGeo, pMat, ic.speedPads.count);
    this.padMesh.frustumCulled = false;
    this.padMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.padMesh);

    // 4. Biome Environmental Hazard Telegraphs
    const hRingGeo = new THREE.RingGeometry(0.88, 1.0, 28);
    hRingGeo.rotateX(-Math.PI / 2);
    const hRingMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hazardRingMesh = new THREE.InstancedMesh(hRingGeo, hRingMat, ic.environmentalHazards.maxActive);
    this.hazardRingMesh.frustumCulled = false;
    this.hazardRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const hFillGeo = new THREE.CircleGeometry(1.0, 28);
    hFillGeo.rotateX(-Math.PI / 2);
    const hFillMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.25,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hazardFillMesh = new THREE.InstancedMesh(hFillGeo, hFillMat, ic.environmentalHazards.maxActive);
    this.hazardFillMesh.frustumCulled = false;
    this.hazardFillMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < ic.environmentalHazards.maxActive; i++) {
      this.hazardRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.hazardFillMesh.setMatrixAt(i, this.zeroMatrix);
      this.hazards.push({ active: false, x: 0, z: 0, age: 0, telegraphSec: 1.5, radius: 3.6 });
    }
    scene.add(this.hazardRingMesh, this.hazardFillMesh);

    // 5. Optional Cursed Challenge Obelisk
    this.obeliskGroup = new THREE.Group();
    const obMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.95, 4.4, 5),
      new THREE.MeshStandardMaterial({
        color: '#a855f7',
        emissive: '#7e22ce',
        emissiveIntensity: 0.8,
        flatShading: true,
      })
    );
    obMesh.position.y = 2.2;
    this.obeliskRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(ic.obelisk.captureRadius - 0.22, ic.obelisk.captureRadius, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: '#c084fc',
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.obeliskRingMesh.position.y = 0.06;
    this.obeliskGroup.add(obMesh, this.obeliskRingMesh);
    this.obeliskGroup.visible = false;
    scene.add(this.obeliskGroup);
  }

  configureBiome(
    biomeId: BiomeId,
    obstacles: ArenaObstacle[],
    speedPadAnchors: Array<{ x: number; z: number }>
  ): void {
    this.biomeId = biomeId;
    this.obstacles = obstacles;

    // Tint interactive materials for visual cohesion with the biome
    const dMat = this.destMesh.material as THREE.MeshStandardMaterial;
    const pMat = this.padMesh.material as THREE.MeshBasicMaterial;
    const hrMat = this.hazardRingMesh.material as THREE.MeshBasicMaterial;
    const hfMat = this.hazardFillMesh.material as THREE.MeshBasicMaterial;

    if (biomeId === 'infernal_caldera') {
      dMat.color.set('#b45309');
      dMat.emissive.set('#ea580c');
      pMat.color.set('#fde047');
      hrMat.color.set('#f97316');
      hfMat.color.set('#ef4444');
    } else if (biomeId === 'frozen_abyss') {
      dMat.color.set('#38bdf8');
      dMat.emissive.set('#0284c7');
      pMat.color.set('#7dd3fc');
      hrMat.color.set('#67e8f9');
      hfMat.color.set('#38bdf8');
    } else {
      dMat.color.set('#d97706');
      dMat.emissive.set('#0d9488');
      pMat.color.set('#2dd4bf');
      hrMat.color.set('#2dd4bf');
      hfMat.color.set('#14b8a6');
    }

    this.speedPads.length = 0;
    for (const a of speedPadAnchors) {
      this.speedPads.push({ x: a.x, z: a.z, cooldown: 0 });
    }
    this.reset(true);
  }

  reset(seedInitial = true): void {
    this.destRespawnTimer = ARENA_INTERACTIVE_CONFIG.destructibles.respawnIntervalSec;
    this.crystalRespawnTimer = ARENA_INTERACTIVE_CONFIG.volatileCrystals.respawnIntervalSec;
    this.hazardTimer = ARENA_INTERACTIVE_CONFIG.environmentalHazards.spawnIntervalSec * 0.7;
    this.obeliskActive = false;
    this.obeliskTimeLeft = 0;
    this.obeliskCaptureProgress = 0;
    this.obeliskNextSpawnSec = ARENA_INTERACTIVE_CONFIG.obelisk.firstSpawnSec;
    this.obeliskGroup.visible = false;

    for (let i = 0; i < this.destructibles.length; i++) {
      this.destructibles[i].active = false;
      this.destMesh.setMatrixAt(i, this.zeroMatrix);
    }
    for (let i = 0; i < this.crystals.length; i++) {
      this.crystals[i].active = false;
      this.crystals[i].armed = false;
      this.crystalMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
    }
    for (let i = 0; i < this.hazards.length; i++) {
      this.hazards[i].active = false;
      this.hazardRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.hazardFillMesh.setMatrixAt(i, this.zeroMatrix);
    }
    for (const p of this.speedPads) p.cooldown = 0;

    if (seedInitial && this.obstacles.length > 0) {
      for (let i = 0; i < ARENA_INTERACTIVE_CONFIG.destructibles.initialSpawnCount; i++) {
        this.trySpawnDestructible(0, 0);
      }
      for (let i = 0; i < ARENA_INTERACTIVE_CONFIG.volatileCrystals.initialSpawnCount; i++) {
        this.trySpawnCrystal(0, 0);
      }
    }
    this.syncMatrices(0);
  }

  private findSafeSpot(playerX: number, playerZ: number, minPlayerDist: number, maxPlayerDist: number): [number, number] | null {
    const limit = ARENA_HALF_SIZE - 4.5;
    for (let attempt = 0; attempt < 20; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = minPlayerDist + Math.random() * (maxPlayerDist - minPlayerDist);
      const x = Math.max(-limit, Math.min(limit, playerX + Math.cos(a) * r));
      const z = Math.max(-limit, Math.min(limit, playerZ + Math.sin(a) * r));
      let blocked = false;
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + 2.4) {
          blocked = true;
          break;
        }
      }
      if (!blocked) return [x, z];
    }
    return null;
  }

  trySpawnDestructible(playerX: number, playerZ: number): boolean {
    const slot = this.destructibles.find((d) => !d.active);
    if (!slot) return false;
    const pos = this.findSafeSpot(playerX, playerZ, 11, 46);
    if (!pos) return false;
    slot.active = true;
    slot.x = pos[0];
    slot.z = pos[1];
    slot.hp = 1;
    return true;
  }

  trySpawnCrystal(playerX: number, playerZ: number): boolean {
    const slot = this.crystals.find((c) => !c.active);
    if (!slot) return false;
    const pos = this.findSafeSpot(playerX, playerZ, 13, 40);
    if (!pos) return false;
    slot.active = true;
    slot.x = pos[0];
    slot.z = pos[1];
    slot.armed = false;
    slot.armTimer = 0;
    return true;
  }

  /**
   * Checks weapon / dash impact at (wx, wz) against Destructibles and Volatile Crystals.
   */
  hitAtPoint(wx: number, wz: number, radius: number, cb: InteractivesCallbacks): boolean {
    let hitSomething = false;
    const dHitSq = Math.pow(ARENA_INTERACTIVE_CONFIG.destructibles.hitRadius + radius, 2);
    for (let i = 0; i < this.destructibles.length; i++) {
      const d = this.destructibles[i];
      if (!d.active) continue;
      if ((d.x - wx) ** 2 + (d.z - wz) ** 2 <= dHitSq) {
        d.active = false;
        cb.onDestructibleBreak(d.x, d.z);
        hitSomething = true;
      }
    }

    const cHitSq = Math.pow(ARENA_INTERACTIVE_CONFIG.volatileCrystals.hitRadius + radius, 2);
    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (!c.active || c.armed) continue;
      if ((c.x - wx) ** 2 + (c.z - wz) ** 2 <= cHitSq) {
        c.armed = true;
        c.armTimer = ARENA_INTERACTIVE_CONFIG.volatileCrystals.armDelaySec;
        hitSomething = true;
      }
    }
    return hitSomething;
  }

  getObeliskHudStatus(playerX: number, playerZ: number) {
    if (!this.obeliskActive) return null;
    const dist = Math.hypot(this.obeliskX - playerX, this.obeliskZ - playerZ);
    return {
      active: true,
      progressRatio: Math.min(1, this.obeliskCaptureProgress / ARENA_INTERACTIVE_CONFIG.obelisk.captureDurationSec),
      timeLeftSec: Math.max(0, this.obeliskTimeLeft),
      distance: Math.round(dist),
      insideRing: dist <= ARENA_INTERACTIVE_CONFIG.obelisk.captureRadius,
    };
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    isDashing: boolean,
    hasActiveBoss: boolean,
    cb: InteractivesCallbacks
  ): void {
    const ic = ARENA_INTERACTIVE_CONFIG;

    // 1. Respawn timers for Destructibles & Volatile Crystals
    this.destRespawnTimer -= dt;
    if (this.destRespawnTimer <= 0) {
      this.destRespawnTimer = ic.destructibles.respawnIntervalSec;
      this.trySpawnDestructible(playerX, playerZ);
    }

    this.crystalRespawnTimer -= dt;
    if (this.crystalRespawnTimer <= 0) {
      this.crystalRespawnTimer = ic.volatileCrystals.respawnIntervalSec;
      this.trySpawnCrystal(playerX, playerZ);
    }

    // Dashing through destructibles or crystals triggers them smoothly
    if (isDashing) {
      this.hitAtPoint(playerX, playerZ, 0.9, cb);
    }

    // 2. Tick Armed Volatile Crystals
    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (!c.active || !c.armed) continue;
      c.armTimer -= dt;
      if (c.armTimer <= 0) {
        c.active = false;
        c.armed = false;
        cb.onVolatileDetonate(
          c.x,
          c.z,
          ic.volatileCrystals.blastRadius,
          ic.volatileCrystals.baseDamage,
          ic.volatileCrystals.knockback
        );
      }
    }

    // 3. Ley-Line Speed Pads
    const padRadSq = ic.speedPads.triggerRadius * ic.speedPads.triggerRadius;
    for (let i = 0; i < this.speedPads.length; i++) {
      const p = this.speedPads[i];
      if (p.cooldown > 0) {
        p.cooldown = Math.max(0, p.cooldown - dt);
        continue;
      }
      if ((p.x - playerX) ** 2 + (p.z - playerZ) ** 2 <= padRadSq) {
        p.cooldown = ic.speedPads.padCooldownSec;
        cb.onSpeedPadTrigger(p.x, p.z);
      }
    }

    // 4. Optional Cursed Challenge Obelisk
    if (!this.obeliskActive && !hasActiveBoss && elapsed >= this.obeliskNextSpawnSec) {
      const pos = this.findSafeSpot(playerX, playerZ, 15, 25);
      if (pos) {
        this.obeliskActive = true;
        this.obeliskX = pos[0];
        this.obeliskZ = pos[1];
        this.obeliskTimeLeft = ic.obelisk.activeTimeoutSec;
        this.obeliskCaptureProgress = 0;
        this.obeliskNextSpawnSec = elapsed + ic.obelisk.respawnIntervalSec;
        this.obeliskGroup.position.set(pos[0], 0, pos[1]);
        this.obeliskGroup.visible = true;
      }
    } else if (this.obeliskActive) {
      const dist = Math.hypot(playerX - this.obeliskX, playerZ - this.obeliskZ);
      if (dist <= ic.obelisk.captureRadius) {
        this.obeliskCaptureProgress += dt;
        if (this.obeliskCaptureProgress >= ic.obelisk.captureDurationSec) {
          const ox = this.obeliskX;
          const oz = this.obeliskZ;
          this.obeliskActive = false;
          this.obeliskGroup.visible = false;
          cb.onObeliskCaptured(ox, oz);
        }
      } else {
        this.obeliskTimeLeft -= dt;
        if (this.obeliskTimeLeft <= 0) {
          this.obeliskActive = false;
          this.obeliskGroup.visible = false;
        }
      }
    }

    // 5. Biome Environmental Hazards (suppressed during boss fights for readability)
    if (!hasActiveBoss) {
      this.hazardTimer -= dt;
      if (this.hazardTimer <= 0) {
        this.hazardTimer = ic.environmentalHazards.spawnIntervalSec;
        this.trySpawnHazardNearPlayer(playerX, playerZ);
      }
    }
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) continue;
      h.age += dt;
      if (h.age >= h.telegraphSec) {
        h.active = false;
        cb.onHazardTrigger(this.biomeId, h.x, h.z, h.radius);
      }
    }

    this.syncMatrices(elapsed);
  }

  private trySpawnHazardNearPlayer(playerX: number, playerZ: number): void {
    const ic = ARENA_INTERACTIVE_CONFIG.environmentalHazards;
    const slot = this.hazards.find((h) => !h.active);
    if (!slot) return;
    const pos = this.findSafeSpot(playerX, playerZ, 2.5, 13);
    if (!pos) return;
    for (const h of this.hazards) {
      if (h.active && Math.hypot(h.x - pos[0], h.z - pos[1]) < ic.minSpacing) return;
    }
    slot.active = true;
    slot.x = pos[0];
    slot.z = pos[1];
    slot.age = 0;
    slot.telegraphSec = ic.telegraphSec;
    slot.radius = ic.radius;
  }

  syncMatrices(elapsed: number): void {
    const d = this.dummy;

    for (let i = 0; i < this.destructibles.length; i++) {
      const item = this.destructibles[i];
      if (!item.active) {
        this.destMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      d.position.set(item.x, 0.52 + Math.sin(elapsed * 2.8 + item.bobPhase) * 0.05, item.z);
      d.rotation.set(0, item.bobPhase, 0);
      d.scale.set(1, 1, 1);
      d.updateMatrix();
      this.destMesh.setMatrixAt(i, d.matrix);
    }
    this.destMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.crystals.length; i++) {
      const c = this.crystals[i];
      if (!c.active) {
        this.crystalMesh.setMatrixAt(i, this.zeroMatrix);
        this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const pulse = c.armed ? 1.25 + Math.sin(elapsed * 26) * 0.2 : 1.0 + Math.sin(elapsed * 4 + i) * 0.08;
      d.position.set(c.x, 1.05, c.z);
      d.rotation.set(0, elapsed * (c.armed ? 8 : 2), 0);
      d.scale.set(pulse, pulse * 1.4, pulse);
      d.updateMatrix();
      this.crystalMesh.setMatrixAt(i, d.matrix);

      if (c.armed) {
        d.position.set(c.x, 0.08, c.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.crystalRingMesh.setMatrixAt(i, d.matrix);
      } else {
        this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
      }
    }
    this.crystalMesh.instanceMatrix.needsUpdate = true;
    this.crystalRingMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.speedPads.length; i++) {
      const p = this.speedPads[i];
      d.position.set(p.x, 0.05, p.z);
      d.rotation.set(0, elapsed * (p.cooldown > 0 ? 0.2 : 1.8), 0);
      const s = p.cooldown > 0 ? 0.55 : 0.96 + Math.sin(elapsed * 5 + i) * 0.08;
      d.scale.set(s, 1, s);
      d.updateMatrix();
      this.padMesh.setMatrixAt(i, d.matrix);
    }
    this.padMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) {
        this.hazardRingMesh.setMatrixAt(i, this.zeroMatrix);
        this.hazardFillMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const prog = Math.min(1, h.age / Math.max(0.01, h.telegraphSec));
      d.position.set(h.x, 0.07, h.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(h.radius, 1, h.radius);
      d.updateMatrix();
      this.hazardRingMesh.setMatrixAt(i, d.matrix);

      const fillR = Math.max(0.1, h.radius * prog);
      d.scale.set(fillR, 1, fillR);
      d.updateMatrix();
      this.hazardFillMesh.setMatrixAt(i, d.matrix);
    }
    this.hazardRingMesh.instanceMatrix.needsUpdate = true;
    this.hazardFillMesh.instanceMatrix.needsUpdate = true;

    if (this.obeliskActive) {
      const pulse = 0.95 + Math.sin(elapsed * 5) * 0.07;
      this.obeliskRingMesh.scale.set(pulse, pulse, 1);
    }
  }

  dispose(): void {
    const meshes = [
      this.destMesh,
      this.crystalMesh,
      this.crystalRingMesh,
      this.padMesh,
      this.hazardRingMesh,
      this.hazardFillMesh,
    ];
    for (const m of meshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.scene.remove(this.obeliskGroup);
    this.obeliskGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
  }
}
