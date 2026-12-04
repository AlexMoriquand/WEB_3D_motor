// Allures et postures : ce que fait le chaton, décrit par l'attitude du corps et par la trajectoire de chaque patte.
// Les angles des articulations ne sont plus animés à la main : animator.js pose les pattes par cinématique inverse.
// Repère du corps : avant = +X, haut = +Y. Pattes : 0 avant +z, 1 avant -z, 2 arrière +z, 3 arrière -z.
import { clamp, lerp } from '../utils/math.js?v=bcd1dee125';

const TAU = Math.PI * 2;
const sat = x => clamp(x, 0, 1);
const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
const window01 = (x, a, b) => smoother(sat((x - a) / (b - a)));

// Marche : chaque patte se pose séparément (arrière gauche, avant gauche, arrière droite, avant droite).
// Galop : les arrière poussent ensemble, puis les avant se reçoivent ensemble.
// stride : distance parcourue pendant un cycle. Pendant l'appui, la patte recule exactement à la vitesse
// du corps (duty × stride), ce qui la garde immobile au sol : plus de patins.
const WALK_GAIT = { off: [0.25, 0.75, 0.00, 0.50], duty: 0.58, lift: [1.55, 1.55, 1.35, 1.35], curl: [0.55, 0.55, 0.45, 0.45], wrist: 1.25, stride: 13 };
const RUN_GAIT = { off: [0.54, 0.64, 0.00, 0.10], duty: 0.30, lift: [2.2, 2.2, 1.8, 1.8], curl: [0.8, 0.8, 0.7, 0.7], wrist: 1.4, stride: 30 };

// Une patte au cours du cycle : appui en ligne droite à vitesse constante, retour aérien arrondi.
function footCycle(phase, duty, half, lift) {
  const p = phase - Math.floor(phase);
  if (p < duty) return { x: half * (1 - 2 * p / duty), y: 0, swing: 0, stance: 1 };
  const u = (p - duty) / (1 - duty), s = Math.sin(Math.PI * u);
  return { x: lerp(-half, half, smoother(u)), y: lift * Math.pow(s, 0.8), swing: s, stance: 0 };
}

const runBlend = (speed, walk, run) => smoother(sat((speed - walk * 0.9) / (run * 0.85 - walk * 0.9)));
// scale : taille des pas (le chien a des pattes plus longues que le chaton)
const strideLength = (speed, walk, run, scale = 1) => scale * lerp(WALK_GAIT.stride, RUN_GAIT.stride, runBlend(speed, walk, run));

// Réglages par espèce : taille des pas, hauteur des pattes levées, poses en vol, tenue de la queue.
const CAT_GAIT = { scale: 1, lift: 1, air: 1, tail: 'cat' };
const DOG_GAIT = { scale: 1.3, lift: 1.25, air: 1.3, tail: 'dog' };
// Berger australien : grandes enjambées souples, pattes levées bas (trot rasant de chien de troupeau)
const AUSSIE_GAIT = { scale: 1.75, lift: 1.55, air: 1.75, tail: 'aussie' };

/*
 * Posture assise, découpée en temps successifs (s va de 0 debout à 1 assis) :
 * l'arrière-train descend d'abord, les pattes arrière avancent sous le corps,
 * puis le poitrail se redresse, les pattes avant se rapprochent et la queue s'enroule.
 */
function sitPhases(s) {
  return {
    down: window01(s, 0.0, 0.62),       // le bassin descend
    step: window01(s, 0.08, 0.5),       // les pattes arrière glissent vers l'avant
    chest: window01(s, 0.3, 0.85),      // le poitrail se redresse, la tête se stabilise
    paws: window01(s, 0.45, 0.9),       // les pattes avant se rapprochent
    wrap: window01(s, 0.55, 1.0),       // la queue s'enroule autour des pattes
  };
}

/*
 * kit : speed, phase, vy, air (0 au sol, 1 en l'air), crouch, sit.
 * Renvoie l'attitude du corps, le décalage de chaque patte par rapport à sa place au repos,
 * les poses en vol, la tenue de la tête et de la queue.
 */
