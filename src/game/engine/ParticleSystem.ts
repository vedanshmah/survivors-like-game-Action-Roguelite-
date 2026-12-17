import * as THREE from 'three';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  age: number;
  life: number;
  gravity: number;
  color: THREE.Color;
}

interface RingEffect {
  active: boolean;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
  maxRadius: number;
}

interface BoltSegment {
  active: boolean;
  line: THREE.Line;
  mat: THREE.LineBasicMaterial;
  age: number;
  life: number;
}

/**
 * Pooled GPU-instanced low-poly particle emitter + expanding AoE rings + chain lightning arcs.
 */
export class ParticleSystem {
  private readonly particles: Particle[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private cursor = 0;

  private readonly rings: RingEffect[] = [];
  private ringCursor = 0;

  private readonly bolts: BoltSegment[] = [];
  private boltCursor = 0;

  constructor(scene: THREE.Scene, maxParticles = 1000) {
    const geo = new THREE.OctahedronGeometry(0.18, 0);
    const mat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    this.mesh = new THREE.InstancedMesh(geo, mat, maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    const white = new THREE.Color('#ffffff');
    for (let i = 0; i < maxParticles; i++) {
      this.mesh.setMatrixAt(i, zeroMat);
      this.mesh.setColorAt(i, white);
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 1,
        age: 0,
        life: 0.5,
        gravity: 9,
        color: new THREE.Color('#ffffff'),
      });
    }
    scene.add(this.mesh);

    // Pooled AoE Ring Meshes
    const ringGeo = new THREE.RingGeometry(0.84, 1.0, 28);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 42; i++) {
      const rMat = new THREE.MeshBasicMaterial({
        color: '#38bdf8',
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const rMesh = new THREE.Mesh(ringGeo, rMat);
      rMesh.visible = false;
      scene.add(rMesh);
      this.rings.push({
        active: false,
        mesh: rMesh,
        mat: rMat,
        age: 0,
        life: 0.35,
        maxRadius: 4,
      });
    }

    // Pooled Jagged Lightning Line Segments
    for (let i = 0; i < 48; i++) {
      const bGeo = new THREE.BufferGeometry();
      const positions = new Float32Array(5 * 3); // 5 vertices per jagged arc
      bGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const bMat = new THREE.LineBasicMaterial({
        color: '#7dd3fc',
        transparent: true,
        opacity: 0,
      });
      const line = new THREE.Line(bGeo, bMat);
      line.visible = false;
      line.frustumCulled = false;
      scene.add(line);
      this.bolts.push({
        active: false,
        line,
        mat: bMat,
        age: 0,
        life: 0.16,
      });
    }
  }

  emitBurst(
    x: number,
    y: number,
    z: number,
    hexColor: string,
    count = 8,
    speed = 6,
    size = 1,
    life = 0.42,
    gravity = 12
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.particles.length;

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = Math.cos(angle) * spd;
      p.vy = (0.3 + Math.random() * 0.9) * speed * 0.65;
      p.vz = Math.sin(angle) * spd;
      p.size = size * (0.7 + Math.random() * 0.6);
      p.age = 0;
      p.life = life * (0.75 + Math.random() * 0.5);
      p.gravity = gravity;
      p.color.set(hexColor);
      this.mesh.setColorAt(this.cursor === 0 ? this.particles.length - 1 : this.cursor - 1, p.color);
    }
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  emitRing(x: number, z: number, maxRadius: number, hexColor: string, life = 0.36): void {
    const r = this.rings[this.ringCursor];
    this.ringCursor = (this.ringCursor + 1) % this.rings.length;
    r.active = true;
    r.age = 0;
    r.life = life;
    r.maxRadius = maxRadius;
    r.mat.color.set(hexColor);
    r.mat.opacity = 0.85;
    r.mesh.position.set(x, 0.14, z);
    r.mesh.scale.set(0.2, 1, 0.2);
    r.mesh.visible = true;
  }

  emitLightning(
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    hexColor = '#7dd3fc'
  ): void {
    const b = this.bolts[this.boltCursor];
    this.boltCursor = (this.boltCursor + 1) % this.bolts.length;
    b.active = true;
    b.age = 0;
    b.life = 0.16;
    b.mat.color.set(hexColor);
    b.mat.opacity = 1;

    const attr = b.line.geometry.attributes.position as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let s = 0; s < 5; s++) {
      const t = s / 4;
      const jitter = s === 0 || s === 4 ? 0 : 0.75;
      arr[s * 3] = x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter;
      arr[s * 3 + 1] = y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter * 0.6;
      arr[s * 3 + 2] = z1 + (z2 - z1) * t + (Math.random() - 0.5) * jitter;
    }
    attr.needsUpdate = true;
    b.line.visible = true;
  }

  update(dt: number): void {
    const d = this.dummy;
    let anyParticle = false;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      anyParticle = true;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        d.position.set(0, -100, 0);
        d.scale.set(0, 0, 0);
        d.updateMatrix();
        this.mesh.setMatrixAt(i, d.matrix);
        continue;
      }

      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.08) {
        p.y = 0.08;
        p.vy *= -0.35;
      }

      const scale = p.size * (1 - p.age / p.life);
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.age * 7, p.age * 5, 0);
      d.scale.set(scale, scale, scale);
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    }

    if (anyParticle) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }

    // Update AoE rings
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.life) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.age / r.life;
      const rad = 0.25 + (r.maxRadius - 0.25) * (1 - Math.pow(1 - t, 2));
      r.mesh.scale.set(rad, 1, rad);
      r.mat.opacity = (1 - t) * 0.85;
    }

    // Update Lightning segments
    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.life) {
        b.active = false;
        b.line.visible = false;
        continue;
      }
      b.mat.opacity = 1 - b.age / b.life;
    }
  }

  clear(): void {
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < this.particles.length; i++) {
      this.particles[i].active = false;
      this.mesh.setMatrixAt(i, zeroMat);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    for (const r of this.rings) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const b of this.bolts) {
      b.active = false;
      b.line.visible = false;
    }
  }
}
