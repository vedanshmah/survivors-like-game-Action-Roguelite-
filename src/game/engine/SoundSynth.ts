/**
 * Lightweight procedural Web Audio synthesizer for crisp combat feedback
 * without needing external audio asset files.
 */
class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlay: Record<string, number> = {};

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
  }

  /**
   * Unlocks Web Audio on the very first touch/pointerdown gesture for iOS Safari & Android Chrome.
   */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignore AudioContext start errors
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  private throttled(key: string, minMs: number): boolean {
    const now = performance.now();
    if (now - (this.lastPlay[key] || 0) < minMs) return true;
    this.lastPlay[key] = now;
    return false;
  }

  playHit(isCrit = false): void {
    if (this.throttled(isCrit ? 'crit' : 'hit', isCrit ? 45 : 38)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isCrit ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isCrit ? 520 : 240 + Math.random() * 60, now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 170 : 90, now + 0.065);

    gain.gain.setValueAtTime(isCrit ? 0.09 : 0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  playShoot(): void {
    if (this.throttled('shoot', 70)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.06);
    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playLightning(): void {
    if (this.throttled('zap', 120)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.11);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.125);
  }

  playExplosion(): void {
    if (this.throttled('boom', 90)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.22);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playXp(pitchBoost = 0): void {
    if (this.throttled('xp', 32)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 660 + Math.min(480, pitchBoost * 24);
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.28, now + 0.05);
    gain.gain.setValueAtTime(0.038, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playLevelUp(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const now = ctx.currentTime;
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.065;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  playPlayerHurt(): void {
    if (this.throttled('hurt', 160)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.16);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playDash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(740, now + 0.09);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  playBossHorn(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const subOsc = ctx.createOscillator();
    const harmOsc = ctx.createOscillator();
    const gain = ctx.createGain();

    subOsc.type = 'sawtooth';
    harmOsc.type = 'triangle';
    subOsc.frequency.setValueAtTime(84, now);
    subOsc.frequency.exponentialRampToValueAtTime(56, now + 0.9);
    harmOsc.frequency.setValueAtTime(126, now);
    harmOsc.frequency.exponentialRampToValueAtTime(84, now + 0.9);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.14);
    gain.gain.setValueAtTime(0.14, now + 0.55);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.05);

    subOsc.connect(gain);
    harmOsc.connect(gain);
    gain.connect(ctx.destination);
    subOsc.start(now);
    harmOsc.start(now);
    subOsc.stop(now + 1.08);
    harmOsc.stop(now + 1.08);
  }

  playBossEnrage(isBerserk: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (isBerserk) {
      // Urgent twin-pulse roar + siren overdrive for <=10% Berserk
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.16;
        const o1 = ctx.createOscillator();
        const o2 = ctx.createOscillator();
        const g = ctx.createGain();
        o1.type = 'sawtooth';
        o2.type = 'square';
        o1.frequency.setValueAtTime(140 + i * 45, t);
        o1.frequency.exponentialRampToValueAtTime(62, t + 0.34);
        o2.frequency.setValueAtTime(280 + i * 90, t);
        o2.frequency.exponentialRampToValueAtTime(124, t + 0.32);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.15, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
        o1.connect(g);
        o2.connect(g);
        g.connect(ctx.destination);
        o1.start(t);
        o2.start(t);
        o1.stop(t + 0.4);
        o2.stop(t + 0.4);
      }
      return;
    }

    // Angry low snarl stinger for <=50% Enraged
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(135, now);
    o.frequency.exponentialRampToValueAtTime(72, now + 0.42);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.13, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(now);
    o.stop(now + 0.46);
  }

  playTowerChargeTick(progressRatio: number): void {
    if (!this.throttled('towerTick', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const baseFreq = 360 + Math.max(0, Math.min(1, progressRatio)) * 520;
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.15, now + 0.055);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  playTowerActivate(isMiniBoss: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (isMiniBoss) {
      const o1 = ctx.createOscillator();
      const o2 = ctx.createOscillator();
      const g = ctx.createGain();
      o1.type = 'sawtooth';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(110, now);
      o1.frequency.exponentialRampToValueAtTime(73, now + 0.55);
      o2.frequency.setValueAtTime(165, now);
      o2.frequency.exponentialRampToValueAtTime(110, now + 0.55);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      o1.connect(g);
      o2.connect(g);
      g.connect(ctx.destination);
      o1.start(now);
      o2.start(now);
      o1.stop(now + 0.62);
      o2.stop(now + 0.62);
      return;
    }

    const notes = [523.25, 659.25, 783.99];
    for (let i = 0; i < notes.length; i++) {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  playFireWhoosh(): void {
    if (!this.throttled('fireWhoosh', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const harm = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    harm.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.22);
    harm.frequency.setValueAtTime(420, now);
    harm.frequency.exponentialRampToValueAtTime(125, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    harm.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.25);
    harm.stop(now + 0.25);
  }

  playIceCrack(): void {
    if (!this.throttled('iceCrack', 180)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const hi = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    hi.type = 'sine';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.11);
    hi.frequency.setValueAtTime(2800, now);
    hi.frequency.exponentialRampToValueAtTime(1180, now + 0.09);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    hi.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    hi.start(now);
    osc.stop(now + 0.14);
    hi.stop(now + 0.14);
  }

  playIceFreeze(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freqs = [1180, 1760, 420];
    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 2 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(freqs[i], now);
      osc.frequency.exponentialRampToValueAtTime(freqs[i] * 0.65, now + 0.34);
      gain.gain.setValueAtTime(i === 2 ? 0.09 : 0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.38);
    }
  }
}

export const soundSynth = new SoundSynth();
