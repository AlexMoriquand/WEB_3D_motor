// La litière du chat et les petits besoins (touche F) :
// - le chat, près de sa litière (dans le salon, contre le mur de gauche, loin des gamelles) : il y entre d'un petit bond,
//   gratte la litière, se retourne, s'accroupit la queue tendue et fait sa crotte, puis se retourne, renifle et la
//   recouvre à grands coups de patte avant de ressortir ;
// - l'humain, près de la litière sale : il prend la pelle posée sur la poubelle, s'accroupit devant la litière,
//   ramasse les crottes une à une, se relève et les jette dans la poubelle, puis repose la pelle ;
// - le chat dans le jardin, près d'un arbre : il renifle le tronc, se retourne, lève la queue toute droite qui frémit
//   et marque l'arbre d'un petit jet de pipi (une trace mouillée sur l'écorce, qui sèche ensuite) ;
// - le chien dans le jardin, près d'un arbre : il renifle le tronc, se place le long de l'écorce, lève la patte arrière
//   côté arbre, puis gratte le sol de ses pattes arrière en repartant.
// Comme les autres scènes, ce module conduit les personnages et dit à main.js quoi dessiner (crottes, pelle, gouttes, traces).
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';
import { toW, toL, dirW, yawOf, rbox, cylY, capsule, smin, solid, hex, ROOM, wallBetween } from '../decor/formes.js?v=3a843b11ee';
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { hopTo } from './arbre-a-chat.js?v=3a843b11ee';
import { TREE_SHAPES } from '../decor/jardin.js?v=3a843b11ee';
import { CAT_SIZE as K } from '../chat/squelette.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

/* ---------- Plan (repère du salon) ---------- */
// bac à litière : centre, demi-longueurs, hauteur du bord, épaisseur, niveau de la litière
const LIT = { x: 121, z: -196, hx: 11, hz: 15, h: 7.5, t: 1.1, level: 4.4 };
const BIN = { x: 127, z: -234, r: 6.2, h: 28 };                 // petite poubelle ouverte, avec son sac
const SC = { L: 9.5, bl: 5.4, bw: 4.4 };                         // pelle : manche, longueur et largeur de la pale
const MAX_POOPS = 4;
const X0 = LIT.x - LIT.hx, X1 = LIT.x + LIT.hx, Z0 = LIT.z - LIT.hz, Z1 = LIT.z + LIT.hz;
const PAL = {
  tray: hex('#9FBFC9'), litter: [0.86, 0.82, 0.73], bin: [0.92, 0.91, 0.88], liner: [0.19, 0.20, 0.22], scoop: hex('#3E8E8A'),
  poop: [0.30, 0.19, 0.11], clump: [0.74, 0.70, 0.61], pee: [0.99, 0.80, 0.20], wetBark: [0.10, 0.075, 0.055], wetSoil: [0.12, 0.095, 0.07],
};

/* ---------- Formes du décor (repère du salon) ---------- */
const inner = (x, y, z) => rbox(x, y, z, X0 + LIT.t, X1 - LIT.t, LIT.t, LIT.h + 6, Z0 + LIT.t, Z1 - LIT.t, 1.6);
function tray(x, y, z) {
  const d = Math.max(rbox(x, y, z, X0, X1, 0, LIT.h, Z0, Z1, 2.2), -inner(x, y, z));
  const lip = Math.max(rbox(x, y, z, X0 - 0.6, X1 + 0.6, LIT.h - 1.0, LIT.h, Z0 - 0.6, Z1 + 0.6, 0.5), -inner(x, y, z));   // rebord roulé
  return smin(d, lip, 0.4);
}
function litter(x, y, z) {
  const top = LIT.level + 0.22 * Math.sin(x * 0.9 + z * 0.3) * Math.sin(z * 0.8 - x * 0.2);   // petites bosses de grains
  return Math.max(rbox(x, y, z, X0 + LIT.t + 0.05, X1 - LIT.t - 0.05, LIT.t - 0.5, 20, Z0 + LIT.t + 0.05, Z1 - LIT.t - 0.05, 1.4), y - top);
}
const binR = y => BIN.r * (0.9 + 0.1 * y / BIN.h);                // un peu évasée vers le haut
function bin(x, y, z) {
  const r = Math.hypot(x - BIN.x, z - BIN.z);
  const outer = Math.max(r - binR(y), Math.abs(y - BIN.h / 2) - BIN.h / 2);
  const hollow = Math.max(r - binR(y) + 0.7, 1.2 - y);
  return Math.max(outer, -hollow) - 0.05;
}
function liner(x, y, z) {                                          // le sac, replié sur le bord
  const ring = cylY(x, y, z, BIN.x, BIN.z, binR(BIN.h) + 0.3, BIN.h - 3.6, BIN.h + 0.4, 0.35);
  const fold = 0.12 * Math.sin(Math.atan2(z - BIN.z, x - BIN.x) * 9);
  return Math.max(ring - fold, -cylY(x, y, z, BIN.x, BIN.z, binR(BIN.h) - 0.9, -1, BIN.h + 5, 0.2));
}
// pour l'occlusion ambiante du salon (le sol s'assombrit autour)
const LITTER_OCC = [
  { f: tray, lo: [X0, 0, Z0], hi: [X1, LIT.h, Z1] },
  { f: bin, lo: [BIN.x - BIN.r, 0, BIN.z - BIN.r], hi: [BIN.x + BIN.r, BIN.h, BIN.z + BIN.r] },
];
// maillages fixes, donnés au salon (salon.js les place et les ajoute au décor)
function buildLitter(sdf) {
  return [
    { name: 'litterTray', mesh: sdf(tray, [X0 - 1, -0.3, Z0 - 1], [X1 + 1, LIT.h + 0.5, Z1 + 1], 0.25), color: PAL.tray, extra: { gloss: 0.25 } },
    { name: 'litter', mesh: sdf(litter, [X0, 0.4, Z0], [X1, LIT.level + 0.6, Z1], 0.25), color: PAL.litter, extra: { pattern: 11 } },
    { name: 'bin', mesh: sdf(bin, [BIN.x - BIN.r - 1, -0.3, BIN.z - BIN.r - 1], [BIN.x + BIN.r + 1, BIN.h + 0.6, BIN.z + BIN.r + 1], 0.3), color: PAL.bin, extra: { gloss: 0.2 } },
    { name: 'binLiner', mesh: sdf(liner, [BIN.x - BIN.r - 1.5, BIN.h - 4.5, BIN.z - BIN.r - 1.5], [BIN.x + BIN.r + 1.5, BIN.h + 1, BIN.z + BIN.r + 1.5], 0.2), color: PAL.liner, extra: { gloss: 0.35 } },
  ];
}
// collisions : le bac (on s'y pose sur la litière), la poubelle
const LITTER_SOLIDS = [solid(X0, X1, Z0, Z1, LIT.level), solid(BIN.x - BIN.r, BIN.x + BIN.r, BIN.z - BIN.r, BIN.z + BIN.r, BIN.h)];

