// Les trajets écrits d'avance des jeux scénarisés (la balle du berger, le jeu du chat et du berger, la canne à pompon) :
// un chemin au sol adouci, l'allure le long du chemin (accélérer, courir, freiner, s'arrêter pile), et la durée d'un bond.
// La scène lit ces plans au temps qui passe ; monde.js pose l'animal à la place donnée (A.rail), sans physique.
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';

// un chemin au sol (ligne brisée [x, z] aux coins arrondis par Chaikin ; les deux bouts restent en place)
function makePath(pts) {
  let P = pts.map(p => p.slice());
  for (let it = 0; it < 3 && P.length > 2; it++) {
    const Q = [P[0]];
    for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; Q.push([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]], [0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]]); }
    Q.push(P[P.length - 1]); P = Q;
  }
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return { P, S, L: S[S.length - 1] };
}
const pointAt = (W, s) => {
  s = clamp(s, 0, W.L); let i = 1; while (i < W.S.length - 1 && W.S[i] < s) i++;
  if (W.P.length < 2) return W.P[0].slice();
  const a = W.P[i - 1], b = W.P[i], u = (s - W.S[i - 1]) / Math.max(1e-6, W.S[i] - W.S[i - 1]);
  return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
};
// la place et le cap à la distance s du départ (le cap : la direction du chemin un peu plus loin, il regarde où il va)
function pathAt(W, s, yaw0 = 0) {
  const p = pointAt(W, s), q = pointAt(W, Math.min(W.L, s + 6)), r = pointAt(W, Math.max(0, W.L - 6));
  let dx = q[0] - p[0], dz = q[1] - p[1];
  if (Math.hypot(dx, dz) < 1e-3) { const e = pointAt(W, W.L); dx = e[0] - r[0]; dz = e[1] - r[1]; }
  return { x: p[0], z: p[1], yaw: Math.hypot(dx, dz) > 1e-3 ? Math.atan2(-dz, dx) : yaw0 };
}
// l'allure sur une longueur L : il accélère (a), court (v), freine (d) et s'arrête pile au bout. Tmin : durée minimale
// (l'allure de croisière baisse pour arriver juste à temps). Rend la durée T et at(t) = [distance, vitesse].
function profile(L, v, a, d, Tmin = 0) {
  if (L < 1e-3) return { T: 0, at: () => [0, 0] };
  const Tof = v => { const sa = v * v / (2 * a), sd = v * v / (2 * d); return sa + sd <= L ? v / a + v / d + (L - sa - sd) / v : Math.sqrt(2 * L * a * d / (a + d)) * (1 / a + 1 / d); };
  if (Tof(v) < Tmin) { let lo = 2, hi = v; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Tof(m) > Tmin) lo = m; else hi = m; } v = hi; }
  if (v * v / (2 * a) + v * v / (2 * d) > L) v = Math.sqrt(2 * L * a * d / (a + d));
  const ta = v / a, td = v / d, sA = v * v / (2 * a), sD = v * v / (2 * d), tc = Math.max(0, (L - sA - sD) / v), T = ta + tc + td;
  const at = t => t <= 0 ? [0, 0] : t < ta ? [0.5 * a * t * t, a * t] : t < ta + tc ? [sA + v * (t - ta), v] : t < T ? (u => [L - 0.5 * d * u * u, d * u])(T - t) : [L, 0];
  return { T, at };
}
// la durée d'un bond (hopTo, arbre-a-chat.js) de la hauteur y0 à y1, « extra » au-dessus du plus haut des deux
function hopTime(y0, y1, extra, g) {
  const apex = Math.max(y0, y1) + extra, vy0 = Math.sqrt(2 * g * (apex - y0));
  return (vy0 + Math.sqrt(2 * g * (apex - y1))) / g;
}
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
// tourner sur place de y0 vers y1 (par le plus court), adouci, sur u de 0 à 1
const turnYaw = (y0, y1, u) => { u = clamp(u, 0, 1); return y0 + wrapA(y1 - y0) * u * u * (3 - 2 * u); };

export { makePath, pathAt, pointAt, profile, hopTime, turnYaw, wrapA };
