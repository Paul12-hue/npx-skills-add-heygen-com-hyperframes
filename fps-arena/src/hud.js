// In-game HUD (DOM overlay): crosshair, hitmarkers, health, ammo, killfeed, scores, minimap,
// damage indicators, damage numbers, scoreboard, death/end screens, banners, medals.
import * as THREE from 'three';
import { settings, keyName } from './settings.js';
import { WEAPONS, EQUIPMENT, TEAM_COLORS } from './config.js';
import { input } from './input.js';

const $ = (id) => document.getElementById(id);
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const fmtTime = (t) => { t = Math.max(0, Math.ceil(t)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

export class HUD {
  constructor() {
    this.root = $('hud');
    this.cross = $('crosshair'); this.crossCtx = this.cross.getContext('2d');
    this.mini = $('minimap'); this.miniCtx = this.mini.getContext('2d');
    this.hitEl = $('hitmarker');
    this.feed = $('killfeed');
    this.msgs = $('messages');
    this.indicators = $('dmg-indicators');
    this.numbers = $('dmg-numbers');
    this.indList = [];
    this.lastCross = '';
    this.shakeAmt = 0;
    this.fpsT = 0; this.fpsN = 0;
    this.lowHealth = 0;
  }

  show(v) { this.root.style.display = v ? 'block' : 'none'; }

  startMatch(game) {
    this.game = game;
    this.feed.innerHTML = ''; this.msgs.innerHTML = ''; this.numbers.innerHTML = ''; this.indicators.innerHTML = ''; this.indList = [];
    $('death-screen').classList.remove('show');
    $('end-screen').classList.remove('show');
    $('banner').classList.remove('show');
    this.buildMinimapBase(game.world);
    this.show(true);
    this.lastCross = '';
  }

  // ---------------------------------------------------------------- minimap
  buildMinimapBase(world) {
    const b = world.def.bounds;
    const size = 512;
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d');
    const w = b.maxX - b.minX, d = b.maxZ - b.minZ;
    const s = size / Math.max(w, d);
    this.mmScale = s; this.mmBounds = b; this.mmSize = size;
    g.fillStyle = 'rgba(20,24,30,0.9)'; g.fillRect(0, 0, size, size);
    const boxes = world.def.boxes.filter((x) => x.collide && x.visual && x.max[1] > (world.def.killY > 0 ? world.def.killY + 1 : 0.4)).sort((p, q) => p.max[1] - q.max[1]);
    for (const bx of boxes) {
      const hgt = bx.max[1];
      const l = Math.min(0.85, 0.3 + hgt / 25);
      g.fillStyle = `rgba(${Math.round(150 * l + 40)},${Math.round(160 * l + 40)},${Math.round(175 * l + 45)},1)`;
      g.fillRect((bx.min[0] - b.minX) * s, (bx.min[2] - b.minZ) * s, (bx.max[0] - bx.min[0]) * s, (bx.max[2] - bx.min[2]) * s);
    }
    this.mmBase = c;
  }

  drawMinimap(game) {
    const g = this.miniCtx, W = this.mini.width;
    const p = game.player;
    const b = this.mmBounds, s = this.mmScale;
    const zoom = 2.2; // map pixels per canvas pixel
    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.clip();
    g.fillStyle = 'rgba(12,14,18,0.85)'; g.fillRect(0, 0, W, W);
    g.translate(W / 2, W / 2);
    g.rotate(p.yaw);
    const px = (p.pos.x - b.minX) * s, pz = (p.pos.z - b.minZ) * s;
    g.scale(1 / zoom * (W / 180), 1 / zoom * (W / 180));
    g.drawImage(this.mmBase, -px, -pz);
    // hardpoint
    const hud = game.mode.hud();
    if (hud.zone) {
      const z = hud.zone.pos;
      g.strokeStyle = hud.zone.state === 'obj' ? '#ffb84c' : hud.zone.state === 'A' ? hex(TEAM_COLORS.A) : hud.zone.state === 'B' ? hex(TEAM_COLORS.B) : hud.zone.state === 'contested' ? '#ffd040' : '#fff';
      g.lineWidth = 3;
      g.beginPath(); g.arc((z.x - b.minX) * s - px, (z.z - b.minZ) * s - pz, z.r * s, 0, Math.PI * 2); g.stroke();
    }
    // combatants
    for (const c of game.combatants) {
      if (c === p || !c.alive) continue;
      const ally = game.mode.teams && c.team === p.team;
      const firing = game.time - (c.lastShotTime ?? -10) < 1.2;
      if (!ally && !firing) continue;
      g.fillStyle = ally ? hex(TEAM_COLORS.A) : '#ff3b3b';
      const x = (c.pos.x - b.minX) * s - px, y = (c.pos.z - b.minZ) * s - pz;
      g.beginPath(); g.arc(x, y, 5, 0, Math.PI * 2); g.fill();
    }
    g.restore();
    // player arrow
    g.fillStyle = '#fff';
    g.beginPath(); g.moveTo(W / 2, W / 2 - 8); g.lineTo(W / 2 + 6, W / 2 + 6); g.lineTo(W / 2, W / 2 + 3); g.lineTo(W / 2 - 6, W / 2 + 6); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 2;
    g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.stroke();
  }

  // ---------------------------------------------------------------- crosshair
  drawCrosshair(game) {
    const p = game.player;
    const cs = settings.crosshair;
    const W = this.cross.width;
    let gap = cs.gap;
    if (cs.dynamic && p.gun) {
      const spread = p.currentSpread();
      const vf = (game.camera.fov * Math.PI) / 180;
      gap = cs.gap + (Math.tan(spread) / Math.tan(vf / 2)) * (window.innerHeight / 2) * 0.9;
      gap = Math.min(gap, 80);
    }
    let alpha = 1 - p.ads * 0.95;
    if (p.sprinting || p.switchT > 0 || (p.gun && p.gun.reloading && p.gun.def.reloadType !== 'shell')) alpha *= 0.25;
    if (p.gun && p.gun.def.pelletSpread) alpha = Math.max(alpha, 0); // shotgun uses circle
    const key = `${Math.round(gap)}|${alpha.toFixed(2)}|${cs.style}|${cs.color}|${cs.size}|${cs.thickness}|${cs.outline}|${p.gun?.def.cls}`;
    if (key === this.lastCross) return;
    this.lastCross = key;
    const g = this.crossCtx;
    g.clearRect(0, 0, W, W);
    if (alpha <= 0.01 || !p.alive) return;
    g.globalAlpha = alpha;
    const cx = W / 2, cy = W / 2, L = cs.size, T = cs.thickness;
    const line = (x, y, w, h) => {
      if (cs.outline) { g.fillStyle = 'rgba(0,0,0,0.8)'; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, w + 2, h + 2); }
      g.fillStyle = cs.color; g.fillRect(Math.round(x), Math.round(y), w, h);
    };
    const dot = () => { line(cx - T / 2, cy - T / 2, T, T); };
    const circle = (r) => {
      if (cs.outline) { g.strokeStyle = 'rgba(0,0,0,0.7)'; g.lineWidth = T + 2; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
      g.strokeStyle = cs.color; g.lineWidth = T; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    };
    const shotgun = p.gun && p.gun.def.cls === 'Shotgun';
    if (shotgun) { circle(Math.max(10, gap + 4)); dot(); g.globalAlpha = 1; return; }
    switch (cs.style) {
      case 'dot': dot(); break;
      case 'circle': circle(Math.max(6, gap + 2)); dot(); break;
      case 'tshape':
        line(cx - gap - L, cy - T / 2, L, T); line(cx + gap, cy - T / 2, L, T); line(cx - T / 2, cy + gap, T, L);
        break;
      case 'cross':
        line(cx - gap - L, cy - T / 2, L, T); line(cx + gap, cy - T / 2, L, T); line(cx - T / 2, cy - gap - L, T, L); line(cx - T / 2, cy + gap, T, L);
        break;
      default:
        line(cx - gap - L, cy - T / 2, L, T); line(cx + gap, cy - T / 2, L, T); line(cx - T / 2, cy - gap - L, T, L); line(cx - T / 2, cy + gap, T, L);
        dot();
    }
    g.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- feedback
  hitmarker(head, kill) {
    const el = this.hitEl;
    el.className = '';
    void el.offsetWidth;
    el.className = 'show' + (kill ? ' kill' : head ? ' head' : '');
  }

  damageNumber(point, amount, head) {
    const el = document.createElement('div');
    el.className = 'dmg-num' + (head ? ' head' : '');
    el.textContent = amount;
    el._p = point.clone(); el._p.y += 0.3; el._t = 0; el._dx = (Math.random() - 0.5) * 30;
    this.numbers.appendChild(el);
    if (this.numbers.children.length > 14) this.numbers.firstChild.remove();
  }

  // blood on the lens: splatter near the screen edges that runs down and fades
  bloodScreen(amount) {
    const box = $('blood-screen'); if (!box) return;
    this.bloodList = this.bloodList || [];
    const n = amount > 40 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const c = document.createElement('canvas'); c.width = c.height = 160;
      const g = c.getContext('2d');
      const col = (a) => `rgba(${80 + Math.random() * 35 | 0},${Math.random() * 4 | 0},${Math.random() * 4 | 0},${a * 0.85})`;
      for (let i = 0; i < 9; i++) { g.fillStyle = col(0.85); g.beginPath(); g.ellipse(80 + (Math.random() - 0.5) * 50, 80 + (Math.random() - 0.5) * 50, 8 + Math.random() * 20, 6 + Math.random() * 16, Math.random() * 3, 0, 6.29); g.fill(); }
      for (let i = 0; i < 40; i++) { const a = Math.random() * 6.28, d = 30 + Math.random() * 48; g.fillStyle = col(0.8); g.beginPath(); g.arc(80 + Math.cos(a) * d, 80 + Math.sin(a) * d, 1 + Math.random() * 4, 0, 6.29); g.fill(); }
      for (let i = 0; i < 3; i++) { const x = 60 + Math.random() * 40; g.fillStyle = col(0.75); g.fillRect(x, 80, 2 + Math.random() * 3, 40 + Math.random() * 40); }
      const side = Math.random();
      const x = side < 0.5 ? (Math.random() < 0.5 ? -4 + Math.random() * 14 : 78 + Math.random() * 14) : 10 + Math.random() * 80;
      const y = side < 0.5 ? 10 + Math.random() * 70 : (Math.random() < 0.5 ? -4 + Math.random() * 12 : 72 + Math.random() * 14);
      const sz = 14 + Math.min(16, amount / 4) + Math.random() * 8;
      c.style.cssText = `position:absolute;left:${x}%;top:${y}%;width:${sz}vmin;height:${sz}vmin;transform:translate(-50%,-50%) rotate(${Math.random() * 360}deg);opacity:0.9;filter:blur(${0.4 + Math.random() * 0.8}px)`;
      box.appendChild(c);
      this.bloodList.push({ el: c, t: 2.2 + amount / 40, y, dy: 0 });
      if (this.bloodList.length > 8) this.bloodList.shift().el.remove();
    }
  }

  updateBloodScreen(dt) {
    if (!this.bloodList) return;
    for (let i = this.bloodList.length - 1; i >= 0; i--) {
      const b = this.bloodList[i];
      b.t -= dt; b.dy += dt * 1.2;
      if (b.t <= 0) { b.el.remove(); this.bloodList.splice(i, 1); continue; }
      b.el.style.opacity = Math.min(0.9, b.t * 0.7);
      b.el.style.top = `${b.y + b.dy}%`;
    }
  }

  clearBloodScreen() { if (this.bloodList) { for (const b of this.bloodList) b.el.remove(); this.bloodList.length = 0; } }

  damaged(attacker, amount, info) {
    const el = $('hurt-flash');
    el.style.opacity = Math.min(0.6, 0.15 + amount / 120);
    if (attacker && attacker.pos) {
      const d = document.createElement('div');
      d.className = 'dmg-ind';
      this.indicators.appendChild(d);
      this.indList.push({ el: d, src: { x: attacker.pos.x, z: attacker.pos.z }, t: 1.6 });
      if (this.indList.length > 6) { const o = this.indList.shift(); o.el.remove(); }
    }
    this.shake(Math.min(0.4, amount / 120));
    void info;
  }

  shake(a) { this.shakeAmt = Math.max(this.shakeAmt, a); }

  flashHeal() { const el = $('heal-flash'); el.style.opacity = 0.5; }

  killfeed(killer, victim, weapon, head) {
    const p = this.game.player;
    const row = document.createElement('div');
    row.className = 'kf-row' + (killer === p || victim === p ? ' me' : '');
    const nameSpan = (c) => {
      const s = document.createElement('span');
      s.textContent = c ? c.name : '';
      const team = c ? c.team : '';
      const ally = this.game.mode.teams ? team === p.team : c === p;
      s.className = 'kf-name ' + (ally ? 'ally' : 'enemy');
      return s;
    };
    if (killer) row.appendChild(nameSpan(killer));
    const w = document.createElement('span'); w.className = 'kf-weapon'; w.textContent = (weapon || '') + (head ? ' ◎' : '');
    row.appendChild(w);
    row.appendChild(nameSpan(victim));
    this.feed.prepend(row);
    setTimeout(() => row.classList.add('fade'), 4500);
    setTimeout(() => row.remove(), 5200);
    while (this.feed.children.length > 6) this.feed.lastChild.remove();
  }

  killConfirm(victim, head) {
    this.message(`${head ? 'HEADSHOT' : 'ELIMINATED'}  ${victim.name.toUpperCase()}  +${head ? 120 : 100}`, head ? 'head' : 'kill');
  }

  message(text, kind = 'info') {
    const el = document.createElement('div');
    el.className = 'msg ' + kind;
    el.textContent = text;
    this.msgs.prepend(el);
    setTimeout(() => el.classList.add('fade'), 1800);
    setTimeout(() => el.remove(), 2400);
    while (this.msgs.children.length > 4) this.msgs.lastChild.remove();
  }

  medal(text) {
    const el = $('medal');
    el.textContent = text;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  banner(title, sub, kind = '') {
    const el = $('banner');
    el.innerHTML = `<div class="b-title ${kind}">${title}</div><div class="b-sub">${sub || ''}</div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }

  countdown(n) {
    const el = $('countdown');
    if (n <= 0) { el.textContent = 'GO'; el.className = 'show go'; setTimeout(() => { el.className = ''; }, 700); return; }
    el.textContent = n; el.className = ''; void el.offsetWidth; el.className = 'show';
  }

  died(killer, weapon, delay) {
    const el = $('death-screen');
    $('death-by').innerHTML = killer ? `ELIMINATED BY <b>${killer.name}</b>` : 'YOU DIED';
    $('death-weapon').textContent = weapon ? weapon.toUpperCase() : '';
    const k = killer && killer.health !== undefined ? Math.max(0, Math.round(killer.health)) : null;
    $('death-hp').textContent = k !== null && killer.alive ? `Enemy health: ${k}` : '';
    this.respawnAt = delay !== null && delay !== undefined ? this.game.time + delay : null;
    el.classList.add('show');
  }

  clearDeath() { $('death-screen').classList.remove('show'); }

  // ---------------------------------------------------------------- scoreboard & end screen
  scoreboardHTML(game) {
    const teams = game.mode.teams;
    const rows = (list) => list.map((c) => `<tr class="${c.isPlayer ? 'me' : ''} ${c.alive ? '' : 'dead'}"><td class="sb-name">${c.name}${game.mode.id === 'gungame' ? ` <small>L${(c.ggLevel || 0) + 1}</small>` : ''}</td><td>${c.stats.score}</td><td>${c.stats.kills}</td><td>${c.stats.deaths}</td><td>${c.stats.assists}</td><td>${(c.stats.kills / Math.max(1, c.stats.deaths)).toFixed(2)}</td></tr>`).join('');
    const head = '<tr><th>PLAYER</th><th>SCORE</th><th>K</th><th>D</th><th>A</th><th>K/D</th></tr>';
    const sorter = game.mode.id === 'gungame' ? (a, b) => (b.ggLevel || 0) - (a.ggLevel || 0) || b.stats.kills - a.stats.kills : (a, b) => b.stats.score - a.stats.score;
    if (teams) {
      const A = game.combatants.filter((c) => c.team === 'A').sort(sorter);
      const B = game.combatants.filter((c) => c.team === 'B').sort(sorter);
      const h = game.mode.hud();
      return `<div class="sb-team a"><div class="sb-th"><span>FRIENDLY</span><span>${h.a}</span></div><table>${head}${rows(A)}</table></div>
              <div class="sb-team b"><div class="sb-th"><span>ENEMY</span><span>${h.b}</span></div><table>${head}${rows(B)}</table></div>`;
    }
    return `<div class="sb-team ffa"><div class="sb-th"><span>PLAYERS</span><span></span></div><table>${head}${rows([...game.combatants].sort(sorter))}</table></div>`;
  }

  matchEnd(game, result) {
    const el = $('end-screen');
    const won = result.playerWon;
    const draw = result.winner === 'draw';
    const mission = !!game.mode.isMission;
    $('end-title').textContent = mission ? (won ? 'MISSION ERFÜLLT' : 'MISSION GESCHEITERT') : draw ? 'DRAW' : won ? 'VICTORY' : 'DEFEAT';
    $('end-title').className = draw ? '' : won ? 'win' : 'lose';
    const p = game.player;
    let sub = '';
    if (mission) sub = result.reason || '';
    else if (game.mode.teams && game.mode.id !== 'duel') { const h = game.mode.hud(); sub = `${h.a} — ${h.b}`; }
    else if (game.mode.id === 'duel') sub = `${game.mode.rounds.A} — ${game.mode.rounds.B}`;
    else sub = result.winner && result.winner.name ? `${result.winner.name} wins` : '';
    $('end-sub').textContent = sub;
    $('end-stats').innerHTML = [
      ['KILLS', p.stats.kills], ['DEATHS', p.stats.deaths], ['K/D', (p.stats.kills / Math.max(1, p.stats.deaths)).toFixed(2)],
      ['HEADSHOTS', p.stats.headshots], ['DAMAGE', p.stats.damage], ['BEST STREAK', p.stats.best], ['SCORE', p.stats.score],
    ].map(([k, v]) => `<div class="es"><div class="es-v">${v}</div><div class="es-k">${k}</div></div>`).join('');
    $('end-board').innerHTML = this.scoreboardHTML(game);
    setTimeout(() => el.classList.add('show'), 1200);
  }

  // ---------------------------------------------------------------- per-frame
  update(dt, game) {
    const p = game.player;
    const gun = p.gun;
    // fps
    this.fpsN++; this.fpsT += dt;
    if (this.fpsT >= 0.5) { $('fps').textContent = settings.showFps ? `${Math.round(this.fpsN / this.fpsT)} FPS` : ''; this.fpsN = 0; this.fpsT = 0; }
    // health
    const hp = Math.max(0, Math.ceil(p.health));
    $('hp-num').textContent = hp;
    $('hp-fill').style.width = `${hp}%`;
    $('hp-fill').className = hp < 35 ? 'low' : '';
    this.lowHealth += ((p.alive && hp < 40 ? (1 - hp / 40) : 0) - this.lowHealth) * Math.min(1, dt * 4);
    $('low-health').style.opacity = this.lowHealth * (0.75 + Math.sin(game.time * 6) * 0.25);
    this.updateBloodScreen(dt);
    if (!p.alive && this.bloodList?.length && p.deathTime && game.time - p.deathTime > 3) this.clearBloodScreen();
    const hf = $('hurt-flash'); hf.style.opacity = Math.max(0, parseFloat(hf.style.opacity || 0) - dt * 1.6);
    const heal = $('heal-flash'); heal.style.opacity = Math.max(0, parseFloat(heal.style.opacity || 0) - dt * 1.2);
    // flashbang
    $('flash-overlay').style.opacity = p.flashT > 0 ? Math.min(1, p.flashT / Math.max(0.5, p.flashMax) * 1.6) : 0;
    // ammo
    if (gun) {
      const d = gun.def;
      $('ammo-mag').textContent = gun.mag;
      $('ammo-mag').className = gun.mag <= Math.ceil(d.mag * 0.25) ? 'low' : '';
      $('ammo-res').textContent = gun.infinite ? '∞' : gun.reserve;
      $('weapon-name').textContent = d.name.toUpperCase();
      $('weapon-mode').textContent = d.mode === 'auto' ? 'AUTO' : d.mode === 'burst' ? 'BURST' : d.mode === 'bolt' ? 'BOLT' : d.mode === 'pump' ? 'PUMP' : 'SEMI';
      const slots = p.slots.map((g, i) => g ? `<div class="slot ${i === p.slot ? 'on' : ''}"><span class="k">${i + 1}</span>${g.def.name}</div>` : '').join('');
      if (slots !== this._slots) { $('slots').innerHTML = slots; this._slots = slots; }
      const reloadHint = gun.mag === 0 && !gun.reloading ? `PRESS ${keyName(settings.keys.reload)} TO RELOAD` : gun.mag <= d.mag * 0.25 && !gun.reloading ? 'LOW AMMO' : '';
      $('reload-hint').textContent = reloadHint;
      $('reload-bar').style.display = gun.reloading ? 'block' : 'none';
      if (gun.reloading) $('reload-fill').style.width = `${(d.reloadType === 'shell' ? gun.mag / d.mag : gun.reloadProgress) * 100}%`;
    }
    const eq = EQUIPMENT[p.equip];
    $('equip').innerHTML = eq && eq.id !== 'none' ? `<span class="k">${keyName(settings.keys.equipment)}</span>${eq.name} <b>×${p.equipCount}</b>` : '';
    $('tac-fill').style.width = `${(p.tacEnergy / 2.6) * 100}%`;
    $('tac').style.opacity = p.tacEnergy < 2.59 || p.tac ? 1 : 0.0;
    $('speed').textContent = p.alive ? `${p.hspeed().toFixed(1)} m/s` : '';
    // scope
    const scoped = this.game.viewmodel.hidden;
    $('scope').style.display = scoped ? 'block' : 'none';
    // crosshair, minimap (the crosshair fades out while aiming through sights)
    this.cross.style.opacity = String(Math.max(0, 1 - p.ads * 1.6));
    this.drawCrosshair(game);
    this.drawMinimap(game);
    // score bar
    this.updateScore(game);
    this.updateObjective(game);
    // damage indicators
    for (let i = this.indList.length - 1; i >= 0; i--) {
      const it = this.indList[i];
      it.t -= dt;
      if (it.t <= 0) { it.el.remove(); this.indList.splice(i, 1); continue; }
      const ang = Math.atan2(-(it.src.x - p.pos.x), -(it.src.z - p.pos.z)) - p.yaw;
      it.el.style.transform = `translate(-50%,-50%) rotate(${-ang}rad) translateY(-130px)`;
      it.el.style.opacity = Math.min(1, it.t);
    }
    // damage numbers
    const cam = game.camera;
    for (const el of [...this.numbers.children]) {
      el._t += dt;
      if (el._t > 0.9) { el.remove(); continue; }
      const v = el._p.clone(); v.y += el._t * 0.8;
      v.project(cam);
      if (v.z > 1) { el.style.display = 'none'; continue; }
      el.style.display = 'block';
      el.style.left = `${(v.x * 0.5 + 0.5) * window.innerWidth + el._dx * el._t}px`;
      el.style.top = `${(-v.y * 0.5 + 0.5) * window.innerHeight}px`;
      el.style.opacity = 1 - Math.max(0, el._t - 0.5) / 0.4;
    }
    // death respawn timer
    if (!p.alive && this.respawnAt) $('death-timer').textContent = `Respawn in ${Math.max(0, this.respawnAt - game.time).toFixed(1)}`;
    else if (!p.alive) $('death-timer').textContent = '';
    // scoreboard
    const sbOn = (input.isDown('scoreboard') && game.state !== 'ended');
    $('scoreboard').style.display = sbOn ? 'flex' : 'none';
    if (sbOn) { this._sbT = (this._sbT || 0) - dt; if (this._sbT <= 0) { $('scoreboard').innerHTML = this.scoreboardHTML(game); this._sbT = 0.25; } }
    // shake
    if (this.shakeAmt > 0) {
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 1.5);
      p.punchYaw += (Math.random() - 0.5) * this.shakeAmt * 0.02;
      p.punch += (Math.random() - 0.5) * this.shakeAmt * 0.02;
    }
  }

  // on-screen waypoint for the current mission objective (clamped to the screen edge when off-screen)
  updateObjective(game) {
    const el = this._om || (this._om = $('obj-marker'));
    if (!el) return;
    const h = game.mode.isMission ? game.mode.hud() : null;
    const t = h && h.target;
    if (!t || game.state === 'ended') { el.style.display = 'none'; return; }
    const cam = game.camera;
    const v = (this._omV || (this._omV = new THREE.Vector3())).set(t.x, t.y + 1.6, t.z);
    v.applyMatrix4(cam.matrixWorldInverse);
    const behind = v.z > 0;
    v.applyMatrix4(cam.projectionMatrix);
    let x = v.x, y = v.y;
    if (behind) { x = -x; y = -y; }
    // keep clear of the objective panel at the top and the weapon/health panels at the bottom
    const YT = 0.55, YB = 0.62, XM = 0.9;
    const off = behind || Math.abs(x) > XM || y > YT || y < -YB;
    if (off) {
      const m = Math.max(Math.abs(x) / XM, y > 0 ? y / YT : -y / YB, 1e-3);
      x /= m; y /= m;
      if (behind && Math.abs(x) < XM * 0.98) { x = x < 0 ? -XM : XM; }
    }
    const W = window.innerWidth, H = window.innerHeight;
    el.style.display = 'block';
    el.style.transform = `translate(${((x + 1) / 2 * W).toFixed(1)}px, ${((1 - y) / 2 * H).toFixed(1)}px) translate(-50%, -100%)`;
    const p = game.player.pos, d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
    const label = h.act || (h.text.split(' ')[0] === 'Bring' ? 'ZIEL' : 'ZIEL');
    const key = `${label}|${Math.round(d)}|${off}|${h.contested}`;
    if (key !== this._omKey) {
      this._omKey = key;
      el.classList.toggle('off', off); el.classList.toggle('contested', !!h.contested);
      el.querySelector('.om-label').textContent = d < 3 ? '' : (h.where || '').toUpperCase();
      el.querySelector('.om-dist').textContent = `${Math.round(d)} m`;
    }
  }

  updateScore(game) {
    const h = game.mode.hud();
    let html = '';
    if (h.type === 'teams') {
      const zone = h.zone ? `<div class="zone ${h.zone.state}">${h.zone.inside ? (h.zone.state === 'contested' ? 'CONTESTED' : h.zone.state === game.player.team ? 'CAPTURING' : 'HOLD THE ZONE') : h.zone.name.toUpperCase()} <small>${Math.ceil(h.zone.t)}s</small></div>` : '';
      html = `<div class="sc-label">${h.label} · ${h.limit}</div><div class="sc-row"><div class="sc a">${h.a}</div><div class="sc-time">${fmtTime(h.time)}</div><div class="sc b">${h.b}</div></div>
        <div class="sc-bars"><div class="bar a"><i style="width:${Math.min(100, h.a / h.limit * 100)}%"></i></div><div class="bar b"><i style="width:${Math.min(100, h.b / h.limit * 100)}%"></i></div></div>${zone}`;
    } else if (h.type === 'mission') {
      const lives = Array.from({ length: Math.min(9, game.mode.limit) }, (_, i) => `<i class="${i < h.lives ? 'on' : ''}"></i>`).join('');
      const bar = h.progress !== null ? `<div class="ms-prog ${h.contested ? 'contested' : ''}"><i style="width:${Math.round(h.progress * 100)}%"></i><span>${h.contested ? 'FEINDE IN DER NÄHE' : h.progress > 0 ? h.act + ' ' + Math.round(h.progress * 100) + '%' : 'BETRITT DIE ZONE'}</span></div>` : '';
      html = `<div class="sc-label">${h.label} · ZIEL ${h.step}/${h.steps}</div>
        <div class="ms-row"><div class="ms-lives">${lives}</div><div class="sc-time ${h.time < 30 ? 'urgent' : ''}">${fmtTime(h.time)}</div><div class="ms-kills">${h.a} <small>KILLS</small></div></div>
        <div class="ms-task"><b>▸</b> ${h.text}<small>${h.where ? ' · ' + h.where.toUpperCase() : ''}</small></div>${bar}`;
    } else if (h.type === 'ffa') {
      html = `<div class="sc-label">${h.label} · ${h.limit}</div><div class="sc-row"><div class="sc a">${h.you}</div><div class="sc-time">${fmtTime(h.time)}</div><div class="sc b">${h.other}</div></div>
        <div class="sc-sub">${h.leaderIsYou ? 'YOU LEAD' : 'LEADER: ' + h.otherName.toUpperCase()} · RANK #${h.rank}</div>`;
    } else if (h.type === 'duel') {
      const pips = (n, cls) => Array.from({ length: h.toWin }, (_, i) => `<i class="${i < n ? 'on ' + cls : ''}"></i>`).join('');
      html = `<div class="sc-label">${h.label} · BEST OF ${h.bestOf}</div><div class="sc-row"><div class="pips a">${pips(h.a, 'a')}</div><div class="sc-time">${fmtTime(h.time)}</div><div class="pips b">${pips(h.b, 'b')}</div></div><div class="sc-sub">ROUND ${h.round}</div>`;
    } else if (h.type === 'gungame') {
      html = `<div class="sc-label">${h.label}</div><div class="sc-row"><div class="sc a">${h.level}<small>/${h.total}</small></div><div class="sc-time">${fmtTime(h.time)}</div><div class="sc b">${h.other}<small>/${h.total}</small></div></div>
        <div class="sc-sub">${h.next ? 'NEXT: ' + WEAPONS[h.next].name.toUpperCase() : 'FINAL WEAPON'} · LEADER ${h.otherName.toUpperCase()}</div>`;
    }
    if (html !== this._score) { $('scorebar').innerHTML = html; this._score = html; }
  }
}
