// Contacts d'une petite boule (le pompon, la balle du berger) avec le monde, à chaque pas de calcul :
// - le sol ;
// - les meubles et le salon (boîtes : dessus, dessous et côtés ; les plateformes de l'arbre à chat ont une épaisseur) ;
// - les arbres du jardin : le tronc rond qui s'évase au pied, les branches, et le feuillage où la balle s'enfonce, freinée ;
// - des corps qui bougent (la tête, le poitrail, les pattes du chat...) : des sphères avec leur vitesse.
// La boule est repoussée hors de ce qu'elle touche, sa vitesse rebondit (e) et glisse en frottant (mu).
import { CORNER_SOLIDS } from './salon.js?v=bcd1dee125';
import { TREE_SHAPES } from './jardin.js?v=bcd1dee125';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// réponse à un contact : n normale (unitaire, vers la boule), pen enfoncement, vb vitesse de l'objet touché
function respond(p, v, n, pen, e, mu, vb) {
  for (let k = 0; k < 3; k++) p[k] += n[k] * pen;
  const rv = vb ? [v[0] - vb[0], v[1] - vb[1], v[2] - vb[2]] : v;
  const vn = rv[0] * n[0] + rv[1] * n[1] + rv[2] * n[2];
  if (vn >= 0) return;
  for (let k = 0; k < 3; k++) {
    const t = rv[k] - vn * n[k];                               // part tangente : elle frotte
    v[k] = (vb ? vb[k] : 0) + t * (1 - mu) - e * vn * n[k];
  }
}

// une boîte alignée sur les axes du monde : { x, z, w, d, h, y0 }
function box(p, v, r, b, e, mu) {
  const y0 = b.y0 || 0, y1 = b.h;
  const cx = clamp(p[0], b.x - b.w, b.x + b.w), cy = clamp(p[1], y0, y1), cz = clamp(p[2], b.z - b.d, b.z + b.d);
  const dx = p[0] - cx, dy = p[1] - cy, dz = p[2] - cz, d = Math.hypot(dx, dy, dz);
  if (d >= r) return false;
  if (d > 1e-5) { respond(p, v, [dx / d, dy / d, dz / d], r - d, e, mu); return true; }
  // le centre est entré dans la boîte : on la fait sortir par la face la plus proche
  const f = [[b.w - (p[0] - b.x), [1, 0, 0]], [b.w + (p[0] - b.x), [-1, 0, 0]], [y1 - p[1], [0, 1, 0]], [p[1] - y0, [0, -1, 0]], [b.d - (p[2] - b.z), [0, 0, 1]], [b.d + (p[2] - b.z), [0, 0, -1]]];
  let best = f[0];
  for (const q of f) if (q[0] < best[0]) best = q;
  respond(p, v, best[1], best[0] + r, e, mu);
  return true;
}

// segment [a, b] de rayon rs (une branche, une patte)
function stick(p, v, r, a, b, rs, e, mu, vb) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const t = clamp((ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / (ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1), 0, 1);
  const q = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
  const dx = p[0] - q[0], dy = p[1] - q[1], dz = p[2] - q[2], d = Math.hypot(dx, dy, dz), R = r + rs;
  if (d >= R || d < 1e-5) return false;
  respond(p, v, [dx / d, dy / d, dz / d], R - d, e, mu, vb);
  return true;
}

function sphere(p, v, r, c, rs, e, mu, vb) {
  const dx = p[0] - c[0], dy = p[1] - c[1], dz = p[2] - c[2], d = Math.hypot(dx, dy, dz), R = r + rs;
  if (d >= R) return false;
  const n = d > 1e-5 ? [dx / d, dy / d, dz / d] : [0, 1, 0];
  respond(p, v, n, R - d, e, mu, vb);
  return true;
}

function tree(p, v, r, T, e, mu) {
  const ex = p[0] - T.x, ez = p[2] - T.z;
  if (Math.abs(ex) > T.reach || Math.abs(ez) > T.reach || p[1] > T.H + 120 * T.k) return false;
  let hit = false;
  // tronc : poteau rond, un peu penché, jusqu'aux premières branches
  if (p[1] < T.low + r) {
    const y = Math.max(0, p[1]), ax = T.x + T.lean[0] * y, az = T.z + T.lean[1] * y;
    const dx = p[0] - ax, dz = p[2] - az, d = Math.hypot(dx, dz), R = T.trunkR(y) + r;
    if (d < R && d > 1e-5) { respond(p, v, [dx / d, 0, dz / d], R - d, e, mu); hit = true; }
  }
  if (p[1] > T.low - 20 * T.k) {
    for (const [a, b, rs] of T.branches) if (stick(p, v, r, a, b, rs, e, mu)) hit = true;
    // feuillage : la balle s'y enfonce un peu et perd presque toute sa vitesse (les feuilles l'amortissent)
    for (const [cx, cy, cz, rb] of T.blobs) {
      const dx = p[0] - cx, dy = (p[1] - cy) * 1.12, dz = p[2] - cz, d = Math.hypot(dx, dy, dz);
      if (d < rb + r) {
        const n = [dx / (d || 1), dy / (d || 1), dz / (d || 1)], vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
        const pen = Math.min(rb + r - d, 1.5);                    // on ne la recrache pas d'un coup
        for (let k = 0; k < 3; k++) { p[k] += n[k] * pen * 0.5; v[k] *= 0.9; if (vn < 0) v[k] -= 0.7 * vn * n[k]; }
        hit = true;
      }
    }
  }
  return hit;
}

// Les contacts du monde fixe pour une boule (p, v modifiés sur place), plus des corps mobiles :
// bodies : [{ c, r, v }] (sphères) ou [{ a, b, r, v }] (bâtons, par exemple une patte) ; opt : { e, mu, floor }
const ROOM_BOXES = CORNER_SOLIDS;
function collideBall(p, v, r, bodies = [], opt = {}) {
  const e = opt.e ?? 0.4, mu = opt.mu ?? 0.25;
  let hit = false;
  for (const b of ROOM_BOXES) if (box(p, v, r, b, e, mu)) hit = true;
  for (const T of TREE_SHAPES) if (tree(p, v, r, T, e, mu)) hit = true;
  for (const B of bodies) {
    if (B.c ? sphere(p, v, r, B.c, B.r, B.e ?? 0.3, B.mu ?? 0.4, B.v) : stick(p, v, r, B.a, B.b, B.r, B.e ?? 0.3, B.mu ?? 0.4, B.v)) { hit = true; if (B.onHit) B.onHit(); }
  }
  return hit;
}

export { collideBall };
