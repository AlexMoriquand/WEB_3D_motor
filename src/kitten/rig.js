// Squelette d'un quadrupède (chaton ou chien) : articulations au repos, liste des os et poids de peau (skinning).
// Le maillage est modelé debout ; chaque sommet suit ensuite jusqu'à 4 os, avec des poids
// déduits des parties de la forme implicite (tronc, pattes, cou, tête, queue).
// makeRig(def) construit le squelette d'une espèce à partir de sa description (voir CAT_DEF plus bas, et aussie/rig.js).
import { sstep, clamp, m3v } from '../utils/math.js?v=bcd1dee125';
import * as CAT_SHAPE from './shape.js?v=bcd1dee125';

/* ---------- Os (38) ----------
   0 racine (le corps entier), 1 bassin, 2 lombaires, 3 thorax, 4 bas du cou, 5 tête,
   6 à 15 queue (dix vertèbres, de la base à la pointe), puis 4 os par patte à partir de 16 :
   bras/cuisse, avant-bras/jambe, métacarpe/métatarse, doigts ; 32 et 33 : omoplates (avant +z, avant -z) ;
   34 haut du cou, 35 mâchoire, 36 et 37 oreilles (+z, -z).
   Pattes : 0 avant +z, 1 avant -z, 2 arrière +z, 3 arrière -z. */
const ROOT = 0, PELVIS = 1, LUMBAR = 2, THORAX = 3, NECK = 4, HEAD = 5, TAIL0 = 6, TAIL_N = 10;
const LEG0 = TAIL0 + TAIL_N, SCAP0 = LEG0 + 16, NECK2 = SCAP0 + 2, JAW = NECK2 + 1, EAR0 = JAW + 1, NB = EAR0 + 2;
const legBone = (leg, k) => LEG0 + leg * 4 + k;

/* ---------- Poids de peau ---------- */
// Répartition le long d'une chaîne : s varie de 0 à n (une unité par os), fondu de largeur r autour de chaque articulation.
const lerpS = (a, b, t) => a + (b - a) * t;
function chain(s, n, r, first, acc, w) {
  for (let j = 0; j < n; j++) {
    const lo = j === 0 ? 1 : sstep(j - r, j + r, s), hi = j === n - 1 ? 1 : 1 - sstep(j + 1 - r, j + 1 + r, s);
    acc[first + j] += w * lo * hi;
  }
}
// Position le long d'une patte, projetée dans son plan (x, y).
// À l'arrière, la cuisse descend en avant vers le genou : l'arrière de la cuisse (ischio-jambiers) est plus près
// de la jambe que du fémur. On interdit donc la jambe et le pied au-dessus du genou, sinon ces muscles
// suivraient la jambe et la peau se déchirerait.
function legParam(J, px, py, hind, kneeUp) {
  // Mélange doux entre segments (au lieu du seul segment le plus proche) : à l'intérieur d'un coude ou d'un genou,
  // deux sommets voisins peuvent être plus près de segments différents ; sans mélange, ils changeraient d'os d'un coup.
  let dmin = 1e9;
  const D = [0, 0, 0, 0], S = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    const ax = J[k][0], ay = J[k][1], bx = J[k + 1][0] - ax, by = J[k + 1][1] - ay;
    const h = clamp(((px - ax) * bx + (py - ay) * by) / (bx * bx + by * by), 0, 1);
    const ex = px - ax - bx * h, ey = py - ay - by * h, up = hind && k > 0 ? Math.max(0, py - J[1][1] + kneeUp) : 0;
    D[k] = Math.sqrt(ex * ex + ey * ey) + 1.5 * up; S[k] = k + h;
    if (D[k] < dmin) dmin = D[k];
  }
  let sw = 0, s = 0;
  for (let k = 0; k < 4; k++) { const w = Math.exp(-(D[k] - dmin) / 0.35); sw += w; s += w * S[k]; }
  s /= sw;
  // Près d'une articulation, on partage plutôt selon le plan qui coupe l'angle en deux (bissectrice) :
  // l'arrière du genou ou le pli du coude passent d'un os à l'autre le long de ce plan, sans déchirure.
  for (let k = 1; k < 4; k++) {
    const e = Math.abs(s - k); if (e > 0.6) continue;
    const j = J[k], a = J[k - 1], b = J[k + 1];
    let ux = a[0] - j[0], uy = a[1] - j[1], vx = b[0] - j[0], vy = b[1] - j[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy); ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    let nx = ux - vx, ny = uy - vy; const ln = Math.hypot(nx, ny) || 1; nx /= ln; ny /= ln;
    const d = (px - j[0]) * nx + (py - j[1]) * ny;          // > 0 du côté de l'os précédent
    // plus on est loin de l'articulation, plus le fondu est large : le pli s'étale au lieu de se déchirer
    const far = Math.hypot(px - j[0], py - j[1]), wd = 1.4 + 0.9 * far;
    let w = 1 - sstep(0.35, 0.6, e);
    // arrière de la cuisse (ischio-jambiers) : il reste sur le fémur jusqu'au niveau du genou, sinon il suivrait la jambe
    if (hind && k === 1) {
      const fx = j[0] - a[0], fy = j[1] - a[1], behind = (fx * (py - j[1]) - fy * (px - j[0])) < 0;
      if (behind) { w *= 1 - sstep(j[1] - 1.5, j[1] + 0.3, py); if (s > k - 0.3) s = Math.min(s, lerpS(s, k - 0.3, sstep(j[1] - 1.5, j[1] + 0.3, py))); }
    }
    const sk = k - clamp(d / wd, -0.5, 0.5);
    s += (sk - s) * w;
    break;
  }
  return s;
}

