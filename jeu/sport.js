// Le sport du jeu : le punching-ball pendu à la potence de la clairière (la boxe, et le boss souris du concours) et les
// agrès à côté (la barre de traction, les barres parallèles), pour le chat et le berger.
// Ces activités s'ajoutent à celles des animaux (animaux/scenes/activites.js) par son registre : elles partagent son
// état (st), ses outils de conduite (walkTo, settle…) et ses effets d'impact (fx). monde.js les dessine avec buildSportProps().
import { clamp, lerp } from '../moteur/maths.js?v=3a843b11ee';
import { meshSDF } from '../moteur/sdf.js?v=3a843b11ee';
import { rbox, cylY, capsule } from '../moteur/formes.js?v=3a843b11ee';
import { POTENCE } from '../animaux/scenes/activites.js?v=3a843b11ee';
import { TREES } from '../animaux/decor/jardin.js?v=3a843b11ee';
import { CAT_SIZE as K } from '../animaux/chat/squelette.js?v=3a843b11ee';
import { hopTo } from '../animaux/scenes/arbre-a-chat.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const TAU = Math.PI * 2;

// le punching-ball, pendu au piton de la potence
const BAG = POTENCE;
const BAG_PIVOT = [BAG.x, BAG.pivot, BAG.z];
const BAG_L = BAG.pivot - (BAG.top + BAG.bot) / 2;                   // longueur du pendule : du crochet au milieu du sac
const BAG_SOLIDS = [{ x: BAG.x - BAG.postDx, z: BAG.z, w: 2.0, d: 2.0, h: 400 }];   // le poteau (pour la caméra de la boxe)
// réglages par espèce : distance au sac quand il boxe, hauteur où il frappe, force des coups, garde (repère du modèle)
const BOX = {
  cat: { dist: BAG.r + 7.8 * K, far: 4.5, yHit: 12.5, push: 6, guard: [5.0, 13.6, 2.0] },
  dog: { dist: BAG.r + 13.0, far: 9, yHit: 30, push: 12, guard: [8.0, 25.0, 3.0] },
};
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

