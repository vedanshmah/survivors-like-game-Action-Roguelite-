import React, { useEffect, useRef, useState } from 'react';
import { Home, RotateCcw, Skull, Sparkles, Trophy } from 'lucide-react';
import { BIOMES } from '../game/data/biomes';
import { HEROES, WEAPONS } from '../game/data/catalog';
import {
  loadSavedNickname,
  ScoreSubmissionResult,
  submitRunScore,
} from '../game/data/leaderboardApi';
import { HudSnapshot } from '../game/types';
import { computeArcadeScoreBreakdown } from '../shared/scoring';
import { formatTime } from './HudOverlay';
import { LeaderboardModal } from './LeaderboardModal';
import { LoadoutIconDock } from './LoadoutIconDock';

interface RunSummaryModalProps {
  result: NonNullable<HudSnapshot['runResult']>;
  isPortrait?: boolean;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export const RunSummaryModal: React.FC<RunSummaryModalProps> = ({
  result,
  isPortrait = false,
  onPlayAgain,
  onReturnTitle,
}) => {
  const sortedWeapons = [...result.weaponBreakdown].sort((a, b) => b.damage - a.damage);
  const maxDmg = Math.max(1, sortedWeapons[0]?.damage || 1);
  const submittedRef = useRef<object | null>(null);
  const [submission, setSubmission] = useState<ScoreSubmissionResult | null>(null);
  const [submitting, setSubmitting] = useState(true);
  const [showLeaderboard, setShowLeaderboard] = useState(false);

  const breakdown = computeArcadeScoreBreakdown({
    kills: result.kills,
    survivalSec: result.durationSeconds,
    level: result.level,
    bossesDefeated: result.bossesDefeated,
    miniBossesDefeated: result.miniBossesDefeated ?? 0,
  });

  useEffect(() => {
    if (submittedRef.current === result) return;
    submittedRef.current = result;
    let active = true;
    setSubmitting(true);
    void submitRunScore({
      nickname: loadSavedNickname(),
      score: breakdown.total,
      level: result.level,
      survivalSec: Math.floor(result.durationSeconds),
      kills: result.kills,
      bossesDefeated: result.bossesDefeated,
      miniBossesDefeated: result.miniBossesDefeated ?? 0,
      characterId: result.heroId,
    }).then((res) => {
      if (!active) return;
      setSubmission(res);
      setSubmitting(false);
    });
    return () => {
      active = false;
    };
  }, [result, breakdown.total]);

  return (
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 45,
        background: 'rgba(4, 7, 18, 0.86)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: isPortrait ? 'flex-start' : 'center',
        justifyContent: 'center',
        padding: isPortrait ? '14px 12px' : '20px',
        overflowY: 'auto',
      }}
    >
      <div
        className="glass-panel modal-card-pop"
        style={{
          width: '100%',
          maxWidth: '600px',
          borderRadius: isPortrait ? '16px' : '20px',
          padding: isPortrait ? '18px 14px' : '26px',
          borderColor: result.victory ? 'rgba(52, 211, 153, 0.55)' : 'rgba(244, 63, 94, 0.5)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <div style={{ display: 'inline-flex', marginBottom: '8px' }}>
            {result.victory ? (
              <Trophy size={40} color="#fbbf24" />
            ) : (
              <Skull size={40} color="#fb7185" />
            )}
          </div>
          <h2 className="font-display" style={{ fontSize: '30px', fontWeight: 800 }}>
            {result.victory ? 'YOU WIN!' : 'GAME OVER'}
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '13.5px', marginTop: '4px' }}>
            {HEROES[result.heroId].name} · {BIOMES[result.biomeId].name} · Gems saved
          </p>
          {((result.newlyUnlockedHeroes && result.newlyUnlockedHeroes.length > 0) ||
            (result.newlyUnlockedBiomes && result.newlyUnlockedBiomes.length > 0) ||
            (result.newlyUnlockedSkins && result.newlyUnlockedSkins.length > 0)) && (
            <div
              style={{
                marginTop: '10px',
                padding: '7px 12px',
                borderRadius: '10px',
                background: 'rgba(52, 211, 153, 0.16)',
                border: '1px solid rgba(52, 211, 153, 0.48)',
                color: '#6ee7b7',
                fontSize: '12px',
                fontWeight: 800,
              }}
            >
              UNLOCKED:{' '}
              {[
                ...(result.newlyUnlockedHeroes || []).map((id) => HEROES[id].name),
                ...(result.newlyUnlockedBiomes || []).map((bId) => BIOMES[bId].name),
                ...(result.newlyUnlockedSkins || []),
              ].join(' · ')}
            </div>
          )}
        </div>

