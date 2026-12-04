// Le salon : un grand salon parisien à trois murs, ouvert sur le jardin, au coucher du soleil.
// Parquet en point de Hongrie, moulures, cheminée en marbre surmontée d'un miroir doré, porte-fenêtre avec son
// garde-corps en fer forgé et la vue sur les toits de Paris et la tour Eiffel (render/paris.js), canapé, deux fauteuils
// crapauds en velours face à la cheminée (on peut y monter, fauteuils.js), table basse, deux tapis, bibliothèque,
// lampe sur pied, radiateur, plantes vertes, gamelles, pelote de laine, l'arbre à chat (arbre.js) et la litière (litiere.js).
// Tout est sculpté par le code : formes implicites (SDF) transformées en maillage, murs et sol en grilles fines
// pour poser une ombre douce dans les coins. Le repère du salon et les petites formes sont dans formes.js.
import { meshSDF } from './sdfmesh.js?v=bcd1dee125';
import {
  CORNER, ROOM, toW, dirW, toL, dirL, yawOf, LOCAL_M,
  clamp, smin, rbox, cylX, cylY, cylZ, capsule, puff, rnd, turn, boxes, grid, placed, solid, hex,
} from './formes.js?v=bcd1dee125';
import { buildTree, treeOcc, TREE_SOLIDS } from './arbre.js?v=bcd1dee125';
import { buildLitter, LITTER_SOLIDS, LITTER_OCC } from './litiere.js?v=bcd1dee125';
import { buildPaintings, rugArt } from './tableaux.js?v=bcd1dee125';
import { buildMeubles, palmOcc, basketOcc, MEUBLES_SOLIDS } from './meubles.js?v=bcd1dee125';
import { buildMilieu, milieuOcc, MILIEU_SOLIDS } from './milieu.js?v=bcd1dee125';

/* ---------- Dimensions (le chaton mesure environ 22 de haut aux oreilles) ---------- */
const WALL = { x0: ROOM.x0, x1: ROOM.x1, h: ROOM.h, z0: ROOM.z1, z1: ROOM.z1 + ROOM.t };
// porte-fenêtre à deux battants, du sol presque jusqu'à la corniche
const WIN = { x0: 45, x1: 95, y0: 4, y1: 108, cx: 70 };
const POT = { x: -14, z: 29, r: 7, h: 13 };
const OUTLET = { x: 24, y: 9 };
const LAMP = { x: -128, z: 24, h: 66 };
const SOFA = { x0: 112, x1: 140, z0: -130, z1: -62, seat: 17 };
const TABLE = { x: 88, z: -96 };
const RUG = { x0: 52, x1: 122, z0: -140, z1: -50 };
const RUG2 = { x0: -196, x1: -128, z0: -104, z1: -16 };                // devant la cheminée, entre les deux fauteuils
const FIRE = { z0: -92, z1: -28, h: 46, d: 13 };                    // cheminée contre le mur de droite (x = ROOM.x0)
// deux fauteuils crapauds tournés vers la cheminée, de part et d'autre du tapis. k : échelle (ils sont à la taille
// de l'humain : assise à 21, accoudoirs à 28, dossier à 46) ; a : cap (le fauteuil regarde vers (cos a, sin a))
const CHAIR_K = 1.5;
const CHAIRS = [{ x: -158, z: -124 }, { x: -158, z: 4 }].map(c => ({ ...c, a: Math.atan2(-60 - c.z, ROOM.x0 + 13 - c.x), k: CHAIR_K }));
const SEAT_H = 14.6 * CHAIR_K;                         // dessus du coussin d'assise (là où l'on se pose)
const RADIATOR = { x0: -214, x1: -192, y0: 6, y1: 30, z0: 34.5, z1: 39 };
const BOWLS = { x: -200, z: -206 };                  // le coin repas du chat, contre le mur de droite : croquettes à gauche, eau à droite
const DOG_BOWL = { x: -158, z: -202 };               // la gamelle du berger, plus grande, sur son tapis en os
// Les gamelles de croquettes (repère local) : centre, hauteur du tas plein (top), de combien il baisse quand
// la gamelle est vide (depth). world/repas.js y conduit l'animal, main.js fait baisser le tas pendant qu'il mange.
const GAMELLES = {
  cat: { x: BOWLS.x - 5, z: BOWLS.z, top: 2.45, depth: 0.95 },
  dog: { x: DOG_BOWL.x, z: DOG_BOWL.z, top: 3.3, depth: 1.75 },
};
// Les gamelles d'eau (repère local) : celle du chat (à droite de ses croquettes) et celle du berger (bleue, à côté de son tapis).
// top : surface de l'eau quand la gamelle est pleine, depth : de combien elle baisse, r0 / r1 : rayon de l'eau vide / pleine
const DOG_WATER = { x: -126, z: -203 };
const EAUX = {
  cat: { x: BOWLS.x + 5, z: BOWLS.z, top: 1.9, depth: 0.7, r0: 2.95, r1: 3.12 },
  dog: { x: DOG_WATER.x, z: DOG_WATER.z, top: 2.75, depth: 1.45, r0: 4.9, r1: 5.38 },
};
const YARN = { x: 66, z: -72, r: 3.2 };

/* ---------- Le coucher du soleil ---------- */
// Le soleil est bas, derrière la fenêtre, un peu sur la gauche de la tour Eiffel : sa lumière entre par la porte-fenêtre
// et traverse la pièce en une longue traînée dorée, jusqu'au tapis et à la pelote. Dans la vue, son disque est posé plus
// bas, juste au-dessus des toits.
const sunL = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
const SUN_AZ = 0.16;
const SUNSET = {
  dir: dirW(...sunL(SUN_AZ, 0.34)),           // vers le soleil (repère monde)
  col: [2.05, 1.22, 0.60],                    // lumière orangée (linéaire)
  view: sunL(SUN_AZ, 0.085),                  // le disque dans la vue (repère du salon)
};

/* ---------- Croquettes ---------- */
// Un tas de croquettes : de petits palets arrondis, chacun posé au hasard dans une cellule d'une grille,
// gardés seulement s'ils tiennent sous le dôme du tas ; dessous, un remplissage cache le fond entre les palets.
// (cx, cz) : centre, R : rayon du tas, top / edge : hauteur au centre et au bord, pr : rayon d'un palet.
function kibblePile(px, py, pz, cx, cz, R, top, edge, pr) {
  const dx = px - cx, dz = pz - cz, r = Math.hypot(dx, dz);
  const hTop = rr => top - (top - edge) * Math.min(1, (rr / R) * (rr / R));
  let d = Math.max(py - (hTop(r) - pr * 0.9), r - R + pr * 0.3);
  if (d > pr * 3) return d;
  const gs = pr * 1.8, ix = Math.floor(dx / gs), iy = Math.floor(py / gs), iz = Math.floor(dz / gs);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const i = ix + a, j = iy + b, k = iz + c;
    const h1 = rnd(i * 7.13 + j * 3.71 + k * 11.37 + 0.31), h2 = rnd(i * 1.91 + j * 9.37 + k * 4.73 + 0.77), h3 = rnd(i * 5.27 + j * 2.19 + k * 8.41 + 0.53);
    const qx = (i + 0.2 + 0.6 * h1) * gs, qy = (j + 0.2 + 0.6 * h2) * gs, qz = (k + 0.2 + 0.6 * h3) * gs, qr = Math.hypot(qx, qz);
    if (qr > R - pr * 0.6 || qy > hTop(qr) - pr * 0.2) continue;
    const ex = dx - qx, ey = py - qy, ez = dz - qz, an = h1 * 6.283, ti = (h2 - 0.5) * 1.3;
    const ca = Math.cos(an), sa = Math.sin(an), ct = Math.cos(ti), st = Math.sin(ti);
    const u = ca * ex + sa * ez, w = -sa * ex + ca * ez, v2 = ct * ey - st * u, u2 = st * ey + ct * u;
    const sc = pr * (0.85 + 0.3 * h3), e = Math.hypot(u2 / sc, v2 / (sc * 0.62), w / sc);
    const pd = (e - 1) * sc * 0.62;
    if (pd < d) d = pd;
  }
  return d;
}

function chairUnit(qx, py, qz) {
  let d = rbox(qx, py, qz, -11, 11, 4, 11.5, -12.5, 12.5, 3.2);                                                 // assise
  const bend = 0.035 * qz * qz;                                           // dossier enveloppant
  d = smin(d, rbox(qx + bend * 0.25, py, qz, -12.5, -6.5, 4, 31 - 0.012 * qz * qz, -12.5, 12.5, 4.0), 2.2);
  for (const s of [-1, 1]) {
    d = smin(d, rbox(qx, py, qz, -11.5, 9, 4, 16, s > 0 ? 9 : -13.5, s > 0 ? 13.5 : -9, 2.6), 1.6);      // accoudoirs
    d = smin(d, capsule(qx, py, qz, [-10, 16.6, 11.3 * s], [9.2, 16.2, 11.6 * s], 2.6), 1.2);           // roulés
  }
  d = Math.min(d, rbox(qx, py, qz, -7, 11.5, 9.5, 14.2, -9, 9, 2.6) + puff(qx, qz, 2, 0, 9, 9, 0.8));       // coussin
  return d;
}

