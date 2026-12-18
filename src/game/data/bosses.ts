import { BossId } from '../types';

export interface BossDefinition {
  id: BossId;
  name: string;
  element: 'Dark' | 'Void' | 'Ice' | 'Fire' | 'Souls';
  title: string;
  color: string;
  accentColor: string;
  minLevelGate: number;
  scheduledTimeSec: number;
  baseHp: number;
  baseSpeed: number;
  baseDamage: number;
  radius: number;
  abilityCooldownSec: number;
  telegraphSec: number;
  enrageCooldownMult: number;
  enrageSpeedAdd: number;
  rewards: {
    xpBurst: number;
    soulShards: number;
    chests: number;
  };
}

export interface RogueWindow {
  startPct: number;
  endPct: number;
  completed: boolean;
}

export interface BossScheduleConfig {
  bossLevelInterval: number; // Major boss spawns every N player levels
  phaseThresholds: number[]; // Visible notch on HP bar (50% ENRAGED only; Rogue windows are hidden)
  minCooldownBetweenBossesSec: number;
  repeatIntervalAfterRosterSec: number;
  entranceDurationSec: number;
  minSpawnDistance: number;
  maxSpawnDistance: number;
  spawnDirectorBossBudgetMult: number;
  bossFightMaxRegularMobs: number;
  postBossBreathingDurationSec: number;
  bossDpsScaleMin: number;
  bossDpsScaleMax: number;
}

export const BOSS_SCHEDULE_CONFIG: BossScheduleConfig = {
  bossLevelInterval: 6,
  phaseThresholds: [0.5],
  minCooldownBetweenBossesSec: 12,
  repeatIntervalAfterRosterSec: 120,
  entranceDurationSec: 1.4,
  minSpawnDistance: 21,
  maxSpawnDistance: 27,
  spawnDirectorBossBudgetMult: 0.22,
  bossFightMaxRegularMobs: 24,
  postBossBreathingDurationSec: 6.0,
  bossDpsScaleMin: 0.9,
  bossDpsScaleMax: 1.95,
};

export interface BossRagePhaseMultipliers {
  damageMult: number;
  speedMult: number;
  cooldownMult: number;
  telegraphMult: number;
  recoverySec: number;
  spiralTickSec: number;
  windupMoveScale: number;
  fireCircleRateMult: number;
  frozenCircleRateMult: number;
  fireExtraCap: number;
  frozenExtraCap: number;
}

export interface BossRageConfig {
  boss: Record<1 | 2 | 3, BossRagePhaseMultipliers>;
  miniBoss: Record<1 | 2 | 3, BossRagePhaseMultipliers>;
}

/**
 * Centralized two-tier rage escalation for Main Bosses and Mini-Bosses.
 * Multipliers are always evaluated relative to spawn baseline stats so jumping
 * straight across thresholds (e.g., 55% -> 8% HP) never double-stacks.
 */
export const BOSS_RAGE_CONFIG: BossRageConfig = {
  boss: {
    1: {
      damageMult: 1.0,
      speedMult: 1.0,
      cooldownMult: 1.0,
      telegraphMult: 1.0,
      recoverySec: 0.45,
      spiralTickSec: 0.22,
      windupMoveScale: 0.24,
      fireCircleRateMult: 1.0,
      frozenCircleRateMult: 1.0,
      fireExtraCap: 0,
      frozenExtraCap: 0,
    },
    2: {
      // Phase 2 — ENRAGED (<= 50% HP): ~1.7x faster attacks + flanking pressure
      damageMult: 1.28,
      speedMult: 1.18,
      cooldownMult: 0.56,
      telegraphMult: 0.76,
      recoverySec: 0.24,
      spiralTickSec: 0.15,
      windupMoveScale: 0.36,
      fireCircleRateMult: 1.25,
      frozenCircleRateMult: 1.25,
      fireExtraCap: 0,
      frozenExtraCap: 0,
    },
    3: {
      // Phase 3 — BERSERK (<= 10% HP): 2.0x speed, ~2.6x+ attack cadence & chaos AI
      damageMult: 1.68,
      speedMult: 2.0,
      cooldownMult: 0.36,
      telegraphMult: 0.46,
      recoverySec: 0.12,
      spiralTickSec: 0.1,
      windupMoveScale: 0.52,
      fireCircleRateMult: 2.4,
      frozenCircleRateMult: 2.35,
      fireExtraCap: 2,
      frozenExtraCap: 1,
    },
  },
  miniBoss: {
    1: {
      damageMult: 1.0,
      speedMult: 1.0,
      cooldownMult: 1.0,
      telegraphMult: 1.0,
      recoverySec: 0.45,
      spiralTickSec: 0.22,
      windupMoveScale: 0.24,
      fireCircleRateMult: 1.0,
      frozenCircleRateMult: 1.0,
      fireExtraCap: 0,
      frozenExtraCap: 0,
    },
    2: {
      // Phase 2 — ENRAGED (<= 50% HP)
      damageMult: 1.2,
      speedMult: 1.15,
      cooldownMult: 0.58,
      telegraphMult: 0.78,
      recoverySec: 0.26,
      spiralTickSec: 0.15,
      windupMoveScale: 0.34,
      fireCircleRateMult: 1.2,
      frozenCircleRateMult: 1.2,
      fireExtraCap: 0,
      frozenExtraCap: 0,
    },
    3: {
      // Phase 3 — BERSERK (<= 10% HP): 1.85x speed, frantic attacks & chaos AI
      damageMult: 1.5,
      speedMult: 1.85,
      cooldownMult: 0.38,
      telegraphMult: 0.5,
      recoverySec: 0.14,
      spiralTickSec: 0.11,
      windupMoveScale: 0.48,
      fireCircleRateMult: 1.85,
      frozenCircleRateMult: 1.8,
      fireExtraCap: 2,
      frozenExtraCap: 1,
    },
  },
};

