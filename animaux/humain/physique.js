// Direction et vitesse de l'humain : un corps de 70 kg ne fait pas demi-tour en un instant.
// Les animaux changent de cap presque d'un coup (ils sont légers et ont quatre pattes) ; l'humain, lui :
// - freine avant de repartir dans l'autre sens (sa vitesse passe par zéro au lieu de s'inverser d'une image à l'autre),
// - tourne les épaules et les hanches à une vitesse angulaire limitée, plus lentement quand il court,
// - se penche vers l'intérieur des virages, d'autant plus qu'il va vite.
// Les pieds ont ainsi le temps de se poser dans la nouvelle direction : il ne se tord plus les chevilles et ne tombe plus.
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// kit : état de la physique (dx, dz : direction du déplacement, speed, yaw, lean) ;
// want : direction voulue dans le monde [x, z] (ou null : il s'arrête) ; vmax : vitesse visée ; run : il court.
function steerHuman(kit, dt, want, vmax, run) {
  const vx = kit.dx * kit.speed, vz = kit.dz * kit.speed;
  let tx = 0, tz = 0;
  if (want) { const l = Math.hypot(want[0], want[1]) || 1; tx = want[0] / l * vmax; tz = want[1] / l * vmax; }
  // accélération : on freine plus fort qu'on ne démarre ; un virage serré commence par un freinage
  const ex = tx - vx, ez = tz - vz, el = Math.hypot(ex, ez);
  let nvx = vx, nvz = vz;
  if (el > 1e-6) {
    const along = kit.speed > 1e-3 ? (ex * vx + ez * vz) / (el * kit.speed) : 1;   // -1 : la commande s'oppose au mouvement
    const acc = along < -0.2 ? (run ? 560 : 480) : (run ? 380 : 300);
    // pour une même erreur, on rapproche doucement (pas d'à-coup final)
    const step = Math.min(el, acc * dt, el * (1 - Math.exp(-dt * 9)) + acc * dt * 0.35);
    nvx += ex / el * step; nvz += ez / el * step;
  }
  const sp = Math.hypot(nvx, nvz);
  if (sp > 1e-3) { kit.dx = nvx / sp; kit.dz = nvz / sp; }
  else if (want) { const l = Math.hypot(want[0], want[1]) || 1; kit.dx = want[0] / l; kit.dz = want[1] / l; }
  kit.speed = sp;
  // cap : il regarde où il va ; à petite vitesse (au moment de faire demi-tour), il se tourne vers la direction voulue
  let face = null;
  if (want && (sp < 0.35 * vmax || (tx * nvx + tz * nvz) > 0)) face = Math.atan2(-want[1], want[0]);
  else if (sp > 2) face = Math.atan2(-kit.dz, kit.dx);
  let turn = 0;
  if (face !== null) {
    const d = wrap(face - kit.yaw);
    const wmax = lerp(7.5, 4.2, clamp(sp / 170, 0, 1));                            // rad/s : moins vite en courant
    turn = clamp(d * (1 - Math.exp(-dt * 10)), -wmax * dt, wmax * dt);
    kit.yaw = wrap(kit.yaw + turn);
  }
  // il se penche vers l'intérieur du virage (accélération centripète), modérément
  const lat = turn / Math.max(dt, 1e-4) * sp;
  kit.lean += (clamp(lat * 0.00042, -0.12, 0.12) - kit.lean) * (1 - Math.exp(-dt * 8));
}

export { steerHuman };