/* ---------- Mobilier ---------- */
const furniture = {
  // canapé contre le mur de gauche (x = 140), tourné vers le centre de la pièce
  sofa(px, py, pz) {
    const F = SOFA;
    let d = rbox(px, py, pz, F.x0 + 2, F.x1, 3, 11, F.z0 + 5, F.z1 - 5, 2.5);                          // caisse
    d = smin(d, rbox(px, py, pz, F.x1 - 9, F.x1, 3, 35, F.z0 + 1, F.z1 - 1, 3.8), 1.5);               // dossier
    for (const [z0, z1] of [[F.z0, F.z0 + 8], [F.z1 - 8, F.z1]]) d = smin(d, rbox(px, py, pz, F.x0, F.x1, 3, 24, z0, z1, 3.6), 1.5);   // accoudoirs
    const zm = (F.z0 + F.z1) / 2;
    for (const [z0, z1] of [[F.z0 + 8, zm - 0.4], [zm + 0.4, F.z1 - 8]]) {
      const zc = (z0 + z1) / 2;
      d = Math.min(d, rbox(px, py, pz, F.x0 + 0.5, F.x1 - 8, 10.5, F.seat, z0, z1, 2.8) + puff(px, pz, (F.x0 + F.x1 - 8) / 2, zc, 13, 13, 0.8));   // coussins d'assise
      d = Math.min(d, rbox(px, py, pz, F.x1 - 15, F.x1 - 7, 15, 33, z0 + 0.5, z1 - 0.5, 3.6) + puff(py, pz, 24, zc, 9, 13, 0.9));             // coussins du dossier
    }
    // un coussin déco posé de travers dans le coin
    const cx = F.x1 - 15, cz = F.z0 + 14, a = 0.5, qx = (px - cx) * Math.cos(a) - (pz - cz) * Math.sin(a), qz = (px - cx) * Math.sin(a) + (pz - cz) * Math.cos(a);
    d = Math.min(d, rbox(qx, py, qz, -1.6, 1.6, F.seat - 1, F.seat + 10, -5.5, 5.5, 1.8) + puff(py, qz, F.seat + 4.5, 0, 6, 6, 0.9));
    return d;
  },
  plaid(px, py, pz) {                                     // un plaid replié sur l'accoudoir du canapé
    const F = SOFA, z0 = F.z1 - 8, z1 = F.z1;
    const fold = 0.5 * Math.sin(pz * 1.3) * Math.max(0, 1 - Math.abs(py - 18) / 8);
    return rbox(px + fold, py, pz, F.x0 - 0.6, F.x1 - 6, 14, 25.4, z0 + 1.2, z1 - 1.0, 1.4);
  },
  table(px, py, pz) {                                     // table basse ovale en chêne
    const ex = (px - TABLE.x) / 8, ez = (pz - TABLE.z) / 13, r = Math.hypot(ex, ez);
    let d = Math.max((r - 1) * 8, Math.abs(py - 10.5) - 1.0);
    d = Math.min(d, Math.max((r - 0.82) * 8, Math.abs(py - 3.5) - 0.5));                               // plateau du bas
    for (const [x, z] of [[-4, -8], [4, -8], [-4, 8], [4, 8]]) d = Math.min(d, cylY(px, py, pz, TABLE.x + x, TABLE.z + z, 0.8 - 0.2 * py / 10, 0, 10, 0.2));
    return d;
  },
  books2(px, py, pz) {                                    // deux beaux livres posés sur la table basse
    let d = rbox(px, py, pz, TABLE.x - 3.5, TABLE.x + 3.0, 11.5, 12.6, TABLE.z - 6, TABLE.z + 2, 0.15);
    const [qx, qz] = turn(px, pz, TABLE.x - 0.3, TABLE.z - 2, 0.35);
    return Math.min(d, rbox(qx, py, qz, -2.6, 2.6, 12.6, 13.4, -3.4, 3.4, 0.15));
  },
  vase(px, py, pz) {                                      // vase en céramique sur la table
    const cx = TABLE.x + 1, cz = TABLE.z + 7, t = (py - 11.5) / 6, r = 1.7 + 0.9 * Math.sin(Math.PI * clamp(t, 0, 1) * 0.9) - 0.7 * clamp(t - 0.8, 0, 1) * 5;
    let d = cylY(px, py, pz, cx, cz, Math.max(0.6, r), 11.5, 18, 0.4);
    return Math.max(d, -cylY(px, py, pz, cx, cz, 0.6, 15, 19, 0.1));
  },
  stems(px, py, pz) {                                     // quelques tiges d'eucalyptus dans le vase
    const cx = TABLE.x + 1, cz = TABLE.z + 7;
    let d = 1e9;
    for (let i = 0; i < 4; i++) { const a = i * 1.7 + 0.3; d = Math.min(d, capsule(px, py, pz, [cx, 15, cz], [cx + 4 * Math.cos(a), 27 + 2 * rnd(i), cz + 4 * Math.sin(a)], 0.18)); }
    return d;
  },
  leaves2(px, py, pz) {                                   // leurs petites feuilles rondes
    const cx = TABLE.x + 1, cz = TABLE.z + 7;
    let d = 1e9;
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7 + 0.3, tx = 4 * Math.cos(a), tz = 4 * Math.sin(a), ty = 12 + 2 * rnd(i);
      for (let k = 1; k <= 5; k++) {
        const u = 0.25 + k * 0.14, p = [cx + tx * u, 15 + ty * u, cz + tz * u], side = k % 2 ? 1 : -1;
        const q = [p[0] - Math.sin(a) * side * 0.9, p[1], p[2] + Math.cos(a) * side * 0.9];
        d = Math.min(d, Math.max(Math.hypot(px - q[0], py - q[1], pz - q[2]) - 0.9, Math.abs((px - q[0]) * Math.cos(a) + (pz - q[2]) * Math.sin(a)) - 0.12));
      }
    }
    return d;
  },
  rug(px, py, pz) { return rbox(px, py, pz, RUG.x0, RUG.x1, ROOM.floor, 0.45, RUG.z0, RUG.z1, 0.2); },
  shelfFrame(px, py, pz) {                                // bibliothèque blanche contre le mur du fond, à droite
    let d = rbox(px, py, pz, -77, -51, 0, 74, 29, 40, 0.6);
    for (let k = 0; k < 4; k++) { const y0 = 2 + k * 18; d = Math.max(d, -rbox(px, py, pz, -75.8, -52.2, y0, y0 + 16.4, 28, 39, 0.3)); }
    return d;
  },
  lampMetal(px, py, pz) {                                 // lampe sur pied : socle, tige
    let d = cylY(px, py, pz, LAMP.x, LAMP.z, 5.5, 0, 1.4, 0.6);
    d = smin(d, capsule(px, py, pz, [LAMP.x, 1, LAMP.z], [LAMP.x, LAMP.h - 2, LAMP.z], 0.55), 0.8);
    return d;
  },
  lampShade(px, py, pz) {                                 // abat-jour en tissu, ouvert en haut et en bas
    const y0 = LAMP.h - 6, y1 = LAMP.h + 9, t = (py - y0) / (y1 - y0), r = 10 - 3.5 * t;
    const dr = Math.abs(Math.hypot(px - LAMP.x, pz - LAMP.z) - r) - 0.35;
    return Math.max(dr, Math.abs(py - (y0 + y1) / 2) - (y1 - y0) / 2) * 0.9;
  },
  curtains(px, py, pz) {                                  // grands rideaux de lin retenus par une embrasse, plis ondulés
    const y0 = 2, y1 = WIN.y1 + 10, zc = ROOM.z1 - 2.6;
    let d = 1e9;
    for (const [xo, s] of [[WIN.x0 - 15, 1], [WIN.x1 + 15, -1]]) {
      // largeur : 14 en haut et en bas, resserrée à l'embrasse (y = 40) ; le rideau reste plaqué côté mur
      const tie = Math.exp(-(((py - 40) / 26) ** 2)), w = 14 - 7.5 * tie;
      const xi = xo + s * w, xc = (xo + xi) / 2, hw = w / 2;
      const fold = (0.9 + 1.1 * tie) * Math.sin((px - xo) * (1.9 + 1.6 * tie)) * (0.6 + 0.4 * (1 - (py - y0) / (y1 - y0)));
      const dz = Math.abs(pz + fold - zc) - (0.9 + 0.7 * tie);
      d = Math.min(d, Math.max(Math.max(Math.abs(px - xc) - hw, dz), Math.abs(py - (y0 + y1) / 2) - (y1 - y0) / 2) * 0.7);
    }
    return d;
  },
  rod(px, py, pz) {                                       // tringle et ses deux pommeaux
    const y = WIN.y1 + 11, z = ROOM.z1 - 2.6;
    let d = cylX(px, py, pz, WIN.x0 - 19, WIN.x1 + 19, 0.6, y, z, 0.25);
    for (const x of [WIN.x0 - 19.5, WIN.x1 + 19.5]) d = Math.min(d, Math.hypot(px - x, py - y, pz - z) - 1.5);
    for (const x of [WIN.x0 - 15, WIN.x1 + 15]) d = Math.min(d, Math.hypot(px - x, py - 40, pz - (ROOM.z1 - 0.8)) - 0.9);   // crochets d'embrasse
    return d;
  },
  // cheminée en marbre blanc veiné contre le mur de droite : jambages cannelés, foyer cintré, tablette moulurée
  fireplace(px, py, pz) {
    const F = FIRE, x0 = ROOM.x0, xm = x0 + F.d, zc = (F.z0 + F.z1) / 2, ow = 17, oh = 29;
    let d = rbox(px, py, pz, x0 - 1, xm - 1, 0, F.h - 3, F.z0 + 2, F.z1 - 2, 0.6);
    const u = (pz - zc) / ow, arch = oh + 4 * Math.max(0, 1 - u * u);
    const hole = Math.max(Math.max(Math.abs(pz - zc) - ow, py - arch), x0 + 2.5 - px);
    d = Math.max(d, -hole);
    d = Math.min(d, rbox(px, py, pz, x0 - 1, xm + 1.5, F.h - 3.5, F.h, F.z0 - 1.5, F.z1 + 1.5, 0.8));       // tablette
    d = Math.min(d, rbox(px, py, pz, x0 - 1, xm + 0.4, F.h - 5.8, F.h - 3.2, F.z0 + 0.5, F.z1 - 0.5, 0.6));  // moulure sous la tablette
    d = Math.min(d, rbox(px, py, pz, x0 - 1, xm - 0.4, 0, 3.2, F.z0 + 1.2, F.z1 - 1.2, 0.5));               // socle
    for (const z of [F.z0 + 5.5, F.z0 + 8.0, F.z1 - 8.0, F.z1 - 5.5]) d = Math.max(d, -rbox(px, py, pz, xm - 1.6, xm + 1, 6, F.h - 9, z - 0.55, z + 0.55, 0.3));   // cannelures
    d = Math.max(d, -rbox(px, py, pz, xm - 1.4, xm + 1, arch + 3.5, F.h - 7, zc - 6, zc + 6, 0.6) + 0.0);   // cartouche au centre
    return d;
  },
  hearth(px, py, pz) { return rbox(px, py, pz, ROOM.x0, ROOM.x0 + FIRE.d + 9, 0, 1.2, FIRE.z0 - 3, FIRE.z1 + 3, 0.4); },
  fireback(px, py, pz) {                                  // intérieur du foyer : fonte noircie, et trois bûches
    const F = FIRE, x0 = ROOM.x0, xm = x0 + F.d, zc = (F.z0 + F.z1) / 2;
    let d = Math.max(rbox(px, py, pz, x0 + 2.4, xm - 0.6, 1.2, 33.5, zc - 16.9, zc + 16.9, 0.3), -rbox(px, py, pz, x0 + 3.2, xm + 1, 0, 32.5, zc - 16.1, zc + 16.1, 0.3));
    return d;
  },
  logs(px, py, pz) {
    const F = FIRE, x0 = ROOM.x0, zc = (F.z0 + F.z1) / 2;
    let d = cylZ(px, py, pz, zc - 9, zc + 8, 1.7, x0 + 6.5, 2.9, 0.6);
    d = Math.min(d, cylZ(px, py, pz, zc - 7, zc + 10, 1.5, x0 + 9.5, 2.7, 0.6));
    d = Math.min(d, capsule(px, py, pz, [x0 + 5, 5.6, zc - 6], [x0 + 10, 5.2, zc + 6], 1.4));
    for (const z of [zc - 10, zc + 10]) d = Math.min(d, rbox(px, py, pz, x0 + 4, x0 + 11, 1.2, 2.2, z - 0.5, z + 0.5, 0.2));   // chenets
    return d;
  },
  mirrorFrame(px, py, pz) {                               // miroir au-dessus de la cheminée, cadre doré à fronton
    const F = FIRE, x0 = ROOM.x0, zc = (F.z0 + F.z1) / 2, z0 = F.z0 + 6, z1 = F.z1 - 6;
    let d = Math.max(rbox(px, py, pz, x0, x0 + 1.8, 54, 116, z0, z1, 0.7), -rbox(px, py, pz, x0 - 1, x0 + 3, 57, 113, z0 + 3, z1 - 3, 0.3));
    const crest = Math.max(cylX(px, py, pz, x0, x0 + 1.6, 9, 114, zc, 0.5), -(py - 115));
    d = smin(d, Math.max(crest, -cylX(px, py, pz, x0 - 1, x0 + 3, 6.6, 114, zc, 0.2)), 0.8);
    d = Math.min(d, Math.hypot(px - x0 - 1, py - 121.5, pz - zc) - 1.8);                                     // une perle au sommet
    return d;
  },
  mantel(px, py, pz) {                                    // sur la tablette : pendule dorée et deux bougeoirs
    const F = FIRE, x0 = ROOM.x0, zc = (F.z0 + F.z1) / 2, y = F.h;
    let d = rbox(px, py, pz, x0 + 3, x0 + 9, y, y + 2, zc - 5, zc + 5, 0.5);                                  // socle de la pendule
    d = Math.min(d, cylX(px, py, pz, x0 + 4, x0 + 8.5, 4.2, y + 7.2, zc, 0.8));                               // boîtier rond
    d = Math.min(d, Math.hypot(px - x0 - 6, py - y - 12.4, pz - zc) - 1.2);
    for (const z of [F.z0 + 7, F.z1 - 7]) {
      d = Math.min(d, cylY(px, py, pz, x0 + 6, z, 2.0, y, y + 0.9, 0.35));
      d = smin(d, cylY(px, py, pz, x0 + 6, z, 0.45 + 0.25 * Math.cos((py - y) * 0.9), y + 0.5, y + 9, 0.2), 0.6);
      d = Math.min(d, cylY(px, py, pz, x0 + 6, z, 1.2, y + 8.6, y + 9.6, 0.3));
    }
    return d;
  },
  candles(px, py, pz) {
    const F = FIRE, x0 = ROOM.x0, y = F.h + 9.4;
    let d = 1e9;
    for (const z of [F.z0 + 7, F.z1 - 7]) d = Math.min(d, cylY(px, py, pz, x0 + 6, z, 0.75, y, y + 7.5, 0.25));
    return d;
  },
  clockFace(px, py, pz) { const F = FIRE; return cylX(px, py, pz, ROOM.x0 + 8.3, ROOM.x0 + 8.8, 3.1, F.h + 7.2, (F.z0 + F.z1) / 2, 0.2); },
  // fauteuil crapaud en velours, tourné vers la cheminée (dessiné à l'échelle 1, puis agrandi de C.k)
  chair(px, py, pz, C) {
    const [ux, uz] = turn(px, pz, C.x, C.z, C.a), K = C.k, qx = ux / K, qz = uz / K;
    py /= K;
    return K * chairUnit(qx, py, qz);
  },
  chairLegs(px, py, pz, C) {
    const [ux, uz] = turn(px, pz, C.x, C.z, C.a), K = C.k, qx = ux / K, qz = uz / K;
    py /= K;
    let d = 1e9;
    for (const [x, z] of [[-9, -10], [-9, 10], [9, -10], [9, 10]]) d = Math.min(d, cylY(qx, py, qz, x, z, 0.95 - 0.08 * py, 0, 4.4, 0.25));
    return K * d;
  },                                                 // assise
  radiator(px, py, pz) {                                  // radiateur en fonte à colonnes, sous les moulures
    const R = RADIATOR, n = 9, w = (R.x1 - R.x0) / n;
    const k = clamp(Math.floor((px - R.x0) / w), 0, n - 1), cx = R.x0 + (k + 0.5) * w;
    let d = rbox(px, py, pz, cx - w * 0.38, cx + w * 0.38, R.y0, R.y1, R.z0, R.z1, 0.9);
    for (const y of [R.y0 + 2.2, R.y1 - 2.2]) d = smin(d, cylX(px, py, pz, R.x0 + 0.6, R.x1 - 0.6, 1.0, y, (R.z0 + R.z1) / 2, 0.3), 0.8);
    for (const x of [R.x0 + 1.5, R.x1 - 1.5]) d = Math.min(d, cylY(px, py, pz, x, (R.z0 + R.z1) / 2, 0.8, 0, R.y0 + 1, 0.2));   // pieds
    d = Math.min(d, cylX(px, py, pz, R.x1 - 0.5, R.x1 + 2.5, 0.75, R.y0 + 2.2, (R.z0 + R.z1) / 2, 0.2));               // robinet
    return d;
  },
  bowls(px, py, pz) {                                     // deux gamelles en céramique sur un tapis
    let d = 1e9;
    for (const dx of [-5, 5]) {
      const x = BOWLS.x + dx, z = BOWLS.z, t = py / 2.8, r = 3.4 + 0.6 * clamp(t, 0, 1);
      d = Math.min(d, Math.max(cylY(px, py, pz, x, z, r, 0.4, 2.9, 0.6), -cylY(px, py, pz, x, z, r - 0.7, 1.1, 4, 0.5)));
    }
    return d;
  },
  bowlMat(px, py, pz) { return rbox(px, py, pz, BOWLS.x - 11, BOWLS.x + 11, 0, 0.45, BOWLS.z - 6, BOWLS.z + 6, 1.5); },
  // croquettes : un dôme de petits palets dans la gamelle de gauche (chat) et dans la grande gamelle (berger)
  kibble(px, py, pz) { const G = GAMELLES.cat; return kibblePile(px, py, pz, G.x, G.z, 2.85, G.top, 2.05, 0.34); },
  dogKibble(px, py, pz) { const G = GAMELLES.dog; return kibblePile(px, py, pz, G.x, G.z, 5.7, G.top, 2.55, 0.55); },
  // gamelle du berger : inox, évasée, rebord roulé, posée sur un anneau de caoutchouc
  dogBowl(px, py, pz) {
    const B = DOG_BOWL, r = Math.hypot(px - B.x, pz - B.z), k = 0.94;
    const ro = 6.0 + 0.35 * py, ri = ro - 0.5;
    const outer = Math.max((r - ro) * k, 0.3 - py, py - 4.0), inner = Math.max((r - ri) * k, 0.7 - py);
    return Math.min(Math.max(outer, -inner), Math.hypot(r - 7.15, py - 4.0) - 0.32);
  },
  dogBowlRing(px, py, pz) { return cylY(px, py, pz, DOG_BOWL.x, DOG_BOWL.z, 6.2, 0.02, 0.45, 0.15); },
  // tapis en forme d'os sous la gamelle du berger
  dogMat(px, py, pz) {
    const x = Math.abs(px - DOG_BOWL.x), z = Math.abs(pz - DOG_BOWL.z);
    const qx = x - 11.5, qz = z - 6.6;
    let d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - 0.8;
    d = smin(d, Math.hypot(x - 12.8, z - 4.6) - 4.7, 1.2);
    const dy = Math.abs(py - 0.2) - 0.2;
    return Math.hypot(Math.max(d + 0.15, 0), Math.max(dy + 0.15, 0)) + Math.min(Math.max(d + 0.15, dy + 0.15), 0) - 0.15;
  },
  // gamelle d'eau du berger : émail bleu, évasée, rebord roulé, sur un petit anneau de caoutchouc
  dogWater(px, py, pz) {
    const B = DOG_WATER, r = Math.hypot(px - B.x, pz - B.z), k = 0.95;
    const ro = 5.0 + 0.3 * py, ri = ro - 0.45;
    const outer = Math.max((r - ro) * k, 0.3 - py, py - 3.4), inner = Math.max((r - ri) * k, 0.75 - py);
    return Math.min(Math.max(outer, -inner), Math.hypot(r - 6.0, py - 3.4) - 0.3);
  },
  dogWaterRing(px, py, pz) { return cylY(px, py, pz, DOG_WATER.x, DOG_WATER.z, 5.2, 0.02, 0.4, 0.15); },
  yarn(px, py, pz) {                                      // pelote de laine, et le brin qui s'en échappe
    const Y = YARN, c = [Y.x, 0.45 + Y.r, Y.z];
    let d = Math.hypot(px - c[0], py - c[1], pz - c[2]) - Y.r;
    const pts = [[Y.x - 2.5, 0.75, Y.z - 2.0], [Y.x - 7, 0.75, Y.z - 3.5], [Y.x - 11, 0.75, Y.z - 1.0], [Y.x - 15, 0.75, Y.z - 4.5], [Y.x - 20, 0.75, Y.z - 3.0]];
    for (let i = 0; i < pts.length - 1; i++) d = Math.min(d, capsule(px, py, pz, pts[i], pts[i + 1], 0.28));
    return d;
  },
  rose(px, py, pz) {                                      // rosace de plâtre au plafond, au milieu de la pièce
    const y = ROOM.h, cx = ROSE.x, cz = ROSE.z;
    let d = 1e9;
    for (const [r, h] of [[15, 0.7], [11.5, 1.4], [7.5, 2.1], [3.5, 3.4]]) d = Math.min(d, cylY(px, py, pz, cx, cz, r, y - h, y + 1, 0.5));
    return Math.max(d, -cylY(px, py, pz, cx, cz, 13.5, y - 1.0, y - 0.55, 0.1));
  },
  // garde-corps en fer forgé, dehors, devant la porte-fenêtre : main courante, barreaux, frise de cercles
  railing(px, py, pz) {
    const x0 = WIN.x0 - 1.5, x1 = WIN.x1 + 1.5, zc = ROOM.z1 + ROOM.t + 2.6, y0 = 4, y1 = 37;
    let d = rbox(px, py, pz, x0, x1, y1 - 1.2, y1, zc - 0.75, zc + 0.75, 0.35);
    d = Math.min(d, rbox(px, py, pz, x0, x1, y0, y0 + 1.1, zc - 0.5, zc + 0.5, 0.2));
    for (const y of [14.2, 24.4]) d = Math.min(d, rbox(px, py, pz, x0, x1, y, y + 0.7, zc - 0.32, zc + 0.32, 0.15));
    for (const x of [x0 + 0.6, x1 - 0.6]) d = Math.min(d, rbox(px, py, pz, x - 0.7, x + 0.7, y0, y1, zc - 0.7, zc + 0.7, 0.2));
    const n = 20, sx = (x1 - x0) / n, k = clamp(Math.round((px - x0) / sx), 1, n - 1), bx = x0 + k * sx;
    const bar = Math.max(cylY(px, py, pz, bx, zc, 0.4, y0, y1, 0.1), -Math.max(py - 24.4, 14.9 - py));
    d = Math.min(d, bar);
    const m = 10, cw = (x1 - x0) / m, j = clamp(Math.floor((px - x0) / cw), 0, m - 1), cx = x0 + (j + 0.5) * cw;
    const ring = Math.abs(Math.hypot(px - cx, py - 19.6) - 4.3);
    d = Math.min(d, Math.hypot(ring, pz - zc) - 0.4);
    d = Math.min(d, Math.hypot(px - cx, py - 19.6, pz - zc) - 0.9);
    return d;
  },
  ledge(px, py, pz) { return rbox(px, py, pz, WIN.x0 - 3, WIN.x1 + 3, 1.5, 4, ROOM.z1 + ROOM.t - 0.5, ROOM.z1 + ROOM.t + 5, 0.4); },
};
const ROSE = { x: (ROOM.x0 + ROOM.x1) / 2, z: (ROOM.z0 + ROOM.z1) / 2 };
// les livres : des blocs arrondis de hauteurs et largeurs variées, rangés sur les étagères, trois teintes
const BOOKS = (() => {
  const B = [[], [], []];
  for (let k = 0; k < 4; k++) {
    let x = -75.4; const y0 = 2 + k * 18;
    let i = 0;
    while (x < -53) {
      const w = 1.4 + 1.4 * rnd(k * 31 + i), h = 9 + 6 * rnd(k * 17 + i * 3);
      if (rnd(k * 7 + i * 13) < 0.12 && i > 0) { x += 2.5; i++; continue; }                   // un trou de temps en temps
      if (x + w > -52.6) break;
      B[(k + i) % 3].push([x, x + w, y0, y0 + h, 30 + 1.2 * rnd(i + k), 38.5]);
      x += w + 0.15; i++;
    }
  }
  return B;
})();
// on ne teste que les livres proches du point (même étagère, à quelques unités près)
const booksSdf = list => (px, py, pz) => {
  let d = 1e9;
  for (const b of list) {
    if (px < b[0] - 4 || px > b[1] + 4 || py < b[2] - 4 || py > b[3] + 4) { const e = Math.max(b[0] - px, px - b[1], b[2] - py, py - b[3]); if (e < d) d = e; continue; }
    d = Math.min(d, rbox(px, py, pz, ...b, 0.25));
  }
  return d;
};
/* ---------- La plante (ficus lyrata : tige droite, grandes feuilles rondes) ---------- */
const LEAVES = (() => {
  const L = [], N = 15, base = [POT.x, POT.h - 1, POT.z - 1];
  for (let i = 0; i < N; i++) {
    const a = i * 2.399 + 0.4, h = 22 + i * 2.1;
    const on = [base[0] + 0.6 * Math.sin(h * 0.12), h, base[2] - 0.4 * Math.cos(h * 0.1)];   // point d'attache sur la tige
    let dir = [Math.cos(a) * 0.85, 0.35, Math.sin(a) * 0.85];
    if (dir[2] > 0.3) dir[2] = 0.3;                                                           // pas de feuille dans le mur
    const l = Math.hypot(...dir); dir = dir.map(v => v / l);
    const len = 8 + 2.2 * rnd(i * 5) - 0.12 * i;
    L.push({ on, base: [on[0] + dir[0] * 1.6, on[1] + 0.8, on[2] + dir[2] * 1.6], dir, len, wid: 3.0 + 0.6 * rnd(i * 9), tone: i % 2 });
  }
  return { L, base, top: [base[0] + 0.6 * Math.sin(55 * 0.12), 55, base[2] - 0.4 * Math.cos(5.5)] };
})();
function leafSdf(px, py, pz, f) {
  const qx = px - f.base[0], qy = py - f.base[1], qz = pz - f.base[2];
  const u = qx * f.dir[0] + qy * f.dir[1] + qz * f.dir[2];
  let sx = -f.dir[2], sz = f.dir[0]; const sl = Math.hypot(sx, sz) || 1; sx /= sl; sz /= sl;
  const v = qx * sx + qz * sz;
  const wx = qx - f.dir[0] * u - sx * v, wy = qy - f.dir[1] * u, wz = qz - f.dir[2] * u - sz * v;
  let w = Math.hypot(wx, wy, wz) * Math.sign(wy || 1);
  const t = u / f.len;
  w += 0.9 * t * t * f.len * 0.18 - 0.25 * (v / f.wid) ** 2 * f.wid + 0.12 * Math.sin(v * 1.8) * t;   // la pointe retombe, le limbe ondule
  const half = f.wid * Math.pow(Math.max(0, t * (1.04 - t)), 0.55) * 2.0;                 // feuille ronde, plus large vers le bout
  const du = Math.max(-u, u - f.len), dv = Math.abs(v) - half, dw = Math.abs(w) - 0.22;
  const out = Math.hypot(Math.max(du, 0), Math.max(dv, 0), Math.max(dw, 0));
  return (out + Math.min(Math.max(du, dv, dw), 0)) * 0.75;
}
const plant = {
  pot(px, py, pz) {
    const t = py / POT.h, r = POT.r * (0.8 + 0.2 * t);
    let d = cylY(px, py, pz, POT.x, POT.z, r, 0, POT.h, 1.0);
    return Math.max(d, -cylY(px, py, pz, POT.x, POT.z, POT.r - 0.6, POT.h - 1.2, POT.h + 2, 0.3));
  },
  soil(px, py, pz) { return cylY(px, py, pz, POT.x, POT.z, POT.r - 0.5, POT.h - 3, POT.h - 1.2, 0.4); },
  stems(px, py, pz) {
    let d = capsule(px, py, pz, LEAVES.base, [LEAVES.base[0] + 0.5, 34, LEAVES.base[2] - 0.3], 0.75);
    d = Math.min(d, capsule(px, py, pz, [LEAVES.base[0] + 0.5, 34, LEAVES.base[2] - 0.3], LEAVES.top, 0.55));
    for (const f of LEAVES.L) d = Math.min(d, capsule(px, py, pz, f.on, f.base, 0.28));
    return d;
  },
  leafA(px, py, pz) { let d = 1e9; for (const f of LEAVES.L) if (f.tone === 0) d = Math.min(d, leafSdf(px, py, pz, f)); return d; },
  leafB(px, py, pz) { let d = 1e9; for (const f of LEAVES.L) if (f.tone === 1) d = Math.min(d, leafSdf(px, py, pz, f)); return d; },
};

