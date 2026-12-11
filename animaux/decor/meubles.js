// Deux nouveaux meubles du salon (repère local du salon, comme salon.js) :
// - le griffoir en forme de petit palmier : un socle en moquette, un tronc légèrement courbé entouré de corde de sisal
//   (des anneaux réguliers, comme les écailles d'un palmier), un bouquet de palmes en peluche et trois noix de coco ;
// - le panier douillet du berger : un grand coussin ovale à bord épais (entrée plus basse devant), un matelas moelleux,
//   et ses jouets dedans (un os en peluche, une balle, un petit canard).
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { smin, cylY, capsule, placed, solid, hex } from './formes.js?v=3a843b11ee';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smax = (a, b, k) => -smin(-a, -b, k);

/* ---------- Le palmier griffoir ---------- */
const PALM = { x: 24, z: 20, h: 44, base: 11.5, r0: 4.3, r1: 3.4 };
// la ligne du tronc : il penche un peu vers la pièce puis se redresse
const trunkAt = y => { const u = clamp(y / PALM.h, 0, 1); return [PALM.x - 1.2 * u * u, y, PALM.z - 3.6 * Math.sin(u * Math.PI * 0.55)]; };
const TOP = trunkAt(PALM.h);
const FRONDS = Array.from({ length: 7 }, (_, i) => {
  const a = i / 7 * Math.PI * 2 + 0.4, L = 16 + 2.5 * Math.sin(i * 2.3);
  const pts = [];
  for (let k = 0; k <= 8; k++) {
    const s = k / 8, h = L * s;
    pts.push([TOP[0] + Math.cos(a) * h, TOP[1] + 1.5 + 7 * s - 17 * s * s, TOP[2] + Math.sin(a) * h]);
  }
  return { a, L, pts };
});
const COCOS = [0, 1, 2].map(i => { const a = i * 2.1 + 1.0; return [TOP[0] + Math.cos(a) * 2.6, TOP[1] - 2.2, TOP[2] + Math.sin(a) * 2.6]; });

