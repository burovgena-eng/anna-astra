import * as THREE from 'three';
import { exposeCrystalVolume } from './sphere-surface';

type Point = [x: number, z: number];
type Stroke = [start: Point, end: Point];
type Rune = { center: Point; radii: Point; surface: Point; strokes: Stroke[] };

function engrave(center: Point, radii: Point, surface: Point, paths: Point[][]): Rune {
  const offset = ([x, z]: Point): Point => [center[0] + x, center[1] + z];
  return { center, radii, surface, strokes: paths.flatMap(path =>
    path.slice(1).map((end, i): Stroke => [offset(path[i]), offset(end)]),
  ) };
}

// Tiwaz, Berkano, Fehu, Uruz and Dagaz, from left to right.
const runes = [
  engrave([-1.77, 1.53], [0.48, 0.54], [0.39, 0.455], [
    [[0, -0.33], [0, 0.30]], [[-0.18, -0.13], [0, -0.33], [0.18, -0.13]],
  ]),
  engrave([-0.81, 1.53], [0.37, 0.56], [0.29, 0.47], [
    [[-0.10, 0.33], [-0.10, -0.34]],
    [[-0.10, -0.34], [0.14, -0.17], [-0.10, 0], [0.14, 0.17], [-0.10, 0.33]],
  ]),
  engrave([-0.01, 1.58], [0.33, 0.58], [0.265, 0.48], [
    [[-0.10, 0.31], [-0.10, -0.29]],
    [[-0.10, -0.045], [0.14, -0.29]], [[-0.10, 0.11], [0.14, -0.135]],
  ]),
  engrave([0.82, 1.47], [0.37, 0.55], [0.31, 0.445], [
    [[-0.14, 0.25], [-0.14, -0.27], [0.14, -0.08], [0.14, 0.25]],
  ]),
  engrave([1.71, 1.51], [0.42, 0.55], [0.34, 0.455], [
    [[-0.16, -0.24], [-0.16, 0.24], [0.16, -0.24], [0.16, 0.24], [-0.16, -0.24]],
  ]),
];

const vec2 = ([x, z]: Point) => 'vec2(' + x.toFixed(3) + ',' + z.toFixed(3) + ')';

const strokeMasks = runes.map((rune, i) => {
  const distances = rune.strokes.map(([start, end]) =>
    'runeDistance(p,' + vec2(start) + ',' + vec2(end) + ')',
  );
  const distance = distances.reduce((min, next) => 'min(' + min + ',' + next + ')');
  return `
    if (abs(p.x - ${rune.center[0].toFixed(3)}) < 0.43) {
      nearestStroke = min(nearestStroke, ${distance});
      activeRune = uRuneGlow[${i}];
    }`;
}).join('\n');

const coveredStone = runes.map(({center, surface}) =>
  'length((p - ' + vec2(center) + ') / ' + vec2(surface) + ') < 0.86',
).join(' || ');