        {/* Arcade Score & Global Rank Card */}
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, rgba(14, 116, 144, 0.22), rgba(30, 41, 59, 0.85))',
            border: submission?.isNewHighScore
              ? '1px solid rgba(251, 191, 36, 0.72)'
              : '1px solid rgba(56, 189, 248, 0.36)',
            marginBottom: '14px',
            textAlign: 'center',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.1em' }}>
              FINAL SCORE
            </span>
            {submission?.isNewHighScore && (
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 900,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(251, 191, 36, 0.24)',
                  color: '#fde047',
                  border: '1px solid rgba(251, 191, 36, 0.65)',
                }}
              >
                NEW PERSONAL BEST!
              </span>
            )}
            {!submitting && submission && !submission.offline && submission.rank && (
              <span
                style={{
                  fontSize: '10.5px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(34, 211, 238, 0.18)',
                  color: '#67e8f9',
                  border: '1px solid rgba(34, 211, 238, 0.45)',
                }}
              >
                Rank #{submission.rank} of {submission.totalPlayers}
              </span>
            )}
            {!submitting && submission?.offline && (
              <span style={{ fontSize: '10.5px', color: '#94a3b8' }}>
                Leaderboard offline (local mode)
              </span>
            )}
          </div>
          <div
            className="font-mono-num"
            style={{ fontSize: '28px', fontWeight: 900, color: '#fde047', marginTop: '3px' }}
          >
            {breakdown.total.toLocaleString()}
          </div>
          <div style={{ fontSize: '10.5px', color: '#cbd5e1', marginTop: '3px' }}>
            Kills +{breakdown.killsPoints.toLocaleString()} · Time +{breakdown.timePoints.toLocaleString()} · Lv +{breakdown.levelPoints.toLocaleString()} · Boss +{breakdown.bossPoints.toLocaleString()} · Mini +{breakdown.miniBossPoints.toLocaleString()}
          </div>
        </div>

        {/* Stat Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))',
            gap: '9px',
            marginBottom: '16px',
          }}
        >
          {[
            { label: 'TIME', val: formatTime(result.durationSeconds), color: '#f8fafc' },
            { label: 'LEVEL', val: `LV ${result.level}`, color: '#38bdf8' },
            { label: 'KILLS / BOSSES', val: `${result.kills} / ${result.bossesDefeated}`, color: '#fb7185' },
            { label: 'COINS', val: String(result.goldEarned), color: '#fde047' },
            { label: 'GEMS', val: `+${result.soulShardsEarned}`, color: '#c084fc' },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                padding: '10px 8px',
                borderRadius: '12px',
                background: 'rgba(15, 23, 42, 0.82)',
                textAlign: 'center',
                border: '1px solid rgba(148, 163, 184, 0.16)',
              }}
            >
              <div style={{ fontSize: '9.5px', fontWeight: 700, color: '#94a3b8', letterSpacing: '0.08em' }}>
                {stat.label}
              </div>
              <div className="font-mono-num" style={{ fontSize: '17px', fontWeight: 800, color: stat.color, marginTop: '3px' }}>
                {stat.val}
              </div>
            </div>
          ))}
        </div>

        {/* Final Build Icon Strip */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(148, 163, 184, 0.16)',
            marginBottom: '14px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.08em' }}>
              FINAL BUILD ({result.chestsOpened} Chests Opened)
            </span>
          </div>
          <LoadoutIconDock
            weapons={sortedWeapons.map((w) => ({
              id: w.id,
              level: w.evolved ? 5 : 1,
              evolved: w.evolved,
              cooldownTimer: 0,
              totalDamage: w.damage,
              bonusDamageMult: 1,
              bonusAreaMult: 1,
              bonusCount: 0,
              bonusCooldownMult: 1,
            }))}
            perks={result.perksCollected || []}
            passives={result.passivesCollected || []}
            relics={result.relicsCollected}
            compact
          />
        </div>

        {/* Weapon Damage Breakdown */}
        <div
          style={{
            padding: '12px 14px',
            borderRadius: '12px',
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(148, 163, 184, 0.14)',
            marginBottom: '20px',
          }}
        >
          <div style={{ fontSize: '10.5px', fontWeight: 700, color: '#94a3b8', marginBottom: '8px', letterSpacing: '0.08em' }}>
            DAMAGE DEALT
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {sortedWeapons.map((w) => {
              const color = w.evolved ? '#34d399' : WEAPONS[w.id].color;
              const pct = Math.max(4, (w.damage / maxDmg) * 100);
              return (
                <div key={w.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '3px' }}>
                    <span style={{ fontWeight: 700, color: w.evolved ? '#6ee7b7' : '#f1f5f9' }}>
                      {w.name} {w.evolved ? '★' : ''}
                    </span>
                    <span className="font-mono-num" style={{ color: '#cbd5e1' }}>
                      {w.damage.toLocaleString()}
                    </span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(2, 6, 23, 0.9)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: color }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={onReturnTitle}
            className="btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '7px', padding: isPortrait ? '11px 14px' : '12px 16px' }}
          >
            <Home size={16} /> <Sparkles size={15} color="#fbbf24" /> Change Character
          </button>
          <button
            onClick={() => setShowLeaderboard(true)}
            className="btn-secondary"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: isPortrait ? '11px 14px' : '12px 16px',
              borderColor: 'rgba(251, 191, 36, 0.45)',
              color: '#fde68a',
            }}
          >
            <Trophy size={15} color="#fbbf24" /> View Leaderboard
          </button>
          <button
            onClick={onPlayAgain}
            className="btn-primary"
            style={{
              width: isPortrait ? '100%' : undefined,
              justifyContent: 'center',
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: '12px 24px',
            }}
          >
            <RotateCcw size={16} /> Play Again
          </button>
        </div>
      </div>
      {showLeaderboard && <LeaderboardModal onClose={() => setShowLeaderboard(false)} />}
    </div>
  );
};
