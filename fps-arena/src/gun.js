// Weapon state machine shared by the player and bots: fire modes, ammo, reloads, bolt/pump cycling.
import { WEAPONS } from './config.js';

export class GunState {
  constructor(id, infiniteReserve = false) {
    this.setWeapon(id, infiniteReserve);
  }

  setWeapon(id, infiniteReserve = this.infinite) {
    this.id = id;
    this.def = WEAPONS[id];
    this.infinite = infiniteReserve;
    this.mag = this.def.mag;
    this.reserve = this.def.reserve;
    this.cooldown = 0;
    this.reloading = false;
    this.reloadT = 0; this.reloadDur = 0; this.reloadEmpty = false;
    this.shellPhase = 0; this.shellsLoaded = 0;
    this.cycleT = 0; this.cycleDur = 0; // bolt / pump after shot
    this.burstLeft = 0; this.burstTimer = 0;
    this.drawT = 0; this.drawDur = 0;
    this.lastShot = -10;
    this.shotsFired = 0; // consecutive (for recoil patterns / bloom)
    this.events = [];
    this.pendingPress = 0;
  }

  refill() { this.mag = this.def.mag; this.reserve = this.def.reserve; this.reloading = false; this.cycleT = 0; }

  draw() {
    this.drawDur = this.drawT = this.def.drawTime;
    this.reloading = false; this.burstLeft = 0; this.cycleT = Math.min(this.cycleT, 0);
    this.events.push('draw');
  }

  get busy() { return this.drawT > 0 || (this.reloading && this.def.reloadType !== 'shell') || this.cycleT > 0; }
  get ready() { return this.drawT <= 0 && !this.reloading && this.cycleT <= 0; }

  canReload() { return !this.reloading && this.mag < this.def.mag && (this.reserve > 0 || this.infinite) && this.drawT <= 0; }

  startReload() {
    if (!this.canReload()) return false;
    this.reloading = true;
    this.burstLeft = 0;
    this.reloadEmpty = this.mag === 0;
    if (this.def.reloadType === 'shell') {
      this.shellPhase = 0; this.reloadT = 0; this.reloadDur = this.def.reloadStart;
      this.shellsLoaded = 0;
      this.events.push('shellStart');
    } else {
      this.reloadDur = this.reloadEmpty ? this.def.reloadEmptyTime : this.def.reloadTime;
      this.reloadT = 0;
      this.events.push('reloadStart');
      this._mOut = false; this._mIn = false; this._ch = false;
    }
    return true;
  }

  cancelReload() { if (this.reloading) { this.reloading = false; this.reloadT = 0; } }

  get reloadProgress() { return this.reloading ? Math.min(1, this.reloadT / this.reloadDur) : 0; }

  // trigger: pressed = edge this frame, held = button down. Returns number of shots to fire now (0/1)
  trigger(pressed, held, now) {
    const d = this.def;
    if (pressed) this.pendingPress = 0.12;
    if (this.drawT > 0) return 0;
    if (this.reloading) {
      // shotguns can interrupt shell reloads to fire
      if (d.reloadType === 'shell' && pressed && this.mag > 0) { this.reloading = false; this.events.push('pump'); this.cycleT = this.cycleDur = 0.35; }
      return 0;
    }
    if (this.cycleT > 0 || this.cooldown > 0) {
      // burst continues on its own
      return 0;
    }
    if (this.mag <= 0) {
      if (pressed) { this.events.push('empty'); this.startReload(); }
      return 0;
    }
    let fire = false;
    switch (d.mode) {
      case 'auto': fire = held; break;
      case 'burst':
        if (this.burstLeft > 0) fire = true;
        else if (this.pendingPress > 0) { this.burstLeft = d.burstCount; fire = true; this.pendingPress = 0; }
        break;
      default: // semi, bolt, pump
        if (this.pendingPress > 0) { fire = true; this.pendingPress = 0; }
    }
    if (!fire) { if (!held) this.shotsFired = 0; return 0; }
    // fire one round
    this.mag--;
    if (now - this.lastShot > (60 / d.rpm) * 2.2) this.shotsFired = 0;
    this.shotsFired++;
    this.lastShot = now;
    this.cooldown = 60 / d.rpm;
    if (d.mode === 'burst') {
      this.burstLeft--;
      if (this.burstLeft <= 0 || this.mag <= 0) { this.burstLeft = 0; this.cooldown = d.burstDelay; }
    }
    if ((d.mode === 'bolt' || d.mode === 'pump') && this.mag > 0) {
      this.cycleDur = this.cycleT = d.mode === 'bolt' ? d.boltTime : Math.max(0.1, 60 / d.rpm - 0.15);
      this.events.push(d.mode === 'bolt' ? 'bolt' : 'pump');
    }
    if (this.mag === 0 && (this.reserve > 0 || this.infinite)) this.autoReloadT = 0.25;
    return 1;
  }

  update(dt) {
    const d = this.def;
    if (this.pendingPress > 0) this.pendingPress -= dt;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.cycleT > 0) this.cycleT -= dt;
    if (this.drawT > 0) this.drawT -= dt;
    if (this.autoReloadT > 0) { this.autoReloadT -= dt; if (this.autoReloadT <= 0 && this.mag === 0) this.startReload(); }
    if (!this.reloading) return;
    this.reloadT += dt;
    if (d.reloadType === 'shell') {
      if (this.reloadT >= this.reloadDur) {
        this.reloadT = 0;
        if (this.shellPhase === 0) { this.shellPhase = 1; this.reloadDur = d.shellTime; return; }
        // insert one shell
        if (this.mag < d.mag && (this.reserve > 0 || this.infinite)) {
          this.mag++; if (!this.infinite) this.reserve--; this.shellsLoaded++;
          this.events.push('shell');
        }
        if (this.mag >= d.mag || (this.reserve <= 0 && !this.infinite)) {
          this.reloading = false;
          if (this.reloadEmpty) { this.events.push('pump'); this.cycleT = this.cycleDur = 0.4; }
        }
      }
      return;
    }
    const p = this.reloadT / this.reloadDur;
    if (!this._mOut && p > 0.18) { this._mOut = true; this.events.push('magOut'); }
    if (!this._mIn && p > 0.58) { this._mIn = true; this.events.push('magIn'); }
    if (this.reloadEmpty && !this._ch && p > 0.82) { this._ch = true; this.events.push('chamber'); }
    if (this.reloadT >= this.reloadDur) {
      const need = d.mag - this.mag;
      const take = this.infinite ? need : Math.min(need, this.reserve);
      this.mag += take; if (!this.infinite) this.reserve -= take;
      this.reloading = false;
      this.events.push('reloadDone');
    }
  }

  // drain queued sound/animation events
  takeEvents() { const e = this.events; this.events = []; return e; }
}
