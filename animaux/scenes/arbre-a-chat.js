// Les jeux du chat à l'arbre à chat :
// - « grimper » (E au pied de l'arbre) : il se ramasse en remuant l'arrière-train, puis bondit de la niche à la plateforme,
//   de plateforme en plateforme jusqu'au panier du sommet, où il s'assoit face à la fenêtre et au soleil couchant ;
//   « redescendre » (E dans le panier) refait le chemin dans l'autre sens ;
// - « jouer » (R au pied de l'arbre) : un chat vif. Il se met à l'affût ventre à terre, frétille de l'arrière-train,
//   bondit d'un coup sur le pompon qui pend sous la plateforme, le pétrit entre ses pattes avant, le lâche
//   en sursautant (dos rond), le tape en rafales à demi dressé, fait un bond de côté le dos en arc, se ramasse et bondit
//   encore pour l'attraper au vol.
// Ce module ne dessine rien : il conduit le chat (marche, bonds, posture) et fait vivre le pompon.
// Le jeu au pompon est entièrement scénarisé : dès que le chat se met à guetter, toute la trajectoire du pompon est
// calculée d'avance (un pendule amorti, relancé par des coups de patte prévus à l'instant près) et vérifiée échantillon
// par échantillon : jamais dans un poteau, la niche, une plateforme, ni dans le chat (aux places qu'il occupera). Chaque
// patte part à temps pour arriver au contact du pompon à l'instant du coup, du bon côté, dans le sens où il partira.
// Les bonds suivent une vraie parabole sous une gravité réaliste (main.js : GRAVITY) : appel ramassé, poussée,
// le corps qui s'oriente pendant le vol, puis une réception amortie. La posture du jeu (playPose) sert aussi
// quand l'humain joue avec le chat à la canne à pompon (jouer.js).
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';
import { toW, toL, dirW, yawOf, wallBetween } from '../decor/formes.js?v=3a843b11ee';
import { PERCHES, PLAY_AT, TOY, POSTS, POST_R, PLAT_SLAB, HOUSE, PLAT, BASE } from '../decor/arbre.js?v=3a843b11ee';
import { CAT_SIZE } from '../chat/squelette.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const W = p => toW(p[0], p[1], p[2]);

/* ---------- Le pompon : un pendule au bout d'un élastique ---------- */
// gravity : gravité du pompon (une boule de laine freinée par l'air, plus douce que celle des animaux) ;
// anchor, len : point d'attache et longueur de l'élastique (l'attache peut bouger : la canne de l'humain)
function createToy(gravity, anchor = W(TOY.anchor), len = TOY.len, r = TOY.r) {
  const A = anchor;
  // collide(p, v, r) : contacts avec le décor et les corps (contacts.js), donné par main.js
  const toy = { anchor: A, p: [A[0], A[1] - len, A[2]], v: [0, 0, 0], held: null, r, hitT: 0, len, collide: null };
  toy.step = dt => {
    const n = 6, h = dt / n;
    for (let s = 0; s < n; s++) {
      if (toy.held) {                                            // tenu entre les pattes : il suit, l'élastique se tend
        for (let k = 0; k < 3; k++) { const e = toy.held[k] - toy.p[k]; toy.v[k] = e / Math.max(h, 1e-3) * 0.35; toy.p[k] += e * 0.35; }
        continue;
      }
      toy.v[1] -= gravity * 0.55 * h;
      const d = [toy.p[0] - A[0], toy.p[1] - A[1], toy.p[2] - A[2]], l = Math.hypot(...d) || 1e-6, u = d.map(x => x / l);
      const st = l - toy.len;
      if (st > 0) {                                              // élastique tendu : il rappelle le pompon, en amortissant
        const vr = toy.v[0] * u[0] + toy.v[1] * u[1] + toy.v[2] * u[2];
        for (let k = 0; k < 3; k++) toy.v[k] -= (st * 70 + vr * 3.0) * u[k] * h;
      }
      const damp = Math.exp(-h * 0.5);
      for (let k = 0; k < 3; k++) { toy.v[k] *= damp; toy.p[k] += toy.v[k] * h; }
      if (toy.p[1] < toy.r) { toy.p[1] = toy.r; if (toy.v[1] < 0) toy.v[1] *= -0.3; toy.v[0] *= Math.exp(-h * 6); toy.v[2] *= Math.exp(-h * 6); }   // il traîne au sol
      if (toy.collide) toy.collide(toy.p, toy.v, toy.r);           // plateformes, poteaux, meubles, la tête et les pattes du chat
    }
    toy.hitT = Math.max(0, toy.hitT - dt);
  };
  // un coup de patte : la patte (monde), sa vitesse et où elle était à l'image d'avant. On cherche le point du trajet
  // de la patte le plus proche du pompon (une patte rapide peut le traverser entre deux images) ; touché, le pompon
  // part dans le sens du coup, poussé hors de la patte.
  toy.touch = (paw, vel, prev = paw, pr = 1.2) => {
    if (toy.held || toy.hitT > 0) return false;
    const ab = [paw[0] - prev[0], paw[1] - prev[1], paw[2] - prev[2]], ap = [toy.p[0] - prev[0], toy.p[1] - prev[1], toy.p[2] - prev[2]];
    const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2], t = l2 > 1e-8 ? Math.max(0, Math.min(1, (ab[0] * ap[0] + ab[1] * ap[1] + ab[2] * ap[2]) / l2)) : 1;
    const q = [prev[0] + ab[0] * t, prev[1] + ab[1] * t, prev[2] + ab[2] * t];
    const dv = [toy.p[0] - q[0], toy.p[1] - q[1], toy.p[2] - q[2]], d = Math.hypot(...dv);
    const sp = Math.hypot(...vel);
    if (d > toy.r + pr + 0.6 || sp < 5) return false;
    const n = d > 1e-4 ? dv.map(x => x / d) : vel.map(x => x / sp);
    const k = Math.min(1, 28 / sp) * 0.8;
    for (let i = 0; i < 3; i++) toy.v[i] += vel[i] * k + n[i] * 6;
    toy.v[1] += 5;
    const push = Math.max(0, toy.r + pr - d);                     // il ne reste pas dans la patte
    for (let i = 0; i < 3; i++) toy.p[i] += n[i] * push;
    toy.hitT = 0.16;
    return true;
  };
  return toy;
}

// Avant chaque coup de patte : le pompon est-il à portée de patte (devant le chat, à hauteur de patte) ? de quel côté ?
// Le chat attend qu'il revienne, les yeux dessus, et ne frappe que lorsqu'il peut l'atteindre (jamais dans le vide) ;
// s'il ne revient pas (au bout de 3,5 s), ce coup-là est passé (st.skip).
function swatGate(st, kit, size, toyP, dt) {
  const cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw), dx = toyP[0] - kit.x, dz = toyP[2] - kit.z;
  const fx = (cy * dx - sy * dz) / size, sz = (sy * dx + cy * dz) / size, hy = (toyP[1] - kit.y) / size;
  st.skip = false;
  if (st.armed) return true;
  const ok = fx > 5 && fx < 12.5 && Math.abs(sz) < 5 && hy > 2.5 && hy < 16;
  if (ok) { st.armed = true; st.t = 0; st.paw = sz >= 0 ? 0 : 1; return true; }
  st.wait += dt; st.t = 0;
  if (st.wait > 3.5) { st.wait = 0; st.skip = true; }
  return false;
}

