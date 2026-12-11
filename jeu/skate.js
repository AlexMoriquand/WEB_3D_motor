// Le skate du chat : un petit coin « street » dans le jardin (une dalle de béton, un muret à coping, une barre de slide,
// un tremplin, une plateforme avec son plan incliné et ses trois marches) et une planche à la taille du chat.
// Tout est original (code, formes, noms). Les réglages s'inspirent de la vraie physique du skate et de ce que les créateurs
// de jeux de skate réputés ont raconté publiquement :
// - l'ollie en plusieurs temps (études filmées et simulées du geste) : on se ramasse, la queue frappe le sol et la planche
//   se cabre, le corps se détend, la planche monte plus vite que lui et vient retrouver les pattes en haut du saut,
//   à plat ; on se reçoit en pliant les pattes ;
// - la planche obéit à des forces et l'animation n'est qu'une cible : ici la planche a sa propre trajectoire, qui ne
//   s'écarte des pattes que d'exactement ce qu'il faut pour tourner sur elle-même sans les toucher ;
// - une gravité plus franche que dans le reste du jeu, pour des sauts vifs et lisibles (une demi-seconde en l'air),
//   un pop qu'on charge en restant appuyé, une aide au grind et un équilibre à tenir sur la barre ;
// - une petite aide aux figures (comme dans les jeux) : une rotation un peu tardive se presse pour finir avant le sol,
//   mais une figure trop tardive fait tomber.
// Rien ne traverse rien : les coins de la planche et des roues sont recalculés à chaque image dans la rotation en cours
// et la planche passe sous les pattes (repliées) avec une marge.
import { meshSDF } from '../moteur/sdf.js?v=3a843b11ee';
import { unsqM } from '../moteur/dessin-anime.js?v=3a843b11ee';
import { rbox, capsule, smin, hex } from '../moteur/formes.js?v=3a843b11ee';

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const bump = (u, a, b) => (u <= a || u >= b ? 0 : Math.sin(Math.PI * (u - a) / (b - a)));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const TAU = Math.PI * 2;

/* ---------- Le skatepark (repère monde ; u, v : décalages depuis le centre de la première dalle) ---------- */
// la première dalle (le coin street d'origine) et, au nord, le grand parc qui la prolonge (six fois plus de béton en tout)
const C = { x: 430, z: -250 };
const SLAB = { u0: -120, u1: 120, v0: -80, v1: 80, h: 0.5 };
const BIG = { u0: -230, u1: 300, v0: -470, v1: -80, h: 0.5 };
const NORTH = { u0: -330, u1: 420, v0: -1000, v1: -470, h: 0.5 };       // la grande esplanade du nord, avec la mégarampe au fond
const SLABS = [SLAB, BIG, NORTH];
const LEDGE = { u0: -70, u1: 30, v0: 52, v1: 60, h: 6 };                 // le muret : on glisse sur son arête côté dalle (v0)
const RAIL = { u0: -40, u1: 50, v: -45, h: 6.2, r: 0.45 };                // la barre de slide (dessus à h)
const KICK = { u0: -95, u1: -81, v0: -12, v1: 12, h: 5 };                 // le tremplin, qui monte vers +u
const PLAT = { u0: 70, u1: 110, v0: 40, v1: 76, h: 7.1 };                 // la plateforme
const BANK = { u0: 70, u1: 110, v0: 14, v1: 40 };                         // son plan incliné, qui monte vers +v
const STEPS = [{ u0: 66, u1: 70, h: 5.45 }, { u0: 62, u1: 66, h: 3.8 }, { u0: 58, u1: 62, h: 2.15 }];   // les marches (v 40..76)
// le grand parc : un long muret (deux arêtes), une longue barre, une funbox (deux plans inclinés et deux arêtes),
// une pyramide, un escalier de quatre marches avec sa rampe en pente au milieu (et un plan incliné pour remonter),
// deux tremplins face à face avec un vide entre eux (le gap)
const LEDGE2 = { u0: -110, u1: 90, v0: -150, v1: -140, h: 6 };
const RAIL2 = { u0: -110, u1: 90, v: -205, h: 6.2, r: 0.45 };
const FUN = { u0: -40, u1: 40, v0: -300, v1: -262, h: 7.1 };
const FUNW = { u0: -76, u1: -40, v0: FUN.v0, v1: FUN.v1 }, FUNE = { u0: 40, u1: 76, v0: FUN.v0, v1: FUN.v1 };
const PYR = { u: 190, v: -305, top: 14, base: 44, h: 8 };
const DECK = { u0: -225, u1: -150, v0: -465, v1: -380, h: 12 };          // le haut de l'escalier
const DRAMP = { u0: -225, u1: -150, v0: -380, v1: -334 };                // le plan incliné pour y remonter (monte vers -v)
const STAIRS = [0, 1, 2, 3].map(i => ({ u0: -150 + 6 * i, u1: -144 + 6 * i, v0: DECK.v0, v1: DECK.v1, h: DECK.h - 2.3 * (i + 1) }));
const NOSE = u => DECK.h - (u - DECK.u1) * (DECK.h - SLAB.h) / 30;       // la ligne des nez de marche (de u -150 à -120)
const HAND = { u0: -153, u1: -116, v: -422, r: 0.45, above: 6.2 };       // la rampe d'escalier, au milieu, en pente
const KA = { u0: 40, u1: 54, v0: -440, v1: -410, h: 5 };                  // le tremplin d'élan (monte vers +u)
const KB = { u0: 94, u1: 108, v0: -440, v1: -410, h: 5 };                 // celui d'en face (monte vers -u) : 40 de vide entre les deux
// l'esplanade : un manual pad (deux arêtes) et une longue barre en biais, beaucoup de place pour prendre de la vitesse
const MPAD = { u0: 140, u1: 230, v0: -600, v1: -582, h: 3.2 };
// la mégarampe (le long de u, de l'ouest vers l'est) : la tour de départ et son garde-corps, la grande descente,
// le gros tremplin, le vide, la bosse de réception et sa pente, une longue piste, puis un quarter pipe presque vertical
const MEGA = { v0: -930, v1: -870 };
const hermite = s => { s = clamp(s, 0, 1); return s * s * (3 - 2 * s); };
const TOWER = { u0: -325, u1: -300, v0: MEGA.v0, v1: MEGA.v1, h: 70 };
const TOWER_RIM = [{ u0: -325, u1: -322, v0: MEGA.v0, v1: MEGA.v1, h: 73.5 }, { u0: -325, u1: -300, v0: MEGA.v0, v1: MEGA.v0 + 3, h: 73.5 }, { u0: -325, u1: -300, v0: MEGA.v1 - 3, v1: MEGA.v1, h: 73.5 }];
const KNOLL = { u0: -30, u1: -26, v0: MEGA.v0, v1: MEGA.v1, h: 30 };
const QP = { u0: 262, R: 32, lip: 75 * Math.PI / 180 };
QP.u1 = QP.u0 + QP.R * Math.sin(QP.lip); QP.top = SLAB.h + QP.R * (1 - Math.cos(QP.lip));
const QPDECK = { u0: QP.u1, u1: 300, v0: MEGA.v0, v1: MEGA.v1, h: QP.top };
// les profils : la hauteur le long de u (et la pente, pour les normales et les cadrages)
const PROFILES = [
  { name: 'rollin', u0: -300, u1: -210, y: u => TOWER.h - (TOWER.h - SLAB.h) * hermite((u + 300) / 90) },
  { name: 'mkick', u0: -170, u1: -130, kick: true, y: u => { const s = clamp((u + 170) / 40, 0, 1); return SLAB.h + 21.5 * (1.7 * s * s - 0.7 * s * s * s); } },
  // derrière le tremplin et devant la butte, des pentes (pas des murs) : le gap devient un creux, on peut revenir dans l'autre sens
  { name: 'kback', u0: -130, u1: -95, kick: true, y: u => SLAB.h + 21.5 * (1 - hermite((u + 130) / 35)) },
  { name: 'knollback', u0: -65, u1: -30, y: u => SLAB.h + (KNOLL.h - SLAB.h) * hermite((u + 65) / 35) },
  { name: 'land', u0: KNOLL.u1, u1: 90, y: u => KNOLL.h - (KNOLL.h - SLAB.h) * hermite((u - KNOLL.u1) / (90 - KNOLL.u1)) },
  { name: 'qp', u0: QP.u0, u1: QP.u1, qp: true, y: u => { const d = clamp(u - QP.u0, 0, QP.u1 - QP.u0); return SLAB.h + QP.R - Math.sqrt(QP.R * QP.R - d * d); } },
].map(P => ({ ...P, v0: MEGA.v0, v1: MEGA.v1 }));
const MEGA_START = { u: -314, v: (MEGA.v0 + MEGA.v1) / 2, y: TOWER.h, yaw: 0 };
// la rampe en U (half-pipe, le long de u) : deux quarters presque verticaux face à face, un fond plat entre les deux,
// une plateforme en haut de chaque côté (on s'élance de celle de l'ouest) ; un tube d'acier sur chaque lèvre
const HP = { uc: 200, flat: 40, R: 28, lip: 84 * Math.PI / 180, deck: 18, v0: -845, v1: -775 };
HP.w = HP.R * Math.sin(HP.lip); HP.top = SLAB.h + HP.R * (1 - Math.cos(HP.lip));
HP.a = HP.uc - HP.flat / 2; HP.b = HP.uc + HP.flat / 2; HP.uL = HP.a - HP.w; HP.uR = HP.b + HP.w; HP.u0 = HP.uL - HP.deck; HP.u1 = HP.uR + HP.deck;
const hpQ = d => SLAB.h + HP.R - Math.sqrt(HP.R * HP.R - d * d);
const HP_DECKS = [{ u0: HP.u0, u1: HP.uL, v0: HP.v0, v1: HP.v1, h: HP.top }, { u0: HP.uR, u1: HP.u1, v0: HP.v0, v1: HP.v1, h: HP.top }];
const HP_PROFILES = [
  { name: 'hpW', u0: HP.uL, u1: HP.a, qp: true, y: u => hpQ(clamp(HP.a - u, 0, HP.w)) },
  { name: 'hpE', u0: HP.b, u1: HP.uR, qp: true, y: u => hpQ(clamp(u - HP.b, 0, HP.w)) },
].map(P => ({ ...P, v0: HP.v0, v1: HP.v1 }));
const HP_START = { u: HP.uL - 9.5, v: (HP.v0 + HP.v1) / 2, y: HP.top, yaw: 0 };
const inHP = (u, v, m = 0) => u > HP.u0 - m && u < HP.u1 + m && v > HP.v0 - m && v < HP.v1 + m;
const hpH = u => u <= HP.uL ? HP.top : u < HP.a ? HP_PROFILES[0].y(u) : u <= HP.b ? SLAB.h : u < HP.uR ? HP_PROFILES[1].y(u) : HP.top;
const START = { u: -104, v: -30, yaw: 0 };                                // la planche attend ici, tournée vers +u
const JOINTS = { u: Array.from({ length: 19 }, (_, i) => -320 + 40 * i), v: Array.from({ length: 26 }, (_, i) => -960 + 40 * i) };   // les joints de dilatation
const inR = (u, v, R, m = 0) => u > R.u0 - m && u < R.u1 + m && v > R.v0 - m && v < R.v1 + m;
// ce qui porte, à plat (dessus h) ou en pente (hauteur a au début, b à la fin, le long de u ou de v)
const FLATS = [LEDGE, PLAT, ...STEPS.map(S => ({ ...S, v0: PLAT.v0, v1: PLAT.v1 })), LEDGE2, FUN, DECK, ...STAIRS, MPAD, TOWER, ...TOWER_RIM, KNOLL, QPDECK, ...HP_DECKS];
const SLOPES = [
  { ...BANK, ax: 'v', a: SLAB.h, b: PLAT.h }, { ...KICK, ax: 'u', a: SLAB.h, b: KICK.h },
  { ...FUNW, ax: 'u', a: SLAB.h, b: FUN.h }, { ...FUNE, ax: 'u', a: FUN.h, b: SLAB.h },
  { ...DRAMP, ax: 'v', a: DECK.h, b: SLAB.h }, { ...KA, ax: 'u', a: SLAB.h, b: KA.h }, { ...KB, ax: 'u', a: KB.h, b: SLAB.h },
];
const slopeH = (S, u, v) => lerp(S.a, S.b, S.ax === 'u' ? (u - S.u0) / (S.u1 - S.u0) : (v - S.v0) / (S.v1 - S.v0));
const pyrH = (u, v) => { const c = Math.max(Math.abs(u - PYR.u), Math.abs(v - PYR.v)); return c >= PYR.base ? 0 : lerp(PYR.h, SLAB.h, clamp((c - PYR.top) / (PYR.base - PYR.top), 0, 1)); };
const onSlabUV = (u, v, m = 0) => inR(u, v, SLAB, m) || inR(u, v, BIG, m) || inR(u, v, NORTH, m);
const ALL_PROFILES = [...PROFILES, ...HP_PROFILES];
const profAt = (u, v) => { for (const P of ALL_PROFILES) if (v >= P.v0 && v <= P.v1 && u >= P.u0 && u <= P.u1) return P; return null; };
// la hauteur de ce qui porte (la planche, et les promeneurs dans le skatepark) en un point du monde
function ground(x, z) {
  const u = x - C.x, v = z - C.z;
  if (!onSlabUV(u, v)) return 0;
  let h = SLAB.h;
  for (const R of FLATS) if (R.h > h && inR(u, v, R)) h = R.h;
  for (const S of SLOPES) if (inR(u, v, S)) h = Math.max(h, slopeH(S, u, v));
  if (v < -200 && v > -400) h = Math.max(h, pyrH(u, v));
  const P = profAt(u, v); if (P) h = Math.max(h, P.y(u));
  return h;
}
const onSlab = (x, z) => onSlabUV(x - C.x, z - C.z);
const inPark = (x, z, m = 0) => onSlabUV(x - C.x, z - C.z, m);
// les barres (droites ou en pente, dans n'importe quelle direction) : leur ligne (u, v), la hauteur du dessus aux deux
// bouts, leurs poteaux (en fraction de la longueur)
const RDEF = [
  { a: [RAIL.u0, RAIL.v], b: [RAIL.u1, RAIL.v], y0: RAIL.h, y1: RAIL.h, posts: [4 / 90, 0.5, 86 / 90], name: 'la barre' },
  { a: [RAIL2.u0, RAIL2.v], b: [RAIL2.u1, RAIL2.v], y0: RAIL2.h, y1: RAIL2.h, posts: [0.02, 0.26, 0.5, 0.74, 0.98], name: 'la longue barre' },
  { a: [HAND.u0, HAND.v], b: [HAND.u1, HAND.v], y0: NOSE(HAND.u0) + HAND.above, y1: NOSE(HAND.u1) + HAND.above, posts: [7 / 37, 19 / 37, 31 / 37], name: 'la rampe d’escalier' },
  { a: [-10, -545], b: [130, -705], y0: 6.2, y1: 6.2, posts: [0.03, 0.36, 0.64, 0.97], name: 'la barre en biais' },
].map(R => ({ ...R, r: 0.45 }));
const RAILS = RDEF.map(R => ({ ...R, a: [C.x + R.a[0], C.z + R.a[1]], b: [C.x + R.b[0], C.z + R.b[1]] }));
// les lignes où l'on peut glisser en 50-50 : les arêtes des murets et de la funbox, les barres (y0, y1 : la hauteur aux deux bouts)
const GRINDS = [];
{
  const edge = (R, v, out, name, m = 1.5) => GRINDS.push({ a: [C.x + R.u0 + m, C.z + v], b: [C.x + R.u1 - m, C.z + v], y0: R.h, y1: R.h, kind: 'ledge', out, name });
  edge(LEDGE, LEDGE.v0, -1, 'le muret');
  edge(LEDGE2, LEDGE2.v0, -1, 'le long muret'); edge(LEDGE2, LEDGE2.v1, 1, 'le long muret');
  edge(FUN, FUN.v0, -1, 'la funbox'); edge(FUN, FUN.v1, 1, 'la funbox');
  edge(MPAD, MPAD.v0, -1, 'le manual pad'); edge(MPAD, MPAD.v1, 1, 'le manual pad');
  RAILS.forEach(R => {
    const L = Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1]), ux = (R.b[0] - R.a[0]) / L, uz = (R.b[1] - R.a[1]) / L, k = 1 / L;
    GRINDS.push({ a: [R.a[0] + ux, R.a[1] + uz], b: [R.b[0] - ux, R.b[1] - uz], y0: lerp(R.y0, R.y1, k), y1: lerp(R.y1, R.y0, k), kind: 'rail', out: 0, name: R.name });
  });
}
const grindY = (G, s, L) => lerp(G.y0, G.y1, clamp(s / L, 0, 1));

