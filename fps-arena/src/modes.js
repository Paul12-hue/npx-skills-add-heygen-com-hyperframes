// Game mode rules: Team Deathmatch, Free For All, 1v1 Duel, Gun Game, Hardpoint.
import * as THREE from 'three';
import { MODES, GUNGAME_ORDER, WEAPONS, TEAM_COLORS } from './config.js';
import { audio } from './audio.js';
import { Mission } from './missions.js';

class BaseMode {
  constructor(game, opts) {
    this.game = game;
    this.cfg = MODES[opts.mode];
    this.id = opts.mode;
    this.teams = this.cfg.teams;
    this.limit = opts.limit;
    this.timeLeft = this.cfg.time;
    this.ended = false;
    this.result = null;
  }
  setupTeams(player, bots) {
    if (!this.teams) { player.team = 'P'; bots.forEach((b, i) => { b.team = 'F' + i; }); return; }
    const allies = Math.floor((bots.length - 1) / 2);
    player.team = 'A';
    bots.forEach((b, i) => { b.team = i < allies ? 'A' : 'B'; });
  }
  spawnTeamFor(c) { return this.teams ? c.team : 'any'; }
  respawnDelay() { return 3; }
  objectiveFor() { return null; }
  onKill() { }
  update(dt) {
    if (this.timeLeft > 0) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) { this.timeLeft = 0; this.finishByTime(); }
    }
  }
  finishByTime() { this.finish(this.leader()); }
  leader() { return null; }
  finish(winner) {
    if (this.ended) return;
    this.ended = true;
    this.result = { winner, playerWon: this.didPlayerWin(winner) };
    this.game.endMatch(this.result);
  }
  didPlayerWin(w) { return w === this.game.player.team || w === this.game.player; }
  teamScore(t) { return this.game.combatants.filter((c) => c.team === t).reduce((s, c) => s + c.stats.kills, 0); }
  hud() { return {}; }
}

class TDM extends BaseMode {
  constructor(g, o) { super(g, o); this.score = { A: 0, B: 0 }; }
  onKill(killer, victim) {
    if (!killer || killer === victim || killer.team === victim.team) return;
    this.score[killer.team]++;
    if (this.score[killer.team] >= this.limit) this.finish(killer.team);
  }
  leader() { return this.score.A === this.score.B ? 'draw' : this.score.A > this.score.B ? 'A' : 'B'; }
  hud() {
    return { type: 'teams', a: this.score.A, b: this.score.B, limit: this.limit, time: this.timeLeft, label: 'TEAM DEATHMATCH' };
  }
}

class FFA extends BaseMode {
  onKill(killer, victim) {
    if (!killer || killer === victim) return;
    if (killer.stats.kills >= this.limit) this.finish(killer);
  }
  leader() { return [...this.game.combatants].sort((a, b) => b.stats.kills - a.stats.kills)[0]; }
  hud() {
    const sorted = [...this.game.combatants].sort((a, b) => b.stats.kills - a.stats.kills);
    const p = this.game.player;
    const lead = sorted[0];
    const second = sorted[0] === p ? sorted[1] : sorted[0];
    return { type: 'ffa', you: p.stats.kills, rank: sorted.indexOf(p) + 1, other: second ? second.stats.kills : 0, otherName: second ? second.name : '', leaderIsYou: lead === p, limit: this.limit, time: this.timeLeft, label: 'FREE FOR ALL' };
  }
}

