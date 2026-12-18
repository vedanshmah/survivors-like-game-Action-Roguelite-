import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HEROES } from '../data/catalog';
import { BossId, EnemyArchetypeId, HeroId, HeroSkinPalette } from '../types';

/**
 * Colors every vertex of a non-indexed or indexed BufferGeometry uniformly.
 */
function paintGeo(geo: THREE.BufferGeometry, hex: string): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const count = g.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(hex);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function part(
  geo: THREE.BufferGeometry,
  hex: string,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
): THREE.BufferGeometry {
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz));
  m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  return paintGeo(geo, hex);
}

/**
 * Builds merged vertex-colored low-poly geometries per enemy archetype
 * so hundreds of enemies render with 1 InstancedMesh draw call per type.
 */
export function buildEnemyGeometry(archetype: EnemyArchetypeId): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  switch (archetype) {
    case 'imp': {
      // Hunched red low-poly demon imp with horns and glowing eyes
      parts.push(part(new THREE.DodecahedronGeometry(0.42, 0), '#dc2626', 0, 0.55, 0, 0, 0, 0, 1, 1.15, 0.9));
      parts.push(part(new THREE.OctahedronGeometry(0.28, 0), '#ef4444', 0, 1.05, 0.08));
      // Horns
      parts.push(part(new THREE.ConeGeometry(0.09, 0.34, 4), '#fde047', -0.18, 1.32, 0.04, 0.2, 0, 0.35));
      parts.push(part(new THREE.ConeGeometry(0.09, 0.34, 4), '#fde047', 0.18, 1.32, 0.04, 0.2, 0, -0.35));
      // Glowing eyes
      parts.push(part(new THREE.BoxGeometry(0.09, 0.07, 0.08), '#fef08a', -0.11, 1.08, 0.29));
      parts.push(part(new THREE.BoxGeometry(0.09, 0.07, 0.08), '#fef08a', 0.11, 1.08, 0.29));
      break;
    }

    case 'stalker': {
      // Sleek indigo assassin with cyan energy blades & hood
      parts.push(part(new THREE.ConeGeometry(0.42, 1.15, 5), '#4f46e5', 0, 0.65, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.26, 0), '#312e81', 0, 1.25, 0.05));
      // Twin cyan blades
      parts.push(part(new THREE.ConeGeometry(0.08, 0.65, 4), '#22d3ee', -0.45, 0.72, 0.25, Math.PI / 2, 0, 0.2));
      parts.push(part(new THREE.ConeGeometry(0.08, 0.65, 4), '#22d3ee', 0.45, 0.72, 0.25, Math.PI / 2, 0, -0.2));
      // Visor
      parts.push(part(new THREE.BoxGeometry(0.26, 0.07, 0.1), '#67e8f9', 0, 1.25, 0.23));
      break;
    }

    case 'golem': {
      // Heavy obsidian-amber bruiser with broad pauldrons & glowing core
      parts.push(part(new THREE.DodecahedronGeometry(0.68, 0), '#451a03', 0, 0.95, 0, 0, 0, 0, 1.15, 1.1, 0.9));
      parts.push(part(new THREE.BoxGeometry(0.55, 0.45, 0.48), '#78350f', 0, 1.65, 0.06));
      // Shoulder boulders
      parts.push(part(new THREE.DodecahedronGeometry(0.38, 0), '#d97706', -0.82, 1.32, 0));
      parts.push(part(new THREE.DodecahedronGeometry(0.38, 0), '#d97706', 0.82, 1.32, 0));
      // Glowing molten core
      parts.push(part(new THREE.OctahedronGeometry(0.25, 0), '#fde047', 0, 1.0, 0.56));
      break;
    }

    case 'spitter': {
      // Floating violet crystal caster
      parts.push(part(new THREE.OctahedronGeometry(0.45, 0), '#7e22ce', 0, 0.9, 0, 0, 0, 0, 0.9, 1.35, 0.9));
      parts.push(part(new THREE.OctahedronGeometry(0.26, 0), '#f0abfc', 0, 1.62, 0));
      // Orbiting spikes
      parts.push(part(new THREE.ConeGeometry(0.11, 0.42, 4), '#c084fc', -0.5, 1.05, 0, 0, 0, 0.4));
      parts.push(part(new THREE.ConeGeometry(0.11, 0.42, 4), '#c084fc', 0.5, 1.05, 0, 0, 0, -0.4));
      break;
    }

    case 'blight': {
      // Volatile toxic green carrier with glowing pustules
      parts.push(part(new THREE.IcosahedronGeometry(0.56, 0), '#3f6212', 0, 0.72, 0));
      parts.push(part(new THREE.DodecahedronGeometry(0.28, 0), '#bef264', 0, 1.25, 0.12));
      parts.push(part(new THREE.DodecahedronGeometry(0.24, 0), '#a3e635', -0.42, 0.82, -0.2));
      parts.push(part(new THREE.DodecahedronGeometry(0.24, 0), '#a3e635', 0.42, 0.82, 0.2));
      break;
    }

    case 'frostmage': {
      // Tall icy-blue floating wizard with crystalline halo crown
      parts.push(part(new THREE.ConeGeometry(0.44, 1.35, 6), '#0284c7', 0, 0.82, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.28, 0), '#e0f2fe', 0, 1.68, 0));
      // Ice crystal crown wings
      parts.push(part(new THREE.ConeGeometry(0.12, 0.58, 4), '#7dd3fc', -0.42, 1.48, 0, 0, 0, 0.5));
      parts.push(part(new THREE.ConeGeometry(0.12, 0.58, 4), '#7dd3fc', 0.42, 1.48, 0, 0, 0, -0.5));
      parts.push(part(new THREE.OctahedronGeometry(0.16, 0), '#38bdf8', 0, 1.12, 0.48));
      break;
    }

    case 'pyromancer': {
      // Fiery orange-charcoal warlock with twin flame horns & solar orb
      parts.push(part(new THREE.CylinderGeometry(0.28, 0.48, 1.3, 5), '#431407', 0, 0.72, 0));
      parts.push(part(new THREE.DodecahedronGeometry(0.3, 0), '#ea580c', 0, 1.54, 0.04));
      // Flame crest horns
      parts.push(part(new THREE.ConeGeometry(0.12, 0.62, 4), '#fde047', -0.22, 1.98, 0, -0.15, 0, 0.28));
      parts.push(part(new THREE.ConeGeometry(0.12, 0.62, 4), '#fde047', 0.22, 1.98, 0, -0.15, 0, -0.28));
      // Floating solar core
      parts.push(part(new THREE.OctahedronGeometry(0.2, 0), '#fb923c', 0, 1.18, 0.5));
      break;
    }

    case 'warden': {
      // Towering Dread Warden Boss
      parts.push(part(new THREE.CylinderGeometry(0.85, 1.05, 1.7, 6), '#4c0519', 0, 1.15, 0));
      parts.push(part(new THREE.DodecahedronGeometry(0.95, 0), '#881337', 0, 2.25, 0, 0, 0, 0, 1.25, 0.95, 0.95));
      // Crowned head
      parts.push(part(new THREE.OctahedronGeometry(0.52, 0), '#be123c', 0, 3.15, 0.1));
      parts.push(part(new THREE.ConeGeometry(0.16, 0.85, 4), '#fbbf24', -0.42, 3.65, 0.05, 0.1, 0, 0.3));
      parts.push(part(new THREE.ConeGeometry(0.16, 0.85, 4), '#fbbf24', 0.42, 3.65, 0.05, 0.1, 0, -0.3));
      parts.push(part(new THREE.ConeGeometry(0.14, 0.65, 4), '#fbbf24', 0, 3.72, 0.08));
      // Pauldrons
      parts.push(part(new THREE.OctahedronGeometry(0.58, 0), '#e11d48', -1.25, 2.35, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.58, 0), '#e11d48', 1.25, 2.35, 0));
      // Chest core
      parts.push(part(new THREE.OctahedronGeometry(0.42, 0), '#fde047', 0, 2.15, 0.82));
      break;
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Builds distinct stylized low-poly 3D geometries for each of the 5 Bosses.
 */