/* ---------- La planche (repère planche : x le long du plateau, y vers le haut depuis le bas des roues, z en travers) ---------- */
const BD = { L: 18, half: 9, Wd: 2.7, WB: 5.5, WR: 0.9, WW: 0.45, TRACK: 2.25, deck: 2.4, th: 0.16, kick: 0.7, kick0: 6.4, hang: 0.5 };
const GRIP = 0.07;                                                         // l'épaisseur du grip collé sur le plateau
const TOP = BD.deck + BD.th + GRIP;                                        // le dessus du grip, roues au sol
const CY = BD.deck;                                                        // l'axe des rotations (le milieu du plateau)
const deckY = (x, z) => BD.deck + (Math.abs(x) > BD.kick0 ? BD.kick * smooth((Math.abs(x) - BD.kick0) / (BD.half - BD.kick0)) : 0) + 0.12 * (z / BD.Wd) ** 2;
const outline = (x, z) => { const qx = Math.abs(x) - (BD.half - BD.Wd + 0.1), qz = Math.abs(z) - 0.1; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - (BD.Wd - 0.1); };
const truckSdf = (x, y, z) => {
  let d = 1e9;
  for (const tx of [-BD.WB, BD.WB]) {
    const yb = BD.deck - BD.th, sg = tx > 0 ? -1 : 1;
    d = Math.min(d, rbox(x, y, z, tx - 1.1, tx + 1.1, yb - 0.26, yb, -0.95, 0.95, 0.08));                    // la platine
    d = smin(d, capsule(x, y, z, [tx, yb - 0.2, 0], [tx + sg * 0.35, BD.WR + 0.1, 0], 0.42), 0.25);         // le pivot et le king pin
    d = Math.min(d, capsule(x, y, z, [tx, BD.WR, -1.75], [tx, BD.WR, 1.75], 0.38));                          // l'essieu en T (le hanger)
    d = Math.min(d, capsule(x, y, z, [tx, BD.WR, -2.85], [tx, BD.WR, 2.85], 0.11));                          // l'axe des roues
  }
  return d;
};
const bushSdf = (x, y, z) => {                                             // les gommes (bushings), rouges
  let d = 1e9;
  for (const tx of [-BD.WB, BD.WB]) d = Math.min(d, capsule(x, y, z, [tx + (tx > 0 ? -0.2 : 0.2), BD.deck - BD.th - 0.35, 0], [tx + (tx > 0 ? -0.3 : 0.3), BD.WR + 0.55, 0], 0.5));
  return d;
};
// les points extrêmes de la planche (repère planche, centrés sur l'axe des rotations)
const EXT = (() => {
  const P = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    P.push([sx * BD.half, BD.kick + BD.th + GRIP, sz * 1.4], [sx * (BD.half - 0.4), BD.kick - BD.th - 0.1, sz * 1.9], [sx * BD.kick0, BD.th + GRIP + 0.12, sz * BD.Wd], [sx * BD.kick0, -BD.th - 0.1, sz * BD.Wd], [0, BD.th + GRIP + 0.12, sz * BD.Wd], [0, -BD.th - 0.1, sz * BD.Wd]);
    for (const dx of [-BD.WR, 0, BD.WR]) for (const dy of [-BD.WR, BD.WR]) for (const dz of [-BD.WW, BD.WW]) P.push([sx * BD.WB + dx, BD.WR + dy - CY, sz * BD.TRACK + dz]);
    for (const dx of [-0.7, 0.7]) for (const dy of [-0.7, 0.7]) P.push([sx * BD.WB + dx, BD.WR + dy - CY, sz * (BD.TRACK - BD.WW)]);
  }
  return P;
})();
// où se posent les pattes sur le plateau (repère planche ; le chat regarde vers +x) : 0, 1 avant droite et gauche, 2, 3 arrière
const PAWS = [[4.7, 1.85], [3.8, -1.85], [-4.7, 1.95], [-3.9, -1.95]];
const PAWJ = 0.76;                    // hauteur de l'articulation de la patte au-dessus du coussinet (monde)

/* ---------- petites matrices 4×4 (colonnes) ---------- */
const mMul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const mT = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
const mRy = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
const mRz = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
const mRx = a => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
const mPt = (M, p) => [M[0] * p[0] + M[4] * p[1] + M[8] * p[2] + M[12], M[1] * p[0] + M[5] * p[1] + M[9] * p[2] + M[13], M[2] * p[0] + M[6] * p[1] + M[10] * p[2] + M[14]];
// jusqu'où la planche monte et descend autour de son axe, pour une rotation donnée (tour à plat, flip, cabré, roulis)
// l'impossible : la planche s'enroule autour de la patte arrière (rotation autour de l'axe en travers, pivot à la queue)
const WRAP_PX = -4.7;
const wrapPt = (p, w) => { if (!w) return p; const c = Math.cos(w), s = Math.sin(w), x = p[0] - WRAP_PX; return [WRAP_PX + x * c - p[1] * s, x * s + p[1] * c, p[2]]; };
function extent(spin, flip, pitch = 0, roll = 0, wrap = 0) {
  const R = mMul(mRz(pitch), mMul(mRx(roll), mMul(mRy(spin), mRx(flip))));
  let up = -1e9, down = 1e9;
  for (const q of EXT) { const p = wrapPt(q, wrap), y = R[1] * p[0] + R[5] * p[1] + R[9] * p[2]; if (y > up) up = y; if (y < down) down = y; }
  return [up, down];
}

// le point le plus haut de la planche qui passe sous les pattes (empreinte des quatre pattes, avec une marge)
function underPaws(spin, flip, wrap = 0, wofs = 0) {
  const R = mMul(mRy(spin), mRx(flip));
  let up = -1e9;
  for (const q of EXT) {
    const p = wrapPt(q, wrap); if (wofs) p[2] = p[2] + wofs;
    const x = R[0] * p[0] + R[4] * p[1] + R[8] * p[2], z = R[2] * p[0] + R[6] * p[1] + R[10] * p[2];
    if (x < -7.8 || x > 7 || Math.abs(z) > 2.9) continue;
    const y = R[1] * p[0] + R[5] * p[1] + R[9] * p[2]; if (y > up) up = y;
  }
  return up;
}

/* ---------- Les figures ---------- */
// D : durée de la rotation ; flip : tours autour de l'axe long ; spin : tours à plat ; pts : points
const TRICKS = {
  ollie: { id: 'ollie', name: 'Ollie', D: 0, flip: 0, spin: 0, pts: 100 },
  kickflip: { id: 'kickflip', name: 'Kickflip', D: 0.3, flip: 1, spin: 0, pts: 500 },
  shove: { id: 'shove', name: 'Pop shove-it', D: 0.27, flip: 0, spin: 0.5, pts: 300 },
  tre: { id: 'tre', name: 'Treflip', D: 0.36, flip: 1, spin: 1, pts: 1000 },
  heel: { id: 'heel', name: 'Heelflip', D: 0.3, flip: -1, spin: 0, pts: 500 },
  varial: { id: 'varial', name: 'Varial kickflip', D: 0.34, flip: 1, spin: 0.5, pts: 800 },
  shove360: { id: 'shove360', name: '360 shove-it', D: 0.36, flip: 0, spin: 1, pts: 700 },
  impossible: { id: 'impossible', name: 'Impossible', D: 0.36, flip: 0, spin: 0, wrap: 1, pts: 900 },
};
// le timing : la figure se lance après l'ollie, dans la fenêtre qui suit le pop (secondes) ; parfait au milieu
const WIN = { p0: 0.06, p1: 0.2, late: 0.32 };
// le déroulé d'une rotation (0 → 1) : d'abord la patte qui entraîne la planche (lent, la planche suit la patte), puis la
// planche lâchée qui tourne vite, puis le rattrapage, adouci
const UF = 0.3, EF = 0.14;
const trickE = u => u < UF ? EF * Math.pow(u / UF, 1.5) : (x => EF + (1 - EF) * (1 - Math.pow(1 - x, 2.2) * (1 - 0.35 * x)))((u - UF) / (1 - UF));
// les pattes qui lancent la figure : où elles accrochent la planche (repère planche ; du début à la fin de la poussée),
// et leur élan une fois la planche lâchée (repère planche à plat). Kickflip : la patte avant droite glisse vers le nez et
// chasse le bord de la planche vers le bas ; shove-it : la patte arrière droite ramasse la queue et la balaie de côté.
const FLICK = { c0: [4.7, 1.85], c1: [5.7, BD.Wd - 0.05], ft: [0.9, -0.7, 2.0] };
const SCOOP = { c0: [-6.7, 1.7], c1: [-7.3, 1.15], ft: [-0.7, -0.5, -2.4] };
const HEEL = { c0: [3.8, -1.85], c1: [5.0, -(BD.Wd - 0.05)], ft: [0.9, -0.7, -2.0] };
const DRIVE = { kickflip: { 0: FLICK }, shove: { 2: SCOOP }, tre: { 0: { ...FLICK, c1: [5.3, BD.Wd - 0.15], ft: [0.6, -0.5, 1.4] }, 2: SCOOP },
  heel: { 1: HEEL }, varial: { 0: { ...FLICK, c1: [5.4, BD.Wd - 0.1], ft: [0.7, -0.6, 1.6] }, 2: SCOOP }, shove360: { 2: { ...SCOOP, ft: [-0.9, -0.5, -3.0] } },
  impossible: { 2: { c0: [-6.7, 1.7], c1: [-6.2, 0.4], ft: [-0.4, -1.0, 0.3] } } };
const G_SK = 560;                    // la gravité du skate (celle du jeu est 250) : des sauts vifs, une demi-seconde en l'air
const HP_G = 0.42;                   // dans la rampe en U, les envols au-dessus des lèvres flottent (plus d'une seconde : de quoi enchaîner les figures)
const HP_OLLIE = { g: 0.55, perSpeed: 0.3, wallBonus: 15, wallCharge: 25, wallPerSpeed: 0.15 };   // l'ollie dans la rampe en U : haut, et plus haut avec la vitesse
const POP = [122, 152];              // vitesse du pop : sans élan → chargé à fond (Espace maintenu)
const POP_T = 0.06;                  // la frappe de la queue
const MAXV = { push: 185, run: 255 };      // la vitesse qu'on atteint en poussant (les pentes, elles, n'ont pas de limite)
const SLOPE_G = 0.8;                       // la part de la gravité qui tire la planche le long d'une pente
const STEP_UP = 1.3;                 // une marche plus haute arrête la planche
const SETUP = 0.09;                  // une figure lancée sans élan : le temps de reculer les pattes sur la queue

