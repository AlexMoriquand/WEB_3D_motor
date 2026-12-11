// Les formes du moteur : surfaces implicites simples (SDF : distance signée à la surface) qu'on fond entre elles pour
// modeler n'importe quoi (un animal, un meuble, une rampe), et quelques petits maillages tout faits (boîtes, grilles, tubes).
// Unités libres (les scènes du projet comptent à peu près en centimètres).
import { job } from './sdf.js?v=3a843b11ee';

/* ---------- Formes implicites ---------- */
const ell = (px, py, pz, cx, cy, cz, rx, ry, rz) => {
  const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
  const k0 = Math.sqrt(x * x + y * y + z * z), x1 = x / rx, y1 = y / ry, z1 = z / rz, k1 = Math.sqrt(x1 * x1 + y1 * y1 + z1 * z1);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
const sph = (px, py, pz, cx, cy, cz, r) => { const x = px - cx, y = py - cy, z = pz - cz; return Math.sqrt(x * x + y * y + z * z) - r; };
const rcone = (px, py, pz, ax, ay, az, bx, by, bz, r1, r2) => {
  const bax = bx - ax, bay = by - ay, baz = bz - az, pax = px - ax, pay = py - ay, paz = pz - az;
  let h = (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz); h = h < 0 ? 0 : h > 1 ? 1 : h;
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - (r1 + (r2 - r1) * h);
};
const smin = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.min(a, b) - h * h / (4 * k) : Math.min(a, b); };
const smax = (a, b, k) => { const h = k - Math.abs(a - b); return h > 0 ? Math.max(a, b) + h * h / (4 * k) : Math.max(a, b); };
function sdTri(px, py, ax, ay, bx, by, cx, cy) {
  const e0x = bx - ax, e0y = by - ay, e1x = cx - bx, e1y = cy - by, e2x = ax - cx, e2y = ay - cy;
  const v0x = px - ax, v0y = py - ay, v1x = px - bx, v1y = py - by, v2x = px - cx, v2y = py - cy;
  let t = clamp((v0x * e0x + v0y * e0y) / (e0x * e0x + e0y * e0y), 0, 1); const q0x = v0x - e0x * t, q0y = v0y - e0y * t;
  t = clamp((v1x * e1x + v1y * e1y) / (e1x * e1x + e1y * e1y), 0, 1); const q1x = v1x - e1x * t, q1y = v1y - e1y * t;
  t = clamp((v2x * e2x + v2y * e2y) / (e2x * e2x + e2y * e2y), 0, 1); const q2x = v2x - e2x * t, q2y = v2y - e2y * t;
  const s = Math.sign(e0x * e2y - e0y * e2x);
  const d = Math.min(q0x * q0x + q0y * q0y, q1x * q1x + q1y * q1y, q2x * q2x + q2y * q2y);
  const m = Math.min(s * (v0x * e0y - v0y * e0x), s * (v1x * e1y - v1y * e1x), s * (v2x * e2y - v2y * e2x));
  return -Math.sqrt(d) * Math.sign(m);
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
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
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];

/* ---------- Tubes (l'élastique du pompon, la canne à pompon) ---------- */
function tube(pts, r, sides = 7, out) {
  const n = pts.length, nv = n * (sides + 1);
  const pos = out ? out.pos : new Float32Array(nv * 3), nrm = out ? out.nrm : new Float32Array(nv * 3);
  let ref = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(...t) || 1; t = t.map(v => v / tl);
    let u = [ref[1] * t[2] - ref[2] * t[1], ref[2] * t[0] - ref[0] * t[2], ref[0] * t[1] - ref[1] * t[0]];
    let ul = Math.hypot(...u); if (ul < 1e-4) { u = [1, 0, 0]; ul = 1; } u = u.map(v => v / ul);
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    ref = w;
    for (let k = 0; k <= sides; k++) {
      const an = k / sides * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an), o = (i * (sides + 1) + k) * 3;
      for (let q = 0; q < 3; q++) { const nn = u[q] * cs + w[q] * sn; nrm[o + q] = nn; pos[o + q] = pts[i][q] + nn * r; }
    }
  }
  if (out) return out;
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = i * (sides + 1) + k, b = a + sides + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { pos, nrm, ao: new Float32Array(nv).fill(1), idx: new Uint32Array(idx) };
}

export { clamp, ell, sph, rcone, smin, smax, sdTri, rbox, cylX, cylY, cylZ, capsule, puff, rnd, turn, boxes, grid, hex, tube };