/* ---------- Objets mobiles (leur propre repère) ---------- */
// crotte : un petit boudin en deux morceaux ; motte : la crotte recouverte de litière
function poopSdf(x, y, z) {
  let d = capsule(x, y, z, [-1.5, 0.5, -0.25], [0.1, 0.58, 0.28], 0.52);
  d = smin(d, capsule(x, y, z, [0.1, 0.58, 0.28], [1.4, 0.48, -0.1], 0.45), 0.35);
  return d - 0.05 * Math.sin(x * 9) * Math.sin(z * 7 + 1);
}
function clumpSdf(x, y, z) {
  const d = Math.hypot(x, (y - 0.5) * 1.6, z * 1.15) - 1.75;
  return d - 0.16 * Math.sin(x * 5.1 + 1) * Math.sin(y * 4.7) * Math.sin(z * 5.3 + 2);
}
// pelle à litière : x le long du manche (0 : la main), la pale à plat au bout, avec ses fentes et ses rebords
function scoopSdf(x, y, z) {
  const B = SC.bl, W = SC.bw / 2, x0 = SC.L, x1 = SC.L + B;
  let plate = rbox(x, y, z, x0, x1, -0.18, 0.18, -W, W, 0.15);
  for (let i = 0; i < 4; i++) { const zc = -W + 0.9 + i * (2 * W - 1.8) / 3; plate = Math.max(plate, -rbox(x, y, z, x0 + 0.8, x1 - 0.7, -1, 1, zc - 0.22, zc + 0.22, 0.1)); }
  const lips = Math.max(rbox(x, y, z, x0 - 0.2, x1, -0.18, 0.9, -W - 0.2, W + 0.2, 0.18), -rbox(x, y, z, x0 + 0.1, x1 + 1, 0.18, 2, -W + 0.12, W - 0.12, 0.1));
  const handle = capsule(x, y, z, [-1.2, 0.2, 0], [x0 + 0.2, 0.3, 0], 0.5);
  return Math.min(plate, lips, handle);
}
function buildLitterProps() {
  return {
    poop: { ...meshSDF(poopSdf, [-2.2, -0.2, -1], [2.2, 1.4, 1], 0.1), color: PAL.poop },
    clump: { ...meshSDF(clumpSdf, [-2.4, -0.6, -2.2], [2.4, 1.9, 2.2], 0.12), color: PAL.clump },
    scoop: { ...meshSDF(scoopSdf, [-2, -0.6, -3], [SC.L + SC.bl + 0.6, 1.4, 3], 0.1), color: PAL.scoop },
  };
}

/* ---------- Places (monde) ---------- */
const W = (x, y, z) => toW(x, y, z);
const IN = W(LIT.x - 0.5, LIT.level, LIT.z);                       // le chat dans le bac
const ENTRY = W(X0 - 8.5, 0, LIT.z + 3);                           // devant le bac, côté salon
const EXIT = W(X0 - 10, 0, LIT.z + 9);
const YAW_WALL = yawOf(1, 0), YAW_ROOM = yawOf(-1, 0);            // tourné vers le mur, vers la pièce
const FRONT = W(X0 - 13, 0, LIT.z);                                // l'humain, accroupi devant le bac
const BIN_SPOT = W(BIN.x - BIN.r - 14, 0, BIN.z + 1);              // l'humain, debout devant la poubelle
const BIN_TOP = W(BIN.x, BIN.h, BIN.z);
const SCOOP_REST = { grip: W(BIN.x - BIN.r - 5.5, BIN.h + 1.2, BIN.z), dir: dirW(1, -0.06, 0) };   // la pelle posée en travers de la poubelle
const BOX_C = W(LIT.x, 0, LIT.z);
const inRoomL = (x, z) => { const p = toL(x, 0, z); return p[0] > ROOM.x0 && p[0] < ROOM.x1 && p[2] > ROOM.z0 + 4 && p[2] < ROOM.z1; };

