// Static game data: weapons, equipment, difficulty profiles, modes, skins.

export const DEG = Math.PI / 180;

// damage: [close, far], range: [falloffStart, falloffEnd] in metres
// spread values in radians. recoil: up (rad per shot), side (rad, random +/-), recover (rad/s)
export const WEAPONS = {
  m4: {
    id: 'm4', name: 'M4', cls: 'Assault Rifle', slot: 'primary',
    damage: [26, 19], range: [22, 45], headMult: 1.5, rpm: 780, mode: 'auto',
    mag: 30, reserve: 150, reloadTime: 2.1, reloadEmptyTime: 2.5, drawTime: 0.45, adsTime: 0.22, zoom: 1.35,
    hipSpread: 2.6 * DEG, adsSpread: 0.15 * DEG, moveSpread: 1.8 * DEG,
    recoil: { up: 0.75 * DEG, side: 0.35 * DEG, recover: 9 * DEG, kick: 0.035 },
    speedMult: 0.96, sound: { kind: 'rifle', pitch: 1.0, body: 0.9, tail: 0.35 },
    model: 'm4', color: 0x2d3138, botRange: 18,
  },
  ak: {
    id: 'ak', name: 'AK-47', cls: 'Assault Rifle', slot: 'primary',
    damage: [34, 26], range: [20, 42], headMult: 1.45, rpm: 600, mode: 'auto',
    mag: 30, reserve: 150, reloadTime: 2.35, reloadEmptyTime: 2.8, drawTime: 0.5, adsTime: 0.25, zoom: 1.3,
    hipSpread: 3.0 * DEG, adsSpread: 0.25 * DEG, moveSpread: 2.2 * DEG,
    recoil: { up: 1.15 * DEG, side: 0.6 * DEG, recover: 8 * DEG, kick: 0.05 },
    speedMult: 0.94, sound: { kind: 'rifle', pitch: 0.78, body: 1.0, tail: 0.45 },
    model: 'ak', color: 0x4a3322, botRange: 17,
  },
  burst: {
    id: 'burst', name: 'BR-3 Burst', cls: 'Assault Rifle', slot: 'primary',
    damage: [33, 25], range: [25, 50], headMult: 1.5, rpm: 1050, mode: 'burst', burstCount: 3, burstDelay: 0.3,
    mag: 24, reserve: 120, reloadTime: 2.2, reloadEmptyTime: 2.6, drawTime: 0.45, adsTime: 0.23, zoom: 1.5,
    hipSpread: 2.6 * DEG, adsSpread: 0.1 * DEG, moveSpread: 1.8 * DEG,
    recoil: { up: 0.7 * DEG, side: 0.25 * DEG, recover: 10 * DEG, kick: 0.04 },
    speedMult: 0.95, sound: { kind: 'rifle', pitch: 1.15, body: 0.8, tail: 0.3 },
    model: 'burst', color: 0x3c4450, botRange: 20,
  },
  mp5: {
    id: 'mp5', name: 'MP5', cls: 'SMG', slot: 'primary',
    damage: [23, 14], range: [10, 26], headMult: 1.4, rpm: 830, mode: 'auto',
    mag: 30, reserve: 180, reloadTime: 1.9, reloadEmptyTime: 2.25, drawTime: 0.35, adsTime: 0.17, zoom: 1.2,
    hipSpread: 2.0 * DEG, adsSpread: 0.35 * DEG, moveSpread: 1.0 * DEG,
    recoil: { up: 0.5 * DEG, side: 0.35 * DEG, recover: 11 * DEG, kick: 0.03 },
    speedMult: 1.04, sound: { kind: 'smg', pitch: 1.2, body: 0.7, tail: 0.25 },
    model: 'mp5', color: 0x24262b, botRange: 10,
  },
  vector: {
    id: 'vector', name: 'Vector', cls: 'SMG', slot: 'primary',
    damage: [19, 12], range: [8, 22], headMult: 1.4, rpm: 1150, mode: 'auto',
    mag: 25, reserve: 175, reloadTime: 1.7, reloadEmptyTime: 2.05, drawTime: 0.3, adsTime: 0.15, zoom: 1.2,
    hipSpread: 1.8 * DEG, adsSpread: 0.4 * DEG, moveSpread: 0.9 * DEG,
    recoil: { up: 0.42 * DEG, side: 0.4 * DEG, recover: 12 * DEG, kick: 0.025 },
    speedMult: 1.07, sound: { kind: 'smg', pitch: 1.45, body: 0.6, tail: 0.2 },
    model: 'vector', color: 0x2a2f36, botRange: 8,
  },
  pump: {
    id: 'pump', name: 'Pump Shotgun', cls: 'Shotgun', slot: 'primary',
    damage: [15, 4], range: [5, 16], headMult: 1.25, rpm: 72, mode: 'pump', pellets: 9,
    mag: 6, reserve: 36, reloadType: 'shell', shellTime: 0.48, reloadStart: 0.3, drawTime: 0.45, adsTime: 0.2, zoom: 1.15,
    hipSpread: 4.6 * DEG, adsSpread: 3.6 * DEG, moveSpread: 0.5 * DEG, pelletSpread: true,
    recoil: { up: 4.2 * DEG, side: 1.0 * DEG, recover: 14 * DEG, kick: 0.16 },
    speedMult: 1.0, sound: { kind: 'shotgun', pitch: 0.85, body: 1.3, tail: 0.6 },
    model: 'pump', color: 0x3b2a1e, botRange: 5,
  },
  tac: {
    id: 'tac', name: 'Tactical Shotgun', cls: 'Shotgun', slot: 'primary',
    damage: [11, 3], range: [5, 14], headMult: 1.25, rpm: 230, mode: 'semi', pellets: 8,
    mag: 8, reserve: 40, reloadTime: 2.5, reloadEmptyTime: 2.8, drawTime: 0.45, adsTime: 0.2, zoom: 1.15,
    hipSpread: 4.0 * DEG, adsSpread: 3.2 * DEG, moveSpread: 0.5 * DEG, pelletSpread: true,
    recoil: { up: 2.6 * DEG, side: 0.9 * DEG, recover: 14 * DEG, kick: 0.11 },
    speedMult: 1.0, sound: { kind: 'shotgun', pitch: 1.05, body: 1.1, tail: 0.5 },
    model: 'tac', color: 0x1f2226, botRange: 6,
  },
  bolt: {
    id: 'bolt', name: 'Bolt Sniper', cls: 'Sniper', slot: 'primary',
    damage: [110, 95], range: [60, 120], headMult: 2.0, rpm: 50, mode: 'bolt', boltTime: 0.9,
    mag: 5, reserve: 25, reloadTime: 2.8, reloadEmptyTime: 3.2, drawTime: 0.6, adsTime: 0.33, zoom: 4.2, scope: true,
    hipSpread: 7 * DEG, adsSpread: 0, moveSpread: 4 * DEG,
    recoil: { up: 4 * DEG, side: 0.6 * DEG, recover: 9 * DEG, kick: 0.2 },
    speedMult: 0.9, sound: { kind: 'sniper', pitch: 0.8, body: 1.4, tail: 1.0 },
    model: 'bolt', color: 0x2c3a2a, botRange: 35,
  },
  semi: {
    id: 'semi', name: 'Marksman SR', cls: 'Sniper', slot: 'primary',
    damage: [68, 55], range: [40, 90], headMult: 1.7, rpm: 230, mode: 'semi',
    mag: 10, reserve: 40, reloadTime: 2.6, reloadEmptyTime: 3.0, drawTime: 0.55, adsTime: 0.3, zoom: 3.2, scope: true,
    hipSpread: 5.5 * DEG, adsSpread: 0.05 * DEG, moveSpread: 3 * DEG,
    recoil: { up: 2.4 * DEG, side: 0.5 * DEG, recover: 10 * DEG, kick: 0.12 },
    speedMult: 0.92, sound: { kind: 'sniper', pitch: 1.05, body: 1.1, tail: 0.7 },
    model: 'semi', color: 0x30343a, botRange: 28,
  },
  pistol: {
    id: 'pistol', name: 'P9 Pistol', cls: 'Pistol', slot: 'secondary',
    damage: [27, 17], range: [12, 30], headMult: 1.6, rpm: 420, mode: 'semi',
    mag: 15, reserve: 75, reloadTime: 1.35, reloadEmptyTime: 1.6, drawTime: 0.25, adsTime: 0.14, zoom: 1.2,
    hipSpread: 1.4 * DEG, adsSpread: 0.25 * DEG, moveSpread: 0.8 * DEG,
    recoil: { up: 1.2 * DEG, side: 0.35 * DEG, recover: 14 * DEG, kick: 0.05 },
    speedMult: 1.08, sound: { kind: 'pistol', pitch: 1.25, body: 0.65, tail: 0.25 },
    model: 'pistol', color: 0x222428, botRange: 10,
  },
  deagle: {
    id: 'deagle', name: 'Heavy Pistol', cls: 'Pistol', slot: 'secondary',
    damage: [56, 38], range: [14, 35], headMult: 1.75, rpm: 170, mode: 'semi',
    mag: 7, reserve: 35, reloadTime: 1.7, reloadEmptyTime: 2.0, drawTime: 0.35, adsTime: 0.18, zoom: 1.3,
    hipSpread: 2.2 * DEG, adsSpread: 0.2 * DEG, moveSpread: 1.4 * DEG,
    recoil: { up: 3.4 * DEG, side: 0.8 * DEG, recover: 11 * DEG, kick: 0.12 },
    speedMult: 1.05, sound: { kind: 'pistol', pitch: 0.75, body: 1.1, tail: 0.5 },
    model: 'deagle', color: 0x8a8d92, botRange: 12,
  },
};

