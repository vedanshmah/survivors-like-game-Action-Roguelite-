import React, { useEffect, useRef, useState } from 'react';
import { Wind, Zap } from 'lucide-react';

interface TouchControlsOverlayProps {
  active: boolean;
  dashCooldownRemaining: number;
  dashCooldownRatio: number; // 1 = full cooldown remaining, 0 = ready
  onMoveVector: (dx: number, dz: number) => void;
  onDash: () => void;
}

interface JoyVisualState {
  originX: number;
  originY: number;
  knobDx: number;
  knobDy: number;
}

const MAX_JOY_RADIUS = 46;
const DEADZONE_RATIO = 0.1;

export const TouchControlsOverlay: React.FC<TouchControlsOverlayProps> = ({
  active,
  dashCooldownRemaining,
  dashCooldownRatio,
  onMoveVector,
  onDash,
}) => {
  const [joyState, setJoyState] = useState<JoyVisualState | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const moveCbRef = useRef(onMoveVector);
  moveCbRef.current = onMoveVector;

  useEffect(() => {
    if (!active) {
      pointerIdRef.current = null;
      setJoyState(null);
      moveCbRef.current(0, 0);
      return;
    }

    const updateStick = (clientX: number, clientY: number) => {
      const rawDx = clientX - originRef.current.x;
      const rawDy = clientY - originRef.current.y;
      const dist = Math.hypot(rawDx, rawDy);
      const clampedDist = Math.min(MAX_JOY_RADIUS, dist);
      const scale = dist > 0.001 ? clampedDist / dist : 0;
      const knobDx = rawDx * scale;
      const knobDy = rawDy * scale;
      setJoyState({
        originX: originRef.current.x,
        originY: originRef.current.y,
        knobDx,
        knobDy,
      });

      const normRatio = clampedDist / MAX_JOY_RADIUS;
      if (normRatio <= DEADZONE_RATIO || dist <= 0.001) {
        moveCbRef.current(0, 0);
      } else {
        moveCbRef.current(rawDx / dist, rawDy / dist);
      }
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      if (pointerIdRef.current === null || e.pointerId !== pointerIdRef.current) return;
      updateStick(e.clientX, e.clientY);
    };

    const clearStick = (e?: PointerEvent) => {
      if (e && pointerIdRef.current !== e.pointerId) return;
      pointerIdRef.current = null;
      setJoyState(null);
      moveCbRef.current(0, 0);
    };

    const onBlur = () => clearStick();

    window.addEventListener('pointermove', onWindowPointerMove, { passive: true });
    window.addEventListener('pointerup', clearStick);
    window.addEventListener('pointercancel', clearStick);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', clearStick);
      window.removeEventListener('pointercancel', clearStick);
      window.removeEventListener('blur', onBlur);
      pointerIdRef.current = null;
      moveCbRef.current(0, 0);
    };
  }, [active]);

  if (!active) return null;

  const dashReady = dashCooldownRemaining <= 0.02;
  const readyProgress = Math.max(0, Math.min(1, 1 - dashCooldownRatio));
  const ringR = 33;
  const ringCirc = 2 * Math.PI * ringR;
  const ringOffset = ringCirc * (1 - readyProgress);

  return (
    <>
      {/* Left/Lower Floating Virtual Joystick Capture Zone (inset >=16px from left edge to dodge OS back-swipe) */}
      <div
        className="touch-canvas-lock"
        onPointerDown={(e) => {
          if (e.pointerType === 'mouse' || pointerIdRef.current !== null) return;
          e.preventDefault();
          pointerIdRef.current = e.pointerId;
          originRef.current = { x: e.clientX, y: e.clientY };
          setJoyState({
            originX: e.clientX,
            originY: e.clientY,
            knobDx: 0,
            knobDy: 0,
          });
          onMoveVector(0, 0);
        }}
        style={{
          position: 'fixed',
          left: 'max(16px, env(safe-area-inset-left))',
          bottom: 'env(safe-area-inset-bottom)',
          width: '66vw',
          height: '62vh',
          zIndex: 25,
          pointerEvents: 'auto',
          touchAction: 'none',
        }}
      />

      {/* Subtle Idle Thumb Anchor Whisper when not dragging */}
      {!joyState && (
        <div
          style={{
            position: 'fixed',
            left: 'max(28px, calc(14px + env(safe-area-inset-left)))',
            bottom: 'max(28px, calc(16px + env(safe-area-inset-bottom)))',
            width: '86px',
            height: '86px',
            borderRadius: '999px',
            border: '1.5px dashed rgba(125, 211, 252, 0.28)',
            background: 'rgba(10, 15, 30, 0.28)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'rgba(186, 230, 253, 0.55)',
            fontSize: '10px',
            fontWeight: 800,
            letterSpacing: '0.08em',
            zIndex: 24,
            pointerEvents: 'none',
          }}
        >
          MOVE
        </div>
      )}

      {/* Active Floating Joystick Ring + Knob */}
      {joyState && (
        <div
          style={{
            position: 'fixed',
            left: `${joyState.originX}px`,
            top: `${joyState.originY}px`,
            width: `${MAX_JOY_RADIUS * 2 + 22}px`,
            height: `${MAX_JOY_RADIUS * 2 + 22}px`,
            transform: 'translate(-50%, -50%)',
            borderRadius: '999px',
            background: 'radial-gradient(circle, rgba(56, 189, 248, 0.14) 0%, rgba(10, 15, 30, 0.45) 100%)',
            border: '2px solid rgba(56, 189, 248, 0.52)',
            boxShadow: '0 0 22px rgba(56, 189, 248, 0.24)',
            zIndex: 26,
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              width: '44px',
              height: '44px',
              borderRadius: '999px',
              transform: `translate(calc(-50% + ${joyState.knobDx}px), calc(-50% + ${joyState.knobDy}px))`,
              background: 'radial-gradient(circle at 35% 35%, #bae6fd 0%, #38bdf8 65%, #0284c7 100%)',
              border: '2px solid rgba(255, 255, 255, 0.85)',
              boxShadow: '0 4px 16px rgba(56, 189, 248, 0.65)',
            }}
          />
        </div>
      )}

      {/* Dedicated Bottom-Right Thumb Dash Button (fires immediately on pointerdown, multi-touch safe) */}
      <button
        type="button"
        aria-label="Dash"
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          onDash();
        }}
        style={{
          position: 'fixed',
          right: 'max(20px, calc(12px + env(safe-area-inset-right)))',
          bottom: 'max(26px, calc(14px + env(safe-area-inset-bottom)))',
          width: '74px',
          height: '74px',
          borderRadius: '999px',
          zIndex: 28,
          pointerEvents: 'auto',
          touchAction: 'none',
          background: dashReady
            ? 'radial-gradient(circle at center, rgba(14, 165, 233, 0.42) 0%, rgba(15, 23, 42, 0.92) 100%)'
            : 'rgba(15, 23, 42, 0.86)',
          border: 'none',
          boxShadow: dashReady
            ? '0 0 26px rgba(56, 189, 248, 0.55), 0 8px 22px rgba(0, 0, 0, 0.6)'
            : '0 6px 18px rgba(0, 0, 0, 0.55)',
          opacity: dashReady ? 1 : 0.72,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '2px',
          color: dashReady ? '#e0f2fe' : '#94a3b8',
          cursor: 'pointer',
          padding: 0,
        }}
      >
        <svg
          width="74"
          height="74"
          viewBox="0 0 74 74"
          style={{ position: 'absolute', inset: 0, transform: 'rotate(-90deg)', pointerEvents: 'none' }}
        >
          <circle
            cx="37"
            cy="37"
            r={ringR}
            fill="none"
            stroke="rgba(148, 163, 184, 0.25)"
            strokeWidth="4"
          />
          <circle
            cx="37"
            cy="37"
            r={ringR}
            fill="none"
            stroke={dashReady ? '#38bdf8' : '#7dd3fc'}
            strokeWidth="4"
            strokeDasharray={ringCirc}
            strokeDashoffset={ringOffset}
            strokeLinecap="round"
          />
        </svg>
        {dashReady ? <Zap size={20} color="#38bdf8" /> : <Wind size={18} color="#94a3b8" />}
        <span className="font-mono-num" style={{ fontSize: '10px', fontWeight: 900, letterSpacing: '0.06em' }}>
          {dashReady ? 'DASH' : `${dashCooldownRemaining.toFixed(1)}s`}
        </span>
      </button>
    </>
  );
};
