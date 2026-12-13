// Rendering pipeline: quality presets, post-processing (ambient occlusion, bloom, colour grade,
// anti-aliasing) and automatic resolution scaling that keeps the frame rate smooth.
//
//  low    – no shadows, no post effects
//  medium – static shadows, textures without relief maps, no post effects
//  high   – following sharp shadows, half-resolution GTAO, bloom, grade, SMAA
//  ultra  – 4096 shadows, full-resolution GTAO, MSAA, bloom, grade, chromatic fringe
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { settings } from './settings.js';

// AO only for opaque geometry: skip particles, sprites, transparent meshes, the sky and marked objects
class SceneAOPass extends GTAOPass {
  constructor(scene, camera, w, h, scale) { super(scene, camera, w, h); this.resScale = scale; }
  setSize(w, h) { super.setSize(Math.max(1, Math.round(w * this.resScale)), Math.max(1, Math.round(h * this.resScale))); }
  _overrideVisibility() {
    const cache = this._visibilityCache;
    this.scene.traverse((o) => {
      if (!o.visible) return;
      const m = o.material;
      if (o.isPoints || o.isLine || o.isSprite || o.isSky || o.userData.noAO || (o.isMesh && m && (m.transparent || m.depthWrite === false || m.isShaderMaterial))) {
        o.visible = false; cache.push(o);
      }
    });
  }
}

