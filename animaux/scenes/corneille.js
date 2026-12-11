// La corneille noire du jardin : elle picore dans l'herbe à petits sauts, se perche sur la potence du punching-ball,
// croasse, s'envole quand quelqu'un approche (le chat qui la guette, le berger qui court), plane en grands cercles
// au-dessus des arbres, puis revient se poser (ailes en avant, pattes tendues).
// Le corps, la tête, les deux ailes et les pattes sont des maillages séparés (formes implicites), posés à chaque image.
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { smin, capsule } from '../decor/formes.js?v=3a843b11ee';

const TAU = Math.PI * 2;
const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const smax = (a, b, k) => -smin(-a, -b, k);

/* ---------- les formes (repère de l'oiseau : x vers l'avant, y vers le haut, z vers la droite) ---------- */
// une corneille mesure environ 45 cm du bec à la queue, 90 cm d'envergure (le berger fait 35 unités du museau à la queue) :
// ici 22,6 unités du bout du bec au bout de la queue, posée à l'échelle 0,78
const NECK = [4.4, 1.6, 0];                          // pivot de la tête
const GAPE = [6.3, 1.0, 0];                          // pivot de la mandibule (le bec s'ouvre pour croasser)
const SHOULDER = [1.7, 1.55, 2.2];                   // pivot de l'aile droite (la gauche est son reflet)
const WRIST = [2.3, 0, 6.6];                         // le poignet, dans le repère de l'aile (l'envergure le long de +z)
const HIP = [-0.1, -1.6, 1.05];                      // pivot de la patte droite
const TAILP = [-3.4, -0.1, 0];                       // pivot de la queue
const LEG = 4.2;                                     // de la hanche au dessous des doigts
const ell = (x, y, z, a, b, c) => (Math.hypot(x / a, y / b, z / c) - 1) * Math.min(a, b, c);
// une forme plate à bords arrondis : contour d2 (dans le plan de l'aile), demi-épaisseur dy
const slab = (d2, dy, r = 0.06) => Math.min(Math.max(d2, dy), 0) + Math.hypot(Math.max(d2, 0), Math.max(dy, 0)) - r;
// cône arrondi d'un rayon à l'autre
function rcap(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], qx = x - a[0], qy = y - a[1], qz = z - a[2];
  const h = clamp((qx * bx + qy * by + qz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(qx - bx * h, qy - by * h, qz - bz * h) - lerp(ra, rb, h);
}

/* ---------- les plumes ----------
   Les plumes de couverture se recouvrent comme des tuiles, le bout tourné vers la queue (-u) : rangées tous les P,
   décalées d'une demi-largeur W d'une rangée à l'autre. Pour un point (u, v) : la plume du dessus (la plus en avant
   de celles qui le couvrent) donne la hauteur, plus forte vers son bout (le bout se soulève un peu), et la plume
   juste devant jette une ombre fine derrière son bord. Renvoie [hauteur 0..1, distance au bord de la plume de devant]. */
function plumes(u, v, P, W) {
  const r0 = Math.floor(u / P);
  let a = null, b = null, cover = 9;                       // a : la plume du dessus, b : celle juste dessous
  const C = [];
  for (let r = r0 - 1; r <= r0 + 2; r++) {
    const off = (r & 1) ? W * 0.5 : 0, k0 = Math.round((v - off) / W);
    for (let k = k0 - 1; k <= k0 + 1; k++) {
      const cu = (r + 0.5) * P, cv = k * W + off;
      // un peu d'irrégularité (toutes les plumes ne sont pas pareilles), fixe pour chaque plume
      const j = Math.sin(r * 12.9898 + k * 78.233) * 43758.5453, jr = j - Math.floor(j);
      C.push([cu, Math.hypot((u - cu) / (P * (0.9 + 0.14 * jr)), (v - cv) / (W * 0.6))]);
    }
  }
  for (const q of C) if (q[1] < 1) { if (!a || q[0] > a[0]) { b = a; a = q; } else if (!b || q[0] > b[0]) b = q; }
  if (!a) return [0.5, 9];
  for (const q of C) if (q[0] > a[0]) cover = Math.min(cover, q[1] - 1);
  const ha = 0.3 + 0.7 * a[1], hb = b ? 0.3 + 0.7 * b[1] : 0.3;
  return [lerp(ha, hb, smooth((a[1] - 0.86) / 0.14)), cover];   // au bord, la plume rejoint en douceur celle de dessous
}
// l'ombre fine sous le bout d'une plume (pour l'éclairage des sommets)
const plumeAO = cover => 1 - 0.38 * Math.exp(-Math.max(0, cover) * 7);
// le corps : u le long du corps, v autour (symétrique gauche-droite), au centre de la section
const bodyYc = x => lerp(0.15, -0.2, smooth((x + 4.5) / 9));
const bodyUV = (x, y, z) => [x, Math.atan2(Math.abs(z), -(y - bodyYc(x))) * 2.1];
const headUV = (x, y, z) => [x, Math.atan2(Math.abs(z), -(y - 1.85)) * 1.35];
const BODY_P = [0.82, 0.86, 0.075], HEAD_P = [0.5, 0.5, 0.04];   // longueur, largeur, relief des plumes
// la queue : douze rectrices en éventail depuis sa base, les deux du milieu dessus, chacune recouvre un peu sa voisine
// vers l'extérieur ; une tige (rachis) au milieu de chacune. Renvoie [relief, ombre].
const TAIL_DA = 0.066;
function rectrices(x, y, z) {
  const lx = -(x - TAILP[0]) + 1.2, a = Math.atan2(z, Math.max(lx, 0.3)), n = a / TAIL_DA, i = Math.floor(n), f = n - i;
  const out = Math.abs(i + 0.5) - 0.5;                                   // rang depuis le milieu
  const g = a >= 0 ? f : 1 - f;                                          // de l'intérieur (0) vers l'extérieur (1) : le bord extérieur repose sur la voisine
  const step = 0.045 * g - 0.03 * out, rachis = 0.035 * Math.exp(-(((f - 0.5) / 0.09) ** 2));
  return [step + rachis, 1 - 0.3 * Math.exp(-g * 14) * smooth((lx - 1.6) / 1.5)];
}

function body(x, y, z) {
  // le tronc : un œuf, le poitrail plus fort que le dos ; le cou épais, les plumes hérissées de la gorge, les « culottes » des cuisses
  const t = smooth((x + 4.5) / 9), ry = lerp(1.85, 2.65, t), rz = lerp(1.7, 2.4, t), yc = lerp(0.15, -0.2, t);
  let d = (Math.hypot(x / 4.8, (y - yc) / ry, z / rz) - 1) * Math.min(ry, rz) * 0.9;
  d = smin(d, capsule(x, y, z, [2.2, 0.5, 0], [4.7, 1.75, 0], 1.65), 1.3);
  d = smin(d, ell(x - 4.3, y - 0.45, z, 1.5, 1.15, 1.2), 0.8);
  for (const s of [-1, 1]) d = smin(d, ell(x + 0.1, y + 1.7, z - s * 1.05, 1.25, 1.0, 0.8), 0.6);
  // la gorge hérissée : des plumes pointues qui pendent sous le bec (comme chez toutes les corneilles)
  for (const [zz, dx] of [[0, 0], [0.55, -0.2], [-0.55, -0.2], [1.0, -0.5], [-1.0, -0.5]]) d = smin(d, rcap(x, y, z, [5.0 + dx, 0.9, zz * 0.8], [4.35 + dx, -0.55, zz], 0.42, 0.08), 0.35);
  if (d > 0.6) return d;
  const [u, v] = bodyUV(x, y, z), [h] = plumes(u, v, BODY_P[0], BODY_P[1]);
  return d - BODY_P[2] * h * smooth((x + 4.8) / 0.8);
}
// le bec : fort, le dessus (culmen) courbé vers le bas au bout ; la commissure sépare le haut (avec la tête) et la mandibule
const beakAt = x => { const u = clamp((x - 6.6) / 3.9, 0, 1); const cy = 1.8 - 0.1 * u - 0.5 * u * u * u, hh = 0.95 * Math.pow(1 - u, 0.8) + 0.05; return [u, cy, hh, 0.72 * Math.pow(1 - u, 0.75) + 0.04]; };
const gapeY = x => { const [, cy, hh] = beakAt(x); return cy - 0.45 * hh; };
function beak(x, y, z) { const [, cy, hh, hw] = beakAt(x); return Math.max((Math.hypot((y - cy) / hh, z / hw) - 1) * Math.min(hh, hw), 5.8 - x, x - 10.5); }
function head(x, y, z) {
  // le crâne : allongé, le dessus plat qui file en pente douce jusqu'au bout du bec (le profil de la corneille),
  // les joues plates, une petite arête au-dessus de l'œil, la nuque qui descend en pente vers le dos
  let d = ell(x - 5.35, y - 1.85, z, 2.05, 1.5, 1.32);
  d = smax(d, y - (2.98 - 0.17 * (x - 5.0)), 0.4);                                     // le dessus du crâne, plat
  d = smax(d, Math.abs(z) - (1.14 - 0.1 * (x - 5.4)), 0.35);                           // les joues, plates
  d = smax(d, -(x - 3.55) * 0.55 + (y - 2.2) * 0.35, 0.5);                             // l'arrière : la nuque en pente
  d = smin(d, ell(x - 6.1, y - 2.62, Math.abs(z) - 0.78, 0.75, 0.2, 0.3), 0.3);         // l'arête du sourcil
  d = smin(d, ell(x - 7.0, y - 2.2, z, 1.15, 0.58, 0.64), 0.45);                        // les plumes raides sur les narines
  if (d < 0.5 && x < 6.9) { const [u, v] = headUV(x, y, z), [h] = plumes(u, v, HEAD_P[0], HEAD_P[1]); d -= HEAD_P[2] * h * smooth((6.9 - x) / 0.6); }
  return smin(d, Math.max(beak(x, y, z), gapeY(x) - y), 0.3);                         // le haut du bec (sous la commissure : la mandibule)
}
function jaw(x, y, z) { return Math.max(beak(x, y, z), y - gapeY(x), x - 10.1, 6.0 - x); }
function eyes(x, y, z) { return Math.hypot(x - 6.15, y - 2.25, Math.abs(z) - 0.93) - 0.3; }
function tail(x, y, z) {                                    // en éventail, le bout arrondi ; s'ouvre en vol
  const lx = x - TAILP[0], ly = y - TAILP[1], s = clamp(-lx / 7.8, 0, 1), hw = lerp(0.95, 2.15, Math.sqrt(s));
  const endX = -7.8 - 0.9 * Math.sqrt(Math.max(0, 1 - (z / 2.15) ** 2)) + 0.12 * Math.abs(Math.sin(z * 2.9));   // le bout festonné des rectrices
  const yc = -0.3 * s + 0.12 * (1 - (z / hw) ** 2) * (1 - s);                                                  // le dessus un peu bombé
  const [rel] = rectrices(x, y, z);
  return slab(Math.max(Math.abs(z) - hw, lx - 1.2, endX - lx), Math.abs(ly - yc) - lerp(0.6, 0.14, s) * (1 - 0.4 * (z / hw) ** 2) - rel * (0.4 + 0.6 * s), 0.07);
}
// l'aile droite, pivot à l'épaule (origine), envergure le long de +z : le bras (jusqu'au poignet) et la main (les rémiges
// primaires écartées comme des doigts au bout), deux pièces : la main suit le bras avec un peu de retard quand il bat des ailes.
// Le profil est épais au bord d'attaque (les os, les petites plumes) et s'amincit vers le bord de fuite.
const lead = z => z < 6.5 ? 1.0 + 1.5 * Math.sin(z / 6.5 * Math.PI / 2) : 2.5 - 0.11 * (z - 6.5) ** 2;
// le bord de fuite : le bout arrondi de chaque rémige secondaire (une tous les 0,82), entre elles une petite encoche
const trail = z => { const f = z / 0.82 - Math.floor(z / 0.82); return -5.15 + 0.05 * z - 0.42 * Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)) + (z > 6.5 ? 0.22 * (z - 6.5) ** 1.4 : 0); };
// épaisseur : le bord d'attaque (les os), les rangées de couvertures qui se chevauchent, puis les grandes plumes, fines
const thick = (x, z) => {
  const l = lead(z), k = Math.max(0, 1 - z / 16);
  return 0.09 + (0.42 * Math.exp(-(((x - l + 0.7) / 1.0) ** 2)) + 0.07 * smooth((x - l + 2.6) / 0.4) + 0.05 * smooth((x - l + 1.5) / 0.3)) * k
    + 0.55 * Math.max(0, 1 - z / 1.6) * smooth((x - l + 4.2) / 2.2);             // l'attache au corps, épaisse devant, fine vers l'arrière
};
// le relief des plumes de l'aile : devant, les couvertures en écailles ; derrière, les rémiges secondaires côte à côte,
// chacune avec sa tige, son bord extérieur posé sur la voisine. Renvoie [relief, ombre].
function wingRel(x, z) {
  const l = lead(z), back = smooth((l - 2.4 - x) / 0.7);              // 0 : couvertures, 1 : grandes plumes
  const [h, cover] = plumes(x, z, 0.85, 0.78);
  const n = z / 0.82, f = n - Math.floor(n), rachis = 0.016 * Math.exp(-(((f - 0.45) / 0.07) ** 2));
  const rel = lerp(0.05 * h, 0.028 * smooth(f * 1.4) + rachis, back), ao = lerp(plumeAO(cover), 1 - 0.32 * Math.exp(-f * 12), back);
  return [rel * Math.min(1, Math.max(0, z + 0.4)), ao];
}
const plate = (x, y, z) => slab(Math.max(-0.6 - z, x - lead(z), trail(z) - x), Math.abs(y + 0.04 * z) - thick(x, z) - wingRel(x, z)[0], 0.08);
function wingIn(x, y, z) { return Math.max(plate(x, y, z), z - 7.0); }
// six rémiges primaires bien séparées au bout (les « doigts » de la corneille), la plus longue au milieu
const FING = [[1.3, 14.6, 0.2], [0.35, 16.0, 0.75], [-0.6, 16.8, 1.3], [-1.55, 16.7, 1.8], [-2.5, 15.9, 2.2], [-3.4, 14.7, 2.5]];
// distance (dans le plan de l'aile) à l'axe d'une rémige primaire : sa tige
const axisD = (x, z, rx, tz, back) => { const ex = -back, ez = tz - 8.2, qx = x - rx, qz = z - 8.2, h = clamp((qx * ex + qz * ez) / (ex * ex + ez * ez), 0, 1); return Math.hypot(qx - ex * h, qz - ez * h); };
function hand(x, y, z) {
  let d = Math.max(plate(x, y, z), 6.4 - z, z - 9.6);
  for (const [rx, tz, back] of FING) {
    const ax = axisD(x, z, rx, tz, back), rach = 0.045 * Math.exp(-((ax / 0.13) ** 2));   // la tige, en léger relief
    d = smin(d, Math.max(rcap(x, y, z, [rx, -0.33, 8.2], [rx - back, -0.66, tz], 0.95, 0.3), Math.abs(y + 0.04 * z) - 0.11 + 0.03 * (z - 8) / 8 - rach), 0.35);
  }
  return d;
}
// l'aile repliée le long du flanc (posé) : une longue feuille bombée qui suit le corps, les rémiges croisées en pointe sur la queue
// (devant, les couvertures en écailles ; derrière, les grandes plumes empilées, leurs bouts décalés en escalier)
function foldRel(x, y, u, yc, hh) {
  const [h, cover] = plumes(x, y * 1.2, 0.72, 0.66), w = (y - yc + hh) / 0.38, g = w - Math.floor(w);
  const back = smooth((u - 0.32) / 0.12);
  return [lerp(0.045 * h, 0.03 * g, back), lerp(plumeAO(cover), 1 - 0.3 * Math.exp(-g * 12), back), g];
}
function folded(x, y, z) {
  const A = [2.6, 1.3], L = 12.2, s = (A[0] - x) / L, u = clamp(s, 0, 1);
  const zc = lerp(2.05, 0.5, u) + 0.55 * Math.sin(Math.PI * clamp(u / 0.75, 0, 1)) * (1 - 0.4 * u), yc = lerp(0.75, 0.75, u) + 0.35 * (1 - u) * u;
  const hh = 1.55 * Math.pow(1 - u, 0.75) * Math.sqrt(clamp(s / 0.1, 0, 1)) + 0.05;
  const [rel, , g] = foldRel(x, y, u, yc, hh);
  const top = Math.abs(y - yc) - hh, ends = Math.max(-s, s - 1 + 0.03 * g * smooth((u - 0.6) / 0.2)) * L;   // les bouts des rémiges en escalier
  return slab(Math.max(top, ends), Math.abs(z - zc) - lerp(0.32, 0.12, u) - rel, 0.06);
}
function leg(x, y, z) {                                     // origine à la hanche : le tarse écailleux, trois doigts devant, un derrière
  let d = capsule(x, y, z, [0, 0.6, 0], [0.25, -3.9, 0], 0.3);
  for (const a of [-0.42, 0, 0.42]) d = Math.min(d, capsule(x, y, z, [0.25, -3.95, 0], [0.25 + 1.7 * Math.cos(a), -4.04, 1.7 * Math.sin(a)], 0.16));
  return Math.min(d, capsule(x, y, z, [0.25, -3.95, 0], [-1.25, -4.04, 0], 0.16));
}

