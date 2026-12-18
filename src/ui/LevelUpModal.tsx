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
  X,
  Zap,
} from 'lucide-react';
import { RARITY_COLORS, UPGRADE_DRAFT_CONFIG } from '../game/data/catalog';
import {
  ActivePassiveState,
  ActivePerkState,
  ActiveWeaponState,
  RelicId,
  UpgradeCategory,
  UpgradeChoice,
} from '../game/types';
import { LoadoutIconDock } from './LoadoutIconDock';

interface LevelUpModalProps {
  title: string;
  heroName: string;
  showFirstLevelHint?: boolean;
  isPortrait?: boolean;
  isTouchMode?: boolean;
  choices: UpgradeChoice[];
  rerollsLeft: number;
  banishesLeft: number;
  weapons: ActiveWeaponState[];
  passives: ActivePassiveState[];
  perks: ActivePerkState[];
  relics: RelicId[];
  onSelect: (uid: string) => void;
  onReroll: () => void;
  onBanish: (uid: string) => void;
  onSkip: () => void;
}

function getCategoryMeta(category: UpgradeCategory, color: string, iconSize = 24) {
  switch (category) {
    case 'Evolution':
      return { icon: <Crown size={iconSize} style={{ color }} />, label: 'EVOLUTION' };
    case 'Weapon':
      return { icon: <Sword size={iconSize} style={{ color }} />, label: 'CORE' };
    case 'Passive':
      return { icon: <Shield size={iconSize} style={{ color }} />, label: 'STAT BOOST' };
    case 'Perk':
      return { icon: <Flame size={iconSize} style={{ color }} />, label: 'PERK' };
    case 'Class':
      return { icon: <Zap size={iconSize} style={{ color }} />, label: 'CLASS UPGRADE' };
    case 'Timed':
      return { icon: <Clock size={iconSize} style={{ color }} />, label: 'TIMED BOOST' };
    default:
      return { icon: <Zap size={iconSize} style={{ color }} />, label: 'BONUS' };
  }
}

function getPortraitCornerBadge(c: UpgradeChoice): string {
  if (c.kind === 'synergy') return 'EVO';
  if (c.kind === 'timed_buff') return `${c.timedDuration ?? 8}s`;
  if (c.kind === 'weapon_unlock' || c.currentLevel === 0) return 'NEW';
  if (c.nextLevel) return `Lv${c.nextLevel}`;
  return '+';
}

function formatPortraitSummaryLine(c: UpgradeChoice): string {
  const arrow = (s: string) => s.replace(/\s*->\s*/g, '→');
  if (c.kind === 'timed_buff') {
    const dur = c.timedDuration ?? 8;
    const rawMain = c.effects[0]?.value ?? c.summary;
    const cleanedMain = rawMain.replace(/^\d+s\s*\(?/, '').replace(/\)$/, '').trim();
    const perm = c.effects[1]?.value ? ` • ${c.effects[1].value}` : '';
    return `Lasts ${dur}s: ${cleanedMain}${perm}`;
  }
  if (c.kind === 'weapon_upgrade') {
    const parts = c.effects.map((ef) => {
      const k =
        ef.label === 'Damage'
          ? 'DMG'
          : ef.label === 'Cooldown'
            ? 'CD'
            : ef.label === 'Bonus'
              ? ''
              : ef.label;
      const v = arrow(ef.value);
      return k ? `${k} ${v}` : v;
    });
    if (c.evolutionReady) parts.push('✦ EVO');
    return parts.join(' • ');
  }
  if (c.kind === 'synergy') {
    return `${c.summary} • ✦ Max Evo`;
  }
  const parts = c.effects.map((ef) => {
    const v = arrow(ef.value);
    if (v.startsWith('+') || v.startsWith('-')) {
      return `${v} ${ef.label}`;
    }
    return `${ef.label} ${v}`;
  });
  if (c.evolutionPair && c.synergyHint?.includes('Combines with')) {
    parts.push(`✦ ${c.evolutionPair}`);
  }
  return parts.join(' • ');
}

