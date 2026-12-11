// Le jardin : un chemin de terre qui part de l'ouverture du salon et s'en va en serpentant sur la pelouse,
// bordé d'arbres. Tout est sculpté par le code, comme le reste :
// - le chemin est un ruban posé à ras de la pelouse ; chaque sommet garde sa place sur la largeur (1 au milieu,
//   0 au bord), que le shader du sol (pattern 8) mêle à du bruit pour un bord irrégulier où l'herbe reprend ;
// - les arbres sont des formes implicites (tronc évasé au pied, branches, houppier en grosses touffes bosselées)
//   transformées en maillage, en trois modèles réutilisés plusieurs fois, tournés et mis à l'échelle.
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { clamp, lerp, vnoise, fbm } from '../../moteur/maths.js?v=3a843b11ee';
import { toW } from './formes.js?v=3a843b11ee';
import { ROOM } from './formes.js?v=3a843b11ee';

/* ---------- Le chemin ---------- */
// ligne médiane (repère monde) : de l'ouverture du salon vers le lointain, en passant près du point de départ
const OPEN = toW((ROOM.x0 + ROOM.x1) / 2, 0, ROOM.z0 + 2);
const PATH_PTS = [
  [OPEN[0] - 6, OPEN[2]], [OPEN[0] + 40, OPEN[2] + 12], [20, -34], [92, 4], [176, 52], [270, 70], [366, 34], [462, -34],
  [578, -66], [706, -44], [840, 24], [980, 70], [1130, 60],
];
const HALF = 19;                     // demi-largeur de la terre battue (le ruban déborde de 9 de chaque côté, pour le fondu dans l'herbe)
const RIM = 9;

// Catmull-Rom : points réguliers le long de la ligne médiane
function samplePath(step = 3) {
  const P = PATH_PTS, out = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
    const L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), n = Math.max(2, Math.ceil(L / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(P[P.length - 1].slice());
  return out;
}
const CENTER = samplePath();

// distance d'un point du monde à la ligne médiane (et abscisse le long du chemin)
function pathDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < CENTER.length - 1; i += 1) {
    const a = CENTER[i], b = CENTER[i + 1], ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez;
    const t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / l2, 0, 1), d = Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t);
    if (d < best) best = d;
  }
  return best;
}

// le ruban : à chaque point, une rangée de sommets en travers ; ao = place sur la largeur (1 au milieu, 0 aux bords)
function buildPath() {
  const pos = [], nrm = [], ao = [], idx = [], NW = 10;
  let s = 0;
  CENTER.forEach((c, i) => {
    const a = CENTER[Math.max(0, i - 1)], b = CENTER[Math.min(CENTER.length - 1, i + 1)];
    let tx = b[0] - a[0], tz = b[1] - a[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    if (i) s += Math.hypot(c[0] - CENTER[i - 1][0], c[1] - CENTER[i - 1][1]);
    // largeur qui varie un peu le long du chemin ; il s'élargit à l'entrée du salon
    const w = HALF * (0.86 + 0.28 * vnoise(s * 0.012, 3.1, 0.7)) + 14 * Math.max(0, 1 - s / 70);
    for (let k = 0; k <= NW; k++) {
      const u = k / NW * 2 - 1, half = w + RIM;                       // de -1 à 1 en travers
      const x = c[0] - tz * u * half, z = c[1] + tx * u * half;
      pos.push(x, 0.09, z); nrm.push(0, 1, 0);
      const edge = clamp((1 - Math.abs(u)) * half / RIM, 0, 1.6) / 1.6;   // 0 au bord du ruban, 1 dès qu'on est dans la terre
      ao.push(edge);
    }
    if (i) for (let k = 0; k < NW; k++) {
      const r0 = (i - 1) * (NW + 1) + k, r1 = i * (NW + 1) + k;
      idx.push(r0, r0 + 1, r1, r0 + 1, r1 + 1, r1);          // tournés vers le ciel
    }
  });
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), ao: new Float32Array(ao), idx: new Uint32Array(idx) };
}

