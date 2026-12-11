// Le milieu du salon, pour qu'il fasse moins vide : un grand tapis rond tressé (anneaux jute, crème, terracotta, sauge),
// une table basse ronde en chêne (un plateau avec la théière et deux tasses, deux livres, une petite plante grasse,
// des magazines sur l'étagère du bas), deux poufs (l'un tricoté moutarde, l'autre en velours vert sauge),
// un gros coussin de sol à pompons et un panier à jouets (une balle, un poisson en peluche, une canne à plumes).
// Tout est dans le repère du salon (formes.js). On bute contre chaque meuble et on peut sauter dessus ;
// sur la table, la théière et les livres sont eux aussi des obstacles : rien ne se traverse.
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { rbox, cylY, capsule, smin, turn, puff, hex, placed, solid } from './formes.js?v=3a843b11ee';

const MID = { x: -80, z: -98 };                                   // le centre du tapis rond et de la table
const RUG_R = 40;
const TABLE = { x: MID.x, z: MID.z, r: 14, h: 14 };
const POUF1 = { x: -114, z: -72, r: 10, h: 13 };                   // tricoté, moutarde
const POUF2 = { x: -50, z: -66, r: 8.5, h: 11 };                   // velours vert sauge
const CUSHION = { x: -104, z: -142, half: 10, h: 5.2, a: 0.4 };    // le coussin de sol, posé de biais
const TOYBOX = { x: -28, z: -40, r: 8, h: 10 };

const COLORS = {
  oak: hex('#B07C4F'), brass: hex('#C9A45C'), porcelain: hex('#EEF1F2'), book1: hex('#2F5D50'), book2: hex('#C98A2E'),
  pot: hex('#C0673F'), succulent: hex('#7FA86A'), mags: hex('#E4D7E8'),
  pouf1: hex('#D4A23A'), pouf2: hex('#8FA37C'), cushion: hex('#C4704A'), tassel: hex('#E2C27A'),
  wicker: hex('#B98B52'), ball: hex('#D9473F'), fish: hex('#EF8A3A'), wand: hex('#D9C39A'), feathers: hex('#2FB3A8'),
  rug: { jute: hex('#C9AD80'), cream: hex('#ECE2CF'), terra: hex('#B9643E'), sage: hex('#90A47E'), rose: hex('#D39A86') },
};

