// Anna Astra — render core, ported from Dioramas (github.com/blendi-remade/dioramas), MIT.
// Adapted for Anna Astra + Next.js. Post stack (N8AO + bloom + AgX + SMAA) loads
// asynchronously; depth-texture support enables the raymarched volumetric light.
import * as THREE from 'three';

export { THREE };

export type AstraStatusSink = (message: string) => void;

/** Optional runtime status sink (debug panel). No-op by default. */
let status: AstraStatusSink = () => {};
export function setStatusSink(fn: AstraStatusSink) {
  status = fn;
}
export function reportStatus(msg: string) {
  status(msg);
}

export interface PostOptions {
  ao?: false | Partial<{ aoRadius: number; distanceFalloff: number; intensity: number; denoiseSamples: number; denoiseRadius: number; aoSamples: number; halfRes: boolean; gammaCorrection: boolean }>;
  depthTexture?: boolean;
  bloom?: false | Partial<{ intensity: number; luminanceThreshold: number; luminanceSmoothing: number; mipmapBlur: boolean; radius: number; levels: number }>;
  tone?: 'agx' | 'neutral' | 'aces' | 'reinhard';
  smaa?: boolean;
  vignette?: false | Partial<{ offset: number; darkness: number }>;
  noise?: number | false;
  extra?: (camera: THREE.PerspectiveCamera, scene: THREE.Scene) => unknown[];
}

export interface EngineOptions {
  canvas: HTMLCanvasElement;
  fov?: number;
  near?: number;
  far?: number;
  dpr?: number;
  exposure?: number;
  background?: number | null;
  shadows?: boolean;
  alpha?: boolean;
  post?: PostOptions | false;
  fixedSize?: { w: number; h: number } | null;
}

interface ComposerLike {
  render: (dt?: number) => void;
  setSize: (w: number, h: number, updateStyle?: boolean) => void;
  dispose: () => void;
  addPass: (pass: unknown) => void;
}

export class Engine {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly clock: THREE.Clock;
  time = 0;
  maxDpr: number;
  exposure: number;
  running = false;
  paused = false;

  private fixedSize: { w: number; h: number } | null;
  private ticks: Array<(dt: number, t: number) => void> = [];
  private afters: Array<(dt: number, t: number) => void> = [];
  private resizers: Array<(w: number, h: number, dpr: number) => void> = [];
  private postCfg: PostOptions | false;
  private postReady = false;
  private pendingPasses: unknown[] = [];
  private composer: ComposerLike | null = null;
  private disposed = false;
  private w = 1;
  private h = 1;
  private dpr = 1;
  private renderScale = 1;
  private tickErrorShown = false;
  private frames = 0;
  private fpsT = 0;

  private onResizeBound = () => this.resize();
  private onVisibilityBound = () => {
    if (document.hidden) this.clock.stop(); else this.clock.start();
  };

  constructor(opts: EngineOptions) {
    this.canvas = opts.canvas;
    this.maxDpr = opts.dpr ?? 1.75;
    this.fixedSize = opts.fixedSize ?? null;
    this.renderer = new THREE.WebGLRenderer({
      canvas: opts.canvas, antialias: false, alpha: opts.alpha ?? false, stencil: false, depth: true,
      powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true,
    });
    const r = this.renderer;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = opts.shadows ?? true;
    r.shadowMap.type = THREE.PCFShadowMap;
    const bg = opts.background;
    if (bg !== null && !(opts.alpha ?? false)) r.setClearColor(bg ?? 0x000000, 1);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(opts.fov ?? 35, 1, opts.near ?? 0.1, opts.far ?? 400);
    this.clock = new THREE.Clock();
    this.exposure = opts.exposure ?? 1;
    this.postCfg = opts.post ?? {};

    addEventListener('resize', this.onResizeBound);
    document.addEventListener('visibilitychange', this.onVisibilityBound);
    this.onResizeBound();
    this.initPostAsync();
  }

  addPass(pass: unknown) {
    if (this.composer && this.postReady) this.composer.addPass(pass);
    else this.pendingPasses.push(pass);
  }

