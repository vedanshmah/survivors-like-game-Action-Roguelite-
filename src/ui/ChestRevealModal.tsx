import React, { useEffect, useRef } from 'react';
import { Check, Coins, Crown, Gem, Gift, Sparkles } from 'lucide-react';
import { LOOT_ECONOMY_CONFIG, RARITY_COLORS } from '../game/data/catalog';
import { ChestRevealPayload } from '../game/types';

interface ChestRevealModalProps {
  reveal: ChestRevealPayload;
  isPortrait?: boolean;
  isTouchMode?: boolean;
  onPickUpgrade: (uid: string) => void;
  onConfirm: () => void;
}

export const ChestRevealModal: React.FC<ChestRevealModalProps> = ({
  reveal,
  isPortrait = false,
  isTouchMode = false,
  onPickUpgrade,
  onConfirm,
}) => {
  const lockedRef = useRef(false);
  const tCfg = LOOT_ECONOMY_CONFIG.chests.tiers[reveal.tier];

  useEffect(() => {
    lockedRef.current = false;
  }, [reveal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (lockedRef.current) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        lockedRef.current = true;
        onConfirm();
        return;
      }
      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2;
        const picked = reveal.upgradeChoices[idx];
        if (!picked) return;
        e.preventDefault();
        e.stopPropagation();
        lockedRef.current = true;
        onPickUpgrade(picked.uid);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [reveal, onPickUpgrade, onConfirm]);

  return (
    <div className="modal-backdrop">
      <div
        className="glass-panel modal-card-pop"
        style={{
          width: isPortrait ? '100%' : '94vw',
          maxWidth: isPortrait ? '460px' : '820px',
          borderRadius: isPortrait ? '16px' : '20px',
          padding: isPortrait ? '16px 14px' : '24px 26px',
          borderColor: tCfg.color,
          boxShadow: `0 0 42px ${tCfg.color}38`,
          textAlign: 'center',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '5px 14px',
            borderRadius: '999px',
            background: `${tCfg.color}22`,
            border: `1px solid ${tCfg.color}66`,
            color: tCfg.color,
            fontSize: '0.78rem',
            fontWeight: 900,
            letterSpacing: '0.09em',
            marginBottom: '12px',
          }}
        >
          {reveal.tier === 'boss' ? <Crown size={15} /> : <Gift size={15} />}
          {tCfg.label.toUpperCase()} OPENED!
        </div>

        {/* Bounty Pills: Gold + Soul Shards + Relic */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '12px',
            flexWrap: 'wrap',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: '7px 14px',
              borderRadius: '10px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(250, 204, 21, 0.45)',
            }}
          >
            <Coins size={16} color="#facc15" />
            <span className="font-mono-num" style={{ fontWeight: 800, color: '#fde047' }}>
              +{reveal.goldBonus} Coins
            </span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              padding: '7px 14px',
              borderRadius: '10px',
              background: 'rgba(15, 23, 42, 0.85)',
              border: '1px solid rgba(192, 132, 252, 0.45)',
            }}
          >
            <Sparkles size={16} color="#c084fc" />
            <span className="font-mono-num" style={{ fontWeight: 800, color: '#e9d5ff' }}>
              +{reveal.shardBonus} Gems
            </span>
          </div>
        </div>

        {/* Unlocked Relic Banner */}
        {reveal.relicUnlocked && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              padding: '10px 16px',
              borderRadius: '12px',
              marginBottom: '16px',
              background: `${reveal.relicUnlocked.color}18`,
              border: `1px solid ${reveal.relicUnlocked.color}66`,
              textAlign: 'left',
            }}
          >
            <Gem size={22} color={reveal.relicUnlocked.color} />
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: reveal.relicUnlocked.color }}>
                NEW BONUS ITEM!
              </div>
              <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.98rem' }}>
                {reveal.relicUnlocked.name} —{' '}
                <span style={{ color: '#cbd5e1', fontWeight: 500, fontSize: '0.86rem' }}>
                  {reveal.relicUnlocked.description}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* High-Tier Drafted Upgrades */}
        <div style={{ fontSize: '0.82rem', color: '#94a3b8', marginBottom: '10px' }}>
          {isTouchMode ? (
            'Tap a Chest Upgrade card'
          ) : (
            <>
              Pick a Chest Upgrade (<strong style={{ color: '#e2e8f0' }}>1–{reveal.upgradeChoices.length}</strong>) or press{' '}
              <strong style={{ color: '#e2e8f0' }}>SPACE</strong> to grab top card
            </>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: isPortrait
              ? '1fr'
              : `repeat(${Math.max(1, reveal.upgradeChoices.length)}, minmax(200px, 1fr))`,
            gap: isPortrait ? '10px' : '12px',
            marginBottom: '16px',
          }}
        >
          {reveal.upgradeChoices.map((c, idx) => {
            const rCol = RARITY_COLORS[c.rarity];
            return (
              <div
                key={c.uid}
                onClick={() => {
                  if (lockedRef.current) return;
                  lockedRef.current = true;
                  onPickUpgrade(c.uid);
                }}
                role="button"
                tabIndex={0}
                className={`upgrade-card rarity-${c.rarity}`}
                style={{
                  borderRadius: '12px',
                  padding: '13px',
                  textAlign: 'left',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ fontSize: '0.66rem', fontWeight: 800, color: c.color }}>
                      {c.category.toUpperCase()}
                    </span>
                    <span style={{ fontSize: '0.66rem', fontWeight: 900, color: rCol }}>
                      {c.kind === 'synergy' ? 'MAX UPGRADE' : c.rarity.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ fontWeight: 800, color: '#f8fafc', fontSize: '0.96rem', marginBottom: '4px' }}>
                    {c.title}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#cbd5e1', marginBottom: '8px' }}>
                    {c.summary}
                  </div>
                  {c.effects.slice(0, 2).map((ef) => (
                    <div
                      key={ef.label}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.72rem',
                        color: '#94a3b8',
                        padding: '3px 6px',
                        borderRadius: '5px',
                        background: 'rgba(15, 23, 42, 0.72)',
                        marginBottom: '4px',
                      }}
                    >
                      <span>{ef.label}</span>
                      <strong style={{ color: '#f8fafc' }}>{ef.value}</strong>
                    </div>
                  ))}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700, marginTop: '6px' }}>
                  {isTouchMode ? 'Tap to Select' : `[${idx + 1}] Select`}
                </div>
              </div>
            );
          })}
        </div>

        <button
          onClick={() => {
            if (lockedRef.current) return;
            lockedRef.current = true;
            onConfirm();
          }}
          className="btn-primary"
          style={{
            width: isPortrait ? '100%' : undefined,
            justifyContent: 'center',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 24px',
          }}
        >
          <Check size={16} />
          {isTouchMode ? 'Claim Best Reward' : 'Claim Best Reward [Space / Enter]'}
        </button>
      </div>
    </div>
  );
};
