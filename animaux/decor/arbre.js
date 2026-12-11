// L'arbre à chat du salon, dans le coin du fond à gauche, près de la fenêtre.
// Un socle en moquette, une niche cubique avec une entrée ronde, trois poteaux en sisal, deux plateformes,
// un hamac et, tout en haut, un panier à rebord d'où le chat regarde le soleil se coucher sur Paris.
// Un pompon rose pend au bout d'un élastique sous la plateforme du milieu : c'est le jouet.
// Tout est décrit dans le repère du salon (voir formes.js), puis placé sur la carte.
import { meshSDF } from '../../moteur/sdf.js?v=3a843b11ee';
import { ROOM, smin, rbox, cylY, capsule, placed, solid, hex } from './formes.js?v=3a843b11ee';

/* ---------- Plan de l'arbre (repère du salon) ---------- */
// Les plateformes se succèdent en spirale, à 20 ou 22 d'écart : chaque bond monte d'un peu plus d'une hauteur de chat.
const BASE = { x0: 89, x1: 136, z0: -21, z1: 34, h: 1.4 };
const HOUSE = { x0: 112, x1: 134, z0: -20, z1: 2, h: 22, hole: { x: 123, y: 10.5, r: 6.3 } };
const PLAT = [
  { name: 'P2', x0: 112, x1: 134, z0: 10, z1: 32, h: 44 },
  { name: 'P3', x0: 90, x1: 110, z0: -12, z1: 8, h: 64 },
  { name: 'T', x0: 90, x1: 110, z0: 14, z1: 34, h: 84, rim: true },     // le panier du sommet
];
const SLAB = 3;                                      // épaisseur des plateformes
const POSTS = [
  { x: 123, z: 21, top: 44 - SLAB },                 // sous P2
  { x: 100, z: -2, top: 64 - SLAB },                 // sous P3
  { x: 100, z: 24, top: 84 - SLAB },                 // sous le panier
];
const POST_R = 3.2;
// le jouet : un pompon au bout d'un élastique, accroché au bord avant de P3
const TOY = { anchor: [96, 64 - SLAB, -11], len: 48, r: 2.3 };      // le pompon pend à hauteur des pattes du chat
// les étapes de l'escalade : où se poser (centre du chat, repère du salon) et vers où regarder une fois posé
const PERCHES = [
  { at: [123, 0, -39], h: 0, face: [0, 1] },                        // au pied de la niche
  { at: [123, HOUSE.h, -10], h: HOUSE.h, face: [0, 1] },            // sur la niche
  { at: [123, 44, 20], h: 44, face: [-1, -0.95] },                  // P2, puis vers P3
  { at: [100, 64, -2.5], h: 64, face: [0, 1] },                     // P3, puis vers le panier
  { at: [100, 84, 23.5], h: 84, face: [-0.9, 0.45] },               // le panier : face à la fenêtre
];
// où s'asseoir pour jouer avec le pompon (le chat le regarde, il pend devant son nez)
const PLAY_AT = { at: [96, 0, -24], face: [0, 1] };

/* ---------- Formes ---------- */
const parts = {
  plush(px, py, pz) {                                // moquette : socle, niche, plateformes, panier
    let d = rbox(px, py, pz, BASE.x0, BASE.x1, -0.5, BASE.h, BASE.z0, BASE.z1, 0.9);
    const H = HOUSE;
    let house = rbox(px, py, pz, H.x0, H.x1, BASE.h - 0.5, H.h, H.z0, H.z1, 1.4);
    house = Math.max(house, -rbox(px, py, pz, H.x0 + 1.6, H.x1 - 1.6, BASE.h + 0.5, H.h - 1.8, H.z0 + 1.6, H.z1 - 1.6, 1.0));   // creuse
    const hd = Math.hypot(px - H.hole.x, py - H.hole.y) - H.hole.r;                                                        // entrée ronde
    house = Math.max(house, -Math.max(hd, Math.abs(pz - H.z0) - 2.5));
    house = Math.max(house, -Math.max(Math.hypot(px - (H.x1 - 0.5), py - 13) - 3.4, Math.abs(px - H.x1) - 2.5));          // hublot sur le côté
    d = Math.min(d, house);
    for (const P of PLAT) {
      let s = rbox(px, py, pz, P.x0, P.x1, P.h - SLAB, P.h, P.z0, P.z1, 1.2);
      if (P.rim) {                                   // panier : un bourrelet tout autour
        const rim = rbox(px, py, pz, P.x0, P.x1, P.h - 1, P.h + 3.6, P.z0, P.z1, 2.2);
        s = smin(s, Math.max(rim, -rbox(px, py, pz, P.x0 + 3.2, P.x1 - 3.2, P.h - 0.2, P.h + 6, P.z0 + 3.2, P.z1 - 3.2, 2.0)), 1.0);
      }
      d = Math.min(d, s);
    }
    return d;
  },
  sisal(px, py, pz) {                                // poteaux entourés de corde : de petits bourrelets réguliers
    let d = 1e9;
    for (const P of POSTS) {
      d = Math.min(d, cylY(px, py, pz, P.x, P.z, POST_R, BASE.h - 0.4, P.top + 0.3, 0.2));
    }
    return d;
  },
  wood(px, py, pz) {                                 // collerettes en bois clair en haut et en bas des poteaux
    let d = 1e9;
    for (const P of POSTS) {
      d = Math.min(d, cylY(px, py, pz, P.x, P.z, POST_R + 0.9, BASE.h - 0.2, BASE.h + 1.3, 0.4));
      d = Math.min(d, cylY(px, py, pz, P.x, P.z, POST_R + 0.9, P.top - 1.4, P.top + 0.2, 0.4));
    }
    return d;
  },
  hammock(px, py, pz) {                              // hamac tendu entre deux poteaux, sous P3 et le panier
    const z0 = 1.5, z1 = 20.5, x0 = 92, x1 = 108, zc = (z0 + z1) / 2, hz = (z1 - z0) / 2;
    const u = (pz - zc) / hz, sag = 30 - 4.5 * (1 - Math.min(1, u * u)) - 0.8 * (1 - Math.min(1, ((px - 100) / 8) ** 2));
    let d = Math.max(Math.abs(py - sag) - 0.45, Math.max(Math.abs(pz - zc) - hz, Math.abs(px - 100) - (x1 - x0) / 2)) * 0.8;
    for (const [x, z, pz2] of [[x0 + 1, z0, -2], [x1 - 1, z0, -2], [x0 + 1, z1, 24], [x1 - 1, z1, 24]]) d = Math.min(d, capsule(px, py, pz, [x, 30, z], [100 + (x - 100) * 0.55, 33.5, pz2 + (z < zc ? 3 : -3)], 0.35));
    return d;
  },
  cord(px, py, pz) {                                 // l'attache de l'élastique, sous la plateforme
    const a = TOY.anchor;
    return Math.min(cylY(px, py, pz, a[0], a[2], 0.55, a[1] - 1.1, a[1] + 0.2, 0.2), cylY(px, py, pz, a[0], a[2], 0.9, a[1] - 0.5, a[1] + 0.1, 0.2));
  },
};