function createSkate({ solids = [], sfx = null, surface = null } = {}) {
  // le sol vu par la planche : le skatepark, et le dessus des meubles bas qu'elle peut atteindre depuis yRef (table basse,
  // poufs, socle de l'arbre à chat…) ; plus haut, c'est un obstacle (blocked). Pas les fauteuils, ni les agrès, ni les bibelots.
  const rideable = S => !(S.skate || S.board || S.terrain || S.bag || S.bibelot || S.basket || S.chair || S.palm || S.trunk || S.y0 > 0.5 || S.h > 30 || Math.min(S.w, S.d) < 4.5);
  function gb(x, z, yRef) {
    let h = ground(x, z);
    for (const S of solids) {
      if (S.h <= h || S.h > yRef + STEP_UP || Math.abs(x - S.x) >= S.w || Math.abs(z - S.z) >= S.d || !rideable(S)) continue;
      h = S.h;
    }
    return h;
  }
  // la rugosité du sol (0 : béton, parquet ; 1 : herbe), d'après le jeu : elle freine d'autant plus qu'on va vite
  const rough = (x, z, y) => onSlab(x, z) ? 0 : surface ? surface(x, z, y) : 1;
  // le sol est-il continu entre deux points (une pente, une courbe) ou y a-t-il une marche (un rebord, un mur) ?
  const cont = (ax, az, ay, bx, bz, by) => { const d = Math.abs(by - ay); if (d < 1.5) return true; const gm = gb((ax + bx) / 2, (az + bz) / 2, Math.max(ay, by)); return Math.abs(gm - (ay + by) / 2) < 0.3 * d + 0.3; };
  const S0 = () => ({ x: C.x + START.u, z: C.z + START.v, y: SLAB.h, yaw: START.yaw });
  const B = { ...S0(), pitch: 0, roll: 0, drag: 0, flip: 0, spin: 0, wrap: 0, wofs: 0, speed: 0, vx: 0, vz: 0, vy: 0, mode: 'ground', bc: SLAB.h + CY };
  const st = {
    on: false, phase: 'idle', t: 0, A: null, now: 0,
    cat: { y: 0, vy: 0, tuck: 0, crouch: 0, crouchV: 0, lean: 0, brake: 0, land: 0, set: 0, pushK: 0, push: { ph: 'idle', t: 0, from: null, g: null } },
    air: null, grind: null, charge: 0, chargeOn: false, trickReq: null, setup: null, grindReq: -9, grindHold: false, boardReq: -9, boardHold: false, timing: null,
    combo: [], comboPts: 0, score: 0, best: 0, events: [], vyGround: 0, loose: null, sparks: [], lastJ: null,
  };
  try { st.best = +localStorage.getItem('chatmalo-skate-record') || 0; } catch (e) { /* rien */ }
  const ev = (kind, data = {}) => st.events.push({ kind, ...data });
  const go = p => { st.phase = p; st.t = 0; };
  const hX = () => Math.cos(B.yaw), hZ = () => -Math.sin(B.yaw);
  const sx = (n, ...a) => { if (sfx && sfx[n]) sfx[n](...a); };

  /* ---- le cadre « à plat » de la planche (cap, pente, roulis) et son cadre réel (avec la figure) ---- */
  function frame(real = true) {
    const yf = st.air && st.air.yawFix, yawV = yf ? B.yaw + wrap(yf.from - B.yaw) * (1 - smooth(Math.min(1, yf.t / 0.18))) : B.yaw;
    let M = mMul(mT(B.x, B.y, B.z), mMul(mRy(yawV), mMul(mRz(B.pitch + B.drag), mRx(B.roll))));
    if (real && (B.spin || B.flip)) M = mMul(M, mMul(mT(0, CY, 0), mMul(mRy(B.spin), mMul(mRx(B.flip), mT(0, -CY, 0)))));
    if (real && (B.wrap || B.wofs)) M = mMul(M, mMul(mT(WRAP_PX, CY, B.wofs), mMul(mRz(B.wrap), mT(-WRAP_PX, -CY, 0))));
    return M;
  }
  const deckTopAt = (M, x, z) => mPt(M, [x, deckY(x, z) + BD.th + GRIP, z]);
  // le cadre de la planche avec une rotation donnée (là où elle était quand la patte l'a lâchée)
  const frameWith = (spin, flip) => mMul(frame(false), mMul(mT(0, CY, 0), mMul(mRy(spin), mMul(mRx(flip), mT(0, -CY, 0)))));

  /* ---- monter, descendre ---- */
  function near(A) {
    if (st.on || A.kind !== 'cat' || B.mode !== 'ground' || Math.abs(B.speed) > 5) return null;
    const d = Math.hypot(A.kit.x - B.x, A.kit.z - B.z);
    return d < 34 && Math.abs(A.kit.y - B.y) < 9 ? d : null;
  }
  function reset(where) { if (st.on) return; const SP = where === 'mega' ? MEGA_START : where === 'hp' ? HP_START : null;
    Object.assign(B, SP ? { x: C.x + SP.u, z: C.z + SP.v, y: SP.y, yaw: SP.yaw } : S0(), { pitch: 0, roll: 0, drag: 0, flip: 0, spin: 0, speed: 0, vx: 0, vz: 0, vy: 0, mode: 'ground', bc: B.y + CY, hF: null, hB: null }); B.bc = B.y + CY; st.loose = null; }
  // sortir la planche n'importe où : posée à plat devant le chat (ou à côté, ou sous lui), là où elle a toute sa place
  function summon(A) {
    if (st.on) return false;
    const k = A.kit, fx = Math.cos(k.yaw), fz = -Math.sin(k.yaw), rx = Math.sin(k.yaw), rz = Math.cos(k.yaw);
    for (const [f, r] of [[9, 0], [4, 0], [14, 0], [0, 10], [0, -10], [-9, 0], [0, 0], [20, 8], [20, -8], [-14, 10], [-14, -10]]) {
      const x = k.x + fx * f + rx * r, z = k.z + fz * f + rz * r, y = gb(x, z, k.y + 0.5);
      if (Math.abs(y - k.y) > 2.5) continue;
      let ok = true;
      for (const [a, b] of [[BD.half, 0], [-BD.half, 0], [BD.WB, BD.Wd], [BD.WB, -BD.Wd], [-BD.WB, BD.Wd], [-BD.WB, -BD.Wd], [0, 0]]) {
        const px = x + fx * a + rx * b, pz = z + fz * a + rz * b;
        if (Math.abs(gb(px, pz, y) - y) > 0.3 || blocked(px, pz, y, 0.5) || railHit(px, pz, y)) { ok = false; break; }
      }
      if (!ok) continue;
      Object.assign(B, { x, z, y, yaw: k.yaw, pitch: 0, roll: 0, drag: 0, flip: 0, spin: 0, speed: 0, vx: 0, vz: 0, vy: 0, mode: 'ground', bc: y + CY, hF: null, hB: null });
      st.loose = null; st.sparks = [];
      sx('land', 0.25);
      return true;
    }
    return false;
  }
  function start(A, hopTo, G) {
    st.A = A; st.on = true; go('mount');
    B.speed = 0; B.flip = 0; B.spin = 0; B.wrap = 0; B.wofs = 0; B.roll = 0; B.drag = 0;
    A.pin = null; A.sitTarget = 0;
    hopTo(A, [B.x, B.y + TOP, B.z], G, 3.5);
    if (A.hop) A.hop.yaw1 = B.yaw;
    const c = st.cat; c.tuck = 0; c.lean = 0; c.set = 0; c.push = { ph: 'idle', t: 0, from: null, g: null };
    st.combo = []; st.comboPts = 0; st.score = 0; st.air = null; st.grind = null; st.setup = null; st.trickReq = null; st.chargeOn = false; st.charge = 0;
    ev('start');
  }
  // descendre : un petit bond de côté (la planche, elle, finit de rouler toute seule)
  function leave(hopTo, G) {
    const A = st.A; if (!A) return;
    A.pin = null;
    if (hopTo && st.phase !== 'bail' && !A.hop) {
      const side = [Math.sin(B.yaw), Math.cos(B.yaw)];
      let p = null;
      for (const sd of [-12, 12, -7, 7]) { const q = [A.kit.x + side[0] * sd, 0, A.kit.z + side[1] * sd]; q[1] = gb(q[0], q[2], B.y + 2); if (!blocked(q[0], q[2], q[1] + 0.5, 0)) { p = q; break; } }
      if (!p) p = [A.kit.x, B.y, A.kit.z];
      hopTo(A, p, G, 3);
    }
    if (B.mode === 'grind') { B.mode = 'air'; B.vx = Math.cos(B.yaw) * (st.grind ? st.grind.speed : 0); B.vz = -Math.sin(B.yaw) * (st.grind ? st.grind.speed : 0); }
    if (B.mode === 'air') { B.vy = 0; B.flip = 0; B.spin = 0; B.wrap = 0; B.wofs = 0; }
    st.on = false; go('idle'); st.air = null; st.grind = null; st.chargeOn = false; st.charge = 0; st.setup = null; st.A = null;
    sx('grind', false); sx('roll', 0);
    ev('end');
  }

  // le haut d'un quarter pipe (ou d'un mur de la rampe en U) : on monte tout droit (la vitesse vers le mur devient de la
  // hauteur), demi-tour en l'air, retour dans la courbe, un peu vers l'intérieur (pas sur la margelle) ; monté en marche
  // arrière, il redescend en avant (pas de demi-tour). Dans la rampe en U, l'envol flotte (gravité réduite).
  function vertLaunch(vy) {
    const c = st.cat, g = inHP(B.x - C.x, B.z - C.z) ? G_SK * HP_G : G_SK;
    B.mode = 'air'; B.vx = -Math.sign(hX() * B.speed || 1) * 7 * g / (2 * vy); B.vz = 0;
    c.vy = vy; c.y = B.y + TOP; B.bc = B.y + CY; B.hF = B.hB = null;
    st.air = { t: 0, trick: null, T: TRICKS.ollie, t0: 0, u: 1, boost: 1, popped: false, done: true, sketchy: false, pitch0: B.pitch, from: [B.x - C.x, B.z - C.z], g,
      vert: { yaw0: B.yaw, pitch0: B.pitch, T: Math.max(0.2, 2 * vy / g), turn: B.speed >= 0 } };
    return st.air;
  }

  /* ---- le pop : ollie seul ou avec une figure ---- */
  function pop(trick, extra = 0) {
    const T = TRICKS[trick] || TRICKS.ollie, c = st.cat;
    const charge = Math.max(st.charge, extra);
    // un ollie en montant le mur d'un quarter (ou de la rampe en U) : il part tout droit, plus haut qu'en se laissant porter
    const P = B.mode === 'ground' ? profAt(B.x - C.x, B.z - C.z) : null;
    const hp = inHP(B.x - C.x, B.z - C.z), sp = Math.abs(B.speed);
    if (P && P.qp && Math.abs(B.pitch) > 0.35 && st.vyGround > 20) {
      const a = vertLaunch(hp ? st.vyGround * 1.1 + HP_OLLIE.wallBonus + HP_OLLIE.wallCharge * charge + HP_OLLIE.wallPerSpeed * sp : st.vyGround * 1.25 + 20 + 30 * charge);
      Object.assign(a, { t: POP_T, popped: true, launch: true, trick: T.id, T, t0: T.D ? POP_T + 0.09 : 0, u: T.D ? 0 : 1, done: !T.D });
      c.crouchV -= 7 + 5 * charge;
      st.grind = null; st.charge = 0; st.chargeOn = false; st.setup = null;
      sx('pop', 0.6 + 0.4 * charge); if (T.D) sx('flick');
      ev('pop', { trick: T.id });
      return;
    }
    const v = lerp(POP[0], POP[1], charge) + Math.max(0, st.vyGround) * 0.85;
    st.air = { t: 0, trick: T.id, T, t0: T.D ? POP_T + 0.09 : 0, u: T.D ? 0 : 1, boost: 1, popped: true, done: !T.D, sketchy: false, pitch0: B.pitch, v, from: [B.x - C.x, B.z - C.z] };
    B.bc = B.y + CY;
    c.vy = 0; c.y = B.y + TOP; c.crouchV -= 7 + 5 * charge;              // les pattes se détendent d'un coup (le corps part à la fin de la frappe)
    B.mode = 'air'; B.vx = hX() * B.speed; B.vz = hZ() * B.speed;
    // dans le fond de la rampe en U (entre les deux lèvres) : un saut haut, d'autant plus haut qu'il va vite, qui flotte ;
    // il file moins vite en l'air pour retomber dans la courbe d'en face (pas par-dessus la lèvre), et retrouve son élan
    // en se posant
    const u = B.x - C.x;
    if (hp && B.mode === 'air' && u > HP.uL + 2 && u < HP.uR - 2) {
      const a = st.air, g = G_SK * HP_OLLIE.g;
      a.g = g; a.v = v + HP_OLLIE.perSpeed * sp;
      const T = 2 * a.v / g, dir = Math.sign(hX() * B.speed), uLand = dir > 0 ? HP.b + 19 : HP.a - 19;
      const need = dir ? Math.max(0, (uLand - u) * dir) : 0, k = sp * T > need && sp > 1 ? need / (sp * T) : 1;
      B.vx *= k; B.vz *= k; if (k < 1) a.keep = B.speed;
    }
    st.grind = null; st.charge = 0; st.chargeOn = false; st.setup = null;
    sx('pop', 0.6 + 0.4 * charge);
    if (T.D) sx('flick');
    ev('pop', { trick: T.id });
  }
  // une figure demandée en l'air : juste après un ollie, ou en s'envolant d'un rebord ou du tremplin s'il reste le temps
  function airTrick(trick) {
    // une figure finie, s'il reste assez de temps avant le sol, on en enchaîne une autre (mégarampe, quarter pipe, grand gap)
    const a = st.air, c = st.cat; if (!a || (a.T.D && !a.done) || st.grind || !TRICKS[trick]) return false;
    const ga = a.g || G_SK, T = TRICKS[trick], h = c.y - TOP - gb(B.x, B.z, B.y), vy = c.vy + (a.v || 0), tg = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * ga * Math.max(0, h)))) / ga;
    const early = a.popped && !a.T.D && !a.counted && a.t <= WIN.late;   // dans la fenêtre qui suit l'ollie : la figure le remplace
    if (!early && tg < T.D * 0.75 + 0.06) return false;
    const q = early ? (a.t >= WIN.p0 && a.t <= WIN.p1 ? 'parfait' : 'bien') : null;
    a.bonus = q === 'parfait' ? 1.5 : 1; a.late = false;
    if (q) { st.timing = { q, t: 0 }; ev('timing', { q }); }
    if (!early && a.popped && !a.T.D && !a.counted) { addTrick(TRICKS.ollie); a.counted = true; }
    a.T = T; a.trick = trick; a.t0 = a.popped && a.t < POP_T + 0.09 ? POP_T + 0.09 : a.t + 0.02; a.u = 0; a.done = false; a.counted = false; a.flick = 0;
    if (!a.popped) { a.popped = true; a.launch = true; a.t = Math.max(a.t, 0.3); }
    sx('flick');
    return true;
  }

  // trop tard (plus le temps de la finir) : il la tente quand même... et la planche n'est pas rattrapée
  function lateTrick(trick) {
    const a = st.air; if (!a || (a.T.D && !a.done) || st.grind || !TRICKS[trick] || !a.popped) return false;
    if (!a.counted) { addTrick(TRICKS.ollie); a.counted = true; }
    const T = TRICKS[trick];
    a.T = T; a.trick = trick; a.t0 = a.t + 0.02; a.u = 0; a.done = false; a.counted = false; a.flick = 0; a.late = true; a.bonus = 1;
    st.timing = { q: 'tard', t: 0 }; ev('timing', { q: 'tard' });
    sx('flick');
    return true;
  }

  /* ---- les entrées (clavier, boutons) ---- */
  function input(what, down = true) {
    if (!st.on || st.phase !== 'ride') return false;
    if (what === 'ollie') {
      if (down) { if ((B.mode === 'ground' || B.mode === 'grind') && !st.setup) { st.chargeOn = true; st.charge = 0; } }
      else if (st.chargeOn) { st.trickReq = { trick: 'ollie', at: st.now }; st.chargeOn = false; }
      return true;
    }
    if (what === 'grind') { st.grindHold = down; if (down) st.grindReq = st.now; return true; }
    if (what === 'board') { st.boardHold = down; if (down) st.boardReq = st.now; return true; }
    if (!down) return true;
    if (TRICKS[what]) {
      // d'abord l'ollie (Espace), puis la figure, en l'air, au bon moment
      if (B.mode === 'air' && airTrick(what)) return true;
      if (B.mode === 'air' && st.air && st.air.T.D && !st.air.done) { st.air.queue = what; return true; }   // la suivante, dès que celle-ci est rattrapée
      if (B.mode === 'air' && lateTrick(what)) return true;
      if (B.mode !== 'air') { st.timing = { q: 'ollie', t: 0 }; ev('timing', { q: 'ollie' }); }
      return true;
    }
    return false;
  }

  /* ---- les obstacles hors du skatepark (troncs, potence, salon) et la barre ---- */
  function blocked(x, z, yb, m = 3) {
    for (const S of solids) {
      if (S.skate || S.board || S.bibelot || S.h < yb + STEP_UP || (S.y0 && S.y0 > yb + 8)) continue;
      if (Math.abs(x - S.x) < S.w + m && Math.abs(z - S.z) < S.d + m) return true;
    }
    return false;
  }
  // les barres (et leurs poteaux) : un obstacle pour la planche qui passe dessous ou à côté
  function railHit(x, z, yb) {
    for (const R of RAILS) {
      const lx = R.b[0] - R.a[0], lz = R.b[1] - R.a[1], L = Math.hypot(lx, lz), s = ((x - R.a[0]) * lx + (z - R.a[1]) * lz) / L;
      if (s < -3.5 || s > L + 3.5 || Math.abs((-(x - R.a[0]) * lz + (z - R.a[1]) * lx) / L) > BD.Wd + 0.6) continue;
      if (yb < lerp(R.y0, R.y1, clamp(s / L, 0, 1)) - 0.25) return true;
    }
    return false;
  }

  /* ---- au sol ---- */
  function pushStep(dt, I) {
    const c = st.cat, P = c.push, max = I.run ? MAXV.run : MAXV.push;
    const want = I.mz > 0.3 && B.speed < max - 3 && !st.chargeOn && !st.setup;
    P.t += dt;
    const relX = () => (P.g[0] - B.x) * hX() + (P.g[2] - B.z) * hZ();
    switch (P.ph) {
      case 'idle': if (want) { P.ph = 'reach'; P.t = 0; } break;
      case 'reach':                                                  // la patte arrière droite passe à côté de la planche et vise le sol devant
        if (P.t >= 0.09) {
          const ax = -2.2, sd = 3.5, x = B.x + hX() * ax + Math.sin(B.yaw) * sd, z = B.z + hZ() * ax + Math.cos(B.yaw) * sd;
          P.g = [x, gb(x, z, B.y), z]; P.ph = 'plant'; P.t = 0;
        }
        break;
      case 'plant': {                                                // posée : elle reste au sol, la planche avance, le chat pousse
        const acc = (I.run ? 330 : 260) * clamp((max - B.speed) / 45, 0.25, 1) * (B.speed < 40 ? 1.35 : 1);   // (le premier coup de pied, à l'arrêt, est le plus fort)
        B.speed += acc * dt;
        if (relX() < -11 || P.t > 0.3) { P.from = [relX(), P.g[1] - B.y, 3.5]; P.ph = 'recover'; P.t = 0; }
        break;
      }
      case 'recover': if (P.t >= 0.1) { P.ph = want ? 'reach' : 'idle'; P.t = 0; } break;
    }
  }
  function groundStep(dt, I) {
    const c = st.cat;
    // le chat finit de se recevoir sur la planche (s'il était encore un peu au-dessus)
    const deck = B.y + TOP;
    if (c.y > deck + 0.01) { c.vy -= G_SK * dt; c.y += c.vy * dt; if (c.y <= deck) { landCat(); c.y = deck; } }
    else { c.y = deck; c.vy = 0; }
    pushStep(dt, I);
    // freiner : la queue frotte le sol (le nez se lève un peu)
    const braking = I.mz < -0.3 && B.speed > 0.5 && !st.chargeOn;
    c.brake = ease(c.brake, braking ? 1 : 0, 10, dt);
    if (braking) B.speed = Math.max(0, B.speed - 90 * dt);
    const slab = onSlab(B.x, B.z) && !inHP(B.x - C.x, B.z - C.z), rk = st.rough = rough(B.x, B.z, B.y);
    const fr = (2.5 + 0.00035 * B.speed * B.speed + rk * (6 + 0.25 * Math.abs(B.speed))) * dt;
    B.speed = Math.abs(B.speed) <= fr ? 0 : B.speed - fr * Math.sign(B.speed);
    B.speed -= G_SK * SLOPE_G * Math.sin(B.pitch) * dt;             // la pente : on ralentit en montant, on file en descendant
    B.speed = clamp(B.speed, -300, 420);
    // tourner : on se penche dans le virage, plus vif à basse vitesse
    const sp = Math.abs(B.speed), turnK = sp > 4 ? lerp(2.6, 1.3, clamp(sp / 200, 0, 1)) : 1.2;
    B.yaw += -I.mx * turnK * dt;
    c.lean = ease(c.lean, I.mx * clamp(sp / 70, 0.15, 1), 6, dt);
    // avancer (le long de la pente : sur un quarter pipe, on monte plus qu'on n'avance), poser chaque essieu sur le sol,
    // buter contre une marche, ou partir en l'air (bord d'une marche, lèvre d'un tremplin, haut d'un quarter pipe)
    const cp = Math.cos(B.pitch), ax = hX() * BD.WB * cp, az = hZ() * BD.WB * cp;
    const nx = B.x + hX() * B.speed * cp * dt, nz = B.z + hZ() * B.speed * cp * dt;
    const f = [nx + ax, nz + az], b = [nx - ax, nz - az], f0 = [B.x + ax, B.z + az], b0 = [B.x - ax, B.z - az];
    const hF = gb(f[0], f[1], B.y), hB = gb(b[0], b[1], B.y), hC = gb(nx, nz, B.y);
    const fwd = B.speed >= 0, curF = B.hF ?? B.y, curB = B.hB ?? B.y;
    const lead = fwd ? hF : hB, curLead = fwd ? curF : curB, lp = fwd ? f : b, lp0 = fwd ? f0 : b0;
    const wall = lead > curLead + STEP_UP && !cont(lp0[0], lp0[1], curLead, lp[0], lp[1], lead);
    if (wall || blocked(lp[0], lp[1], B.y) || railHit(lp[0], lp[1], B.y) || railHit(nx, nz, B.y)) {
      if (sp > 62) { bail('mur'); return; }
      if (sp > 8) { sx('bonk', sp / 60); ev('bonk'); }
      B.speed = -B.speed * 0.15; return;
    }
    B.x = nx; B.z = nz;
    // un essieu au-dessus du vide : la planche reste rigide, portée par l'autre, tant que son milieu est encore sur le rebord
    const okF = hF > curF - 0.6 || cont(f0[0], f0[1], curF, f[0], f[1], hF), okB = hB > curB - 0.6 || cont(b0[0], b0[1], curB, b[0], b[1], hB);
    let yF = hF, yB = hB;
    if (okF && !okB) yB = curB + (hF - curF);
    else if (okB && !okF) yF = curF + (hB - curB);
    else if (!okF && !okB) { yF = curF; yB = curB; }
    const yNew = (yF + yB) / 2;
    // le sol se dérobe plus vite qu'une chute libre (le haut d'un quarter pipe, une bosse prise vite) : elle décolle
    const yBall = B.y + st.vyGround * dt - 0.5 * G_SK * dt * dt;
    const edge = (!okF || !okB) && hC < yNew - 0.6;
    const crest = !edge && sp > 15 && yNew < yBall - 0.04 && (st.vyGround > 40 || yBall - yNew > 0.25);
    if (edge || crest) {
      const P = profAt(B.x - C.x, B.z - C.z), vert = crest && P && P.qp && st.vyGround > 20 && Math.abs(B.pitch) > 0.35;
      const lip = crest && P && P.kick && st.vyGround > 12 && (P.name === 'mkick' || B.x - C.x < P.u0 + 8);   // la lèvre du grand tremplin
      B.mode = 'air'; B.vx = hX() * B.speed * cp; B.vz = hZ() * B.speed * cp;
      if (vert) { vertLaunch(st.vyGround * (inHP(B.x - C.x, B.z - C.z) ? 1.1 : 1.25)); ev('vert'); return; }
      else {
        // en haut d'une pente qui monte (un tremplin) : la lèvre renvoie la planche vers le haut, comme une rampe de jeu
        c.vy = (edge || lip) && st.vyGround > 12 ? st.vyGround * 1.6 + 30 : st.vyGround;
      }
      c.y = B.y + TOP; B.bc = B.y + CY; B.hF = B.hB = null;
      st.air = { t: 0, trick: null, T: TRICKS.ollie, t0: 0, u: 1, boost: 1, popped: false, done: true, sketchy: false, pitch0: B.pitch, from: [B.x - C.x, B.z - C.z] };
      ev('drop');
      return;
    }
    st.vyGround = dt > 0 ? clamp((yNew - B.y) / dt, -sp - 5, sp + 5) : 0;   // la vitesse verticale sur la pente
    B.y = yNew; B.bc = B.y + CY; B.hF = yF; B.hB = yB;
    B.pitch = ease(B.pitch, Math.atan2(yF - yB, 2 * BD.WB * Math.max(0.2, cp)), 60, dt);
    B.roll = ease(B.roll, 0.09 * c.lean, 8, dt);
    B.drag = ease(B.drag, 0.1 * c.brake + 0.05 * c.set, 12, dt);
    c.y = Math.max(c.y, B.y + TOP);
    // les joints de la dalle : « tac-tac » sous les roues
    if (slab) {
      const u = B.x - C.x, v = B.z - C.z, J = [JOINTS.u.findIndex(j => u < j), JOINTS.v.findIndex(j => v < j)];
      if (st.lastJ && (J[0] !== st.lastJ[0] || J[1] !== st.lastJ[1]) && sp > 6) { sx('joint'); setTimeout(() => sx('joint'), clamp(2 * BD.WB / sp * 1000, 40, 220)); }
      st.lastJ = J;
    }
    // le pop demandé : l'ollie (Espace lâché) ou une figure (lancée du sol : les pattes reculent d'abord sur la queue)
    if (st.setup) {
      st.setup.t += dt; c.set = Math.min(1, c.set + dt / SETUP);
      if (st.setup.t >= SETUP) pop(st.setup.trick, 0.3);
    } else if (st.trickReq && st.now - st.trickReq.at < 0.2) {
      const r = st.trickReq; st.trickReq = null;
      if (r.quick && r.trick !== 'ollie' && c.set < 0.8) { st.setup = { trick: r.trick, t: 0 }; c.push.ph = 'idle'; }
      else pop(r.trick);
    }
    if (st.chargeOn) { st.charge = Math.min(1, st.charge + dt / 0.5); c.set = Math.min(1, c.set + dt / 0.15); c.push.ph = c.push.ph === 'plant' ? 'recover' : c.push.ph === 'reach' ? 'idle' : c.push.ph; }
    else if (!st.setup) c.set = Math.max(0, c.set - dt / 0.2);
  }
  function landCat() {
    const c = st.cat, impact = Math.min(Math.max(0, -c.vy), st.lastImpact != null ? st.lastImpact + 15 : 1e9);
    st.lastImpact = null;
    c.crouchV += 0.022 * Math.min(impact, 260); c.land = 1; c.vy = 0;
  }

  /* ---- en l'air ---- */
  function airStep(dt, I) {
    const a = st.air, c = st.cat;
    a.t += dt;
    // un léger contrôle en l'air : la trajectoire tourne un peu, le chat et la planche avec
    const turn = -I.mx * 1.2 * dt, cs = Math.cos(turn), sn = Math.sin(turn);
    const vx = B.vx * cs + B.vz * sn, vz = -B.vx * sn + B.vz * cs; B.vx = vx; B.vz = vz; B.yaw += turn;
    if (a.vert) { const V = a.vert, r = t => Math.PI * smooth(t / (V.T * 0.85)); V.t = (V.t || 0) + dt; if (V.turn) B.yaw += r(V.t) - r(V.t - dt); }   // le demi-tour du quarter pipe
    if (a.yawFix) { const F = a.yawFix; F.t += dt; if (F.t >= 0.18) a.yawFix = null; }   // sortie du boardslide : la planche se remet dans l'axe
    c.lean = ease(c.lean, 0, 4, dt);
    // le corps du chat : il attend la fin de la frappe de la queue, puis décrit une parabole
    if (a.popped && a.t < POP_T) c.vy = 0;
    else { if (a.popped && a.v) { c.vy = a.v; a.v = 0; } c.vy -= (a.g || G_SK) * dt; c.y += c.vy * dt; }
    const yb = B.bc - CY, low = B.bc + extent(B.spin, B.flip, B.pitch, 0, B.wrap)[1];
    const nx = B.x + B.vx * dt, nz = B.z + B.vz * dt;
    const gN = gb(nx, nz, low);
    const g0 = gb(B.x, B.z, low);
    if ((nx !== B.x || nz !== B.z) && (blocked(nx, nz, low) || (gN > g0 + 1.2 && gN > low + 0.3 && !cont(B.x, B.z, g0, nx, nz, gN)))) {   // la face d'un muret, un tronc en plein vol : on retombe le long
      B.vx *= -0.15; B.vz *= -0.15; sx('bonk', 0.5); ev('bonk');
    } else if (railHit(nx, nz, yb + 0.3) && !railHit(B.x, B.z, yb + 0.3)) {
      if (Math.hypot(B.vx, B.vz) > 45) { bail('barre'); return; }
      B.vx *= -0.2; B.vz *= -0.2; sx('bonk', 0.5);
    } else { B.x = nx; B.z = nz; }
    const gNow = gb(B.x, B.z, low);
    const hAbove = c.y - TOP - gNow;
    const T = a.T;
    // la figure : tours à plat (shove-it) et autour de l'axe long (flip) ; pressée si le sol arrive trop vite
    let turning = false;
    if (T.D && !a.done && a.t >= a.t0) {
      const ga = a.g || G_SK, tg = (c.vy + Math.sqrt(Math.max(0, c.vy * c.vy + 2 * ga * Math.max(0, hAbove)))) / ga;
      const left = (1 - a.u) * T.D;
      a.boost = a.late ? 1 : left > tg - 0.045 ? clamp(left / Math.max(0.01, tg - 0.045), 1, 1.75) : Math.max(1, a.boost * 0.98);
      a.u = Math.min(1, a.u + dt * a.boost / T.D);
      const e = trickE(a.u);
      B.flip = T.flip * TAU * e; B.spin = -T.spin * TAU * e;
      if (T.wrap) { B.wrap = T.wrap * TAU * e; B.wofs = 4.2 * Math.sqrt(Math.max(0, Math.sin(Math.PI * e))); }   // (elle passe à côté du chat, pas à travers)
      turning = a.u < 1;
      if (a.u >= 1) {
        a.done = true; B.flip = 0; B.spin = 0; B.wrap = 0; B.wofs = 0; sx('catch'); addTrick(T, a.bonus || 1); a.counted = true; a.n = (a.n || 0) + 1;
        if (a.queue) { const q = a.queue; a.queue = null; if (airTrick(q)) ev('chain', { trick: q }); }
      }
    } else if (T.D && !a.done) turning = true;
    // le pop : la queue frappe, le nez se cabre, puis la planche se remet à plat en montant
    let pitch;
    if (a.popped && !a.launch) { const tp = a.t, fl = a.T.D ? 0.09 : 0.15; pitch = tp < POP_T ? lerp(a.pitch0, 0.55, smooth(tp / POP_T)) : 0.55 * (1 - smooth((tp - POP_T) / fl)); }
    else if (a.vert) pitch = a.vert.turn ? a.vert.pitch0 * Math.cos(Math.PI * clamp(a.vert.t / a.vert.T, 0, 1)) : a.vert.pitch0;   // nez en l'air au départ, nez en bas pour rentrer dans la courbe
    else pitch = a.pitch0 * Math.exp(-a.t * 5);
    // près du sol, la planche se met dans la pente où elle va se poser (la réception d'une mégarampe, la courbe d'un quarter)
    if (!a.vert && !(a.popped && a.t < POP_T + 0.1)) {
      const k = smooth(1 - (c.y - TOP - gNow) / 14);
      if (k > 0) { const fx = hX() * BD.WB, fz = hZ() * BD.WB, sl = Math.atan2(gb(B.x + fx, B.z + fz, low) - gb(B.x - fx, B.z - fz, low), 2 * BD.WB); pitch = lerp(pitch, sl, k); }
    }
    B.pitch = pitch; B.roll = ease(B.roll, 0, 10, dt); B.drag = ease(B.drag, 0, 12, dt);
    // les pattes repliées : d'autant plus haut que la planche tourne ; elles redescendent chercher la planche avant le sol
    const want = turning ? 3.4 : a.popped ? 2.0 * (a.t < 0.2 ? 1 : smooth(hAbove / 5)) : 0.5 * smooth(hAbove / 5);
    c.tuck = ease(c.tuck, want, want > c.tuck ? 24 : 13, dt);
    const pawY = c.y + c.tuck;
    // la planche : elle remonte vers les pattes (plus vite que le chat) ; jamais plus près que ce que demande sa rotation
    // (on ne compte que ce qui passe sous les pattes ; la marge grandit avec la rotation, pour ne pas faire sauter la planche)
    const [, down] = extent(B.spin, B.flip, B.pitch, 0, B.wrap), rot = Math.abs(B.flip) + Math.abs(B.spin) + Math.abs(B.wrap);
    let gap = BD.th + GRIP + 0.005;
    if (turning || rot > 1e-3) gap += Math.max(0, underPaws(B.spin, B.flip, B.wrap, B.wofs) - (BD.th + GRIP)) + 0.45 * clamp(rot / 0.3, 0, 1);
    const target = pawY - gap;
    if (a.popped && a.t < POP_T) { B.bc = gNow - down + 0.02; c.y = Math.max(c.y, B.bc + BD.th + GRIP); }   // la queue touche le sol, le nez se lève (et le chat avec le milieu de la planche)
    else B.bc = Math.min(target, Math.max(B.bc + (target - B.bc) * (1 - Math.exp(-55 * dt)), gNow - down));
    B.y = B.bc - CY;
    // le sol : la planche s'y pose ; une figure pas finie, c'est la chute
    if (B.bc + down <= gNow + 0.02 && c.vy < 0 && a.t > POP_T + 0.02) {
      if (turning && a.u < 0.86) { bail(a.late ? 'tard' : 'figure'); return; }
      if (turning) { a.sketchy = true; a.done = true; }
      land(gNow, a);
      return;
    }
    // le grind : la planche redescend sur la barre ou l'arête du muret (G aide à l'attraper de plus loin)
    if (!turning && c.vy < 25 && a.t > 0.1) for (const G of GRINDS) if (snapGrind(G)) return;
  }
  function land(gy, a) {
    const c = st.cat, impact = Math.max(0, -c.vy);
    // chaque essieu se pose sur ce qu'il y a dessous (la planche peut se recevoir en travers d'un rebord)
    // (sur une pente continue, chaque essieu suit la pente ; au bord d'une marche, il reste à la hauteur du milieu)
    const axle = (x, z) => { const g = gb(x, z, gy + 1); return Math.abs(g - gy) <= 0.5 || cont(B.x, B.z, gy, x, z, g) ? g : gy + clamp(g - gy, -0.5, STEP_UP); };
    B.mode = 'ground'; B.flip = 0; B.spin = 0; B.wrap = 0; B.wofs = 0;
    let cp0 = Math.max(0.2, Math.cos(B.pitch));
    for (let k = 0; k < 3; k++) {                                    // la pente et l'écart des essieux s'accordent (dans une courbe)
      const fx = Math.cos(B.yaw) * BD.WB * cp0, fz = -Math.sin(B.yaw) * BD.WB * cp0;
      B.hF = axle(B.x + fx, B.z + fz); B.hB = axle(B.x - fx, B.z - fz);
      B.pitch = Math.atan2(B.hF - B.hB, 2 * BD.WB * cp0); cp0 = Math.max(0.2, Math.cos(B.pitch));
    }
    B.y = (B.hF + B.hB) / 2; B.bc = B.y + CY; gy = B.y;
    // la vitesse : ce qui va dans le sens de la planche, plus la chute qui se transforme en vitesse sur une pente (une
    // réception dans la pente d'une mégarampe ou dans la courbe d'un quarter, ça relance ; à plat, ça s'amortit)
    const h = Math.hypot(B.vx, B.vz), dir = Math.atan2(-B.vz, B.vx), sp0 = h * Math.cos(wrap(dir - B.yaw));
    const sp1 = sp0 * Math.cos(B.pitch) + c.vy * Math.sin(B.pitch) * 0.95;
    B.speed = h > 1 && Math.cos(wrap(dir - B.yaw)) < 0.5 ? Math.max(sp1, h * 0.5) : sp1;   // posée de travers, elle perd de la vitesse
    if (a && a.keep) B.speed = Math.sign(a.keep) * Math.max(B.speed * Math.sign(a.keep), Math.abs(a.keep) * 0.95);   // l'ollie de la rampe en U : l'élan revient
    st.vyGround = B.speed * Math.sin(B.pitch);
    const normal = Math.abs(-sp0 * Math.sin(B.pitch) + c.vy * Math.cos(B.pitch));
    st.lastImpact = normal;
    sx('land', clamp(Math.min(impact, normal + 20) / 170, 0.2, 1));
    if (c.y <= gy + TOP + 0.05) { landCat(); c.y = gy + TOP; }       // sinon le chat finit de descendre sur la planche
    if (a && a.popped && a.trick && !a.counted) addTrick(TRICKS[a.trick] || TRICKS.ollie, (a.sketchy ? 0.6 : 1) * (a.bonus || 1));
    if (a && a.vert && a.g && !a.sketchy) addTrick({ name: a.vert.turn ? 'Air 180' : 'Air', pts: 150 });   // un envol de la rampe en U
    if (a && a.from) {                                               // les sauts du grand parc : le gap entre les deux tremplins, les quatre marches d'un coup
      const [fu, fv] = a.from, lu = B.x - C.x, lv = B.z - C.z, inV = (R, v) => v > R.v0 && v < R.v1;
      if (inV(KA, fv) && inV(KA, lv) && ((fu > KA.u0 - 2 && fu < KA.u1 + 2 && lu > KB.u0 + 1) || (fu > KB.u0 - 2 && fu < KB.u1 + 2 && lu < KA.u1 - 1))) addTrick({ name: 'Gap des tremplins', pts: 400 });
      if (inV(DECK, fv) && inV(DECK, lv) && fu > DECK.u1 - 14 && fu < DECK.u1 + 1 && lu > STAIRS[3].u1 + 0.5) addTrick({ name: 'Les quatre marches', pts: 300 });
    }
    closeCombo(a && a.sketchy ? 'limite' : 'propre', impact);
    st.air = null;
  }
  function addTrick(T, k = 1) {
    const pts = Math.round(T.pts * k);
    st.combo.push(T.name); st.comboPts += pts;
    ev('trick', { name: T.name, pts, combo: st.combo.slice() });
  }
  function closeCombo(how, impact = 0) {
    if (!st.combo.length) return;
    const n = st.combo.length, pts = Math.round(st.comboPts) * n;
    st.score += pts; ev('land', { how, pts, combo: st.combo.slice(), mult: n, impact });
    if (pts > st.best) { st.best = pts; try { localStorage.setItem('chatmalo-skate-record', String(pts)); } catch (e) { /* rien */ } ev('record', { pts }); }
    st.combo = []; st.comboPts = 0;
  }

  /* ---- le 50-50 ---- */
  function snapGrind(G) {
    const ax = G.a[0], az = G.a[1], lx = G.b[0] - ax, lz = G.b[1] - az, L = Math.hypot(lx, lz);
    const ux = lx / L, uz = lz / L, s = (B.x - ax) * ux + (B.z - az) * uz, lat = -(B.x - ax) * uz + (B.z - az) * ux;
    const board = st.boardHold || st.now - st.boardReq < 0.35;          // le boardslide : la planche en travers, le plateau sur la barre
    const assist = board || st.grindHold || st.now - st.grindReq < 0.35;
    if (s < 1 || s > L - 1 || Math.abs(lat) > (assist ? 4.6 : 2.0)) return false;
    const hb = B.y + (board ? BD.deck - BD.th : BD.hang), gy = grindY(G, s, L);   // le dessous des essieux (ou du plateau) ; le dessus de la barre ici
    if (hb < gy - (assist ? 1.6 : 0.9) || hb > gy + (assist ? 9 : 1.4)) return false;
    const vAlong = B.vx * ux + B.vz * uz, h = Math.hypot(B.vx, B.vz);
    if (h > 5 && Math.abs(vAlong) / h < (assist ? 0.5 : 0.62)) return false;   // trop de travers pour glisser
    const dir = vAlong >= 0 ? 1 : -1;
    st.grind = { G, s, L, ux, uz, dir, bal: (Math.random() - 0.5) * 0.3, balV: (Math.random() - 0.5) * 0.5, t: 0, speed: Math.max(26, Math.abs(vAlong)), y0: B.y, lat0: lat, yaw0: B.yaw, board, bs: lat * dir >= 0 ? 1 : -1 };
    B.mode = 'grind'; B.flip = 0; B.spin = 0; B.wrap = 0; B.wofs = 0;
    const a = st.air;
    if (a && a.popped && a.trick && !a.counted) addTrick(TRICKS[a.trick] || TRICKS.ollie);
    st.air = null;
    st.cat.crouchV += 1.5 + 0.01 * Math.max(0, -st.cat.vy);
    addTrick(board ? { name: 'Boardslide sur ' + G.name, pts: 260 } : { name: '50-50 sur ' + G.name, pts: 150 });
    sx('grind', true, st.grind.speed / 90); sx('land', 0.35);
    ev('grind', { name: G.name });
    return true;
  }
  function grindStep(dt, I) {
    const g = st.grind, G = g.G, c = st.cat;
    const slope = (G.y1 - G.y0) / g.L * g.dir;                      // > 0 : on monte la barre ; < 0 : on la descend (et l'on prend de la vitesse)
    g.t += dt; g.speed = clamp(g.speed - (8 + G_SK * 0.45 * slope / Math.hypot(1, slope)) * dt, 10, MAXV.run * 1.25);
    g.s += g.dir * g.speed * dt;
    const gy = grindY(G, g.s, g.L);
    // l'équilibre : il dérive tout seul et s'emballe ; gauche et droite le corrigent (penche-toi du côté opposé)
    g.balV += ((Math.random() - 0.5) * 3.0 + g.bal * 2.3 + I.mx * 5.2) * dt;
    g.balV *= Math.exp(-dt * 1.5); g.bal += g.balV * dt;
    const yaw = Math.atan2(-g.uz * g.dir, g.ux * g.dir), yawB = g.board ? yaw + g.bs * Math.PI / 2 : yaw;
    const k = smooth(g.t / 0.08);                                    // la planche se cale sur la barre en un éclair
    const lat = g.lat0 * (1 - k);
    B.yaw = g.yaw0 + wrap(yawB - g.yaw0) * smooth(g.t / (g.board ? 0.14 : 0.12));
    B.x = G.a[0] + g.ux * g.s - g.uz * lat; B.z = G.a[1] + g.uz * g.s + g.ux * lat;
    B.y = lerp(g.y0, gy - (g.board ? BD.deck - BD.th : BD.hang), k); B.bc = B.y + CY;
    const lean = G.out && !g.board ? 0.23 * G.out * g.dir : 0;     // sur le muret : la planche penche vers le vide, les roues du dedans passent au-dessus
    if (g.board) { B.roll = ease(B.roll, -g.bs * Math.atan(slope), 14, dt); B.pitch = ease(B.pitch, 0.1 * g.bal, 14, dt); }   // en travers : la pente de la rampe devient un roulis
    else { B.roll = ease(B.roll, lean + 0.16 * g.bal, 14, dt); B.pitch = ease(B.pitch, Math.atan(slope), 14, dt); }
    B.drag = 0;
    c.lean = ease(c.lean, g.bal * 0.9, 10, dt);
    const deck = B.y + TOP;
    if (c.y > deck + 0.01) { c.vy -= G_SK * dt; c.y += c.vy * dt; if (c.y <= deck) { landCat(); c.y = deck; } } else { c.y = deck; c.vy = 0; }
    c.tuck = ease(c.tuck, 0, 14, dt);
    st.comboPts += 110 * dt;
    if (st.chargeOn) st.charge = Math.min(1, st.charge + dt / 0.5);
    // les étincelles, aux deux essieux
    if (Math.random() < dt * 70 * clamp(g.speed / 50, 0.4, 1.4)) for (const sgn of g.board ? [0] : [-1, 1]) {
      const px = B.x + hX() * sgn * BD.WB, pz = B.z + hZ() * sgn * BD.WB, back = -g.speed * 0.5;
      st.sparks.push({ p: [px, grindY(G, g.s + sgn * BD.WB * g.dir, g.L) + 0.05, pz], v: [hX() * back + (Math.random() - 0.5) * 30, 10 + Math.random() * 28, hZ() * back + (Math.random() - 0.5) * 30], age: 0, life: 0.18 + Math.random() * 0.22 });
    }
    // on saute de la barre (ollie, ou une figure)
    if (st.trickReq && st.now - st.trickReq.at < 0.2) {
      const tr = st.trickReq.trick; st.trickReq = null; sx('grind', false);
      B.speed = g.speed; B.yaw = yaw; B.roll = 0; B.mode = 'ground'; st.vyGround = slope * g.speed; st.grind = null; pop(tr); if (g.board && st.air) st.air.yawFix = { from: yawB, t: 0 }; return;
    }
    const end = g.s < 0 || g.s > g.L, fall = Math.abs(g.bal) > 1;
    if (end || fall) {
      sx('grind', false);
      const side = fall ? Math.sign(g.bal) : 0, rx = Math.sin(yaw), rz = Math.cos(yaw);   // le côté droit de la planche
      B.mode = 'air'; B.vx = g.ux * g.dir * g.speed + rx * side * 16; B.vz = g.uz * g.dir * g.speed + rz * side * 16;
      c.vy = (fall ? 8 : 16) + Math.min(0, slope * g.speed); st.grind = null;
      B.bc = B.y + CY;
      st.air = { t: 0, trick: null, T: TRICKS.ollie, t0: 0, u: 1, boost: 1, popped: false, done: true, sketchy: false, pitch0: B.pitch, yawFix: g.board ? { from: yawB, t: 0 } : null };
      if (g.board) { B.yaw = yaw; B.roll = 0; }
      if (fall) ev('wobble'); else ev('grindEnd');
    }
  }

  /* ---- la chute : la planche part en tournoyant, le chat retombe sur ses pattes (évidemment) ---- */
  function bail(why) {
    const A = st.A, c = st.cat;
    sx('grind', false); sx('bail');
    const v = B.mode === 'air' ? [B.vx, B.vz] : [hX() * B.speed, hZ() * B.speed];
    st.loose = { vx: v[0] * 0.65, vz: v[1] * 0.65, vy: 34, wf: (Math.random() < 0.5 ? -1 : 1) * 10, ws: (Math.random() - 0.5) * 7, settle: 0 };
    B.mode = 'loose'; st.air = null; st.grind = null; st.combo = []; st.comboPts = 0; st.setup = null; st.chargeOn = false; st.trickReq = null;
    B.y = B.bc - CY;
    if (A) {
      A.pin = null;
      const h = Math.hypot(v[0], v[1]) || 1, d = clamp(h * 0.2, 6, 20);
      let p = null;
      for (const k of [1, 0.5, 0.15, -0.6]) { const q = [A.kit.x + v[0] / h * d * k, 0, A.kit.z + v[1] / h * d * k]; q[1] = gb(q[0], q[2], c.y); if (!blocked(q[0], q[2], q[1] + 0.5, 0)) { p = q; break; } }
      if (!p) p = [A.kit.x, gb(A.kit.x, A.kit.z, c.y), A.kit.z];
      A.kit.y = c.y;
      if (st.hopTo) st.hopTo(A, p, st.G, Math.max(2, 4 - Math.max(0, c.y - p[1]) * 0.3));
    }
    go('bail'); ev('bail', { why });
  }
  function looseStep(dt) {
    const L = st.loose; if (!L) return;
    L.vy -= G_SK * dt;
    const nx = B.x + L.vx * dt, nz = B.z + L.vz * dt;
    if (blocked(nx, nz, B.y, 1) || railHit(nx, nz, B.y) || gb(nx, nz, B.y) > B.y + STEP_UP) { L.vx *= -0.3; L.vz *= -0.3; }
    else { B.x = nx; B.z = nz; }
    B.y += L.vy * dt;
    B.flip += L.wf * dt; B.spin += L.ws * dt; B.pitch = ease(B.pitch, 0, 6, dt); B.roll = ease(B.roll, 0, 6, dt);
    const g = gb(B.x, B.z, B.y);
    const [, down] = extent(B.spin, B.flip);
    if (B.y + CY + down <= g) {
      B.y = g - CY - down;
      if (L.vy < -40) { L.vy = -L.vy * 0.3; L.wf *= 0.55; L.ws *= 0.55; sx('land', 0.3); }
      else L.vy = 0;
      const f = Math.exp(-dt * 2.4); L.vx *= f; L.vz *= f; L.wf *= f; L.ws *= f;
      L.settle += dt;
      // elle finit sur ses roues (le chat la remettra à l'endroit d'une patte, c'est son affaire)
      B.flip = ease(B.flip, Math.round(B.flip / TAU) * TAU, 5, dt); B.spin = ease(B.spin, Math.round(B.spin / Math.PI) * Math.PI, 5, dt);
    }
    B.bc = B.y + CY;
    if (L.settle > 1.1 && Math.hypot(L.vx, L.vz) < 3) {
      B.yaw += B.spin; B.spin = 0; B.flip = 0; B.speed = 0; B.mode = 'ground'; B.pitch = 0; B.roll = 0; B.y = g; B.bc = g + CY; st.loose = null;
    }
  }
  // sans personne dessus, la planche finit sa course
  function aloneStep(dt) {
    if (B.mode === 'loose') return looseStep(dt);
    if (B.mode === 'air') {
      B.vy = (B.vy || 0) - G_SK * dt; B.x += B.vx * dt; B.z += B.vz * dt; B.y += B.vy * dt;
      const g = gb(B.x, B.z, B.y);
      if (B.y <= g) { B.y = g; B.vy = 0; B.mode = 'ground'; B.speed = Math.hypot(B.vx, B.vz) * 0.6; if (B.speed > 1) B.yaw = Math.atan2(-B.vz, B.vx); B.flip = 0; B.spin = 0; B.wrap = 0; B.wofs = 0; B.pitch = 0; sx('land', 0.3); }
      B.bc = B.y + CY; return;
    }
    if (Math.abs(B.speed) > 0.1) {
      B.speed *= Math.exp(-dt * (0.5 + 3.5 * rough(B.x, B.z, B.y))); if (Math.abs(B.speed) < 1) B.speed = 0;
      const nx = B.x + hX() * B.speed * dt, nz = B.z + hZ() * B.speed * dt, g = gb(nx, nz, B.y);
      if (g > B.y + STEP_UP || blocked(nx, nz, B.y) || railHit(nx, nz, B.y)) B.speed = 0;
      else if (g < B.y - 0.6) { B.mode = 'air'; B.vx = hX() * B.speed; B.vz = hZ() * B.speed; B.vy = 0; B.x = nx; B.z = nz; }
      else { B.x = nx; B.z = nz; B.y = g; }
    }
    B.pitch = ease(B.pitch, 0, 8, dt); B.roll = ease(B.roll, 0, 8, dt); B.drag = ease(B.drag, 0, 8, dt);
    B.bc = B.y + CY;
  }

  /* ---- l'image : tout avance ---- */
  function update(dt, A, I, hopTo, G) {
    st.now += dt; st.t += dt; st.hopTo = hopTo; st.G = G;
    const o = { lock: false };
    const vmax = Math.max(Math.abs(B.speed), Math.hypot(B.vx, B.vz), Math.abs(st.cat.vy));
    const n = Math.max(1, Math.min(48, Math.ceil(Math.max(dt * 120, vmax * dt / 0.5)))), h = dt / n;   // jamais plus d'un demi-pas par sous-pas
    for (let i = 0; i < n; i++) {
      if (st.on && st.phase === 'ride') {
        if (B.mode === 'ground') groundStep(h, I);
        else if (B.mode === 'air') airStep(h, I);
        else if (B.mode === 'grind') grindStep(h, I);
      } else aloneStep(h);
    }
    const riding = st.on && st.phase === 'ride';
    const c = st.cat;
    // les étincelles
    for (const s of st.sparks) { s.age += dt; s.v[1] -= 300 * dt; s.p[0] += s.v[0] * dt; s.p[1] += s.v[1] * dt; s.p[2] += s.v[2] * dt; const g = gb(s.p[0], s.p[2], s.p[1]); if (s.p[1] < g) { s.p[1] = g; s.v[1] *= -0.3; s.v[0] *= 0.5; s.v[2] *= 0.5; } }
    st.sparks = st.sparks.filter(s => s.age < s.life);
    // le ressort des pattes : élan de l'ollie (on se ramasse), réception, grind, poussée
    const P = c.push, pushK = P.ph === 'plant' ? 1 : P.ph === 'reach' ? smooth((P.t - 0.06) / 0.09) : P.ph === 'recover' ? 1 - smooth(P.t / 0.1) : 0;
    c.pushK = riding && B.mode === 'ground' ? pushK : 0;
    const goal = st.chargeOn ? 0.45 + 0.55 * st.charge : st.setup ? 0.6 : B.mode === 'grind' ? 0.4 : 0.12 * c.brake;
    c.crouchV = (c.crouchV + dt * 700 * (goal - c.crouch)) / (1 + dt * 40 + dt * dt * 700);
    c.crouch = clamp(c.crouch + c.crouchV * dt, -0.35, 1.4);
    c.land = Math.max(0, c.land - dt * 3);
    // les bruits qui durent : le roulement (au sol), le crissement (en grind)
    const rk = rough(B.x, B.z, B.y) > 0.2;
    if (riding) { sx('roll', B.mode === 'ground' ? Math.abs(B.speed) / MAXV.run : 0, rk); if (B.mode === 'grind' && st.grind) sx('grind', true, st.grind.speed / 90); }
    else sx('roll', B.mode === 'ground' && !st.on ? Math.abs(B.speed) / MAXV.run * 0.6 : 0, rk);
    if (!st.on) return o;
    o.lock = true;
    if (st.phase === 'mount') {
      if (!A.hop) { go('ride'); B.mode = 'ground'; c.y = B.y + TOP; c.vy = 0; c.tuck = 0; c.crouchV += 1.2; A.pin = [B.x, c.y, B.z, B.yaw]; }
      return o;
    }
    if (st.phase === 'bail') {
      if (!A.hop && st.t > 0.35 && !st.loose && B.mode === 'ground') {   // la planche s'est arrêtée : il remonte dessus d'un bond
        hopTo(A, [B.x, B.y + TOP, B.z], G, 3.5); if (A.hop) A.hop.yaw1 = B.yaw;
        go('mount'); B.speed = 0;
      }
      return o;
    }
    A.pin = [B.x, c.y, B.z, B.yaw];
    return o;
  }

  /* ---- la pose du chat sur la planche ---- */
  function pose(gait, A, J) {
    const o = { rear: 0, lookW: 0 };
    if (st.phase !== 'ride') return null;
    const k = A.kit, s = A.sp.size || 1, c = st.cat, T = performance.now() / 1000;
    const cs = Math.cos(k.yaw), sn = Math.sin(k.yaw);
    const toM = p => { const dx = p[0] - k.x, dz = p[2] - k.z; return unsqM(k.sq, [(cs * dx - sn * dz) / s, (p[1] - k.y) / s, (sn * dx + cs * dz) / s]); };   // k.sq : écrasement (dessin-anime.js)
    const level = frame(false), M = frame(true);
    const air = B.mode === 'air', grind = B.mode === 'grind', a = st.air;
    const spinning = air && a && a.T.D && !a.done;
    // le corps : il se ramasse (élan, réception, grind), se penche dans les virages, suit la pente ; il se baisse pour pousser
    const crouch = clamp(c.crouch, -0.35, 1.3), pk = c.pushK || 0;
    gait.body.y = (gait.body.y || 0) - (1.9 * crouch + 2.3 * pk) / s;
    gait.body.pitch += (B.mode === 'ground' ? (B.pitch + B.drag) * 0.85 : air && a && a.vert ? B.pitch * 0.85 : air && a && a.popped ? 0.35 * Math.max(0, B.pitch) : 0) + 0.04 * crouch;
    gait.body.roll = (gait.body.roll || 0) + c.lean * 0.3 + 0.13 * pk;
    gait.body.flex = (gait.body.flex || 0) + 0.18 * crouch;
    const sets = c.set || 0;
    for (let i = 0; i < 4; i++) {
      const f = gait.feet[i], r = J[i][3], hind = i >= 2;
      let [px, pz] = PAWS[i];
      // l'élan : les pattes arrière reculent sur la queue, les pattes avant avancent un peu vers le nez
      if (!grind) px += hind ? -2.2 * sets : 0.6 * sets;
      if (air && a && a.popped) px += hind ? -2.0 * (1 - smooth(a.t / 0.25)) : 1.4 * bump(a.t, 0, 0.3);   // la patte avant glisse vers le nez
      const q = deckTopAt(level, px, pz);
      let w;
      if (air) {
        const lift = c.tuck * (hind ? 0.9 : 1);
        w = hind && a && a.popped && a.t < POP_T + 0.02 ? q : [q[0], Math.max(q[1], k.y + lift), q[2]];   // pendant la frappe, les pattes arrière appuient sur la queue
        f.curl = 0.55 + 0.35 * clamp(c.tuck / 3.4, 0, 1);
        // la patte qui lance la figure : elle reste collée à la planche et l'entraîne (la planche tourne parce que la patte
        // la pousse : le bord sous le kickflip, la queue sous le shove-it), puis la lâche, finit son geste et se replie
        const Dv = spinning && DRIVE[a.T.id] && DRIVE[a.T.id][i];
        if (Dv) {
          const u = a.u, s1 = smooth(clamp(u / UF, 0, 1)), cx = lerp(Dv.c0[0], Dv.c1[0], s1), cz = lerp(Dv.c0[1], Dv.c1[1], s1);
          if (u < UF) { w = deckTopAt(M, cx, cz); f.curl = 0.2; }
          else {
            const T0 = a.T, rel = deckTopAt(frameWith(-T0.spin * TAU * EF, T0.flip * TAU * EF), Dv.c1[0], Dv.c1[1]);
            const kk = clamp((u - UF) / 0.34, 0, 1), o0 = mPt(level, [0, 0, 0]), ft = mPt(level, Dv.ft).map((x, j) => x - o0[j]), b = Math.sin(Math.PI * Math.min(1, kk * 1.4));
            const p0 = [rel[0] + ft[0] * b, rel[1] + ft[1] * b, rel[2] + ft[2] * b];
            w = [lerp(p0[0], w[0], smooth(kk)), lerp(p0[1], w[1], smooth(kk)), lerp(p0[2], w[2], smooth(kk))];
            f.curl = lerp(0.3, f.curl, kk);
          }
        }
      } else {
        w = q; f.curl = 0.12;
      }
      // la poussée : la patte arrière droite passe à côté de la planche, se pose au sol, pousse, revient
      if (i === 2 && B.mode === 'ground' && c.push.ph !== 'idle') {
        const P = c.push, R = [Math.sin(B.yaw), Math.cos(B.yaw)], F = [hX(), hZ()];
        const at = (x, y, sd) => [B.x + F[0] * x + R[0] * sd, y, B.z + F[1] * x + R[1] * sd];
        if (P.ph === 'reach') {
          const u = smooth(P.t / 0.15), gx = -2.2, x = lerp(px, gx, u), sd = lerp(pz, 3.5, smooth(P.t / 0.08));
          const gy = gb(B.x + F[0] * gx + R[0] * 3.5, B.z + F[1] * gx + R[1] * 3.5, B.y);
          w = at(x, lerp(q[1], gy, u) + 1.1 * Math.sin(Math.PI * u), sd);
        } else if (P.ph === 'plant') w = P.g.slice();
        else {
          const u = smooth(P.t / 0.16), fr = P.from;
          w = at(lerp(fr[0], px, u), lerp(B.y + fr[1], q[1], u) + 1.6 * Math.sin(Math.PI * u), lerp(fr[2], pz, smooth(P.t / 0.12 + 0.2)));
        }
        f.curl = P.ph === 'plant' ? 0.05 : 0.5;
      }
      const m = toM(w);
      f.dx = m[0] - r[0]; f.dy = m[1] + PAWJ / s - r[1]; f.dz = m[2] - r[2];
      f.planted = 0; f.free = true; f.wrist = hind ? 0 : 0.15; f.abMax = 0.9;
    }
    // la queue : en balancier (contre le virage, contre le déséquilibre sur la barre), dressée en l'air
    gait.tail.lift = (gait.tail.lift || 0) * 0.4 + (air ? 0.95 : grind ? 0.7 : 0.55 + 0.25 * clamp(Math.abs(B.speed) / MAXV.run, 0, 1));
    gait.tail.sway = (grind ? -st.grind.bal * 0.9 : -c.lean * 0.5) + 0.06 * Math.sin(T * 2.6);
    gait.tail.freq = 0.6;
    // la tête : loin devant ; pendant un flip, il regarde la planche tourner sous lui (comme les vrais)
    let look;
    if (spinning) look = mPt(M, [1.5, CY, 0]);
    else if (grind) { const g = st.grind, e = g.dir > 0 ? g.G.b : g.G.a; look = [e[0], (g.dir > 0 ? g.G.y1 : g.G.y0) + 2, e[1]]; }
    else look = [B.x + hX() * 70, k.y + 5, B.z + hZ() * 70];
    o.lookAt = toM(look); o.lookW = spinning ? 0.95 : 0.65;
    const sp = clamp(Math.abs(B.speed) / MAXV.run, 0, 1);
    o.ears = { back: 0.1 + 0.5 * sp + (air ? 0.25 : 0) + (grind ? 0.2 : 0), out: 0.05 + 0.1 * c.land, turn: 0 };
    o.squint = 0.3 * sp; o.alert = air || grind ? 1 : 0.4;
    o.headAdd = [spinning ? 0.3 : 0.05 * crouch, 0, 0];
    return o;
  }

  /* ---- la caméra : derrière le chat, un peu haute, elle suit le cap ---- */
  // (en troisième personne : derrière lui, dans le sens où il file ; sur la barre, le sens de la glisse, même en boardslide ;
  // en l'air, le sens du vol, pour ne pas tourner avec la planche pendant un demi-tour)
  function camGoal() {
    let dx = hX(), dz = hZ();
    if (B.mode === 'grind' && st.grind) { dx = st.grind.ux * st.grind.dir; dz = st.grind.uz * st.grind.dir; }
    else if (B.mode === 'air' && Math.hypot(B.vx, B.vz) > 20) { const h = Math.hypot(B.vx, B.vz); dx = B.vx / h; dz = B.vz / h; }
    else if (B.speed < -5) { dx = -dx; dz = -dz; }
    const air = B.mode === 'air' ? 1 : 0;
    // dans la rampe en U : de profil (sinon la caméra ferait demi-tour à chaque mur), assez loin pour voir les deux murs
    if (inHP(B.x - C.x, B.z - C.z, -2)) return { az: 0, el: 0.16, dist: 118 };
    return { az: Math.atan2(-dx, -dz), el: B.mode === 'grind' ? 0.3 : 0.24 + 0.06 * air, dist: 66 + 0.13 * Math.abs(B.speed) };
  }
  // les étincelles à dessiner (une petite traînée orientée dans le sens du mouvement) et leur éclat (1 → 0)
  function sparkMats() {
    const out = [];
    for (const s of st.sparks) {
      const v = s.v, l = Math.hypot(v[0], v[1], v[2]) || 1, d = [v[0] / l, v[1] / l, v[2] / l];
      const len = clamp(l * 0.012, 0.25, 0.9), w = 0.07 * (1 - s.age / s.life) + 0.03;
      const e = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let a = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]]; const al = Math.hypot(...a); a = a.map(x => x / al);
      const b = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
      out.push([new Float32Array([d[0] * len, d[1] * len, d[2] * len, 0, a[0] * w, a[1] * w, a[2] * w, 0, b[0] * w, b[1] * w, b[2] * w, 0, s.p[0], s.p[1], s.p[2], 1]), 1 - s.age / s.life]);
    }
    return out;
  }
  return {
    st, B, start, leave, near, reset, summon, update, pose, input, camGoal, sparkMats, matrix: () => frame(true),
    busyFor: A => st.on && st.A === A, riding: () => st.on && st.phase === 'ride',
    get on() { return st.on; }, get moving() { return st.on || B.mode !== 'ground' || Math.abs(B.speed) > 0.1 || st.sparks.length > 0; },
  };
}

