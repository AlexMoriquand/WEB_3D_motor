// Les zoomies (le « quart d'heure de folie » des chats, souvent vers minuit) : déclenchées par une action, jamais par
// l'heure. Le chat part comme une fusée et fait trois tours du salon à fond : il bondit sur le canapé et le traverse
// en courant, rebondit sur un fauteuil puis sur l'autre, repart, recommence. Oreilles plaquées en arrière, yeux ronds,
// queue dressée qui fouette. À la fin, il s'assoit sur le tapis rond et halète, la langue un peu sortie.
// On l'arrête à tout moment (F, ou n'importe quelle touche de déplacement).
import { toW } from '../decor/salon.js?v=3a843b11ee';
import { SEATS } from './fauteuils.js?v=3a843b11ee';
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const W = (x, z) => { const p = toW(x, 0, z); return [p[0], p[2]]; };         // repère du salon → monde
const SOFA_SEAT = 17;
const LAPS = 3, SPEED = 1.38;                                                    // à fond : bien plus vite que sa course
// un tour du salon : r = courir jusque-là ; h = bondir là (y : hauteur d'arrivée) ; les fauteuils, on rebondit dessus
function lapPlan() {
  const far = S => [S.c[0] + S.f[0] * 30 * S.K, S.c[2] + S.f[2] * 30 * S.K];     // loin devant le fauteuil
  const [s0, s1] = SEATS;
  return [
    { r: W(-20, -175) },
    { r: W(98, -122) },                                                          // au pied du canapé, côté tapis
    { h: W(124, -114), y: SOFA_SEAT, e: 7 },                                     // hop, sur l'assise
    { r: W(124, -80), y: SOFA_SEAT },                                            // il traverse le canapé en courant
    { h: W(96, -44), y: 0, e: 3.5 },                                             // et saute de l'autre bout
    { r: W(40, -14) },
    { r: W(-95, -28) },
    { r: s1.front.cat, tight: true },                                            // bien en face, sinon il raserait l'accoudoir
    { h: s1.seat, y: s1.h, e: 9.5 },                                             // sur le fauteuil…
    { h: far(s1), y: 0, e: 5 },                                                  // … et aussitôt reparti
    { r: s0.front.cat, tight: true },
    { h: s0.seat, y: s0.h, e: 9.5 },
    { h: far(s0), y: 0, e: 5 },
    { r: W(-130, -95) },
  ];
}
const REST = W(-62, -128);                                                       // le tapis rond, au bord : il s'y pose pour souffler

