export type Rarity = 'Common' | 'Rare' | 'Epic' | 'Legendary' | 'Synergy' | 'Timed';

export type WeaponId =
  | 'arcane_bolts'
  | 'solar_glaive'
  | 'stormcaller'
  | 'meteor_mortar'
  | 'frost_nova'
  | 'venom_needles';

export type PassiveId =
  | 'chrono_feather'
  | 'ruby_heart'
  | 'eagle_eye'
  | 'magnetite_core'
  | 'amplifier_prism'
  | 'berserker_sigil';

export type LootType =
  | 'xp_small'
  | 'xp_med'
  | 'xp_large'
  | 'xp_crimson'
  | 'gold'
  | 'shard'
  | 'heal'
  | 'magnet'
  | 'buff_overdrive'
  | 'buff_aegis'
  | 'buff_gold_rush'
  | 'chest';

export type ChestTier = 'common' | 'rare' | 'boss';

export type RelicId =
  | 'blood_chalice'
  | 'static_capacitor'
  | 'gilded_compass'
  | 'echo_hourglass'
  | 'obsidian_ward'
  | 'soul_lantern'
  | 'vampiric_fang';

export interface RelicDef {
  id: RelicId;
  name: string;
  description: string;
  shortStat: string;
  color: string;
}

export interface ShrineOffer {
  uid: string;
  kind: 'relic' | 'upgrade' | 'reroll_banish' | 'full_heal';
  title: string;
  description: string;
  price: number;
  purchased: boolean;
  color: string;
  relicId?: RelicId;
  upgradeChoice?: UpgradeChoice;
}

export interface ChestRevealPayload {
  tier: ChestTier;
  goldBonus: number;
  shardBonus: number;
  relicUnlocked: RelicDef | null;
  upgradeChoices: UpgradeChoice[];
}

export type TowerKind = 'heal' | 'power' | 'shield' | 'miniboss';

export interface HudPointerTarget {
  id: string;
  kind: 'chest' | 'shrine' | 'boss' | 'miniboss';
  tier?: ChestTier;
  label: string;
  color: string;
  screenX: number;
  screenY: number;
  angleRad: number;
  distance: number;
  offScreen: boolean;
}

export type PerkId =
  | 'volatile_ignition'
  | 'conductive_frost'
  | 'pandemic_spread'
  | 'phantom_dash'
  | 'momentum_surge'
  | 'thorns_pulse'
  | 'aegis_ward'
  | 'brawler_energy_slash'
  | 'brawler_ground_slam'
  | 'brawler_heavy_blades'
  | 'brawler_blazing_spin'
  | 'shooter_split_shots'
  | 'shooter_piercing_bolts'
  | 'shooter_rapid_burst'
  | 'shooter_chain_spark'
  | 'spiker_spike_nova'
  | 'spiker_toxic_pop'
  | 'spiker_ricochet'
  | 'spiker_double_volley'
  | 'pulser_double_pulse'
  | 'pulser_frozen_zone'
  | 'pulser_shatter_blast'
  | 'pulser_pulse_rush';

export type PerkCategory = 'Elemental' | 'Mobility' | 'Defense' | 'Class';

export interface PerkDef {
  id: PerkId;
  name: string;
  category: PerkCategory;
  description: string;
  color: string;
  maxRank: number;
  requiredHero?: HeroId;
  requiresAnyWeapon?: WeaponId[];
  requiresElement?: 'burn' | 'poison' | 'shock' | 'chill';
  requiresPairElements?: Array<'shock' | 'chill'>;
  baseCooldownSec: number;
  highlight: string;
}

export interface ActivePerkState {
  id: PerkId;
  rank: number;
}

export type EnemyArchetypeId =
  | 'imp'
  | 'golem'
  | 'spitter'
  | 'stalker'
  | 'blight'
  | 'frostmage'
  | 'pyromancer'
  | 'warden';

export type TimedBuffId =
  | 'xp_magnet'
  | 'double_attack'
  | 'regen_surge'
  | 'frenzy_haste'
  | 'crit_overload'
  | 'overdrive'
  | 'aegis'
  | 'gold_rush'
  | 'speed_pad';

export interface ActiveBuff {
  id: TimedBuffId;
  name: string;
  color: string;
  remaining: number;
  duration: number;
}

export type BossId =
  | 'dread_warden'
  | 'void_monarch'
  | 'frost_titan'
  | 'infernal_colossus'
  | 'soul_devourer';

export type BiomeId = 'sunken_ruins' | 'infernal_caldera' | 'frozen_abyss';

export interface BiomePalette {
  skyHex: string;
  fogHex: string;
  fogDensity: number;
  floorBase: string;
  floorTileA: string;
  floorTileB: string;
  floorCrack: string;
  floorRune: string;
  pathwayHex: string;
  stoneHex: string;
  accentHex: string;
  trimHex: string;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  rimColor: string;
  ambientParticleColor: string;
  barrierColor: string;
}

