import { useEffect, useState } from 'react';

export type ControlInputMode = 'mouse' | 'touch';

export interface ResponsiveControlState {
  isPortrait: boolean;
  inputMode: ControlInputMode;
  isTouchMode: boolean;
  viewportWidth: number;
  viewportHeight: number;
  isCompactViewport: boolean;
}

function readViewport(): { width: number; height: number; isPortrait: boolean } {
  if (typeof window === 'undefined') {
    return { width: 1280, height: 720, isPortrait: false };
  }
  const vv = window.visualViewport;
  const width = Math.round(vv?.width || window.innerWidth || 1280);
  const height = Math.round(vv?.height || window.innerHeight || 720);
  return {
    width,
    height,
    isPortrait: height > width,
  };
}

function readInitialInputMode(): ControlInputMode {
  if (typeof window === 'undefined') return 'mouse';
  try {
    return window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
  } catch {
    return 'mouse';
  }
}

/**
 * Tracks live screen orientation (`isPortrait`) and live pointer mode (`'mouse' | 'touch'`)
 * cleanly with zero user prompt popup. Touchscreen laptops using a mouse stay in `'mouse'`
 * mode, while phone touches switch immediately to `'touch'`.
 */
export function useResponsiveControls(): ResponsiveControlState {
  const [vp, setVp] = useState(readViewport);
  const [inputMode, setInputMode] = useState<ControlInputMode>(readInitialInputMode);

  useEffect(() => {
    const syncViewport = () => {
      const next = readViewport();
      setVp((prev) =>
        prev.width === next.width && prev.height === next.height && prev.isPortrait === next.isPortrait
          ? prev
          : next
      );
    };

    const onPointerEvent = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setInputMode((prev) => (prev === 'touch' ? prev : 'touch'));
      } else if (e.pointerType === 'mouse') {
        setInputMode((prev) => (prev === 'mouse' ? prev : 'mouse'));
      }
    };

    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.addEventListener('pointerdown', onPointerEvent, { passive: true });
    window.addEventListener('pointermove', onPointerEvent, { passive: true });

    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.removeEventListener('pointerdown', onPointerEvent);
      window.removeEventListener('pointermove', onPointerEvent);
    };
  }, []);

  return {
    isPortrait: vp.isPortrait,
    inputMode,
    isTouchMode: inputMode === 'touch',
    viewportWidth: vp.width,
    viewportHeight: vp.height,
    isCompactViewport: vp.width <= 768 || inputMode === 'touch',
  };
}
