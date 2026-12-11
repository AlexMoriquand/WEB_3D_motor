// Corps provisoire de l'humain : un mannequin lisse, sans texture, sculpté par le code (surface implicite, SDF),
// à la manière du chat et du berger. Il sera remplacé par le modèle 3D fourni plus tard : seul ce fichier change alors,
// le squelette (skeleton.js) et les animations (motion.js) restent les mêmes.
// Ce fichier fournit : sdf / grad (la forme), skinWeights (les os qui portent chaque point de la peau) et shadeVertex (gris uni + creux).
import { clamp, sstep, vnorm, vcross, vsub, vdot } from '../../moteur/maths.js?v=3a843b11ee';
import { ell, sph, rcone, smin, smax } from '../../moteur/formes.js?v=3a843b11ee';
import { B, NB, defaultJoints, defaultEnds, DIGITS, digitJoints } from './squelette.js?v=3a843b11ee';

const J = defaultJoints(), E = defaultEnds();
const R = n => J['Right' + n];          // articulations du côté droit : la forme est décrite pour z > 0 puis reflétée
const BOX = [-10, -0.7, -28, 23.5, 99, 56];          // boîte qui contient le corps : x0, y0, z0, puis ses tailles

/* ---------- Petits outils ---------- */
// ellipsoïde orienté : centre c, axes u (long), v, w (unitaires), rayons ru, rv, rw
function oframe(c, u, ref) {
  u = vnorm(u); let v = vsub(ref, u.map(x => x * vdot(ref, u))); v = vnorm(v);
  const w = vcross(u, v);
  return { c, u, v, w };
}
const oell = (x, y, z, F, ru, rv, rw, cu = 0, cv = 0, cw = 0) => {
  const dx = x - F.c[0], dy = y - F.c[1], dz = z - F.c[2];
  return ell(dx * F.u[0] + dy * F.u[1] + dz * F.u[2], dx * F.v[0] + dy * F.v[1] + dz * F.v[2], dx * F.w[0] + dy * F.w[1] + dz * F.w[2], cu, cv, cw, ru, rv, rw);
};
// boîte arrondie dans un repère local (a, b, c) : demi-tailles ha, hb, hc, arrondi r
function rboxL(a, b, c, ca, cb, cc, ha, hb, hc, r) {
  const qa = Math.abs(a - ca) - ha + r, qb = Math.abs(b - cb) - hb + r, qc = Math.abs(c - cc) - hc + r;
  return Math.hypot(Math.max(qa, 0), Math.max(qb, 0), Math.max(qc, 0)) + Math.min(Math.max(qa, qb, qc), 0) - r;
}
const at = (p, u, k, v = [0, 0, 0], kv = 0, w = [0, 0, 0], kw = 0) => [p[0] + u[0] * k + v[0] * kv + w[0] * kw, p[1] + u[1] * k + v[1] * kv + w[1] * kw, p[2] + u[2] * k + v[2] * kv + w[2] * kw];
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const SILH = { thigh: 0 };   // haut des cuisses : 0 = dans l'axe de la hanche (silhouette masculine), 1 = décalé vers l'extérieur (ancienne)

/* ---------- Membres : repères pris sur le squelette au repos ---------- */
const SH = R('Arm'), EL = R('ForeArm'), WR = R('Hand'), FT = E.RightHandEnd;
const dUA = vnorm(vsub(EL, SH)), dFA = vnorm(vsub(WR, EL)), dHA = vnorm(vsub(FT, WR));
const fUA = oframe(SH, dUA, X), fFA = oframe(EL, dFA, X);
// main : a le long de la main, b vers le pouce (avant), c vers la paume (côté du corps)
const fHA = (() => { const F = oframe(WR, dHA, X); return { c: WR, u: F.u, v: F.v, w: F.w[2] < 0 ? F.w : F.w.map(x => -x) }; })();
const HIP = R('UpLeg'), KN = R('Leg'), AN = R('Foot');
const dTH = vnorm(vsub(KN, HIP)), dSH = vnorm(vsub(AN, KN));
const fTH = oframe(HIP, dTH, X), fSH = oframe(KN, dSH, X);
const fu = vnorm([R('ToeBase')[0] - AN[0], 0, R('ToeBase')[2] - AN[2]]), fs = vcross(fu, Y).map(x => -x);   // fs : vers l'extérieur du pied
const fFT = { c: AN, u: fu, v: Y, w: fs };

