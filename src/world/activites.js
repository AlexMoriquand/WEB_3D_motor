// Les activités ajoutées autour des trois personnages, toutes lancées par la touche F (la bulle le dit) :
// - les jouets par terre : une souris en feutre pour le chat (guet, bond, coups de patte, il la poursuit),
//   une corde à nœuds pour le berger (il l'attrape, la secoue de toutes ses forces, la lance et lui court après) ;
// - les câlins : l'humain prend le chat dans ses bras et le berce, ou s'accroupit et serre le berger contre lui ;
// - la promenade : l'humain décroche la laisse près de l'ouverture du salon, appelle le berger, l'attache,
//   puis on se promène où l'on veut, le berger trottine à côté ; F de nouveau pour le détacher ;
// - le punching-ball, caché dans une clairière au fond des bois : le chat ou le berger se dresse sur ses pattes arrière
//   et le boxe (jeu de jambes sautillant, directs, crochets, uppercuts) ; le sac part et revient en pendule.
// Ce module conduit les personnages, dit comment les poser et tient l'état des objets (jouets, sac, laisse) ;
// main.js les dessine avec les maillages de buildActivityProps().
import { clamp, lerp } from '../utils/math.js?v=bcd1dee125';
import { toW, toL, dirW, yawOf, rbox, cylY, capsule, smin, placed, wallBetween } from './formes.js?v=bcd1dee125';
import { PALM, trunkAt, BASKET } from './meubles.js?v=bcd1dee125';
import { meshSDF } from './sdfmesh.js?v=bcd1dee125';
import { BOIS, TREES } from './jardin.js?v=bcd1dee125';
import { CAT_SIZE as K } from '../kitten/rig.js?v=bcd1dee125';
import { playPose, hopTo } from './jeux.js?v=bcd1dee125';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

/* ---------- Où sont les choses (repère monde) ---------- */
// le crochet de la laisse : mur de droite (x = -220), près de l'ouverture et du coin des gamelles, sous le tableau du berger
const HOOK_WALL = -220, HOOK_L = [-218.6, 38, -248];                 // repère du salon ; le crochet sort du mur vers +x
const HOOK = toW(...HOOK_L);
const ROOM_MID = toW(-40, 0, -125);                                 // le milieu du salon
const HOOK_STAND = (() => { const p = toW(-203, 0, -248); return { x: p[0], z: p[2], yaw: yawOf(-1, 0) }; })();
const TOY_START = { mouse: toW(10, 0, -160), rope: toW(-35, 0, -150) };      // (la corde : loin du panier du berger)
// le punching-ball : un sac de cuir rouge pendu par une chaîne à une potence de bois, dans la clairière (jardin.js)
const BAG = { x: BOIS.bag.x, z: BOIS.bag.z, pivot: 64, top: 50, bot: 8, r: 6.2, postDx: 28 };     // postDx : la potence, d'un seul côté (-x)
const BAG_PIVOT = [BAG.x, BAG.pivot, BAG.z];
const BAG_L = BAG.pivot - (BAG.top + BAG.bot) / 2;                   // longueur du pendule : du crochet au milieu du sac
// le poteau de la potence : on bute contre
const BAG_SOLIDS = [{ x: BAG.x - BAG.postDx, z: BAG.z, w: 2.0, d: 2.0, h: 400 }];

// réglages par espèce : distance au sac quand il boxe, hauteur où il frappe, force des coups, garde (repère du modèle)
const BOX = {
  cat: { dist: BAG.r + 7.8 * K, far: 4.5, yHit: 12.5, push: 6, guard: [5.0, 13.6, 2.0] },
  dog: { dist: BAG.r + 13.0, far: 9, yHit: 30, push: 12, guard: [8.0, 25.0, 3.0] },
};
const LEASH_LEN = 54;
// Les agrès, dans la clairière à côté du punching-ball (repère monde) :
// - la barre de traction : trois poteaux, une barre basse pour le chat et une haute pour le berger (le long de z) ;
//   l'animal arrive par -x, saute, s'y suspend par les pattes avant et fait ses tractions, le menton au-dessus de la barre ;
// - les barres parallèles : deux paires (basse et étroite pour le chat, haute et large pour le berger, le long de x) ;
//   il passe dessous, entre les deux barres, saute en appui sur les pattes avant, bras tendus, et fait ses dips.
const PULL = { x: BAG.x + 92, z: BAG.z + 78, half: 20, r: 0.7, y: { cat: 28, dog: 60 } };
PULL.zc = { cat: PULL.z - PULL.half, dog: PULL.z + PULL.half };
const DIP = { x: BAG.x + 96, z: BAG.z - 74, len: { cat: 13, dog: 20 }, y: { cat: 20, dog: 40 }, gap: { cat: 3.4, dog: 6.6 }, r: 0.6 };
DIP.zc = { cat: DIP.z + 16, dog: DIP.z - 18 };
const AGRES = [
  { kind: 'traction', txt: 'Faire des tractions à la barre', at: [PULL.x - 8, 0, PULL.z], near: 62 },
  { kind: 'dips', txt: 'Faire des dips aux barres parallèles', at: [DIP.x, 0, DIP.z], near: 62 },
];
// on bute contre les poteaux ; les barres basses arrêtent ceux qui sont trop grands pour passer dessous
const AGRES_SOLIDS = [
  ...[-2, 0, 2].map(i => ({ x: PULL.x, z: PULL.z + i * PULL.half, w: 1.3, d: 1.3, h: 400 })),
  { x: PULL.x, z: PULL.zc.cat, w: PULL.r, d: PULL.half, y0: PULL.y.cat - PULL.r, h: PULL.y.cat + PULL.r },
  { x: PULL.x, z: PULL.zc.dog, w: PULL.r, d: PULL.half, y0: PULL.y.dog - PULL.r, h: PULL.y.dog + PULL.r },
  ...['cat', 'dog'].flatMap(w => [-1, 1].flatMap(sd => [
    ...[-1, 1].map(e => ({ x: DIP.x + e * (DIP.len[w] - 1.5), z: DIP.zc[w] + sd * (DIP.gap[w] + 3), w: 1.2, d: 1.2, h: DIP.y[w] * 0.5 })),   // les pieds, écartés vers l'extérieur
    { x: DIP.x, z: DIP.zc[w] + sd * DIP.gap[w], w: DIP.len[w], d: DIP.r, y0: DIP.y[w] - DIP.r, h: DIP.y[w] + DIP.r },
  ])),
];
// le griffoir palmier (repère monde) : le tronc à une hauteur donnée ; distance du chat au tronc, rayon du tronc, hauteurs
// où ses pattes griffent (monde), durée d'un coup de griffes
const trunkW = y => toW(...trunkAt(y));
const CLAW = { dist: 12.6, near: 12.0, r: 4.8, yLo: 9.6, yHi: 15.4, stroke: 0.46 };
// le panier du berger : son centre, l'entrée (côté pièce), la place où il se couche et son cap (la tête vers le canard)
const BASKET_W = toW(BASKET.x, 0, BASKET.z);
const BED = (() => { const p = toW(BASKET.x - 1.5, 0, BASKET.z + 2.5), e = toW(BASKET.x, 0, BASKET.z + BASKET.rz + 16); return { x: p[0], z: p[2], yaw: yawOf(1, 0), ex: e[0], ez: e[2] }; })();

