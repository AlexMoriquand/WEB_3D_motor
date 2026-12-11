// L'humain joue avec les animaux (touche R quand on dirige l'humain, près du chat ou du berger) :
// - avec le chat : il s'accroupit face à lui et agite une canne à pompon. Le chat arrive, guette le pompon qui traîne
//   au sol en remuant l'arrière-train, s'assoit et lui donne des coups de patte, se dresse pour le boxer quand l'humain
//   le lève, puis bondit pour l'attraper (mêmes postures que le jeu de l'arbre à chat : jeux.js, playPose) ;
// - avec le berger : il lance une balle. Le berger attend à côté de lui, frétillant ; l'humain arme le bras et lance,
//   la balle rebondit et roule ; le chien file la chercher, la prend dans sa gueule, la rapporte aux pieds de l'humain,
//   la lâche et s'assoit en remuant la queue ; l'humain s'accroupit pour la ramasser.
// Ce module ne dessine rien : il conduit les personnages, fait vivre le pompon et la balle, et dit à main.js
// où placer la canne, l'élastique, le pompon et la balle.
import { wallBetween } from '../decor/formes.js?v=3a843b11ee';
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';
import { createToy, hopTo } from './arbre-a-chat.js?v=3a843b11ee';
import { CAT_SIZE } from '../chat/squelette.js?v=3a843b11ee';
import { makePath, pathAt, profile, hopTime, turnYaw, wrapA } from './trajets.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

const WAND = { stick: 26, cord: 12, r: 2.0 };      // canne : longueur de la tige, de l'élastique, rayon du pompon
const BALL = { r: 2.3, speed: 175, angle: 0.6, bounce: 0.5, roll: 3.2 };   // sur l'herbe, la balle roule peu
// le jeu du pompon, distances entre le chat et le pompon (mêmes réglages que l'arbre à chat)
const K = CAT_SIZE;
const PLAY = { stalk: 15 * K, sit: 10.5 * K, rear: 6.8 * K, leap: 14 * K, land: 9.5 * K };
// hauteur de la pointe de la canne : le pompon pend 12 plus bas, à hauteur des pattes du chat (plus petit que son modèle)
const hy = y => WAND.cord + (y - WAND.cord) * K;