/* ---------- Les formes ---------- */
const T = TABLE, ts = T.h;                                        // dessus du plateau de la table
const table = (x, y, z) => {
  let d = cylY(x, y, z, T.x, T.z, T.r, ts - 1.4, ts, 0.5);                                         // le plateau
  d = Math.min(d, Math.max(cylY(x, y, z, T.x, T.z, T.r - 1.2, ts - 3.4, ts - 1.2, 0.3), -cylY(x, y, z, T.x, T.z, T.r - 2.4, ts - 4, ts - 0.6, 0)));   // la ceinture
  d = Math.min(d, cylY(x, y, z, T.x, T.z, T.r - 3.2, 3.4, 4.4, 0.4));                               // l'étagère du bas
  for (let i = 0; i < 4; i++) {                                                                    // quatre pieds fuselés, un peu écartés
    const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    d = Math.min(d, capsule(x, y, z, [T.x + c * (T.r - 3.6), ts - 1.6, T.z + s * (T.r - 3.6)], [T.x + c * (T.r - 2), 0.6, T.z + s * (T.r - 2)], 0.95));
  }
  return d;
};
// le plateau de service, en laiton, avec son petit rebord
const TRAY = [T.x - 8.5, T.x + 1.5, T.z - 1.2, T.z + 6.2];
const tray = (x, y, z) => Math.max(rbox(x, y, z, TRAY[0], TRAY[1], ts, ts + 0.9, TRAY[2], TRAY[3], 0.3), -rbox(x, y, z, TRAY[0] + 0.5, TRAY[1] - 0.5, ts + 0.35, ts + 2, TRAY[2] + 0.5, TRAY[3] - 0.5, 0.2));
// la théière (ventrue, bec, anse, bouton du couvercle) et deux tasses sur leurs soucoupes
const TP = [T.x - 4.8, ts + 0.35 + 2.45, T.z + 2.6];
const CUPS = [[T.x - 0.7, T.z + 4.4], [T.x - 0.9, T.z + 0.6]];
const service = (x, y, z) => {
  const dx = x - TP[0], dy = y - TP[1], dz = z - TP[2];
  let d = (Math.hypot(dx, dy / 0.82, dz) - 3) * 0.82;                                             // le ventre
  d = smin(d, cylY(x, y, z, TP[0], TP[2], 1.6, TP[1] + 1.6, TP[1] + 2.7, 0.4), 0.5);              // le couvercle
  d = Math.min(d, Math.hypot(dx, dy - 3.1, dz) - 0.55);                                            // son bouton
  d = smin(d, capsule(x, y, z, [TP[0] + 2.2, TP[1] - 0.4, TP[2]], [TP[0] + 4.4, TP[1] + 1.9, TP[2]], 0.45), 0.6);   // le bec
  const hx = dx + 3.1, hy = dy - 0.3;
  d = Math.min(d, Math.max(Math.hypot(Math.hypot(hx, hy) - 1.5, dz) - 0.38, hx - 0.4));          // l'anse
  for (const [cx, cz] of CUPS) {
    d = Math.min(d, cylY(x, y, z, cx, cz, 1.9, ts + 0.35, ts + 0.65, 0.12));                        // la soucoupe
    d = Math.min(d, Math.max(cylY(x, y, z, cx, cz, 1.25, ts + 0.6, ts + 2.3, 0.25), -cylY(x, y, z, cx, cz, 1.0, ts + 0.95, ts + 3, 0.2)));   // la tasse
    d = Math.min(d, Math.max(Math.hypot(Math.hypot(x - cx - 1.5, y - ts - 1.5) - 0.55, z - cz) - 0.18, cx + 1.2 - x));   // son anse
  }
  return d;
};
// deux livres empilés de travers
const BOOKS = [{ c: [T.x + 6.2, T.z - 4.2], a: 0.25, w: 4.6, l: 3.3, y0: ts, y1: ts + 1.3 }, { c: [T.x + 6.0, T.z - 4.0], a: -0.18, w: 4.0, l: 2.9, y0: ts + 1.3, y1: ts + 2.4 }];
const book = B => (x, y, z) => { const [u, v] = turn(x, z, B.c[0], B.c[1], B.a); return rbox(u, y, v, -B.w, B.w, B.y0, B.y1, -B.l, B.l, 0.15); };
// la petite plante grasse dans son pot de terre cuite
const PL = [T.x + 6.4, T.z + 6.6];
const plantPot = (x, y, z) => Math.max(cylY(x, y, z, PL[0], PL[1], 1.8, ts, ts + 2.5, 0.25), -cylY(x, y, z, PL[0], PL[1], 1.45, ts + 2.1, ts + 3, 0.1));
const succulent = (x, y, z) => {
  let d = 1e9;
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399, r = i < 5 ? 1.5 : 0.8, up = i < 5 ? 0.9 : 1.6, c = Math.cos(a), s = Math.sin(a);
    d = Math.min(d, capsule(x, y, z, [PL[0], ts + 2.2, PL[1]], [PL[0] + c * r, ts + 2.2 + up, PL[1] + s * r], 0.55 - (i < 5 ? 0 : 0.1)));
  }
  return d;
};
// des magazines sur l'étagère du bas
const mags = (x, y, z) => { const [u, v] = turn(x, z, T.x - 2, T.z + 1, 0.3); return Math.min(rbox(u, y, v, -4.2, 4.2, 4.4, 4.9, -3, 3, 0.1), rbox(u - 0.6, y, v + 0.4, -3.8, 3.8, 4.9, 5.3, -2.8, 2.8, 0.1)); };