/* ---------- Les arbres ---------- */
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
// cône arrondi entre deux sphères (rayons ra en a, rb en b)
function rcone(px, py, pz, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = px - a[0], qy = py - a[1], qz = pz - a[2];
  const l2 = bx * bx + by * by + bz * bz, h = clamp((qx * bx + qy * by + qz * bz) / l2, 0, 1);
  return Math.hypot(qx - bx * h, qy - by * h, qz - bz * h) - lerp(ra, rb, h);
}
const rnd = i => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// Un modèle d'arbre : tronc (évasé au pied, un peu penché), branches maîtresses, touffes du houppier.
function treeModel(seed) {
  const H = 120 + 40 * rnd(seed), lean = [8 * (rnd(seed + 1) - 0.5), 0, 8 * (rnd(seed + 2) - 0.5)];
  const top = [lean[0], H, lean[2]];
  const branches = [], blobs = [];
  const nb = 4 + Math.floor(rnd(seed + 3) * 3);
  for (let i = 0; i < nb; i++) {
    const a = i / nb * Math.PI * 2 + rnd(seed + 10 + i) * 0.9, y0 = H * (0.62 + 0.3 * rnd(seed + 20 + i));
    const L = 46 + 26 * rnd(seed + 30 + i), up = 0.55 + 0.35 * rnd(seed + 40 + i);
    const o = [lean[0] * y0 / H, y0, lean[2] * y0 / H], e = [o[0] + Math.cos(a) * L, y0 + L * up, o[2] + Math.sin(a) * L];
    branches.push([o, e]);
    blobs.push([e[0], e[1] + 8, e[2], 30 + 12 * rnd(seed + 50 + i)]);
  }
  blobs.push([top[0], top[1] + 34, top[2], 46 + 10 * rnd(seed + 60)]);
  for (let i = 0; i < 5; i++) {                                        // touffes de remplissage, entre les branches
    const a = rnd(seed + 70 + i) * Math.PI * 2, r = 30 + 20 * rnd(seed + 80 + i);
    blobs.push([top[0] + Math.cos(a) * r, top[1] + 4 + 36 * rnd(seed + 90 + i), top[2] + Math.sin(a) * r, 28 + 10 * rnd(seed + 100 + i)]);
  }
  const wood = (x, y, z) => {
    const flare = 5 * Math.exp(-y / 9);                                // le pied s'évase en racines
    const roots = 1.6 * Math.max(0, Math.sin(Math.atan2(z, x) * 5 + seed)) * Math.exp(-y / 6);
    let d = rcone(x, y, z, [0, -2, 0], top, 8.5 + flare + roots, 4.0);
    for (const [o, e] of branches) d = smin(d, rcone(x, y, z, o, e, 3.6, 1.3), 4);
    // écorce : de légers sillons verticaux
    return d - 0.35 * Math.sin(Math.atan2(z - lean[0] * y / H, x - lean[0] * y / H) * 14 + 0.05 * y);
  };
  const leaves = (x, y, z) => {
    let d = 1e9;
    for (const [cx, cy, cz, r] of blobs) d = smin(d, Math.hypot(x - cx, (y - cy) * 1.12, z - cz) - r, 16);
    if (d > 16) return d;
    // touffes bosselées : un gros relief et un grain de feuillage
    return d - 9 * (fbm(x * 0.03 + seed, y * 0.03, z * 0.03) - 0.45) - 2.6 * (vnoise(x * 0.16, y * 0.16 + seed, z * 0.16) - 0.5);
  };
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const [cx, cy, cz, r] of blobs) { lo = [Math.min(lo[0], cx - r - 22), Math.min(lo[1], cy - r - 22), Math.min(lo[2], cz - r - 22)]; hi = [Math.max(hi[0], cx + r + 22), Math.max(hi[1], cy + r + 22), Math.max(hi[2], cz + r + 22)]; }
  let wlo = [-16, -3, -16], whi = [16, H + 4, 16];
  for (const [o, e] of branches) for (const p of [o, e]) { wlo = [Math.min(wlo[0], p[0] - 6), wlo[1], Math.min(wlo[2], p[2] - 6)]; whi = [Math.max(whi[0], p[0] + 6), Math.max(whi[1], p[1] + 6), Math.max(whi[2], p[2] + 6)]; }
  return { wood, leaves, lo, hi, wlo, whi, H, lean, blobs, branches };
}

