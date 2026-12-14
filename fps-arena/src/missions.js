// Missions: objective-driven matches instead of plain deathmatch rules. Your squad (team A) fights the
// defending team (B) while working through a chain of objectives:
//   rescue  – free a hostage deep in enemy ground and escort them to the extraction point
//   defuse  – reach the planted bomb and defuse it before the timer runs out
//   intel   – download data from two terminals, then extract
//   hvt     – find and eliminate the enemy commander, then extract
// You have a limited number of lives; enemies keep sending reinforcements.
import * as THREE from 'three';
import { MODES, TEAM_COLORS } from './config.js';
import { CharacterModel } from './models.js';
import { audio } from './audio.js';

const GRAVITY = 22;
const AMBER = 0xffb84c;

// ------------------------------------------------------------------ hostage
class Hostage {
  constructor(game, at) {
    this.game = game;
    this.pos = { x: at.x, y: at.y + 0.02, z: at.z };
    this.vel = { x: 0, y: 0, z: 0 };
    this.radius = 0.32; this.height = 1.75; this.grounded = false; this.alive = true;
    this.yaw = Math.random() * Math.PI * 2;
    this.state = 'captive'; // captive -> following -> waiting (when you fall) -> rescued
    this.path = null; this.pathI = 0; this.repathT = 0;
    this.model = new CharacterModel(0xd8cfc0, 'pistol');
    if (this.model.gunMount) this.model.gunMount.visible = false;
    // orange prisoner overalls over the scanned soldier body
    if (this.model.skinRig) for (const m of this.model.skinRig.mats) if (!/visor/i.test(m.name)) m.color.setRGB(1.0, 0.5, 0.22);
    game.scene.add(this.model.root);
  }

  update(dt) {
    const g = this.game, p = g.player, nav = g.world.nav;
    let mx = 0, mz = 0, speed = 0;
    if (this.state === 'following' && p.alive) {
      const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      // lost far behind (fell off, stuck): catch up out of sight
      if (d > 32) {
        const n = nav.find(p.pos.x - Math.sin(p.yaw) * -2, p.pos.y + 0.3, p.pos.z - Math.cos(p.yaw) * -2, 4) || nav.find(p.pos.x, p.pos.y + 0.3, p.pos.z, 4);
        if (n) { this.pos.x = n.x; this.pos.y = n.y + 0.02; this.pos.z = n.z; this.path = null; }
      } else if (d > 2.6) {
        this.repathT -= dt;
        if (!this.path || this.repathT <= 0) {
          this.repathT = 0.6;
          const s = nav.find(this.pos.x, this.pos.y + 0.3, this.pos.z, 3), e = nav.find(p.pos.x, p.pos.y + 0.3, p.pos.z, 3);
          this.path = s && e ? nav.path(s, e) : null; this.pathI = 0;
        }
        let tx = p.pos.x, tz = p.pos.z;
        if (this.path && this.pathI < this.path.length) {
          const n = this.path[this.pathI];
          if (Math.hypot(n.x - this.pos.x, n.z - this.pos.z) < 0.6) this.pathI++;
          else { tx = n.x; tz = n.z; if (n.y - this.pos.y > 0.55 && this.grounded) this.vel.y = 7.2; }
        }
        const ex = tx - this.pos.x, ez = tz - this.pos.z, el = Math.hypot(ex, ez) || 1;
        mx = ex / el; mz = ez / el;
        speed = d > 7 ? 8.2 : 5.5;
      }
    }
    // accelerate toward the wanted velocity
    const k = Math.min(1, dt * 10);
    this.vel.x += (mx * speed - this.vel.x) * k;
    this.vel.z += (mz * speed - this.vel.z) * k;
    this.vel.y -= GRAVITY * dt;
    g.world.col.moveBody(this, dt, 0.5);
    const hs = Math.hypot(this.vel.x, this.vel.z);
    if (hs > 0.4) this.yaw = Math.atan2(-this.vel.x, -this.vel.z);
    this.model.update(dt, {
      x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw, pitch: 0, speed: hs,
      crouch: this.state === 'captive' ? 1 : 0, slide: false, air: !this.grounded, vx: this.vel.x, vz: this.vel.z,
    });
  }

  dispose() { this.game.scene.remove(this.model.root); }
}

