import { BOSS_ORDER, BOSS_ROSTER, BOSS_SCHEDULE_CONFIG } from '../data/bosses';
import { ENEMY_ARCHETYPES } from '../data/enemies';
import { EnemyArchetypeId } from '../types';

export type EnemyTier = 'normal' | 'elite' | 'boss';

export interface DifficultyScalingConfig {
  hp: {
    perLevel: number;
    perMinute: number;
  };
  damage: {
    perLevel: number;
    perMinute: number;
  };
  speed: {
    perLevel: number;
    perMinute: number;
    maxMultiplier: number;
  };
  tiers: {
    normal: {
      hpMult: number;
      damageMult: number;
      speedAdd: number;
      xpMult: number;
      scale: number;
    };
    elite: {
      hpMult: number;
      damageMult: number;
      speedAdd: number;
      xpMult: number;
      scale: number;
    };
    boss: {
      hpMult: number;
      damageMult: number;
      speedAdd: number;
      xpMult: number;
      scale: number;
      perEncounterHpAdd: number;
      perEncounterDmgAdd: number;
    };
  };
}

/**
 * Single source of truth for all enemy stat scaling across levels, survival time,
 * and enemy tiers (normal, elite, boss). Uses additive progression to prevent
 * runaway exponential difficulty spikes.
 */
export const DIFFICULTY_SCALING_CONFIG: DifficultyScalingConfig = {
  hp: {
    perLevel: 0.09,  // +9% per player level
    perMinute: 0.12, // +12% per minute survived
  },
  damage: {
    perLevel: 0.06,  // +6% per player level
    perMinute: 0.08, // +8% per minute survived
  },
  speed: {
    perLevel: 0.015, // +1.5% per player level
    perMinute: 0.01,  // +1% per minute survived
    maxMultiplier: 1.35,
  },
  tiers: {
    normal: {
      hpMult: 1.0,
      damageMult: 1.0,
      speedAdd: 0.0,
      xpMult: 1.0,
      scale: 1.0,
    },
    elite: {
      hpMult: 2.6,
      damageMult: 1.25,
      speedAdd: 0.08,
      xpMult: 3.5,
      scale: 1.38,
    },
    boss: {
      hpMult: 1.0,
      damageMult: 1.0,
      speedAdd: 0.0,
      xpMult: 1.0,
      scale: 1.55,
      perEncounterHpAdd: 0.18,  // +18% additive HP per subsequent boss
      perEncounterDmgAdd: 0.08, // +8% additive damage per subsequent boss
    },
  },
};

export interface ScaledMultipliers {
  hpMult: number;
  dmgMult: number;
  speedMult: number;
}

export interface ComputedEnemyStats {
  hp: number;
  damage: number;
  speed: number;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
}

/**
 * Computes additive scaling multipliers from player level and survival time.
 * `bossEncounterIndex` is 0 for the 1st boss, 1 for the 2nd, etc.
 */
export function computeEnemyScaling(
  playerLevel: number,
  elapsedSeconds: number,
  tier: EnemyTier = 'normal',
  bossEncounterIndex = 0,
  cfg: DifficultyScalingConfig = DIFFICULTY_SCALING_CONFIG
): ScaledMultipliers {
  const levelOffset = Math.max(0, playerLevel - 1);
  const mins = Math.max(0, elapsedSeconds) / 60;

  // Additive base progression
  const baseHpMult = 1 + levelOffset * cfg.hp.perLevel + mins * cfg.hp.perMinute;
  const baseDmgMult = 1 + levelOffset * cfg.damage.perLevel + mins * cfg.damage.perMinute;
  const baseSpeedMult = 1 + levelOffset * cfg.speed.perLevel + mins * cfg.speed.perMinute;

  if (tier === 'elite') {
    const t = cfg.tiers.elite;
    return {
      hpMult: baseHpMult * t.hpMult,
      dmgMult: baseDmgMult * t.damageMult,
      speedMult: Math.min(cfg.speed.maxMultiplier, baseSpeedMult + t.speedAdd),
    };
  }

  if (tier === 'boss') {
    const t = cfg.tiers.boss;
    const enc = Math.max(0, bossEncounterIndex);
    return {
      hpMult: (baseHpMult + enc * t.perEncounterHpAdd) * t.hpMult,
      dmgMult: (baseDmgMult + enc * t.perEncounterDmgAdd) * t.damageMult,
      speedMult: Math.min(cfg.speed.maxMultiplier, baseSpeedMult + t.speedAdd),
    };
  }

  return {
    hpMult: baseHpMult,
    dmgMult: baseDmgMult,
    speedMult: Math.min(cfg.speed.maxMultiplier, baseSpeedMult),
  };
}

