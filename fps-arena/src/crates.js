// Level crates: the cube "crate" boxes of the map layouts become stacks of photo-scanned wooden crates
// (instanced). The collision box stays exactly where it was; only the visual changes.
import * as THREE from 'three';
import { Assets } from './assets.js';

const ID = 'wooden_crate_02';

export function prepareCrates(world) {
  world.crateBoxes = [];
  if (world.quality === 'low' || !Assets.hasModel(ID)) return;
  for (const b of world.def.boxes) {
    if (b.mat !== 'crate' || !b.visual) continue;
    const e = [b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2]];
    if (Math.min(e[0], e[1], e[2]) < 0.35) continue;
    b.visual = false;
    world.crateBoxes.push(b);
  }
}

export function buildCrates(world) {
  if (!world.crateBoxes || !world.crateBoxes.length) return 0;
  const g = Assets.model(ID);
  g.scene.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(g.scene), size = bb.getSize(new THREE.Vector3()), c = bb.getCenter(new THREE.Vector3());
  const longX = size.x >= size.z;
  const L = longX ? size.x : size.z, D = longX ? size.z : size.x, H = size.y;
  // model space -> unit-centred, long side along x
  const norm = new THREE.Matrix4().makeRotationY(longX ? 0 : Math.PI / 2).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z));
  const parts = [];
  g.scene.traverse((o) => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material, list: [], rel: norm.clone().multiply(o.matrixWorld) }); });
  let s = 1234567;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  for (const b of world.crateBoxes) {
    const ex = b.max[0] - b.min[0], ey = b.max[1] - b.min[1], ez = b.max[2] - b.min[2];
    const alongX = ex >= ez; // long crate side follows the longer side of the box
    const eL = alongX ? ex : ez, eD = alongX ? ez : ex;
    const nL = Math.max(1, Math.round(eL / L)), nD = Math.max(1, Math.round(eD / D)), nH = Math.max(1, Math.round(ey / H));
    const cl = eL / nL, cd = eD / nD, ch = ey / nH;
    for (let i = 0; i < nL; i++) for (let j = 0; j < nD; j++) for (let k = 0; k < nH; k++) {
      const tL = -eL / 2 + cl * (i + 0.5), tD = -eD / 2 + cd * (j + 0.5);
      const cx = (b.min[0] + b.max[0]) / 2 + (alongX ? tL : tD), cz = (b.min[2] + b.max[2]) / 2 + (alongX ? tD : tL);
      const flip = rnd() < 0.5 ? Math.PI : 0;
      q.setFromAxisAngle(up, (alongX ? 0 : Math.PI / 2) + flip);
      M.compose(p.set(cx, b.min[1] + ch * (k + 0.5), cz), q, sc.set(cl / L * 0.985, ch / H * 0.99, cd / D * 0.985));
      for (const part of parts) part.list.push(M.clone().multiply(part.rel));
      n++;
    }
  }
  for (const part of parts) {
    const im = new THREE.InstancedMesh(part.geo, part.mat, part.list.length);
    part.list.forEach((m, i) => im.setMatrixAt(i, m));
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = true; im.receiveShadow = true;
    world.group.add(im);
  }
  return n;
}
