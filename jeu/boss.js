// Le boss final du concours de boxe : au round 3, le punching-ball laisse la place à un énorme coussin en forme de souris,
// le grand frère de la souris en feutre du chat (même feutre gris, mêmes oreilles roses). Il pend à la même chaîne,
// se balance comme le sac, regarde toujours le boxeur, et riposte : il fonce sur lui avec un petit « pouic ».
// Repère du piton, comme le sac (origine au piton, l'axe vers le bas, le museau vers +x).
import { capsule, smin } from '../moteur/formes.js?v=3a843b11ee';
import { meshSDF } from '../moteur/sdf.js?v=3a843b11ee';

// un ellipsoïde (distance approchée, assez juste près de la surface)
const ell = (x, y, z, c, r) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k0 = Math.hypot(a, b, d);
  const k1 = Math.hypot(a / r[0], b / r[1], d / r[2]);
  return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(r[0], r[1], r[2]);
};
const BOSS = { head: [1, -17, 0], snout: [8.6, -18.6, 0], nose: [14.7, -18.3, 0], eye: [7.5, -14.2, 3.8], ear: [-1.2, -6.6, 8.9] };
// les oreilles : de grands disques un peu ouverts vers l'extérieur
const earD = (x, y, z, inner) => {
  let d = 1e9;
  for (const s of [-1, 1]) {
    const c = BOSS.ear, yy = y - c[1], zz = s * z - c[2], a = 0.38;              // penchées vers l'extérieur
    const ry = yy * Math.cos(a) - zz * Math.sin(a), rz = yy * Math.sin(a) + zz * Math.cos(a);
    d = Math.min(d, inner ? ell(x, ry, rz, [0.15, 0.2, 0], [0.75, 4.5, 4.5]) : ell(x, ry, rz, [c[0], 0, 0], [1.5, 6.3, 6.3]));
  }
  return d;
};
// le corps en poire, la tête ronde, le museau qui pointe, les petits bras
const bodyD = (x, y, z) => {
  let d = smin(ell(x, y, z, [0, -42, 0], [7.5, 15, 7.5]), ell(x, y, z, [0.4, -29, 0], [6.3, 8.5, 6.3]), 3.5);
  d = smin(d, Math.hypot(x - BOSS.head[0], y - BOSS.head[1], z) - 9, 3.2);
  d = smin(d, ell(x, y, z, BOSS.snout, [6.6, 4.9, 5.1]), 2.6);
  for (const s of [-1, 1]) d = smin(d, capsule(x, y, z, [3.2, -29.5, s * 5.6], [7.6, -34, s * 4.4], 2.0), 1.2);
  return d;
};
const felt = (x, y, z) => Math.min(bodyD(x, y, z), earD(x, y, z, false));
const pink = (x, y, z) => {
  let d = Math.max(earD(x, y, z, true), -(x - 0.05));                              // le creux rose des oreilles, devant
  d = Math.min(d, Math.hypot(x - BOSS.nose[0], y - BOSS.nose[1], z) - 1.9);       // la truffe
  for (const s of [-1, 1]) d = Math.min(d, ell(x, y, z, [5, -56.6, s * 3.7], [3.7, 1.7, 2.5]));   // les pieds
  const tail = [[-6.8, -50, 0], [-10.6, -53.5, 1.8], [-14, -50, 3.6], [-14.6, -43.5, 3], [-12, -39.5, 1], [-8.8, -40, -0.6]];
  for (let i = 0; i < tail.length - 1; i++) d = Math.min(d, capsule(x, y, z, tail[i], tail[i + 1], 1.15 - i * 0.09));
  return d;
};
// le ventre : une pièce de feutre clair cousue devant
const cream = (x, y, z) => Math.max(bodyD(x, y, z) - 0.32, (Math.hypot((y + 40) / 10.5, z / 5.2) - 1) * 4, -(x - 1.5));
const eyes = (x, y, z) => { const e = BOSS.eye; return Math.min(Math.hypot(x - e[0], y - e[1], z - e[2]), Math.hypot(x - e[0], y - e[1], z + e[2])) - 1.55; };
// les moustaches : trois de chaque côté, un peu tombantes
const whisk = (x, y, z) => {
  let d = 1e9;
  for (const s of [-1, 1]) for (const [dy, dz] of [[1.4, 0.2], [0, 0.9], [-1.4, 0.5]]) d = Math.min(d, capsule(x, y, z, [12.2, -18.4 + dy * 0.4, s * 3.4], [16.4, -18.4 + dy, s * (8.4 + dz)], 0.24));
  return d;
};

function buildBossProps() {
  return {
    bossFelt: { ...meshSDF(felt, [-11, -58.2, -15.5], [16.6, -0.6, 15.5], 0.46), color: [0.55, 0.55, 0.58], fabric: true },
    bossPink: { ...meshSDF(pink, [-16.2, -58.8, -13.5], [16.8, -1.4, 13.5], 0.3), color: [0.93, 0.55, 0.62], fabric: true },
    bossCream: { ...meshSDF(cream, [0.5, -51.5, -6.2], [8.6, -28.5, 6.2], 0.34), color: [0.90, 0.87, 0.84], fabric: true },
    bossEyes: { ...meshSDF(eyes, [5.6, -16.2, -5.8], [9.4, -12.2, 5.8], 0.2), color: [0.03, 0.025, 0.03], gloss: 0.9 },
    bossWhisk: { ...meshSDF(whisk, [11.6, -19.9, -9.6], [17, -16.6, 9.6], 0.13), color: [0.12, 0.11, 0.12], gloss: 0.3 },
  };
}

export { buildBossProps, BOSS };
