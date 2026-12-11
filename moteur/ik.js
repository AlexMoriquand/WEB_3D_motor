// Cinématique inverse des pattes : on donne où doit se poser la base des doigts, on en déduit les angles.
// Une patte de chat a trois segments. On en lie deux par un angle fixe pour se ramener à deux os,
// résolus exactement par la loi des cosinus :
// - à l'arrière, cuisse et métatarse restent presque parallèles (le « pantographe » du chat) ;
// - à l'avant, avant-bras et métacarpe forment un bloc, c'est le coude qui plie.
// Tout se calcule dans le plan (x, y) de la patte, dans le repère de son os racine (thorax ou bassin).

const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function makeLeg(J, mode) {
  const leg = {
    J, mode, a: len(J[0], J[1]), b: len(J[1], J[2]), c: len(J[2], J[3]),
    r: [ang(J[0], J[1]), ang(J[1], J[2]), ang(J[2], J[3]), ang(J[3], J[4])],
    side: 1,
  };
  leg.delta = mode === 'hind' ? leg.r[2] - leg.r[0] : leg.r[2] - leg.r[1];
  // côté vers lequel l'articulation plie : celui qui redonne la pose de repos
  const k1 = solveLeg(leg, J[0], J[3], 0, 0).joints[1];
  leg.side = -1;
  const k2 = solveLeg(leg, J[0], J[3], 0, 0).joints[1];
  leg.side = len(k1, J[1]) < len(k2, J[1]) ? 1 : -1;
  return leg;
}

// H : racine (épaule ou hanche), P : cible de la base des doigts, flex : angle ajouté au lien entre segments,
// slack : de combien la racine peut glisser vers la cible quand la patte est trop courte (omoplate, bassin).
function solveLeg(leg, H, P, flex, slack) {
  const { a, b, c } = leg, dl = leg.delta + flex, hind = leg.mode === 'hind';
  // os virtuels : (cuisse + métatarse, jambe) à l'arrière, (bras, avant-bras + métacarpe) à l'avant
  const Vx = hind ? a + c * Math.cos(dl) : b + c * Math.cos(dl), Vy = c * Math.sin(dl), LV = Math.hypot(Vx, Vy), phi = Math.atan2(Vy, Vx);
  const L1 = hind ? LV : a, L2 = hind ? b : LV;
  let hx = H[0], hy = H[1], dx = P[0] - hx, dy = P[1] - hy, d = Math.hypot(dx, dy) || 1e-6;
  const dMax = (L1 + L2) * 0.995, dMin = Math.abs(L1 - L2) * 1.02 + 0.05;
  if (d > dMax && slack > 0) { const m = Math.min(slack, d - dMax); hx += dx / d * m; hy += dy / d * m; dx = P[0] - hx; dy = P[1] - hy; d = Math.hypot(dx, dy) || 1e-6; }
  const dc = Math.min(Math.max(d, dMin), dMax), ux = dx / d, uy = dy / d, base = Math.atan2(uy, ux);
  const cosA = Math.min(1, Math.max(-1, (L1 * L1 + dc * dc - L2 * L2) / (2 * L1 * dc)));
  const psi = base + leg.side * Math.acos(cosA);
  const Jv = [hx + L1 * Math.cos(psi), hy + L1 * Math.sin(psi)], Pc = [hx + ux * dc, hy + uy * dc];
  const psi2 = Math.atan2(Pc[1] - Jv[1], Pc[0] - Jv[0]);
  let t0, t1, t2;
  if (hind) { t0 = psi - phi; t1 = psi2; t2 = t0 + dl; }
  else { t0 = psi; t1 = psi2 - phi; t2 = t1 + dl; }
  const K = [hx + a * Math.cos(t0), hy + a * Math.sin(t0)];
  const W = [K[0] + b * Math.cos(t1), K[1] + b * Math.sin(t1)];
  const Bp = [W[0] + c * Math.cos(t2), W[1] + c * Math.sin(t2)];
  return { joints: [[hx, hy], K, W, Bp], angles: [t0, t1, t2], reach: d / dMax };
}

export { makeLeg, solveLeg };
