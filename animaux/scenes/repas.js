// Le repas : G près de sa gamelle (dans le salon, à gauche en entrant), le chat ou le berger va manger ses croquettes.
// L'animal marche jusqu'à sa gamelle, se place face à elle, renifle, puis mange par bouchées :
// - le chat se tasse un peu sur ses pattes, plonge le museau, se redresse à peine pour mâcher en penchant la tête
//   d'un côté puis de l'autre (il mâche avec les dents du fond), puis se lèche les babines et s'assoit, repu ;
// - le berger plonge la tête au fond de sa grande gamelle et avale à toute vitesse en poussant les croquettes,
//   la queue qui remue, puis relève la tête, content.
// Le tas de croquettes baisse à chaque bouchée ; la gamelle se remplit de nouveau quand l'animal est parti.
// L'eau (mode 'water', F près de la gamelle d'eau) : même approche, puis l'animal lape. Le chat, tête basse et immobile,
// donne de petits coups de langue rapides (la gueule s'entrouvre à peine, quatre fois par seconde) ; le berger lape
// bruyamment, toute la tête qui accompagne chaque coup de langue, la queue qui remue. Des ronds se forment à la surface
// (ripples, que main.js dessine) et le niveau baisse ; la gamelle se remplit de nouveau quand l'animal est parti.
// Comme pour l'arbre à chat et les fauteuils, ce module ne dessine rien : il conduit l'animal et dit comment poser sa tête.
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';
import { toW, toL, dirW, yawOf, ROOM } from '../decor/formes.js?v=3a843b11ee';
import { GAMELLES, EAUX } from '../decor/salon.js?v=3a843b11ee';
import { CAT_SIZE as K } from '../chat/squelette.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

// Réglages par espèce. mouth : où tombe la gueule, tête baissée (repère de l'animal : devant, côté) ;
// eat : durée du repas (s) ; bite : part de la gamelle mangée par seconde ; reach : distance d'où G fonctionne ;
// cam : cadrage de profil pendant le repas (dir : d'où regarde la caméra, dans le repère du salon).
const SPEC = {
  cat: { mouth: { fwd: 9.2 * K, side: -2.8 * K }, speed: 26 * K, eat: 7.5, bite: 0.075, reach: 75, crouch: 0.32, cam: { h: 7 * K, dist: 58 * K, el: 0.20, back: 4 * K, dir: [0.92, -0.38] } },
  dog: { mouth: { fwd: 14.2, side: 0 }, speed: 34, eat: 6.0, bite: 0.11, reach: 85, crouch: 0.12, cam: { h: 12, dist: 76, el: 0.20, back: 9, dir: [1, -0.1] } },
};
// les animaux mangent face au mur du fond (+z du salon), en arrivant par l'ouverture de la pièce
const FACE = [0, 1];

// boire : durée, part de la gamelle bue par seconde, et la gueule un peu plus près du bord (l'eau est plus basse)
const DRINK = { cat: { T: 5.2, sip: 0.05, mouth: 0.4 * K }, dog: { T: 4.6, sip: 0.08, mouth: 0.4 } };

