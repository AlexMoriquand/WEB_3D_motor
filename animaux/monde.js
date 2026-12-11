// Point d'entrée : WebGL, interface, caméra orbitale et boucle d'affichage.
import { nextFrame, clamp, lerp, vnorm, vcross, vdot, vadd, vsub, vscale, rotX, rotY, rotZ, m3mul, m3v, m3t, rotFromTo, m4persp, m4ortho, m4look, m4mul, m4pt, m4dir, packBones } from '../moteur/maths.js?v=3a843b11ee';
import * as CAT_SHAPE from './chat/forme.js?v=3a843b11ee';
import * as AUSSIE_SHAPE from './berger/forme.js?v=3a843b11ee';
import { C as CALICO, shadeVertex as shadeCalico } from './chat/robe.js?v=3a843b11ee';
import { C as RED, shadeVertex as shadeRed } from './chat/robe-roux.js?v=3a843b11ee';
import { C as AUSSIE_COAT, shadeVertex as shadeAussie } from './berger/robe.js?v=3a843b11ee';
import { pose, strideLength, CAT_GAIT, AUSSIE_GAIT } from '../moteur/allures.js?v=3a843b11ee';
import { createAnimator } from '../moteur/animateur.js?v=3a843b11ee';
import { createToon, unsqM } from '../moteur/dessin-anime.js?v=3a843b11ee';
import { JAW as JAW_B } from '../moteur/quadrupede.js?v=3a843b11ee';
import { HEAD as B_HEAD, THORAX as B_THORAX, LUMBAR as B_LUMBAR, PELVIS as B_PELVIS } from '../moteur/quadrupede.js?v=3a843b11ee';
import { CAT_RIG, CAT_SIZE } from './chat/squelette.js?v=3a843b11ee';
import { boneGeometry, sphereGeometry, skeletonOf, bakeSkeleton } from '../moteur/vue-squelette.js?v=3a843b11ee';
import { AUSSIE_RIG, AUSSIE_SPEC } from './berger/squelette.js?v=3a843b11ee';
import { wallBetween } from './decor/formes.js?v=3a843b11ee';
import { CORNER_SOLIDS, ROOM_LIGHTS, PAL as CORNER_PAL, toW, toL, dirW, buildCorner, buildFlame, buildKibble, GAMELLES, EAUX, tube, SUNSET, CANDLES, inRoom, ROOM, CORNER } from './decor/salon.js?v=3a843b11ee';
import { buildGarden, TREES, TREE_SHAPES, GARDEN_SOLIDS, GARDEN_COLORS, pathDist, HALF as PATH_HALF } from './decor/jardin.js?v=3a843b11ee';
import { createCrow } from './scenes/corneille.js?v=3a843b11ee';
import { createRepas } from './scenes/repas.js?v=3a843b11ee';
import { buildPompom, TOY, PLAY_AT, PERCHES } from './decor/arbre.js?v=3a843b11ee';
import { createLitiere, buildLitterProps, LITTER_PAL, SCOOP, SCOOP_REST } from './scenes/litiere.js?v=3a843b11ee';
import { buildArtCanvas } from './decor/tableaux.js?v=3a843b11ee';
import { createActivites, POTENCE, POTENCE_SOLIDS, LEASH_LEN } from './scenes/activites.js?v=3a843b11ee';
import { createJeux, playPose, hopTo } from './scenes/arbre-a-chat.js?v=3a843b11ee';
import { createZoomies } from './scenes/zoomies.js?v=3a843b11ee';
import { createBetises } from './scenes/betises.js?v=3a843b11ee';
import { MILIEU, MILIEU_RUG_R } from './decor/milieu.js?v=3a843b11ee';
import { createFauteuils } from './scenes/fauteuils.js?v=3a843b11ee';
import { createJouer } from './scenes/jouer.js?v=3a843b11ee';
import { createHabitudes } from './scenes/habitudes.js?v=3a843b11ee';
import { TONGUES, tongueGeometry, shapeTongue } from '../moteur/langue.js?v=3a843b11ee';
import { collideBall } from './decor/contacts.js?v=3a843b11ee';
import { VIEW_VS, VIEW_FS } from './decor/paris.js?v=3a843b11ee';
import { legBone } from '../moteur/quadrupede.js?v=3a843b11ee';
import { createHuman } from './humain/humain.js?v=3a843b11ee';
import { EYE_H, HEAD_C_H } from './humain/corps.js?v=3a843b11ee';
import { steerHuman } from './humain/physique.js?v=3a843b11ee';
// tout ce sur quoi les personnages peuvent buter ou se poser : le salon, le jardin, la potence de la corneille
// (une extension, comme le jeu, y ajoute les siens : agrès, skatepark… ; les blocs « terrain » ne servent qu'aux jouets,
// les personnages y suivent la hauteur exacte du sol, voir relief())
const SOLIDS = [...CORNER_SOLIDS, ...GARDEN_SOLIDS, ...POTENCE_SOLIDS];   // tout ce sur quoi les personnages peuvent buter ou se poser (et le portique du punching-ball)
import { buildCreature, reshade } from '../moteur/creature.js?v=3a843b11ee';
import { buildKitten } from './chat/maillage.js?v=3a843b11ee';
import { JOBS } from '../moteur/sdf.js?v=3a843b11ee';
import * as CONSTRUCTION from './construction.js?v=3a843b11ee';
import { createMusique } from '../moteur/son.js?v=3a843b11ee';
import { createPhoto } from '../moteur/photo.js?v=3a843b11ee';
import { eyeData, strandTexture, groundAO } from '../moteur/details.js?v=3a843b11ee';
import { buildWhiskers, AO_RECT } from './chat/moustaches.js?v=3a843b11ee';
import { FUR_VS, FUR_FS, VOID_FS, GROUND_VS, GROUND_FS, EYE_VS, EYE_FS, WHISK_VS, WHISK_FS } from '../moteur/shaders.js?v=3a843b11ee';

const $ = s => document.querySelector(s);
let canvas = null, loader = null, gl = null;           // la page : remplis au lancement (l'interface est écrite d'abord)
// téléphone ou tablette : moins de pixels, moins de couches de poils, des cartes d'ombres plus petites (l'image reste fluide)
// le décor se dessine avec un shader sans « discard » (les GPU des téléphones éliminent alors bien mieux ce qui est caché) ;
// seuls les arbres, qui s'effacent devant le personnage, gardent la version qui découpe
const GROUND_FS_SOLID = GROUND_FS.replace(/  if\(uCut\.z>0\.0\|\|uNearCut>0\.0\)\{[\s\S]*?discard;\n  \}\n/, '');
const LOW = matchMedia('(pointer:coarse)').matches || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Rendu ---------- */
const report = p => { $('#loader-bar').style.width = Math.round(p * 100) + '%'; };
const fail = msg => { loader.hidden = false; loader.classList.add('err'); $('#loader-txt').textContent = msg; };

const NO_WEBGL = "Ce navigateur n'active pas WebGL 2 : le chaton ne peut pas s'afficher ici. Essaie avec Chrome, Edge ou Firefox à jour.";

function program(vs, fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}
// la boîte b (xmin, ymin, zmin, xmax, ymax, zmax) est-elle (au moins en partie) dans le champ de la matrice M ?
function visible(b, M) {
  let o0 = 0, o1 = 0, o2 = 0, o3 = 0, o4 = 0, o5 = 0;
  for (let c = 0; c < 8; c++) {
    const x = c & 1 ? b[3] : b[0], y = c & 2 ? b[4] : b[1], z = c & 4 ? b[5] : b[2];
    const X = M[0] * x + M[4] * y + M[8] * z + M[12], Y = M[1] * x + M[5] * y + M[9] * z + M[13], Z = M[2] * x + M[6] * y + M[10] * z + M[14], W = M[3] * x + M[7] * y + M[11] * z + M[15];
    if (X < -W) o0++; if (X > W) o1++; if (Y < -W) o2++; if (Y > W) o3++; if (Z < -W) o4++; if (Z > W) o5++;
  }
  return o0 < 8 && o1 < 8 && o2 < 8 && o3 < 8 && o4 < 8 && o5 < 8;
}
function vao(attrs, idx) {
  const v = gl.createVertexArray(); gl.bindVertexArray(v);
  attrs.forEach(([data, size, type, norm], loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, !!norm, 0, 0); });
  if (idx) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); }
  gl.bindVertexArray(null); return v;
}

const state = {
  cat: 'calico', shells: LOW ? 12 : 32, auto: true,
  furLen: 1, fur: true, bones: false,
  anim: !reduced, rot: false, freeCam: false, crow: false,
};
const HOME = { az: 150 * Math.PI / 180, el: 9 * Math.PI / 180, dist: 62 };
const cam = { az: HOME.az, el: HOME.el, dist: HOME.dist, vaz: 0, vel: 0 };
const LIGHT = vnorm([0.735, 1.0, -0.272]);
// monde : étendue où l'on peut aller (le jardin et son chemin compris), réglages des allures et du saut.
// La gravité est proche de celle d'un corps réel à cette échelle : des sauts vifs, une retombée franche ;
// les vitesses d'appel (jump) sont réglées pour garder la même hauteur de saut. Le pompon, freiné par l'air, a la sienne.
const ARENA = 1200;
const WALK = 36, RUN = 120, JUMP = 74, GRAVITY = 250, TOY_GRAVITY = 88, BODY_R = 6, PREP = 0.1;     // PREP : temps d'élan (anticipation à la Pixar : il se ramasse franchement avant de décoller)
const lin = c => c.map(v => Math.pow(v, 2.2));                                  // couleur d'écran -> couleur pour les calculs de lumière
// décor : ciel bleu clair, pelouse verte
const S = { bg: [0.75, 0.89, 0.97], grass: [0.36, 0.62, 0.24], light: [0.86, 0.82, 0.74], sky: [0.46, 0.50, 0.56], ground: [0.30, 0.37, 0.24] };

// Les deux animaux : réglages propres à chaque espèce.
// target : point visé par la caméra (au-dessus de l'origine), bodyR : rayon de collision,
// irises : couleurs de chaque œil (+z puis -z), split : secteur d'une autre couleur dans un œil (ou null), pupille,
// density : finesse des brins, droop : combien le poil retombe sous son poids, discs : avant, arrière et rayon du corps (contact entre animaux).
const CAT_IRIS = [[0.50, 0.56, 0.16], [0.16, 0.27, 0.08]];
const SPECIES = {
  cat: { size: CAT_SIZE, walk: WALK * CAT_SIZE, run: RUN * CAT_SIZE, jump: JUMP, bodyR: BODY_R * CAT_SIZE, head: 18 * CAT_SIZE, target: [-2.2 * CAT_SIZE, 9.2 * CAT_SIZE], gait: CAT_GAIT, shape: CAT_SHAPE, irises: [CAT_IRIS, CAT_IRIS], split: [null, null], pupil: [0.47, 0.63], density: 16, droop: 0.24, discs: [6 * CAT_SIZE, -4 * CAT_SIZE, 5.2 * CAT_SIZE],
    rig: CAT_RIG, skel: { scale: 1, colUp: 1.2, sp: 1, caudal: 22, claws: 'cat', manUp: 1.0, chest: [2.2, 9.6, 4.6, 3.9, 3.7], skull: [-0.4, 0.35, 2.55, 2.2, 2.4], muzzle: [1.6, -1.1, 4.3, -1.4, 0.8], jaw: [0.2, -2.1, 3.7, -2.75, 0.5], jawHinge: [-0.4, -1.8], fang: 0.75 } },
  // le berger australien bleu merle : un œil noisette avec un éclat bleu, l'autre bleu glacier
  dog: { size: 1, walk: 46, run: 140, jump: 82, bodyR: 9.5, head: 30, target: [-1.0, 17.0], gait: AUSSIE_GAIT, shape: AUSSIE_SHAPE, irises: [AUSSIE_COAT.irisBrown, AUSSIE_COAT.irisBlue], split: [{ col: AUSSIE_COAT.irisBlue[0], at: -1.25, half: 0.8, k: 0.95 }, null], pupil: AUSSIE_COAT.pupil, density: 14, droop: 0.36, roan: 1, discs: [8, -6, 7.6, 17, 4.4],
    rig: AUSSIE_RIG, skel: { scale: 1.5, colUp: 0.4, sp: 1.2, caudal: 20, manUp: 0.4, chest: [3.6, 15.8, 6.6, 5.0, 3.9], skull: [-0.7, 0.4, 2.55, 1.85, 1.8], muzzle: [1.7, -0.55, 5.4, -0.95, 0.75], jaw: [0.0, -1.9, 4.5, -2.35, 0.45], jawHinge: [-0.2, -1.5], fang: 0.65 } },
};
const DOG_AO_RECT = [-27, -12, 56, 24];
const NO_SPLIT = [0, 0, 0];
// les yeux de l'humain : paupières couleur de peau, liseré des cils sombre, iris noisette (linéaire)
const HUMAN_LID = [0.93, 0.72, 0.58].map(v => Math.pow(v, 2.2)), HUMAN_LASH = [0.05, 0.03, 0.02], HUMAN_IRIS = [[0.36, 0.22, 0.09], [0.10, 0.05, 0.02]];
// Salon au coucher du soleil : lumière ambiante du soir (venue d'en bas : le sol éclairé ; d'en haut : le ciel mauve),
// part du jour de dehors qui reste à l'intérieur
const DUSK = { ambLo: [0.34, 0.24, 0.20], ambHi: [0.36, 0.31, 0.46], dayIn: 0.12 };
const FAR_RECT = [1e5, 1e5, 1, 1];                     // ombre de contact hors champ (vue squelette)
const BONE_PACK = new Float32Array(40 * 12);           // os des animaux, rangés pour le shader (mat3x4)

// un ouvrier (Web Worker) : il construit sa part des maillages pendant que le jeu fait le reste ; null s'il échoue
function runWorker(msg, timeout = 120000) {
  return new Promise(res => {
    let w;
    try { w = new Worker(new URL('../moteur/ouvrier.js?v=3a843b11ee', import.meta.url), { type: 'module' }); } catch (e) { res(null); return; }
    const done = v => { clearTimeout(tm); w.terminate(); res(v); };
    const tm = setTimeout(() => done(null), timeout);
    w.onmessage = e => { if (!e.data.ok) console.warn('ouvrier :', e.data.err); done(e.data.ok ? e.data.res : null); };
    w.onerror = e => { if (e.preventDefault) e.preventDefault(); done(null); };
    w.postMessage(msg);
  });
}

