import * as THREE from 'three';
import { BOSS_ORDER, BOSS_ROSTER, BOSS_SCHEDULE_CONFIG } from '../data/bosses';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { ENEMY_BEHAVIOR_CONFIG } from '../data/enemyBehaviors';
import { SpatialEntity, SpatialHashGrid } from '../engine/SpatialHashGrid';
import { BossId, EnemyArchetypeId } from '../types';
import { ARENA_HALF_SIZE, ArenaObstacle } from '../world/ArenaWorld';
import { buildBossGeometry, buildEnemyGeometry } from '../world/LowPolyModels';
import { DIFFICULTY_SCALING_CONFIG } from './DifficultyScaling';
import { STATUS_CONFIG } from './CombatPipeline';

export type EnemyActionKind =
  | 'none'
  | 'stalker_windup'
  | 'stalker_dash'
  | 'spitter_windup'
  | 'frost_windup'
  | 'golem_slam'
  | 'pyro_strike';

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
  // Boss state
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
  onBossSlam: (bx: number, bz: number, radius: number, dmg: number, color?: string) => void;
  onBossSummon: (bx: number, bz: number, bossPhase: 1 | 2 | 3) => void;
  onBossPhaseChange: (boss: EnemyEntity, newPhase: 2 | 3) => void;
  onEnemyDash: (ex: number, ez: number, color: string) => void;
  onEnemyAoEAttack: (x: number, z: number, radius: number, dmg: number, color: string) => void;
  onHazardDamagePlayer: (dmg: number, kind: 'blight' | 'scorch' | 'frost') => void;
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
  private readonly shadowMesh: THREE.InstancedMesh;
  private readonly enemyProjMesh: THREE.InstancedMesh;
  private readonly enemyProjRingMesh: THREE.InstancedMesh;
  private readonly telegraphRingMesh: THREE.InstancedMesh;
  private readonly telegraphFillMesh: THREE.InstancedMesh;
  private readonly hazardMesh: THREE.InstancedMesh;
  private readonly bossTelegraphMesh: THREE.Mesh;
  private readonly bossTelegraphMat: THREE.MeshBasicMaterial;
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
    free.animPhase = Math.random() * Math.PI * 2;
    return free;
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
    boss.bossId = bossId;
    boss.isBoss = true;
    boss.bossPhase = 1;
    boss.radius = def.radius;
    boss.maxHp = Math.round(def.baseHp * hpMult);
    boss.hp = boss.maxHp;
    boss.speed = def.baseSpeed * speedMult;
    boss.contactDamage = Math.round(def.baseDamage * dmgMult);
    boss.xpValue = def.rewards.xpBurst;
    boss.bossEntranceTimer = BOSS_SCHEDULE_CONFIG.entranceDurationSec;
    boss.bossAbilityTimer = 1.3;
    boss.bossTelegraphTimer = 0;
    boss.bossAttackKind = 'none';
    return boss;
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
      kind === 'blight' ? '#84cc16' : kind === 'frost' ? '#38bdf8' : '#f97316'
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
    life = 3.8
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
    callbacks: EnemyUpdateCallbacks
  ): void {
    const d = this.dummy;
    const cfg = ENEMY_BEHAVIOR_CONFIG;
    const dirtyTypes = new Set<EnemyArchetypeId>();
    let activeBossTelegraph: EnemyEntity | null = null;
    let telegraphCount = 0;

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
            pushTelegraph(e.x, e.z, 1.35, prog, '#22d3ee');
            if (e.actionTimer <= 0) {
              e.actionKind = 'stalker_dash';
              e.actionDuration = stCfg.dashDurationSec;
              e.actionTimer = stCfg.dashDurationSec;
              callbacks.onEnemyDash(e.x, e.z, '#22d3ee');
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
            pushTelegraph(e.x, e.z, 1.55, prog, '#38bdf8');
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
          const bId: BossId = e.bossId || 'dread_warden';
          const bDef = BOSS_ROSTER[bId];
          const [p2Thresh, p3Thresh] = BOSS_SCHEDULE_CONFIG.phaseThresholds;
          const hpRatio = e.hp / Math.max(1, e.maxHp);

          // Check Phase 2 (<= 65%) and Phase 3 Enrage (<= 30%) transitions
          if (e.bossPhase === 1 && hpRatio <= p2Thresh) {
            e.bossPhase = 2;
            e.bossAbilityTimer = Math.min(e.bossAbilityTimer, 0.85);
            callbacks.onBossPhaseChange(e, 2);
          } else if (e.bossPhase < 3 && hpRatio <= p3Thresh) {
            e.bossPhase = 3;
            e.speed = Math.min(
              bDef.baseSpeed * DIFFICULTY_SCALING_CONFIG.speed.maxMultiplier,
              e.speed + bDef.baseSpeed * bDef.enrageSpeedAdd
            );
            e.bossAbilityTimer = Math.min(e.bossAbilityTimer, 0.7);
            callbacks.onBossPhaseChange(e, 3);
          }

          // Entrance telegraph cue before boss becomes active
          if (e.bossEntranceTimer > 0) {
            e.bossEntranceTimer -= dt;
            moveScale = 0;
            const entProg = 1 - e.bossEntranceTimer / BOSS_SCHEDULE_CONFIG.entranceDurationSec;
            pushTelegraph(e.x, e.z, 4.8, entProg, bDef.color);
            break;
          }

          const cdMult = e.bossPhase === 3 ? bDef.enrageCooldownMult : e.bossPhase === 2 ? 0.86 : 1.0;

          // Ongoing Void Monarch spiral stream ticks
          if (e.bossSpiralBurstLeft > 0) {
            e.bossSpiralTickTimer -= dt;
            if (e.bossSpiralTickTimer <= 0) {
              e.bossSpiralBurstLeft--;
              e.bossSpiralTickTimer = 0.22;
              e.bossSpiralAngle += 0.42;
              const arms = e.bossPhase >= 2 ? 4 : 2;
              for (let aIdx = 0; aIdx < arms; aIdx++) {
                const ang = e.bossSpiralAngle + (aIdx / arms) * Math.PI * 2;
                this.spawnEnemyProjectile(
                  'boss_orb',
                  e.x,
                  e.z,
                  Math.sin(ang) * 10.5,
                  Math.cos(ang) * 10.5,
                  e.contactDamage * 0.78,
                  false,
                  3.5
                );
              }
            }
          }

          if (e.bossTelegraphTimer > 0) {
            e.bossTelegraphTimer -= dt;
            moveScale *= 0.16;
            windupPop = 1.12;
            const prog = 1 - e.bossTelegraphTimer / Math.max(0.01, e.bossTelegraphDuration);

            // Render attack-specific visual telegraphs
            if (e.bossAttackKind === 'warden_slam') {
              activeBossTelegraph = e;
              pushTelegraph(e.x, e.z, 5.8, prog, bDef.color);
            } else if (e.bossAttackKind === 'warden_cleave') {
              const baseA = Math.atan2(e.aimX, e.aimZ);
              for (let c = -1; c <= 1; c++) {
                const ca = baseA + c * 0.34;
                pushTelegraph(e.x + Math.sin(ca) * 5.2, e.z + Math.cos(ca) * 5.2, 2.3, prog, '#fbbf24');
              }
            } else if (e.bossAttackKind === 'void_nova') {
              pushTelegraph(e.x, e.z, 4.4, prog, bDef.color);
            } else if (e.bossAttackKind === 'frost_zones') {
              const zoneCount = e.bossPhase >= 2 ? 3 : 2;
              for (let zIdx = 0; zIdx < zoneCount; zIdx++) {
                const ang = e.bossSpiralAngle + zIdx * 2.1;
                const zx = zIdx === 0 ? e.targetX : e.targetX + Math.sin(ang) * 5.2;
                const zz = zIdx === 0 ? e.targetZ : e.targetZ + Math.cos(ang) * 5.2;
                pushTelegraph(zx, zz, 3.2, prog, '#38bdf8');
              }
            } else if (e.bossAttackKind === 'infernal_line') {
              const nodes = 5;
              for (let n = 0; n < nodes; n++) {
                const offset = (n - 2) * 4.0;
                pushTelegraph(e.targetX + e.aimX * offset, e.targetZ + e.aimZ * offset, 2.4, prog, '#f97316');
              }
              if (e.bossPhase >= 2) {
                for (let n = 0; n < nodes; n++) {
                  const offset = (n - 2) * 4.0;
                  pushTelegraph(e.targetX - e.aimZ * offset, e.targetZ + e.aimX * offset, 2.4, prog, '#fbbf24');
                }
              }
            } else if (e.bossAttackKind === 'infernal_ring') {
              pushTelegraph(e.x, e.z, 7.2, prog, '#f97316');
            } else if (e.bossAttackKind === 'soul_summon') {
              pushTelegraph(e.x, e.z, 4.5, prog, '#2dd4bf');
            }

            // Execute telegraphed boss attack on windup completion
            if (e.bossTelegraphTimer <= 0) {
              const kind = e.bossAttackKind;
              e.bossAttackKind = 'none';
              if (kind === 'warden_slam') {
                callbacks.onBossSlam(e.x, e.z, 5.8, e.contactDamage * 1.4, bDef.color);
                if (e.bossPhase >= 2) {
                  const bolts = e.bossPhase === 3 ? 12 : 8;
                  for (let b = 0; b < bolts; b++) {
                    const a = (b / bolts) * Math.PI * 2;
                    this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 10.5, Math.cos(a) * 10.5, e.contactDamage * 0.78, false, 3.4);
                  }
                }
              } else if (kind === 'warden_cleave') {
                const baseA = Math.atan2(e.aimX, e.aimZ);
                const waves = e.bossPhase === 3 ? 5 : 3;
                const half = Math.floor(waves / 2);
                for (let c = -half; c <= half; c++) {
                  const ca = baseA + c * 0.28;
                  this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(ca) * 13.0, Math.cos(ca) * 13.0, e.contactDamage * 0.95, false, 2.6);
                }
              } else if (kind === 'void_nova') {
                const bolts = e.bossPhase === 3 ? 16 : e.bossPhase === 2 ? 14 : 10;
                for (let b = 0; b < bolts; b++) {
                  const a = (b / bolts) * Math.PI * 2 + e.bossSpiralAngle;
                  this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 11.0, Math.cos(a) * 11.0, e.contactDamage * 0.82, false, 3.6);
                }
                callbacks.onBossSlam(e.x, e.z, 4.4, e.contactDamage * 1.0, bDef.color);
              } else if (kind === 'frost_zones') {
                const zoneCount = e.bossPhase >= 2 ? 3 : 2;
                for (let zIdx = 0; zIdx < zoneCount; zIdx++) {
                  const ang = e.bossSpiralAngle + zIdx * 2.1;
                  const zx = zIdx === 0 ? e.targetX : e.targetX + Math.sin(ang) * 5.2;
                  const zz = zIdx === 0 ? e.targetZ : e.targetZ + Math.cos(ang) * 5.2;
                  callbacks.onEnemyAoEAttack(zx, zz, 3.2, e.contactDamage * 0.85, '#38bdf8');
                  this.trySpawnHazard('frost', zx, zz, 3.2, Math.max(4, e.contactDamage * 0.45), 6.0, 2.2, 12, true);
                }
              } else if (kind === 'infernal_line') {
                const nodes = 5;
                for (let n = 0; n < nodes; n++) {
                  const offset = (n - 2) * 4.0;
                  const lx = e.targetX + e.aimX * offset;
                  const lz = e.targetZ + e.aimZ * offset;
                  callbacks.onEnemyAoEAttack(lx, lz, 2.4, e.contactDamage * 1.05, '#f97316');
                  this.trySpawnHazard('scorch', lx, lz, 2.1, Math.max(5, e.contactDamage * 0.5), 4.5, 2.0, 14, true);
                }
                if (e.bossPhase >= 2) {
                  for (let n = 0; n < nodes; n++) {
                    const offset = (n - 2) * 4.0;
                    const lx = e.targetX - e.aimZ * offset;
                    const lz = e.targetZ + e.aimX * offset;
                    callbacks.onEnemyAoEAttack(lx, lz, 2.4, e.contactDamage * 1.05, '#f97316');
                    this.trySpawnHazard('scorch', lx, lz, 2.1, Math.max(5, e.contactDamage * 0.5), 4.5, 2.0, 14, true);
                  }
                }
              } else if (kind === 'infernal_ring') {
                callbacks.onBossSlam(e.x, e.z, 7.2, e.contactDamage * 1.25, '#f97316');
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
            if (e.bossAbilityTimer <= 0 && dist < 24) {
              const mode = e.bossPhaseIdx % 2;
              e.bossPhaseIdx++;
              e.bossAbilityTimer = bDef.abilityCooldownSec * cdMult;
              e.bossTelegraphDuration = bDef.telegraphSec * (e.bossPhase === 3 ? 0.88 : 1.0);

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
                  e.bossSpiralBurstLeft = e.bossPhase === 3 ? 7 : 5;
                  e.bossSpiralTickTimer = 0.05;
                }
              } else if (bId === 'frost_titan') {
                if (mode === 0) {
                  e.bossAttackKind = 'frost_zones';
                  e.targetX = playerX;
                  e.targetZ = playerZ;
                  e.bossSpiralAngle = Math.random() * Math.PI * 2;
                  e.bossTelegraphTimer = e.bossTelegraphDuration;
                } else {
                  const shards = e.bossPhase === 3 ? 7 : 5;
                  const half = Math.floor(shards / 2);
                  const baseA = Math.atan2(dirX, dirZ);
                  for (let sIdx = -half; sIdx <= half; sIdx++) {
                    const a = baseA + sIdx * 0.22;
                    this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 10.2, Math.cos(a) * 10.2, e.contactDamage * 0.8, true, 3.3);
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
                  const bursts = e.bossPhase === 3 ? 7 : e.bossPhase === 2 ? 5 : 4;
                  const baseA = Math.atan2(dirX, dirZ);
                  const half = (bursts - 1) / 2;
                  for (let b = 0; b < bursts; b++) {
                    const a = baseA + (b - half) * 0.17;
                    this.spawnEnemyProjectile('boss_orb', e.x, e.z, Math.sin(a) * 12.2, Math.cos(a) * 12.2, e.contactDamage * 0.85, false, 3.1);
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

      const steerX = desireX + sepX + avoidX;
      const steerZ = desireZ + sepZ + avoidZ;
      const steerLen = Math.hypot(steerX, steerZ) || 1;
      const spd = e.speed * moveScale;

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

      e.yaw = e.actionKind === 'stalker_dash' ? Math.atan2(e.aimX, e.aimZ) : Math.atan2(dx, dz);
      e.animPhase += dt * (4.5 + spd * 0.8);
      const bob = Math.abs(Math.sin(e.animPhase)) * 0.14;
      const flashPop = e.flashTimer > 0 ? 1.14 : windupPop;
      const s = e.scale * flashPop;

      d.position.set(e.x, bob, e.z);
      d.rotation.set(Math.sin(e.animPhase) * 0.08, e.yaw, 0);
      d.scale.set(s, s * (e.flashTimer > 0 ? 0.92 : 1), s);
      d.updateMatrix();

      const im = e.isBoss && e.bossId ? this.bossMeshes[e.bossId] : this.meshes[e.archetype];
      const slot = e.isBoss && e.bossId ? 0 : e.slotIndex;
      im.setMatrixAt(slot, d.matrix);

      if (e.flashTimer > 0) {
        this.tempColor.set('#ffffff').multiplyScalar(2.4);
      } else if (e.isBoss && e.bossEntranceTimer > 0) {
        this.tempColor.set('#e0f2fe').multiplyScalar(1.6);
      } else if (e.isBoss && e.bossPhase === 3) {
        this.tempColor.set('#fda4af').multiplyScalar(1.25);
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
      if (e.isBoss && e.bossId) {
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
      }

      d.position.set(e.x, 0.03, e.z);
      d.rotation.set(0, 0, 0);
      const shScale = e.radius * 1.45;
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
          callbacks.onHazardDamagePlayer(Math.max(2, Math.round(h.dps * 0.5)), h.kind);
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

    // Boss telegraph
    if (activeBossTelegraph) {
      this.bossTelegraphMesh.visible = true;
      this.bossTelegraphMesh.position.set(activeBossTelegraph.x, 0.1, activeBossTelegraph.z);
      const progress = 1 - activeBossTelegraph.bossTelegraphTimer / 1.0;
      const rad = 1.5 + progress * 5.0;
      this.bossTelegraphMesh.scale.set(rad, 1, rad);
      this.bossTelegraphMat.opacity = 0.35 + progress * 0.5;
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
  }

  deactivate(enemy: EnemyEntity): void {
    if (!enemy.active) return;
    enemy.active = false;
    const d = this.dummy;
    d.position.set(0, -100, 0);
    d.scale.set(0, 0, 0);
    d.updateMatrix();
    const im = enemy.isBoss && enemy.bossId ? this.bossMeshes[enemy.bossId] : this.meshes[enemy.archetype];
    const slot = enemy.isBoss && enemy.bossId ? 0 : enemy.slotIndex;
    im.setMatrixAt(slot, d.matrix);
    im.instanceMatrix.needsUpdate = true;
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
      if (wardens[i].active) return wardens[i];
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
    this.bossTelegraphMesh.visible = false;
  }
}
