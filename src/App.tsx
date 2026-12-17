import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Home } from 'lucide-react';
import { BIOMES } from './game/data/biomes';
import { HEROES, META_UPGRADES, RELICS } from './game/data/catalog';
import {
  applyRunCompletionMeta,
  getMetaUpgradeCost,
  loadMetaState,
  refundMetaUpgrades,
  saveMetaState,
} from './game/data/metaStorage';
import { soundSynth } from './game/engine/SoundSynth';
import { GameEngine } from './game/GameEngine';
import { BiomeId, HeroId, HudSnapshot, MetaState } from './game/types';
import { HudOverlay } from './ui/HudOverlay';
import { LevelUpModal } from './ui/LevelUpModal';
import { ChestRevealModal } from './ui/ChestRevealModal';
import { ShrineShopModal } from './ui/ShrineShopModal';
import { RunSummaryModal } from './ui/RunSummaryModal';
import { TitleSanctuary } from './ui/TitleSanctuary';
import { ControlsIntroModal } from './ui/ControlsIntroModal';

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const damageLayerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [meta, setMeta] = useState<MetaState>(() => loadMetaState());
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);

  useEffect(() => {
    if (!mountRef.current || !damageLayerRef.current) return;

    const engine = new GameEngine(
      mountRef.current,
      damageLayerRef.current,
      meta,
      (snap) => setHud(snap),
      (result) => {
        setMeta((prev) => {
          const { nextMeta, newlyUnlockedHeroes, newlyUnlockedSkins, newlyUnlockedBiomes } =
            applyRunCompletionMeta(prev, result);
          saveMetaState(nextMeta);
          if (
            newlyUnlockedHeroes.length > 0 ||
            newlyUnlockedSkins.length > 0 ||
            newlyUnlockedBiomes.length > 0
          ) {
            setHud((curHud) =>
              curHud?.runResult
                ? {
                    ...curHud,
                    runResult: {
                      ...curHud.runResult,
                      newlyUnlockedHeroes,
                      newlyUnlockedSkins,
                      newlyUnlockedBiomes,
                    },
                  }
                : curHud
            );
          }
          return nextMeta;
        });
      }
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Initialize engine once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectHero = useCallback((heroId: HeroId) => {
    setMeta((prev) => {
      const next = { ...prev, selectedHero: heroId };
      saveMetaState(next);
      if (engineRef.current) engineRef.current.returnToTitle(next);
      return next;
    });
  }, []);

  const handleUnlockHero = useCallback((heroId: HeroId) => {
    setMeta((prev) => {
      const cost = HEROES[heroId].unlockCost;
      if (prev.unlockedHeroes.includes(heroId) || prev.soulShards < cost) return prev;
      const next: MetaState = {
        ...prev,
        soulShards: prev.soulShards - cost,
        unlockedHeroes: [...prev.unlockedHeroes, heroId],
        selectedHero: heroId,
      };
      saveMetaState(next);
      if (engineRef.current) engineRef.current.returnToTitle(next);
      return next;
    });
  }, []);

  const handleSelectBiome = useCallback((biomeId: BiomeId) => {
    setMeta((prev) => {
      const next: MetaState = { ...prev, selectedBiome: biomeId };
      saveMetaState(next);
      if (engineRef.current) engineRef.current.returnToTitle(next);
      return next;
    });
  }, []);

  const handleUnlockBiome = useCallback((biomeId: BiomeId) => {
    setMeta((prev) => {
      const cost = BIOMES[biomeId].unlockCost;
      if (prev.unlockedBiomes.includes(biomeId) || prev.soulShards < cost) return prev;
      const next: MetaState = {
        ...prev,
        soulShards: prev.soulShards - cost,
        unlockedBiomes: [...prev.unlockedBiomes, biomeId],
        selectedBiome: biomeId,
      };
      saveMetaState(next);
      if (engineRef.current) engineRef.current.returnToTitle(next);
      return next;
    });
  }, []);

  const handleSelectSkin = useCallback((heroId: HeroId, skinId: string) => {
    setMeta((prev) => {
      if (!prev.unlockedSkins[heroId]?.includes(skinId)) return prev;
      const next: MetaState = {
        ...prev,
        selectedSkins: {
          ...prev.selectedSkins,
          [heroId]: skinId,
        },
      };
      saveMetaState(next);
      if (engineRef.current) engineRef.current.returnToTitle(next);
      return next;
    });
  }, []);

  const handleRefundMetaUpgrades = useCallback(() => {
    setMeta((prev) => {
      const next = refundMetaUpgrades(prev);
      saveMetaState(next);
      return next;
    });
  }, []);

  const handleBuyMetaUpgrade = useCallback((id: keyof MetaState['upgrades']) => {
    setMeta((prev) => {
      const def = META_UPGRADES.find((u) => u.id === id);
      if (!def) return prev;
      const rank = prev.upgrades[id];
      const cost = getMetaUpgradeCost(id, rank);
      if (rank >= def.maxRank || prev.soulShards < cost) return prev;
      const next: MetaState = {
        ...prev,
        soulShards: prev.soulShards - cost,
        upgrades: {
          ...prev.upgrades,
          [id]: rank + 1,
        },
      };
      saveMetaState(next);
      return next;
    });
  }, []);

  const handleStartRun = useCallback(() => {
    engineRef.current?.startNewRun(meta);
  }, [meta]);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle(meta);
  }, [meta]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundSynth.setMuted(next);
      return next;
    });
  }, []);

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      {/* 3D WebGL Canvas Mount */}
      <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />

      {/* Projected Floating Damage Numbers */}
      <div ref={damageLayerRef} id="damage-layer" />

      {/* Title & Sanctuary Meta-Progression */}
      {(!hud || hud.phase === 'title') && (
        <TitleSanctuary
          meta={meta}
          onSelectHero={handleSelectHero}
          onUnlockHero={handleUnlockHero}
          onSelectSkin={handleSelectSkin}
          onSelectBiome={handleSelectBiome}
          onUnlockBiome={handleUnlockBiome}
          onBuyMetaUpgrade={handleBuyMetaUpgrade}
          onRefundMetaUpgrades={handleRefundMetaUpgrades}
          onStartRun={handleStartRun}
        />
      )}

      {/* Active In-Run HUD */}
      {hud && hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.setPaused(true)}
        />
      )}

      {/* 10s Skippable Arena Controls Intro */}
      {hud?.phase === 'controls' && (
        <ControlsIntroModal onSkip={() => engineRef.current?.beginCombat()} />
      )}

      {/* Level-Up Selection */}
      {hud?.phase === 'levelup' && (
        <LevelUpModal
          title={hud.levelUpTitle}
          choices={hud.levelUpChoices}
          rerollsLeft={hud.rerollsLeft}
          banishesLeft={hud.banishesLeft}
          onSelect={(uid) => engineRef.current?.selectUpgrade(uid)}
          onReroll={() => engineRef.current?.rerollUpgrades()}
          onBanish={(uid) => engineRef.current?.banishUpgrade(uid)}
          onSkip={() => engineRef.current?.skipUpgrade()}
        />
      )}

      {/* Tiered Chest Reveal Modal */}
      {hud?.phase === 'chest' && hud.chestReveal && (
        <ChestRevealModal
          reveal={hud.chestReveal}
          onPickUpgrade={(uid) => engineRef.current?.selectChestUpgrade(uid)}
          onConfirm={() => engineRef.current?.confirmChestReveal()}
        />
      )}

      {/* Wandering Shrine Shop Modal */}
      {hud?.phase === 'shrine' && (
        <ShrineShopModal
          gold={hud.gold}
          offers={hud.shrineOffers}
          onBuy={(uid) => engineRef.current?.buyShrineOffer(uid)}
          onLeave={() => engineRef.current?.closeShrine()}
        />
      )}

      {/* Pause Modal */}
      {hud?.phase === 'paused' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 45,
            background: 'rgba(4, 7, 18, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            className="glass-panel"
            style={{
              padding: '28px 36px',
              borderRadius: '18px',
              textAlign: 'center',
              minWidth: '320px',
            }}
          >
            <h2 className="font-display" style={{ fontSize: '28px', fontWeight: 800, marginBottom: '4px' }}>
              PAUSED
            </h2>
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.08em',
                color: '#64748b',
                marginBottom: '12px',
              }}
            >
              SWARMBREAK · v{__APP_VERSION__}
            </div>
            {hud.relics.length > 0 && (
              <div
                style={{
                  marginBottom: '16px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  background: 'rgba(15, 23, 42, 0.78)',
                  border: '1px solid rgba(148, 163, 184, 0.16)',
                  textAlign: 'left',
                  fontSize: '12px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8', marginBottom: '6px' }}>
                  COLLECTED RELICS ({hud.relics.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {hud.relics.map((rId) => (
                    <span
                      key={rId}
                      style={{
                        padding: '3px 8px',
                        borderRadius: '6px',
                        background: `${RELICS[rId].color}1a`,
                        border: `1px solid ${RELICS[rId].color}55`,
                        color: RELICS[rId].color,
                        fontWeight: 700,
                      }}
                    >
                      {RELICS[rId].name}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <button
                onClick={() => engineRef.current?.setPaused(false)}
                className="btn-primary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Play size={16} fill="#ffffff" /> Resume Run
              </button>
              <button
                onClick={handleReturnTitle}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Home size={16} /> Abandon to Sanctuary
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Run Summary Modal */}
      {hud?.phase === 'gameover' && hud.runResult && (
        <RunSummaryModal
          result={hud.runResult}
          onPlayAgain={handleStartRun}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </div>
  );
};

export default App;
