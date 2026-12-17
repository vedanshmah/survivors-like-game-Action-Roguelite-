import {
  ChestTier,
  EnemyArchetypeId,
  HeroDef,
  HeroId,
  LootType,
  MetaUpgradeDef,
  PassiveDef,
  PassiveId,
  PerkDef,
  PerkId,
  Rarity,
  RelicDef,
  RelicId,
  WeaponDef,
  WeaponId,
} from '../types';

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  arcane_bolts: {
    id: 'arcane_bolts',
    name: 'Arcane Bolts',
    evolvedName: 'Astral Barrage',
    evolvedColor: '#f0abfc',
    synergyPassive: 'eagle_eye',
    synergyDesc: 'Splits into twin seeking missiles with amplified crit velocity.',
    description: 'Fires auto-targeting homing arcane bolts at nearby threats.',
    patternTag: 'Homing Projectiles',
    color: '#38bdf8',
    baseDamage: 18,
    baseCooldown: 0.72,
    baseRange: 18,
    baseCount: 2,
    baseArea: 1,
    baseKnockback: 4.5,
    basePierce: 1,
    critBonus: 0.08,
    levelSteps: [
      { damageMult: 1.0, cooldownMult: 1.0, areaMult: 1.0, bonusCount: 0, bonusPierce: 0, highlight: '2 Homing Bolts' },
      { damageMult: 1.15, cooldownMult: 0.96, areaMult: 1.05, bonusCount: 1, bonusPierce: 0, highlight: '+1 Bolt · +15% DMG' },
      { damageMult: 1.35, cooldownMult: 0.88, areaMult: 1.1, bonusCount: 1, bonusPierce: 0, highlight: '-8% CD · +20% DMG' },
      { damageMult: 1.55, cooldownMult: 0.84, areaMult: 1.15, bonusCount: 2, bonusPierce: 1, highlight: '+1 Bolt · +1 Pierce' },
      { damageMult: 1.82, cooldownMult: 0.76, areaMult: 1.2, bonusCount: 2, bonusPierce: 1, highlight: '+27% DMG · Faster Lock' },
    ],
  },
  solar_glaive: {
    id: 'solar_glaive',
    name: 'Solar Glaive',
    evolvedName: 'Bloodreaper Chakrams',
    evolvedColor: '#fb7185',
    synergyPassive: 'berserker_sigil',
    synergyDesc: 'Oversized blazing chakrams that ignite enemies & knock hordes back.',
    description: 'Spinning golden blades orbit you, slicing and knocking back enemies.',
    patternTag: 'Orbiting Knockback',
    color: '#fbbf24',
    baseDamage: 20,
    baseCooldown: 0.28, // per-enemy hit cooldown
    baseRange: 4.2,
    baseCount: 2,
    baseArea: 1,
    baseKnockback: 8.5,
    basePierce: 99,
    critBonus: 0.05,
    dotType: 'burn',
    dotDps: 10,
    dotDuration: 2.5,
    levelSteps: [
      { damageMult: 1.0, cooldownMult: 1.0, areaMult: 1.0, bonusCount: 0, bonusPierce: 0, highlight: '2 Orbiting Blades' },
      { damageMult: 1.18, cooldownMult: 0.96, areaMult: 1.08, bonusCount: 1, bonusPierce: 0, highlight: '+1 Blade · +18% DMG' },
      { damageMult: 1.38, cooldownMult: 0.92, areaMult: 1.18, bonusCount: 1, bonusPierce: 0, highlight: '+10% Orbit · +20% DMG' },
      { damageMult: 1.58, cooldownMult: 0.88, areaMult: 1.24, bonusCount: 2, bonusPierce: 0, highlight: '+1 Blade · Faster Spin' },
      { damageMult: 1.85, cooldownMult: 0.82, areaMult: 1.32, bonusCount: 2, bonusPierce: 0, highlight: '+27% DMG · Wide Arc' },
    ],
  },
  stormcaller: {
    id: 'stormcaller',
    name: 'Stormcaller Conduit',
    evolvedName: 'Tempest Overdrive',
    evolvedColor: '#c084fc',
    synergyPassive: 'chrono_feather',
    synergyDesc: 'Doubles chain arcs and strikes with electrified shock bursts.',
    description: 'Calls down jagged chain lightning arcing across multiple enemies.',
    patternTag: 'Chain Lightning',
    color: '#60a5fa',
    baseDamage: 26,
    baseCooldown: 1.45,
    baseRange: 15,
    baseCount: 4,
    baseArea: 1,
    baseKnockback: 3.0,
    basePierce: 1,
    critBonus: 0.12,
    dotType: 'shock',
    dotDps: 10,
    dotDuration: 2.0,
    levelSteps: [
      { damageMult: 1.0, cooldownMult: 1.0, areaMult: 1.0, bonusCount: 0, bonusPierce: 0, highlight: '4 Chain Jumps' },
      { damageMult: 1.18, cooldownMult: 0.95, areaMult: 1.08, bonusCount: 1, bonusPierce: 0, highlight: '+1 Chain · +18% DMG' },
      { damageMult: 1.38, cooldownMult: 0.86, areaMult: 1.15, bonusCount: 2, bonusPierce: 0, highlight: '+1 Chain · -9% CD' },
      { damageMult: 1.6, cooldownMult: 0.8, areaMult: 1.22, bonusCount: 3, bonusPierce: 0, highlight: '+1 Chain · +22% DMG' },
      { damageMult: 1.85, cooldownMult: 0.74, areaMult: 1.3, bonusCount: 4, bonusPierce: 0, highlight: '8 Chains · Wide Jump' },
    ],
  },
  meteor_mortar: {
    id: 'meteor_mortar',
    name: 'Meteor Mortar',
    evolvedName: 'Cataclysm Rain',
    evolvedColor: '#fb923c',
    synergyPassive: 'amplifier_prism',
    synergyDesc: 'Calls down triple meteors leaving scorching magma craters.',
    description: 'Lobs fiery meteors that detonate for heavy AoE splash & burn DoT.',
    patternTag: 'AoE Splash + Burn',
    color: '#fb7185',
    baseDamage: 46,
    baseCooldown: 2.25,
    baseRange: 19,
    baseCount: 1,
    baseArea: 3.4,
    baseKnockback: 10,
    basePierce: 1,
    critBonus: 0.05,
    dotType: 'burn',
    dotDps: 15,
    dotDuration: 3.5,
    levelSteps: [
      { damageMult: 1.0, cooldownMult: 1.0, areaMult: 1.0, bonusCount: 0, bonusPierce: 0, highlight: '1 Splash Meteor' },
      { damageMult: 1.2, cooldownMult: 0.95, areaMult: 1.18, bonusCount: 0, bonusPierce: 0, highlight: '+18% Blast · +20% DMG' },
      { damageMult: 1.4, cooldownMult: 0.9, areaMult: 1.24, bonusCount: 1, bonusPierce: 0, highlight: '+1 Meteor · Burn DoT' },
      { damageMult: 1.62, cooldownMult: 0.82, areaMult: 1.32, bonusCount: 1, bonusPierce: 0, highlight: '-8% CD · +22% DMG' },
      { damageMult: 1.88, cooldownMult: 0.76, areaMult: 1.42, bonusCount: 2, bonusPierce: 0, highlight: '3 Meteors · Huge AoE' },
    ],
  },
  frost_nova: {
    id: 'frost_nova',
    name: 'Cryo Pulse',
    evolvedName: 'Glacial Sanctum',
    evolvedColor: '#67e8f9',
    synergyPassive: 'ruby_heart',
    synergyDesc: 'Massive freezing nova that slows hordes and restores HP on shatter.',
    description: 'Emits an expanding AoE frost ring that damages and chills enemies.',
    patternTag: 'Expanding AoE + Chill',
    color: '#22d3ee',
    baseDamage: 30,
    baseCooldown: 2.25,
    baseRange: 7.5,
    baseCount: 1,
    baseArea: 1,
    baseKnockback: 6.5,
    basePierce: 99,
    critBonus: 0.05,
    dotType: 'chill',
    dotDps: 6,
    dotDuration: 3.0,
    levelSteps: [
      { damageMult: 1.0, cooldownMult: 1.0, areaMult: 1.0, bonusCount: 0, bonusPierce: 0, highlight: '7.5m Frost Wave' },
      { damageMult: 1.22, cooldownMult: 0.92, areaMult: 1.15, bonusCount: 0, bonusPierce: 0, highlight: '+15% Radius · -8% CD' },
      { damageMult: 1.48, cooldownMult: 0.84, areaMult: 1.26, bonusCount: 0, bonusPierce: 0, highlight: '+26% DMG · Longer Chill' },
      { damageMult: 1.75, cooldownMult: 0.76, areaMult: 1.38, bonusCount: 0, bonusPierce: 0, highlight: '+12% Radius · -8% CD' },
      { damageMult: 2.08, cooldownMult: 0.68, areaMult: 1.5, bonusCount: 0, bonusPierce: 0, highlight: '11.2m Nova · Heavy CC' },
    ],
  },
  venom_needles: {
    id: 'venom_needles',
    name: 'Venom Needles',
    evolvedName: 'Plague Swarm',
    evolvedColor: '#a3e635',
    synergyPassive: 'magnetite_core',
    synergyDesc: 'Homing toxic darts that erupt into lingering poison clouds.',
    description: 'Launches piercing fan volleys that inflict stacking Poison DoT.',
    patternTag: 'Fan Volley + Poison DoT',
    color: '#4ade80',
    baseDamage: 12,
    baseCooldown: 1.1,
    baseRange: 16,
    baseCount: 4,
    baseArea: 1,
    baseKnockback: 2.5,
    basePierce: 2,
    critBonus: 0.06,
    dotType: 'poison',
    dotDps: 14,
    dotDuration: 4.0,
    levelSteps: [
      { damageMult: 1.0, cooldownMult: 1.0, areaMult: 1.0, bonusCount: 0, bonusPierce: 0, highlight: '4 Needles · 2 Pierce' },
      { damageMult: 1.16, cooldownMult: 0.95, areaMult: 1.05, bonusCount: 1, bonusPierce: 1, highlight: '+1 Needle · +1 Pierce' },
      { damageMult: 1.35, cooldownMult: 0.88, areaMult: 1.1, bonusCount: 2, bonusPierce: 1, highlight: '+1 Needle · -7% CD' },
      { damageMult: 1.56, cooldownMult: 0.82, areaMult: 1.15, bonusCount: 2, bonusPierce: 2, highlight: '+1 Pierce · +21% DMG' },
      { damageMult: 1.8, cooldownMult: 0.76, areaMult: 1.2, bonusCount: 3, bonusPierce: 2, highlight: '7 Needles · 4 Pierce' },
    ],
  },
};

