// Squelette et réglages d'animation du berger australien : mêmes os que le chaton (moteur/quadrupede.js), à ses proportions.
import { makeRig } from '../../moteur/quadrupede.js?v=3a843b11ee';
import * as S from './forme.js?v=3a843b11ee';

const AUSSIE_RIG = makeRig({
  G: S.G, NECK_A: S.NECK_A, HEAD_PIVOT: S.HEAD_PIVOT, TAIL: S.TAIL, EAR: S.EAR, RH: S.RH, h2w: S.h2w,
  JAW: { hinge: [-0.2, -1.5], y: [-2.25, -1.8], x: [1.0, 2.2] }, earFade: [-0.3, 0.7],
  SPINE: { L1: [-7.6, 18.8, 0], L0: [1.8, 19.3, 0], PIVOT: [0, 15.5, 0], SHOULDER: [8.6, 15.2, 0] },
  // épaule, coude, poignet, base des doigts, bout des doigts (et hanche, grasset, jarret… à l'arrière)
  FRONT: [[9.0, 15.2], [6.6, 10.8], [7.15, 3.6], [8.25, 1.2], [10.0, 0.75]],
  HIND: [[-9.8, 17.0], [-6.9, 11.4], [-11.65, 5.3], [-10.4, 1.2], [-8.5, 0.75]],
  frontDx: 0, frontZ: 3.0, hindDx: 0, hindZ: 3.3,
  scapTop: [5.6, 20.3, 2.5],
  wfWidth: 1.4, spineFade: 2.8, scapR: [2.8, 6.8], scapY: 15.4, scapZ: [1.2, 3.2],
  fFade: [17.0, 14.0], sTop: [21.0, 17.5], hFade: [19.5, 14.5], kneeUp: 2.5,
});

// Assis, le berger garde les pattes avant droites, le dos incliné, la tête haute ; la queue repose au sol derrière lui.
const AUSSIE_SPEC = {
  SIT: { pitch: 0.62, lumbar: 0.16, pelvis: 0.24, drop: -1.4, chest: 0.08, rise: 0.5, neck: -0.28, head: -0.3, hindAhead: 6.4, frontZ: 2.8 },
  tailSit: 'ground', wag: true,
  // oreilles semi-dressées, souples : un ressort plus mou, moins amorti, qui ballotte davantage
  ears: { k: 120, zeta: 0.3, inertia: 1.7 },
  // tête baissée jusqu'au fond de sa gamelle : le long cou plonge, l'avant du corps descend un peu
  BOW: { pitch: 0.42, drop: 2.4, neck: 0.8, head: 0.42 },
};

export { AUSSIE_RIG, AUSSIE_SPEC };