class Duel extends BaseMode {
  constructor(g, o) {
    super(g, o);
    this.bestOf = o.limit;
    this.toWin = Math.floor(this.bestOf / 2) + 1;
    this.rounds = { A: 0, B: 0 };
    this.round = 1;
    this.roundOver = false;
    this.roundTimer = 0;
    this.timeLeft = 0;
    this.roundTime = 90;
  }
  respawnDelay() { return null; }
  onKill(killer, victim) {
    if (this.roundOver) return;
    const winTeam = victim.team === 'A' ? 'B' : 'A';
    this.endRound(winTeam);
  }
  endRound(winTeam) {
    this.roundOver = true;
    this.rounds[winTeam]++;
    const pw = winTeam === this.game.player.team;
    if (this.rounds[winTeam] >= this.toWin) { this.roundTimer = 2.2; this.finalWinner = winTeam; }
    else this.roundTimer = 3.0;
    this.game.hud.banner(pw ? 'ROUND WON' : 'ROUND LOST', `${this.rounds.A} — ${this.rounds.B}`, pw ? 'win' : 'lose');
    audio.announce(pw ? 'win' : 'lose');
  }
  update(dt) {
    if (this.roundOver) {
      this.roundTimer -= dt;
      if (this.roundTimer <= 0) {
        if (this.finalWinner) { this.finish(this.finalWinner); return; }
        this.round++; this.roundOver = false;
        this.game.resetRound();
        this.roundClock = this.roundTime;
      }
      return;
    }
    if (this.game.state === 'playing') {
      this.roundClock = (this.roundClock ?? this.roundTime) - dt;
      if (this.roundClock <= 0) {
        // time out: higher health wins the round
        const p = this.game.player, b = this.game.bots[0];
        this.endRound(p.health >= b.health ? p.team : b.team);
      }
    }
  }
  hud() { return { type: 'duel', a: this.rounds.A, b: this.rounds.B, round: this.round, toWin: this.toWin, bestOf: this.bestOf, time: Math.max(0, this.roundClock ?? this.roundTime), label: '1V1 DUEL' }; }
}

class GunGame extends BaseMode {
  constructor(g, o) { super(g, o); this.order = GUNGAME_ORDER; this.limit = this.order.length; }
  levelOf(c) { return c.ggLevel || 0; }
  weaponFor(c) { return this.order[Math.min(this.levelOf(c), this.order.length - 1)]; }
  onKill(killer, victim, info) {
    if (!killer || killer === victim) {
      return;
    }
    if (info && info.melee && victim.ggLevel > 0) {
      victim.ggLevel--;
      if (victim.isPlayer) this.game.hud.message('DEMOTED', 'warn');
    }
    killer.ggLevel = (killer.ggLevel || 0) + 1;
    if (killer.ggLevel >= this.order.length) { this.finish(killer); return; }
    const w = this.order[killer.ggLevel];
    if (killer.isPlayer) {
      killer.setSingleWeapon(w);
      this.game.hud.message(`${WEAPONS[w].name.toUpperCase()}`, 'level');
      audio.announce('streak');
    } else killer.setWeapon(w);
  }
  leader() { return [...this.game.combatants].sort((a, b) => (b.ggLevel || 0) - (a.ggLevel || 0))[0]; }
  hud() {
    const p = this.game.player;
    const best = [...this.game.combatants].sort((a, b) => (b.ggLevel || 0) - (a.ggLevel || 0)).find((c) => c !== p);
    return { type: 'gungame', level: (p.ggLevel || 0) + 1, total: this.order.length, other: best ? (best.ggLevel || 0) + 1 : 0, otherName: best ? best.name : '', next: this.order[(p.ggLevel || 0) + 1], time: this.timeLeft, label: 'GUN GAME' };
  }
}

