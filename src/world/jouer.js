// L'humain joue avec les animaux (touche R quand on dirige l'humain, près du chat ou du berger) :
// - avec le chat : il s'accroupit face à lui et agite une canne à pompon. Le chat arrive, guette le pompon qui traîne
//   au sol en remuant l'arrière-train, s'assoit et lui donne des coups de patte, se dresse pour le boxer quand l'humain
//   le lève, puis bondit pour l'attraper (mêmes postures que le jeu de l'arbre à chat : jeux.js, playPose) ;
// - avec le berger : il lance une balle. Le berger attend à côté de lui, frétillant ; l'humain arme le bras et lance,
//   la balle rebondit et roule ; le chien file la chercher, la prend dans sa gueule, la rapporte aux pieds de l'humain,
//   la lâche et s'assoit en remuant la queue ; l'humain s'accroupit pour la ramasser.
// Ce module ne dessine rien : il conduit les personnages, fait vivre le pompon et la balle, et dit à main.js
// où placer la canne, l'élastique, le pompon et la balle.
import { wallBetween } from './formes.js?v=bcd1dee125';
import { clamp, lerp } from '../utils/math.js?v=bcd1dee125';
import { createToy, hopTo, swatGate } from './jeux.js?v=bcd1dee125';
import { CAT_SIZE } from '../kitten/rig.js?v=bcd1dee125';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

const WAND = { stick: 26, cord: 12, r: 2.0 };      // canne : longueur de la tige, de l'élastique, rayon du pompon
const BALL = { r: 2.3, speed: 205, angle: 0.6, bounce: 0.5, roll: 3.2 };   // sur l'herbe, la balle roule peu
// le jeu du pompon, distances entre le chat et le pompon (mêmes réglages que l'arbre à chat)
const K = CAT_SIZE;
const PLAY = { stalk: 15 * K, sit: 10.5 * K, rear: 6.8 * K, leap: 14 * K, land: 9.5 * K };
// hauteur de la pointe de la canne : le pompon pend 12 plus bas, à hauteur des pattes du chat (plus petit que son modèle)
const hy = y => WAND.cord + (y - WAND.cord) * K;

