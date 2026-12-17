import React from 'react';
import {
  Clock,
  Coins,
  Flame,
  Gem,
  Heart,
  Navigation,
  Pause,
  Shield,
  Skull,
  Sparkles,
  Store,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { BIOMES } from '../game/data/biomes';
import { PASSIVES, RELICS, WEAPONS, XP_PROGRESSION_CONFIG } from '../game/data/catalog';
import { HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
}

export function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const HudOverlay: React.FC<HudOverlayProps> = ({
  hud,
  muted,
  onToggleMute,
  onPause,
}) => {
  const xpPct = Math.min(100, (hud.xp / Math.max(1, hud.xpToNext)) * 100);
  const xpRatio = hud.xp / Math.max(1, hud.xpToNext);
  const xpHot =
    hud.vacuumActiveTimer > 0 || xpRatio >= XP_PROGRESSION_CONFIG.hudFeedback.nearLevelGlowRatio;
  const hpPct = Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100);
  const dashReady = hud.dashCooldownRatio <= 0.01;

  return (
    <>
      {hud.damageVignetteTick > 0 && (
        <div key={hud.damageVignetteTick} className="damage-vignette" />
      )}

      {/* Off-Screen Directional Chest & Shrine Edge Indicators */}
      {hud.pointers.map((ptr) => (
        <div
          key={ptr.id}
          style={{
            position: 'fixed',
            left: `${ptr.screenX}px`,
            top: `${ptr.screenY}px`,
            transform: 'translate(-50%, -50%)',
            zIndex: 22,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '2px',
          }}
        >
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '999px',
              background: 'rgba(10, 14, 28, 0.88)',
              border: `2px solid ${ptr.color}`,
              boxShadow: `0 0 12px ${ptr.color}70`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `rotate(${ptr.angleRad + Math.PI / 2}rad)`,
            }}
          >
            <Navigation size={14} color={ptr.color} fill={ptr.color} />
          </div>
          <span
            className="font-mono-num"
            style={{
              fontSize: '9.5px',
              fontWeight: 800,
              padding: '1px 5px',
              borderRadius: '4px',
              background: 'rgba(10, 14, 28, 0.88)',
              color: ptr.color,
              whiteSpace: 'nowrap',
            }}
          >
            {ptr.label} {ptr.distance}m
          </span>
        </div>
      ))}

      <div
        style={{
          position: 'fixed',
          inset: 0,
          pointerEvents: 'none',
          zIndex: 20,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {/* TOP BAR: XP + Timer/Kills + Controls */}
        <div>
          {/* XP Progress Bar */}
          <div
            style={{
              width: '100%',
              height: '13px',
              background: 'rgba(10, 14, 28, 0.92)',
              borderBottom: '1px solid rgba(148, 163, 184, 0.24)',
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
                    ? 'linear-gradient(90deg, #06b6d4 0%, #38bdf8 50%, #f43f5e 100%)'
                    : 'linear-gradient(90deg, #0284c7 0%, #38bdf8 55%, #a855f7 100%)',
                boxShadow: '0 0 14px rgba(56, 189, 248, 0.75)',
                transition: 'width 0.14s ease-out',
              }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
              alignItems: 'start',
              padding: '12px 18px',
              gap: '12px',
            }}
          >
            {/* Left: Level Badge + XP Readout + Perf Pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', justifySelf: 'start' }}>
              <div
                className="glass-panel"
                style={{
                  padding: '6px 14px',
                  borderRadius: '999px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  borderColor: xpHot ? 'rgba(34, 211, 238, 0.8)' : 'rgba(56, 189, 248, 0.45)',
                  boxShadow: xpHot ? '0 0 14px rgba(34, 211, 238, 0.35)' : undefined,
                }}
              >
                <Sparkles size={15} color="#38bdf8" />
                <span className="font-mono-num" style={{ fontWeight: 800, fontSize: '14px' }}>
                  LV {hud.level}
                </span>
                <span
                  className="font-mono-num"
                  style={{ fontSize: '11px', color: '#94a3b8', fontWeight: 700 }}
                >
                  {Math.floor(hud.xp)}/{hud.xpToNext}
                </span>
                {hud.pendingLevelUps > 0 && (
                  <span
                    style={{
                      fontSize: '10px',
                      fontWeight: 900,
                      padding: '1px 6px',
                      borderRadius: '999px',
                      background: 'rgba(251, 191, 36, 0.25)',
                      color: '#fde047',
                      border: '1px solid rgba(251, 191, 36, 0.6)',
                    }}
                  >
                    +{hud.pendingLevelUps} QUEUED
                  </span>
                )}
              </div>
              {hud.vacuumActiveTimer > 0 && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#67e8f9',
                    borderColor: 'rgba(34, 211, 238, 0.65)',
                    boxShadow: '0 0 14px rgba(34, 211, 238, 0.35)',
                  }}
                >
                  XP VACUUM {hud.vacuumActiveTimer.toFixed(1)}s
                </div>
              )}
              <div
                className="glass-panel font-mono-num"
                style={{
                  padding: '5px 10px',
                  borderRadius: '8px',
                  fontSize: '11px',
                  color: '#94a3b8',
                }}
              >
                {hud.fps} FPS · {hud.activeEnemies} FOES · {hud.spawnRatePerSec.toFixed(1)} B/s
              </div>
              {!hud.boss && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '5px 10px',
                    borderRadius: '999px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#fca5a5',
                    borderColor: 'rgba(244, 63, 94, 0.45)',
                  }}
                >
                  BOSS AT LV {hud.nextBossLevel}
                </div>
              )}
              <div
                className="glass-panel"
                style={{
                  padding: '5px 10px',
                  borderRadius: '999px',
                  fontSize: '10.5px',
                  fontWeight: 800,
                  color: BIOMES[hud.biomeId].accentColor,
                  borderColor: `${BIOMES[hud.biomeId].accentColor}55`,
                }}
              >
                {BIOMES[hud.biomeId].name}
              </div>
            </div>

            {/* Center: Timer + Kills + Shards (Always dead-center) */}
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
                  padding: '7px 22px',
                  borderRadius: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '20px',
                }}
              >
                <span
                  className="font-mono-num"
                  style={{ fontSize: '24px', fontWeight: 800, letterSpacing: '0.04em' }}
                >
                  {formatTime(hud.elapsedSeconds)}
                </span>
                <div style={{ width: '1px', height: '20px', background: 'rgba(148,163,184,0.25)' }} />
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Skull size={16} color="#fb7185" />
                  <span className="font-mono-num" style={{ fontWeight: 700, fontSize: '15px' }}>
                    {hud.kills}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Coins size={15} color="#facc15" />
                  <span
                    className="font-mono-num"
                    style={{ fontWeight: 700, fontSize: '15px', color: '#fde047' }}
                  >
                    {hud.gold}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Sparkles size={15} color="#c084fc" />
                  <span
                    className="font-mono-num"
                    style={{ fontWeight: 700, fontSize: '15px', color: '#e9d5ff' }}
                  >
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
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#fde047',
                    borderColor: 'rgba(251, 191, 36, 0.6)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                  }}
                >
                  <Store size={13} color="#fbbf24" />
                  SHRINE OPEN ({Math.ceil(hud.activeShrine.remainingSec)}s)
                </div>
              )}

              {hud.obeliskStatus && (
                <div
                  className="glass-panel"
                  style={{
                    width: 'min(340px, 85vw)',
                    padding: '7px 14px',
                    borderRadius: '11px',
                    borderColor: hud.obeliskStatus.insideRing ? '#c084fc' : 'rgba(192, 132, 252, 0.45)',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: '11px',
                      fontWeight: 800,
                      color: '#e9d5ff',
                      marginBottom: '4px',
                    }}
                  >
                    <span>
                      {hud.obeliskStatus.insideRing
                        ? 'CAPTURING CURSED OBELISK...'
                        : `CURSED OBELISK (${hud.obeliskStatus.distance}m)`}
                    </span>
                    <span className="font-mono-num">
                      {Math.round(hud.obeliskStatus.progressRatio * 100)}% · {Math.ceil(hud.obeliskStatus.timeLeftSec)}s
                    </span>
                  </div>
                  <div style={{ height: '6px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${hud.obeliskStatus.progressRatio * 100}%`,
                        height: '100%',
                        background: 'linear-gradient(90deg, #9333ea, #e879f9)',
                        transition: 'width 0.1s linear',
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Major Boss HP Bar Tracker with Phase Markers */}
              {hud.boss && (
                <div
                  className="glass-panel"
                  style={{
                    width: 'min(500px, 90vw)',
                    padding: '10px 16px',
                    borderRadius: '14px',
                    borderColor: hud.boss.isEnraged ? '#fbbf24' : hud.boss.color,
                    boxShadow: hud.boss.isEnraged
                      ? `0 0 26px ${hud.boss.color}80`
                      : `0 0 18px ${hud.boss.color}55`,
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
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 900,
                          letterSpacing: '0.08em',
                          color: '#fca5a5',
                        }}
                      >
                        MAJOR BOSS
                      </span>
                      <span className="font-display" style={{ color: '#f8fafc', fontSize: '14px', fontWeight: 800 }}>
                        {hud.boss.name}
                      </span>
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 800,
                          textTransform: 'uppercase',
                          padding: '2px 6px',
                          borderRadius: '999px',
                          background: `${hud.boss.color}28`,
                          border: `1px solid ${hud.boss.color}`,
                          color: hud.boss.color,
                        }}
                      >
                        {hud.boss.element}
                      </span>
                      <span
                        style={{
                          fontSize: '9.5px',
                          fontWeight: 800,
                          padding: '2px 6px',
                          borderRadius: '999px',
                          background: hud.boss.isEnraged
                            ? 'rgba(251, 191, 36, 0.2)'
                            : 'rgba(30, 41, 59, 0.85)',
                          color: hud.boss.isEnraged
                            ? '#fde047'
                            : hud.boss.phase === 2
                              ? '#fb923c'
                              : '#cbd5e1',
                        }}
                      >
                        {hud.boss.isEntering
                          ? 'ENTERING'
                          : hud.boss.isEnraged
                            ? 'ENRAGED'
                            : `PHASE ${hud.boss.phase === 2 ? 'II' : 'I'}`}
                      </span>
                    </div>
                    <span className="font-mono-num" style={{ color: '#f8fafc', fontWeight: 800 }}>
                      {hud.boss.hp} / {hud.boss.maxHp} (
                      {Math.max(0, Math.round((hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100))}%)
                    </span>
                  </div>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '13px',
                      borderRadius: '999px',
                      background: 'rgba(15, 23, 42, 0.94)',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${(hud.boss.hp / Math.max(1, hud.boss.maxHp)) * 100}%`,
                        height: '100%',
                        background: hud.boss.isEnraged
                          ? `linear-gradient(90deg, ${hud.boss.color}, #fbbf24)`
                          : `linear-gradient(90deg, ${hud.boss.color}, #f8fafc55, ${hud.boss.color})`,
                        transition: 'width 0.1s linear',
                      }}
                    />
                    {/* Phase threshold markers at 65% and 30% */}
                    {hud.boss.phaseThresholds.map((thresh) => (
                      <div
                        key={thresh}
                        style={{
                          position: 'absolute',
                          left: `${thresh * 100}%`,
                          top: 0,
                          bottom: 0,
                          width: '2px',
                          background: 'rgba(255, 255, 255, 0.85)',
                          boxShadow: '0 0 4px rgba(0,0,0,0.9)',
                        }}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Event Banner */}
              {hud.bannerText && (
                <div
                  className="glass-panel font-display"
                  style={{
                    padding: '8px 20px',
                    borderRadius: '999px',
                    fontSize: '14px',
                    fontWeight: 700,
                    letterSpacing: '0.08em',
                    color: '#fde047',
                    borderColor: 'rgba(251, 191, 36, 0.5)',
                    boxShadow: '0 0 28px rgba(251, 191, 36, 0.3)',
                  }}
                >
                  {hud.bannerText}
                </div>
              )}
            </div>

            {/* Right: Sound & Pause */}
            <div style={{ display: 'flex', gap: '8px', pointerEvents: 'auto', justifySelf: 'end' }}>
              <button
                onClick={onToggleMute}
                className="btn-secondary"
                style={{ padding: '8px 10px', display: 'flex', alignItems: 'center' }}
                title={muted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
              </button>
              <button
                onClick={onPause}
                className="btn-secondary"
                style={{ padding: '8px 10px', display: 'flex', alignItems: 'center' }}
                title="Pause (Esc / P)"
              >
                <Pause size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* BOTTOM HUD: Health, Dash, Weapons & Passives */}
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            padding: '16px 18px',
            gap: '16px',
          }}
        >
          {/* Left: Active Timed Buffs + HP + Dash + Loadout */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '480px' }}>
            {/* Active Timed Power-Ups */}
            {hud.activeBuffs.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px' }}>
                {hud.activeBuffs.map((b) => {
                  const pct = Math.max(0, Math.min(100, (b.remaining / Math.max(0.1, b.duration)) * 100));
                  return (
                    <div
                      key={b.id}
                      className="glass-panel"
                      style={{
                        padding: '6px 10px',
                        borderRadius: '10px',
                        borderColor: b.color,
                        boxShadow: `0 0 14px ${b.color}40`,
                        minWidth: '140px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', fontWeight: 800, marginBottom: '4px', gap: '6px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: b.color }}>
                          {b.id === 'aegis' ? (
                            <Shield size={12} />
                          ) : b.id === 'gold_rush' ? (
                            <Coins size={12} />
                          ) : b.id === 'overdrive' || b.id === 'double_attack' ? (
                            <Zap size={12} />
                          ) : (
                            <Clock size={12} />
                          )}
                          {b.name}
                        </span>
                        <span className="font-mono-num" style={{ color: '#f8fafc' }}>
                          {b.remaining.toFixed(1)}s
                        </span>
                      </div>
                      <div style={{ height: '4px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden' }}>
                        <div style={{ width: `${pct}%`, height: '100%', background: b.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Active Weapons & Passives */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {hud.weapons.map((w) => {
                const def = WEAPONS[w.id];
                return (
                  <div
                    key={w.id}
                    className="glass-panel"
                    style={{
                      padding: '5px 9px',
                      borderRadius: '9px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      borderColor: w.evolved ? '#34d399' : def.color,
                      boxShadow: w.evolved ? '0 0 12px rgba(52, 211, 153, 0.35)' : undefined,
                      fontSize: '11px',
                    }}
                  >
                    <Flame size={13} color={w.evolved ? '#34d399' : def.color} />
                    <span style={{ fontWeight: 700, color: w.evolved ? '#6ee7b7' : '#f1f5f9' }}>
                      {w.evolved ? def.evolvedName : def.name}
                    </span>
                    <span className="font-mono-num" style={{ color: '#94a3b8' }}>
                      {w.evolved ? 'EVO' : `Lv${w.level}`}
                    </span>
                  </div>
                );
              })}
              {hud.passives.map((p) => {
                const def = PASSIVES[p.id];
                return (
                  <div
                    key={p.id}
                    className="glass-panel"
                    style={{
                      padding: '5px 9px',
                      borderRadius: '9px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      borderColor: 'rgba(148, 163, 184, 0.3)',
                      fontSize: '11px',
                    }}
                  >
                    <Shield size={12} color={def.color} />
                    <span style={{ color: '#cbd5e1', fontWeight: 600 }}>{def.name}</span>
                    <span className="font-mono-num" style={{ color: '#94a3b8' }}>
                      {p.level}
                    </span>
                  </div>
                );
              })}
              {hud.relics.map((rId) => {
                const rDef = RELICS[rId];
                const isWardReady = rId === 'obsidian_ward' && hud.obsidianWardReady;
                return (
                  <div
                    key={rId}
                    className="glass-panel"
                    title={rDef.description}
                    style={{
                      padding: '5px 9px',
                      borderRadius: '9px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '5px',
                      borderColor: `${rDef.color}77`,
                      boxShadow: isWardReady ? `0 0 10px ${rDef.color}55` : undefined,
                      fontSize: '11px',
                    }}
                  >
                    <Gem size={12} color={rDef.color} />
                    <span style={{ color: '#f8fafc', fontWeight: 700 }}>{rDef.name}</span>
                    {isWardReady && (
                      <span style={{ fontSize: '9px', color: '#e9d5ff', fontWeight: 800 }}>READY</span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* HP Bar + Dash Pill */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div
                className="glass-panel"
                style={{
                  width: '270px',
                  padding: '8px 12px',
                  borderRadius: '12px',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '5px',
                    fontSize: '12px',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}>
                    <Heart size={14} color="#f43f5e" fill="#f43f5e" />
                    HEALTH
                  </span>
                  <span className="font-mono-num" style={{ fontWeight: 700 }}>
                    {hud.hp} / {hud.maxHp}
                  </span>
                </div>
                <div
                  style={{
                    width: '100%',
                    height: '10px',
                    borderRadius: '999px',
                    background: 'rgba(15, 23, 42, 0.9)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${hpPct}%`,
                      height: '100%',
                      background:
                        hpPct > 40
                          ? 'linear-gradient(90deg, #e11d48, #fb7185)'
                          : 'linear-gradient(90deg, #b91c1c, #f97316)',
                      transition: 'width 0.12s ease-out',
                    }}
                  />
                </div>
              </div>

              <div
                className="glass-panel"
                style={{
                  padding: '8px 14px',
                  borderRadius: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px',
                  minWidth: '128px',
                  borderColor: dashReady ? 'rgba(56, 189, 248, 0.7)' : 'rgba(148, 163, 184, 0.2)',
                  boxShadow: dashReady ? '0 0 14px rgba(56, 189, 248, 0.28)' : undefined,
                  opacity: dashReady ? 1 : 0.78,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                  {dashReady ? (
                    <Zap size={15} color="#38bdf8" />
                  ) : (
                    <Wind size={15} color="#94a3b8" />
                  )}
                  <div style={{ fontSize: '11px', fontWeight: 700, flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span>DASH</span>
                      <span className="font-mono-num" style={{ color: dashReady ? '#38bdf8' : '#cbd5e1' }}>
                        {dashReady ? 'READY' : `${hud.dashCooldownRemaining.toFixed(1)}s`}
                      </span>
                    </div>
                  </div>
                </div>
                <div style={{ height: '4px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.max(0, Math.min(100, (1 - hud.dashCooldownRatio) * 100))}%`,
                      height: '100%',
                      background: dashReady ? '#38bdf8' : '#94a3b8',
                    }}
                  />
                </div>
              </div>
              {hud.heroId === 'soulbinder' && (
                <div
                  className="glass-panel font-mono-num"
                  style={{
                    padding: '9px 12px',
                    borderRadius: '12px',
                    fontSize: '11px',
                    fontWeight: 800,
                    color: '#5eead4',
                    borderColor: 'rgba(45, 212, 191, 0.5)',
                  }}
                >
                  WISPS {hud.activeWisps}/6
                </div>
              )}
            </div>
          </div>

          {/* Right: Compact Controls Reminder */}
          <div
            className="glass-panel"
            style={{
              padding: '8px 12px',
              borderRadius: '10px',
              fontSize: '11px',
              color: '#94a3b8',
              display: 'flex',
              gap: '12px',
            }}
          >
            <span>
              <strong style={{ color: '#e2e8f0' }}>MOUSE</strong> Follow Path
            </span>
            <span>
              <strong style={{ color: '#e2e8f0' }}>CLICK / SPACE</strong> Dash
            </span>
            <span>
              <strong style={{ color: '#e2e8f0' }}>ESC</strong> Pause
            </span>
          </div>
        </div>
      </div>
    </>
  );
};