  private async initPostAsync() {
    const p = this.postCfg;
    if (p === false) return;
    try {
      const pp = await import('postprocessing');
      let n8: typeof import('n8ao') | null = null;
      if (p.ao !== false) {
        try { n8 = await import('n8ao'); } catch {
          reportStatus('⚠ N8AO недоступен — рендер без AO');
        }
      }
      const composer = new pp.EffectComposer(this.renderer, {
        frameBufferType: THREE.HalfFloatType, multisampling: 0,
        depthTexture: p.depthTexture === true,
      });
      composer.addPass(new pp.RenderPass(this.scene, this.camera));
      let ao: import('n8ao').N8AOPostPass | null = null;
      if (n8 && p.ao !== false) {
        ao = new n8.N8AOPostPass(this.scene, this.camera, 1, 1);
        Object.assign(ao.configuration, {
          aoRadius: 1.4, distanceFalloff: 1.1, intensity: 2.4, denoiseSamples: 8, denoiseRadius: 12,
          aoSamples: 16, halfRes: true, gammaCorrection: false, ...(p.ao ?? {}),
        });
        composer.addPass(ao);
      }
      const effects: InstanceType<typeof pp.Effect>[] = [];
      if (p.bloom !== false) effects.push(new pp.BloomEffect({
        intensity: 1.15, luminanceThreshold: 0.72, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.7, levels: 8,
        ...(p.bloom ?? {}),
      }));
      if (typeof p.extra === 'function') effects.push(...(p.extra(this.camera, this.scene) as InstanceType<typeof pp.Effect>[]));
      const toneKey = String(p.tone ?? 'agx').toUpperCase();
      effects.push(new pp.ToneMappingEffect({ mode: (pp.ToneMappingMode as unknown as Record<string, number>)[toneKey] ?? pp.ToneMappingMode.AGX }));
      if (p.vignette !== false) effects.push(new pp.VignetteEffect({ offset: 0.3, darkness: 0.62, ...(p.vignette ?? {}) }));
      if (p.noise !== false) {
        const n = new pp.NoiseEffect({ premultiply: false, blendFunction: pp.BlendFunction.OVERLAY });
        n.blendMode.opacity.value = typeof p.noise === 'number' ? p.noise : 0.05;
        effects.push(n);
      }
      composer.addPass(new pp.EffectPass(this.camera, ...effects));
      if (p.smaa !== false) composer.addPass(new pp.EffectPass(this.camera, new pp.SMAAEffect()));
      for (const pass of this.pendingPasses) composer.addPass(pass);
      this.pendingPasses = [];
      composer.setSize(this.w, this.h, false);
      this.composer = composer as unknown as ComposerLike;
      this.postReady = true;
      reportStatus(ao ? '✓ пост-стек: AO + bloom + AgX + SMAA' : '✓ пост-стек: bloom + AgX (без AO)');
    } catch (e) {
      reportStatus('✗ пост-стек недоступен — рендер без эффектов');
      console.warn('[Astra] пост-стек:', e);
    }
    this.resize();
  }

  get size() { return { w: this.w, h: this.h, dpr: this.dpr }; }