/* ---------- Couleurs ---------- */
const PAL = {
  wall: hex('#B6B1C8'), trim: [0.95, 0.94, 0.93], frame: [0.97, 0.97, 0.96], glass: [0.70, 0.84, 0.94], floor: [0.74, 0.55, 0.37], rug: [0.91, 0.88, 0.82],
  sofa: [0.42, 0.45, 0.50], oak: [0.66, 0.48, 0.32], shelf: [0.95, 0.94, 0.92], books: [[0.72, 0.40, 0.32], [0.36, 0.46, 0.58], [0.88, 0.76, 0.52]],
  metal: [0.16, 0.16, 0.17], shade: [0.96, 0.92, 0.84], picture: [0.24, 0.19, 0.16], art: [[0.82, 0.50, 0.36], [0.90, 0.74, 0.42], [0.56, 0.64, 0.54]],
  curtain: [0.92, 0.88, 0.82], rod: [0.30, 0.24, 0.18], plaid: hex('#C98B6B'),
  pot: [0.90, 0.88, 0.84], soil: [0.24, 0.16, 0.11], stem: [0.38, 0.30, 0.18], leafA: [0.16, 0.40, 0.17], leafB: [0.24, 0.50, 0.20],
  marble: [0.93, 0.92, 0.90], soot: [0.07, 0.065, 0.06], logs: [0.36, 0.25, 0.17], gold: [0.83, 0.64, 0.32], mirror: [0.30, 0.30, 0.34], candle: [0.97, 0.94, 0.86], face: [0.97, 0.95, 0.90],
  velvet: hex('#9C4A35'), rug2: hex('#C9B9A6'), radiator: [0.93, 0.92, 0.89], iron: [0.06, 0.06, 0.07], stone: [0.80, 0.76, 0.70],
  ceramic: [0.95, 0.95, 0.94], mat: hex('#7FA39A'), kibble: [0.55, 0.34, 0.18], dogKibble: [0.40, 0.23, 0.12], steel: [0.70, 0.72, 0.75], rubber: [0.12, 0.12, 0.13], dogMat: hex('#5E7FA8'), water: [0.55, 0.70, 0.80], enamel: hex('#3F6E9E'), yarn: hex('#E0457B'), vase: hex('#2F5D62'), euca: [0.45, 0.58, 0.52],
};
const SHADE_EMIT = [0.42, 0.32, 0.18];        // l'abat-jour allumé, lumière chaude

