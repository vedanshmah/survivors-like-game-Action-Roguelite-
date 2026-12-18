import { WEAPONS } from '../data/catalog';
import { ActiveWeaponState, PlayerStats, WeaponId } from '../types';
import { EnemyEntity } from './EnemyPool';

export type StatusKind = 'burn' | 'poison' | 'shock' | 'chill';

export interface StatusConfig {
  tickIntervalSec: number;
  poisonMaxStackMult: number;
  poisonStackStep: number;
  chillSpeedMult: {
    normal: number;
    elite: number;
    boss: number;
  };
  shockSpeedMult: {
    normal: number;
    elite: number;
    boss: number;
  };
}

export const STATUS_CONFIG: StatusConfig = {
  tickIntervalSec: 0.5,
  poisonMaxStackMult: 3.0,
  poisonStackStep: 0.55,
  chillSpeedMult: {
    normal: 0.55,
    elite: 0.74,
    boss: 0.88, // Bosses retain 88% speed so they cannot be frozen to a crawl
  },
  shockSpeedMult: {
    normal: 0.8,
    elite: 0.88,
    boss: 0.94,
  },
};

export interface ElementalCombosConfig {
  thermalShock: {
    cooldownSec: number;
    damageRatio: number;
    minBonus: number;
    maxBonus: number;
    color: string;
  };
  toxicFlare: {
    cooldownSec: number;
    radius: number;
    baseDamage: number;
    color: string;
  };
  superconduct: {
    cooldownSec: number;
    chainRangeBonusMult: number;
    bonusDamageRatio: number;
    maxBonus: number;
    color: string;
  };
}

export const ELEMENTAL_COMBOS: ElementalCombosConfig = {
  thermalShock: {
    cooldownSec: 1.6,
    damageRatio: 0.35,
    minBonus: 10,
    maxBonus: 55,
    color: '#38bdf8',
  },
  toxicFlare: {
    cooldownSec: 2.0,
    radius: 2.4,
    baseDamage: 18,
    color: '#a3e635',
  },
  superconduct: {
    cooldownSec: 1.5,
    chainRangeBonusMult: 1.35,
    bonusDamageRatio: 0.28,
    maxBonus: 45,
    color: '#818cf8',
  },
};

export const COMBAT_BALANCE_CAPS = {
  maxCooldownReduction: 0.62,
  minWeaponCooldownSec: 0.14,
  maxGlaiveBlades: 10,
  maxMagmaCraters: 8,
  maxPoisonClouds: 10,
  maxFrostZones: 6,
  glacialHealPerPulseCap: 6,
  glacialHealCooldownSec: 1.8,
};

export interface WeaponEffectiveStats {
  damage: number;
  cooldown: number;
  area: number;
  count: number;
  pierce: number;
  knockback: number;
  critChance: number;
  critMult: number;
  dotDps: number;
  dotDuration: number;
}

/**
 * Resolves a weapon's live combat stats combining its Lv1..5 table, rarity/evolution
 * multipliers, passive stats, and active timed buffs.
 */
export function computeWeaponEffectiveStats(
  w: ActiveWeaponState,
  stats: PlayerStats,
  dmgBuffMult = 1,
  hasteBuffMult = 1,
  critBuffChance = 0,
  critBuffMult = 0
): WeaponEffectiveStats {
  const def = WEAPONS[w.id];
  const stepIdx = Math.max(0, Math.min(4, w.level - 1));
  const step = def.levelSteps[stepIdx];

  const totalCdr = Math.min(COMBAT_BALANCE_CAPS.maxCooldownReduction, stats.cooldownReduction);
  const cdrFactor = (1 - totalCdr) * hasteBuffMult;

  const evoDmg = w.evolved ? 1.18 : 1.0;
  const evoArea = w.evolved ? 1.16 : 1.0;
  const evoCd = w.evolved ? 0.88 : 1.0;
  const evoCount = w.evolved ? (w.id === 'stormcaller' ? 4 : 1) : 0;
  const evoPierce = w.evolved ? 1 : 0;

  const damage = def.baseDamage * step.damageMult * w.bonusDamageMult * evoDmg * stats.might * dmgBuffMult;
  const cooldown = Math.max(
    COMBAT_BALANCE_CAPS.minWeaponCooldownSec,
    def.baseCooldown * step.cooldownMult * w.bonusCooldownMult * evoCd * cdrFactor
  );
  const area = def.baseArea * step.areaMult * w.bonusAreaMult * evoArea * stats.areaMultiplier;
  const count = def.baseCount + step.bonusCount + w.bonusCount + evoCount + stats.bonusProjectiles;
  const pierce = def.basePierce + step.bonusPierce + evoPierce;
  const knockback = def.baseKnockback * stats.knockbackMultiplier * (w.evolved ? 1.2 : 1.0);
  const critChance = Math.min(0.95, stats.critChance + def.critBonus + (w.evolved ? 0.12 : 0) + critBuffChance);
  const critMult = stats.critMultiplier + critBuffMult;
  const dotDps = (def.dotDps || 0) * step.damageMult * w.bonusDamageMult * stats.dotMultiplier * (w.evolved ? 1.25 : 1);
  const dotDuration = (def.dotDuration || 0) + (w.level >= 3 ? 0.5 : 0) + (w.evolved ? 0.8 : 0);

  return {
    damage,
    cooldown,
    area,
    count,
    pierce,
    knockback,
    critChance,
    critMult,
    dotDps,
    dotDuration,
  };
}