const palm = {
  base(x, y, z) {                                   // socle rond en moquette, bord arrondi
    return cylY(x, y, z, PALM.x, PALM.z, PALM.base, 0, 2.2, 0.9);
  },
  trunk(x, y, z) {                                  // tronc : anneaux de sisal bombés, un peu plus fins vers le haut
    if (y < 1.5 || y > PALM.h + 1) return Math.max(1.5 - y, y - PALM.h - 1, 0.5) + 0.1;
    const c = trunkAt(y), u = y / PALM.h, ring = Math.pow(Math.abs(Math.sin(Math.PI * y / 3.6)), 0.5);
    const r = PALM.r0 + (PALM.r1 - PALM.r0) * u + 0.42 * ring;
    return (Math.hypot(x - c[0], z - c[2]) - r) * 0.85;
  },
  fronds(x, y, z) {                                 // palmes : larges au milieu, découpées en folioles, nervure centrale
    let d = 1e9;
    if (Math.hypot(x - TOP[0], z - TOP[2]) > 24 || y < TOP[1] - 18 || y > TOP[1] + 8) return 6;
    for (const F of FRONDS) {
      const P = F.pts;
      let best = 1e9, bs = 0, bi = 0;
      for (let i = 0; i < P.length - 1; i++) {
        const a = P[i], b = P[i + 1], ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2], l2 = ex * ex + ey * ey + ez * ez;
        const t = clamp(((x - a[0]) * ex + (y - a[1]) * ey + (z - a[2]) * ez) / l2, 0, 1);
        const q = Math.hypot(x - a[0] - ex * t, y - a[1] - ey * t, z - a[2] - ez * t);
        if (q < best) { best = q; bs = (i + t) / (P.length - 1); bi = i; }
      }
      if (best > 7) { d = Math.min(d, best - 5); continue; }
      // repère de la palme au point le plus proche : le côté (horizontal) et l'épaisseur (perpendiculaire)
      const a = P[bi], b = P[bi + 1], tx = b[0] - a[0], ty = b[1] - a[1], tz = b[2] - a[2], tl = Math.hypot(tx, ty, tz);
      let sx = -tz, sz = tx; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
      const nx = (ty * sz) / tl, ny = (tz * sx - tx * sz) / tl, nz = (-ty * sx) / tl;
      const t = clamp(((x - a[0]) * tx + (y - a[1]) * ty + (z - a[2]) * tz) / (tl * tl), 0, 1);
      const cx = a[0] + tx * t, cy = a[1] + ty * t, cz = a[2] + tz * t, rx = x - cx, ry = y - cy, rz = z - cz;
      const v = rx * sx + rz * sz, w = rx * nx + ry * ny + rz * nz;
      // largeur : elle s'ouvre, puis s'effile ; les folioles font des dents régulières sur les bords
      const wid = 4.6 * Math.sin(Math.PI * Math.pow(clamp(bs, 0, 1), 0.75)) * (0.78 + 0.22 * Math.cos(bs * F.L * 1.55));
      const fold = 0.35 * Math.abs(v);                // la palme se plie un peu en V le long de la nervure
      const leaf = Math.max(Math.abs(v) - wid, Math.abs(w - fold) - 0.42);
      d = Math.min(d, smin(leaf, best - 0.55, 0.3));
    }
    return d;
  },
  cocos(x, y, z) {
    let d = 1e9;
    for (const c of COCOS) d = Math.min(d, Math.hypot(x - c[0], (y - c[1]) * 1.12, z - c[2]) - 2.1);
    return d;
  },
};
const palmOcc = (x, y, z) => {
  const e = Math.hypot(x - PALM.x, z - PALM.z) - 14;
  return e > 6 ? e : Math.min(palm.base(x, y, z), palm.trunk(x, y, z), palm.cocos(x, y, z));
};