function installerSport(ctx) {
  const { st, fx, events, go, walkTo, settle, yawTo, fwd, right, toM, GRAVITY } = ctx;
  const bag = { q: [0, 0], v: [0, 0], hit: 0, twist: 0, tv: 0, sqA: 0, sqT: 0, sqDir: [1, 0], boss: false, bossT: 9, bossK: 0, face: 0, ko: false };    // q : déplacement du milieu du sac (x, z), v : sa vitesse ; sq : il s'écrase une fois sous le coup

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
    if (ctx.A && st.kind === 'boxe' && !bag.ko) {
      const want = Math.atan2(ctx.A.kit.z - BAG.z, ctx.A.kit.x - BAG.x), d = Math.atan2(Math.sin(want - bag.face), Math.cos(want - bag.face));
      bag.face += d * (1 - Math.exp(-dt * 5));
    } else if (bag.ko) bag.face += dt * 9 * Math.max(0.15, 1 - bag.bossT / 4);   // K.O. : il tourne sur lui-même, sonné
    st.flinch = Math.max(0, (st.flinch || 0) - dt * 2.4);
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
  function bossKO() { bag.ko = true; bag.bossT = 0; bag.tv += 9; const A = ctx.A, u = A ? [BAG.x - A.kit.x, BAG.z - A.kit.z] : [1, 0], l = Math.hypot(u[0], u[1]) || 1; bag.v[0] += u[0] / l * 60; bag.v[1] += u[1] / l * 60; }
  // la riposte du boss : il fonce sur le boxeur (le pendule part vers lui), « pouic ! » ; le boxeur a un mouvement de recul
  function riposte(power = 1) {
    if (st.kind !== 'boxe' || st.phase !== 'box' || !bag.boss || bag.ko || !ctx.A) return false;
    const S = BOX[st.who], c = bagAt(S.yHit), k = ctx.A.kit, d = Math.hypot(k.x - c[0], k.z - c[2]) || 1, ux = (k.x - c[0]) / d, uz = (k.z - c[2]) / d;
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
    // tractions : la barre un peu plus en avant des épaules (bras légèrement inclinés) : la grosse tête du style dessin animé
    // passe ainsi derrière la barre en bas du mouvement, sans jamais la toucher
    const grip = kind === 'traction' ? [shM[0] + 2.9, shM[1] + 0.87 * Lf] : [shM[0] + 0.5, shM[1] - 0.93 * Lf];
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
        // une répétition, réglée comme un dessin animé : l'anticipation (il se laisse pendre un peu plus bas, 0,14 s),
        // la montée vive qui dépasse à peine le haut et s'y pose (0,45 s), un temps en haut, la descente lente (0,8 s), un souffle
        const T = st.t, A0 = 0.14, U = 0.45, H = 0.22, D = 0.8, R = 0.3, tot = A0 + U + H + D + R, DIPA = 0.07;
        const back = x => { const c1 = 1.1, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };   // dépasse d'environ 4 % puis revient
        const u = T < A0 ? -DIPA * smooth(T / A0) : T < A0 + U ? -DIPA + (1 + DIPA) * back(clamp((T - A0) / U, 0, 1))
          : T < A0 + U + H ? 1 : T < A0 + U + H + D ? 1 - smooth((T - A0 - U - H) / D) : 0;
        st.lift = u;
        Ac.pin = [P.hang[0], P.hang[1] + u * up * (st.geo ? st.geo.Lf : 8) * s, P.hang[2], agYaw];
        if (T >= A0 + U + H && !st.counted) { st.counted = true; st.rep++; events.push({ txt: String(st.rep), who: w, at: P.bar }); }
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

  // style dessin animé (moteur/dessin-anime.js) : pendant la boxe, le corps se ramasse à l'armé, s'étire quand le coup part
  // et se tasse à l'impact (les pattes restent exactement sur le cuir : elles sont visées dans le repère écrasé)
  function toonOf(Ac) {
    if (st.kind !== 'boxe' || st.phase !== 'box' || !st.combo || !ctx.A || ctx.A !== Ac) return null;
    const p = st.combo[st.ci]; if (!p || !PUNCH_T[p]) return null;
    const u = clamp(st.pt / PUNCH_T[p], 0, 1);
    const c = u < 0.18 ? 0.45 * smooth(u / 0.18) : u < 0.5 ? 0.45 - smooth((u - 0.18) / 0.32) : u < 0.62 ? -0.55 + smooth((u - 0.5) / 0.12) : 0.45 * (1 - smooth((u - 0.62) / 0.38));
    return { air: 0, crouch: c + 0.5 * smooth(st.lunge || 0) };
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
          // style dessin animé : un armé plus franc (la patte recule nettement), et au retour la patte dépasse à peine la garde puis s'y pose
          const back = x => 1 + 2.1 * Math.pow(x - 1, 3) + 1.1 * Math.pow(x - 1, 2);
          const out = u < 0.18 ? -0.22 * smooth(u / 0.18) : u < 0.5 ? -0.22 + 1.22 * Math.pow((u - 0.18) / 0.32, 1.6) : u < 0.62 ? 1 : 1 - back((u - 0.62) / 0.38);
          let hit = surf(side * 0.8);
          if (p === 'h') hit = surf(side * R * 0.55, 0.6);           // le crochet arrive par le côté du sac
          if (p === 'u') hit = surf(side * 0.6, 2.2);                // l'uppercut, de bas en haut
          // le trajet : le crochet part large sur le côté, l'uppercut descend d'abord sous la garde
          const mid = p === 'h' ? [guard[0] + 1.5, guard[1] + 0.8, side * (g0[2] + 5.5)] : p === 'u' ? [guard[0] + 1.0, guard[1] - 5.0, side * g0[2]] : null;
          if (mid && u < 0.5) {
            const a = smooth(u / 0.5);
            tg = a < 0.5 ? guard.map((v, kk) => lerp(v, mid[kk], a / 0.5)) : mid.map((v, kk) => lerp(v, hit[kk], (a - 0.5) / 0.5));
          } else tg = guard.map((v, kk) => lerp(v, hit[kk], out));
          if (u < 0.18) tg = [tg[0] - 1.5 * smooth(u / 0.18), tg[1], tg[2]];
          // le corps suit le coup : il tourne l'épaule (direct du bras arrière, crochet)
          const tw = (p === 'c' ? 0.26 : p === 'h' ? 0.34 : p === 'u' ? 0.12 : 0.09) * (u < 0.18 ? -0.7 * smooth(u / 0.18) : Math.sin(Math.PI * clamp((u - 0.1) / 0.9, 0, 1)));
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
    const k = ctx.A.kit, f = fwd(k.yaw), r = right(k.yaw), dist = (st.who === 'cat' ? 92 : 150) * (big ? 1.3 : 1);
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


  // les activités ajoutées : départ, une image, la pose, la caméra
  const startOn = (actors, who) => { const A = who === 'dog' ? actors.dog : actors.cat; ctx.A = A; st.who = A === actors.dog ? 'dog' : 'cat'; A.sitTarget = 0; return A; };
  const agres = {
    start(actors, who) { const A = startOn(actors, who); A.pin = null; st.rep = 0; st.lift = 0; st.counted = false; st.geo = null; go('toBar'); },
    update: updateAgres, pose: agresPose,
    cam() {
      if (st.phase !== 'toBar') {   // de trois quarts, un peu en contrebas : on voit l'effort
      const w = st.who, P = agSpots(w, st.kind, ctx.A.sp.size || 1), sc = w === 'cat' ? 1 : 1.7;
      const d = [0.64, st.kind === 'traction' ? -0.77 : 0.77];       // de face, un peu de côté
      return { tgt: [P.bar[0] - 3 * sc, P.bar[1] * 0.62, P.bar[2]], az: Math.atan2(d[0], d[1]), el: 0.1, dist: 70 * sc + 20 };
    }
      return null;
    },
  };
  const kinds = {
    boxe: {
      canStart: who => !(who === 'dog' && ctx.panier.on),
      start(actors, who) { startOn(actors, who); go('toBag'); },
      update: updateBox, pose: boxPose,
      cam: () => (['face', 'rise', 'box', 'drop'].includes(st.phase) ? boxCam() : null),
    },
    traction: agres, dips: agres,
  };
  // F près des agrès ou du sac (dist : la distance sans passer à travers un mur)
  function near(Ac, actors, dist) {
    const { human } = actors;
    for (const G of AGRES) if (Ac !== human && dist(G.at[0], G.at[2]) < G.near) return { kind: G.kind, txt: G.txt };
    if (Ac !== human && dist(BAG.x, BAG.z) < 80) return { kind: 'boxe', txt: 'Boxer le punching-ball' };
    return null;
  }
  // raccourcis « Aller directement à »
  function spot(what, actors) {
    const { cat, dog } = actors;
    if (what === 'tractionChat' || what === 'tractionChien' || what === 'dipsChat' || what === 'dipsChien') {
      const B = what.endsWith('Chat') ? cat : dog, wk = B === cat ? 'cat' : 'dog';
      const p = what.startsWith('traction') ? [PULL.x - 45, PULL.zc[wk]] : [DIP.x - DIP.len[wk] - 40, DIP.zc[wk]];
      return { A: B, x: p[0], z: p[1], yaw: 0 };
    }
    if (what === 'boxeChat' || what === 'boxeChien') return { A: what === 'boxeChat' ? cat : dog, x: BAG.x + 6, z: BAG.z + 50, yaw: Math.PI / 2 };
    return null;
  }
  return {
    kinds, step: bagStep, near, spot, leave: () => setBoss(false),
    api: { bag, bagBlock, bagAt, punch, setBoss, riposte, bossKO, toonOf },
  };
}

/* ---------- Les maillages (monde.js les dessine) ---------- */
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

const SPORT_PAL = { bag: [0.58, 0.07, 0.06], black: [0.06, 0.06, 0.07], steel: [0.62, 0.64, 0.68], wood: [0.43, 0.29, 0.17] };
function buildSportProps() {
  const ACT_PAL = SPORT_PAL;
  return {
    bagBody: { ...meshSDF(bagBody, [-6.6, BAG_LOC.bot - 0.4, -6.6], [6.6, BAG_LOC.top + 0.4, 6.6], 0.32), color: ACT_PAL.bag, gloss: 0.35 },
    bagBlack: { ...meshSDF(bagBlack, [-6.8, BAG_LOC.bot - 0.2, -6.8], [6.8, BAG_LOC.top + 7.6, 6.8], 0.2), color: ACT_PAL.black, gloss: 0.3 },
    bagChain: { ...meshSDF(bagChain, [-1.6, BAG_LOC.top + 5.2, -1.6], [1.6, 0.6, 1.6], 0.09), color: ACT_PAL.steel, gloss: 0.8 },
    pullWood: { ...meshSDF(pullWood, [PULL.x - 9.5, -0.2, PULL.z - 2 * PULL.half - 2], [PULL.x + 9.5, PULL.y.dog + 3.8, PULL.z + 2 * PULL.half + 2], 0.38), color: ACT_PAL.wood },
    pullSteel: { ...meshSDF(pullSteel, [PULL.x - 2.2, PULL.y.cat - 2.2, PULL.z - 2 * PULL.half - 0.5], [PULL.x + 2.2, PULL.y.dog + 2.2, PULL.z + 2 * PULL.half + 0.5], 0.16), color: ACT_PAL.steel, gloss: 0.8 },
    dipWood: { ...meshSDF(dipWood, [DIP.x - DIP.len.dog - 1, -0.2, DIP.zc.dog - DIP.gap.dog - 5], [DIP.x + DIP.len.dog + 1, DIP.y.dog + 0.2, DIP.zc.cat + DIP.gap.cat + 5], 0.3), color: ACT_PAL.wood },
    dipSteel: { ...meshSDF(dipSteel, [DIP.x - DIP.len.dog - 1, DIP.y.cat - 1.2, DIP.zc.dog - DIP.gap.dog - 1.2], [DIP.x + DIP.len.dog + 1, DIP.y.dog + 1.2, DIP.zc.cat + DIP.gap.cat + 1.2], 0.14), color: ACT_PAL.steel, gloss: 0.8 },
    dipGrip: { ...meshSDF(dipGrip, [DIP.x - 6.2, DIP.y.cat - 1.4, DIP.zc.dog - DIP.gap.dog - 1.4], [DIP.x + 6.2, DIP.y.dog + 1.4, DIP.zc.cat + DIP.gap.cat + 1.4], 0.12), color: ACT_PAL.black, fabric: true },
  };
}

export { installerSport, buildSportProps, BAG, BAG_PIVOT, BAG_L, BAG_SOLIDS, AGRES_SOLIDS, PULL, DIP, BOX };