export const PRIMARIES = ['m4', 'ak', 'burst', 'mp5', 'vector', 'pump', 'tac', 'bolt', 'semi'];
export const SECONDARIES = ['pistol', 'deagle'];
export const GUNGAME_ORDER = ['vector', 'm4', 'mp5', 'ak', 'tac', 'burst', 'pump', 'semi', 'bolt', 'deagle', 'pistol'];

export const EQUIPMENT = {
  frag: { id: 'frag', name: 'Frag Grenade', count: 2, desc: 'Explodes after 2.2s. High area damage.' },
  flash: { id: 'flash', name: 'Flashbang', count: 2, desc: 'Blinds enemies in sight of the blast.' },
  stim: { id: 'stim', name: 'Stim', count: 1, desc: 'Instantly restores health and speeds you up.' },
  none: { id: 'none', name: 'None', count: 0, desc: 'No equipment.' },
};

export const SKINS = {
  default: { name: 'Factory', color: null, metal: 0.3, rough: 0.56 },
  arctic: { name: 'Arctic', color: 0xdde6ee, accent: 0x5fa8d3, metal: 0.2, rough: 0.6 },
  crimson: { name: 'Crimson', color: 0x8e1b24, accent: 0x111111, metal: 0.4, rough: 0.4 },
  gold: { name: 'Gold Rush', color: 0xd4a73a, accent: 0x3a2a10, metal: 1.0, rough: 0.22 },
  neon: { name: 'Neon Pulse', color: 0x16121f, accent: 0x29f0ff, emissive: true, metal: 0.3, rough: 0.35 },
  camo: { name: 'Woodland', color: 0x4b5a35, accent: 0x2b3020, pattern: 'camo', metal: 0.1, rough: 0.8 },
  sakura: { name: 'Sakura', color: 0xf3b6c8, accent: 0xffffff, metal: 0.2, rough: 0.5 },
};

