// Anna Astra — scene "Immersion". Realistic room: wooden floor, plastered walls,
// window with a moon ray (raymarched volumetric), living candle flames,
// volumetric fbm fog, fine dust in the light beam.
// Volumetric effect is a port of src/core/volumetric.js from Dioramas (MIT).
// Diorama: user-made GLB (fortune-teller table with a crystal ball), its ball
// is aligned with the scene's glass sphere + cosmos shader.
import * as THREE from 'three';
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing';
import { Engine, studioEnvironment, prepModel, smooth, reportStatus, type PostOptions } from './engine';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer/decoder';

/* ---- cosmos inside the ball ---- */
const COSMOS_VERT = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const COSMOS_FRAG = [
  'varying vec3 vDir;',
  'uniform float uTime; uniform float uOpacity; uniform float uVivid;',
  'float hash(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
  'float noise(vec3 x){ vec3 i=floor(x); vec3 f=fract(x); f=f*f*(3.0-2.0*f);',
  '  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x), f.y),',
  '             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x), f.y), f.z); }',
  'float fbm(vec3 p){ float v=0.0; float a=0.5; for(int i=0;i<4;i++){ v+=a*noise(p); p*=2.03; a*=0.5; } return v; }',
  'void main(){',
  '  vec3 d = normalize(vDir);',
  '  float n = fbm(d*2.6 + vec3(0.0, uTime*0.02, 0.0));',
  '  float n2 = fbm(d*5.2 - vec3(uTime*0.014, 0.0, 0.0));',
  '  vec3 col = mix(vec3(0.03,0.02,0.08), vec3(0.30,0.23,0.52), smoothstep(0.32,0.85,n));',
  '  col = mix(col, vec3(0.82,0.66,0.36), smoothstep(0.70,0.95,n2)*0.5);',
  '  vec3 g = d*240.0;',
  '  float s = step(0.9972, hash(floor(g)));',
  '  float tw = 0.8 + 0.2*sin(uTime*1.2 + hash(floor(g)+7.0)*40.0);',
  '  col += s*tw*vec3(0.92,0.87,0.72);',
  '  gl_FragColor = vec4(col*uVivid, uOpacity);',
  '}',
].join('\n');

function radialTexture(inner: string, outer: string, size = 256) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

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