// Posture du jeu avec un pompon (arbre à chat ou canne de l'humain), ajoutée à l'allure : guet, coups de patte,
// dressé sur les pattes arrière, bond. st : { phase, t, paw } ; toyM : le pompon dans le repère du chat ;
// J : places de repos des pattes. Modifie gait et renvoie les options de l'animateur (wiggle, rear, lookAt).
// A.toyVM : vitesse du pompon dans le repère du chat (main.js), pour viser là où il va.
function playPose(st, gait, A, toyM, J, o = { wiggle: 0, rear: 0, lookAt: null, lookW: 0 }) {
  const P = st.phase, t = st.t;
  const wig = (a, f) => a * Math.sin(t * f);
  if (toyM) { o.lookAt = toyM; o.lookW = P === 'toSpot' ? 0.4 : 0.95; }
  if (P === 'stalk') { gait.body.y -= 1.4; gait.body.pitch -= 0.07; o.wiggle = wig(0.06, 9) * smooth((t - 0.6) / 0.4); gait.tail.flick = 0.5 * Math.sin(t * 5.5); }
  if (P === 'crouch') { gait.body.y -= 1.6; gait.body.pitch -= 0.06; o.wiggle = wig(0.12, 16) * smooth(t / 0.35); gait.tail.flick = 0.4 * Math.sin(t * 7); }
  const lift = (i, target, curl) => {                          // une patte avant quitte le sol et vise un point (repère du chat)
    const f = gait.feet[i], r = J[i][3];
    f.dx = target[0] - r[0]; f.dy = target[1] - r[1]; f.dz = target[2] - r[2];
    f.planted = 0; f.free = true; f.curl = curl; f.wrist = -0.5;
  };
  // où sera le pompon dans « lead » secondes (vitesse dans le repère du chat, A.toyVM, limitée)
  const ahead = lead => {
    const V = A.toyVM || [0, 0, 0], l = Math.hypot(V[0], V[1], V[2]), k = l > 45 ? 45 / l : 1;
    return [toyM[0] + V[0] * k * lead, toyM[1] + V[1] * k * lead, toyM[2] + V[2] * k * lead];
  };
  if (P === 'swat' && toyM && !st.scripted) {
    const i = st.paw, side = i === 0 ? 1 : -1, r = J[i][3], u = t / 0.62;
    const aim = ahead(clamp(0.34 - t, 0, 0.3));               // le coup part vers là où le pompon arrive, pas là où il était
    const cock = [r[0] + 1.2, 8.5, side * 1.9], hit = [aim[0] + 0.4, aim[1] + 0.2, aim[2] - side * 2.2];
    let tg;
    if (u < 0.32) tg = cock.map((c, k) => lerp(k === 0 ? r[0] : k === 1 ? r[1] : side * 1.75, c, smooth(u / 0.32)));
    else if (u < 0.55) tg = cock.map((c, k) => lerp(c, hit[k], smooth((u - 0.32) / 0.23)));
    else tg = hit.map((c, k) => lerp(c, k === 0 ? r[0] : k === 1 ? r[1] : side * 1.75, smooth((u - 0.55) / 0.42)));
    if (u < 0.97) lift(i, tg, 0.7);
    gait.body.roll += -side * 0.05 * Math.sin(Math.PI * clamp(u, 0, 1));
  }
  if (P === 'rise' || P === 'rear' || P === 'drop') {
    const e = P === 'rise' ? smooth(t / 0.7) : P === 'drop' ? 1 - smooth(t / 0.5) : 1;
    o.rear = e * 0.95;
    if (st.scripted) for (const i of [0, 1]) {                 // (scénario : la garde, les coups viennent du scénario)
      const side = i === 0 ? 1 : -1, r = J[i][3];
      if (e > 0.05) lift(i, [lerp(r[0], 4.6, e), lerp(r[1], 15, e), lerp(r[2], side * 2.7, e)], 0.7);
    }
    else if (toyM) for (const i of [0, 1]) {                   // les deux pattes boxent en alternance
      const side = i === 0 ? 1 : -1, ph = P === 'rear' ? (t * 2.6 + i * 0.5) % 1 : 0.0;
      const aim = ahead(0.12), hit = [aim[0] - 0.5, aim[1] + 0.5, aim[2] - side * 1.2];
      // il ne frappe que si le pompon est à portée de patte (sinon il garde la patte haute et le suit des yeux)
      const near = 1 - smooth((Math.hypot(aim[0] - 6, aim[2]) - 7.5) / 3) * 1, high = 1 - smooth((Math.abs(aim[1] - 15) - 7) / 3);
      const reach = Math.pow(Math.sin(Math.PI * ph), 2) * clamp(near, 0, 1) * clamp(high, 0, 1);
      const rest = [5.5, 11.5 + 2.5 * e, side * 2.2];
      const tg = rest.map((c, k) => lerp(c, hit[k], reach * e));
      if (e > 0.05) lift(i, tg.map((c, k) => lerp(J[i][3][k], c, e)), 0.8);
    }
    gait.tail.lift = (gait.tail.lift || 0) * (1 - 0.6 * e);
  }
  if (P === 'leap' && A.hop && toyM) {                          // en l'air : les deux pattes tendues vers le pompon
    for (const i of [0, 1]) { const a = gait.air[i]; a.dx = 5.0; a.dy = 6.5; a.curl = 0.9; a.wrist = -0.3; }
  }
  return o;
}

// Un bond calculé : parabole exacte d'une place à l'autre sous la gravité g (main.js : hopStep la suit, sans collisions).
// extra : hauteur de la trajectoire au-dessus du plus haut des deux points. Le cap se tourne pendant l'appel et le début
// du vol, au lieu de sauter d'un coup.
function hopTo(A, to, g, extra = 5) {
  const k = A.kit, a = [k.x, k.y, k.z], b = to;
  const apex = Math.max(a[1], b[1]) + extra;
  const vy0 = Math.sqrt(2 * g * (apex - a[1])), T = (vy0 + Math.sqrt(2 * g * (apex - b[1]))) / g;
  const dx = b[0] - a[0], dz = b[2] - a[2], dist = Math.hypot(dx, dz);
  const yaw1 = dist > 0.5 ? Math.atan2(-dz, dx) : k.yaw;
  A.hop = { a, b, vy0, T, t: 0, g, speed: dist / T, yaw0: k.yaw, yaw1, dx: dist > 0.5 ? dx / dist : Math.cos(k.yaw), dz: dist > 0.5 ? dz / dist : -Math.sin(k.yaw) };
}

