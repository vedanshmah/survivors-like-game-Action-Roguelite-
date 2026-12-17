import { BIOMES } from './biomes';
import { HEROES, META_UPGRADES } from './catalog';
import { BiomeId, HeroId, HudSnapshot, MetaState } from '../types';

export const META_STORAGE_VERSION = 2;
export const STORAGE_KEY = 'aether_survivors_3d_meta_v2';
const LEGACY_STORAGE_KEY_V1 = 'aether_survivors_3d_meta_v1';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function getDefaultMetaState(): MetaState {
  return {
    version: META_STORAGE_VERSION,
    soulShards: 0,
    unlockedHeroes: ['vanguard', 'arcanist'],
    selectedHero: 'arcanist',
    unlockedBiomes: ['sunken_ruins'],
    selectedBiome: 'sunken_ruins',
    unlockedSkins: {
      vanguard: ['default'],
      arcanist: ['default'],
      nightstalker: ['default'],
      soulbinder: ['default'],
    },
    selectedSkins: {
      vanguard: 'default',
      arcanist: 'default',
      nightstalker: 'default',
      soulbinder: 'default',
    },
    bossesDefeatedTotal: 0,
    bestLevelReached: 1,
    bestTimeSeconds: 0,
    totalKills: 0,
    totalRuns: 0,
    upgrades: {
      vitality: 0,
      might: 0,
      swiftness: 0,
      magnetism: 0,
      greed: 0,
      fortune: 0,
    },
  };
}

function sanitizeMetaState(parsed: Record<string, unknown>): MetaState {
  const def = getDefaultMetaState();
  const safeNum = (v: unknown, fallback = 0) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

  const validHeroes = Array.isArray(parsed.unlockedHeroes)
    ? parsed.unlockedHeroes.filter((h): h is HeroId => typeof h === 'string' && h in HEROES)
    : [];
  // Ensure default starter heroes remain unlocked
  const unlockedSet = new Set<HeroId>(['vanguard', 'arcanist', ...validHeroes]);
  const unlockedHeroes = Array.from(unlockedSet);

  const parsedSelHero = parsed.selectedHero as string | undefined;
  const selectedHero: HeroId =
    parsedSelHero && parsedSelHero in HEROES && unlockedSet.has(parsedSelHero as HeroId)
      ? (parsedSelHero as HeroId)
      : def.selectedHero;

  const validBiomes = Array.isArray(parsed.unlockedBiomes)
    ? parsed.unlockedBiomes.filter((b): b is BiomeId => typeof b === 'string' && b in BIOMES)
    : [];
  const unlockedBiomeSet = new Set<BiomeId>(['sunken_ruins', ...validBiomes]);
  const unlockedBiomes = Array.from(unlockedBiomeSet);
  const parsedSelBiome = parsed.selectedBiome as string | undefined;
  const selectedBiome: BiomeId =
    parsedSelBiome && parsedSelBiome in BIOMES && unlockedBiomeSet.has(parsedSelBiome as BiomeId)
      ? (parsedSelBiome as BiomeId)
      : def.selectedBiome;

  const upIn = (parsed.upgrades || {}) as Record<string, unknown>;
  const clampedRank = (id: keyof MetaState['upgrades']) => {
    const defUp = META_UPGRADES.find((u) => u.id === id);
    const maxR = defUp ? defUp.maxRank : 5;
    return Math.min(maxR, Math.floor(safeNum(upIn[id], 0)));
  };

  // Refund legacy removed 'revival' rank Shards automatically on migration if present
  const legacyRevivalRefund = Math.floor(safeNum(upIn.revival, 0)) > 0 ? 120 : 0;

  const unlockedSkins = { ...def.unlockedSkins };
  const rawUnlockedSkins = (parsed.unlockedSkins || {}) as Record<string, unknown>;
  for (const hId of Object.keys(HEROES) as HeroId[]) {
    const arr = rawUnlockedSkins[hId];
    const validIds = HEROES[hId].skins.map((s) => s.id);
    if (Array.isArray(arr)) {
      const cleaned = arr.filter((s): s is string => typeof s === 'string' && validIds.includes(s));
      unlockedSkins[hId] = Array.from(new Set(['default', ...cleaned]));
    }
  }

  const selectedSkins = { ...def.selectedSkins };
  const rawSelectedSkins = (parsed.selectedSkins || {}) as Record<string, unknown>;
  for (const hId of Object.keys(HEROES) as HeroId[]) {
    const picked = rawSelectedSkins[hId];
    if (typeof picked === 'string' && unlockedSkins[hId].includes(picked)) {
      selectedSkins[hId] = picked;
    }
  }

  return {
    version: META_STORAGE_VERSION,
    soulShards: Math.floor(safeNum(parsed.soulShards, 0)) + legacyRevivalRefund,
    unlockedHeroes,
    selectedHero,
    unlockedBiomes,
    selectedBiome,
    unlockedSkins,
    selectedSkins,
    bossesDefeatedTotal: Math.floor(safeNum(parsed.bossesDefeatedTotal, 0)),
    bestLevelReached: Math.max(1, Math.floor(safeNum(parsed.bestLevelReached, 1))),
    bestTimeSeconds: safeNum(parsed.bestTimeSeconds, 0),
    totalKills: Math.floor(safeNum(parsed.totalKills, 0)),
    totalRuns: Math.floor(safeNum(parsed.totalRuns, 0)),
    upgrades: {
      vitality: clampedRank('vitality'),
      might: clampedRank('might'),
      swiftness: clampedRank('swiftness'),
      magnetism: clampedRank('magnetism'),
      greed: clampedRank('greed'),
      fortune: clampedRank('fortune'),
    },
  };
}

