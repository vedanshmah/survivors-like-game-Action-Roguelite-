import { isValidUuidV4, sanitizeNickname } from '../../shared/scoring';

export interface LeaderboardEntry {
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

export interface LeaderboardMe {
  rank: number | null;
  nickname: string;
  bestScore: number;
  bestLevel: number;
  bestSurvivalSec: number;
  bestKills: number;
  characterId: string;
  totalPlayers: number;
}

export interface LeaderboardFetchResult {
  offline: boolean;
  entries: LeaderboardEntry[];
  me: LeaderboardMe | null;
}

export interface ScoreSubmissionPayload {
  nickname: string;
  score: number;
  level: number;
  survivalSec: number;
  kills: number;
  bossesDefeated: number;
  miniBossesDefeated: number;
  characterId: string;
}

export interface ScoreSubmissionResult {
  offline: boolean;
  accepted: boolean;
  nickname?: string;
  isNewHighScore: boolean;
  bestScore: number;
  rank: number | null;
  totalPlayers: number;
  top10: LeaderboardEntry[];
}

const NICKNAME_KEY = 'swarmbreak_nickname_v1';
const DEVICE_ID_KEY = 'swarmbreak_device_id_v1';
const LOCAL_BEST_KEY = 'swarmbreak_local_best_v1';

function generateFallbackUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getOrCreateClientPlayerId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (isValidUuidV4(existing)) return existing.toLowerCase();
    const fresh = generateFallbackUuidV4();
    localStorage.setItem(DEVICE_ID_KEY, fresh);
    return fresh;
  } catch {
    return generateFallbackUuidV4();
  }
}

function isBareAnonymousName(raw: string): boolean {
  const t = raw.trim().toLowerCase();
  return t === '' || t === 'anonymous';
}

export function loadSavedNickname(): string {
  try {
    const raw = localStorage.getItem(NICKNAME_KEY);
    if (!raw || isBareAnonymousName(raw)) return '';
    const clean = sanitizeNickname(raw);
    return isBareAnonymousName(clean) ? '' : clean;
  } catch {
    return '';
  }
}

export function saveNicknameLocally(nickname: string): string {
  if (isBareAnonymousName(nickname)) {
    try {
      localStorage.removeItem(NICKNAME_KEY);
    } catch {
      // Ignore storage quota errors
    }
    return '';
  }
  const clean = sanitizeNickname(nickname);
  if (isBareAnonymousName(clean)) {
    try {
      localStorage.removeItem(NICKNAME_KEY);
    } catch {
      // Ignore
    }
    return '';
  }
  try {
    localStorage.setItem(NICKNAME_KEY, clean);
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function loadLocalBestScore(): number {
  try {
    const raw = localStorage.getItem(LOCAL_BEST_KEY);
    const val = raw ? Number(raw) : 0;
    return Number.isFinite(val) && val > 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

function updateLocalBestScore(score: number): { isNewBest: boolean; bestScore: number } {
  const prevBest = loadLocalBestScore();
  const cleanScore = Math.max(0, Math.floor(score));
  const isNewBest = cleanScore > prevBest;
  const bestScore = Math.max(prevBest, cleanScore);
  try {
    if (isNewBest) {
      localStorage.setItem(LOCAL_BEST_KEY, String(bestScore));
    }
  } catch {
    // Ignore
  }
  return { isNewBest, bestScore };
}

async function parseJsonResponse<T>(res: Response): Promise<T | null> {
  if (!res.ok) return null;
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) return null;
  return (await res.json()) as T;
}

export async function fetchGlobalLeaderboard(): Promise<LeaderboardFetchResult> {
  try {
    const res = await fetch('/api/leaderboard', {
      method: 'GET',
      credentials: 'same-origin',
      headers: {
        'X-Player-Id': getOrCreateClientPlayerId(),
      },
    });
    const data = await parseJsonResponse<{ entries: LeaderboardEntry[]; me: LeaderboardMe }>(res);
    if (!data || !Array.isArray(data.entries)) {
      return { offline: true, entries: [], me: null };
    }
    if (data.me?.nickname && !isBareAnonymousName(data.me.nickname)) {
      saveNicknameLocally(data.me.nickname);
    }
    return {
      offline: false,
      entries: data.entries,
      me: data.me || null,
    };
  } catch {
    return { offline: true, entries: [], me: null };
  }
}

export async function syncPlayerNickname(nickname: string): Promise<string> {
  const clean = saveNicknameLocally(nickname);
  try {
    const res = await fetch('/api/nickname', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Id': getOrCreateClientPlayerId(),
      },
      body: JSON.stringify({
        nickname: clean,
        clientPlayerId: getOrCreateClientPlayerId(),
      }),
    });
    const data = await parseJsonResponse<{ ok: boolean; nickname?: string }>(res);
    if (data?.nickname && !isBareAnonymousName(data.nickname)) {
      return saveNicknameLocally(data.nickname);
    }
  } catch {
    // Ignore when running offline / plain npm run dev
  }
  return clean;
}

export async function submitRunScore(
  payload: ScoreSubmissionPayload
): Promise<ScoreSubmissionResult> {
  const localBest = updateLocalBestScore(payload.score);
  const cleanNick = saveNicknameLocally(payload.nickname);
  try {
    const res = await fetch('/api/score', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Id': getOrCreateClientPlayerId(),
      },
      body: JSON.stringify({
        ...payload,
        nickname: cleanNick,
        clientPlayerId: getOrCreateClientPlayerId(),
      }),
    });
    const data = await parseJsonResponse<{
      accepted: boolean;
      nickname?: string;
      isNewHighScore: boolean;
      bestScore: number;
      rank: number | null;
      totalPlayers: number;
      top10: LeaderboardEntry[];
    }>(res);
    if (!data || !data.accepted) {
      return {
        offline: true,
        accepted: false,
        isNewHighScore: localBest.isNewBest,
        bestScore: localBest.bestScore,
        rank: null,
        totalPlayers: 0,
        top10: [],
      };
    }
    const resolvedNickname =
      data.nickname && !isBareAnonymousName(data.nickname)
        ? saveNicknameLocally(data.nickname)
        : cleanNick;
    return {
      offline: false,
      accepted: true,
      nickname: resolvedNickname,
      isNewHighScore: Boolean(data.isNewHighScore),
      bestScore: Number(data.bestScore || localBest.bestScore),
      rank: data.rank,
      totalPlayers: Number(data.totalPlayers || 0),
      top10: Array.isArray(data.top10) ? data.top10 : [],
    };
  } catch {
    return {
      offline: true,
      accepted: false,
      isNewHighScore: localBest.isNewBest,
      bestScore: localBest.bestScore,
      rank: null,
      totalPlayers: 0,
      top10: [],
    };
  }
}
