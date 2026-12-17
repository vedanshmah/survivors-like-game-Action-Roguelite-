import {
  PASSIVES,
  PERK_LIST,
  RARITY_COLORS,
  RARITY_MULTIPLIER,
  UPGRADE_DRAFT_CONFIG,
  WEAPONS,
} from '../data/catalog';
import {
  ActivePassiveState,
  ActivePerkState,
  ActiveWeaponState,
  PassiveDef,
  PerkDef,
  Rarity,
  TimedBuffId,
  UpgradeChoice,
  WeaponDef,
  WeaponId,
} from '../types';

const WEAPON_LIST: WeaponDef[] = Object.values(WEAPONS);
const PASSIVE_LIST: PassiveDef[] = Object.values(PASSIVES);

let uidCounter = 1;
const nextUid = (prefix: string) => `${prefix}_${uidCounter++}`;

const RARITY_ORDER: Record<Rarity, number> = {
  Common: 0,
  Rare: 1,
  Epic: 2,
  Legendary: 3,
  Synergy: 4,
  Timed: 1,
};

interface TimedTemplate {
  id: TimedBuffId;
  title: string;
  duration: number;
  summary: string;
  effectLabel: string;
  effectValue: string;
  permLabel: string;
  permValue: string;
}

export const TIMED_BUFF_POOL: TimedTemplate[] = [
  {
    id: 'xp_magnet',
    title: 'Polaris Vacuum',
    duration: 7,
    summary: 'Pulls all XP orbs on the arena directly to you.',
    effectLabel: 'Duration',
    effectValue: '7s Vacuum',
    permLabel: 'Permanent',
    permValue: '+8% Pickup',
  },
  {
    id: 'double_attack',
    title: 'Titan Overdrive',
    duration: 8,
    summary: 'Doubles all weapon damage briefly.',
    effectLabel: 'Duration',
    effectValue: '8s (2.0x DMG)',
    permLabel: 'Permanent',
    permValue: '+6% Might',
  },
  {
    id: 'regen_surge',
    title: 'Crimson Renewal',
    duration: 8,
    summary: 'Rapidly restores health over time.',
    effectLabel: 'Duration',
    effectValue: '8s (+14 HP/s)',
    permLabel: 'Instant',
    permValue: '+25 HP & +10 Max',
  },
  {
    id: 'frenzy_haste',
    title: 'Quicksilver Surge',
    duration: 8,
    summary: 'Greatly boosts attack speed & movement.',
    effectLabel: 'Duration',
    effectValue: '8s (+65% Haste)',
    permLabel: 'Permanent',
    permValue: '+5% Speed',
  },
  {
    id: 'crit_overload',
    title: 'Executioner Eye',
    duration: 9,
    summary: 'Massive critical hit rate & crit power burst.',
    effectLabel: 'Duration',
    effectValue: '9s (+45% Crit)',
    permLabel: 'Permanent',
    permValue: '+4% Crit',
  },
];

export interface DraftContext {
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  perks: ActivePerkState[];
  playerLevel: number;
  luck: number;
  banishedKeys?: ReadonlySet<string>;
  previousUids?: ReadonlySet<string>;
  previousBanishKeys?: ReadonlySet<string>;
  isChest?: boolean;
  normalSlots?: number;
  includeTimed?: boolean;
}

export interface PoolCandidate {
  banishKey: string;
  weight: number;
  categoryGroup: 'synergy' | 'weapon_upgrade' | 'weapon_unlock' | 'passive' | 'perk';
  build: () => UpgradeChoice;
}

/**
 * Rolls an item rarity using centralized, player-level & luck-scaled weights.
 */