/* ---------- Le panier du berger ---------- */
const BASKET = { x: -80, z: -228, rx: 25, rz: 19, rim: 5.2, rimH: 10.5, front: 4.5, cushion: 2.4 };
// distance (normalisée) au bord de l'ovale
const ovalD = (x, z, rx, rz) => { const ex = (x - BASKET.x) / rx, ez = (z - BASKET.z) / rz, l = Math.hypot(ex, ez); return (l - 1) * Math.min(rx, rz); };
const basket = {
  rim(x, y, z) {                                    // le bord : un gros boudin posé au sol, plus bas du côté de l'entrée (vers la pièce, +z)
    const B = BASKET, ex = (x - B.x) / B.rx, ez = (z - B.z) / B.rz, l = Math.hypot(ex, ez) || 1e-6;
    const g = Math.hypot(ex / B.rx, ez / B.rz) / l, radial = (l - 1) / Math.max(g, 1e-6);     // distance (signée) à l'ovale
    const low = Math.pow(Math.max(0, ez / l), 3);                                           // l'entrée
    const rr = B.rim * (1 - 0.18 * low), h = B.rimH - (B.rimH - B.front) * low, cy = Math.max(h - rr, rr * 0.6), r0 = -rr * 0.3;
    const dy = y - clamp(y, rr * 0.6, cy);
    return smax(Math.hypot(radial - r0, dy) - rr, -y - 0.2, 0.6);
  },
  cushion(x, y, z) {                                // le matelas : un coussin ovale bombé
    const d = ovalD(x, z, BASKET.rx - 2.5, BASKET.rz - 2.5);
    return smax(d, Math.abs(y - BASKET.cushion * 0.5) - BASKET.cushion * 0.5, 1.2);
  },
};
// les jouets dans le panier : un os en peluche, une balle de tennis, un petit canard
// (le long du bord du fond : le berger se couche au milieu, la tête vers l'entrée)
const TOYS_IN = { bone: [BASKET.x - 11, BASKET.cushion + 1.1, BASKET.z - 9.5], ball: [BASKET.x + 3, BASKET.cushion + 2.0, BASKET.z - 10.5], duck: [BASKET.x + 13, BASKET.cushion, BASKET.z - 8.5] };
const toys = {
  bone(x, y, z) {
    const [cx, cy, cz] = TOYS_IN.bone, a = 0.18, c = Math.cos(a), s = Math.sin(a), lx = (x - cx) * c - (z - cz) * s, lz = (x - cx) * s + (z - cz) * c, ly = y - cy;
    let d = capsule(lx, ly, lz, [-4.2, 0, 0], [4.2, 0, 0], 1.0);
    for (const ex of [-4.6, 4.6]) for (const ez of [-1.2, 1.2]) d = smin(d, Math.hypot(lx - ex, ly, lz - ez) - 1.35, 0.6);
    return d;
  },
  ball(x, y, z) { const [cx, cy, cz] = TOYS_IN.ball; return Math.hypot(x - cx, y - cy, z - cz) - 2.0; },
  duck(x, y, z) {
    const [cx, cy, cz] = TOYS_IN.duck, lx = x - cx, ly = y - cy, lz = z - cz;
    let d = Math.hypot(lx / 1.25, (ly - 1.6) / 0.95, lz) - 1.6;                  // le corps
    d = smin(d, Math.hypot(lx - 1.5, ly - 3.6, lz) - 1.05, 0.5);                // la tête
    return smin(d, Math.hypot(lx + 1.9, (ly - 2.2) * 1.5, lz) - 0.55, 0.4);     // la queue
  },
  beak(x, y, z) { const [cx, cy, cz] = TOYS_IN.duck; return Math.hypot((x - cx - 2.65) / 1.5, y - cy - 3.45, (z - cz) / 1.1) - 0.38; },
};
const basketOcc = (x, y, z) => {
  const e = Math.max(Math.abs(x - BASKET.x) - BASKET.rx - 4, Math.abs(z - BASKET.z) - BASKET.rz - 4, y - BASKET.rimH - 1);
  return e > 6 ? e : Math.min(basket.rim(x, y, z), basket.cushion(x, y, z));
};

const COLORS = {
  palmBase: hex('#C9B9A2'), sisal: [0.76, 0.61, 0.40], frond: hex('#5E9B45'), coco: hex('#6B4A2E'),
  rim: hex('#4E6E78'), cushion: hex('#EFE6D6'), bone: hex('#D8C9EE'), ball: hex('#CFE34A'), duck: hex('#F2C230'), beak: hex('#E9772B'),
};

