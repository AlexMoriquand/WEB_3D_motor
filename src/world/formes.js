// Outils partagés par le décor du salon (salon.js) et l'arbre à chat (arbre.js) :
// le repère du salon sur la carte, les formes implicites simples et les petits maillages (boîtes, grilles).
// Repère du salon (repère « local ») : x vers la gauche de qui regarde le fond, y vers le haut,
// z vers le mur du fond (sa face intérieure est en z = 40). toW() le place ensuite sur la carte.

import { job } from './sdfmesh.js?v=bcd1dee125';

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
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
function rbox(px, py, pz, x0, x1, y0, y1, z0, z1, r) {
  const qx = Math.abs(px - (x0 + x1) / 2) - (x1 - x0) / 2 + r, qy = Math.abs(py - (y0 + y1) / 2) - (y1 - y0) / 2 + r, qz = Math.abs(pz - (z0 + z1) / 2) - (z1 - z0) / 2 + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
function cylX(px, py, pz, x0, x1, rad, cy, cz, r) {
  const dr = Math.hypot(py - cy, pz - cz) - rad + r, dx = Math.abs(px - (x0 + x1) / 2) - (x1 - x0) / 2 + r;
  return Math.min(Math.max(dr, dx), 0) + Math.hypot(Math.max(dr, 0), Math.max(dx, 0)) - r;
}
function cylY(px, py, pz, cx, cz, rad, y0, y1, r) {
  const dr = Math.hypot(px - cx, pz - cz) - rad + r, dy = Math.abs(py - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  return Math.min(Math.max(dr, dy), 0) + Math.hypot(Math.max(dr, 0), Math.max(dy, 0)) - r;
}
function cylZ(px, py, pz, z0, z1, rad, cx, cy, r) { return cylX(pz, py, px, z0, z1, rad, cy, cx, r); }
function capsule(px, py, pz, a, b, r) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = px - a[0], qy = py - a[1], qz = pz - a[2];
  const h = Math.max(0, Math.min(1, (qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(qx - bx * h, qy - by * h, qz - bz * h) - r;
}
// un coussin est plus bombé au milieu qu'aux bords
const puff = (a, b, ca_, cb, ha, hb, k) => -k * Math.max(0, 1 - ((a - ca_) / ha) ** 2) * Math.max(0, 1 - ((b - cb) / hb) ** 2);
// petit hasard reproductible
const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
// point (px, pz) ramené dans le repère d'un meuble posé en (cx, cz) et tourné de a autour de la verticale
const turn = (px, pz, cx, cz, a) => { const c = Math.cos(a), s = Math.sin(a), dx = px - cx, dz = pz - cz; return [c * dx + s * dz, -s * dx + c * dz]; };

/* ---------- Boîtes simples ---------- */
function boxes(list) {
  const p = [], n = [], ix = [];
  for (const [x0, x1, y0, y1, z0, z1] of list) {
    const face = (a, b, c, d, nn) => { const s = p.length / 3; p.push(...a, ...b, ...c, ...d); n.push(...nn, ...nn, ...nn, ...nn); ix.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
    face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
  }
  return { pos: new Float32Array(p), nrm: new Float32Array(n), ao: new Float32Array(p.length / 3).fill(1), idx: new Uint32Array(ix) };
}
// grille plane fine (sol, murs) : chaque sommet reçoit l'occlusion ambiante de la pièce, d'où les coins et les pieds de meubles plus sombres
function grid(o, U, V, nu, nv, N, occ) { return job((nu + 1) * (nv + 1) * (occ ? 40 : 1), () => gridNow(o, U, V, nu, nv, N, occ)); }
function gridNow(o, U, V, nu, nv, N, occ) {
  const pos = [], nrm = [], ao = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const p = [0, 1, 2].map(k => o[k] + U[k] * i / nu + V[k] * j / nv);
    pos.push(...p); nrm.push(...N);
    let s = 0;
    if (occ) for (const [d, w] of [[2, 0.3], [5, 0.3], [10, 0.25], [18, 0.15]]) s += w * Math.max(0, 1 - occ(p[0] + N[0] * d, p[1] + N[1] * d, p[2] + N[2] * d) / d);
    ao.push(1 - Math.min(0.75, s * 1.25));
  }
  const cr = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
  const flip = cr[0] * N[0] + cr[1] * N[1] + cr[2] * N[2] < 0;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    if (flip) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), ao: new Float32Array(ao), idx: new Uint32Array(idx) };
}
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
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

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
