import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, Mouse, Move, Pause, Play, Sparkles, Zap } from 'lucide-react';

interface ControlsIntroModalProps {
  isTouchMode?: boolean;
  onSkip: () => void;
}

const INTRO_SECONDS = 10;

export const ControlsIntroModal: React.FC<ControlsIntroModalProps> = ({
  isTouchMode = false,
  onSkip,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(INTRO_SECONDS);
  const onSkipRef = useRef(onSkip);
  onSkipRef.current = onSkip;

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0) {
      onSkipRef.current();
    }
  }, [secondsLeft]);

  const progressPct = ((INTRO_SECONDS - secondsLeft) / INTRO_SECONDS) * 100;

  const controls = isTouchMode
    ? [
        {
          icon: <Move size={18} color="#38bdf8" />,
          keyLabel: 'DRAG THUMBSTICK',
          desc: 'Touch anywhere on the bottom-left side to steer',
        },
        {
          icon: <Zap size={18} color="#fbbf24" />,
          keyLabel: 'TAP DASH BUTTON',
          desc: 'Instant dodge burst with brief invulnerability',
        },
        {
          icon: <Crosshair size={18} color="#c084fc" />,
          keyLabel: 'AUTO-SHOOT',
          desc: 'Weapons fire automatically at nearby enemies',
        },
        {
          icon: <Sparkles size={18} color="#4ade80" />,
          keyLabel: 'TAP CARDS',
          desc: 'Tap upgrade cards when you level up',
        },
        {
          icon: <Pause size={18} color="#94a3b8" />,
          keyLabel: 'TOP-RIGHT PAUSE',
          desc: 'Pause or check your items anytime',
        },
      ]
    : [
        {
          icon: <Mouse size={18} color="#38bdf8" />,
          keyLabel: 'MOVE MOUSE',
          desc: 'Your character smoothly follows your cursor',
        },
        {
          icon: <Zap size={18} color="#fbbf24" />,
          keyLabel: 'LEFT CLICK / SPACE',
          desc: 'Dash through danger with brief invulnerability',
        },
        {
          icon: <Crosshair size={18} color="#c084fc" />,
          keyLabel: 'AUTO-SHOOT',
          desc: 'Weapons fire automatically at nearby enemies',
        },
        {
          icon: <Sparkles size={18} color="#4ade80" />,
          keyLabel: 'KEYS 1 / 2 / 3',
          desc: 'Pick level-up cards and upgrades fast',
        },
        {
          icon: <Pause size={18} color="#94a3b8" />,
          keyLabel: 'ESC / P',
          desc: 'Pause or check your bonus items anytime',
        },
      ];

  return (
    <div
      className="modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 42,
        background: 'rgba(4, 7, 18, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
    >
      <div
        className="glass-panel"
        style={{
          width: 'min(480px, 94vw)',
          borderRadius: '20px',
          padding: isTouchMode ? '18px 16px' : '24px 26px',
          border: '1px solid rgba(56, 189, 248, 0.42)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: 800, color: '#38bdf8', letterSpacing: '0.14em' }}>
              HOW TO PLAY
            </div>
            <h2 className="font-display" style={{ fontSize: '24px', fontWeight: 800, color: '#f8fafc' }}>
              CONTROLS
            </h2>
          </div>
          <div
            className="font-mono-num"
            style={{
              padding: '6px 12px',
              borderRadius: '999px',
              background: 'rgba(56, 189, 248, 0.16)',
              border: '1px solid rgba(56, 189, 248, 0.45)',
              color: '#bae6fd',
              fontSize: '12px',
              fontWeight: 800,
            }}
          >
            Starting in {secondsLeft}s
          </div>
        </div>

        {/* Countdown bar */}
        <div style={{ height: '4px', borderRadius: '999px', background: 'rgba(15, 23, 42, 0.9)', overflow: 'hidden' }}>
          <div
            style={{
              width: `${progressPct}%`,
              height: '100%',
              background: 'linear-gradient(90deg, #38bdf8, #a855f7)',
              transition: 'width 0.95s linear',
            }}
          />
        </div>

        {/* Controls List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {controls.map((item) => (
            <div
              key={item.keyLabel}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '9px 12px',
                borderRadius: '11px',
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid rgba(148, 163, 184, 0.16)',
              }}
            >
              <div style={{ flexShrink: 0 }}>{item.icon}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1px' }}>
                <span className="font-mono-num" style={{ fontSize: '11.5px', fontWeight: 800, color: '#f8fafc' }}>
                  {item.keyLabel}
                </span>
                <span style={{ fontSize: '12px', color: '#94a3b8' }}>{item.desc}</span>
              </div>
            </div>
          ))}
        </div>

        <button
          onClick={onSkip}
          className="btn-primary"
          style={{
            width: '100%',
            padding: '12px 18px',
            fontSize: '14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
          }}
        >
          <Play size={16} fill="#ffffff" /> {isTouchMode ? 'Tap to Start Combat' : 'Skip & Enter Combat (Space / Enter)'}
        </button>
      </div>
    </div>
  );
};
