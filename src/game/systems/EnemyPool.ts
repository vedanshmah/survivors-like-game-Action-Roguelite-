import * as THREE from 'three';
import {
  BOSS_BERSERK_AI_CONFIG,
  BOSS_ORDER,
  BOSS_RAGE_CONFIG,
  BOSS_ROSTER,
  BOSS_SCHEDULE_CONFIG,
  RogueWindow,
  rollMainBossRogueWindows,
  rollMiniBossRogueWindows,
} from '../data/bosses';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { ENEMY_BEHAVIOR_CONFIG } from '../data/enemyBehaviors';
import { SpatialEntity, SpatialHashGrid } from '../engine/SpatialHashGrid';
import { BossId, EnemyArchetypeId } from '../types';
import { ARENA_HALF_SIZE, ArenaObstacle } from '../world/ArenaWorld';
import { buildBossGeometry, buildEnemyGeometry, buildMiniBossGeometry } from '../world/LowPolyModels';
import { DIFFICULTY_SCALING_CONFIG } from './DifficultyScaling';
import { STATUS_CONFIG } from './CombatPipeline';

export type EnemyActionKind =
  | 'none'
  | 'stalker_windup'
  | 'stalker_dash'
  | 'spitter_windup'
  | 'frost_windup'
  | 'golem_slam'
  | 'pyro_strike'
  | 'mini_dash';

export interface EnemyEntity extends SpatialEntity {
  slotIndex: number;
  poolIndex: number;
  archetype: EnemyArchetypeId;
  hp: number;
  maxHp: number;
  speed: number;
  contactDamage: number;
  knockbackResist: number;
  xpValue: number;
  isElite: boolean;
  isBoss: boolean;
  vx: number;
  vz: number;
  kbx: number;
  kbz: number;
  yaw: number;
  scale: number;
  flashTimer: number;
  burnTimer: number;
  burnDps: number;
  poisonTimer: number;
  poisonDps: number;
  chillTimer: number;
  shockTimer: number;
  shockDps: number;
  comboCooldownTimer: number;
  dotTickTimer: number;
  rangedCooldown: number;
  specialTimer: number;
  // Distinct AI action & telegraph state
  actionKind: EnemyActionKind;
  actionTimer: number;
  actionDuration: number;
  aimX: number;
  aimZ: number;
  targetX: number;
  targetZ: number;
  // Anti-stuck state
  stuckTimer: number;
  unstuckTimer: number;
  unstuckSign: number;
  // Boss & Mini-Boss state
  bossId: BossId | null;
  bossPhase: 1 | 2 | 3;
  bossEntranceTimer: number;
  bossAbilityTimer: number;
  bossTelegraphTimer: number;
  bossTelegraphDuration: number;
  bossAttackKind: string;
  bossPhaseIdx: number;
  bossSpiralAngle: number;
  bossSpiralBurstLeft: number;
  bossSpiralTickTimer: number;
  isBossMinion: boolean;
  isMiniBoss: boolean;
  miniBossName: string;
  bossBaseSpeed: number;
  bossBaseDamage: number;
  bossRecoveryTimer: number;
  bossJumpY: number;
  bossBerserkState: 'none' | 'juke' | 'cutoff_windup' | 'cutoff_surge' | 'jump_windup' | 'jump_air';
  bossBerserkTimer: number;
  bossJukeSign: number;
  bossJukeAngle: number;
  bossCutoffCd: number;
  bossJumpCd: number;
  bossJumpStartX: number;
  bossJumpStartZ: number;
  bossJumpTargetX: number;
  bossJumpTargetZ: number;
  bossTrailTimer: number;
  bossRogueWindows: RogueWindow[];
  bossActiveRogueIdx: number;
  bossRogueFlareTimer: number;
  bossEnragedTriggered: boolean;
  animPhase: number;
}

export type EnemyProjKind = 'plasma' | 'ice' | 'fire' | 'rock' | 'boss_orb';

export interface EnemyProjectile {
  active: boolean;
  kind: EnemyProjKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  damage: number;
  radius: number;
  life: number;
  chillsPlayer: boolean;
  fromBoss: boolean;
}

export interface EnemyHazardZone {
  active: boolean;
  kind: 'blight' | 'scorch' | 'frost';
  fromBoss: boolean;
  x: number;
  z: number;
  radius: number;
  dps: number;
  life: number;
  maxLife: number;
  tickTimer: number;
}

interface TelegraphVisual {
  active: boolean;
  x: number;
  z: number;
  radius: number;
  progress: number;
  color: string;
}

export interface EnemyUpdateCallbacks {
  onBossSlam: (
    bx: number,
    bz: number,
    radius: number,
    dmg: number,
    color?: string,
    doublePulse?: boolean
  ) => void;
  onBossSummon: (bx: number, bz: number, bossPhase: 1 | 2 | 3) => void;
  onBossPhaseChange: (boss: EnemyEntity, newPhase: 2 | 3) => void;
  onBossRogueEnd?: (boss: EnemyEntity, revertPhase: 1 | 2) => void;
  onEnemyDash: (ex: number, ez: number, color: string) => void;
  onEnemyAoEAttack: (
    x: number,
    z: number,
    radius: number,
    dmg: number,
    color: string,
    fromBoss?: boolean
  ) => void;
  onHazardDamagePlayer: (dmg: number, kind: 'blight' | 'scorch' | 'frost', fromBoss?: boolean) => void;
}

const ARCHETYPE_CAPACITIES: Record<EnemyArchetypeId, number> = {
  imp: 160,
  stalker: 90,
  golem: 55,
  spitter: 55,
  blight: 50,
  frostmage: 50,
  pyromancer: 50,
  warden: 6,
};

export const MAX_TOTAL_ENEMIES =
  ARCHETYPE_CAPACITIES.imp +
  ARCHETYPE_CAPACITIES.stalker +
  ARCHETYPE_CAPACITIES.golem +
  ARCHETYPE_CAPACITIES.spitter +
  ARCHETYPE_CAPACITIES.blight +
  ARCHETYPE_CAPACITIES.frostmage +
  ARCHETYPE_CAPACITIES.pyromancer +
  ARCHETYPE_CAPACITIES.warden;

const MAX_TELEGRAPHS = 64;
const MAX_ENEMY_HAZARDS = 24;
const MAX_BOSS_AFTERIMAGES = 24;

interface BossAfterimage {
  active: boolean;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scale: number;
  life: number;
  maxLife: number;
}

const PROJ_COLORS: Record<EnemyProjKind, string> = {
  plasma: '#ff1744',
  ice: '#ff5252',
  fire: '#ff3d00',
  rock: '#e11d48',
  boss_orb: '#ff0040',
};

export class EnemyPool {
  readonly enemies: EnemyEntity[] = [];
  readonly grid = new SpatialHashGrid<EnemyEntity>(2.8);
  readonly enemyProjectiles: EnemyProjectile[] = [];
  readonly enemyHazards: EnemyHazardZone[] = [];

  private readonly meshes: Record<EnemyArchetypeId, THREE.InstancedMesh>;
  private readonly bossMeshes: Record<BossId, THREE.InstancedMesh>;
  private readonly miniBossMesh: THREE.InstancedMesh;
  private readonly shadowMesh: THREE.InstancedMesh;
  private readonly enemyProjMesh: THREE.InstancedMesh;
  private readonly enemyProjRingMesh: THREE.InstancedMesh;
  private readonly telegraphRingMesh: THREE.InstancedMesh;
  private readonly telegraphFillMesh: THREE.InstancedMesh;
  private readonly hazardMesh: THREE.InstancedMesh;
  private readonly bossTelegraphMesh: THREE.Mesh;
  private readonly bossTelegraphMat: THREE.MeshBasicMaterial;
  private readonly bossGroundRingGroup: THREE.Group;
  private readonly bossGroundOuterMat: THREE.MeshBasicMaterial;
  private readonly bossGroundInnerMat: THREE.MeshBasicMaterial;
  private readonly bossGroundFillMat: THREE.MeshBasicMaterial;
  private readonly miniBossGroundRingGroup: THREE.Group;
  private readonly miniBossGroundOuterMat: THREE.MeshBasicMaterial;
  private readonly afterimageMesh: THREE.InstancedMesh;
  private readonly afterimages: BossAfterimage[] = [];
  private afterimageCursor = 0;
  private bossPulseTime = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();
  private readonly neighborBuffer: EnemyEntity[] = [];
  private readonly telegraphQueue: TelegraphVisual[] = [];
  private projCursor = 0;
  private hazardCursor = 0;

  private readonly poolsByType: Record<EnemyArchetypeId, EnemyEntity[]> = {
    imp: [],
    stalker: [],
    golem: [],
    spitter: [],
    blight: [],
    frostmage: [],
    pyromancer: [],
    warden: [],
  };

