// La langue (chien et chat) : un ruban arrondi, rose, posé sur la mâchoire inférieure.
// Elle sort de la gueule de « ext » (0 : rentrée, 1 : toute sortie) et se courbe de « curl » :
// > 0, la pointe remonte vers la truffe (il se lèche le nez) ; < 0, elle pend (il halète).
// Le maillage est recalculé à chaque image où elle se voit (quelques centaines de sommets), dans le repère de la tête
// (x vers le museau, y vers le haut), puis placé par l'os de la mâchoire.
const NS = 16, NR = 10;                              // anneaux le long de la langue, sommets par anneau

// spec : base et commissure (repère de la tête), demi-largeur, demi-épaisseur, longueur maximale hors de la gueule
const TONGUES = {
  dog: { base: [2.0, -2.02], lip: [4.9, -2.12], w: 0.78, th: 0.17, out: 3.0 },
  cat: { base: [1.5, -2.42], lip: [3.55, -2.46], w: 0.5, th: 0.11, out: 1.45 },
};

function tongueGeometry() {
  const nv = NS * NR + 1, idx = [];
  for (let i = 0; i < NS - 1; i++) for (let k = 0; k < NR; k++) {
    const a = i * NR + k, b = i * NR + (k + 1) % NR, c = a + NR, d = b + NR;
    idx.push(a, c, b, b, c, d);
  }
  const tip = NS * NR;
  for (let k = 0; k < NR; k++) idx.push((NS - 1) * NR + k, tip, (NS - 1) * NR + (k + 1) % NR);
  return { pos: new Float32Array(nv * 3), nrm: new Float32Array(nv * 3), ao: new Float32Array(nv).fill(1), idx: new Uint32Array(idx) };
}

// remplit pos et nrm (repère du modèle au repos, via h2w de l'espèce) ; t : temps, pour un léger frémissement
function shapeTongue(geo, sp, h2w, RH, HS, ext, curl, t) {
  const L0 = Math.hypot(sp.lip[0] - sp.base[0], sp.lip[1] - sp.base[1]), out = sp.out * ext, L = L0 + out;
  const a0 = Math.atan2(sp.lip[1] - sp.base[1], sp.lip[0] - sp.base[0]);
  // la ligne médiane : droite jusqu'à la commissure, puis un arc de courbure constante
  let x = sp.base[0], y = sp.base[1], a = a0;
  const ds = L / (NS - 1), C = [];
  for (let i = 0; i < NS; i++) {
    C.push([x, y, a]);
    const s = i * ds, k = s > L0 ? curl * 1.15 + 0.12 * Math.sin(t * 9 + s * 2) * ext : 0;
    a += k * ds; x += Math.cos(a) * ds; y += Math.sin(a) * ds;
  }
  const P = geo.pos, N = geo.nrm, R = (v, o) => { const r = [RH[0] * v[0] + RH[1] * v[1] + RH[2] * v[2], RH[3] * v[0] + RH[4] * v[1] + RH[5] * v[2], RH[6] * v[0] + RH[7] * v[1] + RH[8] * v[2]]; N[o] = r[0]; N[o + 1] = r[1]; N[o + 2] = r[2]; };
  for (let i = 0; i < NS; i++) {
    const [cx, cy, ca] = C[i], u = i / (NS - 1);
    // un peu plus large au milieu, arrondie au bout ; rentrée, elle s'aplatit au fond de la gueule
    const tipR = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, (u - 0.82) / 0.18), 2)));
    const w = sp.w * (0.82 + 0.18 * Math.sin(Math.PI * Math.min(1, u * 1.3))) * (0.35 + 0.65 * tipR), th = sp.th * (0.6 + 0.4 * tipR);
    const nx = -Math.sin(ca), ny = Math.cos(ca);          // normale de la ligne médiane, vers le dessus de la langue
    for (let k = 0; k < NR; k++) {
      const ph = k / NR * Math.PI * 2, c = Math.cos(ph), s = Math.sin(ph);
      // dessus légèrement creusé au milieu (le sillon), dessous arrondi
      const up = s > 0 ? s * (1 - 0.35 * Math.exp(-c * c * 8)) : s;
      const lx = cx + nx * up * th, ly = cy + ny * up * th, lz = c * w;
      const o = (i * NR + k) * 3, p = h2w(lx, ly, lz);
      P[o] = p[0]; P[o + 1] = p[1]; P[o + 2] = p[2];
      R([nx * s * w, ny * s * w, c * th], o);
      const l = Math.hypot(N[o], N[o + 1], N[o + 2]) || 1; N[o] /= l; N[o + 1] /= l; N[o + 2] /= l;
    }
  }
  // le bout
  const [ex, ey, ea] = C[NS - 1], o = NS * NR * 3, p = h2w(ex + Math.cos(ea) * sp.th, ey + Math.sin(ea) * sp.th, 0);
  P[o] = p[0]; P[o + 1] = p[1]; P[o + 2] = p[2]; R([Math.cos(ea), Math.sin(ea), 0], o);
  void HS;
}

export { TONGUES, tongueGeometry, shapeTongue };
