import React, { useState } from 'react';
import {
  Award,
  Check,
  Ghost,
  Lock,
  Map as MapIcon,
  Palette,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  User,
  Wind,
  Zap,
} from 'lucide-react';
import { BIOMES, BIOME_LIST } from '../game/data/biomes';
import { HEROES, HERO_LIST, META_UPGRADES, PASSIVES, WEAPONS } from '../game/data/catalog';
import {
  loadSavedNickname,
  saveNicknameLocally,
  syncPlayerNickname,
} from '../game/data/leaderboardApi';
import { calculateSpentUpgradeShards, getMetaUpgradeCost } from '../game/data/metaStorage';
import { BiomeId, HeroId, MetaState } from '../game/types';
import { formatTime } from './HudOverlay';
import { LeaderboardModal } from './LeaderboardModal';

const HERO_OVERALL_HIGHLIGHTS: Record<HeroId, [string, string]> = {
  vanguard: ['Spinning melee blades & high health', 'Dash: Pushes back + short shield'],
  arcanist: ['Auto-aiming homing shots', 'Dash: Zaps nearby enemies'],
  nightstalker: ['Fast spread spikes & high crit', 'Dash: +25% crit chance boost'],
  soulbinder: ['Expanding freeze shockwave ring', 'Dash: Freeze blast + helper orb'],
};

interface TitleSanctuaryProps {
  meta: MetaState;
  isPortrait?: boolean;
  isTouchMode?: boolean;
  onSelectHero: (heroId: HeroId) => void;
  onUnlockHero: (heroId: HeroId) => void;
  onSelectSkin: (heroId: HeroId, skinId: string) => void;
  onSelectBiome: (biomeId: BiomeId) => void;
  onUnlockBiome: (biomeId: BiomeId) => void;
  onBuyMetaUpgrade: (id: keyof MetaState['upgrades']) => void;
  onRefundMetaUpgrades: () => void;
  onStartRun: () => void;
}

function getHeroIcon(heroId: HeroId, color: string) {
  switch (heroId) {
    case 'vanguard':
      return <Shield size={16} color={color} />;
    case 'arcanist':
      return <Sparkles size={16} color={color} />;
    case 'nightstalker':
      return <Wind size={16} color={color} />;
    case 'soulbinder':
      return <Ghost size={16} color={color} />;
  }
}

