import { BIOMES } from '../data/biomes';
import { BOSS_SCHEDULE_CONFIG } from '../data/bosses';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { BiomeId, EnemyArchetypeId } from '../types';
import { computeEnemyScaling } from './DifficultyScaling';

export type WavePhase = 'buildup' | 'surge' | 'breathing';

export interface WaveComposition {
  id: string;
  label: string;
  weights: Partial<Record<EnemyArchetypeId, number>>;
}

export interface SpawnDirectorConfig {
  hardMaxPopulation: number;
  minSpawnDistance: number;
  maxSpawnDistance: number;
  arenaHalfSize: number;
  baseBudgetPerSec: number;
  budgetPerLevel: number;
  budgetLevelExponent: number;
  budgetPerMinute: number;
  post45sBudgetBonus: number;
  post120sBudgetBonus: number;
  maxBankedBudgetMultiplier: number;
  buildupDurationSec: number;
  surgeDurationSec: number;
  breathingDurationSec: number;
  surgeBudgetMultiplier: number;
  breathingBudgetMultiplier: number;
  eliteUnlockLevel: number;
  eliteUnlockTimeSec: number;
  eliteBaseCooldownSec: number;
  eliteMinCooldownSec: number;
  eliteMaxCap: number;
  eliteCostMultiplier: number;
  performanceMinMult: number;
  performanceMaxMult: number;
}

export const DEFAULT_SPAWN_CONFIG: SpawnDirectorConfig = {
  hardMaxPopulation: 125,
  minSpawnDistance: 19,
  maxSpawnDistance: 28,
  arenaHalfSize: 72,
  baseBudgetPerSec: 1.12,
  budgetPerLevel: 0.24,
  budgetLevelExponent: 0.85,
  budgetPerMinute: 0.72,
  post45sBudgetBonus: 0.18,
  post120sBudgetBonus: 0.22,
  maxBankedBudgetMultiplier: 4.5,
  buildupDurationSec: 15,
  surgeDurationSec: 9,
  breathingDurationSec: 6,
  surgeBudgetMultiplier: 1.32,
  breathingBudgetMultiplier: 0.28,
  eliteUnlockLevel: 3,
  eliteUnlockTimeSec: 50,
  eliteBaseCooldownSec: 19,
  eliteMinCooldownSec: 12,
  eliteMaxCap: 4,
  eliteCostMultiplier: 3.5,
  performanceMinMult: 0.88,
  performanceMaxMult: 1.15,
};

export const WAVE_COMPOSITIONS: WaveComposition[] = [
  {
    id: 'swarm_skirmish',
    label: 'Fast Horde',
    weights: { imp: 55, stalker: 35, blight: 10 },
  },
  {
    id: 'artillery_screen',
    label: 'Shooter Pack',
    weights: { imp: 40, golem: 22, spitter: 22, frostmage: 16 },
  },
  {
    id: 'flank_ambush',
    label: 'Ambush Wave',
    weights: { stalker: 45, imp: 25, blight: 20, frostmage: 10 },
  },
  {
    id: 'armored_vanguard',
    label: 'Heavy Squad',
    weights: { golem: 34, imp: 32, blight: 18, pyromancer: 16 },
  },
  {
    id: 'mixed_siege',
    label: 'Mixed Swarm',
    weights: { imp: 21, stalker: 20, golem: 15, blight: 13, spitter: 9, frostmage: 8, pyromancer: 12 },
  },
];

export interface SpawnInstruction {
  archetype: EnemyArchetypeId;
  x: number;
  z: number;
  hpMult: number;
  speedMult: number;
  dmgMult: number;
  isElite: boolean;
  isBoss: boolean;
}

export interface DirectorInput {
  dt: number;
  elapsedSeconds: number;
  playerLevel: number;
  playerHpRatio: number;
  playerX: number;
  playerZ: number;
  activePopulation: number;
  activeElites: number;
  hasActiveBoss: boolean;
  biomeId?: BiomeId;
}

export interface DirectorTickResult {
  spawns: SpawnInstruction[];
  phaseChangedTo: WavePhase | null;
  compositionLabel: string;
  currentBudgetPerSec: number;
}

const REGULAR_ARCHETYPES: EnemyArchetypeId[] = [
  'imp',
  'stalker',
  'spitter',
  'frostmage',
  'blight',
  'golem',
  'pyromancer',
];

export class SpawnDirector {
  private readonly cfg: SpawnDirectorConfig;
  private budget = 0;
  private phase: WavePhase = 'buildup';
  private phaseTimer = 0;
  private activeComposition: WaveComposition = WAVE_COMPOSITIONS[0];
  private spawnTickTimer = 0;
  private currentBiomeId: BiomeId = 'sunken_ruins';

