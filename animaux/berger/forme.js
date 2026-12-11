// Forme du berger australien : une surface implicite (SDF), sculptée comme le chaton.
// Mêmes conventions que kitten/shape.js : x vers l'avant, y vers le haut, unités proches du centimètre,
// et les mêmes noms de parties dans G (le squelette et la peinture du pelage s'en servent).
// Chien de taille moyenne, athlétique, un peu plus long que haut ; le volume de la collerette,
// du jabot et de la culotte est modelé ici, le poil long (coat.js) l'habille ensuite.
import { clamp, vnorm, vcross, vdot, vsub, vscale, rotY, rotZ, m3mul, m3v, m3t } from '../../moteur/maths.js?v=3a843b11ee';
import { ell, sph, rcone, smin, smax, sdTri } from '../../moteur/formes.js?v=3a843b11ee';

/* ---------- Tête ---------- */
// Tête en coin, crâne plat et presque aussi long que le museau, stop modéré, museau assez large.
// style Pixar : tête plus grosse (1.1 → 1.19) et grands yeux (EK : échelle de l'œil et de son orbite)
const HEAD_C = [14.4, 25.7, 0], HS = 1.19, EK = 1.42;
const RH = m3mul(rotY(0), rotZ(-0.10));                    // le museau pointe un peu vers le bas
const RHT = m3t(RH);
const h2w = (x, y, z) => { const r = m3v(RH, x * HS, y * HS, z * HS); return [r[0] + HEAD_C[0], r[1] + HEAD_C[1], r[2] + HEAD_C[2]]; };
const w2h = p => { const r = m3v(RHT, p[0] - HEAD_C[0], p[1] - HEAD_C[1], p[2] - HEAD_C[2]); return [r[0] / HS, r[1] / HS, r[2] / HS]; };
const NECK_A = [7.6, 19.4, 0], NECK_B = h2w(-1.7, -1.3, 0);
const NECK_AX = vnorm(vsub(NECK_B, NECK_A));
const HEAD_PIVOT = h2w(-2.0, -1.6, 0);
// Oreille : un triangle de cuir attaché sur le haut des côtés du crâne, un peu écarté, qui se casse
// vers le milieu ; la moitié haute retombe vers l'avant et vers le bas (oreille « rose », typique de la race).
const EAR = (() => {
  const B = [-1.3, 1.8, 2.0], T = [-1.05, 5.45, 4.0], V = vnorm(vsub(T, B));
  let W = vnorm([0.80, 0.10, 0.58]); W = vnorm(vsub(W, vscale(V, vdot(W, V))));
  const VB = 1.65, FOLD = 2.25;                          // hauteur de la cassure, angle du pli
  return { B, V, W, U: vcross(V, W), VB, FOLD, cf: Math.cos(FOLD), sf: Math.sin(FOLD) };
})();
// Œil en amande, bien écarté, regard franc un peu oblique ; mêmes champs que l'œil du chaton.
const EYE = (() => {
  const c = [2.4, 0.6, 1.5], f = vnorm([Math.cos(0.32), 0.07, Math.sin(0.32)]);   // assez rapprochés, regard droit devant
  const l0 = vnorm(vsub([0, 0, 1], vscale(f, f[2]))), u0 = vcross(l0, f), sl = 0.12;   // coin externe un peu relevé
  const u = vsub(vscale(u0, Math.cos(sl)), vscale(l0, Math.sin(sl)));
  const au = 0.62, al = -0.70;
  const nu = vsub(vscale(u, Math.cos(au)), vscale(f, Math.sin(au)));
  const nl = vscale(vsub(vscale(u, Math.cos(al)), vscale(f, Math.sin(al))), -1);
  return { c: vsub(c, vscale(f, 0.6 * (EK - 1) * 0.5)), f, u, nu, nl, au, al, r: 0.6 * EK, rl: 0.65 * EK, k: EK };
})();
// Queue entière, portée basse au repos, légèrement relevée au bout ; le panache est fait par le poil.
const TAIL = (() => {
  const P = [[-13.1, 18.5, 0], [-15.4, 17.3, 0], [-17.0, 15.0, 0], [-17.9, 12.4, 0], [-18.2, 9.9, 0], [-17.8, 7.7, 0]];
  const n = 16, x = [], y = [], z = [], r = [];
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i <= n; i++) {
    const s = i / n * (P.length - 1), k = Math.min(Math.floor(s), P.length - 2), t = s - k;
    const p0 = P[Math.max(k - 1, 0)], p1 = P[k], p2 = P[k + 1], p3 = P[Math.min(k + 2, P.length - 1)];
    x.push(cr(p0[0], p1[0], p2[0], p3[0], t)); y.push(cr(p0[1], p1[1], p2[1], p3[1], t)); z.push(cr(p0[2], p1[2], p2[2], p3[2], t));
    r.push(1.35 - 0.8 * Math.pow(i / n, 1.15));
  }
  let len = 0; for (let i = 0; i < n; i++) len += Math.hypot(x[i + 1] - x[i], y[i + 1] - y[i], z[i + 1] - z[i]);
  return { n, x, y, z, r, len, P0: P[0] };
})();

