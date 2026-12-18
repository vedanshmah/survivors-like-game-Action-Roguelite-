export interface ScoreInputs {
  kills: number;
  survivalSec: number;
  level: number;
  bossesDefeated: number;
  miniBossesDefeated: number;
}

export interface ScoreBreakdown {
  killsPoints: number;
  timePoints: number;
  levelPoints: number;
  bossPoints: number;
  miniBossPoints: number;
  total: number;
}

export const SCORE_WEIGHTS = {
  perKill: 10,
  perSecond: 5,
  perLevel: 100,
  perBoss: 1000,
  perMiniBoss: 350,
} as const;

export function computeArcadeScoreBreakdown(input: ScoreInputs): ScoreBreakdown {
  const kills = Math.max(0, Math.floor(input.kills || 0));
  const survivalSec = Math.max(0, Math.floor(input.survivalSec || 0));
  const level = Math.max(1, Math.floor(input.level || 1));
  const bossesDefeated = Math.max(0, Math.floor(input.bossesDefeated || 0));
  const miniBossesDefeated = Math.max(0, Math.floor(input.miniBossesDefeated || 0));

  const killsPoints = kills * SCORE_WEIGHTS.perKill;
  const timePoints = survivalSec * SCORE_WEIGHTS.perSecond;
  const levelPoints = level * SCORE_WEIGHTS.perLevel;
  const bossPoints = bossesDefeated * SCORE_WEIGHTS.perBoss;
  const miniBossPoints = miniBossesDefeated * SCORE_WEIGHTS.perMiniBoss;

  return {
    killsPoints,
    timePoints,
    levelPoints,
    bossPoints,
    miniBossPoints,
    total: killsPoints + timePoints + levelPoints + bossPoints + miniBossPoints,
  };
}

export function computeArcadeScore(input: ScoreInputs): number {
  return computeArcadeScoreBreakdown(input).total;
}

/**
 * Normalizes player nicknames cleanly across client UI and Worker API:
 * restricts to A-Z, a-z, 0-9, `_`, `-`, and spaces, collapses repeated spaces,
 * clamps to 16 chars, and defaults empty values to "Anonymous".
 */
export function sanitizeNickname(raw: unknown): string {
  if (typeof raw !== 'string') return 'Anonymous';
  const cleaned = raw
    .replace(/[^A-Za-z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16)
    .trim();
  return cleaned.length > 0 ? cleaned : 'Anonymous';
}

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuidV4(value: unknown): value is string {
  return typeof value === 'string' && UUID_V4_RE.test(value.trim());
}