export function rollRarity(
  playerLevel: number,
  luck: number,
  minRarity: Rarity = 'Common',
  isChest = false
): Rarity {
  let rolled: Rarity = 'Common';

  if (isChest) {
    const cw = UPGRADE_DRAFT_CONFIG.chestRarityWeights;
    const luckShift = luck * 18;
    const wRare = Math.max(15, cw.Rare - luckShift * 0.5);
    const wEpic = cw.Epic + luckShift * 0.25;
    const wLeg = cw.Legendary + luckShift * 0.25;
    const total = wRare + wEpic + wLeg;
    let r = Math.random() * total;
    if ((r -= wRare) <= 0) rolled = 'Rare';
    else if ((r -= wEpic) <= 0) rolled = 'Epic';
    else rolled = 'Legendary';
  } else {
    const rw = UPGRADE_DRAFT_CONFIG.rarityWeights;
    const lv = Math.max(0, playerLevel - 1);
    const wCommon = Math.max(rw.Common.min, rw.Common.base + lv * rw.Common.perLevel + luck * rw.Common.perLuck);
    const wRare = Math.min(rw.Rare.max, rw.Rare.base + lv * rw.Rare.perLevel + luck * rw.Rare.perLuck);
    const wEpic = Math.min(rw.Epic.max, rw.Epic.base + lv * rw.Epic.perLevel + luck * rw.Epic.perLuck);
    const wLeg = Math.min(rw.Legendary.max, rw.Legendary.base + lv * rw.Legendary.perLevel + luck * rw.Legendary.perLuck);

    const total = wCommon + wRare + wEpic + wLeg;
    let r = Math.random() * total;
    if ((r -= wCommon) <= 0) rolled = 'Common';
    else if ((r -= wRare) <= 0) rolled = 'Rare';
    else if ((r -= wEpic) <= 0) rolled = 'Epic';
    else rolled = 'Legendary';
  }

  return RARITY_ORDER[rolled] < RARITY_ORDER[minRarity] ? minRarity : rolled;
}

/**
 * Checks whether a conditional Perk can interact meaningfully with the current loadout.
 */
export function isPerkEligible(
  perk: PerkDef,
  weapons: ActiveWeaponState[],
  perks: ActivePerkState[]
): boolean {
  const existing = perks.find((p) => p.id === perk.id);
  if (existing && existing.rank >= perk.maxRank) return false;

  const hasWeapon = (id: WeaponId) => weapons.some((w) => w.id === id);
  const hasEvolved = (id: WeaponId) => weapons.some((w) => w.id === id && w.evolved);

  if (perk.requiresElement === 'burn') {
    return hasWeapon('meteor_mortar') || hasEvolved('solar_glaive');
  }
  if (perk.requiresElement === 'poison') {
    return hasWeapon('venom_needles');
  }
  if (perk.requiresPairElements && perk.requiresPairElements.length > 0) {
    return hasWeapon('stormcaller') || hasWeapon('frost_nova');
  }
  if (perk.requiresAnyWeapon && perk.requiresAnyWeapon.length > 0) {
    return perk.requiresAnyWeapon.some((id) => hasWeapon(id));
  }
  return true;
}

function getWeaponEvolutionPairWeapons(passiveId: string): WeaponDef[] {
  return WEAPON_LIST.filter((w) => w.synergyPassive === passiveId);
}

function buildWeaponUpgradeChoice(
  w: ActiveWeaponState,
  rarity: Rarity,
  passives: ActivePassiveState[]
): UpgradeChoice {
  const def = WEAPONS[w.id];
  const mult = RARITY_MULTIPLIER[rarity];
  const nextLvl = Math.min(5, w.level + 1);
  const curStep = def.levelSteps[w.level - 1];
  const nextStep = def.levelSteps[nextLvl - 1];

  const curDmg = Math.round(def.baseDamage * curStep.damageMult * w.bonusDamageMult);
  const nextDmg = Math.round(def.baseDamage * nextStep.damageMult * (w.bonusDamageMult + 0.1 * mult));
  const curCd = +(def.baseCooldown * curStep.cooldownMult * w.bonusCooldownMult).toFixed(2);
  const nextCd = +(
    def.baseCooldown *
    nextStep.cooldownMult *
    Math.max(0.75, w.bonusCooldownMult * (1 - 0.04 * mult))
  ).toFixed(2);

  const bonusRollCount = rarity === 'Epic' || rarity === 'Legendary' ? 1 : 0;
  const curCount = def.baseCount + curStep.bonusCount + w.bonusCount;
  const nextCount = def.baseCount + nextStep.bonusCount + w.bonusCount + bonusRollCount;

  const pairDef = PASSIVES[def.synergyPassive];
  const hasPassive = passives.some((p) => p.id === def.synergyPassive);
  const evolutionReady = hasPassive && nextLvl >= 3 && !w.evolved;

  const effects = [
    { label: 'Damage', value: `${curDmg} -> ${nextDmg}` },
    { label: 'Cooldown', value: `${curCd}s -> ${nextCd}s` },
  ];

  if (nextCount > curCount) {
    effects.push({
      label: w.id === 'solar_glaive' ? 'Blades' : w.id === 'stormcaller' ? 'Chains' : 'Projectiles',
      value: `${curCount} -> ${nextCount}`,
    });
  } else if (nextStep.areaMult > curStep.areaMult) {
    const curA = Math.round(curStep.areaMult * 100);
    const nxtA = Math.round(nextStep.areaMult * 100);
    effects.push({ label: 'Area Size', value: `${curA}% -> ${nxtA}%` });
  } else if (nextStep.bonusPierce > curStep.bonusPierce) {
    effects.push({
      label: 'Pierce',
      value: `${def.basePierce + curStep.bonusPierce} -> ${def.basePierce + nextStep.bonusPierce}`,
    });
  } else {
    effects.push({ label: 'Upgrade', value: nextStep.highlight });
  }

  return {
    uid: nextUid(`wup_${w.id}`),
    kind: 'weapon_upgrade',
    category: 'Weapon',
    rarity,
    title: def.name,
    subtitle: `Level ${w.level} -> ${nextLvl}`,
    summary: nextStep.highlight,
    effects,
    synergyHint: evolutionReady ? `EVOLUTION READY (${pairDef.name})` : `Evolves with: ${pairDef.name}`,
    evolutionPair: pairDef.name,
    evolutionReady,
    banishKey: `weapon:${w.id}`,
    currentLevel: w.level,
    nextLevel: nextLvl,
    maxLevel: 5,
    color: def.color,
    weaponId: w.id,
    rarityMult: mult,
  };
}

