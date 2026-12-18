CREATE TABLE IF NOT EXISTS leaderboard (
  player_id TEXT PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT 'Anonymous',
  best_score INTEGER NOT NULL DEFAULT 0,
  best_level INTEGER NOT NULL DEFAULT 1,
  best_survival_sec INTEGER NOT NULL DEFAULT 0,
  best_kills INTEGER NOT NULL DEFAULT 0,
  best_bosses INTEGER NOT NULL DEFAULT 0,
  character_id TEXT NOT NULL DEFAULT '',
  runs_played INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
  ON leaderboard (best_score DESC, updated_at ASC);
