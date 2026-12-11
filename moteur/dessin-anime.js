// Style « film d'animation » (à la Pixar) : une couche posée sur toutes les animations, après les scènes et avant le squelette.
// Elle applique les grands principes du dessin animé à partir du seul mouvement du personnage dans le monde :
//  - étirement et écrasement (volume conservé) : écrasé quand il se ramasse et à la réception, étiré dans le sens
//    du mouvement en l'air ; la forme est un ressort peu amorti, elle dépasse un peu puis revient (rebond) ;
//  - inertie : le corps prend du retard quand il démarre, plonge vers l'avant quand il freine, puis revient en oscillant ;
//  - la tête mène les virages (le regard, puis la tête, puis le corps) et encaisse les réceptions avec un temps de retard ;
//  - la queue traîne derrière les mouvements (suivi) et flotte vers le haut quand il retombe.
// L'écrasement passe par la matrice du personnage : fourrure, yeux, moustaches, ombres et contacts restent d'accord.
import { clamp } from './maths.js?v=3a843b11ee';

// réglages par personnage : sq (écrasement maximal), st (étirement maximal), inertie, tête, queue
const TOON = {
  cat: { sq: 0.17, st: 0.13, crouch: 0.16, land: 7.5, pivot: [0.5, 0, 0], lean: 1, head: 1, lead: 0.11, tail: 0.5 },
  dog: { sq: 0.14, st: 0.11, crouch: 0.13, land: 6.5, pivot: [0, 0, 0], lean: 0.8, head: 0.9, lead: 0.10, tail: 0.45 },
  human: { sq: 0.09, st: 0.07, crouch: 0.08, land: 4, pivot: [0, 0, 0], lean: 0, head: 0, lead: 0, tail: 0 },
};

// un ressort amorti, intégré par petits pas (stable même si l'image est saccadée)
function spring(s, target, dt, w, zeta, force = 0) {
  const n = dt > 1 / 120 ? Math.ceil(dt * 120) : 1, h = dt / n;
  for (let i = 0; i < n; i++) { s.v += h * (w * w * (target - s.x) - 2 * zeta * w * s.v + force); s.x += h * s.v; }
}