function buildWeaponUnlockChoice(
  def: WeaponDef,
  rarity: Rarity,
  passives: ActivePassiveState[]
): UpgradeChoice {
  const mult = RARITY_MULTIPLIER[rarity];
  const dmg = Math.round(def.baseDamage * (1 + (mult - 1) * 0.25));
  const pairDef = PASSIVES[def.synergyPassive];
  const hasPassive = passives.some((p) => p.id === def.synergyPassive);

  return {
    uid: nextUid(`wnew_${def.id}`),
    kind: 'weapon_unlock',
    category: 'Weapon',
    rarity,
    title: def.name,
    subtitle: 'New Weapon (Lv.1)',
    summary: def.description,
    effects: [
      { label: 'Damage', value: `${dmg}` },
      { label: 'Cooldown', value: `${def.baseCooldown.toFixed(2)}s` },
      { label: 'Pattern', value: def.patternTag },
    ],
    synergyHint: `Evolves with: ${pairDef.name}`,
    evolutionPair: pairDef.name,
    evolutionReady: hasPassive,
    banishKey: `weapon:${def.id}`,
    currentLevel: 0,
    nextLevel: 1,
    maxLevel: 5,
    color: def.color,
    weaponId: def.id,
    rarityMult: mult,
  };
}

function buildSynergyChoice(w: ActiveWeaponState): UpgradeChoice {
  const def = WEAPONS[w.id];
  const pairDef = PASSIVES[def.synergyPassive];
  const nextLvl = Math.min(5, w.level + 1);
  const curStep = def.levelSteps[w.level - 1];
  const curDmg = Math.round(def.baseDamage * curStep.damageMult * w.bonusDamageMult);
  const evoDmg = Math.round(curDmg * 1.48);

  return {
    uid: nextUid(`syn_${w.id}`),
    kind: 'synergy',
    category: 'Evolution',
    rarity: 'Synergy',
    title: def.evolvedName,
    subtitle: `LEGENDARY EVOLUTION (${def.name})`,
    summary: def.synergyDesc,
    effects: [
      { label: 'Evolution', value: `${def.name} -> ${def.evolvedName}` },
      { label: 'Damage', value: `${curDmg} -> ${evoDmg}` },
      { label: 'Catalyst', value: pairDef.name },
    ],
    synergyHint: `EVOLUTION READY · ${pairDef.name} Paired`,
    evolutionPair: pairDef.name,
    evolutionReady: true,
    banishKey: `synergy:${w.id}`,
    currentLevel: w.level,
    nextLevel: nextLvl,
    maxLevel: 5,
    color: RARITY_COLORS.Synergy,
    weaponId: w.id,
    rarityMult: RARITY_MULTIPLIER.Synergy,
  };
}

