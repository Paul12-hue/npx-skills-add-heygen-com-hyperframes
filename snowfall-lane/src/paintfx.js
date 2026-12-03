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
uniform float warmth; uniform float exposure; uniform float fade; uniform float radius; uniform float glow;
varying vec2 vUv;

float lin(vec2 uv){ float z = texture2D(tDepth, uv).x; return (near * far) / (far - z * (far - near)); }
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }

// small Kuwahara: flattens surfaces into soft dabs of paint without blockiness
vec3 paint(vec2 uv, float k){
  vec2 px = radius * k / res;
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
  float frame = floor(time * 12.0);
  // gate weave: the whole picture drifts a hair, as on an old projector
  vec2 weave = vec2(sin(frame * 1.7) * 0.6, cos(frame * 2.3) * 0.9) * px * radius;
  vec2 base = vUv + weave;
  // hand-drawn wobble that "boils" between drawings
  vec2 nz = texture2D(tNoise, base * 1.3 + boil).rg - 0.5;
  vec2 uv = base + nz * px * 2.6 * radius;
  // brush dabs: smear the picture along a slowly varying stroke direction
  vec2 sp = base * res / radius;
  float ang = texture2D(tNoise, sp / 900.0).r * 6.2832;
  vec2 sdir = vec2(cos(ang), sin(ang));
  float slen = (texture2D(tNoise, sp / 23.0 + boil * 0.05).g - 0.5) * 7.0;
  vec2 puv = uv + sdir * slen * px * radius;
  // the colour wash is laid a touch out of register with the ink, as when painted by hand
  vec2 reg = (texture2D(tNoise, base * 0.35 + boil * 0.02).rg - 0.5) * px * 3.2 * radius + vec2(0.8, -0.6) * px * radius;
  vec3 col = paint(puv + reg, 2.4);
  vec3 rawc = texture2D(tColor, uv).rgb;
  vec3 blur = texture2D(tBlur, base).rgb;

  // flatten into a few soft tones, like gouache mixed on a palette
  float lc = luma(col);
  float band = floor(lc * 6.0) / 6.0 + smoothstep(0.3, 0.7, fract(lc * 6.0)) / 6.0;
  col = mix(col, col * (band / max(lc, 0.02)), 0.22);
  // pigment pools at edges, washes stay airy
  lc = luma(col); float lb = luma(blur);
  col *= 1.0 - clamp((lb - lc) * 1.1, 0.0, 0.28);

  // ink: thick, uneven, slightly broken dip-pen lines
  float d0 = lin(uv);
  float w = (1.8 + texture2D(tNoise, base * 4.0 + boil * 1.7).b * 2.6) * radius;
  float dl = lin(uv - vec2(px.x * w, 0.0)), dr = lin(uv + vec2(px.x * w, 0.0));
  float du = lin(uv - vec2(0.0, px.y * w)), dd = lin(uv + vec2(0.0, px.y * w));
  float e = (abs(dl + dr - 2.0 * d0) + abs(du + dd - 2.0 * d0)) / max(d0, 0.5);
  float line = smoothstep(0.015, 0.06, e);
  vec3 cl = texture2D(tColor, uv - vec2(px.x * w, 0.0)).rgb, cr = texture2D(tColor, uv + vec2(px.x * w, 0.0)).rgb;
  vec3 cu = texture2D(tColor, uv - vec2(0.0, px.y * w)).rgb, cd = texture2D(tColor, uv + vec2(0.0, px.y * w)).rgb;
  float ce = length(cl - cr) + length(cu - cd);
  line = max(line, smoothstep(0.16, 0.42, ce) * 0.6);
  float distFade = 1.0 - smoothstep(22.0, 80.0, d0);
  float sky = step(far * 0.97, d0);
  line *= ink * mix(0.3, 1.0, distFade) * (1.0 - sky);
  line *= smoothstep(0.05, 0.45, texture2D(tNoise, base * 5.0 + boil * 0.5).g + 0.3);
  vec3 inkCol = mix(vec3(0.17, 0.1, 0.12), rawc * 0.32 + vec3(0.05, 0.03, 0.04), 0.45);
  col = mix(col, inkCol * (0.6 + col * 0.3), line * 0.95);

  // coarse bristle marks across every surface
  float st1 = texture2D(tNoise, vec2(dot(sp, sdir) / 260.0, dot(sp, vec2(-sdir.y, sdir.x)) / 34.0) + boil * 0.03).r;
  float st2 = texture2D(tNoise, vec2(sp.x / 60.0 + sp.y / 300.0, sp.y / 22.0)).g;
  float strokes = mix(st1, st2, 0.35) - 0.5;
  col *= 1.0 + strokes * 0.26 * (1.0 - sky * 0.4);

  // pencil hatching where the light falls away: two loose, wobbly directions
  float lh = luma(col);
  vec2 hp = base * res / radius;
  float hw = (texture2D(tNoise, hp / 140.0 + boil * 0.07).r - 0.5) * 9.0;
  float h1 = abs(fract((hp.x + hp.y + hw) / 7.0) - 0.5);
  float h2 = abs(fract((hp.x - hp.y + hw * 1.3) / 8.0) - 0.5);
  float hBreak = smoothstep(0.35, 0.6, texture2D(tNoise, hp / 55.0 + boil * 0.11).g);
  float hatch = (1.0 - smoothstep(0.04, 0.14, h1)) * (1.0 - smoothstep(0.1, 0.36, lh)) + (1.0 - smoothstep(0.04, 0.12, h2)) * (1.0 - smoothstep(0.04, 0.2, lh)) * 0.8;
  col = mix(col, col * 0.62 + vec3(0.02, 0.015, 0.03), clamp(hatch * hBreak, 0.0, 1.0) * 0.6 * (1.0 - sky) * distFade);
  // pigment granulation: tiny settled grains in the washes
  float gran = texture2D(tNoise, hp / 6.0).b;
  col *= 1.0 - smoothstep(0.62, 0.95, gran) * 0.12 * smoothstep(0.08, 0.35, lh) * (1.0 - smoothstep(0.6, 0.9, lh));

  // warm glow blooming into the night
  vec3 bloom = max(blur - 0.4, 0.0);
  col += bloom * vec3(1.2, 0.85, 0.5) * glow;
  col += blur * vec3(0.035, 0.025, 0.04) * glow;

  // drawn on paper: fibres, tooth catching the dry brush, cream ground
  vec3 paperCol = vec3(0.95, 0.9, 0.8);
  float paper = texture2D(tPaper, base * res / (520.0 * radius)).r;
  float fib = texture2D(tPaper, base * res / (180.0 * radius) + 0.37).r;
  float tooth = smoothstep(0.55, 0.85, paper * 0.6 + fib * 0.5);
  col *= mix(1.0, 0.74 + paper * 0.42, 0.75);
  // dry-brush: the paper shows through where the stroke runs thin
  float thin = smoothstep(0.1, 0.45, strokes + 0.2) * tooth;
  col = mix(col, paperCol * (0.55 + 0.45 * luma(col) * 1.6), thin * 0.35 * (1.0 - sky * 0.5));
  // light areas are simply the paper left bare
  col = mix(col, paperCol * 1.02, smoothstep(0.7, 0.98, luma(col)) * 0.25);

  // pencil under-drawing: a second, lighter and looser outline
  vec2 off = (texture2D(tNoise, base * 0.9 + boil.yx).rg - 0.5) * px * 5.0 * radius;
  float p0 = lin(uv + off), pw = 1.0 * radius;
  float pl = lin(uv + off - vec2(px.x * pw, 0.0)), pr = lin(uv + off + vec2(px.x * pw, 0.0));
  float pu = lin(uv + off - vec2(0.0, px.y * pw)), pd = lin(uv + off + vec2(0.0, px.y * pw));
  float pe = (abs(pl + pr - 2.0 * p0) + abs(pu + pd - 2.0 * p0)) / max(p0, 0.5);
  float pencil = smoothstep(0.03, 0.1, pe) * (1.0 - sky) * mix(0.3, 1.0, distFade) * 0.18;
  col = mix(col, vec3(0.35, 0.32, 0.36), pencil * (0.5 + 0.5 * paper));
  // vintage print: faded blacks, warm cast, gentle saturation
  float lum = luma(col);
  col = mix(vec3(lum), col, 1.08);
  col = col * vec3(1.04, 0.98, 0.88) + vec3(0.03, 0.022, 0.035) * (1.0 - lum);
  // a little more body in the mid tones, as gouache dries darker than it goes on
  { vec3 cc = clamp(col, 0.0, 1.0); col += (cc * cc * (3.0 - 2.0 * cc) - cc) * 0.28; }
  col *= mix(vec3(1.0), vec3(1.07, 1.0, 0.86), smoothstep(0.3, 1.0, lum) * warmth);
  // film grain, flicker, dust and the odd scratch, new every frame
  vec2 fr = vec2(fract(frame * 0.6180339), fract(frame * 0.7548776));
  float grain = texture2D(tNoise, vUv * res / 3.0 / 256.0 + fr).r - 0.5;
  col += grain * 0.07;
  col *= 0.97 + 0.03 * fract(sin(frame * 12.9898) * 43758.5453);
  col *= exposure;
  vec2 q = vUv - 0.5;
  col *= 1.0 - dot(q * vec2(1.05, 1.35), q * vec2(1.05, 1.35)) * 0.7;
  col = mix(col, vec3(0.03, 0.02, 0.03), fade);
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
        ink: { value: 1 }, time: { value: 0 }, warmth: { value: 1 }, exposure: { value: 1 }, fade: { value: 0 }, radius: { value: 1 }, glow: { value: 1 },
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
    const b = Math.floor(t * 12);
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