export const WEAPON_LIST: WeaponDef[] = Object.values(WEAPONS);

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  chrono_feather: {
    id: 'chrono_feather',
    name: 'Chrono Feather',
    description: '+9% Attack Haste & +6% Move Speed per rank.',
    color: '#38bdf8',
    maxLevel: 5,
    statLabel: 'Haste & Speed',
    perLevelBonus: {
      cooldownReduction: 0.09,
      moveSpeed: 0.06,
    },
  },
  ruby_heart: {
    id: 'ruby_heart',
    name: 'Ruby Heart',
    description: '+25 Max HP and +1.2 HP/sec regeneration per rank.',
    color: '#f43f5e',
    maxLevel: 5,
    statLabel: 'Vitality & Regen',
    perLevelBonus: {
      maxHp: 25,
      hpRegen: 1.2,
    },
  },
  eagle_eye: {
    id: 'eagle_eye',
    name: 'Eagle Eye',
    description: '+8% Critical Chance & +20% Critical Damage per rank.',
    color: '#facc15',
    maxLevel: 5,
    statLabel: 'Crit & Precision',
    perLevelBonus: {
      critChance: 0.08,
      critMultiplier: 0.2,
    },
  },
  magnetite_core: {
    id: 'magnetite_core',
    name: 'Magnetite Core',
    description: '+32% Pickup Radius & +12% XP Gain per rank.',
    color: '#a78bfa',
    maxLevel: 5,
    statLabel: 'Magnet & XP',
    perLevelBonus: {
      pickupRadius: 0.32,
      xpMultiplier: 0.12,
    },
  },
  amplifier_prism: {
    id: 'amplifier_prism',
    name: 'Amplifier Prism',
    description: '+15% AoE Size per rank; +1 Projectile/Chain every 2 ranks.',
    color: '#e879f9',
    maxLevel: 5,
    statLabel: 'Area & Multishot',
    perLevelBonus: {
      areaMultiplier: 0.15,
      bonusProjectiles: 0.5,
    },
  },
  berserker_sigil: {
    id: 'berserker_sigil',
    name: 'Berserker Sigil',
    description: '+14% All Damage, +16% Knockback & +18% DoT Damage per rank.',
    color: '#fb923c',
    maxLevel: 5,
    statLabel: 'Might & DoT',
    perLevelBonus: {
      might: 0.14,
      knockbackMultiplier: 0.16,
      dotMultiplier: 0.18,
    },
  },
};

