// Robe du berger australien bleu merle, tricolore : fond gris-bleu marbré, taches noires déchirées
// de toutes tailles, marques blanches (liste, museau, collier, poitrail, pattes) et feu cuivré
// (sourcils, joues, pattes, culotte). Poil mi-long : court sur la face et le devant des pattes,
// collerette et jabot fournis, franges derrière les pattes avant, culotte sur les cuisses, queue en panache.
// Même sortie que la peinture du chaton (kitten/coat.js).
import { clamp, lerp, sstep, vnorm, mix3, m3v, vnoise, fbm } from '../../moteur/maths.js?v=3a843b11ee';
import { rcone } from '../../moteur/formes.js?v=3a843b11ee';
import { RH, h2w, w2h, NECK_A, NECK_B, EAR, EYE, TAIL, G, sdf, project } from './forme.js?v=3a843b11ee';

const C = {
  silver: [0.67, 0.70, 0.75], blue: [0.46, 0.51, 0.59], slate: [0.29, 0.32, 0.38], black: [0.065, 0.066, 0.078],
  white: [0.95, 0.945, 0.93], cream: [0.90, 0.87, 0.82],
  copper: [0.72, 0.42, 0.20], copperDeep: [0.52, 0.27, 0.11], copperPale: [0.84, 0.62, 0.40],
  nose: [0.06, 0.055, 0.06], butterfly: [0.62, 0.42, 0.42], lip: [0.08, 0.07, 0.075], earSkin: [0.62, 0.52, 0.53],
  rim: [0.04, 0.035, 0.04], lid: [0.12, 0.11, 0.12],
  // yeux vairons : l'un bleu glacier, l'autre noisette avec un éclat bleu (œil « fendu », fréquent chez les merles)
  irisBlue: [[0.62, 0.80, 0.94], [0.20, 0.36, 0.55]], irisBrown: [[0.62, 0.40, 0.16], [0.24, 0.13, 0.05]], pupil: [0.50, 0.50],
};
const NECK_V = [NECK_B[0] - NECK_A[0], NECK_B[1] - NECK_A[1], NECK_B[2] - NECK_A[2]];
const NECK_L2 = NECK_V[0] ** 2 + NECK_V[1] ** 2 + NECK_V[2] ** 2;
const THROAT = h2w(2.4, -2.9, 0), STERNUM = [10.6, 13.0, 0], BRISKET = [7.0, 10.6, 0];
// taches feu des sourcils, posées sur la peau juste au-dessus du coin interne de l'œil
const BROW = w2h(project(h2w(2.2, 1.6, 1.1)).p);

// Marbrure merle en un point du corps (repère de repos) : renvoie la part de noir (k) et le fond gris (base).
// bias > 0 : plus de noir (tête, oreilles, dos), < 0 : moins (pattes, ventre).
function merle(px, py, pz, bias) {
  // bords déchirés : on déforme l'espace avant de lire les taches
  const wx = px + 1.5 * (vnoise(px * 0.55 + 11.0, py * 0.55, pz * 0.55) - 0.5) + 0.5 * (vnoise(px * 1.6, py * 1.6 + 3.0, pz * 1.6) - 0.5);
  const wy = py + 1.5 * (vnoise(px * 0.55, py * 0.55 + 23.0, pz * 0.55) - 0.5) + 0.5 * (vnoise(px * 1.6 + 7.0, py * 1.6, pz * 1.6) - 0.5);
  const wz = pz + 1.5 * (vnoise(px * 0.55, py * 0.55, pz * 0.55 + 31.0) - 0.5) + 0.5 * (vnoise(px * 1.6, py * 1.6, pz * 1.6 + 9.0) - 0.5);
  const big = fbm(wx * 0.115 + 7.1, wy * 0.115 + 2.3, wz * 0.115 + 5.9);
  const med = vnoise(wx * 0.36 + 1.7, wy * 0.36 + 8.2, wz * 0.36 + 3.3);
  const sml = vnoise(wx * 0.95 + 4.4, wy * 0.95 + 0.6, wz * 0.95 + 9.1);
  // grandes plages noires, criblées de petites éclaircies grises (le noir du merle n'est jamais uni)
  const holes = sstep(0.70, 0.74, vnoise(wx * 0.75 + 3.0, wy * 0.75 + 1.0, wz * 0.75 + 6.0)) * (1 - sstep(0.66, 0.72, big + bias));
  const kB = sstep(0.585, 0.605, big + bias) * (1 - holes);
  const kM = sstep(0.765, 0.785, med + 0.6 * bias);
  const kS = sstep(0.815, 0.835, sml + 0.4 * bias);
  const k = Math.max(kB, kM, kS);
  // fond : gris argenté et gris-bleu en nuages, plages plus foncées autour des grandes taches
  const mot = fbm(px * 0.3 + 2.0, py * 0.3, pz * 0.3 + 4.0), mot2 = vnoise(px * 0.8 + 5.5, py * 0.8, pz * 0.8);
  let base = mix3(C.silver, C.blue, sstep(0.38, 0.66, mot + 0.25 * (mot2 - 0.5)));
  const halo = sstep(0.50, 0.58, big + bias) * (1 - kB);
  base = mix3(base, C.slate, Math.max(halo * 0.75, 0.55 * sstep(0.66, 0.74, vnoise(wx * 0.5 + 9.0, wy * 0.5, wz * 0.5 + 2.0))));
  return { k, base };
}