export interface AdaptiveBossHazardsConfig {
  windowSize: number;
  easeOffHitThreshold: number;
  restoreHitThreshold: number;
  reliefSpawnRateMultiplier: number;
  normalSpawnRateMultiplier: number;
}

/**
 * Invisible rolling 5-circle hysteresis pacing during active Boss / Mini-Boss fights.
 * Eases Fire & Frozen Circle spawn rate by ~38% if the player is frozen >= 3/5 times,
 * and restores 1.0x rate only after a full 5-circle window with <= 1 hit.
 */
export const ADAPTIVE_BOSS_HAZARDS: AdaptiveBossHazardsConfig = {
  windowSize: 5,
  easeOffHitThreshold: 3,
  restoreHitThreshold: 1,
  reliefSpawnRateMultiplier: 0.62,
  normalSpawnRateMultiplier: 1.0,
};

/**
 * Rolls 2 hidden Rogue/Berserk HP windows for a Main Boss separated by a 40-45% calm gap:
 * - Window 1: [65%-85%] -> [55%-75%] (10% HP span)
 * - Calm Gap: 40%-45%
 * - Window 2: [10%-35%] -> [0%-25%] (10% HP span)
 */
export function rollMainBossRogueWindows(): RogueWindow[] {
  const w1Start = 0.65 + Math.random() * 0.2;
  const w1End = +(w1Start - 0.1).toFixed(4);
  const calmGap = 0.4 + Math.random() * 0.05;
  const w2Start = +(w1End - calmGap).toFixed(4);
  const w2End = +Math.max(0, w2Start - 0.1).toFixed(4);
  return [
    { startPct: +w1Start.toFixed(4), endPct: w1End, completed: false },
    { startPct: w2Start, endPct: w2End, completed: false },
  ];
}

/**
 * Rolls 1 hidden Rogue/Berserk HP window for a Mini-Boss:
 * - Window 1: [30%-75%] -> 12% HP duration
 */
export function rollMiniBossRogueWindows(): RogueWindow[] {
  const w1Start = 0.3 + Math.random() * 0.45;
  const w1End = +Math.max(0, w1Start - 0.12).toFixed(4);
  return [{ startPct: +w1Start.toFixed(4), endPct: w1End, completed: false }];
}