export interface HitPipelineResult {
  finalDamage: number;
  isCrit: boolean;
  knockbackX: number;
  knockbackZ: number;
  comboTriggered: 'thermal_shock' | 'toxic_flare' | 'superconduct' | null;
  comboBonusDamage: number;
}

/**
 * Unified Damage, Crit, Mitigation, Knockback, Status, and Elemental Cross-Interaction Pipeline.
 */
export function resolveHitPipeline(
  enemy: EnemyEntity,
  rawWeaponDamage: number,
  critChance: number,
  critMult: number,
  knockback: number,
  srcX: number,
  srcZ: number,
  dotMultiplier: number,
  dotType?: StatusKind,
  dotDps = 0,
  dotDuration = 0,
  variance = 1.0
): HitPipelineResult {
  // 1-2. Crit Roll
  const isCrit = Math.random() < critChance;
  const postCrit = rawWeaponDamage * (isCrit ? critMult : 1.0) * variance;

  // 3. Enemy Mitigation (armored elites/bruisers/bosses have light predictable DR)
  let mitigation = 1.0;
  if (enemy.isBoss) mitigation = 0.92; // 8% boss DR
  else if (enemy.isElite) mitigation = 0.88; // 12% elite armor
  else if (enemy.archetype === 'golem') mitigation = 0.9; // 10% bruiser armor

  const finalDamage = Math.max(1, Math.round(postCrit * mitigation));

  // 4. Knockback respecting enemy resistance
  const dx = enemy.x - srcX;
  const dz = enemy.z - srcZ;
  const dLen = Math.hypot(dx, dz) || 1;
  const kbForce = knockback * (1 - enemy.knockbackResist);
  const knockbackX = (dx / dLen) * kbForce;
  const knockbackZ = (dz / dLen) * kbForce;

  // 5. Status Application (with stack/refresh rules)
  if (dotType && dotDuration > 0) {
    if (dotType === 'burn') {
      enemy.burnTimer = Math.max(enemy.burnTimer, dotDuration);
      enemy.burnDps = Math.max(enemy.burnDps, dotDps);
    } else if (dotType === 'poison') {
      enemy.poisonTimer = Math.max(enemy.poisonTimer, dotDuration);
      enemy.poisonDps = Math.min(
        dotDps * STATUS_CONFIG.poisonMaxStackMult,
        enemy.poisonDps + dotDps * STATUS_CONFIG.poisonStackStep
      );
    } else if (dotType === 'chill') {
      enemy.chillTimer = Math.max(enemy.chillTimer, dotDuration);
    } else if (dotType === 'shock') {
      enemy.shockTimer = Math.max(enemy.shockTimer, dotDuration);
      enemy.shockDps = Math.max(enemy.shockDps, dotDps);
    }
  }

  // 6. Elemental Cross-Interactions (modest bonus rewards with internal cooldown)
  let comboTriggered: HitPipelineResult['comboTriggered'] = null;
  let comboBonusDamage = 0;

  if (enemy.comboCooldownTimer <= 0) {
    if (enemy.burnTimer > 0 && enemy.chillTimer > 0) {
      comboTriggered = 'thermal_shock';
      const ts = ELEMENTAL_COMBOS.thermalShock;
      enemy.comboCooldownTimer = ts.cooldownSec;
      comboBonusDamage = Math.round(
        Math.max(ts.minBonus, Math.min(ts.maxBonus, rawWeaponDamage * ts.damageRatio))
      );
    } else if (enemy.burnTimer > 0 && enemy.poisonTimer > 0) {
      comboTriggered = 'toxic_flare';
      const tf = ELEMENTAL_COMBOS.toxicFlare;
      enemy.comboCooldownTimer = tf.cooldownSec;
      comboBonusDamage = Math.round(tf.baseDamage * dotMultiplier);
    } else if (enemy.shockTimer > 0 && enemy.chillTimer > 0) {
      comboTriggered = 'superconduct';
      const sc = ELEMENTAL_COMBOS.superconduct;
      enemy.comboCooldownTimer = sc.cooldownSec;
      comboBonusDamage = Math.round(
        Math.min(sc.maxBonus, Math.max(8, rawWeaponDamage * sc.bonusDamageRatio))
      );
    }
  }

  return {
    finalDamage,
    isCrit,
    knockbackX,
    knockbackZ,
    comboTriggered,
    comboBonusDamage,
  };
}