function pose(kit, time, walk, run, jump, spec = CAT_GAIT) {
  const g = runBlend(kit.speed, walk, run);
  const moving = sat(kit.speed / (walk * 0.42));
  const ph = kit.phase, S = strideLength(kit.speed, walk, run, spec.scale);
  const feet = [];
  for (let i = 0; i < 4; i++) {
    const w = footCycle(ph + WALK_GAIT.off[i], WALK_GAIT.duty, WALK_GAIT.duty * S / 2, WALK_GAIT.lift[i] * spec.lift);
    const r = footCycle(ph + RUN_GAIT.off[i], RUN_GAIT.duty, RUN_GAIT.duty * S / 2, RUN_GAIT.lift[i] * spec.lift);
    const sw = lerp(w.swing, r.swing, g);
    feet.push({
      dx: lerp(w.x, r.x, g) * moving, dy: lerp(w.y, r.y, g) * moving, dz: 0,
      planted: moving < 0.05 ? 1 : lerp(w.stance, r.stance, g),
      curl: sw * lerp(WALK_GAIT.curl[i], RUN_GAIT.curl[i], g) * moving,
      wrist: i < 2 ? -sw * lerp(WALK_GAIT.wrist, RUN_GAIT.wrist, g) * moving : 0,
    });
  }

  // Marche : léger transfert d'appui diagonal. Course : compression puis extension de la colonne à chaque bond.
  const walkWave = Math.sin(TAU * ph), runWave = Math.sin(TAU * ph - 0.85), runDouble = Math.cos(2 * TAU * ph - 0.35);
  let bodyY = moving * lerp(
    0.05 + 0.10 * (0.5 + 0.5 * Math.sin(2 * TAU * ph - 0.6)),
    0.15 + 0.55 * (0.5 + 0.5 * runWave) + 0.10 * runDouble, g);
  let pitch = moving * lerp(0.03 * walkWave, 0.13 * runWave, g);
  let roll = moving * lerp(0.04 * Math.sin(TAU * ph + 0.4), 0.018 * Math.sin(TAU * ph), g);
  const yaw = moving * lerp(0.022 * Math.sin(TAU * ph + 1.1), 0.012 * Math.sin(TAU * ph), g);
  let flex = moving * lerp(0.16 * walkWave, 0.78 * runWave + 0.30 * runDouble, g);
  // La tête est portée par le tronc, avec de petits ajustements de stabilisation.
  let headPitch = moving * (-0.08 * pitch + lerp(0.018 * Math.sin(2 * TAU * ph - 1.05), 0.105 * runWave + 0.035 * runDouble, g));
  let headRoll = moving * (-0.06 * roll + lerp(0.006 * Math.sin(TAU * ph + 0.35), 0.010 * Math.sin(TAU * ph + 0.2), g));
  let headYaw = moving * ((1 - g) * 0.004 * Math.sin(TAU * ph - 0.4) + g * 0.002 * Math.sin(TAU * ph + 0.15));

  // Préparation au saut et amorti de réception : le corps se tasse, les pattes plient d'elles-mêmes (IK).
  const c = kit.crouch;
  bodyY -= 1.7 * c; pitch += 0.075 * c; flex += 0.25 * c;

  // En vol : pattes regroupées à la montée, antérieures tendues vers le sol à la descente.
  // Cibles exprimées par rapport à la place de repos de la patte, dans le repère du thorax ou du bassin.
  const a = kit.air, f = smoother(sat(0.5 - 0.9 * kit.vy / jump));
  const A = spec.air;
  const air = [0, 1, 2, 3].map(i => i < 2
    ? { dx: A * lerp(1.8, 3.0, f), dy: A * lerp(3.4, 0.0, f), dz: 0, curl: lerp(1.0, 0.25, f), wrist: lerp(-1.5, -0.1, f) }
    : { dx: A * lerp(-4.0, 1.4, f), dy: A * lerp(1.4, 2.3, f), dz: 0, curl: lerp(0.2, 0.7, f), wrist: 0 });
  pitch = lerp(pitch, lerp(0.30, -0.22, f), a);
  flex = lerp(flex, lerp(-0.6, 0.5, f), a);
  roll *= 1 - a;

  // Assis
  const sp = sitPhases(sat(kit.sit || 0)), sd = sp.down;
  bodyY *= 1 - sd; pitch *= 1 - sd; roll *= 1 - sd; flex *= 1 - sd;
  headPitch *= 1 - sd; headRoll *= 1 - sd; headYaw *= 1 - sd;

  // Queue : haute et souple à la marche, alignée au galop, avec inertie en vol.
  const idle = 1 - moving;
  const flickT = (time * 0.19) % 1;
  const flick = idle * (1 - a) * (1 - sp.wrap) * 0.9 * Math.sin(TAU * 3 * flickT) * sat(1 - flickT * 6);
  // Berger : élans de joie réguliers (environ toutes les 7 s, pendant 2 s) où la queue monte encore et remue plus vite
  const jt = (time * 0.07 + 0.35) % 1, joy = idle * (1 - a) * (1 - sp.down) * Math.pow(Math.sin(Math.PI * sat(jt / 0.28)), 2);
  const tail = spec.tail === 'aussie' ? {
    // Berger : queue portée haute en arc, qui remue de côté ; plus haute encore à la marche, elle flotte vers
    // l'arrière au galop ; assis, elle redescend et balaie le sol.
    lift: lerp(lerp(2.35 + 0.08 * Math.sin(time * 0.6) + 0.4 * joy, lerp(2.55, 1.45, g), moving), 1.6, a) * (1 - 0.96 * sp.down),
    sway: lerp(0.30 + 0.2 * joy, lerp(0.22, 0.07, g), moving) * (1 - 0.25 * sp.down),
    flick: 0, wrap: 0, tip: 0, freq: 4.2 + 2.4 * joy, base: 0.24,
  } : spec.tail === 'dog' ? {
    // Chien : queue dressée qui remue vite ; elle s'abaisse en arrière au galop et se pose au sol quand il est assis.
    lift: lerp(lerp(0.08 + 0.04 * Math.sin(time * 0.5), lerp(0.12, -0.55, g), moving), -0.3, a) - 1.15 * sp.down,
    sway: lerp(0.34, lerp(0.24, 0.08, g), moving) * (1 - 0.6 * sp.down),
    flick: 0, wrap: 0, tip: 0, freq: 6.5,
  } : {
    lift: lerp(lerp(0.27 + 0.07 * Math.sin(time * 0.7), lerp(0.96, 1.12, g), moving), 0.82, a),
    sway: lerp(0.18, lerp(0.20, 0.13, g), moving) * (1 - 0.85 * sp.wrap),
    flick,
    wrap: sp.wrap,
    tip: sp.wrap * 0.35 * Math.sin(time * 0.9) * Math.sin(time * 0.23 + 1.0),   // le bout de la queue bat doucement, assis
  };

  return {
    moving, g, feet, air, sit: sp,
    body: { y: bodyY, pitch, roll, yaw, flex },
    head: { pitch: headPitch, roll: headRoll, yaw: headYaw },
    tail,
    look: 1 - 0.72 * moving,
  };
}

export { pose, strideLength, sitPhases, CAT_GAIT, DOG_GAIT, AUSSIE_GAIT };