// Distances par partie, remplies à chaque appel de sdf() ; ru : profondeur dans la collerette (pour le pelage).
const G = { torso: 0, neck: 0, head: 0, ear: 0, nose: 0, fleg: 0, hleg: 0, fpaw: 9, hpaw: 9, tail: 0, tailT: 0, lx: 0, ly: 0, lz: 0, eu: 0, ev: 0, ew: 0, ed2: 9, eflap: 0, eye: 9, su: 0, sl: 0, ruff: 9, brow: 9 };

function earSdf(lx, ly, az) {
  const dx = lx - EAR.B[0], dy = ly - EAR.B[1], dz = az - EAR.B[2];
  const v = dx * EAR.V[0] + dy * EAR.V[1] + dz * EAR.V[2];
  const u = dx * EAR.U[0] + dy * EAR.U[1] + dz * EAR.U[2];
  let w = dx * EAR.W[0] + dy * EAR.W[1] + dz * EAR.W[2];
  const cv = v - 1.8, bd = Math.sqrt(u * u + cv * cv + w * w);
  if (bd > 6.4) { G.ed2 = 9; G.eflap = 0; return bd - 3.7; }
  w -= 0.2 * u * u;                                      // le pavillon se creuse vers l'avant
  // triangle du cuir : base large, pointe arrondie
  const tri = (uu, vv) => sdTri(uu, vv, -1.7, -0.6, 1.6, -0.6, 0.1, 3.95) - 0.42;
  const th = vv => 0.13 + 0.13 * clamp(1 - vv / 3.8, 0, 1);
  // partie basse, dressée
  const dl = Math.max(tri(u, v), v - EAR.VB);
  const wl = Math.abs(w) - th(v);
  // partie haute : repliée autour de la ligne de cassure, vers l'avant (+W)
  const s = (v - EAR.VB) * EAR.cf + w * EAR.sf, t = -(v - EAR.VB) * EAR.sf + w * EAR.cf;
  const du = Math.max(tri(u, EAR.VB + s), -s);
  const wu = Math.abs(t) - th(EAR.VB + s);
  const box = (d2, dw) => { const ox = d2 > 0 ? d2 : 0, oy = dw > 0 ? dw : 0; return Math.sqrt(ox * ox + oy * oy) + Math.min(Math.max(d2, dw), 0) - 0.08; };
  const eL = box(dl, wl), eU = box(du, wu);
  if (eU < eL) { G.eu = u; G.ev = EAR.VB + s; G.ew = t; G.ed2 = du; G.eflap = 1; }
  else { G.eu = u; G.ev = v; G.ew = w; G.ed2 = dl; G.eflap = 0; }
  return smin(eL, eU, 0.35) * 0.8;
}
function headSdf(px, py, pz) {
  const dx = (px - HEAD_C[0]) / HS, dy = (py - HEAD_C[1]) / HS, dz = (pz - HEAD_C[2]) / HS, r2 = dx * dx + dy * dy + dz * dz;
  if (r2 > 100) { const d = (Math.sqrt(r2) - 8.7) * HS; G.head = G.ear = G.nose = d; G.eye = 9; G.ed2 = 9; G.brow = 9; return d; }
  const lx = RHT[0] * dx + RHT[1] * dy + RHT[2] * dz, ly = RHT[3] * dx + RHT[4] * dy + RHT[5] * dz, lz = RHT[6] * dx + RHT[7] * dy + RHT[8] * dz;
  const az = Math.abs(lz);
  G.lx = lx; G.ly = ly; G.lz = lz;
  let h = ell(lx, ly, lz, -0.55, 0.3, 0, 3.7, 2.8, 2.75);                      // crâne, assez plat sur le dessus
  h = smin(h, sph(lx, ly, lz, -2.95, 0.95, 0, 1.7), 1.0);                       // occiput
  h = smin(h, ell(lx, ly, az, 0.3, -0.6, 1.9, 2.3, 1.75, 1.05), 0.9);           // joues (arcades zygomatiques)
  const brow = ell(lx, ly, az, 1.95, 1.38, 1.0, 1.25, 0.68, 0.85);              // arcades sourcilières au-dessus des yeux
  G.brow = brow;
  h = smin(h, brow, 0.6);
  // museau : chanfrein droit et plat, faces presque verticales, bout carré sous la truffe
  h = smin(h, rcone(lx, ly, lz, 1.9, -0.15, 0, 5.35, -0.5, 0, 1.32, 0.98), 0.8);   // chanfrein
  h = smin(h, ell(lx, ly, lz, 3.65, -1.2, 0, 2.15, 1.34, 1.42), 0.7);          // corps du museau
  h = smin(h, ell(lx, ly, az, 4.15, -1.62, 0.8, 1.7, 0.92, 0.76), 0.45);       // babines supérieures
  h = smin(h, ell(lx, ly, lz, 3.5, -2.3, 0, 2.05, 0.58, 1.0), 0.4);            // mâchoire inférieure
  h = smin(h, sph(lx, ly, lz, 4.7, -2.32, 0, 0.6), 0.4);                       // menton
  h = smin(h, ell(lx, ly, az, 1.0, -1.9, 1.5, 1.9, 1.2, 0.95), 0.6);            // masséters
  // commissure : un petit pli au coin des lèvres
  h = smax(h, -ell(lx, ly, az, 2.7, -1.95, 1.62, 0.48, 0.15, 0.45), 0.12);
  const ex = lx - EYE.c[0], ey = ly - EYE.c[1], ez = az - EYE.c[2], de = Math.sqrt(ex * ex + ey * ey + ez * ez);
  G.eye = de;
  if (de < 2.4 * EYE.k) {                                                              // orbite et paupières
    const ok = 0.58 * EYE.k, cx = ex - EYE.f[0] * ok, cy = ey - EYE.f[1] * ok, cz = ez - EYE.f[2] * ok;
    h = smax(h, 0.56 * EYE.k - Math.sqrt(cx * cx + cy * cy + cz * cz), 0.15);
    const su = ex * EYE.nu[0] + ey * EYE.nu[1] + ez * EYE.nu[2], sl = ex * EYE.nl[0] + ey * EYE.nl[1] + ez * EYE.nl[2];
    G.su = su; G.sl = sl;
    const lid = de - EYE.rl;
    h = smin(h, Math.max(lid, -su), 0.09);
    h = smin(h, Math.max(lid, -sl), 0.09);
  }
  G.head = h * HS;
  // truffe : large, deux narines creusées et un sillon au milieu
  let nz = ell(lx, ly, lz, 5.88, -0.78, 0, 0.62, 0.56, 0.86);
  nz = smin(nz, ell(lx, ly, lz, 5.5, -0.5, 0, 0.68, 0.36, 0.62), 0.22);
  nz = smax(nz, -sph(lx, ly, az, 6.41, -0.86, 0.42, 0.21), 0.09);              // narines
  nz = smax(nz, -ell(lx, ly, lz, 6.48, -1.28, 0, 0.28, 0.45, 0.06), 0.05);      // sillon
  G.nose = nz * HS;
  const e = earSdf(lx, ly, az);
  G.ear = e * HS;
  return smin(smin(h, nz, 0.14), e, 0.45) * HS;
}
function tailSdf(px, py, pz) {
  const bx = px + 16.3, by = py - 13.1, bd = Math.sqrt(bx * bx + by * by + pz * pz);
  if (bd > 11.5) { G.tailT = 0; return bd - 8.6; }
  const X = TAIL.x, Y = TAIL.y, Z = TAIL.z, R = TAIL.r, n = TAIL.n;
  let best = 1e9, bt = 0;
  for (let i = 0; i < n; i++) {
    const ax = X[i], ay = Y[i], az = Z[i], bax = X[i + 1] - ax, bay = Y[i + 1] - ay, baz = Z[i + 1] - az, pax = px - ax, pay = py - ay, paz = pz - az;
    let h = (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz); h = h < 0 ? 0 : h > 1 ? 1 : h;
    const ex = pax - bax * h, ey = pay - bay * h, ez = paz - baz * h;
    const d = Math.sqrt(ex * ex + ey * ey + ez * ez) - (R[i] + (R[i + 1] - R[i]) * h);
    if (d < best) { best = d; bt = (i + h) / n; }
  }
  G.tailT = bt; return best;
}
// Pied compact, « de chat » : coussinet ovale, quatre doigts serrés et leurs jointures.
function paw(px, py, az, cx, cz, front) {
  const s = front ? 1.12 : 1.06;
  let p = ell(px, py, az, cx, 1.0, cz, 1.85 * s, 1.02, 1.5 * s);
  const tx = cx + 1.15 * s;
  let toes = 9, knuck = 9;
  const zs = [-1.02, -0.35, 0.35, 1.02], xs = [-0.32, 0.02, 0.02, -0.32];
  for (let i = 0; i < 4; i++) {
    toes = smin(toes, sph(px, py, az, tx + xs[i] * s, 0.64, cz + zs[i] * s, 0.6 * s), 0.14);
    knuck = smin(knuck, sph(px, py, az, tx + (xs[i] - 0.35) * s, 1.22, cz + zs[i] * s, 0.46 * s), 0.14);
  }
  p = smin(p, toes, 0.35);
  return smin(p, knuck, 0.3);
}
function sdf(px, py, pz) {
  const az = Math.abs(pz), side = pz < 0 ? -1 : 1;
  // tronc : poitrine profonde jusqu'au coude, rein solide, ventre un peu remonté, croupe légèrement inclinée
  let torso = ell(px, py, pz, 5.2, 15.6, 0, 6.2, 5.6, 4.05);                    // poitrine
  torso = smin(torso, ell(px, py, pz, 10.0, 14.9, 0, 2.3, 3.0, 2.9), 1.5);       // prosternum
  torso = smin(torso, ell(px, py, pz, -2.0, 17.3, 0, 6.8, 3.85, 4.1), 2.6);      // flanc et rein
  torso = smin(torso, ell(px, py, pz, -8.8, 17.6, 0, 4.6, 3.1, 3.5), 2.4);     // croupe : dessus plat, légèrement inclinée vers la queue
  torso = smin(torso, ell(px, py, pz, 4.6, 20.5, 0, 3.4, 1.25, 1.9), 1.0);       // garrot
  // Reliefs musculaires, de chaque côté
  torso = smin(torso, ell(px, py, az, 6.4, 17.2, 3.55, 3.0, 3.8, 1.5), 1.0);     // omoplate et deltoïde
  torso = smin(torso, ell(px, py, az, 1.4, 15.9, 2.6, 5.4, 4.1, 1.55), 1.6);     // côtes
  torso = smin(torso, ell(px, py, az, 0.2, 19.9, 2.5, 5.2, 1.35, 1.15), 1.0);    // grand dorsal
  torso = smin(torso, ell(px, py, az, -9.4, 18.0, 2.3, 2.9, 1.7, 0.95), 0.9);    // fessiers, à plat contre la croupe
  // jabot : le poil du poitrail fait un plastron bombé entre les pattes avant
  const jab = ell(px, py, pz, 10.6, 15.4, 0, 2.1, 3.4, 2.7);
  torso = smin(torso, jab, 1.6);
  G.torso = torso;
  // pattes avant : droites, os solide, coude au niveau du bas de la poitrine
  let fl, fp = 9;
  const FZ = 3.0;
  if (py > 21) fl = py - 17.2;
  else {
    fl = ell(px, py, az, 8.0, 13.5, FZ, 2.4, 3.2, 1.7);                            // bras
    fl = smin(fl, sph(px, py, az, 6.5, 10.9, FZ, 1.4), 0.9);                      // coude
    fl = smin(fl, ell(px, py, az, 5.5, 12.6, FZ - 0.1, 2.0, 1.9, 1.35), 0.8);    // triceps
    fl = smin(fl, rcone(px, py, az, 6.8, 10.6, FZ, 7.2, 3.6, FZ, 1.55, 1.08), 0.7);  // avant-bras
    fl = smin(fl, ell(px, py, az, 7.35, 8.5, FZ, 1.45, 2.5, 1.2), 0.6);          // muscles de l'avant-bras
    fl = smin(fl, sph(px, py, az, 7.15, 3.6, FZ, 1.12), 0.4);                     // poignet
    fl = smin(fl, sph(px, py, az, 6.35, 3.4, FZ, 0.5), 0.35);                     // coussinet carpien
    fl = smin(fl, rcone(px, py, az, 7.2, 3.6, FZ, 7.95, 1.45, FZ, 1.08, 1.02), 0.3); // métacarpe
    if (py < 3.2) { fp = paw(px, py, az, 8.35, FZ, true); fl = smin(fl, fp, 0.6); }
  }
  G.fleg = fl; G.fpaw = fp;
  // pattes arrière : cuisse large et musclée, grasset bien angulé, jarret court et vertical
  let hl, hp = 9;
  const HZ = 3.3;
  if (py > 23) hl = py - 19.2;
  else {
    // cuisse : une masse qui suit le fémur et s'affine vers le grasset (pas une boule)
    // vue de derrière, la cuisse est aplatie sur les côtés (qt) : pas deux boules de part et d'autre de la queue
    const qt = HZ + (az - HZ) * 1.22;
    hl = rcone(px, py, qt, -9.6, 16.4, HZ - 0.2, -7.4, 12.0, HZ, 2.75, 1.85);
    hl = smin(hl, ell(px, py, qt, -7.7, 13.9, HZ + 0.1, 1.8, 2.9, 1.5), 0.8);    // quadriceps
    hl = smin(hl, ell(px, py, qt, -10.7, 14.0, HZ - 0.1, 1.5, 3.1, 1.4), 0.8);   // ischio-jambiers, l'arrière de la cuisse reste droit
    hl = smin(hl, rcone(px, py, az, -7.0, 11.3, HZ, -11.6, 5.3, HZ, 1.9, 1.12), 0.8); // jambe
    hl = smin(hl, ell(px, py, az, -9.9, 9.0, HZ, 1.6, 2.5, 1.3), 0.6);            // gastrocnémien
    hl = smin(hl, sph(px, py, az, -11.7, 5.35, HZ, 1.15), 0.4);                   // jarret
    hl = smin(hl, sph(px, py, az, -12.45, 5.7, HZ, 0.62), 0.3);                   // pointe du jarret
    hl = smin(hl, rcone(px, py, az, -11.6, 5.3, HZ, -10.85, 1.5, HZ, 1.05, 1.0), 0.3); // métatarse
    if (py < 3.2) { hp = paw(px, py, az, -10.25, HZ, false); hl = smin(hl, hp, 0.6); }
  }
  G.hleg = hl; G.hpaw = hp;
  // cou fort, légèrement galbé, et collerette de poil autour
  let neck = rcone(px, py, pz, NECK_A[0], NECK_A[1], NECK_A[2], NECK_B[0], NECK_B[1], NECK_B[2], 3.55, 2.6);
  const ruff = ell(px, py, pz, 9.9, 20.0, 0, 2.9, 4.0, 3.9);
  G.ruff = ruff;
  neck = smin(neck, ruff, 1.5);
  G.neck = neck;
  const head = headSdf(px, py, pz);
  const tail = tailSdf(px, py, pz);
  G.tail = tail;
  let d = smin(torso, fl, 1.4);
  d = smin(d, hl, 1.6);
  d = smin(d, neck, 2.0);
  d = smin(d, head, 1.3);
  return smin(d, tail, 1.2);
}
function grad(x, y, z, e) {
  const a = sdf(x + e, y - e, z - e), b = sdf(x - e, y - e, z + e), c = sdf(x - e, y + e, z - e), d = sdf(x + e, y + e, z + e);
  return [a - b - c + d, -a - b + c + d, -a + b - c + d];
}
function project(p) {
  let [x, y, z] = p, n = [0, 1, 0];
  for (let i = 0; i < 6; i++) {
    const d = sdf(x, y, z), g = grad(x, y, z, 0.03), gl = Math.hypot(g[0], g[1], g[2]) / 0.12 || 1;
    n = vnorm(g); x -= n[0] * d / gl; y -= n[1] * d / gl; z -= n[2] * d / gl;
  }
  return { p: [x, y, z], n };
}
// boîte qui contient le chien, pour le maillage : x0, y0, z0, largeurs
const BOX = [-21.2, -0.71, -8.0, 45.0, 34.2, 16.0];

export { HEAD_C, HS, RH, RHT, h2w, w2h, NECK_A, NECK_B, NECK_AX, HEAD_PIVOT, EAR, EYE, TAIL, G, sdf, grad, project, BOX };