export interface BiomeDef {
  id: BiomeId;
  name: string;
  tagline: string;
  description: string;
  accentColor: string;
  unlockCost: number;
  milestoneUnlockText: string;
  goldBonusMult: number;
  shardBonusMult: number;
  rewardBadge: string;
  hazardName: string;
  hazardSummary: string;
  spawnWeightBias: Partial<Record<EnemyArchetypeId, number>>;
  palette: BiomePalette;
}

export type HeroId = 'vanguard' | 'arcanist' | 'nightstalker' | 'soulbinder';

export interface HeroSkinPalette {
  id: string;
  name: string;
  unlockNote: string;
  cloak: string;
  armor: string;
  trim: string;
  glow: string;
  trailColor: string;
}

export interface HeroDashConfig {
  speedMult: number;      // e.g. 3.1x moveSpeed
  durationSec: number;    // controls dash distance
  cooldownSec: number;    // per-hero base cooldown
  invulnDurationSec: number;
  traitName: string;
  traitDesc: string;
}

export interface WeaponLevelStep {
  damageMult: number;
  cooldownMult: number;
  areaMult: number;
  bonusCount: number;
  bonusPierce: number;
  highlight: string;
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  evolvedName: string;
  evolvedColor: string;
  synergyPassive: PassiveId;
  synergyDesc: string;
  description: string;
  patternTag: string;
  color: string;
  baseDamage: number;
  baseCooldown: number;
  baseRange: number;
  baseCount: number;
  baseArea: number;
  baseKnockback: number;
  basePierce: number;
  critBonus: number;
  dotType?: 'burn' | 'poison' | 'chill' | 'shock';
  dotDps?: number;
  dotDuration?: number;
  levelSteps: [WeaponLevelStep, WeaponLevelStep, WeaponLevelStep, WeaponLevelStep, WeaponLevelStep];
}

export interface PassiveDef {
  id: PassiveId;
  name: string;
  description: string;
  color: string;
  maxLevel: number;
  statLabel: string;
  perLevelBonus: {
    might?: number;
    moveSpeed?: number;
    cooldownReduction?: number;
    maxHp?: number;
    hpRegen?: number;
    critChance?: number;
    critMultiplier?: number;
    pickupRadius?: number;
    xpMultiplier?: number;
    areaMultiplier?: number;
    bonusProjectiles?: number;
    knockbackMultiplier?: number;
    dotMultiplier?: number;
  };
}

export interface HeroDef {
  id: HeroId;
  name: string;
  title: string;
  archetypeTag: string;
  startingWeapon: WeaponId;
  description: string;
  passiveName: string;
  passiveDesc: string;
  accentColor: string;
  unlockCost: number;
  milestoneUnlockText: string;
  dashConfig: HeroDashConfig;
  skins: HeroSkinPalette[];
  bonuses: {
    maxHp: number;
    moveSpeed: number;
    might: number;
    critChance: number;
    critMultiplier: number;
    armor: number;
    knockbackResist: number;
    cooldownReduction: number;
    dotMultiplier: number;
    xpMultiplier: number;
  };
}

export type UpgradeCategory =
  | 'Weapon'
  | 'Passive'
  | 'Evolution'
  | 'Perk'
  | 'Class'
  | 'Timed'
  | 'Blessing';

export type UpgradeKind =
  | 'weapon_unlock'
  | 'weapon_upgrade'
  | 'passive'
  | 'synergy'
  | 'perk'
  | 'stat_surge'
  | 'timed_buff';

export interface UpgradeEffectBadge {
  label: string;
  value: string;
}

export interface UpgradeChoice {
  uid: string;
  kind: UpgradeKind;
  category: UpgradeCategory;
  rarity: Rarity;
  title: string;
  subtitle: string;
  summary: string;
  effects: UpgradeEffectBadge[];
  synergyHint?: string;
  evolutionPair?: string;
  evolutionReady?: boolean;
  banishKey: string;
  currentLevel?: number;
  nextLevel?: number;
  maxLevel?: number;
  color: string;
  weaponId?: WeaponId;
  passiveId?: PassiveId;
  perkId?: PerkId;
  statKey?: 'heal' | 'might' | 'haste' | 'crit' | 'area' | 'shards';
  timedBuffId?: TimedBuffId;
  timedDuration?: number;
  rarityMult: number;
}

export interface ActiveWeaponState {
  id: WeaponId;
  level: number;
  evolved: boolean;
  cooldownTimer: number;
  totalDamage: number;
  bonusDamageMult: number;
  bonusAreaMult: number;
  bonusCount: number;
  bonusCooldownMult: number;
}