function makeRig(def) {
  const { G, NECK_A, HEAD_PIVOT, TAIL, SPINE, EAR, RH, h2w } = def, JW = def.JAW;
  // cou en deux parties : le haut du cou pivote au milieu, entre le garrot et la nuque
  const NECK_M = NECK_A.map((v, k) => (v + HEAD_PIVOT[k]) / 2);
  // oreilles : pivot à la base, axes de rotation dans le repère du modèle (repli vers l'arrière, écart vers l'extérieur, rotation du pavillon)
  const hax = v => m3v(RH, v[0], v[1], v[2]);
  const EARS = [1, -1].map(s => ({
    s, P: h2w(EAR.B[0], EAR.B[1], s * EAR.B[2]),
    back: hax([0, 0, 1]), out: hax([s, 0, 0]), swivel: hax([s * EAR.V[0], s * EAR.V[1], EAR.V[2]]),
  }));
  // mâchoire : charnière sous l'oreille, axe d'une joue à l'autre
  const JAW_P = h2w(JW.hinge[0], JW.hinge[1], 0), JAW_AX = hax([0, 0, 1]);
  // Pattes : épaule ou hanche, coude ou genou, poignet ou jarret, base des doigts, bout des doigts.
  // Coordonnées données pour le côté +z ; l'autre côté s'obtient par symétrie avec le décalage avant/arrière de la forme.
  const LEGS = [0, 1, 2, 3].map(i => {
    const front = i < 2, side = i % 2 === 0 ? 1 : -1;
    const dx = (front ? def.frontDx : def.hindDx) * side, z = (front ? def.frontZ : def.hindZ) * side;
    const J = (front ? def.FRONT : def.HIND).map(([x, y]) => [x + dx, y, z]);
    // omoplate : elle pivote près du garrot et accompagne une partie du mouvement de la patte avant
    const top = front ? [def.scapTop[0] + dx, def.scapTop[1], def.scapTop[2] * side] : null;
    return { front, side, J, top, root: front ? THORAX : PELVIS };
  });
  // Queue : 7 articulations prises le long de la courbe de la forme.
  const TJ = [];
  for (let k = 0; k <= TAIL_N; k++) {
    const s = k / TAIL_N * TAIL.n, i = Math.min(Math.floor(s), TAIL.n - 1), f = s - i;
    TJ.push([TAIL.x[i] + (TAIL.x[i + 1] - TAIL.x[i]) * f, TAIL.y[i] + (TAIL.y[i + 1] - TAIL.y[i]) * f, TAIL.z[i] + (TAIL.z[i + 1] - TAIL.z[i]) * f]);
  }
  const TR = TJ.map((_, k) => { const s = k / TAIL_N * TAIL.n, i = Math.min(Math.floor(s), TAIL.n - 1); return TAIL.r[i] + (TAIL.r[i + 1] - TAIL.r[i]) * (s - i); });
  const top = [0, 0, 0, 0], topW = [0, 0, 0, 0];
  const NECK_V = [HEAD_PIVOT[0] - NECK_A[0], HEAD_PIVOT[1] - NECK_A[1], HEAD_PIVOT[2] - NECK_A[2]];
  const NECK_L2 = NECK_V[0] ** 2 + NECK_V[1] ** 2 + NECK_V[2] ** 2;
  const acc = new Float32Array(NB);

  // À appeler juste après sdf(px, py, pz), qui remplit G. Écrit 4 os et 4 poids (octets dont la somme vaut 255).
  function skinWeights(px, py, pz, idx, wts, o) {
    acc.fill(0);
    const dT = Math.max(G.torso, 0), dN = Math.max(G.neck, 0), dH = Math.max(Math.min(G.head, G.nose), 0), dE = Math.max(G.ear, 0);
    const dF = Math.max(G.fleg, 0), dB = Math.max(G.hleg, 0), dTa = Math.max(G.tail, 0);
    const dmin = Math.min(dT, dN, dH, dE, dF, dB, dTa);
    const wf = d => { const t = 1 - (d - dmin) / def.wfWidth; return t > 0 ? t * t : 0; };
    const wT = wf(dT), wN = wf(dN), wF = wf(dF), wB = wf(dB), wTa = wf(dTa);
    // tronc : bassin, lombaires puis thorax d'arrière en avant
    const pel = 1 - sstep(SPINE.L1[0] - def.spineFade, SPINE.L1[0] + def.spineFade, px), tho = sstep(SPINE.L0[0] - def.spineFade, SPINE.L0[0] + def.spineFade, px);
    acc[PELVIS] += wT * pel; acc[LUMBAR] += wT * Math.max(0, 1 - pel - tho);
    // cou : part du thorax, se termine dans la tête
    const h = ((px - NECK_A[0]) * NECK_V[0] + (py - NECK_A[1]) * NECK_V[1] + (pz - NECK_A[2]) * NECK_V[2]) / NECK_L2;
    const nT = 1 - sstep(-0.15, 0.45, h), nH = sstep(0.7, 1.1, h), nM = Math.max(0, 1 - nT - nH), n2 = sstep(0.32, 0.68, h);
    acc[THORAX] += wN * nT; acc[HEAD] += wN * nH; acc[NECK] += wN * nM * (1 - n2); acc[NECK2] += wN * nM * n2;
    // tête : la mâchoire prend le dessous du museau et le menton (sous la ligne de la bouche)
    const wHd = wf(dH), wEr = wf(dE);
    if (wHd > 0) {
      const fj = (1 - sstep(JW.y[0], JW.y[1], G.ly)) * sstep(JW.x[0], JW.x[1], G.lx);
      acc[JAW] += wHd * fj; acc[HEAD] += wHd * (1 - fj);
    }
    // oreilles : le pavillon suit son os, la base se fond dans la tête
    if (wEr > 0) {
      const az = Math.abs(G.lz), v = (G.lx - EAR.B[0]) * EAR.V[0] + (G.ly - EAR.B[1]) * EAR.V[1] + (az - EAR.B[2]) * EAR.V[2];
      const fe = sstep(def.earFade[0], def.earFade[1], v);
      acc[EAR0 + (G.lz >= 0 ? 0 : 1)] += wEr * fe; acc[HEAD] += wEr * (1 - fe);
    }
    // Pattes. Entre les deux pattes d'une paire (poitrail, entrejambe), on passe d'un côté à l'autre en fondu :
    // une bascule nette au milieu déchirerait la peau quand les pattes vont en sens opposés.
    const wPlus = sstep(-0.9, 0.9, pz);
    for (let side = 0; side < 2; side++) {
      const ws = side === 0 ? wPlus : 1 - wPlus;
      if (ws <= 0) continue;
      const fl = LEGS[side], hl = LEGS[2 + side];
      // les masses de l'épaule suivent l'omoplate plutôt que le thorax
      const sc = (1 - sstep(def.scapR[0], def.scapR[1], Math.hypot(px - fl.J[0][0] + 0.4, py - def.scapY))) * sstep(def.scapZ[0], def.scapZ[1], Math.abs(pz));
      acc[THORAX] += ws * wT * tho * (1 - sc); acc[SCAP0 + side] += ws * wT * tho * sc;
      // avant : bas de la patte sur la chaîne, haut sur l'omoplate, puis le thorax au-dessus
      const fFade = sstep(def.fFade[0], def.fFade[1], py), sTop = sstep(def.sTop[0], def.sTop[1], py);
      acc[SCAP0 + side] += ws * wF * (1 - fFade) * sTop; acc[THORAX] += ws * wF * (1 - fFade) * (1 - sTop);
      // près du tronc, la peau de la patte reste sur le bras ou la cuisse : jamais un mélange direct tronc / avant-bras
    const nearF = sstep(0.15, 0.45, wT / (wT + wF + 1e-6)), nearB = sstep(0.15, 0.45, wT / (wT + wB + 1e-6));
    let sF = legParam(fl.J, px, py, false, 0); sF = lerpS(sF, Math.min(sF, 0.6), nearF);
    chain(sF, 4, 0.3, legBone(side, 0), acc, ws * wF * fFade);
      // arrière : le haut de la cuisse se fond dans le bassin
      const hFade = sstep(def.hFade[0], def.hFade[1], py);
      acc[PELVIS] += ws * wB * (1 - hFade);
      let sB = legParam(hl.J, px, py, true, def.kneeUp); sB = lerpS(sB, Math.min(sB, 0.6), nearB);
    chain(sB, 4, 0.3, legBone(2 + side, 0), acc, ws * wB * hFade);
    }
    // queue
    chain(clamp(G.tailT, 0, 1) * TAIL_N, TAIL_N, 0.3, TAIL0, acc, wTa);
    // les 4 os les plus influents
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      let bi = 0, bw = -1;
      for (let j = 0; j < NB; j++) if (acc[j] > bw) { bw = acc[j]; bi = j; }
      top[k] = bi; topW[k] = bw > 0 ? bw : 0; sum += topW[k]; acc[bi] = -1;
    }
    let left = 255;
    for (let k = 0; k < 4; k++) { const b = k < 3 ? Math.floor(topW[k] / (sum || 1) * 255) : left; idx[o + k] = top[k]; wts[o + k] = b; left -= b; }
  }
  return { LEGS, TJ, TR, SPINE, NECK_A, NECK_M, HEAD_PIVOT, EARS, JAW_P, JAW_AX, skinWeights };
}