export function buildBossGeometry(bossId: BossId): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];

  switch (bossId) {
    case 'dread_warden': {
      // Towering horned Dark Knight
      parts.push(part(new THREE.CylinderGeometry(0.85, 1.05, 1.7, 6), '#4c0519', 0, 1.15, 0));
      parts.push(part(new THREE.DodecahedronGeometry(0.95, 0), '#881337', 0, 2.25, 0, 0, 0, 0, 1.25, 0.95, 0.95));
      parts.push(part(new THREE.OctahedronGeometry(0.52, 0), '#be123c', 0, 3.15, 0.1));
      parts.push(part(new THREE.ConeGeometry(0.16, 0.85, 4), '#fbbf24', -0.42, 3.65, 0.05, 0.1, 0, 0.3));
      parts.push(part(new THREE.ConeGeometry(0.16, 0.85, 4), '#fbbf24', 0.42, 3.65, 0.05, 0.1, 0, -0.3));
      parts.push(part(new THREE.OctahedronGeometry(0.58, 0), '#e11d48', -1.25, 2.35, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.58, 0), '#e11d48', 1.25, 2.35, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.42, 0), '#fde047', 0, 2.15, 0.82));
      break;
    }

    case 'void_monarch': {
      // Levitating Rift Sovereign with orbital spire halo
      parts.push(part(new THREE.ConeGeometry(0.95, 2.3, 6), '#3b0764', 0, 1.45, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.68, 0), '#7e22ce', 0, 2.75, 0, 0, 0, 0, 1.0, 1.35, 1.0));
      parts.push(part(new THREE.OctahedronGeometry(0.44, 0), '#f0abfc', 0, 3.7, 0));
      // Floating void crown shards
      parts.push(part(new THREE.ConeGeometry(0.18, 0.95, 4), '#c084fc', -0.95, 2.8, 0, 0, 0, 0.35));
      parts.push(part(new THREE.ConeGeometry(0.18, 0.95, 4), '#c084fc', 0.95, 2.8, 0, 0, 0, -0.35));
      parts.push(part(new THREE.ConeGeometry(0.18, 0.95, 4), '#c084fc', 0, 2.8, -0.95, -0.35, 0, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.35, 0), '#e879f9', 0, 2.55, 0.72));
      break;
    }

    case 'frost_titan': {
      // Broad Glacial Behemoth with jagged ice crystal shoulders
      parts.push(part(new THREE.DodecahedronGeometry(1.15, 0), '#075985', 0, 1.35, 0, 0, 0, 0, 1.25, 1.1, 1.0));
      parts.push(part(new THREE.BoxGeometry(0.9, 0.78, 0.85), '#0284c7', 0, 2.55, 0.08));
      parts.push(part(new THREE.ConeGeometry(0.42, 1.45, 5), '#7dd3fc', -1.25, 2.45, 0, 0, 0, 0.35));
      parts.push(part(new THREE.ConeGeometry(0.42, 1.45, 5), '#7dd3fc', 1.25, 2.45, 0, 0, 0, -0.35));
      parts.push(part(new THREE.ConeGeometry(0.28, 1.05, 5), '#e0f2fe', 0, 3.35, 0.05));
      parts.push(part(new THREE.OctahedronGeometry(0.45, 0), '#bae6fd', 0, 1.6, 0.92));
      break;
    }

    case 'infernal_colossus': {
      // Hulking Molten Titan with curved magma horns & furnace core
      parts.push(part(new THREE.CylinderGeometry(1.05, 1.25, 1.85, 6), '#431407', 0, 1.1, 0));
      parts.push(part(new THREE.DodecahedronGeometry(1.05, 0), '#9a3412', 0, 2.35, 0, 0, 0, 0, 1.3, 1.0, 1.0));
      parts.push(part(new THREE.DodecahedronGeometry(0.55, 0), '#ea580c', 0, 3.25, 0.1));
      parts.push(part(new THREE.ConeGeometry(0.22, 1.15, 4), '#fde047', -0.55, 3.75, 0.05, 0.2, 0, 0.45));
      parts.push(part(new THREE.ConeGeometry(0.22, 1.15, 4), '#fde047', 0.55, 3.75, 0.05, 0.2, 0, -0.45));
      parts.push(part(new THREE.OctahedronGeometry(0.55, 0), '#fb923c', -1.35, 2.4, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.55, 0), '#fb923c', 1.35, 2.4, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.48, 0), '#fef08a', 0, 2.1, 0.92));
      break;
    }

    case 'soul_devourer': {
      // Spectral Wraith King with scythe wing fins
      parts.push(part(new THREE.ConeGeometry(0.88, 2.1, 5), '#134e4a', 0, 1.35, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.65, 0), '#0f766e', 0, 2.5, 0));
      parts.push(part(new THREE.OctahedronGeometry(0.45, 0), '#99f6e4', 0, 3.35, 0.12));
      // Scythe wings
      parts.push(part(new THREE.ConeGeometry(0.28, 1.85, 4), '#2dd4bf', -1.25, 2.65, -0.2, 0.3, 0, 0.78));
      parts.push(part(new THREE.ConeGeometry(0.28, 1.85, 4), '#2dd4bf', 1.25, 2.65, -0.2, 0.3, 0, -0.78));
      parts.push(part(new THREE.OctahedronGeometry(0.36, 0), '#5eead4', 0, 2.35, 0.65));
      break;
    }
  }

  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

