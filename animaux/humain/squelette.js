// Squelette de l'humain : 52 os nommés comme dans Mixamo (22 pour le corps, 30 pour les doigts) (Hips, Spine, LeftArm…), la convention la plus répandue
// des personnages 3D animés. Un modèle importé plus tard (glTF, FBX converti…) se branchera sur ces noms :
// les animations (motion.js) ne connaissent que ces os et leurs positions au repos, jamais la forme du corps.
//
// Repère du modèle, comme pour le chat et le berger : x vers l'avant, y vers le haut, z vers la droite du personnage.
// Unités de la scène : le chaton fait environ 22 de haut aux oreilles, l'assise du canapé est à 28 ; l'humain mesure 97.
// Pose de repos : debout, bras écartés d'environ 24° (pose « A »), paumes tournées vers les cuisses, pieds un peu ouverts.
import { vsub, vnorm } from '../../moteur/maths.js?v=3a843b11ee';

// [nom, parent] : le corps (22 os), puis les doigts (3 os par doigt, 30 os), toujours aux noms Mixamo
const DIGIT_NAMES = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const BONES = [
  ['Hips', -1], ['Spine', 0], ['Spine1', 1], ['Spine2', 2], ['Neck', 3], ['Head', 4],
  ['LeftShoulder', 3], ['LeftArm', 6], ['LeftForeArm', 7], ['LeftHand', 8],
  ['RightShoulder', 3], ['RightArm', 10], ['RightForeArm', 11], ['RightHand', 12],
  ['LeftUpLeg', 0], ['LeftLeg', 14], ['LeftFoot', 15], ['LeftToeBase', 16],
  ['RightUpLeg', 0], ['RightLeg', 18], ['RightFoot', 19], ['RightToeBase', 20],
];
for (const side of ['Left', 'Right']) for (const d of DIGIT_NAMES) {
  const hand = BONES.findIndex(([n]) => n === side + 'Hand');
  for (let k = 1; k <= 3; k++) BONES.push([side + 'Hand' + d + k, k === 1 ? hand : BONES.length - 1]);
}
const NB = BONES.length;
const B = Object.fromEntries(BONES.map(([n], i) => [n, i]));

// Articulations au repos : la colonne au milieu, puis le côté droit (z > 0). Le côté gauche s'obtient par symétrie.
const SPINE_J = {
  Hips: [0, 51, 0], Spine: [-0.7, 56.5, 0], Spine1: [-1.0, 63.5, 0], Spine2: [-0.8, 70.5, 0],
  Neck: [-0.6, 80.0, 0], Head: [0.5, 86.2, 0],
};
const SIDE_J = {
  Shoulder: [0.9, 78.2, 1.6],        // clavicule, près du sternum
  Arm: [-0.6, 77.0, 9.4],            // épaule
  ForeArm: [-1.22, 60.93, 16.55],    // coude
  Hand: [0.85, 48.49, 22.63],        // poignet
  UpLeg: [0.4, 49.6, 5.2],           // hanche
  Leg: [0.9, 27.6, 5.6],             // genou
  Foot: [-0.4, 4.3, 5.9],            // cheville
  ToeBase: [7.14, 1.1, 6.83],        // base des orteils
};
// bouts des os terminaux et points d'appui du pied (pas des articulations)
const SIDE_END = {
  HandEnd: [2.63, 39.39, 26.38],     // bout des doigts
  ToeEnd: [10.12, 0.6, 7.19],        // bout des orteils
  Heel: [-2.78, 0, 5.61],            // arrière du talon, au sol (pivot quand le pied se pose)
  Ball: [7.14, 0, 6.83],             // sous la base des orteils, au sol (pivot quand le talon se lève)
};
const HEAD_TOP = [0.0, 96.9, 0];

