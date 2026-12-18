import * as THREE from 'three';
import { ARENA_INTERACTIVE_CONFIG, BIOMES } from './data/biomes';
import { computeArcadeScore } from '../shared/scoring';
import { ADAPTIVE_BOSS_HAZARDS, BOSS_ROSTER, BOSS_SCHEDULE_CONFIG } from './data/bosses';
import {
  CHARACTER_TRAIT_CONFIG,
  computeXpToNext,
  HEROES,
  LOOT_ECONOMY_CONFIG,
  PASSIVES,
  PERKS,
  PLAYER_SURVIVAL_CONFIG,
  RELICS,
  RELIC_LIST,
  UPGRADE_DRAFT_CONFIG,
  WEAPONS,
  XP_PROGRESSION_CONFIG,
} from './data/catalog';
import { ENEMY_ARCHETYPES } from './data/enemies';
import { ENEMY_BEHAVIOR_CONFIG } from './data/enemyBehaviors';
import { FloatingTextPool } from './engine/FloatingTextPool';
import { ParticleSystem } from './engine/ParticleSystem';
import { soundSynth } from './engine/SoundSynth';
import { WorldCalloutPool } from './engine/WorldCalloutPool';
import { ArenaInteractives, InteractivesCallbacks } from './systems/ArenaInteractives';
import { BossScheduler } from './systems/BossScheduler';
import {
  COMBAT_BALANCE_CAPS,
  computeWeaponEffectiveStats,
  ELEMENTAL_COMBOS,
  resolveHitPipeline,
  STATUS_CONFIG,
  StatusKind,
} from './systems/CombatPipeline';
import { computeBossScaling, computeEnemyScaling, computeMiniBossStats } from './systems/DifficultyScaling';
import { EnemyEntity, EnemyPool } from './systems/EnemyPool';
import { LootPool } from './systems/LootPool';
import { GlaiveSlot, ProjectilePool } from './systems/ProjectilePool';
import { SpawnDirector } from './systems/SpawnDirector';
import {
  countDistinctRemainingPoolOptions,
  rollChestMultiUpgrades,
  rollUpgradeChoices,
} from './systems/UpgradeRoller';
import {
  ActiveBuff,
  ActivePassiveState,
  ActivePerkState,
  ActiveWeaponState,
  BiomeId,
  ChestRevealPayload,
  ChestTier,
  HeroId,
  HudPointerTarget,
  HudSnapshot,
  LootType,
  MetaState,
  PerkId,
  PlayerStats,
  RelicDef,
  RelicId,
  ShrineOffer,
  TimedBuffId,
  TowerKind,
  UpgradeChoice,
  WeaponId,
} from './types';
import { ARENA_HALF_SIZE, ArenaObstacle, ArenaWorldInstance, buildArenaWorld } from './world/ArenaWorld';
import { buildHeroMesh, disposeHeroGroup, getHeroSkinPalette } from './world/LowPolyModels';

interface SpiritWisp {
  active: boolean;
  x: number;
  z: number;
  vx: number;
  vz: number;
  age: number;
  target: EnemyEntity | null;
}

const CAM_OFFSET_Y = 21;
const CAM_OFFSET_Z = 16.5;

export class GameEngine {
  private readonly mountEl: HTMLElement;
  private readonly damageLayerEl: HTMLElement;
  private readonly onHudUpdate: (snap: HudSnapshot) => void;
  private readonly onRunEnd: (result: NonNullable<HudSnapshot['runResult']>) => void;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;

  private biomeId: BiomeId = 'sunken_ruins';
  private arenaWorld: ArenaWorldInstance;
  private obstacles: ArenaObstacle[];
  private readonly arenaInteractives: ArenaInteractives;
  private readonly enemyPool: EnemyPool;
  private readonly projPool: ProjectilePool;
  private readonly lootPool: LootPool;
  private readonly particles: ParticleSystem;
  private readonly floatingText: FloatingTextPool;
  private readonly worldCallouts: WorldCalloutPool;
  private readonly spawnDirector = new SpawnDirector({ arenaHalfSize: ARENA_HALF_SIZE });
  private readonly bossScheduler = new BossScheduler();

  private heroMesh: THREE.Group;
  private phase: HudSnapshot['phase'] = 'title';
  private rafId = 0;
  private lastFrameTime = 0;
  private hudSyncTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private currentFps = 60;

  // Input state (mouse-follow + optional dash)
  private readonly keys = new Set<string>();
  private dashQueued = false;
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly rayHit = new THREE.Vector3();
  private readonly pointerNdc = new THREE.Vector2(0, 0);
  private pointerActive = false;
  private inputMode: 'mouse' | 'touch' =
    typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
      ? 'touch'
      : 'mouse';
  private touchMoveX = 0;
  private touchMoveZ = 0;
  private mouseTargetX = 0;
  private mouseTargetZ = 0;
  private readonly cursorReticleGroup: THREE.Group;
  private readonly cursorRingMesh: THREE.Mesh;
  private readonly playerAuraMesh: THREE.Mesh;
  private readonly playerAuraMat: THREE.MeshBasicMaterial;
  private readonly playerFrostGroup: THREE.Group;

  // Player runtime state
  private heroId: HeroId = 'arcanist';
  private skinId = 'default';
  private px = 0;
  private pz = 0;
  private pvx = 0;
  private pvz = 0;
  private playerYaw = 0;
  private dashTimer = 0;
  private dashCooldown = 0;
  private dashMaxCooldown = 2.0;
  private dashDirX = 0;
  private dashDirZ = 1;
  private invulnTimer = 0;
  private walkAnimTime = 0;
  private vanguardDrTimer = 0;
  private nightstalkerCritTimer = 0;
  private nextWispKillThreshold: number = CHARACTER_TRAIT_CONFIG.soulbinder.killsPerWisp;
  private readonly wisps: SpiritWisp[] = [];
  private readonly wispMesh: THREE.InstancedMesh;
  private readonly wispDummy = new THREE.Object3D();

  // Camera state
  private camX = 0;
  private camZ = CAM_OFFSET_Z;
  private effectiveCamOffsetY = CAM_OFFSET_Y;
  private effectiveCamOffsetZ = CAM_OFFSET_Z;
  private portraitLookZOffset = 0;
  private shakeTrauma = 0;

  // Run progression state
  private stats!: PlayerStats;
  private weapons: ActiveWeaponState[] = [];
  private passives: ActivePassiveState[] = [];
  private perks: ActivePerkState[] = [];
  private banishedKeys = new Set<string>();
  private previousDraftKeys = new Set<string>();
  private glaiveHitCooldowns = new Map<number, number>();
  private glaiveAngle = 0;
  private glacialHealCooldown = 0;

  // Class Mutation runtime timers & cooldowns
  private brawlerSlashTimer = 0;
  private spikerDoubleVolleyTimer = 0;
  private pulserEchoPendingTimer = 0;
  private shooterChainCooldown = 0;
  private spikerToxicPopCooldown = 0;
  private frozenOutcomeWindow: boolean[] = [];
  private hazardReliefActive = false;
  private pulserShatterCooldown = 0;

  // Perk & Relic runtime timers & cooldowns
  private relics: RelicId[] = [];
  private momentumSurgeTimer = 0;
  private thornsPulseCooldown = 0;
  private aegisWardCooldown = 0;
  private aegisShieldTimer = 0;
  private volatileIgnitionCooldown = 0;
  private pandemicSpreadCooldown = 0;
  private obsidianWardTimer = 0;
  private vampiricFangCooldown = 0;
  private nextBloodChaliceKills: number = LOOT_ECONOMY_CONFIG.relicBalance.bloodChaliceKills;

  // Dual currency & Wandering Shrine state
  private gold = 0;
  private goldEarned = 0;
  private chestsOpened = 0;
  private passiveGoldWindowTimer = 60;
  private passiveGoldThisMinute = 0;
  private lastSurvivalShardMinute = 0;
  private shrineNextSpawnSec: number = LOOT_ECONOMY_CONFIG.shrine.firstSpawnAfterBossSec;
  private shrineActive = false;
  private shrineX = 0;
  private shrineZ = 0;
  private shrineRemainingSec = 0;
  private shrinePurchaseCount = 0;
  private shrineOffers: ShrineOffer[] = [];
  private pendingChestQueue: ChestTier[] = [];
  private chestReveal: ChestRevealPayload | null = null;

  // Reusable zero-GC buffers
  private readonly glaiveSlotsBuffer: GlaiveSlot[] = Array.from(
    { length: COMBAT_BALANCE_CAPS.maxGlaiveBlades },
    () => ({ x: 0, z: 0, evolved: false, scale: 1 })
  );
  private readonly arcaneTargetBuffer: EnemyEntity[] = [];

  private level = 1;
  private xp = 0;
  private xpToNext = computeXpToNext(1);
  private queuedDraftLevels: number[] = [];
  private kills = 0;
  private bossKillCount = 0;
  private miniBossKillCount = 0;
  private soulShardsEarned = 0;
  private goldOrbsCollected = 0;
  private elapsedSeconds = 0;
  private activeBuffs: ActiveBuff[] = [];
  private playerChillTimer = 0;
  private frozenSlowTimer = 0;
  private frozenImmunityTimer = 0;
  private vacuumActiveTimer = 0;
  private arenaVacuumSpawnTimer: number = XP_PROGRESSION_CONFIG.vacuumDrops.arenaSpawnIntervalSec;
  private xpFloatAccum = 0;
  private xpFloatBatchTimer = 0;
  private rerollsLeft: number = UPGRADE_DRAFT_CONFIG.baseRerollsPerRun;
  private banishesLeft: number = UPGRADE_DRAFT_CONFIG.baseBanishesPerRun;
  private skipsUsed = 0;
  private damageVignetteTick = 0;
  private healVignetteTick = 0;
  private bossPhaseFlashTick = 0;
  private hitShieldCharges = 0;
  private bossBerserkSparkTimer = 0;
  private pierceTextCooldown = 0;
  private readonly pendingEchoSlams: Array<{
    delay: number;
    bx: number;
    bz: number;
    radius: number;
    dmg: number;
    color: string;
  }> = [];
  private onboardingMovedSec = 0;
  private showOnboardingHint = true;
  private hasCompletedFirstLevelUpInSession = false;
  private bannerText: string | null = null;
  private bannerTimer = 0;
  private readonly bossProjVec = new THREE.Vector3();

  private levelUpChoices: UpgradeChoice[] = [];
  private levelUpTitle = 'LEVEL UP!';
  private isCurrentDraftChest = false;
  private pendingChestRolls = 0;
  private currentMeta!: MetaState;
  private runEnded = false;
  private xpPitchStreak = 0;
  private xpPitchResetTimer = 0;

  // Reusable query buffers
  private readonly queryBufA: EnemyEntity[] = [];
  private readonly queryBufB: EnemyEntity[] = [];
  private readonly interactivesCallbacks: InteractivesCallbacks = {
    onDestructibleBreak: (x, z) => {
      const col = BIOMES[this.biomeId].palette.accentHex;
      this.particles.emitBurst(x, 0.7, z, col, 12, 6.5, 0.95, 0.35);
      soundSynth.playHit(false);
      const pb = LOOT_ECONOMY_CONFIG.potionsAndBuffs;
      const pityMult =
        this.stats.hp / Math.max(1, this.stats.maxHp) < pb.clutchPityHpThreshold
          ? pb.clutchPityDropMult
          : 1.0;
      const medChance = Math.min(0.65, pb.potionDropChanceDestructible * pityMult);
      const r = Math.random();
      if (r < 0.03) {
        this.lootPool.spawn('magnet', x, z, 1);
      } else if (r < 0.07 + medChance) {
        this.lootPool.spawn('heal', x, z, 1);
      } else if (r < 0.42) {
        const pu = r < 0.32 ? 'buff_overdrive' : r < 0.37 ? 'buff_aegis' : 'buff_gold_rush';
        this.lootPool.spawn(pu, x, z, 1);
      } else {
        this.lootPool.spawn('gold', x, z, 4 + Math.floor(Math.random() * 4));
      }
    },
    onVolatileArmed: (x, z) => {
      this.floatingText.spawn('DETONATING!', x, 2.15, z, 'burn');
      this.particles.emitRing(x, z, 2.4, '#fde047', 0.35);
      soundSynth.playHit(false);
    },
    onVolatileDetonate: (x, z, radius, baseDmg, knockback) => {
      this.particles.emitRing(x, z, radius, '#fb923c', 0.45);
      this.particles.emitBurst(x, 1.0, z, '#f59e0b', 20, 10, 1.35, 0.45);
      this.addShake(0.32);
      soundSynth.playExplosion();
      const hits = this.enemyPool.grid.queryRadiusInto(x, z, radius, this.queryBufA);
      const wFallback = this.weapons[0]?.id || HEROES[this.heroId].startingWeapon;
      const dmg = baseDmg * this.stats.might * (1 + (this.level - 1) * 0.08);
      for (let i = 0; i < hits.length; i++) {
        const e = hits[i];
        if (e.active) {
          this.applyDamageToEnemy(e, dmg, this.stats.critChance, this.stats.critMultiplier, knockback, x, z, wFallback);
        }
      }
    },
    onSpeedPadTrigger: (x, z) => {
      const cfg = ARENA_INTERACTIVE_CONFIG.speedPads;
      this.activateTimedBuff('speed_pad', 'Speed Pad', '#38bdf8', cfg.buffDurationSec);
      this.particles.emitRing(x, z, cfg.triggerRadius * 2.2, '#38bdf8', 0.38);
      this.floatingText.spawn('SPEED BOOST!', this.px, 2.45, this.pz, 'xp');
    },
    onTowerChargeTick: (_kind: TowerKind, progressRatio: number) => {
      soundSynth.playTowerChargeTick(progressRatio);
    },
    onTowerActivated: (kind: TowerKind, x: number, z: number) => {
      const tc = ARENA_INTERACTIVE_CONFIG.towers;
      if (kind === 'heal') {
        soundSynth.playTowerActivate(false);
        const rawHeal = Math.max(12, Math.round(this.stats.maxHp * tc.healRatio));
        const healed = this.applyMeaningfulHeal(rawHeal, false);
        this.particles.emitRing(x, z, 6.5, '#22c55e', 0.45);
        this.particles.emitBurst(this.px, 1.0, this.pz, '#22c55e', 16, 7.5, 1.1, 0.45);
        this.floatingText.spawn(`+${Math.max(1, healed)} HP`, this.px, 2.5, this.pz, 'heal');
        this.showBanner(`HEAL TOWER! +${Math.max(1, healed)} HP`, 2.2);
      } else if (kind === 'power') {
        soundSynth.playTowerActivate(false);
        this.activateTimedBuff('overdrive', 'Power Boost', '#facc15', tc.powerBuffDurationSec);
        for (let c = 0; c < tc.powerCoinDropCount; c++) {
          const a = (c / tc.powerCoinDropCount) * Math.PI * 2;
          this.lootPool.spawn('gold', x + Math.cos(a) * 1.4, z + Math.sin(a) * 1.4, 2, 1.2);
        }
        this.particles.emitRing(x, z, 6.5, '#facc15', 0.45);
        this.particles.emitBurst(x, 1.2, z, '#facc15', 18, 8.5, 1.2, 0.45);
        this.showBanner('POWER TOWER! BOOST + COINS!', 2.4);
      } else if (kind === 'shield') {
        soundSynth.playTowerActivate(false);
        this.hitShieldCharges = Math.max(this.hitShieldCharges, tc.shieldHitCharges);
        this.activateTimedBuff('speed_pad', 'Speed Boost', '#22d3ee', tc.shieldSpeedDurationSec);
        this.particles.emitRing(x, z, 6.5, '#22d3ee', 0.45);
        this.particles.emitBurst(this.px, 1.0, this.pz, '#22d3ee', 16, 7.5, 1.1, 0.45);
        this.floatingText.spawn('SHIELD READY!', this.px, 2.55, this.pz, 'shock');
        this.showBanner(`SHIELD TOWER! ${tc.shieldHitCharges}-HIT SHIELD + SPEED!`, 2.4);
      } else {
        // Mini-Boss Tower shattered -> summon bracket-scaled Mini-Boss safely outside contact range
        soundSynth.playTowerActivate(true);
        this.particles.emitRing(x, z, 8.5, '#ff2a3c', 0.65);
        this.particles.emitBurst(x, 1.6, z, '#f97316', 28, 10.5, 1.5, 0.6);
        this.addShake(0.45);
        const mbStats = computeMiniBossStats(this.level, this.getPlayerBossDpsFactor(), this.elapsedSeconds);
        const angle = Math.atan2(x - this.px, z - this.pz) || 0;
        let sx = Math.max(-ARENA_HALF_SIZE + 5, Math.min(ARENA_HALF_SIZE - 5, this.px + Math.sin(angle) * 14));
        let sz = Math.max(-ARENA_HALF_SIZE + 5, Math.min(ARENA_HALF_SIZE - 5, this.pz + Math.cos(angle) * 14));
        for (let o = 0; o < this.obstacles.length; o++) {
          const obs = this.obstacles[o];
          const dx = sx - obs.x;
          const dz = sz - obs.z;
          const minR = obs.radius + mbStats.radius + 1.2;
          const d = Math.hypot(dx, dz);
          if (d < minR && d > 0.001) {
            sx = obs.x + (dx / d) * minR;
            sz = obs.z + (dz / d) * minR;
          }
        }
        const names = ['Tower Champion', 'Red Warchief', 'Iron Ravager', 'Ash Crusher'];
        const name = names[(this.level + this.bossKillCount) % names.length];
        this.enemyPool.spawnMiniBoss(
          sx,
          sz,
          mbStats.hp,
          mbStats.damage,
          mbStats.speed,
          mbStats.radius,
          mbStats.scale,
          name
        );
        this.resetAdaptiveBossHazards();
        this.showBanner('MINI-BOSS SUMMONED!', 2.2);
      }
    },
    onHazardTrigger: (biomeId, x, z, radius) => {
      const hc = ARENA_INTERACTIVE_CONFIG.environmentalHazards;
      // Strict danger language: all damaging/slowing environmental hazards burst in burning orange/red
      const col = biomeId === 'frozen_abyss' ? '#f97316' : '#ff2a3c';
      this.particles.emitRing(x, z, radius, col, 0.42);
      this.particles.emitBurst(x, 0.6, z, '#f97316', 14, 7, 1.1, 0.4);
      const playerDist = Math.hypot(this.px - x, this.pz - z);
      const wFallback = this.weapons[0]?.id || HEROES[this.heroId].startingWeapon;

      if (biomeId === 'infernal_caldera') {
        if (playerDist <= radius) {
          this.damagePlayer(hc.calderaPlayerDmg);
        }
        const hits = this.enemyPool.grid.queryRadiusInto(x, z, radius, this.queryBufA);
        for (let i = 0; i < hits.length; i++) {
          const e = hits[i];
          if (e.active) {
            this.applyDamageToEnemy(e, hc.calderaEnemyBurnDmg * this.stats.might, 0.1, 1.5, 4, x, z, wFallback, 'burn', hc.calderaBurnDps, 2.5);
          }
        }
      } else if (biomeId === 'frozen_abyss') {
        if (playerDist <= radius && this.dashTimer <= 0) {
          this.playerChillTimer = Math.max(this.playerChillTimer, hc.frozenSlowDurationSec);
        }
        const hits = this.enemyPool.grid.queryRadiusInto(x, z, radius, this.queryBufA);
        for (let i = 0; i < hits.length; i++) {
          const e = hits[i];
          if (e.active) e.chillTimer = Math.max(e.chillTimer, 2.2);
        }
      } else {
        if (playerDist <= radius) {
          this.damagePlayer(hc.ruinsPlayerDmg);
        }
        const hits = this.enemyPool.grid.queryRadiusInto(x, z, radius, this.queryBufA);
        for (let i = 0; i < hits.length; i++) {
          const e = hits[i];
          if (e.active) {
            this.applyDamageToEnemy(e, 14 * this.stats.might, 0.1, 1.5, hc.ruinsKnockback, x, z, wFallback);
          }
        }
      }
    },
    onFireCircleIgnite: (x, z, radius) => {
      soundSynth.playFireWhoosh();
      this.particles.emitRing(x, z, radius * 1.12, '#ff2a3c', 0.38);
      this.particles.emitBurst(x, 0.75, z, '#f97316', 16, 7.5, 1.15, 0.45);
    },
    onFireCircleTick: (x, z, radius) => {
      const fcCfg = ARENA_INTERACTIVE_CONFIG.fireCircles;
      if (Math.hypot(this.px - x, this.pz - z) <= radius) {
        this.damagePlayer(fcCfg.playerTickDamage, true, x, z);
        this.particles.emitBurst(this.px, 0.7, this.pz, '#f97316', 4, 3.5, 0.75, 0.24);
      }
      const hits = this.enemyPool.grid.queryRadiusInto(x, z, radius, this.queryBufA);
      const wFallback = this.weapons[0]?.id || HEROES[this.heroId].startingWeapon;
      for (let i = 0; i < hits.length; i++) {
        const e = hits[i];
        if (e.active) {
          this.applyDamageToEnemy(e, fcCfg.enemyTickDamage * Math.max(1, this.stats.might * 0.4), 0.05, 1.25, 0, x, z, wFallback);
        }
      }
    },
    onFrozenCircleSpawn: (_x, _z, _radius) => {
      soundSynth.playIceCrack();
    },
    onFrozenCircleSnap: (x, z, radius) => {
      const fzCfg = ARENA_INTERACTIVE_CONFIG.frozenCircles;
      this.particles.emitRing(x, z, radius, '#ff2a3c', 0.32);
      this.particles.emitBurst(x, 0.8, z, '#e879f9', 16, 7.5, 1.15, 0.42);
      const wasPlayerHit =
        this.dashTimer <= 0 &&
        this.frozenSlowTimer <= 0 &&
        this.frozenImmunityTimer <= 0 &&
        Math.hypot(this.px - x, this.pz - z) <= radius;
      if (wasPlayerHit) {
        this.frozenSlowTimer = fzCfg.slowDurationSec;
        soundSynth.playIceFreeze();
        this.floatingText.spawn('FROZEN!', this.px, 2.6, this.pz, 'shock');
        this.particles.emitRing(this.px, this.pz, 3.2, '#a855f7', 0.35);
        this.emitHud();
      }
      const bossFightActive = Boolean(
        this.enemyPool.getActiveBoss() || this.enemyPool.getActiveMiniBoss()
      );
      if (bossFightActive) {
        this.recordBossFrozenOutcome(wasPlayerHit);
      }
    },
  };