// le tout, précalculé : centres des ellipsoïdes orientés
const ARM = {
  delt: at(SH, dUA, 1.6, X, -0.2, Z, 0.9),
  bic: oframe(at(SH, dUA, 9.6, fUA.v, 0.95), dUA, X), tri: oframe(at(SH, dUA, 8.2, fUA.v, -1.05), dUA, X),
  elb: at(EL, fUA.v, -0.45),
  flex: oframe(at(EL, dFA, 3.9, fFA.v, 0.2), dFA, X),
  wrist: oframe(at(WR, dFA, -0.2), dFA, fHA.v),
};
const LEG = {
  th0: at(HIP, dTH, 2.0, Z, 0.7 * SILH.thigh),
  quad: oframe(at(HIP, dTH, 11.0, fTH.v, 1.9, fTH.w, 0.45), dTH, X),
  ham: oframe(at(HIP, dTH, 10.5, fTH.v, -1.9, fTH.w, 0.2), dTH, X),
  add: oframe(at(HIP, dTH, 6.5, fTH.w, -1.85), dTH, X),
  pat: at(KN, X, 2.6, Y, 0.8),
  calfL: oframe(at(KN, dSH, 6.2, fSH.v, -1.75, fSH.w, 0.65), dSH, X),
  calfM: oframe(at(KN, dSH, 7.4, fSH.v, -1.5, fSH.w, -0.75), dSH, X),
  tib: oframe(at(KN, dSH, 7.0, fSH.v, 1.15, fSH.w, 0.45), dSH, X),
  achA: at(KN, dSH, 15.0, fSH.v, -1.5), achB: at(AN, X, -1.85, Y, 0.6),
  malO: at(AN, fs, 1.45, fu, -0.2), malI: at(AN, fs, -1.35, fu, 0.2, Y, 0.4),
};

// distances aux grandes parties du corps, gardées après chaque appel de sdf() : skinWeights() s'en sert
// (pour la main : la paume, chaque doigt, et la position du point dans le repère de la main)
const PART = { t: 0, n: 0, h: 0, ua: 0, fa: 0, hd: 0, th: 0, sh: 0, ft: 0, palm: 9, dg: [9, 9, 9, 9, 9], ha: 0, hb: 0, hc: 0 };