function flameTexture() {
  const S = 128;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(S / 2, S * 0.62, 4, S / 2, S * 0.55, S * 0.55);
  g.addColorStop(0, 'rgba(255,240,200,1)');
  g.addColorStop(0.35, 'rgba(255,180,80,0.9)');
  g.addColorStop(0.7, 'rgba(255,120,30,0.4)');
  g.addColorStop(1, 'rgba(255,90,20,0)');
  x.fillStyle = g;
  x.beginPath();
  x.ellipse(S / 2, S * 0.55, S * 0.22, S * 0.4, 0, 0, Math.PI * 2);
  x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function drawOrnamentFrame(x: CanvasRenderingContext2D, w: number, h: number) {
  x.strokeStyle = '#C9A96A'; x.lineWidth = 3; x.strokeRect(20, 20, w - 40, h - 40);
  x.strokeStyle = 'rgba(201,169,106,.55)'; x.lineWidth = 1.5; x.strokeRect(34, 34, w - 68, h - 68);
  x.strokeStyle = '#E9CF9C'; x.lineWidth = 2;
  ([[20, 20, 1, 1], [w - 20, 20, -1, 1], [20, h - 20, 1, -1], [w - 20, h - 20, -1, -1]] as const).forEach(k => {
    x.beginPath(); x.moveTo(k[0] + 34 * k[2], k[1]); x.lineTo(k[0], k[1]); x.lineTo(k[0], k[1] + 34 * k[3]); x.stroke();
  });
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
  const w = 512, h = 864;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#10131f'; x.fillRect(0, 0, w, h);
  const vg = x.createRadialGradient(w / 2, h / 2, 60, w / 2, h / 2, 540);
  vg.addColorStop(0, 'rgba(216,183,118,.10)'); vg.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = vg; x.fillRect(0, 0, w, h);
  drawOrnamentFrame(x, w, h);
  const cx = w / 2, cy = h / 2;
  x.strokeStyle = 'rgba(233,207,156,.85)'; x.lineWidth = 2;
  x.beginPath(); x.arc(cx, cy, 150, 0, Math.PI * 2); x.stroke();
  x.beginPath(); x.arc(cx, cy, 110, 0, Math.PI * 2); x.stroke();
  x.lineWidth = 1.2;
  for (let i = 0; i < 24; i++) {
    const aa = i / 24 * Math.PI * 2;
    x.beginPath(); x.moveTo(cx + Math.cos(aa) * 110, cy + Math.sin(aa) * 110); x.lineTo(cx + Math.cos(aa) * 150, cy + Math.sin(aa) * 150); x.stroke();
  }
  x.fillStyle = 'rgba(233,207,156,.9)';
  for (let i = 0; i < 8; i++) {
    const aa = i / 8 * Math.PI * 2, L = i % 2 ? 58 : 96;
    x.beginPath(); x.moveTo(cx, cy);
    x.lineTo(cx + Math.cos(aa - 0.1) * L, cy + Math.sin(aa - 0.1) * L);
    x.lineTo(cx + Math.cos(aa) * L * 1.12, cy + Math.sin(aa) * L * 1.12);
    x.lineTo(cx + Math.cos(aa + 0.1) * L, cy + Math.sin(aa + 0.1) * L);
    x.closePath(); x.fill();
  }
  x.beginPath(); x.arc(cx, cy, 16, 0, Math.PI * 2); x.fill();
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
float vhash(vec3 p){ p = fract(p * 0.3183099 + .1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(vhash(i), vhash(i + vec3(1,0,0)), f.x), mix(vhash(i + vec3(0,1,0)), vhash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(vhash(i + vec3(0,0,1)), vhash(i + vec3(1,0,1)), f.x), mix(vhash(i + vec3(0,1,1)), vhash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  vec4 clip = vec4(uv * 2. - 1., depth * 2. - 1., 1.);
  vec4 vp = uProjInv * clip; vp /= vp.w;
  vec3 wp = (uCamWorld * vec4(vp.xyz, 1.)).xyz;
  vec3 ro = uCamPos;
  vec3 rd = wp - ro;
  float len = min(length(rd), uMaxDist);
  rd = normalize(rd);
  const int STEPS = 28;
  float stepL = len / float(STEPS);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.);
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + jitter) * stepL;
    vec3 p = ro + rd * t;
    vec3 q = p * uNoiseScale + uWind * uTime;
    float n = vnoise(q) * 0.65 + vnoise(q * 2.7 + 7.1) * 0.35;
    float dens = uDensity * mix(1.0, n * n * 2.4, uNoise) * smoothstep(uFloorY - 0.2, uFloorY + 0.6, p.y);
    for (int l = 0; l < 4; l++) {
      if (l >= uCount) break;
      vec3 dv = p - uLPos[l];
      float dist = max(length(dv), 1e-3);
      float c = dot(dv / dist, uLDir[l]);
      float cone = smoothstep(uLCone[l].x, uLCone[l].y, c);
      float att = 1.0 / (1.0 + dist * dist * uLRange[l]);
      acc += uLCol[l] * cone * att * dens * stepL;
    }
  }
  outputColor = vec4(inputColor.rgb + acc, inputColor.a);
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
      ]),
    });
    this.camera = camera;
  }

  add(light: THREE.SpotLight, { scale = 0.02, range = 0.04, softness = 0.12 }: { scale?: number; range?: number; softness?: number } = {}) {
    this.lights.push({ light, scale, range, softness });
    return this;
  }

  update(): void {
    const u = this.uniforms;
    const cam = this.camera;
    (u.get('uProjInv') as THREE.Uniform<THREE.Matrix4>).value.copy(cam.projectionMatrixInverse);
    (u.get('uCamWorld') as THREE.Uniform<THREE.Matrix4>).value.copy(cam.matrixWorld);
    (u.get('uCamPos') as THREE.Uniform<THREE.Vector3>).value.setFromMatrixPosition(cam.matrixWorld);
    (u.get('uTime') as THREE.Uniform<number>).value += 1 / 60;
    const n = Math.min(4, this.lights.length);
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
  dispose: () => void;
  /** resolves when the diorama model finished loading (success or fallback) */
  whenReady: Promise<void>;
}