export const PASSIVE_LIST: PassiveDef[] = Object.values(PASSIVES);

/**
 * Centralized character trait constants, dash hooks, and Spirit Wisp tuning.
 */
export const CHARACTER_TRAIT_CONFIG = {
  vanguard: {
    closeRangeRadius: 6.5,
    closeRangeDamageMult: 1.18,
    contactDamageReduction: 0.12,
    postDashDrSec: 1.8,
    postDashDrBonus: 0.35,
    dashShockwaveRadius: 4.8,
    dashShockwaveDamage: 24,
    dashShockwaveKnockback: 18,
  },
  arcanist: {
    elementalDurationBonus: 0.2,
    dashSparkRadius: 5.0,
    dashSparkDamage: 28,
    dashSparkMaxTargets: 5,
  },
  nightstalker: {
    bonusPierce: 1,
    velocityMult: 1.15,
    postDashCritDurationSec: 2.2,
    postDashCritBonus: 0.25,
  },
  soulbinder: {
    killsPerWisp: 8,
    wispsPerTrigger: 2,
    maxActiveWisps: 6,
    wispDurationSec: 7.5,
    wispDamageBase: 22,
    wispSpeed: 13.5,
    eliteKillHeal: 6,
    dashChillRadius: 4.5,
    dashChillDurationSec: 2.4,
    dashChillDamage: 20,
  },
} as const;

