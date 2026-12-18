import React, { useEffect, useState } from 'react';
import {
  Crosshair,
  Flame,
  Gem,
  Heart,
  Magnet,
  Maximize2,
  Snowflake,
  Sparkles,
  Star,
  Sword,
  Wind,
  Zap,
} from 'lucide-react';
import { PASSIVES, PERKS, RELICS, WEAPONS } from '../game/data/catalog';
import {
  ActivePassiveState,
  ActivePerkState,
  ActiveWeaponState,
  PassiveId,
  PerkId,
  RelicId,
  WeaponId,
} from '../game/types';

export function getWeaponIcon(id: WeaponId, color: string, size = 17) {
  switch (id) {
    case 'solar_glaive':
      return <Sword size={size} color={color} />;
    case 'arcane_bolts':
      return <Sparkles size={size} color={color} />;
    case 'venom_needles':
      return <Crosshair size={size} color={color} />;
    case 'frost_nova':
      return <Snowflake size={size} color={color} />;
    case 'stormcaller':
      return <Zap size={size} color={color} />;
    case 'meteor_mortar':
    default:
      return <Flame size={size} color={color} />;
  }
}

export function getPassiveIcon(id: PassiveId, color: string, size = 15) {
  switch (id) {
    case 'chrono_feather':
      return <Wind size={size} color={color} />;
    case 'ruby_heart':
      return <Heart size={size} color={color} />;
    case 'eagle_eye':
      return <Crosshair size={size} color={color} />;
    case 'magnetite_core':
      return <Magnet size={size} color={color} />;
    case 'amplifier_prism':
      return <Maximize2 size={size} color={color} />;
    case 'berserker_sigil':
    default:
      return <Flame size={size} color={color} />;
  }
}

export function getPerkIcon(id: PerkId, color: string, size = 15) {
  if (id.startsWith('brawler_')) return <Sword size={size} color={color} />;
  if (id.startsWith('shooter_')) return <Sparkles size={size} color={color} />;
  if (id.startsWith('spiker_')) return <Crosshair size={size} color={color} />;
  if (id.startsWith('pulser_')) return <Snowflake size={size} color={color} />;
  return <Zap size={size} color={color} />;
}

interface TileProps {
  tileKey: string;
  size: number;
  color: string;
  badge: React.ReactNode;
  tooltipTitle: string;
  tooltipDesc: string;
  glow?: boolean;
  icon: React.ReactNode;
  isTouchActive?: boolean;
  tooltipBelow?: boolean;
  onTapToggle?: (key: string) => void;
}

const LoadoutTile: React.FC<TileProps> = ({
  tileKey,
  size,
  color,
  badge,
  tooltipTitle,
  tooltipDesc,
  glow = false,
  icon,
  isTouchActive = false,
  tooltipBelow = false,
  onTapToggle,
}) => (
  <div
    className="loadout-tile glass-panel"
    tabIndex={0}
    onClick={(e) => {
      if (!onTapToggle) return;
      e.stopPropagation();
      onTapToggle(tileKey);
    }}
    style={{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: size >= 36 ? '10px' : '8px',
      borderColor: `${color}aa`,
      background: 'rgba(10, 15, 30, 0.9)',
      boxShadow: glow ? `0 0 12px ${color}55` : '0 4px 12px rgba(0, 0, 0, 0.45)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      cursor: 'pointer',
      pointerEvents: 'auto',
      flexShrink: 0,
      touchAction: 'manipulation',
    }}
  >
    {icon}
    <span
      className="font-mono-num"
      style={{
        position: 'absolute',
        bottom: '-4px',
        right: '-4px',
        padding: '0 4px',
        minWidth: '15px',
        height: '14px',
        borderRadius: '999px',
        background: '#090d1a',
        border: `1px solid ${color}`,
        color: glow ? '#fde047' : '#f1f5f9',
        fontSize: '9px',
        fontWeight: 900,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        lineHeight: 1,
      }}
    >
      {badge}
    </span>

    <div
      className="loadout-tooltip glass-panel"
      style={{
        position: 'absolute',
        ...(tooltipBelow ? { top: 'calc(100% + 8px)' } : { bottom: 'calc(100% + 8px)' }),
        left: 0,
        padding: '6px 10px',
        borderRadius: '8px',
        borderColor: `${color}88`,
        background: 'rgba(7, 11, 24, 0.96)',
        whiteSpace: 'nowrap',
        maxWidth: '230px',
        zIndex: 35,
        boxShadow: '0 8px 24px rgba(0,0,0,0.75)',
        ...(isTouchActive ? { opacity: 1, visibility: 'visible', transform: 'translateY(0)' } : {}),
      }}
    >
      <div style={{ fontSize: '11px', fontWeight: 800, color, whiteSpace: 'normal' }}>{tooltipTitle}</div>
      <div style={{ fontSize: '10.5px', color: '#cbd5e1', marginTop: '1px', whiteSpace: 'normal' }}>{tooltipDesc}</div>
    </div>
  </div>
);

interface LoadoutIconDockProps {
  weapons: ActiveWeaponState[];
  perks: ActivePerkState[];
  passives: ActivePassiveState[];
  relics: RelicId[];
  obsidianWardReady?: boolean;
  compact?: boolean;
  tooltipBelow?: boolean;
  singleRow?: boolean;
}