export const CROSSHAIRS = {
  cross: 'Classic Cross',
  crossdot: 'Cross + Dot',
  dot: 'Dot',
  circle: 'Circle',
  tshape: 'T-Shape',
};

// Bot difficulty profiles
export const DIFFICULTY = {
  easy: {
    name: 'Easy', reaction: 0.75, aimError: 5.5, turnSpeed: 160, headChance: 0.05,
    burst: [2, 5], burstPause: [0.45, 0.9], strafe: 0.25, useCover: false, flank: false,
    slide: false, jump: 0.0, dodge: false, aggression: 0.35, sprint: false, fov: 100, accuracyGrow: 0.6,
    damageScale: 0.7, hearing: 18, grenades: 0,
  },
  normal: {
    name: 'Normal', reaction: 0.45, aimError: 3.2, turnSpeed: 260, headChance: 0.15,
    burst: [3, 7], burstPause: [0.3, 0.6], strafe: 0.6, useCover: true, flank: false,
    slide: false, jump: 0.05, dodge: false, aggression: 0.55, sprint: true, fov: 115, accuracyGrow: 0.9,
    damageScale: 0.85, hearing: 28, grenades: 0.1,
  },
  hard: {
    name: 'Hard', reaction: 0.27, aimError: 1.9, turnSpeed: 420, headChance: 0.28,
    burst: [4, 10], burstPause: [0.18, 0.4], strafe: 0.85, useCover: true, flank: true,
    slide: true, jump: 0.15, dodge: false, aggression: 0.75, sprint: true, fov: 130, accuracyGrow: 1.3,
    damageScale: 0.95, hearing: 38, grenades: 0.25,
  },
  expert: {
    name: 'Expert', reaction: 0.16, aimError: 1.05, turnSpeed: 640, headChance: 0.42,
    burst: [6, 14], burstPause: [0.1, 0.25], strafe: 1.0, useCover: true, flank: true,
    slide: true, jump: 0.3, dodge: true, aggression: 0.95, sprint: true, fov: 150, accuracyGrow: 1.8,
    damageScale: 1.0, hearing: 50, grenades: 0.4,
  },
};

