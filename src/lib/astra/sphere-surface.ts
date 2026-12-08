import * as THREE from 'three';

export const CRYSTAL_CENTER = new THREE.Vector3(0, 0.2, 0);
const CRYSTAL_RADIUS = 1.02;
const GLASS_IOR = 1.49;

// The baked sphere shares the diorama's geometry and material with its stand.
export function exposeCrystalVolume(fragmentShader: string) {
  return fragmentShader.replace('#include <map_fragment>', `
    #include <map_fragment>
    float bakedRadius = length(vRuneWorld - vec3(0.0, 0.2, 0.0));
    if (bakedRadius < 0.99 && vRuneWorld.y > -0.77 && vRuneWorld.y < -0.46) discard;
    if (bakedRadius > 0.91 && bakedRadius < 1.07 && vRuneWorld.y > -0.81) {
      bool isGlass = vRuneWorld.y > -0.46;
      #ifdef USE_MAP
        isGlass = isGlass || sampledDiffuseColor.b > sampledDiffuseColor.r * 1.30 + 0.006;
      #endif
      if (isGlass) discard;
    }
  `);
}

const volumeVertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const volumeFragment = /* glsl */ `
  uniform vec3 uCenter;
  uniform float uTime;
  uniform float uCrystalHover;
  uniform float uRadius;
  varying vec3 vWorld;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1) * 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }

  vec2 sphereInterval(vec3 origin, vec3 ray, float radius) {
    float b = dot(origin, ray);
    float h = b * b - dot(origin, origin) + radius * radius;
    if (h < 0.0) return vec2(0.0);
    float root = sqrt(h);
    return vec2(-b - root, -b + root);
  }

  void main() {
    vec3 origin = cameraPosition - uCenter;
    vec3 ray = normalize(vWorld - cameraPosition);
    float lensDistance = length(origin);
    float projectedRadius = length(cross(origin, ray)) / uRadius;
    // Close to the surface, the far face keeps the ray intact at the near clip plane.
    bool useEntryFace = lensDistance > uRadius + 0.14;
    if (gl_FrontFacing != useEntryFace) discard;
    vec2 shell = sphereInterval(origin, ray, uRadius);
    float baseMask = 0.0;
    if (lensDistance > uRadius && shell.y > shell.x) {
      vec3 surface = origin + ray * max(0.0, shell.x);
      baseMask = 0.98 * smoothstep(0.36, 0.65, -surface.y / uRadius);
      vec3 inGlass = refract(ray, normalize(surface), 1.0 / ${GLASS_IOR});
      float bend = smoothstep(uRadius, uRadius + 0.26, lensDistance);
      origin = surface;
      ray = normalize(mix(ray, inGlass, bend));
    }
    vec2 interval = sphereInterval(origin, ray, uRadius);
    float start = max(interval.x, 0.0);
    float span = max(interval.y - start, 0.0);
    if (span < 0.0001) discard;

    float stride = span / float(STEPS);
    float outside = smoothstep(0.52, 1.35, lensDistance);
    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float transmittance = 1.0;
    vec3 light = vec3(0.0);
    vec3 axis = normalize(vec3(0.31, 0.44, 0.84));
    vec3 xAxis = normalize(cross(axis, vec3(0.0, 0.0, 1.0)));
    vec3 zAxis = cross(xAxis, axis);

    for (int i = 0; i < STEPS; i++) {
      vec3 p = origin + ray * (start + (float(i) + jitter) * stride);
      vec3 disk = vec3(dot(p, xAxis), dot(p, axis), dot(p, zAxis));
      float radial = length(disk.xz);
      float angle = atan(disk.z + 0.00001, disk.x);
      float swirl = angle + radial * 4.6 + uTime * 0.23;
      vec3 drift = vec3(uTime * 0.16, -uTime * 0.092, uTime * 0.063);
      float broad = noise(p * 3.4 + drift);
      float smoke = noise(p * 7.6 + broad * 1.9 - drift);
      float filaments = noise(p * 17.0 + smoke * 1.8 + drift * 1.8);
      vec3 folds = vec3(disk.x * 11.0, disk.y * 19.0, disk.z * 7.0) + vec3(broad, smoke, filaments) * 2.4 - drift;
      float fineDust = noise(folds * 2.1);
      float fold = noise(folds);
      float illuminatedEdge = exp(-abs(fold - 0.53) * 15.0) * smoothstep(0.27, 0.66, fineDust);
      float cavity = smoothstep(0.32, 0.72, noise(p * 5.2 + vec3(8.1, 0.5, 2.0) + drift));
      float arm = 0.5 + 0.5 * cos(swirl * 2.0 + broad * 3.5);
      float plane = abs(disk.y + (broad - 0.5) * 0.29);
      float disc = exp(-plane * 8.3) * (1.0 - smoothstep(0.64, 0.98, radial));
      float nebula = smoothstep(0.39, 0.75, broad * 0.36 + smoke * 0.47 + filaments * 0.17);
      float knots = smoothstep(0.49, 0.78, smoke * 0.56 + filaments * 0.44);
      float dustLane = (1.0 - 0.88 * cavity) * (0.32 + 0.68 * smoothstep(0.29, 0.68, filaments));
      float boundary = 1.0 - smoothstep(0.86, uRadius, length(p));
      vec3 corePosition = vec3(-0.10 + sin(uTime * 0.29) * 0.045, 0.01, 0.065);
      float nucleus = exp(-length((p - corePosition) * vec3(3.1, 4.2, 2.5)) * 2.08);
      float baseDepth = smoothstep(0.34, 0.83, -p.y);
      float centerDepth = 1.0 - smoothstep(0.13, 0.94, length(p * vec3(1.0, 1.07, 0.83)));
      float density = (0.25 + 0.22 * nebula + 2.85 * centerDepth * (0.48 + 0.52 * broad)
        + 7.4 * disc * (0.055 + arm * 0.945) * nebula) * boundary;
      float glassDensity = 0.82 + 3.1 * baseDepth;
      float combinedDensity = density + glassDensity;
      float alpha = 1.0 - exp(-combinedDensity * stride);
      float luminousGas = nebula * (0.035 + disc * (0.15 + 1.19 * pow(arm, 2.0))) * dustLane;
      vec3 color = mix(vec3(0.003, 0.004, 0.027), vec3(0.58, 0.19, 1.28),
        smoothstep(0.08, 0.56, luminousGas * (0.15 + 1.05 * knots)));
      color += vec3(0.67, 0.31, 0.19) * (nucleus * knots * 0.32 + disc * pow(arm, 4.0) * dustLane * 0.18);
      vec3 glassTint = mix(vec3(0.0025, 0.0035, 0.014), vec3(0.0015, 0.002, 0.008), baseDepth);
      vec3 emission = (color * density + glassTint * glassDensity) / combinedDensity;
      float brightArm = disc * pow(arm, 2.4) * pow(nebula, 1.25) * (0.12 + 0.99 * knots) * dustLane;
      vec3 cloudBlue = vec3(0.28, 0.66, 2.26);
      vec3 cloudViolet = vec3(2.4, 0.53, 2.32);
      vec3 cloudColor = mix(cloudBlue, cloudViolet, smoothstep(0.22, 0.78, broad));
      vec3 starlight = nucleus * vec3(1.15, 0.50, 0.42) * knots * dustLane * mix(0.4, 1.0, outside)
        + cloudColor * (brightArm * 1.6 + illuminatedEdge * nebula * disc * dustLane * 0.92) * (1.0 + uCrystalHover * 0.12);
      light += (emission * alpha + starlight * boundary * stride) * transmittance;
      transmittance *= 1.0 - alpha;
    }

    float inside = 1.0 - smoothstep(0.96, 1.095, lensDistance);
    float galaxyBacking = (1.0 - smoothstep(0.69, 1.05, projectedRadius)) * outside;
    float backing = max(galaxyBacking, max(baseMask * outside, inside));
    light += vec3(0.008, 0.005, 0.026) * transmittance * backing;
    float alpha = 1.0 - transmittance * (1.0 - backing);
    // Let the clear glass take over gradually at grazing angles. Refraction
    // otherwise gives even a tangent ray a long path through the nebula.
    float clearMargin = smoothstep(0.83, 1.065, projectedRadius) * outside * (1.0 - 0.57 * baseMask);
    gl_FragColor = vec4(light / max(alpha, 0.001), alpha * (1.0 - clearMargin * 0.54));
  }
`;