export const LoadoutIconDock: React.FC<LoadoutIconDockProps> = ({
  weapons,
  perks,
  passives,
  relics,
  obsidianWardReady = false,
  compact = false,
  tooltipBelow = false,
  singleRow = false,
}) => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const row1Size = singleRow ? 24 : compact ? 28 : 36;
  const row2Size = singleRow ? 24 : compact ? 25 : 32;

  useEffect(() => {
    if (!openKey) return;
    const id = window.setTimeout(() => setOpenKey(null), 2600);
    return () => window.clearTimeout(id);
  }, [openKey]);

  const handleTapToggle = (key: string) => {
    setOpenKey((prev) => (prev === key ? null : key));
  };

  const passiveAndRelicTiles = (
    <>
      {passives.map((p) => {
        const def = PASSIVES[p.id];
        return (
          <LoadoutTile
            key={p.id}
            tileKey={p.id}
            size={row2Size}
            color={def.color}
            icon={getPassiveIcon(p.id, def.color, singleRow ? 11 : compact ? 12 : 15)}
            badge={`${p.level}`}
            tooltipTitle={`${def.name} · Lv${p.level}`}
            tooltipDesc={def.description}
            isTouchActive={openKey === p.id}
            tooltipBelow={tooltipBelow}
            onTapToggle={handleTapToggle}
          />
        );
      })}
      {relics.map((rId) => {
        const rDef = RELICS[rId];
        const ready = rId === 'obsidian_ward' && obsidianWardReady;
        return (
          <LoadoutTile
            key={rId}
            tileKey={rId}
            size={row2Size}
            color={rDef.color}
            glow={ready}
            icon={<Gem size={singleRow ? 10 : compact ? 11 : 14} color={rDef.color} />}
            badge={ready ? '✓' : '★'}
            tooltipTitle={ready ? `${rDef.name} (READY)` : rDef.name}
            tooltipDesc={rDef.description}
            isTouchActive={openKey === rId}
            tooltipBelow={tooltipBelow}
            onTapToggle={handleTapToggle}
          />
        );
      })}
    </>
  );

  if (singleRow) {
    return (
      <div
        style={{
          display: 'flex',
          flexWrap: 'nowrap',
          gap: '4px',
          alignItems: 'center',
          maxWidth: '100%',
        }}
      >
        {weapons.map((w) => {
          const def = WEAPONS[w.id];
          const color = w.evolved ? '#34d399' : def.color;
          const label = w.evolved ? def.evolvedName : def.name;
          return (
            <LoadoutTile
              key={w.id}
              tileKey={w.id}
              size={row1Size}
              color={color}
              glow={w.evolved}
              icon={getWeaponIcon(w.id, color, 11)}
              badge={w.evolved ? <Star size={7} color="#fde047" fill="#fde047" /> : `${w.level}`}
              tooltipTitle={`${label} · ${w.evolved ? 'MAX UPGRADE' : `Lv${w.level}`}`}
              tooltipDesc={def.description}
              isTouchActive={openKey === w.id}
              tooltipBelow={tooltipBelow}
              onTapToggle={handleTapToggle}
            />
          );
        })}
        {perks.map((pk) => {
          const def = PERKS[pk.id];
          if (!def) return null;
          return (
            <LoadoutTile
              key={pk.id}
              tileKey={pk.id}
              size={row1Size}
              color={def.color}
              icon={getPerkIcon(pk.id, def.color, 11)}
              badge={`${pk.rank}`}
              tooltipTitle={`${def.name} · Lv${pk.rank}`}
              tooltipDesc={def.description}
              isTouchActive={openKey === pk.id}
              tooltipBelow={tooltipBelow}
              onTapToggle={handleTapToggle}
            />
          );
        })}
        {passiveAndRelicTiles}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '5px' : '7px' }}>
      {/* Row 1: Core Weapon / Evolution + Class Upgrades */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? '5px' : '7px', alignItems: 'center' }}>
        {weapons.map((w) => {
          const def = WEAPONS[w.id];
          const color = w.evolved ? '#34d399' : def.color;
          const label = w.evolved ? def.evolvedName : def.name;
          return (
            <LoadoutTile
              key={w.id}
              tileKey={w.id}
              size={row1Size}
              color={color}
              glow={w.evolved}
              icon={getWeaponIcon(w.id, color, compact ? 13 : 17)}
              badge={w.evolved ? <Star size={8} color="#fde047" fill="#fde047" /> : `${w.level}`}
              tooltipTitle={`${label} · ${w.evolved ? 'MAX UPGRADE' : `Lv${w.level}`}`}
              tooltipDesc={def.description}
              isTouchActive={openKey === w.id}
              tooltipBelow={tooltipBelow}
              onTapToggle={handleTapToggle}
            />
          );
        })}
        {perks.map((pk) => {
          const def = PERKS[pk.id];
          if (!def) return null;
          return (
            <LoadoutTile
              key={pk.id}
              tileKey={pk.id}
              size={row1Size}
              color={def.color}
              icon={getPerkIcon(pk.id, def.color, compact ? 13 : 16)}
              badge={`${pk.rank}`}
              tooltipTitle={`${def.name} · Lv${pk.rank}`}
              tooltipDesc={def.description}
              isTouchActive={openKey === pk.id}
              tooltipBelow={tooltipBelow}
              onTapToggle={handleTapToggle}
            />
          );
        })}
      </div>

      {/* Row 2: Stat Boosts (Passives) & Bonus Items (Relics) */}
      {(passives.length > 0 || relics.length > 0) && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: compact ? '5px' : '6px', alignItems: 'center' }}>
          {passiveAndRelicTiles}
        </div>
      )}
    </div>
  );
};