export const MODES = {
  rescue: { id: 'rescue', mission: true, icon: 'H', name: 'Geiselbefreiung', short: 'GEISEL', teams: true, desc: 'Ein Informant kennt das Versteck der Geisel. Befrag ihn, schalte die Wachen aus, befreie die Geisel, bring sie durch einen Hinterhalt zur Landezone und halte sie, bis der Hubschrauber landet.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 900 },
  defuse: { id: 'defuse', mission: true, icon: 'B', name: 'Bombe entschärfen', short: 'BOMBE', teams: true, desc: 'Hol die Entschärfungscodes, entschärfe Bombe A – dann wird eine zweite Bombe mit eigenem Countdown scharf geschaltet. Danach zur Extraktion.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 780 },
  intel: { id: 'intel', mission: true, icon: 'D', name: 'Daten sichern', short: 'DATEN', teams: true, desc: 'Lade Daten von zwei Terminals, knacke den Hauptserver, verteidige ihn während des Uploads und bring die Festplatte zur Extraktion.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 840 },
  heist: { id: 'heist', mission: true, icon: 'T', name: 'Bankeinbruch', short: 'TRESOR', teams: true, desc: 'Kapp den Alarm, bohr den Tresor auf und schütze den Bohrer, schaff drei Geldsäcke zum Fluchtwagen und halte die Polizei auf, bis er losfährt.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 960 },
  sabotage: { id: 'sabotage', mission: true, icon: 'S', name: 'Sabotage', short: 'SABOTAGE', teams: true, desc: 'Verminen zwei Treibstofftanks, räum das Tanklager und verdrahte den Haupttank. Alles fliegt nach 14 Sekunden in die Luft – sei dann weg.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 840 },
  holdout: { id: 'holdout', mission: true, icon: 'V', name: 'Stellung halten', short: 'STELLUNG', teams: true, desc: 'Halte die Stellung gegen drei Angriffswellen. Zwischen den Wellen holst du Munition aus der Kiste. Dann landet der Rettungshubschrauber.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 720 },
  hvt: { id: 'hvt', mission: true, icon: 'K', name: 'Zielperson ausschalten', short: 'ZIELPERSON', teams: true, desc: 'Finde das Versteck des Kommandanten, schalte seine Leibwache und ihn aus, bestätige die Identität und kämpf dich zurück.', limits: [3, 5, 9], defLimit: 5, limitLabel: 'Leben', time: 780 },
  tdm: { legacy: true, id: 'tdm', name: 'Team Deathmatch', short: 'TDM', teams: true, desc: 'Two teams. First team to reach the kill limit wins.', limits: [20, 30, 50, 75], defLimit: 30, limitLabel: 'Kill limit', time: 600 },
  ffa: { legacy: true, id: 'ffa', name: 'Free For All', short: 'FFA', teams: false, desc: 'Everyone for themselves. First to the kill limit wins.', limits: [10, 15, 20, 30], defLimit: 20, limitLabel: 'Kill limit', time: 600 },
  duel: { legacy: true, id: 'duel', name: '1v1 Duel', short: 'DUEL', teams: true, desc: 'You versus one bot. Rounds, no respawns. Win the series.', limits: [5, 7, 10], defLimit: 5, limitLabel: 'Best of', time: 0, fixedBots: 1 },
  gungame: { legacy: true, id: 'gungame', name: 'Gun Game', short: 'GUN GAME', teams: false, desc: 'Every kill gives you the next weapon. Finish the ladder to win.', limits: [11], defLimit: 11, limitLabel: 'Weapons', time: 900 },
  hardpoint: { legacy: true, id: 'hardpoint', name: 'Hardpoint', short: 'HARDPOINT', teams: true, desc: 'Hold the rotating hill. Score while your team controls it.', limits: [150, 250, 400], defLimit: 250, limitLabel: 'Score limit', time: 900 },
};

export const BOT_NAMES = [
  'Viper', 'Ghost', 'Nova', 'Raptor', 'Blaze', 'Echo', 'Frost', 'Havoc', 'Jinx', 'Kilo', 'Lynx', 'Maverick',
  'Nyx', 'Onyx', 'Phantom', 'Quake', 'Rogue', 'Sable', 'Talon', 'Vandal', 'Wraith', 'Zephyr', 'Bishop', 'Cipher',
];

export const TEAM_COLORS = { A: 0x3aa0ff, B: 0xff4a4a, FFA: 0xffa23a };