// lumières douces de la pièce (repère monde) : le halo du ciel du soir par la fenêtre, la lampe
const ROOM_LIGHTS = {
  win: toW(WIN.cx, 62, ROOM.z1 - 18), winCol: [0.70, 0.44, 0.40],
  lamp: toW(LAMP.x, LAMP.h + 1, LAMP.z), lampCol: [1.15, 0.76, 0.44],
};
// flammes des bougies (repère monde) : elles vacillent, et éclairent un peu le miroir et la tablette
const CANDLES = [FIRE.z0 + 7, FIRE.z1 - 7].map(z => toW(ROOM.x0 + 6, FIRE.h + 18.2, z));

/* ---------- Construction (au chargement) ---------- */
// toute la pièce en une seule forme : sert à l'occlusion ambiante (coins, dessous des meubles plus sombres)
// Chaque meuble n'est calculé que près de sa boîte : plus loin, la distance à la boîte suffit (elle ne compte plus pour l'ombre).
const near = (f, lo, hi) => (x, y, z) => {
  const dx = Math.max(lo[0] - x, 0, x - hi[0]), dy = Math.max(lo[1] - y, 0, y - hi[1]), dz = Math.max(lo[2] - z, 0, z - hi[2]);
  const e = Math.hypot(dx, dy, dz);
  return e > 6 ? e : f(x, y, z);
};
const OCC = [
  near(plant.pot, [POT.x - POT.r, 0, POT.z - POT.r], [POT.x + POT.r, POT.h, POT.z + POT.r]),
  near(furniture.sofa, [SOFA.x0, 0, SOFA.z0], [SOFA.x1, 36, SOFA.z1]),
  near(furniture.table, [TABLE.x - 8, 0, TABLE.z - 13], [TABLE.x + 8, 11.5, TABLE.z + 13]),
  near(furniture.shelfFrame, [-77, 0, 29], [-51, 74, 40]),
  near(furniture.lampMetal, [LAMP.x - 6, 0, LAMP.z - 6], [LAMP.x + 6, LAMP.h, LAMP.z + 6]),
  near(furniture.fireplace, [ROOM.x0, 0, FIRE.z0 - 2], [ROOM.x0 + FIRE.d + 2, FIRE.h, FIRE.z1 + 2]),
  near(furniture.radiator, [RADIATOR.x0, 0, RADIATOR.z0], [RADIATOR.x1 + 2.5, RADIATOR.y1, RADIATOR.z1]),
  ...CHAIRS.map(C => near((x, y, z) => furniture.chair(x, y, z, C), [C.x - 17 * C.k, 0, C.z - 17 * C.k], [C.x + 17 * C.k, 31 * C.k, C.z + 17 * C.k])),
  near(furniture.bowls, [BOWLS.x - 10, 0, BOWLS.z - 5], [BOWLS.x + 10, 3, BOWLS.z + 5]),
  near(furniture.dogBowl, [DOG_BOWL.x - 7.5, 0, DOG_BOWL.z - 7.5], [DOG_BOWL.x + 7.5, 4.4, DOG_BOWL.z + 7.5]),
  near(furniture.dogWater, [DOG_WATER.x - 6.5, 0, DOG_WATER.z - 6.5], [DOG_WATER.x + 6.5, 3.8, DOG_WATER.z + 6.5]),
  treeOcc,
  ...LITTER_OCC.map(o => near(o.f, o.lo, o.hi)),
  palmOcc, basketOcc,                                                  // le griffoir palmier et le panier du berger (meubles.js)
  milieuOcc,                                                           // la table ronde, les poufs, le coussin, le panier à jouets (milieu.js)
];
function roomOcc(x, y, z) {
  let d = Math.min(y - ROOM.floor, ROOM.z1 - z, ROOM.x1 - x, x - ROOM.x0, ROOM.h - y);
  if (x > WIN.x0 && x < WIN.x1 && y > WIN.y0 && y < WIN.y1 && z > ROOM.z1 - 30) d = Math.min(Math.min(y - ROOM.floor, ROOM.x1 - x, x - ROOM.x0, ROOM.h - y), Math.max(ROOM.z1 - z, 0) + Math.min(x - WIN.x0, WIN.x1 - x, y - WIN.y0, WIN.y1 - y));
  for (const f of OCC) { const v = f(x, y, z); if (v < d) d = v; }
  return d;
}

