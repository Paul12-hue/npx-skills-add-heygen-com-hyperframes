// The shots of the cosy fireside film (camera from p0 to p1, looking from l0 to l1), and a test
// that tells whether a tree at (x, z) with height h would stand in the picture of any of them.
// Used by every part of the world that plants trees, so the film always has a clear view.
export const COZY_SHOTS = [ // landscape only: the fox stays out of the picture
  { dur: 30, song: 'parlor', p0: [64, 2, -18], p1: [68, 1, -6], l0: [110, -2, -10], l1: [120, 4, -16] },
  { dur: 32, song: 'candles', p0: [94, -5, -32], p1: [97, -4.5, -16], l0: [150, 24, -22], l1: [150, 22, -22] },
  { dur: 28, song: 'parlor', p0: [84, -4.5, -16], p1: [86, -4.5, 4], l0: [101, -9.8, -6], l1: [101, -9.8, -6] },
  { dur: 28, song: 'candles', train: true, p0: [107, -5.2, 10], p1: [108, -5, -2], l0: [119, -8, -30], l1: [119, -8, 20] },
  { dur: 30, song: 'attic', p0: [122, 16, -2], p1: [126, 18, -12], l0: [150, 26, -20], l1: [150, 24, -24] },
  { dur: 30, song: 'attic', p0: [116, -2, 18], p1: [119, 0, 30], l0: [146, 2, 24], l1: [146, 4, 32] },
  { dur: 28, song: 'cottage', p0: [44, 14, -13], p1: [14, 14.5, -15], l0: [6, 2, -8], l1: [-14, 2, -8] },
  { dur: 30, song: 'cottage', p0: [80, -2, 14], p1: [76, -1, 4], l0: [92, -6, 30], l1: [87, -6, 27] },
  { dur: 30, song: 'candles', p0: [72, -3, -12], p1: [76, -2, -4], l0: [130, 50, -60], l1: [120, 62, -80] },
  { dur: 26, song: 'cottage', p0: [-56, 3, 6], p1: [-62, 3, 3], l0: [-82, 0, -6], l1: [-82, 0, -8] },
];

const SIGHT = [];
for (const S of COZY_SHOTS) for (let k = 0; k <= 1.001; k += 0.1) {
  SIGHT.push([S.p0.map((v, i) => v + (S.p1[i] - v) * k), S.l0.map((v, i) => v + (S.l1[i] - v) * k)]);
}
export function inCozyView(x, z, h, ground) {
  for (const [c, l] of SIGHT) {
    const dx = l[0] - c[0], dz = l[2] - c[2], L = Math.hypot(dx, dz) || 1;
    const along = ((x - c[0]) * dx + (z - c[2]) * dz) / L, side = Math.abs((x - c[0]) * dz - (z - c[2]) * dx) / L;
    if (along < -4 || along > Math.min(L, 90)) continue;
    // the whole width of a wide phone screen, plus a margin for the tree's own crown
    if (side > Math.max(0, along) * 1.1 + 6) continue;
    const yLine = c[1] + (l[1] - c[1]) * (Math.max(0, along) / L);
    if (ground + h > yLine - 8) return true; // it would rise into the picture
  }
  return false;
}
