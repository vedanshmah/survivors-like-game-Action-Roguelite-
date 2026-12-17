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

export interface BossScheduleConfig {
  bossLevelInterval: number; // Major boss spawns every N player levels (e.g. Lv 10, 20, 30...)
  phaseThresholds: [number, number]; // [Phase 2 threshold, Phase 3 Enrage threshold]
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
  bossLevelInterval: 10,
  phaseThresholds: [0.65, 0.3],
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
    name: 'Dread Warden',
    element: 'Dark',
    title: 'Abyssal Executioner',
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
    name: 'Void Monarch',
    element: 'Void',
    title: 'Sovereign of the Rift',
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
    name: 'Frost Titan',
    element: 'Ice',
    title: 'Glacial Behemoth',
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
    name: 'Infernal Colossus',
    element: 'Fire',
    title: 'Cataclysm Forge',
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
    name: 'Soul Devourer',
    element: 'Souls',
    title: 'Harvester of Echoes',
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
