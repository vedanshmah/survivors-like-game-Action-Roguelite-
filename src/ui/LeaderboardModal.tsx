import React, { useEffect, useState } from 'react';
import { RefreshCw, Trophy, WifiOff, X } from 'lucide-react';
import { HEROES } from '../game/data/catalog';
import {
  fetchGlobalLeaderboard,
  LeaderboardEntry,
  LeaderboardMe,
  loadLocalBestScore,
  loadSavedNickname,
} from '../game/data/leaderboardApi';
import { HeroId } from '../game/types';
import { formatTime } from './HudOverlay';
import { useResponsiveControls } from './useResponsiveControls';

interface LeaderboardModalProps {
  onClose: () => void;
}

function getHeroDisplayName(characterId: string): string {
  if (characterId && characterId in HEROES) {
    return HEROES[characterId as HeroId].name;
  }
  return 'Shooter';
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
  const { isPortrait } = useResponsiveControls();
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [me, setMe] = useState<LeaderboardMe | null>(null);
  const localBest = loadLocalBestScore();
  const localNick = loadSavedNickname();

  const loadBoard = async () => {
    setLoading(true);
    const res = await fetchGlobalLeaderboard();
    setOffline(res.offline);
    setEntries(res.entries);
    setMe(res.me);
    setLoading(false);
  };

  useEffect(() => {
    void loadBoard();
  }, []);

  const currentInList = entries.some((e) => e.isCurrentPlayer);

  return (
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        background: 'rgba(4, 7, 18, 0.85)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: isPortrait ? '12px' : '18px',
      }}
      onClick={onClose}
    >
      <div
        className="glass-panel modal-card-pop"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '680px',
          maxHeight: '88vh',
          borderRadius: isPortrait ? '16px' : '20px',
          padding: isPortrait ? '14px 12px' : '22px',
          borderColor: 'rgba(251, 191, 36, 0.45)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
            paddingBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Trophy size={22} color="#fbbf24" />
            <div>
              <h2 className="font-display" style={{ fontSize: '21px', fontWeight: 800, color: '#f8fafc' }}>
                GLOBAL LEADERBOARD
              </h2>
              <p style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                Top 50 runs · 1 score slot per device
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => void loadBoard()}
              disabled={loading}
              className="btn-secondary"
              style={{ padding: '7px 11px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '5px' }}
              title="Refresh Leaderboard"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : undefined} />
              Refresh
            </button>
            <button
              onClick={onClose}
              className="btn-secondary"
              style={{ padding: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              title="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div style={{ padding: '38px 16px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
            Loading leaderboard rankings...
          </div>
        ) : offline ? (
          <div
            style={{
              padding: '28px 18px',
              borderRadius: '14px',
              background: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(148, 163, 184, 0.2)',
              textAlign: 'center',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <WifiOff size={24} color="#64748b" />
            <div style={{ fontSize: '14px', fontWeight: 700, color: '#cbd5e1' }}>
              Leaderboard offline (local mode)
            </div>
            <div style={{ fontSize: '12px', color: '#94a3b8' }}>
              {localBest > 0
                ? `${localNick} — Local Personal Best: ${localBest.toLocaleString()} pts`
                : 'Finish a run while connected (or via npm run preview:worker) to rank globally.'}
            </div>
          </div>
        ) : entries.length === 0 ? (
          <div
            style={{
              padding: '34px 16px',
              borderRadius: '14px',
              background: 'rgba(15, 23, 42, 0.72)',
              textAlign: 'center',
              color: '#94a3b8',
              fontSize: '13px',
            }}
          >
            No scores recorded yet. Finish a run to claim #1!
          </div>
        ) : (
          <div style={{ overflowY: 'auto', flex: 1, minHeight: 0, paddingRight: '4px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: isPortrait ? '11.5px' : '12.5px' }}>
              <thead>
                <tr
                  style={{
                    color: '#94a3b8',
                    fontSize: '10.5px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
                  }}
                >
                  <th style={{ textAlign: 'left', padding: isPortrait ? '6px 5px' : '7px 8px' }}>{isPortrait ? '#' : 'Rank'}</th>
                  <th style={{ textAlign: 'left', padding: isPortrait ? '6px 5px' : '7px 8px' }}>Player</th>
                  <th style={{ textAlign: 'right', padding: isPortrait ? '6px 5px' : '7px 8px' }}>Score</th>
                  {isPortrait ? (
                    <th style={{ textAlign: 'right', padding: '6px 5px' }}>Lv / Time</th>
                  ) : (
                    <>
                      <th style={{ textAlign: 'center', padding: '7px 8px' }}>Level</th>
                      <th style={{ textAlign: 'center', padding: '7px 8px' }}>Time</th>
                      <th style={{ textAlign: 'right', padding: '7px 8px' }}>Character</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {entries.map((row) => {
                  const isSelf = row.isCurrentPlayer;
                  const medalColor =
                    row.rank === 1
                      ? '#fbbf24'
                      : row.rank === 2
                        ? '#e2e8f0'
                        : row.rank === 3
                          ? '#fb923c'
                          : '#94a3b8';
                  return (
                    <tr
                      key={`${row.rank}-${row.nickname}`}
                      style={{
                        background: isSelf
                          ? 'rgba(34, 211, 238, 0.16)'
                          : row.rank % 2 === 0
                            ? 'rgba(15, 23, 42, 0.42)'
                            : 'transparent',
                        borderBottom: '1px solid rgba(148, 163, 184, 0.08)',
                        boxShadow: isSelf ? 'inset 0 0 0 1px rgba(56, 189, 248, 0.55)' : undefined,
                      }}
                    >
                      <td
                        className="font-mono-num"
                        style={{ padding: isPortrait ? '7px 5px' : '8px', fontWeight: 800, color: medalColor }}
                      >
                        #{row.rank}
                      </td>
                      <td style={{ padding: isPortrait ? '7px 5px' : '8px', fontWeight: isSelf ? 800 : 600, color: isSelf ? '#e0f2fe' : '#f1f5f9', maxWidth: isPortrait ? '130px' : undefined, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {row.nickname}
                        {isSelf && (
                          <span
                            style={{
                              marginLeft: '7px',
                              fontSize: '9.5px',
                              fontWeight: 900,
                              padding: '1px 6px',
                              borderRadius: '999px',
                              background: 'rgba(251, 191, 36, 0.24)',
                              color: '#fde047',
                              border: '1px solid rgba(251, 191, 36, 0.5)',
                            }}
                          >
                            YOU
                          </span>
                        )}
                      </td>
                      <td
                        className="font-mono-num"
                        style={{
                          padding: isPortrait ? '7px 5px' : '8px',
                          textAlign: 'right',
                          fontWeight: 800,
                          color: isSelf ? '#fde047' : '#38bdf8',
                        }}
                      >
                        {row.bestScore.toLocaleString()}
                      </td>
                      {isPortrait ? (
                        <td className="font-mono-num" style={{ padding: '7px 5px', textAlign: 'right', color: '#cbd5e1', whiteSpace: 'nowrap' }}>
                          Lv {row.bestLevel} · {formatTime(row.bestSurvivalSec)}
                        </td>
                      ) : (
                        <>
                          <td className="font-mono-num" style={{ padding: '8px', textAlign: 'center', color: '#cbd5e1' }}>
                            Lv {row.bestLevel}
                          </td>
                          <td className="font-mono-num" style={{ padding: '8px', textAlign: 'center', color: '#cbd5e1' }}>
                            {formatTime(row.bestSurvivalSec)}
                          </td>
                          <td style={{ padding: '8px', textAlign: 'right', color: '#94a3b8', fontWeight: 600 }}>
                            {getHeroDisplayName(row.characterId)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pinned Footer Bar for Current Device */}
        {!loading && !offline && me && (
          <div
            style={{
              padding: '9px 14px',
              borderRadius: '11px',
              background: 'rgba(14, 116, 144, 0.2)',
              border: '1px solid rgba(34, 211, 238, 0.4)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '12px',
              fontWeight: 700,
              color: '#e0f2fe',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span>
              {me.rank
                ? currentInList
                  ? `Your Rank: #${me.rank} of ${me.totalPlayers} (${me.nickname})`
                  : `Your Rank: #${me.rank} of ${me.totalPlayers} — Score ${me.bestScore.toLocaleString()}`
                : 'Not ranked yet — finish 1 run to enter the board'}
            </span>
            {me.rank && (
              <span className="font-mono-num" style={{ color: '#fde047' }}>
                Best: {me.bestScore.toLocaleString()} pts
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
