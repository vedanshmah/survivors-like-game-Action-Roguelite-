import * as THREE from 'three';

export type WorldCalloutKind =
  | 'crystal'
  | 'speed_pad'
  | 'magnet'
  | 'tower_heal'
  | 'tower_power'
  | 'tower_shield'
  | 'tower_miniboss'
  | 'tower_locked';

interface CalloutPreset {
  texture: THREE.CanvasTexture | null;
  material: THREE.SpriteMaterial;
  scaleX: number;
  scaleY: number;
}

function createBadgeTexture(
  text: string,
  borderHex: string,
  textHex: string,
  bgRgba = 'rgba(9, 13, 30, 0.9)'
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const pad = 12;
  const w = canvas.width - pad * 2;
  const h = canvas.height - pad * 2;
  const r = h / 2;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Pill background
  ctx.beginPath();
  ctx.moveTo(pad + r, pad);
  ctx.lineTo(pad + w - r, pad);
  ctx.arc(pad + w - r, pad + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(pad + r, pad + h);
  ctx.arc(pad + r, pad + r, r, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.closePath();

  ctx.fillStyle = bgRgba;
  ctx.fill();

  ctx.lineWidth = 6;
  ctx.strokeStyle = borderHex;
  ctx.stroke();

  ctx.font = '800 42px system-ui, -apple-system, Segoe UI, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = textHex;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pooled world-space proximity label sprites using pre-baked CanvasTextures.
 * Zero per-frame allocations and zero React state updates.
 */
export class WorldCalloutPool {
  private readonly sprites: THREE.Sprite[] = [];
  private readonly presets: Record<WorldCalloutKind, CalloutPreset>;
  private activeCount = 0;
  private readonly chargeSprite: THREE.Sprite;
  private readonly chargeCanvas: HTMLCanvasElement | null = null;
  private readonly chargeCtx: CanvasRenderingContext2D | null = null;
  private readonly chargeTexture: THREE.CanvasTexture | null = null;
  private readonly chargeMaterial: THREE.SpriteMaterial;
  private lastChargePct = -1;
  private lastChargeColor = '';
  private chargeShownThisFrame = false;

  constructor(private readonly scene: THREE.Scene, capacity = 16) {
    const makePreset = (
      text: string,
      borderHex: string,
      textHex: string,
      scaleX: number,
      scaleY: number
    ): CalloutPreset => {
      const texture = createBadgeTexture(text, borderHex, textHex);
      const material = new THREE.SpriteMaterial({
        ...(texture ? { map: texture } : { color: borderHex }),
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      return { texture, material, scaleX, scaleY };
    };

    this.presets = {
      crystal: makePreset('[DASH] DETONATE', '#fb923c', '#fde68a', 4.3, 1.08),
      speed_pad: makePreset('SPEED BOOST', '#38bdf8', '#e0f2fe', 3.7, 0.92),
      magnet: makePreset('XP MAGNET', '#22d3ee', '#cffafe', 3.4, 0.86),
      tower_heal: makePreset('HEAL TOWER — STAND TO CHARGE', '#22c55e', '#dcfce7', 6.4, 1.08),
      tower_power: makePreset('POWER TOWER — STAND TO CHARGE', '#facc15', '#fef9c3', 6.5, 1.08),
      tower_shield: makePreset('SHIELD TOWER — STAND TO CHARGE', '#22d3ee', '#cffafe', 6.6, 1.08),
      tower_miniboss: makePreset('MINI-BOSS TOWER — HIGH REWARD', '#f97316', '#ffedd5', 6.6, 1.08),
      tower_locked: makePreset('BOSS ACTIVE — TOWER LOCKED', '#ff2a3c', '#fecdd3', 6.1, 1.04),
    };

    for (let i = 0; i < capacity; i++) {
      const sprite = new THREE.Sprite(this.presets.crystal.material);
      sprite.visible = false;
      sprite.renderOrder = 25;
      sprite.frustumCulled = false;
      scene.add(sprite);
      this.sprites.push(sprite);
    }

    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      this.chargeCanvas = c;
      this.chargeCtx = c.getContext('2d');
      this.chargeTexture = new THREE.CanvasTexture(c);
      this.chargeTexture.colorSpace = THREE.SRGBColorSpace;
    }
    this.chargeMaterial = new THREE.SpriteMaterial({
      ...(this.chargeTexture ? { map: this.chargeTexture } : { color: '#ffffff' }),
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.chargeSprite = new THREE.Sprite(this.chargeMaterial);
    this.chargeSprite.visible = false;
    this.chargeSprite.renderOrder = 26;
    this.chargeSprite.frustumCulled = false;
    scene.add(this.chargeSprite);
  }

  beginFrame(): void {
    this.activeCount = 0;
    this.chargeShownThisFrame = false;
  }

  showCharging(pct: number, borderHex: string, x: number, y: number, z: number): void {
    const rounded = Math.max(0, Math.min(100, Math.round(pct)));
    if (
      (rounded !== this.lastChargePct || borderHex !== this.lastChargeColor) &&
      this.chargeCanvas &&
      this.chargeCtx &&
      this.chargeTexture
    ) {
      this.lastChargePct = rounded;
      this.lastChargeColor = borderHex;
      const ctx = this.chargeCtx;
      const w = this.chargeCanvas.width;
      const h = this.chargeCanvas.height;
      const pad = 12;
      const pw = w - pad * 2;
      const ph = h - pad * 2;
      const r = ph / 2;

      ctx.clearRect(0, 0, w, h);
      ctx.beginPath();
      ctx.moveTo(pad + r, pad);
      ctx.lineTo(pad + pw - r, pad);
      ctx.arc(pad + pw - r, pad + r, r, -Math.PI / 2, Math.PI / 2);
      ctx.lineTo(pad + r, pad + ph);
      ctx.arc(pad + r, pad + r, r, Math.PI / 2, (Math.PI * 3) / 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(9, 13, 30, 0.94)';
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = borderHex;
      ctx.stroke();

      ctx.font = '900 46px system-ui, -apple-system, Segoe UI, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`CHARGING ${rounded}%`, w / 2, h / 2 + 2);
      this.chargeTexture.needsUpdate = true;
    }
    this.chargeSprite.position.set(x, y, z);
    this.chargeSprite.scale.set(5.2, 1.15, 1);
    this.chargeSprite.visible = true;
    this.chargeShownThisFrame = true;
  }

  show(kind: WorldCalloutKind, x: number, y: number, z: number): void {
    if (this.activeCount >= this.sprites.length) return;
    const preset = this.presets[kind];
    const sprite = this.sprites[this.activeCount++];
    if (sprite.material !== preset.material) {
      sprite.material = preset.material;
    }
    sprite.position.set(x, y, z);
    sprite.scale.set(preset.scaleX, preset.scaleY, 1);
    sprite.visible = true;
  }

  endFrame(): void {
    for (let i = this.activeCount; i < this.sprites.length; i++) {
      this.sprites[i].visible = false;
    }
    if (!this.chargeShownThisFrame) {
      this.chargeSprite.visible = false;
    }
  }

  clear(): void {
    this.activeCount = 0;
    this.chargeShownThisFrame = false;
    this.chargeSprite.visible = false;
    for (let i = 0; i < this.sprites.length; i++) {
      this.sprites[i].visible = false;
    }
  }

  dispose(): void {
    this.clear();
    this.scene.remove(this.chargeSprite);
    this.chargeTexture?.dispose();
    this.chargeMaterial.dispose();
    for (const s of this.sprites) {
      this.scene.remove(s);
    }
    for (const kind of Object.keys(this.presets) as WorldCalloutKind[]) {
      const p = this.presets[kind];
      p.texture?.dispose();
      p.material.dispose();
    }
  }
}
