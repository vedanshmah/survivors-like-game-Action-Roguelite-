import * as THREE from 'three';

export type FloatingTextStyle =
  | 'normal'
  | 'crit'
  | 'burn'
  | 'poison'
  | 'shock'
  | 'heal'
  | 'xp'
  | 'pierce';

interface FloatingEntry {
  active: boolean;
  el: HTMLDivElement;
  wx: number;
  wy: number;
  wz: number;
  vy: number;
  vx: number;
  age: number;
  life: number;
  scaleBase: number;
}

const STYLE_COLORS: Record<FloatingTextStyle, string> = {
  normal: '#f8fafc',
  crit: '#fbbf24',
  burn: '#fb923c',
  poison: '#4ade80',
  shock: '#60a5fa',
  heal: '#34d399',
  xp: '#38bdf8',
  pierce: '#ff2a3c',
};

/**
 * Pre-allocated DOM pool for crisp floating damage numbers projected from 3D world space.
 * Avoids React re-renders and canvas text overhead while staying allocation-free.
 */
export class FloatingTextPool {
  private readonly pool: FloatingEntry[] = [];
  private readonly container: HTMLElement;
  private readonly projVec = new THREE.Vector3();
  private cursor = 0;

  constructor(container: HTMLElement, capacity = 110) {
    this.container = container;
    for (let i = 0; i < capacity; i++) {
      const el = document.createElement('div');
      el.className = 'dmg-float';
      el.style.opacity = '0';
      this.container.appendChild(el);
      this.pool.push({
        active: false,
        el,
        wx: 0,
        wy: 0,
        wz: 0,
        vy: 0,
        vx: 0,
        age: 0,
        life: 0.65,
        scaleBase: 1,
      });
    }
  }

  spawn(
    text: string,
    x: number,
    y: number,
    z: number,
    style: FloatingTextStyle = 'normal'
  ): void {
    const entry = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % this.pool.length;

    entry.active = true;
    entry.wx = x + (Math.random() - 0.5) * 0.6;
    entry.wy = y;
    entry.wz = z + (Math.random() - 0.5) * 0.4;
    entry.vy = style === 'crit' ? 3.8 : 2.7;
    entry.vx = (Math.random() - 0.5) * 0.8;
    entry.age = 0;
    entry.life = style === 'crit' ? 0.85 : 0.6;
    entry.scaleBase = style === 'crit' ? 1.38 : style === 'heal' ? 1.15 : 0.95;

    entry.el.textContent = text;
    entry.el.style.color = STYLE_COLORS[style];
    entry.el.style.fontSize = style === 'crit' ? '18px' : '14px';
    entry.el.style.zIndex = style === 'crit' ? '20' : '15';
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    const halfW = width * 0.5;
    const halfH = height * 0.5;
    const v = this.projVec;

    for (let i = 0; i < this.pool.length; i++) {
      const e = this.pool[i];
      if (!e.active) continue;

      e.age += dt;
      if (e.age >= e.life) {
        e.active = false;
        e.el.style.opacity = '0';
        e.el.style.transform = 'translate3d(-9999px, -9999px, 0)';
        continue;
      }

      e.wy += e.vy * dt;
      e.vy -= 4.2 * dt;
      e.wx += e.vx * dt;

      v.set(e.wx, e.wy, e.wz).project(camera);
      if (v.z > 1) {
        e.el.style.opacity = '0';
        continue;
      }

      const sx = v.x * halfW + halfW;
      const sy = -v.y * halfH + halfH;
      const t = e.age / e.life;
      const pop = t < 0.18 ? 0.8 + (t / 0.18) * 0.35 : 1.15 - t * 0.25;
      const scale = e.scaleBase * pop;
      const alpha = t > 0.6 ? Math.max(0, 1 - (t - 0.6) / 0.4) : 1;

      e.el.style.opacity = alpha.toFixed(2);
      e.el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -50%) scale(${scale.toFixed(2)})`;
    }
  }

  clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      const e = this.pool[i];
      e.active = false;
      e.el.style.opacity = '0';
      e.el.style.transform = 'translate3d(-9999px, -9999px, 0)';
    }
  }

  dispose(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].el.remove();
    }
  }
}
