// Match runtime: world, combatants, hit detection, damage, kills, grenades, respawns, mode flow.
import * as THREE from 'three';
import { World } from './world.js';
import { Physics } from './physics.js';
import { Effects, setBlood } from './effects.js';
import { Player } from './player.js';
import { Bot } from './bot.js';
import { soldierLook } from './models.js';
import { createMode } from './modes.js';
import { raySphere, rayBox } from './collision.js';
import { surfaceKind } from './textures.js';
import { audio } from './audio.js';
import { settings } from './settings.js';
import { BOT_NAMES, PRIMARIES, WEAPONS, GUNGAME_ORDER } from './config.js';

const BOT_WEAPONS = {
  easy: ['m4', 'ak', 'mp5', 'mp5', 'pump', 'burst', 'vector'],
  normal: ['m4', 'ak', 'mp5', 'vector', 'pump', 'tac', 'burst', 'semi'],
  hard: ['m4', 'ak', 'vector', 'mp5', 'pump', 'tac', 'burst', 'bolt', 'semi'],
  expert: ['m4', 'ak', 'vector', 'pump', 'tac', 'burst', 'bolt', 'semi', 'mp5'],
};

export class Game {
  constructor(renderer, viewmodel, hud, opts) {
    this.renderer = renderer;
    this.viewmodel = viewmodel;
    this.hud = hud;
    this.opts = opts;
    this.time = 0;
    this.state = 'countdown';
    this.countdown = 3.5;
    this.scene = new THREE.Scene();
    this.world = new World(opts.map, settings.quality);
    this.scene.add(this.world.group);
    this.world.initEnvironment(renderer);
    this.scene.fog = this.world.fog;
    this.scene.background = this.world.background;
    this.scene.environment = this.world.envMap || null;
    this.scene.environmentIntensity = this.world.envIntensity || 1;
    this.camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.05, 900);
    this.effects = new Effects(this.scene);
    this.effects.col = this.world.col;
    setBlood(settings.blood !== false);
    viewmodel.setLighting(this.world.def.theme, this.world.envMap);
    this.physics = new Physics(this, settings.quality);
    this.grenades = [];
    this.respawns = [];
    this.killStreakTimes = [];

    this.player = new Player(this);
    this.bots = [];
    const nBots = opts.mode === 'duel' ? 1 : opts.bots;
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    const pool = BOT_WEAPONS[opts.difficulty] || PRIMARIES;
    for (let i = 0; i < nBots; i++) {
      let w = pool[(Math.random() * pool.length) | 0];
      if (opts.map === 'town' && (w === 'bolt')) w = 'm4';
      if (opts.mode === 'gungame') w = GUNGAME_ORDER[0];
      if (opts.mode === 'duel') w = ['m4', 'ak', 'vector', 'pump', 'burst'][(Math.random() * 5) | 0];
      this.bots.push(new Bot(this, names[i % names.length], 'B', opts.difficulty, w));
    }
    this.mode = createMode(this, opts);
    this.mode.setupTeams(this.player, this.bots);
    // re-tint bots for their final team
    this.bots.forEach((b, i) => { this.scene.remove(b.model.root); b.model = new (b.model.constructor)(this.teamColor(b.team), b.weaponId, 'default', soldierLook(b.team, i + (b.team === 'A' ? 0 : 3))); this.scene.add(b.model.root); b.model.root.visible = false; });
    this.combatants = [this.player, ...this.bots];

    const lo = settings.loadout;
    if (opts.mode === 'gungame') { this.player.ggLevel = 0; this.player.equip = 'none'; this.player.loadout = lo; this.player.setSingleWeapon(GUNGAME_ORDER[0]); }
    else this.player.setLoadout(lo.primary, lo.secondary, lo.equipment);