// draws the first-person weapon on top of the world (after AO so the gun is not darkened by the world)
class ViewmodelPass extends Pass {
  constructor(gfx) { super(); this.gfx = gfx; this.needsSwap = false; }
  render(renderer, writeBuffer, readBuffer) {
    const vm = this.gfx.vm;
    if (!vm || !this.gfx.vmVisible) return;
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(readBuffer);
    renderer.clearDepth();
    renderer.render(vm.scene, vm.camera);
    renderer.autoClear = ac;
  }
}

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.32 }, saturation: { value: 1.08 }, contrast: { value: 1.06 }, fringe: { value: 0.0 }, warm: { value: 0.0 }, hurt: { value: 0.0 },
    sunUv: { value: new THREE.Vector2(0.5, 0.5) }, rays: { value: 0.0 }, sunColor: { value: new THREE.Color(1, 0.95, 0.85) }, aspect: { value: 1.7 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float vignette, saturation, contrast, fringe, warm, hurt, rays, aspect; uniform vec2 sunUv; uniform vec3 sunColor; varying vec2 vUv;
    void main(){
      vec2 d = vUv - 0.5; float r2 = dot(d, d);
      vec3 c;
      if (fringe > 0.0) {
        c.r = texture2D(tDiffuse, vUv - d * fringe * r2).r;
        c.g = texture2D(tDiffuse, vUv).g;
        c.b = texture2D(tDiffuse, vUv + d * fringe * r2).b;
      } else c = texture2D(tDiffuse, vUv).rgb;
      // crepuscular rays: march toward the sun, gathering bright sky that shines past buildings
      if (rays > 0.0) {
        vec2 toSun = sunUv - vUv;
        float dist = length(toSun * vec2(aspect, 1.0));
        vec2 stepv = toSun / 32.0 * min(1.0, 0.9 / max(dist, 0.001));
        // per-pixel jitter turns sampling rings into fine, invisible noise
        float jit = fract(sin(dot(vUv * 1000.0, vec2(12.9898, 78.233))) * 43758.5453);
        vec2 uv = vUv + stepv * jit; float decay = 1.0; vec3 acc = vec3(0.0);
        for (int i = 0; i < 32; i++) {
          uv += stepv;
          if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) break;
          vec3 sc = texture2D(tDiffuse, uv).rgb;
          float sl = dot(sc, vec3(0.2126, 0.7152, 0.0722));
          acc += min(sc, vec3(4.0)) * smoothstep(1.0, 3.0, sl) * decay;
          decay *= 0.955;
        }
        c += acc / 32.0 * rays * sunColor * exp(-dist * 1.6);
      }
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = max(mix(vec3(l), c, saturation), 0.0);
      // contrast around middle grey in linear light
      c = max(0.18 * pow(c / 0.18, vec3(contrast)), 0.0);
      // subtle split toning: warm highlights, cool shadows
      c *= mix(vec3(0.97, 0.99, 1.04), vec3(1.03, 1.0, 0.96), smoothstep(0.02, 0.6, l)) * (1.0 + warm * vec3(0.05, 0.0, -0.05));
      c *= 1.0 - vignette * smoothstep(0.08, 0.55, r2);
      c = mix(c, c * vec3(1.25, 0.55, 0.5), hurt * smoothstep(0.05, 0.4, r2));
      gl_FragColor = vec4(c, 1.0);
    }`,
};

const _sv = new THREE.Vector3(), _sp = new THREE.Vector3();

export class Graphics {
  constructor(renderer) {
    this.renderer = renderer;
    this.quality = settings.quality;
    this.resScale = 1; // auto resolution factor
    this.frameMs = 16; this.adjustT = 0;
    this.composer = null;
    this.vm = null; this.vmVisible = false;
  }

  get post() { return this.quality === 'high' || this.quality === 'ultra'; }

  basePixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const q = this.quality;
    const cap = q === 'ultra' ? 2 : q === 'high' ? 1.75 : q === 'medium' ? 1.25 : 1;
    const base = Math.min(dpr, cap) * (q === 'low' ? 0.75 : 1);
    return base;
  }

  applyPixelRatio() {
    const pr = this.basePixelRatio() * (settings.autoRes ? this.resScale : 1);
    this.renderer.setPixelRatio(pr);
    if (this.composer) this.composer.setPixelRatio(pr);
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    if (this.composer) this.composer.setSize(w, h);
  }

  // called when settings change
  configure() {
    const q = settings.quality;
    const r = this.renderer;
    r.shadowMap.enabled = q !== 'low';
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = q === 'low' || q === 'medium' ? 1.05 : 1.0;
    if (q !== this.quality) { this.quality = q; this.resScale = 1; if (this.scene) this.attach(this.scene, this.camera, this.vm); }
    this.applyPixelRatio();
  }

  // set up the pipeline for a scene + camera (+ first-person view model)
  attach(scene, camera, vm) {
    this.detach();
    this.scene = scene; this.camera = camera; this.vm = vm || null;
    if (!this.post) { this.applyPixelRatio(); return; }
    const r = this.renderer, q = this.quality;
    const size = r.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: q === 'ultra' ? 4 : 0 });
    const composer = new EffectComposer(r, rt);
    // ULTRA: screen-space reflections on floors, puddles and glossy surfaces (the pass also renders the scene)
    this.ssr = null;
    if (q === 'ultra') {
      const refl = [];
      scene.traverse((o) => { if (o.userData.reflective) refl.push(o); });
      if (refl.length) {
        const ssr = new SSRPass({ renderer: r, scene, camera, width: size.x, height: size.y, selects: refl });
        ssr.opacity = 0.42; ssr.maxDistance = 45; ssr.thickness = 0.06;
        ssr.fresnel = true; ssr.distanceAttenuation = true; ssr.blur = true; ssr.infiniteThick = false; ssr.bouncing = false;
        composer.addPass(ssr);
        this.ssr = ssr;
      }
    }
    if (!this.ssr) composer.addPass(new RenderPass(scene, camera));
    const ao = new SceneAOPass(scene, camera, size.x, size.y, q === 'ultra' ? 1 : 0.5);
    ao.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.6, thickness: 1.2, scale: 1.0, samples: q === 'ultra' ? 16 : 10, distanceFallOff: 1 });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: q === 'ultra' ? 6 : 4, rings: 2, samples: q === 'ultra' ? 16 : 8 });
    ao.blendIntensity = 1.0;
    composer.addPass(ao);
    composer.addPass(new ViewmodelPass(this));
    const bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.32, 0.55, 1.05);
    composer.addPass(bloom);
    const grade = new ShaderPass(GradeShader);
    grade.uniforms.fringe.value = q === 'ultra' ? 0.012 : 0.0;
    composer.addPass(grade);
    if (q !== 'ultra' || this.ssr) composer.addPass(new SMAAPass(size.x, size.y));
    composer.addPass(new OutputPass());
    this.composer = composer; this.ao = ao; this.bloom = bloom; this.grade = grade;
    this.applyPixelRatio();
  }

  detach() {
    if (this.composer) {
      for (const p of this.composer.passes) p.dispose?.();
      this.composer.renderTarget1.dispose(); this.composer.renderTarget2.dispose();
    }
    this.composer = null; this.ao = null; this.bloom = null; this.grade = null; this.ssr = null;
    this.scene = null; this.camera = null; this.vm = null;
  }

  // sun for light shafts: world direction, colour, strength (0 = off)
  setSun(dir, color, strength) { this.sunDir = dir ? dir.clone().normalize() : null; this.sunCol = new THREE.Color(color ?? 0xffffff); this.sunStrength = strength || 0; }

  updateSun() {
    if (!this.grade) return;
    const u = this.grade.uniforms, cam = this.camera;
    if (!this.sunDir || !this.sunStrength || !cam || this.quality === 'low' || this.quality === 'medium') { u.rays.value = 0; return; }
    const fwd = cam.getWorldDirection(_sv);
    const facing = fwd.dot(this.sunDir);
    if (facing < 0.05) { u.rays.value = 0; return; }
    _sp.copy(cam.position).addScaledVector(this.sunDir, 500).project(cam);
    u.sunUv.value.set(_sp.x * 0.5 + 0.5, _sp.y * 0.5 + 0.5);
    u.rays.value = this.sunStrength * Math.min(1, (facing - 0.05) / 0.45);
    u.sunColor.value.copy(this.sunCol);
    u.aspect.value = cam.aspect;
  }

  setGrade(opts) {
    if (!this.grade) return;
    const u = this.grade.uniforms;
    if (opts.hurt !== undefined) u.hurt.value = opts.hurt;
    if (opts.warm !== undefined) u.warm.value = opts.warm;
  }

  // dt in seconds of the last frame (real time) for automatic resolution
  autoResolution(realDt) {
    if (!settings.autoRes) return;
    this.frameMs += (realDt * 1000 - this.frameMs) * 0.05;
    this.adjustT -= realDt;
    if (this.adjustT > 0) return;
    this.adjustT = 1.2;
    let s = this.resScale;
    if (this.frameMs > 21) s = Math.max(0.5, s - 0.08); // below ~48 fps
    else if (this.frameMs < 15.5) s = Math.min(1, s + 0.05); // comfortably above 60 fps
    if (Math.abs(s - this.resScale) > 0.001) { this.resScale = s; this.applyPixelRatio(); }
    // still too slow at the lowest resolution: step the preset down for this session
    this.slowT = s <= 0.5 && this.frameMs > 30 ? (this.slowT || 0) + 1.2 : 0;
    if (this.slowT > 5 && this.quality !== 'low') {
      const order = ['low', 'medium', 'high', 'ultra'];
      const next = order[Math.max(0, order.indexOf(this.quality) - 1)];
      this.slowT = 0;
      this.onDowngrade?.(next);
    }
  }

  render(vmVisible) {
    const r = this.renderer;
    this.vmVisible = !!vmVisible;
    if (this.composer) { this.updateSun(); this.composer.render(); return; }
    r.autoClear = true;
    r.render(this.scene, this.camera);
    if (this.vmVisible && this.vm) {
      r.autoClear = false;
      r.clearDepth();
      r.render(this.vm.scene, this.vm.camera);
      r.autoClear = true;
    }
  }
}