// doigts : position en largeur (côté pouce > 0), longueur, rayon (index, majeur, annulaire, auriculaire) ; mesures partagées avec le squelette
const FINGERS = DIGITS.fingers, THUMB = DIGITS.thumb;
const DIGIT_J = [0, 1, 2, 3, 4].map(digitJoints);           // articulations de chaque doigt, repère de la main
/* ---------- Forme ---------- */
// forme symétrique qui déborde du plan médian : ses deux moitiés sont fondues doucement (sans pli au milieu)
const both = (z, f, k) => smin(f(z), f(-z), k);
// Silhouette masculine (10 déc. 2026, « un personnage sans forme féminine ») : bassin étroit, fesses et hanches discrètes,
// taille droite (pas de taille de guêpe), thorax et dos larges en V, pectoraux plats, cou épais.
function torso(x, y, z, az) {
  let t = ell(x, y, z, -0.7, 50.8, 0, 6.1, 6.0, 7.7);                               // bassin, étroit
  t = smin(t, both(z, w => ell(x, y, w, -3.2, 48.2, 3.5, 2.9, 4.4, 3.5), 1.0), 2.0); // fessiers, plats
  t = smin(t, ell(x, y, az, -0.4, 49.0, 5.4, 2.8, 3.6, 1.7), 2.0);                  // hanches, discrètes
  t = smin(t, ell(x, y, z, 0.2, 58.4, 0, 5.6, 7.2, 8.4), 4.0);                      // ventre et taille, droits
  t = smin(t, ell(x, y, z, -0.7, 68.0, 0, 6.4, 9.0, 9.2), 3.2);                     // cage thoracique, large
  t = smin(t, both(z, w => ell(x, y, w, 1.7, 72.3, 4.4, 2.7, 2.9, 4.7), 1.6), 2.2); // pectoraux, plats et hauts
  t = smin(t, ell(x, y, z, 0.4, 75.8, 0, 4.6, 3.5, 9.0), 2.4);                      // haut de la poitrine
  t = smin(t, ell(x, y, az, -3.5, 72.2, 4.6, 2.5, 5.0, 4.3), 2.6);                  // omoplates
  t = smin(t, ell(x, y, az, -2.6, 66.0, 6.6, 3.0, 6.4, 2.3), 2.4);                  // grands dorsaux : le dos en V
  t = smin(t, ell(x, y, az, -3.6, 59.0, 2.6, 2.3, 7.0, 2.5), 2.0);                  // muscles le long de la colonne
  t = smin(t, both(z, w => rcone(x, y, w, -1.6, 80.4, 1.2, -0.9, 77.9, 9.0, 3.1, 2.3), 1.5), 1.7);   // trapèzes
  return t;
}
function neck(x, y, z) { return rcone(x, y, z, -0.9, 78.6, 0, 0.1, 87.0, 0, 3.55, 3.1); }
// la tête, autour de son centre : face vers +x
const HC = [0.4, 90.6, 0];
// l'œil (côté +z, repère de la tête) : centre, rayon, regard ; dessiné par le programme des yeux des animaux
const EYE_H = { c: [3.75, 0.25, 1.95], r: 1.22, rl: 1.27, f: [Math.cos(0.12), 0, Math.sin(0.12)], u: [0, 1, 0], au: 0.78, al: -0.92 };
function head(x, y, z, az) {
  const lx = x - HC[0], ly = y - HC[1], lz = z, la = az;
  let h = ell(lx, ly, lz, -0.9, 0.9, 0, 5.35, 5.4, 4.45);                           // crâne
  h = smin(h, ell(lx, ly, lz, 2.3, 1.7, 0, 3.0, 3.6, 3.75), 1.5);                    // front
  h = smin(h, ell(lx, ly, lz, 2.7, -1.8, 0, 2.6, 3.2, 3.4), 1.4);                    // joues et mâchoire supérieure
  h = smin(h, ell(lx, ly, lz, 1.9, -4.0, 0, 3.4, 2.4, 3.6), 1.2);                    // mâchoire, large
  h = smin(h, ell(lx, ly, la, -0.2, -3.6, 3.2, 1.8, 1.8, 1.15), 1.0);                // angles de la mâchoire, carrés
  h = smin(h, ell(lx, ly, lz, 4.2, -5.35, 0, 1.3, 1.2, 1.75), 1.0);                  // menton, carré
  h = smin(h, ell(lx, ly, lz, 4.5, 1.35, 0, 1.1, 0.85, 3.4), 0.8);                   // arcades sourcilières
  h = smin(h, ell(lx, ly, la, 3.55, -0.95, 2.8, 1.5, 1.0, 1.0), 0.9);                // pommettes
  h = smin(h, ell(lx, ly, la, 2.5, -2.5, 2.1, 2.5, 2.5, 1.7), 1.3);                  // joues
  // style Pixar : de grands yeux ronds (dessinés à part, comme ceux des animaux : iris, pupille, reflets, paupières) ;
  // la peau est creusée autour du globe pour qu'il s'y loge
  h = smax(h, -sph(lx, ly, la, EYE_H.c[0], EYE_H.c[1], EYE_H.c[2], EYE_H.r + 0.12), 0.35);
  let n = rcone(lx, ly, lz, 4.95, 0.4, 0, 5.95, -1.5, 0, 0.42, 0.6);                 // nez
  n = smin(n, sph(lx, ly, lz, 5.8, -1.6, 0, 0.65), 0.4);
  n = smin(n, ell(lx, ly, la, 5.35, -1.85, 0.7, 0.58, 0.45, 0.5), 0.3);              // narines
  h = smin(h, n, 0.5);
  h = smin(h, ell(lx, ly, lz, 4.75, -3.25, 0, 0.62, 0.32, 1.45), 0.5);               // lèvre supérieure, fine
  h = smin(h, ell(lx, ly, lz, 4.6, -3.9, 0, 0.6, 0.34, 1.25), 0.5);                  // lèvre inférieure, fine
  let e = ell(lx, ly, la, -0.6, -0.4, 4.25, 1.05, 1.7, 0.5);                         // oreilles
  e = smax(e, -ell(lx, ly, la, -0.4, -0.3, 4.8, 0.65, 1.15, 0.42), 0.2);
  // cheveux courts : une calotte collée au crâne sur les côtés, un peu de volume sur le dessus et une petite mèche
  // relevée ; dégagée devant le visage et au-dessus des oreilles, coupée court dans la nuque
  let c = ell(lx, ly, lz, -1.0, 1.9, 0, 6.05, 6.0, 4.95);
  c = smax(c, lx - 3.0 - 0.32 * ly + 0.25 * Math.max(0, 3.5 - ly), 0.6);           // la ligne du front
  c = smin(c, ell(lx, ly, lz, 2.4, 5.3, 0.5, 2.5, 1.35, 2.7), 0.9);                // la mèche, relevée
  c = smax(c, -(ly + 0.4 + 3.2 * Math.max(0, Math.min(1, -lx / 4.5))), 0.6);       // au-dessus des oreilles, nuque dégagée
  const sk = smin(h, e, 0.4);
  PART.hair = c; PART.skinH = sk;
  return smin(sk, c, 0.45);
}
function arm(x, y, z) {
  const A = ARM;
  let ua = rcone(x, y, z, SH[0], SH[1], SH[2], EL[0], EL[1], EL[2], 2.95, 2.2);      // bras
  ua = smin(ua, ell(x, y, z, A.delt[0], A.delt[1], A.delt[2], 3.6, 4.5, 3.15), 1.6);  // deltoïde
  ua = smin(ua, oell(x, y, z, A.bic, 5.0, 2.2, 2.05), 1.0);                          // biceps
  ua = smin(ua, oell(x, y, z, A.tri, 5.5, 2.1, 2.2), 1.0);                           // triceps
  ua = smin(ua, sph(x, y, z, A.elb[0], A.elb[1], A.elb[2], 1.85), 1.0);              // coude
  let fa = rcone(x, y, z, EL[0], EL[1], EL[2], WR[0], WR[1], WR[2], 2.3, 1.4);       // avant-bras
  fa = smin(fa, oell(x, y, z, A.flex, 4.3, 2.35, 2.1), 1.2);
  fa = smin(fa, oell(x, y, z, A.wrist, 1.35, 1.75, 1.0), 0.6);                       // poignet, plus large que épais
  // main en moufle : paume, doigts serrés légèrement repliés, pouce
  const F = fHA, dx = x - F.c[0], dy = y - F.c[1], dz = z - F.c[2];
  const a = dx * F.u[0] + dy * F.u[1] + dz * F.u[2], b = dx * F.v[0] + dy * F.v[1] + dz * F.v[2], c = dx * F.w[0] + dy * F.w[1] + dz * F.w[2];
  let hd = rboxL(a, b, c, 3.0, 0.0, 0.1, 2.75, 2.0, 0.72, 0.65);                   // paume
  const palm = smin(hd, ell(a, b, c, 2.2, 1.25, 0.7, 1.9, 1.0, 0.75), 0.6);          // paume et éminence du pouce
  // quatre doigts serrés, un peu repliés vers la paume (repos) ; les sillons entre eux suffisent à les lire
  const dg = PART.dg;
  FINGERS.forEach(([fb, L, r], i) => {
    const m = [5.4 + L * 0.5, fb * 0.97, 0.5], t = [5.4 + L * 0.9, fb * 0.92, 1.45];
    let fg = rcone(a, b, c, 5.0, fb, 0.15, m[0], m[1], m[2], r, r * 0.92);
    fg = Math.min(fg, rcone(a, b, c, m[0], m[1], m[2], t[0], t[1], t[2], r * 0.92, r * 0.8));
    hd = smin(hd, fg, 0.28); dg[i + 1] = fg;
  });
  const th = rcone(a, b, c, THUMB[0][0], THUMB[0][1], THUMB[0][2], THUMB[1][0], THUMB[1][1], THUMB[1][2], 0.92, 0.6);
  hd = smin(hd, th, 0.5); dg[0] = th;                                                // pouce
  hd = smin(hd, ell(a, b, c, 2.2, 1.25, 0.7, 1.9, 1.0, 0.75), 0.6);                  // éminence du pouce
  PART.ua = ua; PART.fa = fa; PART.hd = hd; PART.palm = palm; PART.ha = a; PART.hb = b; PART.hc = c;
  return smin(smin(ua, fa, 1.0), hd, 0.7);
}
function leg(x, y, z) {
  const L = LEG;
  let th = rcone(x, y, z, L.th0[0], L.th0[1], L.th0[2], KN[0], KN[1], KN[2], 4.35, 3.6);   // cuisse, droite
  th = smin(th, oell(x, y, z, L.quad, 8.6, 3.3, 3.3), 1.6);                              // quadriceps
  th = smin(th, oell(x, y, z, L.ham, 8.8, 3.1, 3.3), 1.6);                               // ischio-jambiers
  th = smin(th, oell(x, y, z, L.add, 7.0, 3.0, 2.1), 1.6);                               // adducteurs
  th = smin(th, ell(x, y, z, KN[0] + 0.4, KN[1], KN[2], 3.0, 3.2, 3.1), 1.4);            // genou
  th = smin(th, sph(x, y, z, L.pat[0], L.pat[1], L.pat[2], 1.35), 1.0);                  // rotule
  let sh = rcone(x, y, z, KN[0], KN[1], KN[2], AN[0], AN[1], AN[2], 3.15, 1.7);          // jambe
  sh = smin(sh, oell(x, y, z, L.calfL, 6.2, 2.4, 2.2), 1.2);                             // mollet
  sh = smin(sh, oell(x, y, z, L.calfM, 6.0, 2.4, 2.3), 1.2);
  sh = smin(sh, oell(x, y, z, L.tib, 6.5, 1.5, 1.5), 1.0);
  sh = smin(sh, rcone(x, y, z, L.achA[0], L.achA[1], L.achA[2], L.achB[0], L.achB[1], L.achB[2], 1.2, 0.85), 1.0);   // tendon d'Achille
  sh = smin(sh, sph(x, y, z, L.malO[0], L.malO[1], L.malO[2], 0.95), 0.6);              // chevilles
  sh = smin(sh, sph(x, y, z, L.malI[0], L.malI[1], L.malI[2], 0.95), 0.6);
  // pied : talon, voûte, avant-pied, orteils ; la plante est aplatie au sol
  const dx = x - AN[0], dy = y - AN[1], dz = z - AN[2];
  const u = dx * fu[0] + dz * fu[2], v = dy, w = dx * fs[0] + dz * fs[2];
  let ft = sph(u, v, w, -1.5, -2.35, 0, 1.95);
  ft = smin(ft, ell(u, v, w, 2.9, -2.5, 0.15, 5.0, 2.0, 2.4), 1.5);
  ft = smin(ft, rcone(u, v, w, 0, -0.3, 0, 6.0, -2.4, 0, 2.0, 1.35), 1.2);
  ft = smin(ft, ell(u, v, w, 7.2, -3.2, 0.25, 2.2, 1.15, 2.85), 0.9);
  ft = smin(ft, ell(u, v, w, 9.3, -3.55, 0.1, 1.75, 0.78, 2.5), 0.6);
  ft = smin(ft, ell(u, v, w, 9.85, -3.35, -1.4, 1.4, 0.86, 1.1), 0.4);
  ft = smax(ft, 0.05 - y, 0.45);
  PART.th = th; PART.sh = sh; PART.ft = ft;
  return smin(smin(th, sh, 1.2), ft, 1.1);
}

