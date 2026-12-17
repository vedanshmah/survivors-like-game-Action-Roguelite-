import { EnemyArchetypeId } from '../types';

export interface EnemyArchetypeDef {
  id: EnemyArchetypeId;
  name: string;
  spawnCost: number;
  unlockLevel: number;
  unlockTimeSeconds: number;
  baseHp: number;
  baseSpeed: number;
  contactDamage: number;
  radius: number;
  knockbackResist: number;
  xpValue: number;
  color: string;
  accentColor: string;
  isRanged?: boolean;
  explodeOnDeath?: boolean;
  isBoss?: boolean;
}

export const ENEMY_ARCHETYPES: Record<EnemyArchetypeId, EnemyArchetypeDef> = {
  imp: {
    id: 'imp',
    name: 'Crimson Imp',
    spawnCost: 1,
    unlockLevel: 1,
    unlockTimeSeconds: 0,
    baseHp: 26,
    baseSpeed: 4.5,
    contactDamage: 9,
    radius: 0.52,
    knockbackResist: 0.1,
    xpValue: 5,
    color: '#ef4444',
    accentColor: '#fda4af',
  },
  stalker: {
    id: 'stalker',
    name: 'Shadow Stalker',
    spawnCost: 1.5,
    unlockLevel: 1,
    unlockTimeSeconds: 18,
    baseHp: 38,
    baseSpeed: 5.6,
    contactDamage: 12,
    radius: 0.58,
    knockbackResist: 0.2,
    xpValue: 8,
    color: '#6366f1',
    accentColor: '#22d3ee',
  },
  spitter: {
    id: 'spitter',
    name: 'Void Spitter',
    spawnCost: 2,
    unlockLevel: 2,
    unlockTimeSeconds: 35,
    baseHp: 46,
    baseSpeed: 3.4,
    contactDamage: 11,
    radius: 0.64,
    knockbackResist: 0.25,
    xpValue: 12,
    color: '#a855f7',
    accentColor: '#f0abfc',
    isRanged: true,
  },
  frostmage: {
    id: 'frostmage',
    name: 'Frostweaver',
    spawnCost: 2,
    unlockLevel: 3,
    unlockTimeSeconds: 55,
    baseHp: 54,
    baseSpeed: 3.25,
    contactDamage: 12,
    radius: 0.66,
    knockbackResist: 0.3,
    xpValue: 14,
    color: '#38bdf8',
    accentColor: '#e0f2fe',
    isRanged: true,
  },
  blight: {
    id: 'blight',
    name: 'Blight Carrier',
    spawnCost: 2.5,
    unlockLevel: 4,
    unlockTimeSeconds: 80,
    baseHp: 62,
    baseSpeed: 3.9,
    contactDamage: 13,
    radius: 0.74,
    knockbackResist: 0.35,
    xpValue: 15,
    color: '#84cc16',
    accentColor: '#bef264',
    explodeOnDeath: true,
  },
  golem: {
    id: 'golem',
    name: 'Obsidian Bruiser',
    spawnCost: 3,
    unlockLevel: 5,
    unlockTimeSeconds: 105,
    baseHp: 135,
    baseSpeed: 2.85,
    contactDamage: 18,
    radius: 0.96,
    knockbackResist: 0.78,
    xpValue: 22,
    color: '#d97706',
    accentColor: '#fde047',
  },
  pyromancer: {
    id: 'pyromancer',
    name: 'Solar Pyromancer',
    spawnCost: 3,
    unlockLevel: 6,
    unlockTimeSeconds: 130,
    baseHp: 58,
    baseSpeed: 3.15,
    contactDamage: 15,
    radius: 0.68,
    knockbackResist: 0.32,
    xpValue: 20,
    color: '#f97316',
    accentColor: '#fde047',
    isRanged: true,
  },
  warden: {
    id: 'warden',
    name: 'Dread Warden',
    spawnCost: 20,
    unlockLevel: 3,
    unlockTimeSeconds: 95,
    baseHp: 980,
    baseSpeed: 3.45,
    contactDamage: 24,
    radius: 1.58,
    knockbackResist: 0.92,
    xpValue: 140,
    color: '#be123c',
    accentColor: '#fbbf24',
    isBoss: true,
  },
};
