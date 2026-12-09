// Anna Astra — scene "Immersion". Realistic room: wooden floor, plastered walls,
// window with a moon ray (raymarched volumetric), focused lighting on the cards,
// volumetric fbm fog, fine dust in the light beam.
// Volumetric effect is a port of src/core/volumetric.js from Dioramas (MIT).
// Diorama: user-made GLB (fortune-teller table with a crystal ball), its ball
// is aligned with the scene's glass sphere + cosmos shader.
import * as THREE from 'three';
import { drawOrnamentFrame, paintCardBack } from './card-back';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { Engine, studioEnvironment, prepModel, smooth, reportStatus, type PostOptions } from './engine';
import { createRuneGlow } from './rune-glow';
import { createCrystal, CRYSTAL_CENTER } from './sphere-surface';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

function woodTexture() {
  const S = 1024;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#3a2a18'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) {
    const y = Math.random() * S;
    x.strokeStyle = Math.random() > 0.5
      ? 'rgba(160,118,70,' + (0.06 + Math.random() * 0.12) + ')'
      : 'rgba(16,10,5,' + (0.06 + Math.random() * 0.12) + ')';
    x.lineWidth = 2 + Math.random() * 9;
    x.beginPath();
    x.moveTo(0, y);
    for (let px = 0; px <= S; px += 64) x.lineTo(px, y + Math.sin(px * 0.01 + i) * 6);
    x.stroke();
  }
  for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(10,6,3,.5)'; x.fillRect(i * S / 6, 0, 2, S); }
  for (let i = 0; i < 900; i++) {
    x.fillStyle = 'rgba(200,155,100,' + (Math.random() * 0.06) + ')';
    x.fillRect(Math.random() * S, Math.random() * S, 1.5, 1.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plasterTexture(base: string, blotch: string) {
  const S = 1024;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = base; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) {
    const bx = Math.random() * S, by = Math.random() * S, br = 40 + Math.random() * 180;
    const g = x.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, blotch + (0.10 + Math.random() * 0.14) + ')');
    g.addColorStop(1, blotch + '0)');
    x.fillStyle = g;
    x.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  for (let i = 0; i < 1400; i++) {
    x.fillStyle = 'rgba(215,205,235,' + (Math.random() * 0.05) + ')';
    x.fillRect(Math.random() * S, Math.random() * S, 1.4, 1.4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.4);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function velvetTexture() {
  const S = 512;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  x.fillStyle = '#2a1a42'; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 50; i++) {
    const bx = Math.random() * S, by = Math.random() * S, br = 30 + Math.random() * 90;
    const g = x.createRadialGradient(bx, by, 0, bx, by, br);
    g.addColorStop(0, 'rgba(100,64,160,' + (0.12 + Math.random() * 0.12) + ')');
    g.addColorStop(1, 'rgba(100,64,160,0)');
    x.fillStyle = g; x.fillRect(bx - br, by - br, br * 2, br * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 2);
  t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}


function makeCardFaceTexture(idx: number) {
  const w = 512, h = 864;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#131020'; x.fillRect(0, 0, w, h);
  const vg = x.createRadialGradient(w / 2, h / 2, 80, w / 2, h / 2, 520);
  vg.addColorStop(0, 'rgba(216,183,118,.07)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);
  drawOrnamentFrame(x, w, h);
  x.strokeStyle = 'rgba(233,207,156,.8)'; x.lineWidth = 2;
  x.beginPath(); x.arc(w / 2, h / 2 - 20, 120, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(w / 2, h / 2 - 20, 104, 0, Math.PI * 2); x.stroke();
  x.save(); x.translate(w / 2, h / 2 - 20);
  x.strokeStyle = '#F2DCA8'; x.fillStyle = '#F2DCA8'; x.lineWidth = 4;
  if (idx === 0) {
    x.beginPath(); x.arc(0, 0, 64, -Math.PI / 2, Math.PI / 2, false);
    x.arc(-26, 0, 64, Math.PI / 2, -Math.PI / 2, true);
    x.closePath(); x.fill();
  } else if (idx === 1) {
    x.beginPath(); x.arc(0, 0, 42, 0, Math.PI * 2); x.fill();
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      x.beginPath(); x.moveTo(Math.cos(a) * 56, Math.sin(a) * 56); x.lineTo(Math.cos(a) * 84, Math.sin(a) * 84); x.stroke();
    }
  } else if (idx === 2) {
    x.beginPath();
    for (let j = 0; j < 4; j++) {
      const aa = -Math.PI / 2 + j * Math.PI / 2, a2 = aa + Math.PI / 4;
      x.lineTo(Math.cos(aa) * 88, Math.sin(aa) * 88); x.lineTo(Math.cos(a2) * 20, Math.sin(a2) * 20);
    }
    x.closePath(); x.fill();
  } else {
    x.beginPath(); x.arc(0, 0, 46, 0, Math.PI * 2); x.fill();
    x.beginPath(); x.ellipse(0, 0, 86, 26, -0.35, 0, Math.PI * 2); x.stroke();
  }
  x.restore();
  x.fillStyle = '#D8B776';
  x.font = '500 58px Georgia, serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(['I', 'II', 'III', 'IV'][idx], w / 2, h - 86);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeCardBackTexture() {
  const c = paintCardBack();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const RUNES: number[][][] = [
  [[[.34, .12], [.34, .88]], [[.34, .30], [.68, .14]], [[.34, .52], [.68, .36]]],
  [[[.30, .12], [.30, .88]], [[.70, .12], [.70, .72], [.30, .88]]],
  [[[.38, .12], [.38, .88]], [[.38, .32], [.68, .47], [.38, .62]]],
  [[[.36, .12], [.36, .88]], [[.36, .28], [.68, .44]], [[.36, .48], [.68, .64]]],
  [[[.34, .12], [.34, .88]], [[.34, .16], [.68, .40], [.34, .60], [.68, .88]]],
];

function makeRuneTexture(strokes: number[][]) {
  const S = 256;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(S * 0.4, S * 0.35, 10, S / 2, S / 2, S * 0.52);
  g.addColorStop(0, '#3d3550'); g.addColorStop(0.7, '#282238'); g.addColorStop(1, '#191428');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(46, 20);
  x.quadraticCurveTo(S / 2, 6, S - 46, 22);
  x.quadraticCurveTo(S - 14, S / 2, S - 44, S - 22);
  x.quadraticCurveTo(S / 2, S - 8, 44, S - 24);
  x.quadraticCurveTo(12, S / 2, 46, 20);
  x.closePath(); x.fill();
  strokes.forEach(st => {
    ([[2, 3, 'rgba(10,8,16,.8)', 15], [0, 0, '#E6D6AC', 9]] as const).forEach(cfg => {
      x.strokeStyle = cfg[2]; x.lineWidth = cfg[3]; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath();
      st.forEach((p, i) => {
        const px = p[0] * S + cfg[0], py = p[1] * S + cfg[1];
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      });
      x.stroke();
    });
  });
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ---- volumetric light: port of volumetric.js from Dioramas (MIT) ---- */
const VOL_FRAG = `
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
uniform vec3 uCamPos;
uniform int uCount;
uniform vec3 uLPos[4];
uniform vec3 uLDir[4];
uniform vec3 uLCol[4];
uniform vec2 uLCone[4];
uniform float uLRange[4];
uniform float uDensity;
uniform float uTime;
uniform float uNoise;
uniform float uNoiseScale;
uniform float uMaxDist;
uniform vec3 uWind;
uniform float uFloorY;
uniform float uRoomFade;
float vhash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(vhash(i), vhash(i + vec3(1,0,0)), f.x), mix(vhash(i + vec3(0,1,0)), vhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vhash(i + vec3(0,0,1)), vhash(i + vec3(1,0,1)), f.x), mix(vhash(i + vec3(0,1,1)), vhash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (uCount == 0) {
    outputColor = inputColor;
    return;
  }
  vec4 clip = vec4(uv * 2. - 1., depth * 2. - 1., 1.);
  vec4 vp = uProjInv * clip; vp /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.)).xyz;
  vec3 ro = uCamPos;
  vec3 rd = wp - ro;
  float len = min(length(rd), uMaxDist);
  rd = normalize(rd);
  vec3 fromCrystal = ro - vec3(0.0, 0.2, 0.0);
  float crystalB = dot(fromCrystal, rd);
  float crystalH = crystalB * crystalB - dot(fromCrystal, fromCrystal) + 1.02 * 1.02;
  if (crystalH > 0.0 && crystalB < 0.0) {
    float crystalEntry = -crystalB - sqrt(crystalH);
    if (crystalEntry > 0.0) {
      float silhouetteFade = smoothstep(0.0, 0.26, crystalH);
      len = mix(len, min(len, crystalEntry), silhouetteFade);
    }
  }
  const int STEPS = 18;
  float stepL = len / float(STEPS);
  float jitter = mix(0.25, 0.75, vnoise(vec3(uv * 52.0, 0.0)));
  vec3 acc = vec3(0.);
  float transmittance = 1.0;
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + jitter) * stepL;
    vec3 p = ro + rd * t;
    vec3 q = p * uNoiseScale + uWind * uTime;
    float n = vnoise(q);
    float foregroundClearance = 1.0 - smoothstep(-1.1, 1.65, p.z);
    float dens = uDensity * mix(1.0, n * n * 2.4, uNoise) * smoothstep(uFloorY - 0.2, uFloorY + 0.6, p.y) * foregroundClearance;
    float lowMist = exp(-max(p.y - uFloorY, 0.0) * 1.6);
    float distant = smoothstep(1.0, 6.0, t);
    float extinction = (0.024 + lowMist * 0.24) * (0.45 + n) * distant * uRoomFade;
    float scatter = 1.0 - exp(-extinction * stepL);
    acc += vec3(0.039, 0.038, 0.066) * scatter * transmittance;
    for (int l = 0; l < 4; l++) {
      if (l >= uCount) break;
      vec3 dv = p - uLPos[l];
      float dist = max(length(dv), 1e-3);
      float c = dot(dv / dist, uLDir[l]);
      float cone = smoothstep(uLCone[l].x, uLCone[l].y, c);
      float att = 1.0 / (1.0 + dist * dist * uLRange[l]);
      acc += uLCol[l] * cone * att * dens * stepL * transmittance;
    }
    transmittance *= 1.0 - scatter;
  }
  outputColor = vec4(inputColor.rgb * transmittance + acc, inputColor.a);
}`;

class VolumetricSpotEffect extends Effect {
  private camera: THREE.PerspectiveCamera;
  private lights: Array<{ light: THREE.SpotLight; scale: number; range: number; softness: number }> = [];
  private p = new THREE.Vector3();
  private d = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, { density = 0.12, noise = 0.82, noiseScale = 1.2, maxDist = 26, wind = [0.02, 0.05, 0.01], floorY = -0.85 }:
    { density?: number; noise?: number; noiseScale?: number; maxDist?: number; wind?: [number, number, number]; floorY?: number } = {}) {
    const vec3s = () => [0, 1, 2, 3].map(() => new THREE.Vector3());
    super('VolumetricSpotEffect', VOL_FRAG, {
      attributes: EffectAttribute.DEPTH,
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, THREE.Uniform>([
        ['uProjInv', new THREE.Uniform(new THREE.Matrix4())],
        ['uCamWorld', new THREE.Uniform(new THREE.Matrix4())],
        ['uCamPos', new THREE.Uniform(new THREE.Vector3())],
        ['uCount', new THREE.Uniform(0)],
        ['uLPos', new THREE.Uniform(vec3s())],
        ['uLDir', new THREE.Uniform(vec3s())],
        ['uLCol', new THREE.Uniform(vec3s())],
        ['uLCone', new THREE.Uniform([0, 1, 2, 3].map(() => new THREE.Vector2(0.9, 0.95)))],
        ['uLRange', new THREE.Uniform([0.05, 0.05, 0.05, 0.05])],
        ['uDensity', new THREE.Uniform(density)],
        ['uTime', new THREE.Uniform(0)],
        ['uNoise', new THREE.Uniform(noise)],
        ['uNoiseScale', new THREE.Uniform(noiseScale)],
        ['uMaxDist', new THREE.Uniform(maxDist)],
        ['uWind', new THREE.Uniform(new THREE.Vector3(...wind))],
        ['uFloorY', new THREE.Uniform(floorY)],
        ['uRoomFade', new THREE.Uniform(1)],
      ]),
    });
    this.camera = camera;
  }

  add(light: THREE.SpotLight, { scale = 0.02, range = 0.04, softness = 0.12 }: { scale?: number; range?: number; softness?: number } = {}) {
    this.lights.push({ light, scale, range, softness });
    return this;
  }

  setRoomFade(fade: number) {
    this.uniforms.get('uRoomFade')!.value = fade;
  }

  update(): void {
    const u = this.uniforms;
    const cam = this.camera;
    (u.get('uProjInv') as THREE.Uniform<THREE.Matrix4>).value.copy(cam.projectionMatrixInverse);
    (u.get('uCamWorld') as THREE.Uniform<THREE.Matrix4>).value.copy(cam.matrixWorld);
    (u.get('uCamPos') as THREE.Uniform<THREE.Vector3>).value.setFromMatrixPosition(cam.matrixWorld);
    (u.get('uTime') as THREE.Uniform<number>).value += 1 / 60;
    const n = this.lights.some(({ light }) => light.intensity > 0) ? Math.min(4, this.lights.length) : 0;
    (u.get('uCount') as THREE.Uniform<number>).value = n;
    for (let i = 0; i < n; i++) {
      const it = this.lights[i];
      it.light.updateMatrixWorld();
      it.light.target.updateMatrixWorld();
      this.p.setFromMatrixPosition(it.light.matrixWorld);
      this.d.setFromMatrixPosition(it.light.target.matrixWorld).sub(this.p).normalize();
      (u.get('uLPos') as THREE.Uniform<THREE.Vector3[]>).value[i].copy(this.p);
      (u.get('uLDir') as THREE.Uniform<THREE.Vector3[]>).value[i].copy(this.d);
      const on = it.light.visible ? it.light.intensity * it.scale : 0;
      (u.get('uLCol') as THREE.Uniform<THREE.Vector3[]>).value[i].set(it.light.color.r * on, it.light.color.g * on, it.light.color.b * on);
      const outer = Math.cos(it.light.angle);
      const inner = Math.cos(it.light.angle * (1 - Math.max(it.light.penumbra, it.softness)));
      (u.get('uLCone') as THREE.Uniform<THREE.Vector2[]>).value[i].set(outer, inner);
      (u.get('uLRange') as THREE.Uniform<number[]>).value[i] = it.range;
    }
  }
}

export interface AstraWorld {
  setProgress: (p: number) => void;
  setPaused: (paused: boolean) => void;
  dispose: () => void;
  /** resolves when the diorama model finished loading (success or fallback) */
  whenReady: Promise<void>;
}

export function createWorld(canvas: HTMLCanvasElement, opts: {
  onReady?: () => void;
  onPerformanceFallback?: () => void;
} = {}): AstraWorld {
  reportStatus('✓ сборка сцены…');
  const MOBILE = innerWidth < 760;
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let moonSpot: THREE.SpotLight;
  let volume: VolumetricSpotEffect | undefined;

  let resolveReady!: () => void;
  const whenReady = new Promise<void>(res => { resolveReady = res; });
  let readySettled = false;
  let modelSettled = false;
  const settleReady = () => { if (!readySettled) { readySettled = true; resolveReady(); opts.onReady?.(); } };
  const engine = new Engine({
    canvas, fov: 45, background: 0x050309, exposure: 0.82,
    dpr: MOBILE ? 1 : undefined,
    shadows: !MOBILE,
    post: (MOBILE
      ? { ao: false, depthTexture: false, smaa: false, noise: false, bloom: { intensity: 0.75, luminanceThreshold: 0.8, levels: 4 }, tone: 'agx', vignette: { offset: 0.26, darkness: 0.74 } }
      : { ao: false, depthTexture: true, noise: false,
          bloom: { intensity: 1.0, luminanceThreshold: 0.78, mipmapBlur: true, radius: 0.72, levels: 5 }, tone: 'agx',
          vignette: { offset: 0.26, darkness: 0.8 },
          extra: (camera) => {
            volume = new VolumetricSpotEffect(camera, { density: 0.13, noise: 0.65, noiseScale: 0.95, maxDist: 26, floorY: -1.7 });
            volume.add(moonSpot, { scale: 0.047, range: 0.026, softness: 0.27 });
            return [volume];
          } }) as PostOptions,
  });
  // Safety: never wait longer than 9s for the model.
  const readyGuard = window.setTimeout(() => { modelSettled = true; }, 9000);
  engine.onAfterRender(() => {
    if (modelSettled && !readySettled) settleReady();
  });
  const { scene, camera, renderer } = engine;

  const envTex = studioEnvironment(renderer, {
    top: 0x0d0a1c, bottom: 0x04030a,
    panels: [
      { pos: [-6, 2, 3], size: [4, 3], intensity: 0.5, color: 0xffb45e },
      { pos: [6, 3, -2], size: [3, 5], intensity: 0.35, color: 0x8f7bff },
    ],
  });
  scene.environment = envTex;
  reportStatus('✓ PMREM-свет (студия)');
  scene.fog = new THREE.FogExp2(0x080712, 0.078);
  camera.position.set(0, 0.85, 7.2);

  scene.add(new THREE.HemisphereLight(0xb9afc5, 0x242037, 0.62));

  const spot = (color: number, power: number, angle: number, from: [number, number, number], to: [number, number, number]) => {
    const light = new THREE.SpotLight(color, power, 14, angle, 0.92, 2);
    light.position.set(...from);
    light.target.position.set(...to);
    scene.add(light, light.target);
    return light;
  };
  const mainCardPower = 76;
  const deckPower = 46;
  const spherePower = 49;
  const runeFillPower = 32;
  const moonPower = 24;
  const cardKey = spot(0xffdfaa, mainCardPower, 0.29, [3.8, 1.65, 2.45], [1.55, -0.25, 0.2]);
  const deckKey = spot(0xe9c5a5, deckPower, 0.24, [-3.35, 1.25, 1.9], [-1.52, -0.72, 0.25]);
  const sphereKey = spot(0xdcd1ff, spherePower, 0.31, [-1.65, 1.95, 2.7], [0, 0.32, 0.1]);
  const runeFill = spot(0xd9c8b7, runeFillPower, 0.49, [0, 1.45, 4.8], [0, -0.83, 1.35]);
  moonSpot = spot(0xa6b6ff, moonPower, 0.16, [3.8, 3.15, -7.9], [0.2, 0.45, 0.1]);

  /* ---- room ---- */
  const room = new THREE.Group();
  scene.add(room);
  const roomMats: Array<{ mat: THREE.MeshStandardMaterial; base: number }> = [];
  const reg = (o: THREE.Object3D) => o.traverse(n => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh || !mesh.material) return;
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => {
      const std = m as THREE.MeshStandardMaterial;
      std.transparent = true;
      std.envMapIntensity = std.envMapIntensity ?? 0.28;
      roomMats.push({ mat: std, base: std.opacity ?? 1 });
    });
  });

  // Both surfaces share a soft contact shadow at the room junction.
  const shadeRoomCorners = (mat: THREE.MeshStandardMaterial) => {
    mat.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 vRoomPosition;\n' + shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvRoomPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
      );
      shader.fragmentShader = 'varying vec3 vRoomPosition;\n' + shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float corner = min(abs(vRoomPosition.x + 9.5), abs(vRoomPosition.z + 8.4));
         float join = length(vec2(corner, vRoomPosition.y + 1.62));
         outgoingLight = mix(vec3(0.006, 0.006, 0.012), outgoingLight, smoothstep(0.08, 1.45, join));
         #include <opaque_fragment>`,
      );
    };
  };

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 22),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.65, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.62, -2);
  floor.receiveShadow = true;
  room.add(floor); reg(floor);

  const wallBack = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 11),
    new THREE.MeshStandardMaterial({ color: 0x807986, map: plasterTexture('#2a2338', 'rgba(90,70,150,'), roughness: 0.95 }),
  );
  wallBack.position.set(0, 3.2, -8.4);
  wallBack.receiveShadow = true;
  room.add(wallBack); reg(wallBack);

  const wallLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 11),
    new THREE.MeshStandardMaterial({ color: 0x807986, map: plasterTexture('#322a4a', 'rgba(110,90,190,'), roughness: 0.95 }),
  );
  wallLeft.rotation.y = Math.PI / 2;
  wallLeft.position.set(-9.5, 3.2, -2.8);
  wallLeft.receiveShadow = true;
  room.add(wallLeft); reg(wallLeft);
  shadeRoomCorners(floor.material);
  shadeRoomCorners(wallBack.material);
  shadeRoomCorners(wallLeft.material);

  const alcove = new THREE.Group();
  alcove.position.set(3.8, 2.05, -8.17);
  room.add(alcove);
  const trim = new THREE.MeshStandardMaterial({ color: 0x30243b, roughness: 0.82 });
  const windowShape = new THREE.Shape();
  windowShape.moveTo(-1.16, -1.65);
  windowShape.lineTo(1.16, -1.65);
  windowShape.lineTo(1.16, 0.65);
  windowShape.absarc(0, 0.65, 1.16, 0, Math.PI, false);
  windowShape.closePath();
  const night = new THREE.Mesh(new THREE.ShapeGeometry(windowShape, 48), new THREE.ShaderMaterial({
    uniforms: { uOpacity: { value: 1 } },
    transparent: true,
    vertexShader: `
      varying vec2 vWindow;
      void main() {
        vWindow = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vWindow;
      uniform float uOpacity;
      void main() {
        vec2 p = vWindow;
        float moon = length(p - vec2(-0.31, 0.89));
        float horizon = 1.0 - smoothstep(0.0, 1.7, abs(p.y + 0.7));
        vec3 color = mix(vec3(0.026, 0.032, 0.077), vec3(0.085, 0.10, 0.19), horizon);
        color += exp(-moon * 4.2) * vec3(0.24, 0.29, 0.53);
        color += (1.0 - smoothstep(0.137, 0.146, moon)) * vec3(0.71, 0.76, 0.95);
        float cloud = sin(p.x * 2.9 + p.y * 8.0) * 0.12 + sin(p.x * 5.2) * 0.05;
        color *= 1.0 - 0.55 * exp(-abs(p.y - cloud + 0.23) * 14.0);
        gl_FragColor = vec4(color, uOpacity);
      }
    `,
  }));
  alcove.add(night);
  const archCurve = new THREE.EllipseCurve(0, 0.65, 1.19, 1.19, 0, Math.PI);
  const archPath = new THREE.CatmullRomCurve3(archCurve.getPoints(32).map(p => new THREE.Vector3(p.x, p.y, 0.05)));
  alcove.add(new THREE.Mesh(new THREE.TubeGeometry(archPath, 48, 0.065, 8, false), trim));
  const beam = (w: number, h: number, depth: number, x: number, y: number) => {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(w, h, depth), trim);
    piece.position.set(x, y, depth / 2);
    alcove.add(piece);
  };
  beam(0.14, 2.34, 0.18, -1.19, -0.5);
  beam(0.14, 2.34, 0.18, 1.19, -0.5);
  beam(2.68, 0.15, 0.46, 0, -1.67);
  beam(0.07, 3.38, 0.11, 0, 0.04);
  beam(2.36, 0.08, 0.11, 0, 0.28);
  reg(alcove);

  const table = new THREE.Mesh(
    new THREE.CylinderGeometry(4.4, 4.6, 0.28, 64),
    new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.55, metalness: 0.08 }),
  );
  table.position.y = -1.48;
  table.receiveShadow = true; table.castShadow = true;
  room.add(table); reg(table);

  const cloth = new THREE.Mesh(
    new THREE.CircleGeometry(3.6, 64),
    new THREE.MeshStandardMaterial({ map: velvetTexture(), roughness: 0.85, metalness: 0 }),
  );
  cloth.rotation.x = -Math.PI / 2;
  cloth.position.y = -1.335;
  cloth.receiveShadow = true;
  room.add(cloth); reg(cloth);

  /* procedural props — hidden as soon as the author diorama arrives */
  const props = new THREE.Group();
  room.add(props);

  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.46, 0.14, 32),
    new THREE.MeshStandardMaterial({ color: 0x8a6a30, metalness: 0.9, roughness: 0.3 }),
  );
  stand.position.y = -0.865;
  stand.castShadow = true;
  props.add(stand); reg(stand);

  const crystal = createCrystal(scene, renderer, MOBILE);
  const crystalStart = performance.now();

  const cardSideMat = new THREE.MeshStandardMaterial({ color: 0x8a6d3a, roughness: 0.5, metalness: 0.35 });
  const cardBackMat = new THREE.MeshStandardMaterial({ map: makeCardBackTexture(), roughness: 0.55, metalness: 0.2 });
  const cardGeo = new THREE.BoxGeometry(0.78, 0.035, 1.3);
  const faceMat = (i: number) => new THREE.MeshStandardMaterial({ map: makeCardFaceTexture(i), roughness: 0.55, metalness: 0.2 });
  ([[-1.75, 0.55, 0.5, 0], [-1.6, 0.66, 0.66, 0.045]] as const).forEach(d => {
    const m = new THREE.Mesh(cardGeo, [cardSideMat, cardSideMat, cardSideMat, cardSideMat, cardBackMat, faceMat(0)]);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = d[2];
    m.position.set(d[0], -0.8325 + d[3], d[1]);
    m.castShadow = true; m.receiveShadow = true;
    props.add(m);
  });
  const rFlat = new THREE.Mesh(cardGeo, [cardSideMat, cardSideMat, cardSideMat, cardSideMat, cardBackMat, faceMat(2)]);
  rFlat.rotation.x = -Math.PI / 2;
  rFlat.rotation.z = -0.35;
  rFlat.position.set(1.7, -0.8325, 0.8);
  rFlat.castShadow = true;
  props.add(rFlat);
  const lean = new THREE.Mesh(cardGeo, [cardSideMat, cardSideMat, cardSideMat, cardSideMat, faceMat(1), cardBackMat]);
  lean.position.set(1.02, -0.24, 0.22);
  lean.rotation.set(-0.32, -0.5, 0.06);
  lean.castShadow = true;
  props.add(lean);

  const stoneSide = new THREE.MeshStandardMaterial({ color: 0x4a4458, roughness: 0.95 });
  const stoneGeo = new THREE.CylinderGeometry(0.2, 0.24, 0.09, 7);
  ([[-0.9, 1.15, 0.3, 0], [-2.35, -0.3, -0.8, 1], [2.35, -0.15, 1.2, 2], [0.45, 1.6, -0.4, 3], [-1.35, -1.45, 2.0, 4]] as const).forEach(d => {
    const topMat = new THREE.MeshStandardMaterial({ map: makeRuneTexture(RUNES[d[3]]), roughness: 0.9 });
    const m = new THREE.Mesh(stoneGeo, [stoneSide, topMat, stoneSide]);
    m.position.set(d[0], -0.805, d[1]);
    m.rotation.y = d[2];
    m.scale.set(1 + Math.random() * 0.25, 1, 1 + Math.random() * 0.3);
    m.castShadow = true; m.receiveShadow = true;
    props.add(m);
  });
  reg(props);

  /* ---- DUST (fine motes in the moon beam) ---- */
  const dustN = MOBILE ? 360 : 1000;
  const dustGeo = new THREE.BufferGeometry();
  const dpos = new Float32Array(dustN * 3), dseed = new Float32Array(dustN), dsize = new Float32Array(dustN);
  const beamPos = moonSpot.position;
  const beamOffset = moonSpot.target.position.clone().sub(beamPos);
  const beamLen = beamOffset.length();
  const beamDir = beamOffset.normalize();
  const beamSide = new THREE.Vector3().crossVectors(beamDir, new THREE.Vector3(0, 1, 0)).normalize();
  const beamUp = new THREE.Vector3().crossVectors(beamSide, beamDir);
  const mote = new THREE.Vector3();
  for (let i = 0; i < dustN; i++) {
    if (i < dustN * 0.72) {
      const distance = Math.random() * (beamLen + 1);
      const radius = Math.sqrt(Math.random()) * (0.18 + distance * 0.13);
      const angle = Math.random() * Math.PI * 2;
      mote.copy(beamPos).addScaledVector(beamDir, distance)
        .addScaledVector(beamSide, radius * Math.cos(angle))
        .addScaledVector(beamUp, radius * Math.sin(angle));
    } else {
      mote.set((Math.random() - 0.5) * 12, Math.random() * 4 - 1.3, Math.random() * 12 - 7);
    }
    mote.toArray(dpos, i * 3);
    dseed[i] = Math.random();
    dsize[i] = 0.25 + 0.85 * Math.pow(Math.random(), 3);
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dseed, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dsize, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uFade: { value: 1 },
      uBeamPos: { value: beamPos }, uBeamDir: { value: beamDir }, uBeamLen: { value: beamLen },
    },
    vertexShader: [
      'attribute float aSeed; attribute float aSize;',
      'uniform float uTime; uniform float uPR;',
      'uniform vec3 uBeamPos; uniform vec3 uBeamDir; uniform float uBeamLen;',
      'varying float vB; varying float vWarm;',
      'void main(){',
      '  vec3 p = position;',
      '  float s = aSeed * 6.28318;',
      '  p.x += sin(uTime * 0.18 + s) * 0.24;',
      '  p.y += sin(uTime * 0.12 + s * 1.7) * 0.17;',
      '  p.z += cos(uTime * 0.13 + s) * 0.19;',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '  vec3 pa = p - uBeamPos;',
      '  float tt = clamp(dot(pa, uBeamDir), 0.0, uBeamLen);',
      '  float dd = length(pa - uBeamDir * tt);',
      '  float tw = 0.83 + 0.17 * sin(uTime * (0.3 + aSeed * 0.7) + s);',
      '  float nearFade = smoothstep(0.13, 1.05, -mv.z);',
      '  float lit = 1.0 - smoothstep(0.1, 0.35 + tt * 0.16, dd);',
      '  vec3 ray = normalize(p - cameraPosition);',
      '  vec3 toBall = vec3(0.0, 0.2, 0.0) - cameraPosition;',
      '  float silhouette = length(toBall - ray * max(0.0, dot(toBall, ray)));',
      '  float clearGlass = smoothstep(1.05, 1.24, silhouette);',
      '  vWarm = exp(-distance(p, vec3(1.75,-0.35,0.5)) * 0.85);',
      '  vB = (0.025 + 0.52 * lit + vWarm * 0.12) * tw * nearFade * clearGlass;',
      '  gl_PointSize = clamp(aSize * uPR * (18.0 / max(0.2, -mv.z)), 1.0, 6.0 * uPR);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'varying float vB; varying float vWarm; uniform float uFade;',
      'void main(){',
      '  vec2 q = gl_PointCoord - 0.5;',
      '  float r = length(q);',
      '  float a = exp(-r * r * 22.0) * (1.0 - smoothstep(0.32, 0.5, r));',
      '  vec3 color = mix(vec3(0.56,0.68,1.0), vec3(1.0,0.63,0.28), min(1.0, vWarm * 2.0));',
      '  gl_FragColor = vec4(color, a * vB * uFade);',
      '}',
    ].join('\n'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* ---- drifting smoke behind the diorama ---- */
  const smokeMin = new THREE.Vector3(-15, -2.0, -8.38);
  const smokeMax = new THREE.Vector3(15, 1.65, -3.2);
  const smokeMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uMin: { value: smokeMin }, uMax: { value: smokeMax },
      uTime: { value: 0 }, uFade: { value: 1 },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform vec3 uMin;
      uniform vec3 uMax;
      uniform float uTime;
      uniform float uFade;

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
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
          f.z
        );
      }

      void main() {
        vec3 ray = normalize(vWorld - cameraPosition);
        vec3 inverseRay = (step(vec3(0.0), ray) * 2.0 - 1.0) / max(abs(ray), vec3(0.0001));
        vec3 exitDistances = max((uMin - vWorld) * inverseRay, (uMax - vWorld) * inverseRay);
        float span = max(0.0, min(exitDistances.x, min(exitDistances.y, exitDistances.z)));
        if (span < 0.001) discard;
        const int steps = 20;
        float stride = span / float(steps);
        float transmittance = 1.0;
        vec3 scatter = vec3(0.0);
        float jitter = mix(0.25, 0.75, noise(vWorld * 4.0));

        for (int i = 0; i < steps; i++) {
          vec3 p = vWorld + ray * (float(i) + jitter) * stride;
          vec3 q = p * vec3(0.54, 1.5, 0.72) + vec3(-uTime * 0.18, -uTime * 0.08, uTime * 0.06);
          float drift = noise(q * 0.66);
          vec3 warped = q + vec3(drift * 1.8, drift * 1.25, 0.0);
          float cloud = noise(warped);
          float tendril = smoothstep(0.37, 0.77, cloud);
          float height = 1.0 - smoothstep(-1.22, 1.1 + (drift - 0.5) * 0.9, p.y);
          float behind = 1.0 - smoothstep(-7.65, -3.25, p.z);
          float density = (0.25 + tendril * 0.77) * height * behind;
          float alpha = 1.0 - exp(-density * stride);
          float lit = smoothstep(0.2, 4.7, p.x) * tendril;
          vec3 color = mix(vec3(0.008, 0.008, 0.016), vec3(0.07, 0.074, 0.13), lit);
          scatter += color * alpha * transmittance;
          transmittance *= 1.0 - alpha;
        }

        float alpha = 1.0 - transmittance;
        gl_FragColor = vec4(scatter / max(alpha, 0.0001), alpha * uFade);
      }
    `,
  });
  const smokeSize = smokeMax.clone().sub(smokeMin);
  const smoke = new THREE.Mesh(new THREE.BoxGeometry(smokeSize.x, smokeSize.y, smokeSize.z), smokeMaterial);
  smoke.position.copy(smokeMin).addScaledVector(smokeSize, 0.5);
  smoke.renderOrder = 20;
  scene.add(smoke);

  /* ---- PBR diorama ---- */
  const gltfLoader = new GLTFLoader();
  let runeGlow: ReturnType<typeof createRuneGlow> | undefined;

  /* The fortune-teller table diorama (Anna's own model, /astra/models/astra-diorama.glb).
     Its ball is baked into the model — measured from geometry:
     center (0, 0.090, -0.156), R 0.332. We scale the model so its ball exactly
     matches the scene glass sphere + cosmos at (0, 0.2, 0), R 1.0. */
  const DIORAMA_BALL = { x: 0.0, y: 0.090, z: -0.156, r: 0.332 };
  const BALL_TARGET = CRYSTAL_CENTER;
  /* GitHub Pages hosts the site under /anna-astra/ — asset paths get the base
     prefix at build time (NEXT_PUBLIC_BASE_PATH); local dev uses '' */
  const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
  const MODEL_URL = BASE + (MOBILE ? '/astra/models/astra-diorama-mobile.glb' : '/astra/models/astra-diorama.glb');
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  gltfLoader.load(MODEL_URL, gltf => {
    try {
      const obj = gltf.scene;
      const s = 1.0 / DIORAMA_BALL.r;
      obj.scale.setScalar(s);
      obj.position.set(
        BALL_TARGET.x - DIORAMA_BALL.x * s,
        BALL_TARGET.y - DIORAMA_BALL.y * s,
        BALL_TARGET.z - DIORAMA_BALL.z * s,
      );
      room.add(obj);
      prepModel(obj, renderer, { cast: false, receive: true, env: 0.2 });
      runeGlow = createRuneGlow(obj, scene, renderer);
      reg(obj);
      props.visible = false;
      table.visible = false;
      reportStatus('✓ диорама установлена — её шар совмещён со стеклом');
    } catch (e) {
      console.warn('[Astra] модель не размещена:', e);
      reportStatus('✗ модель не размещена — показан процедурный реквизит');
    } finally {
      window.clearTimeout(readyGuard);
      modelSettled = true;
    }
  }, undefined, () => {
    reportStatus('… модель недоступна — показан процедурный реквизит');
    window.clearTimeout(readyGuard);
    modelSettled = true;
  });

  /* ---- Poly Haven textures (CC0): floor / walls / cloth ---- */
  const texLoader = new THREE.TextureLoader();
  const PH = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/astra/textures/';
  const ph = (file: string, rep: [number, number], srgb: boolean, set: (t: THREE.Texture) => void) => {
    const url = MOBILE ? PH + 'mobile/' + file.replace(/\.jpg$/, '.webp') : PH + file;
    texLoader.load(url, t => {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(rep[0], rep[1]);
      t.anisotropy = 8;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      set(t);
    }, undefined, () => { /* procedural fallbacks remain */ });
  };
  try {
    const floorMat = floor.material as THREE.MeshStandardMaterial;
    ph('wood_diff_1k.jpg', [3, 2.6], true, t => { floorMat.map = t; floorMat.roughness = 0.6; floorMat.needsUpdate = true; });
    ph('wood_nor_1k.jpg', [3, 2.6], false, t => { floorMat.normalMap = t; floorMat.normalScale.set(0.7, 0.7); floorMat.needsUpdate = true; });

    const backMat = wallBack.material as THREE.MeshStandardMaterial;
    ph('brick_diff_2k.jpg', [7, 3.5], true, t => { backMat.map = t; backMat.roughness = 1; backMat.needsUpdate = true; });
    ph('brick_nor_1k.jpg', [7, 3.5], false, t => { backMat.normalMap = t; backMat.normalScale.set(0.4, 0.4); backMat.needsUpdate = true; });
    ph('brick_rough_1k.jpg', [7, 3.5], false, t => { backMat.roughnessMap = t; backMat.needsUpdate = true; });

    const leftMat = wallLeft.material as THREE.MeshStandardMaterial;
    ph('brick_diff_2k.jpg', [5, 3.5], true, t => { leftMat.map = t; leftMat.roughness = 1; leftMat.needsUpdate = true; });
    ph('brick_nor_1k.jpg', [5, 3.5], false, t => { leftMat.normalMap = t; leftMat.normalScale.set(0.4, 0.4); leftMat.needsUpdate = true; });

    const clothMat = cloth.material as THREE.MeshStandardMaterial;
    ph('velvet_diff_1k.jpg', [3, 3], true, t => { clothMat.map = t; clothMat.color.set(0x8a76c8); clothMat.roughness = 0.95; clothMat.needsUpdate = true; });
    ph('velvet_nor_1k.jpg', [3, 3], false, t => { clothMat.normalMap = t; clothMat.normalScale.set(0.6, 0.6); clothMat.needsUpdate = true; });
  } catch (e) {
    console.warn('[Astra] текстуры не применились:', e);
  }

  const engineDisposers: Array<() => void> = [];

  /* ---- scroll progress + pointer parallax ---- */
  let P = 0;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const runePointer = new THREE.Vector2();
  let runePointerActive = false;
  if (matchMedia('(any-pointer: fine)').matches) {
    const clearPointer = () => { runePointerActive = false; };
    const onLeave = (e: PointerEvent) => { if (!e.relatedTarget) clearPointer(); };
    const onMove = (e: PointerEvent) => {
      const target = e.target as Element | null;
      runePointerActive = e.pointerType === 'mouse' && !target?.closest('a, button, input, textarea, select, [role="dialog"]');
      if (e.pointerType === 'touch') return;
      const x = e.clientX / innerWidth * 2 - 1;
      const y = e.clientY / innerHeight * 2 - 1;
      runePointer.set(x, -y);
      if (!REDUCED) {
        mouse.tx = x;
        mouse.ty = y;
      }
    };
    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('pointerout', onLeave, { passive: true });
    addEventListener('blur', clearPointer);
    engineDisposers.push(() => {
      removeEventListener('pointermove', onMove);
      removeEventListener('pointerout', onLeave);
      removeEventListener('blur', clearPointer);
      document.body.classList.remove('rune-hover');
    });
  }

  function camAt(p: number) {
    const startZ = MOBILE ? 8.0 : 7.2;
    const travel = smooth(0.10, 0.90, p);
    return {
      x: -0.36 * Math.sin(travel * Math.PI),
      y: THREE.MathUtils.lerp(0.85, 0.2, travel),
      z: startZ * Math.pow(0.34 / startZ, travel),
    };
  }

  engine.onTick((dt, elapsed) => {
    const t = REDUCED ? 0 : elapsed;
    const c = camAt(P);
    const distanceToGlassCenter = Math.hypot(c.x, c.y - 0.2, c.z);
    dustMat.uniforms.uTime.value = t;
    smokeMaterial.uniforms.uTime.value = t;

    const rf = smooth(1.18, 1.57, distanceToGlassCenter);
    dustMat.uniforms.uFade.value = rf;
    night.material.uniforms.uOpacity.value = rf;
    moonSpot.intensity = moonPower * rf;
    cardKey.intensity = mainCardPower * rf;
    deckKey.intensity = deckPower * rf;
    sphereKey.intensity = spherePower * rf;
    runeFill.intensity = runeFillPower * rf;
    volume?.setRoomFade(rf);
    room.visible = rf > 0.02;
    roomMats.forEach(m => { m.mat.opacity = m.base * rf; });


    const amp = 0.26 * (1 - smooth(0, 0.43, P));
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    camera.position.set(c.x + mouse.x * amp, c.y - mouse.y * amp * 0.6 + Math.sin(t * 0.5) * 0.02 * rf, c.z);
    camera.lookAt(0, 0.2, 0);
    const glassDistance = camera.position.distanceTo(CRYSTAL_CENTER);
    const crystalTime = REDUCED ? 0 : (performance.now() - crystalStart) / 1000;
    const fov = 45 + 7 * smooth(0.40, 0.85, P);
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const glassPointer = runePointerActive && glassDistance > 1.42 ? runePointer : null;
    crystal.update(crystalTime, smooth(1.055, 1.18, glassDistance), camera, glassPointer, dt, REDUCED);
    if (runeGlow) {
      const hoveringRune = runeGlow.update(camera, runePointerActive && P < 0.5 ? runePointer : null, dt, t, REDUCED, rf);
      document.body.classList.toggle('rune-hover', hoveringRune);
    }

    smoke.visible = rf > 0.02;
    smokeMaterial.uniforms.uFade.value = rf;
  });

  engine.start(opts.onPerformanceFallback);
  reportStatus('✓ сцена собрана и запущена');
  console.info('[Astra] движок Dioramas запущен');

  return {
    setProgress(p: number) { P = p; },
    setPaused(paused: boolean) { engine.paused = paused; },
    whenReady,
    dispose() {
      window.clearTimeout(readyGuard);
      settleReady();
      for (const fn of engineDisposers) { try { fn(); } catch { /* noop */ } }
      scene.traverse(obj => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const m of mats) {
          const mm = m as THREE.MeshStandardMaterial;
          for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const) {
            const tex = mm[k] as THREE.Texture | null;
            if (tex) tex.dispose();
          }
          mm.dispose();
        }
      });
      try { dustGeo.dispose(); } catch { /* noop */ }
      try { envTex.dispose(); } catch { /* noop */ }
      engine.dispose();
    },
  };
}