function shadeVertex(px, py, pz, nx, ny, nz, o) {
  sdf(px, py, pz);
  const dT = Math.max(G.torso, 0), dN = Math.max(G.neck, 0), dH = Math.max(Math.min(G.head, G.nose), 0), dE = Math.max(G.ear, 0), dF = Math.max(G.fleg, 0), dB = Math.max(G.hleg, 0), dTa = Math.max(G.tail, 0);
  const lx = G.lx, ly = G.ly, lz = G.lz, alz = Math.abs(lz), tailT = G.tailT, eu = G.eu, ev = G.ev, ew = G.ew, ed2 = G.ed2, eye = G.eye, su = G.su, sl = G.sl, dNose = G.nose;
  const dmin = Math.min(dT, dN, dH, dE, dF, dB, dTa);
  const wf = d => { const t = 1 - (d - dmin) / 1.3; return t > 0 ? t * t : 0; };
  let wT = wf(dT), wN = wf(dN), wH = wf(dH), wE = wf(dE), wF = wf(dF), wB = wf(dB), wTa = wf(dTa);
  const ws = wT + wN + wH + wE + wF + wB + wTa; wT /= ws; wN /= ws; wH /= ws; wE /= ws; wF /= ws; wB /= ws; wTa /= ws;
  const az = Math.abs(pz), sg = pz < 0 ? -1 : 1;

  const nA = fbm(px * 0.3, py * 0.3, pz * 0.3), nB = vnoise(px * 0.9 + 3.1, py * 0.9, pz * 0.9 + 7.7), nC = vnoise(px * 2.6, py * 2.6 + 9.2, pz * 2.6);
  // plus de noir sur la tête et le dos, moins sur les pattes et le ventre
  const back = sstep(16.5, 20.5, py), legs = sstep(12.0, 7.0, py);
  const bias = 0.05 * back - 0.06 * legs + 0.06 * wN;
  const M = merle(px, py, pz, bias);
  const coat = mix3(M.base, C.black, M.k);

  // ---- marques blanches ----
  // collier : un anneau autour du cou, large dessous, étroit et parfois interrompu sur la nuque
  const hN = ((px - NECK_A[0]) * NECK_V[0] + (py - NECK_A[1]) * NECK_V[1] + (pz - NECK_A[2]) * NECK_V[2]) / NECK_L2;
  const under = sstep(0.4, -0.6, ny);                                        // 1 dessous, 0 sur la nuque
  const collarW = lerp(0.13, 0.30, under) + 0.10 * (nA - 0.5) + 0.06 * (nB - 0.5);
  const collar = sstep(collarW + 0.04, collarW - 0.04, Math.abs(hN - 0.52)) * (1 - 0.9 * sstep(0.62, 0.70, vnoise(px * 0.7 + 4.0, py * 0.7, pz * 0.7)) * (1 - under));
  // gorge, poitrail et jabot jusqu'entre les pattes avant
  const dFront = Math.min(rcone(px, py, pz, THROAT[0], THROAT[1], THROAT[2], STERNUM[0], STERNUM[1], STERNUM[2], 0, 0), rcone(px, py, pz, STERNUM[0], STERNUM[1], STERNUM[2], BRISKET[0], BRISKET[1], BRISKET[2], 0, 0));
  const chestR = 2.6 + 1.1 * (nA - 0.5) + 0.6 * (nB - 0.5);
  const chest = 1 - sstep(chestR - 0.35, chestR + 0.15, dFront);
  const chestEdge = (1 - sstep(chestR + 0.15, chestR + 1.5, dFront)) * (1 - chest) * sstep(18, 14, py);   // liseré feu autour du plastron
  // ventre clair sous la poitrine
  const belly = sstep(12.6, 11.2, py + 0.8 * (nA - 0.5)) * sstep(3.4, 2.2, az) * sstep(-4, -1, px) * sstep(10, 7, px);
  let white = Math.max(collar, chest, belly);

  // ---- tronc ----
  let cT = mix3(coat, C.white, white);
  cT = mix3(cT, mix3(C.copper, C.copperDeep, nB * 0.6), chestEdge * 0.85 * (1 - white));
  // culotte feu sous la queue
  const breech = sstep(-12.0, -13.4, px) * sstep(3.0, 1.6, az) * sstep(19.5, 17.5, py) * sstep(12.0, 13.8, py);
  cT = mix3(cT, mix3(C.copper, C.copperPale, nB), breech * 0.85);
  // poil : moyen sur le dos, plus long sur le flanc et sous le ventre (franges), jabot très fourni
  const fringe = sstep(14.5, 11.0, py) * sstep(0.0, -0.7, ny);
  const jab = 1 - sstep(1.5, 4.5, dFront);
  const croup = sstep(-9.0, -12.5, px) * sstep(16.5, 19.0, py);            // dessus de la croupe : poil plus court, sans bosse
  const rump = sstep(-11.0, -13.2, px) * sstep(12.5, 15.5, py);            // arrière des fesses : poil couché, pas de pompon
  const lT = 1.45 + 0.35 * sstep(17, 13, py) + 0.9 * fringe + 0.75 * jab * sstep(9.5, 13.5, py) + 0.1 * breech - 0.55 * croup - 0.5 * rump;
  const fT = mix3(mix3([-1, -0.35, 0], [-0.35, -1, 0], sstep(17.5, 13.5, py)), [0.15, -1, 0], jab), yT = lerp(0.78, 0.62, jab);

  // ---- cou : collerette ----
  const cN = mix3(coat, C.white, Math.max(collar, chest));
  const lN = 2.0 + 0.35 * under + 0.3 * sstep(0.3, 0.6, hN) - 0.6 * sstep(0.85, 1.05, hN);
  // la collerette part vers l'arrière et vers le bas, en s'écartant du cou
  const fN = [-0.8 - 0.3 * under, -0.55 - 0.45 * under, 0], yN = 0.58;

  // ---- tête ----
  // fond merle avec plus de noir, liste blanche étroite entre les yeux qui s'élargit sur le chanfrein
  // la tête est plus sombre : masque noir autour des yeux et vers les oreilles, marbré de gris
  const HM = merle(px, py, pz, 0.13);
  const mask = sstep(1.9, 1.2, eye + 0.5 * (nB - 0.5)) * sstep(2.6, 1.6, lx);
  let cH = mix3(HM.base, C.black, Math.max(HM.k, mask * 0.85, 0.45 * sstep(0.5, -1.5, lx) * sstep(0.45, 0.6, nA + 0.1)));
  const blazeW = 0.26 + 0.12 * clamp(lx - 0.8, 0, 4) + 0.07 * (nB - 0.5);
  const blaze = sstep(blazeW + 0.08, blazeW - 0.08, alz) * sstep(-0.1, 0.7, lx) * sstep(-0.6, 0.2, ly + 0.25 * lx);
  const muzzleW = sstep(3.45, 4.15, lx + 0.45 * (nA - 0.5) - 0.25 * ly);
  const chin = sstep(-1.75, -2.3, ly + 0.2 * (nB - 0.5)) * sstep(0.5, 2.0, lx);
  const throatW = sstep(-2.0, -2.9, ly) * sstep(2.2, 0.5, lx);
  // feu : sourcils, joues, côtés du museau
  const browSpot = 1 - sstep(0.34, 0.52, Math.hypot((lx - BROW[0]) / 1.15, ly - BROW[1], (alz - BROW[2]) / 1.1) + 0.1 * (nB - 0.5));
  const cheek = sstep(0.9, 1.6, alz) * sstep(0.1, -0.6, ly) * sstep(0.6, 1.6, lx) * sstep(4.1, 3.1, lx);
  const muzzSide = sstep(0.55, 1.05, alz) * sstep(-0.3, -0.9, ly) * sstep(2.3, 2.9, lx) * (1 - muzzleW);
  const tanH = Math.max(browSpot, cheek * sstep(0.35, 0.65, nA + 0.25), muzzSide);
  cH = mix3(cH, mix3(C.copper, C.copperDeep, 0.3 * nB), tanH * 0.92);
  cH = mix3(cH, C.white, Math.max(blaze, muzzleW, chin, throatW * 0.9, chest));
  // petits points des vibrisses sur le museau blanc
  const dots = muzzleW * sstep(0.74, 0.8, vnoise(lx * 3.4, ly * 3.4, alz * 3.4)) * sstep(1.1, 0.6, Math.abs(ly + 1.05)) * sstep(0.45, 0.85, alz);
  cH = mix3(cH, C.slate, dots * 0.6);
  const wNose = 1 - sstep(0.03, 0.12, dNose);
  // truffe noire, avec une petite tache rosée sur une narine (« truffe papillon », fréquente chez les merles)
  const fly = 1 - sstep(0.18, 0.34, Math.hypot(lx - 6.13, ly + 0.55, lz - 0.38) + 0.08 * (nC - 0.5));
  cH = mix3(cH, mix3(C.nose, C.butterfly, fly * 0.8), wNose);
  // lèvres noires, bord de la bouche
  // la ligne des babines fait tout le tour du museau (devant aussi : sinon, sous la truffe, deux pans blancs entre deux traits
  // noirs ressemblaient à des dents de lapin) ; un fin sillon (le philtrum) descend de la truffe à la lèvre
  const lip = (1 - sstep(0.1, 0.26, Math.abs(ly + 1.98 + 0.1 * (lx - 3.5) - 0.25 * sstep(3.2, 2.4, lx)))) * sstep(2.3, 2.9, lx) * (1 - wNose);
  const phil = (1 - sstep(0.05, 0.13, alz)) * sstep(-0.9, -1.15, ly) * sstep(-2.45, -2.2, ly) * sstep(5.0, 5.5, lx) * (1 - wNose);
  cH = mix3(cH, C.lip, Math.max(lip * 0.9, phil * 0.75));
  let wRim = 0, lenEye = 1;
  if (eye < 2.4) {
    wRim = (1 - sstep(EYE.rl + 0.03, EYE.rl + 0.16, eye)) * (su < -0.04 && sl < -0.04 ? 1 : 0);
    lenEye = Math.max(0.25, sstep(EYE.rl + 0.04, EYE.rl + 0.85, eye));
  }
  cH = mix3(cH, C.rim, wRim * 0.9);
  // poil ras sur la face, plus long sur les joues et l'arrière du crâne
  const occ0 = sstep(-0.5, -2.5, lx);
  // les babines et le devant du museau : poil très ras, couché vers l'arrière (il ne retombe plus sur la lèvre)
  const lipZone = sstep(3.4, 4.4, lx) * sstep(-0.5, -1.3, ly);
  const lH = (0.34 + 0.22 * sstep(2.5, 0.5, lx) + 0.55 * cheek * sstep(1.0, 0.0, ly) + 0.75 * occ0 + 0.5 * throatW) * lenEye * (1 - wNose) * (1 - lip * 0.8) * (1 - 0.72 * lipZone);
  const flA = [lx - 6.6, ly + 0.3 - 0.6 * throatW * 3, lz], flB = [-1, -0.15, lz * 0.4];
  const fl0 = vnorm([lerp(flA[0], flB[0], lipZone), lerp(flA[1], flB[1], lipZone), lerp(flA[2], flB[2], lipZone)]), fH = m3v(RH, fl0[0], fl0[1], fl0[2]), yH = 0.8;

  // ---- oreilles : dos noir et merle, intérieur rosé peu poilu, franges sur les bords ----
  const inner = sstep(-0.02, -0.12, ew) * sstep(-0.12, -0.42, ed2) * (G.eflap ? 0.6 : 1);
  const earM = merle(px, py, pz, 0.2);
  let cE = mix3(earM.base, C.black, Math.max(earM.k, 0.55));
  cE = mix3(cE, C.earSkin, inner * 0.7);
  const edge = sstep(-0.45, -0.05, ed2);
  const lE = lerp(0.3, 0.05, inner) + 0.45 * edge * sstep(0.5, 2.0, ev) * (1 - G.eflap) + 0.45 * sstep(1.2, 0.0, ev) * (1 - inner);
  const fE = m3v(RH, EAR.V[0] * 0.5 - 0.8, EAR.V[1] * 0.5 - 0.4, EAR.V[2] * (lz < 0 ? -1 : 1) * 0.5), yE = 0.75;

  // ---- pattes avant : chaussettes blanches, feu entre le blanc et le merle, franges derrière l'avant-bras ----
  const fBack = sstep(0.1, -0.6, nx);                                         // face arrière de la patte
  const fInner = sstep(-0.2, 0.6, -nz * sg);                                  // face intérieure
  const sockF = sstep(9.5, 8.2, py + 1.6 * (nA - 0.5) - 1.6 * fBack + 0.8 * sg);
  const tanF = sstep(12.2, 10.6, py + 1.0 * (nB - 0.5)) * Math.max(fBack, fInner, 0.35) * (1 - sockF);
  let cF = mix3(coat, mix3(C.copper, C.copperPale, 0.4 * nB), tanF);
  cF = mix3(cF, C.white, Math.max(sockF, chest));
  const feather = fBack * sstep(3.5, 5.5, py) * sstep(13.5, 11.0, py);
  const lF = lerp(0.3, lerp(0.45, 1.4, sstep(9, 14, py)), sstep(1.2, 2.6, py)) + 1.55 * feather;
  const fF = py < 1.6 ? [0.9, -0.35, 0] : mix3([0.05, -1, 0], [-0.55, -1, 0], feather), yF = lerp(0.82, 0.7, feather);

  // ---- pattes arrière : pieds blancs, jarret feu, culotte fournie à l'arrière des cuisses ----
  const hBack = sstep(0.1, -0.6, nx), hInner = sstep(-0.2, 0.6, -nz * sg);
  const sockH = sstep(5.2, 4.2, py + 1.2 * (nA - 0.5) - 0.8 * (1 - hBack) * 0 + 0.6 * sg);
  const tanB = Math.max(sstep(8.5, 6.8, py + 0.9 * (nB - 0.5)) * Math.max(hBack, hInner, 0.25), hInner * sstep(14, 10, py) * 0.85) * (1 - sockH);
  let cB = mix3(coat, mix3(C.copper, C.copperDeep, 0.3 * nB), tanB);
  cB = mix3(cB, mix3(C.copper, C.copperPale, nB), breech * 0.85);
  cB = mix3(cB, C.white, Math.max(sockH, belly));
  const britches = hBack * sstep(7.5, 10.5, py) * sstep(-9.5, -11.5, px);
  const lB = lerp(0.3, lerp(0.5, 1.4, sstep(8, 14, py)), sstep(1.2, 2.6, py)) + 0.6 * britches + 0.5 * hBack * sstep(5, 8, py);
  const fB = py < 1.6 ? [0.9, -0.35, 0] : mix3([-0.3, -1, 0], [-0.45, -0.9, 0], britches), yB = 0.72;   // la culotte tombe le long de la cuisse au lieu de gonfler

  // ---- queue en panache : merle dessus, feu clair dessous près de la base ----
  const tail = merle(px, py, pz, 0.02);
  let cTa = mix3(tail.base, C.black, tail.k);
  const tUnder = sstep(0.0, 0.8, nx * -1 + 0.4) * 0 + sstep(0.2, -0.7, ny + nx * 0.6);
  cTa = mix3(cTa, mix3(C.copper, C.copperPale, nB), tUnder * sstep(0.45, 0.1, tailT) * 0.8);
  const k = Math.min(TAIL.n - 1, Math.floor(tailT * TAIL.n));
  const lTa = (2.3 + 1.1 * tUnder) * (1 - 0.45 * sstep(0.75, 1.0, tailT)) * lerp(0.4, 1.0, sstep(0.05, 0.4, tailT));
  const td = vnorm([TAIL.x[k + 1] - TAIL.x[k], TAIL.y[k + 1] - TAIL.y[k], TAIL.z[k + 1] - TAIL.z[k]]);
  const fTa = [td[0], td[1] - 0.35, td[2]], yTa = 0.62;

  const W = [wT, wN, wH, wE, wF, wB, wTa], Cs = [cT, cN, cH, cE, cF, cB, cTa], Ls = [lT, lN, lH, lE, lF, lB, lTa], Fs = [fT, fN, fH, fE, fF, fB, fTa], Ys = [yT, yN, yH, yE, yF, yB, yTa];
  let r = 0, g = 0, b = 0, len = 0, fx = 0, fy = 0, fz = 0, lay = 0;
  for (let i = 0; i < 7; i++) { const w = W[i]; r += w * Cs[i][0]; g += w * Cs[i][1]; b += w * Cs[i][2]; len += w * Ls[i]; fx += w * Fs[i][0]; fy += w * Fs[i][1]; fz += w * Fs[i][2]; lay += w * Ys[i]; }
  len *= 0.86 + 0.28 * nC;
  // mèches : la direction du poil long ondule doucement d'un endroit à l'autre
  const wv = 0.55 * sstep(0.6, 1.6, len);
  fx += wv * (vnoise(px * 0.45 + 31, py * 0.45, pz * 0.45) - 0.5); fy += wv * (vnoise(px * 0.45, py * 0.45 + 17, pz * 0.45) - 0.5); fz += wv * (vnoise(px * 0.45, py * 0.45, pz * 0.45 + 53) - 0.5) * 1.4;
  const fd = fx * nx + fy * ny + fz * nz, ft = vnorm([fx - nx * fd, fy - ny * fd, fz - nz * fd]);
  const tip = vnorm([nx * (1 - lay) + ft[0] * lay, ny * (1 - lay) + ft[1] * lay, nz * (1 - lay) + ft[2] * lay]);
  const skin = Math.max(wNose * wH, inner * wE * 0.7, wRim * wH, lip * wH * 0.85);
  const dBody = Math.min(dT, dF, dB, dTa), dHd = Math.min(dH, dE);
  const headW = sstep(0.2, 0.8, dBody / (dBody + dHd + 1e-4));
  let occ = 0; const hs = [0.4, 1.0, 2.0, 3.4], wk = [0.4, 0.3, 0.2, 0.1];
  for (let i = 0; i < 4; i++) occ += wk[i] * clamp(1 - sdf(px + nx * hs[i], py + ny * hs[i], pz + nz * hs[i]) / hs[i], 0, 1);
  let ao = 1 - clamp(occ * 1.25, 0, 0.85);
  if (ny < 0) ao *= lerp(1, sstep(-0.5, 10, py), -ny * 0.6);
  o.col = [r, g, b]; o.ao = ao; o.len = len; o.tip = tip; o.headW = headW; o.tailT = tailT * sstep(0, 0.6, wTa); o.breath = wT * 0.9; o.skin = skin;
}

export { C, shadeVertex };
