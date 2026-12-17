import React, { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Clock,
  Crown,
  Flame,
  RefreshCw,
  Shield,
  SkipForward,
  Sparkles,
  Sword,
  Zap,
} from 'lucide-react';
import { RARITY_COLORS, UPGRADE_DRAFT_CONFIG } from '../game/data/catalog';
import { UpgradeCategory, UpgradeChoice } from '../game/types';

interface LevelUpModalProps {
  title: string;
  choices: UpgradeChoice[];
  rerollsLeft: number;
  banishesLeft: number;
  onSelect: (uid: string) => void;
  onReroll: () => void;
  onBanish: (uid: string) => void;
  onSkip: () => void;
}

function getCategoryIcon(category: UpgradeCategory, color: string) {
  switch (category) {
    case 'Evolution':
      return <Crown size={18} style={{ color }} />;
    case 'Weapon':
      return <Sword size={18} style={{ color }} />;
    case 'Passive':
      return <Shield size={18} style={{ color }} />;
    case 'Perk':
      return <Flame size={18} style={{ color }} />;
    case 'Timed':
      return <Clock size={18} style={{ color }} />;
    default:
      return <Zap size={18} style={{ color }} />;
  }
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  title,
  choices,
  rerollsLeft,
  banishesLeft,
  onSelect,
  onReroll,
  onBanish,
  onSkip,
}) => {
  const [banishMode, setBanishMode] = useState(false);
  const actionPendingRef = useRef(false);

  // Release rapid-click lock & exit banish mode whenever the offered choices refresh
  useEffect(() => {
    actionPendingRef.current = false;
    setBanishMode(false);
  }, [choices]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (actionPendingRef.current) return;

      if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') {
        const idx = e.code === 'Digit1' ? 0 : e.code === 'Digit2' ? 1 : 2;
        const picked = choices[idx];
        if (!picked) return;
        e.preventDefault();
        e.stopPropagation();

        if (banishMode) {
          if (banishesLeft > 0 && !picked.banishKey.startsWith('fallback:')) {
            actionPendingRef.current = true;
            onBanish(picked.uid);
          }
          return;
        }

        actionPendingRef.current = true;
        onSelect(picked.uid);
        return;
      }

      if (e.code === 'KeyR' && rerollsLeft > 0) {
        e.preventDefault();
        e.stopPropagation();
        actionPendingRef.current = true;
        onReroll();
        return;
      }

      if (e.code === 'KeyB' && banishesLeft > 0) {
        e.preventDefault();
        e.stopPropagation();
        setBanishMode((prev) => !prev);
        return;
      }

      if (e.code === 'KeyS') {
        e.preventDefault();
        e.stopPropagation();
        actionPendingRef.current = true;
        onSkip();
        return;
      }

      if (e.code === 'Escape' && banishMode) {
        e.preventDefault();
        e.stopPropagation();
        setBanishMode(false);
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [choices, rerollsLeft, banishesLeft, banishMode, onSelect, onReroll, onBanish, onSkip]);

  const handleCardClick = (c: UpgradeChoice) => {
    if (actionPendingRef.current) return;
    if (banishMode) {
      if (banishesLeft > 0 && !c.banishKey.startsWith('fallback:')) {
        actionPendingRef.current = true;
        onBanish(c.uid);
      }
      return;
    }
    actionPendingRef.current = true;
    onSelect(c.uid);
  };

  const sr = UPGRADE_DRAFT_CONFIG.skipReward;

  return (
    <div className="modal-backdrop">
      <div
        style={{
          textAlign: 'center',
          marginBottom: '18px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '6px',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '5px 14px',
            borderRadius: '999px',
            background: banishMode ? 'rgba(239, 68, 68, 0.22)' : 'rgba(251, 191, 36, 0.16)',
            border: banishMode ? '1px solid rgba(239, 68, 68, 0.55)' : '1px solid rgba(251, 191, 36, 0.4)',
            color: banishMode ? '#fca5a5' : '#fcd34d',
            fontSize: '0.78rem',
            fontWeight: 800,
            letterSpacing: '0.1em',
          }}
        >
          {banishMode ? <Ban size={14} /> : <Sparkles size={14} />}
          {banishMode
            ? 'BANISH MODE — CLICK AN UPGRADE OR PRESS 1-3 TO REMOVE FROM RUN'
            : title}
        </div>
        <div style={{ color: '#94a3b8', fontSize: '0.84rem' }}>
          Press <strong style={{ color: '#e2e8f0' }}>1–3</strong> or click a card to draft
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${Math.max(1, Math.min(3, choices.length))}, minmax(250px, 315px))`,
          gap: '16px',
          maxWidth: '990px',
          width: '94vw',
          justifyContent: 'center',
        }}
      >
        {choices.map((c, idx) => {
          const rColor = RARITY_COLORS[c.rarity];
          const isSynergy = c.kind === 'synergy';
          const isTimed = c.kind === 'timed_buff';
          const canBanishCard = banishesLeft > 0 && !c.banishKey.startsWith('fallback:');
          const rarityLabel = isSynergy ? 'EVOLUTION · LEGENDARY' : c.rarity.toUpperCase();

          return (
            <div
              key={c.uid}
              onClick={() => handleCardClick(c)}
              role="button"
              tabIndex={0}
              className={`upgrade-card rarity-${c.rarity}`}
              style={{
                borderRadius: '14px',
                padding: '16px 16px 14px',
                textAlign: 'left',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                minHeight: '270px',
                cursor: banishMode && !canBanishCard ? 'not-allowed' : 'pointer',
                position: 'relative',
                outline: banishMode && canBanishCard ? '2px solid rgba(239, 68, 68, 0.7)' : 'none',
                boxShadow: c.evolutionReady
                  ? `0 0 24px rgba(52, 211, 153, 0.25)`
                  : `0 8px 24px rgba(2, 6, 23, 0.55)`,
              }}
            >
              <div>
                {/* Top Row: Category + Rarity */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '10px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.67rem',
                      fontWeight: 800,
                      letterSpacing: '0.07em',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: 'rgba(15, 23, 42, 0.75)',
                      border: `1px solid ${c.color}44`,
                      color: c.color,
                      textTransform: 'uppercase',
                    }}
                  >
                    {c.category}
                  </span>

                  <span
                    style={{
                      fontSize: '0.67rem',
                      fontWeight: 900,
                      letterSpacing: '0.06em',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: `${rColor}24`,
                      color: rColor,
                      border: `1px solid ${rColor}55`,
                    }}
                  >
                    {rarityLabel}
                  </span>
                </div>

                {/* Title + Level Delta */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: `${c.color}22`,
                      border: `1px solid ${c.color}66`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {getCategoryIcon(c.category, c.color)}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '1.02rem',
                        color: '#f8fafc',
                        lineHeight: 1.2,
                      }}
                    >
                      {c.title}
                    </div>
                    <div
                      style={{
                        fontSize: '0.75rem',
                        color: isSynergy ? '#6ee7b7' : isTimed ? '#5eead4' : '#94a3b8',
                        fontWeight: 700,
                        marginTop: '2px',
                      }}
                    >
                      {c.subtitle}
                    </div>
                  </div>
                </div>

                {/* Concise Summary */}
                <div
                  style={{
                    fontSize: '0.79rem',
                    color: '#cbd5e1',
                    lineHeight: 1.35,
                    marginBottom: '10px',
                    minHeight: '32px',
                  }}
                >
                  {c.summary}
                </div>

                {/* Concrete Current -> Next Stat Deltas */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  {c.effects.map((ef) => (
                    <div
                      key={ef.label}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '5px 9px',
                        borderRadius: '7px',
                        background: 'rgba(15, 23, 42, 0.72)',
                        border: '1px solid rgba(148, 163, 184, 0.14)',
                        fontSize: '0.75rem',
                        gap: '8px',
                      }}
                    >
                      <span style={{ color: '#94a3b8', fontWeight: 600 }}>{ef.label}</span>
                      <span
                        style={{
                          color: isSynergy ? '#6ee7b7' : isTimed ? '#5eead4' : '#f8fafc',
                          fontWeight: 800,
                          textAlign: 'right',
                        }}
                      >
                        {ef.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Synergy Tag + Footer Actions */}
              <div style={{ marginTop: '12px' }}>
                {c.synergyHint && (
                  <div
                    style={{
                      fontSize: '0.71rem',
                      color: c.evolutionReady
                        ? '#34d399'
                        : isTimed
                          ? '#2dd4bf'
                          : '#c4b5fd',
                      fontWeight: 800,
                      padding: '4px 8px',
                      borderRadius: '6px',
                      background: c.evolutionReady
                        ? 'rgba(52, 211, 153, 0.14)'
                        : 'rgba(148, 163, 184, 0.08)',
                      border: c.evolutionReady
                        ? '1px solid rgba(52, 211, 153, 0.45)'
                        : '1px solid rgba(148, 163, 184, 0.14)',
                      marginBottom: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <Sparkles size={11} />
                    <span>{c.synergyHint}</span>
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderTop: '1px solid rgba(148, 163, 184, 0.14)',
                    paddingTop: '8px',
                  }}
                >
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b' }}>
                    {banishMode ? `[${idx + 1}] Banish` : `[${idx + 1}] Draft`}
                  </span>

                  {canBanishCard && !banishMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (actionPendingRef.current) return;
                        actionPendingRef.current = true;
                        onBanish(c.uid);
                      }}
                      title="Banish this upgrade from the current run"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 7px',
                        borderRadius: '5px',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        background: 'rgba(239, 68, 68, 0.12)',
                        color: '#fca5a5',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Ban size={11} />
                      Banish
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Tactical Controls Bar: Reroll, Banish Mode, Skip */}
      <div
        style={{
          marginTop: '20px',
          display: 'flex',
          gap: '12px',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <button
          onClick={() => {
            if (actionPendingRef.current || rerollsLeft <= 0) return;
            actionPendingRef.current = true;
            onReroll();
          }}
          disabled={rerollsLeft <= 0}
          className="btn-secondary"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
        >
          <RefreshCw size={15} />
          Reroll ({rerollsLeft}) [R]
        </button>

        <button
          onClick={() => {
            if (banishesLeft <= 0) return;
            setBanishMode((prev) => !prev);
          }}
          disabled={banishesLeft <= 0}
          className="btn-secondary"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            borderColor: banishMode ? '#ef4444' : undefined,
            background: banishMode ? 'rgba(239, 68, 68, 0.25)' : undefined,
            color: banishMode ? '#fecaca' : undefined,
          }}
        >
          <Ban size={15} />
          {banishMode ? 'Cancel Banish [Esc]' : `Banish (${banishesLeft}) [B]`}
        </button>

        <button
          onClick={() => {
            if (actionPendingRef.current) return;
            actionPendingRef.current = true;
            onSkip();
          }}
          className="btn-secondary"
          style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
          title={`Skip upgrade to gain +${sr.healFlat} HP and +${Math.round(sr.xpRefundRatio * 100)}% XP`}
        >
          <SkipForward size={15} />
          Skip (+{sr.healFlat} HP / +{Math.round(sr.xpRefundRatio * 100)}% XP) [S]
        </button>
      </div>
    </div>
  );
};
