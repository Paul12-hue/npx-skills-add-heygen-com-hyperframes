// Persistent settings + loadout (localStorage)

const KEY = 'arena-fps-settings-v1';

export const DEFAULT_KEYS = {
  forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD',
  jump: 'Space', sprint: 'ShiftLeft', crouch: 'KeyC', slide: 'KeyX',
  reload: 'KeyR', swap: 'KeyQ', primary: 'Digit1', secondary: 'Digit2',
  equipment: 'KeyG', melee: 'KeyV', scoreboard: 'Tab',
};

export const KEY_LABELS = {
  forward: 'Move Forward', back: 'Move Back', left: 'Strafe Left', right: 'Strafe Right',
  jump: 'Jump', sprint: 'Sprint / Tactical Sprint', crouch: 'Crouch / Slide', slide: 'Crouch / Slide (alt)',
  reload: 'Reload', swap: 'Swap Weapon', primary: 'Primary Weapon', secondary: 'Secondary Weapon',
  equipment: 'Equipment', melee: 'Melee', scoreboard: 'Scoreboard',
};

const DEFAULTS = {
  sensitivity: 1.0,
  adsSensitivity: 0.8,
  fov: 95,
  quality: 'ultra',
  autoRes: true,
  masterVolume: 0.8,
  sfxVolume: 0.9,
  ambientVolume: 0.5,
  showFps: true,
  invertY: false,
  damageNumbers: true,
  blood: true,
  toggleAds: false,
  touch: { buttonScale: 1, opacity: 0.85, lookSens: 1, aimAssist: true, leftFire: true, helpSeen: false, simple: true, autoFire: true, helpSeen3: false },
  crosshair: { style: 'crossdot', color: '#ffffff', size: 8, gap: 5, thickness: 2, outline: true, dynamic: true },
  keys: { ...DEFAULT_KEYS },
  loadout: { primary: 'm4', secondary: 'pistol', equipment: 'frag', skins: {} },
  play: { mode: 'rescue', difficulty: 'normal', bots: 7, map: 'urban', limit: 30 },
};

function deepMerge(base, over) {
  const out = Array.isArray(base) ? [...base] : { ...base };
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(over)) {
    if (base && typeof base[k] === 'object' && base[k] !== null && !Array.isArray(base[k])) out[k] = deepMerge(base[k], over[k]);
    else out[k] = over[k];
  }
  return out;
}

let data = DEFAULTS;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) data = deepMerge(DEFAULTS, JSON.parse(raw));
} catch (e) { data = deepMerge(DEFAULTS, {}); }

// the classic rule sets were replaced by missions
if (!['rescue', 'heist', 'sabotage', 'holdout', 'defuse', 'intel', 'hvt'].includes(data.play.mode)) { data.play.mode = 'rescue'; data.play.limit = 5; }

export const settings = data;

export function saveSettings() {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch (e) { /* ignore */ }
}

export function resetSettings() {
  const fresh = deepMerge(DEFAULTS, {});
  const keep = { loadout: settings.loadout, play: settings.play };
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(settings, fresh, keep);
  saveSettings();
}

export function keyName(code) {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const map = { ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'L-Alt', Space: 'Space', Tab: 'Tab', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', Mouse1: 'Mouse 3', CapsLock: 'Caps' };
  return map[code] || code;
}
