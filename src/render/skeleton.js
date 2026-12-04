// Vue « squelette seul » (touche B) : le vrai squelette du chat et du berger, os par os, posé à chaque image
// par les mêmes matrices que la peau. Chaque os appartient à un os de l'animation (rig.js) ; s'il bouge mal ici,
// c'est que l'animation bouge mal.
// Anatomie d'un carnivore : 7 cervicales (l'atlas et ses ailes, l'axis et sa crête), 13 thoraciques et 13 paires de côtes
// (9 rejoignent le sternum, 3 l'arc costal, la dernière flotte), 7 lombaires, un sacrum de 3 vertèbres soudées,
// une vingtaine de caudales ; le bassin (ilium, ischium, pubis) ; l'omoplate et son épine ; humérus, radius et ulna
// (avec l'olécrane), carpe, métacarpes, phalanges et l'ergot ; fémur, rotule, tibia et fibula, le calcanéum (la pointe
// du jarret), tarse, métatarses ; le crâne avec ses orbites, ses arcades zygomatiques, ses bulles tympaniques, ses crocs.
import { vnorm, vcross, vsub, m3v } from '../utils/math.js?v=bcd1dee125';
import { PELVIS, LUMBAR, THORAX, NECK, NECK2, HEAD, JAW, TAIL0, TAIL_N, SCAP0, legBone } from '../kitten/rig.js?v=bcd1dee125';

// Un os stylisé, couché sur l'axe x de 0 à 1 : diaphyse fine, extrémités renflées (épiphyses), bouts arrondis.
function boneGeometry(NU = 14) {
  const X = [-0.05, -0.035, 0.0, 0.04, 0.10, 0.2, 0.5, 0.8, 0.9, 0.96, 1.0, 1.035, 1.05];
  const Rr = [0.0, 0.72, 1.0, 0.95, 0.72, 0.56, 0.5, 0.56, 0.72, 0.95, 1.0, 0.72, 0.0];
  const pos = [], nrm = [], idx = [];
  for (let j = 0; j < X.length; j++) {
    const a = Math.max(0, j - 1), b = Math.min(X.length - 1, j + 1), dr = (Rr[b] - Rr[a]) / (X[b] - X[a] || 1);
    for (let i = 0; i <= NU; i++) {
      const ph = i / NU * Math.PI * 2, c = Math.cos(ph), s = Math.sin(ph);
      pos.push(X[j], Rr[j] * c, Rr[j] * s);
      const n = vnorm([-dr * 0.08, c, s]);
      nrm.push(j === 0 ? -1 : j === X.length - 1 ? 1 : n[0], j === 0 || j === X.length - 1 ? 0 : n[1], j === 0 || j === X.length - 1 ? 0 : n[2]);
    }
  }
  for (let j = 0; j + 1 < X.length; j++) for (let i = 0; i < NU; i++) {
    const a = j * (NU + 1) + i, b = a + NU + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b);
  }
  const p = new Float32Array(pos);
  return { pos: p, nrm: new Float32Array(nrm), ao: new Float32Array(p.length / 3).fill(1), idx: new Uint32Array(idx) };
}
// une sphère unité (articulations, petits os ronds) ; aplatie ou étirée par sa matrice
function sphereGeometry(SU = 12, SV = 8) {
  const p = [], ix = [];
  for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) { const th = j / SV * Math.PI, ph = i / SU * 2 * Math.PI; p.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
  for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) { const a = j * (SU + 1) + i, b = a + SU + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const pos = new Float32Array(p);
  return { pos, nrm: pos, ao: new Float32Array(pos.length / 3).fill(1), idx: new Uint32Array(ix) };
}

/* ---- petits outils de vecteurs ---- */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const nrm = a => mul(a, 1 / (len(a) || 1));
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const UP = [0, 1, 0], FW = [1, 0, 0];