export function createCrystal(scene: THREE.Scene, renderer: THREE.WebGLRenderer, mobile: boolean) {
  const vessel = new THREE.SphereGeometry(CRYSTAL_RADIUS, 72, 54);
  const uTime = { value: 0 };
  const uCrystalHover = { value: 0 };
  const pointerRay = new THREE.Raycaster();
  const hitSphere = new THREE.Sphere(CRYSTAL_CENTER, CRYSTAL_RADIUS);
  const cloud = new THREE.Mesh(vessel, new THREE.ShaderMaterial({
    defines: { STEPS: mobile ? 20 : 32 },
    uniforms: {
      uCenter: { value: CRYSTAL_CENTER },
      uRadius: { value: CRYSTAL_RADIUS },
      uTime,
      uCrystalHover,
    },
    vertexShader: volumeVertex,
    fragmentShader: volumeFragment,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  }));
  cloud.position.copy(CRYSTAL_CENTER);
  cloud.renderOrder = 22;
  scene.add(cloud);

  const glass = new THREE.Mesh(vessel.clone(), new THREE.MeshPhysicalMaterial({
    color: 0xf0f4ff,
    roughness: 0.022,
    ior: GLASS_IOR,
    envMapIntensity: 0.95,
    specularIntensity: 1,
    metalness: 0,
    transparent: true,
    depthWrite: false,
  }));
  glass.material.onBeforeCompile = shader => {
    shader.uniforms.uCrystalHover = uCrystalHover;
    shader.uniforms.uCrystalTime = uTime;
    shader.vertexShader = 'varying vec3 vCrystalWorld;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvCrystalWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;',
    );
    shader.fragmentShader = `
      varying vec3 vCrystalWorld;
      uniform float uCrystalHover;
      uniform float uCrystalTime;

      float coronaNoise(vec3 p) {
        vec3 cell = floor(p);
        vec3 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float bottom = mix(
          mix(fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453),
              fract(sin(dot(cell + vec3(1,0,0), vec3(127.1, 311.7, 74.7))) * 43758.5453), f.x),
          mix(fract(sin(dot(cell + vec3(0,1,0), vec3(127.1, 311.7, 74.7))) * 43758.5453),
              fract(sin(dot(cell + vec3(1,1,0), vec3(127.1, 311.7, 74.7))) * 43758.5453), f.x), f.y);
        cell.z += 1.0;
        float top = mix(
          mix(fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453),
              fract(sin(dot(cell + vec3(1,0,0), vec3(127.1, 311.7, 74.7))) * 43758.5453), f.x),
          mix(fract(sin(dot(cell + vec3(0,1,0), vec3(127.1, 311.7, 74.7))) * 43758.5453),
              fract(sin(dot(cell + vec3(1,1,0), vec3(127.1, 311.7, 74.7))) * 43758.5453), f.x), f.y);
        return mix(bottom, top, f.z);
      }
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', `
      float viewCos = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
      float fresnel = 0.042 + 0.958 * pow(1.0 - viewCos, 5.0);
      vec3 surfaceNormal = normalize(vCrystalWorld - vec3(0.0, 0.2, 0.0));
      vec3 incident = normalize(vCrystalWorld - cameraPosition);
      vec3 entry = surfaceNormal * ${CRYSTAL_RADIUS};
      vec3 intoGlass = refract(incident, surfaceNormal, 1.0 / ${GLASS_IOR});
      float travelInGlass = max(0.0, -2.0 * dot(entry, intoGlass));
      float rim = pow(1.0 - viewCos, 2.8);
      float corona = 0.0;
      vec3 coronaColor = vec3(0.0);
      if (uCrystalHover > 0.001) {
        vec3 drift = vec3(uCrystalTime * 0.14, uCrystalTime * 0.09, -uCrystalTime * 0.071);
        float flow = coronaNoise(surfaceNormal * 6.8 + drift);
        float granules = coronaNoise(surfaceNormal * 26.0 + flow * 3.45 - drift * 1.65);
        float plasma = smoothstep(0.31, 0.81, flow * 0.64 + granules * 0.36);
        float silhouetteFalloff = exp(-viewCos * viewCos * (17.0 - 7.0 * plasma));
        corona = silhouetteFalloff * (0.15 + 0.67 * plasma);
        coronaColor = mix(vec3(0.38, 0.058, 0.92), vec3(0.92, 0.42, 1.38), granules);
      }
      float absorption = 1.0 - exp(-travelInGlass * 0.57);
      float contact = smoothstep(0.43, 0.91, -surfaceNormal.y);
      float glassAlpha = min(0.92, 0.045 + 0.40 * fresnel + 0.12 * absorption
                          + 0.19 * corona * uCrystalHover
                          + 0.29 * contact) * opacity;
      vec3 opticalReflection = totalSpecular * 0.14
        + vec3(0.009, 0.019, 0.039) * rim;
      opticalReflection *= 1.0 - 0.77 * contact;
      opticalReflection += coronaColor * corona * uCrystalHover * (1.0 - 0.70 * contact);
      outgoingLight = opticalReflection * opacity / max(glassAlpha, 0.001);
      diffuseColor.a = glassAlpha;
      #include <opaque_fragment>
    `);
  };
  glass.position.copy(CRYSTAL_CENTER);
  glass.renderOrder = 24;
  scene.add(glass);

  const aura = new THREE.Mesh(new THREE.SphereGeometry(1.22, 40, 30), new THREE.ShaderMaterial({
    uniforms: { uCrystalHover, uTime, uCenter: { value: CRYSTAL_CENTER } },
    vertexShader: volumeVertex,
    fragmentShader: `
      varying vec3 vWorld;
      uniform vec3 uCenter;
      uniform float uCrystalHover;
      uniform float uTime;
      void main() {
        vec3 ray = normalize(vWorld - cameraPosition);
        vec3 towardCenter = uCenter - cameraPosition;
        vec3 closest = ray * dot(towardCenter, ray) - towardCenter;
        float distanceFromGlass = length(closest) - ${CRYSTAL_RADIUS};
        float falloff = exp(-max(distanceFromGlass, 0.0) * 24.0)
          * smoothstep(-0.09, -0.024, distanceFromGlass)
          * (1.0 - smoothstep(0.095, 0.197, distanceFromGlass));
        float variation = 0.79 + 0.21 * sin(dot(closest, vec3(7.5, 10.1, 4.3)) + uTime * 0.72);
        gl_FragColor = vec4(0.49, 0.17, 0.89, falloff * variation * uCrystalHover * 0.19);
      }
    `,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  }));
  aura.position.copy(CRYSTAL_CENTER);
  aura.renderOrder = 25;
  aura.visible = false;
  scene.add(aura);

  const reflectedGlow = new THREE.PointLight(0x9561fd, 0, 2.25, 2);
  reflectedGlow.position.copy(CRYSTAL_CENTER).add(new THREE.Vector3(0, -0.17, 0.26));
  scene.add(reflectedGlow);

  const positions: number[] = [];
  const seeds: number[] = [];
  const count = mobile ? 180 : 420;
  let randomState = 23571;
  const random = () => {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const y = 2 * random() - 1;
    const theta = random() * Math.PI * 2;
    const r = 0.865 * Math.cbrt(random());
    const planar = Math.sqrt(1 - y * y) * r;
    positions.push(Math.cos(theta) * planar, y * r * 0.76, Math.sin(theta) * planar);
    seeds.push(random());
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(seeds, 1));
  const stars = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { uTime, uPixelRatio: { value: renderer.getPixelRatio() } },
    vertexShader: /* glsl */ `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vSeed;
      varying float vAlpha;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((2.8 + aSeed * aSeed * 5.0) / -mv.z, 1.0, 5.2) * uPixelRatio;
        float distanceToCrystal = distance(cameraPosition, modelMatrix[3].xyz);
        float approach = 1.0 - smoothstep(2.15, 5.3, distanceToCrystal);
        float distantStar = smoothstep(0.94, 1.0, aSeed) * 0.22;
        vAlpha = mix(distantStar, 1.0, approach) * smoothstep(0.12, 0.45, -mv.z)
          * (0.61 + 0.39 * sin(aSeed * 90.0 + uTime * 0.8));
        vSeed = aSeed;
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vSeed;
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord - 0.5);
        float core = exp(-r * r * 33.0) * (1.0 - smoothstep(0.32, 0.5, r));
        vec3 color = mix(vec3(0.47, 0.58, 1.0), vec3(1.0, 0.74, 0.44), vSeed);
        gl_FragColor = vec4(color * (1.0 + 0.8 * pow(vSeed, 9.0)), core * vAlpha * (0.25 + vSeed * 0.6));
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  stars.position.copy(CRYSTAL_CENTER);
  stars.renderOrder = 23;
  scene.add(stars);

  const sparkCount = mobile ? 16 : 34;
  const sparkGeometry = new THREE.BufferGeometry();
  sparkGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(sparkCount * 3), 3));
  sparkGeometry.setAttribute('aSeed', new THREE.Float32BufferAttribute(Array.from({ length: sparkCount }, random), 1));
  sparkGeometry.setAttribute('aVariation', new THREE.Float32BufferAttribute(Array.from({ length: sparkCount * 3 }, random), 3));
  const coronaSparks = new THREE.Points(sparkGeometry, new THREE.ShaderMaterial({
    uniforms: { uTime, uCrystalHover, uPixelRatio: { value: renderer.getPixelRatio() } },
    vertexShader: `
      attribute float aSeed;
      attribute vec3 aVariation;
      uniform float uTime;
      uniform float uCrystalHover;
      uniform float uPixelRatio;
      varying float vAlpha;
      varying float vSeed;
      varying float vShape;
      void main() {
        vec4 center = modelViewMatrix * vec4(position, 1.0);
        float distanceToCenter = max(length(center.xyz), ${CRYSTAL_RADIUS} + 0.03);
        float tangentDepth = ${CRYSTAL_RADIUS} * ${CRYSTAL_RADIUS} / distanceToCenter;
        float radius = sqrt(${CRYSTAL_RADIUS} * ${CRYSTAL_RADIUS} - tangentDepth * tangentDepth);
        float cycle = uTime * (0.36 + aVariation.x * 0.98) + aSeed * 17.0;
        float age = fract(cycle);
        float angle = aSeed * 6.2831853 + sin(floor(cycle) * 7.1 + aSeed * 27.3) * 0.37;
        vec2 radial = vec2(cos(angle), sin(angle));
        float drift = age * (0.045 + 0.25 * aVariation.y);
        float lateral = (aVariation.z - 0.5) * 0.17 * age + sin(age * 5.0 + aSeed * 18.0) * age * 0.026;
        center.xy += radial * (radius + 0.007 + drift) + vec2(-radial.y, radial.x) * lateral;
        center.z += tangentDepth + (aVariation.x - 0.5) * 0.13;
        gl_Position = projectionMatrix * center;
        gl_PointSize = clamp((4.8 + 14.0 * pow(aVariation.z, 2.1)) / max(-center.z, 1.0), 1.0, 4.0) * uPixelRatio;
        vAlpha = uCrystalHover * smoothstep(0.01, 0.17, age) * (1.0 - smoothstep(0.28, 0.86, age))
          * (0.18 + 0.64 * smoothstep(-0.74, 0.45, radial.y)) * (0.39 + 0.61 * aVariation.y);
        vSeed = aSeed;
        vShape = aVariation.x;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      varying float vSeed;
      varying float vShape;
      void main() {
        vec2 point = gl_PointCoord - 0.5;
        float angle = vSeed * 6.2831853;
        point = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * point;
        float d = length(point * vec2(1.0 + 0.85 * vShape, 1.0));
        float ember = exp(-d * d * 21.0) * (1.0 - smoothstep(0.26, 0.5, d));
        vec3 color = mix(vec3(0.51, 0.19, 1.12), vec3(1.43, 0.85, 1.70), pow(vSeed, 1.8));
        gl_FragColor = vec4(color, ember * vAlpha);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  coronaSparks.position.copy(CRYSTAL_CENTER);
  coronaSparks.frustumCulled = false;
  coronaSparks.visible = false;
  coronaSparks.renderOrder = 26;
  scene.add(coronaSparks);

  return {
    update(time: number, glassVisibility: number, camera: THREE.Camera, pointer: THREE.Vector2 | null, delta: number, reduced: boolean) {
      let hovered = false;
      if (pointer && glassVisibility > 0) {
        camera.updateMatrixWorld();
        pointerRay.setFromCamera(pointer, camera);
        hovered = pointerRay.ray.intersectsSphere(hitSphere);
      }
      const response = reduced ? 1 : 1 - Math.exp(-delta * 9);
      uCrystalHover.value = THREE.MathUtils.lerp(uCrystalHover.value, Number(hovered), response);
      coronaSparks.visible = !reduced && uCrystalHover.value > 0.01;
      aura.visible = uCrystalHover.value > 0.01;
      reflectedGlow.intensity = 1.9 * uCrystalHover.value;
      uTime.value = time;
      stars.rotation.y = time * 0.065;
      glass.material.opacity = glassVisibility;
      glass.visible = glassVisibility > 0.001;
    },
  };
}
