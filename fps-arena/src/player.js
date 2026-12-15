// Local player: momentum-based movement (sprint, tactical sprint, slide, slide-cancel, bunny hop,
// air strafing), camera feel, weapon handling (ADS, recoil, spread, switching, reload), equipment.
import * as THREE from 'three';
import { input } from './input.js';
import { settings } from './settings.js';
import { GunState } from './gun.js';
import { audio } from './audio.js';
import { EQUIPMENT, WEAPONS } from './config.js';

const WALK = 6.3, SPRINT = 8.7, TAC = 10.8, CROUCH = 3.4, ADS_MULT = 0.62;
const ACCEL = 13, FRICTION = 7.5, STOP = 2.4;
const AIR_ACCEL = 60, AIR_CAP = 1.1, AIR_CONTROL = 2.2, MAX_SPEED = 17;
const JUMP_V = 7.4, GRAVITY = 21;
const SLIDE_BOOST = 3.4, SLIDE_DECEL = 6.2, SLIDE_MAX = 15, SLIDE_MIN_SPEED = 5.0, SLIDE_COOLDOWN = 1.1;
const STAND_H = 1.8, CROUCH_H = 1.15, EYE_STAND = 1.64, EYE_CROUCH = 1.0, EYE_SLIDE = 0.82;
export const PLAYER_RADIUS = 0.35;
const _afEye = new THREE.Vector3(), _afFwd = new THREE.Vector3();
const _aaEye = new THREE.Vector3(), _aaT = { x: 0, y: 0, z: 0 };

export class Player {
  constructor(game) {
    this.game = game;
    this.isPlayer = true;
    this.name = 'You';
    this.team = 'A';
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.radius = PLAYER_RADIUS;
    this.height = STAND_H;
    this.grounded = false;
    this.yaw = 0; this.pitch = 0;
    this.health = 100; this.maxHealth = 100;
    this.alive = true;
    this.stats = { kills: 0, deaths: 0, score: 0, assists: 0, headshots: 0, damage: 0, streak: 0, best: 0 };
    this.lastDamageTime = -10;
    this.damagers = new Map();
    this.slots = [null, null];
    this.slot = 0;
    this.eyeH = EYE_STAND; this.eyeOffset = 0;
    this.camRoll = 0; this.landKick = 0; this.landVel = 0;
    this.bobPhase = 0; this.bobAmt = 0;
    this.fov = settings.fov;
    this.ads = 0;
    this.adsToggled = false;
    this.recoilAccum = 0; this.punch = 0; this.punchVel = 0; this.punchYaw = 0;
    this.bloom = 0;
    this.sprinting = false; this.tac = false; this.tacEnergy = 2.6; this.tacDelay = 0; this.lastSprintTap = -1;
    this.crouching = false; this.sliding = false; this.slideT = 0; this.lastSlide = -10; this.slideDir = { x: 0, z: 0 };
    this.jumpBuffer = 0; this.coyote = 0; this.airTime = 0; this.chain = 0; this.lastLand = -10;
    this.switchT = 0; this.pendingSlot = -1;
    this.meleeT = 0;
    this.equip = 'none'; this.equipCount = 0; this.equipCooldown = 0;
    this.stimT = 0;
    this.footT = 0;
    this.flashT = 0; this.flashMax = 1;
    this.slideSound = null;
    this.time = 0;
    this.strafeIn = 0; this.lookDX = 0; this.lookDY = 0; this.queuedSlide = 0;
    this.fireHeld = false;
    this.lastFireTime = -10;
    this.deathTime = 0; this.killer = null;
    this.spawnProtect = 0;
  }

  get gun() { return this.slots[this.slot]; }
  get crouchAmt() { return this.height < STAND_H - 0.01 ? 1 : 0; }

  setLoadout(primary, secondary, equipment) {
    this.loadout = { primary, secondary, equipment };
    this.slots[0] = new GunState(primary);
    this.slots[1] = secondary ? new GunState(secondary) : null;
    this.slot = 0;
    this.equip = equipment;
    this.equipCount = EQUIPMENT[equipment]?.count || 0;
    this.game.viewmodel?.setWeapons(this.slots.map((g) => g && g.id));
    this.game.viewmodel?.select(0, true);
    this.gun.draw();
  }

  // Gun Game: replace weapons with a single gun
  setSingleWeapon(id) {
    this.slots[0] = new GunState(id);
    this.slots[1] = null;
    this.slot = 0;
    this.game.viewmodel?.setWeapons([id, null]);
    this.game.viewmodel?.select(0, true);
    this.gun.draw();
  }