    for (const c of this.combatants) this.spawn(c);
    this.hud.startMatch(this);
    this.mode.start?.();
    audio.startAmbient(this.world.def.theme.ambient);
    this._v = new THREE.Vector3();
  }

  teamColor(team) { return team === 'A' ? 0x3aa0ff : team === 'B' ? 0xff4a4a : 0xffa23a; }

  enemiesOf(c) { return this.combatants.filter((o) => o !== c && o.alive && (this.mode.teams ? o.team !== c.team : true)); }

  spawn(c) {
    const sp = this.mode.spawnPoint?.(c) || this.world.pickSpawn(this.mode.teams ? c.team : 'any', this.enemiesOf(c));
    c.spawn(sp);
    if (this.mode.id === 'gungame') {
      const w = this.mode.weaponFor(c);
      if (c.isPlayer) { if (c.gun.id !== w) c.setSingleWeapon(w); } else if (c.weaponId !== w) c.setWeapon(w);
    }
  }

  resetRound() {
    // duel: put everyone back at their team spawns
    for (const c of this.combatants) {
      const list = this.world.def.spawns[c.team === 'A' ? 'A' : 'B'];
      const sp = list[(Math.random() * list.length) | 0];
      c.spawn(sp);
    }
    this.effects.clearDecals();
    for (const g of this.grenades) { this.scene.remove(g.mesh); this.physics.removeBody(g.body); }
    this.grenades = [];
    this.physics.resetProps();
    this.state = 'countdown'; this.countdown = 3.0;
    this.hud.clearDeath();
  }

  // ---------------------------------------------------------------- bullets
  fireBullet(shooter, origin, dir, def, primary) {
    const col = this.world.col;
    const maxD = 250;
    const wh = col.raycast(origin.x, origin.y, origin.z, dir.x, dir.y, dir.z, maxD);
    let bestT = wh ? wh.t : maxD, victim = null, part = null;
    for (const c of this.combatants) {
      if (c === shooter || !c.alive) continue;
      if (this.mode.teams && c.team === shooter.team) continue;
      const h = this.hitTest(c, origin, dir, bestT);
      if (h && h.t < bestT) { bestT = h.t; victim = c; part = h.part; }
    }
    // dynamic props and ragdolls (physics): push them; solid ones stop the bullet
    let propHit = null;
    const ph = this.physics.raycast(origin, dir, bestT);
    if (ph) {
      const stopped = this.physics.bulletHit(ph, dir, def.damage[0], shooter);
      const prop = ph.body.userData?.prop;
      if (prop) this.effects.impact({ x: ph.point.x, y: ph.point.y, z: ph.point.z, normal: [ph.normal.x, ph.normal.y, ph.normal.z] }, prop.P.kind === 'metal' ? 'metal' : prop.P.kind === 'wood' ? 'wood' : 'concrete', dir, true);
      else this.effects.bodyHit(ph.point.x, ph.point.y, ph.point.z, dir, false);
      if (stopped) { bestT = ph.t; victim = null; propHit = ph; }
      if (primary && Math.random() < 0.6) audio.propHit(ph.point, prop ? prop.P.kind : 'body', 0.4);
    }
    const end = this._v.set(origin.x + dir.x * bestT, origin.y + dir.y * bestT, origin.z + dir.z * bestT).clone();
    // tracer from the muzzle
    if (primary || Math.random() < 0.3) {
      let from;
      if (shooter.isPlayer) {
        const right = new THREE.Vector3(Math.cos(shooter.yaw), 0, -Math.sin(shooter.yaw));
        from = origin.clone().addScaledVector(dir, 0.9).addScaledVector(right, 0.12 * (1 - shooter.ads)).add(new THREE.Vector3(0, -0.1 * (1 - shooter.ads), 0));
      } else from = shooter.model.muzzleWorld(new THREE.Vector3());
      const tc = def.cls === 'Sniper' ? 0xbfe8ff : 0xffd890;
      if (!shooter.isPlayer || shooter.ads < 0.9 || def.cls === 'Sniper') this.effects.tracer(from, end, tc, def.cls === 'Sniper' ? 0.04 : 0.025);
    }
    if (victim) {
      const dist = bestT;
      const k = Math.max(0, Math.min(1, (dist - def.range[0]) / (def.range[1] - def.range[0])));
      let dmg = def.damage[0] + (def.damage[1] - def.damage[0]) * k;
      if (part === 'head') dmg *= def.headMult; else if (part === 'legs') dmg *= 0.85;
      if (!shooter.isPlayer) dmg *= shooter.P.damageScale;
      this.effects.bodyHit(end.x, end.y, end.z, dir, part === 'head');
      if (settings.blood !== false && victim.model && victim.model.addWound) victim.model.addWound(origin, dir, bestT + 0.6, part === 'head');
      this.damage(victim, shooter, dmg, { head: part === 'head', part, weapon: def.id, dir, point: end, impulse: def.damage[0] * (def.pellets ? 0.35 : 1) * (def.cls === 'Sniper' ? 1.3 : 1) + 25 });
    } else if (wh && !propHit) {
      const kind = surfaceKind(wh.box.mat);
      this.effects.impact(wh, kind, dir);
      if (primary && Math.random() < 0.6) audio.impact(end, kind);
    }
    // near-miss whiz for the player
    if (!shooter.isPlayer && this.player.alive && victim !== this.player) {
      const p = this.player;
      const ex = p.pos.x - origin.x, ey = p.pos.y + 1.5 - origin.y, ez = p.pos.z - origin.z;
      const t = ex * dir.x + ey * dir.y + ez * dir.z;
      if (t > 2 && t < bestT) {
        const cx = origin.x + dir.x * t - p.pos.x, cy = origin.y + dir.y * t - (p.pos.y + 1.5), cz = origin.z + dir.z * t - p.pos.z;
        if (cx * cx + cy * cy + cz * cz < 2.2 && Math.random() < 0.5) audio.whiz({ x: p.pos.x + cx, y: p.pos.y + 1.5 + cy, z: p.pos.z + cz });
      }
    }
  }

  // hitboxes: head sphere, torso box, legs box
  hitTest(c, o, d, maxT) {
    const crouch = c.isPlayer ? (c.height < 1.7) : c.crouch > 0.5;
    const slide = c.isPlayer ? c.sliding : c.sliding > 0;
    const top = slide ? 1.1 : crouch ? 1.25 : 1.85;
    const headY = top - 0.22;
    let best = null;
    const th = raySphere(o.x, o.y, o.z, d.x, d.y, d.z, c.pos.x, c.pos.y + headY, c.pos.z, 0.21);
    if (th !== null && th < maxT) best = { t: th, part: 'head' };
    const r = 0.32;
    const tb = rayBox(o.x, o.y, o.z, d.x, d.y, d.z, [c.pos.x - r, c.pos.y, c.pos.z - r], [c.pos.x + r, c.pos.y + top - 0.42, c.pos.z + r], maxT);
    if (tb !== null && (!best || tb < best.t - 0.05)) {
      const hy = o.y + d.y * tb - c.pos.y;
      best = { t: tb, part: hy < (crouch || slide ? 0.45 : 0.8) ? 'legs' : 'body' };
    }
    return best;
  }

  damage(target, attacker, amount, info = {}) {
    if (!target.alive || this.state === 'ended') return;
    if (target.spawnProtect > 0 && !info.fall) return;
    if (attacker && attacker !== target && this.mode.teams && attacker.team === target.team) return;
    amount = Math.max(1, Math.round(amount));
    target.health -= amount;
    target.lastDamageTime = this.time;
    if (attacker && attacker !== target) {
      target.damagers.set(attacker, (target.damagers.get(attacker) || 0) + amount);
      attacker.stats.damage += amount;
    }
    if (target.isPlayer) {
      this.hud.damaged(attacker, amount, info);
      if (settings.blood !== false && !info.fall) this.hud.bloodScreen(amount);
      audio.hurt();
      target.punch += 0.012; target.punchYaw += (Math.random() - 0.5) * 0.02;
    } else {
      target.onDamaged(attacker);
      target.model.hitFlash();
      target.model.hitReact?.(info, target.yaw);
    }
    const killed = target.health <= 0;
    if (attacker && attacker.isPlayer && attacker !== target) {
      this.hud.hitmarker(info.head, killed);
      if (!killed) audio.hit(info.head);
      if (settings.damageNumbers && info.point) this.hud.damageNumber(info.point, amount, info.head);
    }
    if (killed) this.kill(target, attacker, info);
  }

  kill(victim, killer, info) {
    victim.health = 0;
    victim.alive = false;
    victim.stats.deaths++;
    victim.stats.streak = 0;
    if (killer === victim) killer = null;
    const self = !killer;
    if (killer) {
      killer.stats.kills++;
      killer.stats.score += 100 + (info.head ? 20 : 0);
      if (info.head) killer.stats.headshots++;
      killer.stats.streak++;
      killer.stats.best = Math.max(killer.stats.best, killer.stats.streak);
    }
    // assists
    for (const [a, dmg] of victim.damagers) {
      if (a !== killer && a.alive !== undefined && dmg >= 30 && a !== victim) { a.stats.assists++; a.stats.score += 25; if (a.isPlayer) this.hud.message('ASSIST +25', 'assist'); }
    }
    victim.damagers.clear();
    const wname = info.fall ? 'fell' : info.explosive ? 'Frag' : info.melee ? 'Melee' : (WEAPONS[info.weapon]?.name || '');
    this.hud.killfeed(killer, victim, wname, info.head);
    if (victim.isPlayer) {
      victim.killer = killer; victim.deathTime = this.time;
      this.hud.died(killer, wname, this.mode.respawnDelay(victim));
      victim.vel.x *= 0.3; victim.vel.z *= 0.3;
    } else {
      victim.model.die();
      const vel = { x: victim.vel.x, y: Math.max(0, victim.vel.y), z: victim.vel.z };
      victim.model.ragdoll = this.physics.ragdoll(victim.model, { ...info, vel, impulse: info.melee ? 90 : info.impulse });
      if (settings.blood !== false) {
        const rag = victim.model.ragdoll;
        this.effects.bloodPool(() => (victim.model.ragdoll === rag && rag ? rag.bodies[1]?.position || rag.bodies[0].position : null), info.head ? 1.0 : 1.25);
      }
      victim.vel.x = victim.vel.z = 0;
    }
    if (killer && killer.isPlayer) {
      audio.kill(info.head);
      this.hud.killConfirm(victim, info.head);
      // streak medals
      this.killStreakTimes = this.killStreakTimes.filter((t) => this.time - t < 4);
      this.killStreakTimes.push(this.time);
      const multi = this.killStreakTimes.length;
      if (multi >= 2) { this.hud.medal(['', '', 'DOUBLE KILL', 'TRIPLE KILL', 'QUAD KILL', 'MEGA KILL'][Math.min(multi, 5)]); audio.announce('streak'); }
      const s = killer.stats.streak;
      if (s === 5 || s === 10 || s === 15) { this.hud.medal(s === 5 ? 'KILLSTREAK 5 — RAMPAGE' : s === 10 ? 'KILLSTREAK 10 — UNSTOPPABLE' : 'KILLSTREAK 15 — GODLIKE'); }
      // ammo on kill
      for (const g of killer.slots) if (g && !g.infinite) g.reserve = Math.min(g.def.reserve * 1.5, g.reserve + Math.ceil(g.def.mag * 0.5));
    }
    this.mode.onKill(killer, victim, info);
    if (self && this.mode.id === 'ffa') victim.stats.kills = Math.max(0, victim.stats.kills - 1);
    const delay = this.mode.respawnDelay(victim);
    if (delay !== null && !this.mode.ended) this.respawns.push({ c: victim, t: delay });
  }

  meleeHit(attacker, eye, fwd) {
    let best = null, bestD = 2.4;
    for (const c of this.enemiesOf(attacker)) {
      const dx = c.pos.x - eye.x, dy = c.pos.y + 1.1 - eye.y, dz = c.pos.z - eye.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > bestD) continue;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / d;
      if (dot < 0.72) continue;
      if (!this.world.col.lineOfSight(eye, { x: c.pos.x, y: c.pos.y + 1.1, z: c.pos.z })) continue;
      best = c; bestD = d;
    }
    if (!best) return false;
    // backstab?
    const bf = { x: -Math.sin(best.yaw), z: -Math.cos(best.yaw) };
    const back = bf.x * fwd.x + bf.z * fwd.z > 0.5;
    this.damage(best, attacker, back ? 150 : 55, { melee: true, point: new THREE.Vector3(best.pos.x, best.pos.y + 1.3, best.pos.z), dir: fwd.clone() });
    return true;
  }

  // ---------------------------------------------------------------- grenades
  throwGrenade(owner, type, pos, vel) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), new THREE.MeshStandardMaterial({ color: type === 'flash' ? 0xb8bcc4 : 0x3d4a30, roughness: 0.5, metalness: 0.4 }));
    mesh.castShadow = true;
    mesh.position.copy(pos);
    this.scene.add(mesh);
    const body = this.physics.grenadeBody(pos, vel);
    const g = { owner, type, pos: pos.clone(), vel: vel.clone(), fuse: type === 'flash' ? 1.5 : 2.2, mesh, body, bounces: 0 };
    body.addEventListener('collide', (e) => { if (Math.abs(e.contact.getImpactVelocityAlongNormal()) > 1.8 && g.bounces++ < 8) audio.bounce(g.pos); });
    this.grenades.push(g);
    // warn bots nearby later via hear()
  }

  updateGrenades(dt) {
    const col = this.world.col;
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      g.pos.copy(g.body.position); g.vel.copy(g.body.velocity);
      g.mesh.position.copy(g.pos); g.mesh.quaternion.copy(g.body.quaternion);
      if (g.pos.y < col.killY - 5) g.fuse = Math.min(g.fuse, 0);
      if (g.fuse <= 0) { this.explode(g); this.physics.removeBody(g.body); this.scene.remove(g.mesh); this.grenades.splice(i, 1); }
    }
  }

  explode(g) {
    const col = this.world.col;
    const c0 = { x: g.pos.x, y: g.pos.y + 0.3, z: g.pos.z };
    if (g.type === 'flash') {
      this.effects.flashbang(g.pos);
      audio.explosion(g.pos);
      for (const c of this.combatants) {
        if (!c.alive) continue;
        const eye = c.eye(new THREE.Vector3());
        const d = eye.distanceTo(g.pos);
        if (d > 20 || !col.lineOfSight(c0, eye)) continue;
        const f = c.forward(new THREE.Vector3());
        const to = new THREE.Vector3(g.pos.x - eye.x, g.pos.y - eye.y, g.pos.z - eye.z).normalize();
        const facing = f.dot(to) > 0.3 ? 1 : 0.35;
        const strength = (1 - d / 20) * facing;
        if (c.isPlayer) { c.flashT = 3.5 * strength + 0.3; c.flashMax = c.flashT; audio.flashRing(strength); }
        else if (this.mode.teams ? c.team !== g.owner.team || c === g.owner : true) { c.blindT = 3.2 * strength + 0.3; c.target = null; }
      }
      return;
    }
    const gh = col.raycast(g.pos.x, g.pos.y + 0.3, g.pos.z, 0, -1, 0, 3);
    this.effects.explosion(g.pos, { big: !!g.big, fuel: !!g.fuel, ground: gh ? gh.y : (g.pos.y < 1.2 ? 0 : undefined), dust: this.world.def?.theme?.dust });
    if (g.barrel) this.physics.debris(g.pos, g.debris || 'barrel', g.big ? 16 : 10);
    else this.physics.debris(g.pos, 'grenade', 6);
    audio.explosion(g.pos);
    for (const c of this.combatants) {
      if (!c.alive) continue;
      const tp = { x: c.pos.x, y: c.pos.y + 1.0, z: c.pos.z };
      const d = Math.hypot(tp.x - c0.x, tp.y - c0.y, tp.z - c0.z);
      const R = g.big ? 9 : 7.5;
      if (d > R) continue;
      if (!col.lineOfSight(c0, tp) && !col.lineOfSight(c0, { x: tp.x, y: tp.y + 0.7, z: tp.z })) continue;
      let dmg = 160 * Math.pow(1 - d / R, 1.15) + 10;
      if (c === g.owner) dmg *= 0.55;
      // knockback
      const k = (1 - d / R) * (g.big ? 7 : 5);
      c.vel.x += (tp.x - c0.x) / (d || 1) * k; c.vel.z += (tp.z - c0.z) / (d || 1) * k; c.vel.y += k * 0.5;
      this.damage(c, g.owner, dmg, { explosive: true, point: new THREE.Vector3(tp.x, tp.y + 0.3, tp.z) });
    }
    this.physics.explosion(g.pos, 9, 14, g.owner);
    if (this.player.alive) {
      const d = Math.hypot(this.player.pos.x - g.pos.x, this.player.pos.z - g.pos.z);
      if (d < 18) this.hud.shake((1 - d / 18) * 0.6);
    }
    if (g.owner) for (const b of this.bots) b.hear(g.pos, g.owner);
  }

  // ---------------------------------------------------------------- events
  onShotFired(shooter) {
    const def = shooter.gun?.def;
    if (def && def.cls !== 'Shotgun' && def.mode !== 'bolt') {
      // brass ejected to the right of the weapon, inheriting the shooter's motion
      const right = new THREE.Vector3(Math.cos(shooter.yaw), 0, -Math.sin(shooter.yaw));
      let pos;
      if (shooter.isPlayer) { pos = shooter.eye(new THREE.Vector3()).addScaledVector(shooter.forward(new THREE.Vector3()), 0.05).addScaledVector(right, 0.24); pos.y -= 0.16; }
      else pos = shooter.model.gun?.eject ? shooter.model.gun.eject.getWorldPosition(new THREE.Vector3()) : shooter.eye(new THREE.Vector3());
      this.physics.ejectCasing(pos, right, shooter.vel);
    }
    if (!shooter.isPlayer) shooter.model.fireKick?.();
    for (const b of this.bots) if (b !== shooter) b.hear(shooter.pos, shooter);
    shooter.lastShotTime = this.time;
  }
  onPlayerShot(p) { this.onShotFired(p); }

  endMatch(result) {
    if (this.state === 'ended') return;
    this.state = 'ended';
    this.endTime = this.time;
    this.result = result;
    audio.announce(result.playerWon ? 'win' : 'lose');
    this.hud.matchEnd(this, result);
    // free the cursor so the end-screen buttons can be used
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // ---------------------------------------------------------------- frame
  update(dt) {
    this.time += dt;
    const p = this.player;
    if (this.state === 'countdown') {
      const prev = Math.ceil(this.countdown);
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== prev && now > 0) { audio.announce('countdown'); this.hud.countdown(now); }
      if (this.countdown <= 0) { this.state = 'playing'; audio.announce('go'); this.hud.countdown(0); }
      // allow looking around while frozen
      p.look(dt);
      p.vel.x = p.vel.z = 0;
      for (const b of this.bots) b.updateModel(dt);
    } else if (this.state === 'playing') {
      p.update(dt);
      for (const b of this.bots) b.update(dt);
      this.updateGrenades(dt);
      for (let i = this.respawns.length - 1; i >= 0; i--) {
        const r = this.respawns[i];
        r.t -= dt;
        if (r.t <= 0) { this.respawns.splice(i, 1); this.spawn(r.c); if (r.c.isPlayer) this.hud.clearDeath(); }
      }
    } else if (this.state === 'ended') {
      for (const b of this.bots) b.updateModel(dt);
    }
    if (this.state !== 'ended') this.mode.update(dt);
    this.physics.update(dt, this.state === 'playing' ? this.combatants : null);
    this.effects.update(dt);
    p.applyCamera(this.camera, dt);
    this.world.update(dt, this.camera.position);
    this.viewmodel.update(dt, p, this.camera.aspect);
    audio.setListener(this.camera.position, p.forward(this._v));
    this.hud.update(dt, this);
  }

  render() {
    const r = this.renderer;
    this.effects.setScale(r.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360)));
    const vmVisible = this.player.alive && this.state !== 'ended' && !this.viewmodel.hidden;
    if (this.gfx) {
      const hp = this.player.alive ? this.player.health / this.player.maxHealth : 1;
      this.gfx.setGrade({ hurt: Math.max(0, Math.min(1, (0.55 - hp) / 0.55)) * 0.7 });
      if (!this._sunSet) {
        this._sunSet = true;
        const th = this.world.def.theme;
        this.gfx.setSun(this.world.sunDir, th.sunColor, th.indoor || th.night ? 0 : th.sunset ? 0.45 : 0.3);
        this.gfx.setLook(th.look || 'neutral');
      }
      this.gfx.render(vmVisible);
      return;
    }
    r.autoClear = true;
    r.render(this.scene, this.camera);
    if (vmVisible) {
      r.autoClear = false;
      r.clearDepth();
      r.render(this.viewmodel.scene, this.viewmodel.camera);
      r.autoClear = true;
    }
  }

  resize(w, h) { this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  dispose() {
    for (const b of this.bots) b.remove();
    for (const g of this.grenades) this.scene.remove(g.mesh);
    this.mode.dispose?.();
    this.physics.dispose();
    this.effects.dispose();
    this.world.dispose();
    audio.stopAmbient();
  }
}