export const HEROES: Record<HeroId, HeroDef> = {
  vanguard: {
    id: 'vanguard',
    name: 'Kael the Vanguard',
    title: 'Solar Bastion',
    archetypeTag: 'Warrior',
    startingWeapon: 'solar_glaive',
    description: 'Stalwart knight wielding orbiting Solar Glaives with heavy close-quarters knockback.',
    passiveName: 'Bulwark Momentum',
    passiveDesc: '+18% close-range damage, -12% contact damage taken, and a brief shield on Dash.',
    accentColor: '#fbbf24',
    unlockCost: 0,
    milestoneUnlockText: 'Unlocked by default',
    dashConfig: {
      speedMult: 2.85,
      durationSec: 0.18,
      cooldownSec: 2.15,
      invulnDurationSec: 0.34,
      traitName: 'Shield Slam',
      traitDesc: 'Emits a shockwave knocking foes back & grants 35% DR for 1.8s.',
    },
    skins: [
      {
        id: 'default',
        name: 'Gilded Dawn',
        unlockNote: 'Starter Skin',
        cloak: '#b45309',
        armor: '#fef3c7',
        trim: '#fbbf24',
        glow: '#fde047',
        trailColor: '#fbbf24',
      },
      {
        id: 'obsidian_plate',
        name: 'Obsidian Aegis',
        unlockNote: 'Survive 5:00 with Vanguard',
        cloak: '#4c1d95',
        armor: '#94a3b8',
        trim: '#f43f5e',
        glow: '#fb7185',
        trailColor: '#f43f5e',
      },
    ],
    bonuses: {
      maxHp: 150,
      moveSpeed: 6.9,
      might: 1.08,
      critChance: 0.08,
      critMultiplier: 1.8,
      armor: 3,
      knockbackResist: 0.35,
      cooldownReduction: 0,
      dotMultiplier: 1.0,
      xpMultiplier: 1.0,
    },
  },
  arcanist: {
    id: 'arcanist',
    name: 'Lyra the Arcanist',
    title: 'Starweaver',
    archetypeTag: 'Mage',
    startingWeapon: 'arcane_bolts',
    description: 'High-tempo spellweaver commanding homing missiles and amplified elemental statuses.',
    passiveName: 'Elemental Resonance',
    passiveDesc: '+20% Burn/Shock/Chill/Poison potency & duration, +10% Haste, and +10% XP gain.',
    accentColor: '#38bdf8',
    unlockCost: 0,
    milestoneUnlockText: 'Unlocked by default',
    dashConfig: {
      speedMult: 3.1,
      durationSec: 0.19,
      cooldownSec: 2.0,
      invulnDurationSec: 0.34,
      traitName: 'Arcane Spark',
      traitDesc: 'Releases an electrical arc pulsing shock damage to nearby foes.',
    },
    skins: [
      {
        id: 'default',
        name: 'Astral Sapphire',
        unlockNote: 'Starter Skin',
        cloak: '#0284c7',
        armor: '#e2e8f0',
        trim: '#38bdf8',
        glow: '#7dd3fc',
        trailColor: '#38bdf8',
      },
      {
        id: 'celestial_rose',
        name: 'Supernova',
        unlockNote: 'Survive 5:00 with Arcanist',
        cloak: '#be185d',
        armor: '#fae8ff',
        trim: '#f472b6',
        glow: '#fbcfe8',
        trailColor: '#f472b6',
      },
    ],
    bonuses: {
      maxHp: 105,
      moveSpeed: 7.4,
      might: 1.0,
      critChance: 0.12,
      critMultiplier: 1.85,
      armor: 0,
      knockbackResist: 0,
      cooldownReduction: 0.1,
      dotMultiplier: 1.2,
      xpMultiplier: 1.1,
    },
  },
  nightstalker: {
    id: 'nightstalker',
    name: 'Nyx the Nightstalker',
    title: 'Venomblade',
    archetypeTag: 'Rogue',
    startingWeapon: 'venom_needles',
    description: 'Razor-fast assassin shredding swarms with piercing Venom Needles and lethal crits.',
    passiveName: 'Phantom Step',
    passiveDesc: 'Shorter Dash cooldown, +25% Crit Surge after dashing, +1 Pierce & faster projectiles.',
    accentColor: '#a855f7',
    unlockCost: 65,
    milestoneUnlockText: 'Reach Level 12 OR survive 5:00',
    dashConfig: {
      speedMult: 3.45,
      durationSec: 0.21,
      cooldownSec: 1.55,
      invulnDurationSec: 0.36,
      traitName: 'Shadow Ambush',
      traitDesc: 'Longer, rapid dash granting +25% Crit Chance for 2.2s.',
    },
    skins: [
      {
        id: 'default',
        name: 'Umbral Violet',
        unlockNote: 'Starter Skin',
        cloak: '#6d28d9',
        armor: '#cbd5e1',
        trim: '#a855f7',
        glow: '#c084fc',
        trailColor: '#a855f7',
      },
      {
        id: 'emerald_viper',
        name: 'Jade Viper',
        unlockNote: 'Survive 5:00 with Nightstalker',
        cloak: '#065f46',
        armor: '#d1fae5',
        trim: '#10b981',
        glow: '#84cc16',
        trailColor: '#84cc16',
      },
    ],
    bonuses: {
      maxHp: 95,
      moveSpeed: 8.3,
      might: 1.0,
      critChance: 0.22,
      critMultiplier: 2.1,
      armor: 0,
      knockbackResist: 0,
      cooldownReduction: 0.05,
      dotMultiplier: 1.1,
      xpMultiplier: 1.0,
    },
  },
  soulbinder: {
    id: 'soulbinder',
    name: 'Maren the Soulbinder',
    title: 'Crypt Shepherd',
    archetypeTag: 'Necromancer',
    startingWeapon: 'frost_nova',
    description: 'Spectral summoner freezing packs with Cryo Pulse while harvesting autonomous Spirit Wisps.',
    passiveName: 'Soul Harvest',
    passiveDesc: 'Every 8 kills summons 2 homing Spirit Wisps (max 6) and elite kills restore +6 HP.',
    accentColor: '#2dd4bf',
    unlockCost: 95,
    milestoneUnlockText: 'Defeat 1 Major Boss OR buy with Shards',
    dashConfig: {
      speedMult: 3.05,
      durationSec: 0.19,
      cooldownSec: 1.95,
      invulnDurationSec: 0.36,
      traitName: 'Spectral Drift',
      traitDesc: 'Leaves a chilling frost pulse and unleashes a homing Spirit Wisp.',
    },
    skins: [
      {
        id: 'default',
        name: 'Spectral Teal',
        unlockNote: 'Starter Skin',
        cloak: '#115e59',
        armor: '#ccfbf1',
        trim: '#2dd4bf',
        glow: '#5eead4',
        trailColor: '#2dd4bf',
      },
      {
        id: 'blood_wraith',
        name: 'Crimson Reaper',
        unlockNote: 'Survive 5:00 with Soulbinder',
        cloak: '#881337',
        armor: '#ffe4e6',
        trim: '#fb7185',
        glow: '#f43f5e',
        trailColor: '#fb7185',
      },
    ],
    bonuses: {
      maxHp: 118,
      moveSpeed: 7.3,
      might: 1.02,
      critChance: 0.1,
      critMultiplier: 1.85,
      armor: 1,
      knockbackResist: 0.15,
      cooldownReduction: 0.05,
      dotMultiplier: 1.1,
      xpMultiplier: 1.0,
    },
  },
};