/**
 * Estimates single-target and AoE DPS for balance auditing across levels and evolutions.
 */
export function estimateWeaponDps(
  id: WeaponId,
  level: number,
  evolved: boolean,
  stats: PlayerStats
): { singleTargetDps: number; aoeDps: number; effectiveCd: number; count: number } {
  const mockState: ActiveWeaponState = {
    id,
    level,
    evolved,
    cooldownTimer: 0,
    totalDamage: 0,
    bonusDamageMult: 1,
    bonusAreaMult: 1,
    bonusCount: 0,
    bonusCooldownMult: 1,
  };
  const s = computeWeaponEffectiveStats(mockState, stats);
  const critFactor = 1 + s.critChance * (s.critMult - 1);
  const avgHit = s.damage * critFactor;
  const dotContribution = s.dotDps * (WEAPONS[id].dotType === 'poison' ? 1.6 : 1.0);

  let singleTargetDps = 0;
  let aoeDps = 0;

  switch (id) {
    case 'arcane_bolts': {
      // Single target focus (bolts converge), light pierce AoE
      singleTargetDps = (avgHit * Math.min(2, s.count)) / s.cooldown;
      aoeDps = (avgHit * s.count * Math.min(2, s.pierce)) / s.cooldown;
      break;
    }
    case 'solar_glaive': {
      // Hits single target once per full orbit / hit interval; hits multiple targets in orbit ring
      const hitsPerSecSingle = Math.min(1 / s.cooldown, 1.8 * (s.count / 2));
      singleTargetDps = avgHit * hitsPerSecSingle + (evolved ? dotContribution : 0);
      aoeDps = avgHit * s.count * 2.2 + (evolved ? dotContribution * 4 : 0);
      break;
    }
    case 'stormcaller': {
      singleTargetDps = avgHit / s.cooldown + dotContribution;
      // Chain bounces + evolved mini-AoE splash
      const chainSum = (avgHit * s.count * 0.72) / s.cooldown;
      const evoSplash = evolved ? (avgHit * 0.34 * s.count * 1.4) / s.cooldown : 0;
      aoeDps = chainSum + evoSplash + dotContribution * s.count * 0.65;
      break;
    }
    case 'meteor_mortar': {
      singleTargetDps = avgHit / s.cooldown + dotContribution;
      aoeDps = ((avgHit * 3.8 * s.count) / s.cooldown) + dotContribution * 4.2;
      break;
    }
    case 'frost_nova': {
      singleTargetDps = avgHit / s.cooldown;
      const hitTargets = evolved ? 10 : level >= 3 ? 7.5 : 5.5;
      aoeDps = (avgHit * hitTargets) / s.cooldown;
      break;
    }
    case 'venom_needles': {
      singleTargetDps = (avgHit * Math.min(2, s.count)) / s.cooldown + dotContribution;
      aoeDps = (avgHit * s.count * Math.min(3.5, s.pierce)) / s.cooldown + dotContribution * 4.5 + (evolved ? 38 : 0);
      break;
    }
  }

  return {
    singleTargetDps: Math.round(singleTargetDps),
    aoeDps: Math.round(aoeDps),
    effectiveCd: Number(s.cooldown.toFixed(2)),
    count: s.count,
  };
}