function createLitiere(gravity) {
  const st = { kind: null, who: null, phase: 'idle', t: 0, camFree: false, i: 0, strokes: 0, tree: null, spot: null, side: [1, 0], tan: [0, 1], sd: 1, poop: null };
  const poops = [];                     // { p, yaw, cover (0 : à l'air, 1 : recouverte), on (sur la pelle), vy }
  const drops = [];                     // gouttes de pipi en vol { p, v, life }
  const marks = [];                     // traces mouillées { p, n, tree, k (taille), age, puddle }
  const scoop = { shown: true, held: false, tipW: null, roll: 0, grip: SCOOP_REST.grip.slice(), dir: SCOOP_REST.dir.slice() };
  let cat = null, human = null, dog = null, mark = null;
  const busy = () => st.phase !== 'idle' && st.phase !== 'done';
  const go = ph => { st.phase = ph; st.t = 0; };

  // ce que F ferait ici : { kind, tree } ou null
  function near(A) {
    const k = A.kit;
    if (!k.ground || busy()) return null;
    const dBox = wallBetween(k.x, k.z, BOX_C[0], BOX_C[2]) ? 1e9 : Math.hypot(k.x - BOX_C[0], k.z - BOX_C[2]);
    if (A.kind === 'cat') {
      if (dBox < 46 && k.y < 3) return { kind: poops.length >= MAX_POOPS ? 'plein' : 'caca' };
      // (le chat ne fait plus pipi contre les arbres : seul le berger lève la patte)
    }
    if (A.kind === 'dog') { const t = treeNear(k, 55); if (t !== null) return { kind: 'pipi', tree: t }; }
    if (A.kind === 'human' && dBox < 75) return { kind: poops.length ? 'nettoyer' : 'propre' };
    return null;
  }

  // l'arbre le plus proche (dehors, au sol), à moins de dmax de l'écorce
  function treeNear(k, dmax) {
    if (inRoomL(k.x, k.z) || k.y > 3) return null;
    let best = null, bd = 1e9;
    TREE_SHAPES.forEach((T, i) => { const d = Math.hypot(k.x - T.x, k.z - T.z) - T.trunkR(4); if (d < dmax && d < bd) { bd = d; best = i; } });
    return best;
  }

  function start(A, what) {
    if (busy() || !what || !['caca', 'pipi', 'nettoyer'].includes(what.kind)) return false;
    st.kind = what.kind; st.who = A.kind; st.camFree = false; st.i = 0; st.strokes = 0; st.poop = null;
    A.sitTarget = 0;
    if (what.kind === 'pipi') {
      const T = TREE_SHAPES[what.tree], k = A.kit;
      let ux = k.x - T.x, uz = k.z - T.z; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l;
      const R = T.trunkR(4);
      st.tree = what.tree; st.side = [ux, uz];
      if (A.kind === 'dog') {
        // le chien : le nez contre l'écorce pour renifler, puis le long du tronc, l'arrière-train à sa hauteur, la patte
        // côté arbre levée ; il part du côté où il allait (le tronc à sa droite ou à sa gauche)
        const t1 = [-uz, ux], cur = [Math.cos(k.yaw), -Math.sin(k.yaw)], right = t1[0] * cur[0] + t1[1] * cur[1] >= 0;
        st.tan = right ? t1 : [uz, -ux]; st.sd = right ? 1 : -1;
        const Rl = T.trunkR(11) + 11.5;
        st.sniff = [T.x + ux * (R + 19), T.z + uz * (R + 19)];
        st.spot = [T.x + ux * Rl + st.tan[0] * 9.3, T.z + uz * Rl + st.tan[1] * 9.3];
      } else {
        st.sniff = [T.x + ux * (R + 9.5 * K), T.z + uz * (R + 9.5 * K)];
        st.spot = [T.x + ux * (R + 11.5 * K), T.z + uz * (R + 11.5 * K)];
      }
      go('toTree');
    } else if (what.kind === 'caca') go('toBox');
    else { scoop.held = false; go('toBin'); }
    return true;
  }
  function leave() {
    if (!busy()) { if (st.phase === 'done') { st.phase = 'idle'; st.kind = null; } return; }
    go('stop');
  }

  function walkTo(kit, x, z, speed, tol = 1.0) {
    const dx = x - kit.x, dz = z - kit.z, d = Math.hypot(dx, dz);
    if (d < tol) return null;
    return { dx: dx / d, dz: dz / d, speed: Math.min(speed, 6 + d * 2.2) };
  }
  function settle(kit, x, z, yaw, dt, rate = 4, tol = 0.05) {
    const k = 1 - Math.exp(-dt * rate);
    if (x !== null) { kit.x += (x - kit.x) * k; kit.z += (z - kit.z) * k; }
    const dy = wrap(yaw - kit.yaw); kit.yaw += dy * k;
    return Math.abs(dy) < tol && (x === null || Math.hypot(x - kit.x, z - kit.z) < 0.5);
  }
  // tourner sur place à vitesse réglée (rad/s), sans glisser
  function turnTo(kit, yaw, dt, rate = 3.2) { const d = wrap(yaw - kit.yaw), s = Math.sign(d) * Math.min(Math.abs(d), rate * dt); kit.yaw += s; return Math.abs(d) < 0.03; }
  const yawTo = (kit, x, z) => Math.atan2(-(z - kit.z), x - kit.x);
  // point du monde -> repère de l'humain (x devant, y haut, z à droite)
  const toHuman = (kit, w) => { const c = Math.cos(kit.yaw), s = Math.sin(kit.yaw), dx = w[0] - kit.x, dz = w[2] - kit.z; return [c * dx - s * dz, w[1] - kit.y, s * dx + c * dz]; };
  const rearOf = (kit, back = 9.2 * K, up = 3.2 * K) => [kit.x - Math.cos(kit.yaw) * back, kit.y + up, kit.z + Math.sin(kit.yaw) * back];

  /* ---------- le chat : la crotte ---------- */
  function updatePoop(dt, A, out) {
    const k = A.kit, P = st.phase;
    out.lock = P !== 'stop';
    switch (P) {
      case 'toBox': {
        out.drive = walkTo(k, ENTRY[0], ENTRY[2], 30 * K + 8, 1.2);
        if ((!out.drive && k.speed < 6) || st.t > 14) go('aim');
        break;
      }
      case 'aim': {                                            // il regarde la litière, l'arrière-train qui remue un peu
        settle(k, ENTRY[0], ENTRY[2], yawTo(k, IN[0], IN[2]), dt, 6);
        if (st.t > 0.6) { hopTo(A, IN.slice(), gravity, 5.5); go('hopIn'); }
        break;
      }
      case 'hopIn': { if (!A.hop && k.ground) go('dig'); break; }
      case 'dig': {                                            // il gratte un trou, face au mur
        settle(k, IN[0], IN[2], YAW_WALL, dt, 3);
        if (st.t > 2.2) go('turn');
        break;
      }
      case 'turn': {                                           // demi-tour dans le bac
        settle(k, IN[0], IN[2], k.yaw, dt, 3);
        if (turnTo(k, YAW_ROOM, dt, 3.4) || st.t > 1.6) go('squat');
        break;
      }
      case 'squat': {                                          // accroupi, la queue tendue, il pousse un peu
        settle(k, IN[0], IN[2], YAW_ROOM, dt, 3);
        A.sitTarget = 1; A.sitMax = 0.3;
        if (st.t > 1.9 && !st.poop) {
          const r = rearOf(k, 8.6 * K, 2.6 * K);
          st.poop = { p: [r[0], r[1], r[2]], yaw: k.yaw + 0.4, cover: 0, on: false, vy: 0, y0: LIT.level };
          poops.push(st.poop);
        }
        if (st.t > 3.4) { A.sitTarget = 0; go('rise'); }
        break;
      }
      case 'rise': { if (st.t > 0.6) { A.sitMax = 1; go('turn2'); } break; }
      case 'turn2': {                                          // il se retourne vers sa crotte
        settle(k, IN[0], IN[2], k.yaw, dt, 3);
        const tg = st.poop ? yawTo(k, st.poop.p[0], st.poop.p[2]) : YAW_WALL;
        if (turnTo(k, tg, dt, 3.2) || st.t > 1.6) go('sniff');
        break;
      }
      case 'sniff': { if (st.t > 1.0) { st.strokes = 0; go('cover'); } break; }
      case 'cover': {                                          // il la recouvre à coups de patte
        const n = Math.floor(st.t / 0.42);
        if (n > st.strokes) { st.strokes = n; if (st.poop) st.poop.cover = Math.min(1, st.poop.cover + 0.2); }
        if (st.t > 2.6) { if (st.poop) st.poop.cover = 1; go('turn3'); }
        break;
      }
      case 'turn3': {
        settle(k, IN[0], IN[2], k.yaw, dt, 3);
        if (turnTo(k, yawTo(k, EXIT[0], EXIT[2]), dt, 3.4) || st.t > 1.6) { hopTo(A, EXIT.slice(), gravity, 5); go('hopOut'); }
        break;
      }
      case 'hopOut': { if (!A.hop && k.ground) go('shake'); break; }
      case 'shake': { if (st.t > 0.8) go('done'); break; }     // il secoue une patte et s'en va, très digne
      case 'stop': { A.sitTarget = 0; A.sitMax = 1; go('done'); break; }
    }
  }

  /* ---------- le chat : le pipi contre un arbre ---------- */
  function updatePee(dt, A, out) {
    const k = A.kit, P = st.phase, T = TREE_SHAPES[st.tree];
    out.lock = P !== 'stop';
    const facing = Math.atan2(st.side[1], -st.side[0]);          // tourné vers le tronc
    switch (P) {
      case 'toTree': {
        out.drive = walkTo(k, st.sniff[0], st.sniff[1], 30 * K + 8, 1.2);
        if ((!out.drive && k.speed < 6) || st.t > 14) go('sniff');
        break;
      }
      case 'sniff': {                                          // il renifle l'écorce
        settle(k, st.sniff[0], st.sniff[1], facing, dt, 4);
        if (st.t > 1.6) go('turn');
        break;
      }
      case 'turn': {                                           // il se retourne, l'arrière contre le tronc
        settle(k, st.spot[0], st.spot[1], k.yaw, dt, 3);
        if (turnTo(k, wrap(facing + Math.PI), dt, 3.4) || st.t > 1.8) {
          const y = 6.6 * K, R = T.trunkR(y) + 0.3;
          const Rb = T.trunkR(0) + 2.4;
          mark = { p: [T.x + st.side[0] * R, y, T.z + st.side[1] * R], n: [st.side[0], 0, st.side[1]], base: [T.x + st.side[0] * Rb, T.z + st.side[1] * Rb], k: 0, age: 0, puddle: 0 };
          marks.push(mark); if (marks.length > 8) marks.shift();
          go('spray');
        }
        break;
      }
      case 'spray': {                                          // la queue droite qui frémit, un petit jet contre l'écorce
        settle(k, st.spot[0], st.spot[1], wrap(facing + Math.PI), dt, 3);
        if (st.t > 0.35 && st.t < 2.1) {
          const r = rearOf(k, 8.8 * K, 6.0 * K), n = Math.ceil(dt * 55);
          for (let i = 0; i < n; i++) {
            const tgt = [mark.p[0] + (Math.random() - 0.5) * 2.2, mark.p[1] + (Math.random() - 0.4) * 2.0, mark.p[2] + (Math.random() - 0.5) * 2.2];
            const tt = 0.11 + Math.random() * 0.03;
            drops.push({ p: r.slice(), v: [(tgt[0] - r[0]) / tt, (tgt[1] - r[1]) / tt + 0.5 * gravity * 0.6 * tt, (tgt[2] - r[2]) / tt], life: 0.5 });
          }
          mark.k = Math.min(1, mark.k + dt / 1.6);
          mark.puddle = Math.min(1, mark.puddle + dt / 2.2);
        }
        if (st.t > 2.6) go('after');
        break;
      }
      case 'after': { if (st.t > 1.0) go('done'); break; }    // il gratte un peu le sol et repart
      case 'stop': { go('done'); break; }
    }
  }

  /* ---------- le chien : la patte levée contre un arbre ---------- */
  function updateDogPee(dt, A, out) {
    const k = A.kit, P = st.phase, T = TREE_SHAPES[st.tree];
    out.lock = P !== 'stop';
    const facing = Math.atan2(st.side[1], -st.side[0]), along = Math.atan2(-st.tan[1], st.tan[0]);
    switch (P) {
      case 'toTree': {
        out.drive = walkTo(k, st.sniff[0], st.sniff[1], 40, 1.5);
        if ((!out.drive && k.speed < 6) || st.t > 14) go('sniff');
        break;
      }
      case 'sniff': {                                          // le nez sur l'écorce, il renifle longuement
        settle(k, st.sniff[0], st.sniff[1], facing, dt, 4);
        if (st.t > 2.0) go('turn');
        break;
      }
      case 'turn': {                                           // deux pas de côté pour se mettre le long du tronc
        out.drive = walkTo(k, st.spot[0], st.spot[1], 22, 1.0);
        if ((!out.drive && k.speed < 5) || st.t > 3) go('align');
        break;
      }
      case 'align': {
        if (settle(k, st.spot[0], st.spot[1], along, dt, 5, 0.06) || st.t > 1.2) {
          // le jet part du ventre (un peu devant les pattes arrière) vers l'écorce la plus proche, à mi-hauteur de la patte
          const c = Math.cos(k.yaw), s = Math.sin(k.yaw), o = [k.x - c * 3 + s * st.sd * 1.2, k.z + s * 3 + c * st.sd * 1.2];
          let nx = o[0] - T.x, nz = o[1] - T.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
          const y = 8.5, R = T.trunkR(y) + 0.3, Rb = T.trunkR(0) + 2.6;
          mark = { p: [T.x + nx * R, y, T.z + nz * R], n: [nx, 0, nz], base: [T.x + nx * Rb, T.z + nz * Rb], k: 0, age: 0, puddle: 0, big: 1.6 };
          marks.push(mark); if (marks.length > 8) marks.shift();
          go('spray');
        }
        break;
      }
      case 'spray': {                                          // la patte levée, un jet régulier contre l'écorce
        settle(k, st.spot[0], st.spot[1], along, dt, 3);
        if (st.t > 0.55 && st.t < 2.5) {
          const c = Math.cos(k.yaw), s = Math.sin(k.yaw), n = Math.ceil(dt * 70);
          const r = [k.x - c * 3 + s * st.sd * 1.2, k.y + 8.8, k.z + s * 3 + c * st.sd * 1.2];
          for (let i = 0; i < n; i++) {
            const tgt = [mark.p[0] + (Math.random() - 0.5) * 2.6, mark.p[1] + (Math.random() - 0.4) * 2.4, mark.p[2] + (Math.random() - 0.5) * 2.6];
            const tt = 0.13 + Math.random() * 0.03;
            drops.push({ p: r.slice(), v: [(tgt[0] - r[0]) / tt, (tgt[1] - r[1]) / tt + 0.5 * gravity * 0.6 * tt, (tgt[2] - r[2]) / tt], life: 0.5, s: 2.0 });
          }
          mark.k = Math.min(1, mark.k + dt / 1.7);
          mark.puddle = Math.min(1, mark.puddle + dt / 2.0);
        }
        if (st.t > 3.0) go('after');
        break;
      }
      case 'after': { if (st.t > 1.45) go('done'); break; }   // il gratte le sol de ses pattes arrière, l'air fier
      case 'stop': { go('done'); break; }
    }
  }

  /* ---------- l'humain : nettoyer la litière ---------- */
  function updateClean(dt, A, out) {
    const k = A.kit, P = st.phase;
    out.lock = P !== 'stop';
    const left = poops.filter(p => !p.on);
    const hand = (w, lift = 0) => { const m = toHuman(k, [w[0], w[1] + lift, w[2]]); out.handR = m; };
    // la pale vise un point du monde ; la main se place en retrait, le long de la pelle
    const aimScoop = (tip, back = SC.L + SC.bl * 0.5, up = 3.5) => {
      scoop.tipW = tip;
      const d = [tip[0] - k.x, 0, tip[2] - k.z], l = Math.hypot(d[0], d[2]) || 1;
      hand([tip[0] - d[0] / l * back * 0.92, tip[1] + up, tip[2] - d[2] / l * back * 0.92]);
    };
    switch (P) {
      case 'toBin': {
        out.drive = walkTo(k, BIN_SPOT[0], BIN_SPOT[2], 46, 1.5);
        if ((!out.drive && k.speed < 6) || st.t > 16) go('faceBin');
        break;
      }
      case 'faceBin': { if (settle(k, BIN_SPOT[0], BIN_SPOT[2], yawTo(k, BIN_TOP[0], BIN_TOP[2]), dt, 5) || st.t > 1.2) go('take'); break; }
      case 'take': {                                           // il prend la pelle posée sur la poubelle
        settle(k, BIN_SPOT[0], BIN_SPOT[2], yawTo(k, BIN_TOP[0], BIN_TOP[2]), dt, 5);
        hand(SCOOP_REST.grip, 2 * (1 - smooth(st.t / 0.6)));
        if (st.t > 0.7) { scoop.held = true; go('toLit'); }
        break;
      }
      case 'toLit': {
        scoop.tipW = null;
        out.drive = walkTo(k, FRONT[0], FRONT[2], 30, 1.2);
        if ((!out.drive && k.speed < 6) || st.t > 10) go('face');
        break;
      }
      case 'face': { if (settle(k, FRONT[0], FRONT[2], YAW_WALL, dt, 5) || st.t > 1.2) { A.sitTarget = 1; go('squat'); } break; }
      case 'squat': {
        settle(k, FRONT[0], FRONT[2], YAW_WALL, dt, 5);
        if (left.length) aimScoop([left[0].p[0], LIT.level + 4, left[0].p[2]], undefined, 4);
        if (st.t > 1.1) go(left.length ? 'reach' : 'stand');
        break;
      }
      case 'reach': {                                          // la pale au-dessus de la crotte
        const p = left[0]; if (!p) { go('stand'); break; }
        settle(k, FRONT[0], FRONT[2], YAW_WALL, dt, 5);
        aimScoop([p.p[0], LIT.level + lerp(4, 1.6, smooth(st.t / 0.45)), p.p[2]]);
        if (st.t > 0.5) go('dig');
        break;
      }
      case 'dig': {                                            // elle glisse dessous
        const p = left[0]; if (!p) { go('stand'); break; }
        const u = smooth(st.t / 0.4);
        aimScoop([p.p[0] - 1.5 * (1 - u), LIT.level + 0.4, p.p[2]], undefined, 2.5);
        if (st.t > 0.45) { p.on = true; st.i++; go('lift'); }
        break;
      }
      case 'lift': {                                           // il la soulève, secoue pour faire tomber la litière propre
        const prev = poops.filter(p => p.on).pop(), u = smooth(st.t / 0.4);
        const base = prev ? prev.p : BOX_C;
        aimScoop([base[0], LIT.level + 0.4 + 5 * u, base[2]], undefined, 3);
        scoop.roll = 0.12 * Math.sin(st.t * 38) * smooth((st.t - 0.4) / 0.1);
        if (st.t > 0.75) { scoop.roll = 0; go(poops.some(p => !p.on) ? 'reach' : 'stand'); }
        break;
      }
      case 'stand': { A.sitTarget = 0; scoop.tipW = null; out.handR = [24, 52, 9]; if (st.t > 1.0) go('toBin2'); break; }
      case 'toBin2': {
        out.handR = [24, 52, 9];
        out.drive = walkTo(k, BIN_SPOT[0], BIN_SPOT[2], 30, 1.5);
        if ((!out.drive && k.speed < 6) || st.t > 10) go('face2');
        break;
      }
      case 'face2': { out.handR = [24, 52, 9]; if (settle(k, BIN_SPOT[0], BIN_SPOT[2], yawTo(k, BIN_TOP[0], BIN_TOP[2]), dt, 5) || st.t > 1.2) go('tip'); break; }
      case 'tip': {                                            // au-dessus de la poubelle, il retourne la pelle
        settle(k, BIN_SPOT[0], BIN_SPOT[2], yawTo(k, BIN_TOP[0], BIN_TOP[2]), dt, 5);
        aimScoop([BIN_TOP[0], BIN.h + 6, BIN_TOP[2]], undefined, 3);
        scoop.roll = 1.9 * smooth((st.t - 0.3) / 0.4);
        if (st.t > 0.75) for (let i = poops.length - 1; i >= 0; i--) if (poops[i].on) poops.splice(i, 1);   // elles tombent dans le sac
        if (st.t > 1.3) { scoop.roll = 0; go('put'); }
        break;
      }
      case 'put': {                                            // il repose la pelle sur la poubelle
        scoop.tipW = null;
        hand(SCOOP_REST.grip, 2 * (1 - smooth(st.t / 0.5)));
        if (st.t > 0.6) { scoop.held = false; go('done'); }
        break;
      }
      case 'stop': {
        A.sitTarget = 0;
        for (const p of poops) if (p.on) { p.on = false; p.cover = 1; }   // interrompu : les crottes retombent dans le bac
        scoop.held = false; scoop.tipW = null; scoop.roll = 0; go('done');
        break;
      }
    }
  }

  // Une image : les scènes, puis ce qui bouge tout seul (la crotte qui tombe, les gouttes, les traces qui sèchent).
  function update(dt, who) {
    cat = who.cat; human = who.human; dog = who.dog;
    const out = { cat: { drive: null, crouch: 0, lock: false, bow: 0 }, dog: { drive: null, crouch: 0, lock: false, bow: 0 }, human: { drive: null, lock: false, handR: null, lookAt: null } };
    if (busy()) {
      st.t += dt;
      if (st.kind === 'caca') updatePoop(dt, cat, out.cat);
      else if (st.kind === 'pipi' && st.who === 'dog') updateDogPee(dt, dog, out.dog);
      else if (st.kind === 'pipi') updatePee(dt, cat, out.cat);
      else if (st.kind === 'nettoyer') updateClean(dt, human, out.human);
      if (st.kind !== 'nettoyer') {                             // la tête : il renifle, regarde ses pattes qui grattent
        const P = st.phase;
        out[st.who === 'dog' ? 'dog' : 'cat'].bow = P === 'dig' ? 0.45 : P === 'cover' ? 0.5 : P === 'sniff' ? (st.who === 'dog' ? 0.8 : 0.62) * smooth(st.t / 0.4) : 0;
      }
      if (st.kind === 'nettoyer' && st.phase !== 'stop') out.human.lookAt = [BOX_C[0], LIT.level, BOX_C[2]];
    }
    // la crotte tombe sur la litière, puis s'enfonce quand elle est recouverte
    for (const p of poops) {
      if (p.on) continue;
      const floor = LIT.level - 0.55 * p.cover;
      if (p.p[1] > floor) { p.vy -= gravity * dt; p.p[1] = Math.max(floor, p.p[1] + p.vy * dt); } else { p.vy = 0; p.p[1] = floor; }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.life -= dt;
      d.v[1] -= gravity * 0.6 * dt;
      for (let k = 0; k < 3; k++) d.p[k] += d.v[k] * dt;
      const T = st.tree !== null ? TREE_SHAPES[st.tree] : null;
      const inTrunk = T && Math.hypot(d.p[0] - T.x, d.p[2] - T.z) < T.trunkR(Math.max(0, d.p[1]));
      if (d.life <= 0 || d.p[1] < 0.2 || inTrunk) drops.splice(i, 1);
    }
    for (const m of marks) if (m !== mark || !busy()) m.age += dt;       // la trace sèche en une minute environ
    for (let i = marks.length - 1; i >= 0; i--) if (marks[i].age > 70) marks.splice(i, 1);
    return out;
  }

  // posture du chat pendant ces scènes : pattes avant qui grattent ou recouvrent, queue tendue ou dressée, petits tremblements
  function pose(gait, A, J) {
    const o = { wiggle: 0, rear: 0, lookAt: null, lookW: 0 };
    if (!busy() || st.kind === 'nettoyer') return o;
    const P = st.phase, t = st.t;
    if (A.kind === 'dog') {
      if (P === 'spray') {                                     // la patte arrière côté tronc se lève, cuisse ouverte, genou plié
        const e = smooth(t / 0.45) * (1 - smooth((t - 2.6) / 0.4)), i = st.sd > 0 ? 2 : 3, f = gait.feet[i], r = J[i][3];
        const tg = [r[0] + 1.0, 11.0, st.sd * 10.5];
        f.dx = lerp(f.dx, tg[0] - r[0], e); f.dy = lerp(f.dy, tg[1] - r[1], e); f.dz = lerp(f.dz, tg[2] - r[2], e);
        f.abMax = lerp(0.45, 1.15, e); f.curl = lerp(f.curl, 0.8, e);
        if (e > 0.01) { f.planted = 0; f.free = true; }
        // le poids passe sur les trois autres pattes : le corps penche un peu de l'autre côté, l'autre patte arrière se rentre
        gait.body.roll -= st.sd * 0.075 * e;
        const j = i === 2 ? 3 : 2; gait.feet[j].dz += st.sd * 0.9 * e;
        gait.tail.lift = lerp(gait.tail.lift, (gait.tail.lift || 0) + 0.3, e);
        o.wiggle = 0.012 * Math.sin(t * 9) * e;
      }
      if (P === 'after') {                                     // de grands coups de patte arrière vers l'arrière, l'une après l'autre
        const per = 0.34, n = Math.floor(t / per), u = (t % per) / per;
        if (n < 4) {
          const i = 2 + (n % 2), f = gait.feet[i], w = Math.sin(Math.PI * u);
          f.dx -= 7.5 * smooth(u / 0.6) * (1 - smooth((u - 0.6) / 0.4)); f.dy += 2.4 * w * w; f.planted = 0; f.curl = 0.9 * w;
          gait.body.pitch -= 0.04 * w;
        }
      }
      return o;
    }
    const lift = (i, target, curl) => { const f = gait.feet[i], r = J[i][3]; f.dx = target[0] - r[0]; f.dy = target[1] - r[1]; f.dz = target[2] - r[2]; f.planted = 0; f.free = true; f.curl = curl; f.wrist = -0.4; };
    // un coup de patte dans la litière : en avant puis ramené (gratter), ou en arrière puis poussé (recouvrir)
    const rake = (period, fwd) => {
      const n = Math.floor(t / period), i = n % 2, u = (t % period) / period, r = J[i][3], side = i === 0 ? 1 : -1;
      const a = fwd ? [r[0] + 3.6, 2.4, side * 1.7] : [r[0] - 0.6, 2.2, side * 1.6];
      const b = fwd ? [r[0] + 3.4, 0.35, side * 1.6] : [r[0] + 4.2, 0.4, side * 1.4];
      const c = fwd ? [r[0] - 1.4, 0.35, side * 1.6] : [r[0] + 0.8, 0.9, side * 1.6];
      let tg;
      if (u < 0.3) tg = r.map((v, k) => lerp(k === 2 ? side * 1.75 : v, a[k], smooth(u / 0.3)));
      else if (u < 0.45) tg = a.map((v, k) => lerp(v, b[k], smooth((u - 0.3) / 0.15)));
      else if (u < 0.8) tg = b.map((v, k) => lerp(v, c[k], smooth((u - 0.45) / 0.35)));
      else tg = c.map((v, k) => lerp(v, k === 2 ? side * 1.75 : r[k], smooth((u - 0.8) / 0.2)));
      lift(i, tg, 0.5);
      gait.body.roll += side * 0.03 * Math.sin(Math.PI * u);
    };
    if (P === 'aim') o.wiggle = 0.06 * Math.sin(t * 15) * smooth(t / 0.3);
    if (P === 'dig' && t > 0.3) rake(0.46, true);
    if (P === 'cover') rake(0.42, false);
    if (P === 'squat' || P === 'rise') {                       // queue tendue, un peu relevée ; il pousse par petites secousses
      const e = P === 'squat' ? smooth(t / 0.5) : 1 - smooth(t / 0.5);
      gait.tail.lift = lerp(gait.tail.lift, 1.05, e); gait.tail.base = lerp(gait.tail.base ?? 0.18, 0.5, e); gait.tail.sway *= 1 - 0.8 * e; gait.tail.wrap = 0; gait.tail.flick = 0;
      gait.body.flex += 0.35 * e;                              // le dos s'arrondit un peu
      gait.body.roll += 0.015 * Math.sin(t * 31) * e;
      gait.head.pitch -= 0.12 * e;
      o.ears = { back: 0.22 * e, out: 0.3 * e, turn: 0.15 * e };   // oreilles un peu couchées sur les côtés : il se concentre
    }
    if (P === 'spray') {                                       // queue dressée toute droite qui frémit, il piétine des pattes arrière
      const e = smooth(t / 0.35) * (1 - smooth((t - 2.2) / 0.4));
      gait.tail.lift = lerp(gait.tail.lift, 1.55, e); gait.tail.base = 0.55; gait.tail.sway = 0.05 * e; gait.tail.freq = 11; gait.tail.flick = 0.06 * Math.sin(t * 47) * e;
      gait.body.pitch -= 0.07 * e; gait.body.y += 0.4 * e;
      for (const i of [2, 3]) { const f = gait.feet[i]; f.dy += 0.7 * Math.max(0, Math.sin(t * 11 + (i === 2 ? 0 : Math.PI))) * e; }
      o.wiggle = 0.02 * Math.sin(t * 22) * e;
      o.ears = { back: 0.1 * e, out: 0.15 * e, turn: 0.3 * e };
    }
    if (P === 'sniff') o.alert = 0.5;                         // il renifle : oreilles en avant
    if (P === 'after' && st.kind === 'pipi') {                 // il gratte le sol d'une patte arrière, en repartant
      const i = 2 + (Math.floor(t / 0.3) % 2), u = (t % 0.3) / 0.3;
      gait.feet[i].dx -= 2.2 * Math.sin(Math.PI * u); gait.feet[i].dy += 1.0 * Math.sin(Math.PI * u); gait.feet[i].planted = 0;
    }
    if (P === 'shake') {                                       // une patte avant secouée, très vite
      const u = clamp(t / 0.6, 0, 1), r = J[0][3];
      if (u < 1) lift(0, [r[0] + 1.6, 2.6 + 0.6 * Math.sin(t * 40), 1.9 + 0.4 * Math.sin(t * 40)], 0.6);
    }
    return o;
  }

  // cadrages : la litière de trois quarts depuis la pièce ; l'arbre, de côté
  const camDir = (lx, lz) => { const d = dirW(lx, 0, lz); return Math.atan2(d[0], d[2]); };
  const CAMS = {
    caca: { tgt: W(LIT.x - 2, 7, LIT.z), az: camDir(-0.78, -0.62), el: 0.34, dist: 78 },
    nettoyer: { tgt: W(LIT.x - 14, 24, (LIT.z + BIN.z) / 2), az: camDir(-0.55, 0.83), el: 0.26, dist: 165 },       // de son côté droit : la pelle
  };
  const CAM_STAND = { tgt: W(LIT.x - 18, 44, (LIT.z + BIN.z) / 2), az: camDir(-0.55, 0.83), el: 0.2, dist: 215 };
  function camOf() {
    if (st.kind === 'nettoyer' && !['squat', 'reach', 'dig', 'lift'].includes(st.phase)) return CAM_STAND;   // debout : toute sa hauteur
    if (st.kind !== 'pipi') return CAMS[st.kind];
    if (st.who === 'dog') {                                     // de trois quarts arrière, du côté libre : la patte levée, le tronc
      const s = st.side, tn = st.tan; let ex = -tn[0] * 0.95 + s[0] * 0.3, ez = -tn[1] * 0.95 + s[1] * 0.3;   // presque de dos : le jet passe sous la patte levée, jusqu'au tronc
      return { tgt: [st.spot[0] - s[0] * 4, 10, st.spot[1] - s[1] * 4], az: Math.atan2(ex, ez), el: 0.24, dist: 90 };
    }
    const T = TREE_SHAPES[st.tree], s = st.side, side = [-s[1], s[0]];
    const c = [st.spot[0] - s[0] * 2, 7, st.spot[1] - s[1] * 2];
    return { tgt: c, az: Math.atan2(side[0] + s[0] * 0.35, side[1] + s[1] * 0.35), el: 0.18, dist: 72 + 0 * T.k };
  }
  const cinematic = () => busy() && st.phase !== 'stop' && !['toBox', 'toTree', 'toBin'].includes(st.phase);

  // raccourcis de l'aide : où poser le personnage pour que la bulle F propose la scène tout de suite
  // (devant la litière, ou au pied de l'arbre le plus proche du départ, de l'autre côté du tronc : les autres personnages,
  // restés près du départ, ne passent pas devant la caméra) ; { x, z, yaw } dans le monde
  function spotFor(what) {
    if (what === 'caca' || what === 'nettoyer') {
      const p = what === 'caca' ? W(X0 - 26, 0, LIT.z + 3) : W(X0 - 46, 0, LIT.z);
      return { x: p[0], z: p[2], yaw: Math.atan2(-(BOX_C[2] - p[2]), BOX_C[0] - p[0]) };
    }
    // le berger va à l'arbre le plus proche du milieu du jardin, le chat au suivant : ils ne se gênent pas si on enchaîne les deux
    const order = TREE_SHAPES.map((T, i) => [Math.hypot(T.x, T.z), i]).sort((p, q) => p[0] - q[0]);
    const T = TREE_SHAPES[order[what === 'pipiChien' ? 0 : Math.min(1, order.length - 1)][1]], l = Math.hypot(T.x, T.z) || 1, ux = T.x / l, uz = T.z / l;
    const r = T.trunkR(4) + (what === 'pipiChien' ? 34 : 22), x = T.x + ux * r, z = T.z + uz * r;
    return { x, z, yaw: Math.atan2(-(T.z - z), T.x - x) };
  }

  return {
    st, poops, drops, marks, scoop, near, start, leave, update, pose, camOf, busy, spotFor, LIT, BIN, SC,
    get cinematic() { return cinematic(); },
    busyFor: A => busy() && A.kind === (st.kind === 'nettoyer' ? 'human' : st.who),
  };
}

export { createLitiere, buildLitter, buildLitterProps, LITTER_SOLIDS, LITTER_OCC, LIT, BIN, PAL as LITTER_PAL, SC as SCOOP, SCOOP_REST };