function createActivites(GRAVITY, solids) {
  const st = { kind: null, who: null, phase: 'idle', t: 0, camFree: false, n: 0, combo: null, ci: 0 };
  const toys = {
    mouse: { kind: 'mouse', p: TOY_START.mouse.slice(), v: [0, 0, 0], yaw: 0.6, spin: 0, r: 1.6, held: false, wob: 0 },
    rope: { kind: 'rope', p: TOY_START.rope.slice(), v: [0, 0, 0], yaw: 2.2, spin: 0, r: 3.0, held: false, wob: 0 },
  };
  const bag = { q: [0, 0], v: [0, 0], hit: 0, twist: 0, tv: 0, sqA: 0, sqT: 0, sqDir: [1, 0], boss: false, bossT: 9, bossK: 0, face: 0, ko: false };    // q : déplacement du milieu du sac (x, z), v : sa vitesse ; sq : il s'écrase une fois sous le coup
  // l'impact d'un coup : un très court arrêt sur image (stop, en secondes) et la poussière qui jaillit du cuir
  const fx = { stop: 0, dust: [] };
  const leash = { on: false, inHand: false, hand: null, collar: null };   // la laisse : au crochet, dans la main, attachée au collier
  const hearts = [];                                                  // petits cœurs qui montent pendant un câlin
  const events = [];                                                  // petits textes à afficher (main.js les montre et vide la liste)
  const busy = () => st.kind !== null && st.phase !== 'done';
  const go = ph => { st.phase = ph; st.t = 0; };
  // le panier : une scène à part (le berger peut y dormir longtemps pendant que les autres jouent)
  const pn = { on: false, A: null, phase: 'idle', t: 0, time: 0, camFree: false, th: 0 };
  const pgo = ph => { pn.phase = ph; pn.t = 0; };
  let A = null, H = null, B = null;                                   // l'animal de la scène, l'humain ; B : le berger quand le chat et lui jouent ensemble

  /* ---------- petits outils de conduite ---------- */
  function walkTo(k, x, z, speed, tol = 1.0) {
    const dx = x - k.x, dz = z - k.z, d = Math.hypot(dx, dz);
    if (d < tol) return null;
    return { dx: dx / d, dz: dz / d, speed: Math.min(speed, 6 + d * 2.4) };
  }
  function settle(k, x, z, yaw, dt, rate = 4) {
    const f = 1 - Math.exp(-dt * rate);
    if (x !== null) { k.x += (x - k.x) * f; k.z += (z - k.z) * f; }
    k.yaw += wrap(yaw - k.yaw) * f;
    return Math.abs(wrap(yaw - k.yaw)) < 0.05;
  }
  const yawTo = (k, x, z) => Math.atan2(-(z - k.z), x - k.x);
  const fwd = yaw => [Math.cos(yaw), -Math.sin(yaw)];
  const right = yaw => [Math.sin(yaw), Math.cos(yaw)];
  // point du monde -> repère d'un personnage (devant x, haut y, droite z), divisé par sa taille ; et l'inverse
  const toM = (k, p, s = 1) => { const c = Math.cos(k.yaw), sn = Math.sin(k.yaw), dx = p[0] - k.x, dz = p[2] - k.z; return [(c * dx - sn * dz) / s, (p[1] - k.y) / s, (sn * dx + c * dz) / s]; };
  const fromM = (k, q, s = 1) => { const c = Math.cos(k.yaw), sn = Math.sin(k.yaw); return [k.x + s * (c * q[0] + sn * q[2]), k.y + s * q[1], k.z + s * (-sn * q[0] + c * q[2])]; };

  /* ---------- les jouets : ils glissent, rebondissent, se cognent au décor ---------- */
  function toyStep(T, dt) {
    if (T.held) return;
    T.v[1] -= GRAVITY * 0.9 * dt;
    for (let i = 0; i < 3; i++) T.p[i] += T.v[i] * dt;
    if (T.p[1] <= 0) {
      T.p[1] = 0;
      if (T.v[1] < -25) { T.v[1] = -T.v[1] * 0.3; T.spin *= 0.7; } else T.v[1] = 0;
    }
    if (T.p[1] < 0.5) { const f = Math.exp(-dt * (T.kind === 'mouse' ? 2.6 : 4.0)); T.v[0] *= f; T.v[2] *= f; T.spin *= Math.exp(-dt * 3); }
    T.yaw += T.spin * dt;
    T.wob = Math.hypot(T.v[0], T.v[2]);
    for (const S of solids) {                                         // le décor : on rebondit sur les murs, les meubles, les troncs
      if (S.h < T.p[1] + 0.5 || S.y0 || S.step) continue;
      const nx = clamp(T.p[0], S.x - S.w, S.x + S.w), nz = clamp(T.p[2], S.z - S.d, S.z + S.d), ex = T.p[0] - nx, ez = T.p[2] - nz, d = Math.hypot(ex, ez);
      if (d < T.r) {
        const ux = d > 1e-4 ? ex / d : 1, uz = d > 1e-4 ? ez / d : 0;
        T.p[0] = nx + ux * T.r; T.p[2] = nz + uz * T.r;
        const vn = T.v[0] * ux + T.v[2] * uz;
        if (vn < 0) { T.v[0] -= 1.6 * vn * ux; T.v[2] -= 1.6 * vn * uz; T.spin = -T.spin * 0.6 + vn * 0.05; }
      }
    }
  }
  const kick = (T, dir, speed, up = 0, spin = 0) => { T.v = [dir[0] * speed, up, dir[1] * speed]; T.spin = spin; };

  /* ---------- le sac : un pendule amorti (il tourne aussi un peu sur sa chaîne) ---------- */
  function bagStep(dt) {
    const w2 = GRAVITY / BAG_L, c = 0.9;             // un sac lourd : il bouge peu et s'arrête vite
    for (let i = 0; i < 2; i++) { bag.v[i] += (-w2 * bag.q[i] - c * bag.v[i]) * dt; bag.q[i] += bag.v[i] * dt; }
    const m = Math.hypot(bag.q[0], bag.q[1]), lim = BAG_L * 0.45;
    if (m > lim) bag.q = bag.q.map(v => v * lim / m);
    bag.tv += (-4 * bag.twist - 0.8 * bag.tv) * dt; bag.twist += bag.tv * dt;
    bag.hit = Math.max(0, bag.hit - dt * 3);
    bag.sqT += dt;
    // le boss souris : il grossit d'un coup en sortant de son nuage (avec un petit rebond), et regarde toujours le boxeur
    bag.bossT += dt;
    if (bag.boss) { const u = clamp(bag.bossT / 0.55, 0, 1), c1 = 2.2; bag.bossK = 1 + (c1 + 1) * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
    else bag.bossK = Math.max(0, bag.bossK - dt / 0.3);
    if (A && st.kind === 'boxe' && !bag.ko) {
      const want = Math.atan2(A.kit.z - BAG.z, A.kit.x - BAG.x), d = Math.atan2(Math.sin(want - bag.face), Math.cos(want - bag.face));
      bag.face += d * (1 - Math.exp(-dt * 5));
    } else if (bag.ko) bag.face += dt * 9 * Math.max(0.15, 1 - bag.bossT / 4);   // K.O. : il tourne sur lui-même, sonné
    st.flinch = Math.max(0, (st.flinch || 0) - dt * 2.4);
    for (let i = fx.dust.length - 1; i >= 0; i--) {
      const d = fx.dust[i]; d.age += dt;
      if (d.age > d.life) { fx.dust.splice(i, 1); continue; }
      const dr = Math.exp(-dt * 3.5); d.v[0] *= dr; d.v[2] *= dr; d.v[1] = d.v[1] * dr - 18 * dt;
      for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt;
    }
  }
  // le boss : il apparaît (dans un nuage de poussière) ou disparaît ; ko : sonné, il tourne sur lui-même
  function setBoss(on) {
    if (bag.boss === on) return;
    bag.boss = on; bag.bossT = 0; bag.ko = false;
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU, y = BAG.bot + Math.random() * (BAG.top - BAG.bot + 10), v = 14 + 22 * Math.random();
      const c = bagAt(Math.min(y, BAG.top));
      fx.dust.push({ p: [c[0] + Math.cos(a) * BAG.r, y, c[2] + Math.sin(a) * BAG.r], v: [Math.cos(a) * v, 6 + 10 * Math.random(), Math.sin(a) * v], age: 0, life: 0.5 + 0.4 * Math.random(), r: 1.4 + Math.random() * 1.6 });
    }
  }
  function bossKO() { bag.ko = true; bag.bossT = 0; bag.tv += 9; const u = A ? [BAG.x - A.kit.x, BAG.z - A.kit.z] : [1, 0], l = Math.hypot(u[0], u[1]) || 1; bag.v[0] += u[0] / l * 60; bag.v[1] += u[1] / l * 60; }
  // la riposte du boss : il fonce sur le boxeur (le pendule part vers lui), « pouic ! » ; le boxeur a un mouvement de recul
  function riposte(power = 1) {
    if (st.kind !== 'boxe' || st.phase !== 'box' || !bag.boss || bag.ko || !A) return false;
    const S = BOX[st.who], c = bagAt(S.yHit), k = A.kit, d = Math.hypot(k.x - c[0], k.z - c[2]) || 1, ux = (k.x - c[0]) / d, uz = (k.z - c[2]) / d;
    bag.v[0] += ux * 46 * power; bag.v[1] += uz * 46 * power; bag.tv += (Math.random() - 0.5) * 2;
    bag.sqA = 0.14 * power; bag.sqT = 0; bag.sqDir = [-ux, -uz];
    st.flinch = 1; fx.shake = Math.max(fx.shake || 0, 0.22 * power);
    const top = bagAt(BAG.top + 4);
    events.push({ txt: 'Pouic !', who: st.who, at: [top[0] + ux * 9, top[1] + (st.who === 'cat' ? 6 : -6), top[2] + uz * 9], big: true });
    return true;
  }
  // où est l'axe du sac à la hauteur y (il penche autour du crochet)
  const bagAt = y => { const f = (BAG.pivot - y) / BAG_L; return [BAG.x + bag.q[0] * f, y, BAG.z + bag.q[1] * f]; };
  // un coup : le sac part loin (tout le poids du corps est dans le coup), le cuir s'enfonce ; poussière au point d'impact
  const punchBag = (dir, push, twist = 0, power = 1, at = null) => {
    bag.v[0] += dir[0] * push; bag.v[1] += dir[1] * push; bag.tv += twist; bag.hit = 1;
    bag.sqA = 0.2 * power; bag.sqT = 0; bag.sqDir = dir.slice();
    fx.stop = 0.03 + 0.04 * power;
    if (at) for (let i = 0; i < 12 + 10 * power; i++) {
      const a = (Math.random() - 0.5) * 2.4, sp = 10 + 22 * Math.random() * power, ca = Math.cos(a), sa = Math.sin(a);
      // vers l'arrière (vers le boxeur) et sur les côtés, en éventail
      const bx = -dir[0] * ca + dir[1] * sa, bz = -dir[1] * ca - dir[0] * sa;
      fx.dust.push({ p: at.slice(), v: [bx * sp, 4 + 10 * Math.random(), bz * sp], age: 0, life: 0.4 + 0.4 * Math.random(), r: 0.5 + 0.6 * Math.random() });
    }
  };

  // l'humain accroupi devant le berger : assez d'écart pour que ses genoux ne touchent pas la tête du chien (il tend le bras)
  const GAP = 35;
  // la main droite vers le collier en passant à côté de la tête du berger (pas au travers) ; la gauche posée sur le genou
  function clipHand(kh, dog, oh) {
    const cm = toM(kh, leash.collar), mm = toM(kh, dog.mouthW || leash.collar), hc = [lerp(mm[0], cm[0], 0.55), 0, lerp(mm[2], cm[2], 0.55)];
    oh.handL = [12, 30, -5.5]; oh.handPoleL = [-0.3, -1, -0.8]; oh.gripL = 0.3;
    return [(hc[0] + cm[0]) / 2, cm[1] + 0.5, hc[2] + 5.8];
  }
  function keepGap(kd, kh, dt) {
    const dx = kd.x - kh.x, dz = kd.z - kh.z, d = Math.hypot(dx, dz) || 1, D = Math.max(d, GAP);
    settle(kd, kh.x + dx / d * D, kh.z + dz / d * D, yawTo(kd, kh.x, kh.z), dt, 5);
  }
  // le sac ne traverse pas le boxeur : quand il revient sur son corps (sphères et capsules, monde), il s'arrête et rebondit
  // (les autres, plus légers, sont écartés par le sac : main.js en fait une boîte mobile)
  function bagBlock(parts) {
    for (const P of parts) if (P.A.boxing) for (const q of P.b ? [P.a, P.b, [(P.a[0] + P.b[0]) / 2, (P.a[1] + P.b[1]) / 2, (P.a[2] + P.b[2]) / 2]] : [P.a]) {
      if (q[1] > BAG.top + P.r || q[1] < BAG.bot - P.r) continue;
      const y = clamp(q[1], BAG.bot, BAG.top), c = bagAt(y), dx = c[0] - q[0], dz = c[2] - q[2], d = Math.hypot(dx, dz) || 1e-4, m = BAG.r + P.r - d;
      if (m <= 0 || d > 40) continue;
      const f = Math.max(0.25, (BAG.pivot - y) / BAG_L), ux = dx / d, uz = dz / d;
      bag.q[0] += ux * m / f; bag.q[1] += uz * m / f;
      const vn = bag.v[0] * ux + bag.v[1] * uz;
      if (vn < 0) { bag.v[0] -= 1.3 * vn * ux; bag.v[1] -= 1.3 * vn * uz; }
    }
  }

  // un jouet par terre ne traverse pas les pattes ni les pieds : il roule devant (sauf pour celui qui joue avec lui)
  function toyBump(parts) {
    for (const T of Object.values(toys)) {
      if (T.held) continue;
      const c = [T.p[0], T.p[1] + T.r * 0.6, T.p[2]];
      for (const P of parts) {
        if (busy() && P.A === A && ((st.kind === 'souris' && T.kind === 'mouse') || (st.kind === 'corde' && T.kind === 'rope'))) continue;
        const a = P.a, b = P.b || P.a, ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
        const u = L2 > 1e-9 ? clamp(((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / L2, 0, 1) : 0;
        const q = [a[0] + ab[0] * u, a[1] + ab[1] * u, a[2] + ab[2] * u];
        if (Math.abs(q[1] - c[1]) > T.r + P.r) continue;
        const dx = c[0] - q[0], dz = c[2] - q[2], d = Math.hypot(dx, dz) || 1e-4, m = T.r + P.r - d;
        if (m <= 0 || d > 30) continue;
        const ux = dx / d, uz = dz / d;
        T.p[0] += ux * m; T.p[2] += uz * m;
        const vn = T.v[0] * ux + T.v[2] * uz, w = Math.min(70, 12 + m * 18);
        if (vn < w) { T.v[0] += (w - vn) * ux; T.v[2] += (w - vn) * uz; T.spin += (Math.random() - 0.5) * 6; }
      }
    }
  }

  /* ---------- départ d'une scène ---------- */
  // what : 'souris' | 'corde' | 'calinChat' | 'calinChien' | 'promenade' | 'boxe' ; who : l'animal qui boxe
  function start(what, actors, who) {
    const { cat, dog, human } = actors;
    if (what === 'panier') {
      if (pn.on || (busy() && st.who === 'dog')) return false;
      Object.assign(pn, { on: true, A: dog, camFree: false, time: 0 }); dog.sitTarget = 0; pgo('toBasket');
      return true;
    }
    if (busy()) return false;
    if (pn.on && (what === 'corde' || what === 'calinChien' || what === 'promenade' || (what === 'boxe' && who === 'dog'))) return false;
    H = human;
    st.kind = what; st.camFree = false; st.camDir = null; st.camAB = null; st.n = 0; st.combo = null; st.ci = 0; st.pp = null; st.gap = 0; st.foot = 0; st.orbit = 0;
    st.contest = false; st.armForce = 0; st.power = 1; st.pspeed = 1;
    if (what === 'souris') { A = cat; st.who = 'cat'; go('toToy'); }
    else if (what === 'corde') { A = dog; st.who = 'dog'; go('toToy'); }
    else if (what === 'calinChat') { A = cat; st.who = 'cat'; cat.sitTarget = 1; human.sitTarget = 0; go('toPet'); }
    else if (what === 'calinChien') { A = dog; st.who = 'dog'; human.sitTarget = 0; go('toPet'); }
    else if (what === 'promenade') { A = dog; st.who = 'dog'; human.sitTarget = 0; dog.sitTarget = 0; go('toHook'); }
    else if (what === 'boxe') { A = who === 'dog' ? dog : cat; st.who = A === dog ? 'dog' : 'cat'; A.sitTarget = 0; go('toBag'); }
    else if (what === 'griffes') { A = cat; st.who = 'cat'; st.home = null; cat.sitTarget = 0; go('toPost'); }
    else if (what === 'traction' || what === 'dips') { A = who === 'dog' ? dog : cat; st.who = A === dog ? 'dog' : 'cat'; A.sitTarget = 0; A.pin = null; st.rep = 0; st.lift = 0; st.counted = false; st.geo = null; go('toBar'); }
    else if (what === 'jeu') {
      if (pn.on) leavePanier();
      A = cat; B = dog; st.who = 'both'; cat.sitTarget = 0; dog.sitTarget = 0;
      st.c = playCenter(cat, dog, human);
      const dx = dog.kit.x - cat.kit.x, dz = dog.kit.z - cat.kit.z, d = Math.hypot(dx, dz) || 1;
      st.u = [dx / d, dz / d]; st.lap = 0; st.dir = Math.random() < 0.5 ? 1 : -1; st.camPh = null;
      go('meet');
    }
    return true;
  }
  function leave() {
    if (!st.kind) return;
    leash.on = false; leash.inHand = false;
    if (A) { A.held = null; A.pin = null; }
    if (toys.rope.held) { toys.rope.held = false; toys.rope.v = [0, 0, 0]; }
    st.kind = null; st.who = null; st.phase = 'idle'; st.t = 0; B = null;
    setBoss(false);
  }
  const walking = () => st.kind === 'promenade' && st.phase === 'walk';
  // qui est pris par la scène : l'animal, et l'humain pour les câlins et la promenade
  const busyFor = Ac => (busy() && (Ac === A || (B && Ac === B) || (Ac === H && ['calinChat', 'calinChien', 'promenade'].includes(st.kind)))) || (pn.on && Ac === pn.A);
  // le berger se lève (s'il est couché) ; leavePanier : tout de suite (on le déplace ailleurs)
  function wake() { if (!pn.on) return; if (pn.phase === 'lie' || pn.phase === 'rest') pgo('getUp'); else if (pn.phase !== 'getUp') leavePanier(); }
  function leavePanier() { pn.on = false; pn.phase = 'idle'; pn.t = 0; }

  /* ---------- ce que F propose (près d'un jouet, du sac, du crochet, d'un animal) ---------- */
  function near(Ac, actors) {
    const { cat, dog, human } = actors, k = Ac.kit;
    if (walking()) return Ac === human || Ac === dog ? { kind: 'detacher', txt: 'Détacher la laisse' } : null;
    if (pn.on && Ac === pn.A) return null;
    if (busy() || !k.ground || k.y > 3) return null;
    // les distances, sans jamais passer à travers un mur du salon (sinon : hors de portée)
    const dist = (x, z) => wallBetween(k.x, k.z, x, z) ? 1e9 : Math.hypot(k.x - x, k.z - z);
    const d2 = (p, q) => dist(p[0], p[2]);
    const tw = trunkW(0);                                             // le griffoir et le panier d'abord (ce sont leurs places)
    if (Ac === cat && dist(tw[0], tw[2]) < 40) return { kind: 'griffes', txt: 'Faire ses griffes sur le palmier' };
    if (Ac === dog && dist(BASKET_W[0], BASKET_W[2]) < 48) return { kind: 'panier', txt: 'Se coucher dans son panier' };
    if (Ac === cat && d2(toys.mouse.p, k) < 42 && toys.mouse.p[1] < 2) return { kind: 'souris', txt: 'Jouer avec la souris' };
    if (Ac === dog && d2(toys.rope.p, k) < 55 && toys.rope.p[1] < 2) return { kind: 'corde', txt: 'Jouer avec la corde' };
    for (const G of AGRES) if (Ac !== human && dist(G.at[0], G.at[2]) < G.near) return { kind: G.kind, txt: G.txt };
    if (Ac !== human && dist(BAG.x, BAG.z) < 80) return { kind: 'boxe', txt: 'Boxer le punching-ball' };
    if (Ac === human && dist(HOOK[0], HOOK[2]) < 50 && !pn.on) return { kind: 'promenade', txt: 'Promener le berger en laisse' };

    // tout près l'un de l'autre : un câlin (un peu plus loin, F propose de jouer)
    const dh = B => wallBetween(B.kit.x, B.kit.z, human.kit.x, human.kit.z) ? 1e9 : Math.hypot(B.kit.x - human.kit.x, B.kit.z - human.kit.z), calm = B => B.kit.ground && B.kit.y < 3 && !B.hop;
    if (Ac === human) {
      const dc = dh(cat), dd = dh(dog);
      if (dc < 34 && calm(cat) && dc <= dd) return { kind: 'calinChat', txt: 'Câlin avec le chat' };
      if (dd < 40 && calm(dog) && !pn.on) return { kind: 'calinChien', txt: 'Câlin avec le berger' };
    } else if (calm(human) && human.kit.sit < 0.1) {
      if (Ac === cat && dh(cat) < 34) return { kind: 'calinChat', txt: 'Câlin avec l’humain' };
      if (Ac === dog && dh(dog) < 40) return { kind: 'calinChien', txt: 'Câlin avec l’humain' };
    }
    // le chat et le berger, assez près l'un de l'autre : ils jouent ensemble
    const mate = Ac === cat ? dog : Ac === dog ? cat : null;
    if (mate && calm(mate) && !(pn.on && pn.A === mate) && dist(mate.kit.x, mate.kit.z) < 80) return { kind: 'jeu', txt: Ac === cat ? 'Jouer avec le berger' : 'Jouer avec le chat' };
    return null;
  }

  /* ---------- une image ---------- */
  // actors : { cat, dog, human } ; renvoie pour chacun { drive, lock, crouch, bow, headAdd, jaw, wag } et, pour l'humain,
  // { drive, lock, sit, handR, handL, handPole, handPoleL, gripR, gripL, lookAt }
  function update(dt, actors) {
    const { cat, dog, human } = actors;
    const blank = () => ({ drive: null, lock: false, crouch: 0, bow: 0, headAdd: null, jaw: 0, wag: 0 });
    const out = { cat: blank(), dog: blank(), human: { drive: null, lock: false, sit: undefined, handR: null, handL: null, handPole: null, handPoleL: null, gripR: 0, gripL: 0, bow: 0, lookAt: null } };
    for (const T of Object.values(toys)) toyStep(T, dt);
    bagStep(dt);
    for (let i = hearts.length - 1; i >= 0; i--) { hearts[i].age += dt; if (hearts[i].age > 1.8) hearts.splice(i, 1); }
    if (pn.on) updatePanier(dt, pn.A, out.dog);
    if (!st.kind) return out;
    st.t += dt;
    const o = out[st.who], oh = out.human;
    if (st.kind === 'souris') updateMouse(dt, cat, o);
    else if (st.kind === 'corde') updateRope(dt, dog, o);
    else if (st.kind === 'calinChat') updateHugCat(dt, cat, human, o, oh);
    else if (st.kind === 'calinChien') updateHugDog(dt, dog, human, o, oh);
    else if (st.kind === 'promenade') updateWalk(dt, dog, human, o, oh);
    else if (st.kind === 'boxe') updateBox(dt, A, o);
    else if (st.kind === 'griffes') updateClaws(dt, cat, o);
    else if (st.kind === 'traction' || st.kind === 'dips') updateAgres(dt, A, o);
    else if (st.kind === 'jeu') updatePlay(dt, cat, dog, out.cat, out.dog);
    if (st.phase === 'done') leave();
    return out;
  }

  /* ---- le chat et la souris ---- */
  // guet, bond sur la souris, coup de patte (elle file en tournoyant), il la regarde partir, la rattrape… quatre fois
  function updateMouse(dt, cat, o) {
    const k = cat.kit, T = toys.mouse, P = [T.p[0], T.p[2]], dist = Math.hypot(P[0] - k.x, P[1] - k.z) || 1;
    const face = yawTo(k, P[0], P[1]), toward = (d) => [P[0] - (P[0] - k.x) / dist * d, P[1] - (P[1] - k.z) / dist * d];
    if (!st.pp) st.pp = { phase: 'stalk', t: 0, paw: 0 };
    const pp = st.pp; pp.t += dt;
    o.lock = true; cat.sitTarget = 0;
    switch (st.phase) {
      case 'toToy': {                                               // il s'approche à pas de loup, à distance de bond
        pp.phase = 'stalk'; pp.t = 0;
        if (dist > 27 * K) { const q = toward(23 * K); o.drive = walkTo(k, q[0], q[1], 22 * K, 1.5); }
        if (!o.drive && k.speed < 6) { pp.t = 0; go('stalk'); }
        if (st.t > 9) go('stalk');
        break;
      }
      case 'stalk': {                                               // tapi, puis l'arrière-train qui se balance
        settle(k, null, null, face, dt, 5);
        if (pp.phase !== 'crouch' && st.t > 0.9) { pp.phase = 'crouch'; pp.t = 0; }
        if (st.t > 1.6) {
          const q = toward(8.5 * K);
          if (dist > 12 * K) hopTo(cat, [q[0], 0, q[1]], GRAVITY, 4.5 * K);
          pp.phase = 'leap'; pp.t = 0; go('pounce');
        }
        break;
      }
      case 'pounce': { if (!cat.hop) { pp.phase = 'crouch'; pp.t = 0; go('settle'); } break; }
      case 'settle': { settle(k, null, null, face, dt, 8); if (st.t > 0.22) { pp.phase = 'swat'; pp.t = 0; pp.paw = st.n % 2; pp.hit = false; go('swat'); } break; }
      case 'swat': {
        settle(k, null, null, face, dt, 8);
        if (!pp.hit && pp.t > 0.3) {                                // la patte touche : la souris file, un peu de côté, en tournant
          pp.hit = true;
          const side = pp.paw === 0 ? 1 : -1, f = fwd(k.yaw), r = right(k.yaw), a = 0.55 * side + (Math.random() - 0.5) * 0.4;
          const dir = [f[0] * Math.cos(a) + r[0] * Math.sin(a), f[1] * Math.cos(a) + r[1] * Math.sin(a)];
          kick(T, dir, 75 + 35 * Math.random(), 22 + 20 * Math.random(), (Math.random() - 0.5) * 20);
        }
        if (pp.t > 0.62) { st.n++; pp.phase = 'run'; pp.t = 0; go(st.n >= 4 ? 'sit' : 'watch'); }
        break;
      }
      case 'watch': { settle(k, null, null, face, dt, 6); if (st.t > 0.5 && T.wob < 18) go('chase'); if (st.t > 3) go('chase'); break; }
      case 'chase': {                                               // il court après, puis se remet en guet
        if (dist > 17 * K) { const q = toward(14 * K); o.drive = walkTo(k, q[0], q[1], 85 * K, 1.2); }
        if (!o.drive && k.speed < 12) { pp.phase = 'crouch'; pp.t = 0; go('aim'); }
        if (st.t > 7) go('sit');
        break;
      }
      case 'aim': {                                                  // de près : un petit bond, ou directement le coup de patte
        settle(k, null, null, face, dt, 7);
        if (st.t > 0.7) {
          if (dist > 12 * K) { const q = toward(8.5 * K); hopTo(cat, [q[0], 0, q[1]], GRAVITY, 3.5 * K); pp.phase = 'leap'; pp.t = 0; go('pounce'); }
          else { pp.phase = 'swat'; pp.t = 0; pp.paw = st.n % 2; pp.hit = false; go('swat'); }
        }
        break;
      }
      case 'sit': { pp.phase = 'run'; settle(k, null, null, face, dt, 4); cat.sitTarget = 1; if (st.t > 0.8) go('done'); break; }
    }
  }

  /* ---- le berger et la corde ---- */
  function updateRope(dt, dog, o) {
    const k = dog.kit, T = toys.rope, P = [T.p[0], T.p[2]], dist = Math.hypot(P[0] - k.x, P[1] - k.z) || 1, face = yawTo(k, P[0], P[1]);
    o.lock = true; dog.sitTarget = 0; o.wag = 1;
    const MF = 16.5;                                                 // la gueule, tête baissée, à 16 devant lui
    switch (st.phase) {
      case 'toToy': {
        if (dist > MF + 1.5) o.drive = walkTo(k, P[0] - (P[0] - k.x) / dist * MF, P[1] - (P[1] - k.z) / dist * MF, st.n ? 110 : 45, 1.2);
        if (!o.drive && k.speed < 9) go('grab');
        if (st.t > 8) go('grab');
        break;
      }
      case 'grab': {                                                // il plonge, gueule ouverte, et attrape la corde
        settle(k, P[0] - Math.cos(face) * MF, P[1] + Math.sin(face) * MF, face, dt, 6);
        const u = st.t / 0.6;
        o.bow = Math.sin(Math.PI * clamp(u, 0, 1)) * 0.95; o.jaw = u < 0.55 ? 0.32 : 0.12;
        if (u > 0.5 && !T.held) { T.held = true; T.v = [0, 0, 0]; T.spin = 0; }
        if (u >= 1) go('shake');
        break;
      }
      case 'shake': {                                               // il secoue la tête de toutes ses forces, la corde fouette
        const u = st.t, e = Math.sin(Math.PI * clamp(u / 1.8, 0, 1));
        st.headYaw = 0.55 * e * Math.sin(u * TAU * 4.4);
        o.jaw = 0.12; o.headAdd = [-0.12 * e, 0.24 * e * Math.sin(u * TAU * 4.4 + 1.2), st.headYaw];
        o.crouch = 0.18 * e;
        if (u > 1.8) go('toss');
        break;
      }
      case 'toss': {                                                // un coup de tête vers le haut : il la lance devant lui
        const u = st.t / 0.45;
        o.jaw = u < 0.5 ? 0.12 : 0.32; o.headAdd = [-0.45 * Math.sin(Math.PI * clamp(u, 0, 1)), 0, 0];
        if (u > 0.5 && T.held) { T.held = false; const f = fwd(k.yaw), r = right(k.yaw), s = Math.random() < 0.5 ? -1 : 1; kick(T, [f[0] * 0.85 + r[0] * 0.5 * s, f[1] * 0.85 + r[1] * 0.5 * s], 85 + 40 * Math.random(), 95, (Math.random() - 0.5) * 10); }
        if (u >= 1) { st.n++; go(st.n >= 3 ? 'happy' : 'bounce'); }
        break;
      }
      case 'bounce': {                                              // l'invitation au jeu : l'avant plonge, l'arrière en l'air
        settle(k, null, null, face, dt, 4);
        const e = Math.sin(Math.PI * clamp(st.t / 0.9, 0, 1));
        o.bow = 0.9 * e; o.headAdd = [-0.55 * e, 0, 0.1 * Math.sin(st.t * TAU * 1.2) * e];   // l'avant au ras du sol, la tête relevée vers la corde
        if (st.t > 0.9 && T.p[1] < 1 && T.wob < 25) go('toToy');
        if (st.t > 3) go('toToy');
        break;
      }
      case 'happy': { settle(k, null, null, face, dt, 4); o.headAdd = [-0.06, 0, 0.12 * Math.sin(st.t * TAU * 0.6)]; if (st.t > 1.2) go('done'); break; }
    }
    if (st.phase !== 'shake') st.headYaw = 0;
    if (T.held && dog.mouthW) { T.p = [dog.mouthW[0], dog.mouthW[1] - 0.4, dog.mouthW[2]]; T.yaw = k.yaw + Math.PI / 2 + st.headYaw * 1.3; }
  }

  /* ---- le chat et le berger jouent ensemble ---- */
  // l'invitation (le berger plonge l'avant, l'arrière en l'air, la queue en hélice ; le chat tapi remue l'arrière-train),
  // le bond du chat (le berger fait un saut de côté), la course en rond (le berger devant, le chat derrière), le demi-tour
  // (le berger s'aplatit, le chat fait un bond de côté, queue en l'air), la course dans l'autre sens, les petites tapes du
  // chat dressé sous le nez du berger qui baisse la tête, puis ils s'assoient côte à côte.
  const PLAY = { R: 72, gap: 46, chase: 1.25, back: 1.0 };
  const SALON_BOX = [-410, -40, -280, 125];                          // le salon (repère monde) : on joue dehors
  // le centre du jeu : là où ils sont si c'est dégagé, sinon la pelouse dégagée la plus proche
  function playCenter(cat, dog, human) {
    const m = [(cat.kit.x + dog.kit.x) / 2, (cat.kit.z + dog.kit.z) / 2];
    const open = c => Math.abs(c[0]) < 1050 && Math.abs(c[1]) < 1050
      && !(c[0] > SALON_BOX[0] - PLAY.R && c[0] < SALON_BOX[1] + PLAY.R && c[1] > SALON_BOX[2] - PLAY.R && c[1] < SALON_BOX[3] + PLAY.R)
      && Math.hypot(c[0] - human.kit.x, c[1] - human.kit.z) > PLAY.R + 45                  // l'humain n'est pas au milieu
      && solids.every(b => b.bag || Math.hypot(Math.max(0, Math.abs(c[0] - b.x) - b.w), Math.max(0, Math.abs(c[1] - b.z) - b.d)) > PLAY.R + 34);
    let best = null, bd = 1e9;
    for (const c of [m, [100, -10], [130, 60], [300, 120], [380, -60], [420, -210], [450, 400], [620, 40], [880, 60]]) {
      if (!open(c)) continue;
      const d = Math.hypot(c[0] - m[0], c[1] - m[1]);
      if (d < bd) { bd = d; best = c.slice(); }
    }
    return best || m;
  }
  const dogNose = (kd, bow = 0) => fromM(kd, [21, 17 - 9 * bow, 0]);
  const catHead = kc => fromM(kc, [9 * K, 9 * K, 0]);
  const angAt = k => Math.atan2(k.z - st.c[1], k.x - st.c[0]);
  const onRing = (a, r = PLAY.R) => [st.c[0] + Math.cos(a) * r, st.c[1] + Math.sin(a) * r];
  function updatePlay(dt, cat, dog, oc, od) {
    const kc = cat.kit, kd = dog.kit, C = st.c, u = st.u;
    oc.lock = true; od.lock = true; cat.sitTarget = 0; dog.sitTarget = 0; od.wag = 0.7;
    const dist = Math.hypot(kd.x - kc.x, kd.z - kc.z) || 1;
    const faceC = yawTo(kc, kd.x, kd.z), faceD = yawTo(kd, kc.x, kc.z);
    if (!st.pp) st.pp = { phase: 'run', t: 0, paw: 0 };
    const pp = st.pp; pp.t += dt;
    const setP = ph => { if (pp.phase !== ph) { pp.phase = ph; pp.t = 0; } };
    switch (st.phase) {
      case 'meet': {                                                // chacun trotte à sa place, face à l'autre
        setP('run');
        const pc = [C[0] - u[0] * 18, C[1] - u[1] * 18], pd = [C[0] + u[0] * (PLAY.gap - 18), C[1] + u[1] * (PLAY.gap - 18)];
        oc.drive = walkTo(kc, pc[0], pc[1], 80, 2.5); od.drive = walkTo(kd, pd[0], pd[1], 100, 3);
        if (!oc.drive) settle(kc, null, null, faceC, dt, 6);
        if (!od.drive) settle(kd, null, null, faceD, dt, 6);
        if ((!oc.drive && !od.drive && kc.speed < 8 && kd.speed < 10) || st.t > 9) go('invite');
        break;
      }
      case 'invite': {                                              // deux révérences du berger ; le chat se tapit et vise
        settle(kc, null, null, faceC, dt, 6); settle(kd, null, null, faceD, dt, 6);
        const e = Math.sin(Math.PI * clamp((st.t % 1.1) / 1.0, 0, 1));
        od.bow = 0.92 * e; od.headAdd = [-0.55 * e, 0, 0.12 * Math.sin(st.t * TAU * 1.3) * e]; od.crouch = 0.1 * e; od.wag = 1; od.jaw = 0.14;
        setP(st.t < 0.4 ? 'stalk' : 'crouch');
        if (st.t > 2.3) {
          const land = [kd.x - (kd.x - kc.x) / dist * 40, 0, kd.z - (kd.z - kc.z) / dist * 40];
          hopTo(cat, land, GRAVITY, 5 * K); setP('leap');
          const r = right(kd.yaw), side = st.dir, f = fwd(kd.yaw);   // le berger saute de côté (et un peu en arrière)
          hopTo(dog, [kd.x + r[0] * 24 * side - f[0] * 10, 0, kd.z + r[1] * 24 * side - f[1] * 10], GRAVITY, 7);
          go('pounce');
        }
        break;
      }
      case 'pounce': {
        od.wag = 1;
        if (!cat.hop && !dog.hop) { st.lap = 0; st.prev = angAt(kd); setP('run'); go('chase'); }
        break;
      }
      case 'chase': {                                               // le berger file en rond, le chat derrière lui
        const a = angAt(kd), dir = st.dir;
        st.lap += Math.abs(wrap(a - st.prev)); st.prev = a;
        const pd = onRing(a + dir * 0.6);
        od.drive = walkTo(kd, pd[0], pd[1], 112, 0); od.wag = 1;
        const tc = onRing(a - dir * 0.62), gap = dist - PLAY.gap;   // le chat vise un peu derrière le berger
        oc.drive = walkTo(kc, tc[0], tc[1], gap < 0 ? Math.max(20, kd.speed * 0.8) : 108, 0);
        if (st.lap > PLAY.chase * TAU) go('turn');
        break;
      }
      case 'turn': {                                                // demi-tour : le berger s'aplatit, le chat bondit de côté
        settle(kd, null, null, faceD, dt, 7);
        const e = smooth(st.t / 0.35) * (1 - smooth((st.t - 1.2) / 0.3));
        od.bow = 0.95 * e; od.headAdd = [-0.6 * e, 0, 0]; od.wag = 1; od.jaw = 0.18;
        if (st.t < dt * 1.5 && !cat.hop) {
          const r = right(kc.yaw), f = fwd(kc.yaw), side = -st.dir;
          hopTo(cat, [kc.x + r[0] * 18 * side - f[0] * 4, 0, kc.z + r[1] * 18 * side - f[1] * 4], GRAVITY, 5 * K);
          setP('arch');
        }
        if (!cat.hop && pp.phase === 'arch') setP('run');
        if (!cat.hop) settle(kc, null, null, faceC + Math.PI * smooth((st.t - 0.6) / 0.6), dt, 5);
        if (st.t > 1.5 && !cat.hop) { st.dir = -st.dir; st.lap = 0; st.prev = angAt(kc); go('chase2'); }
        break;
      }
      case 'chase2': {                                              // l'autre sens : le chat devant, le berger derrière, en bondissant
        const a = angAt(kc), dir = st.dir;
        st.lap += Math.abs(wrap(a - st.prev)); st.prev = a;
        const pc = onRing(a + dir * 0.62, PLAY.R - 6);
        oc.drive = walkTo(kc, pc[0], pc[1], 100, 0);
        const td = onRing(a - dir * 0.7, PLAY.R - 6), gap = dist - PLAY.gap - 4;
        od.drive = walkTo(kd, td[0], td[1], gap < 0 ? Math.max(20, kc.speed * 0.8) : 104, 0); od.wag = 1; od.jaw = 0.2;
        if (st.lap > PLAY.back * TAU) go('boop');
        break;
      }
      case 'boop': {                                                // le chat se retourne, se dresse et tapote le nez du berger
        settle(kc, null, null, faceC, dt, 8);
        const want = 36;
        if (dist > want + 1.5 && st.t < 2.5) od.drive = walkTo(kd, kc.x + (kd.x - kc.x) / dist * want, kc.z + (kd.z - kc.z) / dist * want, 55, 1);
        else settle(kd, null, null, faceD, dt, 6);
        const near = !od.drive || st.t > 2.5;
        if (near && !st.boop) { st.boop = st.t; }
        const bt = st.boop ? st.t - st.boop : 0;
        setP(!st.boop ? 'run' : bt < 0.7 ? 'rise' : bt < 2.5 ? 'rear' : 'drop');
        const e = st.boop ? smooth(bt / 0.4) * (1 - smooth((bt - 2.5) / 0.4)) : 0;
        od.bow = 0.45 * e; od.headAdd = [-0.25 * e, 0, 0.1 * Math.sin(st.t * 7) * e]; od.wag = 1; od.jaw = 0.12 + 0.1 * e;
        if (st.boop && bt > 3.0) { st.boop = 0; go('rest'); }
        break;
      }
      case 'rest': {                                                // ils s'assoient côte à côte, contents
        setP('run');
        settle(kc, null, null, faceC, dt, 3); settle(kd, null, null, faceD, dt, 3);
        cat.sitTarget = 1; dog.sitTarget = 1; od.jaw = 0.22; od.wag = 0.5;
        if (Math.floor(st.t / 0.6) !== Math.floor((st.t - dt) / 0.6) && st.t < 2) hearts.push({ p: [(kc.x + kd.x) / 2, 30, (kc.z + kd.z) / 2], age: 0, x: (Math.random() - 0.5) * 10 });
        if (st.t > 3.2) go('done');
        break;
      }
    }
  }
  function jeuPose(gait, Ac, J, o, s) {
    const kc = A.kit, kd = B.kit;
    if (Ac === A) {                                                 // le chat : il vise le nez du berger (tapi, bond, tapes)
      const bow = B.ac ? B.ac.bow || 0 : 0;
      const tm = toM(kc, dogNose(kd, bow), s);
      if (st.pp.phase === 'arch') {                                 // le bond de côté : le dos rond, la queue dressée
        gait.body.y += 1.2; gait.tail.lift = 1; gait.tail.flick = 0.3 * Math.sin(st.t * 9); o.alert = 1;
        return o;
      }
      if (st.pp.phase === 'run') { o.lookAt = tm; o.lookW = 0.5; o.alert = 1; return o; }
      return playPose(st.pp, gait, Ac, tm, J, o);
    }
    o.lookAt = toM(kd, catHead(kc), s); o.lookW = 0.75; o.alert = 1;
    return o;
  }

  /* ---- câlin avec le chat : l'humain le prend dans ses bras et le berce ---- */
  // le chat assis contre sa poitrine, dans ses deux bras : l'avant-bras droit sous l'arrière-train, le gauche sous les pattes avant
  const HOLD = { fwd: 11.0, side: 2.0, y: 61 };                      // place du chat (repère de l'humain) une fois soulevé
  function updateHugCat(dt, cat, human, o, oh) {
    const kc = cat.kit, kh = human.kit;
    o.lock = true; oh.lock = true; cat.sitTarget = 1;
    const catPos = y => { const f = fwd(kh.yaw), r = right(kh.yaw); return [kh.x + f[0] * HOLD.fwd + r[0] * HOLD.side, y, kh.z + f[1] * HOLD.fwd + r[1] * HOLD.side]; };
    const hands = y => {                                             // les mains (repère de l'humain) : sous le chat, dans son dos
      oh.handR = [HOLD.fwd + 0.5, y - 2.6, HOLD.side + 3.4]; oh.handPole = [-0.3, -1, 0.8];     // l'avant-bras sous le chat, pas dans son ventre
      oh.handL = [HOLD.fwd + 1.0, y - 2.4, HOLD.side - 4.5]; oh.handPoleL = [-0.3, -1, -0.8];   // l'autre sous ses pattes avant : il est assis dans ses bras
      oh.gripR = 0.35; oh.gripL = 0.25;
    };
    switch (st.phase) {
      case 'toPet': {                                               // l'humain va jusqu'au chat, qui s'assoit et l'attend
        const face = yawTo(kh, kc.x, kc.z), spot = { x: kc.x - Math.cos(face) * 16, z: kc.z + Math.sin(face) * 16 };
        oh.drive = walkTo(kh, spot.x, spot.z, 45, 2.0);
        settle(kc, null, null, yawTo(kc, kh.x, kh.z) + Math.PI / 2, dt, 3);
        if (!oh.drive && kh.speed < 6) go('bend');
        if (st.t > 7) go('bend');
        break;
      }
      case 'bend': {                                                // il s'accroupit, les deux mains autour du chat
        settle(kh, null, null, yawTo(kh, kc.x, kc.z), dt, 5); oh.sit = 1;
        const u = smooth(st.t / 1.0), cm = toM(kh, [kc.x, 0, kc.z]);
        oh.handR = [cm[0] - 2, lerp(16, 4, u), cm[2] + 4]; oh.handL = [cm[0] + 2, lerp(18, 8, u), cm[2] - 4];
        oh.gripR = 0.2 * u; oh.gripL = 0.2 * u;
        oh.lookAt = [kc.x, kc.y + 8, kc.z];
        if (st.t > 1.15 && kh.sit > 0.7) { st.from = [kc.x, kc.y, kc.z]; st.fromYaw = kc.yaw; go('lift'); }
        if (st.t > 2.5) { st.from = [kc.x, kc.y, kc.z]; st.fromYaw = kc.yaw; go('lift'); }
        break;
      }
      case 'lift': {                                                // il se relève, le chat dans les bras
        // il garde d'abord le chat en mains, accroupi, puis se redresse ; le chat monte exactement avec lui (jamais en l'air seul)
        oh.sit = st.t < 0.3 ? 1 : 0;
        const rise = smooth(clamp(1 - kh.sit, 0, 1)), u = smooth(clamp((st.t - 0.2) / 0.9, 0, 1)), p = catPos(0), f = st.from, y = lerp(f[1] + 1, HOLD.y, rise);
        const pos = [lerp(f[0], p[0], u), y, lerp(f[2], p[2], u)];
        o.held = { p: pos, yaw: st.fromYaw + wrap(kh.yaw + Math.PI / 2 - st.fromYaw) * u };
        const hm = toM(kh, pos);
        oh.handR = [hm[0] - 1.0, hm[1] - 2.6, hm[2] + 3.0]; oh.handPole = [-0.3, -1, 0.8];
        oh.handL = [hm[0] + 1.0, hm[1] - 2.4, hm[2] - 4.5]; oh.handPoleL = [-0.3, -1, -0.8];
        oh.gripR = 0.35; oh.gripL = 0.25;
        oh.lookAt = [pos[0], pos[1] + 12, pos[2]];
        if (st.t > 1.0 && kh.sit < 0.02) go('cuddle');
        if (st.t > 3) go('cuddle');
        break;
      }
      case 'cuddle': {                                              // il le berce ; le chat frotte sa tête contre son menton
        const T = st.t, rock = Math.sin(T * TAU * 0.45);
        const p = catPos(HOLD.y + 0.7 * rock);
        o.held = { p, yaw: kh.yaw + Math.PI / 2 + 0.08 * rock };
        hands(HOLD.y + 0.7 * rock);
        o.headAdd = [0.1 + 0.08 * Math.sin(T * TAU * 0.9), 0.32 * Math.sin(T * TAU * 0.45), 0.22 * Math.sin(T * TAU * 0.45 + 0.6)];
        oh.lookAt = [p[0] - Math.cos(kh.yaw) * 2, p[1] + 13, p[2] + Math.sin(kh.yaw) * 2];
        if (Math.floor(T / 0.5) !== Math.floor((T - dt) / 0.5)) hearts.push({ p: [p[0], p[1] + 22, p[2]], age: 0, x: (Math.random() - 0.5) * 7 });
        if (T > 4.6) { st.from = p; st.dropped = false; go('lower'); }
        break;
      }
      case 'lower': {                                               // il s'accroupit et repose le chat par terre
        oh.sit = 1;
        // le chat descend avec l'humain qui s'accroupit (sa hauteur suit la flexion des jambes), puis il est posé
        const u = smooth(clamp(kh.sit, 0, 1)), f = fwd(kh.yaw), r = right(kh.yaw), down = [kh.x + f[0] * 14 + r[0] * 2, 0, kh.z + f[1] * 14 + r[1] * 2];
        const yd = lerp(st.from[1], 0, u);
        const pos = [lerp(st.from[0], down[0], u), yd, lerp(st.from[2], down[2], u)];
        // à mi-hauteur, les mains s'écartent sur les côtés, puis le chat saute de ses bras et retombe sur ses pattes
        if (!st.dropped && u > 0.6) { st.dropped = true; st.dropAt = pos; }
        o.held = st.dropped ? null : { p: pos, yaw: kh.yaw + Math.PI / 2 };
        const hm = toM(kh, st.dropped ? st.dropAt : pos), out = smooth((u - 0.45) / 0.15);
        oh.handR = [hm[0] - 1.0 - 2 * out, Math.max(1.8, hm[1] - 2.6 + 2 * out), hm[2] + 3.0 + 7 * out]; oh.handPole = [-0.3, -1, 0.8];
        oh.handL = [hm[0] + 1.0 - 2 * out, Math.max(1.8, hm[1] - 2.4 + 2 * out), hm[2] - 4.5 - 6 * out]; oh.handPoleL = [-0.3, -1, -0.8];
        if ((st.t > 0.8 && kh.sit > 0.97) || st.t > 3) { o.held = null; go('stand'); }
        break;
      }
      case 'stand': { oh.sit = 0; cat.sitTarget = 0; if (st.t > 0.6) go('done'); break; }
    }
    cat.held = o.held || null;
  }

  /* ---- câlin avec le berger : accroupi, les bras autour de son cou ---- */
  function updateHugDog(dt, dog, human, o, oh) {
    const kd = dog.kit, kh = human.kit;
    o.lock = true; oh.lock = true; o.wag = 1;
    const D = 23;
    if (st.phase === 'toPet' && st.t === dt) st.dogYaw = yawTo(kd, kh.x, kh.z);
    const fd = fwd(kd.yaw), spot = { x: kd.x + fd[0] * D, z: kd.z + fd[1] * D };
    switch (st.phase) {
      case 'toPet': {                                               // le berger se tourne vers l'humain et s'assoit ; l'humain vient devant lui
        dog.sitTarget = 1;
        settle(kd, null, null, st.dogYaw, dt, 4);
        oh.drive = walkTo(kh, spot.x, spot.z, 45, 2.0);
        if (!oh.drive && kh.speed < 6 && kd.sit > 0.8) go('kneel');
        if (st.t > 7) go('kneel');
        break;
      }
      case 'kneel': {
        settle(kh, spot.x, spot.z, yawTo(kh, kd.x, kd.z), dt, 5); oh.sit = 1; dog.sitTarget = 1;
        armsAround(kd, kh, oh, smooth(st.t / 1.0));
        oh.lookAt = [kd.x + fd[0] * 9, 36, kd.z + fd[1] * 9];
        if (st.t > 1.1) go('hug');
        break;
      }
      case 'hug': {                                                 // il le serre ; le berger pose la tête sur son épaule
        const T = st.t, rock = Math.sin(T * TAU * 0.4);
        settle(kh, spot.x, spot.z, yawTo(kh, kd.x, kd.z), dt, 5); oh.sit = 1; dog.sitTarget = 1;
        armsAround(kd, kh, oh, 1, rock);
        o.headAdd = [-0.05, 0.3 + 0.05 * rock, 0.35];                  // la tête de côté, contre l'épaule de l'humain
        const r = right(kd.yaw);
        oh.lookAt = [kd.x + fd[0] * 6 - r[0] * 7, 38, kd.z + fd[1] * 6 - r[1] * 7];
        if (Math.floor(T / 0.55) !== Math.floor((T - dt) / 0.55)) hearts.push({ p: [kh.x * 0.5 + kd.x * 0.5, 66, kh.z * 0.5 + kd.z * 0.5], age: 0, x: (Math.random() - 0.5) * 9 });
        if (T > 4.4) go('release');
        break;
      }
      case 'release': {
        const u = 1 - smooth(st.t / 0.8);
        oh.sit = st.t < 0.5 ? 1 : 0; armsAround(kd, kh, oh, u);
        if (st.t > 1.1) { dog.sitTarget = 0; go('done'); }
        break;
      }
    }
  }
  // les deux mains se rejoignent derrière le cou du berger (repère de l'humain), ou retombent (u : 0 → 1)
  function armsAround(kd, kh, oh, u, rock = 0) {
    if (u < 0.02) return;
    const f = fwd(kd.yaw), r = right(kd.yaw), neck = [kd.x + f[0] * 10, 0, kd.z + f[1] * 10];
    const R = [neck[0] - f[0] * 5 + r[0] * 6, 29 + rock, neck[2] - f[1] * 5 + r[1] * 6], L = [neck[0] - f[0] * 6 - r[0] * 5.5, 31 - rock, neck[2] - f[1] * 6 - r[1] * 5.5];
    // l'humain face au berger : sa main droite passe du côté gauche du berger, et inversement
    const rm = toM(kh, L), lm = toM(kh, R), rest = [[14, 34, 10], [14, 34, -10]];
    oh.handR = rest[0].map((v, i) => lerp(v, rm[i], u)); oh.handPole = [-0.3, -0.4, 1];
    oh.handL = rest[1].map((v, i) => lerp(v, lm[i], u)); oh.handPoleL = [-0.3, -0.4, -1];
    oh.gripR = 0.3 * u; oh.gripL = 0.3 * u; oh.bow = 0.75 * u;
  }

  /* ---- la promenade ---- */
  function updateWalk(dt, dog, human, o, oh) {
    const kd = dog.kit, kh = human.kit;
    const beside = () => { const f = fwd(kh.yaw), r = right(kh.yaw); return { x: kh.x - f[0] * 8 + r[0] * 24, z: kh.z - f[1] * 8 + r[1] * 24 }; };
    const holdHand = () => { oh.handR = [7, 44, 11]; oh.gripR = 1; };
    switch (st.phase) {
      case 'toHook': {                                              // il va décrocher la laisse
        oh.lock = true;
        oh.drive = walkTo(kh, HOOK_STAND.x, HOOK_STAND.z, 62, 2.0);
        if (!oh.drive && kh.speed < 6) go('take');
        if (st.t > 10) go('take');
        break;
      }
      case 'take': {
        oh.lock = true; settle(kh, HOOK_STAND.x, HOOK_STAND.z, HOOK_STAND.yaw, dt, 6);
        const u = Math.sin(Math.PI * clamp(st.t / 1.1, 0, 1)), hm = toM(kh, HOOK);
        oh.handR = [lerp(10, hm[0] - 1.5, u), lerp(42, hm[1] - 2, u), lerp(10, hm[2] + 1, u)]; oh.gripR = st.t > 0.55 ? 1 : 0.2;
        oh.lookAt = HOOK;
        if (st.t > 0.55) leash.inHand = true;
        if (st.t > 1.15) go('call');
        break;
      }
      case 'call': {                                                // le berger arrive en courant, la queue qui remue
        oh.lock = true; holdHand(); o.wag = 1; dog.sitTarget = 0; o.lock = true;
        // il vient se placer devant l'humain, côté salon (l'humain, face au crochet, a le mur devant lui)
        const mx = ROOM_MID[0] - kh.x, mz = ROOM_MID[2] - kh.z, ml = Math.hypot(mx, mz) || 1, B = { x: kh.x + mx / ml * GAP, z: kh.z + mz / ml * GAP };
        if (st.t > 0.2) settle(kh, null, null, yawTo(kh, kd.x, kd.z), dt, 3);
        if (st.t < 0.25) st.callAt = B;
        o.drive = walkTo(kd, st.callAt.x, st.callAt.z, 130, 3);
        oh.lookAt = [kd.x, 30, kd.z];
        if (!o.drive && kd.speed < 12) go('clip');
        if (st.t > 12) { kd.x = st.callAt.x; kd.z = st.callAt.z; go('clip'); }
        break;
      }
      case 'clip': {                                                // il s'accroupit et attache la laisse au collier
        oh.lock = true; o.lock = true; oh.gripR = 1; o.wag = 1;
        keepGap(kd, kh, dt);
        settle(kh, null, null, yawTo(kh, kd.x, kd.z), dt, 4);
        oh.sit = st.t < 1.2 ? 0.9 : 0;
        if (leash.collar) oh.handR = clipHand(kh, dog, oh);
        oh.lookAt = leash.collar;
        if (st.t > 0.85) leash.on = true;
        if (st.t > 1.6) go('walk');
        break;
      }
      case 'walk': {                                                // on se promène : le berger suit, à droite et un peu derrière
        holdHand(); o.wag = kh.speed > 20 ? 1 : 0.4;
        // il garde sa place à côté de l'humain : à son allure, plus vite s'il est en retard (sans plafond de vitesse à l'approche)
        const B = beside(), d = Math.hypot(B.x - kd.x, B.z - kd.z), moving = kh.speed > 5;
        if (d > 6 || (moving && d > 1.5)) {
          const sp = clamp(kh.speed + (d - 2) * 4.0, 8, 150);
          o.drive = { dx: (B.x - kd.x) / d, dz: (B.z - kd.z) / d, speed: sp }; dog.sitTarget = 0; st.idle = 0;
        } else if (moving) {
          const f = fwd(kh.yaw); o.drive = { dx: f[0], dz: f[1], speed: kh.speed }; dog.sitTarget = 0; st.idle = 0;
        } else {
          st.idle = (st.idle || 0) + dt;
          settle(kd, null, null, kh.yaw - 0.15, dt, 2);
          if (st.idle > 2.5 && st.idle < 6) o.bow = 0.65 * Math.sin(Math.PI * clamp((st.idle - 2.5) / 3.5, 0, 1));   // il renifle le sol
          if (st.idle > 7) dog.sitTarget = 1;
        }
        // la laisse tendue le tire
        if (leash.hand && leash.collar) {
          const ex = leash.collar[0] - leash.hand[0], ez = leash.collar[2] - leash.hand[2], l = Math.hypot(ex, ez);
          if (l > LEASH_LEN) { kd.x -= ex / l * (l - LEASH_LEN); kd.z -= ez / l * (l - LEASH_LEN); }
        }
        break;
      }
      case 'unclip': {
        oh.lock = true; o.lock = true; oh.gripR = 1;
        settle(kh, null, null, yawTo(kh, kd.x, kd.z), dt, 4); keepGap(kd, kh, dt);
        dog.sitTarget = 1; oh.sit = st.t < 1.1 ? 0.9 : 0;
        if (leash.collar) oh.handR = clipHand(kh, dog, oh);
        oh.lookAt = leash.collar;
        if (st.t > 0.8) leash.on = false;
        if (st.t > 1.5) { dog.sitTarget = 0; go('done'); }
        break;
      }
    }
  }
  // F pendant la promenade : il détache la laisse ; elle reste dans sa main (main.js la raccroche quand on repasse au crochet)
  const detach = () => { if (walking()) go('unclip'); };

  /* ---- la boxe ---- */
  // les enchaînements : j = direct du bras avant, c = direct du bras arrière (le corps tourne), h = crochet, u = uppercut ;
  // entre deux séries, du jeu de jambes : il sautille, tourne autour du sac, et attend que le sac reparte avant de frapper
  const COMBOS = [['j', 'j', 'c'], ['j', 'c', 'h'], ['h', 'h'], ['j', 'c', 'u'], ['j', 'h', 'c'], ['u', 'h', 'c']];
  const PUNCH_T = { j: 0.3, c: 0.36, h: 0.46, u: 0.44 };
  function updateBox(dt, Ac, o) {
    const k = Ac.kit, S = BOX[st.who], c = bagAt(S.yHit), toBag = yawTo(k, c[0], c[2]);
    o.lock = true; Ac.sitTarget = 0;
    switch (st.phase) {
      case 'toBag': {                                               // il se place devant le sac, du côté où il arrive (pas contre un poteau)
        const sz = k.z >= BAG.z ? 1 : -1;
        st.home = { x: BAG.x, z: BAG.z + sz * (S.dist + S.far) }; st.sz = sz;   // à quatre pattes, la tête n'entre pas dans le sac
        o.drive = walkTo(k, st.home.x, st.home.z, st.who === 'cat' ? 38 : 55, 1.2);
        if (!o.drive && k.speed < 6) go('face');
        if (st.t > 10) go('face');
        break;
      }
      case 'face': { if (settle(k, null, null, toBag, dt, 6) || st.t > 1) go('rise'); break; }
      case 'rise': {                                                  // il se dresse et s'avance en même temps jusqu'à sa distance de boxe
        const d = Math.hypot(k.x - c[0], k.z - c[2]) || 1, D = S.dist + S.far * (1 - smooth(st.t / 0.7));
        settle(k, c[0] + (k.x - c[0]) / d * D, c[2] + (k.z - c[2]) / d * D, toBag, dt, 8);
        if (st.t > 0.75) { st.n = 0; st.combo = null; st.gap = 0; go('box'); }
        break;
      }
      case 'box': {
        // il garde sa distance au sac (il recule quand le sac revient vers lui) et tourne un peu autour, sans passer derrière
        const d = Math.hypot(k.x - c[0], k.z - c[2]) || 1, ux = (k.x - c[0]) / d, uz = (k.z - c[2]) / d;
        // son angle autour du sac, compté depuis sa place de départ (côté +z ou -z) : il y revient doucement
        const sz = st.sz || 1, ang = Math.atan2(-sz * ux, sz * uz), back = clamp(-ang * 1.2, -1, 1);
        const want = S.dist + st.foot + 3.2 * smooth(st.flinch || 0), ox = -uz * (st.orbit + back), oz = ux * (st.orbit + back);   // la riposte : il recule d'un bond
        settle(k, c[0] + ux * want + ox * 3, c[2] + uz * want + oz * 3, toBag, dt, 5);
        // le sac ne passe jamais à travers lui : s'il revient trop près, il rebondit sur ses pattes
        const minD = S.dist - 1.5, fy = (BAG.pivot - S.yHit) / BAG_L;
        if (d < minD) {
          const push = (minD - d) / fy;
          bag.q[0] -= ux * push; bag.q[1] -= uz * push;
          const vin = bag.v[0] * ux + bag.v[1] * uz;
          if (vin > 0) { bag.v[0] -= 1.4 * vin * ux; bag.v[1] -= 1.4 * vin * uz; }
        }
        if (st.contest && !st.combo) {                              // le concours : c'est le joueur qui donne les coups (punch())
          st.gap += dt;
          st.foot = 1.1 * Math.sin(st.gap * TAU * 85 / 60 / 2);       // il sautille en mesure
          st.orbit *= Math.exp(-dt * 2);
        } else if (!st.combo) {                                            // jeu de jambes, puis une nouvelle série
          st.gap += dt;
          st.foot = 1.3 * Math.sin(st.gap * TAU * 0.9);
          st.orbit = 0.7 * Math.sin(st.gap * 1.9 + st.n * 1.3);
          const away = -(bag.q[0] * ux + bag.q[1] * uz);           // > 0 : le sac s'éloigne de lui
          if (st.gap > 0.6 && (away > -1.5 || st.gap > 1.6)) { st.combo = COMBOS[st.n % COMBOS.length]; st.ci = 0; st.pt = 0; st.hitDone = false; st.gap = 0; }
        } else {
          st.pt += dt * (st.pspeed || 1); st.foot += (-0.8 - st.foot) * (1 - Math.exp(-dt * 8)); st.orbit *= Math.exp(-dt * 4);
          st.lunge = Math.max(0, (st.lunge || 0) - dt * 4.5);
          const p = st.combo[st.ci], T = PUNCH_T[p];
          if (!st.hitDone && st.pt > T * 0.5) {                      // le coup porte
            st.hitDone = true;
            const f = fwd(k.yaw), r = right(k.yaw), arm = armOf();
            const dir = p === 'h' ? [f[0] * 0.75 - r[0] * 0.65 * arm, f[1] * 0.75 - r[1] * 0.65 * arm] : [f[0], f[1]];
            const P = st.contest ? (st.power || 1) : 1;                // concours : la force vient du rythme
            const power = (p === 'j' ? 0.55 : p === 'c' ? 1.0 : p === 'h' ? 0.95 : 0.9) * P;
            const at = [c[0] - f[0] * BAG.r, c[1] + (p === 'u' ? 2 : 0), c[2] - f[1] * BAG.r];
            punchBag(dir, S.push * 2.3 * (p === 'j' ? 0.7 : p === 'c' ? 1.15 : 1.0) * P, (p === 'h' ? 4.2 * arm : 0.8 * arm) * Math.min(P, 1.6), power, at);
            if (st.contest) { fx.stop = Math.min(0.2, 0.035 + 0.06 * power); fx.shake = Math.max(fx.shake || 0, 0.35 * power); fx.impact = { at, power, t: 0 }; }
            st.lunge = 1; st.foot -= 1.6 * Math.min(power, 1.4);           // il entre dans le coup : un pas vers le sac, le corps suit
          }
          if (st.pt > T) { st.ci++; st.pt = 0; st.hitDone = false; if (st.ci >= st.combo.length) { st.combo = null; st.n++; st.armForce = 0; } }
        }
        if (!st.contest && (st.n >= 6 || st.t > 16)) go('drop');
        if (st.contest === 'end') { st.contest = false; go('drop'); }
        break;
      }
      case 'drop': {                                                  // il retombe sur ses quatre pattes en reculant d'un pas
        const d = Math.hypot(k.x - c[0], k.z - c[2]) || 1, D = S.dist + S.far * smooth(st.t / 0.5);
        settle(k, c[0] + (k.x - c[0]) / d * D, c[2] + (k.z - c[2]) / d * D, toBag, dt, 8);
        if (st.t > 0.6) go('done');
        break;
      }
    }
  }
  // quelle patte frappe : 1 = la patte 0 (côté +z du modèle, la droite), -1 = la patte 1 ; elles alternent
  // (au concours, le crochet gauche ou droit impose la patte : st.armForce)
  const armOf = () => st.armForce || ((st.ci + st.n) % 2 ? 1 : -1);
  // concours de boxe : un coup demandé par le joueur (p : 'j' direct du bras avant, 'c' direct, 'h' crochet, 'u' uppercut ;
  // arm : 1 droite, -1 gauche, 0 au choix ; power : sa force). Il part tout de suite, assez vite pour toucher le sac
  // un dixième de seconde après la touche (en rythme avec la musique).
  function punch(p, arm = 0, power = 1) {
    if (st.kind !== 'boxe' || st.phase !== 'box') return false;
    if (st.combo) st.n++;                                            // le coup précédent est interrompu par le nouveau
    st.combo = [p]; st.ci = 0; st.pt = 0; st.hitDone = false; st.gap = 0;
    st.armForce = arm || (st.n % 2 ? 1 : -1); st.power = power;
    st.pspeed = Math.max(1, (PUNCH_T[p] * 0.5) / 0.1);
    return true;
  }

  /* ---- les agrès : tractions à la barre, dips aux barres parallèles ---- */
  // La géométrie vient du squelette (J : places de repos des pattes, repère du modèle) : épaule, hanche, longueur des
  // pattes. Le corps pivote autour des hanches (rear) ; on en déduit où doit se trouver l'animal pour que ses pattes
  // avant tiennent la barre bras presque tendus (tractions) ou soient en appui sur les barres, bras tendus (dips).
  const AG = { traction: { pitch: 0.45, reps: { cat: 5, dog: 6 } }, dips: { pitch: 0.2, reps: { cat: 6, dog: 6 } } };
  const geoCache = {};
  function agGeo(w, kind, J) {
    const key = w + kind;
    if (geoCache[key]) return geoCache[key];
    if (!J) return null;
    const th = 1.0 * (kind === 'traction' ? 1 : 0.85) + AG[kind].pitch;
    const hip = [(J[2][0][0] + J[3][0][0]) / 2, J[2][0][1]], sh = [(J[0][0][0] + J[1][0][0]) / 2, J[0][0][1]];
    const v = [sh[0] - hip[0], sh[1] - hip[1]], c = Math.cos(th), sn = Math.sin(th);
    const shM = [hip[0] + v[0] * c - v[1] * sn, hip[1] + v[0] * sn + v[1] * c];
    const Lf = Math.hypot(J[0][0][0] - J[0][3][0], J[0][0][1] - J[0][3][1]), Lh = Math.hypot(J[2][0][0] - J[2][3][0], J[2][0][1] - J[2][3][1]);
    // la barre (ou la main courante) dans le repère du modèle quand il est en bas du mouvement
    const grip = kind === 'traction' ? [shM[0] + 1.4, shM[1] + 0.9 * Lf] : [shM[0] + 0.5, shM[1] - 0.93 * Lf];
    return (geoCache[key] = { hip, shM, Lf, Lh, grip, th });
  }
  const agYaw = 0;                                                  // ils arrivent tous par -x et regardent vers +x
  // où se tenir (pieds au sol) avant le saut, et où est le corps une fois suspendu (ou en appui), en bas du mouvement
  function agSpots(w, kind, s) {
    const G = st.geo || { grip: kind === 'traction' ? [-2.5, 26] : [0, 10] };
    if (kind === 'traction') {
      const bx = PULL.x, bz = PULL.zc[w], by = PULL.y[w];
      return { stand: [bx - (w === 'cat' ? 15 : 22), bz], hang: [bx - G.grip[0] * s, by - G.grip[1] * s, bz], bar: [bx, by, bz] };
    }
    const bx = DIP.x, bz = DIP.zc[w], by = DIP.y[w];
    return { stand: [bx - DIP.len[w] - (w === 'cat' ? 12 : 20), bz], inside: [bx - G.grip[0] * s, bz], hang: [bx - G.grip[0] * s, by + DIP.r - G.grip[1] * s, bz], bar: [bx, by, bz] };
  }
  function updateAgres(dt, Ac, o) {
    const k = Ac.kit, s = Ac.sp.size || 1, w = st.who, kind = st.kind, P = agSpots(w, kind, s);
    o.lock = true; Ac.sitTarget = 0;
    const reps = AG[kind].reps[w], up = kind === 'traction' ? 0.52 : 0.4;
    switch (st.phase) {
      case 'toBar': {
        o.drive = walkTo(k, P.stand[0], P.stand[1], w === 'cat' ? 34 : 50, 1.2);
        if ((!o.drive && k.speed < 6) || st.t > 9) go(kind === 'dips' ? 'walkIn' : 'face');
        break;
      }
      case 'walkIn': {                                              // il passe sous les barres, entre les deux
        settle(k, null, null, agYaw, dt, 8);
        o.drive = walkTo(k, P.inside[0], P.inside[1], w === 'cat' ? 18 : 26, 0.8);
        if ((!o.drive && k.speed < 5) || st.t > 6) go('face');
        break;
      }
      case 'face': {
        const x = kind === 'dips' ? P.inside[0] : P.stand[0], z = kind === 'dips' ? P.inside[1] : P.stand[1];
        if (settle(k, x, z, agYaw, dt, 6) || st.t > 1.2) go('aim');
        break;
      }
      case 'aim': {                                                 // il lève les yeux vers la barre, se ramasse... et saute
        o.crouch = smooth(st.t / 0.3) * 0.8;
        if (st.t > 0.65) { hopTo(Ac, P.hang, GRAVITY, kind === 'traction' ? 4 : 2.5); go('jump'); }
        break;
      }
      case 'jump': { if (!Ac.hop) { Ac.pin = [P.hang[0], P.hang[1], P.hang[2], agYaw]; st.rep = 0; st.swing = kind === 'traction' ? 1 : 0.4; go('hang'); } break; }
      case 'hang': { Ac.pin = [P.hang[0], P.hang[1], P.hang[2], agYaw]; if (st.t > 0.7) { st.lift = 0; go('rep'); } break; }
      case 'rep': {
        // une répétition : il monte (vite, 0,55 s), tient un instant en haut, redescend lentement (0,8 s), souffle en bas
        const T = st.t, U = 0.55, H = 0.2, D = 0.8, R = 0.3, tot = U + H + D + R;
        const u = T < U ? smooth(T / U) : T < U + H ? 1 : T < U + H + D ? 1 - smooth((T - U - H) / D) : 0;
        st.lift = u;
        Ac.pin = [P.hang[0], P.hang[1] + u * up * (st.geo ? st.geo.Lf : 8) * s, P.hang[2], agYaw];
        if (T >= U + H && !st.counted) { st.counted = true; st.rep++; events.push({ txt: String(st.rep), who: w, at: P.bar }); }
        if (T >= tot) { st.t = 0; st.counted = false; if (st.rep >= reps) { events.push({ txt: kind === 'traction' ? 'Bravo !' : 'Bien joué !', who: w, at: P.bar, big: true }); go('let'); } }
        break;
      }
      case 'let': { Ac.pin = [P.hang[0], P.hang[1], P.hang[2], agYaw]; if (st.t > 0.35) { Ac.pin = null; hopTo(Ac, [k.x - (kind === 'traction' ? 4 * s : 0), 0, k.z], GRAVITY, 0.6); go('drop'); } break; }
      case 'drop': { if (!Ac.hop && k.ground) go('land'); break; }
      case 'land': { o.crouch = 0.6 * (1 - smooth(st.t / 0.5)); if (st.t > 0.6) go('done'); break; }
    }
  }
  function agresPose(gait, Ac, J, o, s) {
    const k = Ac.kit, w = st.who, kind = st.kind, G = agGeo(w, kind, J); st.geo = G;
    const P = agSpots(w, kind, s), ph = st.phase;
    const barM = toM(k, P.bar, s);
    if (ph === 'face' || ph === 'aim' || ph === 'walkIn') { o.lookAt = [barM[0], barM[1] + 2, barM[2]]; o.lookW = 0.85; o.alert = 1; if (ph === 'aim') o.wiggle = (w === 'cat' ? 0.08 : 0.04) * Math.sin(st.t * 14) * smooth(st.t / 0.3); return o; }
    // e : 0 au sol → 1 suspendu (ou en appui) ; pendant le saut, les pattes avant montent vers la barre
    let e = 0;
    if (ph === 'jump' && Ac.hop) e = smooth(Ac.hop.t / Ac.hop.T * 1.3);
    else if (ph === 'hang' || ph === 'rep' || ph === 'let') e = 1;
    else if (ph === 'drop') e = Ac.hop ? 1 - smooth(Ac.hop.t / Ac.hop.T * 1.6) : 0;
    if (e <= 0) return o;
    const lift = st.lift || 0, T = performance.now() / 1000;
    const swing = ph === 'hang' ? Math.exp(-st.t * 2.2) * Math.sin(st.t * 7) : 0;
    o.rear = (kind === 'traction' ? 1 : 0.85) * e;
    gait.body.pitch += (AG[kind].pitch - (kind === 'dips' ? 0.14 * lift * 0 : 0) + 0.06 * swing) * e;
    gait.body.y = lerp(gait.body.y, 0, e); gait.body.roll *= 1 - e; gait.body.yaw = (gait.body.yaw || 0) * (1 - e);
    gait.body.flex = lerp(gait.body.flex || 0, kind === 'traction' ? -0.25 * lift : 0.15, e);   // le dos se gaine en montant
    const free = (i, t, curl, ab) => {
      const f = gait.feet[i], r = J[i][3];
      f.dx = (t[0] - r[0]) * e; f.dy = (t[1] - r[1]) * e; f.dz = (t[2] - r[2]) * e;
      f.planted = 0; f.free = true; f.curl = curl; f.wrist = kind === 'traction' ? -0.6 : 0.5; f.abMax = ab;
    };
    // pattes avant : sur la barre (de part et d'autre, un peu écartées), ou en appui sur chaque barre parallèle
    const hipY = G.hip[1] + gait.body.y;
    for (const i of [0, 1]) {
      const sd = i === 0 ? 1 : -1;
      let t;
      if (kind === 'traction') t = [barM[0] - 0.2, barM[1] + PULL.r / s + 0.5, sd * (J[i][3][2] + 0.6)];
      else t = [barM[0], barM[1] + DIP.r / s + 0.4, sd * DIP.gap[w] / s];
      free(i, t, kind === 'traction' ? 1 : 0.2, 0.9);
    }
    // pattes arrière : elles pendent ; en haut de la traction, il les ramène un peu sous lui (gainage), la queue balance
    const tuck = kind === 'traction' ? lift : 0.5 + 0.3 * lift;
    for (const i of [2, 3]) {
      const sd = i === 2 ? 1 : -1, hx = G.hip[0];
      const hang = [hx + 0.6 + 3.2 * tuck, hipY - 0.92 * G.Lh + 2.6 * tuck, sd * Math.abs(J[i][3][2])];
      free(i, hang, 0.35 + 0.3 * tuck, 0.5);
    }
    gait.tail.lift = (gait.tail.lift || 0) * (1 - 0.8 * e) - 0.3 * e;
    gait.tail.sway = 0.25 * Math.sin(T * 2.4) * e;
    // la tête : le regard sur la barre ; en haut de la traction, le menton passe au-dessus et il regarde loin devant
    o.lookAt = kind === 'traction' ? [barM[0] + 20, barM[1] + 4 * lift, barM[2]] : [barM[0] + 24, barM[1] + 6, barM[2]];
    o.lookW = 0.8 * e;
    o.headAdd = kind === 'traction' ? [0.25 * lift, 0, 0] : [-0.1 * (1 - lift), 0, 0];
    o.ears = { back: 0.3 + 0.35 * lift, out: 0.1, turn: 0 };          // l'effort : oreilles en arrière
    o.squint = 0.35 * lift; o.alert = 0.5;
    return o;
  }

  /* ---- le griffoir palmier ---- */
  // il va se placer devant le tronc (côté pièce, jamais entre le tronc et le mur), se dresse, pose ses pattes avant
  // sur la corde et tire vers le bas, une patte après l'autre, griffes sorties ; puis il redescend
  function updateClaws(dt, cat, o) {
    const k = cat.kit, c = trunkW(12), toPost = yawTo(k, c[0], c[2]);
    o.lock = true; cat.sitTarget = 0;
    if (!st.home) {
      const cl = trunkAt(12), p = toL(k.x, 0, k.z);
      let vx = p[0] - cl[0], vz = p[2] - cl[2], l = Math.hypot(vx, vz) || 1; vx /= l; vz /= l;
      if (vz > -0.4) { vx = vx >= 0 ? 0.78 : -0.78; vz = -0.62; }
      const h = toW(cl[0] + vx * CLAW.dist, 0, cl[2] + vz * CLAW.dist);
      st.home = { x: h[0], z: h[2] };
    }
    switch (st.phase) {
      case 'toPost': {
        o.drive = walkTo(k, st.home.x, st.home.z, 34, 1.0);
        if ((!o.drive && k.speed < 5) || st.t > 8) go('face');
        break;
      }
      case 'face': { settle(k, st.home.x, st.home.z, toPost, dt, 7); if (Math.abs(wrap(toPost - k.yaw)) < 0.06 || st.t > 1) go('rise'); break; }
      case 'rise': case 'scratch': {                                // dressé, il se rapproche un peu du tronc (le poitrail ne dépasse plus)
        const u = st.phase === 'rise' ? smooth(st.t / 0.55) : 1, ux = k.x - c[0], uz = k.z - c[2], l = Math.hypot(ux, uz) || 1;
        const D = lerp(CLAW.dist, CLAW.near, u), hx = c[0] + ux / l * D, hz = c[2] + uz / l * D;
        settle(k, hx, hz, toPost, dt, 7);
        if (st.phase === 'rise' && st.t > 0.55) go('scratch');
        if (st.phase === 'scratch' && st.t > 4.2) go('drop');
        break;
      }
      case 'drop': { if (st.t > 0.6) go('done'); break; }
    }
  }
  function clawPose(gait, Ac, J, o, s) {
    const k = Ac.kit, T = st.t, ph = st.phase;
    const e = ph === 'rise' ? smooth(T / 0.5) : ph === 'drop' ? 1 - smooth(T / 0.5) : ph === 'scratch' ? 1 : 0;
    if (e <= 0) return o;
    const scr = ph === 'scratch';
    o.rear = 0.62 * e; o.alert = 0;                                // penché vers le tronc, tout étiré
    o.lookAt = toM(k, trunkW(CLAW.yHi + 4), s); o.lookW = 0.5 * e;
    o.ears = { back: 0.28 * e, out: 0.18 * e, turn: 0 };          // les oreilles un peu en arrière : il y met de la force
    o.squint = 0.6 * e;                                              // les yeux mi-clos, le plaisir de griffer
    gait.tail.lift = lerp(gait.tail.lift || 0, 1.3, e);              // la queue dressée
    gait.tail.flick = 0.3 * Math.sin(T * 6.5) * e;
    for (const i of [0, 1]) {
      const side = i === 0 ? 1 : -1, ph2 = scr ? (T / CLAW.stroke + (i ? 0.5 : 0)) % 1 : 0;
      // la patte appuie et descend le long de la corde (70 % du coup), puis remonte en s'écartant un peu du tronc
      const down = ph2 < 0.7, u = down ? smooth(ph2 / 0.7) : smooth((ph2 - 0.7) / 0.3);
      const yW = scr ? (down ? lerp(CLAW.yHi, CLAW.yLo, u) : lerp(CLAW.yLo, CLAW.yHi, u)) : lerp(CLAW.yLo, CLAW.yHi, 0.5 + 0.2 * side);
      const cm = toM(k, trunkW(yW), s), away = scr && !down ? 1.1 * Math.sin(Math.PI * u) : 0;
      const tg = [cm[0] - (CLAW.r / s) * 0.92 - away, cm[1], cm[2] + side * 1.55];
      const f = gait.feet[i], r = J[i][3];
      f.dx = (tg[0] - r[0]) * e; f.dy = (tg[1] - r[1]) * e; f.dz = (tg[2] - r[2]) * e;
      f.planted = 0; f.free = true; f.curl = scr && down ? 1.35 : 0.7; f.wrist = -0.25;
      if (scr && down) gait.body.roll += side * 0.05 * Math.sin(Math.PI * u);   // l'épaule suit la patte qui tire
    }
    if (scr) gait.body.y += 0.3 * Math.sin(T / CLAW.stroke * TAU * 2);         // chaque coup tire un peu le corps vers le bas
    return o;
  }

  /* ---- le panier du berger ---- */
  // il va devant l'entrée, monte sur le coussin, tourne deux fois sur lui-même, puis se couche en sphinx ;
  // au bout d'un moment il pose la tête sur ses pattes et s'endort (souffle lent, yeux fermés). Une touche le relève.
  function updatePanier(dt, dog, o) {
    const k = dog.kit;
    pn.t += dt; pn.time += dt; o.lock = true; dog.sitTarget = 0; o.inBasket = pn.phase !== 'toBasket';
    switch (pn.phase) {
      case 'toBasket': {
        o.drive = walkTo(k, BED.ex, BED.ez, 46, 3.0);
        if ((!o.drive && k.speed < 8) || pn.t > 10) pgo('enter');
        break;
      }
      case 'enter': {
        o.drive = walkTo(k, BED.x, BED.z, 20, 1.5);
        if ((!o.drive && k.speed < 6) || pn.t > 4) { pn.th = Math.atan2(k.z - BED.z, k.x - BED.x); pgo('circle'); }
        break;
      }
      case 'circle': {                                               // deux tours sur lui-même, sur un petit cercle
        pn.th += dt * 2.7;
        const R = 3.2, px = BED.x + Math.cos(pn.th + 0.7) * R, pz = BED.z + Math.sin(pn.th + 0.7) * R;
        o.drive = walkTo(k, px, pz, 15, 0.3);
        if (pn.t > 2.6) pgo('settle');
        break;
      }
      case 'settle': { if (settle(k, BED.x, BED.z, BED.yaw, dt, 6) || pn.t > 0.9) pgo('lie'); break; }
      case 'lie': { settle(k, BED.x, BED.z, BED.yaw, dt, 4); if (pn.t > 1.4) pgo('rest'); break; }
      case 'rest': break;
      case 'getUp': { if (pn.t > 1.0) leavePanier(); break; }
    }
  }
  function panierPose(gait, Ac, J, o) {
    const T = pn.t, ph = pn.phase;
    const e = ph === 'lie' ? smooth(T / 1.3) : ph === 'rest' ? 1 : ph === 'getUp' ? 1 - smooth(T / 0.9) : 0;
    if (e <= 0) return o;
    // il garde la tête levée un moment, puis la pose sur ses pattes et s'endort
    const z = ph === 'rest' ? smooth((T - 2.5) / 2.5) : ph === 'getUp' ? 1 - smooth(T / 0.4) : 0;
    const breath = Math.sin(pn.time * TAU * lerp(0.42, 0.26, z));
    gait.body.y -= 11.5 * e;                                         // il se couche : le ventre s'arrête sur le coussin (contact)
    gait.body.pitch = lerp(gait.body.pitch, 0.03, e); gait.body.roll *= 1 - e; gait.body.yaw = (gait.body.yaw || 0) * (1 - e);
    gait.body.flex = lerp(gait.body.flex || 0, 0.2 + 0.14 * breath, e);   // le dos se soulève à chaque respiration
    gait.head.pitch *= 1 - e; gait.head.yaw *= 1 - e; gait.head.roll *= 1 - e;
    gait.tail.lift = (gait.tail.lift || 0) * (1 - 0.92 * e); gait.tail.sway = (gait.tail.sway || 0) * (1 - 0.85 * e * (0.4 + 0.6 * z));
    const lift = (i, t, curl, ab) => {
      const f = gait.feet[i], r = J[i][3];
      f.dx = (t[0] - r[0]) * e; f.dy = (t[1] - r[1]) * e; f.dz = (t[2] - r[2]) * e;
      f.planted = 0; f.free = true; f.curl = curl * e; f.wrist = 0; f.abMax = ab;
    };
    // pattes avant allongées devant lui, pattes arrière repliées sur le côté, le jarret à plat
    lift(0, [16.2, 0.9, 2.5], 0.2, 0.45); lift(1, [15.2, 0.9, -2.9], 0.2, 0.45);
    lift(2, [-2.8, 1.0, 7.0], 0.5, 0.75); lift(3, [-3.6, 1.0, -6.6], 0.5, 0.75);
    o.neckAdd = (-0.22 - 0.85 * z) * e;
    o.headAdd = [(0.55 * z) * e, 0.12 * z * e, 0.08 * z * e];
    o.squint = Math.max(z, ph === 'rest' ? 0.25 : 0);
    o.ears = { back: (0.2 + 0.25 * z) * e, out: (0.15 + 0.3 * z) * e, turn: 0 };
    o.alert = 0; o.lookW = 0;
    return o;
  }
  function panierCam() {
    const ph = pn.phase;
    if (!['circle', 'settle', 'lie', 'rest', 'getUp'].includes(ph)) return null;
    const d = dirW(0.5, 0, 0.87), rest = ph === 'rest' || ph === 'getUp';
    return { tgt: [BASKET_W[0], rest ? 8 : 12, BASKET_W[2]], az: Math.atan2(d[0], d[2]), el: rest ? 0.4 : 0.3, dist: rest ? 100 : 125 };
  }

  /* ---------- la pose (animateur) ---------- */
  // gait : allure à modifier ; Ac : l'animal ; J : places de repos des pattes. Renvoie les options de l'animateur.
  function pose(gait, Ac, J) {
    if (!busyFor(Ac) || Ac === H) return null;
    const o = { wiggle: 0, rear: 0, lookAt: null, lookW: 0 }, s = Ac.sp.size || 1, k = Ac.kit;
    if (pn.on && Ac === pn.A) return panierPose(gait, Ac, J, o);
    if (st.kind === 'griffes') return clawPose(gait, Ac, J, o, s);
    if (st.kind === 'souris' && st.pp) {
      const T = toys.mouse, tm = toM(k, [T.p[0], T.p[1] + 1, T.p[2]], s);
      Ac.toyVM = toM({ x: 0, z: 0, y: 0, yaw: k.yaw }, T.v, s);
      return playPose(st.pp, gait, Ac, tm, J, o);
    }
    if (st.kind === 'corde') { const T = toys.rope; if (!T.held) { o.lookAt = toM(k, T.p, s); o.lookW = 0.8; } o.alert = 1; return o; }
    if (st.kind === 'calinChat') { if (st.phase === 'cuddle') o.ears = { back: 0.15, out: 0.25, turn: 0 }; return o; }
    if (st.kind === 'calinChien') { if (st.phase === 'hug') o.ears = { back: 0.5, out: 0.2, turn: 0 }; return o; }
    if (st.kind === 'promenade') { if (st.phase === 'call') o.alert = 1; return o; }
    if (st.kind === 'boxe') return boxPose(gait, Ac, J, o, s);
    if (st.kind === 'traction' || st.kind === 'dips') return agresPose(gait, Ac, J, o, s);
    if (st.kind === 'jeu') return jeuPose(gait, Ac, J, o, s);
    return o;
  }
  function boxPose(gait, Ac, J, o, s) {
    const k = Ac.kit, S = BOX[st.who], e = st.phase === 'rise' ? smooth(st.t / 0.7) : st.phase === 'drop' ? 1 - smooth(st.t / 0.5) : st.phase === 'box' ? 1 : 0;
    if (e <= 0) return o;
    o.rear = 0.95 * e; o.alert = 1;
    const c = bagAt(S.yHit);
    o.lookAt = toM(k, c, s); o.lookW = 0.9;
    // jeu de jambes : il sautille sur ses pattes arrière, se balance d'un côté à l'autre
    const T = st.t, hopF = st.combo ? 2.2 : 1.7, bounce = Math.abs(Math.sin(T * TAU * hopF));
    gait.body.y += (1.2 * bounce - 0.3) * e * (st.who === 'cat' ? 1 : 1.6);
    gait.body.roll += 0.08 * Math.sin(T * TAU * 0.85) * e;
    gait.tail.lift = (gait.tail.lift || 0) * (1 - 0.6 * e);
    gait.tail.flick = 0.35 * Math.sin(T * 5);
    const lift = (i, target, curl) => {
      const f = gait.feet[i], r = J[i][3];
      f.dx = target[0] - r[0]; f.dy = target[1] - r[1]; f.dz = target[2] - r[2];
      f.planted = 0; f.free = true; f.curl = curl; f.wrist = -0.4;
    };
    const cm = toM(k, c, s);                                         // le sac, dans le repère de l'animal (avant x, haut y, côté z)
    // la patte s'arrête à la surface du cuir (rayon du sac + celui de la patte), où qu'elle frappe autour de lui
    const R = BAG.r / s + (st.who === 'cat' ? 1.0 : 1.5), surf = (zo, yo = 0) => [cm[0] - Math.sqrt(Math.max(0, R * R - zo * zo)), cm[1] + yo, cm[2] + zo];
    const g0 = S.guard;
    let yaw = 0;
    for (const i of [0, 1]) {
      const side = i === 0 ? 1 : -1;
      const guard = [g0[0], g0[1] + 0.5 * Math.sin(T * TAU * hopF + i * 1.3), side * g0[2]];
      let tg = guard;
      if (st.phase === 'box' && st.combo) {
        const p = st.combo[st.ci], mine = (armOf() > 0) === (i === 0);
        if (mine) {
          // armé (la patte recule un peu), détente qui accélère jusqu'au sac, appui à l'impact, puis retour en garde
          const u = clamp(st.pt / PUNCH_T[p], 0, 1);
          const out = u < 0.18 ? -0.12 * smooth(u / 0.18) : u < 0.5 ? -0.12 + 1.12 * Math.pow((u - 0.18) / 0.32, 1.6) : u < 0.62 ? 1 : 1 - smooth((u - 0.62) / 0.38);
          let hit = surf(side * 0.8);
          if (p === 'h') hit = surf(side * R * 0.55, 0.6);           // le crochet arrive par le côté du sac
          if (p === 'u') hit = surf(side * 0.6, 2.2);                // l'uppercut, de bas en haut
          // le trajet : le crochet part large sur le côté, l'uppercut descend d'abord sous la garde
          const mid = p === 'h' ? [guard[0] + 1.5, guard[1] + 0.8, side * (g0[2] + 5.5)] : p === 'u' ? [guard[0] + 1.0, guard[1] - 5.0, side * g0[2]] : null;
          if (mid && u < 0.5) {
            const a = smooth(u / 0.5);
            tg = a < 0.5 ? guard.map((v, kk) => lerp(v, mid[kk], a / 0.5)) : mid.map((v, kk) => lerp(v, hit[kk], (a - 0.5) / 0.5));
          } else tg = guard.map((v, kk) => lerp(v, hit[kk], out));
          if (u < 0.18) tg = [tg[0] - 0.9 * smooth(u / 0.18), tg[1], tg[2]];
          // le corps suit le coup : il tourne l'épaule (direct du bras arrière, crochet)
          const tw = (p === 'c' ? 0.26 : p === 'h' ? 0.34 : p === 'u' ? 0.12 : 0.09) * (u < 0.18 ? -0.4 * smooth(u / 0.18) : Math.sin(Math.PI * clamp((u - 0.1) / 0.9, 0, 1)));
          yaw -= side * tw;
          gait.body.roll += side * 0.07 * Math.sin(Math.PI * u);
          if (p === 'u') gait.body.y += 0.8 * Math.sin(Math.PI * u) * (st.who === 'cat' ? 1 : 1.6);
        } else tg = [guard[0] - 0.4, guard[1] + 0.6, guard[2]];   // l'autre patte reste en garde, près du menton
      }
      const flk = smooth(st.flinch || 0);                              // sous la riposte : les deux pattes devant le museau
      if (flk > 0.01) tg = tg.map((v, kk) => lerp(v, [g0[0] + 1.2, g0[1] + 2.6, side * g0[2] * 0.45][kk], flk));
      lift(i, tg.map((v, kk) => lerp(J[i][3][kk], v, e)), 0.95);
    }
    gait.body.yaw = (gait.body.yaw || 0) + yaw * e;
    const lg = smooth(st.lunge || 0);                                 // à l'impact : le poids passe dans le coup, la tête rentre
    const fl = smooth(st.flinch || 0) * e;                            // la riposte du boss : il rentre la tête, ferme les yeux, se protège
    gait.body.pitch += 0.12 * lg * e - 0.16 * fl; gait.body.y -= (0.6 * lg * e + 0.9 * fl) * (st.who === 'cat' ? 1 : 1.6);
    o.headAdd = [-0.12 * lg - 0.3 * fl, 0, 0.08 * fl];
    o.ears = { back: 0.35 + 0.25 * lg + 0.6 * fl, out: 0.1 + 0.3 * fl, turn: 0 };   // oreilles en arrière : concentré (à plat sous la riposte)
    if (fl > 0.01) o.squint = 0.95 * fl;
    return o;
  }

  // la caméra de la boxe : de côté si possible, sinon de trois quarts ; on choisit le premier angle que ni un tronc ni un poteau ne cache
  const camBlock = (tgt, ex, ez, dist) => {
    let worst = 1e9;
    for (const T of TREES) {
      const dx = T.x - tgt[0], dz = T.z - tgt[2], u = clamp(dx * ex + dz * ez, 0, dist + 12);
      worst = Math.min(worst, Math.hypot(dx - ex * u, dz - ez * u) - 13 * T.k);
    }
    for (const S of BAG_SOLIDS) { const dx = S.x - tgt[0], dz = S.z - tgt[2], u = clamp(dx * ex + dz * ez, 0, dist); if (u > 8) worst = Math.min(worst, Math.hypot(dx - ex * u, dz - ez * u) - 3); }
    return worst;
  };
  function boxCam() {
    // la caméra reste du même côté de l'animal (de côté, un peu derrière lui) même quand il tourne autour du sac ;
    // on change d'angle seulement si un arbre ou le poteau se met entre elle et lui
    const big = bag.bossK > 0.3;                                     // le boss souris est bien plus haut que le sac : on recule et on monte
    const k = A.kit, f = fwd(k.yaw), r = right(k.yaw), dist = (st.who === 'cat' ? 92 : 150) * (big ? 1.3 : 1);
    const mid = [(k.x + BAG.x) / 2, (st.who === 'cat' ? 11 : 24) + (big ? 15 : 0), (k.z + BAG.z) / 2];
    const dirOf = ([a, b]) => { const ex = r[0] * a + f[0] * b, ez = r[1] * a + f[1] * b, l = Math.hypot(ex, ez); return [ex / l, ez / l]; };
    const blocked = ab => { const d = dirOf(ab); return camBlock(mid, d[0], d[1], dist); };
    if (!st.camAB || st.phase === 'face' || (st.t - (st.camPick || 0) > 1.5 && blocked(st.camAB) <= 0)) {
      let best = null, bc = -1e9;
      for (const ab of [[0.95, -0.35], [-0.95, -0.35], [0.8, -0.6], [-0.8, -0.6], [0.6, -0.8], [-0.6, -0.8], [0.35, -0.94], [-0.35, -0.94]]) {
        const c = blocked(ab);
        if (c > 0) { best = ab; break; }
        if (c > bc) { best = ab; bc = c; }
      }
      st.camAB = best; st.camPick = st.t;
    }
    const d = dirOf(st.camAB);
    return { tgt: mid, az: Math.atan2(d[0], d[1]), el: big ? 0.26 : 0.14, dist };
  }

  // où regarde la caméra pendant une scène (ou null : elle suit le personnage)
  function camOf(Ac) {
    if (pn.on && (Ac === pn.A || (Ac === undefined && !busy()))) return pn.camFree ? null : panierCam();
    if (!busy() || st.camFree) return null;
    if (st.kind === 'griffes' && st.phase !== 'toPost') {           // de trois quarts, côté pièce, à hauteur de chat
      const k = A.kit, f = fwd(k.yaw), r = right(k.yaw), c = trunkW(12), mid = [(k.x + c[0]) / 2, 11, (k.z + c[2]) / 2];
      if (!st.camDir) { const toRoom = dirW(0, 0, -1), sg = r[0] * toRoom[0] + r[1] * toRoom[2] >= 0 ? 1 : -1; st.camDir = [sg * r[0] * 0.78 - f[0] * 0.62, sg * r[1] * 0.78 - f[1] * 0.62]; }
      return { tgt: mid, az: Math.atan2(st.camDir[0], st.camDir[1]), el: 0.15, dist: 82 };
    }
    if (st.kind === 'boxe' && ['face', 'rise', 'box', 'drop'].includes(st.phase)) return boxCam();
    if ((st.kind === 'traction' || st.kind === 'dips') && st.phase !== 'toBar') {   // de trois quarts, un peu en contrebas : on voit l'effort
      const w = st.who, P = agSpots(w, st.kind, A.sp.size || 1), sc = w === 'cat' ? 1 : 1.7;
      const d = [0.64, st.kind === 'traction' ? -0.77 : 0.77];       // de face, un peu de côté
      return { tgt: [P.bar[0] - 3 * sc, P.bar[1] * 0.62, P.bar[2]], az: Math.atan2(d[0], d[1]), el: 0.1, dist: 70 * sc + 20 };
    }
    if (st.kind === 'calinChat' && ['lift', 'cuddle', 'lower'].includes(st.phase)) {
      const k = H.kit, f = fwd(k.yaw), r = right(k.yaw);
      return { tgt: [k.x + f[0] * 8, 62, k.z + f[1] * 8], az: Math.atan2(f[0] * 0.85 + r[0] * 0.5, f[1] * 0.85 + r[1] * 0.5), el: 0.1, dist: 115 };
    }
    if (st.kind === 'calinChien' && ['kneel', 'hug', 'release'].includes(st.phase)) {
      const k = A.kit, f = fwd(k.yaw), r = right(k.yaw);
      return { tgt: [k.x + f[0] * 14, 34, k.z + f[1] * 14], az: Math.atan2(r[0] * 0.95 + f[0] * 0.3, r[1] * 0.95 + f[1] * 0.3), el: 0.12, dist: 140 };
    }
    if (st.kind === 'souris' && st.phase !== 'toToy') {             // de côté, à hauteur de chat : on voit la souris et les coups de patte
      const k = A.kit, T = toys.mouse, mid = [(k.x * 0.6 + T.p[0] * 0.4), 6, (k.z * 0.6 + T.p[2] * 0.4)];
      if (!st.camDir) { const f = fwd(k.yaw), r = right(k.yaw); st.camDir = [r[0] * 0.85 - f[0] * 0.5, r[1] * 0.85 - f[1] * 0.5]; }
      return { tgt: mid, az: Math.atan2(st.camDir[0], st.camDir[1]), el: 0.2, dist: 78 };
    }
    if (st.kind === 'promenade' && (['take', 'call', 'clip'].includes(st.phase) || (st.phase === 'toHook' && Math.hypot(H.kit.x - HOOK_STAND.x, H.kit.z - HOOK_STAND.z) < 90))) {   // de côté, depuis le salon : la main, le crochet, puis le collier
      // la caméra regarde le mur du crochet de côté, depuis l'ouverture du salon côté jardin (le fauteuil est de l'autre côté)
      const k = H.kit, f = fwd(k.yaw), kd = A.kit, dir = [0.6, 0.8];
      const tgt = st.phase === 'take' || st.phase === 'toHook' ? [k.x + f[0] * 8, 46, k.z + f[1] * 8] : [k.x * 0.55 + kd.x * 0.45, 28, k.z * 0.55 + kd.z * 0.45];
      return { tgt, az: Math.atan2(dir[0], dir[1]), el: 0.14, dist: st.phase === 'take' || st.phase === 'toHook' ? 165 : 160 };
    }
    if (st.kind === 'jeu' && st.phase !== 'meet') {               // de côté : les deux en entier ; pendant les courses, tout le rond
      const kc = A.kit, kd = B.kit;
      if (!st.camDir) st.camDir = [st.u[1], -st.u[0]];
      if (st.phase === 'chase' || st.phase === 'chase2') return { tgt: [st.c[0], 10, st.c[1]], az: Math.atan2(st.camDir[0], st.camDir[1]), el: 0.42, dist: PLAY.R * 3.3 };
      // de côté par rapport à la ligne qui les joint (choisie au début de chaque moment, du côté où était déjà la caméra)
      const d = Math.hypot(kd.x - kc.x, kd.z - kc.z) || 1;
      if (st.camPh !== st.phase) {
        st.camPh = st.phase;
        const n = [(kd.z - kc.z) / d, -(kd.x - kc.x) / d], sg = n[0] * st.camDir[0] + n[1] * st.camDir[1] >= 0 ? 1 : -1;
        st.camDir = [n[0] * sg, n[1] * sg];
      }
      return { tgt: [(kc.x + kd.x) / 2, 12, (kc.z + kd.z) / 2], az: Math.atan2(st.camDir[0], st.camDir[1]), el: 0.16, dist: clamp(60 + d * 2.2, 140, 240) };
    }
    if (st.kind === 'corde' && ['grab', 'shake', 'toss'].includes(st.phase)) {
      const k = A.kit, f = fwd(k.yaw), r = right(k.yaw);
      return { tgt: [k.x + f[0] * 10, 16, k.z + f[1] * 10], az: Math.atan2(r[0] * 0.9 + f[0] * 0.45, r[1] * 0.9 + f[1] * 0.45), el: 0.16, dist: 115 };
    }
    return null;
  }

  // raccourcis de l'aide (« Aller directement à ») : où poser le personnage pour que F propose la scène
  function spotFor(what, actors) {
    const { cat, dog, human } = actors;
    if (what === 'souris' || what === 'corde') {
      const T = what === 'souris' ? toys.mouse : toys.rope;
      T.held = false; T.p = (what === 'souris' ? TOY_START.mouse : TOY_START.rope).slice(); T.v = [0, 0, 0];
      const d = what === 'souris' ? 30 : 42;
      if (what === 'corde') return { A: dog, x: T.p[0] - d, z: T.p[2], yaw: 0 };      // côté pièce (loin du panier)
      return { A: cat, x: T.p[0] + d, z: T.p[2], yaw: Math.PI };
    }
    if (what === 'promenade') return { A: human, x: HOOK_STAND.x, z: HOOK_STAND.z + 6, yaw: HOOK_STAND.yaw };
    if (what === 'griffes') { const p = toW(PALM.x - 6, 0, PALM.z - 34); return { A: cat, x: p[0], z: p[2], yaw: yawOf(0, 1) }; }
    if (what === 'panier') { leavePanier(); const p = toW(BASKET.x + 36, 0, BASKET.z + 22); return { A: dog, x: p[0], z: p[2], yaw: yawOf(-0.85, -0.5) }; }   // à côté du panier (loin de la gamelle d'eau)
    if (what === 'tractionChat' || what === 'tractionChien' || what === 'dipsChat' || what === 'dipsChien') {
      const B = what.endsWith('Chat') ? cat : dog, wk = B === cat ? 'cat' : 'dog';
      const p = what.startsWith('traction') ? [PULL.x - 45, PULL.zc[wk]] : [DIP.x - DIP.len[wk] - 40, DIP.zc[wk]];
      return { A: B, x: p[0], z: p[1], yaw: 0 };
    }
    if (what === 'boxeChat' || what === 'boxeChien') return { A: what === 'boxeChat' ? cat : dog, x: BAG.x + 6, z: BAG.z + 50, yaw: Math.PI / 2 };
    if (what === 'jeu') {                                           // sur la pelouse dégagée devant le salon, face à face
      const k = dog.kit, p = [300, 120];
      Object.assign(k, { x: p[0] + 34, z: p[1], y: 0, vy: 0, ground: true, air: 0, speed: 0, yaw: Math.PI, dx: -1, dz: 0, sit: 0, crouch: 0 });
      dog.sitTarget = 0; dog.hop = null;
      return { A: cat, x: p[0] - 26, z: p[1], yaw: 0 };
    }
    if (what === 'calinChat' || what === 'calinChien') {
      // l'animal attend sur la pelouse, devant le salon (rien autour : ni fauteuil, ni gamelle), l'humain face à lui
      const B = what === 'calinChat' ? cat : dog, p = what === 'calinChat' ? [20, 30] : [20, -40], k = B.kit;
      Object.assign(k, { x: p[0], z: p[1], y: 0, vy: 0, ground: true, air: 0, speed: 0, yaw: 0, dx: 1, dz: 0, sit: 0, crouch: 0 });
      B.sitTarget = 0; B.hop = null;
      const d = what === 'calinChat' ? 24 : 32;
      return { A: human, x: p[0] + d, z: p[1], yaw: Math.PI };
    }
    return null;
  }

  return {
    st, toys, bag, fx, bagBlock, toyBump, leash, hearts, events, update, pose, start, leave, detach, near, busy, busyFor, walking, camOf, spotFor, bagAt, punch, setBoss, riposte, bossKO,
    panier: pn, wake, leavePanier, stOf: Ac => (pn.on && Ac === pn.A ? pn : st),
    get cinematic() { return !!camOf(); },
  };
}

/* ---------- Les maillages (main.js les dessine) ---------- */
// la souris en feutre : corps gris (repère du jouet : devant x, haut y), oreilles, nez et queue roses
const mouseBody = (x, y, z) => {
  const ex = (x - 0.1) / (x > 0 ? 2.6 : 2.2), ey = (y - 1.25) / 1.25, ez = z / 1.35;
  return (Math.hypot(ex, ey, ez) - 1) * 1.2;
};
const mousePink = (x, y, z) => {
  let d = Math.hypot(x - 2.65, y - 1.15, z) - 0.38;                                     // le nez
  for (const s of [-1, 1]) d = Math.min(d, Math.max(Math.hypot(x - 1.0, y - 2.35, z - s * 0.85) - 0.72, Math.abs(x - 1.05 + 0.25 * (y - 2.35)) - 0.12));   // les oreilles
  const tail = [[-2.1, 0.75, 0], [-3.6, 0.35, 0.7], [-5.2, 0.25, -0.2], [-6.6, 0.25, 0.8], [-7.6, 0.3, 0.3]];
  for (let i = 0; i < tail.length - 1; i++) d = Math.min(d, capsule(x, y, z, tail[i], tail[i + 1], 0.24 - i * 0.03));
  return d;
};
// la corde à nœuds : torsadée, deux gros nœuds bleus, les bouts effilochés
const ROPE = { L: 7.2, knot: 5.2, r: 0.85, y: 1.6 };
const ropeBody = (x, y, z) => {
  const a = Math.atan2(z, y - ROPE.y), tw = 0.1 * Math.sin(3 * a + x * 2.4);
  let d = capsule(x, y, z, [-ROPE.L, ROPE.y, 0], [ROPE.L, ROPE.y, 0], ROPE.r) - tw;
  for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {                                // les franges au bout
    const an = i / 5 * TAU + s, e = [s * (ROPE.L + 2.4), ROPE.y + 0.7 * Math.sin(an), 0.7 * Math.cos(an)];
    d = Math.min(d, capsule(x, y, z, [s * ROPE.L, ROPE.y + 0.3 * Math.sin(an), 0.3 * Math.cos(an)], e, 0.22));
  }
  return d;
};
const ropeKnots = (x, y, z) => {
  let d = 1e9;
  for (const s of [-1, 1]) {
    const a = Math.atan2(z, y - ROPE.y), bump = 0.18 * Math.sin(4 * a + 3 * x);
    d = Math.min(d, (Math.hypot((x - s * ROPE.knot) / 1.15, y - ROPE.y, z) - 1.55) - bump);
  }
  return d;
};
// le sac : repère du piton (origine au piton, l'axe du sac vers le bas) ; cuir rouge, sangles et anneaux noirs, chaîne d'acier
const BAG_LOC = { top: -(BAG.pivot - BAG.top), bot: -(BAG.pivot - BAG.bot) };
const bagBody = (x, y, z) => cylY(x, y, z, 0, 0, BAG.r, BAG_LOC.bot, BAG_LOC.top, 2.6);
const bagBlack = (x, y, z) => {
  let d = Math.max(cylY(x, y, z, 0, 0, BAG.r + 0.2, BAG_LOC.top - 5.5, BAG_LOC.top - 3.2, 0.4), -cylY(x, y, z, 0, 0, BAG.r - 1, BAG_LOC.bot, BAG_LOC.top, 0.1));
  d = Math.min(d, Math.max(cylY(x, y, z, 0, 0, BAG.r + 0.2, BAG_LOC.bot + 3.2, BAG_LOC.bot + 5.4, 0.4), -cylY(x, y, z, 0, 0, BAG.r - 1, BAG_LOC.bot, BAG_LOC.top, 0.1)));
  d = Math.min(d, cylY(x, y, z, 0, 0, 3.6, BAG_LOC.top - 0.2, BAG_LOC.top + 0.9, 0.5));          // le couvercle
  for (let i = 0; i < 4; i++) {                                                           // quatre sangles jusqu'à l'anneau
    const a = i / 4 * TAU + 0.4;
    d = Math.min(d, capsule(x, y, z, [0, BAG_LOC.top + 6.5, 0], [Math.cos(a) * 3.3, BAG_LOC.top + 0.6, Math.sin(a) * 3.3], 0.28));
  }
  return d;
};
const bagChain = (x, y, z) => {
  let d = Math.hypot(Math.hypot(x, y - (BAG_LOC.top + 6.5)) - 0.9, z) - 0.28;               // l'anneau
  for (let i = 0; i < 4; i++) {                                                           // les maillons, alternés
    const cy = -1.6 - i * 2.0, q = i % 2 ? [z, y - cy, x] : [x, y - cy, z];
    d = Math.min(d, Math.hypot(Math.hypot(q[0], Math.max(Math.abs(q[1]) - 0.55, 0)) - 0.55, q[2]) - 0.2);
  }
  return d;
};
// la potence de bois (repère monde), plantée dans la clairière : un poteau d'un seul côté, un bras au-dessus du sac
// (l'autre côté reste dégagé : on voit bien la boxe)
const standWood = (x, y, z) => {
  const X = BAG.x, Z = BAG.z, PX = X - BAG.postDx, top = BAG.pivot + 4.6;
  let d = rbox(x, y, z, PX - 1.8, PX + 1.8, 0, top, Z - 1.8, Z + 1.8, 0.4);                                  // le poteau
  d = Math.min(d, rbox(x, y, z, PX - 13, PX + 13, 0, 2.6, Z - 1.9, Z + 1.9, 0.5), rbox(x, y, z, PX - 1.9, PX + 1.9, 0, 2.6, Z - 13, Z + 13, 0.5));   // le pied en croix
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) d = Math.min(d, capsule(x, y, z, [PX + a * 10.5, 1.8, Z + b * 10.5], [PX + a * 1.4, 17, Z + b * 1.4], 0.95));   // jambes de force
  d = smin(d, rbox(x, y, z, PX - 1.8, X + 4.5, BAG.pivot + 0.4, top, Z - 1.8, Z + 1.8, 0.5), 0.6);             // le bras
  d = Math.min(d, capsule(x, y, z, [PX + 0.8, BAG.pivot - 13, Z], [PX + 14, BAG.pivot + 1.2, Z], 0.95));      // l'équerre
  return d;
};
const standMetal = (x, y, z) => Math.hypot(Math.hypot(y - (BAG.pivot - 0.4), z - BAG.z) - 0.85, x - BAG.x) - 0.3;     // le piton sous la traverse
// le crochet de la laisse (repère du salon, mur de gauche) et la laisse enroulée qui y pend
const hookMetal = (x, y, z) => {
  const [, hy, hz] = HOOK_L, W = HOOK_WALL, o = d => W + d;          // o(d) : à d du mur, vers la pièce
  let d = rbox(x, y, z, o(-0.2), o(1.0), hy - 3, hy + 3, hz - 1.4, hz + 1.4, 0.3);
  d = Math.min(d, capsule(x, y, z, [o(0.7), hy, hz], [o(4.4), hy - 0.4, hz], 0.32), capsule(x, y, z, [o(4.4), hy - 0.4, hz], [o(5.0), hy + 1.4, hz], 0.3));
  return d;
};
const leashCoil = (x, y, z) => {
  const [, hy, hz] = HOOK_L, W = HOOK_WALL, o = d => W + d;
  let d = 1e9;
  for (const [cx, cy, cz, R] of [[o(3.8), hy - 8.2, hz, 8.0], [o(3.0), hy - 9.0, hz + 0.9, 7.4], [o(4.4), hy - 7.6, hz - 0.8, 8.3]]) {
    d = Math.min(d, Math.hypot(Math.hypot(y - cy, z - cz) - R, x - cx) - 0.42);
  }
  d = Math.min(d, capsule(x, y, z, [o(4.0), hy - 16, hz + 0.5], [o(4.2), hy - 21, hz + 0.4], 0.5));   // le mousqueton qui pend
  return d;
};
// un cœur (dessiné face à la caméra pendant les câlins) : rayon ≈ 1
const heartSdf = (x, y, z) => {
  const px = Math.abs(x) / 1.1, py = (y + 0.95) / 1.1;
  let d2;
  if (py + px > 1) d2 = Math.hypot(px - 0.25, py - 0.75) - Math.SQRT2 / 4;
  else d2 = Math.sqrt(Math.min((px) ** 2 + (py - 1) ** 2, (px - 0.5 * Math.max(px + py, 0)) ** 2 + (py - 0.5 * Math.max(px + py, 0)) ** 2)) * Math.sign(px - py);
  d2 *= 1.1;
  const dz = Math.abs(z) - 0.12;
  return Math.hypot(Math.max(d2, 0), Math.max(dz, 0)) + Math.min(Math.max(d2, dz), 0) - 0.16;
};

// les agrès : poteaux de bois sur des pieds en croix, barres d'acier, et des poignées de cuir aux barres parallèles
const pullWood = (x, y, z) => {
  let d = 1e9;
  for (const i of [-2, 0, 2]) {
    const pz = PULL.z + i * PULL.half;
    d = Math.min(d, rbox(x, y, z, PULL.x - 1.4, PULL.x + 1.4, 0, PULL.y.dog + 3.2, pz - 1.4, pz + 1.4, 0.35));
    d = Math.min(d, rbox(x, y, z, PULL.x - 9, PULL.x + 9, 0, 1.8, pz - 1.5, pz + 1.5, 0.4));
    for (const a of [-1, 1]) d = Math.min(d, capsule(x, y, z, [PULL.x + a * 7.5, 1.4, pz], [PULL.x + a * 1.1, 13, pz], 0.75));
  }
  return d;
};
const pullSteel = (x, y, z) => {
  let d = 1e9;
  for (const w of ['cat', 'dog']) {
    const zc = PULL.zc[w], y0 = PULL.y[w];
    d = Math.min(d, capsule(x, y, z, [PULL.x, y0, zc - PULL.half + 1.2], [PULL.x, y0, zc + PULL.half - 1.2], PULL.r));
    for (const e of [-1, 1]) d = Math.min(d, cylY(x, y, z, PULL.x, zc + e * (PULL.half - 1.2), 1.8, y0 - 1.6, y0 + 1.6, 0.4) + 0.2 * 0);   // colliers
  }
  return d;
};
const dipWood = (x, y, z) => {
  let d = 1e9;
  for (const w of ['cat', 'dog']) for (const sd of [-1, 1]) for (const e of [-1, 1]) {
    // chaque montant part du sol écarté vers l'extérieur et rejoint la barre : on passe dessous, entre les deux
    const px = DIP.x + e * (DIP.len[w] - 1.5), pz = DIP.zc[w] + sd * DIP.gap[w], foot = pz + sd * 3, top = DIP.y[w] - 0.3;
    d = Math.min(d, capsule(x, y, z, [px, 1.0, foot], [px, top, pz], 0.8));
    d = Math.min(d, rbox(x, y, z, px - 1.5, px + 1.5, 0, 1.3, foot - 1.6, foot + 1.6, 0.35));
  }
  return d;
};
const dipSteel = (x, y, z) => {
  let d = 1e9;
  for (const w of ['cat', 'dog']) for (const sd of [-1, 1]) {
    const pz = DIP.zc[w] + sd * DIP.gap[w], y0 = DIP.y[w];
    d = Math.min(d, capsule(x, y, z, [DIP.x - DIP.len[w], y0, pz], [DIP.x + DIP.len[w], y0, pz], DIP.r));
  }
  return d;
};
const dipGrip = (x, y, z) => {
  let d = 1e9;
  for (const w of ['cat', 'dog']) for (const sd of [-1, 1]) {
    const pz = DIP.zc[w] + sd * DIP.gap[w], y0 = DIP.y[w], L = w === 'cat' ? 3.2 : 5;
    d = Math.min(d, capsule(x, y, z, [DIP.x - L, y0, pz], [DIP.x + L, y0, pz], DIP.r + 0.28));
  }
  return d;
};

const ACT_PAL = {
  mouse: [0.55, 0.55, 0.58], pink: [0.93, 0.55, 0.62], rope: [0.86, 0.79, 0.64], knot: [0.22, 0.42, 0.74],
  bag: [0.58, 0.07, 0.06], black: [0.06, 0.06, 0.07], steel: [0.62, 0.64, 0.68], wood: [0.43, 0.29, 0.17], brass: [0.78, 0.60, 0.30],
  leash: [0.74, 0.12, 0.13], heart: [0.98, 0.30, 0.45],
};
function buildActivityProps() {
  const X = BAG.x, Z = BAG.z, P = BAG.postDx;
  return {
    mouseBody: { ...meshSDF(mouseBody, [-2.6, -0.2, -1.6], [2.9, 2.7, 1.6], 0.09), color: ACT_PAL.mouse, fabric: true },
    mousePink: { ...meshSDF(mousePink, [-8.2, -0.1, -1.8], [3.2, 3.3, 1.8], 0.08), color: ACT_PAL.pink, fabric: true },
    ropeBody: { ...meshSDF(ropeBody, [-10.2, -0.1, -1.6], [10.2, 3.3, 1.6], 0.12), color: ACT_PAL.rope, fabric: true },
    ropeKnots: { ...meshSDF(ropeKnots, [-7.4, -0.2, -2.2], [7.4, 3.6, 2.2], 0.13), color: ACT_PAL.knot, fabric: true },
    bagBody: { ...meshSDF(bagBody, [-6.6, BAG_LOC.bot - 0.4, -6.6], [6.6, BAG_LOC.top + 0.4, 6.6], 0.32), color: ACT_PAL.bag, gloss: 0.35 },
    bagBlack: { ...meshSDF(bagBlack, [-6.8, BAG_LOC.bot - 0.2, -6.8], [6.8, BAG_LOC.top + 7.6, 6.8], 0.2), color: ACT_PAL.black, gloss: 0.3 },
    bagChain: { ...meshSDF(bagChain, [-1.6, BAG_LOC.top + 5.2, -1.6], [1.6, 0.6, 1.6], 0.09), color: ACT_PAL.steel, gloss: 0.8 },
    standWood: { ...meshSDF(standWood, [X - P - 15, -0.2, Z - 15], [X + 6, BAG.pivot + 5.2, Z + 15], 0.4), color: ACT_PAL.wood },
    standMetal: { ...meshSDF(standMetal, [X - 1.4, BAG.pivot - 1.8, Z - 1.6], [X + 1.4, BAG.pivot + 0.6, Z + 1.6], 0.07), color: ACT_PAL.steel, gloss: 0.8 },
    hookMetal: { ...placed(meshSDF(hookMetal, [HOOK_WALL - 0.6, HOOK_L[1] - 3.6, HOOK_L[2] - 1.8], [HOOK_WALL + 5.8, HOOK_L[1] + 3.6, HOOK_L[2] + 1.8], 0.11)), color: ACT_PAL.brass, gloss: 0.7 },
    leashCoil: { ...placed(meshSDF(leashCoil, [HOOK_WALL + 2.0, HOOK_L[1] - 22, HOOK_L[2] - 10], [HOOK_WALL + 5.8, HOOK_L[1] + 1.2, HOOK_L[2] + 10], 0.17)), color: ACT_PAL.leash, fabric: true },
    heart: { ...meshSDF(heartSdf, [-1.4, -1.3, -0.4], [1.4, 1.2, 0.4], 0.05), color: ACT_PAL.heart },
    pullWood: { ...meshSDF(pullWood, [PULL.x - 9.5, -0.2, PULL.z - 2 * PULL.half - 2], [PULL.x + 9.5, PULL.y.dog + 3.8, PULL.z + 2 * PULL.half + 2], 0.38), color: ACT_PAL.wood },
    pullSteel: { ...meshSDF(pullSteel, [PULL.x - 2.2, PULL.y.cat - 2.2, PULL.z - 2 * PULL.half - 0.5], [PULL.x + 2.2, PULL.y.dog + 2.2, PULL.z + 2 * PULL.half + 0.5], 0.16), color: ACT_PAL.steel, gloss: 0.8 },
    dipWood: { ...meshSDF(dipWood, [DIP.x - DIP.len.dog - 1, -0.2, DIP.zc.dog - DIP.gap.dog - 5], [DIP.x + DIP.len.dog + 1, DIP.y.dog + 0.2, DIP.zc.cat + DIP.gap.cat + 5], 0.3), color: ACT_PAL.wood },
    dipSteel: { ...meshSDF(dipSteel, [DIP.x - DIP.len.dog - 1, DIP.y.cat - 1.2, DIP.zc.dog - DIP.gap.dog - 1.2], [DIP.x + DIP.len.dog + 1, DIP.y.dog + 1.2, DIP.zc.cat + DIP.gap.cat + 1.2], 0.14), color: ACT_PAL.steel, gloss: 0.8 },
    dipGrip: { ...meshSDF(dipGrip, [DIP.x - 6.2, DIP.y.cat - 1.4, DIP.zc.dog - DIP.gap.dog - 1.4], [DIP.x + 6.2, DIP.y.dog + 1.4, DIP.zc.cat + DIP.gap.cat + 1.4], 0.12), color: ACT_PAL.black, fabric: true },
  };
}

export { createActivites, buildActivityProps, ACT_PAL, BAG, BAG_PIVOT, BAG_L, BAG_SOLIDS, AGRES_SOLIDS, PULL, DIP, HOOK, LEASH_LEN };