function createJouer(gravity, toyGravity) {
  const st = { kind: null, phase: 'idle', t: 0, swat: 0, paw: 0, camFree: false };
  const anchor = [0, 0, 0];
  const toy = createToy(toyGravity, anchor, WAND.cord, WAND.r);
  const ball = { p: [0, -50, 0], v: [0, 0, 0], held: null, shown: false, rest: 0 };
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
      go('approach');
    } else {
      fH = openDir(human.kit);                                   // il lance vers le plus grand espace libre, autant que possible devant lui
      ball.shown = true; ball.held = 'human'; ball.v = [0, 0, 0];
      go('ready');
    }
    return true;
  }
  // direction de lancer : parmi huit directions autour de son regard, celle où la balle a le plus de place
  function openDir(k) {
    let best = null, bs = -1e9;
    for (const j of [0, 1, -1, 2, -2, 3, -3, 4]) {
      const a = k.yaw + j * Math.PI / 4, dx = Math.cos(a), dz = -Math.sin(a);
      let d = 0;
      for (; d < 320; d += 8) {
        const x = k.x + dx * (d + 10), z = k.z + dz * (d + 10);
        if (Math.abs(x) > arena - 10 || Math.abs(z) > arena - 10) break;
        if (solids.some(b => b.h > 12 && !(b.y0 > 30) && Math.abs(x - b.x) < b.w + 4 && Math.abs(z - b.z) < b.d + 4)) break;
      }
      const sc = Math.min(d, 260) - 28 * Math.abs(j);
      if (sc > bs) { bs = sc; best = [dx, dz]; }
    }
    return best;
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

  /* ---------- la balle ---------- */
  function stepBall(dt) {
    if (!ball.shown || ball.held) return;
    const n = 6, h = dt / n, p = ball.p, v = ball.v, r = BALL.r;
    for (let s = 0; s < n; s++) {
      v[1] -= gravity * h;
      for (let k = 0; k < 3; k++) p[k] += v[k] * h;
      if (p[1] < r) {
        p[1] = r;
        if (v[1] < 0) { v[1] = -v[1] * BALL.bounce; if (v[1] < 14) v[1] = 0; v[0] *= 0.72; v[2] *= 0.72; }
      }
      if (p[1] <= r + 0.01) { const f = Math.exp(-h * BALL.roll); v[0] *= f; v[2] *= f; }   // elle roule et ralentit
      // murs, meubles (dessus compris), troncs ronds, branches et feuillage des arbres (contacts.js)
      if (collide) collide(p, v, r, { e: 0.55, mu: 0.15 });
      for (const k of [0, 2]) if (Math.abs(p[k]) > arena - 6) { p[k] = Math.sign(p[k]) * (arena - 6); v[k] *= -0.5; }
    }
    ball.rest = Math.hypot(v[0], v[1], v[2]) < 6 && p[1] < r + 0.05 ? ball.rest + dt : 0;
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

  /* ---------- avec le chat : la canne à pompon ---------- */
  // pointe de la canne voulue (repère de l'humain, face au chat), selon le moment du jeu
  function tipTarget(P, t) {
    switch (P) {
      case 'approach': case 'face': return [44, hy(11 + 2 * Math.sin(t * 3)), 6 * Math.sin(t * 1.4)];
      case 'stalk': return [47, 10, 9 * Math.sin(t * 2.2)];                                    // le pompon glisse au sol, d'un côté à l'autre
      case 'sit': return [44.5, hy(24), 2 * Math.sin(t * 5)];
      case 'swat': {                                       // il frétille devant ses pattes, et se tient presque immobile au moment du coup
        const a = st.armed ? 1 - 0.8 * smooth((t - 0.04) / 0.1) * (1 - smooth((t - 0.42) / 0.12)) : 0.6;
        return [44.5 + 1.2 * a * Math.sin(t * 9), hy(26 + 2 * a * Math.sin(t * 7)), 3 * a * Math.sin(t * 6)];
      }
      case 'rise': case 'rear': return [45.5, hy(31 + 1.4 * Math.sin(t * 2.6 * Math.PI)), 1.2 * Math.sin(t * 3)];  // levé : le chat se dresse pour le boxer (au rythme de ses coups)
      case 'drop': return [46, hy(27), 0];
      case 'crouch': return [46.5, hy(28 + 1.5 * Math.sin(t * 8)), 4 * Math.sin(t * 4)];
      case 'leap': return [48, hy(34), 0];
      case 'proud': return [40 - 4 * smooth(t / 2), hy(22), 4];
      default: return [36, 18, 6];
    }
  }
  function updateCat(dt, human, cat, out) {
    const P = st.phase, kc = cat.kit, kh = human.kit;
    out.human.lock = true; out.cat.lock = P !== 'stop';
    // l'humain se tourne vers le chat et s'accroupit, puis tient la canne
    settle(kh, null, null, yawH(), dt, 5);
    if (P !== 'end' && P !== 'stop') human.sitTarget = 1;
    const lookToy = [toy.p[0], toy.p[1], toy.p[2]];
    out.human.lookAt = lookToy;
    // la main droite : un peu à droite, plus haut que la pointe et en retrait ; la tige part du poing vers la pointe
    const tipM = tipTarget(P, st.t);
    out.human.handR = [tipM[0] - 21, Math.max(tipM[1] + 5, 29), tipM[2] * 0.3 + 9];
    // le chat
    const face = [-fH[0], -fH[1]], yawC = Math.atan2(-face[1], face[0]);
    const spot = d => [toyRest[0] + fH[0] * d, toyRest[2] + fH[1] * d];
    const hold = (d, rate = 4) => { const s = spot(d); settle(kc, s[0], s[1], yawC, dt, rate); };
    switch (P) {
      case 'approach': {
        const s = spot(PLAY.stalk + 4);
        out.cat.drive = walkTo(kc, s[0], s[1], 32);
        if ((!out.cat.drive && kc.speed < 6 && st.t > 1.2) || st.t > 14) go('face');
        break;
      }
      case 'face': { const s = spot(PLAY.stalk + 4); if (settle(kc, s[0], s[1], yawC, dt, 5) || st.t > 1.5) go('stalk'); break; }
      case 'stalk': {                                          // il guette, ramassé, et avance tout doucement
        out.cat.crouch = 0.55;
        hold(lerp(PLAY.stalk + 4, PLAY.sit, smooth((st.t - 0.5) / 1.6)), 6);
        if (st.t > 2.4) { cat.sitTarget = 1; go('sit'); }
        break;
      }
      case 'sit': { hold(PLAY.sit); if (st.t > 1.0) { st.swat = 0; st.paw = 0; st.armed = false; st.wait = 0; go('swat'); } break; }
      case 'swat': {                                           // il attend que le pompon soit devant lui, puis frappe du bon côté
        hold(PLAY.sit);
        if (!swatGate(st, kc, cat.sp.size || 1, toy.p, dt)) { if (st.skip && ++st.swat >= 5) { cat.sitTarget = 0; go('rise'); } break; }
        if (st.t > 0.62) { st.swat++; st.t = 0; st.armed = false; st.wait = 0; if (st.swat >= 5) { cat.sitTarget = 0; go('rise'); } }
        break;
      }
      case 'rise': { hold(lerp(PLAY.sit, PLAY.rear, smooth(st.t / 0.8)), 5); if (st.t > 0.8) go('rear'); break; }
      case 'rear': { hold(PLAY.rear); if (st.t > 2.2) go('drop'); break; }
      case 'drop': { hold(lerp(PLAY.rear, PLAY.leap, smooth(st.t / 0.7)), 5); if (st.t > 0.7) go('crouch'); break; }
      case 'crouch': {
        hold(PLAY.leap);
        out.cat.crouch = smooth(st.t / 0.3) * 0.9;
        if (st.t > 1.1) { const b = spot(PLAY.land); hopTo(cat, [b[0], kc.y, b[1]], gravity, 11); go('leap'); }
        break;
      }
      case 'leap': { if (!cat.hop && kc.ground) { kc.yaw = yawC; go('proud'); } break; }
      case 'proud': { hold(PLAY.land, 3); if (st.t > 0.4 && !cat.sitTarget) cat.sitTarget = 1; if (st.t > 2.6) go('end'); break; }
      case 'end': { human.sitTarget = 0; if (st.t > 0.9) { wand.shown = false; go('done'); } break; }
      case 'stop': { human.sitTarget = 0; wand.shown = false; go('done'); break; }
    }
  }

  /* ---------- avec le berger : la balle ---------- */
  // main droite pendant le lancer (repère de l'humain) : prête devant la poitrine, armée derrière l'épaule, lancée en avant
  const HAND = { ready: [12, 62, 14], back: [-13, 86, 13], top: [8, 90, 10], out: [26, 76, 6], after: [18, 50, -4] };
  const lerp3 = (a, b, u) => a.map((x, i) => lerp(x, b[i], u));
  function updateDog(dt, human, dog, out) {
    const P = st.phase, kd = dog.kit, kh = human.kit;
    const o = out.dog;
    out.human.lock = P !== 'chase' && P !== 'pick' && P !== 'return' && P !== 'drop' && P !== 'wait';
    o.lock = P !== 'stop';
    const side = [-fH[1], fH[0]];                                // à gauche de l'humain (z du modèle négatif)
    const besideH = [kh.x - side[0] * 26 + fH[0] * 6, kh.z - side[1] * 26 + fH[1] * 6];
    const frontH = [kh.x + fH[0] * 36, kh.z + fH[1] * 36];
    const yawOut = yawH();
    switch (P) {
      case 'ready': {                                          // le berger vient se placer à côté de lui, tout excité
        settle(kh, null, null, yawOut, dt, 4);                 // l'humain se tourne vers où il va lancer
        out.human.handR = HAND.ready;
        out.human.lookAt = [kd.x, 20, kd.z];
        o.drive = walkTo(kd, besideH[0], besideH[1], 90, 1.5);
        o.wag = 1;
        if (!o.drive) { settle(kd, null, null, yawOut, dt, 5); if (kd.speed < 8 && st.t > 0.6) go('windup'); }
        if (st.t > 8) go('windup');
        break;
      }
      case 'windup': {                                         // il arme le bras, le chien se tasse, prêt à bondir
        const u = smooth(st.t / 0.55);
        out.human.handR = lerp3(HAND.ready, HAND.back, u);
        settle(kh, null, null, yawOut, dt, 6);
        o.crouch = 0.35 * u; o.wag = 1;
        settle(kd, null, null, yawOut, dt, 5);
        if (st.t > 0.6) go('throw');
        break;
      }
      case 'throw': {
        const u = clamp(st.t / 0.2, 0, 1);
        out.human.handR = u < 0.5 ? lerp3(HAND.back, HAND.top, smooth(u * 2)) : lerp3(HAND.top, HAND.out, smooth(u * 2 - 1));
        if (u >= 0.75 && ball.held === 'human') {               // lâchée au moment où la main passe devant
          const c = Math.cos(BALL.angle), s = Math.sin(BALL.angle), sp = BALL.speed * (0.92 + 0.16 * Math.random());
          ball.held = null; ball.v = [fH[0] * c * sp, s * sp, fH[1] * c * sp];
        }
        if (st.t > 0.22) go('follow');
        break;
      }
      case 'follow': {
        out.human.handR = lerp3(HAND.out, HAND.after, smooth(st.t / 0.35));
        if (st.t > 0.12) go('chase');
        break;
      }
      case 'chase': {                                          // il file vers la balle (vers là où elle va tomber, tant qu'elle vole)
        const b = ball.p, v = ball.v;
        let tx = b[0], tz = b[2];
        if (b[1] > BALL.r + 0.5 && v[1] > -400) { const tl = (v[1] + Math.sqrt(Math.max(0, v[1] * v[1] + 2 * gravity * (b[1] - BALL.r)))) / gravity; tx += v[0] * tl; tz += v[2] * tl; }
        const dx = tx - kd.x, dz = tz - kd.z, d = Math.hypot(dx, dz);
        // il vise un point juste avant la balle : sa gueule tombera dessus quand il baissera la tête
        const reachD = 15.5, gx = tx - dx / (d || 1) * reachD, gz = tz - dz / (d || 1) * reachD;
        o.drive = walkTo(kd, gx, gz, d > 60 ? 150 : 40 + d * 1.6, 1.2);
        o.wag = 0.6;
        const slow = Math.hypot(v[0], v[2]) < 22 && b[1] < BALL.r + 0.5;
        if (slow && Math.hypot(b[0] - kd.x, b[2] - kd.z) < reachD + 4 && kd.speed < 30) go('pick');
        if (st.t > 16) go('pick');
        break;
      }
      case 'pick': {                                           // il baisse la tête et saisit la balle
        const b = ball.p, yw = Math.atan2(-(b[2] - kd.z), b[0] - kd.x);
        settle(kd, null, null, yw, dt, 7);
        const u = smooth(st.t / 0.42);
        o.bow = 0.85 * u; o.wag = 0.8;
        if (st.t > 0.42 && !ball.held) ball.held = 'dog';
        if (st.t > 0.62) go('lift');
        break;
      }
      case 'lift': { o.bow = 0.85 * (1 - smooth(st.t / 0.3)); o.wag = 1; if (st.t > 0.3) go('return'); break; }
      case 'return': {                                         // il la rapporte, d'abord au galop puis au pas
        const d = Math.hypot(frontH[0] - kd.x, frontH[1] - kd.z);
        o.drive = walkTo(kd, frontH[0], frontH[1], d > 70 ? 130 : 30 + d * 1.4, 1.5);
        o.wag = 1;
        out.human.lookAt = [kd.x, 18, kd.z];
        if (!o.drive && kd.speed < 10) go('present');
        if (st.t > 16) go('present');
        break;
      }
      case 'present': {                                        // face à l'humain
        const yw = Math.atan2(-(kh.z - kd.z), kh.x - kd.x);
        o.wag = 1;
        if (settle(kd, null, null, yw, dt, 6) || st.t > 1.2) go('drop');
        break;
      }
      case 'drop': {                                           // il baisse un peu la tête et lâche la balle à ses pieds
        const u = Math.sin(Math.PI * clamp(st.t / 0.7, 0, 1));
        o.bow = 0.55 * u; o.wag = 1;
        if (st.t > 0.35 && ball.held === 'dog') { ball.held = null; ball.v = [Math.cos(kd.yaw) * 14, 4, -Math.sin(kd.yaw) * 14]; }
        if (st.t > 0.75) { dog.sitTarget = 1; go('wait'); }
        break;
      }
      case 'wait': {                                           // assis, il attend le prochain lancer en remuant la queue
        o.wag = 1;
        out.human.lookAt = [ball.p[0], 2, ball.p[2]];
        if (st.t > 0.7 && ball.rest > 0.2) go('pickup');
        if (st.t > 5) go('pickup');
        break;
      }
      case 'pickup': {                                         // l'humain s'accroupit et ramasse la balle
        o.wag = 1;
        const b = ball.p, dx = b[0] - kh.x, dz = b[2] - kh.z, d = Math.hypot(dx, dz);
        out.human.lookAt = [b[0], 2, b[2]];
        if (d > 30 && st.t < 6) { out.human.drive = walkTo(kh, b[0] - dx / d * 22, b[2] - dz / d * 22, 40, 2); out.human.lock = true; break; }
        settle(kh, null, null, Math.atan2(-dz, dx), dt, 5);
        human.sitTarget = 1;
        // la main droite va chercher la balle (repère de l'humain)
        const cy = Math.cos(kh.yaw), sy = Math.sin(kh.yaw), mx = cy * dx - sy * dz, mz = sy * dx + cy * dz;
        if (kh.sit > 0.6 && !ball.held) out.human.handR = [mx - 2, BALL.r + 2.5, mz];
        if (kh.sit > 0.92 && !ball.held && st.t > 0.6) ball.held = 'human';
        if (ball.held === 'human') { out.human.handR = HAND.ready; human.sitTarget = 0; if (st.t > 2.4 || kh.sit < 0.05) { dog.sitTarget = 0; go('done'); } }
        if (st.t > 7) { ball.held = 'human'; human.sitTarget = 0; go('done'); }
        break;
      }
      case 'stop': { human.sitTarget = 0; if (ball.held === 'dog') ball.held = null; go('done'); break; }
    }
  }

  // après le calcul des squelettes : où sont la main de l'humain, la gueule du chien, les pattes du chat (monde)
  // handW, handDirW : poignet droit et direction de l'avant-bras ; mouthW : gueule du berger
  function attach(dt, w) {
    if (wand.shown && w.handW) {
      // la tige part de la main, dans la direction voulue (vers la pointe visée, en pente), longueur fixe
      const hw = w.handW, tipW = w.tipW;
      let d = [tipW[0] - hw[0], tipW[1] - hw[1], tipW[2] - hw[2]]; const dl = Math.hypot(...d) || 1; d = d.map(x => x / dl);
      wand.hand = hw.slice(); wand.tip = [hw[0] + d[0] * WAND.stick, hw[1] + d[1] * WAND.stick, hw[2] + d[2] * WAND.stick];
      anchor[0] = wand.tip[0]; anchor[1] = wand.tip[1]; anchor[2] = wand.tip[2];
    }
    if (wand.shown) toy.step(dt);
    if (ball.shown && ball.held === 'human' && w.handW) { const h = w.handW, f = w.handFwd || [0, 0, 0]; ball.p = [h[0] + f[0] * 3, h[1] + f[1] * 3 - 1, h[2] + f[2] * 3]; ball.v = [0, 0, 0]; }
    if (ball.shown && ball.held === 'dog' && w.mouthW) { ball.p = w.mouthW.slice(); ball.v = [0, 0, 0]; }
  }
  // pendant le bond, le pompon reste entre les pattes du chat ; ensuite il est relâché
  function holdToy(pawsW) {
    if (st.kind === 'chat' && st.phase === 'leap' && pawsW) {
      const m = [(pawsW[0][0] + pawsW[1][0]) / 2, (pawsW[0][1] + pawsW[1][1]) / 2 + 1.2, (pawsW[0][2] + pawsW[1][2]) / 2];
      const d = Math.hypot(m[0] - toy.p[0], m[1] - toy.p[1], m[2] - toy.p[2]);
      if (toy.held || d < toy.r + 3.6) toy.held = m;
    } else if (toy.held) { toy.held = null; toy.v[1] += 8; }
  }
  // la pointe visée, dans le monde (pour orienter la tige depuis la main réelle)
  function tipWorld() { return toModelInvH(tipTarget(st.phase, st.t)); }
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
    st, toy, ball, wand, near, start, leave, update, attach, holdToy, busy, tipWorld, camOf, WAND, BALL,
    get cinematic() { return busy() && st.phase !== 'stop'; },
  };
}

export { createJouer, WAND, BALL };
