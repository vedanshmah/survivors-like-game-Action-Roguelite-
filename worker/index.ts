import { computeArcadeScore, isValidUuidV4, sanitizeNickname } from '../src/shared/scoring';

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ success: boolean }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
}

interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}

export interface Env {
  DB: D1DatabaseLike;
  ASSETS: FetcherLike;
}

interface LeaderboardRow {
  player_id: string;
  nickname: string;
  best_score: number;
  best_level: number;
  best_survival_sec: number;
  best_kills: number;
  best_bosses: number;
  character_id: string;
  runs_played: number;
  updated_at: string;
}

export interface PublicLeaderboardEntry {
  rank: number;
  nickname: string;
  bestScore: number;
  bestLevel: number;
  bestSurvivalSec: number;
  bestKills: number;
  bestBosses: number;
  characterId: string;
  isCurrentPlayer: boolean;
}

const COOKIE_NAME = 'sb_player_id';
const COOKIE_MAX_AGE = 31536000;
const ALLOWED_HERO_IDS = new Set(['vanguard', 'arcanist', 'nightstalker', 'soulbinder']);

function parseCookieValue(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

function buildPlayerCookie(playerId: string, requestUrl: URL): string {
  const secureFlag = requestUrl.protocol === 'https:' ? '; Secure' : '';
  return `${COOKIE_NAME}=${encodeURIComponent(playerId)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${COOKIE_MAX_AGE}${secureFlag}`;
}

function resolvePlayerId(request: Request, bodyClientPlayerId?: unknown): string {
  const fromCookie = parseCookieValue(request.headers.get('Cookie'), COOKIE_NAME);
  if (isValidUuidV4(fromCookie)) return fromCookie.toLowerCase();

  const fromHeader = request.headers.get('X-Player-Id');
  if (isValidUuidV4(fromHeader)) return fromHeader.trim().toLowerCase();

  if (isValidUuidV4(bodyClientPlayerId)) return bodyClientPlayerId.trim().toLowerCase();

  return crypto.randomUUID().toLowerCase();
}

function jsonResponse(data: unknown, status = 200, setCookieHeader?: string): Response {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  if (setCookieHeader) {
    headers.set('Set-Cookie', setCookieHeader);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function toPublicEntry(row: LeaderboardRow, rank: number, currentPlayerId: string): PublicLeaderboardEntry {
  return {
    rank,
    nickname: row.nickname,
    bestScore: row.best_score,
    bestLevel: row.best_level,
    bestSurvivalSec: row.best_survival_sec,
    bestKills: row.best_kills,
    bestBosses: row.best_bosses,
    characterId: row.character_id,
    isCurrentPlayer: row.player_id === currentPlayerId,
  };
}

async function queryTopEntries(
  db: D1DatabaseLike,
  limit: number,
  currentPlayerId: string
): Promise<PublicLeaderboardEntry[]> {
  const { results } = await db
    .prepare(
      `SELECT player_id, nickname, best_score, best_level, best_survival_sec,
              best_kills, best_bosses, character_id, runs_played, updated_at
       FROM leaderboard
       ORDER BY best_score DESC, updated_at ASC
       LIMIT ?`
    )
    .bind(limit)
    .all<LeaderboardRow>();

  return (results || []).map((row, idx) => toPublicEntry(row, idx + 1, currentPlayerId));
}

async function queryPlayerRankAndTotal(
  db: D1DatabaseLike,
  playerId: string
): Promise<{
  row: LeaderboardRow | null;
  rank: number | null;
  totalPlayers: number;
}> {
  const totalRes = await db
    .prepare('SELECT COUNT(*) AS total FROM leaderboard')
    .first<{ total: number }>();
  const totalPlayers = Number(totalRes?.total ?? 0);

  const row = await db
    .prepare(
      `SELECT player_id, nickname, best_score, best_level, best_survival_sec,
              best_kills, best_bosses, character_id, runs_played, updated_at
       FROM leaderboard
       WHERE player_id = ?`
    )
    .bind(playerId)
    .first<LeaderboardRow>();

  if (!row) {
    return { row: null, rank: null, totalPlayers };
  }

  const aheadRes = await db
    .prepare(
      `SELECT COUNT(*) AS ahead
       FROM leaderboard
       WHERE best_score > ?
          OR (best_score = ? AND updated_at < ?)`
    )
    .bind(row.best_score, row.best_score, row.updated_at)
    .first<{ ahead: number }>();

  return {
    row,
    rank: Number(aheadRes?.ahead ?? 0) + 1,
    totalPlayers,
  };
}

async function readJsonBody(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const raw = await request.json();
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
      return raw as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function isBareAnonymous(name: string): boolean {
  return name.trim().toLowerCase() === 'anonymous';
}

function isNumberedAnonymous(name: string): boolean {
  return /^Anonymous \d+$/i.test(name.trim());
}

async function ensureCounterTable(db: D1DatabaseLike): Promise<void> {
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS leaderboard_counters (key TEXT PRIMARY KEY, value INTEGER NOT NULL)'
    )
    .run();
}

async function mintUniqueAnonymousName(db: D1DatabaseLike): Promise<string> {
  await ensureCounterTable(db);
  for (let attempt = 0; attempt < 500; attempt++) {
    const seqRow = await db
      .prepare(
        `INSERT INTO leaderboard_counters (key, value) VALUES ('anonymous_seq', 1)
         ON CONFLICT(key) DO UPDATE SET value = value + 1
         RETURNING value`
      )
      .first<{ value: number }>();
    const seq = Math.max(1, Number(seqRow?.value ?? 1));
    const candidate = `Anonymous ${seq}`;
    const clash = await db
      .prepare('SELECT 1 AS hit FROM leaderboard WHERE LOWER(nickname) = LOWER(?) LIMIT 1')
      .bind(candidate)
      .first<{ hit: number }>();
    if (!clash) return candidate;
  }
  return `Anonymous ${Date.now() % 100000}`;
}

async function resolveDeviceNickname(
  db: D1DatabaseLike,
  playerId: string,
  requestedRaw: unknown
): Promise<{ nickname: string; existingRow: LeaderboardRow | null }> {
  const existingRow = await db
    .prepare(
      `SELECT player_id, nickname, best_score, best_level, best_survival_sec,
              best_kills, best_bosses, character_id, runs_played, updated_at
       FROM leaderboard
       WHERE player_id = ?`
    )
    .bind(playerId)
    .first<LeaderboardRow>();

  const cleanReq = sanitizeNickname(requestedRaw);
  if (!isBareAnonymous(cleanReq)) {
    return { nickname: cleanReq, existingRow };
  }

  if (existingRow && isNumberedAnonymous(existingRow.nickname)) {
    return { nickname: existingRow.nickname, existingRow };
  }

  const minted = await mintUniqueAnonymousName(db);
  return { nickname: minted, existingRow };
}

function isNonNegFinite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (!url.pathname.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    if (url.pathname === '/api/leaderboard' && request.method === 'GET') {
      const playerId = resolvePlayerId(request);
      const cookie = buildPlayerCookie(playerId, url);
      const [entries, meInfo] = await Promise.all([
        queryTopEntries(env.DB, 50, playerId),
        queryPlayerRankAndTotal(env.DB, playerId),
      ]);

      let meNickname = meInfo.row ? meInfo.row.nickname : '';
      if (meInfo.row && isBareAnonymous(meInfo.row.nickname)) {
        meNickname = await mintUniqueAnonymousName(env.DB);
        await env.DB
          .prepare('UPDATE leaderboard SET nickname = ? WHERE player_id = ?')
          .bind(meNickname, playerId)
          .run();
        const selfEntry = entries.find((e) => e.isCurrentPlayer);
        if (selfEntry) selfEntry.nickname = meNickname;
      }

      return jsonResponse(
        {
          entries,
          me: meInfo.row
            ? {
                rank: meInfo.rank,
                nickname: meNickname,
                bestScore: meInfo.row.best_score,
                bestLevel: meInfo.row.best_level,
                bestSurvivalSec: meInfo.row.best_survival_sec,
                bestKills: meInfo.row.best_kills,
                characterId: meInfo.row.character_id,
                totalPlayers: meInfo.totalPlayers,
              }
            : {
                rank: null,
                nickname: '',
                bestScore: 0,
                bestLevel: 1,
                bestSurvivalSec: 0,
                bestKills: 0,
                characterId: '',
                totalPlayers: meInfo.totalPlayers,
              },
        },
        200,
        cookie
      );
    }

    if (url.pathname === '/api/nickname' && request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body) {
        return jsonResponse({ ok: false, error: 'Invalid JSON payload' }, 400);
      }

      const playerId = resolvePlayerId(request, body.clientPlayerId);
      const cookie = buildPlayerCookie(playerId, url);
      const { nickname, existingRow } = await resolveDeviceNickname(env.DB, playerId, body.nickname);

      if (existingRow) {
        await env.DB
          .prepare('UPDATE leaderboard SET nickname = ? WHERE player_id = ?')
          .bind(nickname, playerId)
          .run();
      }

      return jsonResponse({ ok: true, nickname }, 200, cookie);
    }

    if (url.pathname === '/api/score' && request.method === 'POST') {
      const body = await readJsonBody(request);
      if (!body) {
        return jsonResponse({ accepted: false, error: 'Invalid JSON payload' }, 400);
      }

      const playerId = resolvePlayerId(request, body.clientPlayerId);
      const cookie = buildPlayerCookie(playerId, url);

      const score = body.score;
      const level = body.level;
      const survivalSec = body.survivalSec;
      const kills = body.kills;
      const bossesDefeated = body.bossesDefeated;
      const miniBossesDefeated = body.miniBossesDefeated ?? 0;

      if (
        !isNonNegFinite(score) ||
        !isNonNegFinite(level) ||
        !isNonNegFinite(survivalSec) ||
        !isNonNegFinite(kills) ||
        !isNonNegFinite(bossesDefeated) ||
        !isNonNegFinite(miniBossesDefeated)
      ) {
        return jsonResponse({ accepted: false, error: 'Invalid numeric score fields' }, 400, cookie);
      }

      const cleanLevel = Math.max(1, Math.floor(level));
      const cleanSec = Math.floor(survivalSec);
      const cleanKills = Math.floor(kills);
      const cleanBosses = Math.floor(bossesDefeated);
      const cleanMiniBosses = Math.floor(miniBossesDefeated);

      const verifiedScore = computeArcadeScore({
        kills: cleanKills,
        survivalSec: cleanSec,
        level: cleanLevel,
        bossesDefeated: cleanBosses,
        miniBossesDefeated: cleanMiniBosses,
      });

      // Server-side sanity & anti-tamper guards
      if (Math.abs(score - verifiedScore) > 25) {
        return jsonResponse({ accepted: false, error: 'Score formula mismatch' }, 400, cookie);
      }
      if (verifiedScore > 50000 && cleanSec < 15) {
        return jsonResponse({ accepted: false, error: 'Implausible score timing' }, 400, cookie);
      }
      if (cleanSec < 5 && (cleanBosses > 0 || cleanLevel > 10)) {
        return jsonResponse({ accepted: false, error: 'Implausible progression rate' }, 400, cookie);
      }

      const { nickname, existingRow: existing } = await resolveDeviceNickname(
        env.DB,
        playerId,
        body.nickname
      );
      const rawChar = typeof body.characterId === 'string' ? body.characterId : '';
      const characterId = ALLOWED_HERO_IDS.has(rawChar) ? rawChar : 'arcanist';
      const nowIso = new Date().toISOString();

      const isNewHighScore = !existing || verifiedScore > Number(existing.best_score);

      await env.DB
        .prepare(
          `INSERT INTO leaderboard (
            player_id, nickname, best_score, best_level, best_survival_sec,
            best_kills, best_bosses, character_id, runs_played, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
          ON CONFLICT(player_id) DO UPDATE SET
            nickname = excluded.nickname,
            runs_played = leaderboard.runs_played + 1,
            best_level = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.best_level ELSE leaderboard.best_level END,
            best_survival_sec = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.best_survival_sec ELSE leaderboard.best_survival_sec END,
            best_kills = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.best_kills ELSE leaderboard.best_kills END,
            best_bosses = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.best_bosses ELSE leaderboard.best_bosses END,
            character_id = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.character_id ELSE leaderboard.character_id END,
            updated_at = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.updated_at ELSE leaderboard.updated_at END,
            best_score = CASE WHEN excluded.best_score > leaderboard.best_score THEN excluded.best_score ELSE leaderboard.best_score END`
        )
        .bind(
          playerId,
          nickname,
          verifiedScore,
          cleanLevel,
          cleanSec,
          cleanKills,
          cleanBosses,
          characterId,
          nowIso
        )
        .run();

      const [meInfo, top10] = await Promise.all([
        queryPlayerRankAndTotal(env.DB, playerId),
        queryTopEntries(env.DB, 10, playerId),
      ]);

      return jsonResponse(
        {
          accepted: true,
          nickname,
          isNewHighScore,
          bestScore: meInfo.row ? meInfo.row.best_score : verifiedScore,
          rank: meInfo.rank,
          totalPlayers: meInfo.totalPlayers,
          top10,
        },
        200,
        cookie
      );
    }

    return jsonResponse({ error: 'Not found' }, 404);
  },
};
