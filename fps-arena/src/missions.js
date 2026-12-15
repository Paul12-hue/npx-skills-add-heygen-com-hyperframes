// Missions: objective-driven matches instead of plain deathmatch rules. Your squad (team A) fights the
// defending team (B) while working through a chain of objectives:
//   rescue  – free a hostage deep in enemy ground and escort them to the extraction point
//   defuse  – reach the planted bomb and defuse it before the timer runs out
//   intel   – download data from two terminals, then extract
//   hvt     – find and eliminate the enemy commander, then extract
//   heist   – drill the bank vault (the drill jams, guards try to stop it), haul two money bags to the getaway van
//   sabotage– plant charges on two fuel tanks, they blow up on a timer, then extract
//   holdout – defend a position against waves until the rescue helicopter lands, then board it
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

  // pick objective sites: the farthest hardpoints from our spawn are enemy ground. Every mission is a chain of
  // 4-6 steps (recon, clearing guards, the main job, ambushes, holding the pickup) with radio calls between them.
  plan() {
    const w = this.game.world, def = w.def, nav = w.nav, col = w.col;
    const sa = def.spawns.A, ax = sa.reduce((s, p) => s + p.x, 0) / sa.length, az = sa.reduce((s, p) => s + p.z, 0) / sa.length;
    const snap = (p, r = 4) => { const n = nav.find(p.x, p.y + 0.3, p.z, r); return n ? { x: n.x, y: n.y, z: n.z } : { x: p.x, y: p.y, z: p.z }; };
    const sites = [...def.hardpoints].sort((a, b) => Math.hypot(b.x - ax, b.z - az) - Math.hypot(a.x - ax, a.z - az));
    const S = sites.map((q) => ({ ...snap(q), name: q.name }));
    while (S.length < 4) S.push(S[S.length - 1]);
    const ex = snap({ x: ax, y: sa[0].y, z: az }, 8);
    this.extract = { ...ex, r: 4.5, name: 'EXTRAKTION' };
    this.sites = { far: S[0], far2: S[1], far3: S[2], near: S[3] };
    const E = this.extract, X = 'Extraktion';
    // the helicopter needs open sky (rotor clearance)
    const open = (q) => [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].every(([dx, dz]) => !col.raycast(q.x + dx, q.y + 1.5, q.z + dz, 0, 1, 0, 60));
    this.lzOk = open(E);
    const ambushHome = (m) => m.ambush({ x: (S[0].x + E.x) / 2, y: E.y, z: (S[0].z + E.z) / 2 }, 'FUNK: Feindlicher Hinterhalt auf dem Rückweg!');
    switch (this.id) {
      case 'rescue':
        this.stages = [
          { kind: 'hold', pos: S[2], r: 2.4, hold: 4, contested: true, text: 'Befrage den Informanten', act: 'BEFRAGEN', where: S[2].name, prop: 'laptop', msg: 'GEISEL GEORTET', radio: `FUNK: Die Geisel wird bei ${S[0].name} festgehalten.` },
          { kind: 'elim', pos: S[0], r: 16, need: 4, text: `Schalte die Wachen bei ${S[0].name} aus`, where: S[0].name, msg: 'WACHEN AUSGESCHALTET' },
          { kind: 'hold', pos: S[0], r: 2.4, hold: 4, text: 'Befreie die Geisel', act: 'FESSELN LÖSEN', where: S[0].name, msg: 'GEISEL BEFREIT', done: (m) => { m.hostage.state = 'following'; } },
          { kind: 'escort', pos: E, r: 4.5, text: 'Bring die Geisel zur Landezone', where: X, enter: ambushHome, msg: 'LANDEZONE ERREICHT' },
          { kind: 'defend', pos: E, r: 9, time: 40, heli: this.lzOk, text: this.lzOk ? 'Sichert die Landezone, bis der Hubschrauber landet' : 'Sichert die Landezone, bis die Eskorte eintrifft', act: this.lzOk ? 'HUBSCHRAUBER' : 'ESKORTE', where: X, enter: (m) => m.ambush(E, 'FUNK: Feind rückt auf die Landezone vor!'), msg: 'EVAKUIERUNG' },
          ...(this.lzOk ? [{ kind: 'board', pos: E, r: 3.5, text: 'Bring die Geisel in den Hubschrauber', where: X, hostage: true }] : []),
        ];
        this.winReason = 'Geisel gerettet';
        break;
      case 'defuse':
        this.stages = [
          { kind: 'hold', pos: S[2], r: 2.2, hold: 4, contested: true, text: 'Lade die Entschärfungscodes herunter', act: 'CODES LADEN', where: S[2].name, prop: 'laptop', msg: 'CODES GESICHERT', radio: `FUNK: Sprengsatz bei ${S[0].name} bestätigt.` },
          { kind: 'hold', pos: S[0], r: 2.2, hold: 7, contested: true, text: 'Entschärfe Bombe A', act: 'ENTSCHÄRFE', where: S[0].name, prop: 'bomb', msg: 'BOMBE A ENTSCHÄRFT' },
          { kind: 'hold', pos: S[1], r: 2.2, hold: 7, contested: true, limit: 110, text: 'Zweiter Sprengsatz! Entschärfe Bombe B', act: 'ENTSCHÄRFE', where: S[1].name, prop: 'bomb', msg: 'BOMBE B ENTSCHÄRFT', radio: 'FUNK: Zweite Bombe aktiviert – 110 Sekunden!', limitFail: 'Bombe B ist explodiert', enter: (m) => m.ambush(S[1], null) },
          { kind: 'goto', pos: E, r: 4.5, text: 'Zieh dich zur Extraktion zurück', where: X, enter: ambushHome },
        ];
        this.winReason = 'Beide Bomben entschärft';
        break;
      case 'intel':
        this.stages = [
          { kind: 'hold', pos: S[2], r: 2.2, hold: 5, contested: true, text: 'Lade die Daten vom ersten Terminal', act: 'DOWNLOAD', where: S[2].name, prop: 'terminal', msg: 'TERMINAL 1/3' },
          { kind: 'hold', pos: S[1], r: 2.2, hold: 5, contested: true, text: 'Lade die Daten vom zweiten Terminal', act: 'DOWNLOAD', where: S[1].name, prop: 'terminal', msg: 'TERMINAL 2/3' },
          { kind: 'hold', pos: S[0], r: 2.2, hold: 5, contested: true, text: 'Knacke den Hauptserver', act: 'ENTSCHLÜSSELN', where: S[0].name, prop: 'terminal', msg: 'SERVER GEKNACKT' },
          { kind: 'defend', pos: S[0], r: 8, time: 35, text: 'Upload läuft – verteidige den Server', act: 'UPLOAD', where: S[0].name, enter: (m) => m.ambush(S[0], 'FUNK: Sie haben den Hack bemerkt – Feind im Anmarsch!'), msg: 'UPLOAD FERTIG' },
          { kind: 'goto', pos: E, r: 4.5, text: 'Bring die Festplatte zur Extraktion', where: X, enter: ambushHome },
        ];
        this.winReason = 'Daten in Sicherheit';
        break;
      case 'hvt':
        this.stages = [
          { kind: 'hold', pos: S[2], r: 2.4, hold: 4, contested: true, text: 'Durchsuche das Lager nach seinem Versteck', act: 'DURCHSUCHEN', where: S[2].name, prop: 'laptop', msg: 'VERSTECK GEFUNDEN', radio: `FUNK: Der Kommandant ist bei ${S[0].name}.` },
          { kind: 'elim', pos: S[0], r: 16, need: 3, text: 'Schalte die Leibwache aus', where: S[0].name, msg: 'LEIBWACHE AUSGESCHALTET' },
          { kind: 'kill', pos: S[0], r: 6, text: 'Schalte den Kommandanten aus', where: S[0].name, msg: 'KOMMANDANT AUSGESCHALTET' },
          { kind: 'hold', pos: S[0], r: 2.2, hold: 2.5, text: 'Identifiziere die Leiche', act: 'FOTO', where: S[0].name, atBody: true, msg: 'ZIEL BESTÄTIGT' },
          { kind: 'goto', pos: E, r: 4.5, text: 'Zurück zur Extraktion', where: X, enter: ambushHome },
        ];
        this.winReason = 'Zielperson ausgeschaltet';
        break;
      case 'heist':
        this.stages = [
          { kind: 'hold', pos: S[1], r: 2.2, hold: 4, contested: true, text: 'Schalte die Alarmanlage ab', act: 'KABEL KAPPEN', where: S[1].name, prop: 'fusebox', msg: 'ALARM AUS', radio: 'FUNK: Kameras sind tot. Ab zum Tresor.' },
          { kind: 'hold', pos: S[0], r: 2.2, hold: 3, contested: true, text: 'Setz den Bohrer am Tresor an', act: 'BOHRER ANSETZEN', where: S[0].name, msg: 'BOHRER LÄUFT', done: (m) => { m.prop.userData.drill.visible = true; m.drillJam = 0; m.nextJam = 9 + Math.random() * 5; } },
          { kind: 'drill', pos: S[0], r: 2.4, time: 45, text: 'Schütze den Bohrer', act: 'BOHRER LÄUFT', where: S[0].name, enter: (m) => m.ambush(S[0], 'FUNK: Wachdienst rückt an!'), msg: 'TRESOR OFFEN' },
          { kind: 'loot', pos: S[0], r: 2.4, need: 3, text: 'Bring die Geldsäcke zum Fluchtwagen', where: S[0].name, msg: 'BEUTE VERLADEN' },
          { kind: 'defend', pos: E, r: 8, time: 30, text: 'Der Wagen wird beladen – halte die Polizei auf', act: 'MOTOR LÄUFT', where: 'Fluchtwagen', enter: (m) => m.ambush(E, 'FUNK: Polizei-Zugriff! Haltet sie auf!') },
        ];
        this.winReason = 'Beute gesichert';
        break;
      case 'sabotage':
        this.stages = [
          { kind: 'hold', pos: S[2], r: 2.4, hold: 4, contested: true, text: 'Bring die erste Sprengladung an', act: 'LADUNG ANBRINGEN', where: S[2].name, charge: 0, msg: 'LADUNG 1 SCHARF' },
          { kind: 'hold', pos: S[1], r: 2.4, hold: 4, contested: true, text: 'Bring die zweite Sprengladung an', act: 'LADUNG ANBRINGEN', where: S[1].name, charge: 1, msg: 'LADUNG 2 SCHARF' },
          { kind: 'elim', pos: S[0], r: 16, need: 3, text: `Räume das Tanklager bei ${S[0].name}`, where: S[0].name, msg: 'TANKLAGER FREI' },
          { kind: 'hold', pos: S[0], r: 2.4, hold: 5, contested: true, text: 'Verdrahte den Haupttank', act: 'VERDRAHTEN', where: S[0].name, charge: 2, msg: 'HAUPTLADUNG SCHARF' },
          { kind: 'goto', pos: E, r: 4.5, text: 'Raus da – zur Extraktion', where: X, waitCharges: true, enter: ambushHome },
        ];
        this.winReason = 'Tanklager zerstört';
        break;
      case 'holdout': {
        const mi = Math.floor(S.length / 2);
        const order = S.map((q, i) => ({ q, i })).sort((a, b) => Math.abs(a.i - mi) - Math.abs(b.i - mi));
        const pick = order.find(({ q }) => open(q));
        const base = pick ? pick.q : (this.lzOk ? { ...E, name: 'Landezone' } : S[mi]);
        this.heliOk = !!pick || this.lzOk;
        const M = this.sites.mid = { ...base, name: base.name || 'Landezone' };
        const wave = (n, time, last) => ({ kind: 'defend', pos: M, r: 9, time, heli: last && this.heliOk, text: last ? (this.heliOk ? 'Letzte Welle – haltet durch, bis der Hubschrauber landet' : 'Letzte Welle – haltet durch') : `Welle ${n} – halte die Stellung`, act: `WELLE ${n}`, where: M.name, enter: (m) => m.ambush(M, `FUNK: Welle ${n} im Anmarsch!`), msg: `WELLE ${n} ABGEWEHRT` });
        const resupply = { kind: 'goto', pos: { ...M }, r: 2.2, text: 'Hol Munition aus der Kiste', where: 'Munitionskiste', crate: true, done: (m) => m.resupply(), msg: 'MUNITION AUFGEFÜLLT' };
        this.stages = [
          { kind: 'goto', pos: M, r: 5, text: 'Erreiche die Stellung', where: M.name, msg: 'STELLUNG ERREICHT', radio: 'FUNK: Baut euch auf, sie kommen in Wellen.' },
          wave(1, 55), resupply, wave(2, 60), { ...resupply, pos: { ...M } }, wave(3, 60, true),
          this.heliOk ? { kind: 'board', pos: M, r: 3.5, text: 'Steig in den Hubschrauber', where: M.name }
            : { kind: 'goto', pos: E, r: 4.5, text: 'Verstärkung da – zieh dich zur Extraktion zurück', where: X },
        ];
        this.winReason = 'Evakuierung erfolgreich';
        break;
      }
    }
    // in the stage chain, a step that is the last one wins the mission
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
    this.props = [];
    for (const st of this.stages) if (st.prop) { st.obj = this.makeProp(st.prop, st.pos); this.props.push(st.obj); }
    if (this.id === 'rescue') this.hostage = new Hostage(g, this.sites.far);
    if (this.id === 'heist') { this.prop = this.makeProp('vault', this.sites.far); this.van = this.makeProp('van', this.extract); this.bags = 0; this.dropped = null; }
    if (this.id === 'sabotage') { this.tanks = []; this.charges = []; for (const st of this.stages) if (st.charge !== undefined) { this.tanks[st.charge] = this.makeProp('tank', st.pos); this.charges[st.charge] = null; } }
    if (this.id === 'holdout') {
      // ammo crates next to the position
      for (const st of this.stages) if (st.crate) {
        const n = g.world.nav.find(st.pos.x + 2.5, st.pos.y + 0.3, st.pos.z + 1.5, 3) || st.pos;
        st.pos.x = n.x; st.pos.y = n.y; st.pos.z = n.z;
      }
      const c = this.stages.find((st) => st.crate);
      if (c) { this.crate = this.makeProp('crate', c.pos); this.props.push(this.crate); }
    }
    if (this.hvt) this.game.spawn(this.hvt);
    this.enterStage();
    this.placeBeacon();
    g.hud.banner(this.cfg.name.toUpperCase(), this.stage.text, 'win');
  }

  // enemy reinforcements: dead defenders come back right away near `at` (out of sight), the living ones converge
  ambush(at, radio) {
    const g = this.game;
    this.ambushAt = { x: at.x, y: at.y, z: at.z, until: g.time + 10 };
    let k = 0;
    for (const r of g.respawns) if (!r.c.isPlayer && r.c.team === 'B' && r.c !== this.hvt) r.t = Math.min(r.t, 0.4 + (k++) * 0.5);
    for (const b of g.bots) if (b.team === 'B' && b !== this.hvt) { this.focus.set(b, true); b._focusUntil = g.time + 20; }
    if (radio) g.hud.message(radio, 'warn');
  }

  resupply() {
    const p = this.game.player;
    for (const gun of p.slots) if (gun) gun.refill();
    p.equipCount = Math.max(p.equipCount, 2);
    p.health = p.maxHealth;
  }

  enterStage() {
    const s = this.stage;
    if (!s) return;
    this.stageKills = 0;
    this.stageTime = s.limit || 0;
    if (s.atBody && this.hvtBody) Object.assign(s.pos, this.hvtBody);
    if (s.radio) this.game.hud.message(s.radio, 'level');
    s.enter?.(this);
  }

  makeProp(kind, at) {
    const grp = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: 0.55, metalness: 0.6 });
    const glow = new THREE.MeshBasicMaterial({ color: kind === 'terminal' ? 0x46e0ff : 0xff3a2a });
    const steel = () => new THREE.MeshStandardMaterial({ color: 0x8d9298, roughness: 0.28, metalness: 1 });
    if (kind === 'laptop' || kind === 'fusebox' || kind === 'crate') {
      const tbl = new THREE.MeshStandardMaterial({ color: kind === 'crate' ? 0x4b5236 : 0x3a3f46, roughness: 0.7, metalness: kind === 'crate' ? 0.1 : 0.5 });
      if (kind === 'laptop') {
        const table = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.06, 0.7), new THREE.MeshStandardMaterial({ color: 0x6b4a2f, roughness: 0.7 })); table.position.y = 0.76;
        for (const [x, z] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.76, 0.05), dark); l.position.set(x, 0.38, z); grp.add(l); }
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.02, 0.25), dark); base.position.set(0, 0.8, 0.05);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.015), dark); lid.position.set(0, 0.93, -0.08); lid.rotation.x = -0.25;
        const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), new THREE.MeshBasicMaterial({ color: 0x46e0ff })); scr.position.set(0, 0.93, -0.071); scr.rotation.x = -0.25; scr.rotation.y = Math.PI; scr.position.z += 0.0;
        const scr2 = scr.clone(); scr2.rotation.y = 0; scr2.position.z = -0.089 + 0.025;
        grp.add(table, base, lid, scr2); grp.userData.led = scr2;
      } else if (kind === 'fusebox') {
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.3), tbl); box.position.y = 1.0;
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.02), glow); led.position.set(0, 1.45, 0.16);
        for (let i = 0; i < 3; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), new THREE.MeshStandardMaterial({ color: [0xb02020, 0x1a1a1a, 0x2050b0][i], roughness: 0.6 })); c.position.set(-0.2 + i * 0.2, 0.0 + 0.5 - 0.5, 0.05); c.position.y = 0.4; grp.add(c); }
        grp.add(box, led); grp.userData.led = led;
      } else {
        for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 0.5), tbl); b.position.set(0, 0.18 + i * 0.36, 0); b.rotation.y = i * 0.2; grp.add(b); }
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.06, 0.52), new THREE.MeshStandardMaterial({ color: 0xd8b030, roughness: 0.6 })); stripe.position.y = 0.55; stripe.rotation.y = 0.2;
        grp.add(stripe); grp.userData.led = stripe;
      }
    } else if (kind === 'vault') {
      // free-standing vault door with spoked wheel, drill on a stand in front of it
      const door = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.28, 40), steel()); door.rotation.x = Math.PI / 2; door.position.set(0, 1.05, 0);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.3, 0.35), new THREE.MeshStandardMaterial({ color: 0x3a3d42, roughness: 0.5, metalness: 0.7 })); frame.position.set(0, 1.15, -0.12);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 20), steel()); hub.rotation.x = Math.PI / 2; hub.position.set(0, 1.05, 0.19);
      grp.add(frame, door, hub);
      for (let i = 0; i < 4; i++) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.9, 8), steel()); sp.position.set(0, 1.05, 0.24); sp.rotation.z = i * Math.PI / 4; grp.add(sp); }
      const drill = new THREE.Group(); drill.position.set(0.25, 0, 0.75); drill.visible = false;
      const legM = new THREE.MeshStandardMaterial({ color: 0x1f2226, roughness: 0.6, metalness: 0.5 });
      for (let i = 0; i < 3; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.1, 6), legM); const a = i * 2.1; l.position.set(Math.cos(a) * 0.2, 0.5, Math.sin(a) * 0.2 + 0.1); l.rotation.set(Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3); drill.add(l); }
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.48), new THREE.MeshStandardMaterial({ color: 0xd8a21c, roughness: 0.45, metalness: 0.2 })); motor.position.set(0, 1.05, 0);
      const bit = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 10), steel()); bit.rotation.x = Math.PI / 2; bit.position.set(0, 1.05, -0.45);
      drill.add(motor, bit); grp.add(drill);
      const bagM = new THREE.MeshStandardMaterial({ color: 0x5a5f48, roughness: 0.95 });
      const bags = new THREE.Group(); bags.visible = false;
      for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), bagM); b.scale.set(1, 0.7, 0.8); b.position.set(-0.6 + i * 0.4, 0.2, 0.8 + (i % 2) * 0.25); bags.add(b); }
      grp.add(bags);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.02), glow); led.position.set(0.25, 1.22, 0.75); grp.add(led);
      Object.assign(grp.userData, { led, drill, bit, bags });
    } else if (kind === 'van') {
      const paint = new THREE.MeshPhysicalMaterial({ color: 0x1d2a3a, roughness: 0.35, metalness: 0.6, clearcoat: 0.8, clearcoatRoughness: 0.15 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.9, 4.6), paint); body.position.set(0, 1.25, 0);
      const glass = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.6, 0.05), new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.05, metalness: 0.9 })); glass.position.set(0, 1.75, -2.31);
      grp.add(body, glass);
      for (const [x, z] of [[-0.95, -1.5], [0.95, -1.5], [-0.95, 1.5], [0.95, 1.5]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 18), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 })); w.rotation.z = Math.PI / 2; w.position.set(x, 0.38, z); grp.add(w); }
      grp.position.set(at.x + 3, at.y, at.z);
      grp.rotation.y = Math.random() * 6.28;
      grp.userData.led = glass;
      grp.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      this.game.scene.add(grp);
      return grp;
    } else if (kind === 'tank') {
      // fuel storage tank on a cradle
      const paint = new THREE.MeshStandardMaterial({ color: 0xb8b4a8, roughness: 0.45, metalness: 0.55 });
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.75, 2.2, 8, 24), paint); tank.rotation.z = Math.PI / 2; tank.position.y = 1.05;
      const band = new THREE.MeshStandardMaterial({ color: 0xb02a1e, roughness: 0.5, metalness: 0.4 });
      for (const x of [-0.7, 0.7]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.77, 0.12, 24), band); b.rotation.z = Math.PI / 2; b.position.set(x, 1.05, 0); grp.add(b); }
      for (const x of [-0.9, 0.9]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 1.2), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.7, metalness: 0.6 })); c.position.set(x, 0.25, 0); grp.add(c); }
      const charge = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.12), new THREE.MeshStandardMaterial({ color: 0x4a4636, roughness: 0.8 })); charge.position.set(0, 1.1, 0.78); charge.visible = false;
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.02), glow); led.position.set(0, 1.22, 0.85); led.visible = false;
      grp.add(tank, charge, led);
      Object.assign(grp.userData, { led, charge, tank: true });
    } else if (kind === 'bomb') {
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
    if (s.kind === 'board' && s.hostage && this.hostage && this.hostage.state !== 'following') return { ...this.hostage.pos, r: 2.4 };
    if (s.kind === 'kill' && this.hvt && this.hvt.alive) return { x: this.hvt.pos.x, y: this.hvt.pos.y, z: this.hvt.pos.z, r: 3 };
    if (s.kind === 'loot') {
      if (this.game.player.carry) return { ...this.extract, r: this.extract.r };
      if (this.dropped) return { ...this.dropped, r: 1.6 };
    }
    return { ...s.pos, r: s.kind === 'elim' ? 6 : s.r };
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
    const A = this.ambushAt, g = this.game;
    if (A && c.team === 'B' && g.time < A.until) {
      const p = g.player, nav = g.world.nav, col = g.world.col;
      for (let k = 0; k < 14; k++) {
        const a = Math.random() * Math.PI * 2, d = 14 + Math.random() * 10;
        const n = nav.find(A.x + Math.cos(a) * d, A.y + 0.5, A.z + Math.sin(a) * d, 3);
        if (!n || Math.abs(n.y - A.y) > 4) continue;
        if (Math.hypot(n.x - p.pos.x, n.z - p.pos.z) < 10) continue;
        if (p.alive && col.lineOfSight({ x: p.pos.x, y: p.pos.y + 1.6, z: p.pos.z }, { x: n.x, y: n.y + 1.5, z: n.z })) continue;
        return { x: n.x, y: n.y, z: n.z, yaw: Math.atan2(-(A.x - n.x), -(A.z - n.z)) };
      }
    }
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
      f = Math.random() < (bot.team === 'B' ? (this.stage && this.stage.kind === 'defend' ? 0.92 : 0.6) : 0.55);
      bot._focusUntil = this.game.time + 10 + Math.random() * 10;
      this.focus.set(bot, f);
    }
    if (!f) return null;
    const t = this.target();
    return t ? { x: t.x, y: t.y, z: t.z, r: Math.max(t.r, bot.team === 'B' ? 7 : 5) } : null;
  }
  onKill(killer, victim) {
    if (killer && killer !== victim && killer.team !== victim.team) this.kills[killer.team]++;
    if (victim.team === 'B' && killer && killer.team === 'A' && this.stage && this.stage.kind === 'elim' && Math.hypot(victim.pos.x - this.stage.pos.x, victim.pos.z - this.stage.pos.z) < this.stage.r + 6) this.stageKills++;
    if (victim === this.hvt) this.hvtBody = { x: victim.pos.x, y: victim.pos.y, z: victim.pos.z };
    if (victim.isPlayer) {
      this.lives--;
      if (victim.carry) { victim.carry = false; this.dropped = { x: victim.pos.x, y: victim.pos.y, z: victim.pos.z }; this.game.hud.message('GELDSACK VERLOREN', 'warn'); }
      if (this.hostage && this.hostage.state === 'following') { this.hostage.state = 'waiting'; this.game.hud.message('DIE GEISEL WARTET AUF DICH', 'warn'); }
      if (this.lives <= 0) { this.fail('Keine Leben mehr'); return; }
      this.game.hud.message(`${this.lives} ${this.lives === 1 ? 'LEBEN' : 'LEBEN'} ÜBRIG`, 'warn');
    }
    if (victim === this.hvt && this.stage && this.stage.kind === 'kill') this.advance(this.stage.msg);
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
    if (this.stageTime > 0) {
      this.stageTime -= dt;
      if (this.stageTime <= 0) { this.fail(s.limitFail || 'Die Zeit ist abgelaufen'); return; }
    }
    if (s.kind === 'hold') {
      const here = this.inside(p, { ...s.pos, r: s.r });
      const enemiesNear = s.contested && g.bots.some((b) => b.alive && b.team === 'B' && Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z) < 6);
      this.contested = here && enemiesNear;
      if (here && !enemiesNear) this.progress = Math.min(1, this.progress + dt / s.hold);
      else if (!here) this.progress = Math.max(0, this.progress - dt / (s.hold * 3));
      if (this.progress >= 1) {
        if (s.charge !== undefined) this.armCharge(s.charge);
        if (s.obj) s.obj.userData.led.material = new THREE.MeshBasicMaterial({ color: 0x40ff80 });
        s.done?.(this);
        this.advance(s.msg);
      }
    } else if (s.kind === 'elim') {
      this.progress = Math.min(1, this.stageKills / s.need);
      // no defenders left around the site counts as cleared too
      const left = g.bots.some((b) => b.alive && b.team === 'B' && b !== this.hvt && Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z) < s.r);
      if (this.stageKills >= s.need || (!left && this.inside(p, { ...s.pos, r: 8 }))) this.advance(s.msg);
    } else if (s.kind === 'kill') {
      if (this.hvt && !this.hvt.alive) this.advance(s.msg);
    } else if (s.kind === 'escort') {
      if (this.hostage && this.hostage.state === 'following' && this.inside(this.hostage, { ...s.pos, r: s.r }) && this.inside(p, { ...s.pos, r: s.r + 2 })) this.advance(s.msg);
    } else if (s.kind === 'goto') {
      if (this.inside(p, { ...s.pos, r: s.r })) {
        if (s.waitCharges && this.charges.some((c) => c && c.t > 0)) { if (!this.waitMsg) { this.waitMsg = true; g.hud.message('WARTE AUF DIE DETONATION', 'level'); } }
        else { s.done?.(this); this.advance(s.msg); }
      }
    } else if (s.kind === 'drill') this.updateDrill(dt, s);
    else if (s.kind === 'loot') this.updateLoot(dt, s);
    else if (s.kind === 'defend') {
      const here = this.inside(p, { ...s.pos, r: s.r });
      if (here) this.progress = Math.min(1, this.progress + dt / s.time);
      else if (!this.outMsg || g.time - this.outMsg > 6) { this.outMsg = g.time; g.hud.message('ZURÜCK ZUR STELLUNG', 'warn'); }
      // reinforcements keep coming during a defence
      if (this.ambushAt && g.time > this.ambushAt.until - 2) this.ambushAt.until = g.time + 10;
      if (s.heli && this.progress > 0.5 && !this.heli) this.heli = this.makeHeli(s.pos);
      if (this.progress >= 1) { this.ambushAt = null; this.advance(s.msg); }
    } else if (s.kind === 'board') {
      const hOk = !s.hostage || !this.hostage || (this.hostage.state === 'following' && this.inside(this.hostage, { ...s.pos, r: s.r + 3 }));
      if (this.inside(p, { ...s.pos, r: s.r }) && hOk) this.advance(null);
    }
    if (this.charges) this.updateCharges(dt);
    if (this.heli) this.updateHeli(dt);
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
    const cur = this.stage && this.stage.obj;
    if (cur && cur.userData.led.material.color) cur.userData.led.material.color.setHex(Math.sin(g.time * (this.stage.prop === 'bomb' ? 9 : 3)) > 0 ? (this.stage.prop === 'bomb' || this.stage.prop === 'fusebox' ? 0xff3a2a : 0x46e0ff) : 0x202020);
  }

  // ---- heist: the drill runs by itself, jams now and then, and guards next to it stop it
  updateDrill(dt, s) {
    const g = this.game, p = g.player, d = this.prop.userData;
    const guards = g.bots.some((b) => b.alive && b.team === 'B' && Math.hypot(b.pos.x - s.pos.x, b.pos.z - s.pos.z) < 4);
    if (this.drillJam) {
      this.contested = true;
      if (this.inside(p, { ...s.pos, r: s.r })) { this.fix = (this.fix || 0) + dt; if (this.fix > 1.5) { this.drillJam = 0; this.fix = 0; g.hud.message('BOHRER LÄUFT WIEDER', 'level'); } }
      else this.fix = 0;
      return;
    }
    this.contested = guards;
    if (!guards) {
      this.progress = Math.min(1, this.progress + dt / s.time);
      d.bit.rotation.y += dt * 40;
      if (Math.random() < dt * 12) g.effects.emit(s.pos.x + 0.25, s.pos.y + 1.05, s.pos.z + 0.3, 2, { speed: 3, life: 0.3, size: 0.035, colors: [0xffd080, 0xffffff], grav: 9, drag: 1 });
      this.nextJam -= dt;
      if (this.nextJam <= 0 && this.progress < 0.9) { this.nextJam = 9 + Math.random() * 7; if (Math.random() < 0.6) { this.drillJam = 1; g.hud.message('BOHRER KLEMMT – REPARIEREN', 'warn'); } }
    }
    if (this.progress >= 1) { d.drill.visible = false; d.bags.visible = true; this.advance(s.msg); }
  }

  updateLoot(dt, s) {
    const g = this.game, p = g.player;
    if (!p.alive) return;
    const vaultNear = this.inside(p, { ...s.pos, r: s.r });
    const dropNear = this.dropped && Math.hypot(p.pos.x - this.dropped.x, p.pos.z - this.dropped.z) < 1.6;
    if (!p.carry && (vaultNear || dropNear)) {
      p.carry = true; if (dropNear) this.dropped = null;
      g.hud.message('GELDSACK AUFGENOMMEN', 'level');
    }
    if (p.carry && this.inside(p, { ...this.extract, r: this.extract.r + 1.5 })) {
      p.carry = false; this.bags++;
      this.progress = this.bags / s.need;
      audio.announce('capture');
      if (this.bags >= s.need) { this.advance(s.msg); return; }
      g.hud.message(`GELDSACK ${this.bags}/${s.need} IM WAGEN`, 'level');
    }
  }

  // ---- sabotage: armed charges count down and set off a real (big) explosion
  armCharge(i) {
    const t = this.tanks[i]; t.userData.charge.visible = true; t.userData.led.visible = true;
    this.charges[i] = { t: 14, tank: t };
    this.game.hud.message('LADUNG SCHARF – 14 SEKUNDEN', 'warn');
  }

  updateCharges(dt) {
    const g = this.game;
    for (const c of this.charges) {
      if (!c || c.t <= 0 || !c.tank) continue;
      c.t -= dt;
      c.tank.userData.led.material.color.setHex(Math.sin(g.time * (c.t < 4 ? 22 : 8)) > 0 ? 0xff3a2a : 0x200505);
      if (c.t <= 0) {
        const pos = c.tank.position.clone(); pos.y += 1;
        g.explode({ pos, owner: g.player, type: 'frag', barrel: true, big: true, fuel: true, debris: 'tank' });
        g.physics.pending.push({ t: 0.18, fn: () => g.explode({ pos: pos.clone().add(new THREE.Vector3(0.8, 0.2, 0)), owner: g.player, type: 'frag', barrel: true, big: true, fuel: true, debris: 'barrel' }) });
        g.scene.remove(c.tank);
        g.hud.message('TANK ZERSTÖRT', 'level');
      }
    }
  }

  // ---- holdout: a rescue helicopter flies in and settles on the position
  makeHeli(at) {
    const grp = new THREE.Group();
    const paint = new THREE.MeshPhysicalMaterial({ color: 0x3b4436, roughness: 0.5, metalness: 0.4, clearcoat: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5, metalness: 0.6 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(1.1, 3.2, 8, 20), paint); body.rotation.x = Math.PI / 2; body.position.y = 1.5;
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.4, 4.5, 12), paint); tail.rotation.x = Math.PI / 2; tail.position.set(0, 1.9, 4.2);
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.2, 0.7), paint); fin.position.set(0, 2.5, 6.3);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(1.0, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x0c1218, roughness: 0.05, metalness: 0.9, clearcoat: 1 }));
    glass.rotation.x = -Math.PI / 2; glass.position.set(0, 1.7, -1.9);
    const rotor = new THREE.Group(); rotor.position.y = 3.0;
    for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.04, 7), dark); b.rotation.y = i * Math.PI / 4 * 2 + 0.3; rotor.add(b); }
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 10), dark); mast.position.y = 2.7;
    const trot = new THREE.Group(); trot.position.set(0.25, 2.5, 6.3);
    for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.4, 0.12), dark); b.rotation.x = i * Math.PI / 2; trot.add(b); }
    for (const x of [-0.9, 0.9]) { const sk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8), dark); sk.rotation.x = Math.PI / 2; sk.position.set(x, 0.05, 0); grp.add(sk); }
    grp.add(body, tail, fin, glass, rotor, mast, trot);
    grp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    grp.userData = { rotor, trot, at, t: 0 };
    this.game.scene.add(grp);
    return grp;
  }

  updateHeli(dt) {
    const h = this.heli, u = h.userData, g = this.game;
    u.t += dt;
    u.rotor.rotation.y += dt * 28; u.trot.rotation.x += dt * 40;
    // approach from far out and high, decelerating, then flare and touch down
    const T = 18, k = Math.min(1, u.t / T), e = 1 - Math.pow(1 - k, 3);
    const from = { x: u.at.x + 90, y: u.at.y + 45, z: u.at.z - 60 };
    // height lags behind the horizontal approach so it comes in level and settles vertically at the end
    const ey = 1 - Math.pow(1 - k, 1.6);
    h.position.set(from.x + (u.at.x - from.x) * e, from.y + (u.at.y + 0.02 - from.y) * ey, from.z + (u.at.z - from.z) * e);
    h.rotation.y = Math.atan2(from.x - u.at.x, from.z - u.at.z);
    h.rotation.x = (1 - k) * 0.18;
    // rotor wash kicks up dust near the ground
    if (h.position.y - u.at.y < 8 && Math.random() < dt * 20) {
      const a = Math.random() * 6.28;
      g.effects.emitSmoke(u.at.x + Math.cos(a) * 3, u.at.y + 0.2, u.at.z + Math.sin(a) * 3, 1, { size: 0.9, life: 1.6, up: 0.2, speed: 2.5, color: 0xb8aa90, alpha: 0.35, grow: 2.5, jitter: 1 });
    }
  }

  advance(msg) {
    this.stageI++; this.progress = 0;
    audio.announce('capture');
    if (!this.stage) { this.win(this.winReason || 'Auftrag ausgeführt'); return; }
    this.game.hud.banner(msg || 'NÄCHSTES ZIEL', this.stage.text, 'win');
    this.enterStage();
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
      text: s ? (s.kind === 'loot' ? `${s.text} (${this.bags}/${s.need})` : s.text) : '', where: s ? (s.kind === 'loot' && this.game.player.carry ? 'Fluchtwagen' : s.where) : '',
      act: s ? (s.kind === 'drill' && this.drillJam ? 'BOHRER KLEMMT' : s.kind === 'defend' ? `${s.act} ${Math.ceil((1 - this.progress) * s.time)}s` : s.kind === 'elim' ? `${this.stageKills}/${s.need} AUSGESCHALTET` : s.kind === 'hold' || s.kind === 'drill' ? (this.stageTime > 0 ? `${s.act} · ${Math.ceil(this.stageTime)}s` : s.act) : '') : '',
      progress: s && (s.kind === 'hold' || s.kind === 'drill' || s.kind === 'defend' || s.kind === 'loot' || s.kind === 'elim') ? this.progress : null, contested: this.contested,
      zone: t ? { pos: t, state: 'obj', name: s.where } : null, target: t,
    };
  }

  dispose() {
    const sc = this.game.scene;
    if (this.beacon) sc.remove(this.beacon);
    if (this.hostage) this.hostage.dispose();
    for (const pr of [this.prop, this.van, this.heli, ...(this.tanks || []), ...(this.props || [])]) if (pr) sc.remove(pr);
    if (this.game.player) this.game.player.carry = false;
  }
}

export const MISSION_TEAM_COLORS = TEAM_COLORS;