// copie d'un maillage déjà placé : on le ramène dans le repère du salon, on le tourne autour du pot et on le déplace en (x, z)
const PLANTS2 = [[118, -268], [-200, -272]];
function moved(m, x, z, a) {
  const pos = new Float32Array(m.pos.length), nrm = new Float32Array(m.nrm.length), c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < m.pos.length; i += 3) {
    const p = toL(m.pos[i], m.pos[i + 1], m.pos[i + 2]), n = dirL(m.nrm[i], m.nrm[i + 1], m.nrm[i + 2]);
    const dx = p[0] - POT.x, dz = p[2] - POT.z;
    pos.set(toW(x + c * dx + s * dz, p[1], z - s * dx + c * dz), i);
    nrm.set(dirW(c * n[0] + s * n[2], n[1], -s * n[0] + c * n[2]), i);
  }
  return { ...m, name: m.name + '2', pos, nrm };
}
function buildCorner(report = () => {}) {
  const R = ROOM, W = WIN, out = [];
  const add = (name, m, color, extra = {}) => out.push({ name, color, ...placed(m), ...extra });
  const sdf = (f, lo, hi, h) => meshSDF(f, lo, hi, h, roomOcc);
  // sol et murs : grilles fines, puis l'épaisseur des murs (dessus et côtés extérieurs)
  add('floor', grid([R.x0, R.floor, R.z0], [R.x1 - R.x0, 0, 0], [0, 0, R.z1 - R.z0], 180, 165, [0, 1, 0], roomOcc), PAL.floor, { pattern: 1 });
  // mur du fond, découpé autour de la porte-fenêtre
  const wallG = (x0, x1, y0, y1, nu, nv) => grid([x0, y0, R.z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], nu, nv, [0, 0, -1], roomOcc);
  add('wallBack', wallG(R.x0, W.x0, 0, R.h, 132, 70), PAL.wall, { pattern: 2 });
  add('wallBack2', wallG(W.x1, R.x1, 0, R.h, 22, 70), PAL.wall, { pattern: 2 });
  add('wallBack3', wallG(W.x0, W.x1, W.y1, R.h, 25, 16), PAL.wall, { pattern: 2 });
  add('wallL', grid([R.x1, 0, R.z0], [0, 0, R.z1 - R.z0], [0, R.h, 0], 165, 70, [-1, 0, 0], roomOcc), PAL.wall, { pattern: 2 });
  add('wallR', grid([R.x0, 0, R.z0], [0, 0, R.z1 - R.z0], [0, R.h, 0], 165, 70, [1, 0, 0], roomOcc), PAL.wall, { pattern: 2 });
  add('ceiling', grid([R.x0, R.h, R.z0], [R.x1 - R.x0, 0, 0], [0, 0, R.z1 - R.z0], 90, 82, [0, -1, 0], roomOcc), PAL.trim, { pattern: 2, ceiling: true });
  // embrasure de la fenêtre (l'épaisseur du mur autour de l'ouverture)
  add('reveal', boxes([
    [W.x0 - 0.02, W.x0, 0, W.y1, R.z1, R.z1 + R.t], [W.x1, W.x1 + 0.02, 0, W.y1, R.z1, R.z1 + R.t],
    [W.x0, W.x1, W.y1, W.y1 + 0.02, R.z1, R.z1 + R.t],
  ]), PAL.wall, { pattern: 2 });
  add('wallShell', boxes([
    [R.x0 - R.t, W.x0, 0, R.h, R.z1 + 0.02, R.z1 + R.t], [W.x1, R.x1 + R.t, 0, R.h, R.z1 + 0.02, R.z1 + R.t],
    [W.x0, W.x1, W.y1, R.h, R.z1 + 0.02, R.z1 + R.t], [W.x0, W.x1, 0, W.y0, R.z1 + 0.02, R.z1 + R.t],
    [R.x1 + 0.02, R.x1 + R.t, 0, R.h, R.z0, R.z1 + R.t], [R.x0 - R.t, R.x0 - 0.02, 0, R.h, R.z0, R.z1 + R.t],
    [R.x0 - R.t, R.x1 + R.t, -1.5, -0.4, R.z0, R.z1 + R.t],                       // épaisseur du plancher (sous la pelouse)
  ]), PAL.wall, { outer: true });
  report(0.1);
  // boiseries : plinthes, corniche à deux ressauts, cimaise, prise murale
  const trim = [
    [R.x0, W.x0, 0, 5, R.z1 - 0.9, R.z1], [W.x1, R.x1, 0, 5, R.z1 - 0.9, R.z1],
    [R.x1 - 0.9, R.x1, 0, 5, R.z0, R.z1], [R.x0, R.x0 + 0.9, 0, 5, R.z0, R.z1],
    [R.x0, R.x1, R.h - 3.5, R.h, R.z1 - 1.6, R.z1], [R.x1 - 1.6, R.x1, R.h - 3.5, R.h, R.z0, R.z1], [R.x0, R.x0 + 1.6, R.h - 3.5, R.h, R.z0, R.z1],
    [R.x0, R.x1, R.h - 6.5, R.h - 3.5, R.z1 - 0.8, R.z1], [R.x1 - 0.8, R.x1, R.h - 6.5, R.h - 3.5, R.z0, R.z1], [R.x0, R.x0 + 0.8, R.h - 6.5, R.h - 3.5, R.z0, R.z1],
    [R.x0, W.x0, 35, 36.6, R.z1 - 0.7, R.z1], [W.x1, R.x1, 35, 36.6, R.z1 - 0.7, R.z1],
    [R.x1 - 0.7, R.x1, 35, 36.6, R.z0, R.z1], [R.x0, R.x0 + 0.7, 35, 36.6, R.z0, R.z1],
    [OUTLET.x - 3, OUTLET.x + 3, OUTLET.y - 3.5, OUTLET.y + 3.5, R.z1 - 0.6, R.z1 + 0.1],
  ];
  // (plus de cadres de moulure vides sur les murs : de vrais tableaux les remplacent, voir tableaux.js)
  add('trim', boxes(trim), PAL.trim);
  // porte-fenêtre : dormant, deux battants avec leur soubassement en bois et leurs petits bois, crémone en laiton
  const zf0 = R.z1 + 0.2, zf1 = R.z1 + 2.8, ft = 2.4, st = 1.8, yb = 24;
  const fr = [
    [W.x0, W.x0 + ft, W.y0, W.y1, zf0, zf1], [W.x1 - ft, W.x1, W.y0, W.y1, zf0, zf1],
    [W.x0, W.x1, W.y1 - ft, W.y1, zf0, zf1], [W.x0 - 1.5, W.x1 + 1.5, 0, W.y0 + 0.8, R.z1 - 1.2, R.z1 + R.t],   // seuil
  ];
  for (const [a, b] of [[W.x0 + ft, W.cx], [W.cx, W.x1 - ft]]) {
    const z0 = R.z1 + 0.6, z1 = R.z1 + 2.4;
    fr.push([a, a + st, W.y0, W.y1 - ft, z0, z1], [b - st, b, W.y0, W.y1 - ft, z0, z1], [a, b, W.y1 - ft - st, W.y1 - ft, z0, z1], [a, b, W.y0 + 0.8, yb, z0, z1]);
    fr.push([a + st + 1.6, b - st - 1.6, 8, 9, z0 - 0.4, z0], [a + st + 1.6, b - st - 1.6, yb - 4, yb - 3, z0 - 0.4, z0], [a + st + 1.6, a + st + 2.6, 8, yb - 3, z0 - 0.4, z0], [b - st - 2.6, b - st - 1.6, 8, yb - 3, z0 - 0.4, z0]);
    for (let k = 1; k < 4; k++) { const y = yb + k * (W.y1 - ft - st - yb) / 4; fr.push([a + st, b - st, y - 0.45, y + 0.45, z0 + 0.3, z1 - 0.3]); }
    fr.push([(a + b) / 2 - 0.45, (a + b) / 2 + 0.45, yb, W.y1 - ft - st, z0 + 0.3, z1 - 0.3]);
  }
  add('frame', boxes(fr), PAL.frame);
  add('espagnolette', sdf((x, y, z) => Math.min(cylY(x, y, z, W.cx + 1.2, R.z1 + 0.3, 0.32, 6, W.y1 - 3, 0.1), rbox(x, y, z, W.cx + 0.6, W.cx + 1.8, 48, 56, R.z1 - 0.3, R.z1 + 0.6, 0.4), capsule(x, y, z, [W.cx + 1.2, 52, R.z1 - 0.2], [W.cx - 3.5, 51, R.z1 - 0.6], 0.42)), [W.cx - 5, 4, R.z1 - 2], [W.cx + 3, W.y1, R.z1 + 1.5], 0.12), PAL.gold, { gloss: 0.6 });
  add('glass', boxes([[W.x0 + ft + st, W.cx - st, yb, W.y1 - ft - st, R.z1 + 1.45, R.z1 + 1.55], [W.cx + st, W.x1 - ft - st, yb, W.y1 - ft - st, R.z1 + 1.45, R.z1 + 1.55]]), PAL.glass, { glass: true });
  add('railing', meshSDF(furniture.railing, [W.x0 - 3, 3, R.z1 + R.t + 1], [W.x1 + 3, 38, R.z1 + R.t + 4.2], 0.19), PAL.iron, { gloss: 0.25, outdoor: true });
  add('ledge', meshSDF(furniture.ledge, [W.x0 - 4, 1, R.z1 + R.t - 1], [W.x1 + 4, 4.5, R.z1 + R.t + 5.5], 0.3), PAL.stone, { outdoor: true });
  // la vue : un grand rectangle derrière la fenêtre, peint par render/paris.js (tourné vers la pièce)
  const vz = R.z1 + R.t + 9;
  const view = { pos: new Float32Array([W.x0 - 30, -16, vz, W.x1 + 30, -16, vz, W.x1 + 30, W.y1 + 30, vz, W.x0 - 30, W.y1 + 30, vz]), nrm: new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]), ao: new Float32Array(4).fill(1), idx: new Uint32Array([0, 2, 1, 0, 3, 2]) };
  add('view', view, [1, 1, 1], { view: true });
  report(0.2);
  report(0.25);
  add('sofa', sdf(furniture.sofa, [SOFA.x0 - 1, 0, SOFA.z0 - 1], [SOFA.x1 + 0.5, 37, SOFA.z1 + 1], 0.45), PAL.sofa, { fabric: true });
  add('sofaLegs', sdf((x, y, z) => { let d = 1e9; for (const px of [SOFA.x0 + 5, SOFA.x1 - 3]) for (const pz of [SOFA.z0 + 4, SOFA.z1 - 4]) d = Math.min(d, cylY(x, y, z, px, pz, 1.1, 0, 3.5, 0.3)); return d; }, [SOFA.x0, -0.2, SOFA.z0], [SOFA.x1, 4, SOFA.z1], 0.25), PAL.oak);
  add('plaid', sdf(furniture.plaid, [SOFA.x0 - 3, 12, SOFA.z1 - 9], [SOFA.x1 - 4, 27, SOFA.z1 + 0.5], 0.3), PAL.plaid, { fabric: true, pattern: 3 });
  report(0.35);
  add('table', sdf(furniture.table, [TABLE.x - 10, -0.2, TABLE.z - 15], [TABLE.x + 10, 12.5, TABLE.z + 15], 0.25), PAL.oak, { pattern: 4 });
  add('tableBooks', sdf(furniture.books2, [TABLE.x - 5, 11, TABLE.z - 8], [TABLE.x + 5, 14, TABLE.z + 4], 0.15), PAL.books[1]);
  add('vase', sdf(furniture.vase, [TABLE.x - 3, 11, TABLE.z + 4], [TABLE.x + 5, 19, TABLE.z + 10], 0.15), PAL.vase, { gloss: 0.5 });
  add('euca', sdf(furniture.stems, [TABLE.x - 5, 14, TABLE.z + 2], [TABLE.x + 7, 31, TABLE.z + 12], 0.12), PAL.stem);
  add('eucaLeaves', sdf(furniture.leaves2, [TABLE.x - 6, 15, TABLE.z + 1], [TABLE.x + 8, 31, TABLE.z + 13], 0.12), PAL.euca);
  // le tapis persan (peint dans tableaux.js), et sa tranche rouge sombre
  add('rug', grid([RUG.x0, 0.45, RUG.z0], [RUG.x1 - RUG.x0, 0, 0], [0, 0, RUG.z1 - RUG.z0], 35, 45, [0, 1, 0], roomOcc), [1, 1, 1], { fabric: true, pattern: 12, art: rugArt() });
  add('rugEdge', boxes([[RUG.x0, RUG.x1, 0, 0.44, RUG.z0, RUG.z1]]), [0.33, 0.09, 0.11], { fabric: true, pattern: 3 });
  add('rug2', grid([RUG2.x0, 0.45, RUG2.z0], [RUG2.x1 - RUG2.x0, 0, 0], [0, 0, RUG2.z1 - RUG2.z0], 34, 44, [0, 1, 0], roomOcc), PAL.rug2, { fabric: true, pattern: 3 });
  add('rug2Edge', boxes([[RUG2.x0, RUG2.x1, 0, 0.44, RUG2.z0, RUG2.z1]]), PAL.rug2, { fabric: true, pattern: 3 });
  add('yarn', sdf(furniture.yarn, [YARN.x - 22, 0.2, YARN.z - 7], [YARN.x + 4, 7.2, YARN.z + 4], 0.14), PAL.yarn, { fabric: true, pattern: 6 });
  report(0.45);
  add('shelf', sdf(furniture.shelfFrame, [-78, -0.3, 28], [-50, 75, 40.5], 0.45), PAL.shelf);
  BOOKS.forEach((list, k) => add('books' + k, sdf(booksSdf(list), [-76, 1, 29], [-52, 72, 39], 0.25), PAL.books[k]));
  add('lamp', sdf(furniture.lampMetal, [LAMP.x - 6, -0.3, LAMP.z - 6], [LAMP.x + 6, LAMP.h, LAMP.z + 6], 0.3), PAL.metal);
  add('shade', meshSDF(furniture.lampShade, [LAMP.x - 11, LAMP.h - 7, LAMP.z - 11], [LAMP.x + 11, LAMP.h + 10, LAMP.z + 11], 0.3), PAL.shade, { emit: SHADE_EMIT, fabric: true, twoSided: true });
  add('curtains', sdf(furniture.curtains, [W.x0 - 17, 1, R.z1 - 6], [W.x1 + 17, W.y1 + 11, R.z1], 0.42), PAL.curtain, { fabric: true });
  add('rod', meshSDF(furniture.rod, [W.x0 - 22, 38, R.z1 - 5], [W.x1 + 22, W.y1 + 14, R.z1], 0.18), PAL.rod, { gloss: 0.3 });
  // les tableaux, chacun dans son cadre, et leurs toiles peintes (tableaux.js)
  buildPaintings(add, sdf, PAL);
  report(0.55);
  // cheminée, miroir, pendule et bougies
  const F = FIRE, fx = R.x0;
  add('fireplace', sdf(furniture.fireplace, [fx - 0.5, -0.3, F.z0 - 3], [fx + F.d + 2.5, F.h + 0.5, F.z1 + 3], 0.34), PAL.marble, { pattern: 7, gloss: 0.3 });
  add('hearth', sdf(furniture.hearth, [fx - 0.5, -0.3, F.z0 - 4], [fx + F.d + 10, 1.6, F.z1 + 4], 0.3), PAL.marble, { pattern: 7, gloss: 0.4 });
  add('fireback', sdf(furniture.fireback, [fx + 2, 1, F.z0 + 12], [fx + F.d, 34, F.z1 - 12], 0.38), PAL.soot);
  add('logs', sdf(furniture.logs, [fx + 3, 1, F.z0 + 14], [fx + 12, 8, F.z1 - 14], 0.2), PAL.logs, { pattern: 4 });
  add('mirrorFrame', sdf(furniture.mirrorFrame, [fx - 0.5, 53, F.z0 + 5], [fx + 2.5, 124, F.z1 - 5], 0.3), PAL.gold, { gloss: 0.7 });
  add('mirror', boxes([[fx, fx + 0.9, 56.5, 113.5, F.z0 + 8.5, F.z1 - 8.5]]), PAL.mirror, { gloss: 1.0, mirror: true });
  add('mantel', sdf(furniture.mantel, [fx + 2, F.h - 0.3, F.z0 + 3], [fx + 10, F.h + 14, F.z1 - 3], 0.15), PAL.gold, { gloss: 0.7 });
  add('clockFace', sdf(furniture.clockFace, [fx + 8, F.h + 3.5, (F.z0 + F.z1) / 2 - 3.6], [fx + 9.2, F.h + 11, (F.z0 + F.z1) / 2 + 3.6], 0.1), PAL.face);
  add('candles', sdf(furniture.candles, [fx + 4.5, F.h + 9, F.z0 + 5], [fx + 7.5, F.h + 17.5, F.z1 - 5], 0.12), PAL.candle, { emit: [0.05, 0.035, 0.015] });
  report(0.65);
  CHAIRS.forEach((C, i) => {
    const K = C.k;
    add('chair' + i, sdf((x, y, z) => furniture.chair(x, y, z, C), [C.x - 19 * K, 3 * K, C.z - 19 * K], [C.x + 19 * K, 32 * K, C.z + 19 * K], 0.42), PAL.velvet, { fabric: true, velvet: true });
    add('chairLegs' + i, sdf((x, y, z) => furniture.chairLegs(x, y, z, C), [C.x - 16 * K, -0.2, C.z - 16 * K], [C.x + 16 * K, 5 * K, C.z + 16 * K], 0.25), PAL.oak);
  });
  add('radiator', sdf(furniture.radiator, [RADIATOR.x0 - 1, -0.2, RADIATOR.z0 - 1], [RADIATOR.x1 + 3, RADIATOR.y1 + 1, RADIATOR.z1 + 0.5], 0.3), PAL.radiator, { gloss: 0.2 });
  add('bowlMat', sdf(furniture.bowlMat, [BOWLS.x - 12, -0.2, BOWLS.z - 7], [BOWLS.x + 12, 0.8, BOWLS.z + 7], 0.2), PAL.mat);
  add('bowls', sdf(furniture.bowls, [BOWLS.x - 10, 0, BOWLS.z - 5], [BOWLS.x + 10, 3.5, BOWLS.z + 5], 0.15), PAL.ceramic, { gloss: 0.6 });
  add('dogMat', sdf(furniture.dogMat, [DOG_BOWL.x - 18, -0.2, DOG_BOWL.z - 10], [DOG_BOWL.x + 18, 0.7, DOG_BOWL.z + 10], 0.18), PAL.dogMat, { fabric: true });
  add('dogBowlRing', sdf(furniture.dogBowlRing, [DOG_BOWL.x - 7, -0.1, DOG_BOWL.z - 7], [DOG_BOWL.x + 7, 0.7, DOG_BOWL.z + 7], 0.15), PAL.rubber);
  add('dogBowl', sdf(furniture.dogBowl, [DOG_BOWL.x - 8, 0, DOG_BOWL.z - 8], [DOG_BOWL.x + 8, 4.6, DOG_BOWL.z + 8], 0.14), PAL.steel, { gloss: 0.85 });
  // l'eau des deux gamelles est dessinée par main.js (elle baisse quand l'animal boit, des ronds s'y forment)
  add('dogWaterRing', sdf(furniture.dogWaterRing, [DOG_WATER.x - 6, -0.1, DOG_WATER.z - 6], [DOG_WATER.x + 6, 0.6, DOG_WATER.z + 6], 0.15), PAL.rubber);
  add('dogWater', sdf(furniture.dogWater, [DOG_WATER.x - 7, 0, DOG_WATER.z - 7], [DOG_WATER.x + 7, 4.0, DOG_WATER.z + 7], 0.13), PAL.enamel, { gloss: 0.7 });
  add('rose', sdf(furniture.rose, [ROSE.x - 16, R.h - 4, ROSE.z - 16], [ROSE.x + 16, R.h + 0.2, ROSE.z + 16], 0.25), PAL.trim, { ceiling: true });
  report(0.75);
  // la litière du chat et sa poubelle (litiere.js)
  for (const L of buildLitter(sdf)) add(L.name, L.mesh, L.color, L.extra);
  // l'arbre à chat
  for (const p of buildTree(roomOcc)) out.push(p);
  report(0.85);
  const occ = (x, y, z) => Math.min(roomOcc(x, y, z), plant.leafA(x, y, z), plant.leafB(x, y, z));
  const pb = [POT.x - 15, POT.h - 2, POT.z - 15], pt = [POT.x + 15, 60, R.z1];
  add('pot', meshSDF(plant.pot, [POT.x - 8, -0.3, POT.z - 8], [POT.x + 8, POT.h + 1, POT.z + 8], 0.3, occ), PAL.pot);
  add('soil', meshSDF(plant.soil, [POT.x - 7, POT.h - 4, POT.z - 7], [POT.x + 7, POT.h, POT.z + 7], 0.3, occ), PAL.soil);
  add('stem', meshSDF(plant.stems, pb, pt, 0.2, occ), PAL.stem);
  report(0.92);
  add('leafA', meshSDF(plant.leafA, pb, pt, 0.22, occ), PAL.leafA, { gloss: 0.35 });
  add('leafB', meshSDF(plant.leafB, pb, pt, 0.22, occ), PAL.leafB, { gloss: 0.35 });
  // deux autres ficus, aux coins de l'ouverture sur le jardin (copies du premier, tournées d'un demi-tour)
  const plantParts = out.filter(m => ['pot', 'soil', 'stem', 'leafA', 'leafB'].includes(m.name));
  for (const [x, z] of PLANTS2) for (const m of plantParts) out.push(moved(m, x, z, Math.PI));
  for (const m of buildMeubles(roomOcc)) out.push(m);                  // le griffoir palmier, le panier du berger et ses jouets
  for (const m of buildMilieu(roomOcc)) out.push(m);                  // le milieu du salon : tapis rond, table basse ronde, poufs, coussin, panier à jouets
  report(1);
  return out;
}
// flammes des bougies : une petite goutte lumineuse (repère propre, posée et animée à l'affichage)
function buildFlame() {
  const f = (x, y, z) => { const t = clamp(y / 2.6, 0, 1), r = 0.55 * Math.sin(Math.PI * Math.pow(t, 0.7)) + 0.03; return Math.max((Math.hypot(x, z) - r) * 0.8, Math.abs(y - 1.3) - 1.3); };
  return meshSDF(f, [-0.9, -0.2, -0.9], [0.9, 2.8, 0.9], 0.06);
}
// les deux tas de croquettes, à part du décor : main.js les fait descendre dans la gamelle à mesure que l'animal mange
function buildKibble() {
  const C = GAMELLES.cat, D = GAMELLES.dog;
  return {
    cat: { color: PAL.kibble, ...placed(meshSDF(furniture.kibble, [C.x - 3.3, 0.9, C.z - 3.3], [C.x + 3.3, C.top + 0.7, C.z + 3.3], 0.09, roomOcc)) },
    dog: { color: PAL.dogKibble, ...placed(meshSDF(furniture.dogKibble, [D.x - 6.2, 0.6, D.z - 6.2], [D.x + 6.2, D.top + 0.9, D.z + 6.2], 0.12, roomOcc)) },
  };
}
/* ---------- Tubes (l'élastique du pompon, la canne à pompon) ---------- */
function tube(pts, r, sides = 7, out) {
  const n = pts.length, nv = n * (sides + 1);
  const pos = out ? out.pos : new Float32Array(nv * 3), nrm = out ? out.nrm : new Float32Array(nv * 3);
  let ref = [0, 1, 0];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const tl = Math.hypot(...t) || 1; t = t.map(v => v / tl);
    let u = [ref[1] * t[2] - ref[2] * t[1], ref[2] * t[0] - ref[0] * t[2], ref[0] * t[1] - ref[1] * t[0]];
    let ul = Math.hypot(...u); if (ul < 1e-4) { u = [1, 0, 0]; ul = 1; } u = u.map(v => v / ul);
    const w = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]];
    ref = w;
    for (let k = 0; k <= sides; k++) {
      const an = k / sides * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an), o = (i * (sides + 1) + k) * 3;
      for (let q = 0; q < 3; q++) { const nn = u[q] * cs + w[q] * sn; nrm[o + q] = nn; pos[o + q] = pts[i][q] + nn * r; }
    }
  }
  if (out) return out;
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = i * (sides + 1) + k, b = a + sides + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { pos, nrm, ao: new Float32Array(nv).fill(1), idx: new Uint32Array(idx) };
}
const toWPts = pts => pts.map(p => toW(p[0], p[1], p[2]));

