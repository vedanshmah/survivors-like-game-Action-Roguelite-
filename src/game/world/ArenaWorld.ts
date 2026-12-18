import * as THREE from 'three';
import { ARENA_HALF_SIZE, ARENA_INTERACTIVE_CONFIG, BIOMES } from '../data/biomes';
import { BiomeId } from '../types';

export { ARENA_HALF_SIZE };

export interface ArenaObstacle {
  x: number;
  z: number;
  radius: number;
}

export interface ArenaWorldInstance {
  biomeId: BiomeId;
  obstacles: ArenaObstacle[];
  speedPadAnchors: Array<{ x: number; z: number }>;
  update(dt: number, elapsed: number, playerX: number, playerZ: number): void;
  dispose(): void;
}

function createBiomeFloorTexture(biomeId: BiomeId): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const pal = BIOMES[biomeId].palette;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = pal.floorBase;
  ctx.fillRect(0, 0, size, size);

  let seed = biomeId === 'infernal_caldera' ? 911 : biomeId === 'frozen_abyss' ? 409 : 733;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (biomeId === 'sunken_ruins') {
    // Low-contrast mossy stone flagstone grid
    const cell = 64;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const alt = ((x / cell + y / cell) & 1) === 0;
        ctx.fillStyle = alt ? pal.floorTileA : pal.floorTileB;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
        ctx.strokeStyle = pal.floorCrack;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
        if (rand() < 0.25) {
          ctx.strokeStyle = 'rgba(45, 212, 191, 0.08)';
          ctx.beginPath();
          ctx.arc(x + cell / 2, y + cell / 2, 10, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }
  } else if (biomeId === 'infernal_caldera') {
    // Charred basalt plates with faint glowing ember veins
    const cell = 64;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        ctx.fillStyle = rand() > 0.5 ? pal.floorTileA : pal.floorTileB;
        ctx.fillRect(x + 2, y + 2, cell - 4, cell - 4);
      }
    }
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.2)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 22; i++) {
      let cx = rand() * size;
      let cy = rand() * size;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      for (let s = 0; s < 4; s++) {
        cx += (rand() - 0.5) * 90;
        cy += (rand() - 0.5) * 90;
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
    }
  } else {
    // Fractured glacial ice plates with crisp pale seams
    const cell = 64;
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        ctx.fillStyle = rand() > 0.45 ? pal.floorTileA : pal.floorTileB;
        ctx.fillRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
      }
    }
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.14)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 20; i++) {
      const sx = rand() * size;
      const sy = rand() * size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (rand() - 0.5) * 140, sy + (rand() - 0.5) * 140);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates deterministic non-overlapping obstacle + speed-pad layout for a biome run.
 */
export function generateArenaLayout(biomeId: BiomeId): {
  obstacles: ArenaObstacle[];
  speedPadAnchors: Array<{ x: number; z: number }>;
} {
  const cfg = ARENA_INTERACTIVE_CONFIG.layout;
  const obstacles: ArenaObstacle[] = [];
  let seed = biomeId === 'infernal_caldera' ? 2459 : biomeId === 'frozen_abyss' ? 3797 : 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  let attempts = 0;
  while (obstacles.length < cfg.obstacleCount && attempts < 450) {
    attempts++;
    const x = (rand() * 2 - 1) * (ARENA_HALF_SIZE - cfg.obstacleMarginFromWall);
    const z = (rand() * 2 - 1) * (ARENA_HALF_SIZE - cfg.obstacleMarginFromWall);
    if (Math.hypot(x, z) < cfg.centerSafeRadius) continue;

    // Keep cardinal radial pathways cleanly navigable
    if (Math.abs(x) < 3.6 || Math.abs(z) < 3.6) continue;

    let tooClose = false;
    for (const o of obstacles) {
      if (Math.hypot(o.x - x, o.z - z) < cfg.minObstacleSpacing) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const kind = obstacles.length % 3;
    const radius = kind === 0 ? 1.55 : kind === 1 ? 1.45 : 1.3;
    obstacles.push({ x, z, radius });
  }

  // Place 3 radial Ley-Line Speed Pads safely away from obstacles
  const padCfg = ARENA_INTERACTIVE_CONFIG.speedPads;
  const speedPadAnchors: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < padCfg.count; i++) {
    const baseA = (i / padCfg.count) * Math.PI * 2 + Math.PI / 6;
    let px = Math.cos(baseA) * padCfg.radialDistance;
    let pz = Math.sin(baseA) * padCfg.radialDistance;
    for (const o of obstacles) {
      const dx = px - o.x;
      const dz = pz - o.z;
      const minD = o.radius + padCfg.triggerRadius + 1.5;
      const d = Math.hypot(dx, dz);
      if (d < minD && d > 0.01) {
        px = o.x + (dx / d) * minD;
        pz = o.z + (dz / d) * minD;
      }
    }
    speedPadAnchors.push({ x: px, z: pz });
  }

  return { obstacles, speedPadAnchors };
}

