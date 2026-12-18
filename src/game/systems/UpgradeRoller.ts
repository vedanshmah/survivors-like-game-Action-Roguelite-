import {
  HEROES,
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
  HeroId,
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
    title: 'Map Magnet',
    duration: 7,
    summary: 'Pulls every XP gem on the map to you.',
    effectLabel: 'Duration',
    effectValue: '7s Pull All',
    permLabel: 'Permanent',
    permValue: '+8% Range',
  },
  {
    id: 'double_attack',
    title: 'Double Damage',
    duration: 8,
    summary: 'Doubles all weapon damage briefly.',
    effectLabel: 'Duration',
    effectValue: '8s (2.0x DMG)',
    permLabel: 'Permanent',
    permValue: '+6% DMG',
  },
  {
    id: 'regen_surge',
    title: 'Fast Heal',
    duration: 8,
    summary: 'Rapidly heals your health over time.',
    effectLabel: 'Duration',
    effectValue: '8s (+14 HP/s)',
    permLabel: 'Instant',
    permValue: '+25 HP & +10 Max',
  },
  {
    id: 'frenzy_haste',
    title: 'Speed Rush',
    duration: 8,
    summary: 'Big boost to move and attack speed.',
    effectLabel: 'Duration',
    effectValue: '8s (+65% Speed)',
    permLabel: 'Permanent',
    permValue: '+5% Move Speed',
  },
  {
    id: 'crit_overload',
    title: 'Crit Rush',
    duration: 9,
    summary: 'Huge boost to critical hit chance.',
    effectLabel: 'Duration',
    effectValue: '9s (+45% Crit)',
    permLabel: 'Permanent',
    permValue: '+4% Crit',
  },
];

export interface DraftContext {
  heroId?: HeroId;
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
  categoryGroup: 'synergy' | 'weapon_upgrade' | 'weapon_unlock' | 'passive' | 'class' | 'perk';
  build: () => UpgradeChoice;
}