export const HERO_LIST: HeroDef[] = Object.values(HEROES);

export const META_UPGRADES: MetaUpgradeDef[] = [
  {
    id: 'vitality',
    name: 'Aether Vitality',
    description: 'Modestly raises starting Max HP across all champions.',
    maxRank: 4,
    baseCost: 15,
    costStep: 15,
    perRankLabel: '+8 Max HP / rank (+32 max)',
  },
  {
    id: 'might',
    name: 'Runic Might',
    description: 'Boosts base weapon & ability damage additively.',
    maxRank: 5,
    baseCost: 20,
    costStep: 20,
    perRankLabel: '+4% Damage / rank (+20% max)',
  },
  {
    id: 'swiftness',
    name: 'Windstride Boots',
    description: 'Improves base movement agility and kiting responsiveness.',
    maxRank: 4,
    baseCost: 15,
    costStep: 15,
    perRankLabel: '+4% Move Speed / rank (+16% max)',
  },
  {
    id: 'magnetism',
    name: 'Lodestone Seal',
    description: 'Expands starting pickup radius for orbs and coins.',
    maxRank: 4,
    baseCost: 15,
    costStep: 15,
    perRankLabel: '+6% Pickup Radius / rank (+24% max)',
  },
  {
    id: 'greed',
    name: 'Soul Harvester',
    description: 'Increases Soul Shard rewards from bosses, elites & milestones.',
    maxRank: 4,
    baseCost: 20,
    costStep: 20,
    perRankLabel: '+5% Soul Shards / rank (+20% max)',
  },
  {
    id: 'fortune',
    name: 'Astral Fortune',
    description: 'Higher rare card odds and +1 Starting Reroll at Rank 2.',
    maxRank: 3,
    baseCost: 25,
    costStep: 25,
    perRankLabel: '+6% Luck / rank & +1 Reroll @ R2',
  },
];

export const RARITY_MULTIPLIER: Record<Rarity, number> = {
  Common: 1.0,
  Rare: 1.3,
  Epic: 1.65,
  Legendary: 2.15,
  Synergy: 2.5,
  Timed: 1.5,
};

export const RARITY_COLORS: Record<Rarity, string> = {
  Common: '#94a3b8',
  Rare: '#38bdf8',
  Epic: '#c084fc',
  Legendary: '#fbbf24',
  Synergy: '#34d399',
  Timed: '#2dd4bf',
};

/**
 * Centralized drafting, rarity weighting, slot cap, and perk balance configuration.
 */
