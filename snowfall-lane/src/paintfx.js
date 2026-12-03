// Post-process that turns the 3D render into a soft painted frame, like the
// gouache-and-ink backgrounds of old animated features:
//  - multisampled render (no jaggies), soft paint smoothing
//  - watercolour edge darkening and paper grain
//  - warm glow that blooms around windows, lamps and fire
//  - smooth, slightly wobbly ink outlines
import * as THREE from '../vendor/three.module.min.js';
import { T } from './tex.js';

const vert = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// low-res blurred copy of the frame (used for glow and the watercolour wash)
const blurFrag = /* glsl */`
precision highp float; uniform sampler2D src; uniform vec2 dir; uniform float pre; varying vec2 vUv;
void main(){
  vec3 c = vec3(0.0); float wsum = 0.0;
  for (int i = -6; i <= 6; i++){ float w = exp(-float(i*i) / 14.0); vec3 s = texture2D(src, vUv + dir * float(i)).rgb; c += s * w; wsum += w; }
  gl_FragColor = vec4(c / wsum, 1.0);
}`;

const frag = /* glsl */`
precision highp float;
uniform sampler2D tColor; uniform sampler2D tDepth; uniform sampler2D tPaper; uniform sampler2D tNoise; uniform sampler2D tBlur;
uniform vec2 res; uniform vec2 boil; uniform float near; uniform float far; uniform float ink; uniform float time;
uniform float warmth; uniform float fade; uniform float radius; uniform float glow;
varying vec2 vUv;

float lin(vec2 uv){ float z = texture2D(tDepth, uv).x; return (near * far) / (far - z * (far - near)); }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }

// small Kuwahara: flattens surfaces into soft dabs of paint without blockiness
vec3 paint(vec2 uv){
  vec2 px = radius / res;
  vec3 m0 = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), m3 = vec3(0.0);
  vec3 s0 = vec3(0.0), s1 = vec3(0.0), s2 = vec3(0.0), s3 = vec3(0.0);
  for (int j = 0; j <= 2; j++) for (int i = 0; i <= 2; i++){
    vec2 o = vec2(float(i), float(j)) * px;
    vec3 a = texture2D(tColor, uv + vec2(-o.x, -o.y)).rgb; m0 += a; s0 += a * a;
    vec3 b = texture2D(tColor, uv + vec2( o.x, -o.y)).rgb; m1 += b; s1 += b * b;
    vec3 c = texture2D(tColor, uv + vec2(-o.x,  o.y)).rgb; m2 += c; s2 += c * c;
    vec3 d = texture2D(tColor, uv + vec2( o.x,  o.y)).rgb; m3 += d; s3 += d * d;
  }
  m0 /= 9.0; m1 /= 9.0; m2 /= 9.0; m3 /= 9.0;
  vec3 v0 = abs(s0 / 9.0 - m0 * m0), v1 = abs(s1 / 9.0 - m1 * m1), v2 = abs(s2 / 9.0 - m2 * m2), v3 = abs(s3 / 9.0 - m3 * m3);
  // soft weighting instead of picking one quadrant: no hard seams
  float w0 = 1.0 / (1e-4 + pow(v0.r + v0.g + v0.b, 1.5) * 400.0);
  float w1 = 1.0 / (1e-4 + pow(v1.r + v1.g + v1.b, 1.5) * 400.0);
  float w2 = 1.0 / (1e-4 + pow(v2.r + v2.g + v2.b, 1.5) * 400.0);
  float w3 = 1.0 / (1e-4 + pow(v3.r + v3.g + v3.b, 1.5) * 400.0);
  return (m0 * w0 + m1 * w1 + m2 * w2 + m3 * w3) / (w0 + w1 + w2 + w3);
}

void main(){
  vec2 px = 1.0 / res;
  // gentle hand-drawn wobble that "boils" a few times a second
  vec2 nz = texture2D(tNoise, vUv * 1.7 + boil).rg - 0.5;
  vec2 uv = vUv + nz * px * 1.6 * radius;
  vec3 col = paint(uv);
  vec3 blur = texture2D(tBlur, vUv).rgb;

  // watercolour: pigment pools at the edges of shapes, washes stay airy
  float lc = luma(col), lb = luma(blur);
  col *= 1.0 - clamp((lb - lc) * 0.9, 0.0, 0.22);
  col = mix(col, blur, 0.08);

  // ink lines from depth creases and silhouettes
  float d0 = lin(uv);
  float w = (1.0 + texture2D(tNoise, vUv * 5.0 + boil * 1.7).b * 1.2) * radius;
  float dl = lin(uv - vec2(px.x * w, 0.0)), dr = lin(uv + vec2(px.x * w, 0.0));
  float du = lin(uv - vec2(0.0, px.y * w)), dd = lin(uv + vec2(0.0, px.y * w));
  float e = (abs(dl + dr - 2.0 * d0) + abs(du + dd - 2.0 * d0)) / max(d0, 0.5);
  float line = smoothstep(0.018, 0.07, e);
  vec3 cl = texture2D(tColor, uv - vec2(px.x * w, 0.0)).rgb, cr = texture2D(tColor, uv + vec2(px.x * w, 0.0)).rgb;
  vec3 cu = texture2D(tColor, uv - vec2(0.0, px.y * w)).rgb, cd = texture2D(tColor, uv + vec2(0.0, px.y * w)).rgb;
  float ce = length(cl - cr) + length(cu - cd);
  line = max(line, smoothstep(0.18, 0.45, ce) * 0.55);
  float distFade = 1.0 - smoothstep(22.0, 80.0, d0);
  float sky = step(far * 0.97, d0);
  line *= ink * mix(0.25, 1.0, distFade) * (1.0 - sky);
  line *= smoothstep(0.1, 0.5, texture2D(tNoise, vUv * 7.0 + boil * 0.5).g + 0.3);
  vec3 inkCol = vec3(0.16, 0.1, 0.18);
  col = mix(col, inkCol * (0.5 + col * 0.4), line * 0.92);

  // visible brush work: streaky dabs of gouache across every surface
  vec2 sp = vUv * res / radius;
  float st1 = texture2D(tNoise, vec2(sp.x / 140.0 + sp.y / 520.0, sp.y / 34.0) + boil * 0.02).r;
  float st2 = texture2D(tNoise, vec2(sp.x / 38.0, sp.y / 150.0 - sp.x / 600.0)).g;
  float strokes = mix(st1, st2, 0.4) - 0.5;
  col *= 1.0 + strokes * 0.22 * (1.0 - sky * 0.6);

  // glow: warm light blooms softly into the night air
  vec3 bloom = max(blur - 0.42, 0.0);
  col += bloom * vec3(1.15, 0.85, 0.55) * glow;
  col += blur * vec3(0.06, 0.05, 0.1) * glow; // a little atmospheric haze

  // paper and granulation
  float paper = texture2D(tPaper, vUv * res / 700.0).r;
  col *= mix(1.0, 0.8 + paper * 0.34, 0.65);
  col = mix(col, col * col * 1.3, (1.0 - paper) * 0.08 * (1.0 - lc));

  // grade: deep blue shadows, honeyed highlights, a touch richer colour
  float lum = luma(col);
  col = mix(vec3(lum), col, 1.18);
  col += vec3(0.03, 0.025, 0.07) * (1.0 - lum);
  col *= mix(vec3(1.0), vec3(1.08, 1.0, 0.88), smoothstep(0.3, 1.0, lum) * warmth);
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q * vec2(1.0, 1.25), q * vec2(1.0, 1.25)) * 0.85;
  col = mix(col, vec3(0.02, 0.015, 0.04), fade);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

export class PaintFX {
  constructor(renderer) {
    this.r = renderer;
    this.rt = null;
    this.ms = renderer.capabilities.isWebGL2 ? 4 : 0;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, depthTest: false, depthWrite: false,
      uniforms: {
        tColor: { value: null }, tDepth: { value: null }, tPaper: { value: T.paper() }, tNoise: { value: T.noise() }, tBlur: { value: null },
        res: { value: new THREE.Vector2(1, 1) }, boil: { value: new THREE.Vector2() }, near: { value: 0.1 }, far: { value: 300 },
        ink: { value: 1 }, time: { value: 0 }, warmth: { value: 1 }, fade: { value: 0 }, radius: { value: 1 }, glow: { value: 1 },
      },
    });
    this.blurMat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: blurFrag, depthTest: false, depthWrite: false, uniforms: { src: { value: null }, dir: { value: new THREE.Vector2() }, pre: { value: 0 } } });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this._b = 0;
  }
  setSize(w, h) {
    if (this.rt) { this.rt.dispose(); this.b1.dispose(); this.b2.dispose(); }
    const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: dt, samples: this.ms });
    const bw = Math.max(32, w >> 2), bh = Math.max(32, h >> 2);
    this.b1 = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, depthBuffer: false });
    this.b2 = new THREE.WebGLRenderTarget(bw, bh, { type: THREE.HalfFloatType, depthBuffer: false });
    this.bsize = [bw, bh];
    this.mat.uniforms.tColor.value = this.rt.texture;
    this.mat.uniforms.tDepth.value = dt;
    this.mat.uniforms.tBlur.value = this.b2.texture;
    this.mat.uniforms.res.value.set(w, h);
    this.mat.uniforms.radius.value = Math.max(1, h / 700);
  }
  render(scene, camera, t, fade) {
    const u = this.mat.uniforms;
    u.near.value = camera.near; u.far.value = camera.far; u.time.value = t; u.fade.value = fade;
    // line boil at 8 drawings per second, like hand-inked animation
    const b = Math.floor(t * 8);
    if (b !== this._b) { this._b = b; u.boil.value.set(Math.random(), Math.random()); }
    const r = this.r;
    r.setRenderTarget(this.rt); r.render(scene, camera);
    // blur chain at quarter resolution
    this.quad.material = this.blurMat;
    this.blurMat.uniforms.src.value = this.rt.texture; this.blurMat.uniforms.dir.value.set(1.6 / this.bsize[0], 0);
    r.setRenderTarget(this.b1); r.render(this.scene, this.cam);
    this.blurMat.uniforms.src.value = this.b1.texture; this.blurMat.uniforms.dir.value.set(0, 1.6 / this.bsize[1]);
    r.setRenderTarget(this.b2); r.render(this.scene, this.cam);
    this.quad.material = this.mat;
    r.setRenderTarget(null); r.render(this.scene, this.cam);
  }
}