async function main(EXT) {
  report(0.02); await nextFrame();
  // Tout se construit en même temps : le salon, le jardin et les accessoires sont partagés entre plusieurs ouvriers,
  // le chat et le berger ont chacun le leur, et pendant ce temps le jeu prépare l'humain, les moustaches, les ombres.
  // (si un ouvrier ne peut pas démarrer, sa part est simplement construite ici, comme avant)
  const K = clamp((navigator.hardwareConcurrency || 4) - 1, 2, 6);
  let left = K + 2;
  const tick = p => p.then(v => { left--; report(0.2 + 0.78 * (1 - left / (K + 2))); return v; });
  // le décor : les modules de construction, toujours dans le même ordre (celui des animaux, puis ceux des extensions)
  const MODS = [new URL('./construction.js?v=3a843b11ee', import.meta.url).href, ...EXT.map(E => E.construction)];
  const decorP = Promise.all(Array.from({ length: K }, (_, k) => tick(runWorker({ kind: 'decor', mods: MODS, k, K }))));
  const catP = tick(runWorker({ kind: 'appel', mod: MODS[0], fn: 'chat' })), dogP = tick(runWorker({ kind: 'appel', mod: MODS[0], fn: 'berger' }));
  const strand = strandTexture();
  report(0.04); $('#loader-txt').textContent = "Modelage de l'humain"; await nextFrame();
  // l'humain (src/human/) : un mannequin gris, à droite du départ, tourné vers le chat
  const human = await createHuman(gl, { x: 70, z: 34, yaw: Math.atan2(34, -70) });
  const whiskers = buildWhiskers();
  const gaoCat = groundAO(CAT_SHAPE.sdf, AO_RECT), gaoDog = groundAO(AUSSIE_SHAPE.sdf, DOG_AO_RECT);
  report(Math.max(0.2, 0.2 + 0.78 * (1 - left / (K + 2)))); $('#loader-txt').textContent = 'Modelage des animaux, du salon et du jardin'; await nextFrame();
  const Kcalico = (await catP) || await buildKitten(p => report(0.3 + p * 0.2), shadeCalico);
  const Kdog = (await dogP) || await buildCreature(p => report(0.5 + p * 0.2), { sdf: AUSSIE_SHAPE.sdf, grad: AUSSIE_SHAPE.grad, shade: shadeAussie, skin: AUSSIE_RIG.skinWeights, box: AUSSIE_SHAPE.BOX, cell: 0.2, smooth: 6 });
  // le décor : on reprend les maillages des ouvriers, dans l'ordre (ceux qui manquent sont calculés ici)
  const replay = [];
  for (const r of await decorP) if (r) for (const n in r) replay[n] = r[n];
  $('#loader-txt').textContent = 'Aménagement du salon et du jardin'; await nextFrame();
  JOBS.n = 0; JOBS.replay = replay;
  const decor = Object.assign({}, ...[CONSTRUCTION, ...EXT.map(E => E.decor)].map(m => m.construireDecor()));
  JOBS.replay = null; JOBS.n = 0;
  const gardenParts = decor.garden, cornerParts = decor.corner, flameMesh = decor.flame, pomMesh = decor.pom;
  const kibbleParts = decor.kibble, litterProps = decor.litter, actProps = decor.act, crowParts = decor.crow;
  report(1); await nextFrame();

  const pFur = program(FUR_VS, FUR_FS), pShadow = program(FUR_VS, VOID_FS), pGround = program(GROUND_VS, GROUND_FS_SOLID), pGroundCut = program(GROUND_VS, GROUND_FS), pEye = program(EYE_VS, EYE_FS), pWhisk = program(WHISK_VS, WHISK_FS), pBoxShadow = program(GROUND_VS, VOID_FS), pView = program(VIEW_VS, VIEW_FS);
  const makeKittenVAO = mesh => vao([[mesh.pos, 3, gl.FLOAT], [mesh.nrm, 3, gl.FLOAT], [mesh.col, 4, gl.UNSIGNED_BYTE, 1], [mesh.fur, 4, gl.FLOAT], [mesh.wts, 4, gl.UNSIGNED_BYTE, 1], [mesh.bIdx, 4, gl.UNSIGNED_BYTE, 0], [mesh.bW, 4, gl.UNSIGNED_BYTE, 1]], mesh.idx);
  const vCalico = makeKittenVAO(Kcalico), vDog = makeKittenVAO(Kdog);
  // le chat roux : la même forme, repeinte seulement quand on le choisit
  let Kred = null, vRed = null;
  const redCat = () => { if (!Kred) { Kred = reshade(Kcalico, CAT_SHAPE.sdf, CAT_SHAPE.grad, shadeRed); vRed = makeKittenVAO(Kred); } };
  const vWhisk = vao([[whiskers.pos, 3, gl.FLOAT], [whiskers.tan, 3, gl.FLOAT], [whiskers.su, 2, gl.FLOAT]], whiskers.idx);
  // globe oculaire : sphère unité
  const sp = [], si = [], SU = 40, SV = 28;
  for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) { const th = j / SV * Math.PI, ph = i / SU * 2 * Math.PI; sp.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
  for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) { const a = j * (SU + 1) + i, b = a + SU + 1; si.push(a, a + 1, b, a + 1, b + 1, b); }
  const vEye = vao([[new Float32Array(sp), 3, gl.FLOAT]], new Uint16Array(si));
  // pelouse (très grande, elle se fond dans le ciel au loin) et bloc à franchir
  const boxMesh = (x0, x1, y0, y1, z0, z1) => {
    const p = [], n = [], ix = [];
    const face = (a, b, c, d, nn) => { const s = p.length / 3; p.push(...a, ...b, ...c, ...d); n.push(...nn, ...nn, ...nn, ...nn); ix.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    face([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]);
    face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]);
    face([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]);
    face([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]);
    face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]);
    return { v: vao([[new Float32Array(p), 3, gl.FLOAT], [new Float32Array(n), 3, gl.FLOAT]], new Uint16Array(ix)), n: ix.length };
  };
  const lawn = boxMesh(-2400, 2400, -2, 0, -2400, 2400);
  gl.vertexAttrib1f(2, 1);                                   // les objets sans occlusion ambiante (boîtes, pelouse) valent 1
  // textures
  const tStrand = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tStrand);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG8, strand.S, strand.S, strand.S, 0, gl.RG, gl.UNSIGNED_BYTE, strand.data);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const SM = LOW ? 1024 : 2048, tShadow = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tShadow);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tShadow, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  // carte d'ombres du soleil couchant (salon) : le décor fixe y est dessiné une fois, puis recopié à chaque image
  // avant d'y ajouter ce qui bouge (animaux, prise, câble, lettres, pompon)
  const depthTex = unit => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SM, SM, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { t, f };
  };
  const sunMap = depthTex(4), sunStatic = depthTex(5);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, sunMap.t);
  // vue depuis le soleil couchant, cadrée sur la pièce (et le garde-corps dehors)
  const sunVPw = (() => {
    const c = toW(0, ROOM.h / 2, (ROOM.z0 + ROOM.z1) / 2), eye = vadd(c, vscale(SUNSET.dir, 600)), V = m4look(eye, c, [0, 1, 0]);
    let l = 1e9, r = -1e9, b = 1e9, tp = -1e9, n = 1e9, f = -1e9;
    for (const x of [ROOM.x0 - 6, ROOM.x1 + 6]) for (const y of [-2, ROOM.h + 2]) for (const z of [ROOM.z0 - 2, ROOM.z1 + 16]) {
      const q = m4pt(V, toW(x, y, z)); l = Math.min(l, q[0]); r = Math.max(r, q[0]); b = Math.min(b, q[1]); tp = Math.max(tp, q[1]); n = Math.min(n, -q[2]); f = Math.max(f, -q[2]);
    }
    return m4mul(m4ortho(l, r, b, tp, n - 5, f + 5), V);
  })();
  const aoTex = (unit, g) => {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, g.W, g.H, 0, gl.RED, gl.UNSIGNED_BYTE, g.data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  aoTex(2, gaoCat); aoTex(3, gaoDog);
  // les tableaux et le tapis persan : la grande toile peinte au démarrage (world/tableaux.js), sur l'unité 7
  {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildArtCanvas());
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  }
  const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1], ZERO3 = [0, 0, 0];
  const m4fromRt = (R, t) => new Float32Array([R[0], R[3], R[6], 0, R[1], R[4], R[7], 0, R[2], R[5], R[8], 0, t[0], t[1], t[2], 1]);
  const m4scale = k => new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]);
  const toLin = c => c.map(v => Math.pow(v, 2.2));

  /* ---- le salon : murs, porte-fenêtre, cheminée, fauteuils, plantes, arbre à chat, gamelles ---- */
  const I4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const NO_CUT = new Float32Array(4);                        // aucun arbre effacé
  const meshVAO = m => ({ v: vao([[m.pos, 3, gl.FLOAT], [m.nrm, 3, gl.FLOAT], [m.ao, 1, gl.FLOAT]], m.idx), n: m.idx.length });
  // boîte englobante (monde) d'un maillage, et test « au moins un coin dans le champ » : on ne dessine pas ce qu'on ne voit pas
  const bbox = p => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = 0; i < p.length; i += 3) for (let k = 0; k < 3; k++) { const v = p[i + k]; if (v < b[k]) b[k] = v; if (v > b[3 + k]) b[3 + k] = v; } return b; };
  const cornerAll = cornerParts.map(m => ({ ...meshVAO(m), bb: bbox(m.pos), name: m.name, col: lin(m.color), emit: m.emit ? lin(m.emit) : null, gloss: m.glass ? 1.0 : (m.gloss || 0), fabric: m.fabric ? 1 : 0, pattern: m.pattern || 0, twoSided: !!m.twoSided || !!m.glass, noShadow: !!m.glass || !!m.view || !!m.ceiling, view: !!m.view, glass: !!m.glass, outer: !!m.outer, ceiling: !!m.ceiling, velvet: m.velvet ? 1 : 0, mirror: m.mirror ? 1 : 0, art: m.art || null }));
  const corner = cornerAll.filter(m => !m.view && !m.glass), viewQuad = cornerAll.find(m => m.view), glassParts = cornerAll.filter(m => m.glass);
  // monde -> repère du salon (rotation seule), pour la vue par la fenêtre
  const TO_L = (() => { const a = toL(CORNER.x + 1, 0, CORNER.z), b = toL(CORNER.x, 1, CORNER.z), c = toL(CORNER.x, 0, CORNER.z + 1); return new Float32Array([a[0], a[1], a[2], b[0], b[1] - 0, b[2], c[0], c[1], c[2]]); })();
  const GLASS_COL = [0.02, 0.02, 0.03];
  const VIEW = { eye: toW(70, 55, -80), k: 0.8, off: 0 };   // spectateur fixe de la vue (voir render/paris.js)
  const flame = meshVAO(flameMesh), FLAME_COL = lin([1.0, 0.66, 0.28]);
  const pompom = { ...meshVAO(pomMesh), col: lin(pomMesh.color) };
  // les tas de croquettes : ils descendent dans la gamelle à mesure que l'animal mange
  const kibble = Object.fromEntries(['cat', 'dog'].map(k => [k, { ...meshVAO(kibbleParts[k]), col: lin(kibbleParts[k].color) }]));
  // tubes recalculés à chaque image (élastiques, canne) : mêmes sommets, positions mises à jour
  const dynTube = (pts, r, sides, col) => {
    const buf = tube(pts, r, sides), T = { col, n: buf.idx.length, buf, r, sides, vbo: [gl.createBuffer(), gl.createBuffer(), gl.createBuffer()] };
    T.v = gl.createVertexArray(); gl.bindVertexArray(T.v);
    [[buf.pos, 3], [buf.nrm, 3], [buf.ao, 1]].forEach(([d, size], loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, T.vbo[loc]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, buf.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    T.set = q => {
      tube(q, T.r, T.sides, T.buf);
      gl.bindBuffer(gl.ARRAY_BUFFER, T.vbo[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, T.buf.pos);
      gl.bindBuffer(gl.ARRAY_BUFFER, T.vbo[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, T.buf.nrm);
    };
    return T;
  };
  // élastique d'un pompon : de son attache au pompon
  const cordPts = (toy, n = 8) => { const a = toy.anchor, p = toy.p, pts = []; for (let i = 0; i <= n; i++) { const u = i / n; pts.push([lerp(a[0], p[0], u), lerp(a[1], p[1] + toy.r * 0.8, u), lerp(a[2], p[2], u)]); } return pts; };
  const jeux = createJeux(GRAVITY, TOY_GRAVITY);
  const cord = dynTube(cordPts(jeux.toy), 0.13, 5, lin([0.88, 0.30, 0.48]));
  // les fauteuils (E) et les jeux de l'humain avec les animaux (R) : la canne à pompon et la balle
  const fauteuils = createFauteuils(GRAVITY);
  const jouer = createJouer(GRAVITY, TOY_GRAVITY);
  // la litière (F) : crottes, pelle, gouttes et traces de pipi au pied des arbres
  const litiere = createLitiere(GRAVITY);
  const litterVAO = Object.fromEntries(Object.entries(litterProps).map(([k, mm]) => [k, { ...meshVAO(mm), col: lin(mm.color) }]));
  const PEE_COL = lin(LITTER_PAL.pee), PEE_GLOW = PEE_COL.map(c => c * 0.22), WET_BARK = lin([0.17, 0.13, 0.10]), WET_SOIL = lin(LITTER_PAL.wetSoil);
  // les activités (F) : jouets par terre, câlins, promenade en laisse, punching-ball dans les bois
  const acti = createActivites(GRAVITY, SOLIDS, EXT.flatMap(E => E.activites || []));
  // la musique (en boucle, douce ; le concours de boxe du jeu se cale sur son tempo)
  const musique = createMusique(new URL('../audio/bliss.mp3?v=3a843b11ee', import.meta.url).href);
  const photo = createPhoto({ root: $('#photo'), canvas, cam, touch: () => touch(), onChange: on => { if (on) { stopKeys(); if (state.freeCam) setFree(false); } lastInput = performance.now() / 1000; } });
  $('#photo-btn').addEventListener('click', () => { if (photo.on) photo.close(); else photo.open(); });
  // Réglages : la musique (coupée, elle le reste aux visites suivantes)
  const musicBox = $('#music');
  musicBox.checked = musique.on;
  musicBox.addEventListener('change', () => { musique.unlock(); musique.on = musicBox.checked; });
  // les volumes : la musique et les bruitages, chacun son curseur (gardés pour la prochaine fois)
  for (const [id, key] of [['vol-music', 'musicVol'], ['vol-sfx', 'sfxVol']]) {
    const r = $('#' + id), out = $('#' + id + '-out');
    if (!r) continue;
    r.value = Math.round(musique[key] * 100); out.textContent = r.value + ' %';
    r.addEventListener('input', () => { musique.unlock(); musique[key] = r.value / 100; out.textContent = r.value + ' %'; if (key === 'musicVol' && +r.value > 0 && !musique.on) { musique.on = true; musicBox.checked = true; } });
  }
  const habits = createHabitudes();                          // les petites habitudes du chat et du berger, quand on les laisse tranquilles
  // les zoomies : trois tours du salon à fond (world/zoomies.js) ; F sur le tapis rond, N, ou l'aide
  const zoomies = createZoomies({ gravity: GRAVITY, hopTo, sfx: () => musique.whoosh() });
  // le chat qui fait tomber les objets de la cheminée (world/betises.js) : F devant la cheminée, T, ou l'aide
  const betises = createBetises({ gravity: GRAVITY, hopTo, sfx: (kind, k) => kind === 'whoosh' ? musique.whoosh() : kind === 'tap' ? musique.plaf('soft', 0.12) : musique.plaf(kind, k) });
  SOLIDS.push(...betises.solids);                            // posés sur la tablette, on ne les traverse pas
  const btBlocked = (x, z, y) => { for (const S of SOLIDS) { if (S.bibelot || S.terrain || S.step) continue; if (Math.abs(x - S.x) < S.w && Math.abs(z - S.z) < S.d && y < S.h - 0.3 && !(S.y0 && y > S.y0)) return true; } return false; };   // un meuble sur la route d'un bibelot
  const RUG_W = (() => { const p = toW(MILIEU.x, 0, MILIEU.z); return [p[0], p[2]]; })();
  const actVAO = Object.fromEntries(Object.entries(actProps).map(([k, mm]) => [k, { ...meshVAO(mm), col: lin(mm.color), gloss: mm.gloss || 0, fabric: mm.fabric ? 1 : 0 }]));
  const btVAO = Object.fromEntries(Object.entries(decor.betises).map(([k, mm]) => [k, { ...meshVAO(mm), col: lin(mm.color), gloss: mm.gloss || 0, fabric: mm.fabric ? 1 : 0, body: mm.body }]));
  // Les extensions (le jeu) : elles reçoivent l'hôte H (ce qu'elles peuvent lire et appeler du monde) et rendent leurs
  // points d'accroche (HOOKS) ; chacun est facultatif. Le monde les appelle aux bons moments, sans rien savoir du jeu.
  //   occupe(A) : le personnage est pris par l'extension ; changeCtrl(kind) ; pointeur / pointeurBouge / pointeurHaut(e) ;
  //   allerIci(what), place(what), arrive(what), ailleurs() : les raccourcis du menu ; action(A), actionActi(ac, A) : la bulle F ;
  //   toucheF(), presse(k), echap(), clavier(e), clavierHaut(e), perteFocus() ; avant(realDt), maj(dt, realDt) ; pres(), contact(parts) ;
  //   camera() ; textes(toScreen, floatTxt) ; pose(A, gait, J) ; prepare(), ombres(D, lc), ombresFixes(D), ombresProches(D, lc, VP), dessin(D) ;
  //   penetre(P, note, segDist) (mise au point) ; debug.
  const H = {
    gl, $, canvas, state, cam, GRAVITY, SOLIDS, decor, acti, musique, meshVAO, bbox, lin, visible,
    // la surface sous une roue : 0 le parquet, un peu plus le dessus des meubles, la terre du chemin, l'herbe
    surface: (x, z, y) => y > 1.5 ? 0.03 : inRoom(x, z) > 0.5 ? 0 : pathDist(x, z) < PATH_HALF ? 0.1 : 0.45,
    get cat() { return cat; }, get dog() { return dog; }, get human() { return human; }, get ctrl() { return ctrl; }, get keys() { return keys; },
    get jeux() { return jeux; }, setCtrl: k => setCtrl(k), freeFor: A => freeFor(A), leaveMeal: () => leaveMeal(), stopKeys: () => stopKeys(),
    touch: () => touch(), set lastInput(v) { lastInput = v; }, get lastInput() { return lastInput; }, get spark() { return spark; },
  };
  const HOOKS = EXT.filter(E => E.installer).map(E => E.installer(H));
  const exSome = (f, ...a) => HOOKS.some(h => h[f] && h[f](...a));                       // le premier qui s'en charge
  const exAny = (f, ...a) => { let r = false; for (const h of HOOKS) if (h[f] && h[f](...a)) r = true; return r; };   // tous, vrai si l'un l'est
  const exFirst = (f, ...a) => { for (const h of HOOKS) if (h[f]) { const r = h[f](...a); if (r != null) return r; } return null; };
  const exEach = (f, ...a) => { for (const h of HOOKS) if (h[f]) h[f](...a); };
  const occupeJeu = A => exSome('occupe', A);
  // le relief d'une extension (le skatepark) : on y marche comme sur des marches
  const TERRAINS = EXT.map(E => E.terrain).filter(Boolean);
  const enRelief = (x, z, m = 0) => TERRAINS.some(T => T.dans(x, z, m));
  const relief = (x, z) => { let h = -1e9; for (const T of TERRAINS) h = Math.max(h, T.hauteur(x, z)); return TERRAINS.length ? h : 0; };
  // la corneille du jardin : elle picore, se perche sur le bras de la potence, s'envole quand on approche, tourne sous les arbres.
  // Ses vols restent sous les plus basses branches et loin des troncs et du salon (l'envergure fait une trentaine d'unités).
  const crowVAO = Object.fromEntries(Object.entries(crowParts).map(([k, mm]) => [k, meshVAO(mm)]));
  const CROW_COL = lin([0.035, 0.035, 0.045]), CROW_DARK = lin([0.018, 0.018, 0.022]), CROW_EYE = lin([0.07, 0.05, 0.04]), CROW_MAXY = 150;
  const CROW_LOOK = { body: [CROW_COL, 0.45], head: [CROW_COL, 0.4], jaw: [CROW_DARK, 0.5], eyes: [CROW_EYE, 1.0], tail: [CROW_COL, 0.45], wingR: [CROW_COL, 0.35], wingL: [CROW_COL, 0.35], handR: [CROW_COL, 0.3], handL: [CROW_COL, 0.3], foldR: [CROW_COL, 0.45], foldL: [CROW_COL, 0.45], leg: [CROW_DARK, 0.2] };
  const crowSeg = (p, a, b) => { const e = vsub(b, a), q = vsub(p, a), h = clamp(vdot(q, e) / vdot(e, e), 0, 1); return Math.hypot(q[0] - e[0] * h, q[1] - e[1] * h, q[2] - e[2] * h); };
  const PO = POTENCE, PX = PO.x - PO.postDx, CROW_STAND = [[[PX, 0, PO.z], [PX, PO.pivot + 5, PO.z], 3], [[PX, PO.pivot + 2.5, PO.z], [PO.x + 5, PO.pivot + 2.5, PO.z], 3], [[PO.x, PO.bot, PO.z], [PO.x, PO.pivot, PO.z], 9]];
  const crowClear = (p, m, nearPerch) => {
    if (p[1] > CROW_MAXY + 2 || Math.abs(p[0]) > ARENA - 60 || Math.abs(p[2]) > ARENA - 60) return false;
    if (p[0] > -400 - m && p[0] < -50 + m && p[2] > -270 - m && p[2] < 210 + m && p[1] < 150 + m) return false;   // le salon
    for (const T of TREE_SHAPES) {
      const y = Math.max(0, p[1]);
      if (Math.hypot(p[0] - T.x - T.lean[0] * y, p[2] - T.z - T.lean[1] * y) < T.trunkR(y) + m) return false;
    }
    // la potence (le poteau, le bras) et le sac qui pend (sauf tout près de la perche, où il se pose par en haut)
    if (!nearPerch) for (const [a, b, r] of CROW_STAND) if (crowSeg(p, a, b) < r + m) return false;
    return true;
  };
  const CROW_SPOTS = [[120, -120], [50, 0], [50, 50], [50, -50], [300, 120], [380, -60], [350, -250], [400, -300], [400, -200], [150, 180], [450, 400], [500, 400], [620, 40], [800, -50], [800, 0], [880, -260], [900, 150], [560, -360], [-200, 300], [-250, -380]].map(([x, z]) => [x, 0, z]);
  const crow = createCrow({ spots: CROW_SPOTS.filter(([x, z]) => !enRelief(x, z, 25)), perches: [{ p: [PO.x - 10, PO.pivot + 4.9, PO.z], yaw: -Math.PI / 2 }], scale: 0.78, clear: crowClear, maxY: CROW_MAXY });
  const leashTube = dynTube(Array.from({ length: 14 }, (_, i) => [0, -50 - i, 0]), 0.42, 6, lin([0.74, 0.12, 0.13]));
  // l'eau des gamelles : un disque (la petite sphère aplatie) ; les ronds qui s'y forment quand l'animal lape : un anneau
  const ringVAO = meshVAO(tube(Array.from({ length: 33 }, (_, i) => [Math.cos(i / 32 * Math.PI * 2), 0, Math.sin(i / 32 * Math.PI * 2)]), 0.08, 5));
  const WATER_COL = lin([0.42, 0.58, 0.70]), RIPPLE_COL = lin([0.72, 0.84, 0.92]), HEART_GLOW = lin([0.55, 0.10, 0.20]);
  // les pompons et la balle ne traversent plus rien : décor, arbres, et le corps du chat (tête, poitrail, flancs, pattes)
  let catBodies = [];
  jeux.toy.collide = jouer.toy.collide = (p, v, r) => collideBall(p, v, r, catBodies, { e: 0.3, mu: 0.35 });
  const ballCollide = (p, v, r, o) => collideBall(p, v, r, [], o);
  const wandCord = dynTube(cordPts(jouer.toy), 0.12, 5, lin([0.30, 0.52, 0.86]));
  const wandStick = dynTube([[0, -50, 0], [0, -50, 1]], 0.42, 7, lin([0.62, 0.45, 0.28]));
  const WAND_POM = lin([0.36, 0.62, 0.92]), BALL_COL = lin([0.80, 0.86, 0.22]);
  const CAT_J = CAT_RIG.LEGS.map(L => L.J), DOG_J = AUSSIE_RIG.LEGS.map(L => L.J);
  // petite sphère : articulations de la vue squelette, balle du berger
  const spark = (() => {
    const p = [], ix = [], SU = 16, SV = 10;
    for (let j = 0; j <= SV; j++) for (let i = 0; i <= SU; i++) { const th = j / SV * Math.PI, ph = i / SU * 2 * Math.PI; p.push(Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)); }
    for (let j = 0; j < SV; j++) for (let i = 0; i < SU; i++) { const a = j * (SU + 1) + i, b = a + SU + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    const pos = new Float32Array(p);
    return meshVAO({ pos, nrm: pos, ao: new Float32Array(pos.length / 3).fill(1), idx: new Uint32Array(ix) });
  })();
  // vue squelette : un os unité (allongé et posé à chaque image) et la petite sphère pour les articulations
  const TONGUE_COL = lin([0.86, 0.40, 0.45]), DIRT_COL = lin([0.36, 0.26, 0.18]), DUST_COL = lin([0.80, 0.72, 0.60]);
  const BONE_COL = lin([0.93, 0.89, 0.80]), JOINT_COL = lin([0xe0 / 255, 0x45 / 255, 0x7b / 255]), CART_COL = lin([0.74, 0.82, 0.88]);
  // le squelette d'un personnage, cuit à la première demande (touche B) : un maillage par os d'animation et par couleur
  const SK_BONE = boneGeometry(8), SK_SPH = sphereGeometry(10, 7);
  const skelParts = A => A.skelBaked || (A.skelBaked = bakeSkeleton(A.skel, SK_BONE, SK_SPH).map(g => ({ b: g.b, kind: g.kind, vao: meshVAO(g) })));

  /* ---- le jardin : chemin de terre et arbres ---- */
  const pathMesh = { ...meshVAO(gardenParts.path), col: lin(GARDEN_COLORS.dirt) };
  const treeModels = gardenParts.models.map((m, i) => ({ wood: meshVAO(m.wood), leaves: meshVAO(m.leaves), leafCol: lin(GARDEN_COLORS.leaves[i % 3]) }));
  const BARK_COL = lin(GARDEN_COLORS.bark);
  const trees = TREES.map(T => {
    const c = Math.cos(T.yaw) * T.k, s = Math.sin(T.yaw) * T.k;
    return { ...T, M: new Float32Array([c, 0, -s, 0, 0, T.k, 0, 0, s, 0, c, 0, T.x, 0, T.z, 1]), m: treeModels[T.model], bb: [T.x - 125 * T.k, -5, T.z - 125 * T.k, T.x + 125 * T.k, 330 * T.k, T.z + 125 * T.k] };
  });
  // carte d'ombres fixe du jardin (soleil de l'après-midi) : les arbres et le salon, calculée une fois
  const gardenMap = depthTex(6);
  const gardenVPw = (() => {
    const c = [380, 60, 0], eye = vadd(c, vscale(LIGHT, 900)), V = m4look(eye, c, [0, 1, 0]);
    let l = 1e9, r = -1e9, b = 1e9, tp = -1e9, n = 1e9, f = -1e9;
    const pts = [];
    for (const T of TREES) for (const y of [0, 330 * T.k]) for (const dx of [-125, 125]) for (const dz of [-125, 125]) pts.push([T.x + dx * T.k, y, T.z + dz * T.k]);
    for (const x of [ROOM.x0 - 6, ROOM.x1 + 6]) for (const y of [-2, ROOM.h + 8]) for (const z of [ROOM.z0 - 10, ROOM.z1 + 10]) pts.push(toW(x, y, z));
    for (const Z of EXT.flatMap(E => E.zonesOmbre || [])) for (const x of [Z.x0 - 4, Z.x1 + 4]) for (const y of [0, Z.h]) for (const z of [Z.z0 - 4, Z.z1 + 4]) pts.push([x, y, z]);   // ce qu'une extension pose au jardin (le skatepark proche)
    for (const p of pts) { const q = m4pt(V, p); l = Math.min(l, q[0]); r = Math.max(r, q[0]); b = Math.min(b, q[1]); tp = Math.max(tp, q[1]); n = Math.min(n, -q[2]); f = Math.max(f, -q[2]); }
    return m4mul(m4ortho(l, r, b, tp, n - 20, f + 60), V);
  })();
  let wasCine = false, camBack = 0, sunStaticDone = false, gardenDone = false;
  const MOUTH_DOG = AUSSIE_SHAPE.h2w(4.8, -1.6, 0);
  const NOSE_DOG = AUSSIE_SHAPE.h2w(5.88, -0.78, 0);           // la truffe (le chat la tapote pendant le jeu à deux)          // gueule du berger, dans son repère au repos : la balle s'y tient
  const COLLAR_DOG = AUSSIE_SHAPE.h2w(-3.4, -3.4, 0);        // sous la nuque, derrière la mâchoire : là s'attache la laisse

  /* ---- les animaux ---- */
  // état d'un animal dans le monde : position, cap, hauteur, vitesses
  const newKit = (x, z, yaw) => ({ x, y: 0, z, yaw, dx: Math.cos(yaw), dz: -Math.sin(yaw), speed: 0, vy: 0, ground: true, on: -1, phase: 0, air: 0, crouch: 0, crouchV: 0, prep: 0, lean: 0, sit: 0 });
  const makeActor = (kind, mesh, v, coat, animator, x, z, yaw) => {
    const sp = SPECIES[kind], sh = sp.shape;
    return {
      kind, sp, mesh, v, coat, animator, kit: newKit(x, z, yaw), sitTarget: 0, jumpBuf: 0,
      eyes: [eyeData(1, sh), eyeData(-1, sh)], HEAD_F: m3v(sh.RH, 1, 0, 0),
      lidCol: toLin(coat.lid), rimCol: toLin(coat.rim),
      blinkAt: 2.5 + Math.random() * 2, blink: 0, blinkDur: 0.17, look: { x: 0, y: 0, tx: 0, ty: 0 }, rig: null,
      skel: skeletonOf(sp.rig, sp.skel, sh),
      toon: createToon(kind), tw: 1,                         // le style dessin animé (dessin-anime.js) ; tw : 1 en liberté, 0 en scène
    };
  };
  // le berger attend à côté du chat, tourné vers lui
  const cat = makeActor('cat', Kcalico, vCalico, CALICO, createAnimator(Kcalico, CAT_RIG, undefined, CAT_SIZE), 0, 0, 0);
  const dog = makeActor('dog', Kdog, vDog, AUSSIE_COAT, createAnimator(Kdog, AUSSIE_RIG, AUSSIE_SPEC), -21, -19, -0.6);
  const actors = [cat, dog];
  let ctrl = cat;                                           // l'animal que l'on dirige
  // le repas : chacun sa gamelle (G près d'elle)
  const repas = { cat: createRepas('cat'), dog: createRepas('dog') };
  cat.repas = repas.cat; dog.repas = repas.dog;
  // l'eau : chacun sa gamelle d'eau (F tout près d'elle)
  const eau = { cat: createRepas('cat', 'water'), dog: createRepas('dog', 'water') };
  cat.eau = eau.cat; dog.eau = eau.dog;

  /* ---- interface ---- */
  const body = document.body, menu = $('#menu');
  const el = { shells: $('#shells'), shellsOut: $('#shells-out'), auto: $('#auto'), len: $('#len'), lenOut: $('#len-out'), fur: $('#fur'), bones: $('#bones'), anim: $('#anim'), rot: $('#rot'), freecam: $('#freecam') };
  const syncUI = () => {
    document.querySelectorAll('input[name=cat]').forEach(r => { r.checked = r.value === state.cat; });
    document.querySelectorAll('input[name=ctrl]').forEach(r => { r.checked = r.value === (state.crow ? 'crow' : ctrl.kind); });
    el.shells.value = state.shells; el.shellsOut.textContent = state.shells; el.auto.checked = state.auto;
    el.len.value = Math.round(state.furLen * 100); el.lenOut.textContent = Math.round(state.furLen * 100) + ' %';
    el.fur.checked = state.fur; el.bones.checked = state.bones; el.anim.checked = state.anim; el.rot.checked = state.rot; el.freecam.checked = state.freeCam;
  };
  document.querySelectorAll('input[name=cat]').forEach(r => r.addEventListener('change', () => {
    state.cat = r.value;
    const red = state.cat === 'red';
    if (red) redCat();
    cat.mesh = red ? Kred : Kcalico; cat.coat = red ? RED : CALICO; cat.v = red ? vRed : vCalico;
    cat.lidCol = toLin(cat.coat.lid); cat.rimCol = toLin(cat.coat.rim);
    syncUI(); touch();
  }));
  // changer d'animal : les commandes et la caméra passent à l'autre, celui qu'on quitte s'arrête sur place
  const setCtrl = kind => {
    exEach('changeCtrl', kind);                              // on passe à un autre : l'extension libère le sien (la planche)
    if (kind === 'crow') {                                   // la corneille : les commandes passent à elle, la caméra la suit
      if (state.crow) return;
      for (const k in keys) keys[k] = 0;
      ctrl.jumpBuf = 0; state.crow = true; crow.pilot(true); crowKeys.dive = 0;
      if (state.freeCam) setFree(false);
      cam.dist = clamp(cam.dist, 62, 120); syncUI(); touch();
      return;
    }
    const next = kind === 'dog' ? dog : kind === 'human' ? human : cat;
    if (state.crow) {                                        // on rend la main : la corneille reprend sa vie
      state.crow = false; crow.pilot(false);
      for (const k in keys) keys[k] = 0;
      if (next === ctrl) { if (next.sp.camDist) cam.dist = Math.max(cam.dist, next.sp.camDist); syncUI(); touch(); return; }
    }
    if (next === ctrl) return;
    for (const k in keys) keys[k] = 0;
    ctrl.jumpBuf = 0; ctrl = next; syncUI(); touch();
    if (state.freeCam) setFree(false);                       // on reprend la caméra qui suit le personnage
    if (next.sp.camDist) cam.dist = Math.max(cam.dist, next.sp.camDist);   // l'humain est grand : la caméra recule
  };
  document.querySelectorAll('input[name=ctrl]').forEach(r => r.addEventListener('change', () => setCtrl(r.value)));
  let dirty = true, lastInput = -1e9;
  const touch = () => { dirty = true; };
  el.shells.addEventListener('input', () => { state.shells = +el.shells.value; state.auto = false; syncUI(); touch(); });
  el.auto.addEventListener('change', () => { state.auto = el.auto.checked; });
  el.len.addEventListener('input', () => { state.furLen = el.len.value / 100; syncUI(); touch(); });
  el.fur.addEventListener('change', () => { state.fur = el.fur.checked; syncUI(); touch(); });
  el.bones.addEventListener('change', () => { state.bones = el.bones.checked; syncUI(); touch(); });
  el.anim.addEventListener('change', () => { state.anim = el.anim.checked; touch(); });
  el.rot.addEventListener('change', () => { state.rot = el.rot.checked; lastInput = -1e9; touch(); });
  $('#reset').addEventListener('click', () => { setFree(false); cam.az = HOME.az; cam.el = HOME.el; cam.dist = HOME.dist; cam.vaz = cam.vel = 0; lastInput = performance.now() / 1000; touch(); });

  /* ---- caméra orbitale : glisser, molette, pincement, clavier ---- */
  // Caméra libre (V, case des réglages, bouton « Caméra ») : on la promène où l'on veut, les personnages restent sur place.
  // ZQSD ou flèches pour avancer et se décaler, Espace pour monter, X pour descendre, Maj pour aller vite, glisser pour regarder.
  const free = { p: [0, 40, 120], yaw: 0, pitch: 0, keys: { up: 0, down: 0, left: 0, right: 0, jump: 0, run: 0, sink: 0 } };
  const freeDir = () => { const c = Math.cos(free.pitch); return [-Math.sin(free.yaw) * c, Math.sin(free.pitch), -Math.cos(free.yaw) * c]; };
  let eyeNow = [0, 40, 120];
  // la caméra ne passe pas derrière les murs du salon (ni au-dessus du plafond) quand on y regarde quelqu'un :
  // elle s'arrête un peu avant le mur, au lieu de montrer l'envers gris de la façade
  const roomCam = (a, b) => {
    const A = toL(a[0], a[1], a[2]), B = toL(b[0], b[1], b[2]), m = 7, R = ROOM;
    if (A[0] < R.x0 || A[0] > R.x1 || A[2] < R.z0 || A[2] > R.z1 || A[1] > R.h) return b;
    let s = 1;
    const at = u => [A[0] + (B[0] - A[0]) * u, A[2] + (B[2] - A[2]) * u];
    const cut = (p, q, lim, ok) => { const d = q - p; if (Math.abs(d) < 1e-6) return; const u = (lim - p) / d; if (u > 0 && u < s && ok(at(u))) s = u; };
    const inZ = P => P[1] > R.z0 - 2, inXZ = P => inZ(P) && P[0] > R.x0 && P[0] < R.x1;
    cut(A[0], B[0], R.x0 + m, inZ); cut(A[0], B[0], R.x1 - m, inZ);      // les murs de côté (le salon est ouvert sur le jardin)
    cut(A[2], B[2], R.z1 - m, P => P[0] > R.x0 && P[0] < R.x1);           // le mur de la porte-fenêtre
    cut(A[1], B[1], R.h - m, inXZ);                                       // le plafond
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    s = Math.max(s, Math.min(1, 14 / Math.max(L, 1e-3)));
    return s >= 1 ? b : [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s];
  };
  const setFree = on => {
    if (state.freeCam === on) return;
    state.freeCam = on;
    for (const k in keys) keys[k] = 0;
    for (const k in free.keys) free.keys[k] = 0;
    if (on) { free.p = eyeNow.slice(); free.yaw = cam.az; free.pitch = clamp(-cam.el, -1.4, 1.4); }
    document.body.classList.toggle('freecam', on);
    syncUI(); touch();
  };
  const ptrs = new Map(); let pinch = 0;
  const look = { x: 0, y: 0, tx: 0, ty: 0, last: -1e9 };
  const freeCams = () => { for (const S of [jeux, jouer, repas.cat, repas.dog, eau.cat, eau.dog, litiere, acti, zoomies, betises]) if (S.cinematic) S.st.camFree = true; if (acti.panier.on) acti.panier.camFree = true; for (const A of [cat, dog, human]) if (fauteuils.busy(A)) fauteuils.S(A).camFree = true; };
  canvas.addEventListener('pointerdown', e => { if (exSome('pointeur', e)) { try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* déjà relâché */ } return; } freeCams(); canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; lastInput = performance.now() / 1000; });
  canvas.addEventListener('pointermove', e => {
    if (exSome('pointeurBouge', e)) return;                // un geste d'une extension (le skate au doigt)
    const now = performance.now() / 1000;
    if (!ptrs.has(e.pointerId)) { look.tx = (e.clientX / innerWidth) * 2 - 1; look.ty = 1 - (e.clientY / innerHeight) * 2; look.last = now; return; }
    const p = ptrs.get(e.pointerId), dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; lastInput = now;
    if (state.freeCam) {                                    // caméra libre : on tourne la tête
      if (ptrs.size === 1) { free.yaw -= dx * 0.0042; free.pitch = clamp(free.pitch - dy * 0.0042, -1.45, 1.45); }
      else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) { const f = freeDir(), m = (d - pinch) * 0.8; for (let i = 0; i < 3; i++) free.p[i] += f[i] * m; } pinch = d; }
      touch(); return;
    }
    if (ptrs.size === 1) { cam.vaz = -dx * 0.0065; cam.vel = dy * 0.0055; cam.az += cam.vaz; cam.el += cam.vel; }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) cam.dist *= pinch / d; pinch = d; }
    touch();
  });
  const up = e => { exEach('pointeurHaut', e); ptrs.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    e.preventDefault(); lastInput = performance.now() / 1000; touch();
    if (state.freeCam) { const f = freeDir(), m = -e.deltaY * 0.25; for (let i = 0; i < 3; i++) free.p[i] += f[i] * m; return; }
    freeCams(); cam.dist *= Math.exp(e.deltaY * 0.0012);
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (!state.freeCam) $('#reset').click(); });
  canvas.addEventListener('keydown', e => {
    if (e.key === '+' || e.key === '=') cam.dist *= 0.92; else if (e.key === '-') cam.dist *= 1.08; else return;
    e.preventDefault(); touch();
  });
  el.freecam.addEventListener('change', () => setFree(el.freecam.checked));

  /* ---- déplacements : ZQSD ou flèches pour marcher, Maj pour courir, Espace pour sauter (boutons à l'écran sur mobile) ---- */
  // e.code désigne la position physique de la touche : KeyW est le Z d'un clavier AZERTY, KeyA le Q.
  const KEYS = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', ShiftLeft: 'run', ShiftRight: 'run' };
  const keys = { up: 0, down: 0, left: 0, right: 0, jump: 0, run: 0 };
  const crowKeys = { dive: 0, jumpWas: 0 }, crowCam = { fl: null, at: 0 };                // la corneille dirigée : X pour piquer, et l'instant où l'on appuie sur Saut
  // qui est pris par une scène : l'arbre à chat (le chat), un fauteuil, un jeu avec l'humain, un repas
  const inJouer = A => jouer.busy() && (A === human || (A === cat && jouer.st.kind === 'chat') || (A === dog && jouer.st.kind === 'chien'));
  const MOVING = ['face', 'aim', 'hop', 'land', 'turn', 'rise', 'aimDown', 'hopDown', 'landDown', 'sitDown', 'standUp'];
  const sceneLock = A => (A === cat && jeux.busy()) || MOVING.includes(fauteuils.phase(A));     // en plein bond ou en train de s'asseoir
  // le repas ou l'eau en cours ; une activité (jouet, câlin, promenade, boxe) : pendant la promenade, l'humain reste libre de marcher
  const mealBusy = A => !!((A.repas && A.repas.busy()) || (A.eau && A.eau.busy()));
  const inActi = A => acti.busyFor(A) && !(acti.walking() && A === human);
  const freeFor = A => !sceneLock(A) && !occupeJeu(A) && !zoomies.busyFor(A) && !betises.busyFor(A) && !fauteuils.busy(A) && !inJouer(A) && !mealBusy(A) && !(A === cat && jeux.busy()) && !litiere.busyFor(A) && !inActi(A);
  const stopActi = (A = ctrl) => {
    if (acti.panier.on && A === dog) { acti.wake(); return; }   // couché dans son panier : il se relève doucement
    const k = acti.st.kind; acti.leave(); if (k === 'calinChat' || k === 'calinChien' || k === 'promenade') human.sitTarget = 0;
  };
  const stopKeys = () => { for (const k in keys) keys[k] = 0; };
  // une commande de déplacement : on quitte la scène en cours (le fauteuil, le jeu, le repas) ; renvoie vrai si elle a servi à ça
  const leaveAll = () => {
    jeux.leave();
    if (inJouer(ctrl)) { jouer.leave(); return false; }
    if (jouer.st.phase === 'done') jouer.leave();
    if (litiere.busyFor(ctrl)) { litiere.leave(); return false; }
    if (litiere.st.phase === 'done') litiere.leave();
    if (inActi(ctrl)) { stopActi(); return false; }
    if (fauteuils.leave(ctrl)) return true;                  // assis : la première pression le fait descendre ou se lever
    return false;
  };
  const leaveMeal = () => { if (ctrl.repas) ctrl.repas.interrupt(); if (ctrl.eau) ctrl.eau.interrupt(); };   // une commande interrompt le repas (ou l'eau) de l'animal dirigé
  // raccourcis de l'aide (« Aller directement à ») : on prend le bon personnage et on le pose devant la litière
  // ou au pied d'un arbre, la caméra derrière lui ; la bulle F propose alors la scène
  const gotoNote = $('#goto-note');
  const TOUCH = matchMedia('(pointer:coarse)').matches;      // téléphone, tablette : pas de clavier, on parle des boutons
  const ACT_GOTO = ['souris', 'corde', 'calinChat', 'calinChien', 'promenade', 'boxeChat', 'boxeChien', 'griffes', 'panier', 'jeu', 'tractionChat', 'tractionChien', 'dipsChat', 'dipsChien'];
  const waterSpot = A => { const S = A.eau.SPOT, d = A === cat ? 22 : 34; return { A, x: S.x - Math.cos(S.yaw) * d, z: S.z + Math.sin(S.yaw) * d, yaw: S.yaw }; };
  // la corneille : elle se pose dans l'herbe dégagée près du chemin, le chat à une bonne distance (plus près, elle s'envole)
  const crowSpot = () => {
    const c = crow.c, s = [300, 0, 120];
    c.mode = 'ground'; c.p = s.slice(); c.home = s.slice(); c.t = 0; c.dur = 14 + 6 * Math.random(); c.act = 'look'; c.actT = 1.2; c.fold = 1; c.legsDown = 1; c.pitch = 0.38; c.bank = 0; c.base = 0; c.hop = 0;
    for (const H of [human, dog]) if (Math.hypot(H.kit.x - s[0], H.kit.z - s[2]) < 140 && freeFor(H) && !fauteuils.busy(H)) { H.kit.x = 60; H.kit.z = H === dog ? -10 : 40; }   // les autres restent à l'écart
    const x = s[0] + 86, z = s[2] + 18;
    c.yaw = Math.atan2(-(z - s[2]), x - s[0]) + 0.5;           // elle regarde à peu près vers le chat
    return { A: cat, x, z, yaw: Math.atan2(-(s[2] - z), s[0] - x) };
  };
  const goTo = what => {
    if (exFirst('allerIci', what)) { if (gotoNote) gotoNote.hidden = true; menu.open = false; canvas.focus({ preventScroll: true }); return; }   // une extension s'en charge sur place
    if (what === 'volCorneille') {                            // diriger la corneille : la caméra se place derrière elle
      setCtrl('crow');
      const c = crow.c; tgt[0] = c.p[0]; tgt[1] = c.p[1] + 5; tgt[2] = c.p[2];
      cam.az = Math.atan2(-Math.cos(c.yaw), Math.sin(c.yaw)); cam.el = 0.25; cam.dist = crow.flying ? 100 : 62; cam.vaz = cam.vel = 0;
      if (gotoNote) gotoNote.hidden = true;
      lastInput = performance.now() / 1000;
      menu.open = false; canvas.focus({ preventScroll: true }); touch();
      return;
    }
    const actor = ACT_GOTO.includes(what) ? (what === 'souris' || what === 'boxeChat' || what === 'griffes' || what === 'jeu' || what === 'tractionChat' || what === 'dipsChat' ? cat : what === 'corde' || what === 'boxeChien' || what === 'panier' || what === 'tractionChien' || what === 'dipsChien' ? dog : human) : what === 'boire' || what === 'corneille' ? cat : what === 'boireChien' ? dog : null;
    const A = actor || (what === 'nettoyer' ? human : what === 'pipiChien' ? dog : cat), k = A.kit;
    setCtrl(A.kind);
    exEach('ailleurs');                                      // l'extension laisse ce qu'elle faisait (la planche roule seule)
    if (acti.panier.on && (A === dog || what === 'calinChien' || what === 'promenade' || what === 'jeu')) acti.leavePanier();   // on le déplace : il quitte son panier
    if (acti.busy() && (acti.busyFor(A) || actor)) stopActi(null);   // une activité en cours : elle s'arrête
    const mate = what === 'calinChat' ? cat : what === 'calinChien' || what === 'jeu' ? dog : null;   // le câlin : l'animal doit être libre lui aussi
    if (!freeFor(A) || fauteuils.busy(A) || A.hop || !k.ground || (mate && (!freeFor(mate) || fauteuils.busy(mate) || mate.hop))) {
      if (gotoNote) { gotoNote.hidden = false; gotoNote.textContent = TOUCH ? 'Il est occupé (fauteuil, jeu, repas…) : touche Agir ou fais-le bouger, puis réessaie.' : 'Il est occupé (fauteuil, jeu, repas…) : appuie sur F ou fais-le bouger, puis réessaie.'; }
      return;
    }
    if (gotoNote) gotoNote.hidden = true;
    if (what === 'nettoyer' && !litiere.poops.length) { gotoNote.hidden = false; gotoNote.textContent = 'La litière est encore propre : fais d’abord faire caca au chat.'; }
    if (litiere.busy() && !litiere.busyFor(A)) litiere.leave();   // une autre scène de litière ou de pipi en cours : elle s'arrête
    if (litiere.st.phase === 'done') litiere.leave();
    const P = exFirst('place', what) || (what === 'pompon' ? (() => { const p = toW(96, 0, -36); return { A: cat, x: p[0], z: p[2], yaw: 0 }; })() : what === 'zoomies' ? (() => { const p = toW(MILIEU.x, 0, MILIEU.z - 28); return { A: cat, x: p[0], z: p[2], yaw: 0 }; })() : what === 'betises' ? (() => { const p = toW(ROOM.x0 + 40, 0, -58), d = dirW(-1, 0, 0.3); return { A: cat, x: p[0], z: p[2], yaw: Math.atan2(-d[2], d[0]) }; })() : ACT_GOTO.includes(what) ? acti.spotFor(what, { cat, dog, human }) : what === 'boire' || what === 'boireChien' ? waterSpot(A) : what === 'corneille' ? crowSpot() : litiere.spotFor(what));
    A.sitTarget = 0; k.sit = 0; k.x = P.x; k.z = P.z; k.y = P.y || 0; k.vy = 0; k.ground = true; k.air = 0; k.speed = 0; k.yaw = P.yaw; k.dx = Math.cos(P.yaw); k.dz = -Math.sin(P.yaw); k.crouch = 0; k.lean = 0;
    const T0 = A.sp.target, cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
    tgt[0] = k.x + T0[0] * cy; tgt[1] = k.y + T0[1]; tgt[2] = k.z - T0[0] * sy;
    cam.az = Math.atan2(-cy, sy); cam.el = 0.3; cam.dist = A === human ? 250 : A === dog ? 165 : 115; cam.vaz = cam.vel = 0;
    lastInput = performance.now() / 1000;
    menu.open = false; canvas.focus({ preventScroll: true }); touch();
    exEach('arrive', what);                                  // arrivé : l'extension lance sa scène (la rampe : il monte sur la planche)
    if (what === 'pompon') { leaveMeal(); jeux.leave(); jeux.start('play', cat); stopKeys(); }   // le jeu scénarisé du pompon, tout de suite   // en haut de la tour, il monte sur la planche : il n'y a plus qu'à pousser
  };
  document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => goTo(b.dataset.goto)));
  // une petite habitude tout de suite (toilette, grattage, bâillement…), sans attendre qu'il s'ennuie
  document.querySelectorAll('[data-habit]').forEach(b => b.addEventListener('click', () => {
    const A = b.dataset.habit === 'dog' ? dog : cat, k = A.kit;
    setCtrl(A.kind);
    if (!freeFor(A) || A.hop || !k.ground || A.held) {
      if (gotoNote) { gotoNote.hidden = false; gotoNote.textContent = TOUCH ? 'Il est occupé (fauteuil, jeu, repas…) : touche Agir ou fais-le bouger, puis réessaie.' : 'Il est occupé (fauteuil, jeu, repas…) : appuie sur F ou fais-le bouger, puis réessaie.'; }
      return;
    }
    if (gotoNote) gotoNote.hidden = true;
    stopKeys(); k.speed = 0;
    habits.start(A);
    const cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
    cam.az = Math.atan2(-cy, sy) + 0.9; cam.el = 0.22; cam.dist = A === dog ? 120 : 80; cam.vaz = cam.vel = 0;
    lastInput = performance.now() / 1000;
    menu.open = false; canvas.focus({ preventScroll: true }); touch();
  }));
  const toggleSit = () => { if (sceneLock(ctrl) || inJouer(ctrl) || fauteuils.busy(ctrl) || litiere.busyFor(ctrl) || inActi(ctrl)) return; leaveMeal(); ctrl.sitTarget = ctrl.sitTarget ? 0 : 1; touch(); };
  const promptEl = $('#prompt');
  let promptNote = 0;
  // E : monter sur un fauteuil (ou s'y asseoir) et en redescendre ; grimper à l'arbre à chat et en redescendre (le chat)
  const act = () => {
    if (sceneLock(ctrl) || mealBusy(ctrl) || inActi(ctrl)) return;
    const F = fauteuils.near(ctrl);
    if (F && F.mode === 'down') { fauteuils.start(ctrl, F.i); stopKeys(); touch(); return; }
    if (inJouer(ctrl)) jouer.leave();
    jeux.leave();
    const tree = jeux.near(ctrl.kit);
    if (ctrl === cat && tree === 'down') { jeux.start('down', cat); stopKeys(); touch(); }
    else if (ctrl === cat && tree === 'tree') { jeux.start('climb', cat); stopKeys(); touch(); }
    else if (F) { if (F.taken) promptNote = 2.5; else { ctrl.sitTarget = 0; fauteuils.start(ctrl, F.i); stopKeys(); } touch(); }
    else if (ctrl !== cat && tree) { promptNote = 2.5; touch(); }
  };
  // R : jouer. Le chat au pied de l'arbre : le pompon de l'arbre. L'humain près d'un animal (ou un animal près de l'humain) :
  // la canne à pompon avec le chat, la balle avec le berger.
  // close : avec F, l'animal ne propose de jouer que tout près de l'humain (ailleurs, F le fait s'asseoir)
  const playMate = (close = false) => {
    if (ctrl === human) return freeFor(human) ? jouer.near(human, cat, dog, freeFor, close ? 120 : 0) : null;
    if (!freeFor(human) || !freeFor(ctrl) || !ctrl.kit.ground || ctrl.kit.y > 3 || wallBetween(ctrl.kit.x, ctrl.kit.z, human.kit.x, human.kit.z)) return null;
    return Math.hypot(ctrl.kit.x - human.kit.x, ctrl.kit.z - human.kit.z) < (close ? 55 : ctrl === cat ? 170 : 220) ? ctrl : null;
  };
  const play = () => {
    if (sceneLock(ctrl) || mealBusy(ctrl) || inJouer(ctrl) || inActi(ctrl)) return;
    jeux.leave(); if (jouer.st.phase === 'done') jouer.leave();
    const tree = jeux.near(ctrl.kit), mate = playMate();
    if (ctrl === cat && tree === 'tree') { jeux.start('play', cat); stopKeys(); touch(); }
    else if (mate) { if (fauteuils.seated(mate)) return; human.sitTarget = 0; jouer.start(human, mate, { solids: SOLIDS, arena: ARENA, collide: ballCollide }); stopKeys(); touch(); }
    else if (ctrl !== cat && tree) { promptNote = 2.5; touch(); }
  };
  // G : manger les croquettes, près de sa gamelle (le chat et le berger ; l'humain reçoit une petite note)
  const nearBowl = kit => repas.cat.near(kit) || repas.dog.near(kit);
  const eat = () => {
    if (!freeFor(ctrl) && !mealBusy(ctrl)) return;
    const R = ctrl.repas;
    if (!R) { if (nearBowl(ctrl.kit)) { promptNote = 2.5; touch(); } return; }
    if (R.busy()) return;
    if (R.near(ctrl.kit) && !wallBetween(ctrl.kit.x, ctrl.kit.z, R.SPOT.x, R.SPOT.z)) { jeux.leave(); R.start(ctrl); stopKeys(); touch(); }
  };
  // F : la seule touche d'action. Elle fait ce qui a du sens là où l'on est (la bulle au-dessus du personnage le dit) :
  // descendre d'un fauteuil ou de l'arbre à chat, y monter, jouer (pompon, canne, balle), manger, la litière, le pipi
  // contre un arbre ; ailleurs, s'asseoir ou se relever. Renvoie { txt, run, warn } ou null (s'asseoir).
  const treeSpot = kit => { const p = toL(kit.x, 0, kit.z), a = PLAY_AT.at, b = PERCHES[0].at; return Math.hypot(p[0] - a[0], p[2] - a[2]) < Math.hypot(p[0] - b[0], p[2] - b[2]) ? 'play' : 'climb'; };
  // la corneille dirigée : croasser (posée), se percher (en vol près de la potence), se poser (en vol ailleurs) ;
  // quiet : rien à signaler au-dessus d'elle, seul le bouton Agir dit ce qu'il fera
  const crowAction = () => {
    const m = crow.c.mode;
    if (m === 'ground' || m === 'perch') return { txt: 'Croasser', quiet: true, run: () => { crow.caw(); touch(); } };
    if (m === 'pfly' && crow.perchNear()) return { txt: 'Se percher sur la potence', run: () => { crow.perchNow(); touch(); } };
    if (m === 'pfly') return { txt: 'Se poser', quiet: true, run: () => { crow.landNow(); touch(); } };
    return null;
  };
  const fAction = () => {
    if (state.crow) return crowAction();
    const A = ctrl;
    if (acti.walking() && A === human) return { txt: 'Détacher la laisse', run: () => { acti.detach(); touch(); } };
    { const a = exFirst('action', A); if (a) return a; }       // une extension d'abord (la planche)
    if (sceneLock(A) || mealBusy(A) || inJouer(A) || litiere.busyFor(A) || (A === cat && jeux.busy()) || inActi(A)) return null;
    const F = fauteuils.near(A);
    if (F && F.mode === 'down') return { txt: A === human ? 'Se lever' : 'Descendre du fauteuil', run: act };
    const tree = jeux.near(A.kit);
    if (A === cat && tree === 'down') return { txt: 'Redescendre', run: act };
    if (A === cat && A.kit.ground && !A.hop && betises.near(A.kit) && inRoom(A.kit.x, A.kit.z) > 0.5) return { txt: 'Faire tomber les objets', run: startBetises };   // la cheminée et ses bibelots
    if (F) return F.taken ? { txt: 'Ce fauteuil est pris', warn: true } : { txt: A === human ? "S'asseoir dans le fauteuil" : 'Monter sur le fauteuil', run: act };
    if (A === cat && tree === 'tree') return treeSpot(A.kit) === 'play' ? { txt: 'Jouer avec le pompon', run: play } : { txt: "Grimper à l'arbre à chat", run: act };
    // les gamelles : celle des croquettes ou celle de l'eau, la plus proche
    const bowlOK = R => R && R.near(A.kit) && !wallBetween(A.kit.x, A.kit.z, R.SPOT.x, R.SPOT.z);   // pas à travers le mur
    if (bowlOK(A.eau) && (!bowlOK(A.repas) || A.eau.distance(A.kit) < A.repas.distance(A.kit))) return { txt: "Boire de l'eau", run: () => { jeux.leave(); A.eau.start(A); stopKeys(); touch(); } };
    if (bowlOK(A.repas)) return { txt: 'Manger les croquettes', run: eat };
    // les activités : la souris, la corde, le punching-ball, la laisse, les câlins
    const ac = acti.near(A, { cat, dog, human });
    if (ac && ac.kind !== 'detacher' && !(ac.kind.startsWith('calin') && (!freeFor(human) || !freeFor(ac.kind === 'calinChat' ? cat : dog) || fauteuils.busy(human))) && !(ac.kind === 'jeu' && (!freeFor(A === cat ? dog : cat) || fauteuils.busy(A === cat ? dog : cat)))) {
      { const a = exFirst('actionActi', ac, A); if (a) return a; }   // une activité d'une extension (la boxe : son menu)
      return { txt: ac.txt, run: () => { leaveMeal(); jeux.leave(); if (jouer.st.phase === 'done') jouer.leave(); if (litiere.st.phase === 'done') litiere.leave(); acti.start(ac.kind, { cat, dog, human }, A.kind); stopKeys(); touch(); } };
    }
    const L = litiere.near(A);
    if (L) {
      if (L.kind === 'caca') return { txt: 'Faire caca', run: () => { leaveMeal(); jeux.leave(); litiere.start(A, L); stopKeys(); touch(); } };
      if (L.kind === 'pipi') return { txt: A === dog ? 'Lever la patte contre l’arbre' : 'Faire pipi contre l’arbre', run: () => { leaveMeal(); litiere.start(A, L); stopKeys(); touch(); } };
      if (L.kind === 'nettoyer') return { txt: 'Nettoyer la litière', run: () => { human.sitTarget = 0; litiere.start(A, L); stopKeys(); touch(); } };
      if (L.kind === 'plein') return { txt: 'La litière est trop sale', warn: true };
    }
    if (A === cat && onRug(A)) return { txt: 'Faire les zoomies', run: startZoomies };   // le tapis rond du salon : la piste de départ
    const mate = playMate(true);
    if (mate) return { txt: A === human ? (mate === cat ? 'Jouer avec le chat' : 'Jouer avec le berger') : "Jouer avec l'humain", run: play };
    if (L && L.kind === 'propre') return { txt: 'La litière est propre', warn: true };
    return null;
  };
  // les zoomies : le chat libre, dans le salon (F sur le tapis rond, ou N n'importe où dans le salon)
  const onRug = A => A.kit.ground && A.kit.y < 3 && Math.hypot(A.kit.x - RUG_W[0], A.kit.z - RUG_W[1]) < MILIEU_RUG_R + 4;
  const startZoomies = () => {
    if (state.crow || ctrl !== cat || !freeFor(cat) || cat.hop || !cat.kit.ground) return false;
    if (inRoom(cat.kit.x, cat.kit.z) < 0.5) { if (gotoNote) { gotoNote.hidden = false; gotoNote.textContent = 'Les zoomies, c’est dans le salon : ramène le chat à l’intérieur.'; } promptNote = 2.5; touch(); return false; }
    leaveMeal(); jeux.leave(); stopKeys(); cat.sitTarget = 0; cat.kit.sit = 0;
    zoomies.start(cat); touch(); return true;
  };
  // les bêtises : le chat libre, devant la cheminée ou sur sa tablette (F), ou T n'importe où dans le salon
  const startBetises = () => {
    if (state.crow || ctrl !== cat || !freeFor(cat) || cat.hop || !cat.kit.ground) return false;
    if (inRoom(cat.kit.x, cat.kit.z) < 0.5) { if (gotoNote) { gotoNote.hidden = false; gotoNote.textContent = 'Les bibelots sont sur la cheminée du salon : ramène le chat à l’intérieur.'; } promptNote = 2.5; touch(); return false; }
    leaveMeal(); jeux.leave(); stopKeys(); cat.sitTarget = 0; cat.kit.sit = 0;
    betises.start(cat); touch(); return true;
  };
  const doF = () => {
    if (state.crow) { const a = crowAction(); if (a) a.run(); return; }
    if (exSome('toucheF')) return;                            // l'extension d'abord (arrêter le concours, descendre de la planche)
    if (zoomies.busyFor(ctrl)) { zoomies.stop(); touch(); return; }
    if (betises.busyFor(ctrl)) { betises.stop(); touch(); return; }
    if (sceneLock(ctrl) || (ctrl === cat && jeux.busy())) { quitScene(); touch(); return; }   // F en pleine scène : on l'arrête
    // pendant une scène (jeu, repas, litière), F l'arrête
    if (acti.walking() && ctrl === human) { acti.detach(); touch(); return; }
    if (inJouer(ctrl) || litiere.busyFor(ctrl) || mealBusy(ctrl) || inActi(ctrl)) { leaveAll(); leaveMeal(); touch(); return; }
    const a = fAction();
    if (!a) { toggleSit(); return; }
    if (a.warn) { promptNote = 2.5; touch(); return; }
    a.run();
  };
  // une pression de déplacement : quitter la scène, se relever, sauter
  // quitter la scène en cours tout de suite, quelle qu'elle soit (l'arbre à chat, un fauteuil, un jeu, une activité) :
  // seul un bond déjà parti va jusqu'au sol, et l'humain assis se relève (vite) ; renvoie vrai si une scène s'arrête
  // les onomatopées des coups (plus le coup est fort, plus elles sont grosses) et les textes qui flottent (agrès)
  const fxLayer = $('#fx');
  const BAMS = [[0.8, 'Paf'], [1.3, 'Pow !'], [1.9, 'Bam !'], [99, 'Ka-boum !']];
  const bam = (p, power) => {
    const d = document.createElement('div');
    d.className = 'bam' + (power >= 1.9 ? ' huge' : power >= 1.3 ? ' big' : '');
    d.textContent = BAMS.find(b => power < b[0])[1];
    d.style.left = p[0].toFixed(0) + 'px'; d.style.top = p[1].toFixed(0) + 'px';
    d.style.setProperty('--s', (0.75 + 0.4 * Math.min(power, 2.6)).toFixed(2)); d.style.setProperty('--r', ((Math.random() - 0.5) * 26).toFixed(0) + 'deg');
    fxLayer.appendChild(d); setTimeout(() => d.remove(), 950);
    if (power >= 1.9) { const f = document.createElement('div'); f.className = 'flash'; fxLayer.appendChild(f); setTimeout(() => f.remove(), 400); }
  };
  const floatTxt = (p, txt, big) => {
    const d = document.createElement('div');
    d.className = 'rep' + (big ? ' big' : ''); d.textContent = txt;
    d.style.left = p[0].toFixed(0) + 'px'; d.style.top = p[1].toFixed(0) + 'px';
    fxLayer.appendChild(d); setTimeout(() => d.remove(), 1300);
  };
  const quitScene = (A = ctrl) => {
    let q = false;
    if (A === cat && jeux.busy()) q = jeux.abort(cat) || q;
    if (fauteuils.busy(A)) q = fauteuils.abort(A) || q;
    if (inJouer(A)) { jouer.leave(); q = true; }
    if (litiere.busyFor(A)) { litiere.leave(); q = true; }
    if (inActi(A)) { stopActi(A); q = true; }
    if (zoomies.busyFor(A)) { zoomies.stop(); q = true; }
    if (betises.busyFor(A)) { betises.stop(); q = true; }
    if (q) { A.sitTarget = 0; A.jumpBuf = 0; }
    return q;
  };
  const press = k => {
    if (state.crow) return true;                             // la corneille : rien à quitter, elle obéit tout de suite
    { const r = exFirst('presse', k); if (r !== null) return r; }   // l'extension garde la touche (la planche, le concours)
    if (k !== 'run' && quitScene()) { leaveMeal(); if (sceneLock(ctrl)) return k !== 'jump'; return true; }   // la touche sert aussi à repartir : le personnage file dès qu'il est libre
    if (sceneLock(ctrl)) return k !== 'jump';
    if (k !== 'run') { if (leaveAll()) { stopKeys(); return false; } leaveMeal(); }   // fin de la scène : la caméra suit de nouveau le personnage
    if (k === 'jump' && !ctrl.sitTarget) ctrl.jumpBuf = 0.15;   // une pression sur Saut reste valable un court instant
    if (k !== 'jump' && k !== 'run') ctrl.sitTarget = 0;       // toute commande de déplacement relève le personnage
    return true;
  };
  addEventListener('keydown', e => {
    if ((e.target.closest && e.target.closest('input,button,summary')) || e.repeat) return;
    if (e.code === 'KeyV') { setFree(!state.freeCam); e.preventDefault(); return; }
    if (state.freeCam) {                                      // caméra libre : les touches de déplacement la promènent
      const k = e.code === 'KeyX' ? 'sink' : KEYS[e.code];
      if (k) { free.keys[k] = 1; e.preventDefault(); touch(); return; }
    }
    if (e.code === 'Escape') { if (menu.open) { menu.open = false; canvas.focus({ preventScroll: true }); return; } if (photo.on) photo.close(); else exSome('echap'); return; }
    if (photo.on) { if (photo.key(e.code)) e.preventDefault(); return; }
    if (e.code === 'KeyP') { photo.open(); e.preventDefault(); return; }    // P : le mode photo
    if (exSome('clavier', e)) return;                        // les touches d'une extension (la planche, le menu de la boxe)
    if (state.crow && e.code === 'KeyX') { crowKeys.dive = 1; e.preventDefault(); return; }   // la corneille : X pour piquer vers le sol
    if (state.crow && (e.code === 'KeyE' || e.code === 'KeyG' || e.code === 'KeyR')) return;
    if (e.code === 'KeyE') { act(); e.preventDefault(); return; }
    if (e.code === 'KeyG') { eat(); e.preventDefault(); return; }
    if (e.code === 'KeyR') { play(); e.preventDefault(); return; }
    if (e.code === 'KeyT') { if (betises.busyFor(ctrl)) betises.stop(); else startBetises(); e.preventDefault(); return; }   // T : faire tomber les objets
    if (e.code === 'KeyN') { if (zoomies.busyFor(ctrl)) zoomies.stop(); else startZoomies(); e.preventDefault(); return; }   // N : les zoomies
    if (e.code === 'KeyF') { doF(); e.preventDefault(); return; }
    if (e.code === 'KeyC') { setCtrl(state.crow ? 'cat' : ctrl === cat ? 'dog' : ctrl === dog ? 'human' : 'crow'); e.preventDefault(); return; }
    if (e.code === 'KeyB') { state.bones = !state.bones; syncUI(); touch(); e.preventDefault(); return; }   // B : squelette seul
    const k = KEYS[e.code]; if (!k) return;
    e.preventDefault();
    if (press(k)) { keys[k] = 1; touch(); }
  });
  addEventListener('keyup', e => { exEach('clavierHaut', e); if (e.code === 'KeyX') crowKeys.dive = 0; const k = KEYS[e.code]; if (k) keys[k] = 0; const f = e.code === 'KeyX' ? 'sink' : k; if (f) free.keys[f] = 0; });
  addEventListener('blur', () => { for (const k in keys) keys[k] = 0; for (const k in free.keys) free.keys[k] = 0; exEach('perteFocus'); });
  // après un clic dans les réglages, on rend le clavier au personnage (sinon Espace cocherait la case ou cliquerait le bouton)
  menu.addEventListener('pointerup', () => setTimeout(() => { const a = document.activeElement; if (a && a.closest('#menu') && a.type !== 'range') a.blur(); }, 0));
  // le menu : une catégorie ouverte à la fois (comme un accordéon), et dans « Aller directement à », un groupe à la fois
  // (chat, skate, berger…) ; le dernier groupe choisi est retenu
  const cats = [...menu.querySelectorAll('.cat')];
  const openCat = id => { menu.open = true; cats.forEach(c => { c.open = c.id === id; }); const c = $('#' + id); if (c) c.scrollIntoView({ block: 'nearest' }); };
  cats.forEach(c => c.addEventListener('toggle', () => { if (c.open) cats.forEach(o => { if (o !== c && o.open) o.open = false; }); }));
  const chips = [...menu.querySelectorAll('.chips button')], gotoBtns = [...menu.querySelectorAll('.goto-b button')];
  const showGroup = g => {
    chips.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.g === g)));
    gotoBtns.forEach(b => { b.hidden = b.dataset.g !== g; });
    try { localStorage.setItem('chatmalo-menu-groupe', g); } catch (e) { /* stockage refusé : on garde le groupe pour cette fois */ }
  };
  chips.forEach(b => b.addEventListener('click', () => showGroup(b.dataset.g)));
  let g0 = 'chat'; try { g0 = localStorage.getItem('chatmalo-menu-groupe') || 'chat'; } catch (e) { /* rien */ }
  showGroup(chips.some(b => b.dataset.g === g0) ? g0 : 'chat');
  const hintMore = $('#hint-more'); if (hintMore) hintMore.addEventListener('click', () => openCat('cat-keys'));
  // un toucher sur la scène referme le menu (sur téléphone, il couvre l'écran)
  canvas.addEventListener('pointerdown', () => { if (menu.open) menu.open = false; });
  // écran tactile : le rond pour marcher (poussé jusqu'au bord, on court), Saut, et F (comme la bulle, qu'on peut aussi toucher)
  const actBtn = document.querySelector('.pad .act');
  let curAction = null;
  if (actBtn) actBtn.addEventListener('click', e => { e.preventDefault(); doF(); });
  promptEl.addEventListener('click', e => { e.preventDefault(); doF(); });
  const jumpBtn = document.querySelector('.pad .jump');
  if (jumpBtn) {
    const set = v => e => {
      e.preventDefault();
      if (state.freeCam) { free.keys.jump = v; touch(); return; }   // en caméra libre, « Saut » fait monter
      if (v && !press('jump')) return;
      keys.jump = v; touch();
    };
    jumpBtn.addEventListener('pointerdown', set(1)); jumpBtn.addEventListener('pointerup', set(0)); jumpBtn.addEventListener('pointercancel', set(0)); jumpBtn.addEventListener('pointerleave', set(0));
  }
  const stick = $('#stick');
  if (stick) {
    const knob = stick.querySelector('i'), R = 46;
    let sid = null, moving = false;
    const apply = (dx, dy) => {
      const l = Math.hypot(dx, dy), k = l > R ? R / l : 1, nx = dx * k / R, ny = dy * k / R, m = Math.min(1, l / R);
      knob.style.setProperty('--sx', (dx * k).toFixed(1) + 'px'); knob.style.setProperty('--sy', (dy * k).toFixed(1) + 'px');
      const on = m > 0.22, run = m > 0.9;
      stick.classList.toggle('run', on && run);
      const K = state.freeCam ? free.keys : keys;
      if (on && !moving && !state.freeCam && !press('up')) return;   // première poussée : on quitte la scène en cours (comme une touche)
      moving = on;
      K.up = on ? Math.max(0, -ny) : 0; K.down = on ? Math.max(0, ny) : 0; K.left = on ? Math.max(0, -nx) : 0; K.right = on ? Math.max(0, nx) : 0;
      K.run = on && run ? 1 : 0;
      touch();
    };
    const center = () => { const r = stick.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    stick.addEventListener('pointerdown', e => { e.preventDefault(); sid = e.pointerId; stick.setPointerCapture(sid); const c = center(); apply(e.clientX - c[0], e.clientY - c[1]); });
    stick.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; const c = center(); apply(e.clientX - c[0], e.clientY - c[1]); });
    const end = e => { if (e.pointerId !== sid) return; sid = null; moving = false; apply(0, 0); };
    stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  }

  const tgt = [SPECIES.cat.target[0], SPECIES.cat.target[1], 0];
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); fail('Le rendu 3D a été interrompu par le navigateur. Recharge la page pour retrouver les animaux.'); });

  /* ---- taille du canevas ---- */
  const PR0 = Math.min(devicePixelRatio || 1, LOW ? 1.3 : 2);
  let pixelRatio = PR0, cw = 0, ch = 0;
  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * pixelRatio)), h = Math.max(1, Math.round(canvas.clientHeight * pixelRatio));
    if (w !== cw || h !== ch) { canvas.width = cw = w; canvas.height = ch = h; dirty = true; }
  };

  // Physique d'un personnage : marche relative à la caméra, saut, gravité, collisions avec les murs, les meubles, les troncs.
  // mx, mz : commande de déplacement (nulle pour ceux qu'on ne dirige pas), run : course.
  function physics(A, dt, mx, mz, run, fwx, fwz) {
    const kit = A.kit, sp = A.sp, drv = A.drive;
    if (A.held) {                                                  // dans les bras de l'humain (câlin) : il suit ses bras
      const h = A.held;
      kit.x = h.p[0]; kit.y = h.p[1]; kit.z = h.p[2]; kit.yaw = h.yaw; kit.dx = Math.cos(h.yaw); kit.dz = -Math.sin(h.yaw);
      kit.vy = 0; kit.speed = 0; kit.ground = true; kit.air = 0; kit.prep = 0; kit.lean *= Math.exp(-dt * 10);
      if (A.sitTarget) kit.sit = Math.min(1, kit.sit + dt / 0.8);
      kit.crouchV = 0; kit.crouch *= Math.exp(-dt * 8);
      return true;
    }
    if (A.pin) {                                                   // suspendu à la barre, en appui sur les barres parallèles : la scène le tient
      const p = A.pin;
      kit.x = p[0]; kit.y = p[1]; kit.z = p[2]; kit.yaw = p[3]; kit.dx = Math.cos(p[3]); kit.dz = -Math.sin(p[3]);
      kit.vy = 0; kit.speed = 0; kit.ground = true; kit.air = 0; kit.prep = 0; kit.sit = 0; kit.lean *= Math.exp(-dt * 10);
      kit.crouchV = 0; kit.crouch *= Math.exp(-dt * 8); A.jumpBuf = 0;
      return true;
    }
    if (A.hop) return hopStep(A, dt);                              // bond calculé (arbre à chat, fauteuil, pompon)
    if (A.rail) return railStep(A, dt);                            // trajet écrit d'avance (jeux scénarisés : la balle, le jeu à deux, la canne)
    if (drv) { mx = 0; mz = 1; fwx = drv.dx; fwz = drv.dz; run = false; }   // pendant la cinématique, c'est la scène qui conduit
    if (A.sitTarget) { mx = mz = 0; }
    // s'asseoir prend un peu plus d'une seconde, se relever est plus vif ; il attend d'être arrêté pour s'asseoir
    if (A.sitTarget) { if (kit.speed < 4 && kit.ground) kit.sit = Math.min(A.sitMax || 1, kit.sit + dt / 1.3); }
    else kit.sit = Math.max(0, kit.sit - dt / 0.6);
    if (A.kind === 'human') {
      // l'humain : il freine avant de faire demi-tour, tourne à vitesse limitée et se penche dans les virages (physique.js)
      const want = mx || mz ? [fwx * mz - fwz * mx, fwz * mz + fwx * mx] : null;
      const vmax = (drv ? drv.speed : run ? sp.run : sp.walk) * (1 - kit.sit);
      steerHuman(kit, dt, want, vmax, run);
    } else {
      if (mx || mz) {
        const ax = fwx * mz - fwz * mx, az = fwz * mz + fwx * mx, al = Math.hypot(ax, az);
        kit.dx = ax / al; kit.dz = az / al;
        let dy = Math.atan2(-kit.dz, kit.dx) - kit.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const turn = dy * (1 - Math.exp(-dt * 18));
        kit.yaw += turn; kit.lean += (clamp(turn / dt * 0.05, -0.16, 0.16) * kit.speed / sp.run - kit.lean) * (1 - Math.exp(-dt * 16));   // il se penche dans les virages
      } else kit.lean *= Math.exp(-dt * 16);
      kit.speed += ((mx || mz ? (drv ? drv.speed : run ? sp.run : sp.walk) * (1 - kit.sit) : 0) - kit.speed) * (1 - Math.exp(-dt * (run ? 10 : 18)));
    }
    if (A.sitTarget) { kit.speed *= Math.exp(-dt * 14); kit.lean *= Math.exp(-dt * 12); kit.prep = 0; A.jumpBuf = 0; }
    // saut : d'abord il se ramasse un court instant, puis il se détend
    if (A.jumpBuf > 0 && kit.ground && kit.prep <= 0) { kit.prep = PREP; A.jumpBuf = 0; }
    A.jumpBuf = Math.max(0, A.jumpBuf - dt);
    if (kit.prep > 0) { kit.prep -= dt; if (!kit.ground) kit.prep = 0; else if (kit.prep <= 0) { kit.vy = sp.jump; kit.ground = false; } }
    const x0 = kit.x, z0 = kit.z, cy0 = Math.cos(kit.yaw), sy0 = Math.sin(kit.yaw);
    kit.x = clamp(kit.x + kit.dx * kit.speed * dt, -ARENA + 8, ARENA - 8); kit.z = clamp(kit.z + kit.dz * kit.speed * dt, -ARENA + 8, ARENA - 8);
    const cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw), R = sp.bodyR;
    // plateformes et meubles : plus bas que leur dessus, on bute contre ; au-dessus, on peut s'y poser
    // les planches de l'arbre à chat (y0 > 0) laissent passer dessous qui est assez petit ; le socle (step) est une marche
    let floorY = 0, on = -1;
    pushOut(A, dt);                                               // le corps entier (avant, milieu, arrière, tête) hors des murs et des meubles
    // un sol en relief (le skatepark d'une extension : dalle, muret, plateforme, marches, plan incliné, tremplin) ; on y marche comme sur
    // des marches, on bute contre ce qui est trop haut d'un coup (le muret, le bord de la plateforme), on saute dessus
    const STEP = A.kind === 'human' ? 8 : A.kind === 'dog' ? 4 : 2.5;
    if (enRelief(kit.x, kit.z) || enRelief(x0, z0)) {
      const bxs = A.kind === 'human' ? 0 : 2, hgt = (x, z) => relief(x + bxs * cy0, z - bxs * sy0);
      const lim = kit.y + STEP;
      if (hgt(kit.x, kit.z) > lim) {                              // trop haut : on glisse le long (un axe à la fois)
        if (hgt(kit.x, z0) <= lim) kit.z = z0; else if (hgt(x0, kit.z) <= lim) kit.x = x0; else { kit.x = x0; kit.z = z0; }
      }
    }
    // contre un mur, il n'avance plus : les jambes s'arrêtent aussi (pas de marche sur place, le pied ne passe pas dans le mur)
    if (dt > 0 && kit.speed > 1) { const adv = ((kit.x - x0) * kit.dx + (kit.z - z0) * kit.dz) / dt; if (adv < kit.speed - 0.5) kit.speed = Math.max(0, adv); }
    for (let i = 0; i < SOLIDS.length; i++) {
      const tw = SOLIDS[i];
      if (tw.terrain) continue;                                   // les blocs d'un relief : voir relief()
      if (A.ghost && tw.chair) continue;                          // il s'assoit dans le fauteuil : on ne bute pas contre
      const bx = kit.x + 2 * cy, bz = kit.z - 2 * sy;    // centre du corps, un peu en avant de l'origine du modèle
      const nx = clamp(bx, tw.x - tw.w, tw.x + tw.w), nz = clamp(bz, tw.z - tw.d, tw.z + tw.d), ex = bx - nx, ez = bz - nz, d = Math.hypot(ex, ez);
      if (tw.step) { if (d < 2.5 && kit.y >= tw.h - 2.5 && tw.h > floorY) { floorY = tw.h; on = i; } continue; }
      if (tw.y0 && kit.y + sp.head < tw.y0) continue;
      if (!(kit.y < tw.h - 0.4) && d < 2.5 && tw.h > floorY) { floorY = tw.h; on = i; }
    }
    if (enRelief(kit.x, kit.z)) {                                   // le sol en relief sous le milieu du corps
      const g = relief(kit.x + 2 * cy, kit.z - 2 * sy);
      if (kit.y >= g - STEP && g > floorY) { floorY = g; on = -1; }
      if (kit.ground && kit.vy <= 0 && kit.y > floorY && kit.y - floorY < 1.6) kit.y = floorY;   // on descend la pente ou la marche sans décoller
    }
    kit.vy -= GRAVITY * dt; kit.y += kit.vy * dt;
    if (kit.y <= floorY) {
      if (!kit.ground) kit.crouchV += 22 * Math.min(1, -kit.vy / sp.jump);     // réception : les pattes amortissent
      kit.y = floorY; kit.vy = 0; kit.ground = true; kit.on = on;
    } else kit.ground = false;
    kit.phase += kit.speed * dt / (strideLength(kit.speed, sp.walk, sp.run, sp.gait.scale) * (sp.size || 1));   // le chat, plus petit que son modèle, fait de plus petits pas
    kit.air += ((kit.ground ? 0 : 1) - kit.air) * (1 - Math.exp(-dt * 28));
    // ressort amorti, calculé de façon implicite : il reste stable même quand l'image est saccadée
    const SPRING = 1040, DAMP = 64, goal = kit.prep > 0 ? 1 : (A.crouchGoal || 0);
    kit.crouchV = (kit.crouchV + dt * SPRING * (goal - kit.crouch)) / (1 + dt * DAMP + dt * dt * SPRING);
    kit.crouch = clamp(kit.crouch + kit.crouchV * dt, -0.3, 1.3);
    return kit.speed > 0.05 || !kit.ground || kit.air > 0.01 || kit.prep > 0 || Math.abs(kit.crouch) > 0.004 || Math.abs(kit.crouchV) > 0.02 || Math.abs(kit.lean) > 0.002 || Math.abs(A.sitTarget - kit.sit) > 0.004 || A.animator.busy;
  }
  // Trajet écrit d'avance : la scène donne, à chaque instant, la place, le cap et la vitesse (A.rail = { x, z, yaw, speed }).
  // Aucune physique : ni collision ni poussée, le plan a déjà tout vérifié ; les pattes suivent la vitesse donnée.
  function railStep(A, dt) {
    const kit = A.kit, sp = A.sp, R = A.rail;
    const turn = Math.atan2(Math.sin(R.yaw - kit.yaw), Math.cos(R.yaw - kit.yaw));
    kit.x = R.x; kit.z = R.z; kit.yaw = R.yaw; kit.dx = Math.cos(R.yaw); kit.dz = -Math.sin(R.yaw);
    kit.speed = Math.max(0, R.speed || 0); kit.y = R.y || 0; kit.vy = 0; kit.ground = true; kit.prep = 0; A.jumpBuf = 0;
    kit.air += (0 - kit.air) * (1 - Math.exp(-dt * 28));
    if (dt > 0) kit.lean += (clamp(turn / dt * 0.05, -0.16, 0.16) * kit.speed / sp.run - kit.lean) * (1 - Math.exp(-dt * 16));
    if (A.sitTarget) kit.sit = Math.min(A.sitMax || 1, kit.sit + dt / (R.sitT || 1.3)); else kit.sit = Math.max(0, kit.sit - dt / 0.6);
    kit.phase += kit.speed * dt / (strideLength(kit.speed, sp.walk, sp.run, sp.gait.scale) * (sp.size || 1));
    const SPRING = 1040, DAMP = 64, goal = A.crouchGoal || 0;
    kit.crouchV = (kit.crouchV + dt * SPRING * (goal - kit.crouch)) / (1 + dt * DAMP + dt * dt * SPRING);
    kit.crouch = clamp(kit.crouch + kit.crouchV * dt, -0.3, 1.3);
    return true;
  }
  // Bond calculé (arbre à chat, fauteuils, pompon) : une parabole exacte d'une place à l'autre (sans collisions),
  // sous la même gravité que les sauts ordinaires. Le corps finit de se tourner vers la réception pendant la montée,
  // au lieu de changer de cap d'un coup ; à la réception, les pattes amortissent selon la vitesse de chute.
  function hopStep(A, dt) {
    const kit = A.kit, H = A.hop, g = H.g || GRAVITY;
    H.t = Math.min(H.T, H.t + dt);
    const u = H.t / H.T;
    kit.x = lerp(H.a[0], H.b[0], u); kit.z = lerp(H.a[2], H.b[2], u);
    kit.y = H.a[1] + H.vy0 * H.t - 0.5 * g * H.t * H.t; kit.vy = H.vy0 - g * H.t;
    if (H.yaw1 !== undefined) { const w = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u), k = clamp(w / 0.6, 0, 1); kit.yaw = H.yaw0 + Math.atan2(Math.sin(H.yaw1 - H.yaw0), Math.cos(H.yaw1 - H.yaw0)) * k; }
    kit.dx = H.dx; kit.dz = H.dz; kit.speed = 0; kit.prep = 0; kit.ground = false; kit.sit = Math.max(0, kit.sit - dt / 0.3);
    kit.air += (1 - kit.air) * (1 - Math.exp(-dt * 28));
    if (H.t >= H.T) {
      kit.y = H.b[1]; kit.crouchV += 22 * Math.min(1.2, -kit.vy / A.sp.jump); kit.vy = 0; kit.ground = true; A.hop = null;
      if (H.yaw1 !== undefined) kit.yaw = H.yaw1;
    }
    const SPRING = 1040, DAMP = 64;
    kit.crouchV = (kit.crouchV + dt * SPRING * (0 - kit.crouch)) / (1 + dt * DAMP + dt * dt * SPRING);
    kit.crouch = clamp(kit.crouch + kit.crouchV * dt, -0.3, 1.3);
    return true;
  }
  // Le corps contre les murs et les meubles : quelques disques le long du corps (repère du personnage : décalage vers l'avant,
  // rayon, hauteur au-dessus des pieds). Un meuble plus bas que le disque ne le gêne pas : la tête du berger passe au-dessus
  // du canapé, mais pas à travers un mur ni la bibliothèque. Les fauteuils ne comptent que pour le corps (pas la tête),
  // sinon le berger ne pourrait plus se placer devant pour sauter dessus.
  const SOLID_DISCS = {
    cat: [[6.0 * CAT_SIZE, 3.2 * CAT_SIZE, 0], [0.5 * CAT_SIZE, 4.6 * CAT_SIZE, 0], [-5.5 * CAT_SIZE, 4.0 * CAT_SIZE, 0], [10 * CAT_SIZE, 2.6 * CAT_SIZE, 10 * CAT_SIZE, 'head']],
    dog: [[8.0, 6.2, 0], [0, 6.6, 0], [-8.0, 6.4, 0], [18.0, 4.6, 18, 'head']],          // la tête et le museau
    // l'humain : le tronc, les deux épaules (bras compris, 5e valeur : décalage sur le côté) et le pas devant lui
    human: [[1.5, 9.5, 0], [0, 7, 0, null, 9], [0, 7, 0, null, -9], [9, 7, 0], [-6, 7, 0]],
  };
  function pushOut(A, dt) {
    const kit = A.kit, sp = A.sp, cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw), DS = SOLID_DISCS[A.kind];
    for (let it = 0; it < 2; it++) for (const [off, R, hy, tag, side = 0] of DS) {
      for (let i = 0; i < SOLIDS.length; i++) {
        const tw = SOLIDS[i];
        if (tw.step || tw.terrain || (A.ghost && tw.chair) || (tag && tw.chair) || (tw.basket && A.inBasket) || (tag && tw.palm && A.clawing) || (tw.bag && A.boxing)) continue;
        if (tw.y0 && kit.y + sp.head < tw.y0) continue;
        if (!(kit.y + hy < tw.h - 0.4)) continue;                  // le dessus du meuble est plus bas : on passe au-dessus
        const bx = kit.x + off * cy + side * sy, bz = kit.z - off * sy + side * cy;
        const nx = clamp(bx, tw.x - tw.w, tw.x + tw.w), nz = clamp(bz, tw.z - tw.d, tw.z + tw.d), ex = bx - nx, ez = bz - nz, d = Math.hypot(ex, ez);
        if (d >= R) continue;
        let ux, uz, m;
        if (d > 1e-4) { ux = ex / d; uz = ez / d; m = R - d; }
        else {                                                     // le centre du disque est entré dans la boîte : on sort par le côté le plus proche
          const gx = [tw.x + tw.w - bx, bx - (tw.x - tw.w)], gz = [tw.z + tw.d - bz, bz - (tw.z - tw.d)], g = Math.min(...gx, ...gz);
          ux = g === gx[0] ? 1 : g === gx[1] ? -1 : 0; uz = ux ? 0 : g === gz[0] ? 1 : -1; m = g + R;
        }
        if (tw.chair) m = Math.min(m, 45 * dt);                    // en se relevant d'un fauteuil, on s'en écarte en douceur
        kit.x += ux * m; kit.z += uz * m;
      }
    }
  }
  // Les trois personnages ne se traversent pas : chacun est approché par deux disques (avant et arrière du corps) ;
  // le plus léger s'écarte davantage (le chat cède devant le berger, le berger devant l'humain).
  // (le berger a un troisième disque pour la tête, loin devant : elle n'entre pas dans les jambes de l'humain)
  const discs = A => { const k = A.kit, D = A.sp.discs, c = Math.cos(k.yaw), s = Math.sin(k.yaw), out = [[k.x + D[0] * c, k.z - D[0] * s, D[2]], [k.x + D[1] * c, k.z - D[1] * s, D[2]]]; if (D[3]) out.push([k.x + D[3] * c, k.z - D[3] * s, D[4]]); return out; };
  const MASS = { cat: 1, dog: 4, human: 9 };
  function separate(A, B, fixA = false, fixB = false) {
    if (Math.abs(A.kit.y - B.kit.y) > 10) return false;
    let best = null;
    for (const p of discs(A)) for (const q of discs(B)) {
      const R = p[2] + q[2], ex = p[0] - q[0], ez = p[1] - q[1], d = Math.hypot(ex, ez);
      if (d < R && d > 1e-4 && (!best || R - d > best.m)) best = { ux: ex / d, uz: ez / d, m: R - d };
    }
    if (!best) return false;
    const mass = X => (X === dog && acti.panier.on ? 400 : MASS[X.kind]);    // couché dans son panier, le berger ne bouge pas
    const wa = fixA ? 0 : fixB ? 1 : mass(B) / (mass(A) + mass(B)), wb = fixB ? 0 : 1 - wa;
    A.kit.x += best.ux * best.m * wa; A.kit.z += best.uz * best.m * wa;
    B.kit.x -= best.ux * best.m * wb; B.kit.z -= best.uz * best.m * wb;
    return true;
  }

  // outil de mise au point : index.html?debug expose la scène dans la console
  // mise au point : de combien le corps (ses disques) entre dans un mur ou un meuble, avec les mêmes exceptions que pushOut
  const DEBUG = /[?&]debug\b/.test(location.search), PEN = {};
  function penetration(A) {
    const kit = A.kit, cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw);
    let worst = 0, what = -1;
    for (const [off, R, hy, tag, side = 0] of SOLID_DISCS[A.kind]) for (let i = 0; i < SOLIDS.length; i++) {
      const tw = SOLIDS[i];
      if (tw.step || tw.terrain || (A.ghost && tw.chair) || (tag && tw.chair) || (tw.basket && A.inBasket) || (tag && tw.palm && A.clawing) || (tw.bag && A.boxing)) continue;
      if (tw.y0 && kit.y + A.sp.head < tw.y0) continue;
      if (!(kit.y + hy < tw.h - 0.4)) continue;
      const bx = kit.x + off * cy + side * sy, bz = kit.z - off * sy + side * cy, nx = clamp(bx, tw.x - tw.w, tw.x + tw.w), nz = clamp(bz, tw.z - tw.d, tw.z + tw.d);
      const p = R - Math.hypot(bx - nx, bz - nz);
      if (p > worst) { worst = p; what = i; }
    }
    return [worst, what];
  }
  // mise au point : chaque corps en sphères et capsules (monde) ; on mesure de combien elles entrent dans les autres corps,
  // les meubles (boîtes, avec leur hauteur) et le sac ; la pire valeur est gardée scène par scène, avec la paire en cause
  const FUSE = {};
  const PROX = {
    cat: { sph: [[B_HEAD, CAT_SHAPE.HEAD_C, 2.6, 'tête'], [B_THORAX, [2.4, 9.4, 0], 3.5, 'poitrail'], [B_LUMBAR, [-2.2, 9.6, 0], 3.3, 'ventre'], [B_PELVIS, [-6.2, 9.0, 0], 3.2, 'croupe']], leg: [1.1, 0.85, 0.6] },
    dog: { sph: [[B_HEAD, AUSSIE_SHAPE.h2w(0, 0, 0), 3.1, 'tête'], [B_HEAD, AUSSIE_SHAPE.h2w(3.0, -1.3, 0), 1.6, 'museau'], [B_THORAX, [5, 16, 0], 4.5, 'poitrail'], [B_LUMBAR, [-2.5, 16.3, 0], 4.2, 'ventre'], [B_PELVIS, [-9, 16, 0], 4.2, 'croupe']], leg: [1.8, 1.3, 0.9] },
  };
  function bodyParts() {
    const out = [];
    for (const A of actors) {
      const Bn = A.rig.bones, M = A.M, s = A.sp.size || 1, D = PROX[A.kind], J = A === cat ? CAT_J : DOG_J;
      const bp = (b, q) => m4pt(M, m4pt(Bn.subarray(b * 16, b * 16 + 16), q));
      for (const [b, q, r, n] of D.sph) out.push({ A, n, a: bp(b, q), b: null, r: r * s });
      for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) out.push({ A, n: 'patte' + i + '.' + k, a: bp(legBone(i, k), J[i][k]), b: bp(legBone(i, k), J[i][k + 1]), r: D.leg[k] * s, leg: true, foot: k === 2 });
    }
    const P = human.animator.out.P, HB = human.B, w = n => m4pt(human.M, P[HB[n]]);
    const cap = (n1, n2, r, n) => out.push({ A: human, n, a: w(n1), b: w(n2), r, leg: /Leg|Foot/.test(n1), foot: /Foot/.test(n1) });
    // (mesures du mannequin, human/body.js : 97 de haut, hanches et poitrine plus larges que profondes : deux capsules côte à côte)
    const ws = (n, dz, dy = 0) => m4pt(human.M, [P[HB[n]][0], P[HB[n]][1] + dy, P[HB[n]][2] + dz]);
    for (const dz of [-4.2, 4.2]) {
      out.push({ A: human, n: 'bassin', a: ws('Hips', dz), b: ws('Spine1', dz), r: 5.6 });
      out.push({ A: human, n: 'torse', a: ws('Spine1', dz * 1.1), b: ws('Spine2', dz * 1.1, 5), r: 6.0 });
    }
    cap('Neck', 'Head', 3.0, 'cou');
    { const h = w('Head'), n = w('Neck'), d = vnorm(vsub(h, n)); out.push({ A: human, n: 'tête', a: vadd(h, vscale(d, 5.3)), b: null, r: 6.2 }); }
    for (const S of ['Left', 'Right']) {
      cap(S + 'Arm', S + 'ForeArm', 2.9, S + ' bras'); cap(S + 'ForeArm', S + 'Hand', 2.1, S + ' avant-bras');
      cap(S + 'UpLeg', S + 'Leg', 4.6, S + ' cuisse'); cap(S + 'Leg', S + 'Foot', 3.0, S + ' mollet'); cap(S + 'Foot', S + 'ToeBase', 2.0, S + ' pied');
    }
    return out;
  }
  // distance entre deux segments (capsules) ; un point = segment nul
  function segDist(p1, q1, p2, q2) {
    const d1 = vsub(q1, p1), d2 = vsub(q2, p2), r = vsub(p1, p2), a = vdot(d1, d1), e = vdot(d2, d2), f = vdot(d2, r);
    let s2 = 0, t2 = 0;
    if (a < 1e-9 && e < 1e-9) return Math.hypot(...r);
    if (a < 1e-9) t2 = clamp(f / e, 0, 1);
    else {
      const c = vdot(d1, r);
      if (e < 1e-9) s2 = clamp(-c / a, 0, 1);
      else { const b = vdot(d1, d2), den = a * e - b * b; s2 = den > 1e-9 ? clamp((b * f - c * e) / den, 0, 1) : 0; t2 = (b * s2 + f) / e; if (t2 < 0) { t2 = 0; s2 = clamp(-c / a, 0, 1); } else if (t2 > 1) { t2 = 1; s2 = clamp((b - c) / a, 0, 1); } }
    }
    const c1 = vadd(p1, vscale(d1, s2)), c2 = vadd(p2, vscale(d2, t2));
    return Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]);
  }
  const boxPen = (p, r, tw) => { const nx = clamp(p[0], tw.x - tw.w, tw.x + tw.w), ny = clamp(p[1], tw.y0 || 0, tw.h), nz = clamp(p[2], tw.z - tw.d, tw.z + tw.d); return r - Math.hypot(p[0] - nx, p[1] - ny, p[2] - nz); };
  const sceneOf = A => A.kind + ':' + (acti.busyFor(A) ? (acti.panier.on && A === dog ? 'panier-' + acti.panier.phase : acti.st.kind + '-' + acti.st.phase) : fauteuils.busy(A) ? 'fauteuil-' + fauteuils.phase(A) : litiere.busyFor(A) ? 'litiere-' + litiere.st.phase : inJouer(A) ? 'jouer-' + jouer.st.phase : (A.repas && A.repas.busy()) ? 'repas' : (A.eau && A.eau.busy()) ? 'eau' : (A === cat && jeux.busy()) ? 'arbre-' + jeux.st.phase : habits.busy(A) ? 'habitude-' + habits.name(A) : A.hop ? 'bond' : 'libre');
  const note = (A, what, pen) => { if (pen < 0.6) return; const k = sceneOf(A) + ' | ' + what; if (!FUSE[k] || FUSE[k] < pen) FUSE[k] = +pen.toFixed(2); };
  function fusionCheck() {
    const parts = bodyParts();
    // les corps entre eux
    for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
      const P = parts[i], Q = parts[j];
      if (P.A === Q.A) continue;
      const pen = P.r + Q.r - segDist(P.a, P.b || P.a, Q.a, Q.b || Q.a);
      if (pen > 0.6) { note(P.A, P.n + ' ↔ ' + Q.A.kind + ' ' + Q.n, pen); note(Q.A, Q.n + ' ↔ ' + P.A.kind + ' ' + P.n, pen); }
    }
    // les meubles et les murs (les pieds peuvent se poser sur une marche)
    for (const P of parts) {
      for (let i = 0; i < SOLIDS.length; i++) {
        const tw = SOLIDS[i]; if (tw.bag || tw.terrain || (tw.step && P.leg) || (tw.chair && fauteuils.busy(P.A)) || (tw.basket && P.A.inBasket)) continue;   // assis dans son fauteuil, couché dans son panier : c'est voulu
        let pen = -1e9;
        for (const u of P.b ? [0, 0.25, 0.5, 0.75, 1] : [0]) { const q = P.b ? vadd(P.a, vscale(vsub(P.b, P.a), u)) : P.a; pen = Math.max(pen, boxPen(q, P.r, tw)); }
        if (pen > 0.6) note(P.A, P.n + ' ↔ meuble ' + i + (tw.chair ? ' (fauteuil)' : tw.step ? ' (marche)' : tw.basket ? ' (panier)' : tw.palm ? ' (palmier)' : '') + ' h' + tw.h.toFixed(0), pen);
      }
      exEach('penetre', P, note, segDist);                       // ce qu'une extension fait bouger (le sac de frappe)
      // le sol
      const lo = Math.min(P.a[1], P.b ? P.b[1] : P.a[1]);
      if (!P.foot && P.r - lo > 1.2 && !P.leg) note(P.A, P.n + ' ↔ sol', P.r - lo);
    }
  }
  if (DEBUG) window.ChatMalo = { zoomies, betises, habits, cat, dog, human, crow, crowClear, jeux, repas, eau, acti, fauteuils, jouer, litiere, free, setFree, trees, VIEW, cam, state, keys, doF, fAction, setCtrl, SOLIDS, PEN, FUSE, bodyParts, set dtMax(v) { DT_MAX = v; }, set skip(v) { SKIP = v; }, get eye() { return eyeNow; }, get tgt() { return tgt; }, inRoom, toL, toW, musique, photo, goTo, HOOKS, get catBodies() { return catBodies; } };
  if (DEBUG) for (const h of HOOKS) Object.assign(window.ChatMalo, h.debug || {});

  /* ---- ce qui est dans le champ (pour ne pas dessiner ce qu'on ne voit pas : aucune différence à l'image) ---- */
  // un animal : une sphère autour de son maillage au repos, très large (les poses s'écartent du repos : bond, boxe,
  // queue dressée), poils compris ; rangée en boîte (repère monde)
  const restOf = mesh => mesh.rest || (mesh.rest = (() => {
    const b = bbox(mesh.pos), c = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2];
    let fur = 0; for (let i = 3; i < mesh.fur.length; i += 4) fur = Math.max(fur, mesh.fur[i]);
    return { c, r: Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]) / 2, fur };
  })());
  const actorBox = A => {
    const R = restOf(A.mesh), c = m4pt(A.M, R.c), r = (A.sp.size || 1) * (R.r * 1.5 + R.fur * 1.6);
    return [c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r];
  };
  const humanBox = () => { const k = human.kit; return [k.x - 75, k.y - 10, k.z - 75, k.x + 75, k.y + 190, k.z + 75]; };
  // les couches de poils : autant que demandé de près ; de loin, quand le poil ne fait plus que quelques pixels à l'écran,
  // il en faut moins pour la même image (on garde toujours au moins 2,5 couches par pixel d'épaisseur du poil, et 12 au moins)
  const shellsFor = (A, focal, eye) => {
    const R = restOf(A.mesh), s = A.sp.size || 1, c = m4pt(A.M, R.c);
    const px = R.fur * state.furLen * s * focal / Math.max(1, Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]));
    const n = Math.ceil(2.5 * px / 4) * 4;
    return Math.min(state.shells, Math.max(12, n));
  };
  // le salon, en boîte (repère monde) : si on ne le voit pas, sa carte d'ombres du soleil couchant n'a pas besoin d'être refaite
  const roomBox = (() => {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const x of [ROOM.x0 - 12, ROOM.x1 + 12]) for (const y of [-2, ROOM.h + 10]) for (const z of [ROOM.z0 - 12, ROOM.z1 + 12]) { const p = toW(x, y, z); for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], p[i]); b[i + 3] = Math.max(b[i + 3], p[i]); } }
    return b;
  })();

  /* ---- boucle d'affichage ---- */
  let SKIP = 0, skipN = 0;
  let DT_MAX = 0.05, last = 0, ft = 16, ftClock = 0, frames = 0, animT = 0;
  syncUI();
  loader.hidden = true;
  // au démarrage, une bulle annonce les nouveautés (et dit de quelle version il s'agit) ; la toucher ouvre l'aide
  // (fermée d'un toucher, sur la croix ou sur la bulle, elle ne revient plus avant la version suivante)
  const news = $('#news');
  if (news) {
    const ver = (news.querySelector('small') || news).textContent, KEY = 'chatmalo-news-vue';
    let seen = ''; try { seen = localStorage.getItem(KEY) || ''; } catch (e) { /* stockage refusé : la bulle revient à chaque fois */ }
    const hide = () => { news.hidden = true; }, closed = () => { hide(); try { localStorage.setItem(KEY, ver); } catch (e) { /* tant pis */ } };
    if (seen !== ver) {
      news.hidden = false;
      news.addEventListener('click', () => { closed(); openCat('cat-news'); });
      const x = $('#news-x'); if (x) x.addEventListener('click', e => { e.stopPropagation(); closed(); });   // la croix : fermer sans ouvrir l'aide
      setTimeout(hide, 14000);
    }
  }

  function frame(ms) {
    requestAnimationFrame(frame);
    const t = ms / 1000; let dt = Math.min(DT_MAX, Math.max(0.001, t - last)); last = t;
    const realDt = dt;
    musique.tick(realDt);
    if (exAny('avant', realDt)) dirty = true;                  // l'extension, avant tout (le concours en rythme)
    if (acti.fx.stop > 0) { acti.fx.stop -= dt; dt *= 0.07; dirty = true; }   // l'impact d'un coup : un court arrêt sur image
    if (photo.on) { dt = 1e-4; dirty = true; }                  // mode photo : la scène est figée (la caméra, elle, bouge)
    resize();
    const idle = t - lastInput > 3.5;
    if (ptrs.size === 0) {                                  // inertie puis rotation automatique
      if (Math.abs(cam.vaz) + Math.abs(cam.vel) > 1e-4) { cam.az += cam.vaz; cam.el += cam.vel; cam.vaz *= 0.90; cam.vel *= 0.90; dirty = true; }
      if (state.rot && idle) { cam.az += dt * 0.20; dirty = true; }
    }
    cam.el = clamp(cam.el, 0.03, 1.45); cam.dist = clamp(cam.dist, 22, Math.max(ctrl.sp.camMax || 450, jeux.cinematic ? 190 : 0, inJouer(ctrl) ? 360 : 0, fauteuils.busy(ctrl) ? 220 : 0, litiere.busyFor(ctrl) ? 200 : 0, acti.busyFor(ctrl) ? 220 : 0));   // l'arbre à chat entier, le lancer de balle demandent plus de recul
    const fwx = -Math.sin(cam.az), fwz = -Math.cos(cam.az);
    let active = false;
    const jg = jeux.update(dt, cat);                          // l'arbre à chat : grimper, redescendre, jouer
    // le repas : chacun mange dans sa gamelle
    // (et l'eau : celle des deux scènes qui est en cours conduit l'animal)
    const pickMeal = (a, b, W) => W.busy() ? b : a;
    const meal = { cat: pickMeal(repas.cat.update(dt, cat), eau.cat.update(dt, cat), eau.cat), dog: pickMeal(repas.dog.update(dt, dog), eau.dog.update(dt, dog), eau.dog) };
    cat.meal = meal.cat; dog.meal = meal.dog;
    // les fauteuils (chacun le sien) et les jeux de l'humain avec le chat ou le berger
    const fz = { cat: fauteuils.update(dt, cat), dog: fauteuils.update(dt, dog), human: fauteuils.update(dt, human) };
    const jo = jouer.update(dt, { human, cat, dog });
    const lt = litiere.update(dt, { cat, human, dog });       // la litière, le pipi contre un arbre (chat ou chien)
    const ac = acti.update(dt, { cat, dog, human });          // jouets, câlins, promenade, punching-ball
    // les extensions (le skate, le sac) : elles disent qui elles conduisent (lock) et s'il faut redessiner
    const exLock = {};
    for (const h of HOOKS) if (h.maj) { const r = h.maj(dt, realDt); if (!r) continue; if (r.dirty) dirty = true; for (const k in r.lock || {}) exLock[k] = exLock[k] || r.lock[k]; }
    const zm = zoomies.update(dt, cat);                        // les zoomies : c'est la scène qui conduit le chat
    if (zoomies.busy()) dirty = true;
    // les bibelots : ceux qui tombent, ceux qu'on bouscule par terre (chacun de nos trois personnages, ses disques)
    const kickers = []; for (const P of [cat, dog, human]) for (const d of discs(P)) kickers.push([d[0], d[1], d[2], P.kit.y, Math.abs(P.kit.speed || 0)]);
    const bt = betises.update(dt, cat, kickers, btBlocked);
    if (betises.busy() || betises.moving) dirty = true;
    let crowIn = null;
    if (state.crow) {                                          // la corneille dirigée : les mêmes commandes que les autres, relatives à la caméra
      const mx = keys.right - keys.left, mz = keys.up - keys.down;
      crowIn = { wx: fwx * mz - fwz * mx, wz: fwz * mz + fwx * mx, mx, mz, run: !!keys.run, jump: !!keys.jump, jumpHit: !!keys.jump && !crowKeys.jumpWas, dive: !!crowKeys.dive };
      crowKeys.jumpWas = keys.jump;
    }
    crow.update(dt, p => Math.min(...[cat, dog, human].map(A => Math.hypot(A.kit.x - p[0], A.kit.z - p[2]) + Math.max(0, p[1] - A.kit.y - 40))), crowIn);   // la corneille : qui s'approche trop la fait s'envoler
    if (state.crow) {                                          // posée ou en rase-mottes, elle contourne le chat, le berger, l'humain
      const cp = crow.c.p;
      for (const A of [cat, dog, human]) {
        if (cp[1] > A.kit.y + (A === human ? 165 : A === dog ? 48 : 26)) continue;
        for (const q of discs(A)) { const ex = cp[0] - q[0], ez = cp[2] - q[1], d = Math.hypot(ex, ez), R = q[2] + 5; if (d < R && d > 1e-4) { cp[0] += ex / d * (R - d); cp[2] += ez / d * (R - d); } }
      }
    }
    if (ac.human.sit !== undefined) human.sitTarget = ac.human.sit;
    cat.fz = fz.cat; dog.fz = fz.dog; cat.jo = jo.cat; dog.jo = jo.dog; cat.lt = lt.cat; dog.lt = lt.dog; cat.ac = ac.cat; dog.ac = ac.dog;
    cat.drive = zm.drive || bt.drive || jg.drive || meal.cat.drive || fz.cat.drive || jo.cat.drive || lt.cat.drive || ac.cat.drive; cat.crouchGoal = zm.crouch || bt.crouch || jg.crouch || meal.cat.crouch || fz.cat.crouch || jo.cat.crouch || lt.cat.crouch || ac.cat.crouch;
    dog.drive = meal.dog.drive || fz.dog.drive || jo.dog.drive || lt.dog.drive || ac.dog.drive; dog.crouchGoal = meal.dog.crouch || fz.dog.crouch || jo.dog.crouch || lt.dog.crouch || ac.dog.crouch;
    human.drive = fz.human.drive || jo.human.drive || lt.human.drive || ac.human.drive || null;
    cat.rail = jo.cat.rail || ac.cat.rail || null; dog.rail = jo.dog.rail || ac.dog.rail || null;   // trajets écrits d'avance
    cat.ghost = fz.cat.ghost; dog.ghost = fz.dog.ghost; human.ghost = fz.human.ghost;
    dog.inBasket = !!ac.dog.inBasket;                          // dans son panier : le bord ne le repousse pas
    cat.clawing = acti.st.kind === 'griffes';                  // il fait ses griffes : sa tête peut toucher le tronc
    const locked = { cat: exLock.cat || zm.lock || bt.lock || jg.lock || meal.cat.lock || fz.cat.lock || jo.cat.lock || lt.cat.lock || ac.cat.lock, dog: exLock.dog || meal.dog.lock || fz.dog.lock || jo.dog.lock || lt.dog.lock || ac.dog.lock, human: exLock.human || fz.human.lock || jo.human.lock || lt.human.lock || ac.human.lock };
    const moving = keys.up || keys.down || keys.left || keys.right || keys.jump;
    for (const A of actors) habits.update(dt, A, { free: freeFor(A) && !A.held, input: A === ctrl && !state.freeCam && !state.crow && !!moving, outdoor: inRoom(A.kit.x, A.kit.z) < 0.5 });
    if (habits.busy(cat) || habits.busy(dog) || habits.dirt().length || acti.fx.dust.length) dirty = true;
    for (const A of [...actors, human]) {
      const mine = A === ctrl && !state.freeCam && !state.crow && !locked[A.kind];
      active = physics(A, dt, mine ? keys.right - keys.left : 0, mine ? keys.up - keys.down : 0, mine && keys.run, fwx, fwz) || active;
    }
    // chacun garde sa place (sauf pendant une scène à deux : jeu, câlin, promenade, fauteuil, bond) ; puis personne ne reste dans un mur
    const walkLeash = acti.st.kind === 'promenade' && acti.st.phase === 'walk';   // en promenade, l'humain et le berger marchent librement : ils s'écartent l'un de l'autre
    const playing = acti.st.kind === 'jeu';                    // le chat et le berger qui jouent ensemble : leurs corps se repoussent comme d'habitude
    const together = A => A.rail || A.held || A.hop || occupeJeu(A) || zoomies.busyFor(A) || betises.busyFor(A) || inJouer(A) || (acti.busyFor(A) && !(A === dog && acti.panier.on) && !(walkLeash && A !== cat) && !(playing && A !== human)) || fauteuils.busy(A) || litiere.busyFor(A) || (A === cat && jeux.busy());
    // celui qui est pris par une scène ne bouge pas : c'est l'autre qui s'écarte (s'ils sont tous deux dans une scène, elle les place)
    for (const [A, B] of [[cat, dog], [cat, human], [dog, human]]) {
      const ta = together(A), tb = together(B);
      if (ta && tb) continue;
      if (separate(A, B, ta, tb)) { if (!ta) pushOut(A, dt); if (!tb) pushOut(B, dt); }
    }
    // un jouet par terre roule devant les pattes et les pieds ; ce qu'une extension fait bouger (le sac) ne traverse personne
    {
      const near = HOOKS.filter(h => h.pres && h.pres());
      const nearToy = [cat, dog, human].some(A => Object.values(acti.toys).some(T => !T.held && Math.hypot(A.kit.x - T.p[0], A.kit.z - T.p[2]) < 40));
      if ((near.length || nearToy) && cat.M && dog.M && human.M) { const parts = bodyParts(); for (const h of near) h.contact(parts); if (nearToy) acti.toyBump(parts); }
    }
    if (DEBUG) for (const A of [cat, dog, human]) {               // mise au point : la pire pénétration, scène par scène
      const [p, i] = penetration(A); if (p < 0.3) continue;
      const key = A.kind + ':' + (acti.busyFor(A) ? 'acti-' + (acti.panier.on && A === dog ? 'panier-' + acti.panier.phase : acti.st.kind + '-' + acti.st.phase) : fauteuils.busy(A) ? 'fauteuil' : litiere.busyFor(A) ? 'litiere' : inJouer(A) ? 'jouer' : A.hop ? 'hop' : 'libre');
      if (!PEN[key] || PEN[key][0] < p) PEN[key] = [+p.toFixed(2), i, +A.kit.x.toFixed(1), +A.kit.z.toFixed(1), +A.kit.y.toFixed(1)];
    }
    const mealCine = ctrl.repas && ctrl.repas.cinematic ? ctrl.repas : ctrl.eau && ctrl.eau.cinematic ? ctrl.eau : null;
    const actMoving = acti.busy() || acti.panier.on || acti.hearts.length || Object.values(acti.toys).some(T => T.wob > 0.2 || T.p[1] > 0.01);
    if (promptNote > 0 || jeux.cinematic || jouer.busy() || repas.cat.busy() || repas.dog.busy() || eau.cat.busy() || eau.dog.busy() || eau.cat.ripples.length || eau.dog.ripples.length || litiere.busy() || litiere.drops.length || actMoving || state.freeCam) dirty = true;
    for (const A of [cat, dog, human]) if (fauteuils.busy(A)) dirty = true;
    promptNote = Math.max(0, promptNote - dt);
    // les fauteuils : la caméra se place de trois quarts, côté salon, pendant le saut ou pendant qu'il s'assoit (et tant qu'il y reste)
    const fzSrc = fauteuils.busy(ctrl) && fauteuils.phase(ctrl) !== 'toFront' ? { st: fauteuils.S(ctrl), CAM: fauteuils.camOf(ctrl) } : null;
    const ltSrc = litiere.cinematic && litiere.busyFor(ctrl) ? { st: litiere.st, CAM: litiere.camOf() } : null;
    const acCam = acti.busyFor(ctrl) ? acti.camOf(ctrl) : null, acSrc = acCam ? { st: acti.stOf(ctrl), CAM: acCam } : null;
    const zmCam = zoomies.busyFor(ctrl) ? zoomies.camOf() : null, zmSrc = zmCam ? { st: zoomies.st, CAM: zmCam } : null;
    const btCam = betises.busyFor(ctrl) ? betises.camOf() : null, btSrc = btCam ? { st: betises.st, CAM: btCam } : null;
    const cineSrc = state.freeCam || state.crow || photo.on ? null : jeux.cinematic ? jeux : jouer.cinematic && inJouer(ctrl) ? jouer : mealCine || fzSrc || ltSrc || acSrc || zmSrc || btSrc, cine = !!cineSrc;
    const cineCam = cineSrc === jouer ? jouer.camOf(cat, dog) : cineSrc ? cineSrc.CAM : null;
    if (cine) {                                               // cadrage de la scène : la caméra glisse vers un plan de trois quarts
      const C = cineCam, k = 1 - Math.exp(-dt * 2.0);
      for (let i = 0; i < 3; i++) tgt[i] += (C.tgt[i] - tgt[i]) * k;
      if (!cineSrc.st.camFree) {
        cam.az += Math.atan2(Math.sin(C.az - cam.az), Math.cos(C.az - cam.az)) * k;
        cam.el += (C.el - cam.el) * k; cam.dist += (C.dist - cam.dist) * k; cam.vaz = cam.vel = 0;
      }
    } else {
    // la caméra suit le personnage qu'on dirige (ou la corneille ; en vol, elle se range peu à peu derrière elle)
      const k = ctrl.kit, T0 = ctrl.sp.target, cy = Math.cos(k.yaw), sy = Math.sin(k.yaw);
      const cp = crow.c.p, g3 = state.crow ? [cp[0], cp[1] + 5, cp[2]] : [k.x + T0[0] * cy, T0[1] + k.y, k.z - T0[0] * sy];
      if (state.crow) {
        const fl = crow.flying;
        if (fl !== crowCam.fl) { crowCam.fl = fl; crowCam.at = t; }
        if (fl && ptrs.size === 0 && t - lastInput > 1.2) { const behind = Math.atan2(-Math.cos(crow.c.yaw), Math.sin(crow.c.yaw)); cam.az += Math.atan2(Math.sin(behind - cam.az), Math.cos(behind - cam.az)) * (1 - Math.exp(-dt * 0.9)); dirty = true; }
        // à l'envol, la caméra prend un peu de recul ; posée, elle se rapproche (sauf si l'on vient de zoomer soi-même)
        if (t - crowCam.at < 3 && lastInput < crowCam.at) { cam.dist += ((fl ? 100 : 62) - cam.dist) * (1 - Math.exp(-dt * 1.2)); dirty = true; }
      }
      // sur la planche : la caméra se range derrière le chat (sauf si l'on vient de la tourner soi-même) et suit les sauts en douceur
      const camX = state.crow ? null : exFirst('camera'), riding = !!camX;   // une extension qui mène la caméra (sur la planche)
      if (riding && (TOUCH || ptrs.size === 0) && (TOUCH || t - lastInput > 0.9)) {
        const G = camX(), kk = 1 - Math.exp(-dt * 4.2);
        cam.az += Math.atan2(Math.sin(G.az - cam.az), Math.cos(G.az - cam.az)) * kk; cam.el += (G.el - cam.el) * kk; cam.dist += (G.dist - cam.dist) * kk; dirty = true;
      }
      for (let i = 0; i < 3; i++) if (Math.abs(g3[i] - tgt[i]) > 1e-3) { tgt[i] += (g3[i] - tgt[i]) * (1 - Math.exp(-dt * (camBack > 0 ? 3 : riding && i === 1 ? 4 : 12))); dirty = true; }
    }
    if (wasCine && !cine) camBack = 1.5;                       // retour en douceur derrière le personnage
    if (wasCine !== cine) document.body.classList.toggle('cine', cine);   // l'interface s'efface pendant la scène
    wasCine = cine; camBack = Math.max(0, camBack - dt);
    // caméra libre : elle avance là où elle regarde, se décale de côté, monte (Espace) et descend (X)
    if (state.freeCam) {
      const K = free.keys, f = freeDir(), r = [Math.cos(free.yaw), 0, -Math.sin(free.yaw)];
      const sp = (K.run ? 300 : 95) * dt, mv = [0, 0, 0];
      for (let i = 0; i < 3; i++) mv[i] = (f[i] * (K.up - K.down) + r[i] * (K.right - K.left)) * sp + (i === 1 ? (K.jump - K.sink) * sp * 0.8 : 0);
      for (let i = 0; i < 3; i++) free.p[i] += mv[i];
      free.p[0] = clamp(free.p[0], -ARENA * 1.6, ARENA * 1.6); free.p[2] = clamp(free.p[2], -ARENA * 1.6, ARENA * 1.6); free.p[1] = clamp(free.p[1], 2, 900);
    }
    if (!dirty && !state.anim && !active) return;
    dirty = false;
    if (state.anim) animT += dt * 2;

    const asp = cw / ch;
    const fovy = asp > 1.25 ? 35 * Math.PI / 180 : 2 * Math.atan(Math.tan(17.5 * Math.PI / 180) * 1.25 / asp);
    let eyeW, view;
    if (state.freeCam) { const f = freeDir(); eyeW = free.p.slice(); view = m4look(eyeW, vadd(eyeW, f), [0, 1, 0]); }
    else {
      const ce = Math.cos(cam.el), tg = tgt;
      eyeW = [tg[0] + cam.dist * ce * Math.sin(cam.az), tg[1] + cam.dist * Math.sin(cam.el), tg[2] + cam.dist * ce * Math.cos(cam.az)];
      if (!state.crow) eyeW = roomCam(tg, eyeW);
      // un gros coup au concours : la caméra encaisse (secousse brève qui s'amortit vite)
      const sh = acti.fx.shake || 0;
      if (sh > 0.02) { eyeW = [eyeW[0] + (Math.random() - 0.5) * sh * 2.4, eyeW[1] + (Math.random() - 0.5) * sh * 1.8, eyeW[2] + (Math.random() - 0.5) * sh * 2.4]; acti.fx.shake = sh * Math.exp(-realDt * 10); dirty = true; } else acti.fx.shake = 0;
      view = m4look(eyeW, tg, [0, 1, 0]);
    }
    eyeNow = eyeW;
    const VPw = m4mul(m4persp(fovy, asp, state.freeCam ? 1 : 2, 3200), view);
    const focalPx = ch / 2 / Math.tan(fovy / 2);               // pixels par unité, à une unité de distance
    // les « BAM ! » du concours de boxe et les petits textes des agrès, posés à l'écran sur leur point du monde
    {
      const toScreen = p => { const M = VPw, q = [0, 1, 3].map(i => M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2] + M[12 + i]); return q[2] <= 1 ? null : [(q[0] / q[2] * 0.5 + 0.5) * canvas.clientWidth, (0.5 - q[1] / q[2] * 0.5) * canvas.clientHeight]; };
      if (acti.fx.impact) { const I = acti.fx.impact; acti.fx.impact = null; const sp = toScreen(I.at); if (sp) bam(sp, I.power); }
      while (zoomies.events.length) { const E = zoomies.events.shift(); const sp = toScreen(E.at); if (sp) floatTxt(sp, E.txt, E.big); }
      while (betises.events.length) { const E = betises.events.shift(); const sp = toScreen(E.at); if (sp) floatTxt(sp, E.txt, E.big); }
      exEach('textes', toScreen, floatTxt);
      while (acti.events.length) { const E = acti.events.shift(); const sp = toScreen([E.at[0], E.at[1] + (E.who === 'cat' ? 10 : 18), E.at[2]]); if (sp) floatTxt(sp, E.txt, E.big); }
    }
    // ombres des personnages : une carte cadrée sur la scène (le personnage dirigé, la scène en cours, ou ce que regarde la caméra libre)
    const ck = ctrl.kit, ccp = crow.c.p;
    let lc = cine ? cineCam.tgt.slice() : state.crow ? [ccp[0], ccp[1] * 0.5 + 4, ccp[2]] : [ck.x, ck.y + 8, ck.z], lr = cine ? 1.7 : state.crow ? 1 + ccp[1] / 160 : 1;
    if (state.freeCam) { const f = freeDir(), d = f[1] < -0.05 ? Math.min(220, (eyeW[1] - 4) / -f[1]) : 120; lc = [eyeW[0] + f[0] * d, Math.max(0, eyeW[1] + f[1] * d), eyeW[2] + f[2] * d]; lr = 1.8; }
    const lightVPw = m4mul(m4ortho(-70 * lr, 70 * lr, -60 * lr, 60 * lr, 1, 760), m4look(vadd(lc, vscale(LIGHT, 420)), lc, [0, 1, 0]));
    const LR = 110 * lr + 90;                                 // les arbres assez proches pour porter leur ombre dans cette carte
    const nearTrees = trees.filter(T => Math.hypot(T.x - lc[0], T.z - lc[2]) < LR + 80 * T.k);
    const rightW = [view[0], view[4], view[8]], upW = [view[1], view[5], view[9]];

    // Pour chaque animal : son repère (cap et position), puis son allure (gait.js) et son squelette (animator.js).
    // L'attitude du corps (tangage, roulis, flexion du dos) est portée par le squelette.
    for (const A of actors) {
      const kit = A.kit, cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw);
      // s : taille de l'animal (le chat est affiché plus petit que son modèle) ; tout le reste se calcule dans le repère du modèle
      const R = rotY(kit.yaw), Rt = m3t(R), T = [kit.x, kit.y, kit.z], s = A.sp.size || 1, is = 1 / s;
      // style dessin animé : étiré en l'air, écrasé à l'élan et à la réception (une extension peut fournir son élan : la planche)
      A.toon.step(kit, dt, A.sp, GRAVITY, exFirst('toon', A));
      A.M = A.toon.matrix(new Float32Array(16), kit, s, state.anim ? 1 : 0);
      const toL = v => m3v(Rt, v[0], v[1], v[2]);
      // repère « à plat » de l'animal (cap seul) : sert à poser son ombre de contact sur le sol
      A.kInv = new Float32Array([cy * is, 0, sy * is, 0, 0, is, 0, 0, -sy * is, 0, cy * is, 0, -(cy * kit.x - sy * kit.z) * is, -kit.y * is, -(sy * kit.x + cy * kit.z) * is, 1]);
      A.VP = m4mul(VPw, A.M); A.lightVP = m4mul(lightVPw, A.M); A.LIGHT_L = toL(LIGHT);
      A.wbb = actorBox(A);
      // dans le salon : le soleil couchant (avec sa carte d'ombres), la lumière du soir, et très peu du jour de dehors
      const ins = inRoom(kit.x, kit.z); A.inRoom = ins;
      A.sunVP = m4mul(sunVPw, A.M); A.SUN_L = toL(SUNSET.dir); A.sunCol = vscale(SUNSET.col, ins);
      A.lc = vscale(S.light, lerp(1, DUSK.dayIn * 1.6, ins));
      A.skyC = S.sky.map((v, i) => lerp(v, DUSK.ambHi[i] * 1.15, ins)); A.gndC = S.ground.map((v, i) => lerp(v, DUSK.ambLo[i] * 1.15, ins));
      A.eye = vscale(toL(vsub(eyeW, T)), is);
      const right = toL(rightW), upv = toL(upW);
      const gait = pose(kit, animT, A.sp.walk, A.sp.run, A.sp.jump, A.sp.gait);
      const wag = Math.max(A.meal ? A.meal.wag || 0 : 0, A.fz ? A.fz.wag : 0, A.jo ? A.jo.wag || 0 : 0, A.ac ? A.ac.wag || 0 : 0);
      if (wag) {                                               // le berger remue la queue de plus belle (repas, jeu, fauteuil)
        const w = wag, T = gait.tail;
        T.sway += 0.22 * w; T.freq = lerp(T.freq || 1, 7.0, w); T.lift += 0.25 * w;
      }
      // la tête suit le curseur (seulement l'animal dirigé) ou flâne, la queue ondule, les pattes se posent
      let lookRot = I3;
      const L = A.look;
      if (state.anim) {
        if (A !== ctrl || t - look.last > 3) { L.tx = 0.55 * Math.sin(animT * 0.31 + (A === dog ? 2.1 : 0)); L.ty = 0.35 * Math.sin(animT * 0.47 + 1 + (A === dog ? 0.7 : 0)); }
        else { L.tx = look.tx; L.ty = look.ty; }
        if (A.meal && A.meal.lock) { L.tx = 0; L.ty = 0; }    // il a le nez dans sa gamelle : il ne regarde plus ailleurs
        const k = 1 - Math.exp(-dt * 5); L.x += (L.tx - L.x) * k; L.y += (L.ty - L.y) * k;
        const HF = A.HEAD_F;
        lookRot = rotFromTo(HF, vnorm(vadd(HF, vadd(vscale(right, L.x * 0.36 * gait.look), vscale(upv, L.y * 0.24 * gait.look)))));
        // parfois un clignement lent, le « bisou de chat »
        if (animT > A.blinkAt) { A.blink = 0.0001; A.blinkDur = A.kind === 'cat' && Math.random() < 0.2 ? 0.9 : 0.17; A.blinkAt = animT + 2.2 + 3.5 * Math.random(); }
        if (A.blink > 0) { A.blink += dt / A.blinkDur; if (A.blink >= 1) A.blink = 0; }
      } else A.blink = 0;
      const inScene = sceneLock(A) || inJouer(A) || (A === cat && jeux.busy()) || acti.busyFor(A) || occupeJeu(A) || zoomies.busyFor(A) || betises.busyFor(A);
      // l'arbre à chat, la canne de l'humain : coups de patte, dressé, guet, bond, et la tête qui suit le pompon
      let po = null;
      const toyW = p => unsqM(kit.sq, vscale(toL([p[0] - kit.x, p[1] - kit.y, p[2] - kit.z]), is));
      if (A === cat) { const T = jeux.st.kind === 'play' && jeux.busy() ? jeux.toy : jouer.toy; A.toyVM = vscale(toL(T.v), is); }   // vitesse du pompon (repère du chat)
      if (occupeJeu(A)) po = exFirst('pose', A, gait, A === cat ? CAT_J : DOG_J);   // l'extension (sur la planche ; null pendant les bonds : la montée, la chute)
      else if (A === cat && zoomies.busyFor(A)) po = zoomies.pose(gait, A, CAT_J);
      else if (A === cat && betises.busyFor(A)) po = betises.pose(gait, A, CAT_J, toyW, eyeNow);
      else if (A === cat && (jeux.busy() || jeux.st.phase === 'done')) po = jeux.pose(gait, A, jeux.st.kind === 'play' ? toyW(jeux.toy.p) : null, CAT_J, toyW);
      else if (A === cat && jouer.st.kind === 'chat' && jouer.busy()) po = jouer.pose(gait, A, toyW, CAT_J);   // la canne à pompon, écrite d'avance
      else if (A !== human && litiere.busyFor(A)) po = litiere.pose(gait, A, A === cat ? CAT_J : DOG_J);
      else if (acti.busyFor(A)) po = acti.pose(gait, A, A === cat ? CAT_J : DOG_J);
      // les fauteuils : il fixe le coussin avant de sauter (ou le sol avant de redescendre), le chat remue l'arrière-train
      if (!po && A.fz && (A.fz.lookAt || A.fz.wiggle)) po = { wiggle: A.fz.wiggle, rear: 0, lookAt: A.fz.lookAt ? toyW(A.fz.lookAt) : null, lookW: A.fz.lookAt ? 0.9 : 0 };
      // les petites habitudes et la vie au repos (seulement quand aucune scène ne le conduit)
      const hb = !po && !inScene && !A.held && state.anim ? habits.pose(gait, A, A === cat ? CAT_J : DOG_J, A.sp.shape, A.sp.rig) : {};
      A.tongue = hb.tongue || (po && po.tongue) || null; A.squint = (po && po.squint) || hb.squint || 0;
      // style dessin animé : inertie du corps, tête qui mène les virages, queue qui traîne (seulement hors des scènes réglées au millimètre)
      A.tw += ((po || inScene || A.held || A.pin ? 0 : 1) - A.tw) * (1 - Math.exp(-dt * 5));
      A.toon.shape(gait, A.tw);
      A.excite = (A.excite || 0) + (clamp(Math.max(kit.air, po ? 0.7 : 0, gait.g * gait.moving * 0.8), 0, 1) - (A.excite || 0)) * (1 - Math.exp(-dt * 3));
      const mb = Math.max(A.meal ? A.meal.bow : 0, A.jo ? A.jo.bow || 0 : 0, A.lt ? A.lt.bow || 0 : 0, A.ac ? A.ac.bow || 0 : 0, hb.bow || 0);
      A.rig = A.animator.update(kit, dt, animT, gait, { lookRot: inScene || hb.lookAt ? I3 : lookRot, anim: state.anim, tailPhase: animT * 1.6, bow: mb,
        headAdd: (A.meal && A.meal.headAdd) || (A.ac && A.ac.headAdd) || (po && po.headAdd) || hb.headAdd, neckAdd: (A.meal ? A.meal.neckAdd || 0 : 0) + (hb.neckAdd || 0) + (po ? po.neckAdd || 0 : 0),
        // la mâchoire : mâcher, laper, ou tenir la balle (la corde) dans la gueule ; les oreilles : celles demandées par la scène
        jaw: Math.max(po ? po.jaw || 0 : 0, A.meal ? A.meal.jaw || 0 : 0, A === dog && jouer.ball.held === 'dog' ? 0.24 : 0, A.jo ? A.jo.jaw || 0 : 0, A.ac ? A.ac.jaw || 0 : 0, hb.jaw || 0), ears: (po && po.ears) || hb.ears, alert: po ? po.alert || 0 : hb.alert || 0,
        wiggle: po ? po.wiggle : hb.wiggle || 0, rear: po ? po.rear : 0, lookAt: (po && po.lookAt) || hb.lookAt, lookW: po ? po.lookW : hb.lookW || 0, headF: A.HEAD_F });
      if (A === cat) {
        // les pattes avant (monde) : elles frappent le pompon, ou le tiennent pendant le bond
        const B = A.rig.bones, paws = [0, 1].map(i => m4pt(A.M, m4pt(B.subarray(legBone(i, 2) * 16, legBone(i, 2) * 16 + 16), CAT_J[i][3])));
        const T = jeux.st.kind === 'play' && jeux.busy() ? jeux.toy : jouer.st.kind === 'chat' && jouer.busy() ? jouer.toy : null;
        const pv = paws.map((p, i) => A.pawsW ? vscale(vsub(p, A.pawsW[i]), 1 / dt) : [0, 0, 0]);
        if (A.pawsW && T) paws.forEach((p, i) => { T.touch(p, pv[i], A.pawsW[i], 1.2 * s); });
        // le corps du chat, pour les pompons : tête, poitrail, flancs, croupe (sphères) et les pattes avant (avec leur vitesse)
        const bp = (b, q) => m4pt(A.M, m4pt(B.subarray(b * 16, b * 16 + 16), q));
        catBodies = [
          { c: bp(B_HEAD, CAT_SHAPE.HEAD_C), r: 2.7 * CAT_SHAPE.HS / 1.16 * s }, { c: bp(B_THORAX, [2.4, 9.4, 0]), r: 3.7 * s },
          { c: bp(B_LUMBAR, [-2.2, 9.6, 0]), r: 3.5 * s }, { c: bp(B_PELVIS, [-6.2, 9.0, 0]), r: 3.4 * s },
          ...paws.map((p, i) => ({ c: p, r: 1.1 * s, v: pv[i], e: 0.2 })),
        ];
        jeux.holdToy(jeux.st.kind === 'play' ? paws : null, catBodies);
        jouer.holdToy(jouer.st.kind === 'chat' ? paws : null);
        A.pawsW = paws;
      }
      if (A === dog) { A.mouthW = m4pt(A.M, m4pt(A.rig.head, MOUTH_DOG)); A.noseW = m4pt(A.M, m4pt(A.rig.head, NOSE_DOG)); A.collarW = m4pt(A.M, m4pt(A.rig.head, COLLAR_DOG)); acti.leash.collar = A.collarW; }   // la balle (la corde) dans sa gueule ; le collier, sous la nuque
      A.right = right; A.upv = upv;
    }
    // l'humain : il regarde le chat (ou le chien) ; assis dans un fauteuil, la canne ou la balle en main pendant les jeux
    // la main droite se referme sur la canne, la pelle ou la balle
    const gripR = Math.max(jouer.busy() && jouer.st.kind === 'chat' && jouer.wand.shown ? 1 : jouer.ball.held === 'human' ? 0.7 : litiere.scoop.held ? 1 : 0, ac.human.gripR || 0);
    const AH = ac.human;
    human.update(dt, [[cat.kit.x, cat.kit.y + 12 * CAT_SIZE, cat.kit.z], [dog.kit.x, dog.kit.y + 20, dog.kit.z]], { seat: fz.human.seat, handR: jo.human.handR || lt.human.handR || AH.handR, handPole: AH.handR ? AH.handPole : undefined,
      handL: AH.handL, handPoleL: AH.handPoleL, gripL: AH.gripL, bow: AH.bow || jo.human.bow || 0, lookAt: jo.human.lookAt || fz.human.lookAt || lt.human.lookAt || AH.lookAt, gripR });
    // style dessin animé : l'humain aussi s'écrase un peu à la réception d'un saut et s'étire en l'air
    human.toon = human.toon || createToon('human');
    human.toon.step(human.kit, dt, human.sp, GRAVITY); human.toon.matrix(human.M, human.kit, 1, state.anim ? 1 : 0);
    {
      const P = human.animator.out.P, G = human.animator.out.G, hb = human.B.RightHand, sk = human.skeleton;
      const he = vsub(sk.ends.RightHandEnd, sk.H[hb]), g = m3v(G[hb], he[0], he[1], he[2]);
      const gripM = [P[hb][0] + g[0] * 0.42, P[hb][1] + g[1] * 0.42, P[hb][2] + g[2] * 0.42];      // le poing, un peu avant le poignet
      const handW = m4pt(human.M, gripM), fwdW = vnorm(m4dir(human.M, g));
      jouer.attach(dt, { handW, handFwd: fwdW, tipW: jouer.busy() && jouer.st.kind === 'chat' ? jouer.tipWorld() : handW, mouthW: dog.mouthW });
      acti.leash.hand = handW;
      // la pelle à litière : dans la main (vers la crotte visée), ou posée sur la poubelle
      const sc = litiere.scoop;
      if (sc.held) { sc.grip = handW; sc.dir = sc.tipW ? vnorm(vsub(sc.tipW, handW)) : vnorm([fwdW[0], fwdW[1] - 0.25, fwdW[2]]); }
      else { sc.grip = SCOOP_REST.grip; sc.dir = SCOOP_REST.dir; }
    }
    if (SKIP && (++skipN % SKIP)) return;                     // mise au point (?debug) : on calcule chaque image, on n'en dessine qu'une sur SKIP

    const candleK = 0.85 + 0.10 * Math.sin(t * 13.1) * Math.sin(t * 7.3 + 1.0) + 0.05 * Math.sin(t * 31.0);   // les bougies vacillent
    let curG = pGround;                                         // le programme du décor en cours (avec ou sans découpe)
    const common = (P, vp, A) => {
      gl.useProgram(P.p);
      gl.uniformMatrix4fv(P.u.uVP, false, vp); gl.uniformMatrix4fv(P.u.uLightVP, false, A ? A.lightVP : lightVPw);
      gl.uniform3fv(P.u.uCam, A ? A.eye : eyeW); gl.uniform3fv(P.u.uLightDir, A ? A.LIGHT_L : LIGHT);
      gl.uniform3fv(P.u.uLightCol, A ? A.lc : S.light); gl.uniform3fv(P.u.uSky, A ? A.skyC : S.sky); gl.uniform3fv(P.u.uGround, A ? A.gndC : S.ground);
      if (P.u.uSunVP) gl.uniformMatrix4fv(P.u.uSunVP, false, A ? A.sunVP : sunVPw);
      if (P.u.uSun2Dir) { gl.uniform3fv(P.u.uSun2Dir, A ? A.SUN_L : SUNSET.dir); gl.uniform3fv(P.u.uSun2Col, A ? A.sunCol : SUNSET.col); }
      if (P.u.uShadow2) gl.uniform1i(P.u.uShadow2, 4);
      if (P.u.uShadow3) { gl.uniform1i(P.u.uShadow3, 6); gl.uniformMatrix4fv(P.u.uGardenVP, false, gardenVPw); }
      if (P.u.uAlpha) {
        gl.uniform1f(P.u.uAlpha, 1); gl.uniform3fv(P.u.uAmbLo, DUSK.ambLo); gl.uniform3fv(P.u.uAmbHi, DUSK.ambHi); gl.uniform1f(P.u.uDayIn, DUSK.dayIn);
        gl.uniform3fv(P.u.uCandle0, CANDLES[0]); gl.uniform3fv(P.u.uCandle1, CANDLES[1]); gl.uniform1f(P.u.uCandleK, candleK);
        gl.uniform1f(P.u.uVelvet, 0); gl.uniform1f(P.u.uMirror, 0);
      }
      if (A && P.u['uBones[0]']) gl.uniformMatrix3x4fv(P.u['uBones[0]'], false, packBones(A.rig.bones, A.rig.bones.length >> 4, BONE_PACK));
      gl.uniform1f(P.u.uBreath, A ? A.rig.breath : 0);
      gl.uniform1f(P.u.uFurLen, state.furLen); gl.uniform1f(P.u.uDroop, A ? A.sp.droop : 0.24); gl.uniform1f(P.u.uDensity, 16.0);
      gl.uniform1i(P.u.uStrand, 0); gl.uniform1i(P.u.uShadow, 1); gl.uniform1i(P.u.uAO, 2); gl.uniform1i(P.u.uAO2, 3);
      if (P.u.uArt) gl.uniform1i(P.u.uArt, 7);
      if (P.u.uM) gl.uniformMatrix4fv(P.u.uM, false, I4);
      if (P.u.uEmit) { gl.uniform3fv(P.u.uEmit, ZERO3); gl.uniform1f(P.u.uGloss, 0); gl.uniform1f(P.u.uPattern, 0); gl.uniform1f(P.u.uIndoor, 0); }
    };

    /* ---- objets mobiles de l'image : pompons et élastiques, canne de l'humain, balle du berger ---- */
    const tp = jeux.toy.p, pomM = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tp[0], tp[1], tp[2], 1]);
    cord.set(cordPts(jeux.toy));
    const W = jouer.wand, wandOn = W.shown, wp = jouer.toy.p, wr = jouer.toy.r / TOY.r;
    const wandPomM = new Float32Array([wr, 0, 0, 0, 0, wr, 0, 0, 0, 0, wr, 0, wp[0], wp[1], wp[2], 1]);
    if (wandOn) { wandCord.set(cordPts(jouer.toy)); wandStick.set([W.hand, W.tip]); }
    const bl = jouer.ball, ballOn = bl.shown, br = jouer.BALL.r;
    const ballM = new Float32Array([br, 0, 0, 0, 0, br, 0, 0, 0, 0, br, 0, bl.p[0], bl.p[1], bl.p[2], 1]);
    const crowM = crow.matrices();
    const drawShadowObj = (o, M = I4) => { gl.uniformMatrix4fv(pBoxShadow.u.uM, false, M); gl.bindVertexArray(o.v); gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0); };
    const drawObj = (o, col, M = I4, emit = ZERO3, gloss = 0) => {
      const G = curG;
      gl.uniformMatrix4fv(G.u.uM, false, M); gl.uniform3fv(G.u.uColor, col); gl.uniform3fv(G.u.uEmit, emit); gl.uniform1f(G.u.uGloss, gloss);
      gl.bindVertexArray(o.v); gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0);
    };
    const DX = { drawObj, drawShadowObj, indoorAt: p => indoorAt(p), eyeW, VPw, pGround, I4, ZERO3, visible };
    exEach('prepare', DX);                                       // les matrices de l'image (le sac, le boss, la planche)
    // la litière : la pelle (dans la main ou sur la poubelle), les crottes et les mottes, les gouttes et les traces de pipi
    const sc = litiere.scoop, LT = litiere.LIT;
    const scoopM = (() => {
      const x = sc.dir, ref = Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let z = vnorm(vcross(x, ref)), y = vcross(z, x);
      const c = Math.cos(sc.roll), s = Math.sin(sc.roll), y2 = vadd(vscale(y, c), vscale(z, s)), z2 = vsub(vscale(z, c), vscale(y, s));
      return new Float32Array([x[0], x[1], x[2], 0, y2[0], y2[1], y2[2], 0, z2[0], z2[1], z2[2], 0, sc.grip[0], sc.grip[1], sc.grip[2], 1]);
    })();
    const litterItems = [];                                     // [maillage, matrice]
    let onScoop = 0;
    for (const p of litiere.poops) {
      if (p.on) {                                               // sur la pale de la pelle
        const q = m4pt(scoopM, [SCOOP.L + SCOOP.bl * 0.5 - 0.4 + 0.9 * (onScoop % 2), 0.5 + 0.5 * Math.floor(onScoop / 2), (onScoop % 2 ? -0.8 : 0.8)]);
        const R = scoopM;
        litterItems.push([p.cover > 0.5 ? litterVAO.clump : litterVAO.poop, new Float32Array([R[0] * 0.8, R[1] * 0.8, R[2] * 0.8, 0, R[4] * 0.8, R[5] * 0.8, R[6] * 0.8, 0, R[8] * 0.8, R[9] * 0.8, R[10] * 0.8, 0, q[0], q[1], q[2], 1])]);
        onScoop++; continue;
      }
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      if (p.cover < 1) litterItems.push([litterVAO.poop, new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, p.p[0], p.p[1], p.p[2], 1])]);
      if (p.cover > 0) { const k = 0.35 + 0.65 * p.cover; litterItems.push([litterVAO.clump, new Float32Array([k * c, 0, -k * s, 0, 0, k * 0.85, 0, 0, k * s, 0, k * c, 0, p.p[0], LT.level - 0.45, p.p[2], 1])]); }
    }
    const peeItems = [];
    for (const d of litiere.drops) {   // chaque goutte, étirée dans le sens de sa vitesse : un jet continu qu'on voit bien ; s : les gouttes du chien, plus grosses
      const k = d.s || 1, v = d.v, sp = Math.hypot(v[0], v[1], v[2]) || 1, a = [v[0] / sp, v[1] / sp, v[2] / sp];
      let u = [a[2], 0, -a[0]], ul = Math.hypot(u[0], u[2]);
      if (ul < 1e-3) { u = [1, 0, 0]; ul = 1; }
      u = [u[0] / ul, 0, u[2] / ul];
      const w = [a[1] * u[2] - a[2] * u[1], a[2] * u[0] - a[0] * u[2], a[0] * u[1] - a[1] * u[0]], r = 0.22 * k, L = 0.26 * k + Math.min(1.4, sp * 0.011);
      peeItems.push([spark, PEE_COL, new Float32Array([u[0] * r, u[1] * r, u[2] * r, 0, a[0] * L, a[1] * L, a[2] * L, 0, w[0] * r, w[1] * r, w[2] * r, 0, d.p[0], d.p[1], d.p[2], 1]), 0.7, 0, PEE_GLOW]);
    }
    for (const mk of litiere.marks) {
      const fade = 1 - clamp((mk.age - 35) / 35, 0, 1), n = mk.n, tg = [n[2], 0, -n[0]], g = mk.big || 1, a = mk.k * fade * g, b = mk.puddle * fade * g;   // big : la trace du chien, plus grande
      // la tache : un ellipsoïde plat enfoncé dans le tronc, dont seule la calotte dépasse (pas de bord qui flotte sur l'écorce arrondie)
      if (a > 0.02) peeItems.push([spark, WET_BARK, new Float32Array([n[0] * 0.7 * a, 0, n[2] * 0.7 * a, 0, 0, 3.2 * a, 0, 0, tg[0] * 1.9 * a, 0, tg[2] * 1.9 * a, 0, mk.p[0] - n[0] * 0.55 * a, mk.p[1] - 0.4, mk.p[2] - n[2] * 0.55 * a, 1]), 0.22, 9]);
      if (b > 0.02) peeItems.push([spark, WET_SOIL, new Float32Array([n[0] * 2.6 * b, 0, n[2] * 2.6 * b, 0, 0, 0.05, 0, 0, tg[0] * 3.3 * b, 0, tg[2] * 3.3 * b, 0, mk.base[0], 0.04, mk.base[1], 1]), 0.6, 0]);
    }
    // les activités : la souris et la corde (posées par terre ou dans la gueule), le sac qui se balance, la laisse
    const yawM = (p, yaw) => { const c = Math.cos(yaw), s = Math.sin(yaw); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, p[0], p[1], p[2], 1]); };
    const mouseM = yawM(acti.toys.mouse.p, acti.toys.mouse.yaw), ropeM = yawM(acti.toys.rope.p, acti.toys.rope.yaw);
    const LS = acti.leash, leashOn = LS.inHand && LS.hand;
    if (leashOn) {                                              // la laisse : de la main au collier, elle pend un peu ; détachée, elle pend de la main
      const a = LS.hand, b = LS.on && LS.collar ? LS.collar : [a[0], Math.max(1, a[1] - 20), a[2]];
      const d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), sag = LS.on ? Math.max(0, LEASH_LEN - d) * 0.45 : 0, pts = [];
      for (let i = 0; i < 14; i++) { const u = i / 13; pts.push([lerp(a[0], b[0], u), Math.max(0.4, lerp(a[1], b[1], u) - sag * 4 * u * (1 - u)), lerp(a[2], b[2], u)]); }
      leashTube.set(pts);
    }
    // la canne, son élastique et son pompon, la balle : ce qui bouge avec les jeux de l'humain ; la pelle et les crottes ; les jouets, le sac
    const drawToysShadow = () => {
      if (wandOn) { drawShadowObj(wandStick); drawShadowObj(wandCord); drawShadowObj(pompom, wandPomM); }
      if (ballOn) drawShadowObj(spark, ballM);
      drawShadowObj(litterVAO.scoop, scoopM);
      for (const [o, M] of litterItems) drawShadowObj(o, M);
      drawShadowObj(actVAO.mouseBody, mouseM); drawShadowObj(actVAO.ropeBody, ropeM); drawShadowObj(actVAO.ropeKnots, ropeM);
      if (Math.hypot(POTENCE.x - lc[0], POTENCE.z - lc[2]) < 320) drawShadowObj(actVAO.standWood);
      exEach('ombres', DX, lc);                                 // ce qu'une extension fait bouger (le sac, le boss, la planche)
      if (leashOn) drawShadowObj(leashTube);
      for (const k in btVAO) drawShadowObj(btVAO[k], betises.matrix(btVAO[k].body));   // les bibelots de la cheminée
      if (Math.hypot(crow.c.p[0] - lc[0], crow.c.p[2] - lc[2]) < 200) for (const [k, M] of crowM) if (k !== 'eyes' && k !== 'jaw') drawShadowObj(crowVAO[k], M);
    };
    // Squelette seul : chaque os suit la matrice de son os dans le squelette animé (la même que pour la peau).
    const drawSkeleton = (A, shadow) => {
      const B = A.rig.bones, bm = b => B.subarray(b * 16, b * 16 + 16);
      gl.disable(gl.CULL_FACE);
      for (const g of skelParts(A)) {
        const M = m4mul(A.M, bm(g.b));
        if (shadow) { drawShadowObj(g.vao, M); continue; }
        const col = g.kind === 'joint' ? JOINT_COL : g.kind === 'cart' ? CART_COL : BONE_COL;
        drawObj(g.vao, col, M, g.kind === 'joint' ? vscale(JOINT_COL, 0.25) : vscale(col, 0.06), g.kind === 'bone' ? 0.25 : 0.35);
      }
      gl.enable(gl.CULL_FACE);
    };
    // densité des poils : propre à chaque espèce (le poil long du berger fait des brins un peu plus épais)
    const density = A => A.sp.density;
    // les arbres du jardin, assez près de la caméra pour être vus (au-delà, le brouillard les a effacés)
    const seenTrees = trees.filter(T => Math.hypot(T.x - eyeW[0], T.z - eyeW[2]) < 1400 && visible(T.bb, VPw));
    // la place du personnage à l'écran (ou du milieu de la scène), pour effacer les arbres qui le cachent
    const cutRect = (() => {
      if (state.freeCam) return NO_CUT;
      const M = VPw, q = [0, 1, 3].map(i => M[i] * tgt[0] + M[4 + i] * tgt[1] + M[8 + i] * tgt[2] + M[12 + i]);
      if (q[2] <= 1) return NO_CUT;
      const dEye = Math.hypot(tgt[0] - eyeW[0], tgt[1] - eyeW[1], tgt[2] - eyeW[2]), focal = ch / 2 / Math.tan(fovy / 2);
      const Rw = (state.crow ? 24 : ctrl === human ? 78 : ctrl === dog ? 36 : 26) * (cine ? 1.7 : 1);
      return new Float32Array([(q[0] / q[2] * 0.5 + 0.5) * cw, (q[1] / q[2] * 0.5 + 0.5) * ch, Rw * focal / dEye, dEye]);
    })();

    // 0. une fois : la carte d'ombres fixe du jardin (les arbres et le salon, sous le soleil de l'après-midi)
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    if (!gardenDone) {
      gardenDone = true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, gardenMap.f); gl.viewport(0, 0, SM, SM); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(3, 6); gl.disable(gl.CULL_FACE);
      gl.useProgram(pBoxShadow.p); gl.uniformMatrix4fv(pBoxShadow.u.uVP, false, gardenVPw);
      for (const T of trees) { drawShadowObj(T.m.wood, T.M); drawShadowObj(T.m.leaves, T.M); }
      drawShadowObj(actVAO.standWood);
      exEach('ombresFixes', DX);                                // les agrès, le skatepark
      for (const m of corner) if (!m.view && !m.glass) drawShadowObj(m);
      gl.enable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, gardenMap.t);
    }

    if (DEBUG) fusionCheck();                                   // mise au point : les corps et les objets qui se traversent
    // 1. carte d'ombres vue depuis la lumière
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, SM, SM);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
    for (const A of actors) {
      if (state.bones || !visible(A.wbb, lightVPw)) continue;    // hors de la carte : rien à y mettre
      common(pShadow, A.lightVP, A); gl.uniform1f(pShadow.u.uFixedH, state.fur ? 0.7 : 0);
      gl.bindVertexArray(A.v); gl.drawElements(gl.TRIANGLES, A.mesh.idx.length, gl.UNSIGNED_INT, 0);
    }
    if (!state.bones && visible(humanBox(), lightVPw)) human.drawShadow(lightVPw);
    gl.useProgram(pBoxShadow.p); gl.uniformMatrix4fv(pBoxShadow.u.uVP, false, lightVPw); gl.uniformMatrix4fv(pBoxShadow.u.uM, false, I4);
    for (const m of corner) if (!m.noShadow && visible(m.bb, lightVPw)) drawShadowObj(m);
    for (const T of nearTrees) { drawShadowObj(T.m.wood, T.M); drawShadowObj(T.m.leaves, T.M); }
    exEach('ombresProches', DX, lc, lightVPw);
    drawToysShadow();
    if (state.bones) for (const A of [...actors, human]) drawSkeleton(A, true);
    gl.uniformMatrix4fv(pBoxShadow.u.uM, false, I4);

    // 1 bis. ombres du soleil couchant dans le salon : le décor fixe (calculé une fois) puis ce qui bouge
    if (!sunStaticDone) {
      sunStaticDone = true;
      gl.bindFramebuffer(gl.FRAMEBUFFER, sunStatic.f); gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.useProgram(pBoxShadow.p); gl.uniformMatrix4fv(pBoxShadow.u.uVP, false, sunVPw); gl.uniformMatrix4fv(pBoxShadow.u.uM, false, I4);
      gl.disable(gl.CULL_FACE);                                   // les pièces minces (rideaux, barreaux) comptent des deux côtés
      for (const m of corner) if (!m.outer) drawShadowObj(m);
      gl.enable(gl.CULL_FACE);
    }
    const roomSeen = visible(roomBox, VPw) || actors.some(A => A.inRoom > 0 && visible(A.wbb, VPw));
    if (roomSeen) {
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sunStatic.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sunMap.f);
    gl.blitFramebuffer(0, 0, SM, SM, 0, 0, SM, SM, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, sunMap.f);
    for (const A of actors) {
      if (state.bones || A.inRoom <= 0 || !visible(A.wbb, sunVPw)) continue;
      common(pShadow, A.sunVP, A); gl.uniform1f(pShadow.u.uFixedH, state.fur ? 0.7 : 0);
      gl.bindVertexArray(A.v); gl.drawElements(gl.TRIANGLES, A.mesh.idx.length, gl.UNSIGNED_INT, 0);
    }
    gl.useProgram(pBoxShadow.p); gl.uniformMatrix4fv(pBoxShadow.u.uVP, false, sunVPw);
    drawShadowObj(pompom, pomM); drawShadowObj(cord);
    drawToysShadow();
    if (state.bones) for (const A of [...actors, human]) drawSkeleton(A, true);
    gl.uniformMatrix4fv(pBoxShadow.u.uM, false, I4);
    if (!state.bones && inRoom(human.kit.x, human.kit.z) > 0) human.drawShadow(sunVPw);   // l'humain a son propre programme : en dernier
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 2. image
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch);
    gl.clearColor(S.bg[0], S.bg[1], S.bg[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    common(pGround, VPw, null);
    gl.uniform4fv(pGround.u.uAORect, state.bones ? FAR_RECT : AO_RECT); gl.uniformMatrix4fv(pGround.u.uKInv, false, cat.kInv);
    gl.uniform4fv(pGround.u.uAORect2, state.bones ? FAR_RECT : DOG_AO_RECT); gl.uniformMatrix4fv(pGround.u.uKInv2, false, dog.kInv);
    gl.uniform3fv(pGround.u.uFog, lin(S.bg));
    // la pelouse passe sous le parquet du salon, à peine plus bas : on la repousse un peu en profondeur pour qu'elle ne le perce pas de loin
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(4, 16);
    gl.uniform1f(pGround.u.uFabric, 0); gl.uniform1f(pGround.u.uGrass, 1); gl.uniform3fv(pGround.u.uColor, lin(S.grass)); gl.bindVertexArray(lawn.v); gl.drawElements(gl.TRIANGLES, lawn.n, gl.UNSIGNED_SHORT, 0);
    gl.polygonOffset(1, 4);                                    // le chemin de terre, posé sur la pelouse
    gl.uniform1f(pGround.u.uGrass, 0); gl.uniform1f(pGround.u.uPattern, 8);
    drawObj(pathMesh, pathMesh.col);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // les arbres : écorce (pattern 9) et feuillage (pattern 10)
    // un arbre entre la caméra et le personnage s'efface en pointillé autour de lui (et tout près de l'objectif)
    if (seenTrees.length) {
      const P = curG = pGroundCut;
      common(P, VPw, null);
      gl.uniform4fv(P.u.uAORect, state.bones ? FAR_RECT : AO_RECT); gl.uniformMatrix4fv(P.u.uKInv, false, cat.kInv);
      gl.uniform4fv(P.u.uAORect2, state.bones ? FAR_RECT : DOG_AO_RECT); gl.uniformMatrix4fv(P.u.uKInv2, false, dog.kInv);
      gl.uniform3fv(P.u.uFog, lin(S.bg)); gl.uniform1f(P.u.uGrass, 0);
      gl.uniform4fv(P.u.uCut, cutRect); gl.uniform1f(P.u.uNearCut, state.freeCam ? 40 : 75);
      gl.uniform1f(P.u.uPattern, 9); gl.uniform1f(P.u.uFabric, 0);
      for (const T of seenTrees) drawObj(T.m.wood, BARK_COL, T.M);
      gl.uniform1f(P.u.uPattern, 10); gl.uniform1f(P.u.uFabric, 1);   // le feuillage diffuse la lumière, comme un tissu
      for (const T of seenTrees) drawObj(T.m.leaves, T.m.leafCol, T.M);
      curG = pGround; gl.useProgram(pGround.p);
    }
    gl.uniform1f(pGround.u.uFabric, 0); gl.uniform1f(pGround.u.uPattern, 0);
    // le salon : éclairage d'intérieur doux (fenêtre, lampe, soleil enveloppé)
    gl.uniform1f(pGround.u.uIndoor, 1);
    gl.uniform3fv(pGround.u.uWinPos, ROOM_LIGHTS.win); gl.uniform3fv(pGround.u.uWinCol, ROOM_LIGHTS.winCol);
    gl.uniform3fv(pGround.u.uLampPos, ROOM_LIGHTS.lamp); gl.uniform3fv(pGround.u.uLampCol, ROOM_LIGHTS.lampCol);
    for (const m of corner) {
      if (!visible(m.bb, VPw)) continue;                        // hors du champ : on ne le dessine pas
      gl.uniform1f(pGround.u.uFabric, m.fabric); gl.uniform1f(pGround.u.uPattern, m.pattern);
      if (m.outer) gl.uniform1f(pGround.u.uIndoor, 0);          // les murs vus de dehors sont au soleil de l'après-midi
      if (m.velvet) gl.uniform1f(pGround.u.uVelvet, 1);
      if (m.mirror) gl.uniform1f(pGround.u.uMirror, 1);
      if (m.art) { gl.uniform4fv(pGround.u.uArtU, m.art.U); gl.uniform4fv(pGround.u.uArtV, m.art.V); }
      if (m.twoSided) gl.disable(gl.CULL_FACE);
      drawObj(m, m.col, I4, m.emit || ZERO3, m.gloss);
      if (m.twoSided) gl.enable(gl.CULL_FACE);
      if (m.outer) gl.uniform1f(pGround.u.uIndoor, 1);
      if (m.velvet) gl.uniform1f(pGround.u.uVelvet, 0);
      if (m.mirror) gl.uniform1f(pGround.u.uMirror, 0);
    }
    for (const k of ['cat', 'dog']) {                          // croquettes : le tas baisse dans la gamelle
      const K = kibble[k], dy = -(1 - repas[k].level) * GAMELLES[k].depth;
      drawObj(K, K.col, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, dy, 0, 1]), ZERO3, 0.12);
      // l'eau : sa surface baisse quand l'animal boit ; les ronds s'élargissent et s'effacent
      const E = EAUX[k], lv = eau[k].level, y = E.top - (1 - lv) * E.depth, r = lerp(E.r0, E.r1, lv), c = toW(E.x, y, E.z);
      drawObj(spark, WATER_COL, new Float32Array([r, 0, 0, 0, 0, 0.05, 0, 0, 0, 0, r, 0, c[0], c[1], c[2], 1]), ZERO3, 0.95);
      for (const rp of eau[k].ripples) {
        const u = rp.age / 1.1, rr = 0.5 + (r - 0.6) * Math.sqrt(u), th = 0.5 * (1 - u) * rp.k;
        if (th > 0.03) drawObj(ringVAO, RIPPLE_COL, new Float32Array([rr, 0, 0, 0, 0, th, 0, 0, 0, 0, rr, 0, c[0], c[1] + 0.03, c[2], 1]), ZERO3, 0.95);
      }
    }
    // la litière : la pelle et ce qu'il y a dans le bac
    drawObj(litterVAO.scoop, litterVAO.scoop.col, scoopM, ZERO3, 0.3);
    for (const [o, M] of litterItems) { gl.uniform1f(pGround.u.uPattern, o === litterVAO.clump ? 11 : 0); drawObj(o, o.col, M, ZERO3, o === litterVAO.poop ? 0.35 : 0); }
    gl.uniform1f(pGround.u.uPattern, 0);
    gl.uniform1f(pGround.u.uFabric, 1); drawObj(pompom, pompom.col, pomM);
    gl.uniform1f(pGround.u.uFabric, 0); drawObj(cord, cord.col, I4, ZERO3, 0.2);
    // la canne à pompon et la balle : éclairées comme le salon ou comme le jardin, selon où elles sont
    const indoorAt = p => gl.uniform1f(pGround.u.uIndoor, inRoom(p[0], p[2]) > 0.5 ? 1 : 0);
    if (wandOn) {
      indoorAt(W.hand);
      gl.uniform1f(pGround.u.uPattern, 4); drawObj(wandStick, wandStick.col, I4, ZERO3, 0.25); gl.uniform1f(pGround.u.uPattern, 0);
      drawObj(wandCord, wandCord.col, I4, ZERO3, 0.2);
      gl.uniform1f(pGround.u.uFabric, 1); drawObj(pompom, WAND_POM, wandPomM); gl.uniform1f(pGround.u.uFabric, 0);
    }
    if (ballOn) { indoorAt(bl.p); gl.uniform1f(pGround.u.uFabric, 1); drawObj(spark, BALL_COL, ballM); gl.uniform1f(pGround.u.uFabric, 0); }
    // pipi : les gouttes, la trace mouillée sur l'écorce (même grain que l'écorce), la flaque au pied
    for (const [o, col, M, gloss, pat, em] of peeItems) { indoorAt([M[12], 0, M[14]]); gl.uniform1f(pGround.u.uPattern, pat); drawObj(o, col, M, em || ZERO3, gloss); }
    gl.uniform1f(pGround.u.uPattern, 0);
    // les activités : la souris, la corde, le punching-ball et son portique (dans les bois), le crochet et la laisse, les cœurs
    {
      const AV = actVAO, drawP = (o, M = I4) => { gl.uniform1f(pGround.u.uFabric, o.fabric); drawObj(o, o.col, M, ZERO3, o.gloss); };
      indoorAt(acti.toys.mouse.p); drawP(AV.mouseBody, mouseM); drawP(AV.mousePink, mouseM);
      indoorAt(acti.toys.rope.p); drawP(AV.ropeBody, ropeM); drawP(AV.ropeKnots, ropeM);
      if (Math.hypot(POTENCE.x - eyeW[0], POTENCE.z - eyeW[2]) < 1250) { gl.uniform1f(pGround.u.uIndoor, 0); drawP(AV.standWood); drawP(AV.standMetal); }   // la potence (la corneille s'y perche)
      // la corneille : un noir à reflets bleutés (plumes lustrées) ; bec et pattes plus mats
      const cp = crow.c.p;
      if (Math.hypot(cp[0] - eyeW[0], cp[2] - eyeW[2]) < 1500 && visible([cp[0] - 16, cp[1] - 4, cp[2] - 16, cp[0] + 16, cp[1] + 24, cp[2] + 16], VPw)) {
        gl.uniform1f(pGround.u.uIndoor, 0); gl.uniform1f(pGround.u.uFabric, 0);
        gl.disable(gl.CULL_FACE);
        for (const [k, M] of crowM) drawObj(crowVAO[k], CROW_LOOK[k][0], M, ZERO3, CROW_LOOK[k][1]);
        gl.enable(gl.CULL_FACE);
      }
      gl.uniform1f(pGround.u.uIndoor, 1); for (const k in btVAO) drawP(btVAO[k], betises.matrix(btVAO[k].body));   // les bibelots : tasse, cadre, vase, pelote
      drawP(AV.hookMetal); if (!LS.inHand) drawP(AV.leashCoil);
      if (leashOn) { indoorAt(LS.hand); gl.uniform1f(pGround.u.uFabric, 1); drawObj(leashTube, leashTube.col, I4, ZERO3, 0.15); }
      gl.uniform1f(pGround.u.uFabric, 0);
      const fw = vcross(rightW, upW);
      for (const hz of acti.hearts) {                           // un câlin : de petits cœurs montent, face à la caméra
        const a = hz.age, k = 2.1 * (a < 0.25 ? a / 0.25 : a > 1.3 ? Math.max(0, (1.8 - a) / 0.5) : 1) * (1 + 0.08 * Math.sin(a * 14));
        const p = [hz.p[0] + rightW[0] * hz.x * a * 0.5, hz.p[1] + a * 13, hz.p[2] + rightW[2] * hz.x * a * 0.5];
        indoorAt(p);
        drawObj(AV.heart, AV.heart.col, new Float32Array([rightW[0] * k, rightW[1] * k, rightW[2] * k, 0, upW[0] * k, upW[1] * k, upW[2] * k, 0, fw[0] * k, fw[1] * k, fw[2] * k, 0, p[0], p[1], p[2], 1]), HEART_GLOW, 0.4);
      }
    }
    // ce qu'une extension ajoute à l'image (le jeu : le sac, le boss, les agrès, le skatepark, la planche)
    gl.uniform1f(pGround.u.uFabric, 0);
    exEach('dessin', DX);
    gl.uniform1f(pGround.u.uFabric, 0); gl.uniform1f(pGround.u.uPattern, 0);
    gl.uniformMatrix4fv(pGround.u.uM, false, I4); gl.uniform3fv(pGround.u.uEmit, ZERO3); gl.uniform1f(pGround.u.uGloss, 0); gl.uniform1f(pGround.u.uIndoor, 0);
    // bulle au-dessus du personnage quand une action est possible : F fait ce qu'elle dit (sur mobile, on peut aussi la toucher)
    {
      const quiet = (cine && !(fzSrc && cineSrc === fzSrc && fauteuils.seated(ctrl))) || state.freeCam;   // assis dans le fauteuil : la bulle rappelle comment en descendre
      const a = quiet ? null : fAction();
      const show = !!a && !a.quiet;
      curAction = a;
      if (show) {
        const pw = state.crow ? [crow.c.p[0], crow.c.p[1] + 20, crow.c.p[2]] : [ctrl.kit.x, ctrl.kit.y + (ctrl === cat ? 27 * CAT_SIZE : ctrl === dog ? 38 : 108), ctrl.kit.z];
        const q = [VPw[0] * pw[0] + VPw[4] * pw[1] + VPw[8] * pw[2] + VPw[12], VPw[1] * pw[0] + VPw[5] * pw[1] + VPw[9] * pw[2] + VPw[13], VPw[3] * pw[0] + VPw[7] * pw[1] + VPw[11] * pw[2] + VPw[15]];
        if (promptEl.dataset.txt !== a.txt) { promptEl.dataset.txt = a.txt; promptEl.querySelector('span').textContent = a.txt; }
        promptEl.style.transform = `translate(${((q[0] / q[2]) * 0.5 + 0.5) * canvas.clientWidth}px, ${(0.5 - (q[1] / q[2]) * 0.5) * canvas.clientHeight}px) translate(-50%, -100%)`;
        promptEl.classList.toggle('dog', !!a.warn);
        promptEl.classList.toggle('flash', promptNote > 0);
      }
      if (promptEl.hidden === show) promptEl.hidden = !show;
      if (actBtn) { const lab = a && !a.warn && (show || state.crow) ? a.txt : ctrl.sitTarget ? 'Se lever' : ctrl === human ? "S'accroupir" : "S'asseoir"; if (actBtn.dataset.txt !== lab) { actBtn.dataset.txt = lab; actBtn.setAttribute('aria-label', 'Agir : ' + lab); } }
    }

    if (state.bones) { gl.useProgram(pGround.p); drawSkeleton(human, false); }
    else if (visible(humanBox(), VPw)) {                       // dans le salon, l'humain prend la lumière dorée du soir
      const hin = inRoom(human.kit.x, human.kit.z), mixC = (a, b) => a.map((v, i) => lerp(v, b[i], hin));
      const hLC = mixC(S.light, vscale(SUNSET.col, 0.42)), hSky = mixC(S.sky, vscale(DUSK.ambHi, 1.15)), hGnd = mixC(S.ground, vscale(DUSK.ambLo, 1.15));
      human.draw({ VP: VPw, lightVP: lightVPw, cam: eyeW, light: LIGHT, lightCol: hLC, sky: hSky, ground: hGnd });
      // ses grands yeux (style Pixar) : les mêmes globes que ceux des animaux (iris, pupille, reflets, paupières qui clignent),
      // accrochés à l'os de la tête ; le regard suit la tête, un peu attiré par la caméra
      {
        const out = human.animator.out, hb = human.B.Head, Hh = human.skeleton.H[hb], Gh = out.G[hb], Ph = out.P[hb];
        const xfH = p => m4pt(human.M, vadd(Ph, m3v(Gh, p[0] - Hh[0], p[1] - Hh[1], p[2] - Hh[2])));
        const rvH = v => vnorm(m4dir(human.M, m3v(Gh, v[0], v[1], v[2])));
        if (state.anim) {
          if (animT > (human.blinkAt || 0)) { human.blink = 0.0001; human.blinkAt = animT + 2.4 + 3.2 * Math.random(); }
          if (human.blink > 0) { human.blink += dt / 0.16; if (human.blink >= 1) human.blink = 0; }
        }
        const E = EYE_H, lidClose = human.blink > 0 ? Math.sin(Math.PI * human.blink) : 0;
        common(pEye, VPw, null);
        gl.uniform3fv(pEye.u.uLightCol, hLC); gl.uniform3fv(pEye.u.uSky, hSky); gl.uniform3fv(pEye.u.uGround, hGnd);
        gl.uniform3fv(pEye.u.uLidCol, HUMAN_LID); gl.uniform3fv(pEye.u.uRimCol, HUMAN_LASH);
        gl.uniform2fv(pEye.u.uPupil, [0.44, 0.44]); gl.uniform3fv(pEye.u.uIris1, HUMAN_IRIS[0]); gl.uniform3fv(pEye.u.uIris2, HUMAN_IRIS[1]);
        gl.uniform3fv(pEye.u.uIris3, HUMAN_IRIS[0]); gl.uniform3fv(pEye.u.uSplit, NO_SPLIT);
        gl.bindVertexArray(vEye);
        for (const sd of [1, -1]) {
          const c = xfH([HEAD_C_H[0] + E.c[0], HEAD_C_H[1] + E.c[1], sd * E.c[2]]), hf = rvH([E.f[0], E.f[1], sd * E.f[2]]), u = rvH(E.u);
          const toCam = vnorm(vsub(eyeW, c));
          let g = vnorm(vadd(vscale(hf, 0.7), vscale(toCam, 0.3)));
          const cg = vdot(g, hf); if (cg < 0.93) { const pp = vnorm(vsub(g, vscale(hf, cg))); g = vnorm(vadd(vscale(hf, 0.93), vscale(pp, 0.37))); }
          const gr = vnorm(vcross(u, g)), gu = vcross(g, gr);
          const bdir = vnorm(vadd(vadd(vscale(rightW, -0.40), vscale(upW, 0.40)), vscale(toCam, 0.82))), bx = vnorm(vcross([0, 1, 0], bdir)), by = vcross(bdir, bx);
          gl.uniform3fv(pEye.u.uBoxDir, bdir); gl.uniform3fv(pEye.u.uBoxX, bx); gl.uniform3fv(pEye.u.uBoxY, by);
          const a = lerp(E.au, E.al + 0.03, lidClose);
          gl.uniform3fv(pEye.u.uCenter, c); gl.uniform3fv(pEye.u.uGaze, g); gl.uniform3fv(pEye.u.uGR, gr); gl.uniform3fv(pEye.u.uGU, gu);
          gl.uniform3fv(pEye.u.uLidU, vsub(vscale(u, Math.cos(a)), vscale(hf, Math.sin(a))));
          gl.uniform3fv(pEye.u.uLidU0, vsub(vscale(u, Math.cos(E.au)), vscale(hf, Math.sin(E.au))));
          gl.uniform3fv(pEye.u.uLidL, vscale(vsub(vscale(u, Math.cos(E.al)), vscale(hf, Math.sin(E.al))), -1));
          gl.uniform1f(pEye.u.uLid, 0); gl.uniform1f(pEye.u.uRadius, E.r); gl.drawElements(gl.TRIANGLES, si.length, gl.UNSIGNED_SHORT, 0);
          gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
          gl.uniform1f(pEye.u.uLid, 1); gl.uniform1f(pEye.u.uRadius, E.rl + 0.035); gl.drawElements(gl.TRIANGLES, si.length, gl.UNSIGNED_SHORT, 0);
          gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        }
      }
    }
    for (const A of actors) {
      if (state.bones) { gl.useProgram(pGround.p); drawSkeleton(A, false); continue; }    // squelette seul : ni peau, ni poils, ni yeux
      if (!visible(A.wbb, VPw)) continue;                     // hors du champ
      const VP = A.VP, eye = A.eye, Hm = A.rig.head, sh = A.sp.shape, EYE = sh.EYE;
      const xf = p => m4pt(Hm, p), rv = v => m4dir(Hm, v);
      common(pFur, VP, A); gl.uniform1f(pFur.u.uFixedH, 0); gl.uniform1f(pFur.u.uClay, state.fur ? 0 : 1); gl.uniform1f(pFur.u.uDensity, density(A)); gl.uniform1f(pFur.u.uRoan, A.sp.roan || 0);
      gl.bindVertexArray(A.v); gl.drawElements(gl.TRIANGLES, A.mesh.idx.length, gl.UNSIGNED_INT, 0);          // peau et sous-poil
      if (A.tongue && A.tongue.ext > 0.02) {                    // la langue, posée sur la mâchoire
        const T = A.tg || (A.tg = { geo: tongueGeometry(), vao: null });
        shapeTongue(T.geo, TONGUES[A.kind], sh.h2w, sh.RH, sh.HS, Math.min(1, A.tongue.ext), A.tongue.curl || 0, t);
        if (!T.vao) { T.vao = meshVAO(T.geo); T.buf = [gl.createBuffer(), gl.createBuffer()]; gl.bindVertexArray(T.vao.v); [T.geo.pos, T.geo.nrm].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, T.buf[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); }); gl.bindVertexArray(null); }
        else [T.geo.pos, T.geo.nrm].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, T.buf[i]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); });
        common(pGround, VPw, null); gl.uniform1f(pGround.u.uIndoor, A.inRoom > 0.5 ? 1 : 0);
        drawObj(T.vao, TONGUE_COL, m4mul(A.M, A.rig.bones.subarray(JAW_B * 16, JAW_B * 16 + 16)), vscale(TONGUE_COL, 0.05), 0.55);
        gl.uniform1f(pGround.u.uIndoor, 0);
      }

      const lidClose = Math.max(A.blink > 0 ? Math.sin(Math.PI * A.blink) : 0, A.squint || 0);
      const toCam = vnorm(vsub(eye, xf(sh.HEAD_C))), hf = rv(A.HEAD_F);
      let gd = vnorm(vadd(vscale(hf, 0.55), vscale(toCam, 0.45)));                                          // le regard est attiré par la caméra
      const cg = vdot(gd, hf); if (cg < 0.914) { const pp = vnorm(vsub(gd, vscale(hf, cg))); gd = vnorm(vadd(vscale(hf, 0.914), vscale(pp, 0.406))); }
      const Rg = rotFromTo(hf, gd);
      const bdir = vnorm(vadd(vadd(vscale(A.right, -0.40), vscale(A.upv, 0.40)), vscale(toCam, 0.82))), bx = vnorm(vcross([0, 1, 0], bdir)), by = vcross(bdir, bx);
      common(pEye, VP, A); gl.uniform3fv(pEye.u.uLidCol, A.lidCol); gl.uniform3fv(pEye.u.uRimCol, A.rimCol); gl.uniform3fv(pEye.u.uBoxDir, bdir); gl.uniform3fv(pEye.u.uBoxX, bx); gl.uniform3fv(pEye.u.uBoxY, by);
      // style Pixar : pupilles larges, qui s'ouvrent encore quand il joue, court ou saute (l'émotion passe par les yeux)
      const pk = 1 + 0.16 * (A.excite || 0);
      gl.uniform2fv(pEye.u.uPupil, [A.sp.pupil[0] * pk, A.sp.pupil[1] * pk]);
      gl.bindVertexArray(vEye);
      A.eyes.forEach((E, ei) => {
        const ir = A.sp.irises[ei], spl = A.sp.split[ei];
        gl.uniform3fv(pEye.u.uIris1, ir[0]); gl.uniform3fv(pEye.u.uIris2, ir[1]);
        gl.uniform3fv(pEye.u.uIris3, spl ? spl.col : ir[0]); gl.uniform3fv(pEye.u.uSplit, spl ? [spl.at, spl.half, spl.k] : NO_SPLIT);
        const c = xf(E.c), f = rv(E.f), u = rv(E.u);
        const g = m3v(Rg, f[0], f[1], f[2]);
        const gr = vnorm(vcross(u, g)), gu = vcross(g, gr);
        const a = lerp(EYE.au, EYE.al + 0.03, lidClose);
        gl.uniform3fv(pEye.u.uCenter, c); gl.uniform3fv(pEye.u.uGaze, g); gl.uniform3fv(pEye.u.uGR, gr); gl.uniform3fv(pEye.u.uGU, gu);
        gl.uniform3fv(pEye.u.uLidU, vsub(vscale(u, Math.cos(a)), vscale(f, Math.sin(a))));
        gl.uniform3fv(pEye.u.uLidU0, vsub(vscale(u, Math.cos(EYE.au)), vscale(f, Math.sin(EYE.au))));
        gl.uniform3fv(pEye.u.uLidL, vscale(vsub(vscale(u, Math.cos(EYE.al)), vscale(f, Math.sin(EYE.al))), -1));
        gl.uniform1f(pEye.u.uLid, 0); gl.uniform1f(pEye.u.uRadius, EYE.r * sh.HS); gl.drawElements(gl.TRIANGLES, si.length, gl.UNSIGNED_SHORT, 0);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.uniform1f(pEye.u.uLid, 1); gl.uniform1f(pEye.u.uRadius, (EYE.rl + 0.035) * sh.HS); gl.drawElements(gl.TRIANGLES, si.length, gl.UNSIGNED_SHORT, 0);
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      });

      if (state.fur) {                                         // les couches de poils, de la plus extérieure à la plus proche de la peau
        const nS = shellsFor(A, focalPx, eyeW);
        common(pFur, VP, A); gl.uniform1f(pFur.u.uFixedH, -1); gl.uniform1f(pFur.u.uShells, nS); gl.uniform1f(pFur.u.uClay, 0); gl.uniform1f(pFur.u.uDensity, density(A)); gl.uniform1f(pFur.u.uRoan, A.sp.roan || 0);
        gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
        gl.bindVertexArray(A.v); gl.drawElementsInstanced(gl.TRIANGLES, A.mesh.idx.length, gl.UNSIGNED_INT, 0, nS);
        gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
      }
      if (A.kind === 'cat') {                                  // moustaches du chat
        gl.useProgram(pWhisk.p); gl.uniformMatrix4fv(pWhisk.u.uVP, false, VP); gl.uniform3fv(pWhisk.u.uCam, eye); gl.uniformMatrix4fv(pWhisk.u.uHead, false, Hm);
        gl.uniform1f(pWhisk.u.uWidth, Math.max(0.022, Math.hypot(eyeW[0] - cat.kit.x, eyeW[1] - cat.kit.y - 9, eyeW[2] - cat.kit.z) * 0.00062));
        gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
        gl.bindVertexArray(vWhisk); gl.drawElements(gl.TRIANGLES, whiskers.idx.length, gl.UNSIGNED_SHORT, 0);
        gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
      }
    }
    // la vue par la fenêtre : Paris au coucher du soleil, peinte à l'infini
    if (viewQuad) {
      gl.useProgram(pView.p); gl.uniformMatrix4fv(pView.u.uVP, false, VPw); gl.uniform3fv(pView.u.uCam, eyeW); gl.uniform3fv(pView.u.uEye0, VIEW.eye); gl.uniform1f(pView.u.uMixK, VIEW.k); gl.uniform1f(pView.u.uElOff, VIEW.off);
      gl.uniformMatrix3fv(pView.u.uToL, false, TO_L); gl.uniform3fv(pView.u.uSunV, SUNSET.view); gl.uniform1f(pView.u.uTime, t);
      gl.disable(gl.CULL_FACE); gl.bindVertexArray(viewQuad.v); gl.drawElements(gl.TRIANGLES, viewQuad.n, gl.UNSIGNED_INT, 0); gl.enable(gl.CULL_FACE);
    }
    // vitres (un léger reflet), puis les flammes des bougies (lumière ajoutée)
    common(pGround, VPw, null);
    for (const d of acti.fx.dust) { const r = d.r * (1 - d.age / d.life) + 0.05; drawObj(spark, DUST_COL, new Float32Array([r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, d.p[0], d.p[1], d.p[2], 1])); }   // la poussière du sac, à l'impact
    for (const d of habits.dirt()) { const r = 0.55 * (1 - Math.max(0, d.age - 1.6) / 0.6); drawObj(spark, DIRT_COL, new Float32Array([r, 0, 0, 0, 0, r, 0, 0, 0, 0, r, 0, d.p[0], d.p[1], d.p[2], 1])); }   // la terre que le berger projette en creusant
    gl.uniform4fv(pGround.u.uAORect, FAR_RECT); gl.uniform4fv(pGround.u.uAORect2, FAR_RECT); gl.uniform3fv(pGround.u.uFog, lin(S.bg));
    gl.uniform1f(pGround.u.uIndoor, 1); gl.uniform1f(pGround.u.uFabric, 0); gl.uniform1f(pGround.u.uGrass, 0);
    gl.uniform3fv(pGround.u.uWinPos, ROOM_LIGHTS.win); gl.uniform3fv(pGround.u.uWinCol, ROOM_LIGHTS.winCol);
    gl.uniform3fv(pGround.u.uLampPos, ROOM_LIGHTS.lamp); gl.uniform3fv(pGround.u.uLampCol, ROOM_LIGHTS.lampCol);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
    gl.uniform1f(pGround.u.uAlpha, 0.12);
    for (const m of glassParts) drawObj(m, GLASS_COL, I4, ZERO3, 1.0);   // la vitre ne garde que ses reflets
    gl.uniform1f(pGround.u.uAlpha, 1); gl.uniform1f(pGround.u.uIndoor, 0);
    gl.blendFunc(gl.ONE, gl.ONE);
    CANDLES.forEach((c, i) => {
      const f = 0.9 + 0.12 * Math.sin(t * (17 + i * 3) + i) * Math.sin(t * 6.1 + i * 2), sw = 0.08 * Math.sin(t * 9.3 + i * 4);
      const M = new Float32Array([0.9, 0, 0, 0, sw, f, 0, 0, 0, 0, 0.9, 0, c[0], c[1] - 1.1, c[2], 1]);
      drawObj(flame, [0, 0, 0], M, vscale(FLAME_COL, 1.6 * candleK));
    });
    gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
    gl.bindVertexArray(null);
    photo.afterRender(canvas);                                  // mode photo : l'image qu'on vient de dessiner, enregistrée

    // 3. qualité automatique : on garde une image fluide
    // (téléphone : on vise 40 images par seconde ; d'abord moins de couches de poils, puis moins de pixels)
    frames++; ft += (realDt * 1000 - ft) * 0.1;
    if (state.auto && t - ftClock > 0.8 && frames > 20) {
      ftClock = t;
      const slow = LOW ? 25 : 30, minS = LOW ? 6 : 12, maxS = LOW ? 24 : 64, minPR = LOW ? 0.7 : 1;
      if (ft > slow && state.fur && state.shells > minS) { state.shells = Math.max(minS, state.shells - (LOW ? 4 : 8)); syncUI(); }
      else if (ft > slow && pixelRatio > minPR) pixelRatio = Math.max(minPR, pixelRatio - (LOW ? 0.15 : 0.5));
      else if (ft < 17.5 && pixelRatio < PR0) pixelRatio = Math.min(PR0, pixelRatio + 0.1);
      else if (ft < 17.5 && state.fur && state.shells < maxS) { state.shells += 4; syncUI(); }
    }
  }
  addEventListener('resize', touch);
  requestAnimationFrame(frame);
}
// Lancer le monde. extensions : ce qu'une autre partie y ajoute (le jeu : skate, boxe, agrès). Chacune donne
//   construction : l'adresse de son module de décor (pour les ouvriers) et decor : ce module (construireDecor()),
//   solides, activites (des installateurs pour createActivites), terrain { dans(x, z, m), hauteur(x, z) },
//   zonesOmbre [{ x0, x1, z0, z1, h }], et installer(H) qui reçoit l'hôte et rend ses points d'accroche (voir HOOKS).
function lancer({ extensions = [] } = {}) {
  canvas = $('#gl'); loader = $('#loader');
  gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { fail(NO_WEBGL); return; }
  for (const E of extensions) SOLIDS.push(...(E.solides || []));
  main(extensions).catch(e => { console.error(e); fail("La scène n'a pas pu être construite : " + e.message); });
}
export { lancer };
