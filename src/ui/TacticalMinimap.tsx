import React, { useEffect, useRef } from 'react';
import { BIOMES } from '../game/data/biomes';
import { BiomeId } from '../game/types';

interface TacticalMinimapProps {
  biomeId: BiomeId;
  active: boolean;
  compact?: boolean;
  onRender: (ctx: CanvasRenderingContext2D, width: number, height: number) => void;
}

export const MINIMAP_LOGICAL_SIZE = 192;
export const MINIMAP_PORTRAIT_SIZE = 104;

/**
 * DPR-scaled HTML5 Canvas full-arena [-72, 72] minimap (~192x192px Desktop, ~104x104px Portrait).
 * Draws directly from GameEngine internal pools at ~18 FPS with zero React re-renders.
 */
export const TacticalMinimap: React.FC<TacticalMinimapProps> = ({
  biomeId,
  active,
  compact = false,
  onRender,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderRef = useRef(onRender);
  renderRef.current = onRender;

  const logicalSize = compact ? MINIMAP_PORTRAIT_SIZE : MINIMAP_LOGICAL_SIZE;
  const dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
  const backingSize = Math.round(logicalSize * dpr);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderRef.current(ctx, logicalSize, logicalSize);
    };
    draw();
    if (!active) return;

    const id = window.setInterval(draw, 55);
    return () => window.clearInterval(id);
  }, [active, biomeId, dpr, logicalSize]);

  const biome = BIOMES[biomeId];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
      <div
        className="glass-panel minimap-frame"
        title={`Arena Map (${biome.name}) — Green: Heal Tower · Gold: Power Tower · Cyan: Shield Tower · Red Triangle: Mini-Boss Tower`}
        style={{
          padding: compact ? '3px' : '4px',
          borderRadius: compact ? '10px' : '12px',
          borderColor: `${biome.accentColor}66`,
          background: 'rgba(7, 11, 24, 0.84)',
          position: 'relative',
          pointerEvents: 'auto',
        }}
      >
        <canvas
          ref={canvasRef}
          width={backingSize}
          height={backingSize}
          style={{
            display: 'block',
            width: compact ? '104px' : 'clamp(132px, 18vw, 192px)',
            height: compact ? '104px' : 'clamp(132px, 18vw, 192px)',
            borderRadius: compact ? '7px' : '8px',
          }}
        />
        {!compact && (
          <span
            style={{
              position: 'absolute',
              bottom: '7px',
              left: '9px',
              fontSize: '9px',
              fontWeight: 800,
              letterSpacing: '0.08em',
              color: 'rgba(226, 232, 240, 0.72)',
              pointerEvents: 'none',
              textShadow: '0 1px 3px rgba(0,0,0,0.95)',
            }}
          >
            {biome.name.toUpperCase()}
          </span>
        )}
      </div>

      {/* Ultra-compact 1-line color key (hidden on portrait to keep top bar clean) */}
      {!compact && (
        <div
          className="glass-panel"
          style={{
            padding: '3px 8px',
            borderRadius: '999px',
            fontSize: '9.5px',
            fontWeight: 700,
            color: '#cbd5e1',
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            background: 'rgba(7, 11, 24, 0.82)',
            borderColor: 'rgba(148, 163, 184, 0.22)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '999px', background: '#22c55e' }} />
            <span style={{ width: '6px', height: '6px', borderRadius: '999px', background: '#facc15' }} />
            <span style={{ width: '6px', height: '6px', borderRadius: '999px', background: '#22d3ee' }} />
            Good Towers
          </span>
          <span style={{ color: '#64748b' }}>•</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#fda4af' }}>
            <span
              style={{
                width: 0,
                height: 0,
                borderLeft: '4px solid transparent',
                borderRight: '4px solid transparent',
                borderBottom: '7px solid #ff2a3c',
              }}
            />
            Mini-Boss
          </span>
        </div>
      )}
    </div>
  );
};