// bornes grossières : loin d'un membre, inutile de calculer ses détails
const capsule = (x, y, z, a, b, r) => rcone(x, y, z, a[0], a[1], a[2], b[0], b[1], b[2], r, r);
const LB0 = [HIP[0], HIP[1] + 2, HIP[2]], LB1 = [AN[0] + fu[0] * 4.5, 2.5, AN[2] + fu[2] * 4.5];
function sdf(x, y, z) {
  const az = Math.abs(z), sz = z < 0 ? -1 : 1;
  const t = torso(x, y, z, az), n = neck(x, y, z);
  let d = smin(t, n, 2.0);
  const hb = sph(x, y, z, HC[0] + 0.8, HC[1] - 0.4, 0, 9.0);
  const h = hb > 3 ? hb : head(x, y, z, az);
  if (hb > 3) { PART.hair = 9; PART.skinH = hb; }
  d = smin(d, h, 1.4);
  const ab = capsule(x, y, az, SH, FT, 6.2);
  const a = ab > 3 ? ab : arm(x, y, az);
  if (ab > 3) { PART.ua = PART.fa = PART.hd = PART.palm = ab; PART.dg.fill(ab + 1); }
  const ks = Math.hypot(x - SH[0], y - SH[1], az - SH[2]), ka = 0.15 + 1.75 * (1 - sstep(3.5, 8.5, ks));
  d = smin(d, a, ka);
  const lb = y > 57 ? y - 56 : capsule(x, y, az, LB0, LB1, 10);
  const l = lb > 3 ? lb : leg(x, y, az);
  if (lb > 3) { PART.th = PART.sh = PART.ft = lb; }
  d = smin(d, l, 2.4);
  PART.t = t; PART.n = n; PART.h = h; PART.side = sz;
  return d;
}
function grad(x, y, z, e) {
  const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
  return [a - b - c + d, -a - b + c + d, -a + b - c + d];
}