const mirrorZ = m => {                                       // l'aile gauche : le reflet de la droite (on retourne aussi les triangles)
  const pos = m.pos.slice(), nrm = m.nrm.slice(), idx = m.idx.slice();
  for (let i = 2; i < pos.length; i += 3) { pos[i] = -pos[i]; nrm[i] = -nrm[i]; }
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  return { ...m, pos, nrm, idx };
};
// l'ombre fine sous le bord de chaque plume, posée sur les sommets (une seule fois : le maillage peut revenir tout
// prêt d'un ouvrier, déjà ombré)
function shadeFeathers(m, f) {
  if (m.feathered) return m;
  for (let v = 0; v < m.ao.length; v++) m.ao[v] *= f(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]);
  m.feathered = true;
  return m;
}
const bodyAO = (x, y, z) => { const [u, v] = bodyUV(x, y, z); return lerp(1, plumeAO(plumes(u, v, BODY_P[0], BODY_P[1])[1]), smooth((x + 4.8) / 0.8)); };
const headAO = (x, y, z) => { if (x > 6.9) return 1; const [u, v] = headUV(x, y, z); return lerp(1, plumeAO(plumes(u, v, HEAD_P[0], HEAD_P[1])[1]), smooth((6.9 - x) / 0.6) * 0.8); };
const foldAO = (x, y) => {
  const s = (2.6 - x) / 12.2, u = clamp(s, 0, 1), yc = 0.75 + 0.35 * (1 - u) * u, hh = 1.55 * Math.pow(1 - u, 0.75) * Math.sqrt(clamp(s / 0.1, 0, 1)) + 0.05;
  return foldRel(x, y, u, yc, hh)[1];
};
function buildCrow() {
  const wR = shadeFeathers(meshSDF(wingIn, [-5.9, -1.4, -0.9], [2.9, 1.2, 7.4], 0.13), (x, y, z) => wingRel(x, z)[1]);
  const hR = shadeFeathers(meshSDF(hand, [-6.4, -1.6, 6.1], [2.9, 0.4, 17.4], 0.13), (x, y, z) => z < 9.8 ? wingRel(x, z)[1] : 1);
  const fR = shadeFeathers(meshSDF(folded, [-9.9, -1.0, -0.2], [2.9, 2.7, 3.2], 0.11), foldAO);
  return {
    body: shadeFeathers(meshSDF(body, [-5.2, -3.2, -2.8], [6.6, 3.6, 2.8], 0.14), bodyAO),
    head: shadeFeathers(meshSDF(head, [3.2, -0.2, -1.6], [10.8, 3.8, 1.6], 0.1), headAO),
    jaw: meshSDF(jaw, [5.7, 0.2, -1.0], [10.4, 2.0, 1.0], 0.09),
    eyes: meshSDF(eyes, [5.7, 1.8, -1.5], [6.6, 2.7, 1.5], 0.08),
    tail: shadeFeathers(meshSDF(tail, [-13.0, -1.4, -2.5], [-1.9, 0.6, 2.5], 0.12), (x, y, z) => rectrices(x, y, z)[1]),
    wingR: wR, wingL: mirrorZ(wR), handR: hR, handL: mirrorZ(hR), foldR: fR, foldL: mirrorZ(fR),
    leg: meshSDF(leg, [-1.6, -4.4, -1.4], [2.2, 1.0, 1.4], 0.08),
  };
}

