// Le squelette du chat : sa description (articulations au repos, zones de peau) pour makeRig() du moteur,
// et sa taille dans le monde. Les numéros des os sont ceux du moteur (moteur/quadrupede.js) : on les reprend ici
// pour que les scènes du chat les trouvent au même endroit.
import { makeRig, ROOT, PELVIS, LUMBAR, THORAX, NECK, HEAD, TAIL0, TAIL_N, LEG0, SCAP0, NECK2, JAW, EAR0, NB, legBone } from '../../moteur/quadrupede.js?v=3a843b11ee';
import * as CAT_SHAPE from './forme.js?v=3a843b11ee';

// Le chaton
const S = CAT_SHAPE;
const CAT_DEF = {
  G: S.G, NECK_A: S.NECK_A, HEAD_PIVOT: S.HEAD_PIVOT, TAIL: S.TAIL, EAR: S.EAR, RH: S.RH, h2w: S.h2w,
  // mâchoire (repère de la tête) : charnière, et la zone qui la suit, sous la bouche (y) et vers l'avant (x)
  JAW: { hinge: [-0.4, -1.8], y: [-2.65, -2.15], x: [0.9, 2.0] }, earFade: [-0.4, 0.8],
  // Colonne : L1 jonction lombaires / bassin, L0 jonction thorax / lombaires.
  SPINE: { L1: [-4.2, 10.4, 0], L0: [0.6, 10.6, 0], PIVOT: [0, 8.5, 0], SHOULDER: [4.4, 8.6, 0] },
  FRONT: [[4.0, 8.6], [3.8, 5.3], [4.6, 2.1], [5.5, 0.9], [6.9, 0.6]],
  HIND: [[-5.2, 8.4], [-3.9, 5.1], [-6.3, 3.1], [-5.6, 1.0], [-3.6, 0.6]],
  frontDx: 0.6, frontZ: 2.7, hindDx: -0.5, hindZ: 2.95,
  scapTop: [3.0, 11.6, 2.2],
  wfWidth: 1.3, spineFade: 1.8, scapR: [1.8, 4.4], scapY: 9.2, scapZ: [1.0, 2.6],
  fFade: [10.0, 7.9], sTop: [13.2, 10.8], hFade: [10.8, 7.2], kneeUp: 1.6,
};
const CAT_RIG = makeRig(CAT_DEF);

// taille du chat dans le monde : le maillage et le squelette sont modelés à l'échelle 1, le chat est affiché un peu plus petit
const CAT_SIZE = 0.8;

export { CAT_SIZE, CAT_RIG, CAT_DEF, ROOT, PELVIS, LUMBAR, THORAX, NECK, HEAD, TAIL0, TAIL_N, LEG0, SCAP0, NECK2, JAW, EAR0, NB, legBone, makeRig };
