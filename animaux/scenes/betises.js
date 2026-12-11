// Le chat qui fait tomber les objets. Sur la tablette de la cheminée, quatre bibelots : une tasse, un petit cadre photo,
// un vase avec sa marguerite, une pelote de laine. Le chat saute sur la tablette, s'assoit devant le premier, vous
// regarde droit dans les yeux (un clignement lent), tapote l'objet deux fois du bout de la patte, vous regarde encore…
// et le pousse dans le vide. Il le suit des yeux jusqu'au sol, sursaute au bruit, puis passe au suivant.
// Les objets tombent pour de vrai : un petit solveur de corps rigides (impulsions aux points de contact, frottement,
// rebond) les fait basculer au bord de la tablette, tournoyer, rebondir sur le marbre de l'âtre, rouler sur le tapis.
// Une fois par terre, on peut les bousculer en passant (chat, berger, humain). On recommence : tout est remis en place.
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { ROOM, toW, dirW, toL, rbox, cylY, capsule, smin, hex } from '../decor/formes.js?v=3a843b11ee';
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const X0 = ROOM.x0;
// la tablette (repère du salon) : le dessus à 46, le bord avant à X0 + 14.5 ; dessous, la moulure puis les jambages
const SHELF = { y: 46, x0: X0 - 1, x1: X0 + 14.5, z0: -93.5, z1: -26.5, lip: 40.2, body: X0 + 12.4 };
const HEARTH = { x1: X0 + 22, z0: -95, z1: -25, y: 1.2 };
const RUG2 = { x0: -196, x1: -128, z0: -104, z1: -16, y: 0.45 };
const LANE = X0 + 11.6;                                       // le chat marche là, devant la pendule et les bougeoirs
const HOME_X = X0 + 10;
const G_OBJ = 480;                                            // la vraie pesanteur (1 unité ≈ 2 cm) : ça tombe vite
const UP = [0, 1, 0], P = dirW(1, 0, 0), LANE_DIR = dirW(0, 0, -1);   // P : vers le salon (on pousse par là)
const W = (x, y, z) => toW(x, y, z);

/* ---------- Les bibelots (repère de l'objet : posé sur y = 0, face vers +x) ---------- */
const COLORS = {
  mug: hex('#6F9FC8'), wood: hex('#8A5A3B'), sky: hex('#9CC7E5'), hill: hex('#7FB069'), sil: hex('#1E1A1A'),
  vase: hex('#2F7F86'), stem: hex('#5E8C4A'), petals: hex('#F5F1E6'), heart: hex('#E8B53A'), yarn: hex('#D2566E'),
};
const mugD = (x, y, z) => {
  let d = Math.max(cylY(x, y, z, 0, 0, 1.55, 0, 4.0, 0.3), -cylY(x, y, z, 0, 0, 1.27, 0.35, 4.6, 0.2));
  const tor = Math.hypot(Math.hypot(y - 2.05, z - 1.75) - 1.0, x) - 0.27;                     // l'anse
  return Math.min(d, Math.max(tor, 1.5 - z));
};
// le cadre : un rectangle de bois, la photo en retrait devant, une béquille derrière
const frameD = (x, y, z) => {
  let d = rbox(x, y, z, -0.35, 0.35, 0, 5.6, -2.3, 2.3, 0.12);
  d = Math.max(d, -rbox(x, y, z, 0.15, 0.6, 0.6, 5.0, -1.75, 1.75, 0.05));
  return Math.min(d, capsule(x, y, z, [-0.3, 3.4, 0], [-2.3, 0.2, 0], 0.22));
};
const hillY = z => 2.3 + 0.35 * Math.sin(z * 1.4 + 0.6);
const photo = (x, y, z) => rbox(x, y, z, 0.08, 0.2, 0.6, 5.0, -1.75, 1.75, 0.02);
const sky = (x, y, z) => Math.max(photo(x, y, z), hillY(z) - y);
const hill = (x, y, z) => Math.max(photo(x, y, z), y - hillY(z));
// sur la photo : la silhouette d'un chat assis sur la colline (le corps, la tête, deux oreilles, la queue)
const seg2 = (z, y, a, b, r) => { const bz = b[0] - a[0], by = b[1] - a[1], h = clamp(((z - a[0]) * bz + (y - a[1]) * by) / (bz * bz + by * by), 0, 1); return Math.hypot(z - a[0] - bz * h, y - a[1] - by * h) - r; };
const sil = (x, y, z) => {
  let d = (Math.hypot((z + 0.15) / 0.42, (y - 2.95) / 0.5) - 1) * 0.42;                           // le corps, assis
  d = Math.min(d, Math.hypot(z - 0.12, y - 3.6) - 0.3);                                            // la tête
  d = Math.min(d, seg2(z, y, [0.0, 3.72], [-0.03, 4.02], 0.08), seg2(z, y, [0.24, 3.72], [0.27, 4.02], 0.08));   // les oreilles
  d = Math.min(d, seg2(z, y, [-0.5, 2.55], [-0.86, 2.68], 0.07), seg2(z, y, [-0.86, 2.68], [-0.84, 3.1], 0.07));  // la queue
  return Math.max(d, Math.abs(x - 0.235) - 0.035);
};
// le vase : un pied, un ventre, un col fin, une lèvre ; une marguerite dedans
const FLOWER = [0.55, 10.5, 0.25], FN = [0.6, 0.8, 0], FU = [0, 0, 1], FV = [0.8, -0.6, 0];
const vaseD = (x, y, z) => {
  const r = Math.hypot(x, z);
  let d = cylY(x, y, z, 0, 0, 1.1, 0, 0.55, 0.15);
  d = smin(d, (Math.hypot(x / 1.85, (y - 2.3) / 2.0, z / 1.85) - 1) * 1.85, 0.4);
  d = smin(d, cylY(x, y, z, 0, 0, 0.62, 3.6, 6.2, 0.1), 0.7);
  d = Math.min(d, Math.hypot(r - 0.72, y - 6.2) - 0.22);
  return Math.max(d, -cylY(x, y, z, 0, 0, 0.45, 5.4, 7, 0.1));
};
const stemD = (x, y, z) => Math.min(capsule(x, y, z, [0, 5.4, 0], [0.32, 8.6, 0.12], 0.12), capsule(x, y, z, [0.32, 8.6, 0.12], FLOWER, 0.11),
  capsule(x, y, z, [0.18, 7.4, 0.08], [1.15, 8.1, 0.35], 0.19));