// matrice (colonnes) qui couche l'os unité entre p et q, avec un rayon r (ou aplati : r1 vers « wide », r2 dans l'autre sens)
function place(p, q, r, r2 = r, wide = null) {
  const ax = vsub(q, p), d = vnorm(ax);
  let e1;
  if (wide) { const w = sub(wide, mul(d, dot(wide, d))); e1 = len(w) > 1e-6 ? nrm(w) : null; }
  if (!e1) { const ref = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; e1 = vcross(vnorm(vcross(ref, d)), d); }
  const e2 = crs(d, e1);
  return new Float32Array([ax[0], ax[1], ax[2], 0, e1[0] * r, e1[1] * r, e1[2] * r, 0, e2[0] * r2, e2[1] * r2, e2[2] * r2, 0, p[0], p[1], p[2], 1]);
}
const ball = (c, r) => new Float32Array([r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, c[0], c[1], c[2], 1]);
// ellipsoïde : trois demi-axes donnés comme vecteurs
const ell = (c, X, Y, Z) => new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, c[0], c[1], c[2], 1]);
// point le long d'une polyligne (u de 0 à 1 selon la longueur) : position, tangente, indice du segment
function along(P, u) {
  const L = [0];
  for (let i = 1; i < P.length; i++) L.push(L[i - 1] + len(sub(P[i], P[i - 1])));
  const s = u * L[L.length - 1];
  let i = 1; while (i < P.length - 1 && L[i] < s) i++;
  const f = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1);
  return { p: mix(P[i - 1], P[i], f), t: nrm(sub(P[i], P[i - 1])), i: i - 1, total: L[L.length - 1] };
}