export const TitleSanctuary: React.FC<TitleSanctuaryProps> = ({
  meta,
  isPortrait = false,
  isTouchMode = false,
  onSelectHero,
  onUnlockHero,
  onSelectSkin,
  onSelectBiome,
  onUnlockBiome,
  onBuyMetaUpgrade,
  onRefundMetaUpgrades,
  onStartRun,
}) => {
  const [tab, setTab] = useState<'heroes' | 'armory'>('heroes');
  const [nickname, setNickname] = useState<string>(() => loadSavedNickname());
  const hadSavedNameRef = React.useRef<boolean>(loadSavedNickname().length > 0);
  const [nickSavedPulse, setNickSavedPulse] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const totalInvestedShards = calculateSpentUpgradeShards(meta.upgrades);

  const commitNickname = () => {
    const clean = saveNicknameLocally(nickname);
    setNickname(clean);
    if (clean.length > 0 || hadSavedNameRef.current) {
      void syncPlayerNickname(clean).then((resolved) => {
        if (resolved) {
          hadSavedNameRef.current = true;
          setNickname(resolved);
        } else {
          hadSavedNameRef.current = false;
        }
      });
    }
    if (clean.length > 0) {
      hadSavedNameRef.current = true;
    }
    setNickSavedPulse(true);
    window.setTimeout(() => setNickSavedPulse(false), 1200);
  };

  return (
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 30,
        background: 'radial-gradient(circle at center, rgba(10, 15, 32, 0.35) 0%, rgba(5, 8, 20, 0.9) 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: isPortrait ? 'flex-start' : 'center',
        paddingTop: isPortrait ? 'max(14px, env(safe-area-inset-top))' : '20px',
        paddingRight: isPortrait ? 'max(10px, env(safe-area-inset-right))' : '20px',
        paddingBottom: isPortrait ? 'max(24px, env(safe-area-inset-bottom))' : '20px',
        paddingLeft: isPortrait ? 'max(10px, env(safe-area-inset-left))' : '20px',
        overflowY: 'auto',
      }}
    >
      {/* Title Header — Vertically Stacked & Centered */}
      <div
        style={{
          width: '100%',
          margin: '0 auto 14px auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        {/* Row 1 (Dead-Center): Logo + SWARMBREAK */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
          }}
        >
          <img
            src="/favicon.svg?v=2"
            alt="Swarmbreak logo"
            style={{
              width: isPortrait ? '30px' : 'clamp(34px, 3.8vw, 46px)',
              height: isPortrait ? '30px' : 'clamp(34px, 3.8vw, 46px)',
              borderRadius: '11px',
              flexShrink: 0,
              filter: 'drop-shadow(0 6px 18px rgba(34, 211, 238, 0.28))',
            }}
          />
          <h1
            className="font-display"
            style={{
              margin: 0,
              lineHeight: 1.05,
              fontSize: isPortrait ? 'clamp(26px, 7.2vw, 34px)' : 'clamp(30px, 4.4vw, 50px)',
              fontWeight: 800,
              letterSpacing: '0.06em',
              background: 'linear-gradient(135deg, #f8fafc 0%, #7dd3fc 55%, #c084fc 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              textShadow: '0 8px 32px rgba(0, 0, 0, 0.5)',
            }}
          >
            SWARMBREAK
          </h1>
        </div>

        {/* Row 2 (Dead-Center): Genre Subtitle + Version Pill */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            marginTop: '8px',
            padding: isPortrait ? '4px 10px' : '4px 14px',
            borderRadius: '999px',
            background: 'rgba(56, 189, 248, 0.14)',
            border: '1px solid rgba(56, 189, 248, 0.35)',
            color: '#7dd3fc',
            fontSize: isPortrait ? '9.5px' : '11px',
            fontWeight: 700,
            letterSpacing: isPortrait ? '0.1em' : '0.16em',
          }}
        >
          3D BULLET HEAVEN ACTION ROGUELITE
          <span
            style={{
              padding: '1px 7px',
              borderRadius: '999px',
              background: 'rgba(15, 23, 42, 0.72)',
              border: '1px solid rgba(125, 211, 252, 0.35)',
              color: '#bae6fd',
              fontSize: '10px',
              letterSpacing: '0.06em',
            }}
          >
            v{__APP_VERSION__}
          </span>
        </div>
      </div>

      {/* Main Sanctuary Card */}
      <div
        className="glass-panel"
        style={{
          width: '100%',
          maxWidth: '1080px',
          borderRadius: isPortrait ? '16px' : '20px',
          padding: isPortrait ? '14px 12px' : '20px 22px',
          display: 'flex',
          flexDirection: 'column',
          gap: isPortrait ? '12px' : '16px',
        }}
      >
        {/* Top Bar: Tabs + Player Name + Leaderboard + Lifetime Stats + Gems */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
            paddingBottom: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setTab('heroes')}
              className={tab === 'heroes' ? 'btn-primary' : 'btn-secondary'}
              style={{
                padding: isPortrait ? '6px 10px' : '7px 14px',
                fontSize: isPortrait ? '12px' : '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
              }}
            >
              <Swords size={15} /> Characters ({meta.unlockedHeroes.length}/4)
            </button>
            <button
              onClick={() => setTab('armory')}
              className={tab === 'armory' ? 'btn-primary' : 'btn-secondary'}
              style={{
                padding: isPortrait ? '6px 10px' : '7px 14px',
                fontSize: isPortrait ? '12px' : '13px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
              }}
            >
              <Shield size={15} /> Permanent Upgrades
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            {/* Player Name Bar (Widened so "Anonymous" and 16-char names fit completely) */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '5px 10px',
                borderRadius: '10px',
                background: 'rgba(15, 23, 42, 0.82)',
                border: `1px solid ${nickSavedPulse ? 'rgba(52, 211, 153, 0.7)' : 'rgba(148, 163, 184, 0.28)'}`,
                transition: 'border-color 0.2s ease',
              }}
            >
              <User size={13} color="#7dd3fc" style={{ flexShrink: 0 }} />
              <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                NAME
              </span>
              <input
                type="text"
                className="nickname-input"
                maxLength={16}
                value={nickname}
                placeholder="Anonymous"
                aria-label="Player Name"
                onChange={(e) => setNickname(e.target.value)}
                onBlur={commitNickname}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                style={{
                  width: isPortrait ? '136px' : '158px',
                  minWidth: isPortrait ? '126px' : '150px',
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: '#f8fafc',
                  fontWeight: 700,
                }}
              />
            </div>

            <button
              onClick={() => setShowLeaderboard(true)}
              className="btn-secondary"
              style={{
                padding: '7px 11px',
                fontSize: '12px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                borderColor: 'rgba(251, 191, 36, 0.45)',
                color: '#fde68a',
                whiteSpace: 'nowrap',
              }}
            >
              <Trophy size={14} color="#fbbf24" />
              Leaderboard
            </button>

            {meta.totalRuns > 0 && (
              <div style={{ display: 'flex', gap: '10px', fontSize: '11.5px', color: '#94a3b8', whiteSpace: 'nowrap' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Trophy size={13} color="#38bdf8" /> Best: {formatTime(meta.bestTimeSeconds)}
                </span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Award size={13} color="#fb7185" /> Bosses: {meta.bossesDefeatedTotal}
                </span>
              </div>
            )}
            <div
              style={{
                padding: '5px 12px',
                borderRadius: '999px',
                background: 'rgba(192, 132, 252, 0.16)',
                border: '1px solid rgba(192, 132, 252, 0.5)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                color: '#e9d5ff',
                fontSize: '12.5px',
                fontWeight: 800,
                whiteSpace: 'nowrap',
              }}
              className="font-mono-num"
            >
              <Sparkles size={14} color="#c084fc" />
              {meta.soulShards} Gems
            </div>
          </div>
        </div>

        {/* Tab Content */}
        {tab === 'heroes' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 800,
                  letterSpacing: '0.1em',
                  color: '#cbd5e1',
                  textTransform: 'uppercase',
                }}
              >
                Choose Your Character
              </span>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '4px 12px',
                  borderRadius: '999px',
                  fontSize: '11.5px',
                  fontWeight: 800,
                  background: `${HEROES[meta.selectedHero].accentColor}1c`,
                  border: `1px solid ${HEROES[meta.selectedHero].accentColor}70`,
                  color: '#f8fafc',
                }}
              >
                <Check size={13} color={HEROES[meta.selectedHero].accentColor} />
                Selected: <span style={{ color: HEROES[meta.selectedHero].accentColor }}>{HEROES[meta.selectedHero].name}</span>
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isPortrait ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(228px, 1fr))',
                gap: isPortrait ? '8px' : '12px',
              }}
            >
            {HERO_LIST.map((hero) => {
              const unlocked = meta.unlockedHeroes.includes(hero.id);
              const selected = meta.selectedHero === hero.id;
              const startWeapon = WEAPONS[hero.startingWeapon];
              const evoPassive = PASSIVES[startWeapon.synergyPassive];
              const canAfford = meta.soulShards >= hero.unlockCost;
              const activeSkinId = meta.selectedSkins?.[hero.id] || 'default';
              const unlockedHeroSkins = meta.unlockedSkins?.[hero.id] || ['default'];
              const activeSkin = hero.skins.find((s) => s.id === activeSkinId) || hero.skins[0];
              const accent = activeSkin.trim || hero.accentColor;
              const highlights = HERO_OVERALL_HIGHLIGHTS[hero.id];

              const statBars = [
                { label: 'HP', pct: Math.min(100, Math.round((hero.bonuses.maxHp / 155) * 100)) },
                { label: 'SPD', pct: Math.min(100, Math.round((hero.bonuses.moveSpeed / 8.5) * 100)) },
                { label: 'CRIT', pct: Math.min(100, Math.round((hero.bonuses.critChance / 0.24) * 100)) },
              ];

              return (
                <div
                  key={hero.id}
                  onClick={() => unlocked && onSelectHero(hero.id)}
                  style={{
                    borderRadius: '14px',
                    padding: '14px',
                    background: !unlocked
                      ? 'rgba(15, 23, 42, 0.45)'
                      : selected
                        ? 'linear-gradient(160deg, rgba(30, 58, 138, 0.48), rgba(15, 23, 42, 0.95))'
                        : 'rgba(15, 23, 42, 0.78)',
                    border: `2px solid ${
                      !unlocked
                        ? 'rgba(100, 116, 139, 0.22)'
                        : selected
                          ? accent
                          : 'rgba(148, 163, 184, 0.22)'
                    }`,
                    boxShadow: selected && unlocked ? `0 0 24px ${accent}45` : undefined,
                    cursor: unlocked ? 'pointer' : 'default',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '10px',
                    transition: 'border-color 0.15s ease, transform 0.15s ease',
                  }}
                >
                  <div
                    style={
                      !unlocked
                        ? {
                            filter: 'grayscale(0.95)',
                            opacity: 0.48,
                          }
                        : undefined
                    }
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '10.5px',
                          fontWeight: 800,
                          color: unlocked ? accent : '#94a3b8',
                          textTransform: 'uppercase',
                          letterSpacing: '0.08em',
                        }}
                      >
                        {getHeroIcon(hero.id, unlocked ? accent : '#94a3b8')}
                        {hero.archetypeTag}
                      </span>
                      {!unlocked ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '9.5px',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(51, 65, 85, 0.65)',
                            color: '#94a3b8',
                          }}
                        >
                          <Lock size={10} /> LOCKED
                        </span>
                      ) : selected ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '9.5px',
                            fontWeight: 900,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: accent,
                            color: '#090d1e',
                          }}
                        >
                          <Check size={10} strokeWidth={3} /> SELECTED
                        </span>
                      ) : (
                        <span
                          style={{
                            fontSize: '9.5px',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: 'rgba(148, 163, 184, 0.12)',
                            color: '#94a3b8',
                          }}
                        >
                          Click to Select
                        </span>
                      )}
                    </div>

                    <h3 style={{ fontSize: '16.5px', fontWeight: 800, marginTop: '4px', color: '#f8fafc' }}>
                      {hero.name}
                    </h3>

                    {/* Starting Weapon + Evolution Hint */}
                    <div
                      style={{
                        padding: '6px 9px',
                        borderRadius: '8px',
                        background: 'rgba(2, 6, 23, 0.68)',
                        border: '1px solid rgba(148, 163, 184, 0.14)',
                        fontSize: '11.5px',
                        marginTop: '7px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '6px',
                      }}
                    >
                      <span style={{ color: startWeapon.color, fontWeight: 800 }}>
                        {startWeapon.name}
                      </span>
                      <span style={{ color: '#94a3b8', fontSize: '10px', whiteSpace: 'nowrap' }}>
                        +{evoPassive.name}
                      </span>
                    </div>

                    {/* Concise Overall Highlights */}
                    <div
                      style={{
                        marginTop: '8px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        fontSize: '11px',
                        color: '#cbd5e1',
                        lineHeight: 1.32,
                      }}
                    >
                      <div>• {highlights[0]}</div>
                      <div style={{ color: '#94a3b8' }}>• {highlights[1]}</div>
                    </div>
                  </div>

                  <div>
                    {/* Stat Comparison Bars */}
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        marginBottom: '10px',
                        ...(unlocked ? {} : { filter: 'grayscale(0.95)', opacity: 0.45 }),
                      }}
                    >
                      {statBars.map((bar) => (
                        <div key={bar.label} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px' }}>
                          <span className="font-mono-num" style={{ width: '32px', color: '#94a3b8', fontWeight: 700 }}>
                            {bar.label}
                          </span>
                          <div style={{ flex: 1, height: '5px', borderRadius: '999px', background: 'rgba(2,6,23,0.85)', overflow: 'hidden' }}>
                            <div style={{ width: `${bar.pct}%`, height: '100%', background: accent }} />
                          </div>
                        </div>
                      ))}
                    </div>

                    {!unlocked ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onUnlockHero(hero.id);
                          }}
                          disabled={!canAfford}
                          className="btn-secondary"
                          style={{
                            width: '100%',
                            padding: '7px',
                            fontSize: '12px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            borderColor: canAfford ? '#c084fc' : undefined,
                            color: canAfford ? '#e9d5ff' : undefined,
                          }}
                        >
                          <Lock size={13} /> Unlock ({hero.unlockCost} Gems)
                        </button>
                        <div style={{ fontSize: '10px', color: '#94a3b8', textAlign: 'center' }}>
                          or {hero.milestoneUnlockText}
                        </div>
                      </div>
                    ) : (
                      /* Cosmetic Skin Switcher */
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', borderTop: '1px solid rgba(148,163,184,0.14)', paddingTop: '8px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '10.5px', color: '#94a3b8' }}>
                          <Palette size={12} /> {activeSkin.name}
                        </span>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          {hero.skins.map((skin) => {
                            const skinUnlocked = unlockedHeroSkins.includes(skin.id);
                            const isSkinSelected = activeSkinId === skin.id;
                            return (
                              <button
                                key={skin.id}
                                type="button"
                                disabled={!skinUnlocked}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (skinUnlocked) onSelectSkin(hero.id, skin.id);
                                }}
                                title={skinUnlocked ? `${skin.name}` : `Locked: ${skin.unlockNote}`}
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '999px',
                                  background: skin.trim,
                                  border: isSkinSelected ? '2px solid #ffffff' : '1px solid rgba(15,23,42,0.9)',
                                  opacity: skinUnlocked ? 1 : 0.35,
                                  cursor: skinUnlocked ? 'pointer' : 'not-allowed',
                                  boxShadow: isSkinSelected ? `0 0 8px ${skin.trim}` : undefined,
                                }}
                              />
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        ) : (
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '12px',
                flexWrap: 'wrap',
                gap: '8px',
              }}
            >
              <div style={{ fontSize: '12.5px', color: '#cbd5e1' }}>
                Permanent stat boosts for every character.{' '}
                <span style={{ color: '#94a3b8' }}>Spent: {totalInvestedShards} Gems</span>
              </div>
              <button
                type="button"
                disabled={totalInvestedShards <= 0}
                onClick={onRefundMetaUpgrades}
                className="btn-secondary"
                style={{
                  padding: '6px 12px',
                  fontSize: '12px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  borderColor: totalInvestedShards > 0 ? 'rgba(251, 191, 36, 0.55)' : undefined,
                  color: totalInvestedShards > 0 ? '#fde047' : undefined,
                }}
              >
                <RotateCcw size={13} />
                Refund All (+{totalInvestedShards} Gems)
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '12px',
                maxHeight: '320px',
                overflowY: 'auto',
                paddingRight: '4px',
              }}
            >
              {META_UPGRADES.map((u) => {
                const rank = meta.upgrades[u.id];
                const maxed = rank >= u.maxRank;
                const cost = getMetaUpgradeCost(u.id, rank);
                const canBuy = !maxed && meta.soulShards >= cost;

                return (
                  <div
                    key={u.id}
                    style={{
                      borderRadius: '12px',
                      padding: '13px',
                      background: 'rgba(15, 23, 42, 0.78)',
                      border: '1px solid rgba(148, 163, 184, 0.22)',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: 700, fontSize: '14.5px' }}>{u.name}</span>
                        <span className="font-mono-num" style={{ fontSize: '12px', color: '#38bdf8', fontWeight: 700 }}>
                          Rank {rank}/{u.maxRank}
                        </span>
                      </div>
                      <p style={{ fontSize: '12px', color: '#94a3b8', marginTop: '4px' }}>{u.description}</p>
                      <div style={{ fontSize: '11.5px', color: '#34d399', marginTop: '5px', fontWeight: 600 }}>
                        {u.perRankLabel}
                      </div>
                    </div>

                    <button
                      onClick={() => onBuyMetaUpgrade(u.id)}
                      disabled={!canBuy}
                      className="btn-secondary"
                      style={{
                        width: '100%',
                        padding: '7px',
                        fontSize: '12.5px',
                        borderColor: canBuy ? 'rgba(192, 132, 252, 0.65)' : undefined,
                        color: maxed ? '#34d399' : canBuy ? '#e9d5ff' : undefined,
                      }}
                    >
                      {maxed ? 'MAXED' : `Upgrade (${cost} Gems)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Compact Arena Biome Selector Strip */}
        {tab === 'heroes' && (
          <div
            style={{
              borderTop: '1px solid rgba(148, 163, 184, 0.16)',
              paddingTop: '12px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: '8px',
                fontSize: '11px',
                fontWeight: 800,
                letterSpacing: '0.08em',
                color: '#94a3b8',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <MapIcon size={13} color="#38bdf8" /> CHOOSE MAP
              </span>
              <span style={{ color: BIOMES[meta.selectedBiome || 'sunken_ruins'].accentColor }}>
                ACTIVE: {BIOMES[meta.selectedBiome || 'sunken_ruins'].name.toUpperCase()}
              </span>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: isPortrait ? '1fr' : 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: isPortrait ? '8px' : '10px',
              }}
            >
              {BIOME_LIST.map((biome) => {
                const unlockedBiomes = meta.unlockedBiomes || ['sunken_ruins'];
                const unlocked = unlockedBiomes.includes(biome.id);
                const selected = (meta.selectedBiome || 'sunken_ruins') === biome.id;
                const canAfford = meta.soulShards >= biome.unlockCost;

                return (
                  <div
                    key={biome.id}
                    onClick={() => unlocked && onSelectBiome(biome.id)}
                    style={{
                      borderRadius: '11px',
                      padding: '10px 12px',
                      background: selected
                        ? `${biome.accentColor}1c`
                        : 'rgba(15, 23, 42, 0.72)',
                      border: `1.5px solid ${selected ? biome.accentColor : 'rgba(148, 163, 184, 0.2)'}`,
                      cursor: unlocked ? 'pointer' : 'default',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '10px',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontWeight: 800, fontSize: '13.5px', color: '#f8fafc' }}>
                          {biome.name}
                        </span>
                        <span
                          style={{
                            fontSize: '9.5px',
                            fontWeight: 800,
                            padding: '1px 6px',
                            borderRadius: '999px',
                            background: `${biome.accentColor}22`,
                            color: biome.accentColor,
                          }}
                        >
                          {biome.rewardBadge}
                        </span>
                      </div>
                      <div style={{ fontSize: '10.5px', color: '#94a3b8', marginTop: '2px' }}>
                        {biome.hazardName}: {biome.hazardSummary}
                      </div>
                    </div>

                    {!unlocked ? (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUnlockBiome(biome.id);
                        }}
                        title={biome.milestoneUnlockText}
                        className="btn-secondary"
                        style={{
                          padding: '5px 9px',
                          fontSize: '10.5px',
                          flexShrink: 0,
                          borderColor: canAfford ? '#c084fc' : undefined,
                          color: canAfford ? '#e9d5ff' : undefined,
                        }}
                      >
                        <Lock size={11} style={{ marginRight: '4px', verticalAlign: 'middle' }} />
                        {biome.unlockCost} Gems
                      </button>
                    ) : (
                      <span
                        style={{
                          fontSize: '10px',
                          fontWeight: 800,
                          color: selected ? biome.accentColor : '#64748b',
                          flexShrink: 0,
                        }}
                      >
                        {selected ? 'SELECTED' : 'READY'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Footer CTA */}
        <div
          style={{
            display: 'flex',
            flexDirection: isPortrait ? 'column-reverse' : 'row',
            flexWrap: 'wrap',
            alignItems: isPortrait ? 'stretch' : 'center',
            justifyContent: 'space-between',
            gap: isPortrait ? '10px' : '14px',
            paddingTop: '6px',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: isPortrait ? 'center' : 'flex-start', gap: isPortrait ? '10px' : '14px', fontSize: isPortrait ? '11px' : '12px', color: '#94a3b8' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Zap size={14} color="#38bdf8" /> Auto-Aim Weapons
            </span>
            <span>{isTouchMode ? 'Thumbstick: Move · Tap Dash · Boss Every 6 Levels' : 'Mouse: Steer · Click / SPACE: Dash · Boss Every 6 Levels'}</span>
          </div>

          <button
            onClick={() => {
              const clean = saveNicknameLocally(nickname);
              setNickname(clean);
              if (clean.length > 0 || hadSavedNameRef.current) {
                void syncPlayerNickname(clean);
              }
              onStartRun();
            }}
            className="btn-primary"
            style={{
              width: isPortrait ? '100%' : undefined,
              fontSize: '15.5px',
              padding: isPortrait ? '13px 20px' : '12px 32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '9px',
            }}
          >
            <Play size={18} fill="#ffffff" /> START GAME
          </button>
        </div>
      </div>
      {showLeaderboard && (
        <LeaderboardModal
          onClose={() => {
            setShowLeaderboard(false);
            const refreshed = loadSavedNickname();
            if (refreshed) {
              hadSavedNameRef.current = true;
              setNickname(refreshed);
            }
          }}
        />
      )}
    </div>
  );
};