export const UPGRADE_DRAFT_CONFIG = {
  maxWeaponSlots: 5,
  maxPassiveSlots: 5,
  baseRerollsPerRun: 3,
  baseBanishesPerRun: 2,
  minRemainingOptionsToBanish: 2,
  skipReward: {
    xpRefundRatio: 0.35,
    healFlat: 18,
  },
  rarityWeights: {
    Common: { base: 64, perLevel: -1.4, min: 30, perLuck: -14 },
    Rare: { base: 25, perLevel: 0.7, max: 38, perLuck: 6 },
    Epic: { base: 9, perLevel: 0.55, max: 24, perLuck: 6 },
    Legendary: { base: 2, perLevel: 0.35, max: 14, perLuck: 4 },
  },
  chestRarityWeights: {
    Common: 0,
    Rare: 42,
    Epic: 38,
    Legendary: 20,
  },
  categoryWeights: {
    synergyEvolution: 95,
    weaponUpgrade: 30,
    weaponUnlock: 22,
    passive: 26,
    perk: 19,
  },
  perkBalance: {
    volatileIgnition: { radius: 3.4, maxHpRatio: 0.28, baseDamage: 24, cooldownSec: 0.14 },
    conductiveFrost: { bonusDmgPerRank: 0.16, chainRangeBonusPerRank: 0.18 },
    pandemicSpread: { radius: 4.5, maxTargets: 3, cooldownSec: 0.18 },
    phantomDash: { novaRadius: 4.2, baseDamage: 26, chillSec: 2.0 },
    momentumSurge: { durationSec: 3.0, hastePerRank: 0.18, critPerRank: 0.12 },
    thornsPulse: { radius: 5.5, baseDamage: 28, cooldownSec: 2.4, knockback: 12 },
    aegisWard: { hpThresholdRatio: 0.45, healRatioPerRank: 0.16, drBonus: 0.35, drDurationSec: 2.5, cooldownSec: 18.0 },
  },
} as const;

export const PERKS: Record<PerkId, PerkDef> = {
  volatile_ignition: {
    id: 'volatile_ignition',
    name: 'Volatile Ignition',
    category: 'Elemental',
    description: 'Burning enemies erupt in a fiery blast on death.',
    color: '#fb923c',
    maxRank: 3,
    requiresElement: 'burn',
    baseCooldownSec: UPGRADE_DRAFT_CONFIG.perkBalance.volatileIgnition.cooldownSec,
    highlight: 'Burn Death Blast AoE',
  },
  conductive_frost: {
    id: 'conductive_frost',
    name: 'Conductive Frost',
    category: 'Elemental',
    description: 'Shocked or Chilled foes take bonus opposing-element damage & extend Stormcaller chains.',
    color: '#60a5fa',
    maxRank: 3,
    requiresPairElements: ['shock', 'chill'],
    baseCooldownSec: 0,
    highlight: '+Chain Range & Cross-Element Dmg',
  },
  pandemic_spread: {
    id: 'pandemic_spread',
    name: 'Pandemic Spread',
    category: 'Elemental',
    description: 'Poisoned enemies transfer active venom stacks to nearby targets on death.',
    color: '#84cc16',
    maxRank: 3,
    requiresElement: 'poison',
    baseCooldownSec: UPGRADE_DRAFT_CONFIG.perkBalance.pandemicSpread.cooldownSec,
    highlight: 'Spreads Poison on Death',
  },
  phantom_dash: {
    id: 'phantom_dash',
    name: 'Phantom Dash',
    category: 'Mobility',
    description: 'Dashing unleashes a cryo-shockwave pulse that damages and chills nearby foes.',
    color: '#22d3ee',
    maxRank: 3,
    baseCooldownSec: 0,
    highlight: 'Dash Cryo Pulse',
  },
  momentum_surge: {
    id: 'momentum_surge',
    name: 'Momentum Surge',
    category: 'Mobility',
    description: 'Dashing grants a brief surge of attack haste and critical strike chance.',
    color: '#facc15',
    maxRank: 3,
    baseCooldownSec: 0,
    highlight: 'Post-Dash Haste & Crit Window',
  },
  thorns_pulse: {
    id: 'thorns_pulse',
    name: 'Thorns Counter-Pulse',
    category: 'Defense',
    description: 'Taking hit damage emits a retaliatory radial pulse that damages and knocks foes back.',
    color: '#f43f5e',
    maxRank: 3,
    baseCooldownSec: UPGRADE_DRAFT_CONFIG.perkBalance.thornsPulse.cooldownSec,
    highlight: 'Retaliation Nova on Hit',
  },
  aegis_ward: {
    id: 'aegis_ward',
    name: 'Aegis Second Wind',
    category: 'Defense',
    description: 'Dropping below 45% HP triggers an emergency heal burst and brief damage reduction.',
    color: '#34d399',
    maxRank: 2,
    baseCooldownSec: UPGRADE_DRAFT_CONFIG.perkBalance.aegisWard.cooldownSec,
    highlight: 'Emergency Shield & Heal Burst',
  },
};

export const PERK_LIST: PerkDef[] = Object.values(PERKS);

/**
 * Centralized XP curve, tiered XP gem styling, magnet physics, vacuum drops,
 * and lossless orb consolidation parameters.
 */
