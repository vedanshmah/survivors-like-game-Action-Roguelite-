export interface EnemyBehaviorConfig {
  imp: {
    chaseDirect: boolean;
  };
  stalker: {
    dashCooldownSec: number;
    dashWindupSec: number;
    dashDurationSec: number;
    dashSpeedMult: number;
    dashMinRange: number;
    dashMaxRange: number;
  };
  spitter: {
    retreatRange: number;
    preferredMinRange: number;
    preferredMaxRange: number;
    attackRange: number;
    attackCooldownSec: number;
    windupSec: number;
    projectileSpeed: number;
  };
  frostmage: {
    retreatRange: number;
    preferredRange: number;
    attackRange: number;
    attackCooldownSec: number;
    windupSec: number;
    projectileSpeed: number;
    chillDurationSec: number;
    chillSlowMult: number;
  };
  golem: {
    slamTriggerRange: number;
    slamRadius: number;
    slamWindupSec: number;
    slamCooldownSec: number;
    slamDamageMult: number;
  };
  blight: {
    hazardCooldownSec: number;
    hazardRadius: number;
    hazardDurationSec: number;
    hazardDpsMult: number;
    minHazardSpacing: number;
    maxActiveBlightZones: number;
    deathBlastRadius: number;
  };
  pyromancer: {
    retreatRange: number;
    preferredRange: number;
    attackRange: number;
    attackCooldownSec: number;
    telegraphSec: number;
    strikeRadius: number;
    strikeDamageMult: number;
    scorchDurationSec: number;
    maxActiveScorchZones: number;
  };
}

export const ENEMY_BEHAVIOR_CONFIG: EnemyBehaviorConfig = {
  imp: {
    chaseDirect: true,
  },
  stalker: {
    dashCooldownSec: 3.6,
    dashWindupSec: 0.42,
    dashDurationSec: 0.24,
    dashSpeedMult: 2.85,
    dashMinRange: 4.0,
    dashMaxRange: 13.5,
  },
  spitter: {
    retreatRange: 8.8,
    preferredMinRange: 11.0,
    preferredMaxRange: 15.5,
    attackRange: 19.5,
    attackCooldownSec: 3.1,
    windupSec: 0.38,
    projectileSpeed: 9.8,
  },
  frostmage: {
    retreatRange: 9.5,
    preferredRange: 13.5,
    attackRange: 18.5,
    attackCooldownSec: 3.8,
    windupSec: 0.68,
    projectileSpeed: 9.2,
    chillDurationSec: 1.8,
    chillSlowMult: 0.68,
  },
  golem: {
    slamTriggerRange: 3.9,
    slamRadius: 4.2,
    slamWindupSec: 0.85,
    slamCooldownSec: 3.4,
    slamDamageMult: 1.55,
  },
  blight: {
    hazardCooldownSec: 3.0,
    hazardRadius: 2.35,
    hazardDurationSec: 4.5,
    hazardDpsMult: 0.65,
    minHazardSpacing: 3.8,
    maxActiveBlightZones: 12,
    deathBlastRadius: 3.1,
  },
  pyromancer: {
    retreatRange: 11.5,
    preferredRange: 16.0,
    attackRange: 21.5,
    attackCooldownSec: 4.1,
    telegraphSec: 1.05,
    strikeRadius: 2.85,
    strikeDamageMult: 1.35,
    scorchDurationSec: 2.5,
    maxActiveScorchZones: 8,
  },
};