/**
 * Builds the procedural stylized low-poly 3D arena for the selected biome with
 * CanvasTexture floor, central landmark, perimeter cliffs, instanced props, lighting, and ambient points.
 */
export function buildArenaWorld(
  scene: THREE.Scene,
  biomeId: BiomeId = 'sunken_ruins',
  ambientParticleScale = 1
): ArenaWorldInstance {
  const biome = BIOMES[biomeId];
  const pal = biome.palette;
  const rootGroup = new THREE.Group();
  const textures: THREE.Texture[] = [];
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // Biome atmosphere on Scene
  scene.background = new THREE.Color(pal.skyHex);
  scene.fog = new THREE.FogExp2(pal.fogHex, pal.fogDensity);

  // Biome lights attached inside rootGroup so they dispose cleanly on map change
  const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
  const rimLight = new THREE.DirectionalLight(pal.rimColor, 0.72);
  rimLight.position.set(-20, 14, -18);
  rootGroup.add(hemi, rimLight);

  // 1. Procedural Textured Ground Plane
  const floorTex = createBiomeFloorTexture(biomeId);
  if (floorTex) textures.push(floorTex);
  const floorGeo = trackGeo(new THREE.PlaneGeometry(ARENA_HALF_SIZE * 2.4, ARENA_HALF_SIZE * 2.4, 32, 32));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: floorTex ? '#ffffff' : pal.floorBase,
      ...(floorTex ? { map: floorTex } : {}),
      roughness: biomeId === 'frozen_abyss' ? 0.55 : 0.9,
      metalness: biomeId === 'frozen_abyss' ? 0.12 : 0.04,
      flatShading: true,
    })
  );
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  rootGroup.add(floor);

  // 2. Central Runic Plaza Landmark & Cardinal Radial Pathways at [0, 0]
  const plazaRingGeo = trackGeo(new THREE.RingGeometry(6.8, 7.6, 40));
  plazaRingGeo.rotateX(-Math.PI / 2);
  const plazaRingMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: pal.floorRune,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const plazaRing = new THREE.Mesh(plazaRingGeo, plazaRingMat);
  plazaRing.position.y = 0.03;

  const innerRingGeo = trackGeo(new THREE.RingGeometry(3.4, 3.85, 28));
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRing = new THREE.Mesh(innerRingGeo, plazaRingMat);
  innerRing.position.y = 0.03;

  const pathMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: pal.pathwayHex,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const pathNSGeo = trackGeo(new THREE.PlaneGeometry(3.2, ARENA_HALF_SIZE * 1.85));
  pathNSGeo.rotateX(-Math.PI / 2);
  const pathNS = new THREE.Mesh(pathNSGeo, pathMat);
  pathNS.position.y = 0.015;

  const pathEWGeo = trackGeo(new THREE.PlaneGeometry(ARENA_HALF_SIZE * 1.85, 3.2));
  pathEWGeo.rotateX(-Math.PI / 2);
  const pathEW = new THREE.Mesh(pathEWGeo, pathMat);
  pathEW.position.y = 0.015;
  rootGroup.add(plazaRing, innerRing, pathNS, pathEW);

  // 3. Glowing Boundary Fence Walls (shimmers when player nears +-72 edge)
  const wallLen = ARENA_HALF_SIZE * 2;
  const wallGeo = trackGeo(new THREE.PlaneGeometry(wallLen, 1.5));
  const boundaryMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: pal.barrierColor,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const walls: Array<[number, number, number]> = [
    [0, -ARENA_HALF_SIZE, 0],
    [0, ARENA_HALF_SIZE, Math.PI],
    [-ARENA_HALF_SIZE, 0, Math.PI / 2],
    [ARENA_HALF_SIZE, 0, -Math.PI / 2],
  ];
  for (const [wx, wz, ry] of walls) {
    const w = new THREE.Mesh(wallGeo, boundaryMat);
    w.position.set(wx, 0.75, wz);
    w.rotation.y = ry;
    rootGroup.add(w);
  }

  // 4. Shared Biome Materials for Obstacles & Instanced Cliffs
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.stoneHex,
      flatShading: true,
      roughness: 0.82,
    })
  );
  const accentCrystalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.accentHex,
      emissive: pal.accentHex,
      emissiveIntensity: 0.55,
      flatShading: true,
      roughness: 0.25,
    })
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: pal.trimHex,
      emissive: pal.trimHex,
      emissiveIntensity: 0.65,
      flatShading: true,
      roughness: 0.3,
    })
  );

  // Generate obstacle + speed-pad coordinates deterministically
  const { obstacles, speedPadAnchors } = generateArenaLayout(biomeId);

  // Pooled contact shadow decals under all 22 obstacles (1 InstancedMesh draw call)
  const decalGeo = trackGeo(new THREE.CircleGeometry(1.75, 16));
  decalGeo.rotateX(-Math.PI / 2);
  const decalMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#020617',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    })
  );
  const shadowDecals = new THREE.InstancedMesh(decalGeo, decalMat, obstacles.length);
  const dummy = new THREE.Object3D();

  // Shared obstacle sub-geometries (reused across all 22 props)
  const colPedGeo = trackGeo(new THREE.CylinderGeometry(1.25, 1.48, 0.55, 6));
  const colShaftGeo = trackGeo(new THREE.CylinderGeometry(0.84, 0.96, 3.3, 6));
  const spireGeo = trackGeo(new THREE.ConeGeometry(0.68, 3.6, 5));
  const sideSpireGeo = trackGeo(new THREE.ConeGeometry(0.42, 2.2, 5));
  const topOrbGeo = trackGeo(new THREE.OctahedronGeometry(0.42, 0));
  const rockGeo = trackGeo(new THREE.DodecahedronGeometry(1.15, 0));

  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    dummy.position.set(obs.x, 0.02, obs.z);
    const ds = obs.radius / 1.45;
    dummy.scale.set(ds, 1, ds);
    dummy.updateMatrix();
    shadowDecals.setMatrixAt(i, dummy.matrix);

    const group = new THREE.Group();
    group.position.set(obs.x, 0, obs.z);
    const kind = i % 3;

    if (kind === 0) {
      // Crystal / Magma / Ice Monolith Cluster
      const base = new THREE.Mesh(colPedGeo, stoneMat);
      base.position.y = 0.27;
      base.receiveShadow = true;
      const s1 = new THREE.Mesh(spireGeo, accentCrystalMat);
      s1.position.y = 2.0;
      s1.rotation.z = 0.08;
      s1.castShadow = true;
      const s2 = new THREE.Mesh(sideSpireGeo, biomeId === 'infernal_caldera' ? trimMat : accentCrystalMat);
      s2.position.set(0.6, 1.25, 0.24);
      s2.rotation.z = -0.35;
      s2.castShadow = true;
      group.add(base, s1, s2);
    } else if (kind === 1) {
      // Ruined Runic Pillar / Brazier / Frosted Pillar
      const ped = new THREE.Mesh(colPedGeo, stoneMat);
      ped.position.y = 0.27;
      const col = new THREE.Mesh(colShaftGeo, stoneMat);
      col.position.y = 2.1;
      col.castShadow = true;
      col.receiveShadow = true;
      const beacon = new THREE.Mesh(topOrbGeo, biomeId === 'sunken_ruins' ? trimMat : accentCrystalMat);
      beacon.position.y = 4.2;
      group.add(ped, col, beacon);
    } else {
      // Biome Boulder / Obsidian Arch / Frosted Ridge
      const boulder = new THREE.Mesh(rockGeo, stoneMat);
      boulder.position.y = 1.05;
      boulder.scale.set(1.15, 1.25, 1.05);
      boulder.castShadow = true;
      boulder.receiveShadow = true;
      const crystal = new THREE.Mesh(sideSpireGeo, accentCrystalMat);
      crystal.position.set(0, 2.35, 0);
      group.add(boulder, crystal);
    }
    rootGroup.add(group);
  }
  shadowDecals.instanceMatrix.needsUpdate = true;
  rootGroup.add(shadowDecals);

  // 5. Instanced Perimeter Cliffs & Monoliths Framing [-72, 72]
  const perimeterCount = 48;
  const cliffGeo = trackGeo(new THREE.DodecahedronGeometry(2.8, 0));
  const cliffMesh = new THREE.InstancedMesh(cliffGeo, stoneMat, perimeterCount);
  const obeliskGeo = trackGeo(new THREE.ConeGeometry(1.3, 6.2, 5));
  const obeliskMesh = new THREE.InstancedMesh(obeliskGeo, accentCrystalMat, perimeterCount);

  for (let i = 0; i < perimeterCount; i++) {
    const angle = (i / perimeterCount) * Math.PI * 2;
    const cliffDist = ARENA_HALF_SIZE + 6.5 + (i % 3) * 2.8;
    const cx = Math.cos(angle) * cliffDist;
    const cz = Math.sin(angle) * cliffDist;
    dummy.position.set(cx, 1.5 + (i % 3) * 0.7, cz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(1.2 + (i % 2) * 0.4, 1.1 + (i % 3) * 0.45, 1.2);
    dummy.updateMatrix();
    cliffMesh.setMatrixAt(i, dummy.matrix);

    const obDist = ARENA_HALF_SIZE + 3.8 + (i % 2) * 2.4;
    dummy.position.set(Math.cos(angle + 0.06) * obDist, 2.6, Math.sin(angle + 0.06) * obDist);
    dummy.rotation.set(0, 0, ((i % 5) - 2) * 0.07);
    dummy.scale.set(1, 0.8 + (i % 3) * 0.3, 1);
    dummy.updateMatrix();
    obeliskMesh.setMatrixAt(i, dummy.matrix);
  }
  cliffMesh.instanceMatrix.needsUpdate = true;
  obeliskMesh.instanceMatrix.needsUpdate = true;
  rootGroup.add(cliffMesh, obeliskMesh);

  // 6. Lightweight Ambient Atmosphere Particles (1 THREE.Points draw call, scaled on mobile)
  const pCount = Math.max(40, Math.round(ARENA_INTERACTIVE_CONFIG.ambientParticleCount * ambientParticleScale));
  const pPositions = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPositions[i * 3] = (Math.random() * 2 - 1) * 42;
    pPositions[i * 3 + 1] = 0.6 + Math.random() * 9.5;
    pPositions[i * 3 + 2] = (Math.random() * 2 - 1) * 42;
  }
  const pGeo = trackGeo(new THREE.BufferGeometry());
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
  const pMat = trackMat(
    new THREE.PointsMaterial({
      color: pal.ambientParticleColor,
      size: biomeId === 'frozen_abyss' ? 0.38 : 0.32,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const ambientPoints = new THREE.Points(pGeo, pMat);
  rootGroup.add(ambientPoints);

  scene.add(rootGroup);

  return {
    biomeId,
    obstacles,
    speedPadAnchors,
    update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
      // Wall edge shimmer intensifies smoothly when player nears [-72, 72] boundary
      const edgeDist = Math.min(ARENA_HALF_SIZE - Math.abs(playerX), ARENA_HALF_SIZE - Math.abs(playerZ));
      boundaryMat.opacity = edgeDist < 7 ? 0.24 + (1 - Math.max(0, edgeDist) / 7) * 0.56 : 0.24;

      // Update ambient particles locally around player without allocating vectors
      const attr = pGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const vy = biomeId === 'infernal_caldera' ? 2.4 : biomeId === 'frozen_abyss' ? -1.9 : 0.45;
      for (let i = 0; i < pCount; i++) {
        const idx = i * 3;
        arr[idx] += Math.sin(elapsed * 0.9 + i) * 0.65 * dt;
        arr[idx + 1] += vy * dt;
        arr[idx + 2] += Math.cos(elapsed * 0.8 + i * 1.3) * 0.65 * dt;

        // Wrap particles smoothly within local 42m box around player
        if (arr[idx + 1] > 10.5) arr[idx + 1] = 0.4;
        if (arr[idx + 1] < 0.3) arr[idx + 1] = 10.2;
        if (arr[idx] - playerX > 42) arr[idx] -= 84;
        else if (arr[idx] - playerX < -42) arr[idx] += 84;
        if (arr[idx + 2] - playerZ > 42) arr[idx + 2] -= 84;
        else if (arr[idx + 2] - playerZ < -42) arr[idx + 2] += 84;
      }
      attr.needsUpdate = true;
    },
    dispose(): void {
      scene.remove(rootGroup);
      textures.forEach((t) => t.dispose());
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