function buildMeubles(occ) {
  const out = [], add = (name, m, color, extra = {}) => out.push({ name, color, ...placed(m), ...extra });
  const o = occ;                                    // (roomOcc contient déjà le palmier et le panier)
  const P = PALM;
  add('palmBase', meshSDF(palm.base, [P.x - P.base - 1, -0.3, P.z - P.base - 1], [P.x + P.base + 1, 2.6, P.z + P.base + 1], 0.3, o), COLORS.palmBase, { fabric: true, pattern: 3 });
  add('palmTrunk', meshSDF(palm.trunk, [P.x - 6, 1.2, P.z - 10], [P.x + 8, P.h + 1.5, P.z + 6], 0.2, o), COLORS.sisal, { pattern: 5 });
  add('palmFronds', meshSDF(palm.fronds, [TOP[0] - 22, TOP[1] - 18, TOP[2] - 22], [TOP[0] + 22, TOP[1] + 9, TOP[2] + 22], 0.24, o), COLORS.frond, { fabric: true });
  add('palmCocos', meshSDF(palm.cocos, [TOP[0] - 5.5, TOP[1] - 5, TOP[2] - 5.5], [TOP[0] + 5.5, TOP[1] + 0.5, TOP[2] + 5.5], 0.15, o), COLORS.coco, { gloss: 0.15 });
  const B = BASKET, lo = [B.x - B.rx - 4, -0.3, B.z - B.rz - 4], hi = [B.x + B.rx + 4, B.rimH + 0.5, B.z + B.rz + 4];
  add('basketRim', meshSDF(basket.rim, lo, hi, 0.4, o), COLORS.rim, { fabric: true, pattern: 3 });
  add('basketCushion', meshSDF(basket.cushion, [B.x - B.rx, -0.3, B.z - B.rz], [B.x + B.rx, B.cushion + 0.5, B.z + B.rz], 0.35, o), COLORS.cushion, { fabric: true });
  const T = TOYS_IN;
  add('toyBone', meshSDF(toys.bone, [T.bone[0] - 8, T.bone[1] - 2.6, T.bone[2] - 8], [T.bone[0] + 8, T.bone[1] + 2.6, T.bone[2] + 8], 0.16, o), COLORS.bone, { fabric: true });
  add('toyBall', meshSDF(toys.ball, [T.ball[0] - 2.4, T.ball[1] - 2.4, T.ball[2] - 2.4], [T.ball[0] + 2.4, T.ball[1] + 2.4, T.ball[2] + 2.4], 0.12, o), COLORS.ball, { fabric: true });
  add('toyDuck', meshSDF(toys.duck, [T.duck[0] - 3, T.duck[1] - 0.3, T.duck[2] - 2.2], [T.duck[0] + 3, T.duck[1] + 5, T.duck[2] + 2.2], 0.12, o), COLORS.duck, { gloss: 0.5 });
  add('toyBeak', meshSDF(toys.beak, [T.duck[0] + 1.8, T.duck[1] + 2.8, T.duck[2] - 0.8], [T.duck[0] + 3.4, T.duck[1] + 4.1, T.duck[2] + 0.8], 0.07, o), COLORS.beak, { gloss: 0.5 });
  return out;
}

// collisions : le tronc est un poteau, le socle une petite marche ; le panier se franchit (matelas = marche basse),
// mais son bord retient les autres (une marche haute : on peut sauter dessus, pas passer à travers)
const MEUBLES_SOLIDS = [
  { ...solid(PALM.x - PALM.base, PALM.x + PALM.base, PALM.z - PALM.base, PALM.z + PALM.base, 2.2), step: true },
  { ...solid(PALM.x - 4.6, PALM.x + 4.6, PALM.z - 5.5, PALM.z + 3.5, PALM.h), palm: true },     // le tronc (le chat y pose la tête en griffant)
  { ...solid(BASKET.x - BASKET.rx + 3, BASKET.x + BASKET.rx - 3, BASKET.z - BASKET.rz + 3, BASKET.z + BASKET.rz - 3, BASKET.cushion), step: true },
  // le bord du panier (fond et côtés ; l'entrée, côté pièce, reste ouverte) : le berger l'ignore quand il va s'y coucher
  { ...solid(BASKET.x - BASKET.rx + 2, BASKET.x + BASKET.rx - 2, BASKET.z - BASKET.rz - 3, BASKET.z - BASKET.rz + 3, BASKET.rimH), basket: true },
  { ...solid(BASKET.x - BASKET.rx - 3, BASKET.x - BASKET.rx + 3, BASKET.z - BASKET.rz + 2, BASKET.z + BASKET.rz - 6, BASKET.rimH - 1), basket: true },
  { ...solid(BASKET.x + BASKET.rx - 3, BASKET.x + BASKET.rx + 3, BASKET.z - BASKET.rz + 2, BASKET.z + BASKET.rz - 6, BASKET.rimH - 1), basket: true },
];

export { PALM, trunkAt, BASKET, TOYS_IN, buildMeubles, palmOcc, basketOcc, MEUBLES_SOLIDS, COLORS as MEUBLES_COLORS };
