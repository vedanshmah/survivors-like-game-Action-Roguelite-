import { BOSS_ORDER, BOSS_ROSTER, BOSS_SCHEDULE_CONFIG, BossDefinition, BossScheduleConfig } from '../data/bosses';
import { BossId } from '../types';

export interface BossSchedulerInput {
  dt: number;
  elapsedSeconds: number;
  playerLevel: number;
  playerX: number;
  playerZ: number;
  hasActiveBoss: boolean;
  arenaHalfSize: number;
}

export interface BossSpawnEvent {
  bossId: BossId;
  definition: BossDefinition;
  encounterIndex: number;
  triggerLevel: number;
  x: number;
  z: number;
}

/**
 * Centralized level-interval Major Boss encounter scheduler.
 * Spawns a distinct Major Boss every `bossLevelInterval` levels (Lv 10, 20, 30...),
 * enforces non-overlapping encounters with a post-defeat cooldown, and throttles regular spawns.
 */
export class BossScheduler {
  private readonly cfg: BossScheduleConfig;
  private encounterCount = 0;
  private nextBossLevel: number;
  private cooldownAfterDefeatSec = 0;
  private wasBossActive = false;

  constructor(config: Partial<BossScheduleConfig> = {}) {
    this.cfg = { ...BOSS_SCHEDULE_CONFIG, ...config };
    this.nextBossLevel = this.cfg.bossLevelInterval;
  }

  reset(): void {
    this.encounterCount = 0;
    this.nextBossLevel = this.cfg.bossLevelInterval;
    this.cooldownAfterDefeatSec = 0;
    this.wasBossActive = false;
  }

  getNextBossDefinition(): BossDefinition {
    const idx = this.encounterCount % BOSS_ORDER.length;
    return BOSS_ROSTER[BOSS_ORDER[idx]];
  }

  getStateSnapshot(): {
    encounterCount: number;
    nextBossLevel: number;
    cooldownAfterDefeatSec: number;
  } {
    return {
      encounterCount: this.encounterCount,
      nextBossLevel: this.nextBossLevel,
      cooldownAfterDefeatSec: this.cooldownAfterDefeatSec,
    };
  }

  update(input: BossSchedulerInput): BossSpawnEvent | null {
    const { dt, playerLevel, playerX, playerZ, hasActiveBoss, arenaHalfSize } = input;

    // Detect boss defeat transition and start post-boss breathing cooldown
    if (this.wasBossActive && !hasActiveBoss) {
      this.cooldownAfterDefeatSec = this.cfg.minCooldownBetweenBossesSec;
    }
    this.wasBossActive = hasActiveBoss;

    if (hasActiveBoss) return null;

    if (this.cooldownAfterDefeatSec > 0) {
      this.cooldownAfterDefeatSec = Math.max(0, this.cooldownAfterDefeatSec - dt);
      return null;
    }

    // Trigger Major Boss every 10 levels (Lv 10, 20, 30, ...)
    if (playerLevel < this.nextBossLevel) return null;

    const nextDef = this.getNextBossDefinition();
    const encounterIndex = this.encounterCount;
    const triggerLevel = this.nextBossLevel;
    this.encounterCount++;
    this.nextBossLevel += this.cfg.bossLevelInterval;

    this.wasBossActive = true;
    const pos = this.findSafeEntrancePoint(playerX, playerZ, arenaHalfSize);

    return {
      bossId: nextDef.id,
      definition: nextDef,
      encounterIndex,
      triggerLevel,
      x: pos.x,
      z: pos.z,
    };
  }

  private findSafeEntrancePoint(
    playerX: number,
    playerZ: number,
    arenaHalfSize: number
  ): { x: number; z: number } {
    const minD = this.cfg.minSpawnDistance;
    const maxD = this.cfg.maxSpawnDistance;
    const bound = arenaHalfSize - 2.5;
    const baseAngle = Math.random() * Math.PI * 2;

    for (let attempt = 0; attempt < 12; attempt++) {
      const a = baseAngle + (attempt * Math.PI) / 6;
      const d = minD + Math.random() * (maxD - minD);
      const sx = Math.max(-bound, Math.min(bound, playerX + Math.cos(a) * d));
      const sz = Math.max(-bound, Math.min(bound, playerZ + Math.sin(a) * d));
      if (Math.hypot(sx - playerX, sz - playerZ) >= minD) {
        return { x: sx, z: sz };
      }
    }

    const inward = Math.atan2(-playerZ, -playerX);
    return {
      x: Math.max(-bound, Math.min(bound, playerX + Math.cos(inward) * (minD + 1))),
      z: Math.max(-bound, Math.min(bound, playerZ + Math.sin(inward) * (minD + 1))),
    };
  }
}