function buildPassiveChoice(
  pDef: PassiveDef,
  currentLevel: number,
  rarity: Rarity,
  weapons: ActiveWeaponState[]
): UpgradeChoice {
  const mult = RARITY_MULTIPLIER[rarity];
  const scale = 0.85 + mult * 0.15;
  const nextLevel = Math.min(pDef.maxLevel, currentLevel + 1);

  const b = pDef.perLevelBonus;
  const effects: Array<{ label: string; value: string }> = [];

  if (b.cooldownReduction) {
    const cur = Math.round(currentLevel * b.cooldownReduction * 100);
    const add = Math.round(b.cooldownReduction * scale * 100);
    effects.push({ label: 'Haste', value: `${cur}% -> ${Math.min(58, cur + add)}%` });
  }
  if (b.moveSpeed) {
    const cur = Math.round(currentLevel * b.moveSpeed * 100);
    const add = Math.round(b.moveSpeed * scale * 100);
    effects.push({ label: 'Speed', value: `+${cur}% -> +${cur + add}%` });
  }
  if (b.maxHp) {
    const curHp = currentLevel * b.maxHp;
    const addHp = Math.round(b.maxHp * scale);
    effects.push({ label: 'Max HP', value: `+${curHp} -> +${curHp + addHp}` });
  }
  if (b.hpRegen) {
    const curR = +(currentLevel * b.hpRegen).toFixed(1);
    const addR = +(b.hpRegen * scale).toFixed(1);
    effects.push({ label: 'Regen/s', value: `${curR} -> ${+(curR + addR).toFixed(1)}` });
  }
  if (b.critChance) {
    const curC = Math.round(currentLevel * b.critChance * 100);
    const addC = Math.round(b.critChance * scale * 100);
    effects.push({ label: 'Crit Rate', value: `${curC}% -> ${curC + addC}%` });
  }
  if (b.critMultiplier) {
    const curCM = Math.round(currentLevel * b.critMultiplier * 100);
    const addCM = Math.round(b.critMultiplier * scale * 100);
    effects.push({ label: 'Crit DMG', value: `+${curCM}% -> +${curCM + addCM}%` });
  }
  if (b.pickupRadius) {
    const curP = Math.round(currentLevel * b.pickupRadius * 100);
    const addP = Math.round(b.pickupRadius * scale * 100);
    effects.push({ label: 'Pickup', value: `+${curP}% -> +${curP + addP}%` });
  }
  if (b.xpMultiplier) {
    const curX = Math.round(currentLevel * b.xpMultiplier * 100);
    const addX = Math.round(b.xpMultiplier * scale * 100);
    effects.push({ label: 'XP Gain', value: `+${curX}% -> +${curX + addX}%` });
  }
  if (b.areaMultiplier) {
    const curA = Math.round(currentLevel * b.areaMultiplier * 100);
    const addA = Math.round(b.areaMultiplier * scale * 100);
    effects.push({ label: 'Area', value: `+${curA}% -> +${curA + addA}%` });
  }
  if (b.bonusProjectiles) {
    const curB = Math.floor(currentLevel / 2) + (currentLevel >= 5 ? 1 : 0);
    const nxtB = Math.floor(nextLevel / 2) + (nextLevel >= 5 ? 1 : 0);
    effects.push({
      label: 'Extra Proj',
      value: nxtB > curB ? `+${curB} -> +${nxtB}` : `+${curB} (next at Rank ${nextLevel % 2 === 0 ? nextLevel : nextLevel + 1})`,
    });
  }
  if (b.might) {
    const curM = Math.round(currentLevel * b.might * 100);
    const addM = Math.round(b.might * scale * 100);
    effects.push({ label: 'Might', value: `+${curM}% -> +${curM + addM}%` });
  }
  if (b.dotMultiplier) {
    const curD = Math.round(currentLevel * b.dotMultiplier * 100);
    const addD = Math.round(b.dotMultiplier * scale * 100);
    effects.push({ label: 'Status DoT', value: `+${curD}% -> +${curD + addD}%` });
  }

  const pairedWeapons = getWeaponEvolutionPairWeapons(pDef.id);
  const ownedPairNames = pairedWeapons.map((w) => w.name).join(' / ');
  const evoReadyWeapon = pairedWeapons.find((pw) => {
    const owned = weapons.find((w) => w.id === pw.id);
    return owned && owned.level >= 3 && !owned.evolved;
  });

  return {
    uid: nextUid(`pas_${pDef.id}`),
    kind: 'passive',
    category: 'Passive',
    rarity,
    title: pDef.name,
    subtitle: currentLevel === 0 ? 'New Passive (Rank 1)' : `Rank ${currentLevel} -> ${nextLevel}`,
    summary: pDef.description,
    effects: effects.slice(0, 3),
    synergyHint: evoReadyWeapon
      ? `EVOLUTION READY (${evoReadyWeapon.name})`
      : `Synergizes: ${ownedPairNames}`,
    evolutionPair: ownedPairNames,
    evolutionReady: Boolean(evoReadyWeapon),
    banishKey: `passive:${pDef.id}`,
    currentLevel,
    nextLevel,
    maxLevel: pDef.maxLevel,
    color: pDef.color,
    passiveId: pDef.id,
    rarityMult: mult,
  };
}

