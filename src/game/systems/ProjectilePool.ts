import * as THREE from 'three';
import { WeaponId } from '../types';
import { ARENA_HALF_SIZE, ArenaObstacle } from '../world/ArenaWorld';
import { COMBAT_BALANCE_CAPS } from './CombatPipeline';
import { EnemyEntity } from './EnemyPool';

export type ProjectileKind = 'bolt' | 'needle' | 'meteor';

export interface PlayerProjectile {
  active: boolean;
  kind: ProjectileKind;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  damage: number;
  critChance: number;
  critMult: number;
  knockback: number;
  pierce: number;
  homingStrength: number;
  target: EnemyEntity | null;
  areaRadius: number;
  dotType?: 'burn' | 'poison' | 'shock' | 'chill';
  dotDps: number;
  dotDuration: number;
  evolved: boolean;
  life: number;
  isSplitChild?: boolean;
  ricochetBouncesLeft?: number;
  hitIds: Set<number>;
}

export interface GroundHazard {
  active: boolean;
  kind: 'magma' | 'poison' | 'frost';
  weaponId: WeaponId;
  x: number;
  z: number;
  radius: number;
  dps: number;
  life: number;
  maxLife: number;
  tickTimer: number;
}

export interface SlashWave {
  active: boolean;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  yaw: number;
  currentRadius: number;
  maxRadius: number;
  age: number;
  duration: number;
  damage: number;
  critChance: number;
  critMult: number;
  knockback: number;
  applyBurn: boolean;
  burnDps: number;
  hitIds: Set<number>;
}

export interface ExpandingPulse {
  active: boolean;
  weaponId: WeaponId;
  x: number;
  z: number;
  currentRadius: number;
  maxRadius: number;
  age: number;
  duration: number;
  damage: number;
  critChance: number;
  critMult: number;
  knockback: number;
  dotDps: number;
  dotDuration: number;
  evolved: boolean;
  shatterKills: number;
  hitIds: Set<number>;
}

export interface GlaiveSlot {
  x: number;
  z: number;
  evolved: boolean;
  scale: number;
}

const MAX_PROJ = 240;
const MAX_GLAIVES = 10;
const MAX_HAZARDS = 24;
const MAX_PULSES = 8;
const MAX_SLASHES = 8;

export class ProjectilePool {
  readonly projectiles: PlayerProjectile[] = [];
  readonly hazards: GroundHazard[] = [];
  readonly pulses: ExpandingPulse[] = [];
  readonly slashes: SlashWave[] = [];

  private readonly boltMesh: THREE.InstancedMesh;
  private readonly evolvedGlowMesh: THREE.InstancedMesh;
  private readonly meteorMesh: THREE.InstancedMesh;
  private readonly glaiveMesh: THREE.InstancedMesh;
  private readonly hazardMesh: THREE.InstancedMesh;
  private readonly hazardBorderMesh: THREE.InstancedMesh;
  private readonly pulseMesh: THREE.InstancedMesh;
  private readonly slashMesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private projCursor = 0;
  private pulseCursor = 0;
  private slashCursor = 0;

  constructor(scene: THREE.Scene) {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color('#ffffff');

    // Bolts & Needles
    const boltGeo = new THREE.OctahedronGeometry(0.24, 0);
    boltGeo.scale(0.85, 0.85, 1.85);
    const boltMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.boltMesh = new THREE.InstancedMesh(boltGeo, boltMat, MAX_PROJ);
    this.boltMesh.frustumCulled = false;
    this.boltMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.boltMesh);