function createJouer(gravity, toyGravity) {
  const st = { kind: null, phase: 'idle', t: 0, swat: 0, paw: 0, camFree: false };
  const anchor = [0, 0, 0];
  const toy = createToy(toyGravity, anchor, WAND.cord, WAND.r);
  const ball = { p: [0, -50, 0], v: [0, 0, 0], held: null, shown: false, rest: 0, fly: null, ft: 0, grab: null };
  const wand = { shown: false, hand: [0, 0, 0], tip: [0, 0, 0] };
  let H = null, fH = [1, 0], toyRest = [0, 0, 0], solids = [], arena = 400, collide = null;
  const busy = () => st.phase !== 'idle' && st.phase !== 'done';
  const go = ph => { st.phase = ph; st.t = 0; };

  // l'animal avec lequel l'humain peut jouer (le plus proche, s'il est assez près et libre)
  // max : distance limite (0 : la portée habituelle, assez large)
  function near(human, cat, dog, free, max = 0) {
    let best = null, bd = 1e9;
    for (const A of [cat, dog]) {
      if (!free(A) || !A.kit.ground || A.kit.y > 3 || wallBetween(A.kit.x, A.kit.z, human.kit.x, human.kit.z)) continue;   // pas à travers un mur
      const d = Math.hypot(A.kit.x - human.kit.x, A.kit.z - human.kit.z);
      if (d < (max || (A === cat ? 170 : 220)) && d < bd) { bd = d; best = A; }
    }
    return best;
  }
  function start(human, A, opts = {}) {
    if (busy()) return false;
    H = human; solids = opts.solids || []; arena = opts.arena || 400; collide = opts.collide || null;
    st.kind = A.kind === 'cat' ? 'chat' : 'chien'; st.camFree = false; st.swat = 0; st.paw = 0;
    A.sitTarget = 0; human.sitTarget = 0;
    if (st.kind === 'chat') {
      const dx = A.kit.x - human.kit.x, dz = A.kit.z - human.kit.z, d = Math.hypot(dx, dz) || 1;
      fH = [dx / d, dz / d];                                    // il se tourne vers le chat
      const tw = toModelInv([46, 0, 0]);
      toyRest = [tw[0], 0, tw[2]];
      wand.shown = true; toy.held = null;
      const p0 = toModelInv([46, 12, 4]);
      anchor[0] = p0[0]; anchor[1] = p0[1]; anchor[2] = p0[2];
      toy.p = [p0[0], WAND.r, p0[2]]; toy.v = [0, 0, 0];
      st.capp = null; st.cp = null; st.ct = 0; st.hold = null; st.landF = null; st.relF = null; st.relFrom = null; st.tipW = null; st.pawsW = null;
      go('approach');
    } else {
      fH = openDir(human.kit);                                   // il lance vers le plus grand espace libre, autant que possible devant lui
      ball.shown = true; ball.held = 'human'; ball.v = [0, 0, 0]; ball.fly = null; ball.grab = null;
      st.plan = null; st.pt = 0; st.drop = null; st.grabH = null;
      st.app = planApproach(A.kit, human.kit); st.appT = 0;
      go('ready');
    }
    return true;
  }
  // direction de lancer : parmi huit directions autour de son regard, celle où la balle a le plus de place
  function openDir(k) {
    const C = [];
    for (const j of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = k.yaw + j * Math.PI / 4, dx = Math.cos(a), dz = -Math.sin(a);
      let d = 0;
      for (; d < 320; d += 8) {
        const x = k.x + dx * (d + 10), z = k.z + dz * (d + 10);
        if (Math.abs(x) > arena - 10 || Math.abs(z) > arena - 10) break;
        if (solids.some(b => b.h > 12 && !(b.y0 > 30) && Math.abs(x - b.x) < b.w + 4 && Math.abs(z - b.z) < b.d + 4)) break;
      }
      C.push({ d: [dx, dz], sc: Math.min(d, 260) - 28 * Math.abs(j) });
    }
    C.sort((a, b) => b.sc - a.sc);
    // le premier sens où tout le jeu écrit d'avance passe : la balle et les deux trajets du berger, sans rien toucher
    for (const c of C) {
      fH = c.d;
      const hand = toModelInv(HAND.out), side = [-fH[1], fH[0]];
      const kd = { x: k.x - side[0] * 26 + fH[0] * 6, z: k.z - side[1] * 26 + fH[1] * 6 };
      const P = planThrow(hand, kd, k);
      if (P.clear) return c.d;
    }
    return C[0].d;
  }
  // repère « posé » de l'humain au début du jeu (face à fH) : modèle → monde
  function toModelInv(p) {
    const k = H.kit, c = fH[0], s = -fH[1];                       // cos et sin du cap voulu
    return [k.x + c * p[0] + s * p[2], p[1], k.z - s * p[0] + c * p[2]];
  }
  const yawH = () => Math.atan2(-fH[1], fH[0]);
  // une commande de l'utilisateur interrompt le jeu
  function leave() {
    if (!busy()) { if (st.phase === 'done') { st.phase = 'idle'; st.kind = null; } return; }
    go('stop');
  }

  function settle(kit, x, z, yaw, dt, rate = 4, tol = 0.05) {
    const k = 1 - Math.exp(-dt * rate);
    if (x !== null) { kit.x += (x - kit.x) * k; kit.z += (z - kit.z) * k; }
    const dy = wrap(yaw - kit.yaw); kit.yaw += dy * k;
    return Math.abs(dy) < tol && (x === null || Math.hypot(x - kit.x, z - kit.z) < 0.5);
  }

  /* ---------- la balle ---------- */
  // elle ne fait que suivre ce qui a été écrit pour elle (vol, rebonds, roulé : flight) ; tenue, elle suit la main ou la gueule
  function stepBall(dt) {
    if (!ball.shown || ball.held || !ball.fly) return;
    ball.ft += dt; ball.p = flightAt(ball.fly, ball.ft);
  }

  // Une image. ctx : { human, cat, dog } ; renvoie pour chacun : drive, lock, et ce qu'il faut à son animation.
  function update(dt, ctx) {
    const { human, cat, dog } = ctx;
    const out = { human: { lock: false, handR: null, lookAt: null }, cat: { drive: null, crouch: 0, lock: false }, dog: { drive: null, crouch: 0, lock: false, bow: 0, wag: 0 } };
    st.t += dt;
    stepBall(dt);
    if (!busy()) {                                             // fin du jeu : la canne est rangée, la balle dans sa poche
      if (st.phase === 'done') { wand.shown = false; if (st.kind === 'chien') ball.shown = false; }
      return out;
    }
    if (st.kind === 'chat') updateCat(dt, human, cat, out);
    else if (st.kind === 'chien') updateDog(dt, human, dog, out);
    return out;
  }

  /* ---------- avec le chat : la canne à pompon, entièrement écrite d'avance ---------- */
  // Dès que le chat est en place, tout le jeu est écrit : où est le chat à chaque instant (places, bonds), ce qu'il fait,
  // et où est le pompon (le geste de l'humain). Chaque coup de patte est placé à un instant fixé : le pompon y arrive du
  // côté de la patte qui le frappe, la patte part à temps et le touche pile (sans y entrer), puis il repart de l'autre
  // côté vers l'autre patte. Il ne traverse jamais le chat (vérifié d'avance, posture par posture), ni le sol.
  // Le chat ne le mordille jamais : il le plaque et le pétrit entre ses pattes avant.
  const PR = 1.1 * K;                                            // rayon d'une patte avant (monde)
  // le corps du chat (repère du chat, unités du modèle) dans chaque posture du jeu : sphères (comme l'arbre à chat)
  const CBODY = {
    low: [[[8.3, 13.4, 1.5], 3.45], [[2.4, 7.0, 0], 4.0], [[-2.2, 7.3, 0], 3.7]],
    sit: [[[5.6, 16.6, 1.2], 3.65], [[2.3, 8.8, 0], 4.0], [[-1.3, 6.3, 0], 3.7]],
    rear: [[[1.6, 22.0, 1.4], 3.45], [[-1.5, 15.0, 0], 4.0], [[-4.3, 11.3, 0], 3.7]],
    stand: [[[8.6, 15.4, 2.2], 3.45], [[2.4, 9.4, 0], 4.0], [[-2.2, 9.6, 0], 3.7], [[-6.2, 9.0, 0], 3.6]],
  };
  // courbe d'Hermite : de p0 (vitesse v0) à p1 (vitesse v1) en T secondes
  const herm = (p0, v0, p1, v1, T, u) => {
    u = clamp(u, 0, 1); const u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
    return [0, 1, 2].map(k => a * p0[k] + b * T * v0[k] + c * p1[k] + d * T * v1[k]);
  };
  function planCat(kh) {
    const F = fH, S = [-fH[1], fH[0]], r = WAND.r, G = gravity;
    const yawC = Math.atan2(F[1], -F[0]);                          // le chat face à l'humain
    // un point vu du chat placé à la distance D de l'humain : f devant lui (vers l'humain), y en haut, z à sa droite
    const Cw = (D, f, y, z) => [kh.x + F[0] * (D - f) - S[0] * z, y, kh.z + F[1] * (D - f) - S[1] * z];
    const cvec = (f, y, z) => [-F[0] * f - S[0] * z, y, -F[1] * f - S[1] * z];   // un vecteur du repère du chat
    const at = D => [kh.x + F[0] * D, kh.z + F[1] * D];
    const L = { yawC, segs: [], pom: [], hops: [], hits: [], marks: {}, held: [] }, mk = L.marks;
    const place = (t0, t1, D0, D1 = D0, pose = 'low') => L.segs.push({ t0, t1, D0, D1, pose });
    const pom = (t0, t1, f) => L.pom.push({ t0, t1, f });
    // 1. l'affût : il avance ventre à terre ; le pompon glisse au sol d'un côté à l'autre, puis s'immobilise
    const D0 = 58, D1 = 55.6, DL = 50.6, Dpin = DL - PIN_F;
    mk.wig = 1.3; mk.pounce = 2.1;
    place(0, mk.wig, D0, D1); place(mk.wig, mk.pounce, D1);
    pom(0, mk.pounce, t => {
      const w = 1 - smooth((t - 1.0) / 1.0), tw = smooth((t - 1.3) / 0.2) * (1 - smooth((t - 1.7) / 0.25));
      const x = Dpin + 1.2 * Math.sin(3.1 * t) * w, z = 7 * Math.sin(2.3 * t) * w + 1.0 * Math.sin(13 * t) * tw;
      return [kh.x + F[0] * x + S[0] * z, r, kh.z + F[1] * x + S[1] * z];
    });
    // 2. le bond : il retombe les pattes avant sur le pompon
    const Tp = hopTime(0, 0, 4.5, G);
    L.hops.push({ t: mk.pounce, D: DL, extra: 4.5, kind: 'pounce' });
    const Ppin = Cw(DL, PIN_F, r, 0);
    mk.pin = mk.pounce + Tp; mk.yank = mk.pin + 0.95;
    place(mk.pin, 99, DL);
    pom(mk.pounce, mk.yank, () => Ppin);
    // 3. l'humain le retire d'un coup (vers le haut) ; le chat s'assoit et le guette
    // 4. les coups de patte : cinq, une patte puis l'autre, toutes les 0,55 s ; le pompon fait la navette entre les pattes
    const SW = { f: 7.6, y: 6.4, z: 0.5, V: 22, back: 10, dt: 0.55, n: 5 };
    mk.sit = mk.yank + 0.15; mk.swat = mk.yank + 1.35;
    const hitP = (i, f, y, z) => Cw(DL, f, y, (i === 0 ? 1 : -1) * z);
    const outN = (i, kf, ky) => { const s = i === 0 ? 1 : -1, n = [kf, ky, -s * Math.sqrt(Math.max(0, 1 - kf * kf - ky * ky))]; return cvec(...n); };
    const H = [];
    for (let k = 0; k < SW.n; k++) H.push({ t: mk.swat + k * SW.dt, paw: k % 2, p: hitP(k % 2, SW.f, SW.y, SW.z), n: outN(k % 2, 0.55, 0.15), V: SW.V, kind: 'swat' });
    // 5. dressé : l'humain le lève, le chat le boxe des deux pattes (quatre tapes, toutes les 0,3 s)
    const RE = { f: 5.6, y: 12.4, z: 0.4, V: 15, dt: 0.3, n: 4 };
    mk.rise = H[H.length - 1].t + 0.45; mk.box = mk.rise + 0.9;
    for (let k = 0; k < RE.n; k++) H.push({ t: mk.box + k * RE.dt, paw: (k + 1) % 2, p: hitP((k + 1) % 2, RE.f, RE.y, RE.z), n: outN((k + 1) % 2, 0.5, 0.2), V: RE.V, kind: 'box' });
    L.hits = H;
    // entre deux coups : il repart du point du coup dans le sens du coup, et revient vers l'autre patte en allant vers elle
    const yank0 = Ppin, hang = Cw(DL, SW.f + 3.5, SW.y + 3, 0);   // (d'un coup vers l'humain et vers le haut, loin de la tête du chat)
    pom(mk.yank, mk.yank + 0.4, t => herm(yank0, cvec(30, 25, 0), hang, cvec(0, -6, 0), 0.4, t / 0.4));
    const into = (h, sp = 10, back = 3) => { const s = h.paw === 0 ? 1 : -1; return cvec(-back, 0, s * sp); };   // il arrive vers la patte
    pom(mk.yank + 0.4, H[0].t, t => herm(hang, cvec(0, -6, 0), H[0].p, into(H[0]), H[0].t - mk.yank - 0.4, t / (H[0].t - mk.yank - 0.4)));
    for (let k = 0; k + 1 < H.length; k++) {
      const a = H[k], b = H[k + 1], T = b.t - a.t, va = a.n.map(x => x * a.V), vb = b.kind === 'box' ? into(b, 7, 2) : into(b);
      if (a.kind === 'swat' && b.kind === 'box') {                // entre les deux : l'humain le monte à hauteur de pattes dressées
        const mid = Cw(DL, 7.5, 10, -(a.paw === 0 ? 1 : -1) * 3), tm = 0.55 * T;
        pom(a.t, a.t + tm, t => herm(a.p, va, mid, cvec(0, 8, 0), tm, t / tm));
        pom(a.t + tm, b.t, t => herm(mid, cvec(0, 8, 0), b.p, vb, T - tm, t / (T - tm)));
      } else pom(a.t, b.t, t => herm(a.p, va, b.p, vb, T, t / T));
    }
    // 6. il redescend et recule d'un petit bond ; l'humain tient le pompon haut devant lui, il se ramasse, frétille et bondit :
    // il l'attrape au sommet du bond entre ses pattes avant et le garde jusqu'à la réception
    const last = H[H.length - 1];
    mk.drop = last.t + 0.3; mk.back = mk.drop + 0.45;
    const DB = DL + 6, Tb = hopTime(0, 0, 2.5, G);
    L.hops.push({ t: mk.back, D: DB, extra: 2.5, kind: 'back' });
    place(mk.back + Tb, 99, DB);
    mk.crouch = mk.back + Tb + 0.1;
    const XJ = 10, TJ = hopTime(0, 0, XJ, G);
    mk.leap = mk.crouch + 1.0; mk.catch = mk.leap + TJ * 0.5; mk.land = mk.leap + TJ;
    L.hops.push({ t: mk.leap, D: DL, extra: XJ, kind: 'leap' });
    place(mk.land, 99, DL);
    // le point d'attrape : entre les pattes tendues au sommet du bond (mesuré sur l'animation : devant, en haut, repère du chat)
    const catchP = (() => { const D = (DB + DL) / 2; return Cw(D, CATCH[0], XJ + CATCH[1], 0); })();
    const bait = Cw(DB, 15, catchP[1] + 1, 0), tv = mk.catch - (last.t + 0.25);
    pom(last.t, last.t + 0.25, t => herm(last.p, last.n.map(x => x * last.V), bait, [0, 0, 0], 0.25, t / 0.25));
    pom(last.t + 0.25, mk.catch, t => {                           // il le balance doucement, puis le présente au bon endroit
      const u = t / tv, sway = Math.sin(u * Math.PI * 3) * (1 - smooth((u - 0.55) / 0.3));
      const base = herm(bait, [0, 0, 0], catchP, [0, 0, 0], tv, smooth((u - 0.6) / 0.4));
      return [base[0] - S[0] * 2.2 * sway, base[1] + 0.8 * Math.abs(sway), base[2] - S[1] * 2.2 * sway];
    });
    L.held.push({ t0: mk.catch, t1: mk.land + 1.3 });             // tenu entre les pattes (il suit les pattes)
    // 7. fier, assis, il le tient ; l'humain le reprend doucement et range la canne
    mk.proud = mk.land; mk.release = mk.land + 1.3; mk.end = mk.release + 1.1;
    L.proudP = Cw(DL, PIN_F + 0.8, r, 0);                               // à la réception, sous ses pattes avant (comme le plaquage)
    L.rel = (p0) => t => herm(p0, [0, 0, 0], Cw(DL, 15, 16, -4), cvec(6, 6, 0), 1.0, t / 1.0);
    // vérification : le pompon libre reste hors du chat (aux places et postures prévues) et au-dessus du sol
    L.check = checkCat(L, Cw);
    return L;
  }
  const PIN_F = 7.9;                                              // le pompon plaqué au sol : devant le chat
  const HOLD_F = 2.6;                                             // le pompon tenu : un peu devant les pattes (loin de la tête)
  const CATCH = [11.4, 7.5];                                       // pattes tendues au sommet du bond (monde, devant / au-dessus de l'origine)
  // la place du chat (distance à l'humain) et sa posture à l'instant t
  function catPlace(L, t) { let S = null; for (const s of L.segs) if (t >= s.t0 && t < s.t1) S = s; if (!S) S = L.segs[0]; const u = smooth((t - S.t0) / Math.max(1e-3, Math.min(S.t1, 40) - S.t0)); return lerp(S.D0, S.D1, u); }
  function catPose(L, t) { const m = L.marks; return t < m.pounce || (t >= m.crouch && t < m.leap) ? 'low' : t >= m.rise - 0.2 && t < m.drop + 0.3 ? 'rear' : t >= m.sit && t < m.rise ? 'sit' : 'stand'; }
  function pomAt(L, t) { for (const s of L.pom) if (t >= s.t0 && t < s.t1) return s.f(t - s.t0); const s = L.pom[L.pom.length - 1]; return s.f(s.t1 - s.t0); }
  function checkCat(L, Cw) {
    let worst = { cat: 1e9, ground: 1e9, t: 0 };
    for (let t = 0; t < L.marks.catch; t += 1 / 120) {
      if (t >= L.marks.pounce - 0.05 && t < L.marks.yank + 0.12) continue;      // bond et pétrissage : les pattes le tiennent, c'est voulu
      if (L.hops.some(h => t >= h.t && t < h.t + 0.9)) continue;                // pendant les bonds, le corps est en l'air (vérifié à l'image)
      const p = pomAt(L, t), D = catPlace(L, t), B = CBODY[catPose(L, t)];
      for (const [q, rb] of B) {
        const c = Cw(D, q[0] * K, q[1] * K, q[2] * K), d = Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - rb * K - WAND.r;
        if (d < worst.cat) worst = { ...worst, cat: d, t };
      }
      worst.ground = Math.min(worst.ground, p[1] - WAND.r);
    }
    return worst;
  }
  // la pointe de la canne : au-dessus du pompon, un peu vers l'humain, en avance dans le sens où il va
  function tipFor(p, v) {
    const F = fH;
    return [p[0] - F[0] * 4 + v[0] * 0.05, p[1] + WAND.cord - 1 + Math.max(0, v[1]) * 0.03, p[2] - F[1] * 4 + v[2] * 0.05];
  }
  function updateCat(dt, human, cat, out) {
    const P = st.phase, kc = cat.kit, kh = human.kit;
    out.human.lock = true; out.cat.lock = P !== 'stop';
    settle(kh, null, null, yawH(), dt, 5);                       // l'humain se tourne vers le chat et s'accroupit
    if (P !== 'end' && P !== 'stop') human.sitTarget = 1;
    const face = [-fH[0], -fH[1]], yawC = Math.atan2(-face[1], face[0]);
    const spotD = D => [kh.x + fH[0] * D, kh.z + fH[1] * D];
    const L = st.cp;
    toy.hitT = 1;                                                  // (le pompon ne réagit jamais tout seul : il suit le plan)
    if (P === 'approach' || P === 'face') {                        // en attendant : le pompon pend sous la pointe, immobile
      const q = toModelInvH([50.6 - PIN_F, WAND.r, 0]);            // posé au sol, là où commence l'affût
      toy.p = [q[0], WAND.r, q[2]]; toy.v = [0, 0, 0]; st.tipW = tipFor(toy.p, toy.v);
      const s = spotD(58);
      if (!st.capp) { const W = makePath([[kc.x, kc.z], s]), run = profile(W.L, 32, 60, 50); st.capp = { W, run, T: run.T, end: pathAt(W, W.L, kc.yaw) }; }
      out.cat.rail = appAt(st.capp, st.t, yawC, 0.5);              // il vient à sa place (trajet écrit), puis se tourne vers le pompon
      if (P === 'approach' && st.t >= st.capp.T + 0.6) { st.cp = planCat(kh); st.ct = 0; go('play'); }
    } else if (L && P === 'play') {
      const t = (st.ct += dt), m = L.marks;
      // le chat : sa place (ou ses bonds), assis ou debout, accroupi
      for (const H of L.hops) if (!H.done && t >= H.t) { H.done = true; const s = spotD(H.D); hopTo(cat, [s[0], kc.y, s[1]], gravity, H.extra); if (cat.hop) cat.hop.yaw1 = yawC; }
      if (!cat.hop) { const s = spotD(catPlace(L, t)); out.cat.rail = { x: s[0], z: s[1], yaw: yawC, speed: 0, sitT: 0.9 }; }
      cat.sitTarget = (t >= m.sit && t < m.rise - 0.25) || (t >= m.proud + 0.35 && t < m.end) ? 1 : 0;
      out.cat.crouch = t < m.wig ? 0.8 : t < m.pounce ? 0.95 : t >= m.crouch && t < m.leap ? smooth((t - m.crouch) / 0.2) * 0.95 : t >= m.pin && t < m.yank ? 0.5 : 0;
      // le pompon : son trajet, ou tenu entre les pattes pendant le bond et la fierté, puis repris par l'humain
      const prev = toy.p.slice();
      if (t >= m.land && t < m.release) {                          // posé : il reste au sol entre ses pattes (la place prévue)
        if (!st.landF) st.landF = { from: toy.p.slice(), to: L.proudP };
        toy.p = lerp3(st.landF.from, st.landF.to, smooth((t - m.land) / 0.12)); st.relFrom = toy.p.slice();
      } else if (t >= m.catch && t < m.release && st.pawsW) {
        const pw = st.pawsW, mid = [(pw[0][0] + pw[1][0]) / 2 + face[0] * HOLD_F, (pw[0][1] + pw[1][1]) / 2 + 0.4, (pw[0][2] + pw[1][2]) / 2 + face[1] * HOLD_F];
        mid[1] = Math.max(mid[1], WAND.r + 0.02);
        if (!st.hold) { st.hold = { from: toy.p.slice(), t: 0 }; st.holdGap = Math.hypot(mid[0] - toy.p[0], mid[1] - toy.p[1], mid[2] - toy.p[2]); st.holdMid = mid.slice(); }
        const k = smooth((st.hold.t += dt) / 0.06);
        toy.p = lerp3(st.hold.from, mid, k); st.relFrom = toy.p.slice();
      } else if (t >= m.release) {
        if (!st.relF) st.relF = L.rel(st.relFrom || toy.p.slice());
        toy.p = st.relF(t - m.release);
      } else toy.p = pomAt(L, t);
      toy.v = dt > 0 ? toy.p.map((x, i) => (x - prev[i]) / dt) : [0, 0, 0];
      st.tipW = tipFor(toy.p, toy.v);
      if (t >= m.end) go('end');
    }
    if (P === 'end') { human.sitTarget = 0; cat.sitTarget = 0; if (st.t > 0.9) { wand.shown = false; go('done'); } }
    if (P === 'stop') { human.sitTarget = 0; wand.shown = false; go('done'); }
    out.human.lookAt = toy.p.slice();
    // la main droite : un peu à droite, plus haut que la pointe et en retrait ; la tige part du poing vers la pointe
    const tipM = toModelH(st.tipW || toy.p);
    out.human.handR = [tipM[0] - 21, Math.max(tipM[1] + 5, 29), tipM[2] * 0.3 + 9];
  }
  // la posture du chat pendant le jeu à la canne (ajoutée à l'allure) : affût, frétillement, bonds, pétrissage, coups de
  // patte prévus, boxe dressé, fierté. toyW : un point du monde dans le repère du chat ; J : places de repos des pattes.
  function pose(gait, A, toyW, J) {
    const o = { wiggle: 0, rear: 0, lookAt: null, lookW: 0, alert: 1 };
    const L = st.cp, g = gait, b = g.body, tail = g.tail;
    const toyM = toyW(toy.p);
    o.lookAt = toyM; o.lookW = st.phase === 'approach' ? 0.5 : 0.95;
    if (!L || st.phase !== 'play') return o;
    const t = st.ct, m = L.marks;
    const lift = (i, tg, curl) => { const f = g.feet[i], r = J[i][3]; f.dx = tg[0] - r[0]; f.dy = tg[1] - r[1]; f.dz = tg[2] - r[2]; f.planted = 0; f.free = true; f.curl = curl; f.wrist = -0.5; };
    const tread = (amp, w) => { for (const i of [2, 3]) { const f = g.feet[i], s = Math.sin(t * w + (i - 2) * Math.PI); f.dy += Math.max(0, s) * amp; f.planted = 0; } };
    if (t < m.wig) { b.y -= 2.0; b.pitch -= 0.05; b.flex -= 0.4; tail.lift = 0.12; tail.flick = 0.55 * Math.sin(t * 13); }
    else if (t < m.pounce || (t >= m.crouch && t < m.leap)) {
      const e = smooth((t - (t < m.pounce ? m.wig : m.crouch)) / 0.25);
      b.y -= 2.3; b.pitch -= 0.04; b.flex -= 0.5; o.wiggle = 0.15 * Math.sin(t * 21) * e; tread(1.1 * e, 21);
      tail.lift = 0.18; tail.flick = 0.8 * Math.sin(t * 17);
    }
    if (A.hop) {                                                   // en l'air : les pattes avant tendues vers le pompon
      for (const i of [0, 1]) { const a = g.air[i], big = t >= m.leap; a.dx = big ? 5.5 : 2.6; a.dy = big ? 7 : 3.5; a.curl = 0.9; a.wrist = -0.3; }   // (au plaquage, les pattes retombent juste derrière le pompon)
      b.flex -= 0.6; tail.lift = 0.6;
    }
    const pin = t >= m.pin && t < m.yank + 0.15, proud = t >= m.land + 0.1 && t < m.release + 0.15;
    if (pin || proud) {                                            // il le plaque et le pétrit (jamais de mordillement) ; fier, il garde les pattes dessus
      const e = pin ? smooth((t - m.pin) / 0.12) * (1 - smooth((t - m.yank) / 0.12)) : smooth((t - m.land - 0.1) / 0.2) * (1 - smooth((t - m.release) / 0.12));
      const c = toyW(toy.p), rr = (WAND.r + PR) / K;
      for (const i of [0, 1]) {
        const s = i === 0 ? 1 : -1, kn = pin ? Math.max(0, Math.sin((t - m.pin) * 11 + i * Math.PI)) * 0.9 : 0;
        const n = [-0.3, 0.78, s * 0.55], l = Math.hypot(...n), tg = [c[0] + n[0] / l * rr, c[1] + n[1] / l * rr + kn, c[2] + n[2] / l * rr];
        if (e > 0.02) lift(i, tg.map((x, k) => lerp(J[i][3][k], x, e)), 0.85);
      }
      if (pin) { b.y -= 1.3 * e; o.neckAdd = -0.18 * e; tread(1.0 * e, 11); }
      o.jaw = 0;
      tail.lift = 0.3; tail.flick = 0.7 * Math.sin(t * 7);
    }
    // dressé (boxe) : la garde ; assis : les pattes au sol entre les coups
    const rear = t >= m.rise - 0.2 && t < m.drop + 0.5 ? smooth((t - m.rise + 0.2) / 0.7) * (1 - smooth((t - m.drop) / 0.5)) : 0;
    o.rear = rear * 0.95;
    const guard = i => { const s = i === 0 ? 1 : -1, r = J[i][3]; return [lerp(r[0], 4.6, rear), lerp(r[1], 15, rear), lerp(r[2], s * 2.7, rear)]; };
    if (rear > 0.05) for (const i of [0, 1]) lift(i, guard(i), 0.7);
    // les coups prévus : armer (0,16 s avant), toucher pile à l'instant du coup, accompagner un peu, revenir
    for (const H of L.hits) {
      const v = t - H.t; if (v < -0.16 || v > 0.2) continue;
      const i = H.paw, rr = WAND.r + PR, n = H.n;
      const Cw = [H.p[0] - n[0] * rr, H.p[1] - n[1] * rr, H.p[2] - n[2] * rr];
      const cock = [Cw[0] - n[0] * 2.2, Cw[1] + 1.0, Cw[2] - n[2] * 2.2], ft = [Cw[0] + n[0] * 0.6, Cw[1] + n[1] * 0.6, Cw[2] + n[2] * 0.6];
      const rest = rear > 0.05 ? guard(i) : J[i][3], Cm = toyW(Cw), Km = toyW(cock), Fm = toyW(ft);
      let tg, curl;
      if (v < -0.07) { const q = smooth((v + 0.16) / 0.09); tg = rest.map((x, j) => lerp(x, Km[j], q)); curl = 0.6; }
      else if (v < 0) { const q = (v + 0.07) / 0.07; tg = Km.map((x, j) => lerp(x, Cm[j], q * q)); curl = lerp(0.6, 0.15, q); }
      else if (v < 0.05) { const q = smooth(v / 0.05); tg = Cm.map((x, j) => lerp(x, Fm[j], q)); curl = 0.15; }
      else { const q = smooth((v - 0.05) / 0.15); tg = Fm.map((x, j) => lerp(x, rest[j], q)); curl = lerp(0.3, 0.7, q); }
      lift(i, tg, curl);
      b.roll += -(i === 0 ? 1 : -1) * 0.06 * Math.sin(Math.PI * clamp((v + 0.16) / 0.36, 0, 1));
    }
    if (t >= m.proud && t < m.release) { tail.flick = 0.4 * Math.sin(t * 4); o.jaw = 0; }
    return o;
  }

  /* ---------- avec le berger : la balle, entièrement écrite d'avance ---------- */
  // main droite pendant le lancer (repère de l'humain) : prête devant la poitrine, armée derrière l'épaule, lancée en avant
  const HAND = { ready: [12, 62, 14], back: [-13, 86, 13], top: [8, 90, 10], out: [26, 76, 6], after: [18, 50, -4] };
  const lerp3 = (a, b, u) => a.map((x, i) => lerp(x, b[i], u));
  // la gueule du berger (son repère, mesurée sur l'animation, la scène le tenant) : tête baissée pour prendre (bow 1,15),
  // un peu baissée pour lâcher (bow 0,55)
  const MOUTH = { pick: [10.7, 2.7], drop: [18.8, 10.7] }, BOW = { pick: 1.15, drop: 0.55 };
  // le chien : vitesse de course, accélération, freinage (unités par seconde) ; temps de réaction après le lâcher
  const PICK = { bow: 1.8, fwd: 2.5, up: -1.5, side: 2 }, FRONT = 46;                // il se penche bien pour ramasser la balle ; le berger s'arrête à 46 devant lui
  const RUN = { v: 150, a: 260, d: 200, react: 0.14, back: 115 };
  const fwdOf = yaw => [Math.cos(yaw), -Math.sin(yaw)];
  // la balle : lancée (ou lâchée) de p avec la vitesse v ; intégrée d'avance (1/240 s) avec les contacts du décor, jusqu'à
  // ce qu'elle s'arrête ; ensuite elle ne bouge plus. Rend la table des positions et l'instant de l'arrêt.
  function flight(p0, v0) {
    const h = 1 / 240, r = BALL.r, p = p0.slice(), v = v0.slice(), out = [p.slice()];
    for (let i = 0; i < 240 * 12; i++) {
      v[1] -= gravity * h;
      for (let k = 0; k < 3; k++) p[k] += v[k] * h;
      if (p[1] < r) { p[1] = r; if (v[1] < 0) { v[1] = -v[1] * BALL.bounce; if (v[1] < 14) v[1] = 0; v[0] *= 0.72; v[2] *= 0.72; } }
      if (p[1] <= r + 0.01) { const f = Math.exp(-h * BALL.roll); v[0] *= f; v[2] *= f; }
      if (collide) collide(p, v, r, { e: 0.55, mu: 0.15 });
      for (const k of [0, 2]) if (Math.abs(p[k]) > arena - 6) { p[k] = Math.sign(p[k]) * (arena - 6); v[k] *= -0.5; }
      out.push(p.slice());
      if (p[1] <= r + 0.01 && v[1] === 0 && Math.hypot(v[0], v[2]) < 2.5) break;   // elle s'arrête
    }
    return { pts: out, h, T: (out.length - 1) * h, rest: out[out.length - 1].slice() };
  }
  const flightAt = (F, t) => { const f = clamp(t / F.h, 0, F.pts.length - 1), i = Math.min(F.pts.length - 2, Math.floor(f)), u = f - i; if (F.pts.length < 2) return F.pts[0].slice(); return lerp3(F.pts[i], F.pts[i + 1], u); };

  // Le plan du lancer, fait au moment où la balle quitte la main : la balle (vol, rebonds, roulé, arrêt), la course du
  // berger (il suit le trajet de la balle et s'arrête la gueule au-dessus d'elle), la prise, le demi-tour, le retour
  // face à l'humain. Ensuite tout se lit dans ce plan, rien ne s'ajuste en route.
  function planThrow(pRel, kd, kh) {
    const v0 = [fH[0] * Math.cos(BALL.angle) * BALL.speed, Math.sin(BALL.angle) * BALL.speed, fH[1] * Math.cos(BALL.angle) * BALL.speed];
    const F = flight(pRel, v0), rest = F.rest;
    // le trajet au sol de la balle, à partir de 50 de l'humain, un point tous les 18
    const track = []; let last = null;
    for (const q of F.pts) { if (Math.hypot(q[0] - kh.x, q[2] - kh.z) < 50) continue; if (!last || Math.hypot(q[0] - last[0], q[2] - last[1]) > 18) { last = [q[0], q[2]]; track.push(last); } }
    // la dernière approche : dans l'axe d'arrivée, la gueule pile au-dessus de la balle
    const prev = track.filter(q => Math.hypot(q[0] - rest[0], q[1] - rest[2]) > 30).pop() || [kd.x, kd.z];
    let ax = rest[0] - prev[0], az = rest[2] - prev[1]; const al = Math.hypot(ax, az) || 1; ax /= al; az /= al;
    const pick = [rest[0] - ax * MOUTH.pick[0], rest[2] - az * MOUTH.pick[0]];
    const keep = track.filter(q => Math.hypot(q[0] - rest[0], q[1] - rest[2]) > 30 && (q[0] - pick[0]) * ax + (q[1] - pick[1]) * az < -20);
    const go = makePath([[kd.x, kd.z], ...keep, [pick[0] - ax * 22, pick[1] - az * 22], pick]);
    const t0 = RUN.react, run = profile(go.L, RUN.v, RUN.a, RUN.d, F.T + 0.25 - t0);
    const tPick = t0 + run.T;
    // le retour : un demi-tour serré (du côté de l'humain), puis le trajet en sens inverse, et il arrive face à l'humain
    const side = [-az, ax], toH = (kh.x - rest[0]) * side[0] + (kh.z - rest[2]) * side[1] >= 0 ? 1 : -1;
    const R0 = 16, cx = pick[0] + side[0] * toH * R0, cz = pick[1] + side[1] * toH * R0, arc = [];
    for (let i = 1; i <= 6; i++) { const a = Math.PI * i / 6; arc.push([cx - side[0] * toH * R0 * Math.cos(a) + ax * R0 * Math.sin(a), cz - side[1] * toH * R0 * Math.cos(a) + az * R0 * Math.sin(a)]); }
    const front = [kh.x + fH[0] * FRONT, kh.z + fH[1] * FRONT];
    const backPts = keep.slice().reverse().filter(q => Math.hypot(q[0] - front[0], q[1] - front[1]) > 45);
    const ret = makePath([pick, ...arc, ...backPts, [front[0] + fH[0] * 26, front[1] + fH[1] * 26], front]);
    const back = profile(ret.L, RUN.back, 220, 150);
    const P = { F, go, run, ret, back, t0, tPick, rest };
    P.clear = pathClear(go) && pathClear(ret);
    P.tLift = tPick + 0.62; P.tRet = P.tLift + 0.3; P.tPresent = P.tRet + back.T; P.tDrop = P.tPresent + 0.35;
    return P;
  }
  // un trajet du berger ne frôle rien : son corps (une boule de 8 à mi-hauteur) ne touche ni mur, ni meuble, ni tronc
  function pathClear(W) {
    if (!collide) return true;
    for (let s = 0; s <= W.L; s += 6) {
      const q = pathAt(W, s), p = [q.x, 9, q.z];
      if (Math.abs(q.x) > arena - 12 || Math.abs(q.z) > arena - 12 || collide(p, [0, 0, 0], 8, { e: 0, mu: 0 })) return false;
    }
    return true;
  }
  // l'arrivée du berger à la gauche de l'humain, écrite d'avance : il le contourne (jamais à moins de 40 de lui, de ses pieds
  // à sa tête) et finit dans l'axe du lancer, en avançant ; il ne passe jamais à travers lui
  function planApproach(kd, kh) {
    const side = [-fH[1], fH[0]], Ra = 40;
    const E = [kh.x - side[0] * 26 + fH[0] * 6, kh.z - side[1] * 26 + fH[1] * 6];
    const A = [E[0] - fH[0] * 34, E[1] - fH[1] * 34];
    const S = [kd.x, kd.z], dS = Math.hypot(S[0] - kh.x, S[1] - kh.z);
    const near = (a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1;
      const u = clamp(((kh.x - a[0]) * ex + (kh.z - a[1]) * ez) / l2, 0, 1); return Math.hypot(a[0] + ex * u - kh.x, a[1] + ez * u - kh.z); };
    const routes = [];
    if (dS >= Ra - 4 && near(S, A) >= Ra - 4) routes.push([S, A, E]);
    const ang = p => Math.atan2(p[1] - kh.z, p[0] - kh.x), a0 = ang(S), da = wrapA(ang(A) - a0);
    for (const turn of [da, da - Math.sign(da || 1) * 2 * Math.PI]) {             // par le plus court, sinon par l'autre côté
      const n = Math.max(1, Math.ceil(Math.abs(turn) / (Math.PI / 6))), pts = [S];
      if (dS < Ra) pts.push([kh.x + Math.cos(a0) * Ra, kh.z + Math.sin(a0) * Ra]);
      for (let i = 1; i < n; i++) { const a = a0 + turn * i / n; pts.push([kh.x + Math.cos(a) * Ra, kh.z + Math.sin(a) * Ra]); }
      routes.push([...pts, A, E]);
    }
    let W = null;
    for (const r of routes) { const w = makePath(r); if (pathClear(w)) { W = w; break; } }
    if (!W) W = makePath(routes[routes.length > 2 ? 1 : 0]);
    const run = profile(W.L, 90, 170, 140);
    return { W, run, T: run.T, end: pathAt(W, W.L) };
  }
  // la place du berger pendant son arrivée (puis immobile, tourné vers le lancer)
  function appAt(ap, t, yawOut, tt = 0.3) {
    if (t < ap.T) { const [s, v] = ap.run.at(t), q = pathAt(ap.W, s, ap.end.yaw); return { x: q.x, z: q.z, yaw: q.yaw, speed: v }; }
    return { x: ap.end.x, z: ap.end.z, yaw: turnYaw(ap.end.yaw, yawOut, (t - ap.T) / tt), speed: 0 };
  }
  // la place du berger à l'instant t du plan
  function dogAt(P, t) {
    if (t < P.t0) return null;
    if (t < P.tPick) { const [s, v] = P.run.at(t - P.t0), q = pathAt(P.go, s); return { ...q, speed: v }; }
    if (t < P.tRet) { const q = pathAt(P.go, P.go.L); return { ...q, speed: 0 }; }
    const [s, v] = P.back.at(t - P.tRet), q = pathAt(P.ret, s); return { ...q, speed: v };
  }

  function updateDog(dt, human, dog, out) {
    const P = st.phase, kd = dog.kit, kh = human.kit;
    const o = out.dog;
    out.human.lock = true;
    o.lock = P !== 'stop';
    const yawOut = yawH();
    const L = st.plan, t = L ? (st.pt += dt) : 0;
    if (L && P !== 'stop' && P !== 'pickup') {                    // le berger suit son plan (il court, s'arrête, revient)
      const q = dogAt(L, t);
      if (q) o.rail = { x: q.x, z: q.z, yaw: q.yaw, speed: q.speed };
    }
    switch (P) {
      case 'ready': {                                          // le berger vient se placer à côté de lui, tout excité
        settle(kh, null, null, yawOut, dt, 4);                 // l'humain se tourne vers où il va lancer
        out.human.handR = HAND.ready;
        out.human.lookAt = [kd.x, 20, kd.z];
        o.wag = 1;
        st.appT = (st.appT || 0) + dt;
        if (st.app) o.rail = appAt(st.app, st.appT, yawOut);
        if (!st.app || st.appT > Math.max(0.6, st.app.T + 0.4)) go('windup');
        break;
      }
      case 'windup': {                                         // il arme le bras, le chien se tasse, prêt à bondir
        const u = smooth(st.t / 0.55);
        out.human.handR = lerp3(HAND.ready, HAND.back, u);
        settle(kh, null, null, yawOut, dt, 6);
        o.crouch = 0.35 * u; o.wag = 1;
        if (st.app) o.rail = appAt(st.app, 1e3, yawOut);
        if (st.t > 0.6) go('throw');
        break;
      }
      case 'throw': {
        const u = clamp(st.t / 0.2, 0, 1);
        out.human.handR = u < 0.5 ? lerp3(HAND.back, HAND.top, smooth(u * 2)) : lerp3(HAND.top, HAND.out, smooth(u * 2 - 1));
        o.crouch = 0.35; o.wag = 1;
        if (u >= 0.75 && ball.held === 'human') {               // lâchée au moment où la main passe devant : tout le reste est écrit ici
          st.plan = planThrow(ball.p.slice(), kd, kh); st.pt = 0;
          ball.held = null; ball.fly = st.plan.F; ball.ft = 0;
        }
        if (st.t > 0.22) go('follow');
        break;
      }
      case 'follow': {
        out.human.handR = lerp3(HAND.out, HAND.after, smooth(st.t / 0.35));
        o.wag = 0.6;
        out.human.lookAt = ball.p.slice();
        if (L && t >= L.t0) go('chase');
        break;
      }
      case 'chase': {                                          // il file sur le trajet de la balle et s'arrête la gueule au-dessus
        o.wag = 0.6; out.human.lookAt = ball.p.slice();
        out.human.handR = lerp3(HAND.after, HAND.ready, smooth(st.t / 0.8));
        if (t >= L.tPick) go('pick');
        break;
      }
      case 'pick': {                                           // il baisse la tête, ouvre la gueule et la prend
        const u = t - L.tPick;
        o.bow = BOW.pick * smooth(u / 0.34); o.wag = 0.8; o.jaw = 0.3 * smooth(u / 0.25) * (1 - smooth((u - 0.36) / 0.08));
        if (u >= 0.36 && ball.held !== 'dog') { ball.held = 'dog'; ball.fly = null; ball.grab = { from: ball.p.slice(), t: 0 }; }
        if (t >= L.tLift) go('lift');
        break;
      }
      case 'lift': { o.bow = BOW.pick * (1 - smooth((t - L.tLift) / 0.3)); o.wag = 1; if (t >= L.tRet) go('return'); break; }
      case 'return': {                                         // il la rapporte : demi-tour, galop, puis au pas devant l'humain
        o.wag = 1;
        out.human.lookAt = [kd.x, 18, kd.z];
        if (t >= L.tPresent) go('drop');
        break;
      }
      case 'drop': {                                           // il baisse un peu la tête et lâche la balle à ses pieds
        const u = t - L.tPresent;
        o.bow = BOW.drop * Math.sin(Math.PI * clamp(u / 0.7, 0, 1)); o.wag = 1; o.jaw = u > 0.3 ? 0.3 : 0;
        out.human.lookAt = [kd.x, 10, kd.z];
        if (u >= 0.35 && ball.held === 'dog') {                // lâchée : sa chute, son rebond, son arrêt (écrits ici)
          const f = fwdOf(kd.yaw);
          ball.held = null; ball.fly = flight(ball.p.slice(), [f[0] * 6, 2, f[1] * 6]); ball.ft = 0;
          st.drop = ball.fly;
        }
        if (u > 0.75) { dog.sitTarget = 1; go('wait'); }
        break;
      }
      case 'wait': {                                           // assis, il attend en remuant la queue ; la balle finit de rouler
        o.wag = 1;
        out.human.lookAt = [ball.p[0], 2, ball.p[2]];
        if (st.t > Math.max(0.5, st.drop ? st.drop.T - (ball.ft || 0) + 0.15 : 0)) { human.sitTarget = 1; go('pickup'); }
        break;
      }
      case 'pickup': {                                         // l'humain s'accroupit et ramasse la balle
        o.wag = 1; if (L) { const q = dogAt(L, L.tPresent + 1); o.rail = { x: q.x, z: q.z, yaw: q.yaw, speed: 0 }; }
        const b = ball.held === 'human' ? null : ball.p, cy = Math.cos(kh.yaw), sy = Math.sin(kh.yaw);
        if (b) {
          const dx = b[0] - kh.x, dz = b[2] - kh.z, mx = cy * dx - sy * dz, mz = sy * dx + cy * dz;
          out.human.lookAt = [b[0], 2, b[2]];
          // la main descend vers la balle pendant qu'il s'accroupit, la prend quand il est en bas
          const k = smooth((st.t - 0.4) / 0.9);
          out.human.handR = lerp3(HAND.ready, [mx - 2 + PICK.fwd, BALL.r + 2.5 + PICK.up, mz + PICK.side], k); out.human.bow = PICK.bow * k;
          if (st.t >= 1.45) { ball.held = 'human'; ball.fly = null; ball.grab = { from: ball.p.slice(), t: 0 }; st.grabH = [mx - 2 + PICK.fwd, BALL.r + 2.5 + PICK.up, mz + PICK.side]; }
        } else {
          const k = smooth((st.t - 1.45) / 0.6);
          out.human.handR = lerp3(st.grabH || HAND.ready, HAND.ready, k); out.human.bow = PICK.bow * (1 - k); human.sitTarget = 0;
          if (st.t > 2.6) { dog.sitTarget = 0; go('done'); }
        }
        break;
      }
      case 'stop': { human.sitTarget = 0; if (ball.held === 'dog') ball.held = null; ball.fly = null; go('done'); break; }
    }
  }

  // après le calcul des squelettes : où sont la main de l'humain, la gueule du chien, les pattes du chat (monde)
  // handW, handDirW : poignet droit et direction de l'avant-bras ; mouthW : gueule du berger
  function attach(dt, w) {
    st.handW = w.handW; st.handF = w.handFwd;
    if (wand.shown && w.handW) {
      // la tige part de la main, dans la direction voulue (vers la pointe visée, en pente), longueur fixe
      const hw = w.handW, tipW = w.tipW;
      let d = [tipW[0] - hw[0], tipW[1] - hw[1], tipW[2] - hw[2]]; const dl = Math.hypot(...d) || 1; d = d.map(x => x / dl);
      wand.hand = hw.slice(); wand.tip = [hw[0] + d[0] * WAND.stick, hw[1] + d[1] * WAND.stick, hw[2] + d[2] * WAND.stick];
      anchor[0] = wand.tip[0]; anchor[1] = wand.tip[1]; anchor[2] = wand.tip[2];
    }
    if (ball.shown && ball.held === 'human' && w.handW) {           // dans la main (elle y glisse en 0,1 s quand il la ramasse)
      const h = w.handW, f = w.handFwd || [0, 0, 0], q = [h[0] + f[0] * 3, h[1] + f[1] * 3 - 1, h[2] + f[2] * 3], g = ball.grab, k = g ? smooth((g.t += dt) / 0.1) : 1;
      ball.p = g && k < 1 ? lerp3(g.from, q, k) : q; ball.v = [0, 0, 0];
      if (g && k >= 1) ball.grab = null;
    }
    if (ball.shown && ball.held === 'dog' && w.mouthW) {          // dans la gueule (elle y glisse en 0,08 s au moment où il la prend)
      const g = ball.grab, k = g ? smooth((g.t += dt) / 0.08) : 1;
      ball.p = g && k < 1 ? lerp3(g.from, w.mouthW, k) : w.mouthW.slice(); ball.v = [0, 0, 0];
      if (g && k >= 1) ball.grab = null;
    }
  }
  // pendant le bond, le pompon reste entre les pattes du chat ; ensuite il est relâché
  // les pattes avant du chat (monde), après le calcul de son squelette : pendant le bond final et la fierté, il tient le pompon
  function holdToy(pawsW) { st.pawsW = pawsW; }
  // la pointe visée, dans le monde (pour orienter la tige depuis la main réelle)
  function tipWorld() { return st.tipW || toy.p; }
  function toModelH(p) { const k = H.kit, c = Math.cos(k.yaw), s = Math.sin(k.yaw), dx = p[0] - k.x, dz = p[2] - k.z; return [c * dx - s * dz, p[1] - k.y, s * dx + c * dz]; }
  function toModelInvH(p) { const k = H.kit, c = Math.cos(k.yaw), s = Math.sin(k.yaw); return [k.x + c * p[0] + s * p[2], k.y + p[1], k.z - s * p[0] + c * p[2]]; }

  // cadrage de la scène : de trois quarts, l'humain et l'animal dans le champ
  function camOf(cat, dog) {
    if (!H) return null;
    const kh = H.kit, A = st.kind === 'chat' ? cat : dog, ka = A.kit;
    if (st.kind === 'chat') {
      const m = [(kh.x + ka.x) / 2, 18, (kh.z + ka.z) / 2], side = [-fH[1], fH[0]];
      const d = [side[0] * 0.9 - fH[0] * 0.25, side[1] * 0.9 - fH[1] * 0.25];
      return { tgt: m, az: Math.atan2(d[0], d[1]), el: 0.22, dist: 150 };
    }
    // le lancer : derrière l'humain, un peu de côté, la balle et le chien devant
    const b = ball.p, span = Math.hypot(b[0] - kh.x, b[2] - kh.z);
    const m = [lerp(kh.x, b[0], 0.45), lerp(48, 24, clamp(span / 160, 0, 1)), lerp(kh.z, b[2], 0.45)];
    const d = [-fH[0] * 0.8 + fH[1] * 0.6, -fH[1] * 0.8 - fH[0] * 0.6];
    return { tgt: m, az: Math.atan2(d[0], d[1]), el: 0.3, dist: clamp(200 + span * 0.8, 230, 340) };
  }

  return {
    st, toy, ball, wand, near, start, leave, update, attach, holdToy, busy, tipWorld, camOf, pose, WAND, BALL, PICK,
    get cinematic() { return busy() && st.phase !== 'stop'; },
  };
}

export { createJouer, WAND, BALL };
