import * as THREE from 'three';
import { LOOT_ECONOMY_CONFIG, XP_PROGRESSION_CONFIG } from '../data/catalog';
import { ChestTier, HudPointerTarget, LootType } from '../types';
import { ARENA_HALF_SIZE, ArenaObstacle } from '../world/ArenaWorld';

export type { LootType };

export interface LootItem {
  active: boolean;
  type: LootType;
  chestTier: ChestTier;
  x: number;
  z: number;
  value: number;
  age: number;
  magnetized: boolean;
  magAge: number;
  popDirX: number;
  popDirZ: number;
  bobPhase: number;
}

const HARD_POOL_CAP = XP_PROGRESSION_CONFIG.orbConsolidation.hardPoolCapacity;
const SOFT_ORB_CAP = XP_PROGRESSION_CONFIG.orbConsolidation.softActiveOrbCap;

const LOOT_COLORS: Record<LootType, string> = {
  xp_small: XP_PROGRESSION_CONFIG.gemTiers.xp_small.color,
  xp_med: XP_PROGRESSION_CONFIG.gemTiers.xp_med.color,
  xp_large: XP_PROGRESSION_CONFIG.gemTiers.xp_large.color,
  xp_crimson: XP_PROGRESSION_CONFIG.gemTiers.xp_crimson.color,
  gold: '#facc15',
  shard: '#a855f7',
  heal: '#22c55e',
  magnet: '#22d3ee',
  buff_overdrive: LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.overdrive.color,
  buff_aegis: LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.aegis.color,
  buff_gold_rush: LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.gold_rush.color,
  chest: '#fbbf24',
};

/**
 * Builds a clean flat-shaded 3D Medkit Cross geometry so Health pickups
 * never resemble spiky diamonds or XP gems.
 */
function createMedkitCrossGeometry(): THREE.ExtrudeGeometry {
  const arm = 0.34;
  const thick = 0.13;
  const s = new THREE.Shape();
  s.moveTo(-thick, arm);
  s.lineTo(thick, arm);
  s.lineTo(thick, thick);
  s.lineTo(arm, thick);
  s.lineTo(arm, -thick);
  s.lineTo(thick, -thick);
  s.lineTo(thick, -arm);
  s.lineTo(-thick, -arm);
  s.lineTo(-thick, -thick);
  s.lineTo(-arm, -thick);
  s.lineTo(-arm, thick);
  s.lineTo(-thick, thick);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.22,
    bevelEnabled: false,
  });
  geo.center();
  return geo;
}

export function isXpLootType(type: LootType): boolean {
  return type === 'xp_small' || type === 'xp_med' || type === 'xp_large' || type === 'xp_crimson';
}

export function resolveTierForXpValue(
  val: number
): Extract<LootType, 'xp_small' | 'xp_med' | 'xp_large' | 'xp_crimson'> {
  const g = XP_PROGRESSION_CONFIG.gemTiers;
  if (val >= g.xp_crimson.minVal) return 'xp_crimson';
  if (val >= g.xp_large.minVal) return 'xp_large';
  if (val >= g.xp_med.minVal) return 'xp_med';
  return 'xp_small';
}

export class LootPool {
  readonly items: LootItem[] = [];
  private readonly orbMesh: THREE.InstancedMesh;
  private readonly healMesh: THREE.InstancedMesh;
  private readonly magnetMesh: THREE.InstancedMesh;
  private readonly haloMesh: THREE.InstancedMesh;
  private readonly chestMesh: THREE.InstancedMesh;
  private readonly beamMesh: THREE.InstancedMesh;
  private readonly coinMesh: THREE.InstancedMesh;
  private readonly shrineGroup: THREE.Group;
  private readonly shrineRingMesh: THREE.Mesh;
  private readonly shrineCrystalMesh: THREE.Mesh;

  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly projVec = new THREE.Vector3();
  private readonly mergeScratchIdx: number[] = [];

  private obstacles: ArenaObstacle[] = [];
  private cursor = 0;
  private playerXRef = 0;
  private playerZRef = 0;
  private pickupRadiusRef = 4.8;
  private shrineState: { active: boolean; x: number; z: number } = { active: false, x: 0, z: 0 };