    // Evolved Outer Plasma Aura for Astral Barrage & Plague Swarm
    const glowGeo = new THREE.OctahedronGeometry(0.36, 0);
    glowGeo.scale(1.15, 1.15, 2.2);
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.evolvedGlowMesh = new THREE.InstancedMesh(glowGeo, glowMat, MAX_PROJ);
    this.evolvedGlowMesh.frustumCulled = false;
    this.evolvedGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.evolvedGlowMesh);

    // Meteors
    const metGeo = new THREE.DodecahedronGeometry(0.56, 0);
    const metMat = new THREE.MeshStandardMaterial({
      color: '#fb7185',
      emissive: '#f97316',
      emissiveIntensity: 1.15,
      flatShading: true,
    });
    this.meteorMesh = new THREE.InstancedMesh(metGeo, metMat, MAX_PROJ);
    this.meteorMesh.frustumCulled = false;
    this.meteorMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(this.meteorMesh);

    for (let i = 0; i < MAX_PROJ; i++) {
      this.boltMesh.setMatrixAt(i, zero);
      this.boltMesh.setColorAt(i, white);
      this.evolvedGlowMesh.setMatrixAt(i, zero);
      this.evolvedGlowMesh.setColorAt(i, white);
      this.meteorMesh.setMatrixAt(i, zero);
      this.meteorMesh.setColorAt(i, white);
      this.projectiles.push({
        active: false,
        kind: 'bolt',
        weaponId: 'arcane_bolts',
        x: 0,
        y: 1,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        damage: 10,
        critChance: 0.1,
        critMult: 1.8,
        knockback: 4,
        pierce: 1,
        homingStrength: 0,
        target: null,
        areaRadius: 2,
        dotDps: 0,
        dotDuration: 0,
        evolved: false,
        life: 0,
        hitIds: new Set<number>(),
      });
    }

    // Orbiting Solar Glaives
    const glaiveGeo = new THREE.OctahedronGeometry(0.58, 0);
    glaiveGeo.scale(1.5, 0.24, 1.5);
    const glaiveMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
      flatShading: true,
    });
    this.glaiveMesh = new THREE.InstancedMesh(glaiveGeo, glaiveMat, MAX_GLAIVES);
    this.glaiveMesh.frustumCulled = false;
    this.glaiveMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_GLAIVES; i++) {
      this.glaiveMesh.setMatrixAt(i, zero);
      this.glaiveMesh.setColorAt(i, white);
    }
    scene.add(this.glaiveMesh);

    // Ground Hazard Zones (Magma / Poison pools) + Crisp Outer Border Rings
    const hazGeo = new THREE.CircleGeometry(1, 20);
    hazGeo.rotateX(-Math.PI / 2);
    const hazMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.hazardMesh = new THREE.InstancedMesh(hazGeo, hazMat, MAX_HAZARDS);
    this.hazardMesh.frustumCulled = false;
    this.hazardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const borderGeo = new THREE.RingGeometry(0.92, 1.0, 24);
    borderGeo.rotateX(-Math.PI / 2);
    const borderMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.hazardBorderMesh = new THREE.InstancedMesh(borderGeo, borderMat, MAX_HAZARDS);
    this.hazardBorderMesh.frustumCulled = false;
    this.hazardBorderMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < MAX_HAZARDS; i++) {
      this.hazardMesh.setMatrixAt(i, zero);
      this.hazardMesh.setColorAt(i, white);
      this.hazardBorderMesh.setMatrixAt(i, zero);
      this.hazardBorderMesh.setColorAt(i, white);
      this.hazards.push({
        active: false,
        kind: 'magma',
        weaponId: 'meteor_mortar',
        x: 0,
        z: 0,
        radius: 2.5,
        dps: 12,
        life: 0,
        maxLife: 3,
        tickTimer: 0,
      });
    }
    scene.add(this.hazardMesh);
    scene.add(this.hazardBorderMesh);

    // Pooled Expanding Frost Pulses (Cryo Pulse -> Glacial Sanctum)
    const pulseGeo = new THREE.RingGeometry(0.8, 1.0, 32);
    pulseGeo.rotateX(-Math.PI / 2);
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.pulseMesh = new THREE.InstancedMesh(pulseGeo, pulseMat, MAX_PULSES);
    this.pulseMesh.frustumCulled = false;
    this.pulseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_PULSES; i++) {
      this.pulseMesh.setMatrixAt(i, zero);
      this.pulseMesh.setColorAt(i, white);
      this.pulses.push({
        active: false,
        weaponId: 'frost_nova',
        x: 0,
        z: 0,
        currentRadius: 0.5,
        maxRadius: 7.5,
        age: 0,
        duration: 0.38,
        damage: 24,
        critChance: 0.1,
        critMult: 1.85,
        knockback: 6.5,
        dotDps: 6,
        dotDuration: 3.0,
        evolved: false,
        shatterKills: 0,
        hitIds: new Set<number>(),
      });
    }
    scene.add(this.pulseMesh);

    // Pooled Brawler Wide Energy Slash Waves (Forward 100° Crescent Arcs)
    const slashGeo = new THREE.RingGeometry(0.68, 1.0, 22, 1, -Math.PI * 0.28, Math.PI * 0.56);
    slashGeo.rotateX(-Math.PI / 2);
    const slashMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.slashMesh = new THREE.InstancedMesh(slashGeo, slashMat, MAX_SLASHES);
    this.slashMesh.frustumCulled = false;
    this.slashMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < MAX_SLASHES; i++) {
      this.slashMesh.setMatrixAt(i, zero);
      this.slashes.push({
        active: false,
        x: 0,
        z: 0,
        dirX: 0,
        dirZ: 1,
        yaw: 0,
        currentRadius: 1.2,
        maxRadius: 7.6,
        age: 0,
        duration: 0.32,
        damage: 32,
        critChance: 0.1,
        critMult: 1.8,
        knockback: 10,
        applyBurn: false,
        burnDps: 0,
        hitIds: new Set<number>(),
      });
    }
    scene.add(this.slashMesh);
  }

  spawnProjectile(opts: Omit<PlayerProjectile, 'active' | 'hitIds'>): void {
    const p = this.projectiles[this.projCursor];
    const idx = this.projCursor;
    this.projCursor = (this.projCursor + 1) % this.projectiles.length;

    p.active = true;
    p.kind = opts.kind;
    p.weaponId = opts.weaponId;
    p.x = opts.x;
    p.y = opts.y;
    p.z = opts.z;
    p.vx = opts.vx;
    p.vy = opts.vy;
    p.vz = opts.vz;
    p.damage = opts.damage;
    p.critChance = opts.critChance;
    p.critMult = opts.critMult;
    p.knockback = opts.knockback;
    p.pierce = opts.pierce;
    p.homingStrength = opts.homingStrength;
    p.target = opts.target;
    p.areaRadius = opts.areaRadius;
    p.dotType = opts.dotType;
    p.dotDps = opts.dotDps;
    p.dotDuration = opts.dotDuration;
    p.evolved = opts.evolved;
    p.life = opts.life;
    p.isSplitChild = opts.isSplitChild ?? false;
    p.ricochetBouncesLeft = opts.ricochetBouncesLeft ?? 0;
    p.hitIds.clear();

    if (p.kind === 'needle') {
      this.color.set(p.evolved ? '#bef264' : '#4ade80');
      this.boltMesh.setColorAt(idx, this.color);
      this.evolvedGlowMesh.setColorAt(idx, this.color);
      if (this.boltMesh.instanceColor) this.boltMesh.instanceColor.needsUpdate = true;
      if (this.evolvedGlowMesh.instanceColor) this.evolvedGlowMesh.instanceColor.needsUpdate = true;
    } else if (p.kind === 'bolt') {
      this.color.set(p.evolved ? '#f0abfc' : '#38bdf8');
      this.boltMesh.setColorAt(idx, this.color);
      this.evolvedGlowMesh.setColorAt(idx, this.color);
      if (this.boltMesh.instanceColor) this.boltMesh.instanceColor.needsUpdate = true;
      if (this.evolvedGlowMesh.instanceColor) this.evolvedGlowMesh.instanceColor.needsUpdate = true;
    } else if (p.kind === 'meteor') {
      this.color.set(p.evolved ? '#fde047' : '#ffffff');
      this.meteorMesh.setColorAt(idx, this.color);
      if (this.meteorMesh.instanceColor) this.meteorMesh.instanceColor.needsUpdate = true;
    }
  }

  spawnPulse(opts: Omit<ExpandingPulse, 'active' | 'currentRadius' | 'age' | 'shatterKills' | 'hitIds'>): void {
    const idx = this.pulseCursor;
    this.pulseCursor = (this.pulseCursor + 1) % this.pulses.length;
    const pulse = this.pulses[idx];
    pulse.active = true;
    pulse.weaponId = opts.weaponId;
    pulse.x = opts.x;
    pulse.z = opts.z;
    pulse.currentRadius = 0.6;
    pulse.maxRadius = opts.maxRadius;
    pulse.age = 0;
    pulse.duration = opts.duration;
    pulse.damage = opts.damage;
    pulse.critChance = opts.critChance;
    pulse.critMult = opts.critMult;
    pulse.knockback = opts.knockback;
    pulse.dotDps = opts.dotDps;
    pulse.dotDuration = opts.dotDuration;
    pulse.evolved = opts.evolved;
    pulse.shatterKills = 0;
    pulse.hitIds.clear();

    this.color.set(opts.evolved ? '#a5f3fc' : '#22d3ee');
    this.pulseMesh.setColorAt(idx, this.color);
    if (this.pulseMesh.instanceColor) this.pulseMesh.instanceColor.needsUpdate = true;
  }

  spawnSlash(opts: Omit<SlashWave, 'active' | 'currentRadius' | 'age' | 'hitIds'>): void {
    const idx = this.slashCursor;
    this.slashCursor = (this.slashCursor + 1) % this.slashes.length;
    const sw = this.slashes[idx];
    sw.active = true;
    sw.x = opts.x;
    sw.z = opts.z;
    sw.dirX = opts.dirX;
    sw.dirZ = opts.dirZ;
    sw.yaw = opts.yaw;
    sw.currentRadius = 1.2;
    sw.maxRadius = opts.maxRadius;
    sw.age = 0;
    sw.duration = opts.duration;
    sw.damage = opts.damage;
    sw.critChance = opts.critChance;
    sw.critMult = opts.critMult;
    sw.knockback = opts.knockback;
    sw.applyBurn = opts.applyBurn;
    sw.burnDps = opts.burnDps;
    sw.hitIds.clear();
  }

  /**
   * Spawns a ground hazard while pushing it clear of obstacles and enforcing
   * active caps (recycling the oldest hazard of the same kind first).
   */
  spawnHazard(
    kind: 'magma' | 'poison' | 'frost',
    weaponId: WeaponId,
    x: number,
    z: number,
    radius: number,
    dps: number,
    duration: number,
    obstacles: ArenaObstacle[] = []
  ): void {
    const maxOfKind =
      kind === 'magma'
        ? COMBAT_BALANCE_CAPS.maxMagmaCraters
        : kind === 'frost'
          ? COMBAT_BALANCE_CAPS.maxFrostZones
          : COMBAT_BALANCE_CAPS.maxPoisonClouds;

    // Nudge center out of any obstacle so crater/cloud isn't hidden inside a pillar
    let hx = x;
    let hz = z;
    for (let o = 0; o < obstacles.length; o++) {
      const obs = obstacles[o];
      const dx = hx - obs.x;
      const dz = hz - obs.z;
      const minClear = obs.radius + 0.55;
      const dSq = dx * dx + dz * dz;
      if (dSq < minClear * minClear) {
        const d = Math.sqrt(dSq) || 0.001;
        hx = obs.x + (dx / d) * minClear;
        hz = obs.z + (dz / d) * minClear;
      }
    }
    const limit = ARENA_HALF_SIZE - 1.5;
    hx = Math.max(-limit, Math.min(limit, hx));
    hz = Math.max(-limit, Math.min(limit, hz));

    // Count active of kind and track oldest slot + free slot
    let activeOfKind = 0;
    let oldestIdx = -1;
    let oldestLife = Infinity;
    let freeIdx = -1;

    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) {
        if (freeIdx === -1) freeIdx = i;
        continue;
      }
      if (h.kind === kind) {
        activeOfKind++;
        if (h.life < oldestLife) {
          oldestLife = h.life;
          oldestIdx = i;
        }
      }
    }

    const idx =
      activeOfKind >= maxOfKind && oldestIdx !== -1
        ? oldestIdx
        : freeIdx !== -1
          ? freeIdx
          : oldestIdx !== -1
            ? oldestIdx
            : 0;

    const h = this.hazards[idx];
    h.active = true;
    h.kind = kind;
    h.weaponId = weaponId;
    h.x = hx;
    h.z = hz;
    h.radius = radius;
    h.dps = dps;
    h.life = duration;
    h.maxLife = duration;
    h.tickTimer = 0.2;

    this.color.set(kind === 'magma' ? '#f97316' : kind === 'frost' ? '#38bdf8' : '#4ade80');
    this.hazardMesh.setColorAt(idx, this.color);
    this.color.set(kind === 'magma' ? '#fb7185' : kind === 'frost' ? '#bae6fd' : '#a3e635');
    this.hazardBorderMesh.setColorAt(idx, this.color);
    if (this.hazardMesh.instanceColor) this.hazardMesh.instanceColor.needsUpdate = true;
    if (this.hazardBorderMesh.instanceColor) this.hazardBorderMesh.instanceColor.needsUpdate = true;
  }

  updateGlaives(positions: GlaiveSlot[], count: number, spinAngle: number): void {
    const d = this.dummy;
    const clamped = Math.min(MAX_GLAIVES, count);
    for (let i = 0; i < MAX_GLAIVES; i++) {
      if (i < clamped) {
        const g = positions[i];
        d.position.set(g.x, 1.05, g.z);
        d.rotation.set(0, spinAngle * 3.5 + i, 0);
        d.scale.set(g.scale, g.scale, g.scale);
        d.updateMatrix();
        this.glaiveMesh.setMatrixAt(i, d.matrix);
        this.color.set(g.evolved ? '#fb7185' : '#fbbf24');
        this.glaiveMesh.setColorAt(i, this.color);
      } else {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.glaiveMesh.setMatrixAt(i, d.matrix);
      }
    }
    this.glaiveMesh.instanceMatrix.needsUpdate = true;
    if (this.glaiveMesh.instanceColor) this.glaiveMesh.instanceColor.needsUpdate = true;
  }

  syncRenderMatrices(time: number): void {
    const d = this.dummy;
    for (let i = 0; i < this.projectiles.length; i++) {
      const p = this.projectiles[i];
      if (!p.active) {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.boltMesh.setMatrixAt(i, d.matrix);
        this.evolvedGlowMesh.setMatrixAt(i, d.matrix);
        this.meteorMesh.setMatrixAt(i, d.matrix);
        continue;
      }

      if (p.kind === 'meteor') {
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(time * 6 + i, time * 4, 0);
        const s = p.evolved ? 1.32 : 1.0;
        d.scale.set(s, s, s);
        d.updateMatrix();
        this.meteorMesh.setMatrixAt(i, d.matrix);

        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.boltMesh.setMatrixAt(i, d.matrix);
        this.evolvedGlowMesh.setMatrixAt(i, d.matrix);
      } else {
        const yaw = Math.atan2(p.vx, p.vz);
        d.position.set(p.x, p.y, p.z);
        d.rotation.set(0, yaw, 0);
        const s = p.evolved ? 1.3 : 1.0;
        const zStretch = p.kind === 'needle' ? s * 1.45 : s;
        d.scale.set(s, s, zStretch);
        d.updateMatrix();
        this.boltMesh.setMatrixAt(i, d.matrix);

        if (p.evolved) {
          d.scale.set(s * 1.28, s * 1.28, zStretch * 1.22);
          d.updateMatrix();
          this.evolvedGlowMesh.setMatrixAt(i, d.matrix);
        } else {
          d.scale.set(0, 0, 0);
          d.updateMatrix();
          this.evolvedGlowMesh.setMatrixAt(i, d.matrix);
        }

        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.meteorMesh.setMatrixAt(i, d.matrix);
      }
    }
    this.boltMesh.instanceMatrix.needsUpdate = true;
    this.evolvedGlowMesh.instanceMatrix.needsUpdate = true;
    this.meteorMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.active) {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.hazardMesh.setMatrixAt(i, d.matrix);
        this.hazardBorderMesh.setMatrixAt(i, d.matrix);
        continue;
      }
      const fade = Math.min(1, h.life / 0.6);
      const r = h.radius * fade;
      d.position.set(h.x, 0.06, h.z);
      d.rotation.set(0, 0, 0);
      d.scale.set(r, 1, r);
      d.updateMatrix();
      this.hazardMesh.setMatrixAt(i, d.matrix);

      d.position.set(h.x, 0.07, h.z);
      this.hazardBorderMesh.setMatrixAt(i, d.matrix);
    }
    this.hazardMesh.instanceMatrix.needsUpdate = true;
    this.hazardBorderMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.pulses.length; i++) {
      const pulse = this.pulses[i];
      if (!pulse.active) {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.pulseMesh.setMatrixAt(i, d.matrix);
        continue;
      }
      d.position.set(pulse.x, 0.16, pulse.z);
      d.rotation.set(0, 0, 0);
      const thickness = pulse.evolved ? 1.08 : 1.0;
      d.scale.set(pulse.currentRadius * thickness, 1, pulse.currentRadius * thickness);
      d.updateMatrix();
      this.pulseMesh.setMatrixAt(i, d.matrix);
    }
    this.pulseMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.slashes.length; i++) {
      const sw = this.slashes[i];
      if (!sw.active) {
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.slashMesh.setMatrixAt(i, d.matrix);
        continue;
      }
      d.position.set(sw.x, 0.72, sw.z);
      // Orient arc toward travel yaw (Three RingGeometry +X starts at angle 0)
      d.rotation.set(0, sw.yaw, 0);
      d.scale.set(sw.currentRadius, 1, sw.currentRadius);
      d.updateMatrix();
      this.slashMesh.setMatrixAt(i, d.matrix);
    }
    this.slashMesh.instanceMatrix.needsUpdate = true;
  }

  clear(): void {
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.projectiles.length; i++) {
      this.projectiles[i].active = false;
      this.projectiles[i].target = null;
      this.projectiles[i].hitIds.clear();
      this.boltMesh.setMatrixAt(i, zero);
      this.evolvedGlowMesh.setMatrixAt(i, zero);
      this.meteorMesh.setMatrixAt(i, zero);
    }
    this.boltMesh.instanceMatrix.needsUpdate = true;
    this.evolvedGlowMesh.instanceMatrix.needsUpdate = true;
    this.meteorMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < MAX_GLAIVES; i++) {
      this.glaiveMesh.setMatrixAt(i, zero);
    }
    this.glaiveMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.hazards.length; i++) {
      this.hazards[i].active = false;
      this.hazardMesh.setMatrixAt(i, zero);
      this.hazardBorderMesh.setMatrixAt(i, zero);
    }
    this.hazardMesh.instanceMatrix.needsUpdate = true;
    this.hazardBorderMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.pulses.length; i++) {
      this.pulses[i].active = false;
      this.pulses[i].hitIds.clear();
      this.pulseMesh.setMatrixAt(i, zero);
    }
    this.pulseMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < this.slashes.length; i++) {
      this.slashes[i].active = false;
      this.slashes[i].hitIds.clear();
      this.slashMesh.setMatrixAt(i, zero);
    }
    this.slashMesh.instanceMatrix.needsUpdate = true;
  }
}