// le pouf tricoté : un gros cylindre bombé, côtes de tricot en relief, un creux au milieu du dessus
const pouf1 = (x, y, z) => {
  const P = POUF1, dx = x - P.x, dz = z - P.z, a = Math.atan2(dz, dx);
  let d = cylY(x, y, z, P.x, P.z, P.r, 0, P.h, 3.4) + puff(dx, dz, 0, 0, P.r, P.r, 0.8) * (y > P.h - 3 ? 1 : 0);
  d += 0.22 * Math.abs(Math.sin(a * 11)) * Math.min(1, Math.max(0, (P.h - 1 - y) / 2));          // les torsades
  return Math.max(d, -(Math.hypot(dx, y - P.h - 0.6, dz) - 1.4));
};
// le pouf de velours : plus petit, un passepoil autour du dessus
const pouf2 = (x, y, z) => {
  const P = POUF2, dx = x - P.x, dz = z - P.z;
  let d = cylY(x, y, z, P.x, P.z, P.r, 0, P.h, 2.6);
  d = Math.min(d, Math.hypot(Math.hypot(dx, dz) - (P.r - 1.3), y - (P.h - 0.6)) - 0.45);
  return Math.max(d, -(Math.hypot(dx, y - P.h - 0.5, dz) - 0.9));
};
// le coussin de sol : bombé au milieu, capitonné d'un bouton, un pompon à chaque coin
const cushion = (x, y, z) => {
  const C = CUSHION, [u, v] = turn(x, z, C.x, C.z, C.a);
  const d = rbox(u, y, v, -C.half, C.half, 0, C.h - 1.6, -C.half, C.half, 2.2) + puff(u, v, 0, 0, C.half, C.half, 1.6);
  return Math.max(d, -(Math.hypot(u, y - C.h - 0.2, v) - 1.3));
};
const tassels = (x, y, z) => {
  const C = CUSHION, [u, v] = turn(x, z, C.x, C.z, C.a);
  let d = 1e9;
  for (const su of [-1, 1]) for (const sv of [-1, 1]) {
    const cu = su * (C.half + 0.2), cv = sv * (C.half + 0.2);                                    // un pompon de laine rond à chaque coin
    d = Math.min(d, Math.hypot(u - cu, y - 1.5, v - cv) - 1.45);
  }
  return d;
};
// le panier à jouets en osier (creux, un bourrelet au bord), et ce qui dépasse
const TB = TOYBOX;
const wicker = (x, y, z) => {
  let d = Math.max(cylY(x, y, z, TB.x, TB.z, TB.r, 0, TB.h, 0.8), -cylY(x, y, z, TB.x, TB.z, TB.r - 1, 1.2, TB.h + 2, 0.5));
  d = Math.min(d, Math.hypot(Math.hypot(x - TB.x, z - TB.z) - (TB.r - 0.4), y - TB.h) - 0.75);
  return d;
};
const ballT = (x, y, z) => Math.hypot(x - TB.x - 2.2, y - TB.h + 0.3, z - TB.z + 2) - 2.7;
const fish = (x, y, z) => {
  const p = [TB.x - 2.6, TB.h + 1.2, TB.z + 2.4];
  const [u, v] = turn(x, z, p[0], p[2], 0.7), w = y - p[1] - u * 0.6;                             // couché en travers, la queue en l'air
  let d = (Math.hypot(u / 1.9, w / 1.0, v / 0.8) - 1.6) * 0.8;
  d = Math.min(d, Math.max(Math.abs(v) - 0.25, Math.max(-(u + 2.6), u + 4.2, Math.abs(w) - (u + 2.6) * -0.9)));   // la queue
  return d;
};
const WAND = { a: [TB.x - 1.5, 2, TB.z - 2], b: [TB.x - 6, 24, TB.z - 6.5] };
const wand = (x, y, z) => capsule(x, y, z, WAND.a, WAND.b, 0.35);
const feathers = (x, y, z) => {
  let d = 1e9;
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1, e = [WAND.b[0] + Math.cos(a) * 1.6 - 1.2, WAND.b[1] - 3.4, WAND.b[2] + Math.sin(a) * 1.6 - 1.2];
    d = Math.min(d, capsule(x, y, z, WAND.b, e, 0.55) );
  }
  return d;
};