/* ---------- les matrices (colonnes, comme WebGL) ---------- */
const mat = (R, t) => new Float32Array([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1]);
const mul3 = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
const Rx = a => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };
const Ry = a => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const Rz = a => { const c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const Sc = (a, b, c) => [a, 0, 0, 0, b, 0, 0, 0, c];
const mv = (R, v) => [R[0] * v[0] + R[1] * v[1] + R[2] * v[2], R[3] * v[0] + R[4] * v[1] + R[5] * v[2], R[6] * v[0] + R[7] * v[1] + R[8] * v[2]];
const mirror = R => [R[0], R[1], -R[2], R[3], R[4], -R[5], -R[6], -R[7], R[8]];     // le reflet gauche/droite d'une rotation
// quaternions : pour passer en douceur de l'aile ouverte à l'aile repliée le long du flanc
const qOf = R => {
  const t = R[0] + R[4] + R[8];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(R[7] - R[5]) / s, (R[2] - R[6]) / s, (R[3] - R[1]) / s, s / 4]; }
  if (R[0] > R[4] && R[0] > R[8]) { const s = Math.sqrt(1 + R[0] - R[4] - R[8]) * 2; return [s / 4, (R[1] + R[3]) / s, (R[2] + R[6]) / s, (R[7] - R[5]) / s]; }
  if (R[4] > R[8]) { const s = Math.sqrt(1 + R[4] - R[0] - R[8]) * 2; return [(R[1] + R[3]) / s, s / 4, (R[5] + R[7]) / s, (R[2] - R[6]) / s]; }
  const s = Math.sqrt(1 + R[8] - R[0] - R[4]) * 2; return [(R[2] + R[6]) / s, (R[5] + R[7]) / s, s / 4, (R[3] - R[1]) / s];
};
const Rq = ([x, y, z, w]) => [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
const slerp1 = (q, f) => {                                  // de l'identité à q
  const a = Math.acos(clamp(q[3], -1, 1)), s = Math.sin(a);
  if (s < 1e-5) return [0, 0, 0, 1];
  const k1 = Math.sin((1 - f) * a) / s, k2 = Math.sin(f * a) / s;
  return [q[0] * k2, q[1] * k2, q[2] * k2, k1 + q[3] * k2];
};
// l'aile repliée : l'envergure part vers l'arrière (un peu vers le dos et vers l'axe), la corde se dresse le long du flanc
const FOLD_Q = (() => {
  const n = v => { const l = Math.hypot(...v); return v.map(a => a / l); };
  const zA = n([-1, 0.05, -0.136]); let xA = [0.12, 1, 0];
  const k = xA[0] * zA[0] + xA[1] * zA[1] + xA[2] * zA[2]; xA = n(xA.map((v, i) => v - k * zA[i]));
  const yA = [zA[1] * xA[2] - zA[2] * xA[1], zA[2] * xA[0] - zA[0] * xA[2], zA[0] * xA[1] - zA[1] * xA[0]];
  return qOf([xA[0], yA[0], zA[0], xA[1], yA[1], zA[1], xA[2], yA[2], zA[2]]);
})();

/* ---------- le comportement ---------- */
// spots : places au sol (monde) ; perches : { p, yaw } ; clear(p, marge, prèsPerche) : ce point est-il libre (troncs, salon,
// potence) ? maxY : plafond des vols (sous les plus basses branches) ; fear(p) (à chaque image) : distance au plus proche personnage
const WING = 17.1;
const PECK = [-0.35, -1.0, 0.18];                              // picorer : tangage du corps, de la tête, flexion des pattes                                            // longueur d'une aile, de l'épaule au bout des doigts
function createCrow({ spots, perches, scale = 1.0, clear = () => true, maxY = 150 }) {
  const S = scale;
  const c = {
    p: spots[0].slice(), yaw: 0.5, pitch: 0.38, bank: 0,
    mode: 'ground', t: 0, dur: 6, target: null, path: null, soar: null, home: spots[0].slice(), base: 0,
    act: 'idle', actT: 1, at: 0, n: 0,
    flap: 0, flapAmt: 0, fold: 1, sweep: 0, legsDown: 1, crouch: 0, step: 0, walk: 0,
    headWorld: 0, headYaw: 0, headX: 0, look: 0, peck: 0, hop: 0, hopV: 0, caw: 0, jaw: 0, preen: 0,
    tailPitch: 0, tailSpread: 0,
    flee: false,
    player: false, v: [0, 0, 0], land: null, pm: 0, hopS: 18, turn: 0, dive: 0, noPerch: 0, stoop: 0, avoid: 0, avoidT: 0,   // dirigée par le joueur : vitesse en vol, atterrissage en cours
  };
  let fearOf = () => 1e9;
  const go = (m, dur = 0) => { c.mode = m; c.t = 0; c.dur = dur; c.act = 'idle'; c.actT = 0.4; };
  const rnd = (a, b) => a + (b - a) * Math.random();
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const ease = (v, goal, k, dt) => v + (goal - v) * (1 - Math.exp(-dt * k));
  const bez = (P, u) => { const v = 1 - u; return [0, 1, 2].map(k => v * v * v * P[0][k] + 3 * v * v * u * P[1][k] + 3 * v * u * u * P[2][k] + u * u * u * P[3][k]); };
  const near = (a, b, r) => Math.hypot(a[0] - b[0], a[2] - b[2]) < r;
  // un vol : une courbe de Bézier cubique de p0 à p1, qui monte puis redescend (jamais plus haut que maxY) ;
  // refusé si un point de la courbe passe trop près d'un tronc ou du salon (l'envergure fait une trentaine d'unités)
  function plan(p1, endMode, apex = 60) {
    const p0 = c.p.slice(), d = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]);
    const up = clamp(Math.max(apex, d * 0.22), 18, maxY - Math.max(p0[1], p1[1]));
    const a = [p0[0] + (p1[0] - p0[0]) * 0.25, p0[1] + up, p0[2] + (p1[2] - p0[2]) * 0.25], b = [p0[0] + (p1[0] - p0[0]) * 0.7, p1[1] + up * 0.8, p0[2] + (p1[2] - p0[2]) * 0.7];
    const P = [p0, a, b, p1];
    for (let i = 1; i < 30; i++) {
      const q = bez(P, i / 30), m = Math.min(WING * S + 6, 6 + q[1] * 0.6);          // près du sol, les ailes sont encore à demi repliées
      if (!clear(q, m, near(q, p0, 36) || near(q, p1, 36))) return null;
    }
    return { P, T: Math.max(2.0, d / 95 + 1.1), end: endMode };
  }
  function flyTo(p1, endMode, apex) { const path = plan(p1, endMode, apex); if (!path) return false; c.path = path; go('fly'); return true; }
  // une place au sol, loin des personnages (et pas sous un tronc) ; on en essaie plusieurs
  function groundSpot(far = 120) {
    for (let k = 0; k < 14; k++) {
      const s = pick(spots), q = [s[0] + rnd(-25, 25), 0, s[2] + rnd(-25, 25)];
      if (Math.hypot(q[0] - c.p[0], q[2] - c.p[2]) < 60 || fearOf(q) < far || !clear([q[0], 3, q[2]], 12)) continue;
      if (flyTo(q, 'ground', 40)) { c.home = q; return true; }
    }
    return false;
  }
  function soarPlan() {
    for (let k = 0; k < 12; k++) {
      const R = rnd(80, 140), y = rnd(105, maxY - 12), cx = c.p[0] + rnd(-220, 220), cz = c.p[2] + rnd(-220, 220);
      let ok = true;
      for (let i = 0; i < 36 && ok; i++) { const a = i / 36 * TAU; ok = clear([cx + Math.cos(a) * R, y, cz - Math.sin(a) * R], WING * S + 6); }
      if (!ok) continue;
      if (flyTo([cx + R, y, cz], 'soar', 30)) { c.soar = { cx, cz, R, y, a: 0, n: rnd(1.2, 2.2) }; return true; }
    }
    return false;
  }
  function nextFlight() {
    const r = Math.random();
    if (r < 0.35 && perches.length) {
      const P = pick(perches);
      if (fearOf(P.p) > 90 && flyTo(P.p, 'perch')) { c.target = P; return; }
    } else if (r < 0.6 && soarPlan()) return;
    if (groundSpot()) return;
    if (groundSpot(60)) return;
    // rien de libre : un petit saut sur place (il remonte, se repose au même endroit)
    const end = c.mode === 'perch' && c.target ? 'perch' : 'ground';
    c.path = { P: [c.p.slice(), [c.p[0], c.p[1] + 25, c.p[2]], [c.p[0], c.p[1] + 20, c.p[2]], [c.p[0], c.base, c.p[2]]], T: 1.4, end };
    go('fly');
  }
  // ce qu'il fait, posé : picorer, marcher, sautiller, regarder autour, croasser (deux ou trois fois de suite), se lisser une aile
  function nextAct(perched) {
    const r = Math.random();
    // dirigée par le joueur, immobile : elle s'occupe sur place (picorer, regarder, se lisser), sans partir toute seule
    const a = c.player ? (perched ? (r < 0.5 ? 'look' : r < 0.75 ? 'preen' : 'idle') : (r < 0.35 ? 'peck' : r < 0.65 ? 'look' : r < 0.82 ? 'preen' : 'idle'))
      : perched ? (r < 0.4 ? 'look' : r < 0.6 ? 'caw' : r < 0.8 ? 'preen' : 'idle')
      : (r < 0.32 ? 'peck' : r < 0.58 ? 'walk' : r < 0.68 ? 'hop' : r < 0.8 ? 'look' : r < 0.9 ? 'caw' : 'preen');
    c.act = a; c.n = 0; c.at = 0;
    if (a === 'peck') { c.n = 1 + Math.floor(rnd(1, 4)); c.actT = c.n * 0.42 + 0.2; c.peck = 0; }
    else if (a === 'walk') {
      c.actT = rnd(1.0, 2.6); c.yaw += rnd(-1.0, 1.0);
      const f = [Math.cos(c.yaw), -Math.sin(c.yaw)];
      if (Math.hypot(c.p[0] + f[0] * 20 - c.home[0], c.p[2] + f[1] * 20 - c.home[2]) > 40) c.yaw = Math.atan2(-(c.home[2] - c.p[2]), c.home[0] - c.p[0]) + rnd(-0.4, 0.4);
    }
    else if (a === 'hop') { c.n = 1 + Math.floor(rnd(1, 3)); c.actT = c.n * 0.45; c.hop = 0; c.hopS = 18; }
    else if (a === 'caw') { c.n = 2 + Math.floor(rnd(0, 2)); c.actT = c.n * 0.55 + 0.3; c.caw = 0; }
    else if (a === 'preen') { c.actT = rnd(1.6, 3.0); c.preenSide = Math.random() < 0.5 ? 1 : -1; }
    else if (a === 'look') { c.actT = rnd(1.2, 2.6); }
    else c.actT = rnd(0.6, 1.6);
  }
  const ahead = d => { const f = [Math.cos(c.yaw), -Math.sin(c.yaw)]; return [c.p[0] + f[0] * d, 3, c.p[2] + f[1] * d]; };

  // I : les commandes du joueur quand c'est lui qui la dirige (direction voulue wx, wz dans le monde, run, jump tenu,
  // jumpHit à l'instant où on appuie, dive pour piquer vers le sol) ; sinon elle vit sa vie
  function update(dt, fear, I) {
    if (!(dt > 0)) return;
    fearOf = fear;
    c.t += dt;
    const P = c.player && I ? I : null;
    const scared = P ? 1e9 : fear(c.p);                          // distance au plus proche (chat, berger, humain)
    if ((c.mode === 'ground' || c.mode === 'perch') && P) steerGround(dt, P, c.mode === 'perch');
    if (c.mode === 'ground' || c.mode === 'perch') {
      const perched = c.mode === 'perch';
      c.actT -= dt; c.at += dt;
      if (c.actT <= 0 && c.hop <= 0) nextAct(perched);
      // la tête bouge par petits coups secs (comme tous les oiseaux) et reste à l'horizontale quand le corps bouge
      if (Math.random() < dt * (c.act === 'look' ? 3.2 : 0.9)) c.look = scared < 160 ? clamp(c.look + rnd(-0.5, 0.5), -1.2, 1.2) : rnd(-1.2, 1.2);
      let pitchGoal = 0.38, headGoal = 0.05, yawGoal = c.look, tailGoal = 0, crouch = 0, jawGoal = 0, walkGoal = 0;
      if (c.act === 'peck' && !perched) {
        // il se penche tout entier, le bec frappe le sol, il se redresse
        const u = clamp(1 - (c.actT - 0.2) / 0.42 % 1, 0, 1), k = c.actT > 0.2 ? (u < 0.3 ? smooth(u / 0.3) : u < 0.45 ? 1 : 1 - smooth((u - 0.45) / 0.55)) : 0;
        pitchGoal = lerp(0.38, PECK[0], k); headGoal = lerp(0.05, PECK[1], k); crouch = PECK[2] * k; yawGoal = c.look * (1 - k); tailGoal = 0.3 * k;
        c.peck = k;
      } else if (c.act === 'walk' && !perched) {
        // il marche (une patte après l'autre, la tête qui avance par à-coups), sans s'éloigner de sa place ni buter contre un tronc
        const q = ahead(9);
        if (!clear(q, 9) || Math.hypot(q[0] - c.home[0], q[2] - c.home[2]) > 45) c.actT = 0;
        else { const f = [Math.cos(c.yaw), -Math.sin(c.yaw)], v = 10 * c.walk * dt; c.p[0] += f[0] * v; c.p[2] += f[1] * v; walkGoal = 1; }
        c.step += dt * 2.4 * TAU; pitchGoal = 0.3; yawGoal = c.look * 0.3;
      } else if (c.act === 'pwalk' && !perched) {
        // le joueur la fait marcher : une patte après l'autre, la tête qui avance par à-coups
        const v = 16 * c.pm * dt;
        stepTo(Math.cos(c.yaw) * v, -Math.sin(c.yaw) * v);
        walkGoal = 1; c.step += dt * (1.4 + 2.2 * c.pm) * TAU; pitchGoal = 0.3; yawGoal = c.look * 0.2;
      } else if (c.act === 'phop' && !perched) {
        // en courant : une suite de grands bonds, les deux pattes ensemble, un coup d'ailes à chaque fois
        if (c.hop <= 0 && c.p[1] <= 0) { c.hop = 0.34; c.hopV = 44; c.hopS = 44 * Math.max(0.5, c.pm); }
        yawGoal = 0;
      } else if (c.act === 'hop' && !perched) {
        // petits bonds, les deux pattes ensemble, un coup d'ailes
        if (c.hop <= 0 && c.p[1] <= 0 && c.n > 0) {
          let yaw = c.yaw + rnd(-0.9, 0.9);
          const f = [Math.cos(yaw), -Math.sin(yaw)];
          if (Math.hypot(c.p[0] + f[0] * 8 - c.home[0], c.p[2] + f[1] * 8 - c.home[2]) > 35 || !clear([c.p[0] + f[0] * 8, 3, c.p[2] + f[1] * 8], 9))
            yaw = Math.atan2(-(c.home[2] - c.p[2]), c.home[0] - c.p[0]);        // il revient vers sa place
          c.yaw = yaw; c.hop = 0.34; c.hopV = 44; c.hopS = 18; c.n--;
        }
      } else if (c.act === 'caw') {
        // croâ ! le corps s'incline en avant, la queue s'ouvre et bat, le bec s'ouvre grand
        const k = c.actT > 0.3 ? Math.sin(Math.PI * clamp(1 - (c.actT - 0.3) / 0.55 % 1, 0, 1)) : 0;
        pitchGoal = lerp(0.38, 0.02, k); headGoal = lerp(0.05, 0.12, k); jawGoal = 0.5 * k; tailGoal = 0.4 * k; yawGoal = c.look * 0.4;
        c.caw = k;
      } else if (c.act === 'preen') {
        // il se lisse les plumes : la tête se retourne vers l'aile, petits coups de bec rapides
        const k = smooth(Math.min(c.at, 0.5, c.actT) / 0.5);
        yawGoal = lerp(c.look, c.preenSide * 2.35, k) + 0.12 * k * Math.sin(c.t * 23); headGoal = lerp(0.05, -0.45, k) + 0.08 * k * Math.sin(c.t * 31);
        jawGoal = 0.08 * k * Math.max(0, Math.sin(c.t * 23));
      }
      if (c.hop > 0) {                                           // en l'air, pendant un bond
        c.hop -= dt; c.hopV -= 260 * dt; c.p[1] = Math.max(0, c.p[1] + c.hopV * dt);
        stepTo(Math.cos(c.yaw) * c.hopS * dt, -Math.sin(c.yaw) * c.hopS * dt);
        if (c.hop <= 0) c.p[1] = 0;
        c.flapAmt = Math.max(c.flapAmt, 0.5 * Math.sin(Math.PI * clamp(c.hop / 0.34, 0, 1))); c.flap += dt * 7 * TAU;
        crouch = c.p[1] > 0.3 ? -0.1 : 0.2; pitchGoal = 0.25; tailGoal = 0.2;
      }
      c.walk = ease(c.walk, walkGoal, 10, dt);
      const quick = c.act === 'peck' ? 2.5 : 1;
      c.pitch = ease(c.pitch, pitchGoal, 14 * quick, dt); c.headWorld = ease(c.headWorld, headGoal, 26 * quick, dt);
      c.headYaw = ease(c.headYaw, yawGoal, c.act === 'preen' ? 9 : 30, dt);
      c.tailPitch = ease(c.tailPitch, tailGoal, 16, dt); c.crouch = ease(c.crouch, crouch, 18, dt); c.jaw = ease(c.jaw, jawGoal, 30, dt);
      c.headX = 0.45 * c.walk * Math.sin(2 * c.step);
      c.fold = ease(c.fold, 1, 8, dt); c.legsDown = ease(c.legsDown, 1, 8, dt); c.sweep = ease(c.sweep, 0, 8, dt);
      c.flapAmt *= Math.exp(-dt * 6); c.bank *= Math.exp(-dt * 6); c.tailSpread = ease(c.tailSpread, 0, 6, dt);
      if (!perched && c.hop <= 0) c.p[1] = 0;
      if (P) { /* c'est le joueur qui décide quand elle s'envole */ }
      else if (scared < (perched ? 45 : 70)) { c.flee = true; takeOff(); }
      else if (c.t > c.dur && c.act !== 'hop') takeOff();
    } else if (c.mode === 'takeoff') {
      // il se ramasse, bondit et bat fort des ailes
      const u = c.t / 0.3;
      c.crouch = ease(c.crouch, u < 0.35 ? 0.35 : -0.1, 30, dt);
      c.fold = ease(c.fold, 0, 20, dt); c.flapAmt = 1; c.flap += dt * 7.5 * TAU;
      c.p[1] += (u > 0.35 ? 45 : 0) * dt; c.pitch = ease(c.pitch, 0.45, 10, dt);
      c.headWorld = ease(c.headWorld, 0, 20, dt); c.headYaw = ease(c.headYaw, 0, 12, dt); c.jaw = ease(c.jaw, 0, 20, dt);
      c.tailSpread = ease(c.tailSpread, 1, 10, dt); c.tailPitch = ease(c.tailPitch, -0.2, 10, dt);
      if (c.t > 0.3) { if (c.player) startFlight(); else nextFlight(); }
    } else if (c.mode === 'pfly') {
      flyPlayer(dt, P || { wx: 0, wz: 0 });
    } else if (c.mode === 'pland') {
      // elle se pose là où le joueur l'a menée (sur le bras de la potence) : ailes en avant, queue ouverte, pattes tendues
      // (par une courbe qui passe au-dessus de la perche : elle arrive par en haut, pas à travers le sac)
      const L = c.land, u = clamp(c.t / L.T, 0, 1), e = smooth(u), v = 1 - e, top = [L.to[0], Math.max(L.from[1], L.to[1]) + 16, L.to[2]];
      c.p = [0, 1, 2].map(k => v * v * L.from[k] + 2 * v * e * top[k] + e * e * L.to[k]);
      c.yaw = L.yaw0 + wrap(L.yaw - L.yaw0) * e; c.base = L.to[1];
      c.flapAmt = ease(c.flapAmt, 1, 6, dt); c.flap += dt * 6 * TAU; c.fold = ease(c.fold, 0, 10, dt); c.sweep = ease(c.sweep, 0.35, 8, dt);
      c.legsDown = ease(c.legsDown, 1, 10, dt); c.pitch = ease(c.pitch, 0.85 * (1 - smooth((u - 0.7) / 0.3)) + 0.38 * smooth((u - 0.7) / 0.3), 10, dt); c.bank = ease(c.bank, 0, 8, dt);
      c.headWorld = ease(c.headWorld, -0.3, 10, dt); c.headYaw = ease(c.headYaw, 0, 8, dt);
      c.tailSpread = ease(c.tailSpread, 1, 8, dt); c.tailPitch = ease(c.tailPitch, -0.3, 8, dt);
      if (u >= 1) { c.target = L.P; c.v = [0, 0, 0]; go('perch', c.player ? 1e9 : rnd(8, 15)); c.yaw = L.yaw; c.crouch = 0.3; c.act = 'look'; c.actT = 1.2; }
    } else if (c.mode === 'fly') {
      const P = c.path, u = clamp(c.t / P.T, 0, 1), e = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
      const prev = c.p.slice(); c.p = bez(P.P, lerp(u, e, 0.5));
      c.base = u < 0.5 ? P.P[0][1] : P.P[3][1];
      const vx = (c.p[0] - prev[0]) / dt, vy = (c.p[1] - prev[1]) / dt, vz = (c.p[2] - prev[2]) / dt, hs = Math.hypot(vx, vz);
      // il bat des ailes en montant, plane en descendant ; à l'arrivée il se cabre, ailes en avant, queue ouverte, pattes tendues
      const landing = u > 0.8 ? smooth((u - 0.8) / 0.2) : 0;
      if (hs > 1) {
        let yaw = Math.atan2(-vz, vx);
        if (P.end === 'perch' && landing > 0) yaw = c.target.yaw;          // sur la potence, il se pose en travers du bras
        const dy = wrap(yaw - c.yaw);
        c.yaw += dy * (1 - Math.exp(-dt * (landing > 0 ? 9 : 6)));
        c.bank = ease(c.bank, clamp(-dy * 2.2, -0.8, 0.8) * (1 - landing), 5, dt);    // il penche dans les virages
      }
      const climb = Math.atan2(vy, Math.max(hs, 1));
      c.flapAmt = ease(c.flapAmt, climb > -0.15 || landing > 0 ? 1 : 0.1, 4, dt);
      c.flap += dt * lerp(4.0, 6.0, landing) * TAU;
      c.fold = ease(c.fold, 0, 10, dt); c.sweep = ease(c.sweep, 0.35 * landing, 8, dt);
      c.legsDown = ease(c.legsDown, u > 0.72 ? 1 : 0, 6, dt); c.crouch = ease(c.crouch, 0, 8, dt);
      c.pitch = ease(c.pitch, lerp(clamp(climb * 0.6, -0.35, 0.4), 0.85, landing), 8, dt);
      c.headWorld = ease(c.headWorld, -0.1 - 0.25 * landing, 10, dt); c.headYaw = ease(c.headYaw, 0, 6, dt); c.headX = ease(c.headX, 0, 6, dt);
      c.tailSpread = ease(c.tailSpread, lerp(0.6, 1, landing), 6, dt); c.tailPitch = ease(c.tailPitch, -0.35 * landing + 0.05, 8, dt);
      if (u >= 1) {
        c.flee = false;
        if (P.end === 'perch') { c.yaw = c.target.yaw; c.base = c.p[1]; go('perch', rnd(8, 15)); }
        else if (P.end === 'soar') go('soar');
        else { c.p[1] = 0; c.base = 0; c.home = c.p.slice(); go('ground', rnd(7, 13)); }
        c.crouch = 0.3;                                         // il amortit sur ses pattes
      }
    } else if (c.mode === 'soar') {
      // grands cercles, ailes étendues ; un battement de temps en temps
      const s = c.soar, w = 68 / s.R;
      s.a += w * dt;
      const prev = c.p.slice();
      c.p = [s.cx + Math.cos(s.a) * s.R, s.y + 8 * Math.sin(s.a * 2), s.cz - Math.sin(s.a) * s.R];
      const vx = (c.p[0] - prev[0]) / dt, vz = (c.p[2] - prev[2]) / dt;
      c.yaw = Math.atan2(-vz, vx); c.bank = ease(c.bank, -0.45, 3, dt); c.pitch = ease(c.pitch, 0, 3, dt);
      const beat = (s.a * 1.3) % TAU < 1.4;
      c.flapAmt = ease(c.flapAmt, beat ? 0.8 : 0, 5, dt); c.flap += dt * 4.2 * TAU;
      c.fold = ease(c.fold, 0, 10, dt); c.legsDown = ease(c.legsDown, 0, 6, dt); c.sweep = ease(c.sweep, 0, 6, dt);
      c.tailSpread = ease(c.tailSpread, 0.8, 4, dt); c.tailPitch = ease(c.tailPitch, 0.05, 4, dt); c.headWorld = ease(c.headWorld, -0.1, 6, dt);
      c.base = 0;
      if (s.a > s.n * TAU && !groundSpot() && !groundSpot(60)) s.n += 0.5;            // pas de place libre : encore un demi-tour
    }
  }
  function takeOff() {
    if (c.mode === 'perch') { c.fold = 0.5; if (c.player) startFlight(true); else nextFlight(); return; }   // de la potence, il se laisse tomber et part
    go('takeoff');
  }

  /* ---------- dirigée par le joueur ---------- */
  // un pas au sol (marche, bond) : elle glisse le long d'un tronc ou de la potence plutôt que de s'y enfoncer
  function stepTo(dx, dz) {
    const tryAt = (x, z) => clear([x, 3, z], 9) ? (c.p[0] = x, c.p[2] = z, true) : false;
    tryAt(c.p[0] + dx, c.p[2] + dz) || tryAt(c.p[0] + dx, c.p[2]) || tryAt(c.p[0], c.p[2] + dz);
  }
  // posée : le rond la fait marcher (jusqu'au bord : grands bonds), Saut la fait s'envoler ; immobile, elle s'occupe sur place
  function steerGround(dt, I, perched) {
    const m = Math.min(1, Math.hypot(I.wx, I.wz));
    if (I.jumpHit || (perched && m > 0.35)) { c.hop = 0; takeOff(); return; }
    if (c.act === 'caw' && c.actT > 0) return;                   // elle finit de croasser
    if (!perched && m > 0.2) {
      const want = Math.atan2(-I.wz, I.wx);
      c.yaw += wrap(want - c.yaw) * (1 - Math.exp(-dt * 9));
      c.act = I.run ? 'phop' : 'pwalk'; c.actT = 0.3; c.at = 0; c.pm = m;
    } else if (c.act === 'pwalk' || c.act === 'phop') { c.act = 'look'; c.actT = 1.6; c.at = 0; }
  }
  // l'envol : un bond, puis le vol dirigé (de la potence, elle se laisse d'abord tomber)
  function startFlight(fromPerch) {
    const f = [Math.cos(c.yaw), -Math.sin(c.yaw)];
    go('pfly'); c.path = null; c.land = null; c.target = null; c.base = 0; c.stoop = 0;
    c.v = [f[0] * 30, fromPerch ? -4 : 30, f[1] * 30];
    c.noPerch = fromPerch ? 1.5 : 0;                            // elle vient de quitter la perche : pas question de s'y reposer aussitôt
  }
  // le vol, comme un manche d'avion : avancer (tout droit) la fait piquer, ailes à demi repliées, de plus en plus vite,
  // et elle se redresse d'elle-même au ras de l'herbe ; reculer la cabre (elle remonte en ralentissant) ; gauche et droite
  // la font virer en penchant. Saut tenu la fait monter à grands battements ; lâchée, elle plane en descendant doucement ;
  // près du sol elle se cabre et se pose ; jamais dans un tronc, le salon, la potence
  function flyPlayer(dt, I) {
    const sx = clamp(I.mx || 0, -1, 1), sz = clamp(I.mz || 0, -1, 1);
    let hs = Math.hypot(c.v[0], c.v[2]);
    const turn = clamp(-sx * 1.9, -2.6, 2.6);
    c.turn = ease(c.turn, turn, 6, dt); c.yaw += c.turn * dt;
    if (c.dive > 0 && !I.jump) c.dive = Math.max(0, c.dive - dt * 0.2); else c.dive = 0;   // « Se poser » : elle pique jusqu'au sol
    const dive = I.dive || c.dive > 0;
    // le piqué : le manche en avant (un peu de côté, ça vire en piquant) ; la cabrée : le manche en arrière
    const stoopIn = !I.jump && !dive ? clamp((sz - 0.2) / 0.6, 0, 1) * (1 - 0.5 * clamp(Math.abs(sx) - 0.3, 0, 1)) : 0;
    c.stoop = ease(c.stoop || 0, stoopIn, stoopIn > c.stoop ? 3 : 2, dt);
    const st = c.stoop, lift = !I.jump && !dive ? clamp((-sz - 0.2) / 0.6, 0, 1) : 0;
    // au ras du sol, le piqué se change en rase-mottes : elle se redresse toute seule (la ressource)
    const pull = st > 0.05 ? clamp(1 - (c.p[1] - 9) / 34, 0, 1) * st : 0;
    const down = c.v[1] < 0 && !I.jump && st < 0.3, flare = down ? clamp(1 - c.p[1] / 16, 0, 1) : 0;
    let goalS = lerp(I.run ? 88 : 55, I.run ? 150 : 130, st);
    goalS = lerp(goalS, 34, lift); goalS = lerp(goalS, 12, flare);
    hs += (goalS - hs) * (1 - Math.exp(-dt * (st > 0.2 ? 2.4 : 1.6)));
    let goalVy = I.jump ? 40 : dive ? -60 : lerp(lerp(-13, -95, st), 16, lift);
    goalVy = lerp(goalVy, Math.max(0, (9 - c.p[1]) * 3), pull);
    c.v[1] += (goalVy - c.v[1]) * (1 - Math.exp(-dt * (pull > 0 ? 3 + 6 * pull : dive ? 3 : 2.5)));
    const f = [Math.cos(c.yaw), -Math.sin(c.yaw)];
    c.v[0] = f[0] * hs; c.v[2] = f[1] * hs;
    // la potence : en descendant tout près du bras, elle s'y pose
    const Pp = perches[0], pd = Pp ? Math.hypot(c.p[0] - Pp.p[0], c.p[2] - Pp.p[2]) : 1e9;
    c.noPerch = Math.max(0, c.noPerch - dt);
    if (Pp && c.noPerch <= 0 && pd < 22 && c.p[1] > Pp.p[1] - 3 && c.p[1] < Pp.p[1] + 22 && c.v[1] < 2 && !I.jump) { perchNow(); return; }
    const mr = Math.min(WING * S + 2, 6 + Math.max(0, c.p[1]) * 0.6), np = pd < 30;
    const q = [c.p[0] + c.v[0] * dt, Math.min(maxY, c.p[1] + c.v[1] * dt), c.p[2] + c.v[2] * dt];
    if (!clear(c.p, mr, np)) c.p = q;                            // déjà trop près (on vient de lui donner les commandes) : elle s'en sort
    else {
      const cands = [q, [q[0], q[1], c.p[2]], [c.p[0], q[1], q[2]], [c.p[0], q[1], c.p[2]]];
      const ok = cands.find(x => clear(x, mr, np));
      if (ok) c.p = ok;
      if (ok !== q) {                                            // contre un obstacle (un tronc, le salon) : elle perd sa vitesse
        c.v[0] = c.v[2] = 0;                                     // et vire d'elle-même du côté dégagé, même si on pousse tout droit
        if (!c.avoid) {
          const side = sg => { const a = c.yaw + sg * 1.2; return clear([c.p[0] + Math.cos(a) * 30, c.p[1], c.p[2] - Math.sin(a) * 30], mr, np); };
          c.avoid = side(1) ? 1 : side(-1) ? -1 : 1;
        }
        c.yaw += c.avoid * 3 * dt; c.avoidT = 0.5;
      } else if (c.avoid && (c.avoidT -= dt) <= 0) c.avoid = 0;
      if (!ok) c.v[1] = Math.max(c.v[1], 0);
    }
    if (c.p[1] >= maxY) c.v[1] = Math.min(c.v[1], 0);
    // l'allure : grands battements pour monter ou à faible vitesse, plané sinon ; elle penche dans les virages
    const climb = Math.atan2(c.v[1], Math.max(hs, 1));
    c.flapAmt = ease(c.flapAmt, I.jump || hs < 32 || flare > 0 ? 1 : st > 0.3 ? 0.02 : lift > 0.3 ? 0.8 : climb > -0.08 ? 0.55 : 0.1, 4, dt);
    c.flap += dt * (I.jump ? 6.2 : 4.4) * TAU;
    c.fold = ease(c.fold, 0.32 * st * (1 - pull), 6, dt); c.sweep = ease(c.sweep, 0.35 * flare + 0.5 * st, 6, dt);   // en piqué : ailes en arrière, à demi repliées
    c.legsDown = ease(c.legsDown, flare > 0.05 ? 1 : 0, 6, dt); c.crouch = ease(c.crouch, 0, 8, dt);
    c.pitch = ease(c.pitch, lerp(lerp(clamp(climb * 0.6, -0.35, 0.4), clamp(climb * 0.95, -0.9, 0.3), st), 0.85, flare), 8, dt);
    c.bank = ease(c.bank, clamp(-c.turn * 0.32, -0.8, 0.8) * (1 - flare), 5, dt);
    c.headWorld = ease(c.headWorld, -0.1 - 0.25 * flare - 0.3 * st * (1 - pull), 10, dt); c.headYaw = ease(c.headYaw, clamp(c.turn * 0.2, -0.5, 0.5), 6, dt); c.headX = ease(c.headX, 0, 6, dt);
    c.tailSpread = ease(c.tailSpread, lerp(lerp(0.6, 0.25, st), 1, Math.max(flare, Math.abs(c.turn) / 2.6, pull)), 6, dt); c.tailPitch = ease(c.tailPitch, -0.35 * flare + 0.05, 8, dt);
    c.base = 0;
    if (c.p[1] <= 0) {                                            // posée : elle amortit sur ses pattes
      c.p[1] = 0; c.v = [0, 0, 0]; c.home = c.p.slice(); go('ground', 1e9); c.act = 'look'; c.actT = 1.4; c.crouch = 0.3; c.legsDown = 1;
    }
  }
  function perchNow() {
    const Pp = perches[0]; if (!Pp) return false;
    c.land = { from: c.p.slice(), to: Pp.p.slice(), yaw0: c.yaw, yaw: Pp.yaw, T: clamp(Math.hypot(c.p[0] - Pp.p[0], c.p[1] - Pp.p[1], c.p[2] - Pp.p[2]) / 40, 0.35, 1.2), P: Pp };
    go('pland'); return true;
  }
  const perchNear = () => { const Pp = perches[0]; return !!Pp && Math.hypot(c.p[0] - Pp.p[0], c.p[1] - Pp.p[1], c.p[2] - Pp.p[2]) < 60; };
  // le joueur prend ou rend la main : en vol, elle continue sur sa lancée (ou, rendue, trouve où se poser)
  function pilot(on) {
    if (c.player === on) return;
    c.player = on;
    if (on) {
      if (c.mode === 'fly' || c.mode === 'soar') { const f = [Math.cos(c.yaw), -Math.sin(c.yaw)]; go('pfly'); c.v = [f[0] * 50, 0, f[1] * 50]; c.path = null; c.stoop = 0; }
      else if (c.mode === 'ground' || c.mode === 'perch') { c.act = 'look'; c.actT = 1.2; c.at = 0; c.dur = 1e9; }
      c.flee = false;
    } else {
      if (c.mode === 'pfly' || c.mode === 'pland') {
        if (c.mode === 'pland') { c.p = c.land.to.slice(); c.yaw = c.land.yaw; c.target = c.land.P; c.base = c.p[1]; go('perch', rnd(6, 12)); }
        else { c.base = 0; if (!groundSpot(60) && !groundSpot(0)) nextFlight(); }
      } else if (c.mode === 'ground' || c.mode === 'perch') { c.dur = c.t + rnd(6, 12); c.home = c.p.slice(); if (c.act === 'pwalk' || c.act === 'phop') { c.act = 'look'; c.actT = 1; } }
    }
  }
  function caw() { if ((c.mode === 'ground' || c.mode === 'perch') && !(c.act === 'caw' && c.actT > 0)) { c.act = 'caw'; c.n = 2; c.actT = c.n * 0.55 + 0.3; c.at = 0; c.caw = 0; c.hop = 0; c.p[1] = c.mode === 'perch' ? c.p[1] : 0; } }
  function landNow() { if (c.mode === 'pfly') c.dive = 1.2; }

  // les matrices des pièces, chacune tournée autour de son pivot : [maillage, matrice]
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  function matrices() {
    const B = mul3(Ry(c.yaw), mul3(Rz(c.pitch), Rx(c.bank)));
    const SB = B.map(v => v * S);
    const bob = c.mode === 'fly' || c.mode === 'soar' || c.mode === 'pfly' || c.mode === 'pland' ? -0.6 * c.flapAmt * Math.sin(c.flap + 1.2) : 0;
    // les pattes restent droites sous l'oiseau quand le corps penche ; en marche, l'une avance pendant que l'autre porte
    const level = mul3(Rx(-c.bank), Rz(-c.pitch));                   // du repère du corps à l'horizontale
    const sw = 0.26 * c.walk * Math.sin(c.step), lift = 0.16 * c.walk;
    const legs = [1, -1].map(side => {
      const a = side * sw, ks = (1 - c.crouch * 0.6) * (1 - lift * Math.max(0, side * Math.cos(c.step)));
      return { side, a, ks, R: mul3(Rx(-c.bank * c.legsDown), mul3(Rz(lerp(-1.35, a - c.pitch, c.legsDown)), Sc(1, ks, 1))) };
    });
    const hipY = mv(B, HIP)[1], stand = Math.max(...legs.map(L => LEG * L.ks * Math.cos(L.a))) * c.legsDown + (1 - c.legsDown) * LEG;
    const o = [c.p[0], c.p[1] + (stand - hipY) * S + bob, c.p[2]];
    const place = (R, src, dst) => { const Rw = mul3(SB, R), q = mv(SB, dst), r = mv(Rw, src); return mat(Rw, [o[0] + q[0] - r[0], o[1] + q[1] - r[1], o[2] + q[2] - r[2]]); };
    // la tête : stabilisée à l'horizontale (comme chez tous les oiseaux), elle tourne et pique d'elle-même
    const Rh = mul3(level, mul3(Ry(c.headYaw), Rz(c.headWorld)));
    const hT = mv(level, [c.headX, 0, 0]), neckDst = [NECK[0] + hT[0], NECK[1] + hT[1], NECK[2] + hT[2]];
    const RhJ = mul3(Rh, Rz(-c.jaw)), gd = mv(Rh, [GAPE[0] - NECK[0], GAPE[1] - NECK[1], 0]);
    // les ailes : battement (le bras, puis la main qui suit en retard), plané (un léger dièdre), repliées le long du flanc
    const f = c.fold, A = c.flapAmt * (1 - f);
    let fl = A * (0.15 + 0.75 * Math.sin(c.flap)) + (1 - c.flapAmt) * 0.1 * (1 - f);
    const lag = A * 0.5 * Math.sin(c.flap - 0.9) + (1 - c.flapAmt) * 0.12 * (1 - f);
    // près du sol (ou du bras de la potence), le battement ne descend pas plus bas que ce qui reste de place sous l'épaule
    const shY = o[1] + mv(SB, SHOULDER)[1] - c.base - 1.5, low = -Math.asin(clamp(shY / (WING * S), 0, 0.7));
    const perchy = c.mode === 'perch' || (c.mode === 'fly' && c.path && c.path.end === 'perch' && c.t / c.path.T > 0.7) || (c.mode === 'pland' && c.t / c.land.T > 0.6);
    fl = Math.max(fl, perchy ? 0.05 : low);
    const Rw = mul3(Rx(-fl), mul3(Ry(c.sweep * (1 - f)), mul3(Rq(slerp1(FOLD_Q, f)), Sc(lerp(1, 0.42, f), 1, lerp(1, 0.6, f)))));
    const RwH = mul3(Rw, Rx(-lag * (1 - f))), wd = mv(Rw, WRIST);
    const shL = [SHOULDER[0], SHOULDER[1], -SHOULDER[2]], wristL = [WRIST[0], WRIST[1], -WRIST[2]], wdL = mv(mirror(Rw), wristL);
    const ts = lerp(1, 1.45, c.tailSpread), flick = 0.22 * c.flapAmt * Math.abs(Math.sin(c.flap)) + 0.12 * c.caw;
    return [
      ['body', place(I3, [0, 0, 0], [0, 0, 0])],
      ['head', place(Rh, NECK, neckDst)], ['eyes', place(Rh, NECK, neckDst)],
      ['jaw', place(RhJ, GAPE, [neckDst[0] + gd[0], neckDst[1] + gd[1], neckDst[2] + gd[2]])],
      ['tail', place(mul3(Rz(c.tailPitch), Sc(1, 1, ts)), TAILP, TAILP)],
      ...(f > 0.55 ? [                                         // repliées : la feuille le long du flanc (un petit coup d'aile en sautant, en croassant)
        ['foldR', place(Rx(-flick), SHOULDER, SHOULDER)], ['foldL', place(Rx(flick), shL, shL)],
      ] : [
        ['wingR', place(Rw, [0, 0, 0], SHOULDER)], ['handR', place(RwH, WRIST, [SHOULDER[0] + wd[0], SHOULDER[1] + wd[1], SHOULDER[2] + wd[2]])],
        ['wingL', place(mirror(Rw), [0, 0, 0], shL)], ['handL', place(mirror(RwH), wristL, [shL[0] + wdL[0], shL[1] + wdL[1], shL[2] + wdL[2]])],
      ]),
      ...legs.map(L => ['leg', place(L.R, [0, 0, 0], [HIP[0], HIP[1], L.side * HIP[2]])]),
    ];
  }
  const perchOn = (i = 0) => { const P = perches[i]; if (!P || !flyTo(P.p, 'perch')) return false; c.target = P; return true; };   // (pour les essais)
  return { c, update, matrices, flyTo, perchOn, pilot, caw, perchNow, perchNear, landNow, get flying() { return c.mode === 'fly' || c.mode === 'soar' || c.mode === 'takeoff' || c.mode === 'pfly' || c.mode === 'pland'; } };
}

export { buildCrow, createCrow };
