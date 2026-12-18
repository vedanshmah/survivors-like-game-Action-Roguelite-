import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Home, Maximize2, Minimize2, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { BIOMES } from './game/data/biomes';
import { HEROES, META_UPGRADES } from './game/data/catalog';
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
import { LoadoutIconDock } from './ui/LoadoutIconDock';
import { ChestRevealModal } from './ui/ChestRevealModal';
import { ShrineShopModal } from './ui/ShrineShopModal';
import { RunSummaryModal } from './ui/RunSummaryModal';
import { TitleSanctuary } from './ui/TitleSanctuary';
import { ControlsIntroModal } from './ui/ControlsIntroModal';
import { TouchControlsOverlay } from './ui/TouchControlsOverlay';
import { useResponsiveControls } from './ui/useResponsiveControls';

export const App: React.FC = () => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const damageLayerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [meta, setMeta] = useState<MetaState>(() => loadMetaState());
  const [muted, setMuted] = useState(false);
  const [showDebugStats, setShowDebugStats] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const { isPortrait, inputMode, isTouchMode } = useResponsiveControls();
  const canFullscreen =
    typeof document !== 'undefined' &&
    typeof document.documentElement?.requestFullscreen === 'function';
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );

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
    engine.setInputMode(inputMode);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // Initialize engine once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setInputMode(inputMode);
  }, [inputMode]);

  useEffect(() => {
    if (!canFullscreen) return;
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [canFullscreen]);

  const handleToggleFullscreen = useCallback(() => {
    if (!canFullscreen) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, [canFullscreen]);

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

  const handleRenderMinimap = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    engineRef.current?.renderMinimap(ctx, w, h);
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* 3D WebGL Canvas Mount */}
      <div ref={mountRef} className="touch-canvas-lock" style={{ position: 'absolute', inset: 0 }} />

      {/* Projected Floating Damage Numbers */}
      <div ref={damageLayerRef} id="damage-layer" />

      {/* Title & Sanctuary Meta-Progression */}
      {(!hud || hud.phase === 'title') && (
        <TitleSanctuary
          meta={meta}
          isPortrait={isPortrait}
          isTouchMode={isTouchMode}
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

      {/* Mobile Touch Thumbstick & Dash Overlay (Only in Touch Mode during active combat) */}
      {hud && (
        <TouchControlsOverlay
          active={isTouchMode && hud.phase === 'playing'}
          dashCooldownRemaining={hud.dashCooldownRemaining}
          dashCooldownRatio={hud.dashCooldownRatio}
          onMoveVector={(dx, dz) => engineRef.current?.setTouchMoveVector(dx, dz)}
          onDash={() => engineRef.current?.triggerDash()}
        />
      )}

      {/* Active In-Run HUD */}
      {hud && hud.phase !== 'title' && (
        <HudOverlay
          hud={hud}
          muted={muted}
          showDebugStats={showDebugStats}
          isPortrait={isPortrait}
          isTouchMode={isTouchMode}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.setPaused(true)}
          onRenderMinimap={handleRenderMinimap}
        />
      )}

      {/* 10s Skippable Arena Controls Intro */}
      {hud?.phase === 'controls' && (
        <ControlsIntroModal
          isTouchMode={isTouchMode}
          onSkip={() => engineRef.current?.beginCombat()}
        />
      )}

      {/* Level-Up Selection */}
      {hud?.phase === 'levelup' && (
        <LevelUpModal
          title={hud.levelUpTitle}
          heroName={HEROES[hud.heroId].name}
          showFirstLevelHint={hud.firstLevelUpSessionHint}
          isPortrait={isPortrait}
          isTouchMode={isTouchMode}
          choices={hud.levelUpChoices}
          rerollsLeft={hud.rerollsLeft}
          banishesLeft={hud.banishesLeft}
          weapons={hud.weapons}
          passives={hud.passives}
          perks={hud.perks}
          relics={hud.relics}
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
          isPortrait={isPortrait}
          isTouchMode={isTouchMode}
          onPickUpgrade={(uid) => engineRef.current?.selectChestUpgrade(uid)}
          onConfirm={() => engineRef.current?.confirmChestReveal()}
        />
      )}

      {/* Wandering Shrine Shop Modal */}
      {hud?.phase === 'shrine' && (
        <ShrineShopModal
          gold={hud.gold}
          offers={hud.shrineOffers}
          isPortrait={isPortrait}
          isTouchMode={isTouchMode}
          onBuy={(uid) => engineRef.current?.buyShrineOffer(uid)}
          onLeave={() => engineRef.current?.closeShrine()}
        />
      )}

      {/* Pause Modal */}
      {hud?.phase === 'paused' && (
        <div
          className="modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 45,
            background: 'rgba(4, 7, 18, 0.8)',
            backdropFilter: 'blur(9px)',
            display: 'flex',
            alignItems: isPortrait ? 'center' : 'center',
            justifyContent: 'center',
            padding: isPortrait ? '14px 12px' : '16px',
            overflowY: 'auto',
          }}
        >
          <div
            className="glass-panel modal-card-pop"
            style={{
              padding: isPortrait ? '18px 16px' : '22px 26px',
              borderRadius: isPortrait ? '16px' : '20px',
              textAlign: 'center',
              width: 'min(420px, 92vw)',
              maxHeight: '92dvh',
              overflowY: 'auto',
              borderColor: 'rgba(56, 189, 248, 0.4)',
            }}
          >
            <h2 className="font-display" style={{ fontSize: '28px', fontWeight: 800, marginBottom: '4px' }}>
              PAUSED
            </h2>
            <div
              style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#94a3b8',
                marginBottom: '16px',
              }}
            >
              {HEROES[hud.heroId].name} · {BIOMES[hud.biomeId].name} · LV {hud.level} · v{__APP_VERSION__}
            </div>

            {/* Current Build Summary Icons */}
            <div
              style={{
                marginBottom: '16px',
                padding: '12px',
                borderRadius: '12px',
                background: 'rgba(15, 23, 42, 0.78)',
                border: '1px solid rgba(148, 163, 184, 0.16)',
                textAlign: 'left',
              }}
            >
              <div style={{ fontSize: '10px', fontWeight: 800, color: '#94a3b8', marginBottom: '8px', letterSpacing: '0.07em' }}>
                ACTIVE UPGRADES
              </div>
              <LoadoutIconDock
                weapons={hud.weapons}
                perks={hud.perks}
                passives={hud.passives}
                relics={hud.relics}
                obsidianWardReady={hud.obsidianWardReady}
                compact
              />
            </div>

            {/* Audio & Debug Toggles */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginBottom: '14px' }}>
              <button
                onClick={handleToggleMute}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '7px', fontSize: '12.5px', padding: '9px 10px' }}
              >
                {muted ? <VolumeX size={15} color="#f87171" /> : <Volume2 size={15} color="#38bdf8" />}
                {muted ? 'Sound: Off' : 'Sound: On'}
              </button>
              <button
                onClick={() => setShowDebugStats((prev) => !prev)}
                className="btn-secondary"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  fontSize: '12.5px',
                  padding: '9px 10px',
                  borderColor: showDebugStats ? 'rgba(56, 189, 248, 0.75)' : undefined,
                  color: showDebugStats ? '#7dd3fc' : undefined,
                }}
              >
                Stats: {showDebugStats ? 'Shown' : 'Hidden'}
              </button>
              {canFullscreen && (
                <button
                  onClick={handleToggleFullscreen}
                  className="btn-secondary"
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    fontSize: '12.5px',
                    padding: '9px 10px',
                  }}
                >
                  {isFullscreen ? <Minimize2 size={14} color="#38bdf8" /> : <Maximize2 size={14} color="#38bdf8" />}
                  {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
              <button
                onClick={() => engineRef.current?.setPaused(false)}
                className="btn-primary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Play size={16} fill="#ffffff" /> Resume Run
              </button>
              <button
                onClick={handleStartRun}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <RotateCcw size={15} /> Restart Run
              </button>
              <button
                onClick={handleReturnTitle}
                className="btn-secondary"
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
              >
                <Home size={15} /> Change Character
              </button>
              {canFullscreen && (
                <button
                  onClick={handleToggleFullscreen}
                  className="btn-secondary"
                  style={{
                    gridColumn: '1 / -1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '7px',
                    fontSize: '12.5px',
                    padding: '9px 10px',
                  }}
                >
                  {isFullscreen ? <Minimize2 size={14} color="#38bdf8" /> : <Maximize2 size={14} color="#38bdf8" />}
                  {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Run Summary Modal */}
      {hud?.phase === 'gameover' && hud.runResult && (
        <RunSummaryModal
          result={hud.runResult}
          isPortrait={isPortrait}
          onPlayAgain={handleStartRun}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </div>
  );
};

export default App;