  resize() {
    if (this.disposed) return;
    const cw = this.fixedSize?.w ?? this.canvas.clientWidth ?? innerWidth;
    const ch = this.fixedSize?.h ?? this.canvas.clientHeight ?? innerHeight;
    this.w = cw || innerWidth;
    this.h = ch || innerHeight;
    const pixelBudget = 2_500_000;
    this.dpr = Math.min(devicePixelRatio || 1, this.maxDpr, Math.sqrt(pixelBudget / Math.max(1, this.w * this.h))) * this.renderScale;
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.w, this.h, false);
    this.camera.aspect = this.w / this.h;
    this.camera.updateProjectionMatrix();
    if (this.composer && this.postReady) this.composer.setSize(this.w, this.h, false);
    for (const f of this.resizers) f(this.w, this.h, this.dpr);
  }

  onTick(fn: (dt: number, t: number) => void) { this.ticks.push(fn); }
  onAfterRender(fn: (dt: number, t: number) => void) { this.afters.push(fn); }
  onResize(fn: (w: number, h: number, dpr: number) => void) { this.resizers.push(fn); fn(this.w, this.h, this.dpr); }

  start(onPerformanceFallback?: () => void) {
    if (this.running || this.disposed) return;
    this.running = true;
    let slowFrames = 0;
    let slowTime = 0;
    const loop = () => {
      if (!this.running || this.disposed) return;
      requestAnimationFrame(loop);
      if (document.hidden) return;
      const frameTime = this.clock.getDelta();
      const dt = Math.min(frameTime, 1 / 20);
      if (this.paused) {
        slowFrames = 0;
        slowTime = 0;
        return;
      }
      slowFrames = dt > .027 ? slowFrames + 1 : Math.max(0, slowFrames - 2);
      if (slowFrames >= 24 && this.renderScale > .71) {
        this.renderScale = Math.max(.7, this.renderScale * .85);
        slowFrames = 0;
        this.resize();
      }
      if (onPerformanceFallback && this.renderScale <= .71) {
        slowTime = frameTime > .041
          ? slowTime + Math.min(frameTime, .15)
          : Math.max(0, slowTime - frameTime * 3);
        if (slowTime >= 1.4) {
          this.running = false;
          onPerformanceFallback();
          return;
        }
      }
      this.time += dt;
      for (const f of this.ticks) {
        try { f(dt, this.time); } catch (e) {
          if (!this.tickErrorShown) {
            this.tickErrorShown = true;
            reportStatus('✗ ошибка анимации: ' + (e instanceof Error ? e.message : String(e)));
            console.warn('[Astra] ошибка тика:', e);
          }
        }
      }
      this.render(dt);
      for (const f of this.afters) f(dt, this.time);
      this.frames++;
      const now = performance.now();
      if (now - (this.fpsT || now) > 1000) {
        (window as unknown as { __fps?: number }).__fps = Math.round(this.frames * 1000 / (now - this.fpsT));
        this.frames = 0;
        this.fpsT = now;
      }
    };
    this.clock.start();
    requestAnimationFrame(loop);
  }

  render(dt: number) {
    if (this.composer && this.postReady) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    removeEventListener('resize', this.onResizeBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
    try {
      if (this.composer) this.composer.dispose();
      this.renderer.dispose();
    } catch (e) {
      console.warn('[Astra] dispose:', e);
    }
  }
}

/** Studio environment (PMREM): dome + softbox panels. */
export function studioEnvironment(renderer: THREE.WebGLRenderer, {
  top = 0x1a1a1f, bottom = 0x050506, panels = [], blur = 0.04,
}: {
  renderer: THREE.WebGLRenderer;
  top?: number;
  bottom?: number;
  blur?: number;
  panels?: Array<{ pos: [number, number, number]; size: [number, number]; intensity: number; color: number }>;
} = {}) {
  const s = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { top: { value: new THREE.Color(top) }, bottom: { value: new THREE.Color(bottom) } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ gl_FragColor = vec4(mix(bottom, top, smoothstep(-0.4, 0.8, vP.y)), 1.); }',
    }),
  );
  s.add(dome);
  for (const p of panels) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(p.size[0], p.size[1]),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.intensity), side: THREE.DoubleSide }));
    m.position.set(...p.pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, blur);
  pm.dispose();
  dome.geometry.dispose();
  (dome.material as THREE.Material).dispose();
  for (const p of s.children) {
    if (p instanceof THREE.Mesh) {
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    }
  }
  return rt.texture;
}

export function normalize(obj: THREE.Object3D, size = 2, { ground = true, axis = 'max' }: { ground?: boolean; axis?: 'max' | 'x' | 'y' } = {}) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  const dim = box.getSize(new THREE.Vector3());
  const ref = axis === 'y' ? dim.y : axis === 'x' ? dim.x : Math.max(dim.x, dim.y, dim.z);
  obj.scale.multiplyScalar(size / ref);
  obj.updateMatrixWorld(true);
  box.setFromObject(obj);
  const c = box.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z;
  obj.position.y -= ground ? box.min.y : c.y;
  return obj;
}

export function prepModel(obj: THREE.Object3D, renderer: THREE.WebGLRenderer, { cast = true, receive = true, env = 1 }: { cast?: boolean; receive?: boolean; env?: number } = {}) {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  obj.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!(mesh as unknown as { isMesh?: boolean }).isMesh) return;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap'] as const) {
        const tex = std[k] as THREE.Texture | null;
        if (tex) tex.anisotropy = aniso;
      }
      if ('envMapIntensity' in std) std.envMapIntensity = env;
    }
  });
  return obj;
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