/**
 * Distinct spiky orange-red Champion/Mini-Boss geometry (~1.8x-2.0x normal mob silhouette).
 */
export function buildMiniBossGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [
    // Heavy armored torso & legs base
    part(new THREE.CylinderGeometry(0.66, 0.82, 1.35, 6), '#450a0a', 0, 0.72, 0),
    // Broad horned chest & shoulders
    part(new THREE.BoxGeometry(1.52, 0.72, 0.86), '#b91c1c', 0, 1.48, 0),
    // Jagged orange-red shoulder spikes
    part(new THREE.ConeGeometry(0.28, 0.9, 5), '#f97316', -0.88, 1.92, 0, 0, 0, 0.42),
    part(new THREE.ConeGeometry(0.28, 0.9, 5), '#f97316', 0.88, 1.92, 0, 0, 0, -0.42),
    // Armored helm & crest horn
    part(new THREE.DodecahedronGeometry(0.42, 0), '#dc2626', 0, 2.08, 0.06),
    part(new THREE.ConeGeometry(0.18, 0.75, 4), '#fbbf24', 0, 2.52, 0.06),
    // Glowing fiery chest core
    part(new THREE.OctahedronGeometry(0.32, 0), '#fb923c', 0, 1.46, 0.48),
  ];
  const merged = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  return merged;
}