// ------------------------------------------------------------------ objective beacon (3D)
function makeBeacon() {
  const grp = new THREE.Group();
  const beamMat = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 60, 12, 1, true), beamMat);
  beam.position.y = 30; beam.userData.noAO = true;
  const ringMat = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.85, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 6, 64), ringMat);
  ring.rotation.x = Math.PI / 2; ring.position.y = 0.07; ring.userData.noAO = true;
  const discMat = new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.12, depthWrite: false });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), discMat);
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.05; disc.userData.noAO = true;
  grp.add(beam, ring, disc);
  grp.userData = { beam, ring, disc };
  return grp;
}

// ------------------------------------------------------------------ mission
export class Mission {
  constructor(game, opts) {
    this.game = game;
    this.cfg = MODES[opts.mode];
    this.id = opts.mode;
    this.teams = true;
    this.isMission = true;
    this.limit = opts.limit;
    this.lives = opts.limit;
    this.timeLeft = this.cfg.time;
    this.ended = false; this.result = null;
    this.kills = { A: 0, B: 0 };
    this.stageI = 0; this.progress = 0;
    this.focus = new Map();
    this.plan();
  }

  // pick objective sites: the farthest hardpoints from our spawn are enemy ground
  plan() {
    const w = this.game.world, def = w.def, nav = w.nav;
    const sa = def.spawns.A, ax = sa.reduce((s, p) => s + p.x, 0) / sa.length, az = sa.reduce((s, p) => s + p.z, 0) / sa.length;
    const snap = (p, r = 4) => { const n = nav.find(p.x, p.y + 0.3, p.z, r); return n ? { x: n.x, y: n.y, z: n.z } : { x: p.x, y: p.y, z: p.z }; };
    const sites = [...def.hardpoints].sort((a, b) => Math.hypot(b.x - ax, b.z - az) - Math.hypot(a.x - ax, a.z - az));
    const far = snap(sites[0]), far2 = snap(sites[1] || sites[0]);
    const ex = snap({ x: ax, y: sa[0].y, z: az }, 8);
    this.extract = { ...ex, r: 4.5, name: 'EXTRAKTION' };
    this.sites = { far: { ...far, name: sites[0].name }, far2: { ...far2, name: (sites[1] || sites[0]).name } };
    const S = this.sites;
    switch (this.id) {
      case 'rescue':
        this.stages = [
          { kind: 'hold', pos: S.far, r: 2.4, hold: 3, text: 'Finde und befreie die Geisel', act: 'BEFREIE GEISEL', where: S.far.name },
          { kind: 'escort', pos: this.extract, r: 4.5, text: 'Bring die Geisel zur Extraktion', where: 'Extraktion' },
        ];
        break;
      case 'defuse':
        this.stages = [{ kind: 'hold', pos: S.far, r: 2.2, hold: 7, contested: true, text: 'Entschärfe die Bombe', act: 'ENTSCHÄRFE', where: S.far.name }];
        break;
      case 'intel':
        this.stages = [
          { kind: 'hold', pos: S.far2, r: 2.2, hold: 5, contested: true, text: 'Lade die Daten vom ersten Terminal', act: 'DOWNLOAD', where: S.far2.name },
          { kind: 'hold', pos: S.far, r: 2.2, hold: 5, contested: true, text: 'Lade die Daten vom zweiten Terminal', act: 'DOWNLOAD', where: S.far.name },
          { kind: 'goto', pos: this.extract, r: 4.5, text: 'Bring die Daten zur Extraktion', where: 'Extraktion' },
        ];
        break;
      case 'hvt':
        this.stages = [
          { kind: 'kill', pos: S.far, r: 6, text: 'Schalte den Kommandanten aus', where: S.far.name },
          { kind: 'goto', pos: this.extract, r: 4.5, text: 'Zurück zur Extraktion', where: 'Extraktion' },
        ];
        break;
    }
  }

  get stage() { return this.stages[this.stageI]; }

  // squad: about a third allies, the rest defend
  setupTeams(player, bots) {
    player.team = 'A';
    const allies = Math.max(1, Math.round(bots.length * 0.35));
    bots.forEach((b, i) => { b.team = i < allies ? 'A' : 'B'; });
    if (this.id === 'hvt') {
      this.hvt = bots.find((b) => b.team === 'B');
      if (this.hvt) { this.hvt.name = 'KOMMANDANT'; this.hvt.maxHealth = 260; }
    }
  }