function createZoomies({ gravity, hopTo, sfx = null }) {
  const st = { phase: 'idle', t: 0, lap: 0, i: 0, stepT: 0, plan: [], camFree: false, cam: null, pant: 0 };
  const events = [];
  let A = null;
  const go = p => { st.phase = p; st.t = 0; };
  const busy = () => st.phase !== 'idle';
  const say = (txt, big = false) => { if (A) events.push({ txt, at: [A.kit.x, A.kit.y + 26, A.kit.z], big }); };

  function start(cat) {
    if (busy()) return false;
    A = cat; st.plan = lapPlan(); st.lap = 0; st.i = 0; st.stepT = 0; st.camFree = false; st.pant = 0;
    st.cam = [cat.kit.x, cat.kit.y + 8, cat.kit.z];
    A.sitTarget = 0;
    go('crouch'); say('ZOOMIES !', true);
    return true;
  }
  function stop() {
    if (!busy()) return;
    if (A) { A.sitTarget = 0; A.zoom = null; }
    go('idle'); A = null;
  }

  // chaque image : où courir (drive), quand bondir (hopTo), le tour en cours
  function update(dt, cat) {
    const o = { lock: false, drive: null, crouch: 0 };
    if (!busy() || cat !== A) return o;
    st.t += dt; o.lock = true;
    const k = A.kit;
    // la caméra suit en douceur (elle voit tout le salon, d'en haut, depuis le jardin)
    const ck = 1 - Math.exp(-dt * 2.5);
    st.cam = st.cam.map((v, i) => v + ([k.x, k.y + 8, k.z][i] - v) * ck);
    if (st.phase === 'crouch') {                                               // il se ramasse, l'arrière-train qui frétille… et il part
      o.crouch = 0.9 * smooth(st.t / 0.25);
      if (st.t > 0.55) go('run');
      return o;
    }
    if (st.phase === 'rest') {                                                  // il s'assoit sur le tapis et halète
      A.sitTarget = 1;
      st.pant = Math.min(1, st.t / 0.6) * (st.t > 4.5 ? Math.max(0, 1 - (st.t - 4.5) / 1.2) : 1);
      if (st.t > 5.8) stop();
      return o;
    }
    if (A.hop) return o;                                                        // en plein bond
    const S = st.plan[st.i] || null;
    if (st.phase === 'home') {                                                  // le dernier tour fini : vers le tapis
      const dx = REST[0] - k.x, dz = REST[1] - k.z, d = Math.hypot(dx, dz);
      if (d < 6 || st.t > 4) { go('rest'); say('Pff… pff…'); return o; }
      o.drive = { dx: dx / d, dz: dz / d, speed: A.sp.run * lerp(0.55, 1, clamp(d / 60, 0, 1)) };
      return o;
    }
    st.stepT += dt;
    if (S.h) {                                                                  // un bond : sur l'assise, ou de là jusqu'au sol
      hopTo(A, [S.h[0], S.y, S.h[1]], gravity, S.e);
      if (sfx) sfx(S.y > 0 ? 'up' : 'down');
      next();
      return o;
    }
    const dx = S.r[0] - k.x, dz = S.r[1] - k.z, d = Math.hypot(dx, dz);
    if (d < (S.tight ? 3 : 7) || st.stepT > 3.2) { next(); return o; }         // arrivé (ou coincé : on passe au point suivant)
    o.drive = { dx: dx / d, dz: dz / d, speed: A.sp.run * SPEED * (S.tight ? clamp(d / 20, 0.45, 1) : 1) };
    return o;
  }
  function next() {
    st.i++; st.stepT = 0;
    if (st.i >= st.plan.length) {
      st.i = 0; st.lap++;
      if (st.lap >= LAPS) { go('home'); return; }
      say('Tour ' + (st.lap + 1) + ' !', st.lap === LAPS - 1);
    }
  }

  // la pose : ventre à terre, oreilles plaquées, yeux grands ouverts, queue dressée qui fouette ; puis le halètement
  function pose(gait, cat, J) {
    if (!busy() || cat !== A) return null;
    const o = { rear: 0, lookW: 0 }, T = performance.now() / 1000;
    if (st.phase === 'rest') {
      const p = st.pant;
      o.jaw = p * (0.3 + 0.07 * Math.sin(T * 15));
      o.tongue = p > 0.05 ? { ext: 0.55 * p, curl: 0.25 } : null;
      o.ears = { back: 0.25 * p, out: 0.25 * p, turn: 0 };
      o.squint = 0.35 * p;
      gait.body.y += 0.25 * p * Math.sin(T * 15);                            // les flancs se soulèvent vite
      return o;
    }
    const run = st.phase === 'run' || st.phase === 'home' ? 1 : smooth(st.t / 0.25);
    o.ears = { back: 0.95 * run, out: 0.3 * run, turn: 0 };
    o.squint = 0; o.alert = 0;
    o.wiggle = st.phase === 'crouch' ? 0.05 * Math.sin(T * 40) : 0;
    gait.body.y -= 0.9 * run;
    gait.body.flex = (gait.body.flex || 0) + 0.12 * run;
    gait.tail.lift = Math.max(gait.tail.lift || 0, 1.15 * run);
    gait.tail.sway = (gait.tail.sway || 0) * 0.3 + 0.55 * run * Math.sin(T * 9);
    gait.tail.freq = 2.6;
    return o;
  }
  // la caméra : haute, depuis le jardin, elle voit tout le salon et suit le chat de loin
  function camOf() {
    if (!busy() || st.camFree || !st.cam) return null;
    return { tgt: st.cam.slice(), az: Math.PI / 2 - 0.4, el: 0.62, dist: 230 };
  }
  return {
    st, events, start, stop, update, pose, camOf,
    busy, busyFor: X => busy() && X === A,
    get cinematic() { return !!camOf(); },
  };
}

export { createZoomies };