/**
 * Additive, time-based boss scaling with a bounded player DPS/progression adjustment
 * so bosses stay tense without turning into exponential damage sponges.
 */
export function computeBossScaling(
  elapsedSeconds: number,
  playerDpsFactor: number,
  encounterIndex = 0,
  cfg: DifficultyScalingConfig = DIFFICULTY_SCALING_CONFIG
): ScaledMultipliers {
  const mins = Math.max(0, elapsedSeconds) / 60;
  const enc = Math.max(0, encounterIndex);
  const boundedDps = Math.max(
    BOSS_SCHEDULE_CONFIG.bossDpsScaleMin,
    Math.min(BOSS_SCHEDULE_CONFIG.bossDpsScaleMax, playerDpsFactor)
  );

  // Large additive HP pool so Major Bosses sustain 2-3 level-ups without inflating boss attack damage
  const hpBase = 1 + mins * 0.16 + enc * 0.35;
  const dmgBase = 1 + mins * 0.05 + enc * 0.05;
  const spdBase = 1 + mins * 0.01 + enc * 0.012;

  return {
    hpMult: hpBase * boundedDps,
    dmgMult: dmgBase,
    speedMult: Math.min(cfg.speed.maxMultiplier, spdBase),
  };
}

/**
 * Resolves final concrete HP, damage, and speed for a specific enemy archetype.
 */
export function resolveEnemyStats(
  archetype: EnemyArchetypeId,
  playerLevel: number,
  elapsedSeconds: number,
  tier: EnemyTier = 'normal',
  bossEncounterIndex = 0,
  cfg: DifficultyScalingConfig = DIFFICULTY_SCALING_CONFIG
): ComputedEnemyStats {
  const def = ENEMY_ARCHETYPES[archetype];
  const mults = computeEnemyScaling(playerLevel, elapsedSeconds, tier, bossEncounterIndex, cfg);
  return {
    hp: Math.round(def.baseHp * mults.hpMult),
    damage: Math.round(def.contactDamage * mults.dmgMult),
    speed: Number((def.baseSpeed * mults.speedMult).toFixed(2)),
    ...mults,
  };
}

/**
 * Centralized Mini-Boss bracket scaling configuration.
 * Evaluates Main Boss milestones (Lv 10, Lv 20, Lv 30, ...) using `computeBossScaling`
 * and interpolates Mini-Boss HP and Damage strictly inside the player's current 10-level bracket.
 */
export const MINI_BOSS_SCALING_CONFIG = {
  benchmarkMinutesPerBracket: 3.5,
  preBossBracket: {
    hpRatioStart: 0.55,
    hpRatioEnd: 0.65,
    dmgRatioStart: 0.75,
    dmgRatioEnd: 0.80,
  },
  betweenBossBracket: {
    tStart: 0.35,
    tEnd: 0.70,
  },
  scale: 1.18,
  baseRadius: 0.94,
  baseSpeed: 3.35,
};

export interface MilestoneBossStats {
  milestoneLevel: number;
  hp: number;
  damage: number;
}

export interface ComputedMiniBossStats {
  hp: number;
  damage: number;
  speed: number;
  radius: number;
  scale: number;
  bracket: number;
  lowerMilestone: MilestoneBossStats;
  upperMilestone: MilestoneBossStats | null;
}

/**
 * Evaluates concrete Main Boss HP and Damage at 10-level milestones (10, 20, 30, ...),
 * using the centralized `computeBossScaling` formula and monotonic upper-loop clamping.
 */