export const LevelUpModal: React.FC<LevelUpModalProps> = ({
  title,
  heroName,
  showFirstLevelHint = false,
  isPortrait = false,
  isTouchMode = false,
  choices,
  rerollsLeft,
  banishesLeft,
  weapons,
  passives,
  perks,
  relics,
  onSelect,
  onReroll,
  onBanish,
  onSkip,
}) => {
  const [banishMode, setBanishMode] = useState(false);
  const actionPendingRef = useRef(false);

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
  const cleanTitle = title.replace(/\s*—\s*CHOOSE UPGRADE/i, '').trim();

  if (isPortrait) {
    return (
      <div
        className="modal-backdrop"
        style={{
          height: '100dvh',
          overflow: 'hidden',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingTop: 'max(12px, env(safe-area-inset-top))',
          paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
          paddingLeft: 'max(10px, env(safe-area-inset-left))',
          paddingRight: 'max(10px, env(safe-area-inset-right))',
        }}
      >
        {/* Clean 1-Line Portrait Header */}
        <div
          style={{
            textAlign: 'center',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
            flexShrink: 0,
            width: '100%',
            maxWidth: '460px',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 14px',
              borderRadius: '999px',
              background: banishMode ? 'rgba(239, 68, 68, 0.22)' : 'rgba(251, 191, 36, 0.16)',
              border: banishMode ? '1px solid rgba(239, 68, 68, 0.6)' : '1px solid rgba(251, 191, 36, 0.5)',
              color: banishMode ? '#fca5a5' : '#fde047',
              fontSize: '0.78rem',
              fontWeight: 900,
              letterSpacing: '0.08em',
              whiteSpace: 'nowrap',
            }}
          >
            {banishMode ? <Ban size={13} /> : <Sparkles size={13} />}
            {banishMode ? 'REMOVE MODE — TAP A CARD' : `${cleanTitle} — PICK 1 UPGRADE`}
          </div>

          <div
            style={{
              color: showFirstLevelHint && !banishMode ? '#bae6fd' : '#94a3b8',
              fontSize: '0.72rem',
              fontWeight: showFirstLevelHint ? 700 : 500,
            }}
          >
            {showFirstLevelHint && !banishMode
              ? `Pick 1 upgrade to power up your ${heroName}`
              : `Tap a card to upgrade your ${heroName}`}
          </div>
        </div>

        {/* 3 Compact Horizontal Row Cards (Zero Scroll) */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            width: '100%',
            maxWidth: '460px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            gap: '8px',
            margin: '6px 0',
          }}
        >
          {choices.map((c, idx) => {
            const rColor = RARITY_COLORS[c.rarity];
            const isSynergy = c.kind === 'synergy';
            const isTimed = c.kind === 'timed_buff';
            const canBanishCard = banishesLeft > 0 && !c.banishKey.startsWith('fallback:');
            const rarityLabel = isSynergy ? 'EVOLUTION' : isTimed ? 'TIMED' : c.rarity.toUpperCase();
            const catMeta = getCategoryMeta(c.category, c.color, 21);
            const cornerBadge = getPortraitCornerBadge(c);
            const summaryLine = formatPortraitSummaryLine(c);

            return (
              <div
                key={c.uid}
                onClick={() => handleCardClick(c)}
                role="button"
                tabIndex={0}
                className={`upgrade-card rarity-${c.rarity} modal-card-pop`}
                style={{
                  borderRadius: '13px',
                  padding: '10px 11px',
                  minHeight: 'auto',
                  display: 'flex',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: '11px',
                  borderLeft: `4px solid ${rColor}`,
                  cursor: banishMode && !canBanishCard ? 'not-allowed' : 'pointer',
                  outline: banishMode && canBanishCard ? '2px solid rgba(239, 68, 68, 0.78)' : 'none',
                  boxShadow: c.evolutionReady ? '0 0 22px rgba(52, 211, 153, 0.28)' : undefined,
                  animationDelay: `${idx * 35}ms`,
                }}
              >
                {/* Left Side: 44x44 Icon Emblem + Tiny Corner Level Badge */}
                <div
                  style={{
                    position: 'relative',
                    width: '44px',
                    height: '44px',
                    borderRadius: '11px',
                    background: `radial-gradient(circle, ${c.color}33 0%, ${c.color}12 100%)`,
                    border: `1.5px solid ${rColor}99`,
                    boxShadow: `0 0 14px ${c.color}28`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {catMeta.icon}
                  <span
                    className="font-mono-num"
                    style={{
                      position: 'absolute',
                      bottom: '-4px',
                      right: '-5px',
                      padding: '1px 4px',
                      borderRadius: '5px',
                      background: 'rgba(10, 15, 30, 0.96)',
                      border: `1px solid ${rColor}88`,
                      color: isSynergy ? '#6ee7b7' : isTimed ? '#5eead4' : '#f8fafc',
                      fontSize: '9px',
                      fontWeight: 900,
                      lineHeight: 1.15,
                    }}
                  >
                    {cornerBadge}
                  </span>
                </div>

                {/* Right Side: Compact 2-Row Block */}
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {/* Row 1: Title + Rarity/Type Pill + Small Remove (X) Button */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, flex: 1 }}>
                      <span
                        style={{
                          fontWeight: 800,
                          fontSize: '0.94rem',
                          color: '#f8fafc',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        {c.title}
                      </span>
                      <span
                        style={{
                          fontSize: '0.6rem',
                          fontWeight: 900,
                          letterSpacing: '0.05em',
                          padding: '2px 6px',
                          borderRadius: '5px',
                          background: `${rColor}22`,
                          color: rColor,
                          border: `1px solid ${rColor}66`,
                          flexShrink: 0,
                        }}
                      >
                        {rarityLabel}
                      </span>
                    </div>

                    {canBanishCard && !banishMode && (
                      <button
                        type="button"
                        aria-label={`Remove ${c.title}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (actionPendingRef.current) return;
                          actionPendingRef.current = true;
                          onBanish(c.uid);
                        }}
                        title="Hide this card for the rest of this run"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          padding: '3px 7px',
                          borderRadius: '6px',
                          border: '1px solid rgba(239, 68, 68, 0.45)',
                          background: 'rgba(239, 68, 68, 0.16)',
                          color: '#fca5a5',
                          fontSize: '0.65rem',
                          fontWeight: 800,
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        <X size={11} />
                        Remove
                      </button>
                    )}
                  </div>

                  {/* Row 2: Crisp 1-Line Stat / Effect Summary */}
                  <div
                    className="font-mono-num"
                    style={{
                      fontSize: '0.73rem',
                      fontWeight: 600,
                      color: isSynergy ? '#6ee7b7' : isTimed ? '#5eead4' : '#cbd5e1',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      lineHeight: 1.25,
                    }}
                  >
                    {summaryLine}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Slim Single-Row Bottom Action Bar */}
        <div
          style={{
            width: '100%',
            maxWidth: '460px',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            gap: '5px',
          }}
        >
          {banishesLeft > 0 && (
            <div
              style={{
                textAlign: 'center',
                fontSize: '0.68rem',
                fontWeight: 700,
                color: '#94a3b8',
              }}
            >
              Removals left: {banishesLeft} (tap ✕ on a card)
            </div>
          )}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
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
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 10px',
                fontSize: '0.78rem',
                whiteSpace: 'nowrap',
              }}
            >
              <RefreshCw size={14} />
              New Cards ({rerollsLeft})
            </button>

            <button
              onClick={() => {
                if (actionPendingRef.current) return;
                actionPendingRef.current = true;
                onSkip();
              }}
              className="btn-secondary"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                padding: '10px 10px',
                fontSize: '0.76rem',
                color: '#86efac',
                whiteSpace: 'nowrap',
              }}
            >
              <SkipForward size={14} />
              Skip (+{sr.healFlat} HP / +{Math.round(sr.xpRefundRatio * 100)}% XP)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="modal-backdrop">
      {/* Crisp Centered Draft Header */}
      <div
        style={{
          textAlign: 'center',
          marginBottom: '16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '7px',
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 18px',
            borderRadius: '999px',
            background: banishMode ? 'rgba(239, 68, 68, 0.22)' : 'rgba(251, 191, 36, 0.16)',
            border: banishMode ? '1px solid rgba(239, 68, 68, 0.6)' : '1px solid rgba(251, 191, 36, 0.5)',
            color: banishMode ? '#fca5a5' : '#fde047',
            fontSize: '0.84rem',
            fontWeight: 900,
            letterSpacing: '0.1em',
          }}
        >
          {banishMode ? <Ban size={15} /> : <Sparkles size={15} />}
          {banishMode
            ? isTouchMode
              ? 'REMOVE MODE — TAP A CARD TO HIDE IT'
              : 'REMOVE MODE — CLICK A CARD OR PRESS 1-3 TO HIDE IT THIS RUN'
            : `${cleanTitle} — PICK 1 UPGRADE`}
        </div>

        {showFirstLevelHint && !banishMode ? (
          <div
            style={{
              color: '#bae6fd',
              fontSize: '0.88rem',
              fontWeight: 700,
              padding: '4px 14px',
              borderRadius: '999px',
              background: 'rgba(56, 189, 248, 0.14)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
            }}
          >
            Pick 1 upgrade to power up your {heroName}
          </div>
        ) : !isTouchMode ? (
          <div style={{ color: '#94a3b8', fontSize: '0.82rem' }}>
            Click a card or press <strong style={{ color: '#e2e8f0' }}>[1] [2] [3]</strong>
          </div>
        ) : (
          <div style={{ color: '#94a3b8', fontSize: '0.8rem' }}>
            Tap a card to upgrade your {heroName}
          </div>
        )}
      </div>

      {/* Centered 3-Card Arcade Stage */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isPortrait
            ? '1fr'
            : `repeat(${Math.max(1, Math.min(3, choices.length))}, minmax(235px, 310px))`,
          gap: isPortrait ? '10px' : '16px',
          maxWidth: isPortrait ? '460px' : '970px',
          width: isPortrait ? '100%' : '94vw',
          justifyContent: 'center',
        }}
      >
        {choices.map((c, idx) => {
          const rColor = RARITY_COLORS[c.rarity];
          const isSynergy = c.kind === 'synergy';
          const isTimed = c.kind === 'timed_buff';
          const canBanishCard = banishesLeft > 0 && !c.banishKey.startsWith('fallback:');
          const rarityLabel = isSynergy ? 'EVOLUTION' : c.rarity.toUpperCase();
          const catMeta = getCategoryMeta(c.category, c.color);

          return (
            <div
              key={c.uid}
              onClick={() => handleCardClick(c)}
              role="button"
              tabIndex={0}
              className={`upgrade-card rarity-${c.rarity} modal-card-pop`}
              style={{
                borderRadius: isPortrait ? '14px' : '16px',
                padding: isPortrait ? '0 14px 12px' : '0 16px 14px',
                minHeight: isPortrait ? 'auto' : '305px',
                cursor: banishMode && !canBanishCard ? 'not-allowed' : 'pointer',
                outline: banishMode && canBanishCard ? '2px solid rgba(239, 68, 68, 0.78)' : 'none',
                boxShadow: c.evolutionReady
                  ? '0 0 28px rgba(52, 211, 153, 0.32)'
                  : undefined,
                animationDelay: `${idx * 40}ms`,
              }}
            >
              <div>
                {/* Colored Top Rarity Accent Bar */}
                <div
                  style={{
                    height: '4px',
                    margin: '0 -16px 12px',
                    background: `linear-gradient(90deg, ${rColor}44, ${rColor}, ${rColor}44)`,
                  }}
                />

                {/* Top Meta Row: Category Tag + Rarity Pill + Key Badge */}
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                    marginBottom: '12px',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 900,
                      letterSpacing: '0.07em',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      background: 'rgba(15, 23, 42, 0.85)',
                      border: `1px solid ${c.color}55`,
                      color: c.color,
                    }}
                  >
                    {catMeta.label}
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <span
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 900,
                        letterSpacing: '0.06em',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: `${rColor}22`,
                        color: rColor,
                        border: `1px solid ${rColor}66`,
                      }}
                    >
                      {rarityLabel}
                    </span>
                    {!isTouchMode && (
                      <span
                        className="font-mono-num"
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 900,
                          padding: '3px 6px',
                          borderRadius: '6px',
                          background: 'rgba(15, 23, 42, 0.9)',
                          border: '1px solid rgba(148, 163, 184, 0.35)',
                          color: '#f8fafc',
                        }}
                      >
                        [{idx + 1}]
                      </span>
                    )}
                  </div>
                </div>

                {/* Prominent Centered Icon Emblem + Title */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', marginBottom: '10px' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '14px',
                      background: `radial-gradient(circle, ${c.color}33 0%, ${c.color}12 100%)`,
                      border: `1.5px solid ${c.color}88`,
                      boxShadow: `0 0 18px ${c.color}30`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '8px',
                    }}
                  >
                    {catMeta.icon}
                  </div>
                  <div
                    style={{
                      fontWeight: 800,
                      fontSize: '1.06rem',
                      color: '#f8fafc',
                      lineHeight: 1.2,
                    }}
                  >
                    {c.title}
                  </div>
                  <div
                    className="font-mono-num"
                    style={{
                      fontSize: '0.74rem',
                      color: isSynergy ? '#6ee7b7' : isTimed ? '#5eead4' : '#94a3b8',
                      fontWeight: 700,
                      marginTop: '3px',
                    }}
                  >
                    {c.subtitle}
                  </div>
                </div>

                {/* 1-Line Plain-English Summary */}
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: '#cbd5e1',
                    lineHeight: 1.35,
                    textAlign: 'center',
                    marginBottom: '10px',
                    minHeight: '28px',
                  }}
                >
                  {c.summary}
                </div>

                {/* Concrete Numeric Before -> After Stat Rows */}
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
                        background: 'rgba(15, 23, 42, 0.78)',
                        border: '1px solid rgba(148, 163, 184, 0.16)',
                        fontSize: '0.75rem',
                        gap: '8px',
                      }}
                    >
                      <span style={{ color: '#94a3b8', fontWeight: 600 }}>{ef.label}</span>
                      <span
                        className="font-mono-num"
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

              {/* Synergy Hint + Card Bottom Controls */}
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
                      justifyContent: 'center',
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
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#94a3b8' }}>
                    {isTouchMode
                      ? banishMode
                        ? 'Tap to Remove'
                        : 'Tap to Pick'
                      : banishMode
                        ? `[${idx + 1}] Remove`
                        : `Click / [${idx + 1}] Pick`}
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
                      title="Hide this card for the rest of this run"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(239, 68, 68, 0.4)',
                        background: 'rgba(239, 68, 68, 0.14)',
                        color: '#fca5a5',
                        fontSize: '0.69rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      <Ban size={11} />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Centered Tactical Draft Actions */}
      <div
        style={{
          marginTop: isPortrait ? '12px' : '18px',
          display: 'flex',
          gap: isPortrait ? '8px' : '12px',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'center',
          position: isPortrait ? 'sticky' : undefined,
          bottom: isPortrait ? '0' : undefined,
          zIndex: isPortrait ? 4 : undefined,
          padding: isPortrait ? '8px 10px' : undefined,
          borderRadius: isPortrait ? '14px' : undefined,
          background: isPortrait ? 'rgba(6, 10, 24, 0.92)' : undefined,
          border: isPortrait ? '1px solid rgba(148, 163, 184, 0.18)' : undefined,
          width: isPortrait ? 'min(460px, 100%)' : undefined,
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
          title="Swap all 3 choices for new cards"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '2px',
            padding: isPortrait ? '8px 11px' : '8px 16px',
            fontSize: isPortrait ? '12px' : undefined,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <RefreshCw size={15} />
            {isTouchMode ? `New Cards (${rerollsLeft})` : `New Cards (${rerollsLeft} left) [R]`}
          </span>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 600 }}>
            Swap all 3 choices
          </span>
        </button>

        <button
          onClick={() => {
            if (banishesLeft <= 0) return;
            setBanishMode((prev) => !prev);
          }}
          disabled={banishesLeft <= 0}
          className="btn-secondary"
          title="Hide this card for the rest of this run"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '2px',
            padding: isPortrait ? '8px 11px' : '8px 16px',
            fontSize: isPortrait ? '12px' : undefined,
            borderColor: banishMode ? '#ef4444' : undefined,
            background: banishMode ? 'rgba(239, 68, 68, 0.25)' : undefined,
            color: banishMode ? '#fecaca' : undefined,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <Ban size={15} />
            {banishMode
              ? isTouchMode
                ? 'Cancel Remove'
                : 'Cancel Remove [Esc]'
              : isTouchMode
                ? `Remove (${banishesLeft})`
                : `Remove (${banishesLeft} left) [B]`}
          </span>
          <span style={{ fontSize: '10px', color: banishMode ? '#fecaca' : '#94a3b8', fontWeight: 600 }}>
            {banishMode ? 'Tap/Click a card to hide' : 'Hide a card this run'}
          </span>
        </button>

        <button
          onClick={() => {
            if (actionPendingRef.current) return;
            actionPendingRef.current = true;
            onSkip();
          }}
          className="btn-secondary"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '2px',
            padding: isPortrait ? '8px 11px' : '8px 16px',
            fontSize: isPortrait ? '12px' : undefined,
          }}
          title="Skip this pick and take a small bonus"
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
            <SkipForward size={15} />
            {isTouchMode
              ? `Skip (+${sr.healFlat} HP / +${Math.round(sr.xpRefundRatio * 100)}% XP)`
              : `Skip (+${sr.healFlat} HP / +${Math.round(sr.xpRefundRatio * 100)}% XP) [S]`}
          </span>
          <span style={{ fontSize: '10px', color: '#86efac', fontWeight: 600 }}>
            Take small bonus instead
          </span>
        </button>
      </div>

      {/* Subtle Current Build Icon Strip */}
      <div
        className="glass-panel"
        style={{
          marginTop: '14px',
          padding: '8px 14px',
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          justifyContent: 'center',
        }}
      >
        <span style={{ fontSize: '10.5px', fontWeight: 800, color: '#94a3b8', letterSpacing: '0.07em' }}>
          YOUR BUILD
        </span>
        <LoadoutIconDock
          weapons={weapons}
          perks={perks}
          passives={passives}
          relics={relics}
          compact
        />
      </div>
    </div>
  );
};