// Les doigts de la main droite, dans le repère de la main : a le long de la main (depuis le poignet),
// b vers le pouce, c vers la paume. La forme du corps (body.js) est modelée sur ces mêmes mesures.
// Doigts : [écart vers le pouce, longueur, rayon] de l'index à l'auriculaire ; pouce : de sa base à sa pointe.
const DIGITS = {
  fingers: [[1.42, 4.0, 0.52], [0.47, 4.4, 0.54], [-0.47, 4.1, 0.5], [-1.38, 3.3, 0.45]],
  thumb: [[1.2, 1.6, 0.6], [4.6, 2.5, 1.45]],
};
// articulations d'un doigt (repère de la main) : base, deuxième et troisième phalange, bout
function digitJoints(k) {
  if (k === 0) { const [a, b] = DIGITS.thumb, l = t => a.map((v, i) => v + (b[i] - v) * t); return [a, l(0.4), l(0.72), b]; }
  const [fb, L] = DIGITS.fingers[k - 1], m = [5.4 + L * 0.5, fb * 0.97, 0.5], t = [5.4 + L * 0.9, fb * 0.92, 1.45];
  return [[5.0, fb, 0.15], m, m.map((v, i) => v + (t[i] - v) * 0.55), t];
}
// repère de la main droite au repos : a vers le bout des doigts, b vers le pouce (l'avant), c vers la paume (le corps)
function handFrame(wrist, tip) {
  const u = vnorm(vsub(tip, wrist)), d = u[0], v = vnorm([1 - d * u[0], -d * u[1], -d * u[2]]);
  let w = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (w[2] > 0) w = w.map(x => -x);
  return { u, v, w, at: (a, b, c) => [wrist[0] + u[0] * a + v[0] * b + w[0] * c, wrist[1] + u[1] * a + v[1] * b + w[1] * c, wrist[2] + u[2] * a + v[2] * b + w[2] * c] };
}
{
  const F = handFrame(SIDE_J.Hand, SIDE_END.HandEnd);
  DIGIT_NAMES.forEach((d, k) => {
    const J = digitJoints(k).map(p => F.at(...p));
    for (let i = 1; i <= 3; i++) SIDE_J['Hand' + d + i] = J[i - 1];
    SIDE_END['Hand' + d + 'End'] = J[3];
  });
}

const mirror = p => [p[0], p[1], -p[2]];
// Toutes les positions au repos, par nom d'os (repère du modèle).
function defaultJoints() {
  const J = { ...SPINE_J };
  for (const [k, p] of Object.entries(SIDE_J)) { J['Right' + k] = p.slice(); J['Left' + k] = mirror(p); }
  return J;
}
function defaultEnds() {
  const E = { HeadTop: HEAD_TOP.slice() };
  for (const [k, p] of Object.entries(SIDE_END)) { E['Right' + k] = p.slice(); E['Left' + k] = mirror(p); }
  return E;
}

// Squelette prêt à animer. joints / ends : positions au repos, par nom ; un modèle importé fournira les siennes
// (mises à l'échelle et dans ce repère), et tout le reste (longueurs des membres, pas, appuis) s'en déduit.
function makeSkeleton(joints = defaultJoints(), ends = defaultEnds()) {
  // un modèle sans doigts : ils restent collés à la main (os immobiles par rapport à elle)
  const H = BONES.map(([n], i) => (joints[n] || joints[BONES[BONES[i][1]][0]] || joints[n.replace(/Hand\w+\d$/, 'Hand')]).slice());
  const parent = BONES.map(([, p]) => p);
  const len = (a, b) => Math.hypot(...vsub(joints[b], joints[a]));
  const side = s => ({
    s: s === 'Left' ? -1 : 1,
    clav: B[s + 'Shoulder'], arm: B[s + 'Arm'], fore: B[s + 'ForeArm'], hand: B[s + 'Hand'],
    up: B[s + 'UpLeg'], leg: B[s + 'Leg'], foot: B[s + 'Foot'], toe: B[s + 'ToeBase'],
    L1: len(s + 'UpLeg', s + 'Leg'), L2: len(s + 'Leg', s + 'Foot'),
    heel: ends[s + 'Heel'], ball: ends[s + 'Ball'], handEnd: ends[s + 'HandEnd'], toeEnd: ends[s + 'ToeEnd'],
    footDir: vnorm([joints[s + 'ToeBase'][0] - joints[s + 'Foot'][0], 0, joints[s + 'ToeBase'][2] - joints[s + 'Foot'][2]]),
    // doigts (pouce d'abord) : leurs trois os, s'ils existent dans le modèle
    digits: DIGIT_NAMES.map(d => [1, 2, 3].map(k => B[s + 'Hand' + d + k])).filter(b => joints[BONES[b[0]][0]]),
  });
  return { NB, BONES, B, H, parent, joints, ends, L: side('Left'), R: side('Right'), height: ends.HeadTop[1] };
}

export { BONES, NB, B, DIGITS, DIGIT_NAMES, digitJoints, handFrame, makeSkeleton, defaultJoints, defaultEnds };