// Le chaton
const S = CAT_SHAPE;
const CAT_DEF = {
  G: S.G, NECK_A: S.NECK_A, HEAD_PIVOT: S.HEAD_PIVOT, TAIL: S.TAIL, EAR: S.EAR, RH: S.RH, h2w: S.h2w,
  // mâchoire (repère de la tête) : charnière, et la zone qui la suit, sous la bouche (y) et vers l'avant (x)
  JAW: { hinge: [-0.4, -1.8], y: [-2.65, -2.15], x: [0.9, 2.0] }, earFade: [-0.4, 0.8],
  // Colonne : L1 jonction lombaires / bassin, L0 jonction thorax / lombaires.
  SPINE: { L1: [-4.2, 10.4, 0], L0: [0.6, 10.6, 0], PIVOT: [0, 8.5, 0], SHOULDER: [4.4, 8.6, 0] },
  FRONT: [[4.0, 8.6], [3.8, 5.3], [4.6, 2.1], [5.5, 0.9], [6.9, 0.6]],
  HIND: [[-5.2, 8.4], [-3.9, 5.1], [-6.3, 3.1], [-5.6, 1.0], [-3.6, 0.6]],
  frontDx: 0.6, frontZ: 2.7, hindDx: -0.5, hindZ: 2.95,
  scapTop: [3.0, 11.6, 2.2],
  wfWidth: 1.3, spineFade: 1.8, scapR: [1.8, 4.4], scapY: 9.2, scapZ: [1.0, 2.6],
  fFade: [10.0, 7.9], sTop: [13.2, 10.8], hFade: [10.8, 7.2], kneeUp: 1.6,
};
const CAT_RIG = makeRig(CAT_DEF);

// taille du chat dans le monde : le maillage et le squelette sont modelés à l'échelle 1, le chat est affiché un peu plus petit
const CAT_SIZE = 0.8;

export { CAT_SIZE, ROOT, PELVIS, LUMBAR, THORAX, NECK, HEAD, TAIL0, TAIL_N, LEG0, SCAP0, NECK2, JAW, EAR0, NB, legBone, makeRig, CAT_RIG };