  constructor(scene: THREE.Scene) {
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.55,
      metalness: 0.1,
    });

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color('#ffffff');

    const shadowGeo = new THREE.CircleGeometry(0.6, 12);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: '#020617',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.shadowMesh = new THREE.InstancedMesh(shadowGeo, shadowMat, MAX_TOTAL_ENEMIES);
    this.shadowMesh.frustumCulled = false;
    this.shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.shadowMesh);

    this.meshes = {} as Record<EnemyArchetypeId, THREE.InstancedMesh>;
    let globalIdx = 0;

    (Object.keys(ARCHETYPE_CAPACITIES) as EnemyArchetypeId[]).forEach((arch) => {
      const cap = ARCHETYPE_CAPACITIES[arch];
      const geo = buildEnemyGeometry(arch);
      const im = new THREE.InstancedMesh(geo, mat, cap);
      im.castShadow = true;
      im.receiveShadow = true;
      im.frustumCulled = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

      for (let s = 0; s < cap; s++) {
        im.setMatrixAt(s, zeroMatrix);
        im.setColorAt(s, white);
        this.shadowMesh.setMatrixAt(globalIdx, zeroMatrix);

        const entity: EnemyEntity = {
          id: globalIdx,
          poolIndex: globalIdx,
          slotIndex: s,
          archetype: arch,
          active: false,
          x: 0,
          z: 0,
          radius: ENEMY_ARCHETYPES[arch].radius,
          hp: 10,
          maxHp: 10,
          speed: 3,
          contactDamage: 8,
          knockbackResist: 0,
          xpValue: 5,
          isElite: false,
          isBoss: !!ENEMY_ARCHETYPES[arch].isBoss,
          vx: 0,
          vz: 0,
          kbx: 0,
          kbz: 0,
          yaw: 0,
          scale: 1,
          flashTimer: 0,
          burnTimer: 0,
          burnDps: 0,
          poisonTimer: 0,
          poisonDps: 0,
          chillTimer: 0,
          shockTimer: 0,
          shockDps: 0,
          comboCooldownTimer: 0,
          dotTickTimer: 0,
          rangedCooldown: 1.5,
          specialTimer: 2.5,
          actionKind: 'none',
          actionTimer: 0,
          actionDuration: 0,
          aimX: 0,
          aimZ: 1,
          targetX: 0,
          targetZ: 0,
          stuckTimer: 0,
          unstuckTimer: 0,
          unstuckSign: 1,
          bossId: null,
          bossPhase: 1,
          bossEntranceTimer: 0,
          bossAbilityTimer: 3.2,
          bossTelegraphTimer: 0,
          bossTelegraphDuration: 1.0,
          bossAttackKind: 'none',
          bossPhaseIdx: 0,
          bossSpiralAngle: 0,
          bossSpiralBurstLeft: 0,
          bossSpiralTickTimer: 0,
          isBossMinion: false,
          isMiniBoss: false,
          miniBossName: '',
          bossBaseSpeed: 3,
          bossBaseDamage: 8,
          bossRecoveryTimer: 0,
          bossJumpY: 0,
          bossBerserkState: 'none',
          bossBerserkTimer: 0,
          bossJukeSign: 1,
          bossJukeAngle: 0.9,
          bossCutoffCd: 0.8,
          bossJumpCd: 1.5,
          bossJumpStartX: 0,
          bossJumpStartZ: 0,
          bossJumpTargetX: 0,
          bossJumpTargetZ: 0,
          bossTrailTimer: 0,
          bossRogueWindows: [],
          bossActiveRogueIdx: -1,
          bossRogueFlareTimer: 0,
          bossEnragedTriggered: false,
          animPhase: Math.random() * Math.PI * 2,
        };
        this.enemies.push(entity);
        this.poolsByType[arch].push(entity);
        globalIdx++;
      }

      this.meshes[arch] = im;
      scene.add(im);
    });

    // Dedicated distinct 3D models per Boss in BOSS_ORDER
    this.bossMeshes = {} as Record<BossId, THREE.InstancedMesh>;
    for (const bId of BOSS_ORDER) {
      const bGeo = buildBossGeometry(bId);
      const bIm = new THREE.InstancedMesh(bGeo, mat, 2);
      bIm.castShadow = true;
      bIm.receiveShadow = true;
      bIm.frustumCulled = false;
      bIm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      bIm.setMatrixAt(0, zeroMatrix);
      bIm.setMatrixAt(1, zeroMatrix);
      bIm.setColorAt(0, white);
      bIm.setColorAt(1, white);
      this.bossMeshes[bId] = bIm;
      scene.add(bIm);
    }

    // Dedicated Mini-Boss Champion mesh (~1.8x-2.0x normal mob silhouette)
    this.miniBossMesh = new THREE.InstancedMesh(buildMiniBossGeometry(), mat, 2);
    this.miniBossMesh.castShadow = true;
    this.miniBossMesh.receiveShadow = true;
    this.miniBossMesh.frustumCulled = false;
    this.miniBossMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.miniBossMesh.setMatrixAt(0, zeroMatrix);
    this.miniBossMesh.setMatrixAt(1, zeroMatrix);
    this.miniBossMesh.setColorAt(0, white);
    this.miniBossMesh.setColorAt(1, white);
    scene.add(this.miniBossMesh);

    // Enemy projectile InstancedMesh: chunky icosahedron spheres + red ground danger rings
    const epGeo = new THREE.IcosahedronGeometry(0.42, 0);
    const epMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.enemyProjMesh = new THREE.InstancedMesh(epGeo, epMat, 220);
    this.enemyProjMesh.frustumCulled = false;
    this.enemyProjMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const epRingGeo = new THREE.RingGeometry(0.46, 0.68, 16);
    epRingGeo.rotateX(-Math.PI / 2);
    const epRingMat = new THREE.MeshBasicMaterial({
      color: '#ff1744',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.enemyProjRingMesh = new THREE.InstancedMesh(epRingGeo, epRingMat, 220);
    this.enemyProjRingMesh.frustumCulled = false;
    this.enemyProjRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < 220; i++) {
      this.enemyProjMesh.setMatrixAt(i, zeroMatrix);
      this.enemyProjMesh.setColorAt(i, white);
      this.enemyProjRingMesh.setMatrixAt(i, zeroMatrix);
      this.enemyProjectiles.push({
        active: false,
        kind: 'plasma',
        x: 0,
        y: 1.0,
        z: 0,
        vx: 0,
        vz: 0,
        damage: 10,
        radius: 0.36,
        life: 0,
        chillsPlayer: false,
        fromBoss: false,
      });
    }
    scene.add(this.enemyProjMesh);
    scene.add(this.enemyProjRingMesh);

    // Pooled Telegraph Rings & Fill Circles (1 draw call each for all archetype telegraphs!)
    const tRingGeo = new THREE.RingGeometry(0.88, 1.0, 24);
    tRingGeo.rotateX(-Math.PI / 2);
    const tRingMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.telegraphRingMesh = new THREE.InstancedMesh(tRingGeo, tRingMat, MAX_TELEGRAPHS);
    this.telegraphRingMesh.frustumCulled = false;
    this.telegraphRingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const tFillGeo = new THREE.CircleGeometry(1.0, 24);
    tFillGeo.rotateX(-Math.PI / 2);
    const tFillMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.telegraphFillMesh = new THREE.InstancedMesh(tFillGeo, tFillMat, MAX_TELEGRAPHS);
    this.telegraphFillMesh.frustumCulled = false;
    this.telegraphFillMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < MAX_TELEGRAPHS; i++) {
      this.telegraphRingMesh.setMatrixAt(i, zeroMatrix);
      this.telegraphRingMesh.setColorAt(i, white);
      this.telegraphFillMesh.setMatrixAt(i, zeroMatrix);
      this.telegraphFillMesh.setColorAt(i, white);
      this.telegraphQueue.push({ active: false, x: 0, z: 0, radius: 1, progress: 0, color: '#ff1744' });
    }
    scene.add(this.telegraphRingMesh);
    scene.add(this.telegraphFillMesh);

    // Pooled Enemy Area Denial Hazard Zones (Blight toxic pools & Pyromancer scorch pools)
    const hazGeo = new THREE.CircleGeometry(1.0, 20);
    hazGeo.rotateX(-Math.PI / 2);
    const hazMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    this.hazardMesh = new THREE.InstancedMesh(hazGeo, hazMat, MAX_ENEMY_HAZARDS);
    this.hazardMesh.frustumCulled = false;
    this.hazardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_ENEMY_HAZARDS; i++) {
      this.hazardMesh.setMatrixAt(i, zeroMatrix);
      this.hazardMesh.setColorAt(i, white);
      this.enemyHazards.push({
        active: false,
        kind: 'blight',
        fromBoss: false,
        x: 0,
        z: 0,
        radius: 2.2,
        dps: 8,
        life: 0,
        maxLife: 4,
        tickTimer: 0.3,
      });
    }
    scene.add(this.hazardMesh);

    // Boss Slam Telegraph Ring
    const teleGeo = new THREE.RingGeometry(0.9, 1.0, 32);
    teleGeo.rotateX(-Math.PI / 2);
    this.bossTelegraphMat = new THREE.MeshBasicMaterial({
      color: '#f43f5e',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    this.bossTelegraphMesh = new THREE.Mesh(teleGeo, this.bossTelegraphMat);
    this.bossTelegraphMesh.visible = false;
    scene.add(this.bossTelegraphMesh);

    // Persistent Pulsing Crimson Danger Ring under Active Boss
    this.bossGroundRingGroup = new THREE.Group();
    const bgOuterGeo = new THREE.RingGeometry(0.84, 1.0, 40);
    bgOuterGeo.rotateX(-Math.PI / 2);
    this.bossGroundOuterMat = new THREE.MeshBasicMaterial({
      color: '#ff2a3c',
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bgOuter = new THREE.Mesh(bgOuterGeo, this.bossGroundOuterMat);

    const bgInnerGeo = new THREE.RingGeometry(0.56, 0.64, 32);
    bgInnerGeo.rotateX(-Math.PI / 2);
    this.bossGroundInnerMat = new THREE.MeshBasicMaterial({
      color: '#fb7185',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const bgInner = new THREE.Mesh(bgInnerGeo, this.bossGroundInnerMat);
    bgInner.position.y = 0.01;

    const bgFillGeo = new THREE.CircleGeometry(0.84, 36);
    bgFillGeo.rotateX(-Math.PI / 2);
    this.bossGroundFillMat = new THREE.MeshBasicMaterial({
      color: '#7f1d1d',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const bgFill = new THREE.Mesh(bgFillGeo, this.bossGroundFillMat);
    bgFill.position.y = -0.01;

    this.bossGroundRingGroup.add(bgOuter, bgInner, bgFill);
    this.bossGroundRingGroup.visible = false;
    scene.add(this.bossGroundRingGroup);

    // Pulsing Orange-Red Ground Ring under Active Mini-Boss
    this.miniBossGroundRingGroup = new THREE.Group();
    const mbOuterGeo = new THREE.RingGeometry(0.84, 1.0, 32).rotateX(-Math.PI / 2);
    this.miniBossGroundOuterMat = new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mbInnerGeo = new THREE.RingGeometry(0.55, 0.64, 28).rotateX(-Math.PI / 2);
    const mbInnerMat = new THREE.MeshBasicMaterial({
      color: '#ff2a3c',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mbFillGeo = new THREE.CircleGeometry(0.84, 28).rotateX(-Math.PI / 2);
    const mbFillMat = new THREE.MeshBasicMaterial({
      color: '#9a3412',
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    });
    const mbInner = new THREE.Mesh(mbInnerGeo, mbInnerMat);
    mbInner.position.y = 0.01;
    const mbFill = new THREE.Mesh(mbFillGeo, mbFillMat);
    mbFill.position.y = -0.01;
    this.miniBossGroundRingGroup.add(new THREE.Mesh(mbOuterGeo, this.miniBossGroundOuterMat), mbInner, mbFill);
    this.miniBossGroundRingGroup.visible = false;
    scene.add(this.miniBossGroundRingGroup);

    // Pooled Crimson Speed-Afterimage Trail for <=10% Berserk surges & Jump arcs
    const aftGeo = new THREE.OctahedronGeometry(0.9, 0);
    const aftMat = new THREE.MeshBasicMaterial({
      color: '#ff1744',
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.afterimageMesh = new THREE.InstancedMesh(aftGeo, aftMat, MAX_BOSS_AFTERIMAGES);
    this.afterimageMesh.frustumCulled = false;
    this.afterimageMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_BOSS_AFTERIMAGES; i++) {
      this.afterimageMesh.setMatrixAt(i, zeroMatrix);
      this.afterimages.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        scale: 1,
        life: 0,
        maxLife: 0.28,
      });
    }
    scene.add(this.afterimageMesh);
  }

  spawn(
    archetype: EnemyArchetypeId,
    x: number,
    z: number,
    hpMult: number,
    speedMult: number,
    dmgMult: number,
    isElite = false
  ): EnemyEntity | null {
    const bucket = this.poolsByType[archetype];
    let free: EnemyEntity | null = null;
    for (let i = 0; i < bucket.length; i++) {
      if (!bucket[i].active) {
        free = bucket[i];
        break;
      }
    }
    if (!free) return null;

    const def = ENEMY_ARCHETYPES[archetype];
    const tierCfg = isElite
      ? DIFFICULTY_SCALING_CONFIG.tiers.elite
      : def.isBoss
        ? DIFFICULTY_SCALING_CONFIG.tiers.boss
        : DIFFICULTY_SCALING_CONFIG.tiers.normal;

    free.active = true;
    free.x = Math.max(-ARENA_HALF_SIZE + 1, Math.min(ARENA_HALF_SIZE - 1, x));
    free.z = Math.max(-ARENA_HALF_SIZE + 1, Math.min(ARENA_HALF_SIZE - 1, z));
    free.isElite = isElite;
    free.isBoss = !!def.isBoss;
    free.scale = tierCfg.scale;
    free.radius = def.radius * tierCfg.scale;
    free.maxHp = Math.round(def.baseHp * hpMult);
    free.hp = free.maxHp;
    free.speed = def.baseSpeed * speedMult;
    free.contactDamage = Math.round(def.contactDamage * dmgMult);
    free.knockbackResist = def.knockbackResist;
    free.xpValue = Math.round(def.xpValue * tierCfg.xpMult);
    free.vx = 0;
    free.vz = 0;
    free.kbx = 0;
    free.kbz = 0;
    free.flashTimer = 0;
    free.burnTimer = 0;
    free.burnDps = 0;
    free.poisonTimer = 0;
    free.poisonDps = 0;
    free.chillTimer = 0;
    free.shockTimer = 0;
    free.shockDps = 0;
    free.comboCooldownTimer = 0;
    free.dotTickTimer = 0;
    free.rangedCooldown = 1.0 + Math.random() * 1.4;
    free.specialTimer = 1.6 + Math.random() * 1.6;
    free.actionKind = 'none';
    free.actionTimer = 0;
    free.actionDuration = 0;
    free.aimX = 0;
    free.aimZ = 1;
    free.targetX = 0;
    free.targetZ = 0;
    free.stuckTimer = 0;
    free.unstuckTimer = 0;
    free.unstuckSign = Math.random() < 0.5 ? 1 : -1;
    free.bossId = archetype === 'warden' ? 'dread_warden' : null;
    free.bossPhase = 1;
    free.bossEntranceTimer = 0;
    free.bossAbilityTimer = 3.2;
    free.bossTelegraphTimer = 0;
    free.bossTelegraphDuration = 1.0;
    free.bossAttackKind = 'none';
    free.bossPhaseIdx = 0;
    free.bossSpiralAngle = 0;
    free.bossSpiralBurstLeft = 0;
    free.bossSpiralTickTimer = 0;
    free.isBossMinion = false;
    free.isMiniBoss = false;
    free.miniBossName = '';
    free.bossBaseSpeed = free.speed;
    free.bossBaseDamage = free.contactDamage;
    free.bossRecoveryTimer = 0;
    free.bossJumpY = 0;
    free.bossBerserkState = 'none';
    free.bossBerserkTimer = 0;
    free.bossJukeSign = Math.random() < 0.5 ? 1 : -1;
    free.bossJukeAngle = 0.9;
    free.bossCutoffCd = 0.6;
    free.bossJumpCd = 1.4;
    free.bossJumpStartX = x;
    free.bossJumpStartZ = z;
    free.bossJumpTargetX = x;
    free.bossJumpTargetZ = z;
    free.bossTrailTimer = 0;
    free.bossRogueWindows = [];
    free.bossActiveRogueIdx = -1;
    free.bossRogueFlareTimer = 0;
    free.bossEnragedTriggered = false;
    free.animPhase = Math.random() * Math.PI * 2;
    return free;
  }

  /**
   * Clamps any boss jump landing or cut-off point strictly inside `[-70, 70]`
   * and pushes it safely outside all arena obstacle collision circles.
   */
  private clampWalkablePoint(
    x: number,
    z: number,
    radius: number,
    obstacles: ArenaObstacle[]
  ): [number, number] {
    const limit = Math.min(ARENA_HALF_SIZE - radius, BOSS_BERSERK_AI_CONFIG.safeArenaLimit);
    let px = Math.max(-limit, Math.min(limit, x));
    let pz = Math.max(-limit, Math.min(limit, z));
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < obstacles.length; i++) {
        const obs = obstacles[i];
        const ox = px - obs.x;
        const oz = pz - obs.z;
        const minR = obs.radius + radius + 0.45;
        const dSq = ox * ox + oz * oz;
        if (dSq < minR * minR) {
          const dLen = Math.sqrt(dSq);
          if (dLen > 0.001) {
            px = obs.x + (ox / dLen) * minR;
            pz = obs.z + (oz / dLen) * minR;
          } else {
            px = obs.x + minR;
          }
        }
      }
      px = Math.max(-limit, Math.min(limit, px));
      pz = Math.max(-limit, Math.min(limit, pz));
    }
    return [px, pz];
  }

  private emitBossAfterimage(e: EnemyEntity): void {
    const slot = this.afterimages[this.afterimageCursor];
    this.afterimageCursor = (this.afterimageCursor + 1) % MAX_BOSS_AFTERIMAGES;
    slot.active = true;
    slot.x = e.x;
    slot.y = 0.95 + e.bossJumpY;
    slot.z = e.z;
    slot.yaw = e.yaw;
    slot.scale = e.scale * (e.isMiniBoss ? 0.95 : 1.05);
    slot.life = 0.28;
    slot.maxLife = 0.28;
  }

  /**
   * Unpredictable <= 10% Berserk movement state machine shared by Main Bosses & Mini-Bosses:
   * rapidly flips every 0.50-1.10s between Front-Intercept Cut-Off Bursts, 3D Jump Slams,
   * and sharp 45-85 deg zig-zag flanking jukes.
   */
  private stepBossBerserkAi(
    e: EnemyEntity,
    dt: number,
    playerX: number,
    playerZ: number,
    playerVx: number,
    playerVz: number,
    dirX: number,
    dirZ: number,
    obstacles: ArenaObstacle[],
    callbacks: EnemyUpdateCallbacks,
    pushTelegraph: (x: number, z: number, radius: number, progress: number, color: string) => void
  ): {
    overrideMove: boolean;
    desireX: number;
    desireZ: number;
    moveScaleMult: number;
    windupPop: number;
    squashY: number;
    isAirborne: boolean;
  } {
    const ai = BOSS_BERSERK_AI_CONFIG;
    const isMini = e.isMiniBoss;
    const slamRadius = isMini ? ai.jumpSlamRadiusMini : ai.jumpSlamRadiusMain;
    const peakY = isMini ? ai.jumpPeakYMini : ai.jumpPeakYMain;
    const cutoffSpeedMult = isMini ? ai.cutoffSpeedMultMini : ai.cutoffSpeedMultBoss;
    const rage = BOSS_RAGE_CONFIG[isMini ? 'miniBoss' : 'boss'][3];

    if (e.bossCutoffCd > 0) e.bossCutoffCd = Math.max(0, e.bossCutoffCd - dt);
    if (e.bossJumpCd > 0) e.bossJumpCd = Math.max(0, e.bossJumpCd - dt);

    // 1. 3D Jump / Leap Slam — Windup crouch before launch
    if (e.bossBerserkState === 'jump_windup') {
      e.bossBerserkTimer -= dt;
      const prog = 1 - e.bossBerserkTimer / Math.max(0.01, ai.jumpWindupSec);
      pushTelegraph(e.bossJumpTargetX, e.bossJumpTargetZ, slamRadius, prog * 0.35, '#ff2a3c');
      if (e.bossBerserkTimer <= 0) {
        e.bossBerserkState = 'jump_air';
        e.bossBerserkTimer = ai.jumpAirDurationSec;
        e.bossJumpStartX = e.x;
        e.bossJumpStartZ = e.z;
        e.bossTelegraphTimer = 0;
        e.bossAttackKind = 'none';
      }
      return {
        overrideMove: true,
        desireX: 0,
        desireZ: 0,
        moveScaleMult: 0.05,
        windupPop: 1.16,
        squashY: 0.78,
        isAirborne: false,
      };
    }

    // 2. 3D Jump / Leap Slam — Airborne parabolic arc cleanly clearing obstacles
    if (e.bossBerserkState === 'jump_air') {
      e.bossBerserkTimer -= dt;
      const t = Math.max(0, Math.min(1, 1 - e.bossBerserkTimer / Math.max(0.01, ai.jumpAirDurationSec)));
      e.x = e.bossJumpStartX + (e.bossJumpTargetX - e.bossJumpStartX) * t;
      e.z = e.bossJumpStartZ + (e.bossJumpTargetZ - e.bossJumpStartZ) * t;
      e.bossJumpY = 4 * peakY * t * (1 - t);
      pushTelegraph(e.bossJumpTargetX, e.bossJumpTargetZ, slamRadius, 0.35 + t * 0.65, '#ff1744');

      e.bossTrailTimer -= dt;
      if (e.bossTrailTimer <= 0) {
        e.bossTrailTimer = 0.055;
        this.emitBossAfterimage(e);
      }

      if (e.bossBerserkTimer <= 0) {
        const [lx, lz] = this.clampWalkablePoint(e.bossJumpTargetX, e.bossJumpTargetZ, e.radius, obstacles);
        e.x = lx;
        e.z = lz;
        e.bossJumpY = 0;
        e.bossBerserkState = 'juke';
        e.bossBerserkTimer = ai.modeSwitchMinSec + Math.random() * (ai.modeSwitchMaxSec - ai.modeSwitchMinSec);
        e.bossJumpCd = isMini ? ai.jumpCooldownMiniSec : ai.jumpCooldownMainSec;
        callbacks.onBossSlam(
          e.x,
          e.z,
          slamRadius,
          Math.round(e.contactDamage * ai.jumpSlamDmgMult),
          '#ff1744',
          false
        );
      }
      return {
        overrideMove: true,
        desireX: 0,
        desireZ: 0,
        moveScaleMult: 0,
        windupPop: 1.08,
        squashY: 1.12,
        isAirborne: true,
      };
    }

    // 3. Front-Intercept Cut-Off Burst — Brief 0.2s crimson flash cue
    if (e.bossBerserkState === 'cutoff_windup') {
      e.bossBerserkTimer -= dt;
      pushTelegraph(e.bossJumpTargetX, e.bossJumpTargetZ, 2.2, 1 - e.bossBerserkTimer / ai.cutoffTelegraphSec, '#ff1744');
      if (e.bossBerserkTimer <= 0) {
        e.bossBerserkState = 'cutoff_surge';
        e.bossBerserkTimer = ai.cutoffDurationSec;
        e.bossTrailTimer = 0;
      }
      return {
        overrideMove: true,
        desireX: dirX,
        desireZ: dirZ,
        moveScaleMult: 0.2,
        windupPop: 1.24,
        squashY: 0.9,
        isAirborne: false,
      };
    }

    // 4. Front-Intercept Cut-Off Burst — Blazing 3.25x-3.5x lunge ahead of kiting player
    if (e.bossBerserkState === 'cutoff_surge') {
      e.bossBerserkTimer -= dt;
      const toTx = e.bossJumpTargetX - e.x;
      const toTz = e.bossJumpTargetZ - e.z;
      const toLen = Math.hypot(toTx, toTz);
      e.bossTrailTimer -= dt;
      if (e.bossTrailTimer <= 0) {
        e.bossTrailTimer = 0.045;
        this.emitBossAfterimage(e);
      }
      if (e.bossBerserkTimer <= 0 || toLen < 1.1) {
        e.bossBerserkState = 'juke';
        e.bossBerserkTimer = ai.modeSwitchMinSec + Math.random() * 0.45;
        e.bossCutoffCd = ai.cutoffCooldownSec;
      }
      return {
        overrideMove: true,
        desireX: toLen > 0.01 ? toTx / toLen : dirX,
        desireZ: toLen > 0.01 ? toTz / toLen : dirZ,
        moveScaleMult: cutoffSpeedMult / Math.max(0.01, rage.speedMult),
        windupPop: 1.1,
        squashY: 1.0,
        isAirborne: false,
      };
    }

    // 5. Abrupt State Switcher (0.50s - 1.10s) -> Jump, Front Cut-Off, or Sharp Zig-Zag Juke
    e.bossBerserkTimer -= dt;
    if (e.bossBerserkState === 'none' || e.bossBerserkTimer <= 0) {
      e.bossBerserkTimer = ai.modeSwitchMinSec + Math.random() * (ai.modeSwitchMaxSec - ai.modeSwitchMinSec);
      if (Math.random() < 0.7) e.bossJukeSign *= -1;
      e.bossJukeAngle = ai.jukeAngleMinRad + Math.random() * (ai.jukeAngleMaxRad - ai.jukeAngleMinRad);

      const pSpd = Math.hypot(playerVx, playerVz);
      const pvxN = pSpd > 0.01 ? playerVx / pSpd : 0;
      const pvzN = pSpd > 0.01 ? playerVz / pSpd : 0;
      // Positive dot(boss->player, playerVel) means player is kiting forward away from boss
      const bossBehindPlayer = pSpd > ai.cutoffMinPlayerSpeed && dirX * pvxN + dirZ * pvzN > 0.2;

      if (bossBehindPlayer && e.bossCutoffCd <= 0 && e.actionKind !== 'mini_dash') {
        const leadDist = ai.cutoffLeadDistMin + Math.random() * (ai.cutoffLeadDistMax - ai.cutoffLeadDistMin);
        const [cx, cz] = this.clampWalkablePoint(
          playerX + pvxN * leadDist,
          playerZ + pvzN * leadDist,
          e.radius,
          obstacles
        );
        e.bossJumpTargetX = cx;
        e.bossJumpTargetZ = cz;
        e.bossBerserkState = 'cutoff_windup';
        e.bossBerserkTimer = ai.cutoffTelegraphSec;
        return {
          overrideMove: true,
          desireX: dirX,
          desireZ: dirZ,
          moveScaleMult: 0.25,
          windupPop: 1.22,
          squashY: 0.92,
          isAirborne: false,
        };
      }

      if (e.bossJumpCd <= 0 && e.actionKind !== 'mini_dash' && e.bossTelegraphTimer <= 0) {
        const [jx, jz] = this.clampWalkablePoint(
          playerX + playerVx * ai.jumpLeadTimeSec,
          playerZ + playerVz * ai.jumpLeadTimeSec,
          e.radius,
          obstacles
        );
        e.bossJumpTargetX = jx;
        e.bossJumpTargetZ = jz;
        e.bossBerserkState = 'jump_windup';
        e.bossBerserkTimer = ai.jumpWindupSec;
        return {
          overrideMove: true,
          desireX: 0,
          desireZ: 0,
          moveScaleMult: 0.1,
          windupPop: 1.15,
          squashY: 0.8,
          isAirborne: false,
        };
      }

      e.bossBerserkState = 'juke';
    }

    // Sharp 45-85 degree zig-zag / flanking sprint + subtle speed afterimage
    e.bossTrailTimer -= dt;
    if (e.bossTrailTimer <= 0) {
      e.bossTrailTimer = 0.14;
      this.emitBossAfterimage(e);
    }
    const ang = e.bossJukeSign * e.bossJukeAngle;
    const cosA = Math.cos(ang);
    const sinA = Math.sin(ang);
    return {
      overrideMove: false,
      desireX: dirX * cosA - dirZ * sinA,
      desireZ: dirX * sinA + dirZ * cosA,
      moveScaleMult: 1.0,
      windupPop: 1.0,
      squashY: 1.0,
      isAirborne: false,
    };
  }

  /**
   * Idempotently applies Phase 1 / 2 (ENRAGED) / 3 (BERSERK) multipliers from
   * `BOSS_RAGE_CONFIG` relative to spawn baseline stats so skipping straight from
   * >50% to <=10% HP never double-stacks multipliers.
   */
  private applyBossRagePhase(e: EnemyEntity, phase: 1 | 2 | 3): void {
    e.bossPhase = phase;
    const rage = BOSS_RAGE_CONFIG[e.isMiniBoss ? 'miniBoss' : 'boss'][phase];
    e.speed = e.bossBaseSpeed * rage.speedMult;
    e.contactDamage = Math.max(5, Math.round(e.bossBaseDamage * rage.damageMult));
  }

  /**
   * Spawns a named Boss from BOSS_ROSTER with entrance telegraph & distinct model.
   */
  spawnBoss(
    bossId: BossId,
    x: number,
    z: number,
    hpMult: number,
    speedMult: number,
    dmgMult: number
  ): EnemyEntity | null {
    const boss = this.spawn('warden', x, z, hpMult, speedMult, dmgMult, false);
    if (!boss) return null;

    const def = BOSS_ROSTER[bossId];
    const bossScale = DIFFICULTY_SCALING_CONFIG.tiers.boss.scale;
    boss.bossId = bossId;
    boss.isBoss = true;
    boss.isMiniBoss = false;
    boss.miniBossName = '';
    boss.bossPhase = 1;
    boss.scale = bossScale;
    boss.radius = def.radius * bossScale * 0.92;
    boss.maxHp = Math.round(def.baseHp * hpMult);
    boss.hp = boss.maxHp;
    boss.bossBaseSpeed = def.baseSpeed * speedMult;
    boss.bossBaseDamage = Math.round(def.baseDamage * dmgMult);
    this.applyBossRagePhase(boss, 1);
    boss.xpValue = def.rewards.xpBurst;
    boss.bossEntranceTimer = BOSS_SCHEDULE_CONFIG.entranceDurationSec;
    boss.bossAbilityTimer = 1.1;
    boss.bossTelegraphTimer = 0;
    boss.bossAttackKind = 'none';
    boss.bossRecoveryTimer = 0;
    boss.bossJumpY = 0;
    boss.bossBerserkState = 'none';
    boss.bossBerserkTimer = 0;
    boss.bossCutoffCd = 0.5;
    boss.bossJumpCd = 1.2;
    boss.bossRogueWindows = rollMainBossRogueWindows();
    boss.bossActiveRogueIdx = -1;
    boss.bossRogueFlareTimer = 0;
    boss.bossEnragedTriggered = false;
    return boss;
  }

  /**
   * Spawns a bracket-scaled Mini-Boss from a Mini-Boss Tower.
   * Uses an inactive slot in the warden bucket with `isMiniBoss: true` (keeping `isBoss: false`).
   */
  spawnMiniBoss(
    x: number,
    z: number,
    hp: number,
    damage: number,
    speed: number,
    radius: number,
    scale: number,
    name = 'Tower Champion'
  ): EnemyEntity | null {
    const mini = this.spawn('warden', x, z, 1, 1, 1, false);
    if (!mini) return null;

    mini.isBoss = false;
    mini.isMiniBoss = true;
    mini.miniBossName = name;
    mini.bossId = null;
    mini.bossPhase = 1;
    mini.scale = scale;
    mini.radius = radius;
    mini.maxHp = Math.max(100, Math.round(hp));
    mini.hp = mini.maxHp;
    mini.bossBaseSpeed = speed;
    mini.bossBaseDamage = Math.max(5, Math.round(damage));
    this.applyBossRagePhase(mini, 1);
    mini.knockbackResist = 0.85;
    mini.xpValue = 65;
    mini.bossEntranceTimer = 0.8;
    mini.bossAbilityTimer = 1.9;
    mini.bossTelegraphTimer = 0;
    mini.bossAttackKind = 'none';
    mini.bossPhaseIdx = 0;
    mini.actionKind = 'none';
    mini.actionTimer = 0;
    mini.bossRecoveryTimer = 0;
    mini.bossJumpY = 0;
    mini.bossBerserkState = 'none';
    mini.bossBerserkTimer = 0;
    mini.bossCutoffCd = 0.6;
    mini.bossRogueWindows = rollMiniBossRogueWindows();
    mini.bossActiveRogueIdx = -1;
    mini.bossRogueFlareTimer = 0;
    mini.bossEnragedTriggered = false;
    mini.bossJumpCd = 1.4;
    return mini;
  }

  /**
   * Cleans up lingering boss projectiles, boss hazards, and boss-summoned minions on death.
   */
  cleanupBossArtifacts(onMinionDissipate?: (x: number, z: number) => void): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);

    // Clear boss projectiles
    for (let i = 0; i < this.enemyProjectiles.length; i++) {
      const p = this.enemyProjectiles[i];
      if (p.active && p.kind === 'boss_orb') {
        p.active = false;
        this.enemyProjMesh.setMatrixAt(i, zero);
        this.enemyProjRingMesh.setMatrixAt(i, zero);
      }
    }
    this.enemyProjMesh.instanceMatrix.needsUpdate = true;
    this.enemyProjRingMesh.instanceMatrix.needsUpdate = true;

    // Clear boss-owned hazards (frost / scorch zones spawned by boss)
    for (let i = 0; i < this.enemyHazards.length; i++) {
      const h = this.enemyHazards[i];
      if (h.active && h.fromBoss) {
        h.active = false;
        this.hazardMesh.setMatrixAt(i, zero);
      }
    }
    this.hazardMesh.instanceMatrix.needsUpdate = true;

    // Dissipate boss-summoned minions cleanly
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.active && e.isBossMinion) {
        const mx = e.x;
        const mz = e.z;
        this.deactivate(e);
        if (onMinionDissipate) onMinionDissipate(mx, mz);
      }
    }
    this.bossTelegraphMesh.visible = false;
    this.bossGroundRingGroup.visible = false;
    this.miniBossGroundRingGroup.visible = false;
  }

  /**
   * Attempts to place an enemy area-denial hazard while enforcing active caps and
   * minimum spacing so hazards do not stack excessively.
   */
  trySpawnHazard(
    kind: 'blight' | 'scorch' | 'frost',
    x: number,
    z: number,
    radius: number,
    dps: number,
    duration: number,
    minSpacing: number,
    maxOfKind: number,
    fromBoss = false
  ): boolean {
    let activeOfKind = 0;
    for (let i = 0; i < this.enemyHazards.length; i++) {
      const h = this.enemyHazards[i];
      if (!h.active || h.kind !== kind) continue;
      activeOfKind++;
      if (Math.hypot(h.x - x, h.z - z) < minSpacing) {
        return false;
      }
    }
    if (activeOfKind >= maxOfKind) return false;

    let slotIdx = -1;
    for (let i = 0; i < this.enemyHazards.length; i++) {
      const idx = (this.hazardCursor + i) % this.enemyHazards.length;
      if (!this.enemyHazards[idx].active) {
        slotIdx = idx;
        break;
      }
    }
    if (slotIdx === -1) slotIdx = this.hazardCursor;
    this.hazardCursor = (slotIdx + 1) % this.enemyHazards.length;

    const hz = this.enemyHazards[slotIdx];
    hz.active = true;
    hz.kind = kind;
    hz.fromBoss = fromBoss;
    hz.x = Math.max(-ARENA_HALF_SIZE + radius, Math.min(ARENA_HALF_SIZE - radius, x));
    hz.z = Math.max(-ARENA_HALF_SIZE + radius, Math.min(ARENA_HALF_SIZE - radius, z));
    hz.radius = radius;
    hz.dps = dps;
    hz.life = duration;
    hz.maxLife = duration;
    hz.tickTimer = 0.25;

    this.tempColor.set(
      kind === 'blight' ? '#84cc16' : kind === 'frost' ? '#fb7185' : '#f97316'
    );
    this.hazardMesh.setColorAt(slotIdx, this.tempColor);
    if (this.hazardMesh.instanceColor) this.hazardMesh.instanceColor.needsUpdate = true;
    return true;
  }

  spawnEnemyProjectile(
    kind: EnemyProjKind,
    x: number,
    z: number,
    vx: number,
    vz: number,
    damage: number,
    chillsPlayer = false,
    life = 3.8,
    fromBoss = kind === 'boss_orb'
  ): void {
    const idx = this.projCursor;
    this.projCursor = (this.projCursor + 1) % this.enemyProjectiles.length;
    const p = this.enemyProjectiles[idx];
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = 1.05;
    p.z = z;
    p.vx = vx;
    p.vz = vz;
    p.damage = damage;
    p.radius = kind === 'boss_orb' ? 0.44 : 0.36;
    p.life = life;
    p.chillsPlayer = chillsPlayer;
    p.fromBoss = fromBoss;

    this.tempColor.set(PROJ_COLORS[kind]);
    this.enemyProjMesh.setColorAt(idx, this.tempColor);
    if (this.enemyProjMesh.instanceColor) this.enemyProjMesh.instanceColor.needsUpdate = true;
  }

  rebuildSpatialGrid(): number {
    this.grid.clear();
    let count = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.active) {
        this.grid.insert(e);
        count++;
      }
    }
    return count;
  }

  update(
    dt: number,
    playerX: number,
    playerZ: number,
    obstacles: ArenaObstacle[],
    callbacks: EnemyUpdateCallbacks,
    playerVx = 0,
    playerVz = 0
  ): void {
    const d = this.dummy;
    const cfg = ENEMY_BEHAVIOR_CONFIG;
    const dirtyTypes = new Set<EnemyArchetypeId>();
    let activeBossTelegraph: EnemyEntity | null = null;
    let activeBossEntity: EnemyEntity | null = null;
    let activeMiniBossEntity: EnemyEntity | null = null;
    let telegraphCount = 0;
    this.bossPulseTime += dt;

    const pushTelegraph = (x: number, z: number, radius: number, progress: number, color: string) => {
      if (telegraphCount >= MAX_TELEGRAPHS) return;
      const t = this.telegraphQueue[telegraphCount++];
      t.active = true;
      t.x = x;
      t.z = z;
      t.radius = radius;
      t.progress = Math.max(0, Math.min(1, progress));
      t.color = color;
    };

    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      dirtyTypes.add(e.archetype);

      if (e.flashTimer > 0) e.flashTimer = Math.max(0, e.flashTimer - dt);
      if (e.burnTimer > 0) e.burnTimer = Math.max(0, e.burnTimer - dt);
      if (e.poisonTimer > 0) e.poisonTimer = Math.max(0, e.poisonTimer - dt);
      if (e.chillTimer > 0) e.chillTimer = Math.max(0, e.chillTimer - dt);
      if (e.shockTimer > 0) e.shockTimer = Math.max(0, e.shockTimer - dt);
      if (e.comboCooldownTimer > 0) e.comboCooldownTimer = Math.max(0, e.comboCooldownTimer - dt);

      const dx = playerX - e.x;
      const dz = playerZ - e.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      const dirX = dx / dist;
      const dirZ = dz / dist;

      // Standardized Chill & Shock CC resistance per enemy tier (bosses never get frozen to a crawl)
      const tierKey = e.isBoss ? 'boss' : e.isElite ? 'elite' : 'normal';
      let moveScale = e.chillTimer > 0 ? STATUS_CONFIG.chillSpeedMult[tierKey] : 1.0;
      if (e.shockTimer > 0) moveScale *= STATUS_CONFIG.shockSpeedMult[tierKey];

      let desireX = dirX;
      let desireZ = dirZ;
      let windupPop = 1.0;
      let squashY = 1.0;
      let isAirborne = false;

      // Archetype-specific AI behaviour & telegraphed abilities
      switch (e.archetype) {
        case 'imp': {
          // Basic Chaser: moves directly towards the player
          break;
        }

        case 'stalker': {
          // Fast Attacker: telegraphed short dash toward locked direction
          const stCfg = cfg.stalker;
          if (e.actionKind === 'stalker_windup') {
            e.actionTimer -= dt;
            moveScale *= 0.15;
            windupPop = 1.15;
            desireX = e.aimX;
            desireZ = e.aimZ;
            const prog = 1 - e.actionTimer / Math.max(0.01, e.actionDuration);
            pushTelegraph(e.x, e.z, 1.35, prog, '#f97316');
            if (e.actionTimer <= 0) {
              e.actionKind = 'stalker_dash';
              e.actionDuration = stCfg.dashDurationSec;
              e.actionTimer = stCfg.dashDurationSec;
              callbacks.onEnemyDash(e.x, e.z, '#f97316');
            }
          } else if (e.actionKind === 'stalker_dash') {
            e.actionTimer -= dt;
            moveScale *= stCfg.dashSpeedMult;
            desireX = e.aimX;
            desireZ = e.aimZ;
            if (e.actionTimer <= 0) {
              e.actionKind = 'none';
              e.specialTimer = stCfg.dashCooldownSec + Math.random() * 0.9;
            }
          } else {
            e.specialTimer -= dt * moveScale;
            if (e.specialTimer <= 0 && dist >= stCfg.dashMinRange && dist <= stCfg.dashMaxRange) {
              e.actionKind = 'stalker_windup';
              e.actionDuration = stCfg.dashWindupSec;
              e.actionTimer = stCfg.dashWindupSec;
              e.aimX = dirX;
              e.aimZ = dirZ;
            }
          }
          break;
        }

        case 'spitter': {
          // Ranged Attacker: keeps distance, repositions if too close, fires projectiles
          const spCfg = cfg.spitter;
          if (dist < spCfg.retreatRange) {
            desireX = -dirX * 0.85 + -dirZ * 0.35 * e.unstuckSign;
            desireZ = -dirZ * 0.85 + dirX * 0.35 * e.unstuckSign;
          } else if (dist < spCfg.preferredMinRange) {
            desireX = -dirZ * 0.65 * e.unstuckSign - dirX * 0.2;
            desireZ = dirX * 0.65 * e.unstuckSign - dirZ * 0.2;
          } else if (dist <= spCfg.preferredMaxRange) {
            desireX = -dirZ * 0.55 * e.unstuckSign;
            desireZ = dirX * 0.55 * e.unstuckSign;
          }

          if (e.actionKind === 'spitter_windup') {
            e.actionTimer -= dt * moveScale;
            moveScale *= 0.2;
            windupPop = 1.22;
            const prog = 1 - e.actionTimer / Math.max(0.01, e.actionDuration);
            pushTelegraph(e.x, e.z, 1.15, prog, '#ff1744');
            if (e.actionTimer <= 0) {
              e.actionKind = 'none';
              e.rangedCooldown = spCfg.attackCooldownSec + Math.random() * 0.8;
              this.spawnEnemyProjectile(
                'plasma',
                e.x,
                e.z,
                e.aimX * spCfg.projectileSpeed,
                e.aimZ * spCfg.projectileSpeed,
                e.contactDamage,
                false,
                3.0
              );
            }
          } else {
            e.rangedCooldown -= dt * moveScale;
            if (e.rangedCooldown <= 0 && dist <= spCfg.attackRange) {
              e.actionKind = 'spitter_windup';
              e.actionDuration = spCfg.windupSec;
              e.actionTimer = spCfg.windupSec;
              e.aimX = dirX;
              e.aimZ = dirZ;
            }
          }
          break;
        }

        case 'frostmage': {
          // Crowd Controller: moderate range, clear telegraph, launches slowing ice shards
          const frCfg = cfg.frostmage;
          if (dist < frCfg.retreatRange) {
            desireX = -dirX * 0.75 + dirZ * 0.35 * e.unstuckSign;
            desireZ = -dirZ * 0.75 - dirX * 0.35 * e.unstuckSign;
          } else if (dist < frCfg.preferredRange) {
            desireX = dirZ * 0.6 * e.unstuckSign;
            desireZ = -dirX * 0.6 * e.unstuckSign;
          }

          if (e.actionKind === 'frost_windup') {
            e.actionTimer -= dt * moveScale;
            moveScale *= 0.15;
            windupPop = 1.24;
            const prog = 1 - e.actionTimer / Math.max(0.01, e.actionDuration);
            pushTelegraph(e.x, e.z, 1.55, prog, '#f97316');
            if (e.actionTimer <= 0) {
              e.actionKind = 'none';
              e.rangedCooldown = frCfg.attackCooldownSec + Math.random() * 0.8;
              const baseAngle = Math.atan2(e.aimX, e.aimZ);
              for (let s = -1; s <= 1; s++) {
                const a = baseAngle + s * 0.26;
                this.spawnEnemyProjectile(
                  'ice',
                  e.x,
                  e.z,
                  Math.sin(a) * frCfg.projectileSpeed,
                  Math.cos(a) * frCfg.projectileSpeed,
                  e.contactDamage * 0.8,
                  true,
                  2.8
                );
              }
            }
          } else {
            e.rangedCooldown -= dt * moveScale;
            if (e.rangedCooldown <= 0 && dist <= frCfg.attackRange) {
              e.actionKind = 'frost_windup';
              e.actionDuration = frCfg.windupSec;
              e.actionTimer = frCfg.windupSec;
              e.aimX = dirX;
              e.aimZ = dirZ;
            }
          }
          break;
        }

        case 'golem': {
          // Tank: high HP, slow movement, telegraphed heavy close-range ground slam
          const goCfg = cfg.golem;
          if (e.actionKind === 'golem_slam') {
            e.actionTimer -= dt;
            moveScale *= 0.12;
            windupPop = 1.18;
            const prog = 1 - e.actionTimer / Math.max(0.01, e.actionDuration);
            pushTelegraph(e.x, e.z, goCfg.slamRadius, prog, '#f59e0b');
            if (e.actionTimer <= 0) {
              e.actionKind = 'none';
              e.rangedCooldown = goCfg.slamCooldownSec;
              callbacks.onEnemyAoEAttack(
                e.x,
                e.z,
                goCfg.slamRadius,
                Math.round(e.contactDamage * goCfg.slamDamageMult),
                '#f59e0b'
              );
            }
          } else {
            e.rangedCooldown -= dt * moveScale;
            if (e.rangedCooldown <= 0 && dist <= goCfg.slamTriggerRange) {
              e.actionKind = 'golem_slam';
              e.actionDuration = goCfg.slamWindupSec;
              e.actionTimer = goCfg.slamWindupSec;
            }
          }
          break;
        }

        case 'blight': {
          // Area Denial: drops non-overlapping toxic zones as it advances
          const blCfg = cfg.blight;
          e.specialTimer -= dt * moveScale;
          if (e.specialTimer <= 0 && dist < 24) {
            e.specialTimer = blCfg.hazardCooldownSec + Math.random() * 0.8;
            this.trySpawnHazard(
              'blight',
              e.x,
              e.z,
              blCfg.hazardRadius,
              Math.max(4, e.contactDamage * blCfg.hazardDpsMult),
              blCfg.hazardDurationSec,
              blCfg.minHazardSpacing,
              blCfg.maxActiveBlightZones
            );
          }
          break;
        }

        case 'pyromancer': {
          // Elite Ranged Threat: keeps distance, telegraphs Solar Strike AoE circles at player
          const pyCfg = cfg.pyromancer;
          if (dist < pyCfg.retreatRange) {
            desireX = -dirX * 0.85 + dirZ * 0.35 * e.unstuckSign;
            desireZ = -dirZ * 0.85 - dirX * 0.35 * e.unstuckSign;
          } else if (dist < pyCfg.preferredRange) {
            desireX = -dirZ * 0.5 * e.unstuckSign;
            desireZ = dirX * 0.5 * e.unstuckSign;
          }

          if (e.actionKind === 'pyro_strike') {
            e.actionTimer -= dt;
            moveScale *= 0.2;
            windupPop = 1.25;
            const prog = 1 - e.actionTimer / Math.max(0.01, e.actionDuration);
            pushTelegraph(e.targetX, e.targetZ, pyCfg.strikeRadius, prog, '#fb923c');
            if (e.actionTimer <= 0) {
              e.actionKind = 'none';
              e.rangedCooldown = pyCfg.attackCooldownSec + Math.random() * 0.8;
              callbacks.onEnemyAoEAttack(
                e.targetX,
                e.targetZ,
                pyCfg.strikeRadius,
                Math.round(e.contactDamage * pyCfg.strikeDamageMult),
                '#f97316'
              );
              this.trySpawnHazard(
                'scorch',
                e.targetX,
                e.targetZ,
                pyCfg.strikeRadius * 0.78,
                Math.max(5, e.contactDamage * 0.55),
                pyCfg.scorchDurationSec,
                2.5,
                pyCfg.maxActiveScorchZones
              );
            }
          } else {
            e.rangedCooldown -= dt * moveScale;
            if (e.rangedCooldown <= 0 && dist <= pyCfg.attackRange) {
              e.actionKind = 'pyro_strike';
              e.actionDuration = pyCfg.telegraphSec;
              e.actionTimer = pyCfg.telegraphSec;
              e.targetX = playerX;
              e.targetZ = playerZ;
            }
          }
          break;
        }

        case 'warden': {
          // Permanent <= 50% ENRAGED + Hidden Randomized Rogue/Berserk Windows
          const p2Thresh = BOSS_SCHEDULE_CONFIG.phaseThresholds[0] ?? 0.5;
          const hpRatio = e.hp / Math.max(1, e.maxHp);

          if (!e.bossEnragedTriggered && hpRatio <= p2Thresh) {
            e.bossEnragedTriggered = true;
            if (e.bossActiveRogueIdx < 0 && e.bossPhase < 2) {
              this.applyBossRagePhase(e, 2);
              e.bossRecoveryTimer = 0;
              e.bossAbilityTimer = Math.min(e.bossAbilityTimer, 0.45);
              callbacks.onBossPhaseChange(e, 2);
            }
          }

          if (e.bossActiveRogueIdx >= 0) {
            const activeWin = e.bossRogueWindows[e.bossActiveRogueIdx];
            if (e.bossRogueFlareTimer > 0) {
              e.bossRogueFlareTimer -= dt;
            }
            const windowDone =
              !activeWin ||
              (e.bossRogueFlareTimer <= 0 && (activeWin.completed || hpRatio <= activeWin.endPct));
            if (windowDone) {
              if (activeWin) activeWin.completed = true;
              e.bossActiveRogueIdx = -1;
              e.bossRogueFlareTimer = 0;
              const revertPhase: 1 | 2 = hpRatio <= p2Thresh ? 2 : 1;
              this.applyBossRagePhase(e, revertPhase);
              if (e.bossBerserkState !== 'jump_air') {
                e.bossBerserkState = 'none';
                e.bossJumpY = 0;
              }
              callbacks.onBossRogueEnd?.(e, revertPhase);
            }
          } else {
            const nextIdx = e.bossRogueWindows.findIndex(
              (w) => !w.completed && hpRatio <= w.startPct
            );
            if (nextIdx >= 0) {
              const win = e.bossRogueWindows[nextIdx];
              if (hpRatio <= win.endPct) {
                win.completed = true;
                e.bossActiveRogueIdx = nextIdx;
                e.bossRogueFlareTimer = 2.0;
              } else {
                e.bossActiveRogueIdx = nextIdx;
                e.bossRogueFlareTimer = 0;
              }
              this.applyBossRagePhase(e, 3);
              e.bossRecoveryTimer = 0;
              e.bossAbilityTimer = Math.min(e.bossAbilityTimer, 0.25);
              e.bossBerserkState = 'juke';
              e.bossBerserkTimer = 0.2;
              e.bossCutoffCd = 0.35;
              e.bossJumpCd = 1.1;
              callbacks.onBossPhaseChange(e, 3);
            }
          }

          if (e.bossEntranceTimer <= 0) {
            if (e.bossPhase === 3 || e.bossBerserkState === 'jump_air') {
              const bMove = this.stepBossBerserkAi(
                e,
                dt,
                playerX,
                playerZ,
                playerVx,
                playerVz,
                dirX,
                dirZ,
                obstacles,
                callbacks,
                pushTelegraph
              );
              if (e.bossPhase !== 3 && e.bossBerserkState !== 'jump_air') {
                e.bossBerserkState = 'none';
                e.bossJumpY = 0;
              }
              desireX = bMove.desireX;
              desireZ = bMove.desireZ;
              windupPop = Math.max(windupPop, bMove.windupPop);
              squashY = bMove.squashY;
              isAirborne = bMove.isAirborne;
              if (bMove.overrideMove) {
                moveScale *= bMove.moveScaleMult;
                break;
              }
              moveScale *= bMove.moveScaleMult;
            } else if (e.bossPhase === 2) {
              // Phase 2 Light Flanking Pressure: aim slightly ahead of player velocity with mild lateral pinch
              const leadX = playerX + playerVx * BOSS_BERSERK_AI_CONFIG.enragedFlankLeadSec;
              const leadZ = playerZ + playerVz * BOSS_BERSERK_AI_CONFIG.enragedFlankLeadSec;
              const fx = leadX - e.x;
              const fz = leadZ - e.z;
              const fLen = Math.hypot(fx, fz) || 1;
              const fAng = BOSS_BERSERK_AI_CONFIG.enragedFlankAngleRad * Math.sin(this.bossPulseTime * 0.9);
              const cosF = Math.cos(fAng);
              const sinF = Math.sin(fAng);
              const bx = fx / fLen;
              const bz = fz / fLen;
              desireX = bx * cosF - bz * sinF;
              desireZ = bx * sinF + bz * cosF;
            }
          }

          if (e.isMiniBoss) {
            const mbRage = BOSS_RAGE_CONFIG.miniBoss[e.bossPhase];
            // Mini-Boss AI: 2 crisp orange-red telegraphed attacks (Dash Slam & Radial Crimson Burst)
            if (e.bossEntranceTimer > 0) {
              e.bossEntranceTimer -= dt;
              moveScale *= 0.35;
              break;
            }
            if (e.actionKind === 'mini_dash') {
              e.actionTimer -= dt;
              desireX = e.aimX;
              desireZ = e.aimZ;
              moveScale = e.bossPhase === 3 ? 4.8 : 4.4;
              e.bossTrailTimer -= dt;
              if (e.bossTrailTimer <= 0) {
                e.bossTrailTimer = 0.06;
                this.emitBossAfterimage(e);
              }
              if (e.actionTimer <= 0) {
                e.actionKind = 'none';
                e.bossAbilityTimer = Math.max(0.4, 3.2 * mbRage.cooldownMult - e.bossTelegraphDuration * 0.35);
                callbacks.onBossSlam(
                  e.x,
                  e.z,
                  4.3,
                  Math.round(e.contactDamage * 1.35),
                  '#f97316',
                  e.bossPhase >= 2
                );
              }
              break;
            }
            if (e.bossTelegraphTimer > 0) {
              e.bossTelegraphTimer -= dt;
              moveScale *= mbRage.windupMoveScale;
              windupPop = 1.15;
              const prog = 1 - e.bossTelegraphTimer / Math.max(0.01, e.bossTelegraphDuration);
              if (e.bossAttackKind === 'mini_dash_slam') {
                pushTelegraph(e.targetX, e.targetZ, 4.3, prog, '#f97316');
              } else {
                pushTelegraph(e.x, e.z, 3.6, prog, '#ff2a3c');
              }
              if (e.bossTelegraphTimer <= 0) {
                const k = e.bossAttackKind;
                e.bossAttackKind = 'none';
                if (k === 'mini_dash_slam') {
                  e.actionKind = 'mini_dash';
                  e.actionTimer = e.bossPhase === 3 ? 0.24 : e.bossPhase === 2 ? 0.28 : 0.34;
                } else {
                  e.bossAbilityTimer = Math.max(0.4, 3.2 * mbRage.cooldownMult - e.bossTelegraphDuration * 0.35);
                  const burstOrbs = e.bossPhase === 3 ? 14 : e.bossPhase === 2 ? 12 : 8;
                  const projSpeed = e.bossPhase === 3 ? 12.6 : e.bossPhase === 2 ? 11.4 : 10.6;
                  for (let b = 0; b < burstOrbs; b++) {
                    const a = (b / burstOrbs) * Math.PI * 2 + 0.2;
                    this.spawnEnemyProjectile(
                      'boss_orb',
                      e.x,
                      e.z,
                      Math.sin(a) * projSpeed,
                      Math.cos(a) * projSpeed,
                      Math.round(e.contactDamage * 0.85),
                      false,
                      3.2,
                      true
                    );
                  }
                }
              }
            } else {
              e.bossAbilityTimer -= dt;
              if (e.bossAbilityTimer <= 0 && dist < 38) {
                const mode = e.bossPhaseIdx % 2;
                e.bossPhaseIdx++;
                const rawWindup = (mode === 0 ? 0.78 : 0.85) * mbRage.telegraphMult;
                e.bossTelegraphDuration =
                  e.bossPhase === 3
                    ? Math.max(BOSS_BERSERK_AI_CONFIG.minTelegraphFloorSec, rawWindup)
                    : rawWindup;
                e.bossTelegraphTimer = e.bossTelegraphDuration;
                if (mode === 0) {
                  e.bossAttackKind = 'mini_dash_slam';
                  e.targetX = playerX + playerVx * 0.25;
                  e.targetZ = playerZ + playerVz * 0.25;
                  e.aimX = dirX;
                  e.aimZ = dirZ;
                } else {
                  e.bossAttackKind = 'mini_crimson_burst';
                }
              }
            }
            break;
          }

          const bId: BossId = e.bossId || 'dread_warden';
          const bDef = BOSS_ROSTER[bId];
          const bossRage = BOSS_RAGE_CONFIG.boss[e.bossPhase];

          // Entrance telegraph cue before boss becomes active
          if (e.bossEntranceTimer > 0) {
            e.bossEntranceTimer -= dt;
            moveScale = 0;
            const entProg = 1 - e.bossEntranceTimer / BOSS_SCHEDULE_CONFIG.entranceDurationSec;
            pushTelegraph(e.x, e.z, 4.8, entProg, bDef.color);
            break;
          }

          const cdMult = bossRage.cooldownMult;

          // Ongoing Void Monarch spiral stream ticks (scales faster at <= 50% and <= 10%)
          if (e.bossSpiralBurstLeft > 0) {
            e.bossSpiralTickTimer -= dt;
            if (e.bossSpiralTickTimer <= 0) {
              e.bossSpiralBurstLeft--;
              e.bossSpiralTickTimer = bossRage.spiralTickSec;
              e.bossSpiralAngle += 0.44;
              const arms = e.bossPhase === 3 ? 5 : e.bossPhase === 2 ? 4 : 2;
              for (let aIdx = 0; aIdx < arms; aIdx++) {
                const ang = e.bossSpiralAngle + (aIdx / arms) * Math.PI * 2;
                this.spawnEnemyProjectile(
                  'boss_orb',
                  e.x,
                  e.z,
                  Math.sin(ang) * (e.bossPhase === 3 ? 12.2 : 10.8),
                  Math.cos(ang) * (e.bossPhase === 3 ? 12.2 : 10.8),
                  e.contactDamage * 0.78,
                  false,
                  3.5,
                  true
                );
              }
            }
          }

          if (e.bossTelegraphTimer > 0) {
            e.bossTelegraphTimer -= dt;
            moveScale *= bossRage.windupMoveScale;
            windupPop = 1.12;
            const prog = 1 - e.bossTelegraphTimer / Math.max(0.01, e.bossTelegraphDuration);

            // Render attack-specific visual telegraphs (always crisp crimson/orange danger colors)
            if (e.bossAttackKind === 'warden_slam') {
              activeBossTelegraph = e;
              pushTelegraph(e.x, e.z, 5.8, prog, '#ff2a3c');
            } else if (e.bossAttackKind === 'warden_cleave') {
              const baseA = Math.atan2(e.aimX, e.aimZ);
              for (let c = -1; c <= 1; c++) {
                const ca = baseA + c * 0.34;
                pushTelegraph(e.x + Math.sin(ca) * 5.2, e.z + Math.cos(ca) * 5.2, 2.3, prog, '#f97316');
              }
            } else if (e.bossAttackKind === 'void_nova') {
              pushTelegraph(e.x, e.z, 4.4, prog, '#ff2a3c');
            } else if (e.bossAttackKind === 'frost_zones') {
              const zoneCount = e.bossPhase >= 2 ? 3 : 2;
              for (let zIdx = 0; zIdx < zoneCount; zIdx++) {
                const ang = e.bossSpiralAngle + zIdx * 2.1;
                const zx = zIdx === 0 ? e.targetX : e.targetX + Math.sin(ang) * 5.2;
                const zz = zIdx === 0 ? e.targetZ : e.targetZ + Math.cos(ang) * 5.2;
                pushTelegraph(zx, zz, 3.2, prog, '#f97316');
              }
            } else if (e.bossAttackKind === 'infernal_line') {
              const nodes = 5;
              for (let n = 0; n < nodes; n++) {
                const offset = (n - 2) * 4.0;
                pushTelegraph(e.targetX + e.aimX * offset, e.targetZ + e.aimZ * offset, 2.4, prog, '#ff2a3c');
              }
              if (e.bossPhase >= 2) {
                for (let n = 0; n < nodes; n++) {
                  const offset = (n - 2) * 4.0;
                  pushTelegraph(e.targetX - e.aimZ * offset, e.targetZ + e.aimX * offset, 2.4, prog, '#f97316');
                }
              }
            } else if (e.bossAttackKind === 'infernal_ring') {
              pushTelegraph(e.x, e.z, 7.2, prog, '#ff2a3c');
            } else if (e.bossAttackKind === 'soul_summon') {
              pushTelegraph(e.x, e.z, 4.5, prog, '#ff2a3c');
            }

            // Execute telegraphed boss attack on windup completion & start post-attack cooldown cleanly
            if (e.bossTelegraphTimer <= 0) {
              const kind = e.bossAttackKind;
              e.bossAttackKind = 'none';
              e.bossAbilityTimer = Math.max(
                0.35,
                bDef.abilityCooldownSec * cdMult - e.bossTelegraphDuration * 0.35
              );
              if (kind === 'warden_slam') {
                callbacks.onBossSlam(e.x, e.z, 5.8, e.contactDamage * 1.4, bDef.color, e.bossPhase >= 2);
                if (e.bossPhase >= 2) {
                  const bolts = e.bossPhase === 3 ? 14 : 10;
                  for (let b = 0; b < bolts; b++) {
                    const a = (b / bolts) * Math.PI * 2;
                    this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 11.0, Math.cos(a) * 11.0, e.contactDamage * 0.78, false, 3.4, true);
                  }
                }
              } else if (kind === 'warden_cleave') {
                const baseA = Math.atan2(e.aimX, e.aimZ);
                const waves = e.bossPhase === 3 ? 6 : e.bossPhase === 2 ? 5 : 3;
                const half = (waves - 1) / 2;
                for (let c = 0; c < waves; c++) {
                  const ca = baseA + (c - half) * 0.24;
                  this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(ca) * 13.4, Math.cos(ca) * 13.4, e.contactDamage * 0.95, false, 2.6, true);
                }
              } else if (kind === 'void_nova') {
                const bolts = e.bossPhase === 3 ? 18 : e.bossPhase === 2 ? 14 : 10;
                for (let b = 0; b < bolts; b++) {
                  const a = (b / bolts) * Math.PI * 2 + e.bossSpiralAngle;
                  this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 11.5, Math.cos(a) * 11.5, e.contactDamage * 0.82, false, 3.6, true);
                }
                callbacks.onBossSlam(e.x, e.z, 4.4, e.contactDamage * 1.0, bDef.color, e.bossPhase >= 2);
              } else if (kind === 'frost_zones') {
                const zoneCount = e.bossPhase === 3 ? 4 : e.bossPhase === 2 ? 3 : 2;
                for (let zIdx = 0; zIdx < zoneCount; zIdx++) {
                  const ang = e.bossSpiralAngle + zIdx * (Math.PI * 2 / Math.max(1, zoneCount - 1));
                  const zx = zIdx === 0 ? e.targetX : e.targetX + Math.sin(ang) * 5.2;
                  const zz = zIdx === 0 ? e.targetZ : e.targetZ + Math.cos(ang) * 5.2;
                  callbacks.onEnemyAoEAttack(zx, zz, 3.2, e.contactDamage * 0.85, '#ff2a3c', true);
                  this.trySpawnHazard('frost', zx, zz, 3.2, Math.max(4, e.contactDamage * 0.45), 6.0, 2.2, 12, true);
                }
              } else if (kind === 'infernal_line') {
                const nodes = 5;
                for (let n = 0; n < nodes; n++) {
                  const offset = (n - 2) * 4.0;
                  const lx = e.targetX + e.aimX * offset;
                  const lz = e.targetZ + e.aimZ * offset;
                  callbacks.onEnemyAoEAttack(lx, lz, 2.4, e.contactDamage * 1.05, '#f97316', true);
                  this.trySpawnHazard('scorch', lx, lz, 2.1, Math.max(5, e.contactDamage * 0.5), 4.5, 2.0, 14, true);
                }
                if (e.bossPhase >= 2) {
                  for (let n = 0; n < nodes; n++) {
                    const offset = (n - 2) * 4.0;
                    const lx = e.targetX - e.aimZ * offset;
                    const lz = e.targetZ + e.aimX * offset;
                    callbacks.onEnemyAoEAttack(lx, lz, 2.4, e.contactDamage * 1.05, '#f97316', true);
                    this.trySpawnHazard('scorch', lx, lz, 2.1, Math.max(5, e.contactDamage * 0.5), 4.5, 2.0, 14, true);
                  }
                }
              } else if (kind === 'infernal_ring') {
                callbacks.onBossSlam(e.x, e.z, 7.2, e.contactDamage * 1.25, '#f97316', e.bossPhase >= 2);
                for (let b = 0; b < 8; b++) {
                  const a = (b / 8) * Math.PI * 2;
                  this.trySpawnHazard('scorch', e.x + Math.sin(a) * 5.8, e.z + Math.cos(a) * 5.8, 2.2, Math.max(5, e.contactDamage * 0.5), 4.0, 2.2, 14, true);
                }
              } else if (kind === 'soul_summon') {
                callbacks.onBossSummon(e.x, e.z, e.bossPhase);
              }
            }
          } else {
            e.bossAbilityTimer -= dt;
            if (e.bossAbilityTimer <= 0 && dist < 40) {
              const mode = e.bossPhaseIdx % 2;
              e.bossPhaseIdx++;
              const rawTele = bDef.telegraphSec * bossRage.telegraphMult;
              e.bossTelegraphDuration =
                e.bossPhase === 3
                  ? Math.max(BOSS_BERSERK_AI_CONFIG.minTelegraphFloorSec, rawTele)
                  : rawTele;

              if (bId === 'dread_warden') {
                e.bossAttackKind = mode === 0 || dist < 6.5 ? 'warden_slam' : 'warden_cleave';
                e.aimX = dirX;
                e.aimZ = dirZ;
                e.bossTelegraphTimer = e.bossTelegraphDuration;
              } else if (bId === 'void_monarch') {
                if (mode === 0) {
                  e.bossAttackKind = 'void_nova';
                  e.bossSpiralAngle += 0.35;
                  e.bossTelegraphTimer = e.bossTelegraphDuration;
                } else {
                  e.bossAbilityTimer = Math.max(0.45, bDef.abilityCooldownSec * cdMult);
                  e.bossSpiralBurstLeft = e.bossPhase === 3 ? 8 : e.bossPhase === 2 ? 6 : 5;
                  e.bossSpiralTickTimer = 0.04;
                }
              } else if (bId === 'frost_titan') {
                if (mode === 0) {
                  e.bossAttackKind = 'frost_zones';
                  e.targetX = playerX;
                  e.targetZ = playerZ;
                  e.bossSpiralAngle = Math.random() * Math.PI * 2;
                  e.bossTelegraphTimer = e.bossTelegraphDuration;
                } else {
                  e.bossAbilityTimer = Math.max(0.45, bDef.abilityCooldownSec * cdMult);
                  const shards = e.bossPhase === 3 ? 9 : e.bossPhase === 2 ? 8 : 5;
                  const half = (shards - 1) / 2;
                  const baseA = Math.atan2(dirX, dirZ);
                  for (let sIdx = 0; sIdx < shards; sIdx++) {
                    const a = baseA + (sIdx - half) * 0.2;
                    this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 11.2, Math.cos(a) * 11.2, e.contactDamage * 0.8, true, 3.3, true);
                  }
                }
              } else if (bId === 'infernal_colossus') {
                e.bossAttackKind = mode === 0 ? 'infernal_line' : 'infernal_ring';
                e.targetX = playerX;
                e.targetZ = playerZ;
                e.aimX = dirX;
                e.aimZ = dirZ;
                e.bossTelegraphTimer = e.bossTelegraphDuration;
              } else {
                // Soul Devourer
                if (mode === 0) {
                  e.bossAttackKind = 'soul_summon';
                  e.bossTelegraphTimer = e.bossTelegraphDuration * 0.85;
                } else {
                  e.bossAbilityTimer = Math.max(0.45, bDef.abilityCooldownSec * cdMult);
                  const bursts = e.bossPhase === 3 ? 9 : e.bossPhase === 2 ? 7 : 4;
                  const baseA = Math.atan2(dirX, dirZ);
                  const half = (bursts - 1) / 2;
                  for (let b = 0; b < bursts; b++) {
                    const a = baseA + (b - half) * 0.16;
                    this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 12.6, Math.cos(a) * 12.6, e.contactDamage * 0.85, false, 3.1, true);
                  }
                }
              }
            }
          }
          break;
        }
      }

      // Soft separation from neighbors via spatial hash
      let sepX = 0;
      let sepZ = 0;
      const neighbors = this.grid.queryRadiusInto(e.x, e.z, e.radius * 2.4, this.neighborBuffer);
      for (let n = 0; n < neighbors.length; n++) {
        const other = neighbors[n];
        if (other === e) continue;
        const ox = e.x - other.x;
        const oz = e.z - other.z;
        const dSq = ox * ox + oz * oz;
        const minD = e.radius + other.radius;
        if (dSq > 0.0001 && dSq < minD * minD) {
          const dLen = Math.sqrt(dSq);
          const push = (minD - dLen) / minD;
          sepX += (ox / dLen) * push * 2.6;
          sepZ += (oz / dLen) * push * 2.6;
        }
      }

      // Tangential obstacle avoidance
      let avoidX = 0;
      let avoidZ = 0;
      for (let o = 0; o < obstacles.length; o++) {
        const obs = obstacles[o];
        const ox = e.x - obs.x;
        const oz = e.z - obs.z;
        const od = Math.hypot(ox, oz);
        const avoidDist = obs.radius + e.radius + 1.4;
        if (od < avoidDist && od > 0.001) {
          const nx = ox / od;
          const nz = oz / od;
          const tangentSide = nx * dirZ - nz * dirX >= 0 ? 1 : -1;
          avoidX += (nx - nz * tangentSide * 1.15) * 2.2;
          avoidZ += (nz + nx * tangentSide * 1.15) * 2.2;
        }
      }

      // Anti-stuck lateral steering if wedged against obstacle/wall
      if (e.unstuckTimer > 0) {
        e.unstuckTimer -= dt;
        desireX += -dirZ * e.unstuckSign * 1.35;
        desireZ += dirX * e.unstuckSign * 1.35;
      }

      // Keep retreating ranged units from pinning themselves into arena corners
      const wallMargin = ARENA_HALF_SIZE - 4.5;
      if (Math.abs(e.x) > wallMargin || Math.abs(e.z) > wallMargin) {
        desireX += -Math.sign(e.x) * (Math.abs(e.x) > wallMargin ? 0.9 : 0);
        desireZ += -Math.sign(e.z) * (Math.abs(e.z) > wallMargin ? 0.9 : 0);
      }

      let spd = e.speed * moveScale;
      if (!isAirborne) {
        const steerX = desireX + sepX + avoidX;
        const steerZ = desireZ + sepZ + avoidZ;
        const steerLen = Math.hypot(steerX, steerZ) || 1;

        e.vx = (steerX / steerLen) * spd;
        e.vz = (steerZ / steerLen) * spd;

        const prevX = e.x;
        const prevZ = e.z;
        e.x += (e.vx + e.kbx) * dt;
        e.z += (e.vz + e.kbz) * dt;
        const kbDecay = Math.exp(-9 * dt);
        e.kbx *= kbDecay;
        e.kbz *= kbDecay;

        for (let o = 0; o < obstacles.length; o++) {
          const obs = obstacles[o];
          const ox = e.x - obs.x;
          const oz = e.z - obs.z;
          const minR = obs.radius + e.radius;
          const odSq = ox * ox + oz * oz;
          if (odSq < minR * minR && odSq > 0.0001) {
            const od = Math.sqrt(odSq);
            e.x = obs.x + (ox / od) * minR;
            e.z = obs.z + (oz / od) * minR;
          }
        }
        const limit = ARENA_HALF_SIZE - e.radius;
        if (e.x < -limit) e.x = -limit;
        if (e.x > limit) e.x = limit;
        if (e.z < -limit) e.z = -limit;
        if (e.z > limit) e.z = limit;

        // Track stuck progress when enemy intends to move normally
        const moved = Math.hypot(e.x - prevX, e.z - prevZ);
        if (e.actionKind === 'none' && spd > 0.8 && moved < spd * dt * 0.22) {
          e.stuckTimer += dt;
          if (e.stuckTimer >= 0.85) {
            e.stuckTimer = 0;
            e.unstuckTimer = 0.75;
            e.unstuckSign *= -1;
          }
        } else {
          e.stuckTimer = Math.max(0, e.stuckTimer - dt * 2);
        }
      } else {
        spd = e.speed;
      }

      e.yaw = e.actionKind === 'stalker_dash' ? Math.atan2(e.aimX, e.aimZ) : Math.atan2(dx, dz);
      e.animPhase += dt * (4.5 + spd * 0.8);
      const bob = isAirborne ? 0 : Math.abs(Math.sin(e.animPhase)) * 0.14;
      const flashPop = e.flashTimer > 0 ? 1.14 : windupPop;
      const berserkPulse =
        (e.isBoss || e.isMiniBoss) && e.bossPhase === 3
          ? 1 + Math.sin(this.bossPulseTime * 15) * 0.055
          : 1;
      const s = e.scale * flashPop * berserkPulse;

      d.position.set(e.x, bob + e.bossJumpY, e.z);
      d.rotation.set(Math.sin(e.animPhase) * 0.08, e.yaw, 0);
      d.scale.set(s, s * (e.flashTimer > 0 ? 0.92 : squashY), s);
      d.updateMatrix();

      const im = e.isMiniBoss
        ? this.miniBossMesh
        : e.isBoss && e.bossId
          ? this.bossMeshes[e.bossId]
          : this.meshes[e.archetype];
      const slot = e.isMiniBoss || (e.isBoss && e.bossId) ? 0 : e.slotIndex;
      im.setMatrixAt(slot, d.matrix);

      if (e.flashTimer > 0) {
        this.tempColor.set('#ffffff').multiplyScalar(2.4);
      } else if ((e.isBoss || e.isMiniBoss) && e.bossEntranceTimer > 0) {
        this.tempColor.set('#fed7aa').multiplyScalar(1.55);
      } else if ((e.isBoss || e.isMiniBoss) && e.bossPhase === 3) {
        // Blazing crimson / white-hot overdrive shimmer at <= 10% Berserk
        const hot = Math.sin(this.bossPulseTime * 14) > 0;
        this.tempColor.set(hot ? '#fff1f2' : '#ff2a3c').multiplyScalar(hot ? 1.85 : 1.55);
      } else if ((e.isBoss || e.isMiniBoss) && e.bossPhase === 2) {
        this.tempColor.set('#fb7185').multiplyScalar(1.32);
      } else if (windupPop > 1.05) {
        this.tempColor.set('#fecaca').multiplyScalar(1.4);
      } else if (e.chillTimer > 0) {
        this.tempColor.set('#67e8f9');
      } else if (e.burnTimer > 0) {
        this.tempColor.set('#fdba74');
      } else if (e.poisonTimer > 0) {
        this.tempColor.set('#86efac');
      } else if (e.isElite) {
        this.tempColor.set('#fde047');
      } else {
        this.tempColor.set('#ffffff');
      }
      im.setColorAt(slot, this.tempColor);
      if (e.isMiniBoss) {
        activeMiniBossEntity = e;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      } else if (e.isBoss && e.bossId) {
        activeBossEntity = e;
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }

      d.position.set(e.x, 0.03, e.z);
      d.rotation.set(0, 0, 0);
      const baseShScale = e.isBoss ? e.radius * 1.7 : e.isMiniBoss ? e.radius * 1.55 : e.radius * 1.45;
      const shScale = baseShScale * Math.max(0.45, 1 - e.bossJumpY * 0.06);
      d.scale.set(shScale, 1, shScale);
      d.updateMatrix();
      this.shadowMesh.setMatrixAt(e.poolIndex, d.matrix);
    }

    dirtyTypes.forEach((arch) => {
      const im = this.meshes[arch];
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    });
    this.shadowMesh.instanceMatrix.needsUpdate = true;

    // Sync Telegraph Rings & Fills
    for (let i = 0; i < MAX_TELEGRAPHS; i++) {
      if (i < telegraphCount) {
        const t = this.telegraphQueue[i];
        d.position.set(t.x, 0.09, t.z);
        d.rotation.set(0, 0, 0);
        d.scale.set(t.radius, 1, t.radius);
        d.updateMatrix();
        this.telegraphRingMesh.setMatrixAt(i, d.matrix);

        const fillRad = Math.max(0.1, t.radius * t.progress);
        d.position.set(t.x, 0.08, t.z);
        d.scale.set(fillRad, 1, fillRad);
        d.updateMatrix();
        this.telegraphFillMesh.setMatrixAt(i, d.matrix);

        this.tempColor.set(t.color);
        this.telegraphRingMesh.setColorAt(i, this.tempColor);
        this.telegraphFillMesh.setColorAt(i, this.tempColor);
      } else {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.telegraphRingMesh.setMatrixAt(i, d.matrix);
        this.telegraphFillMesh.setMatrixAt(i, d.matrix);
      }
    }
    this.telegraphRingMesh.instanceMatrix.needsUpdate = true;
    this.telegraphFillMesh.instanceMatrix.needsUpdate = true;
    if (this.telegraphRingMesh.instanceColor) this.telegraphRingMesh.instanceColor.needsUpdate = true;
    if (this.telegraphFillMesh.instanceColor) this.telegraphFillMesh.instanceColor.needsUpdate = true;

    // Update Area Denial Hazard Zones & Damage Check against Player
    let anyHazard = false;
    for (let i = 0; i < this.enemyHazards.length; i++) {
      const h = this.enemyHazards[i];
      if (!h.active) continue;
      anyHazard = true;
      h.life -= dt;
      if (h.life <= 0) {
        h.active = false;
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.hazardMesh.setMatrixAt(i, d.matrix);
        continue;
      }

      h.tickTimer -= dt;
      if (h.tickTimer <= 0) {
        h.tickTimer = 0.5;
        if (Math.hypot(playerX - h.x, playerZ - h.z) <= h.radius) {
          callbacks.onHazardDamagePlayer(Math.max(2, Math.round(h.dps * 0.5)), h.kind, h.fromBoss);
        }
      }

      const fade = Math.min(1, h.life / 0.7);
      const hr = h.radius * fade;
      d.position.set(h.x, 0.05, h.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(hr, 1, hr);
      d.updateMatrix();
      this.hazardMesh.setMatrixAt(i, d.matrix);
    }
    if (anyHazard) {
      this.hazardMesh.instanceMatrix.needsUpdate = true;
    }

    // Boss persistent pulsing crimson ground ring (escalates on Phase 2 Enraged & Phase 3 Berserk)
    if (activeBossEntity) {
      this.bossGroundRingGroup.visible = true;
      this.bossGroundRingGroup.position.set(activeBossEntity.x, 0.075, activeBossEntity.z);
      const bPhase = activeBossEntity.bossPhase;
      const pulseSpeed = bPhase === 3 ? 12.5 : bPhase === 2 ? 6.8 : 4.0;
      const pulseAmp = bPhase === 3 ? 0.14 : bPhase === 2 ? 0.095 : 0.07;
      const pulse = 1 + Math.sin(this.bossPulseTime * pulseSpeed) * pulseAmp;
      const baseRingRad = activeBossEntity.radius * (bPhase === 3 ? 1.82 : 1.65) * pulse;
      this.bossGroundRingGroup.scale.set(baseRingRad, 1, baseRingRad);
      this.bossGroundRingGroup.rotation.y += dt * (bPhase === 3 ? 4.4 : bPhase === 2 ? 2.1 : 1.0);
      const hotRing = bPhase === 3 && Math.sin(this.bossPulseTime * 16) > 0;
      this.bossGroundOuterMat.color.set(
        bPhase === 3 ? (hotRing ? '#fde047' : '#ff1744') : bPhase === 2 ? '#ff2a3c' : '#ff2a3c'
      );
      this.bossGroundOuterMat.opacity =
        (bPhase === 3 ? 0.85 : 0.72) + Math.sin(this.bossPulseTime * pulseSpeed) * 0.22;
      this.bossGroundFillMat.opacity = bPhase === 3 ? 0.48 : bPhase === 2 ? 0.32 : 0.22;
    } else {
      this.bossGroundRingGroup.visible = false;
    }

    // Mini-Boss pulsing orange-red ground ring (escalates on Phase 2 Enraged & Phase 3 Berserk)
    if (activeMiniBossEntity) {
      this.miniBossGroundRingGroup.visible = true;
      this.miniBossGroundRingGroup.position.set(activeMiniBossEntity.x, 0.072, activeMiniBossEntity.z);
      const mPhase = activeMiniBossEntity.bossPhase;
      const mbSpeed = mPhase === 3 ? 12.0 : mPhase === 2 ? 7.0 : 4.8;
      const mbAmp = mPhase === 3 ? 0.13 : mPhase === 2 ? 0.1 : 0.08;
      const mbPulse = 1 + Math.sin(this.bossPulseTime * mbSpeed) * mbAmp;
      const mbRad = activeMiniBossEntity.radius * (mPhase === 3 ? 1.8 : 1.65) * mbPulse;
      this.miniBossGroundRingGroup.scale.set(mbRad, 1, mbRad);
      this.miniBossGroundRingGroup.rotation.y -= dt * (mPhase === 3 ? 4.2 : mPhase === 2 ? 2.2 : 1.3);
      const hotMb = mPhase === 3 && Math.sin(this.bossPulseTime * 16) > 0;
      this.miniBossGroundOuterMat.color.set(
        mPhase === 3 ? (hotMb ? '#fff1f2' : '#ff2a3c') : mPhase === 2 ? '#fb923c' : '#f97316'
      );
      this.miniBossGroundOuterMat.opacity =
        (mPhase === 3 ? 0.84 : 0.72) + Math.sin(this.bossPulseTime * mbSpeed) * 0.2;
    } else {
      this.miniBossGroundRingGroup.visible = false;
    }

    // Boss telegraph
    if (activeBossTelegraph) {
      this.bossTelegraphMesh.visible = true;
      this.bossTelegraphMesh.position.set(activeBossTelegraph.x, 0.1, activeBossTelegraph.z);
      const progress = 1 - activeBossTelegraph.bossTelegraphTimer / Math.max(0.01, activeBossTelegraph.bossTelegraphDuration);
      const rad = 1.5 + progress * 5.0;
      this.bossTelegraphMesh.scale.set(rad, 1, rad);
      this.bossTelegraphMat.color.set('#ff2a3c');
      this.bossTelegraphMat.opacity = 0.4 + progress * 0.5;
    } else {
      this.bossTelegraphMesh.visible = false;
    }

    // Projectiles
    let anyProj = false;
    for (let i = 0; i < this.enemyProjectiles.length; i++) {
      const p = this.enemyProjectiles[i];
      if (!p.active) continue;
      anyProj = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.enemyProjMesh.setMatrixAt(i, d.matrix);
        this.enemyProjRingMesh.setMatrixAt(i, d.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      const ps = p.kind === 'boss_orb' ? 1.35 : p.kind === 'fire' ? 1.15 : 1.0;
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.life * 6, p.life * 4, 0);
      d.scale.set(ps, ps, ps);
      d.updateMatrix();
      this.enemyProjMesh.setMatrixAt(i, d.matrix);

      d.position.set(p.x, 0.22, p.z);
      d.rotation.set(0, 0, 0);
      const ringScale = ps * (0.95 + Math.sin(p.life * 14) * 0.15);
      d.scale.set(ringScale, 1, ringScale);
      d.updateMatrix();
      this.enemyProjRingMesh.setMatrixAt(i, d.matrix);
    }
    if (anyProj) {
      this.enemyProjMesh.instanceMatrix.needsUpdate = true;
      this.enemyProjRingMesh.instanceMatrix.needsUpdate = true;
    }

    // Update Crimson Afterimage Trail Pool
    let anyAfterimage = false;
    for (let i = 0; i < MAX_BOSS_AFTERIMAGES; i++) {
      const a = this.afterimages[i];
      if (!a.active) {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.afterimageMesh.setMatrixAt(i, d.matrix);
        continue;
      }
      anyAfterimage = true;
      a.life -= dt;
      if (a.life <= 0) {
        a.active = false;
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.afterimageMesh.setMatrixAt(i, d.matrix);
        continue;
      }
      const fade = a.life / Math.max(0.01, a.maxLife);
      d.position.set(a.x, a.y, a.z);
      d.rotation.set(0, a.yaw, 0);
      d.scale.set(a.scale * fade, a.scale * 1.25 * fade, a.scale * fade);
      d.updateMatrix();
      this.afterimageMesh.setMatrixAt(i, d.matrix);
    }
    if (anyAfterimage || activeBossEntity?.bossPhase === 3 || activeMiniBossEntity?.bossPhase === 3) {
      this.afterimageMesh.instanceMatrix.needsUpdate = true;
    }
  }

  deactivate(enemy: EnemyEntity): void {
    if (!enemy.active) return;
    enemy.active = false;
    enemy.bossJumpY = 0;
    enemy.bossBerserkState = 'none';
    enemy.bossRogueWindows = [];
    enemy.bossActiveRogueIdx = -1;
    enemy.bossRogueFlareTimer = 0;
    enemy.bossEnragedTriggered = false;
    const d = this.dummy;
    d.position.set(0, -100, 0);
    d.scale.set(0, 0, 0);
    d.updateMatrix();
    const im = enemy.isMiniBoss
      ? this.miniBossMesh
      : enemy.isBoss && enemy.bossId
        ? this.bossMeshes[enemy.bossId]
        : this.meshes[enemy.archetype];
    const slot = enemy.isMiniBoss || (enemy.isBoss && enemy.bossId) ? 0 : enemy.slotIndex;
    im.setMatrixAt(slot, d.matrix);
    im.instanceMatrix.needsUpdate = true;
    if (enemy.isMiniBoss) {
      this.miniBossGroundRingGroup.visible = false;
    } else if (enemy.isBoss) {
      this.bossGroundRingGroup.visible = false;
    }
    this.shadowMesh.setMatrixAt(enemy.poolIndex, d.matrix);
    this.shadowMesh.instanceMatrix.needsUpdate = true;
  }

  deactivateProjectile(idx: number): void {
    const p = this.enemyProjectiles[idx];
    if (!p.active) return;
    p.active = false;
    const d = this.dummy;
    d.position.set(0, -100, 0);
    d.scale.set(0, 0, 0);
    d.updateMatrix();
    this.enemyProjMesh.setMatrixAt(idx, d.matrix);
    this.enemyProjMesh.instanceMatrix.needsUpdate = true;
    this.enemyProjRingMesh.setMatrixAt(idx, d.matrix);
    this.enemyProjRingMesh.instanceMatrix.needsUpdate = true;
  }

  getActiveBoss(): EnemyEntity | null {
    const wardens = this.poolsByType.warden;
    for (let i = 0; i < wardens.length; i++) {
      if (wardens[i].active && wardens[i].isBoss && !wardens[i].isMiniBoss) return wardens[i];
    }
    return null;
  }

  getActiveMiniBoss(): EnemyEntity | null {
    const wardens = this.poolsByType.warden;
    for (let i = 0; i < wardens.length; i++) {
      if (wardens[i].active && wardens[i].isMiniBoss) return wardens[i];
    }
    return null;
  }

  getActiveCounts(): { totalActive: number; activeElites: number } {
    let totalActive = 0;
    let activeElites = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (!e.active) continue;
      totalActive++;
      if (e.isElite) activeElites++;
    }
    return { totalActive, activeElites };
  }

  clear(): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      e.active = false;
      this.meshes[e.archetype].setMatrixAt(e.slotIndex, zero);
      this.shadowMesh.setMatrixAt(e.poolIndex, zero);
    }
    (Object.keys(this.meshes) as EnemyArchetypeId[]).forEach((arch) => {
      this.meshes[arch].instanceMatrix.needsUpdate = true;
    });
    for (const bId of BOSS_ORDER) {
      this.bossMeshes[bId].setMatrixAt(0, zero);
      this.bossMeshes[bId].setMatrixAt(1, zero);
      this.bossMeshes[bId].instanceMatrix.needsUpdate = true;
    }
    this.miniBossMesh.setMatrixAt(0, zero);
    this.miniBossMesh.setMatrixAt(1, zero);
    this.miniBossMesh.instanceMatrix.needsUpdate = true;
    this.shadowMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.enemyProjectiles.length; i++) {
      this.enemyProjectiles[i].active = false;
      this.enemyProjMesh.setMatrixAt(i, zero);
      this.enemyProjRingMesh.setMatrixAt(i, zero);
    }
    this.enemyProjMesh.instanceMatrix.needsUpdate = true;
    this.enemyProjRingMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_TELEGRAPHS; i++) {
      this.telegraphRingMesh.setMatrixAt(i, zero);
      this.telegraphFillMesh.setMatrixAt(i, zero);
    }
    this.telegraphRingMesh.instanceMatrix.needsUpdate = true;
    this.telegraphFillMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.enemyHazards.length; i++) {
      this.enemyHazards[i].active = false;
      this.hazardMesh.setMatrixAt(i, zero);
    }
    this.hazardMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < MAX_BOSS_AFTERIMAGES; i++) {
      this.afterimages[i].active = false;
      this.afterimageMesh.setMatrixAt(i, zero);
    }
    this.afterimageMesh.instanceMatrix.needsUpdate = true;
    this.bossTelegraphMesh.visible = false;
    this.bossGroundRingGroup.visible = false;
    this.miniBossGroundRingGroup.visible = false;
  }
}