  // Independent elite tracking
  private eliteCooldown = 20;

  // Sustained performance tracking (smoothed EMA)
  private recentKills = 0;
  private perfSampleTimer = 0;
  private emaKillsPerSec = 0.5;
  private performanceMult = 1.0;

  constructor(config: Partial<SpawnDirectorConfig> = {}) {
    this.cfg = { ...DEFAULT_SPAWN_CONFIG, ...config };
    this.reset();
  }

  reset(): void {
    this.budget = 2.5;
    this.phase = 'buildup';
    this.phaseTimer = this.cfg.buildupDurationSec;
    this.activeComposition = WAVE_COMPOSITIONS[0];
    this.spawnTickTimer = 0.35;
    this.eliteCooldown = 20;
    this.recentKills = 0;
    this.perfSampleTimer = 0;
    this.emaKillsPerSec = 0.5;
    this.performanceMult = 1.0;
  }

  recordKill(): void {
    this.recentKills++;
  }

  triggerBreathingPeriod(durationSec = this.cfg.breathingDurationSec): void {
    this.phase = 'breathing';
    this.phaseTimer = durationSec;
  }

  getPhase(): WavePhase {
    return this.phase;
  }

  getConfig(): Readonly<SpawnDirectorConfig> {
    return this.cfg;
  }

  setHardMaxPopulation(cap: number): void {
    this.cfg.hardMaxPopulation = Math.max(20, Math.round(cap));
  }

  getSoftPopulationCap(level: number, elapsedSeconds: number): number {
    const mins = elapsedSeconds / 60;
    const soft = Math.round(24 + level * 9 + mins * 8);
    return Math.min(this.cfg.hardMaxPopulation, soft);
  }

  /**
   * Computes current threat budget generated per second.
   */
  computeBudgetPerSec(level: number, elapsedSeconds: number, hasActiveBoss = false): number {
    const mins = elapsedSeconds / 60;
    const levelGrowth = Math.pow(Math.max(0, level - 1), this.cfg.budgetLevelExponent) * this.cfg.budgetPerLevel;
    const ramp45 =
      elapsedSeconds > 45
        ? Math.min(1, (elapsedSeconds - 45) / 45) * this.cfg.post45sBudgetBonus
        : 0;
    const ramp120 =
      elapsedSeconds > 120
        ? Math.min(1, (elapsedSeconds - 120) / 60) * this.cfg.post120sBudgetBonus
        : 0;
    const baseIncome =
      (this.cfg.baseBudgetPerSec + levelGrowth + mins * this.cfg.budgetPerMinute) * (1 + ramp45 + ramp120);

    const phaseMult =
      this.phase === 'surge'
        ? this.cfg.surgeBudgetMultiplier
        : this.phase === 'breathing'
          ? this.cfg.breathingBudgetMultiplier
          : 1.0;

    const bossThrottle = hasActiveBoss ? BOSS_SCHEDULE_CONFIG.spawnDirectorBossBudgetMult : 1.0;
    return baseIncome * phaseMult * this.performanceMult * bossThrottle;
  }

  /**
   * Returns enemy types unlocked progressively by both level and survival time.
   */
  getUnlockedArchetypes(level: number, elapsedSeconds: number): EnemyArchetypeId[] {
    const unlocked: EnemyArchetypeId[] = [];
    for (let i = 0; i < REGULAR_ARCHETYPES.length; i++) {
      const id = REGULAR_ARCHETYPES[i];
      const def = ENEMY_ARCHETYPES[id];
      const levelMet = level >= def.unlockLevel && elapsedSeconds >= def.unlockTimeSeconds * 0.55;
      const timeFallbackMet = elapsedSeconds >= def.unlockTimeSeconds * 1.25;
      if (id === 'imp' || levelMet || timeFallbackMet) {
        unlocked.push(id);
      }
    }
    return unlocked;
  }