export function computeMainBossMilestoneStats(
  milestoneLevel: number,
  playerDpsFactor = 1.25
): MilestoneBossStats {
  const mCount = Math.max(1, Math.round(milestoneLevel / 10));
  let prevHp = 0;
  let prevDmg = 0;
  let hp = 0;
  let damage = 0;

  for (let m = 1; m <= mCount; m++) {
    const encIdx = m - 1;
    const bossId = BOSS_ORDER[encIdx % BOSS_ORDER.length];
    const def = BOSS_ROSTER[bossId];
    const secs = m * MINI_BOSS_SCALING_CONFIG.benchmarkMinutesPerBracket * 60;
    const scale = computeBossScaling(secs, playerDpsFactor, encIdx);
    hp = Math.max(prevHp > 0 ? Math.round(prevHp * 1.35) : 0, Math.round(def.baseHp * scale.hpMult));
    damage = Math.max(prevDmg > 0 ? prevDmg + 2 : 0, Math.round(def.baseDamage * scale.dmgMult));
    prevHp = hp;
    prevDmg = damage;
  }

  return {
    milestoneLevel: mCount * 10,
    hp,
    damage,
  };
}

/**
 * Computes Mini-Boss HP, Damage, and Speed strictly within the player's 10-level bracket:
 * - Lv 1–9: scales smoothly 55%–65% of Lv 10 Boss HP and 75%–80% of Lv 10 Boss Damage.
 * - Lv 10k..10k+9 (k >= 1): interpolates strictly between bossStat(10k) and bossStat(10(k+1))
 *   with t = 0.35 -> 0.70.
 */
export function computeMiniBossStats(
  playerLevel: number,
  playerDpsFactor = 1.25,
  elapsedSeconds = 0
): ComputedMiniBossStats {
  const mb = MINI_BOSS_SCALING_CONFIG;
  const lv = Math.max(1, Math.floor(playerLevel));
  const k = Math.floor(lv / 10);

  if (k === 0) {
    const lv10Boss = computeMainBossMilestoneStats(10, playerDpsFactor);
    const u = Math.max(0, Math.min(1, (lv - 1) / 8));
    const hpRatio = mb.preBossBracket.hpRatioStart + (mb.preBossBracket.hpRatioEnd - mb.preBossBracket.hpRatioStart) * u;
    const dmgRatio = mb.preBossBracket.dmgRatioStart + (mb.preBossBracket.dmgRatioEnd - mb.preBossBracket.dmgRatioStart) * u;

    const hp = Math.round(lv10Boss.hp * hpRatio);
    const damage = Math.round(lv10Boss.damage * dmgRatio);
    const speedMult = Math.min(1.25, 1 + elapsedSeconds / 60 * 0.015);
    return {
      hp,
      damage,
      speed: Number((mb.baseSpeed * speedMult).toFixed(2)),
      radius: Number((mb.baseRadius * mb.scale).toFixed(2)),
      scale: mb.scale,
      bracket: 0,
      lowerMilestone: lv10Boss,
      upperMilestone: null,
    };
  }

  const lowerLevel = 10 * k;
  const upperLevel = 10 * (k + 1);
  const lowerBoss = computeMainBossMilestoneStats(lowerLevel, playerDpsFactor);
  const upperBoss = computeMainBossMilestoneStats(upperLevel, playerDpsFactor);

  const bracketProgress = Math.max(0, Math.min(1, (lv - lowerLevel) / 9));
  const t = mb.betweenBossBracket.tStart + (mb.betweenBossBracket.tEnd - mb.betweenBossBracket.tStart) * bracketProgress;

  const hp = Math.round(lowerBoss.hp + (upperBoss.hp - lowerBoss.hp) * t);
  const damage = Math.round(lowerBoss.damage + (upperBoss.damage - lowerBoss.damage) * t);
  const speedMult = Math.min(1.28, 1 + Math.min(k, 4) * 0.04);

  return {
    hp,
    damage,
    speed: Number((mb.baseSpeed * speedMult).toFixed(2)),
    radius: Number((mb.baseRadius * mb.scale).toFixed(2)),
    scale: mb.scale,
    bracket: k,
    lowerMilestone: lowerBoss,
    upperMilestone: upperBoss,
  };
}