/* ---------- Poids de peau ---------- */
// Position le long d'une chaîne d'articulations (0 à n-1) : mélange doux des segments les plus proches.
function chainS(x, y, z, P) {
  const n = P.length - 1, D = new Array(n), S = new Array(n);
  let dmin = 1e9;
  for (let k = 0; k < n; k++) {
    const a = P[k], b = P[k + 1], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const h = clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    D[k] = Math.hypot(x - a[0] - bx * h, y - a[1] - by * h, z - a[2] - bz * h); S[k] = k + h;
    if (D[k] < dmin) dmin = D[k];
  }
  let sw = 0, s = 0;
  for (let k = 0; k < n; k++) { const w = Math.exp(-(D[k] - dmin) / 0.5); sw += w; s += w * S[k]; }
  return s / sw;
}
const ARM_CH = [SH, EL, WR, FT], LEG_CH = [HIP, KN, AN];
const W = new Float32Array(NB);
const DIGIT_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const add = (b, w) => { if (w > 0) W[b] += w; };
// Chaque point de la peau est rattaché à une grande partie (tronc, cou, tête, bras, jambe, pied) selon sa distance
// à chacune, puis réparti entre les os de cette partie le long de la chaîne, avec des fondus autour des articulations.
function skinWeights(x, y, z, bIdx, bW, off) {
  const P = PART, side = P.side, az = Math.abs(z), S = side < 0 ? 'Left' : 'Right';
  const b = n => B[S + n];
  W.fill(0);
  const tau = 0.45, dm = Math.min(P.t, P.n, P.h, P.ua, P.fa, P.hd, P.th, P.sh, P.ft);
  const e = d => Math.exp(-(d - dm) / tau);
  const eT = e(P.t), eN = e(P.n), eH = e(P.h), eA = e(Math.min(P.ua, P.fa, P.hd)), eL = e(Math.min(P.th, P.sh)), eF = e(P.ft);
  const sum = eT + eN + eH + eA + eL + eF;
  // tronc : bassin, lombaires, bas et haut du thorax selon la hauteur ; le haut des épaules suit la clavicule
  {
    const w = eT / sum, j1 = sstep(56.5 - 2.8, 56.5 + 2.8, y), j2 = sstep(63.5 - 3, 63.5 + 3, y), j3 = sstep(70.5 - 3.5, 70.5 + 3.5, y);
    const clav = sstep(3.8, 8.0, az) * sstep(72.5, 77.0, y) * 0.8;
    add(B.Hips, w * (1 - j1)); add(B.Spine, w * j1 * (1 - j2)); add(B.Spine1, w * j2 * (1 - j3));
    add(B.Spine2, w * j3 * (1 - clav)); add(b('Shoulder'), w * j3 * clav);
  }
  // cou : du haut du thorax à la tête
  {
    const w = eN / sum, k1 = sstep(80 - 1.5, 80 + 1.5, y), k2 = sstep(86.2 - 1.2, 86.2 + 1.2, y);
    add(B.Spine2, w * (1 - k1)); add(B.Neck, w * k1 * (1 - k2)); add(B.Head, w * k2);
  }
  add(B.Head, eH / sum);
  // bras : clavicule (près de l'épaule), bras, avant-bras ; la main a sa propre partie
  {
    const w = eA / sum, s = chainS(x, y, az, ARM_CH);
    const hand = sstep(-0.3, 0.3, P.fa - P.hd) * sstep(1.75, 2.0, s);
    const el = sstep(0.9, 1.1, s), clav = (1 - sstep(-0.1, 0.32, s)) * 0.6;
    add(b('Shoulder'), w * (1 - hand) * (1 - el) * clav); add(b('Arm'), w * (1 - hand) * (1 - el) * (1 - clav));
    add(b('ForeArm'), w * (1 - hand) * el);
    // la main : la paume suit l'os de la main, chaque doigt ses trois phalanges (fondu doux aux articulations)
    const wh = w * hand;
    if (wh > 0) {
      const dmin = Math.min(P.palm, ...P.dg), ep = Math.exp(-(P.palm - dmin) / 0.2);
      const ed = P.dg.map(d => Math.exp(-(d - dmin) / 0.2)), es = ep + ed.reduce((x, y) => x + y, 0);
      add(b('Hand'), wh * ep / es);
      ed.forEach((e, k) => {
        if (e / es < 1e-3) return;
        const sd = chainS(P.ha, P.hb, P.hc, DIGIT_J[k]), base = 1 - sstep(-0.05, 0.3, sd), wd = wh * e / es;
        const j1 = sstep(0.85, 1.15, sd), j2 = sstep(1.85, 2.15, sd), nm = 'Hand' + DIGIT_NAMES[k];
        add(b('Hand'), wd * base);
        add(b(nm + 1), wd * (1 - base) * (1 - j1)); add(b(nm + 2), wd * (1 - base) * j1 * (1 - j2)); add(b(nm + 3), wd * (1 - base) * j2);
      });
    }
  }
  // jambe : le haut de la cuisse reste en partie avec le bassin
  {
    const w = eL / sum, s = chainS(x, y, az, LEG_CH);
    const kn = sstep(0.9, 1.1, s), crotch = (1 - sstep(0.6, 2.8, az)) * sstep(37, 44, y) * 0.9;   // l'entrejambe suit le bassin
    const hips = Math.max((1 - sstep(0.02, 0.28, s)) * 0.55, crotch);
    add(B.Hips, w * (1 - kn) * hips); add(b('UpLeg'), w * (1 - kn) * (1 - hips)); add(b('Leg'), w * kn);
  }
  // pied : talon et voûte, puis les orteils au-delà de leur base
  {
    const w = eF / sum, u = (x - AN[0]) * fu[0] + (az - AN[2]) * fu[2], toe = sstep(6.6, 7.8, u);
    add(b('Foot'), w * (1 - toe)); add(b('ToeBase'), w * toe);
  }
  // on garde les 4 os les plus influents
  const top = [0, 0, 0, 0], tw = [0, 0, 0, 0];
  for (let j = 0; j < NB; j++) { const v = W[j]; if (v > tw[3]) { let k = 3; while (k > 0 && v > tw[k - 1]) { tw[k] = tw[k - 1]; top[k] = top[k - 1]; k--; } tw[k] = v; top[k] = j; } }
  const s4 = tw[0] + tw[1] + tw[2] + tw[3] || 1;
  let left = 255;
  for (let k = 0; k < 4; k++) { const v = k < 3 ? Math.floor(tw[k] / s4 * 255) : left; bIdx[off + k] = top[k]; bW[off + k] = v; left -= v; }
}