function createRepas(kind, mode = 'kibble') {
  const water = mode === 'water', S = water ? { ...SPEC[kind], mouth: { ...SPEC[kind].mouth, fwd: SPEC[kind].mouth.fwd + DRINK[kind].mouth } } : SPEC[kind], B = water ? EAUX[kind] : GAMELLES[kind];
  const st = { phase: 'idle', t: 0, level: 1, camFree: false, side: 1, path: [], eatT: 0, bow: 0, away: 0 };
  const ripples = [];                                     // ronds dans l'eau : { age, k (force) }
  const bowlW = toW(B.x, 0, B.z);
  const yaw = yawOf(FACE[0], FACE[1]);
  const f = [Math.cos(yaw), -Math.sin(yaw)], sd = [Math.sin(yaw), Math.cos(yaw)];
  // place de l'animal : sa gueule (tête baissée) au-dessus du centre de la gamelle
  const SPOT = { x: bowlW[0] - f[0] * S.mouth.fwd - sd[0] * S.mouth.side, z: bowlW[2] - f[1] * S.mouth.fwd - sd[1] * S.mouth.side, yaw };
  const PRE = { x: SPOT.x - f[0] * 12, z: SPOT.z - f[1] * 12 };
  const spotL = toL(SPOT.x, 0, SPOT.z);

  const busy = () => st.phase !== 'idle' && st.phase !== 'done';
  const go = ph => { st.phase = ph; st.t = 0; st.from = st.bow; st.fromCrouch = st.crouch || 0; };
  const distance = kit => Math.hypot(kit.x - bowlW[0], kit.z - bowlW[2]);
  const near = kit => kit.ground && kit.y < 3 && distance(kit) < S.reach;

  function start(A) {
    if (busy()) return false;
    const kit = A.kit, p = toL(kit.x, 0, kit.z);
    A.sitTarget = 0; st.camFree = false; st.side = 1; st.eatT = 0;
    // s'il est du côté de la pièce, il fait d'abord le tour par l'avant pour arriver face à sa gamelle
    st.path = [];
    if (p[2] > spotL[2] - 4) {
      const x = clamp(p[0], ROOM.x0 + 14, ROOM.x1 - 14), w = toW(x, 0, spotL[2] - 18);
      st.path.push({ x: w[0], z: w[2] });
    }
    st.path.push(PRE);
    go('toBowl');
    return true;
  }
  // une commande de déplacement interrompt le repas : il relève la tête
  function interrupt() { if (busy()) go('stop'); else if (st.phase === 'done') st.phase = 'idle'; }

  function walkTo(kit, x, z, speed, tol = 1.2) {
    const dx = x - kit.x, dz = z - kit.z, d = Math.hypot(dx, dz);
    if (d < tol) return null;
    return { dx: dx / d, dz: dz / d, speed: Math.min(speed, 5 + d * 2.0) };
  }
  function settle(kit, x, z, yw, dt, rate = 4) {
    const k = 1 - Math.exp(-dt * rate);
    kit.x += (x - kit.x) * k; kit.z += (z - kit.z) * k;
    const dy = wrap(yw - kit.yaw); kit.yaw += dy * k;
    return Math.abs(dy) < 0.04 && Math.hypot(x - kit.x, z - kit.z) < 0.3;
  }

  // Une image. Renvoie la conduite (drive), la tête (bow, headAdd, neckAdd), le tassement (crouch),
  // la queue (wag : 0 à 1, le chien remue plus fort) et lock (les commandes de saut, F, C sont ignorées).
  function update(dt, A) {
    const kit = A.kit, out = { drive: null, bow: 0, headAdd: null, neckAdd: 0, crouch: 0, wag: 0, lock: false, jaw: 0 };
    st.t += dt;
    // la gamelle se remplit de nouveau quand l'animal s'en est éloigné un moment
    if (!busy() && st.level < 1) { st.away = distance(kit) > 60 ? st.away + dt : 0; if (st.away > 2.5) st.level = 1; }
    for (let i = ripples.length - 1; i >= 0; i--) { ripples[i].age += dt; if (ripples[i].age > 1.1) ripples.splice(i, 1); }
    const head = (bow, p = 0, r = 0, y = 0) => { st.bow = bow; out.bow = bow; out.headAdd = [p, r, y]; };
    const crouch = c => { st.crouch = c; out.crouch = c; };
    switch (st.phase) {
      case 'toBowl': {
        const tg = st.path[0];
        out.drive = walkTo(kit, tg.x, tg.z, S.speed, st.path.length > 1 ? 6 : 1.2);
        if (!out.drive) { st.path.shift(); if (!st.path.length) go('approach'); }
        if (st.t > 20) go('approach');
        break;
      }
      case 'approach': {                                      // les derniers pas, tout droit vers la gamelle
        out.drive = walkTo(kit, SPOT.x, SPOT.z, 14, 0.8);
        if (!out.drive && kit.speed < 5) go('align');
        if (st.t > 4) go('align');
        break;
      }
      case 'align': {
        if (settle(kit, SPOT.x, SPOT.z, SPOT.yaw, dt) || st.t > 1.6) go('sniff');
        break;
      }
      case 'sniff': {                                         // il baisse la tête et renifle les croquettes
        settle(kit, SPOT.x, SPOT.z, SPOT.yaw, dt);
        const u = smooth(st.t / 0.8);
        head(lerp(0, 0.82, u), 0.05 * Math.sin(st.t * TAU * 5.5) * u, 0, 0.06 * Math.sin(st.t * TAU * 0.9) * u);
        crouch(S.crouch * u);
        if (st.t > 1.3) go(water ? 'drink' : 'eat');
        break;
      }
      case 'drink': {                                         // il lape
        settle(kit, SPOT.x, SPOT.z, SPOT.yaw, dt);
        const T = st.t, inT = smooth(T / 0.35), D = DRINK[kind];
        crouch(S.crouch);
        if (kind === 'cat') {
          // la tête reste basse et presque immobile ; la langue (la gueule qui s'entrouvre) fait quatre allers-retours par seconde
          const f = 4.0, lap = Math.max(0, Math.sin(T * TAU * f));
          head(lerp(0.82, 0.96 + 0.025 * lap, inT), (-0.04 * lap + 0.02 * Math.sin(T * TAU * 0.4)) * inT, 0, 0.03 * Math.sin(T * TAU * 0.35) * inT);
          out.jaw = 0.07 * lap * inT;
          if (Math.floor(T * f) !== Math.floor((T - dt) * f)) ripples.push({ age: 0, k: 0.5 });
        } else {
          // le berger lape à grands coups, toute la tête monte et descend avec la langue ; il s'arrête un instant pour avaler
          const c = 2.6, u = (T % c) / c, pause = smooth((u - 0.82) / 0.05) * (1 - smooth((u - 0.96) / 0.04));
          const f = 3.0, lap = Math.max(0, Math.sin(T * TAU * f)) * (1 - pause);
          head(lerp(0.82, 0.98 - 0.05 * lap - 0.18 * pause, inT), (0.06 * lap - 0.06 * pause) * inT, 0.03 * Math.sin(T * TAU * 0.6) * inT, 0.05 * Math.sin(T * TAU * 0.45) * inT);
          out.jaw = (0.16 * lap + 0.03) * inT; out.wag = 0.7;
          if (pause < 0.5 && Math.floor(T * f) !== Math.floor((T - dt) * f)) ripples.push({ age: 0, k: 1 });
        }
        st.level = Math.max(0, st.level - D.sip * dt);
        if (T > D.T) go('lift');
        break;
      }
      case 'eat': {
        settle(kit, SPOT.x, SPOT.z, SPOT.yaw, dt);
        st.eatT += dt;
        const T = st.t, inT = smooth(T / 0.35);
        crouch(S.crouch);
        if (kind === 'cat') {
          // bouchées d'environ 1,5 s : il plonge, attrape, se relève un peu et mâche la tête penchée
          const c = 1.5, n = Math.floor(T / c), u = (T % c) / c, sideK = n % 2 ? -1 : 1;
          const dip = u < 0.28 ? Math.sin(Math.PI * u / 0.28) : 0;
          const chew = smooth((u - 0.26) / 0.1) * (1 - smooth((u - 0.88) / 0.12));
          head(lerp(0.82, 0.92 + 0.14 * dip - 0.06 * chew, inT),
            (0.05 * Math.sin(T * TAU * 4.6) * chew - 0.08 * dip) * inT,
            sideK * 0.26 * chew * inT,
            sideK * 0.07 * chew * inT);
          // la gueule s'ouvre pour attraper la bouchée, puis la mâchoire mâche, petits coups rapides
          out.jaw = (0.2 * dip + 0.09 * Math.max(0, Math.sin(T * TAU * 4.6)) * chew) * inT;
          if (dip > 0.2) st.level = Math.max(0, st.level - S.bite * dt * 3.2);
        } else {
          // le berger avale vite, la tête au fond de la gamelle, en poussant les croquettes d'un côté à l'autre ;
          // de temps en temps il relève un peu la tête pour avaler
          const c = 2.3, u = (T % c) / c, gulp = smooth((u - 0.78) / 0.06) * (1 - smooth((u - 0.94) / 0.06));
          head(lerp(0.82, 1.0 - 0.2 * gulp + 0.04 * Math.sin(T * TAU * 1.1), inT),
            (0.08 * Math.sin(T * TAU * 3.4) * (1 - gulp) - 0.1 * gulp) * inT,
            0.05 * Math.sin(T * TAU * 0.7) * inT,
            0.12 * Math.sin(T * TAU * 0.55) * (1 - gulp) * inT);
          out.wag = 1;
          out.jaw = (0.14 * Math.abs(Math.sin(T * TAU * 3.4)) * (1 - gulp) + 0.05 * gulp) * inT;   // il happe les croquettes
          if (gulp < 0.5) st.level = Math.max(0, st.level - S.bite * dt);
        }
        if (T > S.eat || st.level <= 0.02) go('lift');
        break;
      }
      case 'lift': {                                          // il relève la tête
        settle(kit, SPOT.x, SPOT.z, SPOT.yaw, dt);
        const u = smooth(st.t / 0.6);
        head(lerp(st.from, 0, u));
        crouch(st.fromCrouch * (1 - u)); out.wag = kind === 'dog' ? 1 : 0;
        if (st.t > 0.65) go(kind === 'cat' ? 'lick' : 'happy');
        break;
      }
      case 'lick': {                                          // le chat se lèche les babines, la tête qui bouge par petits coups
        const T = st.t, k = Math.sin(Math.PI * clamp(T / 1.6, 0, 1));
        head(0, (0.06 * Math.sin(T * TAU * 3.1) - 0.04) * k, 0.10 * Math.sin(T * TAU * 0.8) * k, 0.12 * Math.sin(T * TAU * 1.6) * k);
        out.jaw = 0.07 * k * (0.6 + 0.4 * Math.sin(T * TAU * 3.1));                          // la gueule entrouverte
        if (T > 1.6) { A.sitTarget = 1; go('done'); }
        break;
      }
      case 'happy': {                                         // le berger relève la tête, content, et remue la queue
        const T = st.t, k = Math.sin(Math.PI * clamp(T / 1.8, 0, 1));
        head(0, -0.08 * k, 0.06 * Math.sin(T * TAU * 0.7) * k, 0.15 * Math.sin(T * TAU * 0.5) * k);
        out.wag = 1;
        if (T > 1.8) go('done');
        break;
      }
      case 'stop': {                                          // interrompu : il relève la tête et rend la main
        const u = smooth(st.t / 0.3);
        head(lerp(st.from, 0, u)); crouch(st.fromCrouch * (1 - u));
        if (st.t > 0.3) { st.bow = 0; st.crouch = 0; go('idle'); }
        break;
      }
    }
    if (st.phase === 'idle' || st.phase === 'done') { st.bow = 0; st.crouch = 0; }
    out.lock = busy() && st.phase !== 'stop';
    return out;
  }

  // Cadrage de profil, depuis l'intérieur de la pièce : on voit la tête dans la gamelle
  // (pour le berger, plus en face de son flanc : de l'avant de la pièce, un pilier du dehors cacherait la vue)
  const camDir = dirW(S.cam.dir[0], 0, S.cam.dir[1]);
  const CAM = {
    tgt: toW(B.x, S.cam.h, B.z - S.cam.back),
    az: Math.atan2(camDir[0], camDir[2]), el: S.cam.el, dist: S.cam.dist,
  };
  const cinematic = () => busy() && st.phase !== 'stop' && st.phase !== 'toBowl';

  return { st, near, start, interrupt, busy, update, CAM, get cinematic() { return cinematic(); }, get level() { return st.level; }, SPOT, kind, water, B, ripples, distance };
}

export { createRepas, SPEC as REPAS_SPEC };