const petalsD = (x, y, z) => {
  let d = 1e9;
  for (let i = 0; i < 11; i++) {
    const a = i * 2 * Math.PI / 11, c = Math.cos(a), s = Math.sin(a), q = k => FLOWER[k] + (FU[k] * c + FV[k] * s);
    d = Math.min(d, capsule(x, y, z, [q(0) * 0.35 + FLOWER[0] * 0.65, q(1) * 0.35 + FLOWER[1] * 0.65, q(2) * 0.35 + FLOWER[2] * 0.65], [FLOWER[0] + (FU[0] * c + FV[0] * s) * 1.25, FLOWER[1] + (FU[1] * c + FV[1] * s) * 1.25, FLOWER[2] + (FU[2] * c + FV[2] * s) * 1.25], 0.2));
  }
  return Math.max(d, Math.abs((x - FLOWER[0]) * FN[0] + (y - FLOWER[1]) * FN[1] + (z - FLOWER[2]) * FN[2]) - 0.09);
};
const heartD = (x, y, z) => {
  const c = [FLOWER[0] + FN[0] * 0.1, FLOWER[1] + FN[1] * 0.1, FLOWER[2]], u = (x - c[0]) * FN[0] + (y - c[1]) * FN[1], q = [x - c[0] - u * FN[0], y - c[1] - u * FN[1], z - c[2]];
  return (Math.hypot(q[0] / 0.4, q[1] / 0.4, q[2] / 0.4, u / 0.2) - 1) * 0.2;
};
// la pelote : une boule, et les brins enroulés par bandes (trois sens d'enroulement)
const AX = [[1, 0, 0], [0, 0.6, 0.8], [0, 0.8, -0.6]];
const yarnD = (x, y, z) => {
  const yy = y - 2, l = Math.hypot(x, yy, z) || 1e-6;
  let k = 0, m = 1e9;
  for (let i = 0; i < 3; i++) { const v = Math.abs((x * AX[i][0] + yy * AX[i][1] + z * AX[i][2]) / l); if (v < m) { m = v; k = i; } }
  const lat = Math.asin(clamp((x * AX[(k + 1) % 3][0] + yy * AX[(k + 1) % 3][1] + z * AX[(k + 1) % 3][2]) / l, -1, 1));
  return l - 2.0 + 0.075 * (1 - Math.abs(Math.sin(lat * 15)));
};