  // after spawning: props, hostage, beacon
  start() {
    const g = this.game;
    this.beacon = makeBeacon();
    g.scene.add(this.beacon);
    if (this.id === 'rescue') this.hostage = new Hostage(g, this.sites.far);
    if (this.id === 'defuse') this.prop = this.makeProp('bomb', this.sites.far);
    if (this.id === 'intel') { this.prop = this.makeProp('terminal', this.sites.far2); this.prop2 = this.makeProp('terminal', this.sites.far); }
    if (this.hvt) this.game.spawn(this.hvt);
    this.placeBeacon();
    g.hud.banner(this.cfg.name.toUpperCase(), this.stage.text, 'win');
  }

  makeProp(kind, at) {
    const grp = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.55, metalness: 0.6 });
    const glow = new THREE.MeshBasicMaterial({ color: kind === 'bomb' ? 0xff3a2a : 0x46e0ff });
    if (kind === 'bomb') {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.32, 0.45), dark); body.position.y = 0.16;
      const pipes = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.62, 10), new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.7 }));
      pipes.rotation.z = Math.PI / 2; pipes.position.set(0, 0.36, 0);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.02), glow); led.position.set(0, 0.22, 0.23);
      grp.add(body, pipes, led); grp.userData.led = led;
    } else {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.05, 0.45), dark); stand.position.y = 0.52;
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.3), glow); screen.position.set(0, 0.86, 0.231);
      grp.add(stand, screen); grp.userData.led = screen;
    }
    grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    grp.position.set(at.x, at.y, at.z);
    this.game.scene.add(grp);
    return grp;
  }

  // where the objective marker points right now
  target() {
    const s = this.stage;
    if (!s) return null;
    if (s.kind === 'escort' && this.hostage && this.hostage.state !== 'following') return { ...this.hostage.pos, r: 2.4 };
    if (s.kind === 'kill' && this.hvt && this.hvt.alive) return { x: this.hvt.pos.x, y: this.hvt.pos.y, z: this.hvt.pos.z, r: 3 };
    return { ...s.pos, r: s.r };
  }

  placeBeacon() {
    const t = this.target();
    if (!t || !this.beacon) return;
    this.beacon.position.set(t.x, t.y, t.z);
    const { ring, disc } = this.beacon.userData;
    ring.scale.setScalar(t.r); disc.scale.setScalar(t.r);
  }

  // hooks used by Game / Bot
  spawnTeamFor(c) { return c.team; }
  spawnPoint(c) {
    // the commander stays at his post
    if (c === this.hvt) return { ...this.sites.far, yaw: 0 };
    return null;
  }
  respawnDelay(c) {
    if (c === this.hvt) return null;
    if (c.isPlayer) return this.lives > 0 ? 3.5 : null;
    return c.team === 'B' ? 6 : 5;
  }
  objectiveFor(bot) {
    if (bot === this.hvt) return { ...this.sites.far, r: 4 };
    let f = this.focus.get(bot);
    if (f === undefined || this.game.time > (bot._focusUntil || 0)) {
      f = Math.random() < (bot.team === 'B' ? 0.6 : 0.55);
      bot._focusUntil = this.game.time + 10 + Math.random() * 10;
      this.focus.set(bot, f);
    }
    if (!f) return null;
    const t = this.target();
    return t ? { x: t.x, y: t.y, z: t.z, r: Math.max(t.r, bot.team === 'B' ? 7 : 5) } : null;
  }
  onKill(killer, victim) {
    if (killer && killer !== victim && killer.team !== victim.team) this.kills[killer.team]++;
    if (victim.isPlayer) {
      this.lives--;
      if (this.hostage && this.hostage.state === 'following') { this.hostage.state = 'waiting'; this.game.hud.message('DIE GEISEL WARTET AUF DICH', 'warn'); }
      if (this.lives <= 0) { this.fail('Keine Leben mehr'); return; }
      this.game.hud.message(`${this.lives} ${this.lives === 1 ? 'LEBEN' : 'LEBEN'} ÜBRIG`, 'warn');
    }
    if (victim === this.hvt && this.stage && this.stage.kind === 'kill') this.advance('KOMMANDANT AUSGESCHALTET');
  }

  inside(c, t) { return c.alive && Math.hypot(c.pos.x - t.x, c.pos.z - t.z) < t.r && Math.abs(c.pos.y - t.y) < 2.6; }

  update(dt) {
    if (this.ended || this.game.state !== 'playing') { if (this.hostage) this.hostage.update(dt); return; }
    const g = this.game, p = g.player, s = this.stage;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.fail(this.id === 'defuse' ? 'Die Bombe ist explodiert' : 'Die Zeit ist abgelaufen'); return; }
    if (this.hostage) {
      if (this.hostage.state === 'waiting' && p.alive && Math.hypot(p.pos.x - this.hostage.pos.x, p.pos.z - this.hostage.pos.z) < 3) { this.hostage.state = 'following'; g.hud.message('GEISEL FOLGT DIR', 'level'); }
      this.hostage.update(dt);
    }
    this.contested = false;
    if (s.kind === 'hold') {
      const here = this.inside(p, { ...s.pos, r: s.r });
      const enemiesNear = s.contested && g.bots.some((b) => b.alive && b.team === 'B' && Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z) < 6);
      this.contested = here && enemiesNear;
      if (here && !enemiesNear) this.progress = Math.min(1, this.progress + dt / s.hold);
      else if (!here) this.progress = Math.max(0, this.progress - dt / (s.hold * 3));
      if (this.progress >= 1) {
        if (this.id === 'rescue') { this.hostage.state = 'following'; audio.announce('capture'); this.advance('GEISEL BEFREIT'); }
        else if (this.id === 'defuse') this.win('Bombe entschärft');
        else this.advance('DATEN GESICHERT');
      }
    } else if (s.kind === 'escort') {
      if (this.hostage && this.hostage.state === 'following' && this.inside(this.hostage, { ...s.pos, r: s.r }) && this.inside(p, { ...s.pos, r: s.r + 2 })) this.win('Geisel gerettet');
    } else if (s.kind === 'goto') {
      if (this.inside(p, { ...s.pos, r: s.r })) this.win(this.id === 'intel' ? 'Daten in Sicherheit' : 'Auftrag ausgeführt');
    }
    // beacon follows moving targets and pulses
    if (this.beacon) {
      this.placeBeacon();
      const { beam, ring, disc } = this.beacon.userData;
      const k = 0.5 + 0.5 * Math.sin(g.time * 3);
      // the light pillar guides you from afar and fades out once you are close
      const bp = this.beacon.position, dn = Math.hypot(bp.x - p.pos.x, bp.z - p.pos.z);
      const near = Math.min(1, Math.max(0, (dn - 6) / 14));
      beam.material.opacity = (0.1 + k * 0.08) * near;
      beam.visible = near > 0.01;
      ring.material.opacity = 0.45 + k * 0.3;
      const c = this.contested ? 0xff4a3a : AMBER;
      beam.material.color.setHex(c); ring.material.color.setHex(c); disc.material.color.setHex(c);
    }
    for (const pr of [this.prop, this.prop2]) if (pr) pr.userData.led.material.color.setHex(Math.sin(g.time * (this.id === 'defuse' ? 9 : 3)) > 0 ? (this.id === 'defuse' ? 0xff3a2a : 0x46e0ff) : 0x202020);
  }

  advance(msg) {
    this.stageI++; this.progress = 0;
    audio.announce('capture');
    if (!this.stage) { this.win('Auftrag ausgeführt'); return; }
    this.game.hud.banner(msg, this.stage.text, 'win');
    if (this.id === 'intel' && this.stageI === 1 && this.prop) this.prop.userData.led.material = new THREE.MeshBasicMaterial({ color: 0x40ff80 });
    for (const b of this.game.bots) if (b.goalKind === 'objective') b.pickRoam();
  }

  win(reason) { this.finish('A', reason); }
  fail(reason) { this.finish('B', reason); }
  finish(winner, reason) {
    if (this.ended) return;
    this.ended = true;
    this.result = { winner, playerWon: winner === 'A', reason };
    this.game.endMatch(this.result);
  }
  leader() { return null; }

  hud() {
    const s = this.stage, t = this.target();
    return {
      type: 'mission', label: this.cfg.name.toUpperCase(), a: this.kills.A, b: this.kills.B, time: this.timeLeft,
      lives: this.lives, step: Math.min(this.stageI + 1, this.stages.length), steps: this.stages.length,
      text: s ? s.text : '', where: s ? s.where : '', act: s && s.kind === 'hold' ? s.act : '',
      progress: s && s.kind === 'hold' ? this.progress : null, contested: this.contested,
      zone: t ? { pos: t, state: 'obj', name: s.where } : null, target: t,
    };
  }

  dispose() {
    const sc = this.game.scene;
    if (this.beacon) sc.remove(this.beacon);
    if (this.hostage) this.hostage.dispose();
    for (const pr of [this.prop, this.prop2]) if (pr) sc.remove(pr);
  }
}

export const MISSION_TEAM_COLORS = TEAM_COLORS;