  constructor(scene: THREE.Scene) {
    // 1. Smooth faceted glowing gem geometry (never spiky) for friendly XP & power-ups
    const orbGeo = new THREE.IcosahedronGeometry(0.32, 1);
    const orbMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.orbMesh = new THREE.InstancedMesh(orbGeo, orbMat, HARD_POOL_CAP);
    this.orbMesh.frustumCulled = false;
    this.orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 1b. Dedicated bright-green 3D Medkit Cross mesh for Health Pickups
    const healGeo = createMedkitCrossGeometry();
    const healMat = new THREE.MeshStandardMaterial({
      color: '#22c55e',
      emissive: '#4ade80',
      emissiveIntensity: 0.9,
      roughness: 0.25,
      flatShading: true,
    });
    this.healMesh = new THREE.InstancedMesh(healGeo, healMat, HARD_POOL_CAP);
    this.healMesh.frustumCulled = false;
    this.healMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 1c. Dedicated bright-cyan Magnetic Torus Ring mesh for XP Magnet pickups
    const magGeo = new THREE.TorusGeometry(0.34, 0.11, 8, 18);
    const magMat = new THREE.MeshStandardMaterial({
      color: '#22d3ee',
      emissive: '#06b6d4',
      emissiveIntensity: 1.05,
      roughness: 0.2,
      flatShading: true,
    });
    this.magnetMesh = new THREE.InstancedMesh(magGeo, magMat, HARD_POOL_CAP);
    this.magnetMesh.frustumCulled = false;
    this.magnetMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 2. Flat spinning Gold Coin cylinder geometry (shared InstancedMesh)
    const coinGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.12, 10);
    coinGeo.rotateX(Math.PI / 2);
    const coinMat = new THREE.MeshStandardMaterial({
      color: '#facc15',
      emissive: '#d97706',
      emissiveIntensity: 0.7,
      metalness: 0.45,
      roughness: 0.25,
      flatShading: true,
    });
    this.coinMesh = new THREE.InstancedMesh(coinGeo, coinMat, HARD_POOL_CAP);
    this.coinMesh.frustumCulled = false;
    this.coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 3. Ground beacon halo ring beneath every loot drop
    const haloGeo = new THREE.RingGeometry(0.34, 0.56, 16);
    haloGeo.rotateX(-Math.PI / 2);
    const haloMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.haloMesh = new THREE.InstancedMesh(haloGeo, haloMat, HARD_POOL_CAP);
    this.haloMesh.frustumCulled = false;
    this.haloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 4. Tiered Treasure Chest InstancedMesh (tinted per chest tier)
    const chestGeo = new THREE.BoxGeometry(1.12, 0.84, 0.88);
    const chestMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#334155',
      emissiveIntensity: 0.65,
      flatShading: true,
      roughness: 0.28,
      metalness: 0.3,
    });
    this.chestMesh = new THREE.InstancedMesh(chestGeo, chestMat, HARD_POOL_CAP);
    this.chestMesh.frustumCulled = false;
    this.chestMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 5. Vertical Light Beam InstancedMesh above dropped chests
    const beamGeo = new THREE.CylinderGeometry(0.35, 0.68, 16, 10, 1, true);
    beamGeo.translate(0, 8, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.beamMesh = new THREE.InstancedMesh(beamGeo, beamMat, HARD_POOL_CAP);
    this.beamMesh.frustumCulled = false;
    this.beamMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const white = new THREE.Color('#ffffff');
    for (let i = 0; i < HARD_POOL_CAP; i++) {
      this.orbMesh.setMatrixAt(i, this.zeroMatrix);
      this.orbMesh.setColorAt(i, white);
      this.healMesh.setMatrixAt(i, this.zeroMatrix);
      this.magnetMesh.setMatrixAt(i, this.zeroMatrix);
      this.coinMesh.setMatrixAt(i, this.zeroMatrix);
      this.haloMesh.setMatrixAt(i, this.zeroMatrix);
      this.haloMesh.setColorAt(i, white);
      this.chestMesh.setMatrixAt(i, this.zeroMatrix);
      this.chestMesh.setColorAt(i, white);
      this.beamMesh.setMatrixAt(i, this.zeroMatrix);
      this.beamMesh.setColorAt(i, white);
      this.items.push({
        active: false,
        type: 'xp_small',
        chestTier: 'common',
        x: 0,
        z: 0,
        value: 5,
        age: 0,
        magnetized: false,
        magAge: 0,
        popDirX: 0,
        popDirZ: 1,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }
    scene.add(this.orbMesh);
    scene.add(this.healMesh);
    scene.add(this.magnetMesh);
    scene.add(this.coinMesh);
    scene.add(this.haloMesh);
    scene.add(this.chestMesh);
    scene.add(this.beamMesh);

    // 6. Pooled Wandering Field Shrine Group (hidden cleanly until active)
    this.shrineGroup = new THREE.Group();
    const shrinePedGeo = new THREE.CylinderGeometry(1.1, 1.45, 0.7, 6);
    const shrinePedMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      flatShading: true,
      roughness: 0.65,
    });
    const ped = new THREE.Mesh(shrinePedGeo, shrinePedMat);
    ped.position.y = 0.35;

    const shrineCrystalGeo = new THREE.OctahedronGeometry(0.72, 0);
    const shrineCrystalMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      flatShading: true,
    });
    this.shrineCrystalMesh = new THREE.Mesh(shrineCrystalGeo, shrineCrystalMat);
    this.shrineCrystalMesh.position.y = 1.95;

    const shrineBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.9, 18, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    shrineBeam.position.y = 9;

    const sRingGeo = new THREE.RingGeometry(
      LOOT_ECONOMY_CONFIG.shrine.triggerRadius - 0.18,
      LOOT_ECONOMY_CONFIG.shrine.triggerRadius,
      36
    );
    sRingGeo.rotateX(-Math.PI / 2);
    this.shrineRingMesh = new THREE.Mesh(
      sRingGeo,
      new THREE.MeshBasicMaterial({
        color: '#fbbf24',
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.shrineRingMesh.position.y = 0.06;

    this.shrineGroup.add(ped, this.shrineCrystalMesh, shrineBeam, this.shrineRingMesh);
    this.shrineGroup.visible = false;
    scene.add(this.shrineGroup);
  }

  setObstacles(obstacles: ArenaObstacle[]): void {
    this.obstacles = obstacles;
  }

  /**
   * Resolves a position guaranteed inside walkable [-72, 72] floor bounds
   * and outside every one of the 22 ArenaObstacle pillars/monoliths.
   */
  findSafeDropPosition(x: number, z: number, extraClearance = 0.72): [number, number] {
    const limit = ARENA_HALF_SIZE - 1.35;
    let sx = Math.max(-limit, Math.min(limit, x));
    let sz = Math.max(-limit, Math.min(limit, z));

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        const minD = obs.radius + extraClearance;
        const dx = sx - obs.x;
        const dz = sz - obs.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minD * minD) {
          const dist = Math.sqrt(dSq);
          if (dist > 0.001) {
            sx = obs.x + (dx / dist) * minD;
            sz = obs.z + (dz / dist) * minD;
          } else {
            sx = obs.x + minD;
          }
          sx = Math.max(-limit, Math.min(limit, sx));
          sz = Math.max(-limit, Math.min(limit, sz));
        }
      }
    }
    return [sx, sz];
  }

  setActiveShrinePosition(x: number, z: number): [number, number] {
    const [sx, sz] = this.findSafeDropPosition(x, z, 2.2);
    this.shrineState.active = true;
    this.shrineState.x = sx;
    this.shrineState.z = sz;
    this.shrineGroup.position.set(sx, 0, sz);
    this.shrineGroup.visible = true;
    return [sx, sz];
  }

  hideShrine(): void {
    this.shrineState.active = false;
    this.shrineGroup.visible = false;
  }

  spawnChest(tier: ChestTier, x: number, z: number): void {
    this.spawn('chest', x, z, 1, 0.85, tier);
  }

  spawn(
    type: LootType,
    x: number,
    z: number,
    value: number,
    scatterRadius = 0.65,
    chestTier: ChestTier = 'common'
  ): void {
    if (type === 'heal' && this.getActiveHealCount() >= LOOT_ECONOMY_CONFIG.potionsAndBuffs.maxActiveMedkits) {
      return;
    }
    if (isXpLootType(type)) {
      this.consolidateExcessOrbs();
    }

    let idx = -1;
    for (let attempt = 0; attempt < HARD_POOL_CAP; attempt++) {
      const candidate = (this.cursor + attempt) % HARD_POOL_CAP;
      if (!this.items[candidate].active) {
        idx = candidate;
        break;
      }
    }

    if (idx === -1) {
      if (isXpLootType(type)) {
        for (let i = 0; i < this.items.length; i++) {
          const existing = this.items[i];
          if (existing.active && isXpLootType(existing.type)) {
            existing.value += value;
            existing.type = resolveTierForXpValue(existing.value);
            this.applyItemColor(i, existing.type, existing.chestTier);
            return;
          }
        }
      }
      // Protect chests & power-ups from accidental overwrite
      for (let i = 0; i < HARD_POOL_CAP; i++) {
        const probe = (this.cursor + i) % HARD_POOL_CAP;
        if (this.items[probe].type !== 'chest' && this.items[probe].type !== 'magnet') {
          idx = probe;
          break;
        }
      }
      if (idx === -1) idx = this.cursor;
    }
    this.cursor = (idx + 1) % HARD_POOL_CAP;

    const jitterX = (Math.random() - 0.5) * scatterRadius * 2;
    const jitterZ = (Math.random() - 0.5) * scatterRadius * 2;
    const clearance = type === 'chest' ? 1.05 : 0.72;
    const [safeX, safeZ] = this.findSafeDropPosition(x + jitterX, z + jitterZ, clearance);

    const item = this.items[idx];
    item.active = true;
    item.type = type;
    item.chestTier = chestTier;
    item.x = safeX;
    item.z = safeZ;
    item.value = value;
    item.age = 0;
    item.magnetized = false;
    item.magAge = 0;
    item.popDirX = 0;
    item.popDirZ = 1;
    item.bobPhase = Math.random() * Math.PI * 2;

    this.applyItemColor(idx, type, chestTier);
  }

  private applyItemColor(idx: number, type: LootType, chestTier: ChestTier): void {
    const hex =
      type === 'chest'
        ? LOOT_ECONOMY_CONFIG.chests.tiers[chestTier].color
        : LOOT_COLORS[type];
    this.color.set(hex);
    this.orbMesh.setColorAt(idx, this.color);
    this.haloMesh.setColorAt(idx, this.color);
    this.chestMesh.setColorAt(idx, this.color);
    if (type === 'chest') {
      this.color.set(LOOT_ECONOMY_CONFIG.chests.tiers[chestTier].beamColor);
      this.beamMesh.setColorAt(idx, this.color);
      if (this.beamMesh.instanceColor) this.beamMesh.instanceColor.needsUpdate = true;
    }
    if (this.orbMesh.instanceColor) this.orbMesh.instanceColor.needsUpdate = true;
    if (this.haloMesh.instanceColor) this.haloMesh.instanceColor.needsUpdate = true;
    if (this.chestMesh.instanceColor) this.chestMesh.instanceColor.needsUpdate = true;
  }

  private hideSlot(idx: number): void {
    this.orbMesh.setMatrixAt(idx, this.zeroMatrix);
    this.healMesh.setMatrixAt(idx, this.zeroMatrix);
    this.magnetMesh.setMatrixAt(idx, this.zeroMatrix);
    this.coinMesh.setMatrixAt(idx, this.zeroMatrix);
    this.haloMesh.setMatrixAt(idx, this.zeroMatrix);
    this.chestMesh.setMatrixAt(idx, this.zeroMatrix);
    this.beamMesh.setMatrixAt(idx, this.zeroMatrix);
  }

  private markAllMatricesUpdated(): void {
    this.orbMesh.instanceMatrix.needsUpdate = true;
    this.healMesh.instanceMatrix.needsUpdate = true;
    this.magnetMesh.instanceMatrix.needsUpdate = true;
    this.coinMesh.instanceMatrix.needsUpdate = true;
    this.haloMesh.instanceMatrix.needsUpdate = true;
    this.chestMesh.instanceMatrix.needsUpdate = true;
    this.beamMesh.instanceMatrix.needsUpdate = true;
  }

  /**
   * Merges nearby older low-tier XP orbs outside the player's pickup radius into a single
   * higher-tier orb whenever active XP orb count exceeds SOFT_ORB_CAP, preserving 100% of total XP.
   */
  consolidateExcessOrbs(): number {
    const oc = XP_PROGRESSION_CONFIG.orbConsolidation;
    let activeXpCount = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active && isXpLootType(this.items[i].type)) {
        activeXpCount++;
      }
    }
    if (activeXpCount <= SOFT_ORB_CAP) return 0;

    const safeMinDistSq = Math.pow(Math.max(4.5, this.pickupRadiusRef + 1.2), 2);
    let mergedTotalCount = 0;
    let guard = 0;

    while (activeXpCount > SOFT_ORB_CAP && guard < 12) {
      guard++;
      let anchorIdx = -1;
      let bestAge = -1;
      for (let i = 0; i < this.items.length; i++) {
        const it = this.items[i];
        if (!it.active || it.magnetized || !isXpLootType(it.type)) continue;
        const dx = it.x - this.playerXRef;
        const dz = it.z - this.playerZRef;
        if (dx * dx + dz * dz < safeMinDistSq) continue;
        const tierBias = it.type === 'xp_small' ? 2.0 : it.type === 'xp_med' ? 0.5 : 0;
        const score = it.age + tierBias;
        if (score > bestAge) {
          bestAge = score;
          anchorIdx = i;
        }
      }
      if (anchorIdx === -1) break;

      const anchor = this.items[anchorIdx];
      this.mergeScratchIdx.length = 0;
      const mergeRadSq = oc.mergeRadius * oc.mergeRadius;

      for (let i = 0; i < this.items.length; i++) {
        if (i === anchorIdx) continue;
        const other = this.items[i];
        if (!other.active || other.magnetized || !isXpLootType(other.type)) continue;
        const dx = other.x - anchor.x;
        const dz = other.z - anchor.z;
        if (dx * dx + dz * dz <= mergeRadSq) {
          this.mergeScratchIdx.push(i);
          if (this.mergeScratchIdx.length >= oc.maxMergeBatch) break;
        }
      }

      if (this.mergeScratchIdx.length === 0) {
        let nearestIdx = -1;
        let nearestDistSq = Infinity;
        for (let i = 0; i < this.items.length; i++) {
          if (i === anchorIdx) continue;
          const other = this.items[i];
          if (!other.active || other.magnetized || !isXpLootType(other.type)) continue;
          const dSq = (other.x - anchor.x) ** 2 + (other.z - anchor.z) ** 2;
          if (dSq < nearestDistSq) {
            nearestDistSq = dSq;
            nearestIdx = i;
          }
        }
        if (nearestIdx === -1) break;
        this.mergeScratchIdx.push(nearestIdx);
      }

      let sumXp = anchor.value;
      let wx = anchor.x * anchor.value;
      let wz = anchor.z * anchor.value;

      for (let k = 0; k < this.mergeScratchIdx.length; k++) {
        const mIdx = this.mergeScratchIdx[k];
        const other = this.items[mIdx];
        sumXp += other.value;
        wx += other.x * other.value;
        wz += other.z * other.value;
        other.active = false;
        other.magnetized = false;
        other.magAge = 0;
        this.hideSlot(mIdx);
        activeXpCount--;
        mergedTotalCount++;
      }

      const [cx, cz] = this.findSafeDropPosition(wx / sumXp, wz / sumXp, 0.72);
      anchor.x = cx;
      anchor.z = cz;
      anchor.value = sumXp;
      anchor.age = 0;
      anchor.magnetized = false;
      anchor.magAge = 0;
      anchor.type = resolveTierForXpValue(sumXp);
      this.applyItemColor(anchorIdx, anchor.type, 'common');
    }

    if (mergedTotalCount > 0) {
      this.markAllMatricesUpdated();
    }
    return mergedTotalCount;
  }

  getActiveOrbCount(): number {
    let c = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active && isXpLootType(this.items[i].type)) c++;
    }
    return c;
  }

  getActiveHealCount(): number {
    let c = 0;
    for (let i = 0; i < this.items.length; i++) {
      if (this.items[i].active && this.items[i].type === 'heal') c++;
    }
    return c;
  }

  getTotalActiveXp(): number {
    let sum = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.active && isXpLootType(it.type)) sum += it.value;
    }
    return sum;
  }

  private beginMagnet(it: LootItem, playerX: number, playerZ: number, initialDelaySec: number): void {
    it.magnetized = true;
    it.magAge = -initialDelaySec;
    const awayX = it.x - playerX;
    const awayZ = it.z - playerZ;
    const dist = Math.hypot(awayX, awayZ);
    if (dist > 0.01) {
      it.popDirX = awayX / dist;
      it.popDirZ = awayZ / dist;
    } else {
      const a = it.bobPhase;
      it.popDirX = Math.cos(a);
      it.popDirZ = Math.sin(a);
    }
  }

  magnetizeAllXp(playerX = this.playerXRef, playerZ = this.playerZRef): number {
    const mp = XP_PROGRESSION_CONFIG.magnetPhysics;
    let count = 0;
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (it.active && (isXpLootType(it.type) || it.type === 'gold' || it.type === 'shard')) {
        if (!it.magnetized) {
          const dist = Math.hypot(it.x - playerX, it.z - playerZ);
          const delay = Math.min(mp.vacuumMaxWaveDelaySec, dist * mp.vacuumWaveDelayPerMeter);
          this.beginMagnet(it, playerX, playerZ, delay);
        } else if (it.magAge < 0) {
          it.magAge = Math.max(it.magAge, -0.05);
        }
        count++;
      }
    }
    return count;
  }

  /**
   * Computes HUD directional pointers for dropped Chests and the Wandering Shrine
   * using a zero-allocation scratch Vector3.
   */
  getDirectionalIndicators(
    playerX: number,
    playerZ: number,
    camera: THREE.Camera,
    viewWidth: number,
    viewHeight: number
  ): HudPointerTarget[] {
    const out: HudPointerTarget[] = [];
    const halfW = Math.max(1, viewWidth * 0.5);
    const halfH = Math.max(1, viewHeight * 0.5);
    const margin = 42;

    const pushTarget = (
      id: string,
      kind: 'chest' | 'shrine',
      wx: number,
      wz: number,
      label: string,
      color: string,
      tier?: ChestTier
    ) => {
      this.projVec.set(wx, 1.2, wz).project(camera);
      const sx = (this.projVec.x * 0.5 + 0.5) * viewWidth;
      const sy = (-this.projVec.y * 0.5 + 0.5) * viewHeight;
      const behind = this.projVec.z > 1;
      const offScreen =
        behind || sx < margin || sx > viewWidth - margin || sy < margin || sy > viewHeight - margin;
      if (!offScreen) return; // Only show indicator when off-screen so center combat stays clean

      let dx = sx - halfW;
      let dy = sy - halfH;
      if (behind) {
        dx = -dx;
        dy = -dy;
      }
      const angleRad = Math.atan2(dy, dx);
      const cos = Math.cos(angleRad);
      const sin = Math.sin(angleRad);
      const maxX = halfW - margin;
      const maxY = halfH - margin;
      const tx = Math.abs(cos) > 0.001 ? maxX / Math.abs(cos) : Infinity;
      const ty = Math.abs(sin) > 0.001 ? maxY / Math.abs(sin) : Infinity;
      const clampT = Math.min(tx, ty);

      out.push({
        id,
        kind,
        tier,
        label,
        color,
        screenX: halfW + cos * clampT,
        screenY: halfH + sin * clampT,
        angleRad,
        distance: Math.round(Math.hypot(wx - playerX, wz - playerZ)),
        offScreen: true,
      });
    };

    if (this.shrineState.active) {
      pushTarget('shrine_active', 'shrine', this.shrineState.x, this.shrineState.z, 'SHRINE', '#fbbf24');
    }

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active || it.type !== 'chest') continue;
      const tCfg = LOOT_ECONOMY_CONFIG.chests.tiers[it.chestTier];
      pushTarget(
        `chest_${i}`,
        'chest',
        it.x,
        it.z,
        it.chestTier === 'boss' ? 'BOSS CHEST' : it.chestTier === 'rare' ? 'RARE CHEST' : 'CHEST',
        tCfg.color,
        it.chestTier
      );
      if (out.length >= 4) break;
    }

    return out;
  }

  update(
    dt: number,
    time: number,
    playerX: number,
    playerZ: number,
    pickupRadius: number,
    onCollect: (type: LootType, value: number, x: number, z: number, chestTier: ChestTier) => void,
    canConsumeHeal = true
  ): void {
    this.playerXRef = playerX;
    this.playerZRef = playerZ;
    this.pickupRadiusRef = pickupRadius;

    if (this.shrineState.active) {
      this.shrineCrystalMesh.rotation.y = time * 1.9;
      this.shrineCrystalMesh.position.y = 1.9 + Math.sin(time * 3.2) * 0.18;
      const sPulse = 0.94 + Math.sin(time * 4.5) * 0.08;
      this.shrineRingMesh.scale.set(sPulse, sPulse, 1);
    }

    const mp = XP_PROGRESSION_CONFIG.magnetPhysics;
    const d = this.dummy;
    const pickupSq = pickupRadius * pickupRadius;
    const collectSq = mp.collectRadius * mp.collectRadius;

    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i];
      if (!it.active) {
        this.hideSlot(i);
        continue;
      }

      // Guard against non-finite coordinates or boundary drift
      if (!Number.isFinite(it.x) || !Number.isFinite(it.z)) {
        it.x = playerX;
        it.z = playerZ;
      }
      const edgeLimit = ARENA_HALF_SIZE - 0.8;
      if (it.x < -edgeLimit) it.x = -edgeLimit;
      else if (it.x > edgeLimit) it.x = edgeLimit;
      if (it.z < -edgeLimit) it.z = -edgeLimit;
      else if (it.z > edgeLimit) it.z = edgeLimit;

      it.age += dt;
      const dx = playerX - it.x;
      const dz = playerZ - it.z;
      const distSq = dx * dx + dz * dz;

      // Conditional potion guard: only magnetize & consume Health Potions when below 100% HP
      const healBlocked = it.type === 'heal' && !canConsumeHeal;
      const magnetEligible =
        it.type !== 'chest' &&
        !healBlocked &&
        !it.magnetized &&
        distSq <= pickupSq;

      if (magnetEligible) {
        this.beginMagnet(it, playerX, playerZ, 0);
      }

      let popLift = 0;
      let collected = !healBlocked && distSq <= collectSq;

      if (it.magnetized && !collected) {
        if (healBlocked) {
          it.magnetized = false;
          it.magAge = 0;
        } else {
          it.magAge += dt;
          if (it.magAge >= 0) {
            if (it.magAge < mp.popOutDurationSec) {
              const prog = it.magAge / mp.popOutDurationSec;
              const easeOut = 1 - prog;
              const popStep = mp.popOutSpeed * easeOut * easeOut * dt;
              it.x = Math.max(-edgeLimit, Math.min(edgeLimit, it.x + it.popDirX * popStep));
              it.z = Math.max(-edgeLimit, Math.min(edgeLimit, it.z + it.popDirZ * popStep));
              popLift = Math.sin(prog * Math.PI) * 0.55;
            } else {
              const tAccel = it.magAge - mp.popOutDurationSec;
              const pullSpeed = Math.min(
                mp.maxPullSpeed,
                mp.basePullSpeed + mp.accelRate * Math.pow(tAccel + 0.08, 1.35)
              );
              const dist = Math.sqrt(distSq) || 0.001;
              const step = pullSpeed * dt;
              if (step >= dist - mp.collectRadius * 0.45) {
                collected = true;
              } else {
                it.x += (dx / dist) * step;
                it.z += (dz / dist) * step;
                popLift = Math.min(0.95, 0.3 + tAccel * 1.4);
              }
            }
          }
        }
      }

      if (collected) {
        it.active = false;
        it.magnetized = false;
        it.magAge = 0;
        onCollect(it.type, it.value, it.x, it.z, it.chestTier);
        this.hideSlot(i);
        continue;
      }

      const bob = 0.68 + popLift + Math.sin(time * 4.5 + it.bobPhase) * 0.16;
      const haloPulse = 0.9 + Math.sin(time * 6 + it.bobPhase) * 0.22;

      if (it.type === 'chest') {
        const tierScale = it.chestTier === 'boss' ? 1.35 : it.chestTier === 'rare' ? 1.15 : 1.0;
        d.position.set(it.x, bob + 0.1, it.z);
        d.rotation.set(0, time * 1.6 + it.bobPhase, 0);
        d.scale.set(tierScale, tierScale, tierScale);
        d.updateMatrix();
        this.chestMesh.setMatrixAt(i, d.matrix);

        // Tall pulsing vertical light beam above chest
        const beamPulse = 0.85 + Math.sin(time * 4.2 + it.bobPhase) * 0.2;
        d.position.set(it.x, 0.05, it.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(tierScale * beamPulse, it.chestTier === 'boss' ? 1.25 : 0.95, tierScale * beamPulse);
        d.updateMatrix();
        this.beamMesh.setMatrixAt(i, d.matrix);

        d.position.set(it.x, 0.08, it.z);
        d.scale.set(2.1 * tierScale * haloPulse, 1, 2.1 * tierScale * haloPulse);
        d.updateMatrix();
        this.haloMesh.setMatrixAt(i, d.matrix);

        this.orbMesh.setMatrixAt(i, this.zeroMatrix);
        this.healMesh.setMatrixAt(i, this.zeroMatrix);
        this.magnetMesh.setMatrixAt(i, this.zeroMatrix);
        this.coinMesh.setMatrixAt(i, this.zeroMatrix);
      } else if (it.type === 'gold') {
        d.position.set(it.x, bob, it.z);
        d.rotation.set(0, time * 4.8 + it.bobPhase, 0);
        d.scale.set(1.05, 1.05, 1.05);
        d.updateMatrix();
        this.coinMesh.setMatrixAt(i, d.matrix);

        d.position.set(it.x, 0.08, it.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1.0 * haloPulse, 1, 1.0 * haloPulse);
        d.updateMatrix();
        this.haloMesh.setMatrixAt(i, d.matrix);

        this.orbMesh.setMatrixAt(i, this.zeroMatrix);
        this.healMesh.setMatrixAt(i, this.zeroMatrix);
        this.magnetMesh.setMatrixAt(i, this.zeroMatrix);
        this.chestMesh.setMatrixAt(i, this.zeroMatrix);
        this.beamMesh.setMatrixAt(i, this.zeroMatrix);
      } else if (it.type === 'heal') {
        // Glowing green 3D Cross / Medkit silhouette
        const hScale = 1.22;
        d.position.set(it.x, bob + 0.1, it.z);
        d.rotation.set(0, time * 2.8 + it.bobPhase, 0);
        d.scale.set(hScale, hScale, hScale);
        d.updateMatrix();
        this.healMesh.setMatrixAt(i, d.matrix);

        d.position.set(it.x, 0.08, it.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1.45 * haloPulse, 1, 1.45 * haloPulse);
        d.updateMatrix();
        this.haloMesh.setMatrixAt(i, d.matrix);

        this.orbMesh.setMatrixAt(i, this.zeroMatrix);
        this.magnetMesh.setMatrixAt(i, this.zeroMatrix);
        this.coinMesh.setMatrixAt(i, this.zeroMatrix);
        this.chestMesh.setMatrixAt(i, this.zeroMatrix);
        this.beamMesh.setMatrixAt(i, this.zeroMatrix);
      } else if (it.type === 'magnet') {
        // Spinning glowing cyan Magnetic Torus Ring
        const mScale = 1.32;
        d.position.set(it.x, bob + 0.14, it.z);
        d.rotation.set(0.35, time * 4.2 + it.bobPhase, 0);
        d.scale.set(mScale, mScale, mScale);
        d.updateMatrix();
        this.magnetMesh.setMatrixAt(i, d.matrix);

        d.position.set(it.x, 0.08, it.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(1.7 * haloPulse, 1, 1.7 * haloPulse);
        d.updateMatrix();
        this.haloMesh.setMatrixAt(i, d.matrix);

        this.orbMesh.setMatrixAt(i, this.zeroMatrix);
        this.healMesh.setMatrixAt(i, this.zeroMatrix);
        this.coinMesh.setMatrixAt(i, this.zeroMatrix);
        this.chestMesh.setMatrixAt(i, this.zeroMatrix);
        this.beamMesh.setMatrixAt(i, this.zeroMatrix);
      } else {
        const g = XP_PROGRESSION_CONFIG.gemTiers;
        const sc =
          it.type === 'xp_crimson' ? g.xp_crimson.scale :
          it.type === 'xp_large' ? g.xp_large.scale :
          it.type === 'xp_med' ? g.xp_med.scale :
          it.type === 'buff_overdrive' || it.type === 'buff_aegis' || it.type === 'buff_gold_rush' ? 1.44 :
          it.type === 'shard' ? 1.24 : g.xp_small.scale;

        // Smooth rounded faceted gem proportions (no tall sharp spikes)
        d.position.set(it.x, bob, it.z);
        d.rotation.set(0.25, time * (it.type.startsWith('buff_') ? 4.8 : 3.2) + it.bobPhase, 0);
        d.scale.set(sc, sc * 0.94, sc);
        d.updateMatrix();
        this.orbMesh.setMatrixAt(i, d.matrix);

        d.position.set(it.x, 0.08, it.z);
        d.rotation.set(0, 0, 0);
        const hs = sc * 1.18 * haloPulse;
        d.scale.set(hs, 1, hs);
        d.updateMatrix();
        this.haloMesh.setMatrixAt(i, d.matrix);

        this.healMesh.setMatrixAt(i, this.zeroMatrix);
        this.magnetMesh.setMatrixAt(i, this.zeroMatrix);
        this.coinMesh.setMatrixAt(i, this.zeroMatrix);
        this.chestMesh.setMatrixAt(i, this.zeroMatrix);
        this.beamMesh.setMatrixAt(i, this.zeroMatrix);
      }
    }

    this.markAllMatricesUpdated();
  }

  clear(): void {
    this.hideShrine();
    for (let i = 0; i < this.items.length; i++) {
      this.items[i].active = false;
      this.items[i].magnetized = false;
      this.items[i].magAge = 0;
      this.items[i].age = 0;
      this.hideSlot(i);
    }
    this.markAllMatricesUpdated();
  }

  dispose(): void {
    this.clear();
    const instanced = [
      this.orbMesh,
      this.healMesh,
      this.magnetMesh,
      this.coinMesh,
      this.haloMesh,
      this.chestMesh,
      this.beamMesh,
    ];
    for (const m of instanced) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.shrineGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        (obj.material as THREE.Material).dispose();
      }
    });
  }
}