// chaque bibelot : où il est posé (repère du salon), son cap, son centre de gravité c, ses points d'appui (enveloppe),
// comment il rebondit (e), frotte (mu), roule (rr), et ce qu'on entend quand il touche le sol
const ring = (n, r, y, cx = 0, cz = 0) => Array.from({ length: n }, (_, i) => [cx + r * Math.cos(i * 2 * Math.PI / n), y, cz + r * Math.sin(i * 2 * Math.PI / n)]);
const DEFS = [
  { id: 'mug', z: -43, yaw: 2.1, c: [0, 1.9, 0.15], R: 1.9, e: 0.3, mu: 0.45, rr: 1.4, snd: 'mug', word: 'Cling !', S: 7.6, hc: 2.4, back: 1.55,
    hull: [...ring(8, 1.55, 0), ...ring(8, 1.55, 4.0), [0, 2.05, 3.0], [0, 1.2, 2.6], [0, 2.9, 2.6]] },
  { id: 'frame', z: -50, yaw: 0, c: [-0.3, 2.7, 0], R: 2.4, e: 0.18, mu: 0.5, rr: 3, snd: 'frame', word: 'Clac !', S: 7.9, hc: 4.2, back: 0.6, near: 1.3,
    hull: [[-0.35, 0, -2.3], [0.35, 0, -2.3], [-0.35, 0, 2.3], [0.35, 0, 2.3], [-0.35, 5.6, -2.3], [0.35, 5.6, -2.3], [-0.35, 5.6, 2.3], [0.35, 5.6, 2.3], [-2.4, 0.05, 0.2], [-2.4, 0.05, -0.2]] },
  { id: 'vase', z: -71, yaw: 0.4, c: [0, 2.2, 0], R: 2.6, e: 0.28, mu: 0.45, rr: 1.4, snd: 'pot', word: 'Bong !', S: 7.7, hc: 2.6, back: 1.85,
    hull: [...ring(6, 1.1, 0), ...ring(8, 1.85, 2.3), ...ring(6, 0.95, 6.4), ...ring(6, 1.2, 0, 0, 0).map(p => [FLOWER[0] + FU[0] * p[0] + FV[0] * p[2], FLOWER[1] + FU[1] * p[0] + FV[1] * p[2], FLOWER[2] + FU[2] * p[0] + FV[2] * p[2]])] },
  { id: 'yarn', z: -79, yaw: 0, c: [0, 2, 0], R: 2.0, e: 0.3, mu: 0.8, rr: 3.2, lin: 2.2, snd: 'soft', word: 'Pof.', S: 7.8, hc: 2.2, back: 2.0, sphere: 2.0, hull: [] },
];
const N = DEFS.length;

function buildBetisesProps() {
  const M = (f, lo, hi, h, color, body, extra = {}) => ({ ...meshSDF(f, lo, hi, h), color, body, ...extra });
  return {
    btMug: M(mugD, [-1.9, -0.2, -1.9], [1.9, 4.3, 3.2], 0.1, COLORS.mug, 0, { gloss: 0.75 }),
    btFrame: M(frameD, [-2.7, -0.2, -2.5], [0.55, 5.8, 2.5], 0.09, COLORS.wood, 1, { gloss: 0.3 }),
    btSky: M(sky, [0.0, 0.5, -1.85], [0.3, 5.1, 1.85], 0.06, COLORS.sky, 1, { gloss: 0.5 }),
    btHill: M(hill, [0.0, 0.5, -1.85], [0.3, 3.0, 1.85], 0.06, COLORS.hill, 1, { gloss: 0.5 }),
    btSil: M(sil, [0.15, 2.0, -1.0], [0.32, 4.15, 0.6], 0.04, COLORS.sil, 1, { gloss: 0.5 }),
    btVase: M(vaseD, [-2.1, -0.2, -2.1], [2.1, 6.6, 2.1], 0.1, COLORS.vase, 2, { gloss: 0.85 }),
    btStem: M(stemD, [-0.3, 5.2, -0.3], [1.5, 10.7, 0.7], 0.06, COLORS.stem, 2, { gloss: 0.2 }),
    btPetals: M(petalsD, [-0.6, 9.2, -1.2], [1.7, 11.8, 1.7], 0.05, COLORS.petals, 2, { gloss: 0.2 }),
    btHeart: M(heartD, [0.1, 10.1, -0.3], [1.0, 11.0, 0.8], 0.04, COLORS.heart, 2, { gloss: 0.3 }),
    btYarn: M(yarnD, [-2.2, -0.2, -2.2], [2.2, 4.2, 2.2], 0.08, COLORS.yarn, 3, { fabric: true }),
  };
}