// les arbres le long du chemin : peu nombreux mais grands (cinq à six fois la taille de l'humain), alternés de part et d'autre,
// le tronc assez loin de la terre battue pour que le houppier seul s'avance au-dessus du chemin
const TREE_K = 2.3;                  // échelle commune des arbres (les modèles sont sculptés petits, à la taille d'un arbuste)
function placeTrees() {
  const out = [];
  let s = 0, next = 120, side = 1, n = 0;
  for (let i = 1; i < CENTER.length; i++) {
    const a = CENTER[i - 1], b = CENTER[i];
    s += Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s < next) continue;
    const tx = (b[0] - a[0]), tz = (b[1] - a[1]), tl = Math.hypot(tx, tz) || 1;
    const off = HALF + 96 + 70 * rnd(n * 3.1), x = b[0] - tz / tl * off * side, z = b[1] + tx / tl * off * side;
    // pas d'arbre devant le salon, ni sur le point de départ, ni dans la clairière du punching-ball
    const nearRoom = x < OPEN[0] + 170, nearStart = Math.hypot(x, z) < 170, nearBag = Math.hypot(x - BOIS.bag.x, z - BOIS.bag.z) < 170;
    if (!nearRoom && !nearStart && !nearBag) out.push({ x, z, model: n % 3, yaw: rnd(n * 7.7) * Math.PI * 2, k: TREE_K * (0.85 + 0.3 * rnd(n * 5.3)) });
    // de temps en temps un second arbre bien plus loin, pour la profondeur
    if (rnd(n * 9.1) > 0.62 && !nearRoom) {
      const off2 = off + 260 + 140 * rnd(n * 2.3), x2 = b[0] - tz / tl * off2 * side, z2 = b[1] + tx / tl * off2 * side;
      if (Math.hypot(x2, z2) > 200 && Math.hypot(x2 - BOIS.bag.x, z2 - BOIS.bag.z) > 200) out.push({ x: x2, z: z2, model: (n + 1) % 3, yaw: rnd(n * 4.4) * Math.PI * 2, k: TREE_K * (0.95 + 0.35 * rnd(n * 6.1)) });
    }
    side = -side; n++; next = s + 190 + 110 * rnd(n * 1.7);
  }
  // quelques grands arbres autour du départ, à distance du salon, pour que la pelouse ne soit pas nue
  for (const [x, z, m] of [[-40, 330, 1], [230, 300, 2], [150, -330, 0], [-150, -470, 1]]) out.push({ x, z, model: m, yaw: rnd(x + z) * 6.28, k: TREE_K * (1 + 0.2 * rnd(x * 0.3)) });
  // la clairière du punching-ball, au fond des bois, loin du chemin : quelques grands arbres l'entourent
  for (const [x, z, m, k] of BOIS.trees) out.push({ x, z, model: m, yaw: rnd(x * 0.7 + z) * 6.28, k: TREE_K * k });
  return out;
}
// le punching-ball (activites.js) : sa place, et les arbres ajoutés autour de lui (assez loin pour que la caméra tourne autour)
const BOIS = { bag: { x: 795, z: -165 }, trees: [[615, -215, 0, 1.0], [785, -375, 2, 0.95], [975, -265, 0, 1.05], [985, -60, 1, 1.0]] };
const TREES = placeTrees();
const MODELS = [treeModel(1), treeModel(7), treeModel(13)];

// maillages (au chargement) : trois modèles, chacun en écorce et feuillage
function buildGarden(report = () => {}) {
  const path = buildPath();
  const models = MODELS.map((M, i) => {
    const occ = (x, y, z) => Math.min(M.wood(x, y, z), M.leaves(x, y, z), y);
    const wood = meshSDF(M.wood, M.wlo, M.whi, 1.3, occ);
    report((i + 0.5) / 3);
    const leaves = meshSDF(M.leaves, M.lo, M.hi, 2.6, occ);
    report((i + 1) / 3);
    return { wood, leaves };
  });
  return { path, models };
}

// collisions : chaque tronc est un poteau (on bute contre, on ne monte pas dessus)
const GARDEN_SOLIDS = TREES.map(T => ({ x: T.x, z: T.z, w: 9.5 * T.k, d: 9.5 * T.k, h: 900, trunk: true }));

// Pour les balles et les pompons (contacts.js) : chaque arbre en repère monde, son tronc (un poteau qui s'évase au pied,
// jusqu'aux premières branches), ses branches (des bâtons) et son feuillage (des boules : on s'y enfonce un peu, freiné).
const TREE_SHAPES = TREES.map(T => {
  const M = MODELS[T.model], c = Math.cos(T.yaw), s = Math.sin(T.yaw), k = T.k;
  const w = p => [T.x + k * (c * p[0] + s * p[2]), k * p[1], T.z + k * (-s * p[0] + c * p[2])];
  const low = Math.min(...M.branches.map(b => b[0][1]));
  return {
    x: T.x, z: T.z, k, H: M.H * k, low: low * k,
    lean: [k * (c * M.lean[0] + s * M.lean[2]) / M.H, k * (-s * M.lean[0] + c * M.lean[2]) / M.H],   // décalage du tronc par unité de hauteur
    trunkR: y => k * (8.5 - 4.5 * (y / k) / M.H + 5 * Math.exp(-(y / k) / 9)),
    branches: M.branches.map(([o, e]) => [w(o), w(e), 2.4 * k]),
    blobs: M.blobs.map(([x, y, z, r]) => { const q = w([x, y, z]); return [q[0], q[1], q[2], r * k * 0.92]; }),
    reach: 140 * k,
  };
});

const COLORS = { dirt: [0.43, 0.32, 0.22], bark: [0.33, 0.27, 0.22], leaves: [[0.26, 0.43, 0.17], [0.31, 0.47, 0.18], [0.22, 0.38, 0.17]] };

export { PATH_PTS, CENTER, HALF, pathDist, BOIS, TREES, TREE_SHAPES, buildGarden, GARDEN_SOLIDS, COLORS as GARDEN_COLORS };