  spawn(sp) {
    this.pos.x = sp.x; this.pos.y = sp.y + 0.02; this.pos.z = sp.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = sp.yaw; this.pitch = 0;
    this.health = this.maxHealth; this.alive = true;
    this.height = STAND_H; this.crouching = this.sliding = this.sprinting = this.tac = false;
    this.eyeH = EYE_STAND; this.eyeOffset = 0;
    this.damagers.clear();
    this.recoilAccum = 0; this.ads = 0; this.adsToggled = false;
    this.tacEnergy = 2.6;
    this.equipCount = EQUIPMENT[this.equip]?.count || 0;
    for (const g of this.slots) if (g) g.refill();
    this.slot = 0; this.switchT = 0; this.pendingSlot = -1;
    this.game.viewmodel?.select(0, true);
    if (this.gun) this.gun.draw();
    this.flashT = 0; this.stimT = 0;
    this.spawnProtect = 1.0;
    this.stats.streak = 0;
  }

  eye(out) { out.set(this.pos.x, this.pos.y + this.eyeH + this.eyeOffset, this.pos.z); return out; }
  forward(out) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
  hspeed() { return Math.hypot(this.vel.x, this.vel.z); }

  // ------------------------------------------------------------------ update
  update(dt) {
    this.time += dt;
    if (!this.alive) { this.updateDead(dt); return; }
    if (this.spawnProtect > 0) this.spawnProtect -= dt;
    this.look(dt);
    this.move(dt);
    this.weapon(dt);
    this.regen(dt);
    if (this.flashT > 0) this.flashT -= dt;
    if (this.stimT > 0) this.stimT -= dt;
    if (this.pos.y < this.game.world.col.killY) this.game.damage(this, null, 999, { fall: true });
  }

  updateDead(dt) {
    this.vel.y -= GRAVITY * dt;
    this.game.world.col.moveBody(this, dt, 0);
    this.eyeH += (0.35 - this.eyeH) * Math.min(1, dt * 4);
    this.camRoll += (0.35 - this.camRoll) * Math.min(1, dt * 3);
    if (this.killer && this.killer.alive !== undefined) {
      const k = this.killer.pos;
      const dx = k.x - this.pos.x, dz = k.z - this.pos.z;
      const targetYaw = Math.atan2(-dx, -dz);
      let d = targetYaw - this.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.yaw += d * Math.min(1, dt * 3);
      this.pitch += (0.05 - this.pitch) * Math.min(1, dt * 3);
    }
    this.ads = Math.max(0, this.ads - dt * 6);
    this.fov += (settings.fov - this.fov) * Math.min(1, dt * 8);
  }

