// AI-controlled combatant. Perception (sight cone + LOS + hearing + damage awareness), reaction time,
// human-like aim (turn speed, settling error, head/chest choice), combat movement (strafing, range keeping,
// sliding, jumping, dodging), cover seeking, flanking, hunting, objective play and navmesh path following.
import * as THREE from 'three';
import { DIFFICULTY, WEAPONS, TEAM_COLORS, DEG } from './config.js';
import { GunState } from './gun.js';
import { CharacterModel } from './models.js';
import { applySpread } from './player.js';
import { audio } from './audio.js';

const GRAVITY = 21, JUMP_V = 7.4;
const rand = (a, b) => a + Math.random() * (b - a);
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

let BOT_ID = 0;

export class Bot {
  constructor(game, name, team, difficulty, weaponId) {
    this.game = game;
    this.id = ++BOT_ID;
    this.isPlayer = false;
    this.name = name;
    this.team = team;
    this.P = DIFFICULTY[difficulty] || DIFFICULTY.normal;
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, y: 0, z: 0 };
    this.radius = 0.35; this.height = 1.8; this.grounded = false;
    this.yaw = 0; this.pitch = 0;
    this.health = 100; this.maxHealth = 100; this.alive = false;
    this.stats = { kills: 0, deaths: 0, score: 0, assists: 0, headshots: 0, damage: 0, streak: 0, best: 0 };
    this.damagers = new Map();
    this.lastDamageTime = -10;
    this.gun = new GunState(weaponId, true);
    this.weaponId = weaponId;
    const color = TEAM_COLORS[team] ?? TEAM_COLORS.FFA;
    this.model = new CharacterModel(color, weaponId);
    game.scene.add(this.model.root);
    this.model.root.visible = false;
    this.crouch = 0; this.sliding = 0; this.slideCD = 0;
    this.reset();
  }

  reset() {
    this.target = null; this.lastSeen = null; this.lastSeenTime = -100; this.targetVisible = false;
    this.reactT = 0; this.trackT = 0;
    this.err = new THREE.Vector3(); this.errT = 0;
    this.senseT = Math.random() * 0.15;
    this.thinkT = Math.random() * 0.3;
    this.path = null; this.pathI = 0; this.goal = null; this.goalKind = 'roam'; this.repathT = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1; this.strafeT = rand(0.4, 1.2);
    this.burstLeft = 0; this.burstPauseT = 0; this.aimHead = false;
    this.stuckT = 0; this.lastPos = { x: 0, z: 0 }; this.stuckCheck = 1;
    this.coverUntil = 0; this.coverCD = 0; this.inCover = false;
    this.flankCD = rand(3, 8);
    this.investigate = null; this.investigateTime = -100;
    this.crouchT = 0; this.jumpCD = 0;
    this.blindT = 0;
    this.grenades = 1;
    this.footT = 0;
    this.time = 0;
    this.flinch = 0;
  }

  setWeapon(id) {
    this.weaponId = id;
    this.gun.setWeapon(id, true);
    this.model.setWeapon(id);
  }

  spawn(sp) {
    this.pos.x = sp.x; this.pos.y = sp.y + 0.02; this.pos.z = sp.z;
    this.vel.x = this.vel.y = this.vel.z = 0;
    this.yaw = sp.yaw; this.pitch = 0;
    this.health = this.maxHealth; this.alive = true;
    this.damagers.clear();
    this.gun.refill(); this.gun.draw();
    this.reset();
    this.model.revive();
    this.model.root.visible = true;
    this.spawnProtect = 0.6;
    this.stats.streak = 0;
  }

  get crouchAmt() { return this.crouch; }
  eye(out) { return out.set(this.pos.x, this.pos.y + (this.height - 0.18), this.pos.z); }
  hspeed() { return Math.hypot(this.vel.x, this.vel.z); }
  forward(out) { const cp = Math.cos(this.pitch); return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp); }

  isEnemy(o) { return o !== this && o.alive && (this.game.mode.teams ? o.team !== this.team : true); }

  aimPointOf(t, head, out) {
    const ch = t.crouchAmt ? 0.55 : 0;
    const h = t.sliding ? 0.6 : 0;
    if (head) return out.set(t.pos.x, t.pos.y + 1.62 - ch - h, t.pos.z);
    return out.set(t.pos.x, t.pos.y + 1.2 - ch * 0.8 - h * 0.6, t.pos.z);
  }

  // ---------------------------------------------------------------- perception
  sense() {
    const g = this.game;
    const eye = this.eye(_v1);
    const fwdYaw = this.yaw;
    const cosHalf = Math.cos((this.P.fov * DEG) / 2);
    let best = null, bestScore = Infinity, curVisible = false;
    for (const o of g.combatants) {
      if (!this.isEnemy(o)) continue;
      const dx = o.pos.x - this.pos.x, dz = o.pos.z - this.pos.z, dy = o.pos.y - this.pos.y;
      const dist = Math.hypot(dx, dz, dy);
      if (dist > 120) continue;
      const fx = -Math.sin(fwdYaw), fz = -Math.cos(fwdYaw);
      const hd = Math.hypot(dx, dz) || 1;
      const dot = (dx * fx + dz * fz) / hd;
      const recentlyHitBy = this.damagers.has(o) && this.time - this.lastDamageTime < 1.5;
      if (dot < cosHalf && dist > 4 && !recentlyHitBy) continue;
      if (this.blindT > 0 && dist > 3) continue;
      // LOS to head then chest
      const vis = g.world.col.lineOfSight(eye, this.aimPointOf(o, true, _v2)) || g.world.col.lineOfSight(eye, this.aimPointOf(o, false, _v2));
      if (!vis) continue;
      // distant targets in darkness/fog are noticed a bit later
      let score = dist - (o === this.target ? 12 : 0) - (recentlyHitBy ? 15 : 0) - (o.isPlayer ? 2 : 0);
      if (score < bestScore) { bestScore = score; best = o; }
      if (o === this.target) curVisible = true;
    }
    if (best) {
      const newTarget = best !== this.target;
      const longLost = this.time - this.lastSeenTime > 1.2;
      if (newTarget || longLost) {
        this.reactT = this.P.reaction * rand(0.8, 1.35) * (newTarget ? 1 : 0.6);
        this.trackT = 0;
        this.newErr(true);
      }
      this.target = best;
      this.targetVisible = true;
      this.lastSeen = { x: best.pos.x, y: best.pos.y, z: best.pos.z };
      this.lastSeenTime = this.time;
    } else {
      this.targetVisible = false;
      if (this.target && !this.target.alive) this.target = null;
    }
    void curVisible;
  }

  hear(pos, source) {
    if (!this.alive || !source || source === this || !this.isEnemy(source)) return;
    const d = Math.hypot(pos.x - this.pos.x, pos.z - this.pos.z);
    if (d > this.P.hearing) return;
    if (this.targetVisible) return;
    this.investigate = { x: pos.x, y: pos.y, z: pos.z };
    this.investigateTime = this.time;
  }

  onDamaged(attacker) {
    this.flinch = Math.min(1, this.flinch + 0.5);
    if (attacker && attacker !== this && !this.targetVisible) {
      this.investigate = { x: attacker.pos.x, y: attacker.pos.y, z: attacker.pos.z };
      this.investigateTime = this.time;
      // turn towards the shooter
      this.alertYaw = Math.atan2(-(attacker.pos.x - this.pos.x), -(attacker.pos.z - this.pos.z));
    }
  }

  newErr(big = false) {
    const P = this.P;
    const t = this.target;
    const dist = t ? Math.hypot(t.pos.x - this.pos.x, t.pos.z - this.pos.z) : 10;
    let k = P.aimError * DEG * dist / (1 + this.trackT * P.accuracyGrow);
    // never becomes a perfect aimbot: even after long tracking the error stays at least half the base value
    k = Math.max(P.aimError * DEG * dist * 0.5, k);
    // the first shots after spotting someone are hasty and mostly miss
    if (this.trackT < 0.8) k *= 1.9 - this.trackT * 1.1;
    if (big) k *= 1.6;
    const tSpeed = t ? Math.hypot(t.vel.x, t.vel.z) : 0;
    k *= 1 + Math.min(1.2, tSpeed / 9) * (t && t.sliding ? 1.3 : 1);
    k *= 1 + this.hspeed() / 14 + this.flinch * 0.8;
    this.err.set((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k * 0.7, (Math.random() * 2 - 1) * k);
    this.errT = rand(0.25, 0.6);
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    this.time += dt;
    if (!this.alive) { this.updateDead(dt); return; }
    if (this.spawnProtect > 0) this.spawnProtect -= dt;
    if (this.blindT > 0) this.blindT -= dt;
    this.flinch = Math.max(0, this.flinch - dt * 1.5);
    this.gun.update(dt);
    this.handleGunEvents();

    this.senseT -= dt;
    if (this.senseT <= 0) { this.senseT = 0.1 + Math.random() * 0.06; this.sense(); }
    if (this.target && !this.target.alive) { this.target = null; this.targetVisible = false; this.burstLeft = 0; }

    this.thinkT -= dt;
    if (this.thinkT <= 0) { this.thinkT = 0.25 + Math.random() * 0.2; this.think(); }

    this.aim(dt);
    this.combat(dt);
    this.locomotion(dt);
    // regen
    if (this.health < this.maxHealth && this.game.time - this.lastDamageTime > 5) {
      this.health = Math.min(this.maxHealth, this.health + 35 * dt);
      if (this.health >= this.maxHealth) this.damagers.clear();
    }
    if (this.pos.y < this.game.world.col.killY) this.game.damage(this, null, 999, { fall: true });
    this.updateModel(dt);
  }

  updateDead(dt) {
    this.vel.y -= GRAVITY * dt; this.vel.x *= 0.9; this.vel.z *= 0.9;
    this.game.world.col.moveBody(this, dt, 0);
    this.model.update(dt, { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: 0, speed: 0, crouch: 0, slide: false, air: false });
  }

  updateModel(dt) {
    this.model.update(dt, {
      x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: this.pitch,
      speed: this.hspeed(), crouch: this.crouch, slide: this.sliding > 0, air: !this.grounded,
      vx: this.vel.x, vz: this.vel.z, reloading: !!this.gun?.reloading, hurt: 1 - this.health / this.maxHealth,
    });
    // wounded: drip blood
    if (this.health < this.maxHealth * 0.5 && Math.random() < dt * (1.5 + (1 - this.health / this.maxHealth) * 4)) this.game.effects.drip(this.pos.x + (Math.random() - 0.5) * 0.3, this.pos.y + 0.9, this.pos.z + (Math.random() - 0.5) * 0.3, this.pos.y);
  }

  handleGunEvents() {
    for (const e of this.gun.takeEvents()) {
      if (e === 'magOut' || e === 'magIn' || e === 'shell' || e === 'pump' || e === 'bolt') audio.mech(e === 'bolt' ? 'boltBack' : e, this.pos);
    }
  }

  // high-level decisions
  think() {
    const P = this.P, g = this.game;
    const nav = g.world.nav;
    this.coverCD -= 0.3; this.flankCD -= 0.3;
    // 1) retreat to cover when hurt
    if (P.useCover && this.health < 45 && this.target && this.coverCD <= 0 && !this.inCover) {
      const c = this.findCover();
      if (c) { this.setGoal(c, 'cover'); this.inCover = true; this.coverUntil = this.time + rand(2.5, 4.5); this.coverCD = 8; return; }
    }
    if (this.inCover) {
      if (this.time > this.coverUntil || this.health > 85) { this.inCover = false; }
      else return;
    }
    // 2) engaging a visible target: movement handled in combat(); maybe reposition toward preferred range
    if (this.targetVisible && this.target) {
      const d = this.distTo(this.target);
      const R = this.gun.def.botRange;
      if (d > R * 1.8 && Math.random() < P.aggression) {
        const n = nav.find(this.target.pos.x, this.target.pos.y + 0.2, this.target.pos.z, 3);
        if (n && (!this.goal || this.goalKind !== 'push' || this.repathT <= 0)) { this.setGoal(n, 'push'); this.repathT = 1.5; }
      } else if (this.goalKind === 'push' && d < R * 1.1) { this.path = null; this.goal = null; }
      this.repathT -= 0.3;
      return;
    }
    // objective modes: focused bots go to / hold the zone instead of chasing ghosts
    const obj = g.mode.objectiveFor ? g.mode.objectiveFor(this) : null;
    if (obj) {
      const inZone = Math.hypot(this.pos.x - obj.x, this.pos.z - obj.z) < obj.r && Math.abs(this.pos.y - obj.y) < 2.5;
      if (inZone) { if (this.goalKind !== 'objective') { this.goalKind = 'objective'; this.path = null; this.goal = null; } return; }
      if (this.goalKind !== 'objective' || !this.path) this.pickRoam();
      return;
    }
    // 3) lost target recently: flank or hunt
    if (this.lastSeen && this.time - this.lastSeenTime < 6) {
      if (this.goalKind !== 'hunt' && this.goalKind !== 'flank') {
        if (P.flank && this.flankCD <= 0 && Math.random() < 0.55) {
          const f = this.flankPoint();
          if (f) { this.setGoal(f, 'flank'); this.flankCD = rand(6, 10); return; }
        }
        const n = nav.find(this.lastSeen.x, this.lastSeen.y + 0.2, this.lastSeen.z, 3);
        if (n) this.setGoal(n, 'hunt');
        // grenade at last known position
        if (this.grenades > 0 && Math.random() < P.grenades && this.distToP(this.lastSeen) > 7 && this.distToP(this.lastSeen) < 26) this.throwGrenade(this.lastSeen);
      }
      return;
    }
    // 4) investigate sounds / damage
    if (this.investigate && this.time - this.investigateTime < 5) {
      if (this.goalKind !== 'investigate' || this.distToP(this.investigate) > 4 && this.repathT <= 0) {
        const n = nav.find(this.investigate.x, this.investigate.y + 0.2, this.investigate.z, 3);
        if (n) { this.setGoal(n, 'investigate'); this.repathT = 1.5; }
      }
      this.repathT -= 0.3;
      return;
    }
    // 5) objective / roam
    if (!this.path || this.goalKind === 'hunt' || this.goalKind === 'investigate' || this.goalKind === 'cover' || this.goalKind === 'push' || this.goalKind === 'flank') this.pickRoam();
  }

  pickRoam() {
    const g = this.game, nav = g.world.nav;
    const obj = g.mode.objectiveFor ? g.mode.objectiveFor(this) : null;
    if (obj) {
      const ang = Math.random() * Math.PI * 2, r = Math.random() * obj.r * 0.7;
      const n = nav.find(obj.x + Math.cos(ang) * r, obj.y + 0.3, obj.z + Math.sin(ang) * r, 3);
      if (n) { this.setGoal(n, 'objective'); return; }
    }
    // move towards a (fuzzy) enemy location so fights happen
    const enemies = g.combatants.filter((o) => this.isEnemy(o));
    if (enemies.length && Math.random() < 0.35 + this.P.aggression * 0.5) {
      const e = enemies[(Math.random() * enemies.length) | 0];
      const fuzz = 14 - this.P.aggression * 8;
      const n = nav.find(e.pos.x + rand(-fuzz, fuzz), e.pos.y + 0.3, e.pos.z + rand(-fuzz, fuzz), 4);
      if (n && nav.component[n.id] === nav.mainComp) { this.setGoal(n, 'roam'); return; }
    }
    const n = nav.randomNode((q) => Math.hypot(q.x - this.pos.x, q.z - this.pos.z) > 10);
    if (n) this.setGoal(n, 'roam');
  }

  setGoal(node, kind) {
    const nav = this.game.world.nav;
    const start = nav.find(this.pos.x, this.pos.y + 0.3, this.pos.z, 3);
    const path = nav.path(start, node);
    this.goal = node; this.goalKind = kind;
    this.path = path; this.pathI = 0;
    this.stuckT = 0;
  }

  findCover() {
    const t = this.target; if (!t) return null;
    const nav = this.game.world.nav, col = this.game.world.col;
    const tEye = { x: t.pos.x, y: t.pos.y + 1.6, z: t.pos.z };
    let best = null, bestD = Infinity;
    for (let i = 0; i < 40; i++) {
      const ang = Math.random() * Math.PI * 2, r = rand(3, 13);
      const n = nav.find(this.pos.x + Math.cos(ang) * r, this.pos.y + 0.5, this.pos.z + Math.sin(ang) * r, 1);
      if (!n || n.cover < 2 || nav.component[n.id] !== nav.mainComp) continue;
      if (col.lineOfSight(tEye, { x: n.x, y: n.y + 1.2, z: n.z })) continue;
      const d = Math.hypot(n.x - this.pos.x, n.z - this.pos.z) + Math.max(0, 8 - Math.hypot(n.x - t.pos.x, n.z - t.pos.z)) * 2;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  flankPoint() {
    const ls = this.lastSeen; if (!ls) return null;
    const nav = this.game.world.nav;
    const dx = ls.x - this.pos.x, dz = ls.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    const side = Math.random() < 0.5 ? -1 : 1;
    const px = -dz / d * side, pz = dx / d * side;
    const off = rand(8, 13);
    const n = nav.find(ls.x + px * off - dx / d * 3, ls.y + 0.5, ls.z + pz * off - dz / d * 3, 4);
    if (!n || nav.component[n.id] !== nav.mainComp) return null;
    return n;
  }

  throwGrenade(at) {
    this.grenades--;
    const eye = this.eye(new THREE.Vector3());
    const dx = at.x - eye.x, dz = at.z - eye.z, dy = at.y + 0.2 - eye.y;
    const d = Math.hypot(dx, dz);
    const T = Math.max(0.6, Math.min(1.5, d / 13));
    const vel = new THREE.Vector3(dx / T, (dy + 0.5 * 18 * T * T) / T, dz / T);
    this.game.throwGrenade(this, 'frag', eye, vel);
  }

  distTo(o) { return Math.hypot(o.pos.x - this.pos.x, o.pos.y - this.pos.y, o.pos.z - this.pos.z); }
  distToP(p) { return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }

  // ---------------------------------------------------------------- aiming
  aim(dt) {
    const P = this.P;
    let tyaw = this.yaw, tpitch = 0;
    if (this.target && this.targetVisible) {
      this.trackT += dt;
      this.errT -= dt;
      if (this.errT <= 0) this.newErr();
      const t = this.target;
      const ap = this.aimPointOf(t, this.aimHead, _v1);
      // lead moving targets (imperfectly)
      const dist = this.distTo(t);
      const lead = Math.min(0.12, dist / 300) * (0.5 + Math.random() * 0.2);
      ap.x += t.vel.x * lead + this.err.x; ap.y += t.vel.y * lead * 0.3 + this.err.y; ap.z += t.vel.z * lead + this.err.z;
      const eye = this.eye(_v2);
      const dx = ap.x - eye.x, dy = ap.y - eye.y, dz = ap.z - eye.z;
      tyaw = Math.atan2(-dx, -dz);
      tpitch = Math.atan2(dy, Math.hypot(dx, dz));
    } else if (this.alertYaw !== undefined && this.alertYaw !== null) {
      tyaw = this.alertYaw; if (Math.abs(angDiff(this.yaw, tyaw)) < 0.1) this.alertYaw = null;
    } else {
      // look where we're going (or at last known position)
      const look = this.lastSeen && this.time - this.lastSeenTime < 4 ? this.lastSeen : null;
      if (look) tyaw = Math.atan2(-(look.x - this.pos.x), -(look.z - this.pos.z));
      else if (this.hspeed() > 1) tyaw = Math.atan2(-this.vel.x, -this.vel.z);
      tpitch = 0;
    }
    const turn = P.turnSpeed * DEG * dt;
    const dyaw = angDiff(this.yaw, tyaw), dp = tpitch - this.pitch;
    // smooth approach: proportional + capped by turn speed
    const sy = Math.sign(dyaw) * Math.min(Math.abs(dyaw), Math.max(turn * 0.25, Math.abs(dyaw) * Math.min(1, dt * 9)), turn);
    this.yaw += sy;
    this.pitch += Math.sign(dp) * Math.min(Math.abs(dp), turn * 0.7, Math.max(turn * 0.2, Math.abs(dp) * Math.min(1, dt * 9)));
    this.aimErrAngle = Math.abs(dyaw) + Math.abs(dp);
  }

  // ---------------------------------------------------------------- shooting
  combat(dt) {
    const P = this.P, g = this.gun, d = g.def;
    if (this.reactT > 0) this.reactT -= dt;
    if (!this.target || !this.targetVisible) {
      this.burstLeft = 0;
      // tactical reload when nothing is happening
      if (g.mag < d.mag * 0.5 && !g.reloading && this.time - this.lastSeenTime > 1.5) g.startReload();
      g.trigger(false, false, this.time);
      return;
    }
    if (this.reactT > 0 || this.blindT > 0) { g.trigger(false, false, this.time); return; }
    const dist = this.distTo(this.target);
    if (dist > (d.cls === 'Sniper' ? 120 : d.cls === 'Shotgun' ? 26 : d.range[1] * 1.8)) { g.trigger(false, false, this.time); return; }
    // in burst pause?
    if (this.burstPauseT > 0) { this.burstPauseT -= dt; g.trigger(false, false, this.time); return; }
    // on-target check
    const tol = Math.atan2(0.55, dist) + 0.02 + P.aimError * DEG * 0.5;
    if (this.aimErrAngle > tol * 1.6) { g.trigger(false, false, this.time); return; }
    if (this.burstLeft <= 0) {
      this.burstLeft = d.mode === 'auto' ? Math.round(rand(P.burst[0], P.burst[1])) : (d.mode === 'burst' ? 3 : Math.round(rand(1, 3)));
      this.aimHead = Math.random() < P.headChance;
    }
    const semi = d.mode !== 'auto';
    // semi-auto weapons: bots "click" at a human-ish cadence
    const press = semi ? (this.semiT = (this.semiT || 0) - dt) <= 0 : true;
    const shots = g.trigger(semi ? press : false, !semi, this.time);
    if (semi && press) this.semiT = 60 / d.rpm + rand(0.04, 0.18) * (P.reaction / 0.3);
    if (shots > 0) {
      this.burstShots = (this.burstShots || 0) + 1;
      this.fire();
      this.burstLeft--;
      if (this.burstLeft <= 0) this.burstShots = 0;
      if (this.burstLeft <= 0) this.burstPauseT = rand(P.burstPause[0], P.burstPause[1]) * (d.mode === 'auto' ? 1 : 0.4);
    }
  }

  fire() {
    const d = this.gun.def;
    const eye = this.eye(new THREE.Vector3());
    const fwd = this.forward(new THREE.Vector3());
    const moving = Math.min(1, this.hspeed() / 6);
    const dist = this.target ? this.distTo(this.target) : 10;
    const adsLike = dist > 7 || d.cls === 'Sniper' ? (d.cls === 'Sniper' ? 1 - moving * 0.5 : 0.75) : 0.25;
    // bots do not control recoil like a player: extra spread, more when they keep the trigger down
    let spread = (d.hipSpread * (1 - adsLike) + d.adsSpread * adsLike + d.moveSpread * moving * 0.6) * 1.35 + Math.min(0.03, (this.burstShots || 0) * 0.004);
    if (!this.grounded) spread += d.moveSpread;
    const pellets = d.pellets || 1;
    for (let i = 0; i < pellets; i++) {
      const dir = fwd.clone();
      const a = Math.random() * Math.PI * 2, r = spread * (d.pellets ? 0.5 + Math.random() * 0.5 : Math.sqrt(Math.random()));
      applySpread(dir, this.yaw, this.pitch, Math.cos(a) * r, Math.sin(a) * r);
      this.game.fireBullet(this, eye, dir, d, i === 0);
    }
    // small recoil disturbance
    this.pitch += d.recoil.up * 0.4;
    this.yaw += (Math.random() - 0.5) * d.recoil.side;
    const mz = this.model.muzzleWorld(_v3);
    this.game.effects.muzzle(mz, d.cls === 'Shotgun' || d.cls === 'Sniper' ? 1.4 : 1, true);
    audio.shot(d.sound, this.pos, false);
    this.game.onShotFired(this);
  }

  // ---------------------------------------------------------------- movement
  locomotion(dt) {
    const P = this.P, g = this.game, nav = g.world.nav, col = g.world.col;
    let mx = 0, mz = 0, speed = 6.0, sprint = false;
    const engaging = this.target && this.targetVisible && this.reactT < 0.2;
    // follow path
    let pathDir = null;
    if (this.path && this.pathI < this.path.length) {
      const n = this.path[this.pathI];
      const dx = n.x - this.pos.x, dz = n.z - this.pos.z;
      const dd = Math.hypot(dx, dz);
      if (dd < 0.65 && Math.abs(n.y - this.pos.y) < 1.4) { this.pathI++; }
      else if (dd > 0.01) {
        pathDir = { x: dx / dd, z: dz / dd };
        // need a jump? (path climbs more than a step and we are blocked)
        if (n.y - this.pos.y > 0.55 && dd < 1.4 && this.grounded) this.jump();
      }
      if (this.pathI >= this.path.length) { this.path = null; if (this.goalKind !== 'cover') this.goal = null; }
    }
    if (engaging) {
      const t = this.target;
      const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z;
      const dd = Math.hypot(dx, dz) || 1;
      const fx = dx / dd, fz = dz / dd;
      const R = this.gun.def.botRange;
      let fwdW = 0;
      if (this.inCover) fwdW = 0;
      else if (dd > R * 1.25) fwdW = 1;
      else if (dd < R * 0.55) fwdW = -0.8;
      // strafe
      this.strafeT -= dt;
      if (this.strafeT <= 0) {
        this.strafeDir *= Math.random() < 0.75 ? -1 : 1;
        this.strafeT = P.dodge ? rand(0.25, 0.75) : rand(0.5, 1.4);
        if (Math.random() > P.strafe) this.strafeDir = 0;
        else if (this.strafeDir === 0) this.strafeDir = Math.random() < 0.5 ? -1 : 1;
      }
      const sx = -fz * this.strafeDir, sz = fx * this.strafeDir;
      if (pathDir && fwdW > 0) { mx = pathDir.x; mz = pathDir.z; }
      else { mx = fx * fwdW; mz = fz * fwdW; }
      mx += sx * P.strafe; mz += sz * P.strafe;
      speed = 5.4;
      // ledge / wall safety for strafing
      if (!this.safeDir(mx, mz)) {
        this.strafeDir = -this.strafeDir; mx = fx * fwdW - (-fz * this.strafeDir) * 0; mz = fz * fwdW;
        if (!this.safeDir(mx, mz)) { mx = 0; mz = 0; }
      }
      // crouch spam / dodge (expert), jumps (hard+)
      this.jumpCD -= dt;
      if (P.dodge && this.target.isPlayer && this.beingAimedAt() && this.jumpCD <= 0 && Math.random() < dt * 3) {
        if (Math.random() < 0.5) this.jump(); else this.crouchT = rand(0.25, 0.5);
        this.strafeDir = -this.strafeDir || 1; this.jumpCD = rand(0.6, 1.4);
      }
      if (P.jump > 0 && this.jumpCD <= 0 && Math.random() < P.jump * dt) { this.jump(); this.jumpCD = rand(0.8, 2); }
      // slide in when pushing (hard+)
      if (P.slide && fwdW > 0 && dd > 7 && dd < 22 && this.grounded && this.slideCD <= 0 && Math.random() < dt * 1.2) this.startSlide(fx, fz);
      if (this.gun.def.cls === 'Sniper' && dd > 12 && !this.inCover) { mx *= 0.35; mz *= 0.35; }
    } else if (pathDir) {
      mx = pathDir.x; mz = pathDir.z;
      sprint = P.sprint && (this.goalKind !== 'investigate' || Math.random() < 0.5) && this.goalKind !== 'objective-hold';
      speed = sprint ? 8.4 : 6.0;
      // slide while sprinting long straight paths
      if (P.slide && sprint && this.grounded && this.slideCD <= 0 && Math.random() < dt * 0.35) this.startSlide(mx, mz);
    } else if (this.goalKind === 'objective') {
      // wander inside the hill
      this.strafeT -= dt;
      if (this.strafeT <= 0) { this.strafeT = rand(0.8, 2); this.wander = Math.random() * Math.PI * 2; }
      mx = Math.cos(this.wander || 0) * 0.5; mz = Math.sin(this.wander || 0) * 0.5;
      if (!this.safeDir(mx, mz)) { mx = mz = 0; this.wander = (this.wander || 0) + Math.PI; }
      speed = 4;
      if (!this.path && Math.random() < dt * 0.3) this.pickRoam();
    }
    const ml = Math.hypot(mx, mz);
    if (ml > 1) { mx /= ml; mz /= ml; }
    // crouch
    if (this.crouchT > 0) this.crouchT -= dt;
    const wantCrouch = this.crouchT > 0 || (engaging && this.gun.def.cls === 'Sniper' && Math.random() < 0.002);
    this.crouch += ((wantCrouch || this.sliding > 0 ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);
    const targetH = this.crouch > 0.5 ? 1.15 : 1.8;
    if (targetH > this.height) { if (!col.overlaps(this.pos.x, this.pos.y + 0.01, this.pos.z, this.radius, 1.79)) this.height = targetH; }
    else this.height = targetH;
    if (this.crouch > 0.5 && this.sliding <= 0) speed *= 0.55;
    if (this.health < this.maxHealth * 0.45) speed *= 0.72 + 0.28 * this.health / (this.maxHealth * 0.45); // limping

    // velocity integration
    if (this.slideCD > 0) this.slideCD -= dt;
    if (this.sliding > 0) {
      this.sliding -= dt;
      const sp = this.hspeed();
      const ns = Math.max(0, sp - 6 * dt);
      if (sp > 0.01) { this.vel.x *= ns / sp; this.vel.z *= ns / sp; }
      if (ns < 5) this.sliding = 0;
    } else if (this.grounded) {
      const ax = mx * speed - this.vel.x, az = mz * speed - this.vel.z;
      const al = Math.hypot(ax, az);
      const acc = 42 * dt;
      if (al > acc) { this.vel.x += ax / al * acc; this.vel.z += az / al * acc; } else { this.vel.x += ax; this.vel.z += az; }
    } else {
      this.vel.x += mx * 6 * dt; this.vel.z += mz * 6 * dt;
    }
    if (!this.grounded || this.vel.y > 0) this.vel.y -= GRAVITY * dt;
    // don't run off ledges while not following a drop
    if (this.grounded && !(this.path && this.path[this.pathI] && this.path[this.pathI].y < this.pos.y - 0.6)) {
      const sp = this.hspeed();
      if (sp > 0.5) {
        const lx = this.pos.x + this.vel.x / sp * 0.7, lz = this.pos.z + this.vel.z / sp * 0.7;
        if (!nav.walkable(lx, this.pos.y, lz, 1.3) && !nav.walkable(lx, this.pos.y + 0.4, lz, 1.3)) { this.vel.x *= 0.2; this.vel.z *= 0.2; }
      }
    }
    const wasG = this.grounded;
    const info = col.moveBody(this, dt, 0.5);
    if (!wasG && this.grounded && info.impactVel > 6) audio.land(this.pos, 0.6);
    // footsteps
    if (this.grounded && this.hspeed() > 2 && this.sliding <= 0) {
      this.footT -= dt * this.hspeed();
      if (this.footT <= 0) { this.footT = 2.8; audio.footstep(this.pos, this.hspeed() > 7 ? 1 : 0.6); }
    }
    // stuck detection
    this.stuckCheck -= dt;
    if (this.stuckCheck <= 0) {
      const moved = Math.hypot(this.pos.x - this.lastPos.x, this.pos.z - this.lastPos.z);
      if (ml > 0.3 && moved < 0.5) {
        this.stuckT++;
        if (this.stuckT === 1) this.jump();
        else if (this.stuckT >= 2) { this.path = null; this.goal = null; this.pickRoam(); this.stuckT = 0; this.strafeDir = -this.strafeDir; }
      } else this.stuckT = 0;
      this.lastPos.x = this.pos.x; this.lastPos.z = this.pos.z;
      this.stuckCheck = 0.8;
    }
  }

  safeDir(mx, mz) {
    const l = Math.hypot(mx, mz); if (l < 0.01) return true;
    const nav = this.game.world.nav;
    const x = this.pos.x + mx / l * 0.9, z = this.pos.z + mz / l * 0.9;
    if (!nav.walkable(x, this.pos.y, z, 1.0)) return false;
    return !this.game.world.col.overlaps(x, this.pos.y + 0.55, z, this.radius, 1.1);
  }

  beingAimedAt() {
    const t = this.target; if (!t || !t.isPlayer) return false;
    const f = t.forward(_v1);
    const dx = this.pos.x - t.pos.x, dy = this.pos.y + 1.2 - (t.pos.y + 1.6), dz = this.pos.z - t.pos.z;
    const d = Math.hypot(dx, dy, dz) || 1;
    return (f.x * dx + f.y * dy + f.z * dz) / d > 0.985 && t.time - t.lastFireTime < 0.4;
  }

  jump() {
    if (!this.grounded || this.sliding > 0) { if (this.sliding > 0 && this.grounded) { this.sliding = 0; } else return; }
    this.vel.y = JUMP_V; this.grounded = false;
  }

  startSlide(dx, dz) {
    const l = Math.hypot(dx, dz) || 1;
    const sp = Math.max(this.hspeed(), 8) + 3;
    this.vel.x = dx / l * sp; this.vel.z = dz / l * sp;
    this.sliding = 0.8; this.slideCD = rand(2.5, 5);
    audio.slide(this.pos, false);
  }

  remove() { this.game.scene.remove(this.model.root); }
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
export { WEAPONS };
