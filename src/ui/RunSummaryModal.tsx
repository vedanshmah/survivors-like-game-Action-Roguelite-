import React from 'react';
import { Gem, Home, RotateCcw, Skull, Sparkles, Trophy } from 'lucide-react';
import { BIOMES } from '../game/data/biomes';
import { HEROES, RELICS, WEAPONS } from '../game/data/catalog';
import { HudSnapshot } from '../game/types';
import { formatTime } from './HudOverlay';

interface RunSummaryModalProps {
  result: NonNullable<HudSnapshot['runResult']>;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export const RunSummaryModal: React.FC<RunSummaryModalProps> = ({
  result,
  onPlayAgain,
  onReturnTitle,
}) => {
  const sortedWeapons = [...result.weaponBreakdown].sort((a, b) => b.damage - a.damage);
  const maxDmg = Math.max(1, sortedWeapons[0]?.damage || 1);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 45,
        background: 'rgba(4, 7, 18, 0.85)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '580px',
          borderRadius: '20px',
          padding: '28px',
          borderColor: result.victory ? 'rgba(52, 211, 153, 0.5)' : 'rgba(244, 63, 94, 0.45)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div style={{ display: 'inline-flex', marginBottom: '8px' }}>
            {result.victory ? (
              <Trophy size={40} color="#fbbf24" />
            ) : (
              <Skull size={40} color="#fb7185" />
            )}
          </div>
          <h2 className="font-display" style={{ fontSize: '30px', fontWeight: 800 }}>
            {result.victory ? 'SANCTUM CONQUERED!' : 'FALLEN IN BATTLE'}
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '13.5px', marginTop: '4px' }}>
            {HEROES[result.heroId].name} · {BIOMES[result.biomeId].name} · Soul Shards saved.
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

        {/* Stat Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '10px',
            marginBottom: '20px',
          }}
        >
          {[
            { label: 'SURVIVED', val: formatTime(result.durationSeconds), color: '#f8fafc' },
            { label: 'KILLS', val: String(result.kills), color: '#fb7185' },
            { label: 'GOLD EARNED', val: String(result.goldEarned), color: '#fde047' },
            { label: 'SHARDS', val: `+${result.soulShardsEarned}`, color: '#c084fc' },
          ].map((stat) => (
            <div
              key={stat.label}
              style={{
                padding: '12px 8px',
                borderRadius: '12px',
                background: 'rgba(15, 23, 42, 0.8)',
                textAlign: 'center',
                border: '1px solid rgba(148, 163, 184, 0.16)',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 700, color: '#94a3b8', letterSpacing: '0.08em' }}>
                {stat.label}
              </div>
              <div className="font-mono-num" style={{ fontSize: '20px', fontWeight: 800, color: stat.color, marginTop: '3px' }}>
                {stat.val}
              </div>
            </div>
          ))}
        </div>

        {/* Chests & Relics Summary Row */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            padding: '10px 14px',
            borderRadius: '10px',
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(148, 163, 184, 0.14)',
            marginBottom: '14px',
            fontSize: '12px',
          }}
        >
          <span style={{ color: '#cbd5e1', fontWeight: 700 }}>
            LV <strong className="font-mono-num" style={{ color: '#38bdf8' }}>{result.level}</strong> · Chests Opened:{' '}
            <strong className="font-mono-num" style={{ color: '#fbbf24' }}>{result.chestsOpened}</strong>
          </span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            {result.relicsCollected.length === 0 ? (
              <span style={{ color: '#64748b' }}>No Relics Collected</span>
            ) : (
              result.relicsCollected.map((rId) => (
                <span
                  key={rId}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '2px 7px',
                    borderRadius: '6px',
                    background: `${RELICS[rId].color}20`,
                    border: `1px solid ${RELICS[rId].color}55`,
                    color: RELICS[rId].color,
                    fontSize: '11px',
                    fontWeight: 700,
                  }}
                >
                  <Gem size={11} />
                  {RELICS[rId].name}
                </span>
              ))
            )}
          </div>
        </div>

        {/* Weapon Damage Breakdown */}
        <div
          style={{
            padding: '14px',
            borderRadius: '12px',
            background: 'rgba(15, 23, 42, 0.72)',
            border: '1px solid rgba(148, 163, 184, 0.14)',
            marginBottom: '22px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '10px', letterSpacing: '0.08em' }}>
            WEAPON DAMAGE BREAKDOWN
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
            {sortedWeapons.map((w) => {
              const color = w.evolved ? '#34d399' : WEAPONS[w.id].color;
              const pct = Math.max(4, (w.damage / maxDmg) * 100);
              return (
                <div key={w.id}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', marginBottom: '3px' }}>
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
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <button
            onClick={onReturnTitle}
            className="btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '7px', padding: '12px 20px' }}
          >
            <Home size={16} /> <Sparkles size={15} color="#fbbf24" /> Armory & Heroes
          </button>
          <button
            onClick={onPlayAgain}
            className="btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '7px', padding: '12px 26px' }}
          >
            <RotateCcw size={16} /> Run Again
          </button>
        </div>
      </div>
    </div>
  );
};