/* ---------- Collisions (boîtes alignées sur les axes du monde) ---------- */
const CORNER_SOLIDS = [
  solid(ROOM.x0 - ROOM.t, ROOM.x1 + ROOM.t, ROOM.z1 - 1, ROOM.z1 + ROOM.t, ROOM.h),         // mur du fond
  solid(ROOM.x1, ROOM.x1 + ROOM.t, ROOM.z0, ROOM.z1, ROOM.h),                               // murs de côté
  solid(ROOM.x0 - ROOM.t, ROOM.x0, ROOM.z0, ROOM.z1, ROOM.h),
  solid(POT.x - POT.r, POT.x + POT.r, POT.z - POT.r, POT.z + POT.r, POT.h),
  solid(SOFA.x0, SOFA.x1, SOFA.z0, SOFA.z1, SOFA.seat),
  solid(TABLE.x - 8, TABLE.x + 8, TABLE.z - 13, TABLE.z + 13, 11.5),
  solid(-77, -51, 29, 40, 74),
  solid(LAMP.x - 5, LAMP.x + 5, LAMP.z - 5, LAMP.z + 5, 1.4),
  solid(ROOM.x0, ROOM.x0 + FIRE.d, FIRE.z0, FIRE.z1, FIRE.h),                                // cheminée (on peut sauter sur la tablette)
  ...CHAIRS.map(C => ({ ...solid(C.x - 12 * C.k, C.x + 12 * C.k, C.z - 12 * C.k, C.z + 12 * C.k, SEAT_H), chair: true })),   // fauteuils : on peut sauter sur l'assise
  solid(RADIATOR.x0, RADIATOR.x1, RADIATOR.z0 - 1, ROOM.z1, RADIATOR.y1),
  ...TREE_SOLIDS,
  ...LITTER_SOLIDS,
  ...PLANTS2.map(([x, z]) => solid(x - POT.r, x + POT.r, z - POT.r, z + POT.r, POT.h)),      // les deux autres plantes en pot
  ...MEUBLES_SOLIDS,
  ...MILIEU_SOLIDS,
];

// part du salon où un point se trouve (repère monde) : 1 bien à l'intérieur, 0 dehors, en fondu à l'ouverture
function inRoom(wx, wz) {
  const p = toL(wx, 0, wz);
  const sx = Math.min(p[0] - ROOM.x0, ROOM.x1 - p[0]), sz = Math.min(p[2] - ROOM.z0, ROOM.z1 - p[2]);
  return clamp((sz + 6) / 30, 0, 1) * clamp((sx + 4) / 8, 0, 1);
}

export {
  CORNER, ROOM, toW, dirW, toL, dirL, yawOf, LOCAL_M, WALL, WIN, PAL, ROOM_LIGHTS, SUNSET, CANDLES, CHAIRS, SEAT_H,
  buildCorner, buildFlame, buildKibble, GAMELLES, EAUX, tube, toWPts, CORNER_SOLIDS, inRoom,
};