/* ---------- Le tapis rond tressé : des anneaux bombés (un cordon chacun), d'une couleur par groupe ---------- */
const RINGS = (() => {
  const seq = ['jute', 'jute', 'terra', 'cream', 'cream', 'sage', 'jute', 'rose', 'cream', 'terra', 'sage', 'cream', 'jute', 'cream'];
  const out = [], w = RUG_R / seq.length;
  seq.forEach((c, i) => out.push({ c, r1: RUG_R - i * w, r0: Math.max(0, RUG_R - (i + 1) * w) }));
  return out;
})();
function rugMesh(color, occ) {
  const pos = [], nrm = [], ao = [], idx = [];
  const Y = 0.38, Hb = 0.2;
  const vtx = (x, y, z, n) => {
    pos.push(x, y, z); nrm.push(...n);
    let s = 0;
    if (occ) for (const [dd, wt] of [[2, 0.3], [5, 0.3], [10, 0.25], [18, 0.15]]) s += wt * Math.max(0, 1 - occ(x + n[0] * dd, y + n[1] * dd, z + n[2] * dd) / dd);
    ao.push(1 - Math.min(0.75, s * 1.25));
    return pos.length / 3 - 1;
  };
  for (const R of RINGS) {
    if (R.c !== color) continue;
    const NR = 4, seg = Math.max(24, Math.round(R.r1 * 2.6)), base = pos.length / 3;
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      for (let i = 0; i <= NR; i++) {
        const t = i / NR, r = R.r0 + (R.r1 - R.r0) * t, y = Y + Hb * Math.sin(Math.PI * t);
        const dr = Hb * Math.PI / Math.max(0.5, R.r1 - R.r0) * Math.cos(Math.PI * t), L = Math.hypot(dr, 1);
        vtx(MID.x + c * r, y, MID.z + s * r, [-dr * c / L, 1 / L, -dr * s / L]);
      }
    }
    for (let j = 0; j < seg; j++) for (let i = 0; i < NR; i++) {
      const a = base + j * (NR + 1) + i, b = a + NR + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
    if (R.r1 >= RUG_R - 1e-6) {                                     // la tranche du tapis, tout autour
      const b0 = pos.length / 3;
      for (let j = 0; j <= seg; j++) {
        const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        vtx(MID.x + c * RUG_R, Y, MID.z + s * RUG_R, [c, 0, s]); vtx(MID.x + c * RUG_R, 0.02, MID.z + s * RUG_R, [c, 0, s]);
      }
      for (let j = 0; j < seg; j++) { const a = b0 + j * 2; idx.push(a, b0 + (j + 1) * 2, a + 1, a + 1, b0 + (j + 1) * 2, b0 + (j + 1) * 2 + 1); }
    }
  }
  return { pos: new Float32Array(pos), nrm: new Float32Array(nrm), ao: new Float32Array(ao), idx: new Uint32Array(idx) };
}

/* ---------- Ombre douce (occlusion ambiante) : chaque meuble ne compte que près de sa boîte ---------- */
const near = (f, lo, hi) => (x, y, z) => {
  const dx = Math.max(lo[0] - x, 0, x - hi[0]), dy = Math.max(lo[1] - y, 0, y - hi[1]), dz = Math.max(lo[2] - z, 0, z - hi[2]);
  const e = Math.hypot(dx, dy, dz);
  return e > 6 ? e : f(x, y, z);
};
const box = (P, r, h) => [[P.x - r - 1, -0.3, P.z - r - 1], [P.x + r + 1, h + 1, P.z + r + 1]];
const B_TABLE = box(T, T.r, ts), B_P1 = box(POUF1, POUF1.r, POUF1.h), B_P2 = box(POUF2, POUF2.r, POUF2.h);
const B_CUSH = box(CUSHION, CUSHION.half * 1.45 + 2, CUSHION.h), B_TOY = box(TB, TB.r + 3, TB.h + 4);
const OCC = [
  near(table, ...B_TABLE), near(pouf1, ...B_P1), near(pouf2, ...B_P2), near(cushion, ...B_CUSH), near(wicker, ...B_TOY),
];
function milieuOcc(x, y, z) { let d = 1e9; for (const f of OCC) { const v = f(x, y, z); if (v < d) d = v; } return d; }