export const XP_PROGRESSION_CONFIG = {
  curve: {
    earlyMaxLevel: 5,
    earlyBase: 24,
    earlyLinear: 20,
    earlyPolyScale: 6,
    earlyPolyExp: 1.5,
    midMaxLevel: 20,
    midBaseAtLv5: 152,
    midLinear: 34,
    midPolyScale: 7,
    midPolyExp: 1.38,
    lateBaseAtLv20: 956,
    lateLinear: 56,
    latePolyScale: 9,
    latePolyExp: 1.28,
  },
  gemTiers: {
    xp_small: { color: '#00f5ff', scale: 0.96, label: 'Sapphire Shard', minVal: 1 },
    xp_med: { color: '#39ff14', scale: 1.22, label: 'Emerald Crystal', minVal: 11 },
    xp_large: { color: '#fbbf24', scale: 1.48, label: 'Solar Relic', minVal: 20 },
    xp_crimson: { color: '#f43f5e', scale: 1.78, label: 'Crimson Core', minVal: 45 },
  },
  enemyDropTier: {
    imp: 'xp_small',
    stalker: 'xp_small',
    spitter: 'xp_med',
    frostmage: 'xp_med',
    blight: 'xp_med',
    golem: 'xp_large',
    pyromancer: 'xp_large',
    warden: 'xp_crimson',
  } as Record<EnemyArchetypeId, Extract<LootType, 'xp_small' | 'xp_med' | 'xp_large' | 'xp_crimson'>>,
  eliteXpScalePerMinute: 0.14,
  bossClusterOrbCount: 6,
  bossXpScalePerEncounter: 0.12,
  magnetPhysics: {
    popOutDurationSec: 0.15,
    popOutSpeed: 6.4,
    basePullSpeed: 21,
    accelRate: 42,
    maxPullSpeed: 72,
    collectRadius: 1.28,
    vacuumWaveDelayPerMeter: 0.007,
    vacuumMaxWaveDelaySec: 0.44,
    vacuumDurationBannerSec: 2.2,
  },
  vacuumDrops: {
    normalKillChance: 0.012,
    eliteKillChance: 0.14,
    arenaSpawnIntervalSec: 72,
    arenaMinDistFromPlayer: 15,
    arenaMaxDistFromPlayer: 32,
  },
  orbConsolidation: {
    softActiveOrbCap: 160,
    hardPoolCapacity: 320,
    mergeRadius: 7.5,
    maxMergeBatch: 16,
  },
  hudFeedback: {
    xpFloatBatchWindowSec: 0.16,
    nearLevelGlowRatio: 0.82,
  },
} as const;

/**
 * Smooth 3-phase XP requirement curve:
 * - Lv 1–5: fast early hook so players draft core weapons/passives in 60–90s.
 * - Lv 6–20: steady polynomial ramp synced with elite unlocks and Synergy Evolutions.
 * - Lv 21+: gradual upward curve preventing starvation or level-up spam in dense hordes.
 */
export function computeXpToNext(level: number): number {
  const c = XP_PROGRESSION_CONFIG.curve;
  const lv = Math.max(1, Math.floor(level));
  if (lv <= c.earlyMaxLevel) {
    const d = lv - 1;
    return Math.round(c.earlyBase + d * c.earlyLinear + Math.pow(d, c.earlyPolyExp) * c.earlyPolyScale);
  }
  if (lv <= c.midMaxLevel) {
    const d = lv - c.earlyMaxLevel;
    return Math.round(c.midBaseAtLv5 + d * c.midLinear + Math.pow(d, c.midPolyExp) * c.midPolyScale);
  }
  const d = lv - c.midMaxLevel;
  return Math.round(c.lateBaseAtLv20 + d * c.lateLinear + Math.pow(d, c.latePolyExp) * c.latePolyScale);
}

/**
 * Curated pool of run-scoped Relics (max 1 per relic per run; does NOT consume
 * the 5 passive slots or block Synergy Evolutions).
 */
export const RELICS: Record<RelicId, RelicDef> = {
  blood_chalice: {
    id: 'blood_chalice',
    name: 'Blood Chalice',
    description: 'Restores 6% Max HP every 20 enemy kills.',
    shortStat: '6% HP / 20 Kills',
    color: '#fb7185',
  },
  static_capacitor: {
    id: 'static_capacitor',
    name: 'Static Capacitor',
    description: 'Dashing discharges chain lightning to up to 4 nearby enemies.',
    shortStat: 'Dash Lightning Arc',
    color: '#60a5fa',
  },
  gilded_compass: {
    id: 'gilded_compass',
    name: 'Gilded Compass',
    description: '+40% Gold coin value and +50% chest drop chance.',
    shortStat: '+40% Gold & +50% Chests',
    color: '#fbbf24',
  },
  echo_hourglass: {
    id: 'echo_hourglass',
    name: 'Echoing Hourglass',
    description: 'Reduces Dash and active Perk/Relic cooldowns by 22%.',
    shortStat: '-22% Dash & Relic CD',
    color: '#2dd4bf',
  },
  obsidian_ward: {
    id: 'obsidian_ward',
    name: 'Obsidian Ward',
    description: 'Generates a protective ward that absorbs 1 hit every 18s.',
    shortStat: '1 Hit Shield / 18s',
    color: '#a855f7',
  },
  soul_lantern: {
    id: 'soul_lantern',
    name: 'Soul Lantern',
    description: '+35% Soul Shard gains from elites, chests & milestones and +25% Pickup Radius.',
    shortStat: '+35% Shards & +25% Pickup',
    color: '#c084fc',
  },
  vampiric_fang: {
    id: 'vampiric_fang',
    name: 'Vampiric Fang',
    description: '+8% Critical Chance and heal 2 HP on critical hits (0.45s CD).',
    shortStat: '+8% Crit & Leech',
    color: '#f43f5e',
  },
};