/* ---------- Le pompon scénarisé ---------- */
// SCN.w : pulsation du pendule (une demi-oscillation en un peu plus d'une seconde : un pompon vif au bout de son élastique) ;
// gam : son amortissement ; dt : le pas du calcul d'avance ; pawR : le rayon de la patte au contact
const SCN = { w: 3.0, gam: 0.22, dt: 1 / 240, pawR: 0.95, clearTree: 0.6, clearCat: 0.45, len: 51, lat0: 2.0 };
// l'écart à l'arbre (repère du salon) d'une boule de rayon r : poteaux (avec leurs collerettes), niche, plateformes, socle, sol
function treeClear(q, r) {
  let d = q[1] - r;
  const box = (x0, x1, y0, y1, z0, z1) => { const dx = Math.max(x0 - q[0], 0, q[0] - x1), dy = Math.max(y0 - q[1], 0, q[1] - y1), dz = Math.max(z0 - q[2], 0, q[2] - z1); return Math.hypot(dx, dy, dz); };
  for (const P of POSTS) if (q[1] < P.top + r + 1) d = Math.min(d, Math.hypot(q[0] - P.x, q[2] - P.z) - POST_R - 0.9 - r);
  d = Math.min(d, box(HOUSE.x0, HOUSE.x1, 0, HOUSE.h, HOUSE.z0, HOUSE.z1) - r, box(BASE.x0, BASE.x1, 0, BASE.h, BASE.z0, BASE.z1) - r);
  for (const P of PLAT) d = Math.min(d, box(P.x0, P.x1, P.h - PLAT_SLAB, P.h + (P.rim ? 4 : 0), P.z0, P.z1) - r);
  return d;
}
// le corps du chat (repère du chat, unités du modèle : x devant, y en haut, z sur le côté) pour chaque posture du jeu :
// tête, poitrail, croupe (sphères mesurées sur l'animation, un peu agrandies)
// (la tête : rayons agrandis pour la grosse tête du style dessin animé, chat/forme.js HS 1.27)
const BODY = {
  low: [[[8.3, 13.4, 1.5], 3.45], [[2.4, 7.0, 0], 4.0], [[-2.2, 7.3, 0], 3.7], [[-6.1, 6.7, 0], 3.6]],
  sit: [[[5.6, 16.6, 1.2], 3.65], [[2.3, 8.8, 0], 4.0], [[-1.3, 6.3, 0], 3.7]],
  rear: [[[1.6, 22.0, 1.4], 3.45], [[-1.5, 15.0, 0], 4.0], [[-4.3, 11.3, 0], 3.7]],
  stand: [[[8.6, 15.4, 2.2], 3.45], [[2.4, 9.4, 0], 4.0], [[-2.2, 9.6, 0], 3.7], [[-6.2, 9.0, 0], 3.6]],
};