export function createRuneGlow(model: THREE.Object3D, scene: THREE.Scene, renderer: THREE.WebGLRenderer) {
  const glow = new Float32Array(runes.length);
  const uniform = { value: glow };
  const ready = { value: 0 };
  const materials = new Set<THREE.MeshStandardMaterial>();
  model.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const entries = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of entries) {
      const standard = material as THREE.MeshStandardMaterial;
      if (standard.isMeshStandardMaterial) materials.add(standard);
    }
  });

  const shadeStone = (material: THREE.MeshStandardMaterial, carvedSurface: boolean) => {
    material.customProgramCacheKey = () => carvedSurface ? 'astra-carved-stone' : 'astra-baked-stone';
    material.onBeforeCompile = shader => {
      shader.uniforms.uRuneGlow = uniform;
      shader.uniforms.uRuneCarvingReady = ready;
      shader.vertexShader = 'varying vec3 vRuneWorld;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRuneWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
      shader.fragmentShader = `
        varying vec3 vRuneWorld;
        uniform float uRuneGlow[5];
        uniform float uRuneCarvingReady;
        float runeDistance(vec2 p, vec2 a, vec2 b) {
          vec2 ab = b - a;
          return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
        }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        float nearestStroke = 2.0;
        float activeRune = 0.0;
        vec2 p = vRuneWorld.xz;
        if (p.y > 1.12 && p.y < 2.02 && vRuneWorld.y < -0.91 && vRuneWorld.y > -1.10) {
          ${strokeMasks}
        }
        ${carvedSurface
          ? 'diffuseColor.rgb *= mix(0.41, 1.0, smoothstep(0.0, 0.049, nearestStroke));'
          : `if (uRuneCarvingReady > 0.5 && vRuneWorld.y < -0.91 && vRuneWorld.y > -1.11
                   && (${coveredStone})) discard;`}
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        ${carvedSurface ? `
          float distanceInGroove = nearestStroke / 0.019;
          float glowFalloff = exp(-distanceInGroove * distanceInGroove);
          totalEmissiveRadiance += glowFalloff * activeRune * vec3(1.16, 0.57, 0.20);
        ` : ''}
      `);
      if (!carvedSurface) shader.fragmentShader = exposeCrystalVolume(shader.fragmentShader);
    };
    material.needsUpdate = true;
  };

  for (const material of materials) shadeStone(material, false);
  const carvingTexture = new THREE.TextureLoader().load(
    (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/astra/models/astra-rune-stone.webp',
    () => { ready.value = 1; },
  );
  carvingTexture.colorSpace = THREE.SRGBColorSpace;
  carvingTexture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const carvingMaterial = new THREE.MeshStandardMaterial({
    map: carvingTexture, roughness: 0.91, envMapIntensity: 0.2, transparent: true, alphaTest: 0.02,
  });
  const stoneBackingMaterial = new THREE.MeshStandardMaterial({
    color: 0x323137, roughness: 0.96, envMapIntensity: 0.12, transparent: true,
  });
  shadeStone(carvingMaterial, true);
  const carvings = new THREE.Group();
  carvings.visible = false;
  model.parent?.add(carvings);
  runes.forEach(({center, surface, strokes}, i) => {
    const geometry = new THREE.PlaneGeometry(surface[0] * 2, surface[1] * 2, 116, 144);
    geometry.rotateX(-Math.PI / 2);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let j = 0; j < position.count; j++) {
      const px = position.getX(j);
      const pz = position.getZ(j);
      const x = px + center[0];
      const z = pz + center[1];
      let distance = Infinity;
      for (const [[ax, az], [bx, bz]] of strokes) {
        const dx = bx - ax;
        const dz = bz - az;
        const t = THREE.MathUtils.clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
        distance = Math.min(distance, Math.hypot(x - ax - t * dx, z - az - t * dz));
      }
      const groove = 1 - THREE.MathUtils.smoothstep(distance, 0.003, 0.041);
      const curve = 0.009 * (px * px / (surface[0] ** 2) + pz * pz / (surface[1] ** 2));
      position.setY(j, -0.932 - curve - groove * 0.043);
      uv.setX(j, (i + 0.004 + uv.getX(j) * 0.992) / runes.length);
    }
    geometry.computeVertexNormals();
    const stone = new THREE.Mesh(geometry, carvingMaterial);
    stone.position.set(center[0], 0, center[1]);
    stone.renderOrder = 2;
    carvings.add(stone);

    // Close the original cutout below the lowest point of the replacement relief.
    // The overlap is hidden beneath the new surface and the baked sides of the stone.
    const stoneBacking = new THREE.Mesh(new THREE.CylinderGeometry(0.895, 0.895, 0.138, 64), stoneBackingMaterial);
    stoneBacking.scale.set(surface[0], 1, surface[1]);
    stoneBacking.position.set(center[0], -1.054, center[1]);
    stoneBacking.renderOrder = 1;
    carvings.add(stoneBacking);
    const stoneWall = new THREE.Mesh(new THREE.CylinderGeometry(0.885, 0.895, 0.064, 64, 1, true), stoneBackingMaterial);
    stoneWall.scale.copy(stoneBacking.scale);
    stoneWall.position.set(center[0], -0.967, center[1]);
    stoneWall.renderOrder = 1;
    carvings.add(stoneWall);
  });

  const sparkPositions: number[] = [];
  const sparkIds: number[] = [];
  const sparkPhases: number[] = [];
  runes.forEach((rune, i) => {
    rune.strokes.forEach(([start, end], stroke) => {
      for (let j = 0; j < 4; j++) {
        const part = (j + 0.5) / 4;
        sparkPositions.push(THREE.MathUtils.lerp(start[0], end[0], part), -0.925, THREE.MathUtils.lerp(start[1], end[1], part));
        sparkIds.push(i);
        sparkPhases.push((j * 0.31 + stroke * 0.21 + i * 0.13) % 1);
      }
    });
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(sparkPositions, 3));
  geometry.setAttribute('aRune', new THREE.Float32BufferAttribute(sparkIds, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(sparkPhases, 1));
  const sparkMaterial = new THREE.ShaderMaterial({
    uniforms: { uRuneGlow: uniform, uTime: { value: 0 }, uPixelRatio: { value: renderer.getPixelRatio() } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      uniform float uRuneGlow[5];
      uniform float uTime;
      uniform float uPixelRatio;
      attribute float aRune;
      attribute float aPhase;
      varying float vAlpha;
      void main() {
        float age = fract(uTime * 0.72 + aPhase);
        vec3 p = position + vec3(sin(29.0 * aPhase) * age * 0.13, age * 0.34, cos(24.0 * aPhase) * age * 0.09);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(13.0 / max(-mv.z, 1.0), 1.4, 3.8) * uPixelRatio;
        vAlpha = uRuneGlow[int(aRune)] * smoothstep(0.12, 0.33, age) * (1.0 - age) * 0.58;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        float core = 1.0 - smoothstep(0.05, 0.49, length(gl_PointCoord - 0.5));
        gl_FragColor = vec4(1.5, 0.77, 0.25, vAlpha * core);
      }
    `,
  });
  const sparks = new THREE.Points(geometry, sparkMaterial);
  sparks.visible = false;
  sparks.renderOrder = 21;
  scene.add(sparks);

  // Ellipsoids fit the visible stone silhouettes without raycasting the dense baked mesh.
  const hitVolumes = runes.map(({center, radii}) => ({
    center: new THREE.Vector3(center[0], -1.075, center[1]),
    scale: new THREE.Vector3(radii[0], 0.14, radii[1]),
  }));
  const raycaster = new THREE.Raycaster();
  const localRay = new THREE.Ray();
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1);
  const hit = new THREE.Vector3();

  return {
    update(camera: THREE.Camera, pointer: THREE.Vector2 | null, delta: number, time: number, reduced: boolean, roomFade: number) {
      carvings.visible = ready.value === 1;
      carvingMaterial.opacity = roomFade;
      stoneBackingMaterial.opacity = roomFade;
      let chosen = -1;
      let nearest = Infinity;
      if (pointer && ready.value === 1) {
        camera.updateMatrixWorld();
        raycaster.setFromCamera(pointer, camera);
        const ray = raycaster.ray;
        hitVolumes.forEach(({center, scale}, i) => {
          localRay.origin.copy(ray.origin).sub(center).divide(scale);
          localRay.direction.copy(ray.direction).divide(scale).normalize();
          if (!localRay.intersectSphere(sphere, hit)) return;
          const distance = hit.multiply(scale).add(center).distanceToSquared(ray.origin);
          if (distance < nearest) {
            nearest = distance;
            chosen = i;
          }
        });
      }
      const blend = reduced ? 1 : 1 - Math.exp(-delta * 13);
      let active = false;
      for (let i = 0; i < glow.length; i++) {
        glow[i] = THREE.MathUtils.lerp(glow[i], Number(chosen === i), blend);
        active ||= glow[i] > 0.002;
      }
      sparkMaterial.uniforms.uTime.value = time;
      sparks.visible = !reduced && active;
      return chosen >= 0;
    },
  };
}
