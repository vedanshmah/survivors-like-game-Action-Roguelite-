import * as THREE from 'three';
import { ARENA_HALF_SIZE, ARENA_INTERACTIVE_CONFIG } from '../data/biomes';
import { ADAPTIVE_BOSS_HAZARDS, BOSS_RAGE_CONFIG } from '../data/bosses';
import { BiomeId, TowerKind } from '../types';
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

export interface FireCircleSlot {
  active: boolean;
  stage: 'telegraph' | 'burning';
  x: number;
  z: number;
  radius: number;
  age: number;
  telegraphSec: number;
  activeDurationSec: number;
  damageTickTimer: number;
  seed: number;
}

export interface FrozenCircleSlot {
  active: boolean;
  stage: 'telegraph' | 'burst';
  x: number;
  z: number;
  radius: number;
  age: number;
  telegraphSec: number;
  burstLingerSec: number;
  seed: number;
}

export interface InteractivesCallbacks {
  onDestructibleBreak: (x: number, z: number) => void;
  onVolatileArmed?: (x: number, z: number) => void;
  onVolatileDetonate: (x: number, z: number, radius: number, baseDmg: number, knockback: number) => void;
  onSpeedPadTrigger: (x: number, z: number) => void;
  onTowerChargeTick?: (kind: TowerKind, progressRatio: number) => void;
  onTowerActivated: (kind: TowerKind, x: number, z: number) => void;
  onHazardTrigger: (biomeId: BiomeId, x: number, z: number, radius: number) => void;
  onFireCircleIgnite?: (x: number, z: number, radius: number) => void;
  onFireCircleTick?: (x: number, z: number, radius: number) => void;
  onFrozenCircleSpawn?: (x: number, z: number, radius: number) => void;
  onFrozenCircleSnap?: (x: number, z: number, radius: number) => void;
}

export interface MapTowerSlot {
  active: boolean;
  spent: boolean;
  spentTimer: number;
  kind: TowerKind;
  x: number;
  z: number;
  chargeProgress: number; // 0..1
  insideRing: boolean;
  locked: boolean;
  bobPhase: number;
}

const MAX_TOWER_SLOTS = 5;

const TOWER_COLORS: Record<TowerKind, { main: string; label: string; sublabel: string }> = {
  heal: {
    main: '#22c55e',
    label: 'HEAL TOWER',
    sublabel: 'Restores 45% Max HP',
  },
  power: {
    main: '#facc15',
    label: 'POWER TOWER',
    sublabel: '12s Power Boost + Coins',
  },
  shield: {
    main: '#22d3ee',
    label: 'SHIELD TOWER',
    sublabel: '2-Hit Shield + 4s Speed',
  },
  miniboss: {
    main: '#f97316',
    label: 'MINI-BOSS TOWER',
    sublabel: 'Summons Mini-Boss + Chest & Gems',
  },
};

/**
 * Builds a single static XZ dashed ring BufferGeometry for explosive crystal blast indicators.
 */