/* ---------- Les maillages : la planche (repère planche) et le skatepark (repère monde) ----------
   Tout est construit à la main (faces planes subdivisées, tubes, tours) : des arêtes nettes et peu de triangles,
   avec une occlusion ambiante calculée sommet par sommet (le béton s'assombrit au pied des modules). */
const PAL = {
  deck: hex('#C9A06A'), grip: hex('#1D1D21'), art: hex('#1FA2A0'), artPaw: hex('#F4E9D2'), truck: hex('#B9BFC7'), bush: hex('#D2423A'), wheel: hex('#F1E3BE'),
  concrete: hex('#C3BEB5'), concrete2: hex('#AEA9A0'), joint: hex('#8C8880'), coping: hex('#8E969E'), rail: hex('#C8453A'), ply: hex('#C99B60'), lip: hex('#98A0A8'), megaSide: hex('#3E6F8E'),
};
const U = u => C.x + u, V = v => C.z + v;
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vnorm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
// un maillage qu'on remplit morceau par morceau ; occ : la scène (distance), pour l'occlusion ambiante
function geo(occ = null) {
  const P = [], N = [], A = [], I = [];
  const ao = (p, n) => {
    if (!occ) return 1;
    let o = 0;
    for (const [s, w] of [[1, 0.35], [2.5, 0.3], [5, 0.2], [9, 0.15]]) o += w * Math.max(0, 1 - occ(p[0] + n[0] * s, p[1] + n[1] * s, p[2] + n[2] * s) / s);
    return 1 - Math.min(0.55, o * 1.1);
  };
  const g = {
    v(p, n) { P.push(p[0], p[1], p[2]); N.push(n[0], n[1], n[2]); A.push(ao(p, n)); return P.length / 3 - 1; },
    tri(a, b, c) { I.push(a, b, c); },
    // une face à quatre coins (dans l'ordre du tour), découpée en cellules d'environ « cell » ; n : sa normale
    quad(c, n, cell = 1e9) {
      const nu = Math.max(1, Math.ceil(Math.max(Math.hypot(...vsub(c[1], c[0])), Math.hypot(...vsub(c[2], c[3]))) / cell));
      const nv = Math.max(1, Math.ceil(Math.max(Math.hypot(...vsub(c[3], c[0])), Math.hypot(...vsub(c[2], c[1]))) / cell));
      const flip = (() => { const x = vcross(vsub(c[1], c[0]), vsub(c[3], c[0])); const d = x[0] * n[0] + x[1] * n[1] + x[2] * n[2]; return d < 0; })();
      const base = P.length / 3;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = [0, 1, 2].map(k => (1 - u) * (1 - v) * c[0][k] + u * (1 - v) * c[1][k] + u * v * c[2][k] + (1 - u) * v * c[3][k]);
        g.v(p, n);
      }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = base + j * (nu + 1) + i, b = a + 1, cc = a + nu + 2, d = a + nu + 1;
        if (flip) I.push(a, cc, b, a, d, cc); else I.push(a, b, cc, a, cc, d);
      }
    },
    // une boîte : ses faces (sans le dessous)
    box(x0, x1, y0, y1, z0, z1, cell = 1e9, skip = '') {
      if (!skip.includes('t')) g.quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], cell);
      if (!skip.includes('X')) g.quad([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0], cell);
      if (!skip.includes('x')) g.quad([[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]], [-1, 0, 0], cell);
      if (!skip.includes('Z')) g.quad([[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]], [0, 0, 1], cell);
      if (!skip.includes('z')) g.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], cell);
      if (skip.includes('B')) g.quad([[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], [0, -1, 0], cell);
    },
    // un tube droit de a à b (rayon r, n côtés), fermé aux deux bouts
    tube(a, b, r, n = 12, caps = true) {
      const d = vnorm(vsub(b, a)), e = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], X = vnorm(vcross(d, e)), Y = vcross(d, X);
      const base = P.length / 3;
      for (let i = 0; i <= n; i++) {
        const t = i / n * TAU, nn = [0, 1, 2].map(k => X[k] * Math.cos(t) + Y[k] * Math.sin(t));
        g.v([a[0] + nn[0] * r, a[1] + nn[1] * r, a[2] + nn[2] * r], nn); g.v([b[0] + nn[0] * r, b[1] + nn[1] * r, b[2] + nn[2] * r], nn);
      }
      for (let i = 0; i < n; i++) { const p = base + 2 * i; I.push(p, p + 2, p + 1, p + 1, p + 2, p + 3); }
      if (caps) for (const [o, s] of [[a, -1], [b, 1]]) {
        const nn = d.map(x => x * s), c0 = g.v(o, nn), ring = [];
        for (let i = 0; i <= n; i++) { const t = i / n * TAU; ring.push(g.v([0, 1, 2].map(k => o[k] + (X[k] * Math.cos(t) + Y[k] * Math.sin(t)) * r), nn)); }
        for (let i = 0; i < n; i++) if (s > 0) I.push(c0, ring[i], ring[i + 1]); else I.push(c0, ring[i + 1], ring[i]);
      }
    },
    done(extra = {}) {
      // sens des triangles : vers la normale de leurs sommets
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
        const x = vcross([P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]);
        if (x[0] * (N[a] + N[b] + N[c]) + x[1] * (N[a + 1] + N[b + 1] + N[c + 1]) + x[2] * (N[a + 2] + N[b + 2] + N[c + 2]) < 0) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; }
      }
      return { pos: new Float32Array(P), nrm: new Float32Array(N), ao: new Float32Array(A), idx: new Uint32Array(I), ...extra };
    },
  };
  return g;
}