/* ---------- Quaternions et petits vecteurs ---------- */
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qaxis = (ax, a) => { const s = Math.sin(a / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(a / 2)]; };
const qnorm = q => { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; return q.map(v => v / l); };
const qrot = (q, v) => {                                            // v tourné par q
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const TIP = cross(UP, P);                                          // l'axe autour duquel un objet poussé bascule vers le salon

function createBetises({ hopTo, gravity, sfx = null }) {
  const st = { phase: 'idle', t: 0, i: 0, tap: 0, camFree: false, cam: null, fell: 0, flinch: 0, paw: 0, lastWord: -1 };
  const events = [];
  let A = null;
  const go = p => { st.phase = p; st.t = 0; };
  const busy = () => st.phase !== 'idle';
  const say = (txt, at, big = false) => events.push({ txt, at, big });

  // les corps : position du centre de gravité p, orientation q, vitesses v et w
  const bodies = DEFS.map(D => {
    const yawW = Math.atan2(-P[2], P[0]) + D.yaw;
    const q0 = qaxis(UP, yawW), base = W(HOME_X, SHELF.y, D.z), c = qrot(q0, D.c);
    return { D, q0, base, home: [base[0] + c[0], base[1] + c[1], base[2] + c[2]], p: null, q: null, v: [0, 0, 0], w: [0, 0, 0],
      state: 'home', push: 0, rock: 0, rockT: 9, quiet: 0, hits: 0, sndT: 0, pts: D.hull.map(h => [h[0] - D.c[0], h[1] - D.c[1], h[2] - D.c[2]]),
      I: 0.4 * D.R * D.R, M: new Float32Array(16), solid: { x: 0, z: 0, w: 0, d: 0, h: -1e9, y0: 0, bibelot: true } };
  });
  function resetBody(b) { b.p = b.home.slice(); b.q = b.q0.slice(); b.v = [0, 0, 0]; b.w = [0, 0, 0]; b.state = 'home'; b.push = 0; b.rock = 0; b.rockT = 9; b.hits = 0; b.quiet = 0; }
  bodies.forEach(resetBody);
  const allHome = () => bodies.every(b => b.state === 'home' && b.push === 0);

  /* ---------- La physique des bibelots ---------- */
  // la hauteur du sol sous un point (repère du salon) : l'âtre en marbre, le tapis, le parquet
  function floorAt(lx, lz) {
    if (lx < HEARTH.x1 && lz > HEARTH.z0 && lz < HEARTH.z1) return HEARTH.y;
    if (lx > RUG2.x0 && lx < RUG2.x1 && lz > RUG2.z0 && lz < RUG2.z1) return RUG2.y;
    return ROOM.floor;
  }
  // un point d'appui du corps qui entre dans le décor : sa normale et sa profondeur (la tablette, la façade, le sol)
  function contactOf(pw) {
    const l = toL(pw[0], pw[1], pw[2]), lx = l[0], ly = l[1], lz = l[2];
    const inZ = lz > SHELF.z0 && lz < SHELF.z1;
    if (inZ && lx > SHELF.x0 && lx < SHELF.x1 && ly < SHELF.y && ly > SHELF.lip) {            // la tablette : par-dessus, ou par sa tranche
      const up = SHELF.y - ly, fr = SHELF.x1 - lx;
      return up <= fr ? { n: UP, pen: up, rug: false, top: true } : { n: P, pen: fr, rug: false };
    }
    if (inZ && lx < SHELF.body && ly <= SHELF.lip) return { n: P, pen: SHELF.body - lx, rug: false };   // les jambages
    if (lx < X0 + 0.3) return { n: P, pen: X0 + 0.3 - lx, rug: false };                                  // le mur
    const f = floorAt(lx, lz);
    if (ly < f) return { n: UP, pen: f - ly, rug: f === RUG2.y, floor: true, marble: f === HEARTH.y };
    return null;
  }
  // une impulsion au point r (relatif au centre de gravité) : vitesse le long de n annulée (et rebond e), puis frottement
  function impulse(b, r, n, e) {
    const D = b.D, Ii = 1 / b.I;
    const vp = [b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]];
    const vn = dot(vp, n);
    if (vn >= 0) return 0;
    const rn = cross(r, n), kN = 1 + Ii * dot(rn, rn), jn = -(1 + (vn < -10 ? e : 0)) * vn / kN;
    const apply = (dir, j) => { b.v[0] += dir[0] * j; b.v[1] += dir[1] * j; b.v[2] += dir[2] * j; const tq = cross(r, dir); b.w[0] += Ii * tq[0] * j; b.w[1] += Ii * tq[1] * j; b.w[2] += Ii * tq[2] * j; };
    apply(n, jn);
    const v2 = [b.v[0] + b.w[1] * r[2] - b.w[2] * r[1], b.v[1] + b.w[2] * r[0] - b.w[0] * r[2], b.v[2] + b.w[0] * r[1] - b.w[1] * r[0]];
    const vn2 = dot(v2, n), vt = [v2[0] - n[0] * vn2, v2[1] - n[1] * vn2, v2[2] - n[2] * vn2], lt = Math.hypot(vt[0], vt[1], vt[2]);
    if (lt > 1e-5) {
      const t = [vt[0] / lt, vt[1] / lt, vt[2] / lt], rt = cross(r, t), kT = 1 + Ii * dot(rt, rt);
      apply(t, -Math.min(lt / kT, D.mu * jn));
    }
    return -vn;
  }
  function stepBody(b, h, solidAt) {
    const D = b.D;
    b.v[1] -= G_OBJ * h;
    const op = b.p.slice();
    for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * h;
    const wl = Math.hypot(b.w[0], b.w[1], b.w[2]);
    if (wl > 1e-6) b.q = qnorm(qmul(qaxis([b.w[0] / wl, b.w[1] / wl, b.w[2] / wl], wl * h), b.q));
    // un meuble sur le chemin (fauteuil, tapis roulé…) : il rebondit dessus au lieu de le traverser
    if (solidAt && solidAt(b.p[0], b.p[2], b.p[1] - D.R * 0.5)) { b.p[0] = op[0]; b.p[2] = op[2]; b.v[0] *= -0.35; b.v[2] *= -0.35; }
    let touch = false, hard = 0, fl = null;
    const pts = D.sphere ? null : b.pts.map(r => qrot(b.q, r));
    for (let it = 0; it < 2; it++) {
      const cand = D.sphere ? [[0, -D.sphere, 0], [-P[0] * D.sphere, 0, -P[2] * D.sphere]] : pts;
      let push = [0, 0, 0];
      for (const r of cand) {
        const pw = [b.p[0] + r[0], b.p[1] + r[1], b.p[2] + r[2]], C = contactOf(pw);
        if (!C) continue;
        touch = true;
        const e = C.rug ? D.e * 0.55 : C.marble ? D.e * 1.15 : D.e;
        const vn = impulse(b, r, C.n, e);
        if (C.floor && vn > hard) { hard = vn; fl = C; }
        for (let k = 0; k < 3; k++) if (C.n[k] && C.pen * C.n[k] > push[k]) push[k] = C.pen * C.n[k];
      }
      for (let k = 0; k < 3; k++) b.p[k] += push[k] * 0.9;
    }
    if (touch) {                                                    // ça frotte et ça roule de moins en moins
      const k = Math.exp(-h * D.rr), kv = Math.exp(-h * (D.lin || 0.6));
      b.w = b.w.map(v => v * k); b.v[0] *= kv; b.v[2] *= kv;
    }
    return { touch, hard, fl };
  }
  // chaque image : les objets en vol, poussés, ou bousculés ; les sons et les mots à l'impact
  function stepBodies(dt, kick, solidAt) {
    for (const b of bodies) {
      const D = b.D;
      b.rockT += dt;
      if (b.state === 'home' || b.state === 'held') {                // sur la tablette, sous la patte : il suit la poussée, il oscille un peu
        const base = [b.base[0] + P[0] * b.push, b.base[1], b.base[2] + P[2] * b.push];
        const a = b.rock * 0.085 * Math.sin(b.rockT * 24) * Math.exp(-b.rockT * 6.5);
        const qr = qaxis(TIP, a);
        b.q = qmul(qr, b.q0);
        const c = qrot(b.q, D.c);
        b.p = [base[0] + c[0], base[1] + c[1], base[2] + c[2]];
        continue;
      }
      // par terre (ou en train de rouler) : celui qui passe dessus le pousse devant lui (au lieu de le traverser)
      if (kick) for (const k of kick) {
        if (k[3] > b.p[1] + 6 || k[3] < b.p[1] - 10) continue;
        const dx = b.p[0] - k[0], dz = b.p[2] - k[1], d = Math.hypot(dx, dz), m = k[2] + D.R * 0.8;
        if (d >= m || d < 1e-4) continue;
        const ux = dx / d, uz = dz / d, sp = 6 + 0.45 * k[4], along = b.v[0] * ux + b.v[2] * uz;
        b.p[0] += ux * (m - d); b.p[2] += uz * (m - d);
        if (along < sp) { b.v[0] += ux * (sp - along); b.v[2] += uz * (sp - along); }
        if (b.state === 'sleep') {
          b.v[1] = 6; b.w = cross(UP, [ux, 0, uz]).map(v => v * sp / D.R);
          b.state = 'free'; b.quiet = 0;
          if (sfx) sfx(D.snd, 0.3);
        }
      }
      if (b.state === 'sleep') continue;
      // en vol, en train de rouler : petits pas de temps (240 par seconde)
      const n = Math.min(12, Math.ceil(dt * 240)), h = dt / n;
      for (let s = 0; s < n; s++) {
        const r = stepBody(b, h, solidAt);
        b.sndT -= h;
        if (r.hard > 22 && b.sndT <= 0) {                           // le choc : le bruit, et le mot (seulement au premier)
          b.hits++; b.sndT = 0.12;
          if (sfx) sfx(D.snd, clamp(r.hard / 160, 0.25, 1.3) * (r.fl && r.fl.rug ? 0.7 : 1));
          if (b.hits === 1) { say(D.word, [b.p[0], b.p[1] + 8, b.p[2]], true); st.flinch = 1; st.fell++; }
        }
      }
      const still = Math.hypot(...b.v) < 1.3 && Math.hypot(...b.w) < 1.0;
      b.quiet = still ? b.quiet + dt : 0;
      if (b.quiet > 0.4) { b.state = 'sleep'; b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
      if (b.p[1] < -20) resetBody(b);                               // sécurité : passé sous le plancher
    }
    for (const b of bodies) {                                        // la matrice de dessin, et l'obstacle (posé sur la tablette)
      const q = b.q, [x, y, z, w] = q, M = b.M;
      M[0] = 1 - 2 * (y * y + z * z); M[1] = 2 * (x * y + z * w); M[2] = 2 * (x * z - y * w); M[3] = 0;
      M[4] = 2 * (x * y - z * w); M[5] = 1 - 2 * (x * x + z * z); M[6] = 2 * (y * z + x * w); M[7] = 0;
      M[8] = 2 * (x * z + y * w); M[9] = 2 * (y * z - x * w); M[10] = 1 - 2 * (x * x + y * y); M[11] = 0;
      const c = qrot(q, b.D.c);
      M[12] = b.p[0] - c[0]; M[13] = b.p[1] - c[1]; M[14] = b.p[2] - c[2]; M[15] = 1;
      const S = b.solid, onShelf = b.p[1] > SHELF.y && (b.state === 'home' || b.state === 'sleep');
      if (onShelf && !busy()) { S.x = b.p[0]; S.z = b.p[2]; S.w = S.d = b.D.R * 0.75; S.h = b.p[1] + b.D.R; S.y0 = 0; }
      else S.h = -1e9;
    }
  }

  /* ---------- La scène ---------- */
  const T0 = W(X0 + 28, RUG2.y, DEFS[0].z + DEFS[0].S);            // d'où il saute (sur le tapis, face à la cheminée)
  const stopAt = i => W(LANE, SHELF.y, DEFS[i].z + DEFS[i].S);       // où il s'assoit devant le i-ème bibelot
  const DOWN = i => W(X0 + 33, RUG2.y, DEFS[Math.min(i, N - 1)].z + DEFS[Math.min(i, N - 1)].S + 4);
  const yawTo = (k, p) => Math.atan2(-(p[2] - k.z), p[0] - k.x);
  const LANE_YAW = Math.atan2(-LANE_DIR[2], LANE_DIR[0]);
  function turnTo(k, yaw, dt, rate) {
    const d = wrap(yaw - k.yaw), s = Math.sign(d) * Math.min(Math.abs(d), rate * dt);
    k.yaw += s; k.dx = Math.cos(k.yaw); k.dz = -Math.sin(k.yaw);
    return Math.abs(d) < 0.04;
  }
  const onShelf = k => { const l = toL(k.x, k.y, k.z); return k.y > SHELF.y - 1 && l[0] > SHELF.x0 && l[0] < SHELF.x1 + 1 && l[2] > SHELF.z0 && l[2] < SHELF.z1; };
  // devant la cheminée (ou déjà sur la tablette) : on peut lancer la scène
  function near(kit) {
    if (onShelf(kit)) return true;
    const l = toL(kit.x, 0, kit.z);
    return kit.y < 3 && l[0] > X0 + 14 && l[0] < X0 + 52 && l[2] > -97 && l[2] < -23;     // juste devant (les fauteuils ont leur place)
  }
  function start(cat) {
    if (busy()) return false;
    A = cat; st.i = 0; st.tap = 0; st.camFree = false; st.fell = 0; st.flinch = 0; st.lastWord = -1;
    bodies.forEach(resetBody);
    st.cam = [cat.kit.x, cat.kit.y + 10, cat.kit.z];
    A.sitTarget = 0;
    go(onShelf(cat.kit) ? 'walk' : 'toSpot');
    return true;
  }
  function stop() {
    if (!busy()) return;
    for (const b of bodies) if (b.state === 'held') { b.state = 'free'; b.quiet = 0; b.v = [0, 0, 0]; b.w = [0, 0, 0]; }
    if (A) A.sitTarget = 0;
    go('idle'); A = null;
  }
  const cur = () => bodies[Math.min(st.i, N - 1)];
  // la patte : où elle touche l'objet (derrière lui, côté mur, à la bonne hauteur), dans le monde
  function contactW(b) {
    const D = b.D, base = [b.base[0] + P[0] * b.push, b.base[1], b.base[2] + P[2] * b.push];
    const nearK = D.near || 0;
    return [base[0] + UP[0] * D.hc - P[0] * (D.back + 0.55) - LANE_DIR[0] * nearK, base[1] + D.hc, base[2] - P[2] * (D.back + 0.55) - LANE_DIR[2] * nearK];
  }
  const finalPush = b => (SHELF.x1 + 0.35) - toL(b.home[0], b.home[1], b.home[2])[0];
  const TAP = 0.85, TAPS = 2, PUSH = 0.62;

  function update(dt, cat, kick, solidAt) {
    stepBodies(dt, kick, solidAt);
    const o = { lock: false, drive: null, crouch: 0 };
    if (!busy() || cat !== A) return o;
    st.t += dt; o.lock = true;
    st.flinch = Math.max(0, st.flinch - dt * 1.6);
    const k = A.kit;
    // la caméra : de trois quarts depuis le salon, à hauteur de tablette ; elle voit la tablette et le sol en même temps
    const low = st.phase === 'down' || st.phase === 'proud', l = toL(k.x, k.y, k.z), goal = W(X0 + (low ? 24 : 16), low ? 16 : 36, clamp(l[2] + 1, -76, -36));
    const ck = 1 - Math.exp(-dt * 2.2);
    st.cam = st.cam.map((v, i) => v + (goal[i] - v) * ck);
    const b = cur();
    switch (st.phase) {
      case 'toSpot': {                                              // il trotte jusqu'au tapis, face à la cheminée
        if (A.hop) break;
        const dx = T0[0] - k.x, dz = T0[2] - k.z, d = Math.hypot(dx, dz);
        if (d < 2.5 || st.t > 6) { go('aim'); break; }
        o.drive = { dx: dx / d, dz: dz / d, speed: A.sp.run * clamp(d / 30, 0.45, 1) };
        break;
      }
      case 'aim': {                                                 // il mesure son saut, ramassé, l'arrière-train qui frétille
        const L0 = stopAt(0);
        turnTo(k, yawTo(k, L0), dt, 5);
        o.crouch = 0.85 * smooth(st.t / 0.3);
        if (st.t > 0.9) { hopTo(A, L0, gravity, 11); if (sfx) sfx('whoosh'); go('leap'); }
        break;
      }
      case 'leap': if (!A.hop && st.t > 0.1) go('turn'); break;
      case 'turn': if (turnTo(k, LANE_YAW, dt, 4.5) || st.t > 1.2) go('walk'); break;
      case 'walk': {                                                // le long de la tablette, à pas comptés
        const S = stopAt(st.i), dx = S[0] - k.x, dz = S[2] - k.z, d = Math.hypot(dx, dz);
        if (d < 0.7 || st.t > 7) { go('settle'); break; }
        o.drive = { dx: dx / d, dz: dz / d, speed: A.sp.walk * clamp(d / 6, 0.3, 0.85) };
        break;
      }
      case 'settle': if (turnTo(k, LANE_YAW, dt, 3) || st.t > 0.6) { A.sitTarget = 1; go('sit'); } break;
      case 'sit': if (st.t > 0.9) { go('stare'); A.blink = 0.0001; A.blinkDur = 0.9; if (st.i === 0) say('…', [k.x, k.y + 22, k.z]); } break;
      case 'stare': if (st.t > 1.5) { st.tap = 0; go('tap'); } break;
      case 'tap': {                                                 // deux petites tapes : l'objet avance un peu à chaque fois
        const u = st.t / TAP;
        b.state = 'held';
        b.push = 1.15 * (st.tap + smooth((u - 0.42) / 0.22));
        if (u > 0.42 && b.rockT > 0.5 && u < 0.5) { b.rock = 1; b.rockT = 0; if (sfx) sfx('tap'); }
        if (st.t > TAP) { st.tap++; st.t = 0; if (st.tap >= TAPS) { b.push = 1.15 * TAPS; go('stare2'); A.blink = 0.0001; A.blinkDur = 0.6; say(['Tu regardes ?', 'Je peux ?', 'Hmm…', 'Trop tard.'][st.i % 4], [k.x, k.y + 22, k.z]); } }
        break;
      }
      case 'stare2': if (st.t > 1.1) go('push'); break;
      case 'push': {                                                // le grand coup de patte : il glisse au bord… et bascule
        const u = st.t / PUSH, f = finalPush(b);
        if (b.state === 'held') {
          b.push = lerp(1.15 * TAPS, f, smooth((u - 0.42) / 0.3));
          if (u > 0.72) {
            b.state = 'free'; b.quiet = 0;
            b.v = [P[0] * 11 + LANE_DIR[0] * 0.8, 1.5, P[2] * 11 + LANE_DIR[2] * 0.8];
            b.w = TIP.map(v => v * 3.2);
            if (sfx) sfx('whoosh');
          }
        }
        if (st.t > PUSH) go('watch');
        break;
      }
      case 'watch': {                                               // il le suit des yeux jusqu'en bas
        if ((b.state === 'sleep' && st.t > 1.1) || st.t > 3) { st.i++; A.sitTarget = 0; go('rise'); }
        break;
      }
      case 'rise': if (st.t > 0.5) go(st.i < N ? 'walk' : 'aimDown'); break;
      case 'aimDown': {                                             // le travail est fini : il redescend, côté tapis
        const D0 = DOWN(st.i - 1);
        turnTo(k, yawTo(k, D0), dt, 3.5);
        o.crouch = 0.6 * smooth((st.t - 0.4) / 0.3);
        if (st.t > 1.0) { hopTo(A, D0, gravity, 4); go('down'); }
        break;
      }
      case 'down': if (!A.hop && st.t > 0.1) { A.sitTarget = 1; go('proud'); if (st.fell >= N) say('Mission accomplie.', [k.x, k.y + 24, k.z], true); } break;
      case 'proud': if (st.t > 2.6) stop(); break;
    }
    return o;
  }

  // la pose : regarder l'objet, vous regarder, tapoter, pousser, suivre la chute (toCat : un point du monde → repère du chat)
  function pose(gait, cat, J, toCat, eye) {
    if (!busy() || cat !== A) return null;
    const o = { rear: 0, lookAt: null, lookW: 0, wiggle: 0 }, P_ = st.phase, t = st.t, b = cur(), k = A.kit;
    const lift = (i, target, curl) => {                             // une patte avant quitte la tablette et vise un point (repère du chat)
      const f = gait.feet[i], r = J[i][3];
      f.dx = target[0] - r[0]; f.dy = target[1] - r[1]; f.dz = target[2] - r[2];
      f.planted = 0; f.free = true; f.curl = curl; f.wrist = -0.5;
    };
    const objAt = () => toCat([b.p[0], b.p[1] + 0.5, b.p[2]]);
    if (P_ === 'toSpot' || P_ === 'aim') {
      o.lookAt = toCat(stopAt(0)); o.lookW = P_ === 'aim' ? 0.95 : 0.4;
      if (P_ === 'aim') { o.wiggle = 0.11 * Math.sin(t * 16) * smooth(t / 0.3); gait.tail.flick = 0.4 * Math.sin(t * 7); }
      return o;
    }
    if (P_ === 'leap' || P_ === 'down') return o;
    if (P_ === 'stare' || P_ === 'stare2' || P_ === 'proud') {     // le regard droit dans les yeux, à moitié fermés
      o.lookAt = toCat(eye); o.lookW = 0.92;
      o.squint = P_ === 'stare2' ? 0.4 : 0.28;
      if (P_ === 'stare2') o.ears = { back: 0, out: 0.35, turn: 0 };
      gait.tail.flick = 0.35 * Math.sin(t * 4.2);
      if (P_ === 'proud') gait.tail.lift = Math.max(gait.tail.lift || 0, 0.9);
      return o;
    }
    if (P_ === 'aimDown') { o.lookAt = toCat(DOWN(st.i - 1)); o.lookW = 0.9; o.wiggle = 0.08 * Math.sin(t * 15) * smooth((t - 0.4) / 0.3); return o; }
    if (st.i >= N) return o;
    o.lookAt = objAt(); o.lookW = P_ === 'walk' ? 0.55 : 0.95;
    // la patte du côté du mur : elle passe derrière l'objet et le pousse vers le salon
    const wallPt = toCat([k.x - P[0] * 3, k.y, k.z - P[2] * 3]), i = wallPt[2] > 0 ? 0 : 1, side = i === 0 ? 1 : -1;
    const rest = J[i][3];
    if (P_ === 'tap' || P_ === 'push') {
      const C = toCat(contactW(b)), long = P_ === 'push', u = t / (long ? PUSH : TAP);
      const cock = [lerp(rest[0], C[0], 0.55), C[1] + (long ? 5.5 : 3.8), lerp(side * 1.6, C[2], 0.5)];
      const thru = toCat((() => { const c = contactW(b); return [c[0] + P[0] * 1.6, c[1] + 0.8, c[2] + P[2] * 1.6]; })());
      let tg;
      if (u < 0.28) tg = cock.map((c, j) => lerp(j === 2 ? side * 1.6 : rest[j], c, smooth(u / 0.28)));
      else if (u < 0.42) tg = cock.map((c, j) => lerp(c, C[j], smooth((u - 0.28) / 0.14)));
      else if (u < (long ? 0.74 : 0.66)) tg = C;                     // en appui : la patte suit l'objet qu'elle pousse
      else if (long && b.state === 'free') { const e = smooth((u - 0.74) / 0.26); tg = thru.map((c, j) => lerp(c, j === 2 ? side * 1.6 : rest[j], e * e)); }
      else { const e = smooth((u - 0.66) / 0.34); tg = C.map((c, j) => lerp(c, j === 2 ? side * 1.6 : rest[j], e)); }
      if (u < 0.98) lift(i, tg, u > 0.42 && u < 0.7 ? 0.25 : 0.6);
      gait.body.roll += -side * 0.04 * Math.sin(Math.PI * clamp(u, 0, 1));
      return o;
    }
    if (P_ === 'watch') {                                           // il se penche un peu pour le voir tomber ; le bruit le fait sursauter
      o.lookW = 1;
      const f = st.flinch;
      o.ears = { back: 0.55 * f, out: 0.15 + 0.2 * f, turn: 0 };
      o.squint = 0;
      gait.body.pitch = (gait.body.pitch || 0) - 0.08 * smooth(t / 0.3) * (1 - f);
      return o;
    }
    return o;
  }
  function camOf() {
    if (!busy() || st.camFree || !st.cam) return null;
    const E = dirW(0.96, 0, -0.28), low = st.phase === 'down' || st.phase === 'proud';   // de face, un peu du côté où il regarde (entre les deux fauteuils)
    return { tgt: st.cam.slice(), az: Math.atan2(E[0], E[2]), el: low ? 0.2 : 0.15, dist: low ? 105 : 138 };
  }
  return {
    st, events, bodies, start, stop, update, pose, camOf, near, onShelf, allHome,
    solids: bodies.map(b => b.solid),
    matrix: i => bodies[i].M,
    busy, busyFor: X => busy() && X === A,
    get cinematic() { return !!camOf(); },
    get moving() { return bodies.some(b => b.state === 'free' || b.rockT < 1); },
  };
}

export { createBetises, buildBetisesProps };
