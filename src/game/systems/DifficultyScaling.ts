import { BOSS_SCHEDULE_CONFIG } from '../data/bosses';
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
      scale: 1.0,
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