  update(input: DirectorInput): DirectorTickResult {
    const {
      dt,
      elapsedSeconds,
      playerLevel,
      playerHpRatio,
      playerX,
      playerZ,
      activePopulation,
      activeElites,
      hasActiveBoss,
      biomeId,
    } = input;
    if (biomeId) this.currentBiomeId = biomeId;

    const spawns: SpawnInstruction[] = [];
    let phaseChangedTo: WavePhase | null = null;
    const mins = elapsedSeconds / 60;

    // 1. Update sustained performance EMA every 2 seconds (never aggressive)
    this.perfSampleTimer += dt;
    if (this.perfSampleTimer >= 2.0) {
      const sampleRate = this.recentKills / this.perfSampleTimer;
      this.recentKills = 0;
      this.perfSampleTimer = 0;
      this.emaKillsPerSec = this.emaKillsPerSec * 0.86 + sampleRate * 0.14;

      const expectedKillRate = Math.max(0.4, this.computeBudgetPerSec(playerLevel, elapsedSeconds, false) * 0.62);
      const efficiency = this.emaKillsPerSec / expectedKillRate;
      let targetMult = 1.0 + (efficiency - 1.0) * 0.11;
      if (playerHpRatio < 0.4) {
        targetMult -= (0.4 - playerHpRatio) * 0.25;
      }
      this.performanceMult = Math.max(
        this.cfg.performanceMinMult,
        Math.min(this.cfg.performanceMaxMult, targetMult)
      );
    }

    // 2. Wave phase state machine (buildup -> surge -> breathing -> buildup)
    this.phaseTimer -= dt;
    if (this.phaseTimer <= 0) {
      if (this.phase === 'buildup') {
        this.phase = 'surge';
        this.phaseTimer = this.cfg.surgeDurationSec;
        this.activeComposition = this.pickComposition(playerLevel, elapsedSeconds);
      } else if (this.phase === 'surge') {
        this.phase = 'breathing';
        this.phaseTimer = this.cfg.breathingDurationSec;
      } else {
        this.phase = 'buildup';
        this.phaseTimer = this.cfg.buildupDurationSec;
        this.activeComposition = this.pickComposition(playerLevel, elapsedSeconds);
      }
      phaseChangedTo = this.phase;
    }

    // 3. Central additive stat multipliers for normal and elite tiers
    const normalScale = computeEnemyScaling(playerLevel, elapsedSeconds, 'normal');

    // 4. Budget accumulation (throttled during boss encounters for fight readability)
    const budgetPerSec = this.computeBudgetPerSec(playerLevel, elapsedSeconds, hasActiveBoss);
    const maxBank = Math.max(4, budgetPerSec * this.cfg.maxBankedBudgetMultiplier);
    this.budget = Math.min(maxBank, this.budget + budgetPerSec * dt);

    if (this.eliteCooldown > 0 && !hasActiveBoss) {
      this.eliteCooldown = Math.max(0, this.eliteCooldown - dt);
    }

    // 5. Spend budget in paced spawn batches respecting hard cap (150), soft cap, & boss focus cap
    const basePopCap = Math.min(
      this.cfg.hardMaxPopulation,
      this.getSoftPopulationCap(playerLevel, elapsedSeconds)
    );
    const popCap = hasActiveBoss
      ? Math.min(basePopCap, BOSS_SCHEDULE_CONFIG.bossFightMaxRegularMobs)
      : basePopCap;
    let projectedPop = activePopulation;

    this.spawnTickTimer -= dt;
    if (this.spawnTickTimer > 0 || projectedPop >= popCap) {
      return {
        spawns,
        phaseChangedTo,
        compositionLabel: this.activeComposition.label,
        currentBudgetPerSec: budgetPerSec,
      };
    }

    // Pacing interval between spawn clusters
    this.spawnTickTimer = hasActiveBoss
      ? 2.15
      : this.phase === 'breathing'
        ? 1.45
        : this.phase === 'surge'
          ? 0.55
          : 0.78;

    const unlocked = this.getUnlockedArchetypes(playerLevel, elapsedSeconds);
    const clusterAngle = Math.random() * Math.PI * 2;
    const maxSpawnsPerTick = hasActiveBoss
      ? 2
      : this.phase === 'breathing'
        ? 2
        : this.phase === 'surge'
          ? 7
          : 5;
    let spawnedThisTick = 0;

    // Independent Elite check (paused during boss fights so boss remains the centerpiece)
    const maxElitesAllowed = Math.min(
      this.cfg.eliteMaxCap,
      1 + Math.floor(playerLevel / 3)
    );
    if (
      !hasActiveBoss &&
      playerLevel >= this.cfg.eliteUnlockLevel &&
      elapsedSeconds >= this.cfg.eliteUnlockTimeSec &&
      activeElites < maxElitesAllowed &&
      this.eliteCooldown <= 0 &&
      projectedPop < popCap &&
      this.phase !== 'breathing'
    ) {
      const elitePick = this.pickFromComposition(unlocked);
      const eliteCost = ENEMY_ARCHETYPES[elitePick].spawnCost * this.cfg.eliteCostMultiplier;
      if (this.budget >= eliteCost) {
        this.budget -= eliteCost;
        const eliteScale = computeEnemyScaling(playerLevel, elapsedSeconds, 'elite');
        const pos = this.findSafeSpawnPoint(playerX, playerZ, clusterAngle + (Math.random() - 0.5) * 0.5);
        spawns.push({
          archetype: elitePick,
          x: pos.x,
          z: pos.z,
          hpMult: eliteScale.hpMult,
          speedMult: eliteScale.speedMult,
          dmgMult: eliteScale.dmgMult,
          isElite: true,
          isBoss: false,
        });
        projectedPop++;
        spawnedThisTick++;
        this.eliteCooldown = Math.max(
          this.cfg.eliteMinCooldownSec,
          this.cfg.eliteBaseCooldownSec - mins * 0.7
        );
      }
    }

    // Regular budget spending
    while (spawnedThisTick < maxSpawnsPerTick && projectedPop < popCap && this.budget >= 1) {
      const arch = this.pickAffordableArchetype(unlocked, this.budget);
      if (!arch) break;
      const cost = ENEMY_ARCHETYPES[arch].spawnCost;
      this.budget -= cost;

      const flankOffset = (spawnedThisTick % 3) * 0.95 + (Math.random() - 0.5) * 0.65;
      const pos = this.findSafeSpawnPoint(playerX, playerZ, clusterAngle + flankOffset);
      spawns.push({
        archetype: arch,
        x: pos.x,
        z: pos.z,
        hpMult: normalScale.hpMult,
        speedMult: normalScale.speedMult,
        dmgMult: normalScale.dmgMult,
        isElite: false,
        isBoss: false,
      });
      projectedPop++;
      spawnedThisTick++;
    }

    return {
      spawns,
      phaseChangedTo,
      compositionLabel: this.activeComposition.label,
      currentBudgetPerSec: budgetPerSec,
    };
  }