export function resolveActiveHero(heroId: HeroId | undefined, weapons: ActiveWeaponState[]): HeroId {
  if (heroId) return heroId;
  const firstId = weapons[0]?.id;
  if (firstId === 'solar_glaive') return 'vanguard';
  if (firstId === 'venom_needles') return 'nightstalker';
  if (firstId === 'frost_nova') return 'soulbinder';
  return 'arcanist';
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
 * Checks whether a Class upgrade or Perk is eligible for the active hero, weapon, and level.
 */
export function isPerkEligible(
  perk: PerkDef,
  weapons: ActiveWeaponState[],
  perks: ActivePerkState[],
  playerLevel = 4,
  heroId?: HeroId
): boolean {
  if (playerLevel < UPGRADE_DRAFT_CONFIG.advancedUpgradesMinLevel) return false;
  const activeHero = resolveActiveHero(heroId, weapons);
  if (perk.requiredHero && perk.requiredHero !== activeHero) return false;

  const existing = perks.find((p) => p.id === perk.id);
  if (existing && existing.rank >= perk.maxRank) return false;

  const hasWeapon = (id: WeaponId) => weapons.some((w) => w.id === id);
  const hasEvolved = (id: WeaponId) => weapons.some((w) => w.id === id && w.evolved);
  const hasBurnPerk = perks.some((p) => p.id === 'brawler_blazing_spin');

  if (perk.requiresElement === 'burn') {
    return hasWeapon('meteor_mortar') || hasEvolved('solar_glaive') || hasBurnPerk;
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

function getWeaponEvolutionPairWeapons(passiveId: string, activeHero: HeroId): WeaponDef[] {
  const heroWeaponId = HEROES[activeHero].startingWeapon;
  const heroMatch = WEAPONS[heroWeaponId];
  if (heroMatch && heroMatch.synergyPassive === passiveId) return [heroMatch];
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
      label: w.id === 'solar_glaive' ? 'Blades' : w.id === 'stormcaller' ? 'Jumps' : 'Shots',
      value: `${curCount} -> ${nextCount}`,
    });
  } else if (nextStep.areaMult > curStep.areaMult) {
    const curA = Math.round(curStep.areaMult * 100);
    const nxtA = Math.round(nextStep.areaMult * 100);
    effects.push({ label: 'Size', value: `${curA}% -> ${nxtA}%` });
  } else if (nextStep.bonusPierce > curStep.bonusPierce) {
    effects.push({
      label: 'Pierce',
      value: `${def.basePierce + curStep.bonusPierce} -> ${def.basePierce + nextStep.bonusPierce}`,
    });
  } else {
    effects.push({ label: 'Bonus', value: nextStep.highlight });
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
    synergyHint: evolutionReady ? `MAX UPGRADE READY! (${pairDef.name})` : `Combines with: ${pairDef.name}`,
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
      { label: 'Style', value: def.patternTag },
    ],
    synergyHint: `Combines with: ${pairDef.name}`,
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
    subtitle: `MAX UPGRADE (${def.name})`,
    summary: def.synergyDesc,
    effects: [
      { label: 'Upgrade', value: `${def.name} -> ${def.evolvedName}` },
      { label: 'Damage', value: `${curDmg} -> ${evoDmg}` },
      { label: 'Paired Item', value: pairDef.name },
    ],
    synergyHint: `MAX UPGRADE READY · ${pairDef.name}`,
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
  weapons: ActiveWeaponState[],
  activeHero: HeroId
): UpgradeChoice {
  const mult = RARITY_MULTIPLIER[rarity];
  const scale = 0.85 + mult * 0.15;
  const nextLevel = Math.min(pDef.maxLevel, currentLevel + 1);

  const b = pDef.perLevelBonus;
  const effects: Array<{ label: string; value: string }> = [];

  if (b.cooldownReduction) {
    const cur = Math.round(currentLevel * b.cooldownReduction * 100);
    const add = Math.round(b.cooldownReduction * scale * 100);
    effects.push({ label: 'Attack Speed', value: `+${cur}% -> +${Math.min(58, cur + add)}%` });
  }
  if (b.moveSpeed) {
    const cur = Math.round(currentLevel * b.moveSpeed * 100);
    const add = Math.round(b.moveSpeed * scale * 100);
    effects.push({ label: 'Move Speed', value: `+${cur}% -> +${cur + add}%` });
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
    effects.push({ label: 'Range', value: `+${curP}% -> +${curP + addP}%` });
  }
  if (b.xpMultiplier) {
    const curX = Math.round(currentLevel * b.xpMultiplier * 100);
    const addX = Math.round(b.xpMultiplier * scale * 100);
    effects.push({ label: 'XP Gain', value: `+${curX}% -> +${curX + addX}%` });
  }
  if (b.areaMultiplier) {
    const curA = Math.round(currentLevel * b.areaMultiplier * 100);
    const addA = Math.round(b.areaMultiplier * scale * 100);
    effects.push({ label: 'Range / Size', value: `+${curA}% -> +${curA + addA}%` });
  }
  if (b.bonusProjectiles) {
    const curB = Math.floor(currentLevel / 2) + (currentLevel >= 5 ? 1 : 0);
    const nxtB = Math.floor(nextLevel / 2) + (nextLevel >= 5 ? 1 : 0);
    const extraLabel =
      activeHero === 'vanguard'
        ? 'Extra Blades'
        : activeHero === 'soulbinder'
          ? 'Extra Hits'
          : 'Extra Shots';
    effects.push({
      label: extraLabel,
      value: nxtB > curB ? `+${curB} -> +${nxtB}` : `+${curB} (next at Rank ${nextLevel % 2 === 0 ? nextLevel : nextLevel + 1})`,
    });
  }
  if (b.might) {
    const curM = Math.round(currentLevel * b.might * 100);
    const addM = Math.round(b.might * scale * 100);
    effects.push({ label: 'Damage', value: `+${curM}% -> +${curM + addM}%` });
  }
  if (b.dotMultiplier) {
    const curD = Math.round(currentLevel * b.dotMultiplier * 100);
    const addD = Math.round(b.dotMultiplier * scale * 100);
    effects.push({ label: 'Burn/Poison', value: `+${curD}% -> +${curD + addD}%` });
  }

  let customTitle = pDef.name;
  let customSummary = pDef.description;
  if (pDef.id === 'amplifier_prism') {
    if (activeHero === 'vanguard') {
      customTitle = 'Wider & More Blades';
      customSummary = 'Wider blade reach and +1 blade every 2 ranks.';
    } else if (activeHero === 'soulbinder') {
      customTitle = 'Bigger Freeze Range';
      customSummary = 'Bigger freeze blasts and stronger ring area.';
    }
  }

  const pairedWeapons = getWeaponEvolutionPairWeapons(pDef.id, activeHero);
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
    title: customTitle,
    subtitle: currentLevel === 0 ? 'New Boost (Rank 1)' : `Rank ${currentLevel} -> ${nextLevel}`,
    summary: customSummary,
    effects: effects.slice(0, 3),
    synergyHint: evoReadyWeapon
      ? `MAX UPGRADE READY! (${evoReadyWeapon.name})`
      : HEROES[activeHero].startingWeapon && WEAPONS[HEROES[activeHero].startingWeapon].synergyPassive === pDef.id
        ? `Combines with: ${ownedPairNames}`
        : undefined,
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
      effects.push({ label: 'Bonus DMG', value: `+${curD}% -> +${nxtD}%` });
      effects.push({ label: 'Jump Range', value: `+${curR}% -> +${nxtR}%` });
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
      effects.push({ label: 'Cold Blast', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Slow Time', value: `${pb.phantomDash.chillSec}s` });
      break;
    }
    case 'momentum_surge': {
      const curH = Math.round(curRank * pb.momentumSurge.hastePerRank * 100);
      const nxtH = Math.round(nextRank * pb.momentumSurge.hastePerRank * 100);
      const curC = Math.round(curRank * pb.momentumSurge.critPerRank * 100);
      const nxtC = Math.round(nextRank * pb.momentumSurge.critPerRank * 100);
      effects.push({ label: 'Dash Speed', value: `+${curH}% -> +${nxtH}%` });
      effects.push({ label: 'Dash Crit', value: `+${curC}% -> +${nxtC}%` });
      break;
    }
    case 'thorns_pulse': {
      const curDmg = curRank === 0 ? 0 : Math.round(pb.thornsPulse.baseDamage * (1 + (curRank - 1) * 0.5));
      const nxtDmg = Math.round(pb.thornsPulse.baseDamage * (1 + (nextRank - 1) * 0.5));
      effects.push({ label: 'Blast DMG', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Cooldown', value: `${pb.thornsPulse.cooldownSec.toFixed(1)}s` });
      break;
    }
    case 'aegis_ward': {
      const curHeal = Math.round(curRank * pb.aegisWard.healRatioPerRank * 100);
      const nxtHeal = Math.round(nextRank * pb.aegisWard.healRatioPerRank * 100);
      effects.push({ label: 'Heal', value: `${curHeal}% -> ${nxtHeal}%` });
      effects.push({ label: 'Shield', value: `35% (${pb.aegisWard.drDurationSec}s)` });
      break;
    }
    case 'brawler_energy_slash': {
      const curDmg = curRank === 0 ? 0 : pb.brawlerSlash.baseDamage + (curRank - 1) * pb.brawlerSlash.damageStep;
      const nxtDmg = pb.brawlerSlash.baseDamage + (nextRank - 1) * pb.brawlerSlash.damageStep;
      const nxtRad = +(pb.brawlerSlash.baseRadius + (nextRank - 1) * pb.brawlerSlash.radiusStep).toFixed(1);
      effects.push({ label: 'Wave DMG', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Reach', value: `${nxtRad}m` });
      break;
    }
    case 'brawler_ground_slam': {
      const curDmg = curRank === 0 ? 0 : pb.brawlerSlam.baseDamage + (curRank - 1) * pb.brawlerSlam.damageStep;
      const nxtDmg = pb.brawlerSlam.baseDamage + (nextRank - 1) * pb.brawlerSlam.damageStep;
      effects.push({ label: 'Slam DMG', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Blast Size', value: `${(pb.brawlerSlam.baseRadius + (nextRank - 1) * pb.brawlerSlam.radiusStep).toFixed(1)}m` });
      break;
    }
    case 'brawler_heavy_blades': {
      const curSz = Math.round(curRank * pb.brawlerHeavyBlades.sizePerRank * 100);
      const nxtSz = Math.round(nextRank * pb.brawlerHeavyBlades.sizePerRank * 100);
      const curB = Math.round(curRank * pb.brawlerHeavyBlades.bossDmgPerRank * 100);
      const nxtB = Math.round(nextRank * pb.brawlerHeavyBlades.bossDmgPerRank * 100);
      effects.push({ label: 'Blade Size', value: `+${curSz}% -> +${nxtSz}%` });
      effects.push({ label: 'Boss/Elite DMG', value: `+${curB}% -> +${nxtB}%` });
      break;
    }
    case 'brawler_blazing_spin': {
      const curDps = curRank * pb.brawlerBlazingSpin.burnDpsPerRank;
      const nxtDps = nextRank * pb.brawlerBlazingSpin.burnDpsPerRank;
      effects.push({ label: 'Burn DPS', value: `${curDps} -> ${nxtDps}` });
      effects.push({ label: 'Duration', value: `${pb.brawlerBlazingSpin.durationSec}s` });
      break;
    }
    case 'shooter_split_shots': {
      const curPct = curRank === 0 ? 0 : Math.round((pb.shooterSplit.dmgRatioBase + (curRank - 1) * pb.shooterSplit.dmgRatioStep) * 100);
      const nxtPct = Math.round((pb.shooterSplit.dmgRatioBase + (nextRank - 1) * pb.shooterSplit.dmgRatioStep) * 100);
      effects.push({ label: 'Split DMG', value: `${curPct}% -> ${nxtPct}%` });
      effects.push({ label: 'Mini Shots', value: `${pb.shooterSplit.boltsPerHit}` });
      break;
    }
    case 'shooter_piercing_bolts': {
      effects.push({ label: 'Extra Pierce', value: `+${curRank} -> +${nextRank}` });
      effects.push({ label: 'Applies To', value: 'Homing Shots' });
      break;
    }
    case 'shooter_rapid_burst': {
      const curN = curRank === 0 ? 0 : 2 + curRank;
      const nxtN = 2 + nextRank;
      effects.push({ label: 'Dash Shots', value: `${curN} -> ${nxtN}` });
      effects.push({ label: 'Trigger', value: 'On Dash' });
      break;
    }
    case 'shooter_chain_spark': {
      const curDmg = curRank === 0 ? 0 : pb.shooterChainSpark.baseDamage + (curRank - 1) * pb.shooterChainSpark.damageStep;
      const nxtDmg = pb.shooterChainSpark.baseDamage + (nextRank - 1) * pb.shooterChainSpark.damageStep;
      effects.push({ label: 'Zap DMG', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Jumps', value: nextRank >= 3 ? '2' : '1' });
      break;
    }
    case 'spiker_spike_nova': {
      const curN = curRank === 0 ? 0 : pb.spikerNova.baseSpikes + (curRank - 1) * pb.spikerNova.spikesStep;
      const nxtN = pb.spikerNova.baseSpikes + (nextRank - 1) * pb.spikerNova.spikesStep;
      effects.push({ label: 'Ring Spikes', value: `${curN} -> ${nxtN}` });
      effects.push({ label: 'Trigger', value: 'On Dash' });
      break;
    }
    case 'spiker_toxic_pop': {
      const curDps = curRank * pb.spikerToxicPop.dpsPerRank;
      const nxtDps = nextRank * pb.spikerToxicPop.dpsPerRank;
      effects.push({ label: 'Cloud DPS', value: `${curDps} -> ${nxtDps}` });
      effects.push({ label: 'Cloud Size', value: `${(pb.spikerToxicPop.radiusBase + (nextRank - 1) * pb.spikerToxicPop.radiusStep).toFixed(1)}m` });
      break;
    }
    case 'spiker_ricochet': {
      effects.push({ label: 'Bounces', value: `${curRank} -> ${nextRank}` });
      effects.push({ label: 'Trigger', value: 'Crits & Pillars' });
      break;
    }
    case 'spiker_double_volley': {
      const curPct = curRank === 0 ? 0 : Math.round((pb.spikerDoubleVolley.dmgRatioBase + (curRank - 1) * pb.spikerDoubleVolley.dmgRatioStep) * 100);
      const nxtPct = Math.round((pb.spikerDoubleVolley.dmgRatioBase + (nextRank - 1) * pb.spikerDoubleVolley.dmgRatioStep) * 100);
      effects.push({ label: '2nd Fan DMG', value: `${curPct}% -> ${nxtPct}%` });
      effects.push({ label: 'Delay', value: `${pb.spikerDoubleVolley.delaySec}s` });
      break;
    }
    case 'pulser_double_pulse': {
      const curPct = curRank === 0 ? 0 : Math.round((pb.pulserDoublePulse.dmgRatioBase + (curRank - 1) * pb.pulserDoublePulse.dmgRatioStep) * 100);
      const nxtPct = Math.round((pb.pulserDoublePulse.dmgRatioBase + (nextRank - 1) * pb.pulserDoublePulse.dmgRatioStep) * 100);
      effects.push({ label: 'Echo DMG', value: `${curPct}% -> ${nxtPct}%` });
      effects.push({ label: 'Delay', value: `${pb.pulserDoublePulse.delaySec}s` });
      break;
    }
    case 'pulser_frozen_zone': {
      effects.push({ label: 'Zone DPS', value: `${curRank * pb.pulserFrozenZone.dpsPerRank} -> ${nextRank * pb.pulserFrozenZone.dpsPerRank}` });
      effects.push({ label: 'Duration', value: `${pb.pulserFrozenZone.durationSec}s` });
      break;
    }
    case 'pulser_shatter_blast': {
      const curDmg = curRank === 0 ? 0 : pb.pulserShatterBlast.baseDamage + (curRank - 1) * pb.pulserShatterBlast.damageStep;
      const nxtDmg = pb.pulserShatterBlast.baseDamage + (nextRank - 1) * pb.pulserShatterBlast.damageStep;
      effects.push({ label: 'Blast DMG', value: `${curDmg} -> ${nxtDmg}` });
      effects.push({ label: 'Blast Size', value: `${pb.pulserShatterBlast.radius}m` });
      break;
    }
    case 'pulser_pulse_rush': {
      const curCd = curRank === 0 ? 0 : Math.round((pb.pulserPulseRush.cdResetBase + (curRank - 1) * pb.pulserPulseRush.cdResetStep) * 100);
      const nxtCd = Math.round((pb.pulserPulseRush.cdResetBase + (nextRank - 1) * pb.pulserPulseRush.cdResetStep) * 100);
      effects.push({ label: 'Cooldown Cut', value: `${curCd}% -> ${nxtCd}%` });
      effects.push({ label: 'Dash Ring', value: `${(pb.pulserPulseRush.miniRadiusBase + (nextRank - 1) * pb.pulserPulseRush.miniRadiusStep).toFixed(1)}m` });
      break;
    }
  }

  return {
    uid: nextUid(`perk_${perk.id}`),
    kind: 'perk',
    category: perk.category === 'Class' ? 'Class' : 'Perk',
    rarity,
    title: perk.name,
    subtitle: `${perk.category === 'Class' ? 'Class Upgrade' : `${perk.category} Bonus`} · Rank ${curRank} -> ${nextRank}`,
    summary: perk.description,
    effects,
    synergyHint: perk.category === 'Class' ? 'Class Mutation' : `${perk.category} Bonus`,
    banishKey: `perk:${perk.id}`,
    currentLevel: curRank,
    nextLevel: nextRank,
    maxLevel: perk.maxRank,
    color: perk.color,
    perkId: perk.id,
    rarityMult: mult,
  };
}

function isTimeBasedPerkCandidate(candidate: PoolCandidate): boolean {
  if (candidate.categoryGroup !== 'class' && candidate.categoryGroup !== 'perk') return false;
  const perkId = candidate.banishKey.replace(/^perk:/, '');
  const perk = PERK_LIST.find((p) => p.id === perkId);
  if (!perk) return false;
  return (
    perk.baseCooldownSec > 0 ||
    perk.id === 'momentum_surge' ||
    perk.id === 'brawler_blazing_spin' ||
    perk.id === 'pulser_frozen_zone'
  );
}

function getEligibleTimedTemplates(excludeBanished?: ReadonlySet<string>): TimedTemplate[] {
  return TIMED_BUFF_POOL.filter((b) => !excludeBanished?.has(`timed:${b.id}`));
}

function buildTimedChoice(excludeBanished?: ReadonlySet<string>, previousKeys?: ReadonlySet<string>): UpgradeChoice | null {
  let candidates = getEligibleTimedTemplates(excludeBanished);
  if (candidates.length === 0) return null;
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
    subtitle: `${tpl.duration}s Timed Boost`,
    summary: tpl.summary,
    effects: [
      { label: tpl.effectLabel, value: tpl.effectValue },
      { label: tpl.permLabel, value: tpl.permValue },
    ],
    synergyHint: 'Timed Boost + Small Keeper',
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
      title: 'Power Up',
      subtitle: 'Bonus Upgrade (Damage)',
      summary: 'Increases all weapon damage and pushback.',
      effects: [
        { label: 'All Damage', value: `+${Math.round(12 * mult)}%` },
        { label: 'Pushback', value: `+${Math.round(10 * mult)}%` },
      ],
      synergyHint: 'Repeatable Bonus',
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
      title: 'Speed Up',
      subtitle: 'Bonus Upgrade (Speed)',
      summary: 'Faster weapon fire rate and movement.',
      effects: [
        { label: 'Cooldowns', value: `-${Math.round(7.5 * mult)}%` },
        { label: 'Move Speed', value: `+${Math.round(5.5 * mult)}%` },
      ],
      synergyHint: 'Repeatable Bonus',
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
      title: 'Health Pack',
      subtitle: 'Bonus Upgrade (HP)',
      summary: 'Restores 45% HP and adds max HP.',
      effects: [
        { label: 'Heal', value: '+45% HP' },
        { label: 'Max HP', value: `+${Math.round(12 * mult)}` },
      ],
      synergyHint: 'Repeatable Bonus',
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
      title: 'Gem Pack',
      subtitle: 'Bonus Upgrade (Gems)',
      summary: 'Gives bonus Gems and extra crit chance.',
      effects: [
        { label: 'Gems', value: `+${Math.round(12 * mult)}` },
        { label: 'Crit Rate', value: `+${Math.round(4 * mult)}%` },
      ],
      synergyHint: 'Repeatable Bonus',
      banishKey: 'fallback:shards',
      color: '#fbbf24',
      statKey: 'shards',
      rarityMult: mult,
    },
  ];
}

function buildCandidatePool(ctx: DraftContext): PoolCandidate[] {
  const { weapons, passives, perks, playerLevel, luck, banishedKeys, isChest } = ctx;
  const activeHero = resolveActiveHero(ctx.heroId, weapons);
  const heroWeaponId = HEROES[activeHero].startingWeapon;
  const minRarity: Rarity = isChest ? 'Rare' : 'Common';
  const cw = UPGRADE_DRAFT_CONFIG.categoryWeights;
  const candidates: PoolCandidate[] = [];
  const allowAdvanced = playerLevel >= UPGRADE_DRAFT_CONFIG.advancedUpgradesMinLevel;

  // 1. Ready Core Weapon Evolution (Lv 4+ when Core Weapon Lv 3+ & matching Passive owned)
  if (allowAdvanced) {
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
  }

  // 2. Character's Core Weapon Upgrades (< Lv 5; NEVER offer cross-class weapons)
  for (const w of weapons) {
    if (w.id !== heroWeaponId && w.level >= 5) continue;
    if (w.level >= 5) continue;
    if (banishedKeys?.has(`weapon:${w.id}`)) continue;
    candidates.push({
      banishKey: `weapon:${w.id}`,
      weight: cw.weaponUpgrade,
      categoryGroup: 'weapon_upgrade',
      build: () => buildWeaponUpgradeChoice(w, rollRarity(playerLevel, luck, minRarity, isChest), passives),
    });
  }

  // Safety fallback only if character somehow owns 0 weapons (never cross-class)
  if (weapons.length === 0 && !banishedKeys?.has(`weapon:${heroWeaponId}`)) {
    const heroWeaponDef = WEAPONS[heroWeaponId];
    candidates.push({
      banishKey: `weapon:${heroWeaponId}`,
      weight: cw.weaponUpgrade,
      categoryGroup: 'weapon_unlock',
      build: () => buildWeaponUnlockChoice(heroWeaponDef, rollRarity(playerLevel, luck, minRarity, isChest), passives),
    });
  }

  // 3. Universal Basic Passives (upgrade existing or unlock new respecting 5-passive cap)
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
      build: () => buildPassiveChoice(pDef, curLvl, rollRarity(playerLevel, luck, minRarity, isChest), weapons, activeHero),
    });
  }

  // 4. Character-Locked Dynamic Class Upgrades & Conditional Perks (Lv 4+ only)
  if (allowAdvanced) {
    for (const perk of PERK_LIST) {
      if (banishedKeys?.has(`perk:${perk.id}`)) continue;
      if (!isPerkEligible(perk, weapons, perks, playerLevel, activeHero)) continue;
      const owned = perks.find((p) => p.id === perk.id);
      const curRank = owned ? owned.rank : 0;
      const isClass = perk.category === 'Class';
      candidates.push({
        banishKey: `perk:${perk.id}`,
        weight: (isClass ? cw.classMutation : cw.perk) + (owned ? 6 : 0),
        categoryGroup: isClass ? 'class' : 'perk',
        build: () => buildPerkChoice(perk, curRank, isChest ? 'Epic' : 'Rare'),
      });
    }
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
 * - Standard level-up: guarantees 1 eligible time-based power-up + 2 core/synergy/perk picks = 3 cards.
 * - Chest / Pure draft (`includeTimed: false`): `normalSlots` high-tier core/evolution/perk picks.
 */
export function rollUpgradeChoices(ctx: DraftContext): UpgradeChoice[] {
  const hasEligibleTimedBuff = getEligibleTimedTemplates(ctx.banishedKeys).length > 0;
  const pool = buildCandidatePool(ctx);
  const hasEligibleTimePerk = pool.some(isTimeBasedPerkCandidate);

  const wantsTimed =
    ctx.includeTimed !== undefined
      ? ctx.includeTimed
      : !ctx.isChest && Math.random() < UPGRADE_DRAFT_CONFIG.timedBuffLevelUpChance;

  const includeTimedBuffSlot = wantsTimed && hasEligibleTimedBuff;
  const needTimePerkGuarantee = wantsTimed && !includeTimedBuffSlot && hasEligibleTimePerk;
  const normalSlots = ctx.normalSlots ?? (includeTimedBuffSlot ? 2 : 3);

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

  // If all timed buffs were removed but a time-based perk exists, reserve 1 normal slot for it
  if (needTimePerkGuarantee && selected.length < normalSlots) {
    const timePerks = remaining.filter(isTimeBasedPerkCandidate);
    if (timePerks.length > 0) {
      const chosenTimePerk = pickWeightedCandidate(timePerks, ctx.previousBanishKeys);
      selected.push(chosenTimePerk.build());
      usedKeys.add(chosenTimePerk.banishKey);
      usedGroups.add(chosenTimePerk.categoryGroup);
      remaining = remaining.filter((c) => c.banishKey !== chosenTimePerk.banishKey);
    }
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

  if (includeTimedBuffSlot) {
    const timedChoice = buildTimedChoice(ctx.banishedKeys, ctx.previousBanishKeys);
    if (timedChoice) selected.push(timedChoice);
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