// rig : le squelette d'animation de l'espèce (makeRig) ; d : ses mesures ; shape : sa forme (tête : h2w, yeux, oreilles).
function skeletonOf(rig, d, shape) {
  const { LEGS, TJ, TR, SPINE, NECK_A, NECK_M, HEAD_PIVOT, JAW_P } = rig, s = d.scale;
  const seg = [], jnt = [];
  const S = (b, p, q, r, kind = 'bone', r2 = r, wide = null) => seg.push({ b, P: place(p, q, r, r2, wide), kind });
  const J = (b, c, r, kind = 'joint') => jnt.push({ b, P: ball(c, r), kind });
  const E = (b, c, X, Y, Z, kind = 'bone') => jnt.push({ b, P: ell(c, X, Y, Z), kind });
  const sp = d.sp || 1;                                              // hauteur des apophyses épineuses (le berger a un garrot plus marqué)

  /* ---------- la colonne vertébrale ---------- */
  const up = d.colUp || 0, lift = p => [p[0], p[1] + up, p[2]];
  const C7 = NECK_A, T13 = lift(SPINE.L0), L7 = lift(SPINE.L1), S3 = TJ[0];
  // une vertèbre : corps (cylindre court), disque entre elle et la suivante, apophyse épineuse, apophyses transverses
  function vertebra(b, c, t, k) {
    const z = nrm(crs(t, UP)), u = nrm(crs(z, t));                    // u : vers le dos, perpendiculaire à la colonne
    const hl = k.len * 0.42;
    S(b, sub(c, mul(t, hl)), add(c, mul(t, hl)), k.r);
    if (k.disc) E(b, add(c, mul(t, k.len * 0.5)), mul(t, k.len * 0.08), mul(u, k.r * 0.85), mul(z, k.r * 0.85), 'cart');   // le disque intervertébral
    if (k.spine > 0) { const base = add(c, mul(u, k.r * 0.7)); S(b, base, add(add(base, mul(u, k.spine)), mul(t, k.lean * k.spine)), k.sr || 0.11 * s, 'bone', (k.sr || 0.11 * s) * 0.55, t); }
    if (k.trans > 0) for (const sd of [-1, 1]) {
      const base = add(c, mul(z, sd * k.r * 0.8)), dir = nrm(add(add(mul(z, sd), mul(t, k.tf || 0)), mul(u, k.tu || 0)));
      S(b, base, add(base, mul(dir, k.trans)), k.tr || 0.09 * s, 'bone', (k.tr || 0.09 * s) * 0.5, t);
    }
    return { c, t, u, z };
  }
  // cervicales : C7 au garrot, C1 (l'atlas) juste derrière le crâne
  const cerv = [C7, NECK_M, HEAD_PIVOT];
  for (let k = 0; k < 7; k++) {
    const a = along(cerv, (k + 0.5) / 7), num = 7 - k, spacing = a.total / 7;  // de C7 (num 7) à C1
    const b = (k + 0.5) / 7 < 0.5 ? NECK : NECK2;
    if (num === 1) {                                                   // l'atlas : un anneau aux larges ailes
      const v = vertebra(b, a.p, a.t, { len: spacing * 0.6, r: 0.30 * s, disc: false, spine: 0, trans: 0 });
      E(b, a.p, mul(v.t, 0.22 * s), mul(v.u, 0.16 * s), mul(v.z, 1.05 * s));
    } else if (num === 2) {                                            // l'axis : la longue crête et la dent
      const v = vertebra(b, a.p, a.t, { len: spacing * 0.95, r: 0.30 * s, disc: true, spine: 0, trans: 0.35 * s, tu: -0.4 });
      S(b, add(sub(a.p, mul(v.t, spacing * 0.45)), mul(v.u, 0.55 * s)), add(add(a.p, mul(v.t, spacing * 0.55)), mul(v.u, 0.42 * s)), 0.13 * s, 'bone', 0.07 * s, v.u);
    } else vertebra(b, a.p, a.t, { len: spacing * 0.85, r: 0.30 * s, disc: true, spine: (num === 7 ? 0.55 : 0.2) * s * sp, lean: -0.1, trans: (num >= 6 ? 0.55 : 0.42) * s, tf: -0.3, tu: -0.5, tr: 0.11 * s });
  }
  // thoraciques : les apophyses épineuses, hautes au garrot, penchées vers l'arrière, puis droites (T11) et penchées vers l'avant
  const thor = [], tl = len(sub(T13, C7));
  for (let k = 0; k < 13; k++) {
    const c = mix(C7, T13, (k + 0.5) / 13), t = nrm(sub(C7, T13)), spacing = tl / 13;
    const h = (k < 3 ? 1.25 : k < 9 ? 1.25 - (k - 2) * 0.11 : k < 11 ? 0.58 : 0.5) * s * sp, lean = k < 9 ? -0.42 : k === 10 ? 0 : 0.22;
    thor.push(vertebra(THORAX, c, t, { len: spacing * 0.8, r: 0.27 * s, disc: true, spine: h, lean, trans: 0.3 * s, tu: 0.2, sr: 0.1 * s }));
  }
  // lombaires : grands corps, apophyses transverses longues tournées vers l'avant et vers le bas
  const lt = len(sub(L7, T13));
  for (let k = 0; k < 7; k++) {
    const c = mix(T13, L7, (k + 0.5) / 7), t = nrm(sub(T13, L7));
    vertebra(LUMBAR, c, t, { len: lt / 7 * 0.82, r: 0.33 * s, disc: true, spine: 0.62 * s * sp, lean: 0.35, sr: 0.13 * s, trans: (0.55 + 0.1 * Math.min(k, 4)) * s, tf: 0.55, tu: -0.35, tr: 0.13 * s });
  }
  // sacrum : trois vertèbres soudées en coin, ses ailes contre le bassin, sa crête médiane
  {
    const t = nrm(sub(L7, S3)), z = nrm(crs(t, UP)), u = nrm(crs(z, t)), L = len(sub(L7, S3));
    S(PELVIS, S3, L7, 0.62 * s, 'bone', 0.22 * s, z);
    for (let k = 0; k < 3; k++) { const c = mix(L7, S3, (k + 0.5) / 3); S(PELVIS, add(c, mul(u, 0.25 * s)), add(add(c, mul(u, 0.55 * s * sp)), mul(t, -0.1 * L)), 0.08 * s); }
    for (const sd of [-1, 1]) S(PELVIS, add(L7, mul(t, -0.12 * L)), add(add(L7, mul(t, -0.25 * L)), mul(z, sd * 0.95 * s)), 0.2 * s, 'bone', 0.1 * s, t);
  }
  // caudales : une vingtaine, de plus en plus petites, sur la courbe de la queue
  const NC = d.caudal || 20;
  for (let k = 0; k < NC; k++) {
    const a = along(TJ, (k + 0.5) / NC), b = TAIL0 + Math.min(TAIL_N - 1, a.i), rr = TR[Math.min(TR.length - 1, a.i)];
    const t = mul(a.t, -1);                                            // vers la tête
    vertebra(b, a.p, t, { len: a.total / NC * 0.78, r: Math.max(0.08 * s, rr * 0.28), disc: false, spine: k < 5 ? 0.25 * s * (1 - k / 5) : 0, lean: -0.3, sr: 0.06 * s, trans: k < 6 ? rr * 0.45 * (1 - k / 7) : 0, tr: 0.06 * s });
  }

  /* ---------- la cage thoracique : 13 paires de côtes et le sternum ---------- */
  const [cx, cy, rx, ry, rz] = d.chest, yBot = cy - ry * 0.85;
  const xMan = cx + rx * 0.88, xXip = cx - rx * 0.32;                  // le manubrium (pointe du poitrail), le xiphoïde
  const sternum = k => [xMan + (xXip - xMan) * k / 8, yBot + (d.manUp || 0) * (1 - k / 8) ** 2, 0];   // il remonte vers l'avant, dans la pointe du poitrail
  for (let k = 0; k < 8; k++) S(THORAX, sternum(k), sternum(k + 1), 0.2 * s, 'bone', 0.13 * s, UP);   // les sternèbres
  S(THORAX, sternum(8), add(sternum(8), [-0.7 * s, 0.1 * s, 0]), 0.16 * s, 'cart', 0.05 * s, [0, 0, 1]);   // l'appendice xiphoïde
  const ribEnd = [];
  for (let i = 0; i < 13; i++) {
    const V = thor[i], top = V.c[1];
    const W = rz * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, (i + 1.5) / 12)));
    const sternal = i < 9, floating = i === 12;
    const xEnd = sternal ? sternum(i * 8 / 9 + 0.5)[0] : xXip - (i - 8) * 0.22 * rx;
    const phEnd = sternal ? 0.9 : floating ? 0.62 : 0.8 - (i - 9) * 0.04;
    const bot = (sternal ? sternum(i * 8 / 9 + 0.5)[1] : yBot + (i - 8) * 0.05 * ry) + 0.15 * s, yc = (top + bot) / 2, ryy = (top - bot) / 2;
    for (const sd of [-1, 1]) {
      const pts = [];
      for (let j = 0; j <= 6; j++) {
        const ph = Math.PI * (0.1 + (phEnd - 0.1) * j / 6), g = (1 - Math.cos(ph)) / 2;
        pts.push([V.c[0] + (xEnd - V.c[0]) * Math.pow(g, 0.85), yc + ryy * Math.cos(ph), sd * W * Math.sin(ph)]);
      }
      pts[0] = add(V.c, [0, -0.1 * s, sd * 0.3 * s]);                  // la tête de la côte contre la vertèbre
      for (let j = 0; j < 6; j++) S(THORAX, pts[j], pts[j + 1], (j === 0 ? 0.1 : 0.12) * s, 'bone', 0.08 * s, FW);
      const e = pts[6];
      if (sternal) S(THORAX, e, sternum(Math.min(8, i * 8 / 9 + 0.5)).map((v, q) => q === 2 ? sd * 0.12 * s : v), 0.08 * s, 'cart');   // cartilage costal jusqu'au sternum
      else if (!floating) { const prev = ribEnd[(i - 1) * 2 + (sd > 0 ? 1 : 0)]; S(THORAX, e, mix(prev, sternum(8).map((v, q) => q === 2 ? sd * 0.2 * s : v), 0.35), 0.07 * s, 'cart'); }   // l'arc costal
      else S(THORAX, e, add(e, [-0.35 * s, -0.25 * s, 0]), 0.06 * s, 'cart');   // la côte flottante
      ribEnd.push(e);
    }
  }

  /* ---------- le bassin ---------- */
  for (const i of [2, 3]) {
    const L = LEGS[i], A = L.J[0], sd = L.side;
    const crest = [L7[0] + 0.7 * s, L7[1] + 0.35 * s, sd * 1.45 * s];
    S(PELVIS, A, crest, 0.55 * s, 'bone', 0.11 * s, UP);               // l'ilium, aile large
    S(PELVIS, crest, [L7[0] - 0.2 * s, L7[1] + 0.1 * s, sd * 0.75 * s], 0.18 * s);   // l'articulation sacro-iliaque
    const isch = [A[0] - 2.3 * s, A[1] + 0.25 * s, sd * 1.35 * s], pub = [A[0] - 0.25 * s, A[1] - 1.25 * s, sd * 0.35 * s], sym = [A[0] - 1.9 * s, A[1] - 1.05 * s, sd * 0.4 * s];
    S(PELVIS, A, isch, 0.24 * s, 'bone', 0.13 * s, UP);                // l'ischium
    J(PELVIS, isch, 0.3 * s, 'bone');                                   // la tubérosité ischiatique
    S(PELVIS, A, pub, 0.16 * s); S(PELVIS, pub, sym, 0.15 * s); S(PELVIS, sym, isch, 0.16 * s);   // pubis et branche de l'ischium : le trou obturé au milieu
    E(PELVIS, A, mul(FW, 0.5 * s), mul(UP, 0.5 * s), [0, 0, 0.22 * s]);   // l'acétabulum (la cavité de la hanche)
  }
  S(PELVIS, [LEGS[2].J[0][0] - 0.25 * s, LEGS[2].J[0][1] - 1.25 * s, 0.35 * s], [LEGS[2].J[0][0] - 1.9 * s, LEGS[2].J[0][1] - 1.05 * s, -0.4 * s], 0.12 * s, 'cart');   // la symphyse

  /* ---------- les pattes ---------- */
  const digits = (b, base, tip, sd, wide, kind) => {                  // 4 doigts de 3 phalanges, griffe au bout
    for (let k = 0; k < 4; k++) {
      const o = (k - 1.5) * wide, long = k === 1 || k === 2 ? 1 : 0.86;
      const b0 = add(base, [0, 0, sd * o * 1.1]), b3 = add(mix(base, tip, long), [0, 0, sd * o * 1.35]);
      const p1 = add(mix(b0, b3, 0.42), mul(UP, 0.14 * s)), p2 = add(mix(b0, b3, 0.72), mul(UP, 0.12 * s)), p3 = add(b3, mul(UP, -0.06 * s));
      S(b, b0, p1, 0.085 * s); S(b, p1, p2, 0.075 * s); S(b, p2, p3, 0.06 * s);
      if (kind === 'cat') S(b, p2, add(p3, [0.08 * s, 0.05 * s, 0]), 0.05 * s, 'cart');   // la griffe (rentrée)
    }
  };
  LEGS.forEach((L, i) => {
    const [J0, J1, J2, J3, J4] = L.J, sd = L.side, lb = k => legBone(i, k), med = [0, 0, -sd];
    if (L.front) {
      // l'omoplate : une lame plate, l'épine au milieu, l'acromion près de l'épaule ; le bord dorsal en cartilage
      const T = L.top, G = add(J0, [0, 0.35 * s, 0]), dir = nrm(sub(T, G)), cc = nrm(sub(FW, mul(dir, dot(FW, dir))));
      S(SCAP0 + i, G, T, 0.8 * s, 'bone', 0.07 * s, cc);
      S(SCAP0 + i, add(G, [0.05 * s, 0.2 * s, sd * 0.18 * s]), add(T, [0, -0.25 * s, sd * 0.14 * s]), 0.1 * s);
      J(SCAP0 + i, add(G, [0.2 * s, -0.1 * s, sd * 0.22 * s]), 0.16 * s, 'bone');
      S(SCAP0 + i, sub(T, mul(cc, 0.85 * s)), add(T, mul(cc, 0.75 * s)), 0.1 * s, 'cart');
      // humérus, son tubercule ; radius devant, ulna derrière avec l'olécrane au-dessus du coude
      S(lb(0), J0, J1, 0.28 * s); J(lb(0), add(J0, [0.3 * s, 0.25 * s, sd * 0.05 * s]), 0.24 * s, 'bone');
      S(lb(1), add(J1, [0.12 * s, -0.1 * s, 0]), add(J2, [0.08 * s, 0.1 * s, 0]), 0.16 * s);
      S(lb(1), add(J1, [-0.45 * s, 0.5 * s, sd * 0.05 * s]), add(J2, [-0.12 * s, 0.15 * s, sd * 0.12 * s]), 0.14 * s);
      // carpe (deux rangées et l'os accessoire qui dépasse derrière), métacarpes, l'ergot, les doigts
      for (const [dx, dy, dz] of [[0, 0.12, 0.22], [0, 0.12, -0.22], [0.05, -0.18, 0.28], [0.05, -0.18, -0.08]]) J(lb(2), add(J2, [dx * s, dy * s, dz * s]), 0.16 * s, 'bone');
      S(lb(2), J2, add(J2, [-0.55 * s, -0.08 * s, 0]), 0.12 * s);
      for (let k = 0; k < 4; k++) { const o = (k - 1.5) * 0.17 * s; S(lb(2), add(J2, [0.02 * s, -0.25 * s, sd * o * 0.8]), add(J3, [0, 0, sd * o * 1.1]), 0.08 * s); }
      S(lb(2), add(J2, [0, -0.2 * s, 0]).map((v, q) => q === 2 ? v + med[2] * 0.3 * s : v), add(mix(J2, J3, 0.45), mul(med, 0.38 * s)), 0.07 * s);   // l'ergot
      digits(lb(3), J3, J4, sd, 0.17 * s, d.claws);
    } else {
      // fémur et grand trochanter ; rotule devant le genou ; tibia et fibula ; calcanéum (la pointe du jarret)
      S(lb(0), J0, J1, 0.29 * s); J(lb(0), add(J0, [-0.15 * s, 0.4 * s, sd * 0.2 * s]), 0.24 * s, 'bone');
      J(lb(1), add(J1, [0.38 * s, 0.12 * s, 0]), 0.2 * s, 'bone');
      S(lb(1), J1, J2, 0.22 * s);
      S(lb(1), add(J1, [-0.15 * s, -0.25 * s, sd * 0.22 * s]), add(J2, [-0.05 * s, 0.35 * s, sd * 0.18 * s]), 0.08 * s);
      S(lb(2), add(J2, [0.05 * s, -0.15 * s, 0]), add(J2, [-0.8 * s, 0.6 * s, 0]), 0.17 * s);
      J(lb(2), add(J2, [0.12 * s, 0, 0]), 0.22 * s, 'bone');
      for (const [dx, dy, dz] of [[0.05, -0.38, 0.2], [0.05, -0.38, -0.2]]) J(lb(2), add(J2, [dx * s, dy * s, dz * s]), 0.15 * s, 'bone');
      for (let k = 0; k < 4; k++) { const o = (k - 1.5) * 0.17 * s; S(lb(2), add(J2, [0.04 * s, -0.5 * s, sd * o * 0.8]), add(J3, [0, 0, sd * o * 1.1]), 0.085 * s); }
      digits(lb(3), J3, J4, sd, 0.17 * s, d.claws);
    }
    for (let k = 0; k < 4; k++) J(lb(k), L.J[k], 0.2 * s);           // les articulations (en rose)
  });

  /* ---------- la tête ---------- */
  const h = shape.h2w, HS = shape.HS, EY = shape.EYE;
  jnt.push({ b: HEAD, P: ellR(h(d.skull[0] - 0.2, d.skull[1], 0), shape.RH, d.skull[2] * HS * 0.8, d.skull[3] * HS * 0.78, d.skull[4] * HS * 0.7), kind: 'bone' });   // la boîte crânienne (sous la peau et les muscles des tempes)
  S(HEAD, h(d.skull[0] - d.skull[2] * 0.75, d.skull[1] + d.skull[3] * 0.55, 0), h(d.skull[0] + d.skull[2] * 0.35, d.skull[1] + d.skull[3] * 0.72, 0), 0.12 * HS, 'bone', 0.05 * HS, [0, 0, 1]);   // la crête sagittale
  S(HEAD, h(d.muzzle[0], d.muzzle[1] + 0.35, 0), h(d.muzzle[2], d.muzzle[3] + 0.3, 0), d.muzzle[4] * HS * 0.75, 'bone', d.muzzle[4] * HS * 0.55);   // os du nez
  for (const sd of [-1, 1]) {
    S(HEAD, h(d.muzzle[0] - 0.3, d.muzzle[1] - 0.35, sd * 0.55), h(d.muzzle[2] - 0.2, d.muzzle[3] - 0.2, sd * 0.35), 0.28 * HS);   // le maxillaire
    // l'orbite : un anneau ouvert derrière l'œil
    const c = [EY.c[0], EY.c[1], sd * EY.c[2]], f = [EY.f[0], EY.f[1], sd * EY.f[2]], uu = [EY.u[0], EY.u[1], sd * EY.u[2]], vv = nrm(crs(f, uu)), ro = EY.r * 1.12;
    let prev = null;
    for (let k = 0; k <= 7; k++) {
      const a = (-0.35 + 1.55 * k / 7) * Math.PI, q = add(add(c, mul(uu, Math.cos(a) * ro)), mul(vv, Math.sin(a) * ro * sd));
      const w = h(q[0] - 0.25, q[1], q[2]);
      if (prev) S(HEAD, prev, w, 0.1 * HS);
      prev = w;
    }
    // l'arcade zygomatique, sous l'œil jusqu'à la charnière de la mâchoire
    const z0 = h(c[0] + 0.2, c[1] - ro * 0.95, sd * (Math.abs(c[2]) + 0.1)), z1 = h(d.jawHinge[0] + 0.1, d.jawHinge[1] + 0.55, sd * (Math.abs(c[2]) + 0.35)), z2 = h(d.jawHinge[0] - 0.45, d.jawHinge[1] + 0.7, sd * (Math.abs(c[2]) - 0.1));
    S(HEAD, z0, z1, 0.14 * HS, 'bone', 0.09 * HS, UP); S(HEAD, z1, z2, 0.13 * HS);
    J(HEAD, h(d.jawHinge[0] - 0.9, d.jawHinge[1] - 0.15, sd * 1.05), 0.48 * HS, 'bone');   // la bulle tympanique
    // les crocs du haut (et les incisives), la mâchoire et ses dents
    S(HEAD, h(d.muzzle[2] - 0.45, d.muzzle[3] - 0.45, sd * 0.42), h(d.muzzle[2] - 0.35, d.muzzle[3] - 0.45 - d.fang, sd * 0.45), 0.13 * HS);
    for (let k = 0; k < 3; k++) S(HEAD, h(d.muzzle[2] - 0.1 - k * 0.04, d.muzzle[3] - 0.45, sd * (0.08 + k * 0.1)), h(d.muzzle[2] - 0.08 - k * 0.04, d.muzzle[3] - 0.75, sd * (0.08 + k * 0.1)), 0.04 * HS);
    for (let k = 0; k < 3; k++) J(HEAD, h(d.muzzle[2] - 1.0 - k * 0.6, d.muzzle[3] - 0.55 + k * 0.05, sd * (0.5 + k * 0.08)), (0.15 + k * 0.03) * HS, 'bone');   // prémolaires, la carnassière
    const hinge = h(d.jawHinge[0], d.jawHinge[1], sd * 1.0), chin = h(d.jaw[2], d.jaw[3], sd * 0.3);
    S(JAW, hinge, chin, 0.2 * HS, 'bone', 0.12 * HS, UP);               // une branche de la mandibule
    S(JAW, hinge, h(d.jawHinge[0] + 0.25, d.jawHinge[1] + 0.95, sd * 1.0), 0.18 * HS, 'bone', 0.06 * HS, FW);   // l'apophyse coronoïde
    S(JAW, h(d.jaw[2] - 0.3, d.jaw[3] + 0.1, sd * 0.36), h(d.jaw[2] - 0.15, d.jaw[3] + 0.15 + d.fang * 0.8, sd * 0.4), 0.11 * HS);   // le croc du bas
    for (let k = 0; k < 3; k++) J(JAW, h(d.jaw[2] - 0.9 - k * 0.6, d.jaw[3] + 0.3, sd * (0.48 + k * 0.1)), (0.13 + k * 0.03) * HS, 'bone');
  }
  J(JAW, h(d.jaw[2], d.jaw[3], 0), 0.22 * HS, 'bone');                // la symphyse du menton
  J(JAW, JAW_P, 0.22 * s);                                             // la charnière
  return { seg, jnt };
}
// ellipsoïde orienté par la tête (crâne)
function ellR(c, R, a, b, e) {
  const X = m3v(R, a, 0, 0), Y = m3v(R, 0, b, 0), Z = m3v(R, 0, 0, e);
  return new Float32Array([X[0], X[1], X[2], 0, Y[0], Y[1], Y[2], 0, Z[0], Z[1], Z[2], 0, c[0], c[1], c[2], 1]);
}