export function loadMetaState(storage: StorageLike | null = getDefaultStorage()): MetaState {
  try {
    if (!storage) return getDefaultMetaState();
    const rawV2 = storage.getItem(STORAGE_KEY);
    if (rawV2) {
      return sanitizeMetaState(JSON.parse(rawV2) as Record<string, unknown>);
    }

    const rawV1 = storage.getItem(LEGACY_STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = sanitizeMetaState(JSON.parse(rawV1) as Record<string, unknown>);
      saveMetaState(migrated, storage);
      return migrated;
    }

    return getDefaultMetaState();
  } catch {
    return getDefaultMetaState();
  }
}

export function saveMetaState(
  state: MetaState,
  storage: StorageLike | null = getDefaultStorage()
): void {
  try {
    if (!storage) return;
    const payload: MetaState = {
      ...state,
      version: META_STORAGE_VERSION,
    };
    storage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function getMetaUpgradeCost(id: keyof MetaState['upgrades'], currentRank: number): number {
  const def = META_UPGRADES.find((u) => u.id === id);
  if (!def) return 9999;
  return def.baseCost + currentRank * def.costStep;
}

export function calculateSpentUpgradeShards(upgrades: MetaState['upgrades']): number {
  let total = 0;
  for (const def of META_UPGRADES) {
    const rank = upgrades[def.id] || 0;
    for (let r = 0; r < rank; r++) {
      total += def.baseCost + r * def.costStep;
    }
  }
  return total;
}

export function refundMetaUpgrades(meta: MetaState): MetaState {
  const refund = calculateSpentUpgradeShards(meta.upgrades);
  if (refund <= 0) return meta;
  return {
    ...meta,
    soulShards: meta.soulShards + refund,
    upgrades: {
      vitality: 0,
      might: 0,
      swiftness: 0,
      magnetism: 0,
      greed: 0,
      fortune: 0,
    },
  };
}

export function canUnlockHero(meta: MetaState, heroId: HeroId): boolean {
  if (meta.unlockedHeroes.includes(heroId)) return false;
  return meta.soulShards >= HEROES[heroId].unlockCost;
}

export function canUnlockBiome(meta: MetaState, biomeId: BiomeId): boolean {
  if (meta.unlockedBiomes.includes(biomeId)) return false;
  return meta.soulShards >= BIOMES[biomeId].unlockCost;
}

/**
 * Evaluates gameplay milestone character, biome & cosmetic skin unlocks after a run finishes.
 */
export function applyRunCompletionMeta(
  prev: MetaState,
  result: NonNullable<HudSnapshot['runResult']>
): {
  nextMeta: MetaState;
  newlyUnlockedHeroes: HeroId[];
  newlyUnlockedSkins: string[];
  newlyUnlockedBiomes: BiomeId[];
} {
  const nextBosses = prev.bossesDefeatedTotal + result.bossesDefeated;
  const nextBestLevel = Math.max(prev.bestLevelReached, result.level);
  const nextBestTime = Math.max(prev.bestTimeSeconds, result.durationSeconds);

  const unlockedSet = new Set<HeroId>(prev.unlockedHeroes);
  const newlyUnlockedHeroes: HeroId[] = [];

  if (!unlockedSet.has('nightstalker') && (result.level >= 12 || result.durationSeconds >= 300)) {
    unlockedSet.add('nightstalker');
    newlyUnlockedHeroes.push('nightstalker');
  }
  if (!unlockedSet.has('soulbinder') && (result.bossesDefeated >= 1 || nextBosses >= 1)) {
    unlockedSet.add('soulbinder');
    newlyUnlockedHeroes.push('soulbinder');
  }

  const unlockedBiomeSet = new Set<BiomeId>(prev.unlockedBiomes || ['sunken_ruins']);
  const newlyUnlockedBiomes: BiomeId[] = [];
  if (!unlockedBiomeSet.has('infernal_caldera') && (result.durationSeconds >= 240 || nextBestTime >= 240)) {
    unlockedBiomeSet.add('infernal_caldera');
    newlyUnlockedBiomes.push('infernal_caldera');
  }
  if (!unlockedBiomeSet.has('frozen_abyss') && (result.bossesDefeated >= 1 || nextBosses >= 1)) {
    unlockedBiomeSet.add('frozen_abyss');
    newlyUnlockedBiomes.push('frozen_abyss');
  }

  const nextUnlockedSkins: Record<HeroId, string[]> = {
    vanguard: [...prev.unlockedSkins.vanguard],
    arcanist: [...prev.unlockedSkins.arcanist],
    nightstalker: [...prev.unlockedSkins.nightstalker],
    soulbinder: [...prev.unlockedSkins.soulbinder],
  };
  const newlyUnlockedSkins: string[] = [];

  // Alt skin unlocks when surviving 5:00+ or conquering the run with that character
  const heroSkins = HEROES[result.heroId].skins;
  if (heroSkins[1] && (result.durationSeconds >= 300 || result.victory)) {
    const altId = heroSkins[1].id;
    if (!nextUnlockedSkins[result.heroId].includes(altId)) {
      nextUnlockedSkins[result.heroId].push(altId);
      newlyUnlockedSkins.push(`${HEROES[result.heroId].name}: ${heroSkins[1].name}`);
    }
  }

  const nextMeta: MetaState = {
    ...prev,
    version: META_STORAGE_VERSION,
    soulShards: prev.soulShards + result.soulShardsEarned,
    unlockedHeroes: Array.from(unlockedSet),
    unlockedBiomes: Array.from(unlockedBiomeSet),
    bossesDefeatedTotal: nextBosses,
    bestLevelReached: nextBestLevel,
    bestTimeSeconds: nextBestTime,
    totalKills: prev.totalKills + result.kills,
    totalRuns: prev.totalRuns + 1,
  };

  return { nextMeta, newlyUnlockedHeroes, newlyUnlockedSkins, newlyUnlockedBiomes };
}