// le plateau : le dessus (grip), le dessous (imprimé), la tranche (bois), suivant le creux et les deux kicks
function deckMeshes() {
  const half = BD.half, R = BD.Wd, c0 = half - R;
  const xs = [];
  for (let i = 10; i >= 1; i--) xs.push(-(c0 + R * Math.sin(i / 10 * Math.PI / 2)));
  for (let i = 0; i <= 28; i++) xs.push(-c0 + 2 * c0 * i / 28);
  for (let i = 1; i <= 10; i++) xs.push(c0 + R * Math.sin(i / 10 * Math.PI / 2));
  const hw = x => Math.abs(x) <= c0 ? R : Math.sqrt(Math.max(0, R * R - (Math.abs(x) - c0) ** 2));
  const top = (x, z) => deckY(x, z) + BD.th + GRIP, bot = (x, z) => deckY(x, z) - BD.th;
  const nrmOf = (f, x, z, s) => { const e = 0.02; return vnorm([-(f(x + e, z) - f(x - e, z)) / (2 * e) * s, s, -(f(x, z + e) - f(x, z - e)) / (2 * e) * s]); };
  const surf = (f, s) => {
    const g = geo(), NT = 8, row = [];
    for (const x of xs) { const r = []; for (let j = 0; j <= NT; j++) { const z = (j / NT * 2 - 1) * hw(x); r.push(g.v([x, f(x, z), z], nrmOf(f, x, z, s))); } row.push(r); }
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < NT; j++) { const a = row[i][j], b = row[i + 1][j], c = row[i + 1][j + 1], d = row[i][j + 1]; g.tri(a, b, c); g.tri(a, c, d); }
    return g.done();
  };
  // la tranche : une bande verticale tout autour du contour
  const edge = (() => {
    const g = geo();
    for (const sd of [-1, 1]) {
      const ring = xs.map(x => {
        const z = sd * hw(x), n = Math.abs(x) <= c0 ? [0, 0, sd] : vnorm([x - Math.sign(x) * c0, 0, z]);
        return [g.v([x, bot(x, z) - 0.002, z], n), g.v([x, top(x, z), z], n)];
      });
      for (let i = 0; i < ring.length - 1; i++) { const [a, b] = ring[i], [c, d] = ring[i + 1]; g.tri(a, c, d); g.tri(a, d, b); }
    }
    return g.done();
  })();
  // deux empreintes de patte sous la planche, en crème sur le turquoise (une dans chaque sens)
  const paws = (() => {
    const g = geo(), down = [0, -1, 0];
    const disc = (cx, cz, rx, rz, n = 18) => {
      const y = (x, z) => bot(x, z) - 0.012;
      const c = g.v([cx, y(cx, cz), cz], down), ring = [];
      for (let i = 0; i <= n; i++) { const t = i / n * TAU, x = cx + rx * Math.cos(t), z = cz + rz * Math.sin(t); ring.push(g.v([x, y(x, z), z], down)); }
      for (let i = 0; i < n; i++) g.tri(c, ring[i + 1], ring[i]);
    };
    for (const s of [1, -1]) {
      disc(s * 1.2, 0, 1.15, 1.35, 22);
      for (const [ox, oz, r] of [[1.75, -1.25, 0.45], [2.15, -0.42, 0.47], [2.15, 0.42, 0.47], [1.75, 1.25, 0.45]]) disc(s * (1.2 + ox), s * oz, r, r, 12);
    }
    return g.done();
  })();
  return { grip: surf(top, 1), art: surf(bot, -1), edge, paws };
}
// les roues : un tour (bande de roulement arrondie, flancs, moyeu creux) ; et les roulements, en métal
function wheelMeshes() {
  const g = geo(), hub = geo();
  const prof = [[-0.45, 0.36], [-0.45, 0.62], [-0.41, 0.8], [-0.3, 0.9], [0.3, 0.9], [0.41, 0.8], [0.45, 0.62], [0.45, 0.36]];
  const NS = 22;
  for (const tx of [-BD.WB, BD.WB]) for (const s of [-1, 1]) {
    const cz = s * BD.TRACK, rows = [];
    for (let k = 0; k < prof.length; k++) {
      const [z, r] = prof[k], p0 = prof[Math.max(0, k - 1)], p1 = prof[Math.min(prof.length - 1, k + 1)];
      const dz = p1[0] - p0[0], dr = p1[1] - p0[1], nl = Math.hypot(dz, dr) || 1, nz = -dr / nl, nr = dz / nl;   // la normale du profil
      const row = [];
      for (let i = 0; i <= NS; i++) { const t = i / NS * TAU, c = Math.cos(t), sn = Math.sin(t); row.push(g.v([tx + r * c, BD.WR + r * sn, cz + z], vnorm([nr * c, nr * sn, nz]))); }
      rows.push(row);
    }
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < NS; i++) { const a = rows[k][i], b = rows[k][i + 1], c = rows[k + 1][i + 1], d = rows[k + 1][i]; g.tri(a, b, c); g.tri(a, c, d); }
    hub.tube([tx, BD.WR, cz - 0.42], [tx, BD.WR, cz + 0.42], 0.36, 14);
  }
  return { wheels: g.done(), hubs: hub.done() };
}

