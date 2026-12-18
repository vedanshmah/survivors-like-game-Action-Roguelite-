import React from 'react';
import {
  Clock,
  Coins,
  Flame,
  Gift,
  Heart,
  Navigation,
  Pause,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Store,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { HEROES, PLAYER_SURVIVAL_CONFIG, XP_PROGRESSION_CONFIG } from '../game/data/catalog';
import { HudSnapshot } from '../game/types';
import { LoadoutIconDock } from './LoadoutIconDock';
import { TacticalMinimap } from './TacticalMinimap';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  showDebugStats: boolean;
  isPortrait: boolean;
  isTouchMode: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRenderMinimap: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatCompactHp(hp: number): string {
  const safe = Math.max(0, hp);
  if (safe >= 1000) return `${(safe / 1000).toFixed(1)}k`;
  return `${Math.ceil(safe)}`;
}

export function computeLowHpTier(hp: number, maxHp: number): 0 | 1 | 2 | 3 | 4 | 5 {
  if (hp <= 0 || maxHp <= 0) return 0;
  const pct = (hp / maxHp) * 100;
  if (pct >= 50) return 0;
  if (pct >= 25) return 1;
  if (pct >= 10) return 2;
  if (pct >= 5) return 3;
  if (pct >= 2) return 4;
  return 5;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  showDebugStats,
  isPortrait,
  isTouchMode,
  onToggleMute,
  onPause,
  onRenderMinimap,
}) => {
  const xpPct = Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100);
  const xpRatio = hud.xp / Math.max(1, hud.xpToNext);
  const xpHot =
    hud.vacuumActiveTimer > 0 || xpRatio >= XP_PROGRESSION_CONFIG.hudFeedback.nearLevelGlowRatio;
  const hpPct = Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100);
  const lowHpDanger = hud.hp > 0 && hud.hp / Math.max(1, hud.maxHp) < PLAYER_SURVIVAL_CONFIG.lowHpDangerRatio;
  const lowHpTier =
    hud.phase === 'gameover' || hud.phase === 'title' ? 0 : computeLowHpTier(hud.hp, hud.maxHp);
  const dashReady = hud.dashCooldownRatio <= 0.01;

  const renderBuffBadges = () =>
    (hud.activeBuffs.length > 0 || hud.hitShieldCharges > 0 || hud.frozenSlowTimer > 0) && (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
        {hud.frozenSlowTimer > 0 && (
          <div
            className="glass-panel"
            style={{
              padding: isPortrait ? '4px 8px' : '5px 10px',
              borderRadius: '9px',
              borderColor: '#c084fc',
              background: 'rgba(28, 12, 46, 0.9)',
              boxShadow: '0 0 14px rgba(192, 132, 252, 0.45)',
              minWidth: isPortrait ? '106px' : '132px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', fontWeight: 900, marginBottom: '2px', gap: '6px' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#e9d5ff' }}>
                <Snowflake size={11} color="#c084fc" />
                FROZEN
              </span>
              <span className="font-mono-num" style={{ color: '#f3e8ff' }}>
                {hud.frozenSlowTimer.toFixed(1)}s
              </span>
            </div>
            <div style={{ height: '3.5px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.max(0, Math.min(100, (hud.frozenSlowTimer / Math.max(0.1, hud.frozenSlowMaxDuration)) * 100))}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #a855f7, #e879f9)',
                }}
              />
            </div>
          </div>
        )}
        {hud.hitShieldCharges > 0 && (
          <div
            className="glass-panel"
            title="Blocks regular hits (Bosses pierce)"
            style={{
              padding: isPortrait ? '4px 8px' : '5px 10px',
              borderRadius: '9px',
              borderColor: '#22d3ee',
              boxShadow: '0 0 12px rgba(34, 211, 238, 0.35)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: isPortrait ? '10px' : '11px',
              fontWeight: 800,
              color: '#67e8f9',
            }}
          >
            <Shield size={11} color="#22d3ee" />
            <span>SHIELD ×{hud.hitShieldCharges}</span>
            {!isPortrait && (
              <span style={{ fontSize: '9px', fontWeight: 600, color: '#94a3b8' }}>
                (Bosses pierce)
              </span>
            )}
          </div>
        )}
        {hud.activeBuffs.map((b) => {
          const pct = Math.max(0, Math.min(100, (b.remaining / Math.max(0.1, b.duration)) * 100));
          return (
            <div
              key={b.id}
              className="glass-panel"
              title={b.id === 'aegis' ? 'Blocks 65% regular damage (Bosses pierce)' : undefined}
              style={{
                padding: isPortrait ? '4px 7px' : '5px 9px',
                borderRadius: '9px',
                borderColor: b.color,
                minWidth: isPortrait ? '100px' : '128px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10px', fontWeight: 800, marginBottom: '2px', gap: '5px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: b.color }}>
                  {b.id === 'aegis' ? (
                    <Shield size={11} />
                  ) : b.id === 'gold_rush' ? (
                    <Coins size={11} />
                  ) : b.id === 'overdrive' || b.id === 'double_attack' ? (
                    <Zap size={11} />
                  ) : (
                    <Clock size={11} />
                  )}
                  {b.name}
                </span>
                <span className="font-mono-num" style={{ color: '#f8fafc' }}>
                  {b.remaining.toFixed(1)}s
                </span>
              </div>
              <div style={{ height: '3.5px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden' }}>
                <div style={{ width: `${pct}%`, height: '100%', background: b.color }} />
              </div>
            </div>
          );
        })}
      </div>
    );

  const renderHealthBar = (compact = false) => (
    <div
      className={`glass-panel${lowHpDanger ? ' low-hp-bar-pulse' : ''}`}
      style={{
        width: compact ? 'min(220px, 100%)' : 'clamp(220px, 28vw, 275px)',
        padding: compact ? '6px 10px' : '8px 12px',
        borderRadius: compact ? '10px' : '12px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: compact ? '4px' : '5px',
          fontSize: compact ? '10.5px' : '11.5px',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontWeight: 800, color: lowHpDanger ? '#fca5a5' : '#f1f5f9' }}>
          <Heart size={compact ? 11 : 13} color="#f43f5e" fill="#f43f5e" />
          {HEROES[hud.heroId].name.toUpperCase()}
          {lowHpDanger && (
            <span
              style={{
                fontSize: '8.5px',
                fontWeight: 900,
                padding: '1px 4px',
                borderRadius: '4px',
                background: 'rgba(239, 68, 68, 0.3)',
                border: '1px solid rgba(248, 113, 113, 0.65)',
                color: '#fecaca',
              }}
            >
              LOW
            </span>
          )}
        </span>
        <span className="font-mono-num" style={{ fontWeight: 800 }}>
          {hud.hp} / {hud.maxHp}
        </span>
      </div>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: compact ? '9px' : '11px',
          borderRadius: '999px',
          background: 'rgba(15, 23, 42, 0.94)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            width: `${hpPct}%`,
            height: '100%',
            background: 'rgba(253, 224, 71, 0.72)',
            transition: 'width 680ms cubic-bezier(0.22, 1, 0.36, 1) 120ms',
          }}
        />
        <div
          style={{
            position: 'relative',
            width: `${hpPct}%`,
            height: '100%',
            background:
              hpPct > 40
                ? 'linear-gradient(90deg, #e11d48, #fb7185)'
                : 'linear-gradient(90deg, #b91c1c, #f97316)',
            transition: 'width 110ms ease-out',
          }}
        />
      </div>
    </div>
  );

  return (
    <>
      {/* Layer 2: Edge-Only Cool Frost Slow Tint (strictly beneath 5-Tier Red HP Vignette) */}
      {hud.frozenSlowTimer > 0 && hud.phase === 'playing' && (
        <div className="frozen-edge-tint" />
      )}
      {/* Layer 2: Edge-Only 5-Tier Low-HP Vignette + Hit/Heal Flashes */}
      <div className={`low-hp-vignette low-hp-tier-${lowHpTier}`} />
      {hud.damageVignetteTick > 0 && hud.phase !== 'gameover' && (
        <div key={`dmg-${hud.damageVignetteTick}`} className="damage-hit-flash" />
      )}
      {hud.healVignetteTick > 0 && hud.phase !== 'gameover' && (
        <div key={`heal-${hud.healVignetteTick}`} className="heal-border-flash" />
      )}

      {/* Layer 4: Non-blocking 1-line Onboarding Hint */}
      <div
        style={{
          position: 'fixed',
          bottom: isPortrait ? 'max(128px, calc(116px + env(safe-area-inset-bottom)))' : 'clamp(78px, 13vh, 110px)',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 26,
          pointerEvents: 'none',
          width: isPortrait ? '90vw' : 'auto',
          display: 'flex',
          justifyContent: 'center',
          opacity: hud.showOnboardingHint && hud.phase === 'playing' ? 1 : 0,
          transition: 'opacity 450ms ease',
        }}
      >
        <div
          className="glass-panel"
          style={{
            padding: isPortrait ? '6px 14px' : '7px 18px',
            borderRadius: '999px',
            fontSize: isPortrait ? '11.5px' : 'clamp(11px, 1.4vw, 13px)',
            fontWeight: 700,
            letterSpacing: '0.03em',
            color: '#e2e8f0',
            background: 'rgba(10, 15, 30, 0.78)',
            borderColor: 'rgba(56, 189, 248, 0.45)',
            whiteSpace: isPortrait ? 'normal' : 'nowrap',
            textAlign: 'center',
          }}
        >
          {isTouchMode
            ? 'DRAG to move • WEAPONS fire automatically • TAP DASH to dodge'
            : 'MOVE to dodge • WEAPONS fire automatically • CLICK / SPACE to Dash'}
        </div>
      </div>

      {/* Layer 3: Off-Screen Gold Chest & Shrine Edge Pointers */}
      {hud.pointers.map((ptr) => (
        <div
          key={ptr.id}
          style={{
            position: 'fixed',
            left: `${ptr.screenX}px`,
            top: `${ptr.screenY}px`,
            transform: 'translate(-50%, -50%)',
            zIndex: 23,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              background: 'rgba(15, 18, 32, 0.92)',
              border: `2px solid ${ptr.color}`,
              boxShadow: `0 0 14px ${ptr.color}70`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {ptr.kind === 'shrine' ? (
              <Store size={15} color={ptr.color} />
            ) : (
              <Gift size={15} color={ptr.color} />
            )}
            <div
              style={{
                position: 'absolute',
                inset: '-7px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                transform: `rotate(${ptr.angleRad + Math.PI / 2}rad)`,
              }}
            >
              <Navigation size={12} color={ptr.color} fill={ptr.color} />
            </div>
          </div>
          <span
            className="font-mono-num"
            style={{
              fontSize: '9.5px',
              fontWeight: 900,
              padding: '1px 6px',
              borderRadius: '999px',
              background: 'rgba(10, 14, 28, 0.92)',
              border: `1px solid ${ptr.color}88`,
              color: ptr.color,
              whiteSpace: 'nowrap',
            }}
          >
            {ptr.label} • {ptr.distance}m
          </span>
        </div>
      ))}

      {/* Off-Screen Pulsing Crimson Main Boss Edge Pointer */}
      {hud.bossPointer && (
        <div
          className="boss-arrow-pulse"
          style={{
            position: 'fixed',
            left: `${hud.bossPointer.screenX}px`,
            top: `${hud.bossPointer.screenY}px`,
            zIndex: 25,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '44px',
              height: '44px',
              borderRadius: '999px',
              background: 'rgba(28, 6, 14, 0.94)',
              border: '2.5px solid #ff2a3c',
              boxShadow: '0 0 20px rgba(255, 42, 60, 0.85)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Skull size={19} color="#fecdd3" />
            <div
              style={{
                position: 'absolute',
                inset: '-8px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                transform: `rotate(${hud.bossPointer.angleRad + Math.PI / 2}rad)`,
              }}
            >
              <Navigation size={15} color="#ff2a3c" fill="#ff2a3c" />
            </div>
          </div>
          <span
            className="font-mono-num"
            style={{
              fontSize: '11px',
              fontWeight: 900,
              letterSpacing: '0.06em',
              padding: '2px 8px',
              borderRadius: '999px',
              background: 'rgba(28, 6, 14, 0.94)',
              border: '1px solid rgba(255, 42, 60, 0.8)',
              color: '#fecdd3',
              whiteSpace: 'nowrap',
            }}
          >
            BOSS • {hud.bossPointer.distance}m
          </span>
        </div>
      )}

      {/* Off-Screen Orange-Red Mini-Boss Edge Pointer */}
      {hud.miniBossPointer && (
        <div
          className="boss-arrow-pulse"
          style={{
            position: 'fixed',
            left: `${hud.miniBossPointer.screenX}px`,
            top: `${hud.miniBossPointer.screenY}px`,
            zIndex: 24,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '4px',
          }}
        >
          <div
            style={{
              position: 'relative',
              width: '38px',
              height: '38px',
              borderRadius: '999px',
              background: 'rgba(34, 14, 6, 0.94)',
              border: '2px solid #f97316',
              boxShadow: '0 0 16px rgba(249, 115, 22, 0.8)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Flame size={17} color="#fed7aa" />
            <div
              style={{
                position: 'absolute',
                inset: '-7px',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'center',
                transform: `rotate(${hud.miniBossPointer.angleRad + Math.PI / 2}rad)`,
              }}
            >
              <Navigation size={13} color="#f97316" fill="#f97316" />
            </div>
          </div>
          <span
            className="font-mono-num"
            style={{
              fontSize: '10.5px',
              fontWeight: 900,
              letterSpacing: '0.05em',
              padding: '2px 7px',
              borderRadius: '999px',
              background: 'rgba(34, 14, 6, 0.94)',
              border: '1px solid rgba(249, 115, 22, 0.8)',
              color: '#fed7aa',
              whiteSpace: 'nowrap',
            }}
          >
            MINI-BOSS • {hud.miniBossPointer.distance}m
          </span>
        </div>
      )}

      {/* Layer 3 HUD Root (zIndex 27 sits above joystick capture zone zIndex 25 while pointerEvents: none passes empty taps through) */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 27,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* TOP SECTION */}
        <div>
          {/* Slim Top XP Progress Rail */}
          <div
            style={{
              width: '100%',
              height: '9px',
              background: 'rgba(8, 12, 26, 0.92)',
              borderBottom: '1px solid rgba(148, 163, 184, 0.2)',
              position: 'relative',
              overflow: 'hidden',
            }}
          >
            <div
              className={xpHot ? 'xp-bar-hot' : undefined}
              style={{
                width: `${xpPct}%`,
                height: '100%',
                background:
                  hud.vacuumActiveTimer > 0
                    ? 'linear-gradient(90deg, #22d3ee 0%, #38bdf8 55%, #facc15 100%)'
                    : 'linear-gradient(90deg, #0ea5e9 0%, #38bdf8 60%, #fbbf24 100%)',
                boxShadow: '0 0 12px rgba(56, 189, 248, 0.7)',
                transition: 'width 0.14s ease-out',
              }}
            />
          </div>

          {isPortrait ? (
            /* PORTRAIT MOBILE HUD: Tight Left Stack + Right Minimap, Slim Boss / Mini-Boss Strip below */
            <div
              style={{
                padding:
                  'max(4px, env(safe-area-inset-top)) max(8px, env(safe-area-inset-right)) 0 max(8px, env(safe-area-inset-left))',
                display: 'flex',
                flexDirection: 'column',
                gap: '4px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '6px' }}>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  {/* Compact Timer + Level + Kills/Coins Strip */}
                  <div
                    className="glass-panel"
                    style={{
                      padding: '3px 7px',
                      borderRadius: '9px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      flexWrap: 'wrap',
                      width: 'fit-content',
                      maxWidth: '100%',
                    }}
                  >
                    <span className="font-mono-num" style={{ fontSize: '13.5px', fontWeight: 900, color: '#f8fafc' }}>
                      {formatTime(hud.elapsedSeconds)}
                    </span>
                    <span style={{ color: 'rgba(148,163,184,0.35)' }}>|</span>
                    <span className="font-mono-num" style={{ fontSize: '11.5px', fontWeight: 900, color: '#7dd3fc' }}>
                      LV {hud.level}
                      {hud.pendingLevelUps > 0 ? ` (+${hud.pendingLevelUps})` : ''}
                    </span>
                    <span className="font-mono-num" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 800 }}>
                      <Skull size={12} color="#fb7185" />
                      {hud.kills}
                    </span>
                    <span className="font-mono-num" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 800, color: '#fde047' }}>
                      <Coins size={11} color="#facc15" />
                      {hud.gold}
                    </span>
                    <span className="font-mono-num" style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '11px', fontWeight: 800, color: '#e9d5ff' }}>
                      <Sparkles size={11} color="#c084fc" />
                      {hud.soulShardsEarned}
                    </span>
                  </div>

                  {/* HP Bar + Boss Milestone + Orbs */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    {renderHealthBar(true)}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                      {!hud.boss && (
                        <span
                          className="glass-panel font-mono-num"
                          style={{
                            padding: '2px 7px',
                            borderRadius: '999px',
                            fontSize: '9.5px',
                            fontWeight: 800,
                            color: '#fca5a5',
                            borderColor: 'rgba(244, 63, 94, 0.42)',
                          }}
                        >
                          BOSS LV {hud.nextBossLevel}
                        </span>
                      )}
                      {hud.vacuumActiveTimer > 0 && (
                        <span
                          className="glass-panel font-mono-num"
                          style={{
                            padding: '2px 7px',
                            borderRadius: '999px',
                            fontSize: '9.5px',
                            fontWeight: 800,
                            color: '#67e8f9',
                            borderColor: 'rgba(34, 211, 238, 0.7)',
                          }}
                        >
                          MAGNET {hud.vacuumActiveTimer.toFixed(1)}s
                        </span>
                      )}
                      {hud.heroId === 'soulbinder' && (
                        <span
                          className="glass-panel font-mono-num"
                          style={{
                            padding: '2px 7px',
                            borderRadius: '999px',
                            fontSize: '9.5px',
                            fontWeight: 800,
                            color: '#5eead4',
                            borderColor: 'rgba(45, 212, 191, 0.5)',
                          }}
                        >
                          ORBS {hud.activeWisps}/6
                        </span>
                      )}
                    </div>
                  </div>

                  {renderBuffBadges()}

                  {/* Single-Row Ultra-Compact Loadout Icons (tap for tooltip downward) */}
                  <LoadoutIconDock
                    weapons={hud.weapons}
                    perks={hud.perks}
                    passives={hud.passives}
                    relics={hud.relics}
                    obsidianWardReady={hud.obsidianWardReady}
                    compact
                    singleRow
                    tooltipBelow
                  />
                </div>

                {/* Top-Right Controls + 104x104 Portrait Minimap */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '5px', flexShrink: 0 }}>
                  <div style={{ display: 'flex', gap: '6px', pointerEvents: 'auto' }}>
                    <button
                      onClick={onToggleMute}
                      className="btn-secondary"
                      style={{ padding: '6px 9px', display: 'flex', alignItems: 'center' }}
                      title={muted ? 'Unmute Audio' : 'Mute Audio'}
                    >
                      {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
                    </button>
                    <button
                      onClick={onPause}
                      className="btn-secondary"
                      style={{ padding: '6px 9px', display: 'flex', alignItems: 'center' }}
                      title="Pause"
                    >
                      <Pause size={16} />
                    </button>
                  </div>
                  <TacticalMinimap
                    biomeId={hud.biomeId}
                    active={hud.phase === 'playing'}
                    compact
                    onRender={onRenderMinimap}
                  />
                </div>
              </div>

              {/* Centered Boss/Mini-Boss HP Bars & Banners stacked cleanly below top row (pointerEvents: none) */}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', pointerEvents: 'none' }}>
                {hud.activeShrine && (
                  <div
                    className="glass-panel font-mono-num"
                    style={{
                      padding: '4px 12px',
                      borderRadius: '999px',
                      fontSize: '10px',
                      fontWeight: 800,
                      color: '#fde047',
                      borderColor: 'rgba(251, 191, 36, 0.6)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                    }}
                  >
                    <Store size={11} color="#fbbf24" />
                    ITEM SHOP ({Math.ceil(hud.activeShrine.remainingSec)}s)
                  </div>
                )}

                {hud.towerStatus && (
                  <div
                    className="glass-panel"
                    style={{
                      width: 'min(350px, 92vw)',
                      padding: '6px 12px',
                      borderRadius: '10px',
                      borderColor: hud.towerStatus.locked ? '#ef4444' : hud.towerStatus.color,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '10.5px',
                        fontWeight: 800,
                        color: hud.towerStatus.locked ? '#fca5a5' : '#f8fafc',
                        marginBottom: '3px',
                      }}
                    >
                      <span>
                        {hud.towerStatus.locked
                          ? `${hud.towerStatus.label} — BOSS ACTIVE`
                          : hud.towerStatus.insideRing
                            ? `CHARGING ${hud.towerStatus.label}...`
                            : `${hud.towerStatus.label}`}
                      </span>
                      <span className="font-mono-num" style={{ color: hud.towerStatus.color }}>
                        {hud.towerStatus.locked ? 'LOCKED' : `${Math.round(hud.towerStatus.progressRatio * 100)}%`}
                      </span>
                    </div>
                    <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.92)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${hud.towerStatus.locked ? 0 : hud.towerStatus.progressRatio * 100}%`,
                          height: '100%',
                          background: hud.towerStatus.color,
                        }}
                      />
                    </div>
                  </div>
                )}

                {(hud.boss || hud.miniBoss) && (
                  <div
                    style={
                      hud.boss && hud.miniBoss
                        ? {
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '6px',
                            width: '100%',
                            pointerEvents: 'none',
                          }
                        : {
                            width: 'min(82%, 340px)',
                            margin: '0 auto',
                            pointerEvents: 'none',
                          }
                    }
                  >
                    {hud.boss && (
                      <div
                        key={`p-boss-${hud.bossPhaseFlashTick}`}
                        className={[
                          'glass-panel',
                          hud.boss.isBerserk ? 'boss-berserk-bar' : '',
                          hud.bossPhaseFlashTick > 0 ? 'boss-bar-flash' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{
                          width: '100%',
                          padding: '4px 8px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.76)',
                          borderColor: hud.boss.isBerserk ? '#fde047' : hud.boss.isEnraged ? '#f97316' : 'rgba(255, 42, 60, 0.65)',
                          pointerEvents: 'none',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10.5px', fontWeight: 800, marginBottom: '3px', gap: '4px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', minWidth: 0, flex: 1 }}>
                            <Skull size={11} color="#ff2a3c" style={{ flexShrink: 0 }} />
                            <span
                              className="font-display"
                              style={{
                                color: '#f8fafc',
                                fontSize: '10.5px',
                                fontWeight: 800,
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                              }}
                            >
                              {hud.boss.name}
                            </span>
                            <span
                              className={hud.boss.isBerserk ? 'berserk-badge-flash' : undefined}
                              style={{
                                fontSize: '8.5px',
                                fontWeight: 900,
                                padding: '0 4px',
                                borderRadius: '999px',
                                flexShrink: 0,
                                background: hud.boss.isBerserk ? '#ff1744' : hud.boss.isEnraged ? 'rgba(249, 115, 22, 0.28)' : 'rgba(255,42,60,0.22)',
                                color: hud.boss.isBerserk ? '#fff1f2' : hud.boss.isEnraged ? '#fdba74' : '#fda4af',
                              }}
                            >
                              {hud.boss.isEntering ? 'IN' : hud.boss.isBerserk ? 'ROGUE!' : hud.boss.isEnraged ? 'P2' : 'P1'}
                            </span>
                          </div>
                          <span className="font-mono-num" style={{ color: '#f8fafc', fontWeight: 800, fontSize: '10px', flexShrink: 0 }}>
                            {formatCompactHp(hud.boss.hp)}
                          </span>
                        </div>
                        <div style={{ position: 'relative', width: '100%', height: '5px', borderRadius: '999px', background: 'rgba(10,12,22,0.92)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${(hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100}%`,
                              height: '100%',
                              background: hud.boss.isBerserk
                                ? 'linear-gradient(90deg, #991b1b, #ff1744, #fde047)'
                                : hud.boss.isEnraged
                                  ? 'linear-gradient(90deg, #dc2626, #f97316, #fbbf24)'
                                  : 'linear-gradient(90deg, #9f1239, #e11d48, #ff2a3c)',
                            }}
                          />
                          {hud.boss.isBerserk && hud.boss.activeRogueWindow && (() => {
                            const hpR = hud.boss.hp / Math.max(1, hud.boss.maxHp);
                            const endP = hud.boss.activeRogueWindow.endPct;
                            const w = Math.max(0, (hpR - endP) * 100);
                            return w > 0 ? (
                              <div
                                style={{
                                  position: 'absolute',
                                  left: `${endP * 100}%`,
                                  width: `${w}%`,
                                  top: 0,
                                  bottom: 0,
                                  background: 'rgba(253, 224, 71, 0.55)',
                                  borderLeft: '2px solid #fde047',
                                }}
                              />
                            ) : null;
                          })()}
                          {hud.boss.phaseThresholds.map((thresh) => (
                            <div
                              key={thresh}
                              style={{
                                position: 'absolute',
                                left: `${thresh * 100}%`,
                                top: 0,
                                bottom: 0,
                                width: '2px',
                                background: 'rgba(255, 255, 255, 0.92)',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}

                    {hud.miniBoss && (
                      <div
                        key={`p-mb-${hud.bossPhaseFlashTick}`}
                        className={[
                          'glass-panel',
                          hud.miniBoss.isBerserk ? 'boss-berserk-bar' : '',
                          hud.bossPhaseFlashTick > 0 ? 'boss-bar-flash' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        style={{
                          width: '100%',
                          padding: '4px 8px',
                          borderRadius: '8px',
                          background: 'rgba(2, 6, 23, 0.76)',
                          borderColor: hud.miniBoss.isBerserk ? '#ff2a3c' : 'rgba(249, 115, 22, 0.65)',
                          pointerEvents: 'none',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '10.5px', fontWeight: 800, marginBottom: '3px', gap: '4px' }}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#fed7aa', minWidth: 0, flex: 1 }}>
                            <Flame size={11} color={hud.miniBoss.isBerserk ? '#ff2a3c' : '#f97316'} style={{ flexShrink: 0 }} />
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {hud.miniBoss.name}
                            </span>
                            <span
                              className={hud.miniBoss.isBerserk ? 'berserk-badge-flash' : undefined}
                              style={{
                                fontSize: '8.5px',
                                fontWeight: 900,
                                padding: '0 4px',
                                borderRadius: '999px',
                                flexShrink: 0,
                                background: hud.miniBoss.isBerserk ? '#ff1744' : hud.miniBoss.isEnraged ? 'rgba(249, 115, 22, 0.28)' : 'rgba(255,255,255,0.08)',
                                color: hud.miniBoss.isBerserk ? '#fff1f2' : hud.miniBoss.isEnraged ? '#fdba74' : '#cbd5e1',
                              }}
                            >
                              {hud.miniBoss.isBerserk ? 'ROGUE!' : hud.miniBoss.isEnraged ? 'P2' : 'MINI'}
                            </span>
                          </span>
                          <span className="font-mono-num" style={{ color: '#f8fafc', fontSize: '10px', fontWeight: 800, flexShrink: 0 }}>
                            {formatCompactHp(hud.miniBoss.hp)}
                          </span>
                        </div>
                        <div style={{ position: 'relative', width: '100%', height: '5px', borderRadius: '999px', background: 'rgba(10,12,22,0.92)', overflow: 'hidden' }}>
                          <div
                            style={{
                              width: `${(hud.miniBoss.hp / Math.max(1, hud.miniBoss.maxHp)) * 100}%`,
                              height: '100%',
                              background: hud.miniBoss.isBerserk
                                ? 'linear-gradient(90deg, #991b1b, #ff1744, #fde047)'
                                : 'linear-gradient(90deg, #dc2626, #f97316, #fbbf24)',
                            }}
                          />
                          {hud.miniBoss.isBerserk && hud.miniBoss.activeRogueWindow && (() => {
                            const hpR = hud.miniBoss.hp / Math.max(1, hud.miniBoss.maxHp);
                            const endP = hud.miniBoss.activeRogueWindow.endPct;
                            const w = Math.max(0, (hpR - endP) * 100);
                            return w > 0 ? (
                              <div
                                style={{
                                  position: 'absolute',
                                  left: `${endP * 100}%`,
                                  width: `${w}%`,
                                  top: 0,
                                  bottom: 0,
                                  background: 'rgba(253, 224, 71, 0.55)',
                                  borderLeft: '2px solid #fde047',
                                }}
                              />
                            ) : null;
                          })()}
                          {hud.miniBoss.phaseThresholds.map((thresh) => (
                            <div
                              key={thresh}
                              style={{
                                position: 'absolute',
                                left: `${thresh * 100}%`,
                                top: 0,
                                bottom: 0,
                                width: '2px',
                                background: 'rgba(255, 255, 255, 0.92)',
                              }}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {hud.bannerText && (
                  <div
                    className="glass-panel font-display"
                    style={{
                      padding: '6px 14px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: 800,
                      letterSpacing: '0.07em',
                      textAlign: 'center',
                      color: '#fecdd3',
                      borderColor: 'rgba(255, 42, 60, 0.75)',
                      background: 'rgba(38, 8, 16, 0.9)',
                    }}
                  >
                    {hud.bannerText}
                  </div>
                )}
              </div>
            </div>
          ) : (
          /* DESKTOP & LANDSCAPE 3-COLUMN HEADER (Unchanged Desktop Layout with Safe-Area Support) */
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
              alignItems: 'start',
              padding:
                'max(clamp(8px, 1.4vw, 14px), env(safe-area-inset-top)) max(clamp(10px, 1.8vw, 18px), env(safe-area-inset-right)) 0 max(clamp(10px, 1.8vw, 18px), env(safe-area-inset-left))',
              gap: '10px',
            }}
          >
            {/* TOP-LEFT: Level Pill + Compact XP/Boss Milestone + Optional Debug Info */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
                justifySelf: 'start',
              }}
            >
              <div
                className="glass-panel"
                style={{
                  padding: '6px 13px',
                  borderRadius: '999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  borderColor: xpHot ? 'rgba(250, 204, 21, 0.85)' : 'rgba(56, 189, 248, 0.45)',
                  boxShadow: xpHot ? '0 0 16px rgba(56, 189, 248, 0.4)' : undefined,
                }}
              >
                <Sparkles size={14} color={xpHot ? '#fde047' : '#38bdf8'} />
                <span className="font-mono-num" style={{ fontWeight: 900, fontSize: '13.5px', color: '#f8fafc' }}>
                  LV {hud.level}
                </span>
                <span
                  className="font-mono-num"
                  style={{ fontSize: '10.5px', color: '#94a3b8', fontWeight: 700 }}
                >
                  {Math.floor(hud.xp)}/{hud.xpToNext}
                </span>
                {hud.pendingLevelUps > 0 && (
                  <span
                    style={{
                      fontSize: '9.5px',
                      fontWeight: 900,
                      padding: '1px 6px',
                      borderRadius: '999px',
                      background: 'rgba(251, 191, 36, 0.25)',
                      color: '#fde047',
                      border: '1px solid rgba(251, 191, 36, 0.6)',
                    }}
                  >
                    +{hud.pendingLevelUps}
                  </span>
                )}
              </div>

              {!hud.boss && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#fca5a5',
                    borderColor: 'rgba(244, 63, 94, 0.42)',
                  }}
                >
                  BOSS AT LV {hud.nextBossLevel}
                </div>
              )}

              {hud.vacuumActiveTimer > 0 && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#67e8f9',
                    borderColor: 'rgba(34, 211, 238, 0.7)',
                  }}
                >
                  XP MAGNET {hud.vacuumActiveTimer.toFixed(1)}s
                </div>
              )}

              {showDebugStats && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '8px',
                    fontSize: '10.5px',
                    color: '#94a3b8',
                  }}
                >
                  {hud.fps} FPS · {hud.activeEnemies} FOES · {hud.spawnRatePerSec.toFixed(1)} B/s
                </div>
              )}
            </div>

            {/* TOP-CENTER: Timer / Kills / Coins / Gems + Boss/Tower Bars + Banners */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '8px',
                justifySelf: 'center',
              }}
            >
              <div
                className="glass-panel"
                style={{
                  padding: '6px 18px',
                  borderRadius: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'clamp(10px, 1.8vw, 18px)',
                }}
              >
                <span
                  className="font-mono-num"
                  style={{ fontSize: 'clamp(18px, 2.3vw, 24px)', fontWeight: 900, letterSpacing: '0.04em' }}
                >
                  {formatTime(hud.elapsedSeconds)}
                </span>
                <div style={{ width: '1px', height: '18px', background: 'rgba(148,163,184,0.24)' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title="Enemies Defeated">
                  <Skull size={15} color="#fb7185" />
                  <span className="font-mono-num" style={{ fontWeight: 800, fontSize: '14px' }}>
                    {hud.kills}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title="Coins (Current Run)">
                  <Coins size={14} color="#facc15" />
                  <span className="font-mono-num" style={{ fontWeight: 800, fontSize: '14px', color: '#fde047' }}>
                    {hud.gold}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }} title="Gems Earned">
                  <Sparkles size={14} color="#c084fc" />
                  <span className="font-mono-num" style={{ fontWeight: 800, fontSize: '14px', color: '#e9d5ff' }}>
                    {hud.soulShardsEarned}
                  </span>
                </div>
              </div>

              {hud.activeShrine && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '4px 12px',
                    borderRadius: '999px',
                    fontSize: '10.5px',
                    fontWeight: 800,
                    color: '#fde047',
                    borderColor: 'rgba(251, 191, 36, 0.6)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Store size={12} color="#fbbf24" />
                  ITEM SHOP OPEN ({Math.ceil(hud.activeShrine.remainingSec)}s)
                </div>
              )}

              {/* Active Map Tower Charge Progress */}
              {hud.towerStatus && (
                <div
                  className="glass-panel"
                  style={{
                    width: 'min(350px, 82vw)',
                    padding: '7px 14px',
                    borderRadius: '11px',
                    borderColor: hud.towerStatus.locked ? '#ef4444' : hud.towerStatus.color,
                    boxShadow: `0 0 18px ${hud.towerStatus.locked ? 'rgba(239,68,68,0.35)' : `${hud.towerStatus.color}40`}`,
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11px',
                      fontWeight: 800,
                      color: hud.towerStatus.locked ? '#fca5a5' : '#f8fafc',
                      marginBottom: '4px',
                    }}
                  >
                    <span>
                      {hud.towerStatus.locked
                        ? `${hud.towerStatus.label} — BOSS ACTIVE`
                        : hud.towerStatus.insideRing
                          ? `CHARGING ${hud.towerStatus.label}...`
                          : `${hud.towerStatus.label} (${hud.towerStatus.sublabel})`}
                    </span>
                    <span className="font-mono-num" style={{ color: hud.towerStatus.color }}>
                      {hud.towerStatus.locked ? 'LOCKED' : `${Math.round(hud.towerStatus.progressRatio * 100)}%`}
                    </span>
                  </div>
                  <div style={{ height: '7px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.92)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${hud.towerStatus.locked ? 0 : hud.towerStatus.progressRatio * 100}%`,
                        height: '100%',
                        background: hud.towerStatus.color,
                        transition: 'width 0.08s linear',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Compact Orange-Red Mini-Boss HP Bar */}
              {hud.miniBoss && (
                <div
                  key={`miniboss-bar-${hud.bossPhaseFlashTick}`}
                  className={[
                    'glass-panel',
                    hud.miniBoss.isBerserk ? 'boss-berserk-bar' : '',
                    hud.bossPhaseFlashTick > 0 ? 'boss-bar-flash' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    width: 'min(400px, 86vw)',
                    padding: '8px 14px',
                    borderRadius: '12px',
                    background: 'rgba(24, 10, 8, 0.92)',
                    borderColor: hud.miniBoss.isBerserk
                      ? '#ff2a3c'
                      : hud.miniBoss.isAttacking
                        ? '#fbbf24'
                        : '#f97316',
                    boxShadow: hud.miniBoss.isBerserk
                      ? '0 0 26px rgba(255, 42, 60, 0.6)'
                      : '0 4px 20px rgba(249, 115, 22, 0.32)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '11.5px',
                      fontWeight: 800,
                      marginBottom: '5px',
                      gap: '8px',
                    }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#fed7aa', flexWrap: 'wrap' }}>
                      <Flame size={13} color={hud.miniBoss.isBerserk ? '#ff2a3c' : '#f97316'} />
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 900,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          background: 'rgba(249, 115, 22, 0.25)',
                          color: '#fb923c',
                          border: '1px solid rgba(249, 115, 22, 0.5)',
                        }}
                      >
                        MINI-BOSS
                      </span>
                      <span>{hud.miniBoss.name}</span>
                      <span
                        className={hud.miniBoss.isBerserk ? 'berserk-badge-flash' : undefined}
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 900,
                          padding: '1px 6px',
                          borderRadius: '999px',
                          background: hud.miniBoss.isBerserk
                            ? '#ff1744'
                            : hud.miniBoss.isEnraged
                              ? 'rgba(249, 115, 22, 0.28)'
                              : 'rgba(255, 255, 255, 0.08)',
                          color: hud.miniBoss.isBerserk
                            ? '#fff1f2'
                            : hud.miniBoss.isEnraged
                              ? '#fdba74'
                              : '#cbd5e1',
                          border: `1px solid ${
                            hud.miniBoss.isBerserk
                              ? 'rgba(253, 224, 71, 0.85)'
                              : hud.miniBoss.isEnraged
                                ? 'rgba(249, 115, 22, 0.6)'
                                : 'rgba(148, 163, 184, 0.3)'
                          }`,
                        }}
                      >
                        {hud.miniBoss.isBerserk
                          ? 'ROGUE!'
                          : hud.miniBoss.isEnraged
                            ? 'ENRAGED'
                            : 'Phase 1'}
                      </span>
                    </span>
                    <span className="font-mono-num" style={{ color: '#f8fafc', fontSize: '11px' }}>
                      {Math.ceil(hud.miniBoss.hp)} / {hud.miniBoss.maxHp}
                    </span>
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '11px',
                      borderRadius: '999px',
                      background: 'rgba(10, 12, 22, 0.95)',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${(hud.miniBoss.hp / Math.max(1, hud.miniBoss.maxHp)) * 100}%`,
                        height: '100%',
                        background: hud.miniBoss.isBerserk
                          ? 'linear-gradient(90deg, #991b1b 0%, #ff1744 55%, #fde047 100%)'
                          : 'linear-gradient(90deg, #dc2626 0%, #f97316 65%, #fbbf24 100%)',
                        transition: 'width 0.08s linear',
                      }}
                    />
                    {hud.miniBoss.isBerserk && hud.miniBoss.activeRogueWindow && (() => {
                      const hpR = hud.miniBoss.hp / Math.max(1, hud.miniBoss.maxHp);
                      const endP = hud.miniBoss.activeRogueWindow.endPct;
                      const w = Math.max(0, (hpR - endP) * 100);
                      return w > 0 ? (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${endP * 100}%`,
                            width: `${w}%`,
                            top: 0,
                            bottom: 0,
                            background: 'rgba(253, 224, 71, 0.55)',
                            borderLeft: '2px solid #fde047',
                          }}
                        />
                      ) : null;
                    })()}
                    {hud.miniBoss.phaseThresholds.map((thresh) => (
                      <div
                        key={thresh}
                        style={{
                          position: 'absolute',
                          left: `${thresh * 100}%`,
                          top: 0,
                          bottom: 0,
                          width: '2px',
                          background: thresh <= 0.15 ? 'rgba(253, 224, 71, 0.98)' : 'rgba(255, 255, 255, 0.92)',
                          boxShadow: '0 0 4px rgba(0, 0, 0, 0.95)',
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Prominent Centered Main Boss Health Bar */}
              {hud.boss && (
                <div
                  key={`boss-bar-${hud.bossPhaseFlashTick}`}
                  className={[
                    'glass-panel',
                    hud.boss.isBerserk ? 'boss-berserk-bar' : '',
                    hud.bossPhaseFlashTick > 0 ? 'boss-bar-flash' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  style={{
                    width: 'min(480px, 88vw)',
                    padding: '10px 16px',
                    borderRadius: '14px',
                    background: 'rgba(18, 8, 16, 0.92)',
                    borderColor: hud.boss.isBerserk
                      ? '#fde047'
                      : hud.boss.isEnraged
                        ? '#f97316'
                        : '#ff2a3c',
                    boxShadow: hud.boss.isBerserk
                      ? '0 0 34px rgba(255, 23, 68, 0.72)'
                      : hud.boss.isEnraged
                        ? '0 0 28px rgba(249, 115, 22, 0.45)'
                        : '0 6px 26px rgba(225, 29, 72, 0.4)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: '12px',
                      fontWeight: 700,
                      marginBottom: '6px',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', flexWrap: 'wrap' }}>
                      <Skull size={15} color="#ff2a3c" />
                      <span className="font-display" style={{ color: '#f8fafc', fontSize: '14px', fontWeight: 800 }}>
                        {hud.boss.name}
                      </span>
                      <span
                        className={hud.boss.isBerserk ? 'berserk-badge-flash' : undefined}
                        style={{
                          fontSize: '10px',
                          fontWeight: 900,
                          padding: '2px 7px',
                          borderRadius: '999px',
                          background: hud.boss.isBerserk
                            ? '#ff1744'
                            : hud.boss.isEnraged
                              ? 'rgba(249, 115, 22, 0.28)'
                              : 'rgba(255, 42, 60, 0.22)',
                          color: hud.boss.isBerserk
                            ? '#fff1f2'
                            : hud.boss.isEnraged
                              ? '#fdba74'
                              : '#fda4af',
                          border: `1px solid ${
                            hud.boss.isBerserk
                              ? 'rgba(253, 224, 71, 0.85)'
                              : hud.boss.isEnraged
                                ? 'rgba(249, 115, 22, 0.6)'
                                : 'rgba(255, 42, 60, 0.45)'
                          }`,
                        }}
                      >
                        {hud.boss.isEntering
                          ? 'Incoming'
                          : hud.boss.isBerserk
                            ? 'ROGUE!'
                            : hud.boss.isEnraged
                              ? 'ENRAGED'
                              : 'Phase 1'}
                      </span>
                    </div>
                    <span className="font-mono-num" style={{ color: '#f8fafc', fontWeight: 800 }}>
                      {Math.ceil(hud.boss.hp)} / {hud.boss.maxHp}
                    </span>
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '14px',
                      borderRadius: '999px',
                      background: 'rgba(10, 12, 22, 0.96)',
                      border: '1px solid rgba(255, 255, 255, 0.16)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${(hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100}%`,
                        height: '100%',
                        background: hud.boss.isBerserk
                          ? 'linear-gradient(90deg, #991b1b 0%, #ff1744 50%, #fde047 100%)'
                          : hud.boss.isEnraged
                            ? 'linear-gradient(90deg, #dc2626 0%, #f97316 55%, #fbbf24 100%)'
                            : 'linear-gradient(90deg, #9f1239 0%, #e11d48 55%, #ff2a3c 100%)',
                        boxShadow: '0 0 14px rgba(255, 42, 60, 0.75)',
                        transition: 'width 0.08s linear',
                      }}
                    />
                    {hud.boss.isBerserk && hud.boss.activeRogueWindow && (() => {
                      const hpR = hud.boss.hp / Math.max(1, hud.boss.maxHp);
                      const endP = hud.boss.activeRogueWindow.endPct;
                      const w = Math.max(0, (hpR - endP) * 100);
                      return w > 0 ? (
                        <div
                          style={{
                            position: 'absolute',
                            left: `${endP * 100}%`,
                            width: `${w}%`,
                            top: 0,
                            bottom: 0,
                            background: 'rgba(253, 224, 71, 0.55)',
                            borderLeft: '2px solid #fde047',
                          }}
                        />
                      ) : null;
                    })()}
                    {hud.boss.phaseThresholds.map((thresh) => (
                      <div
                        key={thresh}
                        style={{
                          position: 'absolute',
                          left: `${thresh * 100}%`,
                          top: 0,
                          bottom: 0,
                          width: '2.5px',
                          background: thresh <= 0.15 ? 'rgba(253, 224, 71, 0.98)' : 'rgba(255, 255, 255, 0.92)',
                          boxShadow: '0 0 5px rgba(0, 0, 0, 0.95)',
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Layer 4: Non-Blocking Event Banner */}
              {hud.bannerText && (() => {
                const isDangerBanner =
                  hud.bannerText.startsWith('WARNING') ||
                  hud.bannerText.startsWith('ENRAGED') ||
                  hud.bannerText.includes('ROGUE') ||
                  hud.bannerText.startsWith('PHASE 2') ||
                  hud.bannerText.startsWith('MINI-BOSS SUMMONED');
                const isVictoryBanner =
                  hud.bannerText.startsWith('BOSS DEFEATED') ||
                  hud.bannerText.startsWith('MINI-BOSS DEFEATED');
                return (
                  <div
                    className="glass-panel font-display"
                    style={{
                      zIndex: 26,
                      padding: isDangerBanner || isVictoryBanner ? '9px 24px' : '7px 18px',
                      borderRadius: '999px',
                      fontSize: isDangerBanner || isVictoryBanner ? '14.5px' : '13px',
                      fontWeight: 800,
                      letterSpacing: '0.08em',
                      textAlign: 'center',
                      background: isDangerBanner
                        ? 'rgba(38, 8, 16, 0.92)'
                        : isVictoryBanner
                          ? 'rgba(24, 20, 8, 0.92)'
                          : undefined,
                      color: isDangerBanner ? '#fecdd3' : '#fde047',
                      borderColor: isDangerBanner
                        ? 'rgba(255, 42, 60, 0.85)'
                        : isVictoryBanner
                          ? 'rgba(251, 191, 36, 0.85)'
                          : 'rgba(251, 191, 36, 0.5)',
                      boxShadow: isDangerBanner
                        ? '0 0 32px rgba(255, 42, 60, 0.5)'
                        : '0 0 26px rgba(251, 191, 36, 0.35)',
                    }}
                  >
                    {hud.bannerText}
                  </div>
                );
              })()}
            </div>

            {/* TOP-RIGHT: Sound / Pause Controls + Tactical Arena Minimap */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-end',
                gap: '8px',
                justifySelf: 'end',
              }}
            >
              <div style={{ display: 'flex', gap: '7px', pointerEvents: 'auto' }}>
                <button
                  onClick={onToggleMute}
                  className="btn-secondary"
                  style={{ padding: '7px 10px', display: 'flex', alignItems: 'center' }}
                  title={muted ? 'Unmute Audio' : 'Mute Audio'}
                >
                  {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
                </button>
                <button
                  onClick={onPause}
                  className="btn-secondary"
                  style={{ padding: '7px 10px', display: 'flex', alignItems: 'center' }}
                  title="Pause (Esc / P)"
                >
                  <Pause size={17} />
                </button>
              </div>

              <TacticalMinimap
                biomeId={hud.biomeId}
                active={hud.phase === 'playing'}
                compact={isTouchMode}
                onRender={onRenderMinimap}
              />
            </div>
          </div>
          )}
        </div>

        {/* BOTTOM HUD: Bottom-Left Timed Buffs + Health/Dash Bars + Icon Loadout Dock (hidden in Portrait since moved to Top-Left) */}
        {!isPortrait && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            padding:
              '0 max(clamp(10px, 1.8vw, 18px), env(safe-area-inset-right)) max(clamp(10px, 1.8vw, 18px), env(safe-area-inset-bottom)) max(clamp(10px, 1.8vw, 18px), env(safe-area-inset-left))',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '9px', maxWidth: 'min(480px, 90vw)' }}>
            {renderBuffBadges()}

            {/* Icon-Driven Loadout Dock */}
            <LoadoutIconDock
              weapons={hud.weapons}
              perks={hud.perks}
              passives={hud.passives}
              relics={hud.relics}
              obsidianWardReady={hud.obsidianWardReady}
              compact={isTouchMode}
            />

            {/* Stylized Health Bar + Crisp Dash Bar (hide Dash pill in Touch Mode where dedicated Dash button is visible) */}
            <div style={{ display: 'flex', alignItems: 'stretch', gap: '9px', flexWrap: 'wrap' }}>
              {renderHealthBar(false)}

              {!isTouchMode && (
              <div
                className="glass-panel"
                style={{
                  padding: '8px 13px',
                  borderRadius: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: '5px',
                  minWidth: '118px',
                  borderColor: dashReady ? 'rgba(56, 189, 248, 0.75)' : 'rgba(148, 163, 184, 0.22)',
                  boxShadow: dashReady ? '0 0 14px rgba(56, 189, 248, 0.3)' : undefined,
                  opacity: dashReady ? 1 : 0.8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', fontSize: '11px', fontWeight: 800 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    {dashReady ? <Zap size={14} color="#38bdf8" /> : <Wind size={14} color="#94a3b8" />}
                    DASH
                  </span>
                  <span className="font-mono-num" style={{ color: dashReady ? '#38bdf8' : '#cbd5e1' }}>
                    {dashReady ? 'READY' : `${hud.dashCooldownRemaining.toFixed(1)}s`}
                  </span>
                </div>
                <div style={{ height: '5px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.92)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (1 - hud.dashCooldownRatio) * 100))}%`,
                      height: '100%',
                      background: dashReady ? '#38bdf8' : '#94a3b8',
                      transition: 'width 60ms linear',
                    }}
                  />
                </div>
              </div>
              )}

              {hud.heroId === 'soulbinder' && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '9px 11px',
                    borderRadius: '12px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#5eead4',
                    borderColor: 'rgba(45, 212, 191, 0.5)',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  ORBS {hud.activeWisps}/6
                </div>
              )}
            </div>
          </div>

          {/* Bottom-Right: Minimal Desktop Controls Whisper (Hidden in Touch Mode) */}
          {!isTouchMode && (
          <div
            className="glass-panel"
            style={{
              padding: '6px 11px',
              borderRadius: '10px',
              fontSize: '10.5px',
              color: 'rgba(148, 163, 184, 0.85)',
              display: 'flex',
              gap: '10px',
              opacity: 0.72,
            }}
          >
            <span><strong style={{ color: '#e2e8f0' }}>MOUSE</strong> Move</span>
            <span><strong style={{ color: '#e2e8f0' }}>CLICK/SPACE</strong> Dash</span>
            <span><strong style={{ color: '#e2e8f0' }}>ESC</strong> Pause</span>
          </div>
          )}
        </div>
        )}
      </div>
    </>
  );
};