// pompon : une boule de laine ébouriffée (repère propre : centre à l'origine)
function pomSdf(px, py, pz) {
  const r = Math.hypot(px, py, pz) || 1e-6;
  const fluff = 0.22 * Math.sin(px * 5.1 + py * 3.3) * Math.sin(py * 4.7 - pz * 3.9) + 0.14 * Math.sin(pz * 7.3 + px * 6.1);
  return (r - TOY.r - fluff) * 0.7;
}

// toute la forme de l'arbre : sert à l'occlusion ambiante de la pièce
function treeOcc(x, y, z) {
  const dx = Math.max(BASE.x0 - x, 0, x - BASE.x1), dy = Math.max(-y, 0, y - 88), dz = Math.max(BASE.z0 - z, 0, z - BASE.z1);
  const e = Math.hypot(dx, dy, dz);
  if (e > 6) return e;
  return Math.min(parts.plush(x, y, z), parts.sisal(x, y, z));
}

const COLORS = {
  plush: hex('#CDBFAE'), sisal: [0.78, 0.63, 0.41], wood: [0.80, 0.64, 0.45], hammock: hex('#B9ABC9'), cord: [0.30, 0.28, 0.30], pompom: hex('#E0457B'),
};

function buildTree(occ) {
  const out = [], add = (name, m, color, extra = {}) => out.push({ name, color, ...placed(m), ...extra });
  const o = (x, y, z) => Math.min(occ(x, y, z), treeOcc(x, y, z));
  const lo = [BASE.x0 - 1, -0.6, BASE.z0 - 1], hi = [BASE.x1 + 1, 89, BASE.z1 + 1];
  add('treePlush', meshSDF(parts.plush, lo, hi, 0.42, o), COLORS.plush, { fabric: true, pattern: 3 });
  add('treeSisal', meshSDF(parts.sisal, [88, 0.5, -7], [128, 82, 29], 0.3, o), COLORS.sisal, { pattern: 5 });
  add('treeWood', meshSDF(parts.wood, [88, 0.5, -7], [128, 82, 29], 0.3, o), COLORS.wood, { pattern: 4 });
  add('treeHammock', meshSDF(parts.hammock, [90, 24, -3], [110, 36, 25], 0.22, o), COLORS.hammock, { fabric: true, twoSided: true });
  add('treeCord', meshSDF(parts.cord, [TOY.anchor[0] - 2, TOY.anchor[1] - 2, TOY.anchor[2] - 2], [TOY.anchor[0] + 2, TOY.anchor[1] + 1, TOY.anchor[2] + 2], 0.12), COLORS.cord);
  return out;
}
const buildPompom = () => ({ name: 'pompom', color: COLORS.pompom, ...meshSDF(pomSdf, [-3.4, -3.4, -3.4], [3.4, 3.4, 3.4], 0.12) });

// collisions : la niche est un bloc, les plateformes sont des planches (on passe dessous), le socle est une petite marche
const TREE_SOLIDS = [
  { ...solid(BASE.x0, BASE.x1, BASE.z0, BASE.z1, BASE.h), step: true },
  solid(HOUSE.x0, HOUSE.x1, HOUSE.z0, HOUSE.z1, HOUSE.h),
  ...PLAT.map(P => solid(P.x0, P.x1, P.z0, P.z1, P.h, P.h - SLAB)),
  ...POSTS.map(P => solid(P.x - POST_R, P.x + POST_R, P.z - POST_R, P.z + POST_R, P.top)),
];

export { BASE, HOUSE, PLAT, POSTS, POST_R, SLAB as PLAT_SLAB, TOY, PERCHES, PLAY_AT, COLORS as TREE_COLORS, buildTree, buildPompom, treeOcc, TREE_SOLIDS };
