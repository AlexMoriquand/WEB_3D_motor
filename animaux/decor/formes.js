// Outils partagés par le décor du salon (salon.js) et l'arbre à chat (arbre.js) :
// le repère du salon sur la carte, les formes implicites simples et les petits maillages (boîtes, grilles).
// Repère du salon (repère « local ») : x vers la gauche de qui regarde le fond, y vers le haut,
// z vers le mur du fond (sa face intérieure est en z = 40). toW() le place ensuite sur la carte.

import { clamp, smin, rbox, cylX, cylY, cylZ, capsule, puff, rnd, turn, boxes, grid, hex } from '../../moteur/formes.js?v=3a843b11ee';

/* ---------- Place sur la carte ---------- */
// Derrière le point de départ : la pièce s'ouvre vers la pelouse, et le chemin de terre du jardin (jardin.js) part de son ouverture.
// Elle a encore grandi : 360 de large sur 330 de profondeur (le double d'avant), le mur du fond a reculé d'autant.
const CORNER = { x: -350, z: -37, rot: -Math.PI / 2 };
const ca = Math.cos(CORNER.rot), sa = Math.sin(CORNER.rot);
const toW = (x, y, z) => [CORNER.x + ca * x + sa * z, y, CORNER.z - sa * x + ca * z];
const dirW = (x, y, z) => [ca * x + sa * z, y, -sa * x + ca * z];
const toL = (wx, wy, wz) => { const dx = wx - CORNER.x, dz = wz - CORNER.z; return [ca * dx - sa * dz, wy, sa * dx + ca * dz]; };
const dirL = (x, y, z) => [ca * x - sa * z, y, sa * x + ca * z];
// cap d'un animal (repère monde) qui regarde dans la direction locale (x, z)
const yawOf = (x, z) => { const d = dirW(x, 0, z); return Math.atan2(-d[2], d[0]); };
// matrice 4x4 (colonnes) qui passe du repère local au monde
const LOCAL_M = new Float32Array([ca, 0, -sa, 0, 0, 1, 0, 0, sa, 0, ca, 0, CORNER.x, 0, CORNER.z, 1]);

/* ---------- Dimensions de la pièce (le chaton mesure environ 22 de haut aux oreilles) ---------- */
const ROOM = { x0: -220, x1: 140, z0: -290, z1: 40, h: 140, t: 4, floor: 0.05 };

/* ---------- Petites formes ---------- */
// un maillage local -> monde
function placed(m) {
  const pos = new Float32Array(m.pos.length), nrm = new Float32Array(m.nrm.length);
  for (let i = 0; i < m.pos.length; i += 3) {
    pos.set(toW(m.pos[i], m.pos[i + 1], m.pos[i + 2]), i);
    nrm.set(dirW(m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]), i);
  }
  return { ...m, pos, nrm };
}
// boîte de collision : x0..x1, z0..z1 dans le repère local, dessus à h ; y0 : dessous d'une planche (on peut passer en dessous)
function solid(x0, x1, z0, z1, h, y0 = 0) {
  const a = toW(x0, 0, z0), b = toW(x1, 0, z1);
  const X0 = Math.min(a[0], b[0]), X1 = Math.max(a[0], b[0]), Z0 = Math.min(a[2], b[2]), Z1 = Math.max(a[2], b[2]);
  return { x: (X0 + X1) / 2, z: (Z0 + Z1) / 2, w: (X1 - X0) / 2, d: (Z1 - Z0) / 2, h, y0 };
}

// un mur du salon entre deux points du sol (repère monde) ? Les trois murs (le salon est ouvert sur le jardin, côté z0) :
// on ne déclenche pas une scène à travers un mur (le chat dehors, l'arbre à chat dedans)
function wallBetween(ax, az, bx, bz) {
  const p = toL(ax, 0, az), q = toL(bx, 0, bz), R = ROOM;
  const cross = (u0, u1, at, v0, v1, lo, hi) => {
    if ((u0 - at) * (u1 - at) > 0 || u0 === u1) return false;
    const v = v0 + (v1 - v0) * (at - u0) / (u1 - u0);
    return v >= lo && v <= hi;
  };
  return cross(p[0], q[0], R.x0, p[2], q[2], R.z0, R.z1 + R.t) || cross(p[0], q[0], R.x1, p[2], q[2], R.z0, R.z1 + R.t)
    || cross(p[2], q[2], R.z1, p[0], q[0], R.x0 - R.t, R.x1 + R.t);
}

export {
  wallBetween,
  CORNER, ROOM, toW, dirW, toL, dirL, yawOf, LOCAL_M,
  clamp, smin, rbox, cylX, cylY, cylZ, capsule, puff, rnd, turn, boxes, grid, placed, solid, hex,
};