export const RELIC_LIST: RelicDef[] = Object.values(RELICS);

/**
 * Centralized Dual-Currency Economy, Collectible Power-Ups, Tiered Chests,
 * Relics & Wandering Shrine Shop configuration.
 */
export const LOOT_ECONOMY_CONFIG = {
  gold: {
    passiveCoinsPerMinuteCap: 36, // Anti-farming cap for normal mob coin drops
    highTierNormalChance: 0.14,   // golem / pyromancer drop coin chance
    highTierNormalAmount: 5,
    midTierNormalChance: 0.04,
    midTierNormalAmount: 2,
    eliteCoinAmount: 14,
    goldRushValueMult: 2.0,
    goldRushDropMult: 2.2,
  },
  soulShards: {
    eliteDrop: 3,
    survivalMilestoneSec: 60,     // Award bulk shards every 60s survived
    survivalMilestoneAmount: 6,
    milestonePerMinuteBonus: 2,
  },
  potionsAndBuffs: {
    potionHealMaxHpRatio: 0.25,
    potionDropChanceNormal: 0.02,
    powerUpOrbs: {
      overdrive: {
        id: 'overdrive' as const,
        name: 'Overdrive Orb',
        durationSec: 12,
        damageMult: 1.45,
        hasteMult: 0.65,
        color: '#f97316',
        dropChanceNormal: 0.006,
        dropChanceElite: 0.1,
      },
      aegis: {
        id: 'aegis' as const,
        name: 'Aegis Barrier',
        durationSec: 10,
        damageReduction: 0.65,
        color: '#22d3ee',
        dropChanceNormal: 0.005,
        dropChanceElite: 0.09,
      },
      gold_rush: {
        id: 'gold_rush' as const,
        name: 'Gold Rush',
        durationSec: 14,
        color: '#fbbf24',
        dropChanceNormal: 0.006,
        dropChanceElite: 0.11,
      },
    },
  },
  chests: {
    eliteBaseDropChance: 0.34,
    eliteRareUpgradeChance: 0.45,
    normalRareChestChance: 0.0035,
    tiers: {
      common: {
        label: 'Common Coffer',
        color: '#94a3b8',
        beamColor: '#cbd5e1',
        upgradeRollCount: 1,
        goldMin: 12,
        goldMax: 20,
        shards: 4,
        relicChance: 0.2,
      },
      rare: {
        label: 'Arcane Strongbox',
        color: '#38bdf8',
        beamColor: '#38bdf8',
        upgradeRollCount: 2,
        goldMin: 24,
        goldMax: 36,
        shards: 9,
        relicChance: 0.55,
      },
      boss: {
        label: 'Sovereign Vault',
        color: '#fbbf24',
        beamColor: '#fbbf24',
        upgradeRollCount: 3,
        goldMin: 50,
        goldMax: 70,
        shards: 18,
        relicChance: 1.0,
      },
    } as Record<
      ChestTier,
      {
        label: string;
        color: string;
        beamColor: string;
        upgradeRollCount: number;
        goldMin: number;
        goldMax: number;
        shards: number;
        relicChance: number;
      }
    >,
  },
  shrine: {
    firstSpawnAfterBossSec: 105, // Shortly after Boss 1 (t=90s)
    respawnIntervalSec: 180,     // Every 3 minutes thereafter
    activeLifetimeSec: 42,       // Despawns cleanly if ignored
    triggerRadius: 3.1,
    minSpawnDist: 14,
    maxSpawnDist: 22,
    purchasePriceScaleStep: 0.28, // +28% per purchase within same visit
    basePrices: {
      relic: 38,
      upgrade: 26,
      rerollBanishPack: 22,
      fullHeal: 18,
    },
  },
  relicBalance: {
    bloodChaliceKills: 20,
    bloodChaliceHealRatio: 0.06,
    staticCapacitorMaxTargets: 4,
    staticCapacitorRange: 8.5,
    staticCapacitorBaseDmg: 36,
    gildedCompassGoldMult: 0.4,
    gildedCompassChestMult: 1.5,
    echoHourglassCdMult: 0.78,
    obsidianWardCooldownSec: 18,
    soulLanternShardMult: 0.35,
    soulLanternPickupMult: 0.25,
    vampiricFangCritBonus: 0.08,
    vampiricFangHealFlat: 2,
    vampiricFangCooldownSec: 0.45,
  },
} as const;