// Tous les os d'un même os d'animation en un seul maillage (un seul dessin par os et par couleur, au lieu d'un par petit os) :
// la géométrie unité est transformée une fois pour toutes par la matrice de chaque petit os.
function bakeSkeleton(sk, boneG, sphG) {
  const groups = new Map();
  const put = (b, kind, G, P) => {
    const key = b + ':' + kind;
    if (!groups.has(key)) groups.set(key, { b, kind, pos: [], nrm: [], idx: [] });
    const g = groups.get(key), base = g.pos.length / 3;
    const a = [P[0], P[1], P[2]], bb = [P[4], P[5], P[6]], c = [P[8], P[9], P[10]], t = [P[12], P[13], P[14]];
    const n0 = crs(bb, c), n1 = crs(c, a), n2 = crs(a, bb), sg = dot(a, n0) < 0 ? -1 : 1;   // normales : l'inverse transposée
    for (let i = 0; i < G.pos.length; i += 3) {
      const x = G.pos[i], y = G.pos[i + 1], z = G.pos[i + 2];
      g.pos.push(a[0] * x + bb[0] * y + c[0] * z + t[0], a[1] * x + bb[1] * y + c[1] * z + t[1], a[2] * x + bb[2] * y + c[2] * z + t[2]);
      const nx = G.nrm[i], ny = G.nrm[i + 1], nz = G.nrm[i + 2];
      const m = [n0[0] * nx + n1[0] * ny + n2[0] * nz, n0[1] * nx + n1[1] * ny + n2[1] * nz, n0[2] * nx + n1[2] * ny + n2[2] * nz], l = (len(m) || 1) * sg;
      g.nrm.push(m[0] / l, m[1] / l, m[2] / l);
    }
    for (let i = 0; i < G.idx.length; i++) g.idx.push(base + G.idx[i]);
  };
  for (const q of sk.seg) put(q.b, q.kind === 'cart' ? 'cart' : q.kind === 'joint' ? 'joint' : 'bone', boneG, q.P);
  for (const q of sk.jnt) put(q.b, q.kind === 'joint' ? 'joint' : q.kind === 'cart' ? 'cart' : 'bone', sphG, q.P);
  return [...groups.values()].map(g => ({ b: g.b, kind: g.kind, pos: new Float32Array(g.pos), nrm: new Float32Array(g.nrm), ao: new Float32Array(g.pos.length / 3).fill(1), idx: new Uint32Array(g.idx) }));
}

export { boneGeometry, sphereGeometry, skeletonOf, bakeSkeleton };