class Hardpoint extends BaseMode {
  constructor(g, o) {
    super(g, o);
    this.score = { A: 0, B: 0 };
    this.zones = g.world.def.hardpoints;
    this.zoneIdx = 0;
    this.zoneTime = 60;
    this.zoneT = this.zoneTime;
    this.state = 'neutral';
    this.capTick = 0;
    this.botFocus = new Map();
    this.buildVisual();
  }
  get zone() { return this.zones[this.zoneIdx]; }
  buildVisual() {
    const z = this.zone;
    if (this.vis) this.game.scene.remove(this.vis);
    const grp = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(z.r, 0.06, 6, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.08;
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(z.r, z.r, 3, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
    cyl.position.y = 1.5;
    const disc = new THREE.Mesh(new THREE.CircleGeometry(z.r, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.12, depthWrite: false }));
    disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06;
    grp.add(ring, cyl, disc);
    grp.position.set(z.x, z.y, z.z);
    this.vis = grp; this.ring = ring; this.cyl = cyl; this.disc = disc;
    this.game.scene.add(grp);
  }
  objectiveFor(bot) {
    let f = this.botFocus.get(bot);
    if (f === undefined || this.game.time > (bot._focusUntil || 0)) { f = Math.random() < 0.72; bot._focusUntil = this.game.time + 12 + Math.random() * 10; this.botFocus.set(bot, f); }
    return f ? this.zone : null;
  }
  inZone(c) {
    const z = this.zone;
    return c.alive && Math.hypot(c.pos.x - z.x, c.pos.z - z.z) < z.r && c.pos.y > z.y - 1.2 && c.pos.y < z.y + 2.5;
  }
  update(dt) {
    super.update(dt);
    if (this.ended || this.game.state !== 'playing') return;
    this.zoneT -= dt;
    if (this.zoneT <= 0) {
      this.zoneIdx = (this.zoneIdx + 1) % this.zones.length;
      this.zoneT = this.zoneTime;
      this.buildVisual();
      this.game.hud.message('HARDPOINT MOVED: ' + this.zone.name.toUpperCase(), 'info');
      audio.announce('capture');
      for (const b of this.game.bots) if (b.goalKind === 'objective') b.pickRoam();
    }
    const a = this.game.combatants.filter((c) => c.team === 'A' && this.inZone(c)).length;
    const b = this.game.combatants.filter((c) => c.team === 'B' && this.inZone(c)).length;
    let st = 'neutral';
    if (a && b) st = 'contested'; else if (a) st = 'A'; else if (b) st = 'B';
    if (st !== this.state && (st === 'A' || st === 'B') && this.state !== 'contested') audio.announce('capture');
    this.state = st;
    if (st === 'A' || st === 'B') {
      this.score[st] += dt;
      this.capTick += dt;
      if (this.capTick >= 1) {
        this.capTick = 0;
        for (const c of this.game.combatants) if (c.team === st && this.inZone(c)) c.stats.score += 10;
      }
      if (this.score[st] >= this.limit) { this.score[st] = this.limit; this.finish(st); }
    }
    const col = st === 'A' ? TEAM_COLORS.A : st === 'B' ? TEAM_COLORS.B : st === 'contested' ? 0xffd040 : 0xffffff;
    this.ring.material.color.setHex(col); this.cyl.material.color.setHex(col); this.disc.material.color.setHex(col);
    this.cyl.material.opacity = 0.1 + Math.sin(this.game.time * 3) * 0.04;
  }
  leader() { return this.score.A === this.score.B ? 'draw' : this.score.A > this.score.B ? 'A' : 'B'; }
  hud() {
    return {
      type: 'teams', a: Math.floor(this.score.A), b: Math.floor(this.score.B), limit: this.limit, time: this.timeLeft, label: 'HARDPOINT',
      zone: { name: this.zone.name, state: this.state, t: this.zoneT, inside: this.inZone(this.game.player), pos: this.zone },
    };
  }
  dispose() { if (this.vis) this.game.scene.remove(this.vis); }
}

export function createMode(game, opts) {
  if (MODES[opts.mode] && MODES[opts.mode].mission) return new Mission(game, opts);
  switch (opts.mode) {
    case 'ffa': return new FFA(game, opts);
    case 'duel': return new Duel(game, opts);
    case 'gungame': return new GunGame(game, opts);
    case 'hardpoint': return new Hardpoint(game, opts);
    default: return new TDM(game, opts);
  }
}