function buildPerkChoice(perk: PerkDef, curRank: number, minRarity: Rarity = 'Rare'): UpgradeChoice {
  // Perks are build-defining augments so they floor at Rare
  const rarity: Rarity = RARITY_ORDER[minRarity] >= RARITY_ORDER.Epic ? minRarity : Math.random() < 0.35 ? 'Epic' : 'Rare';
  const mult = RARITY_MULTIPLIER[rarity];
  const nextRank = Math.min(perk.maxRank, curRank + 1);
  const pb = UPGRADE_DRAFT_CONFIG.perkBalance;
  const effects: Array<{ label: string; value: string }> = [];

  switch (perk.id) {
    case 'volatile_ignition': {
      const curPct = Math.round(curRank * pb.volatileIgnition.maxHpRatio * 100);
      const nxtPct = Math.round(nextRank * pb.volatileIgnition.maxHpRatio * 100);
      effects.push({ label: 'Blast HP%', value: `${curPct}% -> ${nxtPct}%` });
      effects.push({ label: 'Radius', value: `${pb.volatileIgnition.radius.toFixed(1)}m` });
      break;
    }
    case 'conductive_frost': {
      const curD = Math.round(curRank * pb.conductiveFrost.bonusDmgPerRank * 100);
      const nxtD = Math.round(nextRank * pb.conductiveFrost.bonusDmgPerRank * 100);
      const curR = Math.round(curRank * pb.conductiveFrost.chainRangeBonusPerRank * 100);
      const nxtR = Math.round(nextRank * pb.conductiveFrost.chainRangeBonusPerRank * 100);
      effects.push({ label: 'Cross Dmg', value: `+${curD}% -> +${nxtD}%` });
      effects.push({ label: 'Chain Range', value: `+${curR}% -> +${nxtR}%` });
      break;
    }
    case 'pandemic_spread': {
      const curT = curRank === 0 ? 0 : pb.pandemicSpread.maxTargets + (curRank - 1);
      const nxtT = pb.pandemicSpread.maxTargets + (nextRank - 1);
      effects.push({ label: 'Targets', value: `${curT} -> ${nxtT}` });
      effects.push({ label: 'Spread Range', value: `${pb.pandemicSpread.radius.toFixed(1)}m` });
      break;
    }
    case 'phantom_dash': {
      const curDmg = curRank === 0 ? 0 : Math.round(pb.phantomDash.baseDamage * (1 + (curRank - 1) * 0.45));
      const nxtDmg = Math.round(pb.phantomDash.baseDamage * (1 + (nextRank - 1) * 0.45));
      effects.push({ label: 'Cryo Nova', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Chill', value: `${pb.phantomDash.chillSec}s Slow` });
      break;
    }
    case 'momentum_surge': {
      const curH = Math.round(curRank * pb.momentumSurge.hastePerRank * 100);
      const nxtH = Math.round(nextRank * pb.momentumSurge.hastePerRank * 100);
      const curC = Math.round(curRank * pb.momentumSurge.critPerRank * 100);
      const nxtC = Math.round(nextRank * pb.momentumSurge.critPerRank * 100);
      effects.push({ label: 'Post-Dash Haste', value: `+${curH}% -> +${nxtH}%` });
      effects.push({ label: 'Post-Dash Crit', value: `+${curC}% -> +${nxtC}%` });
      break;
    }
    case 'thorns_pulse': {
      const curDmg = curRank === 0 ? 0 : Math.round(pb.thornsPulse.baseDamage * (1 + (curRank - 1) * 0.5));
      const nxtDmg = Math.round(pb.thornsPulse.baseDamage * (1 + (nextRank - 1) * 0.5));
      effects.push({ label: 'Pulse DMG', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Cooldown', value: `${pb.thornsPulse.cooldownSec.toFixed(1)}s` });
      break;
    }
    case 'aegis_ward': {
      const curHeal = Math.round(curRank * pb.aegisWard.healRatioPerRank * 100);
      const nxtHeal = Math.round(nextRank * pb.aegisWard.healRatioPerRank * 100);
      effects.push({ label: 'Emergency Heal', value: `${curHeal}% -> ${nxtHeal}%` });
      effects.push({ label: 'Shield DR', value: `35% (${pb.aegisWard.drDurationSec}s)` });
      break;
    }
  }

  return {
    uid: nextUid(`perk_${perk.id}`),
    kind: 'perk',
    category: 'Perk',
    rarity,
    title: perk.name,
    subtitle: `${perk.category} Perk · Rank ${curRank} -> ${nextRank}`,
    summary: perk.description,
    effects,
    synergyHint: `${perk.category} Augment`,
    banishKey: `perk:${perk.id}`,
    currentLevel: curRank,
    nextLevel: nextRank,
    maxLevel: perk.maxRank,
    color: perk.color,
    perkId: perk.id,
    rarityMult: mult,
  };
}

function buildTimedChoice(excludeBanished?: ReadonlySet<string>, previousKeys?: ReadonlySet<string>): UpgradeChoice {
  let candidates = TIMED_BUFF_POOL.filter((b) => !excludeBanished?.has(`timed:${b.id}`));
  if (candidates.length === 0) candidates = TIMED_BUFF_POOL;
  if (previousKeys && candidates.length > 1) {
    const fresh = candidates.filter((b) => !previousKeys.has(`timed:${b.id}`));
    if (fresh.length > 0) candidates = fresh;
  }
  const tpl = candidates[Math.floor(Math.random() * candidates.length)];
  return {
    uid: nextUid(`timed_${tpl.id}`),
    kind: 'timed_buff',
    category: 'Timed',
    rarity: 'Timed',
    title: tpl.title,
    subtitle: `${tpl.duration}s Timed Surge`,
    summary: tpl.summary,
    effects: [
      { label: tpl.effectLabel, value: tpl.effectValue },
      { label: tpl.permLabel, value: tpl.permValue },
    ],
    synergyHint: 'Instant Surge + Minor Bonus',
    banishKey: `timed:${tpl.id}`,
    color: RARITY_COLORS.Timed,
    timedBuffId: tpl.id,
    timedDuration: tpl.duration,
    rarityMult: RARITY_MULTIPLIER.Timed,
  };
}

function buildFallbackBlessings(rarity: Rarity): UpgradeChoice[] {
  const mult = RARITY_MULTIPLIER[rarity];
  return [
    {
      uid: nextUid('surge_might'),
      kind: 'stat_surge',
      category: 'Blessing',
      rarity,
      title: 'Overcharged Runes',
      subtitle: 'Endgame Blessing (Might)',
      summary: 'Permanent spell power & knockback amplification.',
      effects: [
        { label: 'All Damage', value: `+${Math.round(12 * mult)}%` },
        { label: 'Knockback', value: `+${Math.round(10 * mult)}%` },
      ],
      synergyHint: 'Repeatable Endgame Boon',
      banishKey: 'fallback:might',
      color: '#f97316',
      statKey: 'might',
      rarityMult: mult,
    },
    {
      uid: nextUid('surge_haste'),
      kind: 'stat_surge',
      category: 'Blessing',
      rarity,
      title: 'Chrono Overclock',
      subtitle: 'Endgame Blessing (Haste)',
      summary: 'Permanently tightens cooldowns and boosts swiftness.',
      effects: [
        { label: 'Cooldowns', value: `-${Math.round(7.5 * mult)}%` },
        { label: 'Move Speed', value: `+${Math.round(5.5 * mult)}%` },
      ],
      synergyHint: 'Repeatable Endgame Boon',
      banishKey: 'fallback:haste',
      color: '#38bdf8',
      statKey: 'haste',
      rarityMult: mult,
    },
    {
      uid: nextUid('surge_heal'),
      kind: 'stat_surge',
      category: 'Blessing',
      rarity,
      title: 'Sanctuary Draught',
      subtitle: 'Endgame Blessing (Vitality)',
      summary: 'Restores 45% HP and fortifies maximum vitality.',
      effects: [
        { label: 'Heal', value: '+45% HP' },
        { label: 'Max HP', value: `+${Math.round(12 * mult)}` },
      ],
      synergyHint: 'Repeatable Endgame Boon',
      banishKey: 'fallback:heal',
      color: '#22c55e',
      statKey: 'heal',
      rarityMult: mult,
    },
    {
      uid: nextUid('surge_shards'),
      kind: 'stat_surge',
      category: 'Blessing',
      rarity,
      title: 'Astral Reservoir',
      subtitle: 'Endgame Blessing (Rewards)',
      summary: 'Grants Soul Shards and boosts Critical Power.',
      effects: [
        { label: 'Soul Shards', value: `+${Math.round(12 * mult)}` },
        { label: 'Crit Rate', value: `+${Math.round(4 * mult)}%` },
      ],
      synergyHint: 'Repeatable Endgame Boon',
      banishKey: 'fallback:shards',
      color: '#fbbf24',
      statKey: 'shards',
      rarityMult: mult,
    },
  ];
}

function buildCandidatePool(ctx: DraftContext): PoolCandidate[] {
  const { weapons, passives, perks, playerLevel, luck, banishedKeys, isChest } = ctx;
  const minRarity: Rarity = isChest ? 'Rare' : 'Common';
  const cw = UPGRADE_DRAFT_CONFIG.categoryWeights;
  const candidates: PoolCandidate[] = [];

  // 1. Ready Synergy Evolutions (Weapon Lv 3+ + matching Passive)
  for (const w of weapons) {
    if (w.evolved || w.level < 3) continue;
    const def = WEAPONS[w.id];
    const hasSynPassive = passives.some((p) => p.id === def.synergyPassive);
    if (hasSynPassive && !banishedKeys?.has(`synergy:${w.id}`)) {
      candidates.push({
        banishKey: `synergy:${w.id}`,
        weight: cw.synergyEvolution,
        categoryGroup: 'synergy',
        build: () => buildSynergyChoice(w),
      });
    }
  }

  // 2. Existing Weapon Upgrades (< Lv 5)
  for (const w of weapons) {
    if (w.level >= 5) continue;
    if (banishedKeys?.has(`weapon:${w.id}`)) continue;
    candidates.push({
      banishKey: `weapon:${w.id}`,
      weight: cw.weaponUpgrade,
      categoryGroup: 'weapon_upgrade',
      build: () => buildWeaponUpgradeChoice(w, rollRarity(playerLevel, luck, minRarity, isChest), passives),
    });
  }

  // 3. New Weapon Unlocks (respecting 5-weapon cap)
  if (weapons.length < UPGRADE_DRAFT_CONFIG.maxWeaponSlots) {
    for (const wDef of WEAPON_LIST) {
      if (weapons.some((w) => w.id === wDef.id)) continue;
      if (banishedKeys?.has(`weapon:${wDef.id}`)) continue;
      candidates.push({
        banishKey: `weapon:${wDef.id}`,
        weight: cw.weaponUnlock,
        categoryGroup: 'weapon_unlock',
        build: () => buildWeaponUnlockChoice(wDef, rollRarity(playerLevel, luck, minRarity, isChest), passives),
      });
    }
  }

  // 4. Passives (upgrade existing or unlock new respecting 5-passive cap)
  const passiveSlotsFull = passives.length >= UPGRADE_DRAFT_CONFIG.maxPassiveSlots;
  for (const pDef of PASSIVE_LIST) {
    const owned = passives.find((p) => p.id === pDef.id);
    const curLvl = owned ? owned.level : 0;
    if (!owned && passiveSlotsFull) continue;
    if (curLvl >= pDef.maxLevel) continue;
    if (banishedKeys?.has(`passive:${pDef.id}`)) continue;
    candidates.push({
      banishKey: `passive:${pDef.id}`,
      weight: owned ? cw.passive + 5 : cw.passive,
      categoryGroup: 'passive',
      build: () => buildPassiveChoice(pDef, curLvl, rollRarity(playerLevel, luck, minRarity, isChest), weapons),
    });
  }

  // 5. Conditional & Build-Defining Perks
  for (const perk of PERK_LIST) {
    if (banishedKeys?.has(`perk:${perk.id}`)) continue;
    if (!isPerkEligible(perk, weapons, perks)) continue;
    const owned = perks.find((p) => p.id === perk.id);
    const curRank = owned ? owned.rank : 0;
    candidates.push({
      banishKey: `perk:${perk.id}`,
      weight: cw.perk + (owned ? 4 : 0),
      categoryGroup: 'perk',
      build: () => buildPerkChoice(perk, curRank, isChest ? 'Epic' : 'Rare'),
    });
  }

  return candidates;
}

/**
 * Counts how many distinct non-fallback upgrade choices remain in the pool.
 * Used to disable Banish before the pool is emptied completely.
 */
export function countDistinctRemainingPoolOptions(ctx: DraftContext): number {
  return buildCandidatePool(ctx).length;
}

function pickWeightedCandidate(pool: PoolCandidate[], preferredNonDuplicateKeys?: ReadonlySet<string>): PoolCandidate {
  const effectivePool =
    preferredNonDuplicateKeys && pool.some((c) => !preferredNonDuplicateKeys.has(c.banishKey))
      ? pool.filter((c) => !preferredNonDuplicateKeys.has(c.banishKey))
      : pool;

  const totalW = effectivePool.reduce((acc, c) => acc + c.weight, 0);
  let roll = Math.random() * totalW;
  for (const item of effectivePool) {
    roll -= item.weight;
    if (roll <= 0) return item;
  }
  return effectivePool[effectivePool.length - 1];
}

/**
 * Rolls smart, diverse upgrade cards:
 * - Standard level-up: `normalSlots` (default 2) core/synergy/perk picks + 1 Timed Surge = 3 cards.
 * - Chest / Pure draft (`includeTimed: false`): `normalSlots` high-tier core/evolution/perk picks.
 */
export function rollUpgradeChoices(ctx: DraftContext): UpgradeChoice[] {
  const normalSlots = ctx.normalSlots ?? 2;
  const includeTimed = ctx.includeTimed ?? !ctx.isChest;
  const pool = buildCandidatePool(ctx);

  const selected: UpgradeChoice[] = [];
  const usedKeys = new Set<string>();
  const usedGroups = new Set<string>();

  // Prioritize ready Synergy Evolutions first (guarantee up to 1 per draft when available, or all for chests)
  const synergies = pool.filter((c) => c.categoryGroup === 'synergy');
  let remaining = pool.filter((c) => c.categoryGroup !== 'synergy');

  for (const syn of synergies) {
    if (selected.length >= normalSlots) break;
    selected.push(syn.build());
    usedKeys.add(syn.banishKey);
    usedGroups.add('synergy');
  }

  // Pick remaining normal slots with diversity & reroll no-repeat awareness
  while (selected.length < normalSlots && remaining.length > 0) {
    // Prefer a category not yet shown in this hand if available
    const diverseSubset = remaining.filter((c) => !usedGroups.has(c.categoryGroup));
    const drawPool = diverseSubset.length > 0 ? diverseSubset : remaining;

    const chosen = pickWeightedCandidate(drawPool, ctx.previousBanishKeys);
    selected.push(chosen.build());
    usedKeys.add(chosen.banishKey);
    usedGroups.add(chosen.categoryGroup);
    remaining = remaining.filter((c) => c.banishKey !== chosen.banishKey);
  }

  // Endgame fallback if all eligible owned slots are maxed out
  if (selected.length < normalSlots) {
    const fallbackRarity = rollRarity(ctx.playerLevel, ctx.luck, ctx.isChest ? 'Rare' : 'Common', ctx.isChest);
    const fallbacks = buildFallbackBlessings(fallbackRarity);
    for (const fb of fallbacks) {
      if (selected.length >= normalSlots) break;
      if (!selected.some((s) => s.statKey === fb.statKey)) {
        selected.push(fb);
      }
    }
  }

  if (includeTimed) {
    selected.push(buildTimedChoice(ctx.banishedKeys, ctx.previousBanishKeys));
  }

  return selected;
}

/**
 * Guaranteed high-tier multi-upgrade draft for Boss drops / Reward Chests.
 * Prioritizes ready Synergy Evolutions first, then highest-tier owned upgrades & perks.
 */
export function rollChestMultiUpgrades(ctx: DraftContext, count = 3): UpgradeChoice[] {
  return rollUpgradeChoices({
    ...ctx,
    isChest: true,
    normalSlots: count,
    includeTimed: false,
  });
}