function createToon(kind) {
  const P = TOON[kind] || TOON.cat;
  const st = {
    sq: { x: 0, v: 0 }, lean: { x: 0, v: 0 }, hp: { x: 0, v: 0 }, tail: { x: 0, v: 0 }, tlift: { x: 0, v: 0 },
    prev: null, vel: [0, 0, 0], yawRate: 0, yaw: null, speed: 0, ax: [0, 1], w: 1, wasAir: false,
  };
  // une image : lit le mouvement du personnage (kit), fait avancer les ressorts.
  // ov : { air, crouch } quand une scène porte elle-même l'élan et la réception (le chat sur la planche)
  function step(kit, dt, sp, g, ov = null) {
    if (dt <= 0) return;
    const p = [kit.x, kit.y, kit.z];
    let v = st.vel;
    if (st.prev) {
      const d = [p[0] - st.prev[0], p[1] - st.prev[1], p[2] - st.prev[2]];
      // un saut de position (le personnage est replacé par une scène) n'est pas un mouvement
      v = Math.hypot(d[0], d[1], d[2]) / dt > 900 ? [0, 0, 0] : d.map(x => x / dt);
    }
    const ay = (v[1] - st.vel[1]) / dt + ((ov ? ov.air > 0.5 : !kit.ground) ? g : 0);     // accélération verticale, sans la pesanteur en vol libre
    st.prev = p; st.vel = v;
    // vitesse dans le repère du personnage : avant (x) et haut (y)
    const c = Math.cos(kit.yaw), s = Math.sin(kit.yaw), fwd = v[0] * c - v[2] * s;
    let dy = 0;
    if (st.yaw !== null) { dy = kit.yaw - st.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); }
    st.yaw = kit.yaw;
    st.yawRate += (clamp(dy / dt, -9, 9) - st.yawRate) * (1 - Math.exp(-dt * 12));
    const acc = (kit.speed - st.speed) / dt; st.speed = kit.speed;

    /* ---- étirement / écrasement ---- */
    const air = clamp(ov ? ov.air : kit.air, 0, 1), jump = sp.jump || 80, crouch = ov ? ov.crouch : kit.crouch;
    const spd = Math.hypot(fwd * 0.55, v[1]) / jump;                // étiré selon la vitesse, surtout verticale
    const target = air * P.st * clamp(spd, 0, 1.25) - (1 - air) * P.crouch * clamp(crouch, -0.25, 1.25);
    // la réception : un coup sec, proportionnel à la vitesse de chute (le corps s'écrase, puis rebondit un peu en s'étirant)
    const inAir = ov ? ov.air > 0.5 : !kit.ground;
    if (st.wasAir && !inAir) st.sq.v -= P.land * clamp(-st.vy0 / jump, 0, 1.5);
    st.wasAir = inAir; st.vy0 = v[1];
    spring(st.sq, target, dt, 26, 0.33);
    st.sq.x = clamp(st.sq.x, -P.sq, P.st * 1.25);
    // axe : vertical au sol ; en l'air, dans le sens du mouvement (avant et haut)
    let ax = [0, 1];
    if (air > 0.05) { const l = Math.hypot(fwd * 0.55, v[1]); if (l > 1) { const a = [fwd * 0.55 / l, v[1] / l]; ax = a[1] < 0 ? [-a[0], -a[1]] : a; } }
    const k = 1 - Math.exp(-dt * 14);
    st.ax = [st.ax[0] + (ax[0] * air - st.ax[0]) * k, st.ax[1] + (lerp1(1, ax[1], air) - st.ax[1]) * k];

    /* ---- inertie du corps (tangage), tête et queue ---- */
    const run = sp.run || 120;
    spring(st.lean, 0, dt, 11, 0.32, clamp(acc / run, -25, 25) * 3.0);
    st.lean.x = clamp(st.lean.x, -0.2, 0.2);
    spring(st.hp, 0, dt, 14, 0.34, -clamp(ay / jump, -40, 40) * 3.2);
    st.hp.x = clamp(st.hp.x, -0.22, 0.22);
    spring(st.tail, -st.yawRate * 0.08, dt, 9, 0.38);
    spring(st.tlift, air * clamp(-v[1] / jump, -1, 1.2) * 0.5, dt, 10, 0.4);
  }
  // la matrice du personnage (colonnes) : cap, position, taille s, puis l'écrasement autour de ses pieds.
  // kit.sq garde l'écrasement (repère du modèle) : animator.js et les scènes s'en servent pour que les pattes
  // posées (au sol, sur la planche, sur la balle) restent exactement à leur place pendant que le corps s'écrase.
  function matrix(out, kit, s, w = 1) {
    const e = st.sq.x * w, f = 1 + e, gg = 1 / Math.sqrt(f), a = norm2(st.ax), q = f - gg;
    // S = g I + (f - g) a aᵀ (dans le plan avant-haut), autour du pivot P.pivot
    const S = [gg + q * a[0] * a[0], q * a[0] * a[1], 0, q * a[1] * a[0], gg + q * a[1] * a[1], 0, 0, 0, gg];   // lignes
    const det = S[0] * S[4] - S[1] * S[3];
    const Si = [S[4] / det, -S[1] / det, 0, -S[3] / det, S[0] / det, 0, 0, 0, 1 / gg];
    const pv = P.pivot;
    kit.sq = Math.abs(e) > 1e-4 ? { S, Si, pv } : null;
    const t = [pv[0] - (S[0] * pv[0] + S[1] * pv[1]), pv[1] - (S[3] * pv[0] + S[4] * pv[1]), 0];
    const c = Math.cos(kit.yaw), sn = Math.sin(kit.yaw);
    const R = [c, 0, sn, 0, 1, 0, -sn, 0, c];                     // rotY, par lignes
    // M = T · R · s · (S, t)
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) out[j * 4 + i] = s * (R[i * 3] * S[j] + R[i * 3 + 1] * S[3 + j] + R[i * 3 + 2] * S[6 + j]);
    out[3] = out[7] = out[11] = 0;
    for (let i = 0; i < 3; i++) out[12 + i] = s * (R[i * 3] * t[0] + R[i * 3 + 1] * t[1] + R[i * 3 + 2] * t[2]);
    out[12] += kit.x; out[13] += kit.y; out[14] += kit.z; out[15] = 1;
    return out;
  }
  // ajouts à l'allure (gait.js), pondérés par w (0 pendant les scènes scénarisées, 1 en liberté)
  function shape(gait, w) {
    if (w <= 0.001) return;
    const m = gait.moving;
    gait.body.pitch += P.lean * st.lean.x * w;
    gait.head.pitch += P.head * st.hp.x * w;
    gait.head.yaw += clamp(st.yawRate * P.lead, -0.4, 0.4) * w * (0.4 + 0.6 * m);
    if (gait.tail) {
      gait.tail.flick += P.tail * st.tail.x * w;
      gait.tail.lift += P.tail * st.tlift.x * w * 1.4;
    }
  }
  return { step, matrix, shape, st, P };
}
const lerp1 = (a, b, t) => a + (b - a) * t;
// repère du modèle : point « au repos » → point écrasé (sq), et l'inverse (unsq) ; sans écrasement, rien ne change
const sqM = (q, p) => { if (!q) return p; const S = q.S, v = q.pv, x = p[0] - v[0], y = p[1] - v[1]; return [v[0] + S[0] * x + S[1] * y, v[1] + S[3] * x + S[4] * y, v[2] + S[8] * (p[2] - v[2])]; };
const unsqM = (q, p) => { if (!q) return p; const S = q.Si, v = q.pv, x = p[0] - v[0], y = p[1] - v[1]; return [v[0] + S[0] * x + S[1] * y, v[1] + S[3] * x + S[4] * y, v[2] + S[8] * (p[2] - v[2])]; };
const norm2 = a => { const l = Math.hypot(a[0], a[1]); return l > 1e-6 ? [a[0] / l, a[1] / l] : [0, 1]; };

export { createToon, TOON, sqM, unsqM };