function buildMilieu(occ) {
  const out = [], add = (name, m, color, extra = {}) => out.push({ name, color, ...placed(m), ...extra });
  const o = occ, M = (f, lo, hi, h) => meshSDF(f, lo, hi, h, o);
  for (const c of Object.keys(COLORS.rug)) add('rugRond_' + c, rugMesh(c, o), COLORS.rug[c], { fabric: true, pattern: 3 });
  add('tableRonde', M(table, ...B_TABLE, 0.25), COLORS.oak, { pattern: 4, gloss: 0.25 });
  add('plateau', M(tray, [TRAY[0] - 0.5, ts - 0.3, TRAY[2] - 0.5], [TRAY[1] + 0.5, ts + 1.3, TRAY[3] + 0.5], 0.12), COLORS.brass, { gloss: 0.6 });
  add('theiere', M(service, [TP[0] - 5, ts + 0.2, T.z - 1.5], [T.x + 1.5, ts + 6.5, T.z + 6.8], 0.1), COLORS.porcelain, { gloss: 0.7 });
  BOOKS.forEach((B, i) => add('livreTable' + i, M(book(B), [B.c[0] - 6, B.y0 - 0.3, B.c[1] - 6], [B.c[0] + 6, B.y1 + 0.3, B.c[1] + 6], 0.12), i ? COLORS.book2 : COLORS.book1, { gloss: 0.15 }));
  add('potPlante', M(plantPot, [PL[0] - 2.2, ts - 0.3, PL[1] - 2.2], [PL[0] + 2.2, ts + 2.8, PL[1] + 2.2], 0.1), COLORS.pot);
  add('plante', M(succulent, [PL[0] - 2.8, ts + 1.4, PL[1] - 2.8], [PL[0] + 2.8, ts + 4.8, PL[1] + 2.8], 0.1), COLORS.succulent, { gloss: 0.2 });
  add('magazines', M(mags, [T.x - 8, 4, T.z - 6], [T.x + 4, 5.6, T.z + 8], 0.12), COLORS.mags, { gloss: 0.3 });
  add('pouf1', M(pouf1, ...B_P1, 0.25), COLORS.pouf1, { fabric: true, pattern: 6 });
  add('pouf2', M(pouf2, ...B_P2, 0.22), COLORS.pouf2, { fabric: true });
  add('coussinSol', M(cushion, ...B_CUSH, 0.25), COLORS.cushion, { fabric: true, pattern: 3 });
  add('pompons', M(tassels, [B_CUSH[0][0], 0, B_CUSH[0][2]], [B_CUSH[1][0], 3.4, B_CUSH[1][2]], 0.12), COLORS.tassel, { fabric: true });
  add('panierJouets', M(wicker, ...B_TOY, 0.22), COLORS.wicker, { pattern: 5 });
  add('balleRouge', M(ballT, [TB.x - 1, TB.h - 3.3, TB.z - 5], [TB.x + 5.2, TB.h + 2.7, TB.z + 1], 0.12), COLORS.ball, { gloss: 0.4 });
  add('poisson', M(fish, [TB.x - 8, TB.h - 2, TB.z - 3], [TB.x + 2.5, TB.h + 5, TB.z + 7], 0.12), COLORS.fish, { fabric: true });
  add('canne', M(wand, [WAND.b[0] - 1, 1.5, WAND.b[2] - 1], [WAND.a[0] + 1, WAND.b[1] + 1, WAND.a[2] + 1], 0.1), COLORS.wand);
  add('plumes', M(feathers, [WAND.b[0] - 4.5, WAND.b[1] - 5, WAND.b[2] - 4.5], [WAND.b[0] + 2.5, WAND.b[1] + 1, WAND.b[2] + 2.5], 0.1), COLORS.feathers, { fabric: true });
  return out;
}

// collisions : la table, et sur son plateau la théière (avec les tasses) et les livres ; les poufs, le coussin, le panier
const MILIEU_SOLIDS = [
  solid(T.x - 11.6, T.x + 11.6, T.z - 11.6, T.z + 11.6, ts),
  solid(TRAY[0], TRAY[1], TRAY[2], TRAY[3], ts + 5.6),
  solid(T.x + 1.8, T.x + 10.6, T.z - 8.4, T.z + 0.2, ts + 2.4),
  solid(PL[0] - 2, PL[0] + 2, PL[1] - 2, PL[1] + 2, ts + 4.5),
  solid(POUF1.x - 8.8, POUF1.x + 8.8, POUF1.z - 8.8, POUF1.z + 8.8, POUF1.h),
  solid(POUF2.x - 7.4, POUF2.x + 7.4, POUF2.z - 7.4, POUF2.z + 7.4, POUF2.h),
  solid(CUSHION.x - 12, CUSHION.x + 12, CUSHION.z - 12, CUSHION.z + 12, CUSHION.h),
  solid(TB.x - 7.4, TB.x + 7.4, TB.z - 7.4, TB.z + 7.4, TB.h + 1.5),
];

export { MID as MILIEU, RUG_R as MILIEU_RUG_R, buildMilieu, milieuOcc, MILIEU_SOLIDS };