export interface ActivePassiveState {
  id: PassiveId;
  level: number;
}

export interface PlayerStats {
  maxHp: number;
  hp: number;
  hpRegen: number;
  armor: number;
  moveSpeed: number;
  might: number;
  cooldownReduction: number;
  areaMultiplier: number;
  bonusProjectiles: number;
  critChance: number;
  critMultiplier: number;
  knockbackMultiplier: number;
  dotMultiplier: number;
  pickupRadius: number;
  xpMultiplier: number;
  luck: number;
  revivesLeft: number;
}

export interface MetaUpgradeDef {
  id: keyof MetaState['upgrades'];
  name: string;
  description: string;
  maxRank: number;
  baseCost: number;
  costStep: number;
  perRankLabel: string;
}

export interface MetaState {
  version: number;
  soulShards: number;
  unlockedHeroes: HeroId[];
  selectedHero: HeroId;
  unlockedBiomes: BiomeId[];
  selectedBiome: BiomeId;
  unlockedSkins: Record<HeroId, string[]>;
  selectedSkins: Record<HeroId, string>;
  bossesDefeatedTotal: number;
  bestLevelReached: number;
  bestTimeSeconds: number;
  totalKills: number;
  totalRuns: number;
  upgrades: {
    vitality: number;
    might: number;
    swiftness: number;
    magnetism: number;
    greed: number;
    fortune: number;
  };
}

export interface HudSnapshot {
  phase: 'title' | 'controls' | 'playing' | 'levelup' | 'chest' | 'shrine' | 'paused' | 'gameover';
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  elapsedSeconds: number;
  kills: number;
  gold: number;
  goldEarned: number;
  soulShardsEarned: number;
  chestsOpened: number;
  goldOrbsCollected: number;
  rerollsLeft: number;
  banishesLeft: number;
  skipsUsed: number;
  pendingLevelUps: number;
  vacuumActiveTimer: number;
  frozenSlowTimer: number;
  frozenSlowMaxDuration: number;
  obsidianWardReady: boolean;
  dashCooldownRatio: number; // 0 = ready, 1 = just used
  dashCooldownRemaining: number;
  dashMaxCooldown: number;
  bossesDefeatedInRun: number;
  heroId: HeroId;
  skinId: string;
  biomeId: BiomeId;
  activeWisps: number;
  hitShieldCharges: number;
  towerStatus: {
    kind: TowerKind;
    label: string;
    sublabel: string;
    color: string;
    progressRatio: number;
    insideRing: boolean;
    locked: boolean;
  } | null;
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  perks: ActivePerkState[];
  relics: RelicId[];
  activeBuffs: ActiveBuff[];
  activeShrine: { remainingSec: number; totalSec: number } | null;
  pointers: HudPointerTarget[];
  bossPointer: HudPointerTarget | null;
  miniBossPointer: HudPointerTarget | null;
  bossPhaseFlashTick: number;
  nextBossLevel: number;
  spawnRatePerSec: number;
  miniBoss: {
    name: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    phaseThresholds: number[];
    isEnraged: boolean;
    isBerserk: boolean;
    activeRogueWindow: { startPct: number; endPct: number } | null;
    isAttacking: boolean;
  } | null;
  boss: {
    id: BossId;
    name: string;
    element: string;
    color: string;
    hp: number;
    maxHp: number;
    phase: 1 | 2 | 3;
    phaseThresholds: number[];
    isEnraged: boolean;
    isBerserk: boolean;
    activeRogueWindow: { startPct: number; endPct: number } | null;
    isEntering: boolean;
  } | null;
  bannerText: string | null;
  fps: number;
  activeEnemies: number;
  levelUpChoices: UpgradeChoice[];
  levelUpTitle: string;
  chestReveal: ChestRevealPayload | null;
  shrineOffers: ShrineOffer[];
  damageVignetteTick: number;
  healVignetteTick: number;
  showOnboardingHint: boolean;
  firstLevelUpSessionHint: boolean;
  runResult: {
    victory: boolean;
    heroId: HeroId;
    biomeId: BiomeId;
    bossesDefeated: number;
    miniBossesDefeated: number;
    score: number;
    durationSeconds: number;
    kills: number;
    level: number;
    goldEarned: number;
    soulShardsEarned: number;
    chestsOpened: number;
    relicsCollected: RelicId[];
    passivesCollected?: ActivePassiveState[];
    perksCollected?: ActivePerkState[];
    newlyUnlockedHeroes?: HeroId[];
    newlyUnlockedSkins?: string[];
    newlyUnlockedBiomes?: BiomeId[];
    weaponBreakdown: Array<{ id: WeaponId; name: string; damage: number; evolved: boolean }>;
  } | null;
}