function createJeux(gravity, toyGravity = gravity) {
  const st = { kind: null, phase: 'idle', t: 0, step: 0, camFree: false, swat: 0, paw: 0, hits: 0 };
  const toy = createToy(toyGravity);
  const busy = () => st.phase !== 'idle' && st.phase !== 'done';
  const go = ph => { st.phase = ph; st.t = 0; };
  const perchW = i => W(PERCHES[i].at);
  const faceYaw = (f) => yawOf(f[0], f[1]);
  const top = PERCHES.length - 1;
  // jeu : distances entre le chat (son origine) et le pompon, le long de son regard
  const PLAY = { stalk: 15 * CAT_SIZE, sit: 10.5 * CAT_SIZE, rear: 6.8 * CAT_SIZE, leap: 14 * CAT_SIZE, land: 9.5 * CAT_SIZE };
  const FACE = dirW(PLAY_AT.face[0], 0, PLAY_AT.face[1]);
  const spotAt = dist => { const a = W(TOY.anchor), l = Math.hypot(FACE[0], FACE[2]); return [a[0] - FACE[0] / l * dist, 0, a[2] - FACE[2] / l * dist]; };

  /* ---- le scénario du jeu au pompon ---- */
  // le repère du jeu : F devant le chat (vers le pompon), S son côté droit (celui de la patte 0) ; h : l'écart horizontal
  // du pompon sous son attache (monde, x et z), le fil toujours tendu
  const yawP = Math.atan2(-FACE[2], FACE[0]), Fw = [Math.cos(yawP), -Math.sin(yawP)], Sw = [Math.sin(yawP), Math.cos(yawP)];
  const AW = W(TOY.anchor), LEN = SCN.len;                          // (l'élastique un peu détendu sous le poids du pompon)
  // les places du chat pendant le jeu (distance à l'attache le long de son regard, unités du monde)
  const PS = { stalk: 17.5 * CAT_SIZE, creep: 14.6 * CAT_SIZE, land: 9.6 * CAT_SIZE, bat: 11.2 * CAT_SIZE, crab: 13.6 * CAT_SIZE, leap: 15.6 * CAT_SIZE };
  const ballY = h => AW[1] - Math.sqrt(Math.max(1, LEN * LEN - h[0] * h[0] - h[1] * h[1]));
  const ballP = h => [AW[0] + h[0], ballY(h), AW[2] + h[1]];
  const latOf = h => h[0] * Sw[0] + h[1] * Sw[1], fwdOf = h => h[0] * Fw[0] + h[1] * Fw[1];
  // le tempo d'un chat qui joue (s) et la hauteur de ses bonds : un affût court, un frétillement, un bond qui part d'un coup ;
  // il le pétrit (sans le mordiller), sursaute, tape en rafales (un coup tous les 0,17 s), fait un bond de côté le dos rond, et bondit encore
  const TL = { stalk: 1.0, wigMin: 0.45, wigMax: 1.0, pounceX: 6.5, pin: 1.05, startleX: 3.2, tap: 0.17, rear: 0.62, rearBase: 0.45, crabX: 2.6, crabLat: 6.5 * CAT_SIZE,
    crabHold: 0.22, crouchMin: 0.45, crouchMax: 1.5, leapX: 11, proudHold: 0.9, proud: 2.6 };
  const hopDur = X => 2 * Math.sqrt(2 * gravity * X) / gravity;
  // la place du chat (d, l : devant / de côté ; y : en l'air) à l'instant t du scénario, d'après la suite de ses places
  // (M.track : des places fixes et des bonds) ; et sa posture
  function posAt(M, t) {
    const K = M.track; let k = 0;
    while (k + 1 < K.length && K[k + 1].t <= t) k++;
    const a = K[k];
    if (a.hop) {
      const b = K[k + 1] || a, u = clamp((t - a.t) / a.T, 0, 1), vy0 = gravity * a.T / 2, tt = u * a.T;
      return { d: lerp(a.d, a.hop.d, u), l: lerp(a.l, a.hop.l, u), y: vy0 * tt - 0.5 * gravity * tt * tt, b };
    }
    if (a.to && K[k + 1]) { const u = smooth((t - a.t) / (K[k + 1].t - a.t)); return { d: lerp(a.d, a.to.d, u), l: lerp(a.l, a.to.l, u), y: 0 }; }
    return { d: a.d, l: a.l, y: 0 };
  }
  const wPos = (d, l) => [AW[0] - Fw[0] * d + Sw[0] * l, AW[2] - Fw[1] * d + Sw[1] * l];
  // entre deux rafales, il reste à demi dressé (la tête en retrait, les pattes en garde) ; il se dresse un peu plus juste
  // avant le premier coup d'une rafale et redescend juste après le dernier
  function rearAt(M, t) {
    if (M.bat0 === undefined) return 0;
    let r = TL.rearBase * Math.min(smooth((t - M.bat0) / 0.18), 1 - smooth((t - M.c1) / 0.1));
    for (const F of M.flurries || []) r = Math.max(r, TL.rear * Math.min(smooth((t - F[0] + 0.22) / 0.14), 1 - smooth((t - F[1] - 0.1) / 0.18)));
    return r;
  }
  const lowAt = (M, t) => t < M.pounce || (M.crouch !== undefined && t >= M.crouch);
  function bodyAt(M, t) {
    const P = posAt(M, t), [kx, kz] = wPos(P.d, P.l), s = CAT_SIZE;
    let S;
    if (lowAt(M, t)) S = BODY.low;
    else { const k = rearAt(M, t) / 0.95; S = BODY.stand.map(([q, r], i) => i < 3 ? [q.map((x, j) => lerp(x, BODY.rear[i][0][j], k)), lerp(r, BODY.rear[i][1], k)] : [q, r]); }
    return S.map(([q, r]) => [[kx + (Fw[0] * q[0] + Sw[0] * q[2]) * s, P.y + q[1] * s, kz + (Fw[1] * q[0] + Sw[1] * q[2]) * s], r * s]);
  }
  // le pendule (calcul d'avance) : h l'écart horizontal sous l'attache, v sa vitesse ; t en temps du scénario
  function sim(h0, v0, t0, secs) {
    const dt = SCN.dt, w2 = SCN.w * SCN.w, g2 = 2 * SCN.gam, N = Math.ceil(secs / dt);
    const S = { H: new Float32Array(N * 4), n: 0, t: t0, t0, h: h0.slice(), v: v0.slice(), hits: [] };
    S.rec = () => { if (S.n < N) { const i = S.n * 4; S.H[i] = S.h[0]; S.H[i + 1] = S.h[1]; S.H[i + 2] = S.v[0]; S.H[i + 3] = S.v[1]; S.n++; } };
    S.step = () => { const v = S.v, h = S.h; v[0] += (-w2 * h[0] - g2 * v[0]) * dt; v[1] += (-w2 * h[1] - g2 * v[1]) * dt; h[0] += v[0] * dt; h[1] += v[1] * dt; S.t += dt; S.rec(); };
    S.until = (cond, maxT) => { const t1 = S.t + maxT; while (S.t < t1) { S.step(); if (cond()) return true; } return false; };
    S.vlat = () => S.v[0] * Sw[0] + S.v[1] * Sw[1];
    // un coup : la patte touche le pompon du côté opposé au sens où il part (un peu vers l'avant : loin du chat)
    S.hit = (paw, Vk, kind) => {
      const side = paw === 0 ? 1 : -1, nx = -side * Sw[0] + 0.12 * Fw[0], nz = -side * Sw[1] + 0.12 * Fw[1], l = Math.hypot(nx, nz);
      const vf = (S.v[0] * Fw[0] + S.v[1] * Fw[1]) * 0.3;
      S.v = [nx / l * Vk + Fw[0] * vf, nz / l * Vk + Fw[1] * vf];
      S.hits.push({ t: S.t, paw, n: [nx / l, 0, nz / l], p: ballP(S.h), kind });
      if (S.n > 0) { S.n--; S.rec(); }
    };
    // attendre qu'il revienne vers le milieu, du côté où il était parti
    S.cross = (maxT = 2.4) => { S.until(() => Math.abs(latOf(S.h)) > SCN.lat0 + 0.4, 1.5); return S.until(() => { const l = latOf(S.h), vl = S.vlat(); return Math.abs(l) <= SCN.lat0 && l * vl < 0 && Math.abs(vl) > 1.5; }, maxT); };
    S.rec();
    return S;
  }
  // l'instant où le pompon passe le plus près du milieu, entre t0 et t1, « lead » secondes plus tard
  function bestNear(S, t0, t1, lead) {
    const dt = SCN.dt; let best = t0, bs = 1e9;
    for (let t = t0; t <= t1; t += dt) {
      const j = Math.round((t + lead - S.t0) / dt) * 4; if (j / 4 >= S.n) break;
      const sc = Math.abs(S.H[j] * Sw[0] + S.H[j + 1] * Sw[1]) + 0.6 * Math.abs(S.H[j] * Fw[0] + S.H[j + 1] * Fw[1]);
      if (sc < bs) { bs = sc; best = t; }
    }
    return best;
  }
  // vérifier un scénario : échantillon par échantillon, l'écart à l'arbre et au chat (aux places et postures prévues)
  function check(P, M, ta, tb) {
    const dt = SCN.dt, r = TOY.r;
    let worst = { tree: 1e9, cat: 1e9 };
    for (let i = 0; i < P.n; i += 2) {
      const t = P.t0 + i * dt; if (t < ta) continue; if (t > tb) break;
      const p = ballP([P.H[i * 4], P.H[i * 4 + 1]]);
      if (P.dy) { const u = t - P.t0; p[1] += P.dy * Math.exp(-4.5 * u) * Math.cos(8.5 * u); }
      const dTree = treeClear(toL(p[0], p[1], p[2]), r);
      let dCat = 1e9;
      // (au moment d'un coup, la patte touche le pompon : c'est voulu ; le reste du corps, jamais)
      for (const [c, rb] of bodyAt(M, t)) dCat = Math.min(dCat, Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - rb - r);
      worst.tree = Math.min(worst.tree, dTree); worst.cat = Math.min(worst.cat, dCat);
      if (dTree < SCN.clearTree || dCat < SCN.clearCat) return { t, dTree, dCat, worst };
    }
    return { ok: true, worst };
  }
  // 1er temps : l'affût (il approche ventre à terre), le frétillement, puis le bond au moment où le pompon passe au milieu
  function planA() {
    const h0 = [toy.p[0] - AW[0], toy.p[2] - AW[2]], v0 = [toy.v[0], toy.v[2]];
    const S = sim(h0, v0, 0, 5);
    S.until(() => false, TL.stalk + TL.wigMax + 1.2);
    const M = { wig: TL.stalk, flurries: [] };
    M.pounce = bestNear(S, TL.stalk + TL.wigMin, TL.stalk + TL.wigMax, 0.3);
    M.pounceT = hopDur(TL.pounceX);
    M.track = [{ t: 0, d: PS.stalk, l: 0, to: { d: PS.creep, l: 0 } }, { t: TL.stalk - 0.1, d: PS.creep, l: 0 }, { t: M.pounce, d: PS.creep, l: 0, hop: { d: PS.land, l: 0 }, T: M.pounceT }, { t: M.pounce + M.pounceT, d: PS.land, l: 0 }];
    const P = { H: S.H, n: S.n, t0: 0, hits: [] };
    P.check = check(P, M, 0, M.pounce);
    return { P, M };
  }
  // 2e temps (au moment où il lâche le pompon qu'il pétrissait) : le pompon repart, le chat sursaute en arrière ; deux
  // rafales de coups de patte, dressé à moitié ; un bond de côté le dos rond, puis il revient se ramasser et bondit
  function planB(p, t0, live) {
    const h0 = [p[0] - AW[0], p[2] - AW[2]], dy0 = p[1] - ballY(h0);
    const Tst = hopDur(TL.startleX), Tc = hopDur(TL.crabX);
    const build = (rel, V) => {
      const [kd, k, sd, f, sv] = rel;
      const S = sim(h0, [Fw[0] * f * k + Sw[0] * sv * k * sd, Fw[1] * f * k + Sw[1] * sv * k * sd], t0, 14);
      const M = { wig: st.M.wig, pounce: st.M.pounce, flurries: [], bat0: t0 + Tst };
      S.until(() => false, Tst + 0.3);
      let vi = 0;
      // rafale 1 : trois coups, une patte puis l'autre, le dernier l'envoie loin
      S.cross(); let f0 = S.t;
      S.hit(S.vlat() > 0 ? 1 : 0, V[vi++], 'tap');
      // (les suivants : la patte du côté où il file le renvoie vers l'autre)
      for (let i = 0; i < 2; i++) { S.until(() => false, TL.tap); S.hit(S.vlat() > 0 ? 0 : 1, V[vi++], i === 1 ? 'big' : 'tap'); }
      M.flurries.push([f0, S.t]);
      // une pause vive (il le suit des yeux), rafale 2 : deux coups
      S.until(() => false, 0.45); S.cross(); f0 = S.t;
      S.hit(S.vlat() > 0 ? 1 : 0, V[vi++], 'tap');
      S.until(() => false, TL.tap); S.hit(S.vlat() > 0 ? 0 : 1, V[vi++], 'big');
      M.flurries.push([f0, S.t]);
      // le bond de côté (du côté d'où le pompon s'éloigne), puis le retour à l'élan du dernier bond
      const side = S.vlat() > 0 ? -1 : 1;
      M.c1 = S.t + 0.3; M.c2 = M.c1 + Tc + TL.crabHold; M.crouch = M.c2 + Tc;
      M.side = side;
      M.track = [
        { t: t0, d: PS.land, l: 0, hop: { d: PS.bat, l: 0 }, T: Tst }, { t: t0 + Tst, d: PS.bat, l: 0 },
        { t: M.c1, d: PS.bat, l: 0, hop: { d: PS.crab, l: side * TL.crabLat }, T: Tc }, { t: M.c1 + Tc, d: PS.crab, l: side * TL.crabLat },
        { t: M.c2, d: PS.crab, l: side * TL.crabLat, hop: { d: PS.leap, l: 0 }, T: Tc }, { t: M.crouch, d: PS.leap, l: 0 },
      ];
      S.until(() => false, M.crouch + TL.crouchMax + 1.2 - S.t);
      M.leap = bestNear(S, M.crouch + TL.crouchMin, M.crouch + TL.crouchMax, 0.42);
      M.track.push({ t: M.leap, d: PS.leap, l: 0, hop: { d: PS.land, l: 0 }, T: hopDur(TL.leapX) });
      const P = { H: S.H, n: S.n, t0, hits: S.hits.map((H, i) => ({ ...H, k: i })), dy: dy0 * kd };
      // (le tout début : il quitte les pattes, il suffit qu'il ne touche pas l'arbre ; ensuite, ni l'arbre ni le chat)
      P.check = check(P, M, t0 + 0.14, M.leap);
      return { P, M };
    };
    const tries = [];
    for (const kd of [1, 0.4]) for (const [f, sv] of [[3, 9], [7, 8], [2, 5], [10, 4]]) for (const k of [1, 0.7]) for (const sd of [1, -1]) tries.push([kd, k, sd, f, sv]);
    let best = null;
    for (const rel of tries) {
      // la trajectoire juste après le lâcher (avant les coups) ne doit toucher ni le chat ni l'arbre : sinon, un autre lancer
      const V = [7, 7.5, 13, 7, 14];
      let R = build(rel, V);
      for (let it = 0; it < 12 && !R.P.check.ok; it++) {
        let k = -1; for (const H of R.P.hits) if (H.t <= R.P.check.t) k = H.k;
        if (k < 0) break;
        V[k] *= 0.85; R = build(rel, V);
      }
      if (R.P.check.ok) return R;
      if (!best || R.P.check.t > best.P.check.t) best = R;
    }
    return best;
  }
  // la position et la vitesse du pompon à l'instant t du scénario
  function sample(P, t, out) {
    const f = clamp((t - (P.t0 || 0)) / SCN.dt, 0, P.n - 1.001), i = Math.floor(f), u = f - i, a = i * 4, b = a + 4;
    const h = [lerp(P.H[a], P.H[b], u), lerp(P.H[a + 1], P.H[b + 1], u)], v = [lerp(P.H[a + 2], P.H[b + 2], u), lerp(P.H[a + 3], P.H[b + 3], u)];
    const p = ballP(h), yv = -(h[0] * v[0] + h[1] * v[1]) / Math.max(1, AW[1] - p[1]);
    out.p[0] = p[0]; out.p[1] = p[1]; out.p[2] = p[2]; out.v[0] = v[0]; out.v[1] = yv; out.v[2] = v[1];
    if (P.dy) { const u2 = Math.max(0, t - (P.t0 || 0)), e = Math.exp(-4.5 * u2); out.p[1] += P.dy * e * Math.cos(8.5 * u2); out.v[1] += P.dy * e * (-4.5 * Math.cos(8.5 * u2) - 8.5 * Math.sin(8.5 * u2)); }
    return out;
  }
  // relâché : l'élastique le rappelle (un rebond vers le haut qui s'amortit) et il repart en se balançant sur le côté,
  // loin du chat assis ; vérifié comme le reste (V réduit si besoin)
  function releasePlan(p, live) {
    const h0 = [p[0] - AW[0], p[2] - AW[2]], dy0 = p[1] - ballY(h0);
    // le corps réel du chat à cet instant (assis, il ne bouge presque plus) ; à défaut, la pose assise prévue
    const body = live && live.length ? live.map(b => [b.c.slice(), b.r]) : BODY.sit.map(([q, r]) => { const kx = AW[0] - Fw[0] * PS.land, kz = AW[2] - Fw[1] * PS.land, s2 = CAT_SIZE; return [[kx + (Fw[0] * q[0] + Sw[0] * q[2]) * s2, q[1] * s2, kz + (Fw[1] * q[0] + Sw[1] * q[2]) * s2], r * s2]; });
    const dt = SCN.dt, w2 = SCN.w * SCN.w, g2 = 2 * SCN.gam, N = Math.ceil(5 / dt);
    // il le pousse devant lui et un peu de côté ; l'élastique le rappelle (un rebond qui s'amortit) ; on essaie plusieurs
    // lancers (côté, force, rebond) et on garde le premier qui ne touche ni le chat ni l'arbre, du tout premier instant à la fin
    const tries = [];
    for (const kd of [1, 0.4, 0]) for (const [f, sv] of [[12, 6], [6, 9], [2, 10], [12, 0]]) for (const k of [1, 0.7]) for (const sd of [1, -1]) tries.push([kd, k, sd, f, sv]);
    let best = null, bestW = -1e9;
    for (const [kd, k, sd, f, sv] of tries) {
      const H = new Float32Array(N * 4), dy = dy0 * kd;
      let h = h0.slice(), v = [Fw[0] * f * k + Sw[0] * sv * k * sd, Fw[1] * f * k + Sw[1] * sv * k * sd], worst = 1e9;
      for (let i = 0; i < N; i++) {
        H[i * 4] = h[0]; H[i * 4 + 1] = h[1]; H[i * 4 + 2] = v[0]; H[i * 4 + 3] = v[1];
        if (i % 3 === 0 && i > 0) {
          const q = ballP(h), e = Math.exp(-4.5 * i * dt); q[1] += dy * e * Math.cos(8.5 * i * dt);
          const cc = i * dt < 0.12 ? 0 : SCN.clearCat;   // (au tout début, il quitte les pattes : il suffit qu'il ne touche rien)
          worst = Math.min(worst, treeClear(toL(q[0], q[1], q[2]), TOY.r) - SCN.clearTree);
          for (const [c, rb] of body) worst = Math.min(worst, Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]) - rb - TOY.r - cc);
          if (worst < 0 && best) break;
        }
        v[0] += (-w2 * h[0] - g2 * v[0]) * dt; v[1] += (-w2 * h[1] - g2 * v[1]) * dt; h[0] += v[0] * dt; h[1] += v[1] * dt;
      }
      const P = { H, n: N, hits: [], M: {}, dy, worst };
      if (worst >= 0) return P;
      if (worst > bestW) { bestW = worst; best = P; }
    }
    return best;
  }

  // où est le chat par rapport à l'arbre : au pied (grimper ou jouer), dans le panier (redescendre), ou ailleurs
  function near(kit) {
    const p = toL(kit.x, 0, kit.z), T = PERCHES[top];
    if (kit.ground && kit.y > T.h - 2 && Math.hypot(p[0] - T.at[0], p[2] - T.at[2]) < 14) return 'down';
    const a = W(TOY.anchor);
    if (kit.ground && kit.y < 3 && p[0] > 76 && p[2] > -66 && p[2] < 36 && !wallBetween(kit.x, kit.z, a[0], a[2])) return 'tree';
    return null;
  }
  function start(kind, A) {
    if (busy()) return false;
    st.kind = kind; st.step = 0; st.camFree = false; st.hits = 0;
    A.sitTarget = 0;
    go(kind === 'climb' ? 'toStart' : kind === 'down' ? 'face' : 'toSpot');
    if (kind === 'down') st.step = top;
    return true;
  }
  function walkTo(kit, x, z, speed) {
    const dx = x - kit.x, dz = z - kit.z, d = Math.hypot(dx, dz);
    if (d < 0.8) return null;
    return { dx: dx / d, dz: dz / d, speed: Math.min(speed, 6 + d * 2.2) };
  }
  function settle(kit, x, z, yaw, dt, rate = 4) {
    const k = 1 - Math.exp(-dt * rate);
    kit.x += (x - kit.x) * k; kit.z += (z - kit.z) * k;
    const dy = wrap(yaw - kit.yaw); kit.yaw += dy * k;
    return Math.abs(dy) < 0.05 && Math.hypot(x - kit.x, z - kit.z) < 0.4;
  }
  const hop = (A, to, up, extra) => hopTo(A, to, gravity, extra ?? (up ? 6.5 : 3.5));

  // à chaque image : ce que fait le chat. Renvoie la conduite (drive), l'accroupissement visé (crouch), et la posture.
  // quitter tout de suite (une touche de déplacement, F) : le chat s'arrête là où il est (au sol, sur une plateforme,
  // dans le panier : ce sont des sols) et l'on reprend la main ; en plein bond, dès qu'il se pose
  function abort(A) {
    if (!busy()) return false;
    if (A.hop) { st.quit = true; return true; }
    stop(A);
    return true;
  }
  function stop(A) { toy.held = null; A.sitTarget = 0; st.quit = false; st.phase = 'idle'; st.kind = null; st.t = 0; st.plan = st.plan2 = st.grab = st.bodies = st.M = null; toy.hitT = 0; }
  function update(dt, A) {
    const kit = A.kit, out = { drive: null, crouch: 0, lock: busy() };
    st.t += dt;
    if (st.plan && st.kind === 'play' && busy()) {
      // le pompon suit son scénario (ou les pattes du chat qui le tiennent) ; la physique ne le touche plus
      st.sc += dt;
      if (st.plan2) { st.sc2 += dt; sample(st.plan2, st.sc2, toy); }
      else if (!st.grab) sample(st.plan, st.sc, toy);
      toy.hitT = 1;
    } else toy.step(dt);
    if (st.quit && !A.hop && kit.ground) { stop(A); out.lock = false; return out; }
    const P = st.phase;
    if (st.kind === 'climb' || st.kind === 'down') {
      const dir = st.kind === 'climb' ? 1 : -1;
      const next = st.step + dir;
      switch (P) {
        case 'toStart': {
          const s = perchW(0);
          out.drive = walkTo(kit, s[0], s[2], 36);
          if (!out.drive && kit.speed < 6) go('face');
          break;
        }
        case 'face': {                                           // se tourner vers la prochaine place
          const here = st.step === 0 && dir > 0 ? perchW(0) : [kit.x, kit.y, kit.z], to = perchW(next);
          const yaw = Math.atan2(-(to[2] - kit.z), to[0] - kit.x);
          if (settle(kit, here[0], here[2], yaw, dt, 6) || st.t > 1.2) go('aim');
          break;
        }
        case 'aim': {                                            // il mesure son bond : ramassé, l'arrière-train remue
          const dur = st.step === (dir > 0 ? 0 : top) ? 0.95 : 0.55;
          out.crouch = smooth(st.t / 0.25) * 0.85;
          if (st.t > dur) { hop(A, perchW(next), dir > 0); go('hop'); }
          break;
        }
        case 'hop': {
          if (!A.hop && kit.ground) { st.step = next; go('land'); }
          break;
        }
        case 'land': {
          if (st.t > 0.28) {
            if (dir > 0 && st.step === top) go('turnTop');
            else if (dir < 0 && st.step === 0) go('done');
            else go('face');
          }
          break;
        }
        case 'turnTop': {                                        // dans le panier : face à la fenêtre, il s'assoit
          const s = perchW(top);
          if (settle(kit, s[0], s[2], faceYaw(PERCHES[top].face), dt, 4) || st.t > 1.6) { A.sitTarget = 1; go('sitTop'); }
          break;
        }
        case 'sitTop': { if (st.t > 1.6) go('done'); break; }
      }
    } else if (st.kind === 'play') {
      // distances au pompon (le long du regard) : guet, assis, dressé, élan du bond, réception
      const yaw = faceYaw(PLAY_AT.face), at = dist => spotAt(dist);
      const hold = (dist, rate = 4) => { const s = at(dist); settle(kit, s[0], s[2], yaw, dt, rate); };
      switch (P) {
        case 'toSpot': {
          const s = at(PS.stalk);
          out.drive = walkTo(kit, s[0], s[2], 30);
          if (!out.drive && kit.speed < 6) go('face');
          break;
        }
        case 'face': {
          const s = at(PS.stalk);
          if (settle(kit, s[0], s[2], yaw, dt, 5) || st.t > 1.5) { const R = planA(); st.plan = R.P; st.M = R.M; st.plan2 = null; st.sc = 0; st.grab = null; st.crabN = 0; go('stalk'); }
          break;
        }
        default: {
          // le scénario : le temps qui passe décide de tout (où est le chat, ce qu'il fait, où est le pompon)
          const M = st.M; if (!M || !st.plan) { go('done'); break; }
          const t = st.sc, enter = ph => { st.phase = ph; st.t = 0; };
          const place = (d, l) => { const w = wPos(d, l); kit.x = w[0]; kit.z = w[1]; kit.yaw = yaw; };
          const leapTo = (d, l, X) => { const w = wPos(d, l); hop(A, [w[0], kit.y, w[1]], true, X); if (A.hop) A.hop.yaw1 = yaw; };   // (il reste face au pompon)
          const landed = () => !A.hop && kit.ground && st.t > 0.05;
          switch (P) {
            case 'stalk': case 'wiggle': {
              const p = posAt(M, t); place(p.d, p.l);
              out.crouch = P === 'stalk' ? 0.8 : 0.95;
              if (P === 'stalk' && t >= M.wig) enter('wiggle');
              if (t >= M.pounce) { leapTo(PS.land, 0, TL.pounceX); enter('pounce'); }
              break;
            }
            case 'pounce': if (landed()) { M.rel = t + TL.pin; enter('pin'); } break;
            case 'pin': {
              out.crouch = 0.5;
              if (t >= M.rel) {
                const R = planB(toy.p, t, st.bodies);
                st.plan = R.P; Object.assign(M, { flurries: R.M.flurries, bat0: R.M.bat0, c1: R.M.c1, c2: R.M.c2, crouch: R.M.crouch, leap: R.M.leap, side: R.M.side, track: R.M.track });
                st.grab = null; toy.held = null;
                leapTo(PS.bat, 0, TL.startleX); enter('startle');
              }
              break;
            }
            case 'startle': if (landed()) enter('bat'); break;
            case 'bat': place(PS.bat, 0); if (t >= M.c1) { leapTo(PS.crab, M.side * TL.crabLat, TL.crabX); st.crabN = 0; enter('crab'); } break;
            case 'crab': {
              if (st.crabN === 0 && landed()) st.crabN = 1;
              if (st.crabN === 1) { place(PS.crab, M.side * TL.crabLat); if (t >= M.c2) { leapTo(PS.leap, 0, TL.crabX); st.crabN = 2; st.t = 0; } }
              else if (st.crabN === 2 && landed()) enter('crouch');
              break;
            }
            case 'crouch': {
              place(PS.leap, 0); out.crouch = smooth(st.t / 0.2) * 0.95;
              if (t >= M.leap) { leapTo(PS.land, 0, TL.leapX); enter('leap'); }
              break;
            }
            case 'leap': if (st.t > 0.1 && !A.hop && kit.ground) { kit.yaw = yaw; enter('proud'); } break;
            case 'proud': {
              hold(PS.land, 3);
              if (st.t > 0.35 && !A.sitTarget) A.sitTarget = 1;
              if (!st.plan2 && st.t > TL.proudHold) { st.plan2 = releasePlan(toy.p, st.bodies) || null; st.sc2 = 0; st.grab = null; toy.held = null; }
              if (st.t > TL.proud) go('done');
              break;
            }
            default: go('done');
          }
          break;
        }
      }
    }
    return out;
  }

  // Posture du jeu, ajoutée à l'allure : coups de patte, pattes levées, guet, bond. Modifie gait et renvoie les options
  // de l'animateur (wiggle, rear, lookAt). toyM : le pompon dans le repère du chat ; J : places de repos des pattes.
  // le jeu scénarisé : la posture du jeu, puis chaque coup de patte prévu, calé sur l'instant du contact : la patte se
  // lève et s'arme derrière le pompon (du côté d'où elle frappe), arrive au contact pile à l'instant du coup, accompagne
  // un peu (moins vite que le pompon qui part) et revient en place
  // la posture du jeu scénarisé : un chat vif. Ventre à terre à l'affût, la tête verrouillée sur le pompon, le bout de la
  // queue qui fouette ; l'arrière-train qui frétille, les pattes arrière qui piétinent ; le bond, pattes tendues ; il
  // pétrit le pompon entre ses pattes avant (sans le mordiller) ; le sursaut, dos rond et queue dressée ; les rafales de coups de
  // patte, dressé à moitié (chaque patte part à temps pour toucher le pompon pile à l'instant du coup, du bon côté) ;
  // des pauses vives, la tête qui penche ; le bond de côté, le dos en arc et la queue gonflée ; puis le grand bond.
  function scriptPose(gait, A, toyM, J, toyW, o) {
    st.scripted = true;
    const M = st.M; if (!M) return o;
    const t = st.sc, P = st.phase, u = st.t, g = gait, b = g.body, tail = g.tail;
    if (toyM) { o.lookAt = toyM; o.lookW = 1; }
    o.alert = 1;
    const lift = (i, tg, curl) => { const f = g.feet[i], r = J[i][3]; f.dx = tg[0] - r[0]; f.dy = tg[1] - r[1]; f.dz = tg[2] - r[2]; f.planted = 0; f.free = true; f.curl = curl; f.wrist = -0.5; };
    // les pattes arrière piétinent (frétillement, morsure) : l'une puis l'autre se lève un peu
    const tread = (amp, w, kx = 0.3) => { for (const i of [2, 3]) { const f = g.feet[i], s = Math.sin(t * w + (i - 2) * Math.PI); f.dy += Math.max(0, s) * amp; f.dx += kx * amp * Math.cos(t * w + (i - 2) * Math.PI); f.planted = 0; } };
    if (P === 'stalk') {
      b.y -= 2.0; b.pitch -= 0.05; b.flex -= 0.4;
      tail.lift = 0.12; tail.flick = 0.55 * Math.sin(t * 13);
      o.ears = { turn: 0.1 * Math.sin(t * 5) };
    }
    if (P === 'wiggle' || P === 'crouch') {
      const e = smooth(u / 0.25);
      b.y -= 2.3; b.pitch -= 0.04; b.flex -= 0.5;
      o.wiggle = 0.15 * Math.sin(t * 21) * e;
      tread(1.1 * e, 21);
      tail.lift = 0.18; tail.flick = 0.8 * Math.sin(t * 17);
    }
    if ((P === 'pounce' || P === 'leap') && A.hop) {                  // en l'air : les deux pattes tendues vers le pompon, le corps allongé
      for (const i of [0, 1]) { const a = g.air[i]; a.dx = 5.5; a.dy = P === 'leap' ? 7 : 4.5; a.curl = 0.9; a.wrist = -0.3; }
      b.flex -= 0.6; tail.lift = 0.6;
    }
    if (P === 'pin') {                                                   // il le tient entre ses pattes avant et le pétrit (jamais de mordillement) ;
      const e = smooth(u / 0.15);                                        // la tête reste au-dessus, les yeux grands ouverts, la gueule fermée
      b.y -= 1.3 * e; b.roll += 0.05 * Math.sin(t * 6) * e;
      o.neckAdd = (-0.24 - 0.04 * Math.sin(t * 5)) * e;
      o.jaw = 0;
      o.ears = { back: 0.1 * e }; o.alert = 0.6 * e;
      tread(1.2 * e, 11, 0.6);
      for (const i of [0, 1]) { const f = g.feet[i]; f.dx += 0.45 * Math.sin(t * 7 + i * Math.PI) * e; f.curl = 0.8; }
      tail.lift = 0.3; tail.flick = 0.7 * Math.sin(t * 7);
    }
    if (P === 'startle' || P === 'crab') {                               // le sursaut, le bond de côté : le dos rond, la queue dressée
      const e = P === 'crab' && st.crabN === 2 ? 1 - smooth(u / 0.25) : smooth(u / 0.08);
      b.flex += 2.2 * e; b.y += 0.6 * e;
      tail.lift = lerp(tail.lift, 1.5, e); tail.flick = 0;
      if (P === 'crab') b.roll += -M.side * 0.12 * e;
      o.ears = { back: 0.2 * e, out: 0.15 * e };
    }
    let rear = 0;
    if (P === 'bat') {
      rear = rearAt(M, t);
      o.rear = rear;
      const k = rear / TL.rear;
      for (const i of [0, 1]) {                                          // dressé : la garde, pattes à demi levées
        const side = i === 0 ? 1 : -1, r = J[i][3];
        if (k > 0.02) lift(i, [lerp(r[0], 6.0, k), lerp(r[1], 11.5, k), lerp(r[2], side * 2.6, k)], 0.7);
      }
      // les pauses vives : il penche la tête, la queue fouette
      const calm = 1 - k;
      o.headAdd = [0, 0.22 * Math.sin(t * 2.6) * calm, 0];
      b.y -= 0.8 * calm; tail.flick = 0.7 * Math.sin(t * 10) * calm; tail.lift = lerp(tail.lift, 0.5, calm);
    }
    if (!toyW || !st.plan) return o;
    // les coups de patte prévus : armer (0,16 s avant), frapper, accompagner un peu, revenir en garde
    for (const H of st.plan.hits) {
      const v = t - H.t; if (v < -0.16 || v > 0.2) continue;
      const i = H.paw, rr = TOY.r + SCN.pawR, n = H.n, side = i === 0 ? 1 : -1, r = J[i][3], k = rear / TL.rear;
      const C = [H.p[0] - n[0] * rr, H.p[1], H.p[2] - n[2] * rr];
      const cock = [C[0] - n[0] * 2.2, C[1] + 1.2, C[2] - n[2] * 2.2], ft = [C[0] + n[0] * 0.5, C[1] - 0.2, C[2] + n[2] * 0.5];
      const rest = [lerp(r[0], 6.0, k), lerp(r[1], 11.5, k), lerp(r[2], side * 2.6, k)];
      const Cm = toyW(C), Km = toyW(cock), Fm = toyW(ft);
      let tg, curl;
      if (v < -0.07) { const q = smooth((v + 0.16) / 0.09); tg = rest.map((x, j) => lerp(x, Km[j], q)); curl = 0.6; }
      else if (v < 0) { const q = (v + 0.07) / 0.07; tg = Km.map((x, j) => lerp(x, Cm[j], q * q)); curl = lerp(0.6, 0.15, q); }
      else if (v < 0.05) { const q = smooth(v / 0.05); tg = Cm.map((x, j) => lerp(x, Fm[j], q)); curl = 0.15; }
      else { const q = smooth((v - 0.05) / 0.15); tg = Fm.map((x, j) => lerp(x, rest[j], q)); curl = lerp(0.3, 0.7, q); }
      lift(i, tg, curl);
      b.roll += -side * 0.06 * Math.sin(Math.PI * clamp((v + 0.16) / 0.36, 0, 1));
    }
    if (P === 'proud') { o.jaw = st.plan2 ? 0 : 0.25; tail.flick = 0.4 * Math.sin(t * 4); }
    return o;
  }
  function pose(gait, A, toyM, J, toyW) {
    const o = { wiggle: 0, rear: 0, lookAt: null, lookW: 0 };
    if (!busy() && st.phase !== 'done') return o;
    if (st.kind === 'play' && st.plan) return scriptPose(gait, A, toyM, J, toyW, o);
    const P = st.phase, t = st.t;
    const wig = (a, f) => a * Math.sin(t * f);
    if (st.kind === 'climb' || st.kind === 'down') {
      if (P === 'aim') { o.wiggle = wig(0.11, 15) * smooth(t / 0.3); }
      if (P === 'aim' || P === 'face') {                         // il regarde où il va se poser
        const to = perchW(st.step + (st.kind === 'climb' ? 1 : -1)), k = A.kit, cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
        const dx = to[0] - k.x, dz = to[2] - k.z;
        const is = 1 / (A.sp.size || 1);
        o.lookAt = [(cy * dx - sy * dz) * is, (to[1] - k.y + 8) * is, (sy * dx + cy * dz) * is]; o.lookW = 0.9;
      }
      return o;
    }
    return playPose(st, gait, A, toyM, J, o);
  }

  // pendant le bond pour l'attraper, le pompon reste entre les pattes ; ensuite il est relâché et repart
  function holdToy(pawsW, bodies) {
    if (st.plan && st.kind === 'play') {
      if (bodies) st.bodies = bodies.slice(0, 4);
      // le bond : quand les deux pattes arrivent sur le pompon, elles le saisissent (il glisse en un dixième de seconde
      // entre elles, un peu devant, jamais dans la tête) et le gardent jusqu'à la réception ; puis il est relâché (update)
      // relâché : la trajectoire prévue ; si le chat bouge encore un peu (il s'assoit, tourne la tête), le pompon glisse
      // contre lui au lieu d'y entrer
      if (!st.grab && st.bodies) for (const b of st.bodies) {
        const d = [toy.p[0] - b.c[0], toy.p[1] - b.c[1], toy.p[2] - b.c[2]], L = Math.hypot(d[0], d[1], d[2]) || 1, need = b.r + TOY.r + 0.1;
        if (L < need) for (let i = 0; i < 3; i++) toy.p[i] = b.c[i] + d[i] / L * need;
      }
      if (['pounce', 'pin', 'leap', 'proud'].includes(st.phase) && pawsW && !st.plan2) {
        const m = [(pawsW[0][0] + pawsW[1][0]) / 2 + Fw[0] * 2.0, (pawsW[0][1] + pawsW[1][1]) / 2, (pawsW[0][2] + pawsW[1][2]) / 2 + Fw[1] * 2.0];
        m[1] = Math.max(m[1], TOY.r + 0.05);
        // (posé, s'il l'a manqué de peu, il le ramène sous ses pattes)
        if (!st.grab && (Math.hypot(m[0] - toy.p[0], m[1] - toy.p[1], m[2] - toy.p[2]) < TOY.r + SCN.pawR + 1.6 || st.phase === 'pin' || st.phase === 'proud')) st.grab = { from: toy.p.slice(), t: 0 };
        if (st.grab) {
          const g = st.grab, k = smooth(g.t / 0.1); g.t += 1 / 60;
          for (let i = 0; i < 3; i++) { toy.p[i] = lerp(g.from[i], m[i], k); toy.v[i] = 0; }
          // tenu entre les pattes, il reste devant la tête et le poitrail, jamais dedans
          if (st.bodies) for (let n = 0; n < 2; n++) for (const b of st.bodies) {
            const d = [toy.p[0] - b.c[0], toy.p[1] - b.c[1], toy.p[2] - b.c[2]], L = Math.hypot(d[0], d[1], d[2]) || 1, need = b.r + TOY.r + 0.15;
            if (L < need) for (let i = 0; i < 3; i++) toy.p[i] = b.c[i] + d[i] / L * need;
          }
          toy.held = toy.p.slice();
        }
      }
      return;
    }
    if (st.phase === 'leap' && pawsW) {
      const m = [(pawsW[0][0] + pawsW[1][0]) / 2, (pawsW[0][1] + pawsW[1][1]) / 2 + 1.2, (pawsW[0][2] + pawsW[1][2]) / 2];
      const d = Math.hypot(m[0] - toy.p[0], m[1] - toy.p[1], m[2] - toy.p[2]);
      if (toy.held || d < toy.r + 3.2) toy.held = m;
    } else if (toy.held) { toy.held = null; toy.v[1] += 10; }
  }

  // cadrages de la caméra : l'arbre entier pour l'escalade, de près et de côté pour le jeu
  const camOf = (tl, dl, el, dist) => { const d = dirW(dl[0], 0, dl[1]); return { tgt: W(tl), az: Math.atan2(d[0], d[2]), el, dist }; };
  // le jeu scénarisé : de profil, du côté opposé aux poteaux, cadré entre le chat et le pompon (on voit la balle, les pattes
  // et la tête du chat, rien devant)
  const PLAY_CAM = (() => {
    const mid = [AW[0] - Fw[0] * 6, 10, AW[2] - Fw[1] * 6], Tc = W([108, 0, 4]);
    let dx = mid[0] - Tc[0], dz = mid[2] - Tc[2]; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    let sx = Sw[0], sz = Sw[1]; if (sx * dx + sz * dz < 0) { sx = -sx; sz = -sz; }
    return { tgt: mid, az: Math.atan2(sx * 0.7 + dx * 0.5, sz * 0.7 + dz * 0.5), el: 0.14, dist: 54 };
  })();
  const CAMS = {
    climb: camOf([108, 56, 4], [-0.62, -0.78], 0.12, 185),
    down: camOf([108, 56, 4], [-0.62, -0.78], 0.12, 185),
    play: camOf([96, 12, -16], [-0.95, -0.30], 0.12, 72),
  };

  return {
    st, toy, near, start, abort, update, pose, holdToy, busy,
    leave: () => { if (st.phase === 'done') { st.phase = 'idle'; st.kind = null; } },
    get cinematic() { return st.phase !== 'idle'; },
    get CAM() { return st.kind === 'play' ? PLAY_CAM : CAMS[st.kind] || CAMS.climb; },
  };
}

export { createJeux, createToy, playPose, swatGate, hopTo };