function createDashedRingGeometry(
  innerR: number,
  outerR: number,
  dashCount = 16,
  duty = 0.55
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const stepAngle = (Math.PI * 2) / dashCount;
  const arcAngle = stepAngle * duty;
  const segsPerDash = 2;

  for (let d = 0; d < dashCount; d++) {
    const startA = d * stepAngle;
    const baseVert = positions.length / 3;
    for (let s = 0; s <= segsPerDash; s++) {
      const a = startA + (arcAngle * s) / segsPerDash;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      positions.push(cos * innerR, 0, sin * innerR);
      positions.push(cos * outerR, 0, sin * outerR);
    }
    for (let s = 0; s < segsPerDash; s++) {
      const i0 = baseVert + s * 2;
      indices.push(i0, i0 + 1, i0 + 2);
      indices.push(i0 + 1, i0 + 3, i0 + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class ArenaInteractives {
  readonly destructibles: DestructibleProp[] = [];
  readonly crystals: VolatileCrystal[] = [];
  readonly speedPads: SpeedPadState[] = [];
  readonly hazards: EnvHazard[] = [];
  readonly towers: MapTowerSlot[] = [];
  readonly fireCircles: FireCircleSlot[] = [];
  readonly frozenCircles: FrozenCircleSlot[] = [];

  private readonly destMesh: THREE.InstancedMesh;
  private readonly crystalMesh: THREE.InstancedMesh;
  private readonly crystalDashRingMesh: THREE.InstancedMesh;
  private readonly crystalRingMesh: THREE.InstancedMesh;
  private readonly padMesh: THREE.InstancedMesh;
  private readonly hazardRingMesh: THREE.InstancedMesh;
  private readonly hazardFillMesh: THREE.InstancedMesh;
  private readonly fireTeleRingMesh: THREE.InstancedMesh;
  private readonly fireTeleFillMesh: THREE.InstancedMesh;
  private readonly fireGroundDiscMesh: THREE.InstancedMesh;
  private readonly fireGroundBorderMesh: THREE.InstancedMesh;
  private readonly fireFlamesMesh: THREE.InstancedMesh;
  private readonly frozenTeleOuterMesh: THREE.InstancedMesh;
  private readonly frozenTeleClosingMesh: THREE.InstancedMesh;
  private readonly frozenBurstDiscMesh: THREE.InstancedMesh;
  private readonly frozenSpikesMesh: THREE.InstancedMesh;

  // Pooled Map Tower visual meshes (Good Beacons + Jagged Mini-Boss Beacons + Ground Charge Rings)
  private readonly goodTowerPillarMesh: THREE.InstancedMesh;
  private readonly goodTowerGemMesh: THREE.InstancedMesh;
  private readonly miniTowerBeaconMesh: THREE.InstancedMesh;
  private readonly miniTowerShardMesh: THREE.InstancedMesh;
  private readonly towerOuterRingMesh: THREE.InstancedMesh;
  private readonly towerFillDiscMesh: THREE.InstancedMesh;

  private readonly dummy = new THREE.Object3D();
  private readonly zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private readonly tempColor = new THREE.Color();
  private playerXRef = 0;
  private playerZRef = 0;

  private biomeId: BiomeId = 'sunken_ruins';
  private obstacles: ArenaObstacle[] = [];
  private destRespawnTimer = 0;
  private crystalRespawnTimer = 0;
  private hazardTimer = 5.5;
  private fireCircleTimer = 3.8;
  private frozenCircleTimer = 5.5;
  private prevBossSurgePhase: 0 | 1 | 2 | 3 = 0;
  private goodTowerRespawnTimer: number = ARENA_INTERACTIVE_CONFIG.towers.goodRespawnIntervalSec;
  private miniBossTowerRespawnTimer: number = ARENA_INTERACTIVE_CONFIG.towers.miniBossInitialDelaySec;
  private goodTowerKindCursor = 0;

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

    // 2. Volatile Detonator Crystals: Amber/Orange faceted core + dashed idle ring + solid armed ring
    const cGeo = new THREE.DodecahedronGeometry(0.68, 0);
    const cMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f97316',
      emissiveIntensity: 1.0,
      flatShading: true,
      roughness: 0.22,
    });
    this.crystalMesh = new THREE.InstancedMesh(cGeo, cMat, ic.volatileCrystals.maxActive);
    this.crystalMesh.frustumCulled = false;
    this.crystalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const cdrGeo = createDashedRingGeometry(
      ic.volatileCrystals.blastRadius - 0.22,
      ic.volatileCrystals.blastRadius,
      16,
      0.54
    );
    const cdrMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.crystalDashRingMesh = new THREE.InstancedMesh(cdrGeo, cdrMat, ic.volatileCrystals.maxActive);
    this.crystalDashRingMesh.frustumCulled = false;
    this.crystalDashRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const crGeo = new THREE.RingGeometry(ic.volatileCrystals.blastRadius - 0.28, ic.volatileCrystals.blastRadius, 32);
    crGeo.rotateX(-Math.PI / 2);
    const crMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.crystalRingMesh = new THREE.InstancedMesh(crGeo, crMat, ic.volatileCrystals.maxActive);
    this.crystalRingMesh.frustumCulled = false;
    this.crystalRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const idleAmber = new THREE.Color('#92400e');
    for (let i = 0; i < ic.volatileCrystals.maxActive; i++) {
      this.crystalMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystalDashRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystalDashRingMesh.setColorAt(i, idleAmber);
      this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystals.push({ active: false, x: 0, z: 0, armed: false, armTimer: 0 });
    }
    scene.add(this.crystalMesh, this.crystalDashRingMesh, this.crystalRingMesh);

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

    // 5. Pooled Chargeable Map Towers (Good Support Towers + Risk-Reward Mini-Boss Tower)
    const gpGeo = new THREE.CylinderGeometry(0.46, 0.72, 2.7, 6);
    const gpMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.35,
      metalness: 0.15,
      flatShading: true,
    });
    this.goodTowerPillarMesh = new THREE.InstancedMesh(gpGeo, gpMat, MAX_TOWER_SLOTS);
    this.goodTowerPillarMesh.frustumCulled = false;
    this.goodTowerPillarMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const ggGeo = new THREE.OctahedronGeometry(0.56, 0);
    const ggMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#334155',
      emissiveIntensity: 0.7,
      roughness: 0.2,
      flatShading: true,
    });
    this.goodTowerGemMesh = new THREE.InstancedMesh(ggGeo, ggMat, MAX_TOWER_SLOTS);
    this.goodTowerGemMesh.frustumCulled = false;
    this.goodTowerGemMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const mbGeo = new THREE.ConeGeometry(0.88, 3.25, 5);
    const mbMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#7f1d1d',
      emissiveIntensity: 0.65,
      roughness: 0.3,
      flatShading: true,
    });
    this.miniTowerBeaconMesh = new THREE.InstancedMesh(mbGeo, mbMat, MAX_TOWER_SLOTS);
    this.miniTowerBeaconMesh.frustumCulled = false;
    this.miniTowerBeaconMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const msGeo = new THREE.DodecahedronGeometry(0.62, 0);
    const msMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#9a3412',
      emissiveIntensity: 0.85,
      roughness: 0.2,
      flatShading: true,
    });
    this.miniTowerShardMesh = new THREE.InstancedMesh(msGeo, msMat, MAX_TOWER_SLOTS);
    this.miniTowerShardMesh.frustumCulled = false;
    this.miniTowerShardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const capR = ic.towers.captureRadius;
    const trOuterGeo = new THREE.RingGeometry(capR - 0.2, capR, 40).rotateX(-Math.PI / 2);
    const trOuterMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.towerOuterRingMesh = new THREE.InstancedMesh(trOuterGeo, trOuterMat, MAX_TOWER_SLOTS);
    this.towerOuterRingMesh.frustumCulled = false;
    this.towerOuterRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const trFillGeo = new THREE.CircleGeometry(capR - 0.22, 40).rotateX(-Math.PI / 2);
    const trFillMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.towerFillDiscMesh = new THREE.InstancedMesh(trFillGeo, trFillMat, MAX_TOWER_SLOTS);
    this.towerFillDiscMesh.frustumCulled = false;
    this.towerFillDiscMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const white = new THREE.Color('#ffffff');
    for (let i = 0; i < MAX_TOWER_SLOTS; i++) {
      this.goodTowerPillarMesh.setMatrixAt(i, this.zeroMatrix);
      this.goodTowerPillarMesh.setColorAt(i, white);
      this.goodTowerGemMesh.setMatrixAt(i, this.zeroMatrix);
      this.goodTowerGemMesh.setColorAt(i, white);
      this.miniTowerBeaconMesh.setMatrixAt(i, this.zeroMatrix);
      this.miniTowerBeaconMesh.setColorAt(i, white);
      this.miniTowerShardMesh.setMatrixAt(i, this.zeroMatrix);
      this.miniTowerShardMesh.setColorAt(i, white);
      this.towerOuterRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.towerOuterRingMesh.setColorAt(i, white);
      this.towerFillDiscMesh.setMatrixAt(i, this.zeroMatrix);
      this.towerFillDiscMesh.setColorAt(i, white);
      this.towers.push({
        active: false,
        spent: false,
        spentTimer: 0,
        kind: 'heal',
        x: 0,
        z: 0,
        chargeProgress: 0,
        insideRing: false,
        locked: false,
        bobPhase: i * 1.37,
      });
    }
    scene.add(
      this.goodTowerPillarMesh,
      this.goodTowerGemMesh,
      this.miniTowerBeaconMesh,
      this.miniTowerShardMesh,
      this.towerOuterRingMesh,
      this.towerFillDiscMesh
    );

    // 6. Pooled Telegraphed Persistent Fire Circles (Telegraph Ring/Fill + Ember Disc + Crackling Border + 6 Flames per Circle)
    const maxFc = ic.fireCircles.maxActive + ic.fireCircles.berserkExtraMaxActive;
    const ftrGeo = new THREE.RingGeometry(0.86, 1.0, 32).rotateX(-Math.PI / 2);
    const ftrMat = new THREE.MeshBasicMaterial({
      color: '#ff2a3c',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.fireTeleRingMesh = new THREE.InstancedMesh(ftrGeo, ftrMat, maxFc);
    this.fireTeleRingMesh.frustumCulled = false;
    this.fireTeleRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const ftfGeo = new THREE.CircleGeometry(1.0, 32).rotateX(-Math.PI / 2);
    const ftfMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.fireTeleFillMesh = new THREE.InstancedMesh(ftfGeo, ftfMat, maxFc);
    this.fireTeleFillMesh.frustumCulled = false;
    this.fireTeleFillMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const fgdGeo = new THREE.CircleGeometry(1.0, 32).rotateX(-Math.PI / 2);
    const fgdMat = new THREE.MeshBasicMaterial({
      color: '#dc2626',
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.fireGroundDiscMesh = new THREE.InstancedMesh(fgdGeo, fgdMat, maxFc);
    this.fireGroundDiscMesh.frustumCulled = false;
    this.fireGroundDiscMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const fgbGeo = new THREE.RingGeometry(0.85, 1.0, 32).rotateX(-Math.PI / 2);
    const fgbMat = new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireGroundBorderMesh = new THREE.InstancedMesh(fgbGeo, fgbMat, maxFc);
    this.fireGroundBorderMesh.frustumCulled = false;
    this.fireGroundBorderMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const flGeo = new THREE.ConeGeometry(0.28, 1.0, 5);
    const flMat = new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireFlamesMesh = new THREE.InstancedMesh(flGeo, flMat, maxFc * 6);
    this.fireFlamesMesh.frustumCulled = false;
    this.fireFlamesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < maxFc; i++) {
      this.fireTeleRingMesh.setMatrixAt(i, this.zeroMatrix);
      this.fireTeleFillMesh.setMatrixAt(i, this.zeroMatrix);
      this.fireGroundDiscMesh.setMatrixAt(i, this.zeroMatrix);
      this.fireGroundBorderMesh.setMatrixAt(i, this.zeroMatrix);
      this.fireCircles.push({
        active: false,
        stage: 'telegraph',
        x: 0,
        z: 0,
        radius: ic.fireCircles.radius,
        age: 0,
        telegraphSec: ic.fireCircles.telegraphSec,
        activeDurationSec: ic.fireCircles.activeDurationSec,
        damageTickTimer: 0,
        seed: i * 2.13,
      });
    }
    for (let f = 0; f < maxFc * 6; f++) {
      this.fireFlamesMesh.setMatrixAt(f, this.zeroMatrix);
    }
    scene.add(
      this.fireTeleRingMesh,
      this.fireTeleFillMesh,
      this.fireGroundDiscMesh,
      this.fireGroundBorderMesh,
      this.fireFlamesMesh
    );

    // 7. Pooled Sudden Frozen Circles (Crimson/Magenta Danger Rim + Rapid Closing Jagged Frost Ring + Burst Spikes)
    const maxFz = ic.frozenCircles.maxActive + ic.frozenCircles.berserkExtraMaxActive;
    const fzOutGeo = new THREE.RingGeometry(0.84, 1.0, 28).rotateX(-Math.PI / 2);
    const fzOutMat = new THREE.MeshBasicMaterial({
      color: '#ff2a3c',
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.frozenTeleOuterMesh = new THREE.InstancedMesh(fzOutGeo, fzOutMat, maxFz);
    this.frozenTeleOuterMesh.frustumCulled = false;
    this.frozenTeleOuterMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const fzCloseGeo = new THREE.RingGeometry(0.74, 0.94, 10).rotateX(-Math.PI / 2);
    const fzCloseMat = new THREE.MeshBasicMaterial({
      color: '#e879f9',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.frozenTeleClosingMesh = new THREE.InstancedMesh(fzCloseGeo, fzCloseMat, maxFz);
    this.frozenTeleClosingMesh.frustumCulled = false;
    this.frozenTeleClosingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const fzDiscGeo = new THREE.CircleGeometry(1.0, 12).rotateX(-Math.PI / 2);
    const fzDiscMat = new THREE.MeshBasicMaterial({
      color: '#a855f7',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.frozenBurstDiscMesh = new THREE.InstancedMesh(fzDiscGeo, fzDiscMat, maxFz);
    this.frozenBurstDiscMesh.frustumCulled = false;
    this.frozenBurstDiscMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const fzSpikeGeo = new THREE.ConeGeometry(0.24, 1.35, 4);
    const fzSpikeMat = new THREE.MeshStandardMaterial({
      color: '#e9d5ff',
      emissive: '#a855f7',
      emissiveIntensity: 0.85,
      flatShading: true,
      roughness: 0.2,
    });
    this.frozenSpikesMesh = new THREE.InstancedMesh(fzSpikeGeo, fzSpikeMat, maxFz * 8);
    this.frozenSpikesMesh.frustumCulled = false;
    this.frozenSpikesMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < maxFz; i++) {
      this.frozenTeleOuterMesh.setMatrixAt(i, this.zeroMatrix);
      this.frozenTeleClosingMesh.setMatrixAt(i, this.zeroMatrix);
      this.frozenBurstDiscMesh.setMatrixAt(i, this.zeroMatrix);
      this.frozenCircles.push({
        active: false,
        stage: 'telegraph',
        x: 0,
        z: 0,
        radius: ic.frozenCircles.radius,
        age: 0,
        telegraphSec: ic.frozenCircles.telegraphSec,
        burstLingerSec: ic.frozenCircles.burstLingerSec,
        seed: i * 1.91,
      });
    }
    for (let s = 0; s < maxFz * 8; s++) {
      this.frozenSpikesMesh.setMatrixAt(s, this.zeroMatrix);
    }
    scene.add(
      this.frozenTeleOuterMesh,
      this.frozenTeleClosingMesh,
      this.frozenBurstDiscMesh,
      this.frozenSpikesMesh
    );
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
      hrMat.color.set('#ff2a3c');
      hfMat.color.set('#f97316');
    } else if (biomeId === 'frozen_abyss') {
      dMat.color.set('#38bdf8');
      dMat.emissive.set('#0284c7');
      pMat.color.set('#7dd3fc');
      // Strict danger language: even ice-zone hazards use a crimson/orange danger border
      hrMat.color.set('#ff2a3c');
      hfMat.color.set('#fb923c');
    } else {
      dMat.color.set('#d97706');
      dMat.emissive.set('#0d9488');
      pMat.color.set('#2dd4bf');
      // Strict danger language: Stone Ruins shock rings use fiery orange/red
      hrMat.color.set('#ff2a3c');
      hfMat.color.set('#f97316');
    }

    this.speedPads.length = 0;
    for (const a of speedPadAnchors) {
      this.speedPads.push({ x: a.x, z: a.z, cooldown: 0 });
    }
    this.reset(true);
  }

  reset(seedInitial = true): void {
    const ic = ARENA_INTERACTIVE_CONFIG;
    this.destRespawnTimer = ic.destructibles.respawnIntervalSec;
    this.crystalRespawnTimer = ic.volatileCrystals.respawnIntervalSec;
    this.hazardTimer = ic.environmentalHazards.spawnIntervalSec * 0.7;
    this.fireCircleTimer = ic.fireCircles.spawnIntervalDefaultSec * 0.65;
    this.frozenCircleTimer = ic.frozenCircles.spawnIntervalDefaultSec * 0.8;
    this.prevBossSurgePhase = 0;
    this.goodTowerRespawnTimer = ic.towers.goodRespawnIntervalSec;
    this.miniBossTowerRespawnTimer = ic.towers.miniBossInitialDelaySec;
    this.goodTowerKindCursor = 0;

    for (let i = 0; i < this.fireCircles.length; i++) {
      this.fireCircles[i].active = false;
      this.fireCircles[i].stage = 'telegraph';
      this.fireCircles[i].age = 0;
    }

    for (let i = 0; i < this.frozenCircles.length; i++) {
      this.frozenCircles[i].active = false;
      this.frozenCircles[i].stage = 'telegraph';
      this.frozenCircles[i].age = 0;
    }

    for (let i = 0; i < this.towers.length; i++) {
      this.towers[i].active = false;
      this.towers[i].spent = false;
      this.towers[i].chargeProgress = 0;
      this.towers[i].insideRing = false;
      this.towers[i].locked = false;
    }

    for (let i = 0; i < this.destructibles.length; i++) {
      this.destructibles[i].active = false;
      this.destMesh.setMatrixAt(i, this.zeroMatrix);
    }
    for (let i = 0; i < this.crystals.length; i++) {
      this.crystals[i].active = false;
      this.crystals[i].armed = false;
      this.crystalMesh.setMatrixAt(i, this.zeroMatrix);
      this.crystalDashRingMesh.setMatrixAt(i, this.zeroMatrix);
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
      const initialKinds: TowerKind[] = ['heal', 'power', 'shield'];
      for (let i = 0; i < ARENA_INTERACTIVE_CONFIG.towers.goodInitialCount; i++) {
        const k = initialKinds[this.goodTowerKindCursor % initialKinds.length];
        this.goodTowerKindCursor++;
        this.trySpawnTower(k, 0, 0);
      }
    }
    this.syncMatrices(0);
  }

  /**
   * Immediately reverts Fire & Frozen Circle surge timers and caps back to baseline
   * whenever a Boss or Mini-Boss is defeated or the run resets/ends.
   */
  resetBossSurge(): void {
    const ic = ARENA_INTERACTIVE_CONFIG;
    const baseFireInterval =
      this.biomeId === 'infernal_caldera'
        ? ic.fireCircles.spawnIntervalCalderaSec
        : ic.fireCircles.spawnIntervalDefaultSec;
    const baseFrozenInterval =
      this.biomeId === 'frozen_abyss'
        ? ic.frozenCircles.spawnIntervalFrozenAbyssSec
        : ic.frozenCircles.spawnIntervalDefaultSec;
    if (this.prevBossSurgePhase >= 2) {
      this.fireCircleTimer = Math.max(this.fireCircleTimer, baseFireInterval * 0.75);
      this.frozenCircleTimer = Math.max(this.frozenCircleTimer, baseFrozenInterval * 0.75);
    }
    this.prevBossSurgePhase = 0;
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
        cb.onVolatileArmed?.(c.x, c.z);
        hitSomething = true;
      }
    }
    return hitSomething;
  }

  getTowerHudStatus(playerX: number, playerZ: number) {
    const captureRad = ARENA_INTERACTIVE_CONFIG.towers.captureRadius;
    let best: MapTowerSlot | null = null;
    let bestDist = Infinity;

    for (let i = 0; i < this.towers.length; i++) {
      const t = this.towers[i];
      if (!t.active || t.spent) continue;
      const d = Math.hypot(t.x - playerX, t.z - playerZ);
      // Surface HUD bar when standing inside the ring OR partially charged while stepping briefly out
      if (d <= captureRad || t.chargeProgress > 0.02) {
        if (d < bestDist) {
          bestDist = d;
          best = t;
        }
      }
    }
    if (!best) return null;
    const meta = TOWER_COLORS[best.kind];
    return {
      kind: best.kind,
      label: meta.label,
      sublabel: meta.sublabel,
      color: meta.main,
      progressRatio: Math.max(0, Math.min(1, best.chargeProgress)),
      insideRing: best.insideRing,
      locked: best.locked,
    };
  }

  trySpawnTower(kind: TowerKind, playerX: number, playerZ: number): boolean {
    const slot = this.towers.find((t) => !t.active);
    if (!slot) return false;
    const tc = ARENA_INTERACTIVE_CONFIG.towers;
    const limit = ARENA_HALF_SIZE - 6.5;

    for (let attempt = 0; attempt < 28; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r = 15 + Math.random() * 34;
      const x = Math.max(-limit, Math.min(limit, playerX + Math.cos(a) * r));
      const z = Math.max(-limit, Math.min(limit, playerZ + Math.sin(a) * r));

      // Keep clear of [0, 0] spawn center
      if (Math.hypot(x, z) < 12) continue;

      let blocked = false;
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + tc.captureRadius + 1.8) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      for (let i = 0; i < this.towers.length; i++) {
        const other = this.towers[i];
        if (other.active && Math.hypot(x - other.x, z - other.z) < tc.minTowerSpacing) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      slot.active = true;
      slot.spent = false;
      slot.spentTimer = 0;
      slot.kind = kind;
      slot.x = x;
      slot.z = z;
      slot.chargeProgress = 0;
      slot.insideRing = false;
      slot.locked = false;
      return true;
    }
    return false;
  }

  update(
    dt: number,
    elapsed: number,
    playerX: number,
    playerZ: number,
    isDashing: boolean,
    hasActiveBossOrMiniBoss: boolean,
    cb: InteractivesCallbacks,
    playerVx = 0,
    playerVz = 0,
    allowFrozenTarget = true,
    bossRageState: { phase: 1 | 2 | 3; isMainBoss: boolean; hazardReliefActive?: boolean } | null = null
  ): void {
    const ic = ARENA_INTERACTIVE_CONFIG;
    this.playerXRef = playerX;
    this.playerZRef = playerZ;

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
      this.hitAtPoint(playerX, playerZ, 1.25, cb);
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

    // 4. Chargeable Map Towers (Good Support Towers + Risk-Reward Mini-Boss Tower)
    const tc = ic.towers;
    let activeGoodCount = 0;
    let activeMiniCount = 0;
    for (let i = 0; i < this.towers.length; i++) {
      const t = this.towers[i];
      if (!t.active) continue;
      if (t.kind === 'miniboss') activeMiniCount++;
      else activeGoodCount++;

      if (t.spent) {
        t.spentTimer -= dt;
        if (t.spentTimer <= 0) {
          t.active = false;
          t.spent = false;
        }
        continue;
      }

      t.locked = t.kind === 'miniboss' && hasActiveBossOrMiniBoss;
      const dist = Math.hypot(playerX - t.x, playerZ - t.z);
      t.insideRing = dist <= tc.captureRadius;

      if (t.insideRing && !t.locked) {
        const chargeDur = t.kind === 'miniboss' ? tc.miniBossChargeDurationSec : tc.goodChargeDurationSec;
        t.chargeProgress = Math.min(1, t.chargeProgress + dt / chargeDur);
        cb.onTowerChargeTick?.(t.kind, t.chargeProgress);
        if (t.chargeProgress >= 1) {
          t.spent = true;
          t.spentTimer = tc.spentDespawnDelaySec;
          t.insideRing = false;
          cb.onTowerActivated(t.kind, t.x, t.z);
        }
      } else if (t.chargeProgress > 0) {
        // Gentle ~3s decay when stepping out briefly to dodge attacks
        t.chargeProgress = Math.max(0, t.chargeProgress - dt / tc.decayDurationSec);
      }
    }

    // Periodic Tower Respawn (keeping 2-3 Good Towers and 1 Mini-Boss Tower active)
    if (activeGoodCount < tc.goodMaxActive) {
      this.goodTowerRespawnTimer -= dt;
      if (this.goodTowerRespawnTimer <= 0) {
        this.goodTowerRespawnTimer = tc.goodRespawnIntervalSec;
        const goodCycle: TowerKind[] = ['heal', 'power', 'shield'];
        const kind = goodCycle[this.goodTowerKindCursor % goodCycle.length];
        this.goodTowerKindCursor++;
        this.trySpawnTower(kind, playerX, playerZ);
      }
    } else {
      this.goodTowerRespawnTimer = tc.goodRespawnIntervalSec;
    }

    if (activeMiniCount < tc.miniBossMaxActive && !hasActiveBossOrMiniBoss) {
      this.miniBossTowerRespawnTimer -= dt;
      if (this.miniBossTowerRespawnTimer <= 0) {
        this.miniBossTowerRespawnTimer = tc.miniBossRespawnIntervalSec;
        this.trySpawnTower('miniboss', playerX, playerZ);
      }
    }

    // 5. Biome Environmental Hazards (suppressed during boss fights for readability)
    if (!hasActiveBossOrMiniBoss) {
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

    // 6. Random Telegraphed Fire Circles + 7. Sudden Frozen Circles (escalate during <=50% Enraged & <=10% Berserk)
    const fcCfg = ic.fireCircles;
    const fzCfg = ic.frozenCircles;
    const baseFireInterval =
      this.biomeId === 'infernal_caldera' ? fcCfg.spawnIntervalCalderaSec : fcCfg.spawnIntervalDefaultSec;
    const baseFrozenInterval =
      this.biomeId === 'frozen_abyss' ? fzCfg.spawnIntervalFrozenAbyssSec : fzCfg.spawnIntervalDefaultSec;

    const currentSurgePhase: 0 | 1 | 2 | 3 = bossRageState ? bossRageState.phase : 0;
    const rageSpec = bossRageState
      ? BOSS_RAGE_CONFIG[bossRageState.isMainBoss ? 'boss' : 'miniBoss'][bossRageState.phase]
      : null;

    const reliefRateMult =
      bossRageState && bossRageState.hazardReliefActive
        ? ADAPTIVE_BOSS_HAZARDS.reliefSpawnRateMultiplier
        : ADAPTIVE_BOSS_HAZARDS.normalSpawnRateMultiplier;
    const fireRateMult = (rageSpec ? rageSpec.fireCircleRateMult : 1.0) * reliefRateMult;
    const frozenRateMult = (rageSpec ? rageSpec.frozenCircleRateMult : 1.0) * reliefRateMult;

    const fireInterval = baseFireInterval / fireRateMult;
    const frozenInterval = baseFrozenInterval / frozenRateMult;
    const fireCap = fcCfg.maxActive + (rageSpec ? rageSpec.fireExtraCap : 0);
    const frozenCap = fzCfg.maxActive + (rageSpec ? rageSpec.frozenExtraCap : 0);

    // Clamp timers down right away on rage escalation, and revert immediately on boss defeat
    if (currentSurgePhase > this.prevBossSurgePhase && currentSurgePhase >= 2) {
      this.fireCircleTimer = Math.min(this.fireCircleTimer, fireInterval * 0.45);
      this.frozenCircleTimer = Math.min(this.frozenCircleTimer, frozenInterval * 0.45);
    } else if (this.prevBossSurgePhase >= 2 && currentSurgePhase < 2) {
      this.fireCircleTimer = Math.max(this.fireCircleTimer, baseFireInterval * 0.75);
      this.frozenCircleTimer = Math.max(this.frozenCircleTimer, baseFrozenInterval * 0.75);
    }
    this.prevBossSurgePhase = currentSurgePhase;

    this.fireCircleTimer -= dt;
    if (this.fireCircleTimer <= 0) {
      this.fireCircleTimer = fireInterval;
      const minBurst = currentSurgePhase === 3 ? fcCfg.burstCountMin + 1 : fcCfg.burstCountMin;
      const maxBurst = currentSurgePhase === 3 ? fcCfg.burstCountMax + 1 : fcCfg.burstCountMax;
      const burstCount = minBurst + Math.floor(Math.random() * (maxBurst - minBurst + 1));
      for (let b = 0; b < burstCount; b++) {
        this.trySpawnFireCircle(playerX, playerZ, fireCap);
      }
    }

    for (let i = 0; i < this.fireCircles.length; i++) {
      const fc = this.fireCircles[i];
      if (!fc.active) continue;
      fc.age += dt;
      if (fc.stage === 'telegraph') {
        if (fc.age >= fc.telegraphSec) {
          fc.stage = 'burning';
          fc.age = 0;
          fc.damageTickTimer = 0.05;
          cb.onFireCircleIgnite?.(fc.x, fc.z, fc.radius);
        }
      } else {
        fc.damageTickTimer -= dt;
        if (fc.damageTickTimer <= 0) {
          fc.damageTickTimer = fcCfg.tickIntervalSec;
          cb.onFireCircleTick?.(fc.x, fc.z, fc.radius);
        }
        if (fc.age >= fc.activeDurationSec) {
          fc.active = false;
        }
      }
    }

    // 7. Sudden Frozen Circle Hazards (Fast 0.5s Telegraph -> Instant Snap -> 0.72s Spike Linger)
    if (allowFrozenTarget) {
      this.frozenCircleTimer -= dt;
      if (this.frozenCircleTimer <= 0) {
        this.frozenCircleTimer = frozenInterval;
        const fzBurst = currentSurgePhase === 3 ? 2 : 1;
        for (let b = 0; b < fzBurst; b++) {
          const placed = this.trySpawnFrozenCircle(playerX, playerZ, playerVx, playerVz, frozenCap);
          if (placed && b === 0) {
            cb.onFrozenCircleSpawn?.(placed.x, placed.z, placed.radius);
          }
        }
      }
    }

    for (let i = 0; i < this.frozenCircles.length; i++) {
      const fr = this.frozenCircles[i];
      if (!fr.active) continue;
      fr.age += dt;
      if (fr.stage === 'telegraph') {
        if (fr.age >= fr.telegraphSec) {
          fr.stage = 'burst';
          fr.age = 0;
          cb.onFrozenCircleSnap?.(fr.x, fr.z, fr.radius);
        }
      } else if (fr.age >= fr.burstLingerSec) {
        fr.active = false;
      }
    }

    this.syncMatrices(elapsed);
  }

  trySpawnFrozenCircle(
    playerX: number,
    playerZ: number,
    playerVx = 0,
    playerVz = 0,
    maxAllowed: number = ARENA_INTERACTIVE_CONFIG.frozenCircles.maxActive
  ): FrozenCircleSlot | null {
    const fzCfg = ARENA_INTERACTIVE_CONFIG.frozenCircles;
    let activeCount = 0;
    let freeSlot: FrozenCircleSlot | null = null;
    for (let i = 0; i < this.frozenCircles.length; i++) {
      if (this.frozenCircles[i].active) activeCount++;
      else if (!freeSlot) freeSlot = this.frozenCircles[i];
    }
    if (activeCount >= maxAllowed || !freeSlot) return null;
    const slot = freeSlot;

    const spd = Math.hypot(playerVx, playerVz);
    const dirX = spd > 0.4 ? playerVx / spd : 0;
    const dirZ = spd > 0.4 ? playerVz / spd : 0;
    const leadMag = spd > 0.4 ? fzCfg.leadDistanceBase : 0.4;
    const limit = ARENA_HALF_SIZE - fzCfg.radius - 1.5;

    for (let attempt = 0; attempt < 16; attempt++) {
      const jitterA = Math.random() * Math.PI * 2;
      const jitterR = Math.sqrt(Math.random()) * fzCfg.leadOffsetRadius;
      const x = Math.max(-limit, Math.min(limit, playerX + dirX * leadMag + Math.cos(jitterA) * jitterR));
      const z = Math.max(-limit, Math.min(limit, playerZ + dirZ * leadMag + Math.sin(jitterA) * jitterR));

      let blocked = false;
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + fzCfg.radius * 0.5) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      for (let i = 0; i < this.towers.length; i++) {
        const tw = this.towers[i];
        if (tw.active && !tw.spent && Math.hypot(x - tw.x, z - tw.z) < fzCfg.minSpacingFromGoodTower) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      for (let i = 0; i < this.frozenCircles.length; i++) {
        const other = this.frozenCircles[i];
        if (other.active && Math.hypot(x - other.x, z - other.z) < fzCfg.minSpacingBetweenCircles) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      slot.active = true;
      slot.stage = 'telegraph';
      slot.x = x;
      slot.z = z;
      slot.radius = fzCfg.radius;
      slot.age = 0;
      slot.telegraphSec = fzCfg.telegraphSec;
      slot.burstLingerSec = fzCfg.burstLingerSec;
      return slot;
    }
    return null;
  }

  trySpawnFireCircle(
    playerX: number,
    playerZ: number,
    maxAllowed: number = ARENA_INTERACTIVE_CONFIG.fireCircles.maxActive
  ): boolean {
    const fcCfg = ARENA_INTERACTIVE_CONFIG.fireCircles;
    let activeCount = 0;
    let freeSlot: FireCircleSlot | null = null;
    for (let i = 0; i < this.fireCircles.length; i++) {
      if (this.fireCircles[i].active) activeCount++;
      else if (!freeSlot) freeSlot = this.fireCircles[i];
    }
    if (activeCount >= maxAllowed || !freeSlot) return false;
    const slot = freeSlot;

    const limit = ARENA_HALF_SIZE - fcCfg.radius - 1.8;
    for (let attempt = 0; attempt < 18; attempt++) {
      const a = Math.random() * Math.PI * 2;
      const r =
        fcCfg.minDistFromPlayer +
        Math.random() * (fcCfg.maxDistFromPlayer - fcCfg.minDistFromPlayer);
      const x = Math.max(-limit, Math.min(limit, playerX + Math.cos(a) * r));
      const z = Math.max(-limit, Math.min(limit, playerZ + Math.sin(a) * r));

      let blocked = false;
      for (let i = 0; i < this.obstacles.length; i++) {
        const obs = this.obstacles[i];
        if (Math.hypot(x - obs.x, z - obs.z) < obs.radius + fcCfg.radius * 0.6) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      for (let i = 0; i < this.towers.length; i++) {
        const tw = this.towers[i];
        if (tw.active && !tw.spent && Math.hypot(x - tw.x, z - tw.z) < fcCfg.minSpacingFromGoodTower) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      for (let i = 0; i < this.fireCircles.length; i++) {
        const other = this.fireCircles[i];
        if (other.active && Math.hypot(x - other.x, z - other.z) < fcCfg.minSpacingBetweenCircles) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;

      slot.active = true;
      slot.stage = 'telegraph';
      slot.x = x;
      slot.z = z;
      slot.radius = fcCfg.radius;
      slot.age = 0;
      slot.telegraphSec = fcCfg.telegraphSec;
      slot.activeDurationSec = fcCfg.activeDurationSec;
      slot.damageTickTimer = 0;
      return true;
    }
    return false;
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
        this.crystalDashRingMesh.setMatrixAt(i, this.zeroMatrix);
        this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }
      const pulse = c.armed ? 1.24 + Math.sin(elapsed * 28) * 0.22 : 1.0 + Math.sin(elapsed * 4 + i) * 0.08;
      d.position.set(c.x, 0.95 + Math.sin(elapsed * 3.5 + i) * 0.1, c.z);
      d.rotation.set(0.25, elapsed * (c.armed ? 9 : 1.8), 0);
      d.scale.set(pulse, pulse * 1.1, pulse);
      d.updateMatrix();
      this.crystalMesh.setMatrixAt(i, d.matrix);

      if (c.armed) {
        this.crystalDashRingMesh.setMatrixAt(i, this.zeroMatrix);
        const armPulse = 0.96 + Math.sin(elapsed * 24) * 0.05;
        d.position.set(c.x, 0.08, c.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(armPulse, 1, armPulse);
        d.updateMatrix();
        this.crystalRingMesh.setMatrixAt(i, d.matrix);
      } else {
        this.crystalRingMesh.setMatrixAt(i, this.zeroMatrix);
        const pDist = Math.hypot(c.x - this.playerXRef, c.z - this.playerZRef);
        // Brighten subtle dashed ground ring as the player gets close (< 13m)
        const prox = pDist < 13 ? Math.min(1, (13 - pDist) / 7) : 0;
        this.tempColor.setRGB(
          0.38 + prox * 0.62,
          0.18 + prox * 0.56,
          0.03 + prox * 0.12
        );
        this.crystalDashRingMesh.setColorAt(i, this.tempColor);
        d.position.set(c.x, 0.07, c.z);
        d.rotation.set(0, elapsed * 0.35, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        this.crystalDashRingMesh.setMatrixAt(i, d.matrix);
      }
    }
    this.crystalMesh.instanceMatrix.needsUpdate = true;
    this.crystalDashRingMesh.instanceMatrix.needsUpdate = true;
    if (this.crystalDashRingMesh.instanceColor) this.crystalDashRingMesh.instanceColor.needsUpdate = true;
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

    const spentDelay = Math.max(0.01, ARENA_INTERACTIVE_CONFIG.towers.spentDespawnDelaySec);
    for (let i = 0; i < MAX_TOWER_SLOTS; i++) {
      const t = this.towers[i];
      if (!t.active) {
        this.goodTowerPillarMesh.setMatrixAt(i, this.zeroMatrix);
        this.goodTowerGemMesh.setMatrixAt(i, this.zeroMatrix);
        this.miniTowerBeaconMesh.setMatrixAt(i, this.zeroMatrix);
        this.miniTowerShardMesh.setMatrixAt(i, this.zeroMatrix);
        this.towerOuterRingMesh.setMatrixAt(i, this.zeroMatrix);
        this.towerFillDiscMesh.setMatrixAt(i, this.zeroMatrix);
        continue;
      }

      const spentProgress = t.spent ? 1 - Math.max(0, t.spentTimer) / spentDelay : 0;
      const sinkY = t.spent ? -1.45 * spentProgress : 0;
      const scaleFade = t.spent ? Math.max(0.05, 1 - spentProgress * 0.85) : 1;
      const isMini = t.kind === 'miniboss';
      const meta = TOWER_COLORS[t.kind];
      this.tempColor.set(t.locked ? '#64748b' : meta.main);
      if (t.spent) this.tempColor.multiplyScalar(0.28);
      else if (t.insideRing) this.tempColor.multiplyScalar(1.35);

      if (isMini) {
        this.goodTowerPillarMesh.setMatrixAt(i, this.zeroMatrix);
        this.goodTowerGemMesh.setMatrixAt(i, this.zeroMatrix);

        d.position.set(t.x, 1.62 + sinkY, t.z);
        d.rotation.set(0, t.bobPhase, 0);
        d.scale.set(scaleFade, scaleFade, scaleFade);
        d.updateMatrix();
        this.miniTowerBeaconMesh.setMatrixAt(i, d.matrix);
        this.miniTowerBeaconMesh.setColorAt(i, this.tempColor);

        d.position.set(t.x, 3.65 + Math.sin(elapsed * 3.8 + t.bobPhase) * 0.16 + sinkY, t.z);
        d.rotation.set(0.3, elapsed * (t.insideRing ? 4.5 : 1.8), 0);
        d.scale.set(scaleFade, scaleFade * 1.15, scaleFade);
        d.updateMatrix();
        this.miniTowerShardMesh.setMatrixAt(i, d.matrix);
        this.miniTowerShardMesh.setColorAt(i, this.tempColor);
      } else {
        this.miniTowerBeaconMesh.setMatrixAt(i, this.zeroMatrix);
        this.miniTowerShardMesh.setMatrixAt(i, this.zeroMatrix);

        d.position.set(t.x, 1.35 + sinkY, t.z);
        d.rotation.set(0, t.bobPhase, 0);
        d.scale.set(scaleFade, scaleFade, scaleFade);
        d.updateMatrix();
        this.goodTowerPillarMesh.setMatrixAt(i, d.matrix);
        this.goodTowerPillarMesh.setColorAt(i, this.tempColor);

        d.position.set(t.x, 3.25 + Math.sin(elapsed * 3.2 + t.bobPhase) * 0.15 + sinkY, t.z);
        d.rotation.set(0, elapsed * (t.insideRing ? 4.2 : 1.5), 0);
        d.scale.set(scaleFade, scaleFade * 1.25, scaleFade);
        d.updateMatrix();
        this.goodTowerGemMesh.setMatrixAt(i, d.matrix);
        this.goodTowerGemMesh.setColorAt(i, this.tempColor);
      }

      // Ground outer capture ring
      const outerPulse = t.spent
        ? scaleFade
        : t.insideRing && !t.locked
          ? 1.0 + Math.sin(elapsed * 8) * 0.03
          : 0.96 + Math.sin(elapsed * 3.2 + t.bobPhase) * 0.03;
      d.position.set(t.x, 0.07, t.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(outerPulse, 1, outerPulse);
      d.updateMatrix();
      this.towerOuterRingMesh.setMatrixAt(i, d.matrix);
      this.towerOuterRingMesh.setColorAt(i, this.tempColor);

      // Inner smooth fill disc reflecting 0% -> 100% charge progress
      if (t.chargeProgress > 0.01 && !t.spent && !t.locked) {
        const fillScale = 0.06 + t.chargeProgress * 0.94;
        d.position.set(t.x, 0.06, t.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(fillScale, 1, fillScale);
        d.updateMatrix();
        this.towerFillDiscMesh.setMatrixAt(i, d.matrix);
        this.towerFillDiscMesh.setColorAt(i, this.tempColor);
      } else {
        this.towerFillDiscMesh.setMatrixAt(i, this.zeroMatrix);
      }
    }
    this.goodTowerPillarMesh.instanceMatrix.needsUpdate = true;
    this.goodTowerGemMesh.instanceMatrix.needsUpdate = true;
    this.miniTowerBeaconMesh.instanceMatrix.needsUpdate = true;
    this.miniTowerShardMesh.instanceMatrix.needsUpdate = true;
    this.towerOuterRingMesh.instanceMatrix.needsUpdate = true;
    this.towerFillDiscMesh.instanceMatrix.needsUpdate = true;
    if (this.goodTowerPillarMesh.instanceColor) this.goodTowerPillarMesh.instanceColor.needsUpdate = true;
    if (this.goodTowerGemMesh.instanceColor) this.goodTowerGemMesh.instanceColor.needsUpdate = true;
    if (this.miniTowerBeaconMesh.instanceColor) this.miniTowerBeaconMesh.instanceColor.needsUpdate = true;
    if (this.miniTowerShardMesh.instanceColor) this.miniTowerShardMesh.instanceColor.needsUpdate = true;
    if (this.towerOuterRingMesh.instanceColor) this.towerOuterRingMesh.instanceColor.needsUpdate = true;
    if (this.towerFillDiscMesh.instanceColor) this.towerFillDiscMesh.instanceColor.needsUpdate = true;

    // Sync Fire Circles (Stage 1 Telegraph -> Stage 3 Burning Ember Disc + 6 Flickering Low-Poly Flames)
    for (let i = 0; i < this.fireCircles.length; i++) {
      const fc = this.fireCircles[i];
      if (!fc.active) {
        this.fireTeleRingMesh.setMatrixAt(i, this.zeroMatrix);
        this.fireTeleFillMesh.setMatrixAt(i, this.zeroMatrix);
        this.fireGroundDiscMesh.setMatrixAt(i, this.zeroMatrix);
        this.fireGroundBorderMesh.setMatrixAt(i, this.zeroMatrix);
        for (let f = 0; f < 6; f++) {
          this.fireFlamesMesh.setMatrixAt(i * 6 + f, this.zeroMatrix);
        }
        continue;
      }

      if (fc.stage === 'telegraph') {
        const prog = Math.min(1, fc.age / Math.max(0.01, fc.telegraphSec));
        d.position.set(fc.x, 0.08, fc.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(fc.radius, 1, fc.radius);
        d.updateMatrix();
        this.fireTeleRingMesh.setMatrixAt(i, d.matrix);

        const fillRad = Math.max(0.12, fc.radius * prog);
        d.position.set(fc.x, 0.075, fc.z);
        d.scale.set(fillRad, 1, fillRad);
        d.updateMatrix();
        this.fireTeleFillMesh.setMatrixAt(i, d.matrix);

        this.fireGroundDiscMesh.setMatrixAt(i, this.zeroMatrix);
        this.fireGroundBorderMesh.setMatrixAt(i, this.zeroMatrix);
        for (let f = 0; f < 6; f++) {
          this.fireFlamesMesh.setMatrixAt(i * 6 + f, this.zeroMatrix);
        }
      } else {
        this.fireTeleRingMesh.setMatrixAt(i, this.zeroMatrix);
        this.fireTeleFillMesh.setMatrixAt(i, this.zeroMatrix);

        const rem = Math.max(0, fc.activeDurationSec - fc.age);
        const fade = Math.min(1, rem / 0.45);
        const discRad = fc.radius * (0.94 + Math.sin(elapsed * 12 + fc.seed) * 0.04) * fade;
        d.position.set(fc.x, 0.07, fc.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(discRad, 1, discRad);
        d.updateMatrix();
        this.fireGroundDiscMesh.setMatrixAt(i, d.matrix);

        const borderRad = fc.radius * (0.98 + Math.sin(elapsed * 16 + fc.seed) * 0.04) * fade;
        d.position.set(fc.x, 0.085, fc.z);
        d.scale.set(borderRad, 1, borderRad);
        d.updateMatrix();
        this.fireGroundBorderMesh.setMatrixAt(i, d.matrix);

        for (let f = 0; f < 6; f++) {
          const ang = fc.seed + (f / 6) * Math.PI * 2 + elapsed * 1.4;
          const radial = fc.radius * (0.35 + ((f * 37) % 10) * 0.048) * fade;
          const fx = fc.x + Math.cos(ang) * radial;
          const fz = fc.z + Math.sin(ang) * radial;
          const flicker = 0.72 + Math.sin(elapsed * 18 + f * 2.1 + fc.seed) * 0.35;
          d.position.set(fx, 0.38 * flicker * fade, fz);
          d.rotation.set(0, elapsed * 3 + f, 0);
          d.scale.set(0.9 * fade, 1.15 * flicker * fade, 0.9 * fade);
          d.updateMatrix();
          this.fireFlamesMesh.setMatrixAt(i * 6 + f, d.matrix);
        }
      }
    }
    this.fireTeleRingMesh.instanceMatrix.needsUpdate = true;
    this.fireTeleFillMesh.instanceMatrix.needsUpdate = true;
    this.fireGroundDiscMesh.instanceMatrix.needsUpdate = true;
    this.fireGroundBorderMesh.instanceMatrix.needsUpdate = true;
    this.fireFlamesMesh.instanceMatrix.needsUpdate = true;

    // Sync Sudden Frozen Circles (Crimson Danger Outer Rim + Closing Jagged Violet Ring -> Popping Ice Spikes)
    for (let i = 0; i < this.frozenCircles.length; i++) {
      const fr = this.frozenCircles[i];
      if (!fr.active) {
        this.frozenTeleOuterMesh.setMatrixAt(i, this.zeroMatrix);
        this.frozenTeleClosingMesh.setMatrixAt(i, this.zeroMatrix);
        this.frozenBurstDiscMesh.setMatrixAt(i, this.zeroMatrix);
        for (let s = 0; s < 8; s++) {
          this.frozenSpikesMesh.setMatrixAt(i * 8 + s, this.zeroMatrix);
        }
        continue;
      }

      if (fr.stage === 'telegraph') {
        const prog = Math.min(1, fr.age / Math.max(0.01, fr.telegraphSec));
        d.position.set(fr.x, 0.09, fr.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(fr.radius, 1, fr.radius);
        d.updateMatrix();
        this.frozenTeleOuterMesh.setMatrixAt(i, d.matrix);

        // Rapidly closing jagged ring from outer edge inward (1.0 -> 0.14)
        const closingRad = fr.radius * Math.max(0.14, 1 - prog * 0.86);
        d.position.set(fr.x, 0.095, fr.z);
        d.rotation.set(0, elapsed * 5 + fr.seed, 0);
        d.scale.set(closingRad, 1, closingRad);
        d.updateMatrix();
        this.frozenTeleClosingMesh.setMatrixAt(i, d.matrix);

        this.frozenBurstDiscMesh.setMatrixAt(i, this.zeroMatrix);
        for (let s = 0; s < 8; s++) {
          this.frozenSpikesMesh.setMatrixAt(i * 8 + s, this.zeroMatrix);
        }
      } else {
        this.frozenTeleClosingMesh.setMatrixAt(i, this.zeroMatrix);
        const melt = 1 - Math.min(1, fr.age / Math.max(0.01, fr.burstLingerSec));
        const popScale = fr.age < 0.1 ? fr.age / 0.1 : melt;

        d.position.set(fr.x, 0.085, fr.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(fr.radius * melt, 1, fr.radius * melt);
        d.updateMatrix();
        this.frozenTeleOuterMesh.setMatrixAt(i, d.matrix);

        d.position.set(fr.x, 0.078, fr.z);
        d.rotation.set(0, fr.seed, 0);
        d.scale.set(fr.radius * melt, 1, fr.radius * melt);
        d.updateMatrix();
        this.frozenBurstDiscMesh.setMatrixAt(i, d.matrix);

        for (let s = 0; s < 8; s++) {
          const isCenter = s === 7;
          const ang = fr.seed + (s / 7) * Math.PI * 2;
          const rOff = isCenter ? 0 : fr.radius * (0.45 + (s % 2) * 0.35);
          const sx = fr.x + Math.cos(ang) * rOff;
          const sz = fr.z + Math.sin(ang) * rOff;
          const hScale = (isCenter ? 1.45 : 0.95) * Math.max(0.05, popScale);
          d.position.set(sx, 0.52 * hScale, sz);
          d.rotation.set(isCenter ? 0 : Math.sin(ang) * 0.25, ang, isCenter ? 0 : -Math.cos(ang) * 0.25);
          d.scale.set(Math.max(0.05, popScale), hScale, Math.max(0.05, popScale));
          d.updateMatrix();
          this.frozenSpikesMesh.setMatrixAt(i * 8 + s, d.matrix);
        }
      }
    }
    this.frozenTeleOuterMesh.instanceMatrix.needsUpdate = true;
    this.frozenTeleClosingMesh.instanceMatrix.needsUpdate = true;
    this.frozenBurstDiscMesh.instanceMatrix.needsUpdate = true;
    this.frozenSpikesMesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    const meshes = [
      this.destMesh,
      this.crystalMesh,
      this.crystalDashRingMesh,
      this.crystalRingMesh,
      this.padMesh,
      this.hazardRingMesh,
      this.hazardFillMesh,
      this.goodTowerPillarMesh,
      this.goodTowerGemMesh,
      this.miniTowerBeaconMesh,
      this.miniTowerShardMesh,
      this.towerOuterRingMesh,
      this.towerFillDiscMesh,
      this.fireTeleRingMesh,
      this.fireTeleFillMesh,
      this.fireGroundDiscMesh,
      this.fireGroundBorderMesh,
      this.fireFlamesMesh,
      this.frozenTeleOuterMesh,
      this.frozenTeleClosingMesh,
      this.frozenBurstDiscMesh,
      this.frozenSpikesMesh,
    ];
    for (const m of meshes) {
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
  }
}