  look(dt) {
    const zoom = this.gun ? 1 + (this.gun.def.zoom - 1) * this.ads : 1;
    const sens = 0.0011 * settings.sensitivity * (1 + (settings.adsSensitivity / zoom - 1) * this.ads);
    const dx = input.dx, dy = input.dy * (settings.invertY ? -1 : 1);
    let k = sens;
    // touch aim assist: slow down over targets, gently follow them, snap a little when aiming down sights
    const aa = input.touchActive && settings.touch.aimAssist && this.alive ? this.aimAssistTarget() : null;
    if (aa) {
      const inner = 1 - aa.ang / aa.R;
      k *= 1 - 0.5 * inner;
      const moving = Math.abs(dx) + Math.abs(dy) > 0.5 || this.hspeed() > 1 || input.rawDown('Mouse0');
      if (moving) {
        const step = Math.min(1, dt * (2.2 + this.ads * 3) * inner);
        this.yaw += aa.dyaw * step; this.pitch += aa.dpitch * step;
      }
      if (this.ads > 0.05 && !this._aaSnapped) { this.yaw += aa.dyaw * 0.6; this.pitch += aa.dpitch * 0.6; this._aaSnapped = true; }
    }
    if (this.ads <= 0.05) this._aaSnapped = false;
    this.yaw -= dx * k;
    this.pitch -= dy * k;
    // pulling down counteracts accumulated recoil
    if (dy > 0 && this.recoilAccum > 0) this.recoilAccum = Math.max(0, this.recoilAccum - dy * sens);
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch));
    this.lookDX = dx; this.lookDY = dy;
  }

  // closest visible enemy near the crosshair (for touch aim assist)
  aimAssistTarget() {
    const g = this.game; if (!g || !g.enemiesOf) return null;
    const eye = this.eye(_aaEye);
    let best = null;
    for (const c of g.enemiesOf(this)) {
      const tx = c.pos.x, ty = c.pos.y + (c.crouch > 0.5 || c.sliding > 0 ? 0.85 : 1.3), tz = c.pos.z;
      const ddx = tx - eye.x, ddy = ty - eye.y, ddz = tz - eye.z;
      const hd = Math.hypot(ddx, ddz), dist = Math.hypot(hd, ddy);
      if (dist > 70 || dist < 0.8) continue;
      const tyaw = Math.atan2(-ddx, -ddz), tpitch = Math.atan2(ddy, hd);
      let dyaw = tyaw - this.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      const dpitch = tpitch - this.pitch;
      const ang = Math.hypot(dyaw, dpitch);
      const R = Math.atan2(1.1, dist) + 0.05 + this.ads * 0.03;
      if (ang > R || (best && ang > best.ang)) continue;
      _aaT.x = tx; _aaT.y = ty; _aaT.z = tz;
      if (!g.world.col.lineOfSight(eye, _aaT)) continue;
      best = { dyaw, dpitch, ang, R };
    }
    return best;
  }

  move(dt) {
    const col = this.game.world.col;
    const fwdIn = (input.isDown('forward') ? 1 : 0) - (input.isDown('back') ? 1 : 0);
    const rightIn = (input.isDown('right') ? 1 : 0) - (input.isDown('left') ? 1 : 0);
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    let wx = -sy * fwdIn + cy * rightIn, wz = -cy * fwdIn - sy * rightIn;
    const wl = Math.hypot(wx, wz);
    if (wl > 0) { wx /= wl; wz /= wl; }
    this.strafeIn = rightIn;

    const crouchPressed = input.pressed('crouch') || input.pressed('slide');
    const crouchHeld = input.isDown('crouch') || input.isDown('slide');
    if (input.pressed('jump')) this.jumpBuffer = 0.14;
    else if (this.jumpBuffer > 0) this.jumpBuffer -= dt;
    const jumpHeld = input.isDown('jump');

    // --- sprint / tactical sprint
    if (input.pressed('sprint')) {
      if (this.time - this.lastSprintTap < 0.3 && this.tacEnergy > 0.4) this.tac = true;
      this.lastSprintTap = this.time;
      if (this.sprinting && this.tacEnergy > 0.4 && this.hspeed() > 5) this.tac = true;
    }
    const wantSprint = input.isDown('sprint') && fwdIn > 0 && this.ads < 0.3 && !this.crouching && !this.sliding && this.time - this.lastFireTime > 0.15 && this.meleeT <= 0;
    if (wantSprint && !this.sprinting && this.grounded) this.sprinting = true;
    if (!wantSprint) { this.sprinting = false; this.tac = false; }
    if (this.tac) {
      this.tacEnergy -= dt; this.tacDelay = 1.5;
      if (this.tacEnergy <= 0) { this.tac = false; this.tacEnergy = 0; }
    } else if (this.tacDelay > 0) this.tacDelay -= dt;
    else this.tacEnergy = Math.min(2.6, this.tacEnergy + dt * 0.8);

    // --- slide start / crouch
    const hs = this.hspeed();
    if (crouchPressed && !this.sliding) {
      if (this.grounded && hs > 6.4 && (this.sprinting || hs > SPRINT - 0.5)) this.startSlide();
      else if (!this.grounded && hs > 6.4 && this.vel.y < 2) this.queuedSlide = 0.25; // slide on landing
    }
    if (this.queuedSlide > 0) {
      this.queuedSlide -= dt;
      if (!crouchHeld) this.queuedSlide = 0;
      else if (this.grounded && this.hspeed() > 6) { this.queuedSlide = 0; this.startSlide(); }
    }
    if (this.sliding && crouchPressed && this.slideT > 0.12) {
      // slide cancel back to sprint
      this.endSlide(false);
      this.sprinting = input.isDown('sprint') && fwdIn > 0;
    }
    if (!this.sliding) this.crouching = crouchHeld && !this.sprinting;
    if (crouchHeld && this.sprinting && !this.sliding && this.grounded && hs < 6.4) { this.sprinting = false; this.crouching = true; }

    // --- height (needs headroom to stand)
    const wantH = (this.crouching || this.sliding) ? CROUCH_H : STAND_H;
    if (wantH > this.height) {
      if (!col.overlaps(this.pos.x, this.pos.y + 0.01, this.pos.z, this.radius, wantH - 0.01)) this.height = wantH;
      else { this.crouching = true; }
    } else this.height = wantH;

    // --- target speed
    let target = WALK;
    if (this.sprinting) target = this.tac ? TAC : SPRINT;
    if (this.crouching && !this.sliding) target = CROUCH;
    const gunMult = this.gun ? this.gun.def.speedMult : 1;
    target *= gunMult * (1 - (1 - ADS_MULT) * this.ads) * (this.stimT > 0 ? 1.12 : 1);
    if (fwdIn < 0 && !this.sprinting) target *= 0.9;
    if (this.carry) target *= 0.86; // hauling a heavy bag

    // --- jumping
    const canJump = this.grounded || this.coyote > 0;
    let jumped = false;
    if (canJump && (this.jumpBuffer > 0 || (jumpHeld && this.time - this.lastLand < 0.05 && this.lastAirTime > 0.2))) {
      if (!col.overlaps(this.pos.x, this.pos.y + 0.05, this.pos.z, this.radius, STAND_H - 0.02) || this.sliding) {
        jumped = true;
        this.jumpBuffer = 0; this.coyote = 0;
        this.vel.y = JUMP_V;
        // bunny hop: chained jumps right after landing keep momentum (+ small bonus)
        if (this.time - this.lastLand < 0.12 && hs > 7) {
          this.chain = Math.min(this.chain + 1, 6);
          const bonus = Math.min(0.45, 0.25 + this.chain * 0.04);
          if (hs < 13.5) { const k = (hs + bonus) / hs; this.vel.x *= k; this.vel.z *= k; }
        } else this.chain = 0;
        if (this.sliding) {
          // slide jump keeps slide momentum (slide cancel)
          const k = this.slideT < 0.35 ? 1.04 : 1.0;
          this.vel.x *= k; this.vel.z *= k;
          this.endSlide(true);
        }
        this.grounded = false;
        audio.jump();
      }
    }

    if (this.grounded && !jumped) {
      if (this.sliding) this.slideMove(dt, wx, wz);
      else {
        this.friction(dt, FRICTION);
        this.accelerate(wx, wz, target * (wl > 0 ? 1 : 0), ACCEL, dt);
      }
    } else if (!this.grounded) {
      // air strafing: Quake style + gentle air control
      if (wl > 0) {
        this.accelerate(wx, wz, Math.min(target, AIR_CAP), AIR_ACCEL * (target / AIR_CAP) * 0.1, dt);
        // steering towards input direction without gaining speed
        const sp = this.hspeed();
        if (sp > 0.1) {
          const vx = this.vel.x / sp, vz = this.vel.z / sp;
          const dot = vx * wx + vz * wz;
          if (dot > -0.3) {
            const k = AIR_CONTROL * dt * (0.5 + 0.5 * Math.max(0, dot));
            let nx = vx + wx * k, nz = vz + wz * k;
            const nl = Math.hypot(nx, nz); nx /= nl; nz /= nl;
            this.vel.x = nx * sp; this.vel.z = nz * sp;
          }
        }
        if (sp < target * 0.6) this.accelerate(wx, wz, target * 0.6, 3, dt);
      }
      this.vel.y -= GRAVITY * dt;
    }
    // speed cap
    const sp2 = this.hspeed();
    if (sp2 > MAX_SPEED) { this.vel.x *= MAX_SPEED / sp2; this.vel.z *= MAX_SPEED / sp2; }

    const wasGrounded = this.grounded;
    const prevVy = this.vel.y;
    const info = col.moveBody(this, dt, 0.5);
    if (info.stepped > 0) this.eyeOffset -= info.stepped;
    if (this.grounded && !wasGrounded) this.onLand(-Math.min(prevVy, 0));
    if (!this.grounded) { this.airTime += dt; if (wasGrounded && !jumped) this.coyote = 0.1; }
    else this.airTime = 0;
    if (this.coyote > 0) this.coyote -= dt;
    if (this.sliding && !this.grounded && this.airTime > 0.25) this.endSlide(true);
    // sliding into a wall ends the slide
    if (this.sliding && info.hitWall && this.hspeed() < SLIDE_MIN_SPEED) this.endSlide(false);

    // footsteps
    if (this.grounded && !this.sliding) {
      const hsp = this.hspeed();
      if (hsp > 1.5) {
        this.footT -= dt * hsp;
        if (this.footT <= 0) { this.footT = this.sprinting ? 3.2 : 2.6; if (!this.crouching) audio.footstep(null, this.sprinting ? 1 : 0.6, true); }
      }
    }
  }

  friction(dt, f) {
    const sp = this.hspeed();
    if (sp < 0.001) { this.vel.x = this.vel.z = 0; return; }
    const drop = Math.max(sp, STOP) * f * dt;
    const ns = Math.max(0, sp - drop) / sp;
    this.vel.x *= ns; this.vel.z *= ns;
  }

  accelerate(wx, wz, wishSpeed, accel, dt) {
    const cur = this.vel.x * wx + this.vel.z * wz;
    const add = wishSpeed - cur;
    if (add <= 0) return;
    const a = Math.min(accel * wishSpeed * dt, add);
    this.vel.x += wx * a; this.vel.z += wz * a;
  }

  startSlide() {
    if (this.sliding) return;
    const hs = this.hspeed();
    if (hs < 0.1) return;
    this.sliding = true; this.crouching = false; this.sprinting = false; this.tac = false;
    this.slideT = 0;
    const boost = this.time - this.lastSlide > SLIDE_COOLDOWN ? SLIDE_BOOST : 0.6;
    const ns = Math.min(SLIDE_MAX, Math.max(hs, SPRINT) + boost);
    this.vel.x *= ns / hs; this.vel.z *= ns / hs;
    this.slideDir.x = this.vel.x / ns; this.slideDir.z = this.vel.z / ns;
    this.lastSlide = this.time;
    this.slideSound = audio.slide(null, true);
    this.game.viewmodel?.kick(0, 0.0);
  }

  endSlide(keepCrouch) {
    this.sliding = false;
    const crouchHeld = input.isDown('crouch') || input.isDown('slide');
    this.crouching = keepCrouch ? false : false;
    if (crouchHeld && !keepCrouch && this.hspeed() < 6) this.crouching = true;
    if (this.slideSound) { try { this.slideSound.stop(); } catch (e) { /* */ } this.slideSound = null; }
  }

  slideMove(dt, wx, wz) {
    this.slideT += dt;
    let sp = this.hspeed();
    sp = Math.max(0, sp - SLIDE_DECEL * dt);
    // limited steering
    let dx = this.vel.x, dz = this.vel.z;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    if (wx || wz) {
      const k = 1.6 * dt;
      dx += wx * k; dz += wz * k;
      const nl = Math.hypot(dx, dz); dx /= nl; dz /= nl;
    }
    this.vel.x = dx * sp; this.vel.z = dz * sp;
    if (sp < SLIDE_MIN_SPEED || this.slideT > 1.15) {
      this.endSlide(false);
      const crouchHeld = input.isDown('crouch') || input.isDown('slide');
      this.crouching = crouchHeld;
      if (!crouchHeld && input.isDown('sprint')) this.sprinting = true;
    }
  }

  onLand(impact) {
    this.lastLand = this.time;
    this.lastAirTime = this.airTime;
    if (impact > 4) {
      this.landVel = -Math.min(impact, 16) * 0.012;
      audio.land(null, impact / 10);
    }
    // landing while holding crouch at speed -> slide
    const crouchHeld = input.isDown('crouch') || input.isDown('slide');
    if (crouchHeld && this.hspeed() > 7 && !this.sliding) this.startSlide();
  }

  regen(dt) {
    if (this.health < this.maxHealth && this.game.time - this.lastDamageTime > 4.5) {
      this.health = Math.min(this.maxHealth, this.health + 40 * dt);
      if (this.health >= this.maxHealth) this.damagers.clear();
    }
  }

  // ------------------------------------------------------------------ weapons
  weapon(dt) {
    const g = this.gun;
    const vm = this.game.viewmodel;
    // switching
    if (this.switchT > 0) {
      this.switchT -= dt;
      if (this.switchT <= 0 && this.pendingSlot >= 0) {
        this.slot = this.pendingSlot; this.pendingSlot = -1;
        vm?.select(this.slot, false);
        this.gun.draw();
      }
    } else {
      let want = -1;
      if (input.pressed('primary')) want = 0;
      if (input.pressed('secondary')) want = 1;
      if (input.pressed('swap') || input.wheel !== 0) want = 1 - this.slot;
      if (want >= 0 && want !== this.slot && this.slots[want]) this.switchTo(want);
    }
    for (const s of this.slots) if (s) s.update(dt);
    if (!g) return;
    this.processGunEvents(g);

    // ADS
    const adsKey = input.rawDown('Mouse2');
    if (settings.toggleAds) { if (input.rawPressed('Mouse2')) this.adsToggled = !this.adsToggled; } else this.adsToggled = adsKey;
    const canAds = this.switchT <= 0 && g.drawT <= 0.1 && !(g.reloading && g.def.reloadType !== 'shell') && this.meleeT <= 0 && !this.tac;
    const wantAds = this.adsToggled && canAds;
    if (wantAds && this.sprinting) { this.sprinting = false; this.tac = false; }
    const rate = 1 / g.def.adsTime;
    this.ads = wantAds ? Math.min(1, this.ads + dt * rate) : Math.max(0, this.ads - dt * rate * 1.3);
    if (g.def.mode === 'bolt' && g.cycleT > 0) this.ads = Math.max(0, Math.min(this.ads, 0.35 + (1 - g.cycleT / g.cycleDur) * 0.65) - dt * 2);

    // reload
    if (input.pressed('reload') && this.switchT <= 0 && this.meleeT <= 0) {
      if (g.startReload()) { this.tac = false; }
    }

    // melee
    if (this.meleeT > 0) this.meleeT -= dt;
    if (input.pressed('melee') && this.meleeT <= 0 && this.switchT <= 0) this.melee();

    // equipment
    if (this.equipCooldown > 0) this.equipCooldown -= dt;
    if (input.pressed('equipment') && this.equipCount > 0 && this.equipCooldown <= 0 && this.switchT <= 0) this.useEquipment();

    // simple touch mode: reload by itself
    const simple = input.touchActive && settings.touch.simple;
    if (simple && !g.reloading && this.switchT <= 0 && this.meleeT <= 0 && !g.infinite) {
      const idle = this.time - this.lastFireTime;
      if (g.mag === 0 || (idle > 2.2 && g.mag < g.def.mag * 0.35 && !this.autoTarget)) { if (g.startReload()) this.tac = false; }
    }
    // firing (on touch, auto-fire always pulls the trigger while an enemy is under the crosshair: there is no fire button)
    let pressed = input.rawPressed('Mouse0');
    let held = input.rawDown('Mouse0');
    const auto = input.touchActive && this.alive ? this.autoFireTarget(dt) : false;
    if (auto && !held) {
      if (g.def.mode === 'auto') { pressed = !this._autoPrev; held = true; this._autoPrev = true; }
      else { pressed = !this._autoPrev; held = pressed; this._autoPrev = !this._autoPrev; }
    } else if (!auto) this._autoPrev = false;
    this.game.app?.touchUI?.setAutoFire?.(auto);
    this.fireHeld = held;
    if (this.switchT > 0 || this.meleeT > 0.15) return;
    if ((pressed || held) && this.sprinting) { this.sprinting = false; this.tac = false; this.lastFireTime = this.time; }
    const shots = g.trigger(pressed, held, this.time);
    if (shots > 0) this.fire(g);
    this.bloom = Math.max(0, this.bloom - dt * 3);
    // recoil recovery
    const sinceShot = this.time - g.lastShot;
    if (sinceShot > Math.max(0.1, 60 / g.def.rpm * 1.3) && this.recoilAccum > 0) {
      const r = Math.min(this.recoilAccum, g.def.recoil.recover * dt);
      this.recoilAccum -= r; this.pitch -= r;
    }
    // view punch spring
    this.punchVel += (-this.punch * 260 - this.punchVel * 22) * dt;
    this.punch += this.punchVel * dt;
    this.punchYaw *= Math.max(0, 1 - dt * 14);
  }

  // enemy under the crosshair (forgiving cone, line of sight, within useful range), after a short human-like delay
  autoFireTarget(dt) {
    const g = this.gun, game = this.game;
    if (!g || g.reloading || g.mag === 0) { this.autoT = 0; this.autoTarget = null; return false; }
    const eye = this.eye(_afEye), fwd = this.forward(_afFwd);
    const maxR = g.def.cls === 'Sniper' ? 120 : Math.min(90, g.def.range[1] * 1.6 + 10);
    let hit = null;
    for (const c of game.enemiesOf(this)) {
      const top = c.isPlayer ? c.height : (c.crouch > 0.5 ? 1.25 : 1.85);
      for (const hy of [top - 0.22, top * 0.62]) {
        const tx = c.pos.x - eye.x, ty = c.pos.y + hy - eye.y, tz = c.pos.z - eye.z;
        const dist = Math.hypot(tx, ty, tz);
        if (dist > maxR || dist < 0.5) continue;
        const along = (tx * fwd.x + ty * fwd.y + tz * fwd.z);
        if (along <= 0) continue;
        const off = Math.sqrt(Math.max(0, dist * dist - along * along));
        const tol = 0.32 + dist * 0.004 + (1 - this.ads) * 0.08;
        if (off > tol) continue;
        if (!game.world.col.lineOfSight(eye, { x: c.pos.x, y: c.pos.y + hy, z: c.pos.z })) continue;
        hit = c; break;
      }
      if (hit) break;
    }
    if (hit !== this.autoTarget) { this.autoTarget = hit; this.autoT = 0; }
    if (!hit) return false;
    this.autoT += dt;
    return this.autoT > 0.09;
  }

  switchTo(slot) {
    if (!this.slots[slot]) return;
    this.gun?.cancelReload();
    this.pendingSlot = slot;
    this.switchT = 0.16;
    this.ads = Math.min(this.ads, 0.2);
    this.game.viewmodel?.holster();
    audio.whoosh();
  }

  currentSpread() {
    const g = this.gun; if (!g) return 0;
    const d = g.def;
    const hs = this.hspeed();
    let s = d.hipSpread * (1 - this.ads) + d.adsSpread * this.ads;
    const moveF = Math.min(1, hs / 6);
    s += d.moveSpread * moveF * (1 - this.ads * 0.85);
    if (!this.grounded) s += d.moveSpread * 1.2 * (1 - this.ads * 0.7);
    if (this.crouching && this.grounded && !this.sliding) s *= 0.8;
    if (this.sliding) s *= 0.9;
    s += this.bloom * (1 - this.ads * 0.7);
    return s;
  }

  fire(g) {
    const d = g.def;
    this.lastFireTime = this.time;
    const eye = this.eye(new THREE.Vector3());
    const fwd = this.forward(new THREE.Vector3());
    const spread = this.currentSpread();
    const pellets = d.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      const dir = fwd.clone();
      let a, r;
      if (d.pellets) {
        // fixed-ish ring pattern + jitter (consistent shotguns)
        a = (i / pellets) * Math.PI * 2 + Math.random() * 0.5;
        r = spread * (i === 0 ? 0.1 : 0.55 + Math.random() * 0.45);
      } else { a = Math.random() * Math.PI * 2; r = spread * Math.sqrt(Math.random()); }
      applySpread(dir, this.yaw, this.pitch, Math.cos(a) * r, Math.sin(a) * r);
      this.game.fireBullet(this, eye, dir, d, i === 0);
    }
    // recoil
    const adsK = 1 - 0.3 * this.ads, crK = this.crouching ? 0.85 : 1;
    const up = d.recoil.up * adsK * crK * (g.shotsFired < 3 ? 0.8 : 1);
    const side = d.recoil.side * adsK * crK * (Math.random() * 2 - 0.7) * (g.shotsFired > 4 ? 1.3 : 1);
    this.pitch += up; this.yaw += side;
    this.recoilAccum += up;
    this.punch += d.recoil.kick * 0.25; this.punchYaw += side * 0.5;
    this.bloom = Math.min(d.hipSpread * 1.2, this.bloom + d.hipSpread * 0.18);
    this.game.viewmodel?.fire(d);
    audio.shot(d.sound, null, true);
    this.game.onPlayerShot(this);
  }

  processGunEvents(g) {
    for (const e of g.takeEvents()) {
      switch (e) {
        case 'reloadStart': case 'shellStart': audio.mech('draw'); this.game.viewmodel?.reloadStart(g); break;
        case 'magOut': audio.mech('magOut'); this.game.viewmodel?.ejectMag(); break;
        case 'magIn': audio.mech('magIn'); break;
        case 'chamber': audio.mech('chamber'); break;
        case 'shell': audio.mech('shell'); this.game.viewmodel?.shellInsert(); break;
        case 'bolt': audio.mech('boltUp', null, 0.12); audio.mech('boltBack', null, 0.3); break;
        case 'pump': audio.mech('pump', null, 0.05); break;
        case 'empty': audio.mech('empty'); break;
        case 'draw': audio.mech('draw'); break;
        default: break;
      }
    }
  }

  melee() {
    this.meleeT = 0.55;
    this.gun?.cancelReload();
    this.sprinting = false;
    this.game.viewmodel?.melee();
    const eye = this.eye(new THREE.Vector3());
    const fwd = this.forward(new THREE.Vector3());
    const hit = this.game.meleeHit(this, eye, fwd);
    audio.melee(hit);
  }

  useEquipment() {
    const e = this.equip;
    if (e === 'none') return;
    this.equipCount--;
    this.equipCooldown = 0.8;
    this.game.viewmodel?.throwAnim();
    if (e === 'stim') {
      this.health = this.maxHealth; this.stimT = 3; this.damagers.clear();
      audio.stim();
      this.game.hud?.flashHeal();
      return;
    }
    const eye = this.eye(new THREE.Vector3());
    const fwd = this.forward(new THREE.Vector3());
    const vel = new THREE.Vector3(fwd.x * 17 + this.vel.x * 0.6, fwd.y * 17 + 4.2, fwd.z * 17 + this.vel.z * 0.6);
    this.game.throwGrenade(this, e, eye.addScaledVector(fwd, 0.4), vel);
    audio.whoosh();
  }

  // camera pose for rendering
  applyCamera(cam, dt) {
    // eye height smoothing
    const target = this.sliding ? EYE_SLIDE : (this.height < STAND_H - 0.01 ? EYE_CROUCH : EYE_STAND);
    if (this.alive) this.eyeH += (target - this.eyeH) * Math.min(1, dt * 14);
    this.eyeOffset += (0 - this.eyeOffset) * Math.min(1, dt * 12);
    // landing spring
    this.landVel += (-this.landKick * 140 - this.landVel * 14) * dt;
    this.landKick += this.landVel * dt;
    // bob
    const hs = this.hspeed();
    const bobTarget = this.grounded && !this.sliding && hs > 1 ? Math.min(1, hs / SPRINT) : 0;
    this.bobAmt += (bobTarget - this.bobAmt) * Math.min(1, dt * 8);
    if (this.grounded && !this.sliding) this.bobPhase += dt * (hs * 1.25 + 2);
    const bobK = this.bobAmt * (1 - this.ads * 0.85);
    const bobY = Math.abs(Math.sin(this.bobPhase)) * 0.045 * bobK - 0.02 * bobK;
    const bobX = Math.cos(this.bobPhase) * 0.025 * bobK;
    // roll
    let rollT = this.alive ? -this.strafeIn * 0.018 * (1 - this.ads) : this.camRoll;
    if (this.sliding) {
      const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      const lat = this.slideDir.x * rx + this.slideDir.z * rz;
      rollT += -0.06 - lat * 0.05;
    }
    if (this.tac) rollT += Math.sin(this.bobPhase) * 0.012;
    if (this.alive) this.camRoll += (rollT - this.camRoll) * Math.min(1, dt * 8);

    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    cam.position.set(
      this.pos.x + cy * bobX,
      this.pos.y + this.eyeH + this.eyeOffset + bobY + this.landKick,
      this.pos.z - sy * bobX,
    );
    cam.rotation.order = 'YXZ';
    cam.rotation.set(this.pitch + this.punch * 0.6, this.yaw + this.punchYaw, this.camRoll);
    // fov
    const g = this.gun;
    let fovH = settings.fov;
    if (this.alive) {
      if (this.sprinting) fovH += this.tac ? 12 : 6;
      if (this.sliding) fovH += 9;
      if (hs > 9.5) fovH += Math.min(8, (hs - 9.5) * 1.2);
    }
    const zoom = g ? 1 + (g.def.zoom - 1) * this.ads : 1;
    const targetFov = fovH;
    this.fov += (targetFov - this.fov) * Math.min(1, dt * 7);
    const aspect = cam.aspect;
    const hf = (this.fov * Math.PI) / 180;
    let vf = 2 * Math.atan(Math.tan(hf / 2) / aspect);
    vf = 2 * Math.atan(Math.tan(vf / 2) / zoom);
    cam.fov = (vf * 180) / Math.PI;
    cam.updateProjectionMatrix();
  }
}

// rotate a direction by small yaw/pitch offsets around the view basis
const _r = new THREE.Vector3(), _u = new THREE.Vector3();
export function applySpread(dir, yaw, pitch, ox, oy) {
  _r.set(Math.cos(yaw), 0, -Math.sin(yaw));
  _u.crossVectors(_r, dir).normalize();
  dir.addScaledVector(_r, Math.tan(ox)).addScaledVector(_u, Math.tan(oy)).normalize();
  return dir;
}

export { WEAPONS };