// le skatepark
// les barres (u, v) : leur dessus en un point (0 → 1) et leurs poteaux
const railAt = (R, t) => [lerp(R.a[0], R.b[0], t), lerp(R.y0, R.y1, t), lerp(R.a[1], R.b[1], t)];
// la hauteur de la mégarampe sous son axe (pour l'ombre douce de ses creux et de son pied)
const megaH = u => { const P = profAt(u, (MEGA.v0 + MEGA.v1) / 2); return P ? P.y(u) : u >= TOWER.u0 && u <= TOWER.u1 ? TOWER.h : u >= KNOLL.u0 && u <= KNOLL.u1 ? KNOLL.h : u >= QPDECK.u0 && u <= QPDECK.u1 ? QPDECK.h : SLAB.h; };
function parkMeshes() {
  const S = SLAB;
  const box0 = (x, y, z, R, h) => rbox(x, y, z, U(R.u0), U(R.u1), -1, h, V(R.v0), V(R.v1), 0.05);
  const slopeD = (x, y, z, Sl) => Math.max(box0(x, y, z, Sl, Math.max(Sl.a, Sl.b)), (y - slopeH(Sl, x - C.x, z - C.z)) * 0.95);
  const ledgeD = (x, y, z) => Math.min(box0(x, y, z, LEDGE, LEDGE.h), box0(x, y, z, LEDGE2, LEDGE2.h));
  const blockD = (x, y, z) => {
    let d = box0(x, y, z, PLAT, PLAT.h);
    for (const st of STEPS) d = Math.min(d, rbox(x, y, z, U(st.u0), U(st.u1), -1, st.h, V(PLAT.v0), V(PLAT.v1), 0.05));
    if (z < V(-200)) {
      d = Math.min(d, box0(x, y, z, FUN, FUN.h), box0(x, y, z, DECK, DECK.h));
      for (const st of STAIRS) d = Math.min(d, box0(x, y, z, st, st.h));
      d = Math.min(d, Math.max(rbox(x, y, z, U(PYR.u - PYR.base), U(PYR.u + PYR.base), -1, PYR.h, V(PYR.v - PYR.base), V(PYR.v + PYR.base), 0.05), (y - pyrH(x - C.x, z - C.z)) * 0.9));
    }
    for (const i of [0, 2, 3, 4]) d = Math.min(d, slopeD(x, y, z, SLOPES[i]));      // les plans inclinés (pas les tremplins : kickD)
    return d;
  };
  const kickD = (x, y, z) => Math.min(slopeD(x, y, z, SLOPES[1]), slopeD(x, y, z, SLOPES[5]), slopeD(x, y, z, SLOPES[6]));
  const W = (p, dy = 0) => [U(p[0]), p[1] + dy, V(p[2])];
  const railD = (x, y, z) => {
    let d = 1e9;
    for (const R of RDEF) {
      const lo = Math.min(R.a[0], R.b[0]) - 3, hi = Math.max(R.a[0], R.b[0]) + 3, l2 = Math.min(R.a[1], R.b[1]) - 3, h2 = Math.max(R.a[1], R.b[1]) + 3;
      if (x < U(lo) - 12 || x > U(hi) + 12 || z < V(l2) - 12 || z > V(h2) + 12) continue;
      d = Math.min(d, capsule(x, y, z, W(railAt(R, 0), -R.r), W(railAt(R, 1), -R.r), R.r));
      for (const t of R.posts) { const q = railAt(R, t); d = Math.min(d, capsule(x, y, z, [U(q[0]), 0, V(q[2])], W(q), 0.4)); }
    }
    return d;
  };
  // la mégarampe, vue de loin : un volume sous son profil (le long de u), entre ses deux joues
  const megaD = (x, y, z) => {
    const u = x - C.x, v = z - C.z;
    const dz = Math.max(MEGA.v0 - v, v - MEGA.v1), dx = Math.max(TOWER.u0 - u, u - QPDECK.u1);
    const out = Math.max(dz, dx);
    if (out > 12) return out;
    return Math.max(out, (y - megaH(clamp(u, TOWER.u0, QPDECK.u1))) * 0.8);
  };
  // la rampe en U, de même
  const hpD = (x, y, z) => {
    const u = x - C.x, v = z - C.z, out = Math.max(HP.v0 - v, v - HP.v1, HP.u0 - u, u - HP.u1);
    if (out > 12) return out;
    return Math.max(out, (y - hpH(clamp(u, HP.u0, HP.u1))) * 0.8);
  };
  const occ = (x, y, z) => Math.min(y - S.h, ledgeD(x, y, z), blockD(x, y, z), kickD(x, y, z), railD(x, y, z), z < V(-560) ? Math.min(megaD(x, y, z), hpD(x, y, z)) : 1e9);
  // la dalle (les deux) : le dessus finement découpé (pour l'ombre douce au pied des modules) et ses chants
  const slab = geo(occ);
  for (const R of SLABS) slab.quad([[U(R.u0), S.h, V(R.v0)], [U(R.u1), S.h, V(R.v0)], [U(R.u1), S.h, V(R.v1)], [U(R.u0), S.h, V(R.v1)]], [0, 1, 0], R === NORTH ? 7 : 4);
  const sides = geo();
  sides.box(U(S.u0), U(S.u1), -0.4, S.h, V(S.v0), V(S.v1), 1e9, 'tz');
  sides.box(U(BIG.u0), U(BIG.u1), -0.4, S.h, V(BIG.v0), V(BIG.v1), 1e9, 'tZz');
  sides.box(U(NORTH.u0), U(NORTH.u1), -0.4, S.h, V(NORTH.v0), V(NORTH.v1), 1e9, 'tZ');
  for (const [u0, u1] of [[BIG.u0, S.u0], [S.u1, BIG.u1]]) sides.quad([[U(u1), -0.4, V(BIG.v1)], [U(u0), -0.4, V(BIG.v1)], [U(u0), S.h, V(BIG.v1)], [U(u1), S.h, V(BIG.v1)]], [0, 0, 1]);
  for (const [u0, u1] of [[NORTH.u0, BIG.u0], [BIG.u1, NORTH.u1]]) sides.quad([[U(u1), -0.4, V(NORTH.v1)], [U(u0), -0.4, V(NORTH.v1)], [U(u0), S.h, V(NORTH.v1)], [U(u1), S.h, V(NORTH.v1)]], [0, 0, 1]);
  const joints = geo(), jw = 0.18, jy = S.h + 0.02;
  const jU = (u, v0, v1) => joints.quad([[U(u) - jw, jy, V(v0)], [U(u) + jw, jy, V(v0)], [U(u) + jw, jy, V(v1)], [U(u) - jw, jy, V(v1)]], [0, 1, 0]);
  const jV = (v, u0, u1) => joints.quad([[U(u0), jy, V(v) - jw], [U(u1), jy, V(v) - jw], [U(u1), jy, V(v) + jw], [U(u0), jy, V(v) + jw]], [0, 1, 0]);
  for (const u of JOINTS.u) {
    const inO = u > S.u0 && u < S.u1, inE = u > BIG.u0 && u < BIG.u1;
    if (inE) jU(u, BIG.v0 + 0.5, inO ? S.v1 - 0.5 : BIG.v1 - 0.5); else if (inO) jU(u, S.v0 + 0.5, S.v1 - 0.5);
    if (u > NORTH.u0 && u < NORTH.u1) {   // pas sous la mégarampe ni sous la rampe en U
      jU(u, NORTH.v0 + 0.5, MEGA.v0 - 0.5);
      if (u > HP.u0 && u < HP.u1) { jU(u, MEGA.v1 + 0.5, HP.v0 - 0.5); jU(u, HP.v1 + 0.5, NORTH.v1 - 0.5); } else jU(u, MEGA.v1 + 0.5, NORTH.v1 - 0.5);
    }
  }
  for (const v of JOINTS.v) {
    if (v >= S.v0 && v < S.v1) jV(v, S.u0 + 0.5, S.u1 - 0.5);
    else if (v > BIG.v0 && v < BIG.v1) jV(v, BIG.u0 + 0.5, BIG.u1 - 0.5);
    else if (v > NORTH.v0 && v < NORTH.v1) { if (v > MEGA.v0 && v < MEGA.v1) { jV(v, NORTH.u0 + 0.5, TOWER.u0 - 0.5); jV(v, QPDECK.u1 + 0.5, NORTH.u1 - 0.5); } else if (v > HP.v0 && v < HP.v1) { jV(v, NORTH.u0 + 0.5, HP.u0 - 0.5); jV(v, HP.u1 + 0.5, NORTH.u1 - 0.5); } else jV(v, NORTH.u0 + 0.5, NORTH.u1 - 0.5); }
  }
  // les murets et leurs cornières d'acier (dessus et face, du côté où l'on glisse) ; la funbox a les siennes
  const occL = (x, y, z) => Math.min(y - S.h, railD(x, y, z), blockD(x, y, z));
  const ledge = geo(occL);
  for (const L of [LEDGE, LEDGE2, MPAD]) ledge.box(U(L.u0), U(L.u1), S.h, L.h, V(L.v0), V(L.v1), 2);
  const coping = geo();
  const cope = (R, v, side) => {                                         // side -1 : le vide est vers -v ; +1 : vers +v
    const cu0 = U(R.u0) + 0.05, cu1 = U(R.u1) - 0.05, cv = V(v), ch = R.h;
    if (side < 0) { coping.box(cu0, cu1, ch - 0.02, ch + 0.05, cv - 0.05, cv + 1.3, 1e9); coping.box(cu0, cu1, ch - 1.5, ch + 0.05, cv - 0.05, cv + 0.02, 1e9, 't'); }
    else { coping.box(cu0, cu1, ch - 0.02, ch + 0.05, cv - 1.3, cv + 0.05, 1e9); coping.box(cu0, cu1, ch - 1.5, ch + 0.05, cv - 0.02, cv + 0.05, 1e9, 't'); }
  };
  cope(LEDGE, LEDGE.v0, -1); cope(LEDGE2, LEDGE2.v0, -1); cope(LEDGE2, LEDGE2.v1, 1); cope(FUN, FUN.v0, -1); cope(FUN, FUN.v1, 1); cope(MPAD, MPAD.v0, -1); cope(MPAD, MPAD.v1, 1);
  // les barres : les tubes, leurs poteaux et leurs platines (la rampe d'escalier suit la pente des marches)
  const rail = geo((x, y, z) => Math.min(y - S.h, railD(x, y, z) + 0.5));
  const plates = geo();
  for (const R of RDEF) {
    rail.tube(W(railAt(R, 0), -R.r), W(railAt(R, 1), -R.r), R.r, 16);
    for (const t of R.posts) {
      const q = railAt(R, t), x = U(q[0]), z = V(q[2]), g = ground(x, z);
      rail.tube([x, g, z], [x, q[1] - R.r, z], 0.36, 12, false); plates.box(x - 1.1, x + 1.1, g, g + 0.22, z - 1.1, z + 1.1);
    }
  }
  // les blocs : la plateforme et ses marches, la funbox, la pyramide, le haut de l'escalier, ses marches et son plan incliné
  const occB = (x, y, z) => Math.min(y - S.h, ledgeD(x, y, z), railD(x, y, z));
  const block = geo(occB);
  block.box(U(PLAT.u0), U(PLAT.u1), S.h, PLAT.h, V(PLAT.v0), V(PLAT.v1), 2.5, 'z');
  for (const st of STEPS) block.box(U(st.u0), U(st.u1), S.h, st.h, V(PLAT.v0), V(PLAT.v1), 2.5, 'X');
  // un plan incliné (le long de u ou de v) et ses deux joues
  const slopeQuad = Sl => {
    const y = (u, v) => slopeH(Sl, u, v), q = [[Sl.u0, Sl.v0], [Sl.u1, Sl.v0], [Sl.u1, Sl.v1], [Sl.u0, Sl.v1]].map(([u, v]) => [U(u), y(u, v), V(v)]);
    const du = Sl.ax === 'u' ? (Sl.b - Sl.a) / (Sl.u1 - Sl.u0) : 0, dv = Sl.ax === 'v' ? (Sl.b - Sl.a) / (Sl.v1 - Sl.v0) : 0;
    block.quad(q, vnorm([-du, 1, -dv]), 2.5);
    if (Sl.ax === 'u') for (const [v, n] of [[Sl.v0, -1], [Sl.v1, 1]]) block.quad([[U(Sl.u0), S.h, V(v)], [U(Sl.u1), S.h, V(v)], [U(Sl.u1), y(Sl.u1, v), V(v)], [U(Sl.u0), y(Sl.u0, v), V(v)]], [0, 0, n], 2.5);
    else for (const [u, n] of [[Sl.u0, -1], [Sl.u1, 1]]) block.quad([[U(u), S.h, V(Sl.v0)], [U(u), S.h, V(Sl.v1)], [U(u), y(u, Sl.v1), V(Sl.v1)], [U(u), y(u, Sl.v0), V(Sl.v0)]], [n, 0, 0], 2.5);
  };
  slopeQuad(SLOPES[0]);
  block.box(U(FUN.u0), U(FUN.u1), S.h, FUN.h, V(FUN.v0), V(FUN.v1), 2.5, 'xX');
  slopeQuad(SLOPES[2]); slopeQuad(SLOPES[3]);
  block.box(U(DECK.u0), U(DECK.u1), S.h, DECK.h, V(DECK.v0), V(DECK.v1), 2.5, 'Z');
  for (const st of STAIRS) block.box(U(st.u0), U(st.u1), S.h, st.h, V(st.v0), V(st.v1), 2.5, 'x');
  slopeQuad(SLOPES[4]);
  {
    const P = PYR, h0 = S.h, t = P.top, b = P.base, pu = u => U(P.u + u), pv = v => V(P.v + v), k = (P.h - h0) / (b - t);
    block.quad([[pu(-t), P.h, pv(-t)], [pu(t), P.h, pv(-t)], [pu(t), P.h, pv(t)], [pu(-t), P.h, pv(t)]], [0, 1, 0], 2.5);
    block.quad([[pu(b), h0, pv(-b)], [pu(b), h0, pv(b)], [pu(t), P.h, pv(t)], [pu(t), P.h, pv(-t)]], vnorm([k, 1, 0]), 2.5);
    block.quad([[pu(-b), h0, pv(b)], [pu(-b), h0, pv(-b)], [pu(-t), P.h, pv(-t)], [pu(-t), P.h, pv(t)]], vnorm([-k, 1, 0]), 2.5);
    block.quad([[pu(b), h0, pv(b)], [pu(-b), h0, pv(b)], [pu(-t), P.h, pv(t)], [pu(t), P.h, pv(t)]], vnorm([0, 1, k]), 2.5);
    block.quad([[pu(-b), h0, pv(-b)], [pu(b), h0, pv(-b)], [pu(t), P.h, pv(-t)], [pu(-t), P.h, pv(-t)]], vnorm([0, 1, -k]), 2.5);
  }
  // un liseré d'acier sur le nez de chaque marche et sur le bord des plateformes (côté marches)
  const nosing = geo();
  for (const st of [{ u0: PLAT.u0, h: PLAT.h }, ...STEPS]) nosing.box(U(st.u0) - 0.03, U(st.u0) + 0.6, st.h - 0.02, st.h + 0.04, V(PLAT.v0) + 0.3, V(PLAT.v1) - 0.3);
  for (const st of [{ u1: DECK.u1, h: DECK.h }, ...STAIRS]) nosing.box(U(st.u1) - 0.6, U(st.u1) + 0.03, st.h - 0.02, st.h + 0.04, V(DECK.v0) + 0.3, V(DECK.v1) - 0.3);
  // les tremplins : le plan en contreplaqué, les joues et la lèvre en acier (dir +1 : il monte vers +u ; -1 : vers -u)
  const kick = geo((x, y, z) => Math.min(y - S.h + 0.3, railD(x, y, z)));
  const kf = geo();
  const kicker = (K, dir) => {
    const kh = K.h, L = K.u1 - K.u0, ky = u => lerp(S.h, kh, dir > 0 ? (u - K.u0) / L : (K.u1 - u) / L);
    const lo = dir > 0 ? K.u0 : K.u1, hi = dir > 0 ? K.u1 : K.u0, li = hi - dir * 1.2, n = vnorm([-dir * (kh - S.h), L, 0]);
    kick.quad([[U(lo), S.h + 0.02, V(K.v0)], [U(li), ky(li), V(K.v0)], [U(li), ky(li), V(K.v1)], [U(lo), S.h + 0.02, V(K.v1)]], n, 2);
    kf.quad([[U(li), ky(li), V(K.v0)], [U(hi), kh, V(K.v0)], [U(hi), kh, V(K.v1)], [U(li), ky(li), V(K.v1)]], n);
    kf.quad([[U(hi), S.h, V(K.v0)], [U(hi), S.h, V(K.v1)], [U(hi), kh, V(K.v1)], [U(hi), kh, V(K.v0)]], [dir, 0, 0]);
    for (const [v, sd] of [[K.v0, -1], [K.v1, 1]]) kf.quad([[U(lo), S.h, V(v)], [U(hi), S.h, V(v)], [U(hi), kh, V(v)], [U(lo), S.h + 0.02, V(v)]], [0, 0, sd]);
  };
  kicker(KICK, 1); kicker(KA, 1); kicker(KB, -1);
  // la mégarampe : la piste en contreplaqué (chaque profil en fines bandes, ombrée dans ses creux), ses joues peintes,
  // la tour et son garde-corps, la bosse de réception, le haut du quarter pipe ; un tube d'acier sur la lèvre du quarter,
  // une tôle sur la crête du tremplin
  const occM = (x, y, z) => Math.min(y - S.h, megaD(x, y, z), hpD(x, y, z));
  const mega = geo(occM), megaSide = geo(), megaMetal = geo();
  const mv0 = V(MEGA.v0), mv1 = V(MEGA.v1), mcell = 6;
  const strip = (P, du, lift = 0, G = mega, v0 = mv0, v1 = mv1) => {
    const n = Math.max(1, Math.ceil((P.u1 - P.u0) / du)), m = Math.max(1, Math.ceil((v1 - v0) / mcell)), base = [];
    for (let i = 0; i <= n; i++) {
      const u = lerp(P.u0, P.u1, i / n), e = 0.05, sl = (P.y(Math.min(P.u1, u + e)) - P.y(Math.max(P.u0, u - e))) / (Math.min(P.u1, u + e) - Math.max(P.u0, u - e));
      const nn = vnorm([-sl, 1, 0]), y = P.y(u) + lift;
      base.push([]);
      for (let j = 0; j <= m; j++) base[i].push(G.v([U(u), y, lerp(v0, v1, j / m)], nn));
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = base[i][j], b = base[i + 1][j], c = base[i + 1][j + 1], d = base[i][j + 1]; G.tri(a, b, c); G.tri(a, c, d); }
    if (G !== mega) return;
    for (const [v, sd] of [[v0, -1], [v1, 1]]) for (let i = 0; i < n; i++) {
      const ua = lerp(P.u0, P.u1, i / n), ub = lerp(P.u0, P.u1, (i + 1) / n);
      megaSide.quad([[U(ua), S.h, v], [U(ub), S.h, v], [U(ub), P.y(ub), v], [U(ua), P.y(ua), v]], [0, 0, sd]);
    }
  };
  for (const P of PROFILES) strip(P, P.qp ? 1 : 2);
  const flat = (R, top = true) => {
    if (top) mega.quad([[U(R.u0), R.h, V(R.v0)], [U(R.u1), R.h, V(R.v0)], [U(R.u1), R.h, V(R.v1)], [U(R.u0), R.h, V(R.v1)]], [0, 1, 0], mcell);
    for (const [v, sd] of [[V(R.v0), -1], [V(R.v1), 1]]) megaSide.quad([[U(R.u0), S.h, v], [U(R.u1), S.h, v], [U(R.u1), R.h, v], [U(R.u0), R.h, v]], [0, 0, sd]);
  };
  flat(TOWER); flat(KNOLL); flat(QPDECK);
  megaSide.quad([[U(TOWER.u0), S.h, mv1], [U(TOWER.u0), S.h, mv0], [U(TOWER.u0), TOWER.h, mv0], [U(TOWER.u0), TOWER.h, mv1]], [-1, 0, 0]);
  megaSide.quad([[U(QPDECK.u1), S.h, mv0], [U(QPDECK.u1), S.h, mv1], [U(QPDECK.u1), QPDECK.h, mv1], [U(QPDECK.u1), QPDECK.h, mv0]], [1, 0, 0]);
  for (const R of TOWER_RIM) megaMetal.box(U(R.u0), U(R.u1), TOWER.h, R.h, V(R.v0), V(R.v1));
  megaMetal.tube([U(QP.u1) + 0.15, QP.top - 0.45, mv0], [U(QP.u1) + 0.15, QP.top - 0.45, mv1], 0.62, 16);
  strip({ u0: -133, u1: -127, y: u => profAt(u, MEGA.v0 + 1).y(u) }, 0.5, 0.05, megaMetal, mv0 + 0.4, mv1 - 0.4);
  strip({ u0: -300.5, u1: -297, y: u => u < -300 ? TOWER.h : PROFILES[0].y(u) }, 0.5, 0.05, megaMetal, mv0 + 3, mv1 - 3);
  // la rampe en U : ses deux courbes et leurs joues, le fond plat, les deux plateformes, les tubes d'acier des lèvres
  {
    const hv0 = V(HP.v0), hv1 = V(HP.v1);
    for (const P of HP_PROFILES) strip(P, 0.7, 0, mega, hv0, hv1);
    mega.quad([[U(HP.a), S.h + 0.06, hv0], [U(HP.b), S.h + 0.06, hv0], [U(HP.b), S.h + 0.06, hv1], [U(HP.a), S.h + 0.06, hv1]], [0, 1, 0], mcell);
    for (const D of HP_DECKS) flat(D);
    megaSide.quad([[U(HP.u0), S.h, hv1], [U(HP.u0), S.h, hv0], [U(HP.u0), HP.top, hv0], [U(HP.u0), HP.top, hv1]], [-1, 0, 0]);
    megaSide.quad([[U(HP.u1), S.h, hv0], [U(HP.u1), S.h, hv1], [U(HP.u1), HP.top, hv1], [U(HP.u1), HP.top, hv0]], [1, 0, 0]);
    megaMetal.tube([U(HP.uL) - 0.15, HP.top - 0.45, hv0], [U(HP.uL) - 0.15, HP.top - 0.45, hv1], 0.62, 16);
    megaMetal.tube([U(HP.uR) + 0.15, HP.top - 0.45, hv0], [U(HP.uR) + 0.15, HP.top - 0.45, hv1], 0.62, 16);
    // un garde-corps au fond de chaque plateforme
    for (const [u0, u1] of [[HP.u0, HP.u0 + 1.2], [HP.u1 - 1.2, HP.u1]]) megaMetal.box(U(u0), U(u1), HP.top, HP.top + 3.5, hv0, hv1);
  }
  // des montants sous les joues (l'échafaudage, d'un côté à l'autre)
  for (let u = -290; u <= 290; u += 20) {
    const h = megaH(u); if (h < 3) continue;
    for (const v of [mv0 - 0.35, mv1 + 0.35]) megaMetal.box(U(u) - 0.5, U(u) + 0.5, S.h, h - 0.3, v - 0.35, v + 0.35);
  }
  return {
    slab: slab.done({ color: PAL.concrete, pattern: 13 }), slabSides: sides.done({ color: PAL.concrete2, pattern: 13 }), joints: joints.done({ color: PAL.joint }),
    ledge: ledge.done({ color: PAL.concrete2, pattern: 13 }), coping: coping.done({ color: PAL.coping, gloss: 0.75 }),
    rail: rail.done({ color: PAL.rail, gloss: 0.5 }), plates: plates.done({ color: PAL.lip, gloss: 0.6 }),
    block: block.done({ color: PAL.concrete2, pattern: 13 }), nosing: nosing.done({ color: PAL.coping, gloss: 0.7 }),
    kicker: kick.done({ color: PAL.ply, pattern: 4 }), kickFrame: kf.done({ color: PAL.lip, gloss: 0.7 }),
    mega: mega.done({ color: PAL.ply, pattern: 4 }), megaSide: megaSide.done({ color: PAL.megaSide }), megaMetal: megaMetal.done({ color: PAL.lip, gloss: 0.7 }),
  };
}
function buildSkateProps() {
  const D = deckMeshes(), W = wheelMeshes();
  const trucks = meshSDF(truckSdf, [-BD.WB - 1.4, 0.3, -3.1], [BD.WB + 1.4, BD.deck, 3.1], 0.1);
  const bush = meshSDF(bushSdf, [-BD.WB - 1.2, 0.9, -0.7], [BD.WB + 1.2, BD.deck - 0.2, 0.7], 0.1);
  // les roulements rejoignent les trucks (même métal)
  const merge = (a, b) => { const n = a.pos.length / 3; return { pos: new Float32Array([...a.pos, ...b.pos]), nrm: new Float32Array([...a.nrm, ...b.nrm]), ao: new Float32Array([...a.ao, ...b.ao]), idx: new Uint32Array([...a.idx, ...Array.from(b.idx, i => i + n)]) }; };
  return {
    // la planche
    grip: { ...D.grip, color: PAL.grip, gloss: 0 }, art: { ...D.art, color: PAL.art, gloss: 0.45 }, edge: { ...D.edge, color: PAL.deck, gloss: 0.25 },
    artPaw: { ...D.paws, color: PAL.artPaw, gloss: 0.45 },
    trucks: { ...merge(trucks, W.hubs), color: PAL.truck, gloss: 0.8 }, bush: { ...bush, color: PAL.bush, gloss: 0.3 },
    wheels: { ...W.wheels, color: PAL.wheel, gloss: 0.35 },
    // le skatepark
    ...parkMeshes(),
  };
}
// pour les jouets (ils rebondissent dessus) et le choix des places de jeu : les blocs du skatepark (terrain : les
// promeneurs, eux, suivent la hauteur exacte du sol avec skateGround : on monte les marches et le plan incliné en marchant,
// on bute contre le muret et la plateforme, on saute dessus). La barre et ses poteaux sont de vrais obstacles pour tous.
function skateSolids() {
  const out = [], sol = (u0, u1, v0, v1, h, extra = {}) => out.push({ x: C.x + (u0 + u1) / 2, z: C.z + (v0 + v1) / 2, w: (u1 - u0) / 2, d: (v1 - v0) / 2, h, skate: true, terrain: true, ...extra });
  const solR = (R, h) => sol(R.u0, R.u1, R.v0, R.v1, h);
  solR(LEDGE, LEDGE.h); solR(LEDGE2, LEDGE2.h);
  sol(STEPS[2].u0, PLAT.u1, PLAT.v0, PLAT.v1, PLAT.h);
  solR(BANK, (SLAB.h + PLAT.h) / 2);
  for (const K of [KICK, KA, KB]) solR(K, K.h * 0.7);
  solR(FUN, FUN.h); solR(FUNW, (SLAB.h + FUN.h) / 2); solR(FUNE, (SLAB.h + FUN.h) / 2);
  sol(PYR.u - PYR.top, PYR.u + PYR.top, PYR.v - PYR.top, PYR.v + PYR.top, PYR.h);
  sol(PYR.u - PYR.base, PYR.u + PYR.base, PYR.v - PYR.base, PYR.v + PYR.base, (SLAB.h + PYR.h) / 2);
  solR(DECK, DECK.h); for (const st of STAIRS) solR(st, st.h); solR(DRAMP, (SLAB.h + DECK.h) / 2);
  // les barres et leurs poteaux : de vrais obstacles pour tous (la rampe d'escalier, en trois tronçons de hauteur décroissante)
  // (une barre en pente ou en biais : en tronçons courts, de la hauteur de leur bout le plus haut)
  for (const R of RDEF) {
    for (const t of R.posts) { const q = railAt(R, t); sol(q[0] - 0.5, q[0] + 0.5, q[2] - 0.5, q[2] + 0.5, q[1], { terrain: false }); }
    const L = Math.hypot(R.b[0] - R.a[0], R.b[1] - R.a[1]), n = R.y0 === R.y1 && (R.a[0] === R.b[0] || R.a[1] === R.b[1]) ? 1 : R.a[1] === R.b[1] && R.y0 !== R.y1 ? 3 : Math.ceil(L / 5);
    for (let i = 0; i < n; i++) {
      const p = railAt(R, i / n), q = railAt(R, (i + 1) / n);
      out.push({ x: C.x + (p[0] + q[0]) / 2, z: C.z + (p[2] + q[2]) / 2, w: Math.abs(q[0] - p[0]) / 2 + R.r + 0.3, d: Math.abs(q[2] - p[2]) / 2 + R.r + 0.3, h: Math.max(p[1], q[1]), skate: true });
    }
  }
  // le manual pad et la mégarampe (pour les jouets qui roulent : des blocs ; les promeneurs suivent skateGround)
  solR(MPAD, MPAD.h);
  for (let u = TOWER.u0; u < QPDECK.u1; u += 10) sol(u, Math.min(u + 10, QPDECK.u1), MEGA.v0, MEGA.v1, megaH(u + 5));
  for (let u = HP.u0; u < HP.u1; u += 6) { const h = hpH(u + 3); if (h > 1.5) sol(u, Math.min(u + 6, HP.u1), HP.v0, HP.v1, h); }
  return out;
}
const SKATE_SOLIDS = skateSolids();
const SKATE_AREA = { x0: C.x + NORTH.u0, x1: C.x + NORTH.u1, z0: C.z + NORTH.v0, z1: C.z + SLAB.v1 };
const SKATE_NEAR = { x0: C.x + BIG.u0, x1: C.x + BIG.u1, z0: C.z + BIG.v0 - 250, z1: C.z + SLAB.v1 };   // pour l'ombre fixe du jardin (sa résolution)
const SKATE_START = { x: C.x + START.u, z: C.z + START.v, yaw: START.yaw };

export { createSkate, buildSkateProps, SKATE_SOLIDS, SKATE_AREA, SKATE_NEAR, SKATE_START, TRICKS, BD as SKATE_BOARD, ground as skateGround, inPark };