  private pickComposition(level: number, elapsedSeconds: number): WaveComposition {
    const unlocked = new Set(this.getUnlockedArchetypes(level, elapsedSeconds));
    const compatible = WAVE_COMPOSITIONS.filter((comp) => {
      let matchCount = 0;
      for (const key of Object.keys(comp.weights) as EnemyArchetypeId[]) {
        if (unlocked.has(key)) matchCount++;
      }
      return matchCount >= 2 || unlocked.size === 1;
    });
    const pool = compatible.length > 0 ? compatible : WAVE_COMPOSITIONS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private pickFromComposition(unlocked: EnemyArchetypeId[]): EnemyArchetypeId {
    const weights = this.activeComposition.weights;
    const biomeBias = BIOMES[this.currentBiomeId].spawnWeightBias;
    let totalWeight = 0;
    for (let i = 0; i < unlocked.length; i++) {
      const id = unlocked[i];
      totalWeight += (weights[id] ?? 6) * (biomeBias[id] ?? 1.0);
    }

    let roll = Math.random() * totalWeight;
    for (let i = 0; i < unlocked.length; i++) {
      const id = unlocked[i];
      roll -= (weights[id] ?? 6) * (biomeBias[id] ?? 1.0);
      if (roll <= 0) return id;
    }
    return unlocked[0];
  }

  private pickAffordableArchetype(
    unlocked: EnemyArchetypeId[],
    availableBudget: number
  ): EnemyArchetypeId | null {
    const affordable = unlocked.filter((id) => ENEMY_ARCHETYPES[id].spawnCost <= availableBudget);
    if (affordable.length === 0) return null;
    return this.pickFromComposition(affordable);
  }

  /**
   * Finds a spawn coordinate inside arena bounds that strictly respects minSpawnDistance.
   */
  private findSafeSpawnPoint(
    playerX: number,
    playerZ: number,
    preferredAngle: number
  ): { x: number; z: number } {
    const minD = this.cfg.minSpawnDistance;
    const maxD = this.cfg.maxSpawnDistance;
    const bound = this.cfg.arenaHalfSize - 1.5;

    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = preferredAngle + (attempt === 0 ? 0 : (attempt * Math.PI) / 6);
      const dist = minD + Math.random() * (maxD - minD);
      const cx = Math.max(-bound, Math.min(bound, playerX + Math.cos(angle) * dist));
      const cz = Math.max(-bound, Math.min(bound, playerZ + Math.sin(angle) * dist));
      if (Math.hypot(cx - playerX, cz - playerZ) >= minD) {
        return { x: cx, z: cz };
      }
    }

    // Fallback: spawn toward the arena center / opposite quadrant from the player
    const toCenterAngle = Math.atan2(-playerZ, -playerX) + (Math.random() - 0.5) * 0.6;
    const fx = Math.max(-bound, Math.min(bound, playerX + Math.cos(toCenterAngle) * (minD + 2)));
    const fz = Math.max(-bound, Math.min(bound, playerZ + Math.sin(toCenterAngle) * (minD + 2)));
    return { x: fx, z: fz };
  }
}