export function createWorld(canvas: HTMLCanvasElement, opts: { onReady?: () => void } = {}): AstraWorld {
  reportStatus('✓ сборка сцены…');
  const MOBILE = innerWidth < 760;
  let moonSpot: THREE.SpotLight;
  let candleSpot: THREE.SpotLight;

  let resolveReady!: () => void;
  const whenReady = new Promise<void>(res => { resolveReady = res; });
  let readySettled = false;
  const settleReady = () => { if (!readySettled) { readySettled = true; resolveReady(); opts.onReady?.(); } };
  // safety: never block the page longer than 9s on the model
  const readyGuard = window.setTimeout(settleReady, 9000);

  const engine = new Engine({
    canvas, fov: 45, background: 0x050309, exposure: 0.82,
    shadows: !MOBILE,
    post: (MOBILE
      ? { ao: false, depthTexture: false, bloom: { intensity: 0.75, luminanceThreshold: 0.8 }, tone: 'agx', vignette: { offset: 0.26, darkness: 0.74 }, noise: 0.04 }
      : { ao: { intensity: 3.0, aoRadius: 1.4, distanceFalloff: 1.1 }, depthTexture: true,
          bloom: { intensity: 1.0, luminanceThreshold: 0.78, mipmapBlur: true, radius: 0.72 }, tone: 'agx',
          vignette: { offset: 0.26, darkness: 0.8 }, noise: 0.05,
          extra: (camera) => {
            const vol = new VolumetricSpotEffect(camera, { density: 0.11, noise: 0.85, noiseScale: 1.15, maxDist: 26, floorY: -1.7 });
            vol.add(moonSpot, { scale: 0.018, range: 0.02, softness: 0.2 });
            vol.add(candleSpot, { scale: 0.02, range: 0.06, softness: 0.35 });
            return [vol];
          } }) as PostOptions,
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
  scene.fog = new THREE.FogExp2(0x050309, 0.055);
  camera.position.set(0, 0.85, 7.2);

  /* darkness-first: почти чёрный фон, свет оставляем только точками — свеча, лунный луч */
  scene.add(new THREE.AmbientLight(0x1f1930, 0.3));
  const candle = new THREE.PointLight(0xffb45e, 55, 14, 2);
  candle.position.set(-2.6, -0.55, 1.9);
  candle.castShadow = !MOBILE;
  candle.shadow.mapSize.set(1024, 1024);
  candle.shadow.bias = -0.002;
  scene.add(candle);
  const rim = new THREE.PointLight(0x8f7bff, 13, 16, 2);
  rim.position.set(2.6, 2.2, -2.4);
  scene.add(rim);
  /* mystic light: violet breathing above the ball */
  const mystic = new THREE.PointLight(0x9a7bff, 0, 9, 2);
  mystic.position.set(0, 0.9, 0.5);
  scene.add(mystic);

  moonSpot = new THREE.SpotLight(0xaab8ff, 88, 22, 0.17, 0.6, 1.2);
  moonSpot.position.set(3.4, 4.8, -1.6);
  moonSpot.target.position.set(0.2, -0.3, 0.3);
  moonSpot.castShadow = !MOBILE;
  moonSpot.shadow.mapSize.set(1024, 1024);
  scene.add(moonSpot, moonSpot.target);
  candleSpot = new THREE.SpotLight(0xffa64d, 40, 9, 0.6, 0.75, 1.8);
  candleSpot.position.set(-2.5, 0.4, 1.7);
  candleSpot.target.position.set(0.4, -1.2, 0.3);
  scene.add(candleSpot, candleSpot.target);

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
    new THREE.MeshStandardMaterial({ map: plasterTexture('#2a2338', 'rgba(90,70,150,'), roughness: 0.95 }),
  );
  wallBack.position.set(0, 3.2, -8.4);
  wallBack.receiveShadow = true;
  room.add(wallBack); reg(wallBack);

  const wallLeft = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 11),
    new THREE.MeshStandardMaterial({ map: plasterTexture('#322a4a', 'rgba(110,90,190,'), roughness: 0.95 }),
  );
  wallLeft.rotation.y = Math.PI / 2;
  wallLeft.position.set(-9.5, 3.2, -2.8);
  wallLeft.receiveShadow = true;
  room.add(wallLeft); reg(wallLeft);

  const win = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 2.3),
    new THREE.MeshBasicMaterial({ color: 0x6a7a9c, transparent: true, opacity: 0.4 }),
  );
  win.rotation.y = -Math.PI / 2;
  win.position.set(7.9, 2.3, -2.6);
  room.add(win);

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

  const waxMat = new THREE.MeshStandardMaterial({ color: 0xd9cdb4, roughness: 0.7 });
  const flameTex = flameTexture();
  const flames: Array<{ sp: THREE.Sprite; ph: number }> = [];
  ([[-3.1, 1.2, 0.34], [2.75, 1.75, 0.26]] as const).forEach((d, i) => {
    const wax = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, d[2], 16), waxMat);
    wax.position.set(d[0], -1.34 + d[2] / 2, d[1]);
    wax.castShadow = true;
    room.add(wax); reg(wax);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flameTex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    fl.scale.set(0.16, 0.34, 1);
    fl.position.set(d[0], -1.34 + d[2] + 0.15, d[1]);
    room.add(fl);
    flames.push({ sp: fl, ph: i * 2.4 });
  });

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

  const cosmosMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.5 }, uVivid: { value: 0.7 } },
    vertexShader: COSMOS_VERT, fragmentShader: COSMOS_FRAG,
    side: THREE.BackSide, transparent: true, depthWrite: false,
  });
  const cosmos = new THREE.Mesh(new THREE.SphereGeometry(0.965, 64, 48), cosmosMat);
  cosmos.position.set(0, 0.2, 0);
  scene.add(cosmos);

  /* glass: thin physical shell over the baked ball of the diorama.
     No transmission here: transparent diorama materials would turn the ball milky. */
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xd8e6ff, transparent: true, opacity: 0.16,
    roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06,
    envMapIntensity: 0.5, specularIntensity: 0.9, depthWrite: false,
  });
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.0, 64, 48), glassMat);
  glass.scale.setScalar(1.02);
  glass.position.set(0, 0.2, 0);
  scene.add(glass);

  /* living nebula: shader wisps over the baked ball */
  const wispsMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 0.22 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: [
      'varying vec3 vN; varying vec3 vP;',
      'uniform float uTime; uniform float uOpacity;',
      'float h3(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }',
      'float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);',
      '  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x), mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x), f.y),',
      '             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x), mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x), f.y), f.z); }',
      'float fbm3(vec3 p){ float v=0.0; float a=0.5; for(int i=0;i<4;i++){ v+=a*n3(p); p*=2.07; a*=0.5; } return v; }',
      'void main(){',
      '  vec3 d = normalize(vP);',
      '  float w = fbm3(d*3.4 + vec3(uTime*0.045, -uTime*0.03, uTime*0.02));',
      '  w = smoothstep(0.52, 0.92, w);',
      '  float tw = 0.75 + 0.25*sin(uTime*1.4 + d.x*9.0 + d.y*7.0);',
      '  vec3 col = mix(vec3(0.45, 0.30, 0.85), vec3(0.95, 0.78, 0.42), smoothstep(0.6, 0.95, w) * 0.55);',
      '  gl_FragColor = vec4(col * w * tw, w * uOpacity * tw);',
      '}',
    ].join('\n'),
  });
  const wisps = new THREE.Mesh(new THREE.SphereGeometry(1.04, 48, 32), wispsMat);
  wisps.position.set(0, 0.2, 0);
  scene.add(wisps);

  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture('rgba(242,220,168,.5)', 'rgba(242,220,168,0)'),
    transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  halo.scale.set(2.6, 2.6, 1);
  halo.position.set(0, 0.2, -0.5);
  scene.add(halo);

  const hl = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture('rgba(255,246,228,.9)', 'rgba(255,246,228,0)', 128),
    transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  hl.scale.set(0.6, 0.6, 1);
  hl.position.set(-0.45, 0.75, 0.72);
  scene.add(hl);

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
  const dustN = MOBILE ? 600 : 1700;
  const dustGeo = new THREE.BufferGeometry();
  const dpos = new Float32Array(dustN * 3), dseed = new Float32Array(dustN), dsize = new Float32Array(dustN);
  for (let i = 0; i < dustN; i++) {
    dpos[i * 3] = (Math.random() * 2 - 1) * 7;
    dpos[i * 3 + 1] = Math.random() * 3.6 - 1.5;
    dpos[i * 3 + 2] = -5 + Math.random() * 7.5;
    dseed[i] = Math.random();
    dsize[i] = 0.35 + Math.random() * 0.7;
  }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(dseed, 1));
  dustGeo.setAttribute('aSize', new THREE.BufferAttribute(dsize, 1));
  const beamPos = new THREE.Vector3(3.4, 4.8, -1.6);
  const beamTarget = new THREE.Vector3(0.2, -0.3, 0.3);
  const beamDir = beamTarget.clone().sub(beamPos).normalize();
  const beamLen = beamTarget.clone().sub(beamPos).length();
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPR: { value: Math.min(devicePixelRatio || 1, 2) },
      uBeamPos: { value: beamPos }, uBeamDir: { value: beamDir }, uBeamLen: { value: beamLen },
    },
    vertexShader: [
      'attribute float aSeed; attribute float aSize;',
      'uniform float uTime; uniform float uPR;',
      'uniform vec3 uBeamPos; uniform vec3 uBeamDir; uniform float uBeamLen;',
      'varying float vB;',
      'void main(){',
      '  vec3 p = position;',
      '  float s = aSeed * 6.28318;',
      '  p.x += sin(uTime * 0.10 + s) * 0.4;',
      '  p.y += sin(uTime * 0.07 + s * 1.7) * 0.3;',
      '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '  vec3 pa = p - uBeamPos;',
      '  float tt = clamp(dot(pa, uBeamDir), 0.0, uBeamLen);',
      '  float dd = length(pa - uBeamDir * tt);',
      '  float tw = 0.55 + 0.45 * sin(uTime * (1.5 + fract(aSeed * 13.0) * 2.0) + s);',
      '  float nearFade = smoothstep(0.65, 2.0, -mv.z);',
      '  vB = (0.30 + 0.70 * smoothstep(2.4, 0.1, dd)) * tw * nearFade;',
      '  gl_PointSize = min(aSize * uPR * (30.0 / -mv.z), 11.0 * uPR);',
      '}',
    ].join('\n'),
    fragmentShader: [
      'varying float vB;',
      'void main(){',
      '  vec2 q = gl_PointCoord - 0.5;',
      '  float a = smoothstep(0.5, 0.05, length(q)) * vB * 0.35;',
      '  gl_FragColor = vec4(0.98, 0.93, 0.82, a);',
      '}',
    ].join('\n'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  scene.add(dust);

  /* ---- FOG (fbm billboards) ---- */
  const fogShader = (alpha: number) => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAlpha: { value: alpha } },
    transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: [
      'varying vec2 vUv;',
      'uniform float uTime; uniform float uAlpha;',
      'float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
      'float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);',
      '  return mix(mix(h2(i), h2(i+vec2(1,0)), f.x), mix(h2(i+vec2(0,1)), h2(i+vec2(1,1)), f.x), f.y); }',
      'float fbm2(vec2 p){ float v=0.0; float a=0.5; for(int i=0;i<4;i++){ v+=a*n2(p); p*=2.1; a*=0.5; } return v; }',
      'void main(){',
      '  vec2 uv = vUv;',
      '  float n = fbm2(uv * 3.2 + vec2(uTime * 0.03, -uTime * 0.012));',
      '  n = n * 0.7 + fbm2(uv * 6.5 - vec2(uTime * 0.02, 0.0)) * 0.3;',
      '  float edge = smoothstep(0.0, 0.28, uv.x) * smoothstep(1.0, 0.72, uv.x) * smoothstep(0.0, 0.32, uv.y) * smoothstep(1.0, 0.68, uv.y);',
      '  float a = n * uAlpha * edge;',
      '  vec3 col = mix(vec3(0.42, 0.38, 0.60), vec3(0.62, 0.55, 0.45), n);',
      '  gl_FragColor = vec4(col, a);',
      '}',
    ].join('\n'),
  });
  const fogBillboards: Array<{ mesh: THREE.Mesh; mat: THREE.ShaderMaterial }> = [];
  ([[-1.2, -0.85, -3.2, 10, 4.4, 0.05], [1.4, -1.0, -4.4, 12, 5, 0.045], [0.2, -1.2, -5.8, 14, 5.5, 0.04], [-2.6, -1.15, -2.0, 8, 3.5, 0.03], [2.8, -1.1, -2.4, 8, 3.5, 0.03]] as const).forEach(d => {
    const mat = fogShader(d[5]);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d[3], d[4]), mat);
    m.position.set(d[0], d[1], d[2]);
    scene.add(m);
    fogBillboards.push({ mesh: m, mat });
  });

  /* ---- PBR diorama ---- */
  const gltfLoader = new GLTFLoader();

  /* The fortune-teller table diorama (Anna's own model, /astra/models/astra-diorama.glb).
     Its ball is baked into the model — measured from geometry:
     center (0, 0.090, -0.156), R 0.332. We scale the model so its ball exactly
     matches the scene glass sphere + cosmos at (0, 0.2, 0), R 1.0. */
  const DIORAMA_BALL = { x: 0.0, y: 0.090, z: -0.156, r: 0.332 };
  const BALL_TARGET = new THREE.Vector3(0, 0.2, 0);
  /* GitHub Pages hosts the site under /anna-astra/ — asset paths get the base
     prefix at build time (NEXT_PUBLIC_BASE_PATH); local dev uses '' */
  const BASE = process.env.NEXT_PUBLIC_BASE_PATH || '';
  const MODEL_URL = BASE + '/astra/models/astra-diorama.glb';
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
      reg(obj);
      props.visible = false;
      table.visible = false;
      reportStatus('✓ диорама установлена — её шар совмещён со стеклом');
    } catch (e) {
      console.warn('[Astra] модель не размещена:', e);
      reportStatus('✗ модель не размещена — показан процедурный реквизит');
    } finally {
      window.clearTimeout(readyGuard);
      settleReady();
    }
  }, undefined, () => {
    reportStatus('… модель недоступна — показан процедурный реквизит');
    window.clearTimeout(readyGuard);
    settleReady();
  });

  /* ---- Poly Haven textures (CC0): floor / walls / cloth ---- */
  const texLoader = new THREE.TextureLoader();
  const PH = (process.env.NEXT_PUBLIC_BASE_PATH || '') + '/astra/textures/';
  const ph = (file: string, rep: [number, number], srgb: boolean, set: (t: THREE.Texture) => void) => {
    texLoader.load(PH + file, t => {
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
    ph('brick_diff_2k.jpg', [3, 1.5], true, t => { backMat.map = t; backMat.roughness = 1; backMat.needsUpdate = true; });
    ph('brick_nor_1k.jpg', [3, 1.5], false, t => { backMat.normalMap = t; backMat.normalScale.set(0.85, 0.85); backMat.needsUpdate = true; });
    ph('brick_rough_1k.jpg', [3, 1.5], false, t => { backMat.roughnessMap = t; backMat.needsUpdate = true; });

    const leftMat = wallLeft.material as THREE.MeshStandardMaterial;
    ph('brick_diff_2k.jpg', [2, 1.5], true, t => { leftMat.map = t; leftMat.roughness = 1; leftMat.needsUpdate = true; });
    ph('brick_nor_1k.jpg', [2, 1.5], false, t => { leftMat.normalMap = t; leftMat.normalScale.set(0.85, 0.85); leftMat.needsUpdate = true; });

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
  if (matchMedia('(pointer: fine)').matches) {
    const onMove = (e: PointerEvent) => {
      mouse.tx = (e.clientX / innerWidth - 0.5) * 2;
      mouse.ty = (e.clientY / innerHeight - 0.5) * 2;
    };
    addEventListener('pointermove', onMove, { passive: true });
    engineDisposers.push(() => removeEventListener('pointermove', onMove));
  }

  function camAt(p: number) {
    const startZ = MOBILE ? 8.0 : 7.2;
    let z: number, y: number;
    if (p < 0.45) {
      const t = smooth(0, 1, p / 0.45);
      z = startZ - (startZ - 2.4) * t;
      y = 0.85 - (0.85 - 0.22) * t;
    } else if (p < 0.78) {
      const t2 = smooth(0, 1, (p - 0.45) / 0.33);
      z = 2.4 - (2.4 - 1.05) * t2;
      y = 0.22 - (0.22 - 0.14) * t2;
    } else {
      const t3 = smooth(0, 1, (p - 0.78) / 0.22);
      z = 1.05 - (1.05 - 0.34) * t3;
      y = 0.14 - (0.14 - 0.1) * t3;
    }
    return { x: Math.sin(p * Math.PI) * -0.22, y, z };
  }

  engine.onTick((dt, t) => {
    cosmosMat.uniforms.uTime.value = t;
    cosmos.rotation.y = t * 0.02;
    dustMat.uniforms.uTime.value = t;
    wispsMat.uniforms.uTime.value = t;
    fogBillboards.forEach(b => { b.mat.uniforms.uTime.value = t; });

    const rf = 1 - smooth(0.58, 0.8, P);
    wispsMat.uniforms.uOpacity.value = 0.22 * rf;
    mystic.intensity = 16 * (0.72 + 0.18 * Math.sin(t * 1.1) + 0.1 * Math.sin(t * 2.3)) * rf;
    room.visible = rf > 0.02;
    roomMats.forEach(m => { m.mat.opacity = m.base * rf; });

    glass.visible = P < 0.64;
    cosmosMat.uniforms.uOpacity.value = 0.5 + 0.5 * smooth(0.05, 0.5, P);
    cosmosMat.uniforms.uVivid.value = 0.7 + 0.3 * smooth(0.25, 0.75, P);

    const c = camAt(P);
    const amp = 0.4 * (1 - smooth(0, 0.45, P));
    mouse.x += (mouse.tx - mouse.x) * 0.05;
    mouse.y += (mouse.ty - mouse.y) * 0.05;
    camera.position.set(c.x + mouse.x * amp, c.y - mouse.y * amp * 0.6 + Math.sin(t * 0.5) * 0.02, c.z);
    camera.lookAt(0, 0.16, 0);
    camera.fov = 45 + 10 * smooth(0.45, 0.8, P);
    camera.updateProjectionMatrix();

    fogBillboards.forEach(b => {
      b.mesh.rotation.y = Math.atan2(camera.position.x - b.mesh.position.x, camera.position.z - b.mesh.position.z);
    });

    flames.forEach(f => {
      f.sp.scale.set(0.14 + 0.03 * Math.sin(t * 13 + f.ph), 0.32 + 0.06 * Math.sin(t * 17 + f.ph + 1), 1);
      f.sp.material.opacity = 0.8 + 0.2 * Math.sin(t * 21 + f.ph);
    });
    candle.intensity = 55 * (0.92 + 0.06 * Math.sin(t * 11) + 0.03 * Math.sin(t * 23));
    candle.position.y = -0.55 + Math.sin(t * 3) * 0.02;
  });

  engine.start();
  reportStatus('✓ сцена собрана и запущена');
  console.info('[Astra] движок Dioramas: N8AO + bloom + AgX + volumetric + пыль + туман');

  return {
    setProgress(p: number) { P = p; },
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