export const BOSS_BERSERK_AI_CONFIG = {
  safeArenaLimit: 70, // Keep leaps & cut-off spots strictly inside [-70, 70]
  minTelegraphFloorSec: 0.38, // Readable snap telegraph floor even at Phase 3
  enragedFlankLeadSec: 0.5,
  enragedFlankAngleRad: 0.42,
  modeSwitchMinSec: 0.5,
  modeSwitchMaxSec: 1.1,
  jukeAngleMinRad: 0.78, // ~45 deg
  jukeAngleMaxRad: 1.48, // ~85 deg
  // Front-Intercept Cut-Off Burst (Anti-Kiting)
  cutoffCooldownSec: 2.1,
  cutoffTelegraphSec: 0.2,
  cutoffDurationSec: 0.46,
  cutoffSpeedMultBoss: 3.5,
  cutoffSpeedMultMini: 3.25,
  cutoffLeadDistMin: 6.0,
  cutoffLeadDistMax: 9.5,
  cutoffMinPlayerSpeed: 0.85,
  // 3D Parabolic Jump / Leap Slam
  jumpCooldownMainSec: 3.4,
  jumpCooldownMiniSec: 3.8,
  jumpWindupSec: 0.28,
  jumpAirDurationSec: 0.72,
  jumpPeakYMain: 6.6,
  jumpPeakYMini: 5.6,
  jumpSlamRadiusMain: 5.4,
  jumpSlamRadiusMini: 4.4,
  jumpSlamDmgMult: 1.32,
  jumpLeadTimeSec: 0.45,
} as const;

export const BOSS_ORDER: BossId[] = [
  'dread_warden',
  'void_monarch',
  'frost_titan',
  'infernal_colossus',
  'soul_devourer',
];

export const BOSS_ROSTER: Record<BossId, BossDefinition> = {
  dread_warden: {
    id: 'dread_warden',
    name: 'Heavy Knight',
    element: 'Dark',
    title: 'Melee Boss',
    color: '#be123c',
    accentColor: '#fbbf24',
    minLevelGate: 2,
    scheduledTimeSec: 90, // 1:30
    baseHp: 13500,
    baseSpeed: 3.25,
    baseDamage: 20,
    radius: 1.58,
    abilityCooldownSec: 3.6,
    telegraphSec: 0.95,
    enrageCooldownMult: 0.72,
    enrageSpeedAdd: 0.1,
    rewards: {
      xpBurst: 150,
      soulShards: 16,
      chests: 1,
    },
  },
  void_monarch: {
    id: 'void_monarch',
    name: 'Portal Boss',
    element: 'Void',
    title: 'Bullet Boss',
    color: '#a855f7',
    accentColor: '#f0abfc',
    minLevelGate: 4,
    scheduledTimeSec: 195, // 3:15
    baseHp: 21000,
    baseSpeed: 3.05,
    baseDamage: 19,
    radius: 1.5,
    abilityCooldownSec: 3.2,
    telegraphSec: 0.85,
    enrageCooldownMult: 0.7,
    enrageSpeedAdd: 0.08,
    rewards: {
      xpBurst: 210,
      soulShards: 22,
      chests: 1,
    },
  },
  frost_titan: {
    id: 'frost_titan',
    name: 'Ice Giant',
    element: 'Ice',
    title: 'Freeze Boss',
    color: '#38bdf8',
    accentColor: '#e0f2fe',
    minLevelGate: 6,
    scheduledTimeSec: 305, // 5:05
    baseHp: 29000,
    baseSpeed: 2.9,
    baseDamage: 20,
    radius: 1.72,
    abilityCooldownSec: 3.5,
    telegraphSec: 0.95,
    enrageCooldownMult: 0.74,
    enrageSpeedAdd: 0.09,
    rewards: {
      xpBurst: 270,
      soulShards: 28,
      chests: 1,
    },
  },
  infernal_colossus: {
    id: 'infernal_colossus',
    name: 'Fire Giant',
    element: 'Fire',
    title: 'Fire Boss',
    color: '#f97316',
    accentColor: '#fde047',
    minLevelGate: 8,
    scheduledTimeSec: 420, // 7:00
    baseHp: 38000,
    baseSpeed: 3.05,
    baseDamage: 22,
    radius: 1.7,
    abilityCooldownSec: 3.4,
    telegraphSec: 1.05,
    enrageCooldownMult: 0.72,
    enrageSpeedAdd: 0.1,
    rewards: {
      xpBurst: 340,
      soulShards: 35,
      chests: 1,
    },
  },
  soul_devourer: {
    id: 'soul_devourer',
    name: 'Swarm Master',
    element: 'Souls',
    title: 'Summoner Boss',
    color: '#2dd4bf',
    accentColor: '#99f6e4',
    minLevelGate: 10,
    scheduledTimeSec: 530, // 8:50
    baseHp: 46000,
    baseSpeed: 3.2,
    baseDamage: 23,
    radius: 1.65,
    abilityCooldownSec: 3.3,
    telegraphSec: 0.9,
    enrageCooldownMult: 0.7,
    enrageSpeedAdd: 0.11,
    rewards: {
      xpBurst: 420,
      soulShards: 45,
      chests: 1,
    },
  },
};