/* ---------- Couleurs, style film d'animation : peau chaude, t-shirt corail à col rond, jean, baskets, cheveux châtains courts ---------- */
// (couleurs sRGB ; les creux restent un peu plus sombres)
const PAL_H = { skin: [0.93, 0.72, 0.58], lip: [0.84, 0.60, 0.52], cheek: [0.95, 0.66, 0.58], hair: [0.30, 0.19, 0.11], brow: [0.22, 0.13, 0.08],
  shirt: [0.93, 0.45, 0.36], jean: [0.25, 0.36, 0.56], shoe: [0.96, 0.95, 0.92], sole: [0.93, 0.45, 0.36] };
const ZERO = [0, 0, 0];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Les limites entre deux couleurs sont des fondus de la largeur d'environ trois sommets : jamais de bord en escalier.
function colorAt(x, y, z) {
  sdf(x, y, z);
  const P = PART, az = Math.abs(z), lx = x - HC[0], ly = y - HC[1];
  const hand = Math.min(P.palm, ...P.dg, P.hd), legs = Math.min(P.th, P.sh), m = Math.min(P.t, P.n, P.h, P.ua, P.fa, hand, legs, P.ft);
  if (P.ft <= m + 0.02) return mixc(PAL_H.sole, PAL_H.shoe, ss(1.2, 2.2, y));          // baskets, semelle corail
  if (legs <= m + 0.02) return mixc(PAL_H.shoe, PAL_H.jean, ss(7.2, 8.4, y));
  if (P.t <= m + 0.02 || P.n <= m + 0.02) {
    // le tronc et le cou : jean jusqu'aux hanches, t-shirt, encolure ronde un peu plus basse devant
    const neckY = 79.2 - 1.3 * ss(-1, 3.5, x) + 0.13 * az * az;                      // l'encolure ronde, ras du cou, un peu plus basse devant
    const top = mixc(PAL_H.shirt, PAL_H.skin, ss(neckY - 0.45, neckY + 0.45, y));
    return mixc(PAL_H.jean, top, ss(51.9, 52.9, y));
  }
  if (P.ua <= m + 0.02) {                                                                // manche courte : la moitié haute du bras
    const u = (x - SH[0]) * dUA[0] + (y - SH[1]) * dUA[1] + (az - SH[2]) * dUA[2];
    return mixc(PAL_H.shirt, PAL_H.skin, ss(6.0, 7.0, u));
  }
  if (P.h <= m + 0.02) {
    let c = PAL_H.skin;
    const ck = Math.max(0, 1 - Math.hypot(lx - 3.4, ly + 1.6, az - 2.7) / 1.5);          // joues à peine rosées
    c = mixc(c, PAL_H.cheek, 0.12 * ck * ck);
    // lèvres : à peine plus foncées que la peau
    const lip = ss(-4.35, -4.05, ly) * (1 - ss(-3.15, -2.9, ly)) * (1 - ss(1.0, 1.45, az)) * ss(4.0, 4.4, lx);
    c = mixc(c, PAL_H.lip, 0.4 * lip);
    // sourcils : un trait épais et presque droit au-dessus de chaque œil
    const by = 2.2 + 0.1 * Math.sin(Math.PI * Math.max(0, Math.min(1, (az - 0.75) / 2.4)));
    const brow = (1 - ss(0.3, 0.52, Math.abs(ly - by))) * ss(0.6, 0.95, az) * (1 - ss(2.8, 3.25, az)) * ss(3.3, 3.8, lx);
    c = mixc(c, PAL_H.brow, 0.92 * brow);
    // cheveux : là où la calotte passe devant la peau, avec un fondu
    return mixc(c, PAL_H.hair, ss(-0.18, 0.18, P.skinH - P.hair));
  }
  return PAL_H.skin;
}
function shadeVertex(x, y, z, nx, ny, nz, o) {
  let occ = 0;
  for (const [s, w] of [[0.6, 0.3], [1.5, 0.3], [3.0, 0.25], [5.5, 0.15]]) {
    const px = x + nx * s, py = y + ny * s, pz = z + nz * s;
    occ += w * Math.max(0, 1 - Math.min(sdf(px, py, pz), py) / s);
  }
  o.col = colorAt(x, y, z); o.ao = 1 - Math.min(0.75, occ * 1.25);
  o.tip = ZERO; o.len = 0; o.headW = 0; o.tailT = 0; o.breath = 0; o.skin = 0;
}

export { BOX, sdf, grad, skinWeights, shadeVertex, PART, EYE_H, HC as HEAD_C_H };