  constructor(
    mountEl: HTMLElement,
    damageLayerEl: HTMLElement,
    initialMeta: MetaState,
    onHudUpdate: (snap: HudSnapshot) => void,
    onRunEnd: (result: NonNullable<HudSnapshot['runResult']>) => void
  ) {
    this.mountEl = mountEl;
    this.damageLayerEl = damageLayerEl;
    this.currentMeta = initialMeta;
    this.onHudUpdate = onHudUpdate;
    this.onRunEnd = onRunEnd;

    // Renderer (capped at 1.5x DPR on touch/mobile screens to keep frame pacing smooth & cool)
    const initW = mountEl.clientWidth || 1280;
    const initH = Math.max(1, mountEl.clientHeight || 720);
    const isMobilePerf = this.inputMode === 'touch' || initW <= 768;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobilePerf ? 1.5 : 2));
    this.renderer.setSize(initW, initH);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    mountEl.appendChild(this.renderer.domElement);

    // Scene & Lighting
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#090d1e');
    this.scene.fog = new THREE.FogExp2('#090d1e', 0.011);

    this.camera = new THREE.PerspectiveCamera(48, initW / initH, 0.5, 180);
    this.syncCameraFraming(initW, initH);
    this.camZ = this.effectiveCamOffsetZ;
    this.camera.position.set(0, this.effectiveCamOffsetY, this.effectiveCamOffsetZ);
    this.camera.lookAt(0, 0.8, this.portraitLookZOffset);

    this.sunLight = new THREE.DirectionalLight('#fffbeb', 1.85);
    this.sunLight.position.set(16, 28, 14);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 80;
    const sc = 28;
    this.sunLight.shadow.camera.left = -sc;
    this.sunLight.shadow.camera.right = sc;
    this.sunLight.shadow.camera.top = sc;
    this.sunLight.shadow.camera.bottom = -sc;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // World & Pooled Systems
    this.biomeId = initialMeta.selectedBiome || 'sunken_ruins';
    this.arenaWorld = buildArenaWorld(this.scene, this.biomeId, isMobilePerf ? 0.5 : 1);
    this.obstacles = this.arenaWorld.obstacles;
    const initPal = BIOMES[this.biomeId].palette;
    this.sunLight.color.set(initPal.sunColor);
    this.sunLight.intensity = initPal.sunIntensity;

    this.enemyPool = new EnemyPool(this.scene);
    this.projPool = new ProjectilePool(this.scene);
    this.lootPool = new LootPool(this.scene);
    this.lootPool.setObstacles(this.obstacles);
    this.arenaInteractives = new ArenaInteractives(this.scene);
    this.arenaInteractives.configureBiome(this.biomeId, this.obstacles, this.arenaWorld.speedPadAnchors);
    this.particles = new ParticleSystem(this.scene, 1000);
    this.floatingText = new FloatingTextPool(this.damageLayerEl, 110);
    this.worldCallouts = new WorldCalloutPool(this.scene, 12);

    this.heroMesh = buildHeroMesh(
      initialMeta.selectedHero,
      initialMeta.selectedSkins?.[initialMeta.selectedHero] || 'default'
    );
    this.scene.add(this.heroMesh);

    // Pooled Soulbinder Spirit Wisps (1 InstancedMesh draw call, capped at maxActiveWisps)
    const wispGeo = new THREE.OctahedronGeometry(0.28, 0);
    const wispMat = new THREE.MeshBasicMaterial({ color: '#5eead4' });
    this.wispMesh = new THREE.InstancedMesh(wispGeo, wispMat, CHARACTER_TRAIT_CONFIG.soulbinder.maxActiveWisps);
    this.wispMesh.frustumCulled = false;
    this.wispMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const wZero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < CHARACTER_TRAIT_CONFIG.soulbinder.maxActiveWisps; i++) {
      this.wispMesh.setMatrixAt(i, wZero);
      this.wisps.push({ active: false, x: 0, z: 0, vx: 0, vz: 0, age: 0, target: null });
    }
    this.scene.add(this.wispMesh);

    // 3D Ground Mouse Waypoint Reticle
    this.cursorReticleGroup = new THREE.Group();
    const cRingGeo = new THREE.RingGeometry(0.46, 0.62, 24);
    cRingGeo.rotateX(-Math.PI / 2);
    const cRingMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.cursorRingMesh = new THREE.Mesh(cRingGeo, cRingMat);
    const cDotGeo = new THREE.CircleGeometry(0.16, 16);
    cDotGeo.rotateX(-Math.PI / 2);
    const cDotMat = new THREE.MeshBasicMaterial({
      color: '#f8fafc',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const cDot = new THREE.Mesh(cDotGeo, cDotMat);
    cDot.position.y = 0.01;
    this.cursorReticleGroup.add(this.cursorRingMesh, cDot);
    this.cursorReticleGroup.position.set(0, 0.08, 0);
    this.cursorReticleGroup.visible = false;
    this.scene.add(this.cursorReticleGroup);

    // Subtle glowing Player Power-Up / Ward Aura ring
    const auraGeo = new THREE.TorusGeometry(1.15, 0.08, 8, 28);
    auraGeo.rotateX(Math.PI / 2);
    this.playerAuraMat = new THREE.MeshBasicMaterial({
      color: '#22d3ee',
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.playerAuraMesh = new THREE.Mesh(auraGeo, this.playerAuraMat);
    this.playerAuraMesh.position.set(0, 0.55, 0);
    this.playerAuraMesh.visible = false;
    this.scene.add(this.playerAuraMesh);

    // Pooled 5-second Player Frost Shell + Spinning Frost Ring
    this.playerFrostGroup = new THREE.Group();
    const frRingGeo = new THREE.RingGeometry(0.95, 1.28, 10).rotateX(-Math.PI / 2);
    const frRingMat = new THREE.MeshBasicMaterial({
      color: '#c084fc',
      transparent: true,
      opacity: 0.82,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const frRing = new THREE.Mesh(frRingGeo, frRingMat);
    frRing.position.y = 0.09;

    const frShellGeo = new THREE.OctahedronGeometry(1.05, 0);
    const frShellMat = new THREE.MeshBasicMaterial({
      color: '#e9d5ff',
      transparent: true,
      opacity: 0.3,
      wireframe: true,
      depthWrite: false,
    });
    const frShell = new THREE.Mesh(frShellGeo, frShellMat);
    frShell.position.y = 1.05;
    frShell.scale.set(1, 1.35, 1);

    this.playerFrostGroup.add(frRing, frShell);
    this.playerFrostGroup.visible = false;
    this.scene.add(this.playerFrostGroup);

    this.initStatsFromMeta(initialMeta);
    this.bindEvents();

    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
    this.emitHud();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('orientationchange', this.handleResize);
    window.visualViewport?.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('pointerdown', this.handleGlobalPointerDown, { passive: true });
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('blur', this.handleBlur);
  }

  private handleGlobalPointerDown = (e: PointerEvent): void => {
    soundSynth.unlock();
    if (e.pointerType === 'touch' && this.inputMode !== 'touch') {
      this.setInputMode('touch');
    } else if (e.pointerType === 'mouse' && this.inputMode !== 'mouse') {
      this.setInputMode('mouse');
    }
  };

  setInputMode(mode: 'mouse' | 'touch'): void {
    if (this.inputMode === mode) return;
    this.inputMode = mode;
    if (mode === 'touch') {
      this.pointerActive = false;
      this.cursorReticleGroup.visible = false;
    } else {
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
    }
    this.handleResize();
  }

  setTouchMoveVector(dx: number, dz: number): void {
    this.touchMoveX = dx;
    this.touchMoveZ = dz;
  }

  triggerDash(): void {
    soundSynth.unlock();
    if (this.phase === 'playing') {
      this.dashQueued = true;
    }
  }

  private syncCameraFraming(w: number, h: number): void {
    const safeW = Math.max(1, w);
    const safeH = Math.max(1, h);
    const aspect = safeW / safeH;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    if (aspect < 1) {
      // Portrait phone framing: pull overhead camera back so horizontal arena awareness matches desktop
      // and shift look-target slightly lower (+Z) so the player stays above the bottom thumb zone
      const pull = Math.min(1.68, Math.max(1.0, 0.92 / Math.max(0.5, aspect)));
      this.effectiveCamOffsetY = CAM_OFFSET_Y * pull;
      this.effectiveCamOffsetZ = CAM_OFFSET_Z * pull;
      this.portraitLookZOffset = 2.4 * (pull - 1);
    } else {
      this.effectiveCamOffsetY = CAM_OFFSET_Y;
      this.effectiveCamOffsetZ = CAM_OFFSET_Z;
      this.portraitLookZOffset = 0;
    }
  }

  private handlePointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch' || this.inputMode === 'touch') return;
    const rect = this.mountEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerActive = true;
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.inputMode === 'touch' || this.phase !== 'playing' || e.button !== 0) return;
    // Ignore clicks on interactive HUD buttons
    if ((e.target as HTMLElement | null)?.closest('button')) return;
    const rect = this.mountEl.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerActive = true;
    }
    this.dashQueued = true;
  };

  private handleResize = (): void => {
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    this.syncCameraFraming(w, h);
    const maxDpr = this.inputMode === 'touch' || w <= 768 ? 1.5 : 2;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this.renderer.setSize(w, h);
    this.spawnDirector.setHardMaxPopulation(this.inputMode === 'touch' || w <= 768 ? 95 : 125);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    this.keys.add(code);

    if ((code === 'Space' || code === 'Enter') && this.phase === 'controls') {
      e.preventDefault();
      this.beginCombat();
    } else if (code === 'Space' && this.phase === 'playing') {
      e.preventDefault();
      this.dashQueued = true;
    } else if (code === 'Escape' || code === 'KeyP') {
      if (this.phase === 'playing') {
        this.setPaused(true);
      } else if (this.phase === 'paused') {
        this.setPaused(false);
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
  };

  private initStatsFromMeta(meta: MetaState): void {
    this.currentMeta = meta;
    this.heroId = meta.selectedHero;
    this.skinId = meta.selectedSkins?.[this.heroId] || 'default';
    const hero = HEROES[this.heroId];
    const up = meta.upgrades;

    // Bounded additive meta-bonuses (+16-24% max) + deterministic hero baseline
    this.stats = {
      maxHp: hero.bonuses.maxHp + up.vitality * 8,
      hp: hero.bonuses.maxHp + up.vitality * 8,
      hpRegen: 0.25,
      armor: hero.bonuses.armor,
      moveSpeed: hero.bonuses.moveSpeed * (1 + up.swiftness * 0.04),
      might: hero.bonuses.might * (1 + up.might * 0.04),
      cooldownReduction: hero.bonuses.cooldownReduction,
      areaMultiplier: 1.0,
      bonusProjectiles: 0,
      critChance: hero.bonuses.critChance,
      critMultiplier: hero.bonuses.critMultiplier,
      knockbackMultiplier: 1.0,
      dotMultiplier: hero.bonuses.dotMultiplier,
      pickupRadius: 4.8 * (1 + (up.magnetism || 0) * 0.06),
      xpMultiplier: hero.bonuses.xpMultiplier,
      luck: up.fortune * 0.06,
      revivesLeft: 0,
    };

    this.dashMaxCooldown = hero.dashConfig.cooldownSec;
    this.rerollsLeft = UPGRADE_DRAFT_CONFIG.baseRerollsPerRun + (up.fortune >= 2 ? 1 : 0);
    this.banishesLeft = UPGRADE_DRAFT_CONFIG.baseBanishesPerRun;
    this.skipsUsed = 0;
  }

  private clearWisps(): void {
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.wisps.length; i++) {
      this.wisps[i].active = false;
      this.wisps[i].target = null;
      this.wispMesh.setMatrixAt(i, z);
    }
    this.wispMesh.instanceMatrix.needsUpdate = true;
  }

  private applyBiomeWorld(nextBiome: BiomeId, resetInteractives = true): void {
    if (this.biomeId !== nextBiome) {
      this.arenaWorld.dispose();
      this.biomeId = nextBiome;
      const isMobilePerf = this.inputMode === 'touch' || (this.mountEl.clientWidth || 1280) <= 768;
      this.arenaWorld = buildArenaWorld(this.scene, nextBiome, isMobilePerf ? 0.5 : 1);
      this.obstacles = this.arenaWorld.obstacles;
      this.lootPool.setObstacles(this.obstacles);
      const pal = BIOMES[nextBiome].palette;
      this.sunLight.color.set(pal.sunColor);
      this.sunLight.intensity = pal.sunIntensity;
      this.arenaInteractives.configureBiome(nextBiome, this.obstacles, this.arenaWorld.speedPadAnchors);
    } else if (resetInteractives) {
      this.arenaInteractives.reset(true);
    }
  }

  startNewRun(meta: MetaState): void {
    this.currentMeta = meta;
    this.enemyPool.clear();
    this.projPool.clear();
    this.lootPool.clear();
    this.particles.clear();
    this.floatingText.clear();
    this.worldCallouts.clear();
    this.glaiveHitCooldowns.clear();
    this.clearWisps();

    this.applyBiomeWorld(meta.selectedBiome || 'sunken_ruins', true);
    this.initStatsFromMeta(meta);

    // Rebuild hero mesh cleanly for selected hero & skin, disposing previous GPU buffers
    this.scene.remove(this.heroMesh);
    disposeHeroGroup(this.heroMesh);
    this.heroMesh = buildHeroMesh(this.heroId, this.skinId);
    this.scene.add(this.heroMesh);

    this.px = 0;
    this.pz = 0;
    this.pvx = 0;
    this.pvz = 0;
    this.camX = 0;
    this.camZ = this.effectiveCamOffsetZ;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.invulnTimer = 0;
    this.shakeTrauma = 0;
    this.vanguardDrTimer = 0;
    this.nightstalkerCritTimer = 0;
    this.nextWispKillThreshold = CHARACTER_TRAIT_CONFIG.soulbinder.killsPerWisp;

    this.level = 1;
    this.xp = 0;
    this.xpToNext = computeXpToNext(1);
    this.resetAdaptiveBossHazards();
    this.queuedDraftLevels = [];
    this.kills = 0;
    this.bossKillCount = 0;
    this.miniBossKillCount = 0;
    this.soulShardsEarned = 0;
    this.goldOrbsCollected = 0;
    this.elapsedSeconds = 0;
    this.vacuumActiveTimer = 0;
    this.arenaVacuumSpawnTimer = XP_PROGRESSION_CONFIG.vacuumDrops.arenaSpawnIntervalSec;
    this.xpFloatAccum = 0;
    this.xpFloatBatchTimer = 0;
    this.spawnDirector.reset();
    this.bossScheduler.reset();
    this.activeBuffs = [];
    this.perks = [];
    this.relics = [];
    this.banishedKeys.clear();
    this.previousDraftKeys.clear();
    this.momentumSurgeTimer = 0;
    this.thornsPulseCooldown = 0;
    this.aegisWardCooldown = 0;
    this.aegisShieldTimer = 0;
    this.volatileIgnitionCooldown = 0;
    this.pandemicSpreadCooldown = 0;
    this.obsidianWardTimer = 0;
    this.vampiricFangCooldown = 0;
    this.nextBloodChaliceKills = LOOT_ECONOMY_CONFIG.relicBalance.bloodChaliceKills;
    this.gold = 0;
    this.goldEarned = 0;
    this.chestsOpened = 0;
    this.passiveGoldWindowTimer = 60;
    this.passiveGoldThisMinute = 0;
    this.lastSurvivalShardMinute = 0;
    this.shrineNextSpawnSec = LOOT_ECONOMY_CONFIG.shrine.firstSpawnAfterBossSec;
    this.shrineActive = false;
    this.shrineRemainingSec = 0;
    this.shrinePurchaseCount = 0;
    this.shrineOffers = [];
    this.pendingChestQueue = [];
    this.chestReveal = null;
    this.playerAuraMesh.visible = false;
    this.playerFrostGroup.visible = false;
    this.playerChillTimer = 0;
    this.frozenSlowTimer = 0;
    this.frozenImmunityTimer = 0;
    this.glacialHealCooldown = 0;
    this.brawlerSlashTimer = 0;
    this.spikerDoubleVolleyTimer = 0;
    this.pulserEchoPendingTimer = 0;
    this.shooterChainCooldown = 0;
    this.spikerToxicPopCooldown = 0;
    this.pulserShatterCooldown = 0;
    this.isCurrentDraftChest = false;
    this.pendingChestRolls = 0;
    this.bossPhaseFlashTick = 0;
    this.hitShieldCharges = 0;
    this.bossBerserkSparkTimer = 0;
    this.pierceTextCooldown = 0;
    this.pendingEchoSlams.length = 0;
    this.damageVignetteTick = 0;
    this.healVignetteTick = 0;
    this.onboardingMovedSec = 0;
    this.showOnboardingHint = true;
    this.runEnded = false;
    this.bannerText = 'SURVIVE THE HORDE!';
    this.bannerTimer = 2.8;

    const startWeaponId = HEROES[meta.selectedHero].startingWeapon;
    this.weapons = [
      {
        id: startWeaponId,
        level: 1,
        evolved: false,
        cooldownTimer: 0.15,
        totalDamage: 0,
        bonusDamageMult: 1,
        bonusAreaMult: 1,
        bonusCount: 0,
        bonusCooldownMult: 1,
      },
    ];
    this.passives = [];

    // Seed a small initial vanguard pack at safe minimum distance (19+)
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      this.enemyPool.spawn('imp', Math.cos(a) * 20, Math.sin(a) * 20, 1, 1, 1, false);
    }

    this.heroMesh.position.set(0, 0, 0);
    this.heroMesh.rotation.set(0, 0, 0);
    this.camZ = this.effectiveCamOffsetZ;
    this.camera.position.set(this.camX, this.effectiveCamOffsetY, this.camZ);
    this.camera.lookAt(0, 0.8, this.portraitLookZOffset);

    this.phase = 'controls';
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.dashQueued = false;
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHud();
  }

  beginCombat(): void {
    if (this.phase !== 'controls') return;
    this.phase = 'playing';
    this.keys.clear();
    this.dashQueued = false;
    this.lastFrameTime = performance.now();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHud();
  }

  returnToTitle(meta: MetaState): void {
    this.currentMeta = meta;
    this.heroId = meta.selectedHero;
    this.skinId = meta.selectedSkins?.[this.heroId] || 'default';
    this.applyBiomeWorld(meta.selectedBiome || 'sunken_ruins', true);
    this.enemyPool.clear();
    this.projPool.clear();
    this.lootPool.clear();
    this.particles.clear();
    this.floatingText.clear();
    this.worldCallouts.clear();
    this.clearWisps();
    this.scene.remove(this.heroMesh);
    disposeHeroGroup(this.heroMesh);
    this.heroMesh = buildHeroMesh(this.heroId, this.skinId);
    this.scene.add(this.heroMesh);
    this.px = 0;
    this.pz = 0;
    this.playerAuraMesh.visible = false;
    this.playerFrostGroup.visible = false;
    this.frozenSlowTimer = 0;
    this.frozenImmunityTimer = 0;
    this.bossBerserkSparkTimer = 0;
    this.pierceTextCooldown = 0;
    this.pendingEchoSlams.length = 0;
    this.arenaInteractives.resetBossSurge();
    this.resetAdaptiveBossHazards();
    this.cursorReticleGroup.visible = false;
    this.phase = 'title';
    this.emitHud();
  }

  private resetAdaptiveBossHazards(): void {
    this.frozenOutcomeWindow = [];
    this.hazardReliefActive = false;
  }

  private recordBossFrozenOutcome(wasPlayerHit: boolean): void {
    const cfg = ADAPTIVE_BOSS_HAZARDS;
    this.frozenOutcomeWindow.push(wasPlayerHit);
    if (this.frozenOutcomeWindow.length > cfg.windowSize) {
      this.frozenOutcomeWindow.shift();
    }
    const recentHits = this.frozenOutcomeWindow.filter(Boolean).length;
    if (!this.hazardReliefActive && recentHits >= cfg.easeOffHitThreshold) {
      this.hazardReliefActive = true;
    } else if (
      this.hazardReliefActive &&
      this.frozenOutcomeWindow.length === cfg.windowSize &&
      recentHits <= cfg.restoreHitThreshold
    ) {
      this.hazardReliefActive = false;
    }
  }

  setPaused(paused: boolean): void {
    if (paused && this.phase === 'playing') {
      this.phase = 'paused';
      this.cursorReticleGroup.visible = false;
      this.keys.clear();
      this.touchMoveX = 0;
      this.touchMoveZ = 0;
      this.emitHud();
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'playing';
      this.emitHud();
    }
  }

  private getPerkRank(id: PerkId): number {
    return this.perks.find((p) => p.id === id)?.rank ?? 0;
  }

  private hasRelic(id: RelicId): boolean {
    return this.relics.includes(id);
  }

  private grantRelic(id: RelicId): RelicDef | null {
    if (this.hasRelic(id)) return null;
    this.relics.push(id);
    const def = RELICS[id];
    const rb = LOOT_ECONOMY_CONFIG.relicBalance;
    if (id === 'soul_lantern') {
      this.stats.pickupRadius *= 1 + rb.soulLanternPickupMult;
    } else if (id === 'vampiric_fang') {
      this.stats.critChance += rb.vampiricFangCritBonus;
    } else if (id === 'blood_chalice') {
      this.nextBloodChaliceKills = this.kills + rb.bloodChaliceKills;
    }
    return def;
  }

  private grantSoulShards(baseAmount: number): number {
    if (baseAmount <= 0) return 0;
    const lanternMult = this.hasRelic('soul_lantern')
      ? 1 + LOOT_ECONOMY_CONFIG.relicBalance.soulLanternShardMult
      : 1;
    const greedMult = 1 + this.currentMeta.upgrades.greed * 0.05;
    const biomeMult = BIOMES[this.biomeId].shardBonusMult;
    const total = Math.max(1, Math.round(baseAmount * greedMult * lanternMult * biomeMult));
    this.soulShardsEarned += total;
    return total;
  }

  private grantGold(baseAmount: number): number {
    if (baseAmount <= 0) return 0;
    const compassMult = this.hasRelic('gilded_compass')
      ? 1 + LOOT_ECONOMY_CONFIG.relicBalance.gildedCompassGoldMult
      : 1;
    const rushMult = this.hasBuff('gold_rush') ? LOOT_ECONOMY_CONFIG.gold.goldRushValueMult : 1;
    const biomeMult = BIOMES[this.biomeId].goldBonusMult;
    const total = Math.max(1, Math.round(baseAmount * compassMult * rushMult * biomeMult));
    this.gold += total;
    this.goldEarned += total;
    return total;
  }

  selectUpgrade(uid: string): void {
    if (this.phase !== 'levelup') return;
    const choice = this.levelUpChoices.find((c) => c.uid === uid);
    if (!choice) return;

    this.hasCompletedFirstLevelUpInSession = true;
    this.applyUpgradeChoice(choice);
    this.consumeNextQueuedModal(choice.color);
  }

  rerollUpgrades(): void {
    if (this.phase !== 'levelup' || this.rerollsLeft <= 0) return;
    this.rerollsLeft--;
    this.previousDraftKeys.clear();
    for (const c of this.levelUpChoices) {
      if (c.banishKey) this.previousDraftKeys.add(c.banishKey);
    }
    this.openUpgradeDraft(this.levelUpTitle, this.isCurrentDraftChest, true);
  }

  banishUpgrade(uid: string): void {
    if (this.phase !== 'levelup' || this.banishesLeft <= 0) return;
    const choice = this.levelUpChoices.find((c) => c.uid === uid);
    if (!choice || !choice.banishKey || choice.banishKey.startsWith('fallback:')) return;

    // Protect against banishing the pool down below usable variety
    if (!choice.banishKey.startsWith('timed:')) {
      const remaining = countDistinctRemainingPoolOptions({
        weapons: this.weapons,
        passives: this.passives,
        perks: this.perks,
        playerLevel: this.level,
        luck: this.stats.luck,
        banishedKeys: this.banishedKeys,
      });
      if (remaining <= UPGRADE_DRAFT_CONFIG.minRemainingOptionsToBanish) {
        this.showBanner('TOO FEW OPTIONS LEFT TO BANISH!', 1.8);
        return;
      }
    }

    this.banishedKeys.add(choice.banishKey);
    this.banishesLeft--;
    this.previousDraftKeys.clear();
    for (const c of this.levelUpChoices) {
      if (c.banishKey) this.previousDraftKeys.add(c.banishKey);
    }
    this.openUpgradeDraft(this.levelUpTitle, this.isCurrentDraftChest, true);
  }

  skipUpgrade(): void {
    if (this.phase !== 'levelup') return;
    this.hasCompletedFirstLevelUpInSession = true;
    this.skipsUsed++;
    const sr = UPGRADE_DRAFT_CONFIG.skipReward;
    const xpGain = Math.round(this.xpToNext * sr.xpRefundRatio);
    this.xp = Math.min(this.xpToNext - 1, this.xp + xpGain);
    const healGain = sr.healFlat;
    const healed = this.applyMeaningfulHeal(healGain, false);
    this.floatingText.spawn(`+${healed > 0 ? healed : healGain} HP · +${xpGain} XP`, this.px, 2.2, this.pz, 'heal');
    soundSynth.playXp(6);

    this.consumeNextQueuedModal('#38bdf8');
  }

  /**
   * Applies a discrete burst heal (Medkit, Heal Tower, Skip bonus, etc.) and triggers
   * a soft green border pulse + optional floating +HP popup without firing on passive HP/s regen.
   */
  private applyMeaningfulHeal(amount: number, showFloat = true, floatLabel = ''): number {
    if (amount <= 0) return 0;
    const prev = this.stats.hp;
    this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + amount);
    const gained = Math.round(this.stats.hp - prev);
    if (gained > 0) {
      this.healVignetteTick++;
      if (showFloat) {
        this.floatingText.spawn(`+${gained} HP${floatLabel}`, this.px, 2.3, this.pz, 'heal');
      }
      if (this.phase === 'playing') {
        this.emitHud();
      }
    }
    return gained;
  }

  /**
   * Advances through queued multi-level drafts and chest rewards sequentially,
   * keeping the simulation deterministically paused until every queued modal finishes.
   */
  private consumeNextQueuedModal(ringColor = '#38bdf8'): void {
    if (this.queuedDraftLevels.length > 0) {
      const nextLv = this.queuedDraftLevels.shift()!;
      const queuedNote = this.queuedDraftLevels.length > 0 ? ` (+${this.queuedDraftLevels.length} QUEUED)` : '';
      this.openUpgradeDraft(`LEVEL ${nextLv} — CHOOSE UPGRADE${queuedNote}`, false);
      return;
    }

    if (this.pendingChestQueue.length > 0) {
      const nextTier = this.pendingChestQueue.shift()!;
      this.openChestReveal(nextTier);
      return;
    }

    if (this.pendingChestRolls > 0) {
      this.pendingChestRolls--;
      this.openUpgradeDraft('TREASURE RELIC!', true);
      return;
    }

    this.phase = 'playing';
    this.invulnTimer = Math.max(this.invulnTimer, 0.55);
    this.particles.emitRing(this.px, this.pz, 6.5, ringColor, 0.45);
    this.emitHud();
  }

  private openChestReveal(tier: ChestTier): void {
    const tCfg = LOOT_ECONOMY_CONFIG.chests.tiers[tier];
    const rawGold =
      tCfg.goldMin + Math.floor(Math.random() * (tCfg.goldMax - tCfg.goldMin + 1));
    const goldBonus = this.grantGold(rawGold);
    const shardBonus = this.grantSoulShards(tCfg.shards);
    this.chestsOpened++;

    let relicUnlocked: RelicDef | null = null;
    const unownedRelics = RELIC_LIST.filter((r) => !this.hasRelic(r.id));
    if (unownedRelics.length > 0 && Math.random() < tCfg.relicChance) {
      const pick = unownedRelics[Math.floor(Math.random() * unownedRelics.length)];
      relicUnlocked = this.grantRelic(pick.id);
    }

    const upgradeChoices = this.draftChestMultiUpgrades(tCfg.upgradeRollCount);
    this.chestReveal = {
      tier,
      goldBonus,
      shardBonus,
      relicUnlocked,
      upgradeChoices,
    };
    this.phase = 'chest';
    this.cursorReticleGroup.visible = false;
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    soundSynth.playLevelUp();
    this.emitHud();
  }

  selectChestUpgrade(uid: string): void {
    if (this.phase !== 'chest' || !this.chestReveal) return;
    const picked = this.chestReveal.upgradeChoices.find((c) => c.uid === uid);
    if (!picked) return;
    this.applyUpgradeChoice(picked);
    const col = picked.color;
    this.chestReveal = null;
    this.consumeNextQueuedModal(col);
  }

  confirmChestReveal(): void {
    if (this.phase !== 'chest' || !this.chestReveal) return;
    const autoPick = this.chestReveal.upgradeChoices[0];
    if (autoPick) {
      this.applyUpgradeChoice(autoPick);
    }
    const tierCol = LOOT_ECONOMY_CONFIG.chests.tiers[this.chestReveal.tier].color;
    this.chestReveal = null;
    this.consumeNextQueuedModal(tierCol);
  }

  private openShrineShop(): void {
    const bp = LOOT_ECONOMY_CONFIG.shrine.basePrices;
    const scale = 1 + this.shrinePurchaseCount * LOOT_ECONOMY_CONFIG.shrine.purchasePriceScaleStep;
    const offers: ShrineOffer[] = [];

    const unownedRelics = RELIC_LIST.filter((r) => !this.hasRelic(r.id));
    if (unownedRelics.length > 0) {
      const relic = unownedRelics[Math.floor(Math.random() * unownedRelics.length)];
      offers.push({
        uid: `shrine_relic_${relic.id}`,
        kind: 'relic',
        title: relic.name,
        description: relic.description,
        price: Math.round(bp.relic * scale),
        purchased: false,
        color: relic.color,
        relicId: relic.id,
      });
    }

    const rolledUpgrades = this.draftChestMultiUpgrades(2);
    if (rolledUpgrades[0]) {
      const up = rolledUpgrades[0];
      offers.push({
        uid: `shrine_up_${up.uid}`,
        kind: 'upgrade',
        title: `${up.title} (${up.rarity === 'Synergy' ? 'Evolution' : up.rarity})`,
        description: up.summary,
        price: Math.round((up.kind === 'synergy' ? bp.upgrade * 1.35 : bp.upgrade) * scale),
        purchased: false,
        color: up.color,
        upgradeChoice: up,
      });
    }

    offers.push({
      uid: 'shrine_tactical',
      kind: 'reroll_banish',
      title: 'Card Reroll Pack',
      description: 'Adds +1 New Cards and +1 Remove charge.',
      price: Math.round(bp.rerollBanishPack * scale),
      purchased: false,
      color: '#38bdf8',
    });

    offers.push({
      uid: 'shrine_heal',
      kind: 'full_heal',
      title: 'Full Heal + HP',
      description: 'Restores 100% HP and adds +15 Max HP.',
      price: Math.round(bp.fullHeal * scale),
      purchased: false,
      color: '#34d399',
    });

    this.shrineOffers = offers;
    this.phase = 'shrine';
    this.cursorReticleGroup.visible = false;
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    soundSynth.playLevelUp();
    this.emitHud();
  }

  buyShrineOffer(uid: string): boolean {
    if (this.phase !== 'shrine') return false;
    const offer = this.shrineOffers.find((o) => o.uid === uid);
    if (!offer || offer.purchased || this.gold < offer.price) return false;

    this.gold -= offer.price;
    offer.purchased = true;
    this.shrinePurchaseCount++;

    if (offer.kind === 'relic' && offer.relicId) {
      this.grantRelic(offer.relicId);
    } else if (offer.kind === 'upgrade' && offer.upgradeChoice) {
      this.applyUpgradeChoice(offer.upgradeChoice);
    } else if (offer.kind === 'reroll_banish') {
      this.rerollsLeft += 1;
      this.banishesLeft += 1;
    } else if (offer.kind === 'full_heal') {
      this.stats.maxHp += 15;
      this.applyMeaningfulHeal(this.stats.maxHp - this.stats.hp, true);
    }

    // Scale remaining unpurchased offers smoothly per purchase
    const nextMult = 1 + LOOT_ECONOMY_CONFIG.shrine.purchasePriceScaleStep;
    for (const o of this.shrineOffers) {
      if (!o.purchased) {
        o.price = Math.round(o.price * nextMult);
      }
    }

    soundSynth.playXp(12);
    this.emitHud();
    return true;
  }

  closeShrine(): void {
    if (this.phase !== 'shrine') return;
    this.shrineActive = false;
    this.shrineRemainingSec = 0;
    this.shrineOffers = [];
    this.lootPool.hideShrine();
    this.consumeNextQueuedModal('#fbbf24');
  }

  /**
   * Adds XP, applies Magnetite Core XP multiplier, queues any multi-level overflows cleanly,
   * and carries over exact excess XP without ever dropping remainder.
   */
  grantXp(rawAmount: number): number {
    if (rawAmount <= 0) return 0;
    const gained = rawAmount * this.stats.xpMultiplier;
    this.xp += gained;
    this.xpFloatAccum += gained;

    let levelsGained = 0;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.xpToNext = computeXpToNext(this.level);
      this.queuedDraftLevels.push(this.level);
      levelsGained++;
    }

    if (levelsGained > 0) {
      this.floatingText.spawn(levelsGained > 1 ? `LEVEL UP x${levelsGained}!` : 'LEVEL UP!', this.px, 2.9, this.pz, 'crit');
    }
    return gained;
  }

  private applyUpgradeChoice(choice: UpgradeChoice): void {
    const mult = choice.rarityMult;

    if (choice.kind === 'synergy' && choice.weaponId) {
      const w = this.weapons.find((x) => x.id === choice.weaponId);
      if (w) {
        w.evolved = true;
        w.level = Math.min(5, w.level + 1);
        this.showBanner(`MAX UPGRADE: ${WEAPONS[w.id].evolvedName.toUpperCase()}!`, 3.4);
      }
      return;
    }

    if (choice.kind === 'weapon_unlock' && choice.weaponId) {
      this.weapons.push({
        id: choice.weaponId,
        level: 1,
        evolved: false,
        cooldownTimer: 0.1,
        totalDamage: 0,
        bonusDamageMult: 1 + (mult - 1) * 0.25,
        bonusAreaMult: 1,
        bonusCount: 0,
        bonusCooldownMult: 1,
      });
      return;
    }

    if (choice.kind === 'weapon_upgrade' && choice.weaponId) {
      const w = this.weapons.find((x) => x.id === choice.weaponId);
      if (w) {
        w.level = Math.min(5, w.level + 1);
        w.bonusDamageMult += 0.1 * mult;
        w.bonusCooldownMult = Math.max(0.75, w.bonusCooldownMult * (1 - 0.04 * mult));
        if (choice.rarity === 'Epic' || choice.rarity === 'Legendary') {
          w.bonusCount += 1;
        }
      }
      return;
    }

    if (choice.kind === 'passive' && choice.passiveId) {
      let p = this.passives.find((x) => x.id === choice.passiveId);
      if (!p) {
        p = { id: choice.passiveId, level: 0 };
        this.passives.push(p);
      }
      p.level++;
      const b = PASSIVES[choice.passiveId].perLevelBonus;
      const scale = 0.85 + mult * 0.15;
      if (b.might) this.stats.might += b.might * scale;
      if (b.moveSpeed) this.stats.moveSpeed *= 1 + b.moveSpeed * scale;
      if (b.cooldownReduction) this.stats.cooldownReduction = Math.min(0.58, this.stats.cooldownReduction + b.cooldownReduction * scale);
      if (b.maxHp) {
        const gain = Math.round(b.maxHp * scale);
        this.stats.maxHp += gain;
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + gain);
      }
      if (b.hpRegen) this.stats.hpRegen += b.hpRegen * scale;
      if (b.critChance) this.stats.critChance += b.critChance * scale;
      if (b.critMultiplier) this.stats.critMultiplier += b.critMultiplier * scale;
      if (b.pickupRadius) this.stats.pickupRadius *= 1 + b.pickupRadius * scale;
      if (b.xpMultiplier) this.stats.xpMultiplier += b.xpMultiplier * scale;
      if (b.areaMultiplier) this.stats.areaMultiplier += b.areaMultiplier * scale;
      if (b.bonusProjectiles) {
        // +1 every 2 ranks
        if (p.level % 2 === 0 || p.level === 5) this.stats.bonusProjectiles += 1;
      }
      if (b.knockbackMultiplier) this.stats.knockbackMultiplier += b.knockbackMultiplier * scale;
      if (b.dotMultiplier) this.stats.dotMultiplier += b.dotMultiplier * scale;
      return;
    }

    if (choice.kind === 'perk' && choice.perkId) {
      const existing = this.perks.find((p) => p.id === choice.perkId);
      const maxRank = PERKS[choice.perkId].maxRank;
      if (existing) {
        existing.rank = Math.min(maxRank, existing.rank + 1);
      } else {
        this.perks.push({ id: choice.perkId, rank: 1 });
      }
      return;
    }

    if (choice.kind === 'timed_buff' && choice.timedBuffId) {
      const dur = choice.timedDuration || 8;
      this.activateTimedBuff(choice.timedBuffId, choice.title, choice.color, dur);
      return;
    }

    if (choice.kind === 'stat_surge') {
      const bonus = 0.12 * mult;
      switch (choice.statKey) {
        case 'might':
          this.stats.might += bonus;
          this.stats.knockbackMultiplier += bonus * 0.8;
          break;
        case 'haste':
          this.stats.cooldownReduction = Math.min(0.58, this.stats.cooldownReduction + bonus * 0.65);
          this.stats.moveSpeed *= 1 + bonus * 0.45;
          break;
        case 'crit':
          this.stats.critChance += bonus * 0.55;
          this.stats.critMultiplier += bonus * 1.4;
          break;
        case 'area':
          this.stats.areaMultiplier += bonus;
          this.stats.pickupRadius *= 1 + bonus * 1.2;
          break;
        case 'heal':
          this.stats.maxHp += Math.round(12 * mult);
          this.applyMeaningfulHeal(Math.round(this.stats.maxHp * 0.45), true);
          break;
        case 'shards':
          this.soulShardsEarned += Math.round(12 * mult);
          this.stats.critChance += 0.04 * mult;
          this.lootPool.magnetizeAllXp();
          break;
      }
    }
  }

  /**
   * Opens a guaranteed multi-upgrade Chest / Boss Relic draft (e.g., 3 high-tier rolls,
   * prioritizing ready Synergy Evolutions first).
   */
  draftChestMultiUpgrades(count = 3): UpgradeChoice[] {
    return rollChestMultiUpgrades(
      {
        heroId: this.heroId,
        weapons: this.weapons,
        passives: this.passives,
        perks: this.perks,
        playerLevel: this.level,
        luck: this.stats.luck,
        banishedKeys: this.banishedKeys,
        isChest: true,
        normalSlots: count,
        includeTimed: false,
      },
      count
    );
  }

  private openUpgradeDraft(title: string, isChest: boolean, isRefresh = false): void {
    this.levelUpTitle = title;
    this.isCurrentDraftChest = isChest;
    this.levelUpChoices = isChest
      ? this.draftChestMultiUpgrades(3)
      : rollUpgradeChoices({
          heroId: this.heroId,
          weapons: this.weapons,
          passives: this.passives,
          perks: this.perks,
          playerLevel: this.level,
          luck: this.stats.luck,
          banishedKeys: this.banishedKeys,
          previousBanishKeys: isRefresh ? this.previousDraftKeys : undefined,
          isChest: false,
        });
    this.phase = 'levelup';
    this.cursorReticleGroup.visible = false;
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    if (!isRefresh) soundSynth.playLevelUp();
    this.emitHud();
  }

  private activateTimedBuff(id: TimedBuffId, name: string, color: string, duration: number): void {
    // Permanent minor bonus so timed picks also slightly scale baseline stats
    if (id === 'xp_magnet') {
      this.stats.pickupRadius *= 1.08;
      this.lootPool.magnetizeAllXp(this.px, this.pz);
      this.vacuumActiveTimer = Math.max(this.vacuumActiveTimer, duration);
    } else if (id === 'double_attack') {
      this.stats.might += 0.06;
    } else if (id === 'regen_surge') {
      this.stats.maxHp += 10;
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 25);
    } else if (id === 'frenzy_haste') {
      this.stats.moveSpeed *= 1.05;
    } else if (id === 'crit_overload') {
      this.stats.critChance += 0.04;
    }

    const existing = this.activeBuffs.find((b) => b.id === id);
    if (existing) {
      existing.remaining = duration;
      existing.duration = duration;
    } else {
      this.activeBuffs.push({ id, name, color, remaining: duration, duration });
    }
    this.showBanner(`${name.toUpperCase()} ACTIVE (${duration}s)!`, 2.4);
  }

  private hasBuff(id: TimedBuffId): boolean {
    return this.activeBuffs.some((b) => b.id === id);
  }

  private showBanner(text: string, duration = 2.6): void {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = (now - this.lastFrameTime) / 1000;
    this.lastFrameTime = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // FPS tracking
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    if (this.phase === 'title') {
      // Gentle scenic orbit on title screen
      const t = now * 0.00025;
      this.camera.position.set(Math.sin(t) * 20, 14, Math.cos(t) * 20);
      this.camera.lookAt(0, 1.2, 0);
      this.heroMesh.rotation.y = t * 1.5;
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.phase === 'playing') {
      this.updateSimulation(dt);
    }

    // Update floating damage text projection even during brief hit/pause transitions
    if (this.phase === 'playing') {
      this.floatingText.update(
        dt,
        this.camera,
        this.mountEl.clientWidth,
        this.mountEl.clientHeight
      );
    }

    this.renderer.render(this.scene, this.camera);
  };

  private updateSimulation(dt: number): void {
    this.elapsedSeconds += dt;
    if (this.elapsedSeconds >= 600) {
      this.finishRun(true);
      return;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.vanguardDrTimer > 0) this.vanguardDrTimer = Math.max(0, this.vanguardDrTimer - dt);
    if (this.nightstalkerCritTimer > 0) this.nightstalkerCritTimer = Math.max(0, this.nightstalkerCritTimer - dt);
    if (this.xpPitchResetTimer > 0) {
      this.xpPitchResetTimer -= dt;
      if (this.xpPitchResetTimer <= 0) this.xpPitchStreak = 0;
    }

    // Tick active timed buffs
    for (let i = this.activeBuffs.length - 1; i >= 0; i--) {
      const buff = this.activeBuffs[i];
      buff.remaining -= dt;
      if (buff.id === 'xp_magnet') {
        this.lootPool.magnetizeAllXp();
      } else if (buff.id === 'regen_surge') {
        this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + 12 * dt);
      }
      if (buff.remaining <= 0) {
        this.activeBuffs.splice(i, 1);
      }
    }
    if (this.playerChillTimer > 0) {
      this.playerChillTimer = Math.max(0, this.playerChillTimer - dt);
    }
    if (this.frozenSlowTimer > 0) {
      this.frozenSlowTimer = Math.max(0, this.frozenSlowTimer - dt);
      if (this.frozenSlowTimer <= 0) {
        this.frozenImmunityTimer = ARENA_INTERACTIVE_CONFIG.frozenCircles.immunityGraceSec;
        this.playerFrostGroup.visible = false;
        this.emitHud();
      }
    } else if (this.frozenImmunityTimer > 0) {
      this.frozenImmunityTimer = Math.max(0, this.frozenImmunityTimer - dt);
    }
    if (this.pierceTextCooldown > 0) {
      this.pierceTextCooldown = Math.max(0, this.pierceTextCooldown - dt);
    }
    if (this.momentumSurgeTimer > 0) this.momentumSurgeTimer = Math.max(0, this.momentumSurgeTimer - dt);
    if (this.thornsPulseCooldown > 0) this.thornsPulseCooldown = Math.max(0, this.thornsPulseCooldown - dt);
    if (this.aegisWardCooldown > 0) this.aegisWardCooldown = Math.max(0, this.aegisWardCooldown - dt);
    if (this.aegisShieldTimer > 0) this.aegisShieldTimer = Math.max(0, this.aegisShieldTimer - dt);
    if (this.volatileIgnitionCooldown > 0) {
      this.volatileIgnitionCooldown = Math.max(0, this.volatileIgnitionCooldown - dt);
    }
    if (this.pandemicSpreadCooldown > 0) {
      this.pandemicSpreadCooldown = Math.max(0, this.pandemicSpreadCooldown - dt);
    }
    if (this.vacuumActiveTimer > 0) {
      this.vacuumActiveTimer = Math.max(0, this.vacuumActiveTimer - dt);
    }
    if (this.obsidianWardTimer > 0) {
      this.obsidianWardTimer = Math.max(0, this.obsidianWardTimer - dt);
    }
    if (this.vampiricFangCooldown > 0) {
      this.vampiricFangCooldown = Math.max(0, this.vampiricFangCooldown - dt);
    }

    // Anti-farming window reset (1 min) & survival milestone Soul Shards
    this.passiveGoldWindowTimer -= dt;
    if (this.passiveGoldWindowTimer <= 0) {
      this.passiveGoldWindowTimer = 60;
      this.passiveGoldThisMinute = 0;
    }
    const curMinute = Math.floor(this.elapsedSeconds / LOOT_ECONOMY_CONFIG.soulShards.survivalMilestoneSec);
    if (curMinute > this.lastSurvivalShardMinute) {
      this.lastSurvivalShardMinute = curMinute;
      const baseShards =
        LOOT_ECONOMY_CONFIG.soulShards.survivalMilestoneAmount +
        (curMinute - 1) * LOOT_ECONOMY_CONFIG.soulShards.milestonePerMinuteBonus;
      const gained = this.grantSoulShards(baseShards);
      this.floatingText.spawn(`+${gained} Gems (Bonus)`, this.px, 2.75, this.pz, 'crit');
    }

    // Batched floating +XP numbers so magnet waves remain crisp and clutter-free
    this.xpFloatBatchTimer -= dt;
    if (this.xpFloatAccum >= 1 && this.xpFloatBatchTimer <= 0) {
      this.floatingText.spawn(`+${Math.round(this.xpFloatAccum)} XP`, this.px, 2.45, this.pz, 'xp');
      this.xpFloatAccum = 0;
      this.xpFloatBatchTimer = XP_PROGRESSION_CONFIG.hudFeedback.xpFloatBatchWindowSec;
    }

    // Periodic Arena XP Vacuum Power-Up spawn
    this.arenaVacuumSpawnTimer -= dt;
    if (this.arenaVacuumSpawnTimer <= 0) {
      const vd = XP_PROGRESSION_CONFIG.vacuumDrops;
      this.arenaVacuumSpawnTimer = vd.arenaSpawnIntervalSec;
      const a = Math.random() * Math.PI * 2;
      const dist = vd.arenaMinDistFromPlayer + Math.random() * (vd.arenaMaxDistFromPlayer - vd.arenaMinDistFromPlayer);
      this.lootPool.spawn('magnet', this.px + Math.cos(a) * dist, this.pz + Math.sin(a) * dist, 1, 0);
    }

    // Wandering Shrine / Field Merchant lifecycle & proximity check
    if (!this.shrineActive && this.elapsedSeconds >= this.shrineNextSpawnSec && !this.enemyPool.getActiveBoss()) {
      const sc = LOOT_ECONOMY_CONFIG.shrine;
      const a = Math.random() * Math.PI * 2;
      const dist = sc.minSpawnDist + Math.random() * (sc.maxSpawnDist - sc.minSpawnDist);
      const [sx, sz] = this.lootPool.setActiveShrinePosition(this.px + Math.cos(a) * dist, this.pz + Math.sin(a) * dist);
      this.shrineX = sx;
      this.shrineZ = sz;
      this.shrineActive = true;
      this.shrineRemainingSec = sc.activeLifetimeSec;
      this.shrineNextSpawnSec = this.elapsedSeconds + sc.respawnIntervalSec;
      this.showBanner('ITEM SHOP OPEN — SPEND COINS BEFORE IT CLOSES!', 3.2);
    } else if (this.shrineActive) {
      this.shrineRemainingSec -= dt;
      if (this.shrineRemainingSec <= 0) {
        this.shrineActive = false;
        this.shrineRemainingSec = 0;
        this.lootPool.hideShrine();
      } else if (Math.hypot(this.px - this.shrineX, this.pz - this.shrineZ) <= LOOT_ECONOMY_CONFIG.shrine.triggerRadius) {
        this.openShrineShop();
        return;
      }
    }

    // Sync subtle Player Three.js Power-Up / Obsidian Ward Aura
    const hasOverdrive = this.hasBuff('overdrive');
    const hasAegis = this.hasBuff('aegis') || this.hitShieldCharges > 0;
    const hasRush = this.hasBuff('gold_rush');
    const wardReady = this.hasRelic('obsidian_ward') && this.obsidianWardTimer <= 0;
    if (hasAegis || hasOverdrive || hasRush || wardReady) {
      this.playerAuraMesh.visible = true;
      this.playerAuraMesh.position.set(this.px, 0.58, this.pz);
      this.playerAuraMesh.rotation.z = this.elapsedSeconds * 1.8;
      const pulse = 1 + Math.sin(this.elapsedSeconds * 6.5) * 0.08;
      this.playerAuraMesh.scale.set(pulse, pulse, pulse);
      this.playerAuraMat.color.set(
        hasAegis ? '#22d3ee' : hasOverdrive ? '#f97316' : hasRush ? '#fbbf24' : '#a855f7'
      );
    } else {
      this.playerAuraMesh.visible = false;
    }

    if (this.frozenSlowTimer > 0) {
      this.playerFrostGroup.visible = true;
      this.playerFrostGroup.position.set(this.px, 0, this.pz);
      this.playerFrostGroup.rotation.y += dt * 1.9;
    } else {
      this.playerFrostGroup.visible = false;
    }

    // Passive HP Regen
    if (this.stats.hp < this.stats.maxHp && this.stats.hpRegen > 0) {
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + this.stats.hpRegen * dt);
    }

    // 1. Player Movement & Dash
    this.updatePlayer(dt);

    // 2. Rebuild Spatial Hash Grid for enemies
    const activeEnemies = this.enemyPool.rebuildSpatialGrid();

    // 3. Intelligent Budget-Based Wave Director
    this.updateWaveSpawner(dt);

    // 4. Auto-Targeting & Auto-Attacking Weapons + Autonomous Spirit Wisps
    this.updateWeapons(dt);
    this.updateWisps(dt);

    // 5. Projectiles, Hazards, and Hit Detection
    this.updateProjectilesAndHazards(dt);

    // 6. Enemy AI, Powers, Contact & Boss Combat
    this.enemyPool.update(
      dt,
      this.px,
      this.pz,
      this.obstacles,
      {
        onBossSlam: (bx, bz, radius, dmg, color = '#f43f5e', doublePulse = false) => {
          this.particles.emitRing(bx, bz, radius, color, 0.42);
          this.particles.emitBurst(bx, 0.8, bz, color, 18, 9.5, 1.4, 0.5);
          this.addShake(0.45);
          soundSynth.playExplosion();
          if (Math.hypot(this.px - bx, this.pz - bz) <= radius) {
            this.damagePlayer(dmg, false, bx, bz, true);
          }
          if (doublePulse) {
            this.pendingEchoSlams.push({
              delay: 0.22,
              bx,
              bz,
              radius: radius * 1.24,
              dmg: Math.round(dmg * 0.72),
              color: '#ff2a3c',
            });
          }
        },
      onBossSummon: (bx, bz, bossPhase) => {
        this.particles.emitRing(bx, bz, 4.8, '#ff2a3c', 0.4);
        const scaled = computeEnemyScaling(this.level, this.elapsedSeconds, 'normal');
        const desiredCount = bossPhase === 3 ? 5 : bossPhase === 2 ? 4 : 3;
        const cap = this.spawnDirector.getConfig().hardMaxPopulation;
        let currentPop = this.enemyPool.getActiveCounts().totalActive;
        for (let s = 0; s < desiredCount && currentPop < cap; s++) {
          const a = (s / desiredCount) * Math.PI * 2 + Math.random() * 0.4;
          const arch = bossPhase >= 2 && s % 2 === 1 ? 'stalker' : 'imp';
          const minion = this.enemyPool.spawn(
            arch,
            bx + Math.cos(a) * 2.8,
            bz + Math.sin(a) * 2.8,
            scaled.hpMult,
            scaled.speedMult,
            scaled.dmgMult
          );
          if (minion) {
            minion.isBossMinion = true;
            currentPop++;
            this.particles.emitBurst(minion.x, 0.8, minion.z, '#f97316', 6, 4, 0.9, 0.3);
          }
        }
      },
      onBossPhaseChange: (boss, newPhase) => {
        this.bossPhaseFlashTick++;
        const isBerserk = newPhase === 3;
        if (isBerserk) {
          // Dramatic double shockwave + stronger shake + urgent roar for <= 10% Berserk
          this.particles.emitRing(boss.x, boss.z, 9.5, '#ff1744', 0.65);
          this.particles.emitRing(boss.x, boss.z, 5.5, '#fde047', 0.48);
          this.particles.emitBurst(boss.x, 1.5, boss.z, '#ff2a3c', 32, 12.0, 1.55, 0.6);
          this.addShake(0.68);
          soundSynth.playBossEnrage(true);
          this.showBanner(boss.isMiniBoss ? 'MINI-BOSS ROGUE!' : 'BOSS ROGUE!', 1.6);
        } else {
          // Phase 2 <= 50% ENRAGED transition
          this.particles.emitRing(boss.x, boss.z, 8.2, '#ff2a3c', 0.58);
          this.particles.emitBurst(boss.x, 1.4, boss.z, '#f97316', 22, 10.0, 1.35, 0.5);
          this.addShake(0.42);
          soundSynth.playBossEnrage(false);
          const label = boss.isMiniBoss
            ? boss.miniBossName || 'Tower Champion'
            : BOSS_ROSTER[boss.bossId || 'dread_warden'].name;
          this.showBanner(`ENRAGED! ${label.toUpperCase()}`, 1.8);
        }

        // Main Boss sheds Crimson XP + Gold on phase break so the fight fuels 2-3 level-ups
        if (!boss.isMiniBoss) {
          const phaseXpTotal = Math.round(computeXpToNext(this.level) * (isBerserk ? 0.95 : 0.78));
          const orbXp = Math.max(30, Math.round(phaseXpTotal / 3));
          for (let o = 0; o < 3; o++) {
            this.lootPool.spawn('xp_crimson', boss.x, boss.z, orbXp, 2.4);
          }
          this.lootPool.spawn('gold', boss.x, boss.z, 8, 1.8);
        }
      },
      onBossRogueEnd: () => {
        this.emitHud();
      },
      onEnemyDash: (ex, ez, color) => {
        this.particles.emitBurst(ex, 0.8, ez, color, 6, 4.5, 0.9, 0.25);
      },
      onEnemyAoEAttack: (ax, az, radius, dmg, color, fromBoss = false) => {
        this.particles.emitRing(ax, az, radius, color, 0.42);
        this.particles.emitBurst(ax, 0.8, az, color, 14, 8, 1.2, 0.45);
        this.addShake(0.28);
        soundSynth.playExplosion();
        if (Math.hypot(this.px - ax, this.pz - az) <= radius) {
          this.damagePlayer(dmg, false, ax, az, !!fromBoss);
        }
      },
      onHazardDamagePlayer: (dmg, kind, fromBoss = false) => {
        this.damagePlayer(dmg, true, undefined, undefined, !!fromBoss);
        if (kind === 'frost') {
          this.playerChillTimer = Math.max(this.playerChillTimer, 1.25);
        }
        const hColor = kind === 'blight' ? '#84cc16' : kind === 'frost' ? '#fb7185' : '#f97316';
        this.particles.emitBurst(this.px, 0.7, this.pz, hColor, 4, 3.5, 0.7, 0.25);
      },
      },
      this.pvx,
      this.pvz
    );

    // Tick staggered Phase 2+ double-pulse echo slams
    for (let i = this.pendingEchoSlams.length - 1; i >= 0; i--) {
      const es = this.pendingEchoSlams[i];
      es.delay -= dt;
      if (es.delay <= 0) {
        this.pendingEchoSlams.splice(i, 1);
        this.particles.emitRing(es.bx, es.bz, es.radius, es.color, 0.36);
        this.particles.emitBurst(es.bx, 0.7, es.bz, es.color, 12, 8, 1.2, 0.38);
        soundSynth.playExplosion();
        if (Math.hypot(this.px - es.bx, this.pz - es.bz) <= es.radius) {
          this.damagePlayer(es.dmg, false, es.bx, es.bz, true);
        }
      }
    }

    this.updateEnemyDotsAndCollisions(dt);

    // 7. Interactive Arena Props, Hazards & Loot Magnet
    this.arenaWorld.update(dt, this.elapsedSeconds, this.px, this.pz);
    const activeMainBoss = this.enemyPool.getActiveBoss();
    const activeMiniBoss = this.enemyPool.getActiveMiniBoss();
    const anyBossOrMiniActive = !!activeMainBoss || !!activeMiniBoss;

    // Continuous blazing overdrive sparks when Boss or Mini-Boss is Berserk (<= 10% HP)
    const berserkUnit =
      activeMainBoss && activeMainBoss.bossPhase === 3
        ? activeMainBoss
        : activeMiniBoss && activeMiniBoss.bossPhase === 3
          ? activeMiniBoss
          : null;
    if (berserkUnit) {
      this.bossBerserkSparkTimer -= dt;
      if (this.bossBerserkSparkTimer <= 0) {
        this.bossBerserkSparkTimer = 0.14;
        this.particles.emitBurst(berserkUnit.x, 1.2, berserkUnit.z, '#ff2a3c', 4, 5.5, 0.95, 0.34);
        this.particles.emitBurst(berserkUnit.x, 1.3, berserkUnit.z, '#fde047', 2, 4.5, 0.75, 0.28);
      }
    } else {
      this.bossBerserkSparkTimer = 0;
    }

    const bossRageState: { phase: 1 | 2 | 3; isMainBoss: boolean; hazardReliefActive: boolean } | null =
      activeMainBoss && (!activeMiniBoss || activeMainBoss.bossPhase >= activeMiniBoss.bossPhase)
        ? { phase: activeMainBoss.bossPhase, isMainBoss: true, hazardReliefActive: this.hazardReliefActive }
        : activeMiniBoss
          ? { phase: activeMiniBoss.bossPhase, isMainBoss: false, hazardReliefActive: this.hazardReliefActive }
          : null;

    this.arenaInteractives.update(
      dt,
      this.elapsedSeconds,
      this.px,
      this.pz,
      this.dashTimer > 0,
      anyBossOrMiniActive,
      this.interactivesCallbacks,
      this.pvx,
      this.pvz,
      this.frozenSlowTimer <= 0 && this.frozenImmunityTimer <= 0,
      bossRageState
    );

    this.lootPool.update(
      dt,
      this.elapsedSeconds,
      this.px,
      this.pz,
      this.stats.pickupRadius,
      (type, val, lx, lz, chestTier) => {
        this.handleLootPickup(type, val, lx, lz, chestTier);
      },
      this.stats.hp < this.stats.maxHp
    );

    this.updateWorldCallouts();

    if (
      this.phase === 'playing' &&
      (this.queuedDraftLevels.length > 0 || this.pendingChestQueue.length > 0 || this.pendingChestRolls > 0)
    ) {
      if (this.xpFloatAccum >= 1) {
        this.floatingText.spawn(`+${Math.round(this.xpFloatAccum)} XP`, this.px, 2.45, this.pz, 'xp');
        this.xpFloatAccum = 0;
      }
      this.consumeNextQueuedModal('#38bdf8');
      return;
    }

    // 8. Particles & Smooth Third-Person Camera
    this.particles.update(dt);
    this.updateCamera(dt);

    // 9. Throttled HUD Sync
    this.hudSyncTimer += dt;
    if (this.hudSyncTimer >= 0.065) {
      this.hudSyncTimer = 0;
      this.emitHud(activeEnemies);
    }
  }

  private spawnSpiritWisp(count: number): void {
    const sb = CHARACTER_TRAIT_CONFIG.soulbinder;
    let activeCount = 0;
    for (let i = 0; i < this.wisps.length; i++) {
      if (this.wisps[i].active) activeCount++;
    }
    let spawned = 0;
    for (let i = 0; i < this.wisps.length && spawned < count && activeCount < sb.maxActiveWisps; i++) {
      const w = this.wisps[i];
      if (w.active) continue;
      const a = Math.random() * Math.PI * 2;
      w.active = true;
      w.x = this.px + Math.cos(a) * 1.1;
      w.z = this.pz + Math.sin(a) * 1.1;
      w.vx = Math.cos(a) * sb.wispSpeed * 0.6;
      w.vz = Math.sin(a) * sb.wispSpeed * 0.6;
      w.age = 0;
      w.target = this.findNearestEnemy(this.px, this.pz, 18);
      spawned++;
      activeCount++;
    }
  }

  private updateWisps(dt: number): void {
    const sb = CHARACTER_TRAIT_CONFIG.soulbinder;
    const d = this.wispDummy;
    const fallbackWep = this.weapons[0]?.id || 'frost_nova';

    for (let i = 0; i < this.wisps.length; i++) {
      const w = this.wisps[i];
      if (!w.active) {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.wispMesh.setMatrixAt(i, d.matrix);
        continue;
      }

      w.age += dt;
      if (w.age >= sb.wispDurationSec) {
        w.active = false;
        continue;
      }

      if (!w.target || !w.target.active) {
        w.target = this.findNearestEnemy(w.x, w.z, 22);
      }

      if (w.target && w.target.active) {
        const dx = w.target.x - w.x;
        const dz = w.target.z - w.z;
        const dist = Math.hypot(dx, dz) || 0.001;
        const wantVx = (dx / dist) * sb.wispSpeed;
        const wantVz = (dz / dist) * sb.wispSpeed;
        const steer = Math.min(1, 9.5 * dt);
        w.vx += (wantVx - w.vx) * steer;
        w.vz += (wantVz - w.vz) * steer;

        w.x += w.vx * dt;
        w.z += w.vz * dt;

        if (dist <= w.target.radius + 0.72) {
          this.applyDamageToEnemy(
            w.target,
            sb.wispDamageBase * this.stats.might,
            this.stats.critChance,
            this.stats.critMultiplier,
            4,
            w.x,
            w.z,
            fallbackWep
          );
          this.particles.emitBurst(w.x, 1.0, w.z, '#5eead4', 7, 5, 0.85, 0.25);
          w.active = false;
          continue;
        }
      } else {
        // Orbit calmly around player when no target in range
        const orbitA = this.elapsedSeconds * 3.2 + i * 1.1;
        const tx = this.px + Math.cos(orbitA) * 2.2;
        const tz = this.pz + Math.sin(orbitA) * 2.2;
        w.x += (tx - w.x) * Math.min(1, 6 * dt);
        w.z += (tz - w.z) * Math.min(1, 6 * dt);
      }

      d.position.set(w.x, 1.15 + Math.sin(this.elapsedSeconds * 8 + i) * 0.18, w.z);
      d.rotation.set(0, this.elapsedSeconds * 6 + i, 0);
      d.scale.set(1, 1.4, 1);
      d.updateMatrix();
      this.wispMesh.setMatrixAt(i, d.matrix);
    }
    this.wispMesh.instanceMatrix.needsUpdate = true;
  }

  private resolvePlayerObstacleCollision(pRadius = 0.62): void {
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      const dx = this.px - obs.x;
      const dz = this.pz - obs.z;
      const minR = obs.radius + pRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minR * minR && dSq > 0.0001) {
        const d = Math.sqrt(dSq);
        this.px = obs.x + (dx / d) * minR;
        this.pz = obs.z + (dz / d) * minR;
      }
    }
    const limit = ARENA_HALF_SIZE - pRadius;
    this.px = Math.max(-limit, Math.min(limit, this.px));
    this.pz = Math.max(-limit, Math.min(limit, this.pz));
  }

  private updatePlayer(dt: number): void {
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    const wasDashOnCd = this.dashCooldown > 0;
    if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    const heroDef = HEROES[this.heroId];
    const skinPal = getHeroSkinPalette(this.heroId, this.skinId);

    // Subtle near-player 3D Dash Ready flash when cooldown finishes
    if (wasDashOnCd && this.dashCooldown <= 0) {
      this.particles.emitRing(this.px, this.pz, 1.45, skinPal.glow, 0.24);
    }

    // Move via touch virtual joystick in touch mode, or project mouse pointer onto ground plane
    let moveX = 0;
    let moveZ = 0;
    let len = 0;

    if (this.inputMode === 'touch') {
      this.cursorReticleGroup.visible = false;
      const tLen = Math.hypot(this.touchMoveX, this.touchMoveZ);
      if (tLen > 0.01) {
        moveX = this.touchMoveX / tLen;
        moveZ = this.touchMoveZ / tLen;
        len = 1;
      }
    } else if (this.pointerActive) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this.rayHit)) {
        const limitTarget = ARENA_HALF_SIZE - 0.5;
        this.mouseTargetX = Math.max(-limitTarget, Math.min(limitTarget, this.rayHit.x));
        this.mouseTargetZ = Math.max(-limitTarget, Math.min(limitTarget, this.rayHit.z));

        this.cursorReticleGroup.visible = true;
        this.cursorReticleGroup.position.set(this.mouseTargetX, 0.08, this.mouseTargetZ);
        const pulse = 0.92 + Math.sin(this.elapsedSeconds * 7) * 0.1;
        this.cursorRingMesh.scale.set(pulse, pulse, 1);

        const dx = this.mouseTargetX - this.px;
        const dz = this.mouseTargetZ - this.pz;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.55) {
          moveX = dx / dist;
          moveZ = dz / dist;
          len = 1;
        }
      }
    } else {
      this.cursorReticleGroup.visible = false;
    }

    if (this.dashQueued) {
      this.dashQueued = false;
      if (this.dashCooldown <= 0 && this.dashTimer <= 0) {
        this.dashTimer = heroDef.dashConfig.durationSec;
        const dashCdMult = this.hasRelic('echo_hourglass')
          ? LOOT_ECONOMY_CONFIG.relicBalance.echoHourglassCdMult
          : 1.0;
        this.dashMaxCooldown = heroDef.dashConfig.cooldownSec * dashCdMult;
        this.dashCooldown = this.dashMaxCooldown;
        this.invulnTimer = Math.max(this.invulnTimer, heroDef.dashConfig.invulnDurationSec);
        if (len > 0) {
          this.dashDirX = moveX;
          this.dashDirZ = moveZ;
        } else {
          this.dashDirX = Math.sin(this.playerYaw);
          this.dashDirZ = Math.cos(this.playerYaw);
        }
        soundSynth.playDash();
        this.particles.emitBurst(this.px, 0.8, this.pz, skinPal.trailColor, 14, 7.5, 1.15, 0.36);

        // Specialized per-character Dash traits + Class Dash Mutations
        const wFallback = this.weapons[0]?.id || heroDef.startingWeapon;
        if (this.heroId === 'vanguard') {
          const vc = CHARACTER_TRAIT_CONFIG.vanguard;
          const slamRank = this.getPerkRank('brawler_ground_slam');
          const bs = UPGRADE_DRAFT_CONFIG.perkBalance.brawlerSlam;
          this.vanguardDrTimer = Math.max(this.vanguardDrTimer, vc.postDashDrSec);
          const shockRadius = slamRank > 0 ? bs.baseRadius + (slamRank - 1) * bs.radiusStep : vc.dashShockwaveRadius;
          const shockDmg = slamRank > 0 ? (bs.baseDamage + (slamRank - 1) * bs.damageStep) * this.stats.might : vc.dashShockwaveDamage * this.stats.might;
          const shockKb = slamRank > 0 ? bs.knockback : vc.dashShockwaveKnockback;
          this.particles.emitRing(this.px, this.pz, shockRadius, slamRank > 0 ? '#fbbf24' : skinPal.glow, 0.36);
          if (slamRank > 0) this.addShake(0.22);
          const hits = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, shockRadius, this.queryBufA);
          for (let h = 0; h < hits.length; h++) {
            const target = hits[h];
            if (target.active) {
              this.applyDamageToEnemy(
                target,
                shockDmg,
                this.stats.critChance,
                this.stats.critMultiplier,
                shockKb,
                this.px,
                this.pz,
                wFallback
              );
            }
          }
        } else if (this.heroId === 'arcanist') {
          const ac = CHARACTER_TRAIT_CONFIG.arcanist;
          const nearby = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, ac.dashSparkRadius, this.queryBufA);
          let arcs = 0;
          for (let h = 0; h < nearby.length && arcs < ac.dashSparkMaxTargets; h++) {
            const target = nearby[h];
            if (!target.active) continue;
            arcs++;
            this.particles.emitLightning(this.px, 1.1, this.pz, target.x, 1.0, target.z, skinPal.glow);
            this.applyDamageToEnemy(
              target,
              ac.dashSparkDamage * this.stats.might,
              this.stats.critChance,
              this.stats.critMultiplier,
              5,
              this.px,
              this.pz,
              wFallback,
              'shock',
              9 * this.stats.dotMultiplier,
              2.2
            );
          }
          if (arcs > 0) soundSynth.playLightning();

          const rapidRank = this.getPerkRank('shooter_rapid_burst');
          const primaryW = this.weapons.find((x) => x.id === 'arcane_bolts') || this.weapons[0];
          if (rapidRank > 0 && primaryW) {
            const rEff = computeWeaponEffectiveStats(primaryW, this.stats);
            this.spawnShooterBurst(primaryW, rEff, 2 + rapidRank);
          }
        } else if (this.heroId === 'nightstalker') {
          const nc = CHARACTER_TRAIT_CONFIG.nightstalker;
          this.nightstalkerCritTimer = Math.max(this.nightstalkerCritTimer, nc.postDashCritDurationSec);
          this.particles.emitRing(this.px, this.pz, 2.5, skinPal.glow, 0.25);

          const novaRank = this.getPerkRank('spiker_spike_nova');
          const primaryW = this.weapons.find((x) => x.id === 'venom_needles') || this.weapons[0];
          if (novaRank > 0 && primaryW) {
            const sn = UPGRADE_DRAFT_CONFIG.perkBalance.spikerNova;
            const nEff = computeWeaponEffectiveStats(primaryW, this.stats);
            const ringCount = sn.baseSpikes + (novaRank - 1) * sn.spikesStep;
            const ricoRank = this.getPerkRank('spiker_ricochet');
            const speed = 20 * nc.velocityMult;
            soundSynth.playShoot();
            for (let k = 0; k < ringCount; k++) {
              const a = (k / ringCount) * Math.PI * 2;
              this.projPool.spawnProjectile({
                kind: 'needle',
                weaponId: primaryW.id,
                x: this.px,
                y: 1.0,
                z: this.pz,
                vx: Math.sin(a) * speed,
                vy: 0,
                vz: Math.cos(a) * speed,
                damage: nEff.damage * 0.85,
                critChance: nEff.critChance,
                critMult: nEff.critMult,
                knockback: nEff.knockback,
                pierce: nEff.pierce + nc.bonusPierce,
                homingStrength: primaryW.evolved ? 6.0 : 0,
                target: null,
                areaRadius: 0.72 * Math.min(1.5, nEff.area),
                dotType: 'poison',
                dotDps: nEff.dotDps,
                dotDuration: nEff.dotDuration,
                evolved: primaryW.evolved,
                life: 1.25,
                ricochetBouncesLeft: ricoRank,
              });
            }
          }
        } else if (this.heroId === 'soulbinder') {
          const sb = CHARACTER_TRAIT_CONFIG.soulbinder;
          this.spawnSpiritWisp(1);
          this.particles.emitRing(this.px, this.pz, sb.dashChillRadius, skinPal.glow, 0.34);
          const hits = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, sb.dashChillRadius, this.queryBufA);
          for (let h = 0; h < hits.length; h++) {
            const target = hits[h];
            if (target.active) {
              this.applyDamageToEnemy(
                target,
                sb.dashChillDamage * this.stats.might,
                this.stats.critChance,
                this.stats.critMultiplier,
                6,
                this.px,
                this.pz,
                wFallback,
                'chill',
                0,
                sb.dashChillDurationSec
              );
            }
          }

          const rushRank = this.getPerkRank('pulser_pulse_rush');
          const primaryW = this.weapons.find((x) => x.id === 'frost_nova') || this.weapons[0];
          if (rushRank > 0 && primaryW) {
            const pr = UPGRADE_DRAFT_CONFIG.perkBalance.pulserPulseRush;
            const cutRatio = Math.min(0.85, pr.cdResetBase + (rushRank - 1) * pr.cdResetStep);
            primaryW.cooldownTimer = Math.max(0.05, primaryW.cooldownTimer * (1 - cutRatio));
            const pEff = computeWeaponEffectiveStats(primaryW, this.stats);
            this.emitPulserRing(primaryW, pEff, (pr.miniRadiusBase + (rushRank - 1) * pr.miniRadiusStep) / WEAPONS.frost_nova.baseRange, 0.72, false);
          }
        }

        // Relic: Static Capacitor chain lightning arc on dash
        if (this.hasRelic('static_capacitor') && this.weapons.length > 0) {
          const sc = LOOT_ECONOMY_CONFIG.relicBalance;
          const nearby = this.enemyPool.grid.queryRadiusInto(
            this.px,
            this.pz,
            sc.staticCapacitorRange,
            this.queryBufA
          );
          let arcs = 0;
          for (let h = 0; h < nearby.length && arcs < sc.staticCapacitorMaxTargets; h++) {
            const target = nearby[h];
            if (!target.active) continue;
            arcs++;
            this.particles.emitLightning(this.px, 1.1, this.pz, target.x, 1.0, target.z, '#60a5fa');
            this.applyDamageToEnemy(
              target,
              sc.staticCapacitorBaseDmg * this.stats.might,
              this.stats.critChance,
              this.stats.critMultiplier,
              4,
              this.px,
              this.pz,
              this.weapons[0].id,
              'shock',
              10 * this.stats.dotMultiplier,
              2.5
            );
          }
          if (arcs > 0) soundSynth.playLightning();
        }

        // Mobility Perk: Momentum Surge
        const momRank = this.getPerkRank('momentum_surge');
        if (momRank > 0) {
          this.momentumSurgeTimer = UPGRADE_DRAFT_CONFIG.perkBalance.momentumSurge.durationSec;
        }

        // Mobility Perk: Phantom Dash Cryo Nova
        const phRank = this.getPerkRank('phantom_dash');
        if (phRank > 0 && this.weapons.length > 0) {
          const pd = UPGRADE_DRAFT_CONFIG.perkBalance.phantomDash;
          const novaDmg = pd.baseDamage * (1 + (phRank - 1) * 0.45) * this.stats.might;
          this.particles.emitRing(this.px, this.pz, pd.novaRadius, '#22d3ee', 0.35);
          const hits = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, pd.novaRadius, this.queryBufA);
          for (let h = 0; h < hits.length; h++) {
            const target = hits[h];
            if (target.active) {
              this.applyDamageToEnemy(
                target,
                novaDmg,
                this.stats.critChance,
                this.stats.critMultiplier,
                10,
                this.px,
                this.pz,
                this.weapons[0].id,
                'chill',
                0,
                pd.chillSec
              );
            }
          }
        }
      }
    }

    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      const dashSpeed = this.stats.moveSpeed * heroDef.dashConfig.speedMult;
      this.pvx = this.dashDirX * dashSpeed;
      this.pvz = this.dashDirZ * dashSpeed;
      if (Math.random() < 0.72) {
        this.particles.emitBurst(this.px, 0.65, this.pz, skinPal.trailColor, 2, 2.5, 0.9, 0.28, 0);
      }
      // Sub-step dash movement twice with obstacle pushout so players slide cleanly around pillars
      const halfDt = dt * 0.5;
      this.px += this.pvx * halfDt;
      this.pz += this.pvz * halfDt;
      this.resolvePlayerObstacleCollision(0.62);
      this.px += this.pvx * halfDt;
      this.pz += this.pvz * halfDt;
      this.resolvePlayerObstacleCollision(0.62);
    } else {
      const hasteMoveMult =
        (this.hasBuff('frenzy_haste') ? 1.35 : 1.0) *
        (this.hasBuff('speed_pad') ? ARENA_INTERACTIVE_CONFIG.speedPads.speedMultiplier : 1.0);
      const chillMoveMult = this.playerChillTimer > 0 ? ENEMY_BEHAVIOR_CONFIG.frostmage.chillSlowMult : 1.0;
      const frozenMoveMult =
        this.frozenSlowTimer > 0 ? ARENA_INTERACTIVE_CONFIG.frozenCircles.speedMultiplier : 1.0;
      const effMoveSpd = Math.min(
        PLAYER_SURVIVAL_CONFIG.maxEffectiveMoveSpeed,
        this.stats.moveSpeed * hasteMoveMult * chillMoveMult * frozenMoveMult
      );
      const targetVx = moveX * effMoveSpd;
      const targetVz = moveZ * effMoveSpd;
      const accel = 1 - Math.exp(-18 * dt);
      this.pvx += (targetVx - this.pvx) * accel;
      this.pvz += (targetVz - this.pvz) * accel;

      this.px += this.pvx * dt;
      this.pz += this.pvz * dt;
      this.resolvePlayerObstacleCollision(0.62);
    }

    // Smooth visual rotation & run bob
    const speedMag = Math.hypot(this.pvx, this.pvz);
    if (speedMag > 0.6) {
      const targetYaw = Math.atan2(this.pvx, this.pvz);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * (1 - Math.exp(-14 * dt));
      this.walkAnimTime += dt * (7 + speedMag * 0.7);
    } else {
      this.walkAnimTime += dt * 2.2;
    }

    // Track movement duration to smoothly dismiss beginner onboarding hint
    if (this.showOnboardingHint) {
      if (speedMag > 0.6) {
        this.onboardingMovedSec += dt;
      }
      if (this.onboardingMovedSec >= 6.0 || this.elapsedSeconds >= 10.0) {
        this.showOnboardingHint = false;
        this.emitHud();
      }
    }

    const bob = speedMag > 0.6 ? Math.abs(Math.sin(this.walkAnimTime)) * 0.14 : Math.sin(this.walkAnimTime) * 0.04;
    this.heroMesh.position.set(this.px, bob, this.pz);
    this.heroMesh.rotation.y = this.playerYaw;

    // Companion crystal float
    const crystal = this.heroMesh.getObjectByName('companionCrystal');
    if (crystal) {
      crystal.position.y = 1.45 + Math.sin(this.elapsedSeconds * 4.5) * 0.15;
      crystal.rotation.y += dt * 2.6;
    }

    // Blink briefly during post-hit invulnerability
    this.heroMesh.visible = this.invulnTimer <= 0 || this.dashTimer > 0 || Math.floor(this.invulnTimer * 18) % 2 === 0;
  }

  private updateCamera(dt: number): void {
    // Calm, steady third-person follow (pulled back in Portrait for wide left/right arena awareness)
    const targetX = this.px + this.pvx * 0.075;
    const targetZ = this.pz + this.effectiveCamOffsetZ + this.pvz * 0.06;
    const smooth = 1 - Math.exp(-5.4 * dt);
    this.camX += (targetX - this.camX) * smooth;
    this.camZ += (targetZ - this.camZ) * smooth;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.6);
      const mag = this.shakeTrauma * this.shakeTrauma * 0.9;
      shakeX = (Math.random() - 0.5) * mag;
      shakeY = (Math.random() - 0.5) * mag;
    }

    this.camera.position.set(this.camX + shakeX, this.effectiveCamOffsetY + shakeY, this.camZ);
    this.camera.lookAt(
      this.camX,
      0.7,
      this.camZ - this.effectiveCamOffsetZ + this.portraitLookZOffset
    );

    // Move directional shadow frustum with player
    this.sunLight.position.set(this.px + 16, 28, this.pz + 14);
    this.sunLight.target.position.set(this.px, 0, this.pz);
  }

  private addShake(amount: number): void {
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  private getPlayerBossDpsFactor(): number {
    let weaponScore = 0;
    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      weaponScore += w.level + (w.evolved ? 3.2 : 0);
    }
    const mins = this.elapsedSeconds / 60;
    const expectedScore = 2.0 + mins * 2.0;
    const raw =
      (weaponScore *
        this.stats.might *
        (1 + Math.min(0.6, this.stats.cooldownReduction)) *
        (1 + this.stats.critChance * 0.45)) /
      Math.max(1, expectedScore);
    return Math.max(
      BOSS_SCHEDULE_CONFIG.bossDpsScaleMin,
      Math.min(BOSS_SCHEDULE_CONFIG.bossDpsScaleMax, 0.9 + raw * 0.38)
    );
  }

  private updateWaveSpawner(dt: number): void {
    const activeBoss = this.enemyPool.getActiveBoss();
    const hasActiveBoss = !!activeBoss;

    // 1. Time-driven Boss Scheduler (level acts as eligibility gate only)
    const bossEvent = this.bossScheduler.update({
      dt,
      elapsedSeconds: this.elapsedSeconds,
      playerLevel: this.level,
      playerX: this.px,
      playerZ: this.pz,
      hasActiveBoss,
      arenaHalfSize: ARENA_HALF_SIZE,
    });

    if (bossEvent) {
      const bScale = computeBossScaling(
        this.elapsedSeconds,
        this.getPlayerBossDpsFactor(),
        bossEvent.encounterIndex
      );
      const spawnedBoss = this.enemyPool.spawnBoss(
        bossEvent.bossId,
        bossEvent.x,
        bossEvent.z,
        bScale.hpMult,
        bScale.speedMult,
        bScale.dmgMult
      );
      if (spawnedBoss) {
        this.resetAdaptiveBossHazards();
        soundSynth.playBossHorn();
        this.particles.emitRing(bossEvent.x, bossEvent.z, 8.5, '#ff2a3c', 0.85);
        this.particles.emitBurst(bossEvent.x, 1.2, bossEvent.z, bossEvent.definition.accentColor, 24, 10, 1.5, 0.65);
        this.showBanner(
          `WARNING — BOSS INCOMING: ${bossEvent.definition.name.toUpperCase()}`,
          2.8
        );
        this.addShake(0.55);
      }
    }

    // 2. Spawn Director (automatically throttled when a boss is active)
    const counts = this.enemyPool.getActiveCounts();
    const result = this.spawnDirector.update({
      dt,
      elapsedSeconds: this.elapsedSeconds,
      playerLevel: this.level,
      playerHpRatio: this.stats.hp / Math.max(1, this.stats.maxHp),
      playerX: this.px,
      playerZ: this.pz,
      activePopulation: counts.totalActive,
      activeElites: counts.activeElites,
      hasActiveBoss: hasActiveBoss || !!bossEvent,
      biomeId: this.biomeId,
    });

    if (result.phaseChangedTo === 'surge' && this.level >= 2 && !hasActiveBoss) {
      this.showBanner(`WAVE SURGE: ${result.compositionLabel.toUpperCase()}`, 2.2);
    }

    for (let i = 0; i < result.spawns.length; i++) {
      const s = result.spawns[i];
      this.enemyPool.spawn(s.archetype, s.x, s.z, s.hpMult, s.speedMult, s.dmgMult, s.isElite);
    }
  }

  private findNearestEnemy(x: number, z: number, maxRange: number, exclude?: Set<number>): EnemyEntity | null {
    const candidates = this.enemyPool.grid.queryRadiusInto(x, z, maxRange, this.queryBufA);
    let best: EnemyEntity | null = null;
    let bestDistSq = maxRange * maxRange;
    for (let i = 0; i < candidates.length; i++) {
      const e = candidates[i];
      if (!e.active) continue;
      if (exclude && exclude.has(e.id)) continue;
      const dx = e.x - x;
      const dz = e.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private findDenseClusterEnemy(x: number, z: number, maxRange: number): EnemyEntity | null {
    const candidates = this.enemyPool.grid.queryRadiusInto(x, z, maxRange, this.queryBufA);
    let best: EnemyEntity | null = null;
    let bestScore = -1;
    const rangeSq = maxRange * maxRange;

    for (let i = 0; i < candidates.length; i++) {
      const e = candidates[i];
      if (!e.active) continue;
      const dSq = (e.x - x) * (e.x - x) + (e.z - z) * (e.z - z);
      if (dSq > rangeSq) continue;
      // Score by neighbor density around candidate so Stormcaller & Meteor hit dense packs
      const cluster = this.enemyPool.grid.queryRadiusInto(e.x, e.z, 3.8, this.queryBufB);
      const score = cluster.length * 10 - Math.sqrt(dSq) * 0.25 + (e.isBoss ? 6 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private fillNearestTargets(x: number, z: number, maxRange: number, maxCount: number, out: EnemyEntity[]): void {
    out.length = 0;
    const candidates = this.enemyPool.grid.queryRadiusInto(x, z, maxRange, this.queryBufA);
    for (let i = 0; i < candidates.length; i++) {
      const e = candidates[i];
      if (!e.active) continue;
      if ((e.x - x) * (e.x - x) + (e.z - z) * (e.z - z) <= maxRange * maxRange) {
        out.push(e);
      }
    }
    out.sort((a, b) => {
      const da = (a.x - x) * (a.x - x) + (a.z - z) * (a.z - z);
      const db = (b.x - x) * (b.x - x) + (b.z - z) * (b.z - z);
      return da - db;
    });
    if (out.length > maxCount) out.length = maxCount;
  }

  private updateWeapons(dt: number): void {
    if (this.glacialHealCooldown > 0) {
      this.glacialHealCooldown = Math.max(0, this.glacialHealCooldown - dt);
    }
    if (this.shooterChainCooldown > 0) {
      this.shooterChainCooldown = Math.max(0, this.shooterChainCooldown - dt);
    }
    if (this.spikerToxicPopCooldown > 0) {
      this.spikerToxicPopCooldown = Math.max(0, this.spikerToxicPopCooldown - dt);
    }
    if (this.pulserShatterCooldown > 0) {
      this.pulserShatterCooldown = Math.max(0, this.pulserShatterCooldown - dt);
    }

    // Class upgrade timed triggers (Brawler Energy Slash, Spiker Double Volley, Pulser Double Pulse)
    const slashRank = this.getPerkRank('brawler_energy_slash');
    if (slashRank > 0) {
      this.brawlerSlashTimer -= dt;
      if (this.brawlerSlashTimer <= 0) {
        const bs = UPGRADE_DRAFT_CONFIG.perkBalance.brawlerSlash;
        this.brawlerSlashTimer = Math.max(1.6, bs.baseCooldownSec - (slashRank - 1) * bs.cooldownStepSec);
        const nearest = this.findNearestEnemy(this.px, this.pz, bs.baseRadius + slashRank * bs.radiusStep + 2);
        const dirX = nearest ? nearest.x - this.px : Math.sin(this.playerYaw);
        const dirZ = nearest ? nearest.z - this.pz : Math.cos(this.playerYaw);
        const dLen = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / dLen;
        const nz = dirZ / dLen;
        const blazeRank = this.getPerkRank('brawler_blazing_spin');
        const mainW = this.weapons.find((x) => x.id === 'solar_glaive');
        const isEvolved = Boolean(mainW?.evolved);
        this.projPool.spawnSlash({
          x: this.px,
          z: this.pz,
          dirX: nx,
          dirZ: nz,
          yaw: Math.atan2(-nz, nx),
          maxRadius: (bs.baseRadius + (slashRank - 1) * bs.radiusStep) * this.stats.areaMultiplier,
          duration: 0.3,
          damage: (bs.baseDamage + (slashRank - 1) * bs.damageStep) * this.stats.might * (isEvolved ? 1.25 : 1),
          critChance: this.stats.critChance,
          critMult: this.stats.critMultiplier,
          knockback: 11 * this.stats.knockbackMultiplier,
          applyBurn: isEvolved || blazeRank > 0,
          burnDps: (blazeRank * UPGRADE_DRAFT_CONFIG.perkBalance.brawlerBlazingSpin.burnDpsPerRank + (isEvolved ? 10 : 0)) * this.stats.dotMultiplier,
        });
        soundSynth.playShoot();
      }
    }

    if (this.spikerDoubleVolleyTimer > 0) {
      this.spikerDoubleVolleyTimer -= dt;
      if (this.spikerDoubleVolleyTimer <= 0) {
        const w = this.weapons.find((x) => x.id === 'venom_needles');
        const dvRank = this.getPerkRank('spiker_double_volley');
        if (w && dvRank > 0) {
          const dv = UPGRADE_DRAFT_CONFIG.perkBalance.spikerDoubleVolley;
          const eff = computeWeaponEffectiveStats(w, this.stats);
          this.spawnVenomFan(w, eff, dv.dmgRatioBase + (dvRank - 1) * dv.dmgRatioStep);
        }
      }
    }

    if (this.pulserEchoPendingTimer > 0) {
      this.pulserEchoPendingTimer -= dt;
      if (this.pulserEchoPendingTimer <= 0) {
        const w = this.weapons.find((x) => x.id === 'frost_nova');
        const dpRank = this.getPerkRank('pulser_double_pulse');
        if (w && dpRank > 0) {
          const dp = UPGRADE_DRAFT_CONFIG.perkBalance.pulserDoublePulse;
          const eff = computeWeaponEffectiveStats(w, this.stats);
          this.emitPulserRing(w, eff, 0.9, dp.dmgRatioBase + (dpRank - 1) * dp.dmgRatioStep, true);
        }
      }
    }

    const momRank = this.momentumSurgeTimer > 0 ? this.getPerkRank('momentum_surge') : 0;
    const momHasteMult =
      momRank > 0 ? Math.max(0.45, 1 - momRank * UPGRADE_DRAFT_CONFIG.perkBalance.momentumSurge.hastePerRank) : 1.0;
    const ovCfg = LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.overdrive;
    const hasteMult =
      (this.hasBuff('frenzy_haste') ? 0.5 : 1.0) *
      (this.hasBuff('overdrive') ? ovCfg.hasteMult : 1.0) *
      momHasteMult;
    const dmgBuffMult =
      (this.hasBuff('double_attack') ? 2.0 : 1.0) *
      (this.hasBuff('overdrive') ? ovCfg.damageMult : 1.0);
    const critBuffChance =
      (this.hasBuff('crit_overload') ? 0.75 : 0) +
      (momRank > 0 ? momRank * UPGRADE_DRAFT_CONFIG.perkBalance.momentumSurge.critPerRank : 0) +
      (this.heroId === 'nightstalker' && this.nightstalkerCritTimer > 0
        ? CHARACTER_TRAIT_CONFIG.nightstalker.postDashCritBonus
        : 0);
    const critBuffMult = this.hasBuff('crit_overload') ? 0.6 : 0;
    let hasGlaive = false;

    for (let i = 0; i < this.weapons.length; i++) {
      const w = this.weapons[i];
      const def = WEAPONS[w.id];
      const eff = computeWeaponEffectiveStats(w, this.stats, dmgBuffMult, hasteMult, critBuffChance, critBuffMult);

      if (w.id === 'solar_glaive') {
        hasGlaive = true;
        this.updateSolarGlaives(dt, w, eff);
        continue;
      }

      w.cooldownTimer -= dt;
      if (w.cooldownTimer > 0) continue;
      w.cooldownTimer = eff.cooldown;

      switch (w.id) {
        case 'arcane_bolts': {
          const spawned = this.spawnShooterBurst(w, eff, eff.count);
          if (!spawned) {
            w.cooldownTimer = 0.14;
          }
          break;
        }

        case 'stormcaller': {
          const first = this.findDenseClusterEnemy(this.px, this.pz, def.baseRange * eff.area);
          if (!first) {
            w.cooldownTimer = 0.18;
            break;
          }
          soundSynth.playLightning();
          const bounces = eff.count;
          const hitSet = new Set<number>();
          let prevX = this.px;
          let prevY = 1.4;
          let prevZ = this.pz;
          let curr: EnemyEntity | null = first;

          for (let b = 0; b < bounces && curr; b++) {
            hitSet.add(curr.id);
            this.particles.emitLightning(
              prevX,
              prevY,
              prevZ,
              curr.x,
              1.0,
              curr.z,
              w.evolved ? def.evolvedColor : '#7dd3fc'
            );
            this.particles.emitBurst(curr.x, 1.0, curr.z, w.evolved ? def.evolvedColor : '#7dd3fc', 5, 5, 0.85, 0.28);

            const falloff = Math.pow(0.92, b);
            this.applyDamageToEnemy(
              curr,
              eff.damage * falloff,
              eff.critChance,
              eff.critMult,
              eff.knockback,
              this.px,
              this.pz,
              w.id,
              'shock',
              eff.dotDps,
              eff.dotDuration
            );

            if (w.evolved) {
              const splashHits = this.enemyPool.grid.queryRadiusInto(curr.x, curr.z, 2.4 * eff.area, this.queryBufB);
              for (let k = 0; k < splashHits.length; k++) {
                const sub = splashHits[k];
                if (sub.active && sub.id !== curr.id) {
                  this.applyDamageToEnemy(
                    sub,
                    eff.damage * 0.34,
                    eff.critChance,
                    eff.critMult,
                    eff.knockback * 0.5,
                    curr.x,
                    curr.z,
                    w.id
                  );
                }
              }
            }

            prevX = curr.x;
            prevY = 1.0;
            prevZ = curr.z;
            // Superconduct cross-interaction + Conductive Frost perk bonus chain range
            const cfRank = this.getPerkRank('conductive_frost');
            const cfMult =
              cfRank > 0 ? 1 + cfRank * UPGRADE_DRAFT_CONFIG.perkBalance.conductiveFrost.chainRangeBonusPerRank : 1.0;
            const jumpRange =
              8.5 *
              eff.area *
              cfMult *
              (curr.chillTimer > 0 ? ELEMENTAL_COMBOS.superconduct.chainRangeBonusMult : 1.0);
            curr = this.findNearestEnemy(prevX, prevZ, jumpRange, hitSet);
          }
          break;
        }

        case 'meteor_mortar': {
          const anchor = this.findDenseClusterEnemy(this.px, this.pz, def.baseRange);
          if (!anchor) {
            w.cooldownTimer = 0.22;
            break;
          }
          const candidates = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, def.baseRange, this.queryBufA);
          const meteors = eff.count;
          for (let m = 0; m < meteors; m++) {
            const pick = m === 0 || candidates.length === 0
              ? anchor
              : candidates[Math.floor(Math.random() * candidates.length)];
            const flightTime = 0.65;
            // Lead moving targets gently so meteors don't whiff behind fast Stalkers
            const tx = pick.x + pick.vx * 0.42 + (m === 0 ? 0 : (Math.random() - 0.5) * 1.8);
            const tz = pick.z + pick.vz * 0.42 + (m === 0 ? 0 : (Math.random() - 0.5) * 1.8);
            const vx = (tx - this.px) / flightTime;
            const vz = (tz - this.pz) / flightTime;
            const gravity = 28;
            const vy = (0 - 1.5 + 0.5 * gravity * flightTime * flightTime) / flightTime;

            this.projPool.spawnProjectile({
              kind: 'meteor',
              weaponId: w.id,
              x: this.px,
              y: 1.5,
              z: this.pz,
              vx,
              vy,
              vz,
              damage: eff.damage,
              critChance: eff.critChance,
              critMult: eff.critMult,
              knockback: eff.knockback,
              pierce: 1,
              homingStrength: 0,
              target: null,
              areaRadius: eff.area,
              dotType: 'burn',
              dotDps: eff.dotDps,
              dotDuration: eff.dotDuration,
              evolved: w.evolved,
              life: flightTime,
            });
          }
          break;
        }

        case 'frost_nova': {
          this.emitPulserRing(w, eff, eff.area, 1.0, false);
          if (this.getPerkRank('pulser_double_pulse') > 0) {
            this.pulserEchoPendingTimer = UPGRADE_DRAFT_CONFIG.perkBalance.pulserDoublePulse.delaySec;
          }
          const fzRank = this.getPerkRank('pulser_frozen_zone');
          if (fzRank > 0) {
            const fz = UPGRADE_DRAFT_CONFIG.perkBalance.pulserFrozenZone;
            this.projPool.spawnHazard(
              'frost',
              w.id,
              this.px,
              this.pz,
              def.baseRange * eff.area * fz.radiusMult,
              fzRank * fz.dpsPerRank * this.stats.dotMultiplier,
              fz.durationSec,
              this.obstacles
            );
          }
          break;
        }

        case 'venom_needles': {
          const fired = this.spawnVenomFan(w, eff, 1.0);
          if (!fired) {
            w.cooldownTimer = 0.18;
          } else if (this.getPerkRank('spiker_double_volley') > 0) {
            this.spikerDoubleVolleyTimer = UPGRADE_DRAFT_CONFIG.perkBalance.spikerDoubleVolley.delaySec;
          }
          break;
        }
      }
    }

    if (!hasGlaive) {
      this.projPool.updateGlaives(this.glaiveSlotsBuffer, 0, 0);
    }
  }

  private spawnShooterBurst(
    w: ActiveWeaponState,
    eff: ReturnType<typeof computeWeaponEffectiveStats>,
    count: number
  ): boolean {
    const def = WEAPONS.arcane_bolts;
    this.fillNearestTargets(this.px, this.pz, def.baseRange * 1.2, count, this.arcaneTargetBuffer);
    if (this.arcaneTargetBuffer.length === 0) return false;
    soundSynth.playShoot();
    const speed = (w.evolved ? 23 : 19) * (this.heroId === 'nightstalker' ? CHARACTER_TRAIT_CONFIG.nightstalker.velocityMult : 1);
    const pierceBonus =
      (this.heroId === 'nightstalker' ? CHARACTER_TRAIT_CONFIG.nightstalker.bonusPierce : 0) +
      this.getPerkRank('shooter_piercing_bolts');

    for (let s = 0; s < count; s++) {
      const target = this.arcaneTargetBuffer[s % this.arcaneTargetBuffer.length];
      const baseAngle = Math.atan2(target.x - this.px, target.z - this.pz);
      const spread = this.arcaneTargetBuffer.length === 1 ? (s - (count - 1) / 2) * 0.2 : 0;
      const a = baseAngle + spread;
      this.projPool.spawnProjectile({
        kind: 'bolt',
        weaponId: w.id,
        x: this.px,
        y: 1.05,
        z: this.pz,
        vx: Math.sin(a) * speed,
        vy: 0,
        vz: Math.cos(a) * speed,
        damage: eff.damage,
        critChance: eff.critChance,
        critMult: eff.critMult,
        knockback: eff.knockback,
        pierce: eff.pierce + pierceBonus,
        homingStrength: w.evolved ? 9.0 : 5.8,
        target,
        areaRadius: 0.78 * eff.area,
        dotDps: 0,
        dotDuration: 0,
        evolved: w.evolved,
        life: 1.9,
      });
    }
    return true;
  }

  private spawnVenomFan(
    w: ActiveWeaponState,
    eff: ReturnType<typeof computeWeaponEffectiveStats>,
    damageScale: number
  ): boolean {
    const def = WEAPONS.venom_needles;
    const target = this.findNearestEnemy(this.px, this.pz, def.baseRange * 1.15);
    if (!target) return false;
    soundSynth.playShoot();
    const shots = eff.count;
    const baseAngle = Math.atan2(target.x - this.px, target.z - this.pz);
    const ricoRank = this.getPerkRank('spiker_ricochet');
    const speed =
      (w.evolved ? 21 : 19.5) *
      (this.heroId === 'nightstalker' ? CHARACTER_TRAIT_CONFIG.nightstalker.velocityMult : 1);

    for (let s = 0; s < shots; s++) {
      const spread = (s - (shots - 1) / 2) * 0.16;
      const a = baseAngle + spread;
      this.projPool.spawnProjectile({
        kind: 'needle',
        weaponId: w.id,
        x: this.px,
        y: 1.0,
        z: this.pz,
        vx: Math.sin(a) * speed,
        vy: 0,
        vz: Math.cos(a) * speed,
        damage: eff.damage * damageScale,
        critChance: eff.critChance,
        critMult: eff.critMult,
        knockback: eff.knockback,
        pierce: eff.pierce + (this.heroId === 'nightstalker' ? CHARACTER_TRAIT_CONFIG.nightstalker.bonusPierce : 0),
        homingStrength: w.evolved ? 6.4 : 0,
        target: w.evolved ? target : null,
        areaRadius: 0.72 * Math.min(1.5, eff.area),
        dotType: 'poison',
        dotDps: eff.dotDps,
        dotDuration: eff.dotDuration,
        evolved: w.evolved,
        life: 1.45,
        ricochetBouncesLeft: ricoRank,
      });
    }
    return true;
  }

  private emitPulserRing(
    w: ActiveWeaponState,
    eff: ReturnType<typeof computeWeaponEffectiveStats>,
    areaMult: number,
    damageScale: number,
    isEcho: boolean
  ): void {
    const def = WEAPONS.frost_nova;
    const maxRadius = def.baseRange * areaMult;
    this.particles.emitBurst(this.px, 0.7, this.pz, w.evolved ? def.evolvedColor : '#67e8f9', isEcho ? 7 : 12, 7.0, 1.0, 0.35, 4);
    soundSynth.playShoot();

    this.projPool.spawnPulse({
      weaponId: w.id,
      x: this.px,
      z: this.pz,
      maxRadius,
      duration: isEcho ? 0.28 : 0.36,
      damage: eff.damage * damageScale,
      critChance: eff.critChance,
      critMult: eff.critMult,
      knockback: eff.knockback,
      dotDps: eff.dotDps,
      dotDuration: eff.dotDuration,
      evolved: w.evolved,
    });
  }

  private updateSolarGlaives(
    dt: number,
    w: ActiveWeaponState,
    eff: ReturnType<typeof computeWeaponEffectiveStats>
  ): void {
    const def = WEAPONS.solar_glaive;
    const count = Math.min(COMBAT_BALANCE_CAPS.maxGlaiveBlades, eff.count);
    const orbitRadius = def.baseRange * eff.area;
    const spinSpeed = (w.evolved ? 4.3 : 3.2) * (1 + Math.min(0.62, this.stats.cooldownReduction) * 0.65) * (this.hasBuff('frenzy_haste') ? 1.55 : 1);
    this.glaiveAngle += dt * spinSpeed;

    // Decay per-enemy hit cooldowns (prevents frame-rate multi-hit exploits)
    for (const [eid, timer] of this.glaiveHitCooldowns.entries()) {
      if (timer - dt <= 0) this.glaiveHitCooldowns.delete(eid);
      else this.glaiveHitCooldowns.set(eid, timer - dt);
    }

    const heavyRank = this.getPerkRank('brawler_heavy_blades');
    const heavyMult = 1 + heavyRank * UPGRADE_DRAFT_CONFIG.perkBalance.brawlerHeavyBlades.sizePerRank;
    const blazeRank = this.getPerkRank('brawler_blazing_spin');
    const blazeDps =
      blazeRank > 0
        ? blazeRank * UPGRADE_DRAFT_CONFIG.perkBalance.brawlerBlazingSpin.burnDpsPerRank * this.stats.dotMultiplier
        : 0;
    const bladeRadius = (w.evolved ? 1.25 : 0.92) * this.stats.areaMultiplier * heavyMult;

    for (let i = 0; i < count; i++) {
      const a = this.glaiveAngle + (i / count) * Math.PI * 2;
      const gx = this.px + Math.cos(a) * orbitRadius;
      const gz = this.pz + Math.sin(a) * orbitRadius;
      const slot = this.glaiveSlotsBuffer[i];
      slot.x = gx;
      slot.z = gz;
      slot.evolved = w.evolved || blazeRank > 0;
      slot.scale = bladeRadius;

      const hits = this.enemyPool.grid.queryRadiusInto(gx, gz, bladeRadius, this.queryBufA);
      for (let h = 0; h < hits.length; h++) {
        const e = hits[h];
        if (!e.active || this.glaiveHitCooldowns.has(e.id)) continue;
        this.glaiveHitCooldowns.set(e.id, eff.cooldown);
        this.applyDamageToEnemy(
          e,
          eff.damage,
          eff.critChance,
          eff.critMult,
          eff.knockback,
          this.px,
          this.pz,
          w.id,
          w.evolved || blazeRank > 0 ? 'burn' : undefined,
          Math.max(eff.dotDps, blazeDps),
          eff.dotDuration
        );
      }
    }

    this.projPool.updateGlaives(this.glaiveSlotsBuffer, count, this.glaiveAngle);
  }

  private updateProjectilesAndHazards(dt: number): void {
    const projs = this.projPool.projectiles;
    for (let i = 0; i < projs.length; i++) {
      const p = projs[i];
      if (!p.active) continue;

      p.life -= dt;

      if (p.kind === 'meteor') {
        p.vy -= 28 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.life <= 0 || p.y <= 0.2) {
          p.active = false;
          // Meteor Splash AoE (aerial arc bypasses pillars cleanly)
          this.particles.emitRing(p.x, p.z, p.areaRadius, p.evolved ? '#fb923c' : '#fb7185', 0.42);
          this.particles.emitBurst(p.x, 0.6, p.z, '#fb923c', 16, 9.0, 1.35, 0.45);
          this.addShake(0.24);
          soundSynth.playExplosion();

          const hits = this.enemyPool.grid.queryRadiusInto(p.x, p.z, p.areaRadius, this.queryBufA);
          for (let h = 0; h < hits.length; h++) {
            const e = hits[h];
            if (!e.active) continue;
            this.applyDamageToEnemy(
              e,
              p.damage,
              p.critChance,
              p.critMult,
              p.knockback,
              p.x,
              p.z,
              p.weaponId,
              p.dotType,
              p.dotDps,
              p.dotDuration
            );
          }

          // Spawn obstacle-safe capped magma crater DoT zone
          this.projPool.spawnHazard(
            'magma',
            p.weaponId,
            p.x,
            p.z,
            p.areaRadius * 0.78,
            p.dotDps * 1.1,
            p.evolved ? 4.0 : 2.8,
            this.obstacles
          );
        }
        continue;
      }

      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      // Homing steering + retargeting if locked target dies mid-flight
      if (p.homingStrength > 0) {
        if (!p.target || !p.target.active) {
          p.target = this.findNearestEnemy(p.x, p.z, 15);
        }
        if (p.target && p.target.active) {
          const speed = Math.hypot(p.vx, p.vz) || 16;
          const dx = p.target.x - p.x;
          const dz = p.target.z - p.z;
          const dist = Math.hypot(dx, dz) || 1;
          const desiredVx = (dx / dist) * speed;
          const desiredVz = (dz / dist) * speed;
          const turn = Math.min(1, p.homingStrength * dt);
          p.vx += (desiredVx - p.vx) * turn;
          p.vz += (desiredVz - p.vz) * turn;
          const nLen = Math.hypot(p.vx, p.vz) || 1;
          p.vx = (p.vx / nLen) * speed;
          p.vz = (p.vz / nLen) * speed;
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;

      // Obstacle interaction for direct projectiles (homing bolts curve around outer edge; hard center hits terminate cleanly with spark)
      let hitObstacle = false;
      for (let o = 0; o < this.obstacles.length; o++) {
        const obs = this.obstacles[o];
        const ox = p.x - obs.x;
        const oz = p.z - obs.z;
        const dSq = ox * ox + oz * oz;
        if (p.homingStrength > 0 && dSq < (obs.radius + 0.9) * (obs.radius + 0.9) && dSq > obs.radius * obs.radius * 0.65) {
          // Gentle tangential deflection for homing bolts skirting a pillar
          const d = Math.sqrt(dSq) || 1;
          const nx = ox / d;
          const nz = oz / d;
          p.vx += nx * 18 * dt;
          p.vz += nz * 18 * dt;
        } else if (dSq < obs.radius * obs.radius * 0.75) {
          if (p.ricochetBouncesLeft && p.ricochetBouncesLeft > 0) {
            p.ricochetBouncesLeft--;
            const d = Math.sqrt(dSq) || 1;
            const nx = ox / d;
            const nz = oz / d;
            const dot = p.vx * nx + p.vz * nz;
            if (dot < 0) {
              p.vx -= 2 * dot * nx;
              p.vz -= 2 * dot * nz;
            }
            p.x = obs.x + nx * (obs.radius * 0.92);
            p.z = obs.z + nz * (obs.radius * 0.92);
            this.particles.emitBurst(p.x, p.y, p.z, '#a3e635', 3, 4, 0.7, 0.18);
          } else {
            hitObstacle = true;
            this.particles.emitBurst(p.x, p.y, p.z, p.kind === 'needle' ? '#4ade80' : '#38bdf8', 4, 4, 0.7, 0.2);
            p.active = false;
            break;
          }
        }
      }
      if (hitObstacle) continue;

      // Hit check on Destructibles & Volatile Crystals
      this.arenaInteractives.hitAtPoint(p.x, p.z, p.areaRadius, this.interactivesCallbacks);

      // Hit check via Spatial Hash
      const hits = this.enemyPool.grid.queryRadiusInto(p.x, p.z, p.areaRadius, this.queryBufA);
      const splitRank = !p.isSplitChild && p.kind === 'bolt' ? this.getPerkRank('shooter_split_shots') : 0;
      for (let h = 0; h < hits.length; h++) {
        const e = hits[h];
        if (!e.active || p.hitIds.has(e.id)) continue;
        p.hitIds.add(e.id);
        this.applyDamageToEnemy(
          e,
          p.damage,
          p.critChance,
          p.critMult,
          p.knockback,
          p.x - p.vx * 0.05,
          p.z - p.vz * 0.05,
          p.weaponId,
          p.dotType,
          p.dotDps,
          p.dotDuration
        );

        // Class Upgrade: Shooter Split Shots spawns 2 smaller seeking mini bolts on primary hit
        if (splitRank > 0) {
          const sp = UPGRADE_DRAFT_CONFIG.perkBalance.shooterSplit;
          const splitRatio = sp.dmgRatioBase + (splitRank - 1) * sp.dmgRatioStep;
          const baseAng = Math.atan2(p.vx, p.vz);
          const nextTarget = this.findNearestEnemy(p.x, p.z, 12, p.hitIds);
          for (let b = 0; b < sp.boltsPerHit; b++) {
            const ang = baseAng + (b === 0 ? -0.55 : 0.55);
            this.projPool.spawnProjectile({
              kind: 'bolt',
              weaponId: p.weaponId,
              x: p.x,
              y: p.y,
              z: p.z,
              vx: Math.sin(ang) * 19,
              vy: 0,
              vz: Math.cos(ang) * 19,
              damage: p.damage * splitRatio,
              critChance: p.critChance,
              critMult: p.critMult,
              knockback: p.knockback * 0.4,
              pierce: 1,
              homingStrength: 9.5,
              target: nextTarget,
              areaRadius: 0.65,
              dotDps: 0,
              dotDuration: 0,
              evolved: p.evolved,
              life: 0.9,
              isSplitChild: true,
            });
          }
        }

        // Class Upgrade: Spiker Ricochet steers toward next enemy cleanly
        if (p.ricochetBouncesLeft && p.ricochetBouncesLeft > 0 && p.pierce > 1) {
          const nextTarget = this.findNearestEnemy(p.x, p.z, 11, p.hitIds);
          if (nextTarget) {
            p.ricochetBouncesLeft--;
            const spd = Math.hypot(p.vx, p.vz) || 19;
            const rx = nextTarget.x - p.x;
            const rz = nextTarget.z - p.z;
            const rLen = Math.hypot(rx, rz) || 1;
            p.vx = (rx / rLen) * spd;
            p.vz = (rz / rLen) * spd;
          }
        }

        p.pierce--;
        if (p.pierce <= 0) {
          p.active = false;
          break;
        }
      }
    }

    // Update Expanding Pulses (Cryo Pulse -> Glacial Sanctum)
    const pulses = this.projPool.pulses;
    for (let i = 0; i < pulses.length; i++) {
      const pulse = pulses[i];
      if (!pulse.active) continue;
      pulse.age += dt;
      const t = Math.min(1, pulse.age / pulse.duration);
      pulse.currentRadius = 0.6 + (pulse.maxRadius - 0.6) * (1 - Math.pow(1 - t, 2));

      const hits = this.enemyPool.grid.queryRadiusInto(pulse.x, pulse.z, pulse.currentRadius, this.queryBufA);
      this.arenaInteractives.hitAtPoint(pulse.x, pulse.z, pulse.currentRadius, this.interactivesCallbacks);
      for (let h = 0; h < hits.length; h++) {
        const e = hits[h];
        if (!e.active || pulse.hitIds.has(e.id)) continue;
        pulse.hitIds.add(e.id);
        const died = this.applyDamageToEnemy(
          e,
          pulse.damage,
          pulse.critChance,
          pulse.critMult,
          pulse.knockback,
          pulse.x,
          pulse.z,
          pulse.weaponId,
          'chill',
          pulse.dotDps,
          pulse.dotDuration
        );
        if (died) pulse.shatterKills++;
      }

      if (pulse.age >= pulse.duration) {
        pulse.active = false;
        if (pulse.evolved && pulse.shatterKills > 0 && this.glacialHealCooldown <= 0) {
          const healAmt = Math.min(COMBAT_BALANCE_CAPS.glacialHealPerPulseCap, pulse.shatterKills * 2);
          this.glacialHealCooldown = COMBAT_BALANCE_CAPS.glacialHealCooldownSec;
          this.applyMeaningfulHeal(healAmt, true);
        }
      }
    }

    // Update Brawler Wide Energy Slash Waves
    const slashes = this.projPool.slashes;
    for (let i = 0; i < slashes.length; i++) {
      const sw = slashes[i];
      if (!sw.active) continue;
      sw.age += dt;
      const t = Math.min(1, sw.age / sw.duration);
      sw.currentRadius = 1.2 + (sw.maxRadius - 1.2) * (1 - Math.pow(1 - t, 2));

      const hits = this.enemyPool.grid.queryRadiusInto(sw.x, sw.z, sw.currentRadius + 0.6, this.queryBufA);
      this.arenaInteractives.hitAtPoint(sw.x + sw.dirX * sw.currentRadius * 0.7, sw.z + sw.dirZ * sw.currentRadius * 0.7, 2.0, this.interactivesCallbacks);
      for (let h = 0; h < hits.length; h++) {
        const e = hits[h];
        if (!e.active || sw.hitIds.has(e.id)) continue;
        const edx = e.x - sw.x;
        const edz = e.z - sw.z;
        const dist = Math.hypot(edx, edz) || 0.001;
        if (dist > sw.currentRadius + e.radius) continue;
        // Forward ~105° crescent cone dot test
        const dotFwd = (edx / dist) * sw.dirX + (edz / dist) * sw.dirZ;
        if (dotFwd < 0.42) continue;
        sw.hitIds.add(e.id);
        this.applyDamageToEnemy(
          e,
          sw.damage,
          sw.critChance,
          sw.critMult,
          sw.knockback,
          sw.x,
          sw.z,
          'solar_glaive',
          sw.applyBurn ? 'burn' : undefined,
          sw.burnDps,
          2.6
        );
      }
      if (sw.age >= sw.duration) {
        sw.active = false;
      }
    }

    // Ground Hazard Zones (Magma / Poison / Frozen Zones)
    const hazards = this.projPool.hazards;
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (!h.active) continue;
      h.life -= dt;
      if (h.life <= 0) {
        h.active = false;
        continue;
      }
      h.tickTimer -= dt;
      if (h.tickTimer <= 0) {
        h.tickTimer = STATUS_CONFIG.tickIntervalSec;
        const enemiesInZone = this.enemyPool.grid.queryRadiusInto(h.x, h.z, h.radius, this.queryBufA);
        for (let k = 0; k < enemiesInZone.length; k++) {
          const e = enemiesInZone[k];
          if (!e.active) continue;
          if (h.kind === 'frost') {
            e.chillTimer = Math.max(e.chillTimer, 1.4);
            this.applyDirectDotDamage(e, h.dps * STATUS_CONFIG.tickIntervalSec, 'shock', h.weaponId);
          } else {
            this.applyDirectDotDamage(e, h.dps * STATUS_CONFIG.tickIntervalSec, h.kind === 'magma' ? 'burn' : 'poison', h.weaponId);
          }
        }
      }
    }

    this.projPool.syncRenderMatrices(this.elapsedSeconds);
  }

  private applyDamageToEnemy(
    e: EnemyEntity,
    baseDamage: number,
    critChance: number,
    critMult: number,
    knockback: number,
    srcX: number,
    srcZ: number,
    weaponId: WeaponId,
    dotType?: StatusKind,
    dotDps = 0,
    dotDuration = 0
  ): boolean {
    if (!e.active || (e.isBoss && e.bossEntranceTimer > 0)) return false;

    // Vanguard Bulwark Momentum: bonus close-range damage within closeRangeRadius
    let adjustedBaseDamage = baseDamage;
    if (this.heroId === 'vanguard') {
      const vc = CHARACTER_TRAIT_CONFIG.vanguard;
      if (Math.hypot(e.x - this.px, e.z - this.pz) <= vc.closeRangeRadius) {
        adjustedBaseDamage *= vc.closeRangeDamageMult;
      }
      const heavyRank = this.getPerkRank('brawler_heavy_blades');
      if (heavyRank > 0 && (e.isElite || e.isBoss)) {
        adjustedBaseDamage *= 1 + heavyRank * UPGRADE_DRAFT_CONFIG.perkBalance.brawlerHeavyBlades.bossDmgPerRank;
      }
    }

    // Arcanist Elemental Resonance: +20% elemental status duration
    const effectiveDotDuration =
      dotDuration > 0 && this.heroId === 'arcanist'
        ? dotDuration * (1 + CHARACTER_TRAIT_CONFIG.arcanist.elementalDurationBonus)
        : dotDuration;

    // Conductive Frost perk: Shocked or Chilled foes take bonus opposing-element damage
    const cfRank = this.getPerkRank('conductive_frost');
    if (cfRank > 0) {
      const opposes =
        (weaponId === 'stormcaller' && e.chillTimer > 0) ||
        (weaponId === 'frost_nova' && e.shockTimer > 0);
      if (opposes) {
        adjustedBaseDamage *= 1 + cfRank * UPGRADE_DRAFT_CONFIG.perkBalance.conductiveFrost.bonusDmgPerRank;
      }
    }

    const variance = 0.94 + Math.random() * 0.12;
    const hit = resolveHitPipeline(
      e,
      adjustedBaseDamage,
      critChance,
      critMult,
      knockback,
      srcX,
      srcZ,
      this.stats.dotMultiplier,
      dotType,
      dotDps,
      effectiveDotDuration,
      variance
    );

    const totalHitDmg = hit.finalDamage + hit.comboBonusDamage;
    e.hp -= totalHitDmg;
    e.flashTimer = 0.095;
    e.kbx += hit.knockbackX;
    e.kbz += hit.knockbackZ;

    // Record weapon damage telemetry
    const wState = this.weapons.find((w) => w.id === weaponId);
    if (wState) wState.totalDamage += totalHitDmg;

    // Visual & Audio feedback
    this.floatingText.spawn(
      hit.isCrit ? `${hit.finalDamage}!` : `${hit.finalDamage}`,
      e.x,
      e.isBoss ? 3.5 : 1.75,
      e.z,
      hit.isCrit ? 'crit' : 'normal'
    );
    if (hit.comboTriggered) {
      const cColor =
        hit.comboTriggered === 'thermal_shock'
          ? ELEMENTAL_COMBOS.thermalShock.color
          : hit.comboTriggered === 'toxic_flare'
            ? ELEMENTAL_COMBOS.toxicFlare.color
            : ELEMENTAL_COMBOS.superconduct.color;
      this.floatingText.spawn(`+${hit.comboBonusDamage}`, e.x, 2.35, e.z, 'shock');
      this.particles.emitRing(e.x, e.z, hit.comboTriggered === 'toxic_flare' ? 2.4 : 1.6, cColor, 0.28);

      if (hit.comboTriggered === 'toxic_flare') {
        // Toxic Flare small splash to nearby enemies
        const splash = this.enemyPool.grid.queryRadiusInto(e.x, e.z, ELEMENTAL_COMBOS.toxicFlare.radius, this.queryBufB);
        for (let k = 0; k < splash.length; k++) {
          const sub = splash[k];
          if (sub.active && sub !== e) {
            this.applyDirectDotDamage(sub, hit.comboBonusDamage, 'poison', weaponId);
          }
        }
      }
    }

    this.particles.emitBurst(e.x, 0.9, e.z, hit.isCrit ? '#fbbf24' : '#f8fafc', hit.isCrit ? 7 : 3, 5.5, 0.8, 0.25);
    soundSynth.playHit(hit.isCrit);

    // Relic: Vampiric Fang critical hit heal on cooldown
    if (hit.isCrit && this.hasRelic('vampiric_fang') && this.vampiricFangCooldown <= 0 && this.stats.hp < this.stats.maxHp) {
      const rb = LOOT_ECONOMY_CONFIG.relicBalance;
      const cdMult = this.hasRelic('echo_hourglass') ? rb.echoHourglassCdMult : 1.0;
      this.vampiricFangCooldown = rb.vampiricFangCooldownSec * cdMult;
      this.stats.hp = Math.min(this.stats.maxHp, this.stats.hp + rb.vampiricFangHealFlat);
    }

    // Class Upgrade: Shooter Chain Spark (Crits jump lightning to 1-2 nearby enemies)
    const sparkRank = hit.isCrit ? this.getPerkRank('shooter_chain_spark') : 0;
    if (sparkRank > 0 && this.shooterChainCooldown <= 0) {
      const cs = UPGRADE_DRAFT_CONFIG.perkBalance.shooterChainSpark;
      this.shooterChainCooldown = cs.cooldownSec;
      const jumps = sparkRank >= 3 ? 2 : 1;
      const sparkDmg = (cs.baseDamage + (sparkRank - 1) * cs.damageStep) * this.stats.might;
      const near = this.enemyPool.grid.queryRadiusInto(e.x, e.z, cs.range, this.queryBufB);
      let hitCount = 0;
      for (let k = 0; k < near.length && hitCount < jumps; k++) {
        const other = near[k];
        if (!other.active || other.id === e.id) continue;
        hitCount++;
        this.particles.emitLightning(e.x, 1.0, e.z, other.x, 1.0, other.z, '#c084fc');
        this.applyDirectDotDamage(other, sparkDmg, 'shock', weaponId);
      }
      if (hitCount > 0) soundSynth.playLightning();
    }

    if (e.hp <= 0) {
      this.killEnemy(e, weaponId);
      return true;
    }
    return false;
  }

  private applyDirectDotDamage(
    e: EnemyEntity,
    amount: number,
    style: 'burn' | 'poison' | 'shock',
    weaponId?: WeaponId
  ): void {
    if (!e.active) return;
    const dmg = Math.max(1, Math.round(amount));
    e.hp -= dmg;
    if (weaponId) {
      const wState = this.weapons.find((w) => w.id === weaponId);
      if (wState) wState.totalDamage += dmg;
    }
    this.floatingText.spawn(`${dmg}`, e.x, 1.5, e.z, style);
    if (e.hp <= 0) {
      this.killEnemy(e, weaponId);
    }
  }

  private killEnemy(e: EnemyEntity, killerWeapon?: WeaponId): void {
    if (!e.active) return;
    const ex = e.x;
    const ez = e.z;
    const def = ENEMY_ARCHETYPES[e.archetype];

    // Blight Carrier Volatile Death Explosion + non-overlapping denial pool
    if (def.explodeOnDeath) {
      const blCfg = ENEMY_BEHAVIOR_CONFIG.blight;
      this.particles.emitRing(ex, ez, blCfg.deathBlastRadius, '#a3e635', 0.35);
      this.particles.emitBurst(ex, 0.8, ez, '#bef264', 14, 7.5, 1.1, 0.4);
      if (Math.hypot(this.px - ex, this.pz - ez) <= blCfg.deathBlastRadius) {
        this.damagePlayer(e.contactDamage * 1.1);
      }
      this.enemyPool.trySpawnHazard(
        'blight',
        ex,
        ez,
        blCfg.hazardRadius,
        Math.max(4, e.contactDamage * blCfg.hazardDpsMult),
        blCfg.hazardDurationSec,
        blCfg.minHazardSpacing,
        blCfg.maxActiveBlightZones
      );
    } else {
      this.particles.emitBurst(ex, 0.8, ez, def.color, e.isBoss ? 32 : 9, e.isBoss ? 11 : 6.2, e.isBoss ? 1.5 : 0.95, 0.4);
    }

    // Plague Swarm (evolved Venom Needles) spawns obstacle-safe, capped toxic cloud on kill
    if (killerWeapon === 'venom_needles') {
      const w = this.weapons.find((x) => x.id === 'venom_needles');
      if (w?.evolved) {
        this.projPool.spawnHazard(
          'poison',
          'venom_needles',
          ex,
          ez,
          2.2,
          18 * this.stats.dotMultiplier,
          3.2,
          this.obstacles
        );
      }
    }

    // Class Upgrade: Spiker Toxic Pop (Poisoned enemies burst into capped poison cloud)
    const popRank = this.getPerkRank('spiker_toxic_pop');
    if (popRank > 0 && e.poisonTimer > 0 && this.spikerToxicPopCooldown <= 0) {
      const tp = UPGRADE_DRAFT_CONFIG.perkBalance.spikerToxicPop;
      this.spikerToxicPopCooldown = tp.cooldownSec;
      this.projPool.spawnHazard(
        'poison',
        'venom_needles',
        ex,
        ez,
        tp.radiusBase + (popRank - 1) * tp.radiusStep,
        popRank * tp.dpsPerRank * this.stats.dotMultiplier,
        tp.durationSec,
        this.obstacles
      );
    }

    // Class Upgrade: Pulser Shatter Blast (Slowed enemies explode in icy burst on death)
    const shatterRank = this.getPerkRank('pulser_shatter_blast');
    if (shatterRank > 0 && e.chillTimer > 0 && this.pulserShatterCooldown <= 0) {
      const sb = UPGRADE_DRAFT_CONFIG.perkBalance.pulserShatterBlast;
      this.pulserShatterCooldown = sb.cooldownSec;
      this.particles.emitRing(ex, ez, sb.radius, '#67e8f9', 0.34);
      this.particles.emitBurst(ex, 0.9, ez, '#bae6fd', 10, 7.0, 1.0, 0.34);
      const nearIce = this.enemyPool.grid.queryRadiusInto(ex, ez, sb.radius, this.queryBufB);
      const blastDmg = (sb.baseDamage + (shatterRank - 1) * sb.damageStep) * this.stats.might;
      for (let i = 0; i < nearIce.length; i++) {
        const sub = nearIce[i];
        if (sub.active && sub !== e) {
          this.applyDirectDotDamage(sub, blastDmg, 'shock', killerWeapon || 'frost_nova');
          sub.chillTimer = Math.max(sub.chillTimer, 1.8);
        }
      }
    }

    // Perk: Volatile Ignition (Burning enemies explode on death)
    const viRank = this.getPerkRank('volatile_ignition');
    if (viRank > 0 && e.burnTimer > 0 && this.volatileIgnitionCooldown <= 0 && this.weapons.length > 0) {
      const vi = UPGRADE_DRAFT_CONFIG.perkBalance.volatileIgnition;
      this.volatileIgnitionCooldown = vi.cooldownSec;
      const blastDmg = Math.min(220 * this.stats.might, (vi.baseDamage + e.maxHp * vi.maxHpRatio * viRank) * this.stats.might);
      this.particles.emitRing(ex, ez, vi.radius, '#fb923c', 0.34);
      this.particles.emitBurst(ex, 0.9, ez, '#f97316', 10, 6.5, 1.0, 0.35);
      const nearBurn = this.enemyPool.grid.queryRadiusInto(ex, ez, vi.radius, this.queryBufA);
      const wFallback = killerWeapon || this.weapons[0].id;
      for (let i = 0; i < nearBurn.length; i++) {
        const sub = nearBurn[i];
        if (sub.active && sub !== e) {
          this.applyDamageToEnemy(sub, blastDmg, this.stats.critChance, this.stats.critMultiplier, 6, ex, ez, wFallback);
        }
      }
    }

    // Perk: Pandemic Spread (Poisoned enemies transfer active poison stacks nearby)
    const psRank = this.getPerkRank('pandemic_spread');
    if (psRank > 0 && e.poisonTimer > 0 && e.poisonDps > 0 && this.pandemicSpreadCooldown <= 0) {
      const ps = UPGRADE_DRAFT_CONFIG.perkBalance.pandemicSpread;
      this.pandemicSpreadCooldown = ps.cooldownSec;
      const maxTargets = ps.maxTargets + (psRank - 1);
      const nearPoison = this.enemyPool.grid.queryRadiusInto(ex, ez, ps.radius, this.queryBufB);
      let spreadCount = 0;
      for (let i = 0; i < nearPoison.length && spreadCount < maxTargets; i++) {
        const sub = nearPoison[i];
        if (sub.active && sub !== e) {
          sub.poisonDps = Math.min(e.poisonDps * 1.5, Math.max(sub.poisonDps, e.poisonDps * 0.9));
          sub.poisonTimer = Math.max(sub.poisonTimer, 3.0);
          spreadCount++;
        }
      }
      if (spreadCount > 0) {
        this.particles.emitRing(ex, ez, 2.6, '#84cc16', 0.25);
      }
    }

    this.enemyPool.deactivate(e);
    this.kills++;
    this.spawnDirector.recordKill();

    // Soulbinder Passive: Soul Harvest (summon Spirit Wisps every 8 kills + heal on Elite/Boss kills)
    if (this.heroId === 'soulbinder') {
      const sb = CHARACTER_TRAIT_CONFIG.soulbinder;
      if (this.kills >= this.nextWispKillThreshold) {
        this.nextWispKillThreshold = this.kills + sb.killsPerWisp;
        this.spawnSpiritWisp(sb.wispsPerTrigger);
      }
      if ((e.isElite || e.isBoss) && this.stats.hp < this.stats.maxHp) {
        this.applyMeaningfulHeal(sb.eliteKillHeal, true);
      }
    }

    // Relic: Blood Chalice sustain every N kills
    if (this.hasRelic('blood_chalice') && this.kills >= this.nextBloodChaliceKills) {
      const rb = LOOT_ECONOMY_CONFIG.relicBalance;
      this.nextBloodChaliceKills = this.kills + rb.bloodChaliceKills;
      const heal = Math.max(4, Math.round(this.stats.maxHp * rb.bloodChaliceHealRatio));
      this.applyMeaningfulHeal(heal, true);
    }

    // Clean up boss projectiles/hazards/minions & restore normal pacing smoothly
    if (e.isBoss) {
      this.bossKillCount++;
      const bId = e.bossId || 'dread_warden';
      const bDef = BOSS_ROSTER[bId];
      this.enemyPool.cleanupBossArtifacts((mx, mz) => {
        this.particles.emitBurst(mx, 0.8, mz, bDef.color, 7, 4.5, 0.9, 0.35);
      });
      this.arenaInteractives.resetBossSurge();
      this.resetAdaptiveBossHazards();
      this.bossBerserkSparkTimer = 0;
      this.pendingEchoSlams.length = 0;
      this.spawnDirector.triggerBreathingPeriod(BOSS_SCHEDULE_CONFIG.postBossBreathingDurationSec);

      for (let c = 0; c < bDef.rewards.chests; c++) {
        this.lootPool.spawnChest('boss', ex, ez);
      }
      const shardPacks = 5;
      const perPack = Math.max(1, Math.round(bDef.rewards.soulShards / shardPacks));
      for (let s = 0; s < shardPacks; s++) {
        this.lootPool.spawn('shard', ex, ez, perPack);
      }
      this.lootPool.spawn('gold', ex, ez, 24, 1.5);
      const targetBossXp = Math.max(
        XP_PROGRESSION_CONFIG.bossXpMinFloor,
        Math.round(computeXpToNext(this.level) * XP_PROGRESSION_CONFIG.bossXpRatioOfLevel)
      );
      const clusterCount = XP_PROGRESSION_CONFIG.bossClusterOrbCount;
      const perOrbXp = Math.max(25, Math.round(targetBossXp / clusterCount));
      for (let o = 0; o < clusterCount; o++) {
        this.lootPool.spawn('xp_crimson', ex, ez, perOrbXp, 2.6);
      }
      if (this.stats.hp / Math.max(1, this.stats.maxHp) < 0.85) {
        this.lootPool.spawn('heal', ex, ez, 1, 1.5);
      }
      soundSynth.playExplosion();
      this.particles.emitRing(ex, ez, 9.5, '#fbbf24', 0.65);
      this.addShake(0.55);
      this.showBanner(`BOSS DEFEATED! ${bDef.name.toUpperCase()}`, 2.2);
    } else if (e.isMiniBoss) {
      this.miniBossKillCount++;
      this.enemyPool.cleanupBossArtifacts((mx, mz) => {
        this.particles.emitBurst(mx, 0.8, mz, '#f97316', 6, 4.2, 0.85, 0.3);
      });
      this.arenaInteractives.resetBossSurge();
      this.resetAdaptiveBossHazards();
      this.bossBerserkSparkTimer = 0;
      this.pendingEchoSlams.length = 0;
      const mbRew = ARENA_INTERACTIVE_CONFIG.towers.miniBossRewards;
      const totalXp = Math.max(
        XP_PROGRESSION_CONFIG.miniBossXpMinFloor,
        Math.round(computeXpToNext(this.level) * XP_PROGRESSION_CONFIG.miniBossXpRatioOfLevel)
      );
      const perOrbXp = Math.max(15, Math.round(totalXp / mbRew.xpOrbCount));
      for (let o = 0; o < mbRew.xpOrbCount; o++) {
        this.lootPool.spawn('xp_crimson', ex, ez, perOrbXp, 2.2);
      }
      this.lootPool.spawnChest(mbRew.chestTier, ex, ez);
      for (let s = 0; s < mbRew.shardPacks; s++) {
        this.lootPool.spawn('shard', ex, ez, mbRew.shardsPerPack);
      }
      this.lootPool.spawn('gold', ex, ez, mbRew.coinCount, 1.4);
      if (this.stats.hp / Math.max(1, this.stats.maxHp) < mbRew.medkitHpThreshold) {
        this.lootPool.spawn('heal', ex, ez, 1, 1.3);
      }
      soundSynth.playExplosion();
      this.particles.emitRing(ex, ez, 7.2, '#f97316', 0.55);
      this.particles.emitBurst(ex, 1.2, ez, '#fbbf24', 22, 9, 1.3, 0.5);
      this.addShake(0.4);
      this.showBanner('MINI-BOSS DEFEATED!', 2.4);
    } else if (e.isElite) {
      const threatScaledXp = Math.round(
        e.xpValue * (1 + (this.elapsedSeconds / 60) * XP_PROGRESSION_CONFIG.eliteXpScalePerMinute)
      );
      this.lootPool.spawn('xp_crimson', ex, ez, threatScaledXp, 1.1);
      this.lootPool.spawn('shard', ex, ez, LOOT_ECONOMY_CONFIG.soulShards.eliteDrop);
      this.lootPool.spawn('gold', ex, ez, LOOT_ECONOMY_CONFIG.gold.eliteCoinAmount);

      const pb = LOOT_ECONOMY_CONFIG.potionsAndBuffs;
      const pu = pb.powerUpOrbs;
      const pityMult =
        this.stats.hp / Math.max(1, this.stats.maxHp) < pb.clutchPityHpThreshold
          ? pb.clutchPityDropMult
          : 1.0;

      // Elite Medkit drop roll (independent, capped cleanly by LootPool.maxActiveMedkits)
      if (Math.random() < Math.min(0.75, pb.potionDropChanceElite * pityMult)) {
        this.lootPool.spawn('heal', ex, ez, 1, 0.9);
      }

      const eRoll = Math.random();
      if (eRoll < XP_PROGRESSION_CONFIG.vacuumDrops.eliteKillChance) {
        this.lootPool.spawn('magnet', ex, ez, 1);
      } else if (eRoll < XP_PROGRESSION_CONFIG.vacuumDrops.eliteKillChance + pu.overdrive.dropChanceElite) {
        this.lootPool.spawn('buff_overdrive', ex, ez, 1);
      } else if (
        eRoll <
        XP_PROGRESSION_CONFIG.vacuumDrops.eliteKillChance + pu.overdrive.dropChanceElite + pu.aegis.dropChanceElite
      ) {
        this.lootPool.spawn('buff_aegis', ex, ez, 1);
      } else if (
        eRoll <
        XP_PROGRESSION_CONFIG.vacuumDrops.eliteKillChance +
          pu.overdrive.dropChanceElite +
          pu.aegis.dropChanceElite +
          pu.gold_rush.dropChanceElite
      ) {
        this.lootPool.spawn('buff_gold_rush', ex, ez, 1);
      }

      const chestMult = this.hasRelic('gilded_compass')
        ? LOOT_ECONOMY_CONFIG.relicBalance.gildedCompassChestMult
        : 1.0;
      if (Math.random() < LOOT_ECONOMY_CONFIG.chests.eliteBaseDropChance * chestMult) {
        const tier: ChestTier =
          Math.random() < LOOT_ECONOMY_CONFIG.chests.eliteRareUpgradeChance ? 'rare' : 'common';
        this.lootPool.spawnChest(tier, ex, ez);
      }
    } else {
      const xpType = XP_PROGRESSION_CONFIG.enemyDropTier[e.archetype];
      const normalXpMult = Math.min(
        XP_PROGRESSION_CONFIG.normalXpMaxMult,
        1 + (this.elapsedSeconds / 60) * XP_PROGRESSION_CONFIG.normalXpScalePerMinute
      );
      const scaledNormalXp = Math.max(1, Math.round(e.xpValue * normalXpMult));
      this.lootPool.spawn(xpType, ex, ez, scaledNormalXp);

      // Unified rare drop table (Medkits, Vacuum, Power-Up Orbs, and Gold-capped coins)
      // Anti-farming: basic mobs NEVER drop Gems.
      const goldCfg = LOOT_ECONOMY_CONFIG.gold;
      const pb = LOOT_ECONOMY_CONFIG.potionsAndBuffs;
      const pityMult =
        this.stats.hp / Math.max(1, this.stats.maxHp) < pb.clutchPityHpThreshold
          ? pb.clutchPityDropMult
          : 1.0;
      const normalMedChance = pb.potionDropChanceNormal * pityMult;
      const rushActive = this.hasBuff('gold_rush');
      const coinCap = rushActive
        ? goldCfg.passiveCoinsPerMinuteCap * goldCfg.goldRushDropMult
        : goldCfg.passiveCoinsPerMinuteCap;

      const roll = Math.random();
      if (roll < XP_PROGRESSION_CONFIG.vacuumDrops.normalKillChance) {
        this.lootPool.spawn('magnet', ex, ez, 1);
      } else if (roll < XP_PROGRESSION_CONFIG.vacuumDrops.normalKillChance + normalMedChance) {
        this.lootPool.spawn('heal', ex, ez, 1);
      } else if (roll < 0.045) {
        this.lootPool.spawn('buff_overdrive', ex, ez, 1);
      } else if (roll < 0.05) {
        this.lootPool.spawn('buff_aegis', ex, ez, 1);
      } else if (roll < 0.056) {
        this.lootPool.spawn('buff_gold_rush', ex, ez, 1);
      } else if (roll < 0.056 + LOOT_ECONOMY_CONFIG.chests.normalRareChestChance * (this.hasRelic('gilded_compass') ? 1.5 : 1)) {
        this.lootPool.spawnChest('common', ex, ez);
      } else if (this.passiveGoldThisMinute < coinCap) {
        const isHighTier = e.archetype === 'golem' || e.archetype === 'pyromancer';
        const coinChance =
          (isHighTier ? goldCfg.highTierNormalChance : goldCfg.midTierNormalChance) *
          (rushActive ? goldCfg.goldRushDropMult : 1);
        if (Math.random() < coinChance) {
          const amt = isHighTier ? goldCfg.highTierNormalAmount : goldCfg.midTierNormalAmount;
          this.passiveGoldThisMinute += amt;
          this.lootPool.spawn('gold', ex, ez, amt);
        }
      }
    }
  }

  private updateEnemyDotsAndCollisions(dt: number): void {
    // 1. Tick active DoTs & Player contact collision
    const enemies = this.enemyPool.enemies;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;

      if (e.burnTimer > 0 || e.poisonTimer > 0 || e.shockTimer > 0) {
        e.dotTickTimer -= dt;
        if (e.dotTickTimer <= 0) {
          e.dotTickTimer = STATUS_CONFIG.tickIntervalSec;
          if (e.burnTimer > 0) {
            this.applyDirectDotDamage(e, e.burnDps * STATUS_CONFIG.tickIntervalSec, 'burn', 'meteor_mortar');
            if (!e.active) continue;
          }
          if (e.poisonTimer > 0) {
            this.applyDirectDotDamage(e, e.poisonDps * STATUS_CONFIG.tickIntervalSec, 'poison', 'venom_needles');
            if (!e.active) continue;
          }
          if (e.shockTimer > 0 && e.shockDps > 0) {
            this.applyDirectDotDamage(e, e.shockDps * STATUS_CONFIG.tickIntervalSec, 'shock', 'stormcaller');
            if (!e.active) continue;
          }
        }
      }

      // Player contact damage (skip while Boss is mid-jump high in the air; Boss/Mini-Boss hits pierce shields)
      if (e.bossJumpY > 1.5) continue;
      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const hitDist = e.radius + 0.52;
      if (dx * dx + dz * dz <= hitDist * hitDist) {
        const contactDmg =
          this.heroId === 'vanguard'
            ? e.contactDamage * (1 - CHARACTER_TRAIT_CONFIG.vanguard.contactDamageReduction)
            : e.contactDamage;
        this.damagePlayer(contactDmg, false, e.x, e.z, !!(e.isBoss || e.isMiniBoss));
      }
    }

    // 2. Enemy projectiles hitting player
    const eProjs = this.enemyPool.enemyProjectiles;
    for (let i = 0; i < eProjs.length; i++) {
      const ep = eProjs[i];
      if (!ep.active) continue;
      const dx = this.px - ep.x;
      const dz = this.pz - ep.z;
      const hitRad = ep.radius + 0.55;
      if (dx * dx + dz * dz <= hitRad * hitRad) {
        this.enemyPool.deactivateProjectile(i);
        if (ep.chillsPlayer) {
          this.playerChillTimer = Math.max(this.playerChillTimer, ENEMY_BEHAVIOR_CONFIG.frostmage.chillDurationSec);
          this.particles.emitBurst(this.px, 1.0, this.pz, '#fb7185', 7, 5, 0.9, 0.3);
        }
        this.damagePlayer(ep.damage, false, ep.x, ep.z, !!(ep.fromBoss || ep.kind === 'boss_orb'));
      }
    }
  }

  private damagePlayer(
    rawAmount: number,
    isDotTick = false,
    sourceX?: number,
    sourceZ?: number,
    ignoreShield = false
  ): void {
    if (this.phase !== 'playing') return;
    if (isDotTick ? this.dashTimer > 0 : this.invulnTimer > 0) return;

    const hasShieldCharges = this.hitShieldCharges > 0;
    const hasAutoShield = this.hasRelic('obsidian_ward') && this.obsidianWardTimer <= 0;
    const hasBuffShield = this.hasBuff('aegis') || this.aegisShieldTimer > 0;

    // Regular hits get blocked by Shield Tower charges or Auto Shield; Boss & Mini-Boss attacks pierce all shields
    if (!isDotTick && !ignoreShield && hasShieldCharges) {
      this.hitShieldCharges--;
      this.invulnTimer = PLAYER_SURVIVAL_CONFIG.hurtInvulnSec;
      this.particles.emitRing(this.px, this.pz, 4.4, '#22d3ee', 0.35);
      this.particles.emitBurst(this.px, 1.1, this.pz, '#67e8f9', 10, 6, 0.95, 0.3);
      this.floatingText.spawn('SHIELD BLOCK!', this.px, 2.45, this.pz, 'shock');
      soundSynth.playDash();
      this.emitHud();
      return;
    }

    // Relic: Obsidian Ward completely blocks 1 regular hit every 18s
    if (!isDotTick && !ignoreShield && hasAutoShield) {
      const cdMult = this.hasRelic('echo_hourglass')
        ? LOOT_ECONOMY_CONFIG.relicBalance.echoHourglassCdMult
        : 1.0;
      this.obsidianWardTimer = LOOT_ECONOMY_CONFIG.relicBalance.obsidianWardCooldownSec * cdMult;
      this.invulnTimer = PLAYER_SURVIVAL_CONFIG.hurtInvulnSec;
      this.particles.emitRing(this.px, this.pz, 4.2, '#a855f7', 0.35);
      this.floatingText.spawn('SHIELD BLOCK!', this.px, 2.4, this.pz, 'shock');
      this.emitHud();
      return;
    }

    const aegisPerkMult =
      !ignoreShield && this.aegisShieldTimer > 0
        ? 1 - UPGRADE_DRAFT_CONFIG.perkBalance.aegisWard.drBonus
        : 1;
    const aegisOrbMult =
      !ignoreShield && this.hasBuff('aegis')
        ? 1 - LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.aegis.damageReduction
        : 1;
    const vanguardDrMult =
      this.heroId === 'vanguard' && this.vanguardDrTimer > 0
        ? 1 - CHARACTER_TRAIT_CONFIG.vanguard.postDashDrBonus
        : 1;
    const rawMitigated =
      (rawAmount - (isDotTick ? this.stats.armor * 0.5 : this.stats.armor)) *
      aegisPerkMult *
      aegisOrbMult *
      vanguardDrMult;
    const mitigated = Math.max(isDotTick ? 1 : 2, Math.round(rawMitigated));
    this.stats.hp = Math.max(0, this.stats.hp - mitigated);
    if (mitigated > 0) {
      this.damageVignetteTick++;
    }
    if (!isDotTick) {
      this.invulnTimer = PLAYER_SURVIVAL_CONFIG.hurtInvulnSec;
      this.addShake(ignoreShield ? 0.52 : 0.4);
      this.particles.emitBurst(this.px, 1.0, this.pz, ignoreShield ? '#ff2a3c' : '#f43f5e', 8, 6, 0.9, 0.28);
      if (sourceX !== undefined && sourceZ !== undefined) {
        const kx = this.px - sourceX;
        const kz = this.pz - sourceZ;
        const kLen = Math.hypot(kx, kz);
        if (kLen > 0.01) {
          const kbResist = HEROES[this.heroId].bonuses.knockbackResist;
          const kbSpd = PLAYER_SURVIVAL_CONFIG.hurtKnockbackSpeed * (1 - Math.min(0.6, kbResist));
          this.pvx += (kx / kLen) * kbSpd;
          this.pvz += (kz / kLen) * kbSpd;
        }
      }
      soundSynth.playPlayerHurt();
    }
    if (ignoreShield && (hasShieldCharges || hasAutoShield || hasBuffShield) && this.pierceTextCooldown <= 0) {
      this.pierceTextCooldown = 0.48;
      this.floatingText.spawn('SHIELD PIERCED!', this.px, 2.72, this.pz, 'pierce');
    }
    this.floatingText.spawn(`-${mitigated}`, this.px, 2.2, this.pz, ignoreShield ? 'pierce' : 'burn');

    if (this.stats.hp > 0) {
      // Defense Perk: Thorns Counter-Pulse
      const thornsRank = this.getPerkRank('thorns_pulse');
      if (!isDotTick && thornsRank > 0 && this.thornsPulseCooldown <= 0 && this.weapons.length > 0) {
        const tp = UPGRADE_DRAFT_CONFIG.perkBalance.thornsPulse;
        this.thornsPulseCooldown = tp.cooldownSec;
        const tpDmg = tp.baseDamage * (1 + (thornsRank - 1) * 0.5) * this.stats.might;
        this.particles.emitRing(this.px, this.pz, tp.radius, '#f43f5e', 0.35);
        const nearby = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, tp.radius, this.queryBufA);
        for (let i = 0; i < nearby.length; i++) {
          const target = nearby[i];
          if (target.active) {
            this.applyDamageToEnemy(
              target,
              tpDmg,
              this.stats.critChance,
              this.stats.critMultiplier,
              tp.knockback,
              this.px,
              this.pz,
              this.weapons[0].id
            );
          }
        }
      }

      // Defense Perk: Aegis Second Wind
      const aegisRank = this.getPerkRank('aegis_ward');
      const aw = UPGRADE_DRAFT_CONFIG.perkBalance.aegisWard;
      if (
        aegisRank > 0 &&
        this.aegisWardCooldown <= 0 &&
        this.stats.hp / this.stats.maxHp <= aw.hpThresholdRatio
      ) {
        this.aegisWardCooldown = aw.cooldownSec;
        this.aegisShieldTimer = aw.drDurationSec;
        const healAmt = Math.round(this.stats.maxHp * aw.healRatioPerRank * aegisRank);
        this.applyMeaningfulHeal(healAmt, false);
        this.particles.emitRing(this.px, this.pz, 6.2, '#34d399', 0.45);
        this.floatingText.spawn(`+${healAmt} HP SHIELD!`, this.px, 2.7, this.pz, 'heal');
      }
    }

    if (this.stats.hp <= 0) {
      if (this.stats.revivesLeft > 0) {
        this.stats.revivesLeft--;
        this.stats.hp = Math.round(this.stats.maxHp * 0.55);
        this.invulnTimer = 2.0;
        this.particles.emitRing(this.px, this.pz, 10, '#fbbf24', 0.6);
        this.particles.emitBurst(this.px, 1.0, this.pz, '#fde047', 26, 10, 1.3, 0.55);
        this.showBanner('REVIVED! SECOND CHANCE!', 3.0);
        // Push nearby enemies away
        const nearby = this.enemyPool.grid.queryRadiusInto(this.px, this.pz, 10, this.queryBufA);
        for (const e of nearby) {
          this.applyDamageToEnemy(e, 45 * this.stats.might, 0.5, 2, 18, this.px, this.pz, this.weapons[0].id);
        }
        this.emitHud();
        return;
      }

      this.finishRun(false);
    } else {
      this.emitHud();
    }
  }

  private handleLootPickup(
    type: LootType,
    value: number,
    lx: number,
    lz: number,
    chestTier: ChestTier = 'common'
  ): void {
    switch (type) {
      case 'xp_small':
      case 'xp_med':
      case 'xp_large':
      case 'xp_crimson': {
        this.xpPitchStreak = Math.min(18, this.xpPitchStreak + 1);
        this.xpPitchResetTimer = 0.85;
        soundSynth.playXp(this.xpPitchStreak);
        this.grantXp(value);
        break;
      }
      case 'gold': {
        const gain = this.grantGold(value);
        this.goldOrbsCollected++;
        this.floatingText.spawn(`+${gain} Coins`, lx, 1.8, lz, 'crit');
        soundSynth.playXp(8);
        break;
      }
      case 'shard': {
        const gain = this.grantSoulShards(value);
        this.floatingText.spawn(`+${gain} Gem`, lx, 1.85, lz, 'shock');
        soundSynth.playXp(11);
        break;
      }
      case 'heal': {
        const heal = Math.max(
          15,
          Math.round(this.stats.maxHp * LOOT_ECONOMY_CONFIG.potionsAndBuffs.potionHealMaxHpRatio)
        );
        const healed = this.applyMeaningfulHeal(heal, false);
        this.particles.emitRing(this.px, this.pz, 3.6, '#22c55e', 0.4);
        this.particles.emitBurst(this.px, 1.0, this.pz, '#4ade80', 12, 6, 1.0, 0.35);
        this.floatingText.spawn(`+${healed > 0 ? healed : heal} HP`, this.px, 2.2, this.pz, 'heal');
        soundSynth.playXp(6);
        break;
      }
      case 'magnet': {
        this.lootPool.magnetizeAllXp(this.px, this.pz);
        this.vacuumActiveTimer = Math.max(
          this.vacuumActiveTimer,
          XP_PROGRESSION_CONFIG.magnetPhysics.vacuumDurationBannerSec
        );
        this.particles.emitRing(this.px, this.pz, 12.5, '#22d3ee', 0.55);
        this.particles.emitRing(this.px, this.pz, 6.5, '#cffafe', 0.35);
        this.particles.emitBurst(this.px, 1.0, this.pz, '#22d3ee', 18, 8.5, 1.15, 0.42);
        this.floatingText.spawn('XP MAGNET!', this.px, 2.6, this.pz, 'xp');
        this.showBanner('XP MAGNET — VACUUMING ALL ORBS!', 2.0);
        soundSynth.playLevelUp();
        break;
      }
      case 'buff_overdrive': {
        const cfg = LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.overdrive;
        this.activateTimedBuff(cfg.id, cfg.name, cfg.color, cfg.durationSec);
        break;
      }
      case 'buff_aegis': {
        const cfg = LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.aegis;
        this.activateTimedBuff(cfg.id, cfg.name, cfg.color, cfg.durationSec);
        break;
      }
      case 'buff_gold_rush': {
        const cfg = LOOT_ECONOMY_CONFIG.potionsAndBuffs.powerUpOrbs.gold_rush;
        this.activateTimedBuff(cfg.id, cfg.name, cfg.color, cfg.durationSec);
        break;
      }
      case 'chest': {
        this.particles.emitRing(this.px, this.pz, 5.5, LOOT_ECONOMY_CONFIG.chests.tiers[chestTier].color, 0.45);
        this.pendingChestQueue.push(chestTier);
        break;
      }
    }
  }

  private finishRun(victory: boolean): void {
    if (this.runEnded) return;
    this.runEnded = true;
    this.phase = 'gameover';
    this.frozenSlowTimer = 0;
    this.frozenImmunityTimer = 0;
    this.bossBerserkSparkTimer = 0;
    this.pierceTextCooldown = 0;
    this.pendingEchoSlams.length = 0;
    this.arenaInteractives.resetBossSurge();
    this.resetAdaptiveBossHazards();
    this.playerFrostGroup.visible = false;
    this.cursorReticleGroup.visible = false;
    this.touchMoveX = 0;
    this.touchMoveZ = 0;
    this.keys.clear();

    // Milestone bonus shards from survival time (non-farmable)
    const survivalBonus = Math.floor(this.elapsedSeconds / 30) * 2;
    const totalShards = this.soulShardsEarned + survivalBonus;
    this.soulShardsEarned = totalShards;

    const score = computeArcadeScore({
      kills: this.kills,
      survivalSec: this.elapsedSeconds,
      level: this.level,
      bossesDefeated: this.bossKillCount,
      miniBossesDefeated: this.miniBossKillCount,
    });

    const result: NonNullable<HudSnapshot['runResult']> = {
      victory,
      heroId: this.heroId,
      biomeId: this.biomeId,
      bossesDefeated: this.bossKillCount,
      miniBossesDefeated: this.miniBossKillCount,
      score,
      durationSeconds: this.elapsedSeconds,
      kills: this.kills,
      level: this.level,
      goldEarned: this.goldEarned,
      soulShardsEarned: totalShards,
      chestsOpened: this.chestsOpened,
      relicsCollected: [...this.relics],
      passivesCollected: this.passives.map((p) => ({ ...p })),
      perksCollected: this.perks.map((pk) => ({ ...pk })),
      weaponBreakdown: this.weapons.map((w) => ({
        id: w.id,
        name: w.evolved ? WEAPONS[w.id].evolvedName : WEAPONS[w.id].name,
        damage: w.totalDamage,
        evolved: w.evolved,
      })),
    };

    this.onRunEnd(result);
    this.emitHud(0, result);
  }

  private projectEdgePointer(
    id: string,
    kind: HudPointerTarget['kind'],
    wx: number,
    wz: number,
    label: string,
    color: string
  ): HudPointerTarget | null {
    const vw = Math.max(1, this.mountEl.clientWidth);
    const vh = Math.max(1, this.mountEl.clientHeight);
    const halfW = vw * 0.5;
    const halfH = vh * 0.5;
    const margin = 48;
    this.bossProjVec.set(wx, 1.6, wz).project(this.camera);
    const sx = (this.bossProjVec.x * 0.5 + 0.5) * vw;
    const sy = (-this.bossProjVec.y * 0.5 + 0.5) * vh;
    const behind = this.bossProjVec.z > 1;
    const offScreen =
      behind || sx < margin || sx > vw - margin || sy < margin || sy > vh - margin;
    if (!offScreen) return null;

    let dx = sx - halfW;
    let dy = sy - halfH;
    if (behind) {
      dx = -dx;
      dy = -dy;
    }
    const angleRad = Math.atan2(dy, dx);
    const cos = Math.cos(angleRad);
    const sin = Math.sin(angleRad);
    const maxX = Math.max(1, halfW - margin);
    const maxY = Math.max(1, halfH - margin);
    const tx = Math.abs(cos) > 0.001 ? maxX / Math.abs(cos) : Infinity;
    const ty = Math.abs(sin) > 0.001 ? maxY / Math.abs(sin) : Infinity;
    const clampT = Math.min(tx, ty);
    return {
      id,
      kind,
      label,
      color,
      screenX: halfW + cos * clampT,
      screenY: halfH + sin * clampT,
      angleRad,
      distance: Math.round(Math.hypot(wx - this.px, wz - this.pz)),
      offScreen: true,
    };
  }

  private emitHud(activeEnemies = 0, runResult: HudSnapshot['runResult'] = null): void {
    const rawBoss = this.enemyPool.getActiveBoss();
    const rawMini = this.enemyPool.getActiveMiniBoss();
    const bossVisiblePhase = this.phase !== 'gameover' && this.phase !== 'title';
    const boss = rawBoss && bossVisiblePhase ? rawBoss : null;
    const miniBoss = rawMini && bossVisiblePhase ? rawMini : null;

    const bossPointer =
      boss && this.phase === 'playing'
        ? this.projectEdgePointer('boss_active', 'boss', boss.x, boss.z, 'BOSS', '#ff2a3c')
        : null;
    const miniBossPointer =
      miniBoss && this.phase === 'playing'
        ? this.projectEdgePointer('miniboss_active', 'miniboss', miniBoss.x, miniBoss.z, 'MINI-BOSS', '#f97316')
        : null;

    this.onHudUpdate({
      phase: this.phase,
      hp: Math.ceil(this.stats.hp),
      maxHp: this.stats.maxHp,
      xp: this.xp,
      xpToNext: this.xpToNext,
      level: this.level,
      elapsedSeconds: this.elapsedSeconds,
      kills: this.kills,
      gold: this.gold,
      goldEarned: this.goldEarned,
      soulShardsEarned: this.soulShardsEarned,
      chestsOpened: this.chestsOpened,
      goldOrbsCollected: this.goldOrbsCollected,
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      skipsUsed: this.skipsUsed,
      pendingLevelUps: this.queuedDraftLevels.length,
      vacuumActiveTimer: this.vacuumActiveTimer,
      frozenSlowTimer: this.frozenSlowTimer,
      frozenSlowMaxDuration: ARENA_INTERACTIVE_CONFIG.frozenCircles.slowDurationSec,
      obsidianWardReady: this.hasRelic('obsidian_ward') && this.obsidianWardTimer <= 0,
      dashCooldownRatio: Math.max(0, Math.min(1, this.dashCooldown / Math.max(0.1, this.dashMaxCooldown))),
      dashCooldownRemaining: Math.max(0, this.dashCooldown),
      dashMaxCooldown: this.dashMaxCooldown,
      bossesDefeatedInRun: this.bossKillCount,
      heroId: this.heroId,
      skinId: this.skinId,
      biomeId: this.biomeId,
      activeWisps: this.wisps.filter((w) => w.active).length,
      hitShieldCharges: this.hitShieldCharges,
      towerStatus: this.arenaInteractives.getTowerHudStatus(this.px, this.pz),
      weapons: this.weapons.map((w) => ({ ...w })),
      passives: this.passives.map((p) => ({ ...p })),
      perks: this.perks.map((pk) => ({ ...pk })),
      relics: [...this.relics],
      activeBuffs: this.activeBuffs.map((b) => ({ ...b })),
      activeShrine: this.shrineActive
        ? { remainingSec: this.shrineRemainingSec, totalSec: LOOT_ECONOMY_CONFIG.shrine.activeLifetimeSec }
        : null,
      pointers: this.lootPool.getDirectionalIndicators(
        this.px,
        this.pz,
        this.camera,
        this.mountEl.clientWidth,
        this.mountEl.clientHeight
      ),
      bossPointer,
      miniBossPointer,
      bossPhaseFlashTick: this.bossPhaseFlashTick,
      nextBossLevel: this.bossScheduler.getStateSnapshot().nextBossLevel,
      spawnRatePerSec: this.spawnDirector.computeBudgetPerSec(this.level, this.elapsedSeconds, !!boss),
      miniBoss: miniBoss
        ? {
            name: miniBoss.miniBossName || 'Tower Champion',
            hp: Math.max(0, miniBoss.hp),
            maxHp: miniBoss.maxHp,
            phase: miniBoss.bossPhase,
            phaseThresholds: BOSS_SCHEDULE_CONFIG.phaseThresholds,
            isEnraged: miniBoss.hp / Math.max(1, miniBoss.maxHp) <= 0.5,
            isBerserk: miniBoss.bossPhase === 3,
            activeRogueWindow:
              miniBoss.bossPhase === 3 && miniBoss.bossActiveRogueIdx >= 0
                ? {
                    startPct: miniBoss.bossRogueWindows[miniBoss.bossActiveRogueIdx].startPct,
                    endPct: miniBoss.bossRogueWindows[miniBoss.bossActiveRogueIdx].endPct,
                  }
                : null,
            isAttacking: miniBoss.bossTelegraphTimer > 0 || miniBoss.actionKind === 'mini_dash',
          }
        : null,
      boss: boss
        ? (() => {
            const bId = boss.bossId || 'dread_warden';
            const bDef = BOSS_ROSTER[bId];
            return {
              id: bId,
              name: bDef.name,
              element: bDef.element,
              color: bDef.color,
              hp: Math.max(0, boss.hp),
              maxHp: boss.maxHp,
              phase: boss.bossPhase,
              phaseThresholds: BOSS_SCHEDULE_CONFIG.phaseThresholds,
              isEnraged: boss.hp / Math.max(1, boss.maxHp) <= 0.5,
              isBerserk: boss.bossPhase === 3,
              activeRogueWindow:
                boss.bossPhase === 3 && boss.bossActiveRogueIdx >= 0
                  ? {
                      startPct: boss.bossRogueWindows[boss.bossActiveRogueIdx].startPct,
                      endPct: boss.bossRogueWindows[boss.bossActiveRogueIdx].endPct,
                    }
                  : null,
              isEntering: boss.bossEntranceTimer > 0,
            };
          })()
        : null,
      bannerText: this.bannerText,
      fps: this.currentFps,
      activeEnemies,
      levelUpChoices: this.levelUpChoices,
      levelUpTitle: this.levelUpTitle,
      chestReveal: this.chestReveal,
      shrineOffers: this.shrineOffers.map((o) => ({ ...o })),
      damageVignetteTick: this.damageVignetteTick,
      healVignetteTick: this.healVignetteTick,
      showOnboardingHint: this.showOnboardingHint && this.phase === 'playing',
      firstLevelUpSessionHint: !this.hasCompletedFirstLevelUpInSession,
      runResult,
    });
  }

  private updateWorldCallouts(): void {
    this.worldCallouts.beginFrame();
    const bobOffset = Math.sin(this.elapsedSeconds * 3.5) * 0.1;

    // 1. Explosive Detonator Crystals within proximity -> [DASH] DETONATE
    const crystalRangeSq = 10.5 * 10.5;
    for (let i = 0; i < this.arenaInteractives.crystals.length; i++) {
      const c = this.arenaInteractives.crystals[i];
      if (!c.active || c.armed) continue;
      const dx = c.x - this.px;
      const dz = c.z - this.pz;
      if (dx * dx + dz * dz <= crystalRangeSq) {
        this.worldCallouts.show('crystal', c.x, 2.25 + bobOffset, c.z);
      }
    }

    // 2. Ready Ley-Line Speed Pads within proximity -> SPEED BOOST
    const padRangeSq = 9.0 * 9.0;
    for (let i = 0; i < this.arenaInteractives.speedPads.length; i++) {
      const p = this.arenaInteractives.speedPads[i];
      if (p.cooldown > 0) continue;
      const dx = p.x - this.px;
      const dz = p.z - this.pz;
      if (dx * dx + dz * dz <= padRangeSq) {
        this.worldCallouts.show('speed_pad', p.x, 1.45 + bobOffset, p.z);
      }
    }

    // 3. Uncollected XP Magnets within proximity -> XP MAGNET
    const magRangeSq = 12.0 * 12.0;
    for (let i = 0; i < this.lootPool.items.length; i++) {
      const it = this.lootPool.items[i];
      if (!it.active || it.type !== 'magnet') continue;
      const dx = it.x - this.px;
      const dz = it.z - this.pz;
      if (dx * dx + dz * dz <= magRangeSq) {
        this.worldCallouts.show('magnet', it.x, 1.75 + bobOffset, it.z);
      }
    }

    // 4. Chargeable Map Towers within proximity (Idle prompt vs Active CHARGING XX% vs BOSS ACTIVE)
    const towerRangeSq = 13.5 * 13.5;
    for (let i = 0; i < this.arenaInteractives.towers.length; i++) {
      const t = this.arenaInteractives.towers[i];
      if (!t.active || t.spent) continue;
      const dx = t.x - this.px;
      const dz = t.z - this.pz;
      if (dx * dx + dz * dz <= towerRangeSq) {
        const yPos = 4.65 + bobOffset;
        if (t.locked) {
          this.worldCallouts.show('tower_locked', t.x, yPos, t.z);
        } else if (t.insideRing && t.chargeProgress > 0.01) {
          const borderHex =
            t.kind === 'heal'
              ? '#22c55e'
              : t.kind === 'power'
                ? '#facc15'
                : t.kind === 'shield'
                  ? '#22d3ee'
                  : '#f97316';
          this.worldCallouts.showCharging(t.chargeProgress * 100, borderHex, t.x, yPos, t.z);
        } else {
          const calloutKind =
            t.kind === 'heal'
              ? 'tower_heal'
              : t.kind === 'power'
                ? 'tower_power'
                : t.kind === 'shield'
                  ? 'tower_shield'
                  : 'tower_miniboss';
          this.worldCallouts.show(calloutKind, t.x, yPos, t.z);
        }
      }
    }

    this.worldCallouts.endFrame();
  }

  /**
   * Draws a compact full-arena [-72, 72] tactical minimap directly onto an HTML5 Canvas
   * without pushing per-frame entity arrays through React state.
   */
  renderMinimap(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const pad = 4;
    const innerW = Math.max(1, width - pad * 2);
    const innerH = Math.max(1, height - pad * 2);
    const worldSpan = ARENA_HALF_SIZE * 2;
    const toX = (wx: number) => pad + ((wx + ARENA_HALF_SIZE) / worldSpan) * innerW;
    const toY = (wz: number) => pad + ((wz + ARENA_HALF_SIZE) / worldSpan) * innerH;
    const scale = innerW / worldSpan;

    ctx.clearRect(0, 0, width, height);

    // Translucent dark-glass background & biome border
    const biome = BIOMES[this.biomeId];
    ctx.fillStyle = 'rgba(7, 11, 24, 0.82)';
    ctx.fillRect(0, 0, width, height);

    // Subtle 4x4 tactical grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g = 1; g < 4; g++) {
      const gx = pad + (innerW * g) / 4;
      const gy = pad + (innerH * g) / 4;
      ctx.moveTo(gx, pad);
      ctx.lineTo(gx, height - pad);
      ctx.moveTo(pad, gy);
      ctx.lineTo(width - pad, gy);
    }
    ctx.stroke();

    // Central Runic Plaza landmark circle
    const cx = toX(0);
    const cy = toY(0);
    ctx.strokeStyle = `${biome.accentColor}44`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(4, 11 * scale), 0, Math.PI * 2);
    ctx.stroke();

    // Outer arena border
    ctx.strokeStyle = `${biome.accentColor}88`;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(pad, pad, innerW, innerH);

    // Static obstacles (muted silhouettes)
    ctx.fillStyle = 'rgba(100, 116, 139, 0.36)';
    for (let i = 0; i < this.obstacles.length; i++) {
      const obs = this.obstacles[i];
      ctx.beginPath();
      ctx.arc(toX(obs.x), toY(obs.z), Math.max(1.5, obs.radius * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Fire Circles (faint orange hazard rings)
    const fireCircles = this.arenaInteractives.fireCircles;
    for (let i = 0; i < fireCircles.length; i++) {
      const fc = fireCircles[i];
      if (!fc.active) continue;
      ctx.strokeStyle = fc.stage === 'burning' ? 'rgba(249, 115, 22, 0.78)' : 'rgba(249, 115, 22, 0.42)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(toX(fc.x), toY(fc.z), Math.max(2.5, fc.radius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Active Frozen Circles (small icy-violet rings distinct from orange Fire Circles & cyan Shield Towers)
    const frozenCircles = this.arenaInteractives.frozenCircles;
    for (let i = 0; i < frozenCircles.length; i++) {
      const fr = frozenCircles[i];
      if (!fr.active) continue;
      ctx.strokeStyle = fr.stage === 'burst' ? '#c084fc' : 'rgba(192, 132, 252, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(toX(fr.x), toY(fr.z), Math.max(2.5, fr.radius * scale), 0, Math.PI * 2);
      ctx.stroke();
    }

    // Regular Enemies (subtle faint micro-dots drawn below Towers & Bosses so beacon markers pop cleanly)
    const enemies = this.enemyPool.enemies;
    let activeMainBoss: EnemyEntity | null = null;
    let activeMiniBoss: EnemyEntity | null = null;

    ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active) continue;
      if (e.isBoss && !e.isMiniBoss) {
        activeMainBoss = e;
        continue;
      }
      if (e.isMiniBoss) {
        activeMiniBoss = e;
        continue;
      }
      if (e.isElite) continue;
      ctx.fillRect(toX(e.x) - 0.85, toY(e.z) - 0.85, 1.7, 1.7);
    }

    ctx.fillStyle = '#fb923c';
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.active || !e.isElite || e.isBoss || e.isMiniBoss) continue;
      ctx.beginPath();
      ctx.arc(toX(e.x), toY(e.z), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Active Good Towers (Green Heal, Gold Power, Cyan Shield) & Bad/Mini-Boss Towers (Pulsing Crimson Red)
    const nowPulse = 0.82 + Math.sin(this.elapsedSeconds * 5.8) * 0.2;
    const towers = this.arenaInteractives.towers;
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      if (!t.active || t.spent) continue;
      const tx = toX(t.x);
      const ty = toY(t.z);
      const ringR = Math.max(4.8, 4.5 * scale);

      if (t.kind === 'miniboss') {
        if (t.locked) {
          ctx.strokeStyle = 'rgba(153, 27, 27, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(tx, ty, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(127, 29, 29, 0.8)';
          ctx.beginPath();
          ctx.moveTo(tx, ty - 3.8);
          ctx.lineTo(tx + 3.4, ty + 3.0);
          ctx.lineTo(tx - 3.4, ty + 3.0);
          ctx.closePath();
          ctx.fill();
        } else {
          // Pulsing crimson warning ring + bold red triangle beacon
          ctx.strokeStyle = 'rgba(255, 42, 60, 0.9)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(tx, ty, ringR * (0.94 + Math.sin(this.elapsedSeconds * 7) * 0.14), 0, Math.PI * 2);
          ctx.stroke();

          const triR = 4.6 * nowPulse;
          ctx.fillStyle = '#ff2a3c';
          ctx.strokeStyle = '#fecdd3';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(tx, ty - triR);
          ctx.lineTo(tx + triR * 0.92, ty + triR * 0.78);
          ctx.lineTo(tx - triR * 0.92, ty + triR * 0.78);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else {
        const col = t.kind === 'heal' ? '#22c55e' : t.kind === 'power' ? '#facc15' : '#22d3ee';
        ctx.fillStyle = `${col}28`;
        ctx.beginPath();
        ctx.arc(tx, ty, ringR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = col;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(tx, ty, ringR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = col;
        if (t.kind === 'heal') {
          ctx.fillRect(tx - 2.8, ty - 0.9, 5.6, 1.8);
          ctx.fillRect(tx - 0.9, ty - 2.8, 1.8, 5.6);
        } else if (t.kind === 'power') {
          ctx.beginPath();
          ctx.moveTo(tx, ty - 3.2);
          ctx.lineTo(tx + 3.2, ty);
          ctx.lineTo(tx, ty + 3.2);
          ctx.lineTo(tx - 3.2, ty);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(tx, ty, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Field Shrine (Gold square/star)
    if (this.shrineActive) {
      const sx = toX(this.shrineX);
      const sy = toY(this.shrineZ);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(sx - 3.2, sy - 3.2, 6.4, 6.4);
    }

    // Ground Medkits (+ green cross) & Treasure Chests (Gold diamond/star)
    const lootItems = this.lootPool.items;
    for (let i = 0; i < lootItems.length; i++) {
      const it = lootItems[i];
      if (!it.active) continue;
      if (it.type === 'heal') {
        const hx = toX(it.x);
        const hy = toY(it.z);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(hx - 2.8, hy - 1.0, 5.6, 2.0);
        ctx.fillRect(hx - 1.0, hy - 2.8, 2.0, 5.6);
      } else if (it.type === 'chest') {
        const chx = toX(it.x);
        const chy = toY(it.z);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(chx - 2.8, chy - 2.8, 5.6, 5.6);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.9;
        ctx.strokeRect(chx - 2.8, chy - 2.8, 5.6, 5.6);
      }
    }

    // Active Mini-Boss (pulsing orange-red diamond)
    if (activeMiniBoss) {
      const mx = toX(activeMiniBoss.x);
      const my = toY(activeMiniBoss.z);
      const r = 4.6 * nowPulse;
      ctx.fillStyle = '#f97316';
      ctx.strokeStyle = '#ffedd5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mx, my - r);
      ctx.lineTo(mx + r, my);
      ctx.lineTo(mx, my + r);
      ctx.lineTo(mx - r, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Active Main Boss (large pulsing crimson diamond/skull marker)
    if (activeMainBoss) {
      const bx = toX(activeMainBoss.x);
      const by = toY(activeMainBoss.z);
      const r = 6.2 * nowPulse;
      ctx.fillStyle = '#ff2a3c';
      ctx.strokeStyle = '#fecdd3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx, by - r);
      ctx.lineTo(bx + r, by);
      ctx.lineTo(bx, by + r);
      ctx.lineTo(bx - r, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 1.3, by - 1.3, 2.6, 2.6);
    }

    // Player (bright white/cyan directional arrow aligned with heading)
    const px = toX(this.px);
    const py = toY(this.pz);
    const fx = Math.sin(this.playerYaw);
    const fy = Math.cos(this.playerYaw);
    const rx = fy;
    const ry = -fx;

    ctx.fillStyle = '#67e8f9';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px + fx * 5.2, py + fy * 5.2);
    ctx.lineTo(px - fx * 3.4 + rx * 3.5, py - fy * 3.4 + ry * 3.5);
    ctx.lineTo(px - fx * 1.6, py - fy * 1.6);
    ctx.lineTo(px - fx * 3.4 - rx * 3.5, py - fy * 3.4 - ry * 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    window.visualViewport?.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('pointerdown', this.handleGlobalPointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('mousedown', this.handleMouseDown);
    window.removeEventListener('blur', this.handleBlur);
    this.floatingText.dispose();
    this.worldCallouts.dispose();
    this.lootPool.dispose();
    this.arenaInteractives.dispose();
    this.arenaWorld.dispose();
    disposeHeroGroup(this.heroMesh);
    this.wispMesh.geometry.dispose();
    (this.wispMesh.material as THREE.Material).dispose();
    this.playerAuraMesh.geometry.dispose();
    this.playerAuraMat.dispose();
    this.scene.remove(this.playerFrostGroup);
    disposeHeroGroup(this.playerFrostGroup);
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