export function getHeroSkinPalette(heroId: HeroId, skinId = 'default'): HeroSkinPalette {
  const hero = HEROES[heroId];
  return hero.skins.find((s) => s.id === skinId) || hero.skins[0];
}

export function disposeHeroGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material.dispose();
      }
    }
  });
}

/**
 * Builds distinct, stylized low-poly 3D player silhouettes per hero archetype and skin palette.
 */
export function buildHeroMesh(heroId: HeroId, skinId = 'default'): THREE.Group {
  const group = new THREE.Group();
  const pal = getHeroSkinPalette(heroId, skinId);

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.45,
    metalness: 0.16,
  });

  const bodyParts: THREE.BufferGeometry[] = [];

  if (heroId === 'vanguard') {
    // Broad Armored Warrior with shield pauldron plates & horned crest helm
    bodyParts.push(part(new THREE.CylinderGeometry(0.46, 0.56, 0.85, 6), pal.cloak, 0, 0.46, 0));
    bodyParts.push(part(new THREE.BoxGeometry(0.74, 0.72, 0.56), pal.armor, 0, 1.06, 0));
    bodyParts.push(part(new THREE.DodecahedronGeometry(0.32, 0), pal.trim, -0.52, 1.28, 0));
    bodyParts.push(part(new THREE.DodecahedronGeometry(0.32, 0), pal.trim, 0.52, 1.28, 0));
    bodyParts.push(part(new THREE.BoxGeometry(0.46, 0.44, 0.44), pal.armor, 0, 1.62, 0.02));
    bodyParts.push(part(new THREE.BoxGeometry(0.38, 0.1, 0.14), pal.glow, 0, 1.64, 0.22));
    // Helmet horns
    bodyParts.push(part(new THREE.ConeGeometry(0.1, 0.42, 4), pal.trim, -0.26, 1.92, 0, 0.1, 0, 0.35));
    bodyParts.push(part(new THREE.ConeGeometry(0.1, 0.42, 4), pal.trim, 0.26, 1.92, 0, 0.1, 0, -0.35));
  } else if (heroId === 'nightstalker') {
    // Agile Hooded Assassin with twin swept energy daggers & slim scarf
    bodyParts.push(part(new THREE.ConeGeometry(0.44, 1.08, 5), pal.cloak, 0, 0.6, -0.05, 0.1, 0, 0));
    bodyParts.push(part(new THREE.CylinderGeometry(0.24, 0.32, 0.56, 5), pal.armor, 0, 1.05, 0));
    bodyParts.push(part(new THREE.ConeGeometry(0.12, 0.58, 4), pal.trim, -0.42, 1.18, -0.14, 0.5, 0, 0.55));
    bodyParts.push(part(new THREE.ConeGeometry(0.12, 0.58, 4), pal.trim, 0.42, 1.18, -0.14, 0.5, 0, -0.55));
    bodyParts.push(part(new THREE.ConeGeometry(0.32, 0.52, 5), pal.cloak, 0, 1.62, -0.02, -0.15, 0, 0));
    bodyParts.push(part(new THREE.BoxGeometry(0.28, 0.08, 0.16), pal.glow, 0, 1.54, 0.19));
  } else if (heroId === 'soulbinder') {
    // Necromancer Crypt Shepherd with tall spiked cowl collar & scythe-fin shoulders
    bodyParts.push(part(new THREE.ConeGeometry(0.56, 1.24, 6), pal.cloak, 0, 0.64, 0));
    bodyParts.push(part(new THREE.OctahedronGeometry(0.34, 0), pal.armor, 0, 1.12, 0));
    bodyParts.push(part(new THREE.ConeGeometry(0.16, 0.85, 4), pal.trim, -0.52, 1.48, -0.08, 0.2, 0, 0.62));
    bodyParts.push(part(new THREE.ConeGeometry(0.16, 0.85, 4), pal.trim, 0.52, 1.48, -0.08, 0.2, 0, -0.62));
    bodyParts.push(part(new THREE.DodecahedronGeometry(0.25, 0), pal.armor, 0, 1.58, 0.04));
    bodyParts.push(part(new THREE.OctahedronGeometry(0.14, 0), pal.glow, 0, 1.58, 0.24));
    bodyParts.push(part(new THREE.ConeGeometry(0.22, 0.52, 4), pal.trim, 0, 1.92, -0.06, -0.2, 0, 0));
  } else {
    // Arcanist Starweaver: Flowing robes, shoulder rune shards & tall mage hat spire
    bodyParts.push(part(new THREE.ConeGeometry(0.54, 1.18, 6), pal.cloak, 0, 0.62, 0));
    bodyParts.push(part(new THREE.CylinderGeometry(0.28, 0.36, 0.6, 6), pal.armor, 0, 1.06, 0));
    bodyParts.push(part(new THREE.OctahedronGeometry(0.19, 0), pal.trim, -0.44, 1.32, 0));
    bodyParts.push(part(new THREE.OctahedronGeometry(0.19, 0), pal.trim, 0.44, 1.32, 0));
    bodyParts.push(part(new THREE.DodecahedronGeometry(0.24, 0), pal.armor, 0, 1.55, 0.02));
    bodyParts.push(part(new THREE.BoxGeometry(0.3, 0.08, 0.15), pal.glow, 0, 1.56, 0.18));
    // Pointed Mage Spire Hat
    bodyParts.push(part(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 6), pal.cloak, 0, 1.74, -0.02));
    bodyParts.push(part(new THREE.ConeGeometry(0.26, 0.66, 6), pal.trim, 0, 2.08, -0.04, -0.1, 0, 0));
  }

  const mergedBody = mergeGeometries(bodyParts, false);
  bodyParts.forEach((p) => p.dispose());

  const bodyMesh = new THREE.Mesh(mergedBody, mat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  group.add(bodyMesh);

  // Floating weapon crystal companion
  const crystalGeo = new THREE.OctahedronGeometry(0.2, 0);
  const crystalMat = new THREE.MeshStandardMaterial({
    color: pal.glow,
    emissive: pal.trim,
    emissiveIntensity: 0.9,
    flatShading: true,
    roughness: 0.2,
  });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.position.set(0.62, 1.4, 0.25);
  crystal.name = 'companionCrystal';
  group.add(crystal);

  // Ground aura ring
  const ringGeo = new THREE.RingGeometry(0.62, 0.76, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: pal.glow,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.04;
  group.add(ring);

  return group;
}
