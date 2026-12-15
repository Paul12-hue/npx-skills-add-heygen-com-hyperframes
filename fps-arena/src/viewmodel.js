// First-person weapon view model: separate scene/camera, procedural animations
// (sway, bob, sprint/tactical/slide poses, ADS, recoil, reload, bolt/pump, draw, melee, casings).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildWeapon } from './models.js';
import { TEX, initEffectTextures } from './effects.js';
import { settings } from './settings.js';

const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));

export class ViewModel {
  constructor(renderer) {
    initEffectTextures();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(54, 1, 0.01, 10);
    const pm = new THREE.PMREMGenerator(renderer);
    this.roomEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.roomEnv;
    this.scene.environmentIntensity = 0.55;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.4);
    this.dir = new THREE.DirectionalLight(0xffffff, 1.6); this.dir.position.set(-1, 2, 1);
    // a top-front "spec" light that lays a bright highlight along the receiver, rail and barrel
    this.spec = new THREE.DirectionalLight(0xffffff, 1.4); this.spec.position.set(0.4, 1.6, -1.8);
    this.rim = new THREE.DirectionalLight(0xdfe8ff, 0.8); this.rim.position.set(1.5, 0.4, 0.6);
    this.scene.add(this.hemi, this.dir, this.spec, this.rim);
    this.holder = new THREE.Group(); // sway/bob/pose
    this.scene.add(this.holder);
    this.models = [null, null];
    this.ids = [null, null];
    this.active = 0;
    this.kickZ = 0; this.kickR = 0; this.kickV = 0; this.kickRV = 0; this.kickSide = 0;
    this.swayX = 0; this.swayY = 0;
    this.sprintW = 0; this.tacW = 0; this.slideW = 0; this.crouchW = 0; this.airY = 0;
    this.drawT = 1; this.holsterT = 0;
    this.meleeT = 0; this.throwT = 0;
    this.time = 0;
    this.shellBob = 0;
    // muzzle flash sprite + light
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.flash, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.flash.visible = false; this.flashT = 0;
    this.flashLight = new THREE.PointLight(0xffb060, 0, 3, 2);
    this.scene.add(this.flashLight);
    // casings
    this.casings = [];
    const cg = new THREE.CylinderGeometry(0.006, 0.006, 0.03, 6); cg.rotateZ(Math.PI / 2);
    const cm = new THREE.MeshStandardMaterial({ color: 0xd4a040, metalness: 0.9, roughness: 0.3 });
    for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(cg, cm); m.visible = false; this.scene.add(m); this.casings.push({ m, v: new THREE.Vector3(), r: new THREE.Vector3(), t: 0 }); }
    this.cNext = 0;
    // dropped magazine
    this.dropMag = null; this.dropMagV = new THREE.Vector3(); this.dropMagT = 0;
    // knife for melee
    const knife = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.03, 0.18), new THREE.MeshStandardMaterial({ color: 0xc8ccd2, metalness: 1, roughness: 0.2 }));
    blade.position.z = -0.12;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.035, 0.1), new THREE.MeshStandardMaterial({ color: 0x1b1d21 }));
    const glove = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.09), new THREE.MeshStandardMaterial({ color: 0x1b1d21 }));
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.36), new THREE.MeshStandardMaterial({ color: 0x2b2f36 }));
    sleeve.position.set(0.02, -0.03, 0.2);
    knife.add(blade, handle, glove, sleeve);
    knife.visible = false;
    this.knife = knife;
    this.scene.add(knife);
    // grenade hand
    const gh = new THREE.Group();
    gh.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0x3d4a30, roughness: 0.6 })));
    const gs = sleeve.clone(); gs.position.set(0, -0.03, 0.2); gh.add(gs);
    gh.visible = false; this.grenadeHand = gh; this.scene.add(gh);
    this.hidden = false;
  }

  setWeapons(ids) {
    const skins = settings.loadout.skins || {};
    for (let i = 0; i < 2; i++) {
      if (this.models[i]) this.holder.remove(this.models[i].root);
      this.models[i] = null;
      this.ids[i] = ids[i];
      if (ids[i]) {
        const m = buildWeapon(ids[i], skins[ids[i]] || 'default', true);
        m.root.visible = false;
        this.holder.add(m.root);
        this.models[i] = m;
        m.magRest = m.parts.mag.position.clone();
        if (m.parts.bolt) m.boltRest = m.parts.bolt.position.clone();
        if (m.parts.pump) m.pumpRest = m.parts.pump.position.clone();
        if (m.parts.slide) m.slideRest = m.parts.slide.position.clone();
      }
    }
  }

  select(i, instant) {
    this.active = i;
    this.models.forEach((m, k) => { if (m) m.root.visible = k === i; });
    const m = this.models[i];
    if (m) { m.muzzle.add(this.flash); }
    this.drawT = instant ? 0 : 0; this.holsterT = 0;
  }

  holster() { this.holsterT = 0.0001; }
  kick() { }

  fire(def) {
    const k = def.recoil.kick;
    this.kickV += k * 9;
    this.kickRV += k * 22;
    this.kickSide = (Math.random() - 0.5) * k * 0.6;
    this.flashT = 0.05;
    this.flash.visible = true;
    const big = def.cls === 'Shotgun' || def.cls === 'Sniper';
    this.flash.scale.setScalar((big ? 0.32 : 0.2) * (0.8 + Math.random() * 0.4));
    this.flash.material.rotation = Math.random() * 6.28;
    this.flashLight.intensity = big ? 6 : 3.5;
    const m = this.models[this.active];
    if (m) {
      m.muzzle.getWorldPosition(this.flashLight.position);
      if (m.parts.slide) this.slideKick = 1;
      if (def.cls !== 'Shotgun' && def.mode !== 'bolt') this.ejectCasing(m);
    }
    this.lastFire = this.time;
  }

  ejectCasing(m) {
    const c = this.casings[this.cNext]; this.cNext = (this.cNext + 1) % this.casings.length;
    m.eject.getWorldPosition(c.m.position);
    c.v.set(0.9 + Math.random() * 0.5, 0.9 + Math.random() * 0.5, 0.2 + Math.random() * 0.3);
    c.r.set(Math.random() * 20, Math.random() * 20, Math.random() * 20);
    c.t = 0.6; c.m.visible = true;
  }

  reloadStart() { this.shellBob = 0; }
  shellInsert() { this.shellBob = 1; }

  ejectMag() {
    const m = this.models[this.active];
    if (!m || m.def.reloadType === 'shell') return;
    if (this.dropMag) this.scene.remove(this.dropMag);
    const mag = m.parts.mag.clone();
    m.parts.mag.getWorldPosition(mag.position);
    m.parts.mag.getWorldQuaternion(mag.quaternion);
    this.scene.add(mag);
    this.dropMag = mag; this.dropMagT = 0.8; this.dropMagV.set(0.05, -0.4, 0.1);
  }

  melee() { this.meleeT = 0.55; }
  throwAnim() { this.throwT = 0.6; }

  // p: player
  update(dt, p, aspect) {
    this.time += dt;
    this.camera.aspect = aspect;
    const m = this.models[this.active];
    const g = p.gun;
    if (!m || !g) { this.holder.visible = false; return; }
    const def = g.def;
    const ads = p.ads;
    const hs = p.hspeed();
    const pistol = def.cls === 'Pistol';
    // pose weights
    this.sprintW = lerp(this.sprintW, p.sprinting && !p.tac && p.grounded ? 1 : (p.sprinting && !p.tac ? 0.6 : 0), Math.min(1, dt * 10));
    this.tacW = lerp(this.tacW, p.tac ? 1 : 0, Math.min(1, dt * 10));
    this.slideW = lerp(this.slideW, p.sliding ? 1 : 0, Math.min(1, dt * 10));
    this.crouchW = lerp(this.crouchW, p.crouching ? 1 : 0, Math.min(1, dt * 8));
    this.airY = lerp(this.airY, p.grounded ? 0 : Math.max(-0.04, Math.min(0.04, -p.vel.y * 0.006)), Math.min(1, dt * 8));
    // sway from mouse
    this.swayX = lerp(this.swayX, Math.max(-0.08, Math.min(0.08, (p.lookDX || 0) * -0.0012)), Math.min(1, dt * 10));
    this.swayY = lerp(this.swayY, Math.max(-0.06, Math.min(0.06, (p.lookDY || 0) * 0.0012)), Math.min(1, dt * 10));
    const swayK = 1 - ads * 0.8;
    // recoil spring
    this.kickV += (-this.kickZ * 320 - this.kickV * 24) * dt; this.kickZ += this.kickV * dt;
    this.kickRV += (-this.kickR * 300 - this.kickRV * 22) * dt; this.kickR += this.kickRV * dt;
    // bob
    const bobK = (p.grounded && !p.sliding ? Math.min(1, hs / 8) : 0) * (1 - ads * 0.9);
    const ph = p.bobPhase;
    const bobX = Math.cos(ph) * 0.012 * bobK * (1 + this.sprintW * 1.5);
    const bobY = -Math.abs(Math.sin(ph)) * 0.012 * bobK * (1 + this.sprintW * 1.5);
    const idle = Math.sin(this.time * 1.6) * 0.002 * (1 - ads);

    // base hip & ads positions
    const hip = pistol ? new THREE.Vector3(0.16, -0.17, -0.42) : new THREE.Vector3(0.17, -0.19, -0.44);
    const adsPos = new THREE.Vector3(0, -m.sightY, pistol ? -0.47 : -0.37 - (m.scope ? 0.03 : 0));
    const pos = hip.clone().lerp(adsPos, ease(ads));
    const rot = new THREE.Euler(0, 0, 0);
    // crouch tuck
    pos.x -= this.crouchW * 0.015 * (1 - ads); pos.y += this.crouchW * 0.01 * (1 - ads); rot.z += this.crouchW * 0.06 * (1 - ads);
    // sprint pose (lowered, angled)
    const sw = this.sprintW * (1 - ads);
    pos.x += sw * -0.03; pos.y += sw * -0.04; pos.z += sw * 0.02;
    rot.x += sw * -0.25; rot.y += sw * 0.7; rot.z += sw * 0.35;
    // tactical sprint: weapon flipped up
    const tw = this.tacW;
    pos.x += tw * 0.01; pos.y += tw * -0.03; pos.z += tw * 0.02;
    rot.x += tw * 0.75; rot.y += tw * 0.15; rot.z += tw * 0.25;
    // slide pose
    const slw = this.slideW * (1 - ads * 0.7);
    pos.x += slw * -0.04; pos.y += slw * -0.02; rot.z += slw * 0.45; rot.y += slw * 0.1;
    // movement & sway
    pos.x += bobX + this.swayX * swayK * 0.5; pos.y += bobY + idle + this.airY * (1 - ads * 0.7) + this.swayY * swayK * 0.5;
    rot.y += this.swayX * swayK * 1.5; rot.x += this.swayY * swayK * 1.5;
    rot.z += -p.strafeIn * 0.04 * (1 - ads);
    // recoil
    pos.z += this.kickZ * (1 - ads * 0.4); rot.x += this.kickR * (1 - ads * 0.5); pos.y += this.kickR * 0.05; rot.y += this.kickSide;

    // draw / holster
    if (this.holsterT > 0) { this.holsterT += dt; const h = clamp01(this.holsterT / 0.16); pos.y -= h * 0.25; rot.x -= h * 0.8; }
    if (g.drawT > 0) {
      const d = ease(1 - clamp01(g.drawT / g.drawDur));
      pos.y -= (1 - d) * 0.25; rot.x -= (1 - d) * 0.9; rot.z -= (1 - d) * 0.3;
      this.holsterT = 0;
    }
    // reload animation
    let magOff = 0, handT = 0;
    if (g.reloading && def.reloadType !== 'shell') {
      const t = g.reloadProgress;
      const tilt = ease(clamp01(t / 0.15)) * (1 - ease(clamp01((t - 0.85) / 0.15)));
      rot.z += tilt * 0.55; rot.x += tilt * 0.22; pos.y -= tilt * 0.03; pos.x -= tilt * 0.02;
      if (t > 0.18 && t <= 0.42) magOff = 1;
      else if (t > 0.42 && t < 0.6) magOff = 1 - ease((t - 0.42) / 0.18);
      handT = t > 0.12 && t < 0.72 ? Math.sin(((t - 0.12) / 0.6) * Math.PI) : 0;
      if (g.reloadEmpty && t > 0.75 && t < 0.92) { const k = Math.sin(((t - 0.75) / 0.17) * Math.PI); rot.z -= k * 0.15; if (m.parts.bolt) m.parts.bolt.position.z = m.boltRest.z + k * 0.05; }
      else if (m.parts.bolt) m.parts.bolt.position.copy(m.boltRest);
    } else if (g.reloading) {
      // shell by shell
      rot.z += 0.35; rot.x += 0.12; pos.y -= 0.02;
      this.shellBob = Math.max(0, this.shellBob - dt * 4);
      handT = 0.6 + this.shellBob * 0.4;
      pos.y -= this.shellBob * 0.01;
    } else if (m.parts.bolt && m.boltRest) m.parts.bolt.position.copy(m.boltRest);
    m.parts.mag.position.set(m.magRest.x, m.magRest.y - magOff * 0.25, m.magRest.z + magOff * 0.05);
    m.parts.mag.visible = magOff < 0.99;
    // left hand to magazine during reload
    if (m.arms) {
      const L = m.arms.left;
      if (m.arms.onPump) {
        L.position.copy(m.arms.leftRest);
        if (handT > 0) L.position.set(0.0, -0.06 * handT, 0.25 * handT);
      } else {
        const target = new THREE.Vector3(m.magRest.x - 0.02, m.magRest.y - 0.12, m.magRest.z + 0.02);
        if (def.cls === 'Pistol') target.set(-0.03, -0.14, 0.05);
        L.position.copy(m.arms.leftRest).lerp(target, ease(handT));
      }
    }
    // bolt / pump cycling
    if (g.cycleT > 0 && g.cycleDur > 0) {
      const t = 1 - g.cycleT / g.cycleDur;
      const k = Math.sin(clamp01((t - 0.1) / 0.8) * Math.PI);
      if (def.mode === 'bolt' && m.parts.bolt) {
        m.parts.bolt.rotation.z = -Math.min(1, k * 2) * 1.2;
        m.parts.bolt.position.z = m.boltRest.z + Math.max(0, k * 2 - 1) * 0.08;
        rot.z += k * 0.15; rot.x += k * 0.05; pos.y -= k * 0.015;
      } else if (m.parts.pump) {
        m.parts.pump.position.z = m.pumpRest.z + k * 0.1;
        rot.x += k * 0.04; pos.z += k * 0.01;
      }
    } else {
      if (m.parts.bolt) m.parts.bolt.rotation.z = 0;
      if (m.parts.pump && !g.reloading) m.parts.pump.position.copy(m.pumpRest);
    }
    // pistol slide
    if (m.parts.slide) {
      this.slideKick = Math.max(0, (this.slideKick || 0) - dt * 14);
      const back = g.mag === 0 ? 1 : this.slideKick;
      m.parts.slide.position.z = m.slideRest.z + back * 0.04;
    }
    // melee / throw override
    this.knife.visible = false; this.grenadeHand.visible = false;
    if (this.meleeT > 0) {
      this.meleeT -= dt;
      const t = 1 - this.meleeT / 0.55;
      pos.y -= Math.sin(t * Math.PI) * 0.2; pos.x += Math.sin(t * Math.PI) * 0.1; rot.z -= Math.sin(t * Math.PI) * 0.5;
      this.knife.visible = true;
      const s = t < 0.3 ? ease(t / 0.3) : 1 - ease((t - 0.3) / 0.7);
      this.knife.position.set(0.25 - s * 0.3, -0.18 + s * 0.06, -0.35 - s * 0.15);
      this.knife.rotation.set(-0.2, 0.9 - s * 1.6, -0.6 + s * 0.3);
    }
    if (this.throwT > 0) {
      this.throwT -= dt;
      const t = 1 - this.throwT / 0.6;
      pos.y -= Math.sin(t * Math.PI) * 0.18; rot.x -= Math.sin(t * Math.PI) * 0.4;
      this.grenadeHand.visible = t < 0.55;
      const s = ease(clamp01(t / 0.55));
      this.grenadeHand.position.set(-0.18 + s * 0.05, -0.12 + Math.sin(s * Math.PI) * 0.12, -0.3 - s * 0.25);
    }

    this.holder.position.copy(pos);
    this.holder.rotation.copy(rot);
    // hide when scoped
    this.hidden = m.scope && ads > 0.85;
    this.holder.visible = !this.hidden;
    // flash
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) { this.flash.visible = false; this.flashLight.intensity = 0; } }
    // casings
    for (const c of this.casings) {
      if (!c.m.visible) continue;
      c.t -= dt; if (c.t <= 0) { c.m.visible = false; continue; }
      c.v.y -= 4 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.r.x * dt; c.m.rotation.y += c.r.y * dt;
    }
    if (this.dropMag) {
      this.dropMagT -= dt;
      this.dropMagV.y -= 3 * dt;
      this.dropMag.position.addScaledVector(this.dropMagV, dt);
      this.dropMag.rotation.x += dt * 2;
      if (this.dropMagT <= 0) { this.scene.remove(this.dropMag); this.dropMag = null; }
    }
    // viewmodel camera fov narrows slightly when aiming
    this.camera.fov = 54 - ads * 8;
    this.camera.updateProjectionMatrix();
  }

  setLighting(theme, envMap) {
    // reflections on the gun match the map's sky when available
    // studio-style reflections (soft light panels) make the metal read as metal; tinted by the map through the lights
    this.scene.environment = this.roomEnv;
    this.scene.environmentIntensity = theme.night ? 0.4 : theme.indoor ? 0.65 : 0.85;
    void envMap;
    this.spec.color.setHex(theme.sunColor); this.spec.intensity = theme.night ? 0.6 : theme.indoor ? 1.0 : 1.5;
    this.hemi.color.setHex(theme.hemi[0]); this.hemi.groundColor.setHex(theme.hemi[1]);
    this.hemi.intensity = theme.hemiI * 1.1;
    this.dir.color.setHex(theme.sunColor); this.dir.intensity = Math.min(2.2, theme.sunI * 0.7);
  }
}
