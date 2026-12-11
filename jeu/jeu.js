// Le jeu : ce qu'il ajoute au monde des animaux (animaux/monde.js), par ses points d'accroche.
// - le skate : la planche (skate.js), son écran (skatehud.js), les gestes au doigt, les touches des figures, la caméra qui suit ;
// - la boxe : le punching-ball et le boss souris (sport.js, boss.js), le concours en musique (concours.js) et son petit menu ;
// - les agrès : la barre de traction et les barres parallèles (sport.js).
// Le monde ne sait rien de tout ça : il appelle les crochets que installer() rend (voir la liste dans monde.js, HOOKS).
import { clamp, vnorm, vcross, vdot, vadd, vsub, vscale } from '../moteur/maths.js?v=3a843b11ee';
import { hopTo } from '../animaux/scenes/arbre-a-chat.js?v=3a843b11ee';
import { createSkate, SKATE_SOLIDS, SKATE_AREA, SKATE_NEAR, skateGround, inPark } from './skate.js?v=3a843b11ee';
import { createSkateHud } from './skatehud.js?v=3a843b11ee';
import { createConcours } from './concours.js?v=3a843b11ee';
import { installerSport, BAG, BAG_PIVOT, BAG_L, AGRES_SOLIDS } from './sport.js?v=3a843b11ee';
import * as CONSTRUCTION from './construction.js?v=3a843b11ee';

// le sac lui-même : une boîte qui suit son bas quand il se balance ; il écarte ceux qui passent dessous (pas celui qui boxe)
const BAG_DYN = { x: BAG.x, z: BAG.z, w: BAG.r, d: BAG.r, h: BAG.top, y0: BAG.bot, bag: true };
// sur la planche, au doigt (téléphone) : des gestes n'importe où sur l'écran, pas de boutons. Glisser vers le haut : ollie
// (plus vite : plus haut) ; puis en l'air, glisser : ← kickflip, → heelflip, ↓ pop shove-it, ↗ treflip, ↖ varial kickflip,
// ↘ 360 shove-it, ↙ impossible, ↑ boardslide ; un doigt posé en l'air (ou toucher) : 50-50 sur la barre ou le muret
const GEST = { n: 'ollie', ne: 'tre', e: 'heel', se: 'shove360', s: 'shove', sw: 'impossible', w: 'kickflip', nw: 'varial' };
const gestDir = (dx, dy) => ['e', 'ne', 'n', 'nw', 'w', 'sw', 's', 'se'][Math.round(Math.atan2(-dy, dx) / (Math.PI / 4) + 8) % 8];
// sur la planche : Espace ollie (tenu : plus haut), puis en l'air J kickflip, K pop shove-it, L treflip, U heelflip,
// I varial kickflip, O 360 shove-it, Y impossible ; G 50-50, H boardslide ; F descendre ; les flèches (ZQSD) poussent,
// freinent et tournent ; C et B gardent leur rôle
const SK = { Space: 'ollie', KeyJ: 'kickflip', KeyK: 'shove', KeyL: 'tre', KeyU: 'heel', KeyI: 'varial', KeyO: 'shove360', KeyY: 'impossible', KeyG: 'grind', KeyH: 'board' };
const MOVE = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' };
const SK_BOARD = ['edge', 'art', 'artPaw', 'grip', 'trucks', 'bush', 'wheels'];
const SK_CAST = ['ledge', 'coping', 'rail', 'plates', 'block', 'nosing', 'kicker', 'kickFrame', 'mega', 'megaSide', 'megaMetal'];   // ce qui porte une ombre (pas la dalle elle-même)

function installer(H) {
  const { $, canvas, state, acti, musique, GRAVITY, gl } = H;
  const now = () => performance.now() / 1000;
  const lin = H.lin, SPARK_COL = lin([1.0, 0.78, 0.35]), SPARK_GLOW = lin([1.0, 0.62, 0.18]);

  /* ---- le skate ---- */
  // la planche (skate.js) et son écran (skatehud.js) ; descendre : un petit bond de côté. On roule partout : le béton du
  // skatepark et le parquet du salon glissent, le dessus des meubles presque autant, la terre et l'herbe freinent (H.surface)
  const skate = createSkate({ solids: H.SOLIDS, sfx: musique.skate, surface: H.surface });
  const notes = [];                                          // les petits mots au-dessus du chat (« Pas assez de place ici »)
  const leaveSkate = () => { if (!skate.on) return; skate.leave(hopTo, GRAVITY); H.stopKeys(); H.lastInput = -1e9; H.touch(); };
  const hud = createSkateHud({ root: $('#skate'), input: (t, down) => { skate.input(t, down); H.touch(); }, quit: () => { leaveSkate(); canvas.focus({ preventScroll: true }); } });
  const riding = () => skate.busyFor(H.cat) && H.ctrl === H.cat && !state.crow;
  const startSkate = (assisAussi = false) => { H.leaveMeal(); H.jeux.leave(); const A = H.cat; A.sitTarget = 0; if (assisAussi) A.kit.sit = 0; skate.start(A, hopTo, GRAVITY); H.stopKeys(); H.lastInput = -1e9; H.touch(); };
  // faire du skate ici : la planche se pose devant le chat (au jardin, sur le chemin, dans le salon, sur un meuble bas) et il monte dessus
  const skateHere = () => {
    if (state.crow) H.setCtrl('cat');
    if (skate.on) return false;
    if (H.ctrl !== H.cat) H.setCtrl('cat');
    const cat = H.cat, k = cat.kit, at = [k.x, k.y + 12, k.z];
    if (!H.freeFor(cat) || cat.hop || !k.ground) { notes.push({ at, txt: 'Il est occupé…' }); H.touch(); return false; }
    if (!skate.summon(cat)) { notes.push({ at, txt: 'Pas assez de place ici' }); H.touch(); return false; }
    startSkate(true);
    return true;
  };
  // le skatepark : la planche revient au départ, le chat se pose à côté (la caméra derrière lui) ;
  // la mégarampe et la rampe en U : la planche en haut, le chat à côté (il saute dessus tout de suite)
  const spot = (where, d, side) => { skate.reset(where); const B = skate.B, c = Math.cos(B.yaw), s = Math.sin(B.yaw); return { A: H.cat, x: B.x - d * s - side * c, z: B.z - d * c + side * s, y: where ? B.y : 0, yaw: B.yaw }; };
  // les gestes au doigt
  const gest = new Map();
  const gestDown = e => {
    const g = { x: e.clientX, y: e.clientY, t: performance.now(), done: false, held: null };
    gest.set(e.pointerId, g);
    if (skate.B.mode === 'air') { skate.input('grind', true); g.held = 'grind'; }   // le doigt posé en l'air : il cherche la barre
  };
  const gestMove = e => {
    const g = gest.get(e.pointerId); if (!g || g.done) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, d = Math.hypot(dx, dy);
    if (d < 26) return;
    g.done = true;
    if (g.held) { skate.input(g.held, false); g.held = null; }
    const dir = gestDir(dx, dy), sp = d / Math.max(16, performance.now() - g.t) * 1000, mode = skate.B.mode;
    if (dir === 'n' && mode !== 'air') { skate.input('ollie', true); skate.st.charge = clamp((sp - 350) / 1400, 0, 1); skate.input('ollie', false); }
    else if (dir === 'n') { skate.input('board', true); g.held = 'board'; }
    else skate.input(GEST[dir], true);                         // au sol, une figure sans ollie : la bulle rappelle « ollie d'abord »
    hud.gesture(dir, e.clientX, e.clientY);
    H.touch();
  };

  /* ---- la boxe ---- */
  const concours = createConcours({ musique, acti, root: $('#boxe'), onState: on => { if (!on) { H.lastInput = now(); canvas.focus({ preventScroll: true }); } H.touch(); } });
  // le punching-ball : F ouvre un petit menu (le concours en musique, ou l'entraînement libre)
  const bxMenu = $('#bx-menu');
  let bxWho = null;
  const openBoxMenu = who => { bxWho = who; bxMenu.hidden = false; H.stopKeys(); H.touch(); };
  const closeBoxMenu = () => { bxMenu.hidden = true; bxWho = null; };
  const startBoxe = mode => {
    const who = bxWho || H.ctrl.kind; closeBoxMenu();
    const A = who === 'dog' ? H.dog : H.cat;
    if (!acti.busyFor(A)) { H.leaveMeal(); H.jeux.leave(); acti.start('boxe', { cat: H.cat, dog: H.dog, human: H.human }, who); }
    if (mode === 'concours') concours.start(A, who);
    H.stopKeys(); H.touch();
  };
  concours.again = w => concours.start(w === 'dog' ? H.dog : H.cat, w);
  bxMenu.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => startBoxe(b.dataset.m)));

  /* ---- ce qui se dessine : le skatepark, la planche, le sac, le boss, les agrès ---- */
  const VAOs = (parts, bb) => Object.fromEntries(Object.entries(parts).map(([k, mm]) => [k, { ...H.meshVAO(mm), ...(bb ? { bb: H.bbox(mm.pos) } : {}), col: lin(mm.color), gloss: mm.gloss || 0, fabric: mm.fabric ? 1 : 0, pattern: mm.pattern || 0 }]));
  const skVAO = VAOs(H.decor.skate, true), bossVAO = VAOs(H.decor.boss), spVAO = VAOs(H.decor.sport);
  const SK_PARK = Object.keys(skVAO).filter(k => !SK_BOARD.includes(k));
  // le sac (et au round 3 du concours, le boss souris à sa place : même pendule, tourné vers le boxeur ; l'un grossit, l'autre fond)
  const pendM = (twist, sc) => {
    const q = acti.bag.q, h = Math.sqrt(Math.max(1, BAG_L * BAG_L - q[0] * q[0] - q[1] * q[1]));
    const Y = vnorm([-q[0], h, -q[1]]), ref = [Math.cos(twist), 0, Math.sin(twist)];
    const X0 = vnorm(vsub(ref, vscale(Y, vdot(ref, Y)))), Z0 = vcross(X0, Y), P = BAG_PIVOT;
    // le cuir s'enfonce sous le poing (dans le sens du coup) et gonfle sur les côtés, puis reprend sa forme, sans vibrer
    const B = acti.bag, a = B.sqT < 0.22 ? B.sqA * Math.sin(Math.PI * Math.min(1, B.sqT / 0.22)) * (B.sqT < 0.07 ? 1 : Math.exp(-(B.sqT - 0.07) * 6)) : 0, d = [B.sqDir[0], 0, B.sqDir[1]], e2 = [-d[2], 0, d[0]];
    const D = v => vadd(v, vadd(vscale(d, -a * vdot(d, v)), vscale(e2, 0.55 * a * vdot(e2, v))));
    const X = vscale(D(X0), sc), Yd = vscale(D(Y), sc), Z = vscale(D(Z0), sc);
    return new Float32Array([X[0], X[1], X[2], 0, Yd[0], Yd[1], Yd[2], 0, Z[0], Z[1], Z[2], 0, P[0], P[1], P[2], 1]);
  };
  const F = { bagK: 1, bagM: null, bossM: null, chainM: null, skM: null };   // les matrices de l'image en cours
  const skNear = p => Math.hypot(skate.B.x - p[0], skate.B.z - p[2]) < 900;   // la planche (partout : jardin, salon)
  const nearBagXZ = (p, r) => Math.hypot(BAG_PIVOT[0] - p[0], BAG_PIVOT[2] - p[2]) < r;

  return {
    occupe: A => skate.busyFor(A),
    changeCtrl: kind => { if (kind !== 'cat' && skate.on) leaveSkate(); },   // on passe à un autre : le chat descend de la planche
    // le doigt sur l'écran pendant qu'il roule : un geste de skate (pas la caméra)
    pointeur: e => { if (e.pointerType !== 'touch' || !riding() || state.freeCam) return false; gestDown(e); return true; },
    pointeurBouge: e => { if (!gest.has(e.pointerId)) return false; gestMove(e); return true; },
    pointeurHaut: e => { const g = gest.get(e.pointerId); if (!g) return; if (g.held) skate.input(g.held, false); gest.delete(e.pointerId); },
    // les raccourcis du menu
    allerIci: what => { if (what !== 'skateIci') return false; skateHere(); return true; },
    ailleurs: () => { if (skate.on) skate.leave(null); },     // sur la planche : on la laisse rouler, le chat part ailleurs
    place: what => what === 'skate' ? spot(undefined, 16, 3) : what === 'megarampe' ? spot('mega', 11, 0) : what === 'rampeU' ? spot('hp', 11, 0) : null,
    arrive: what => { if (what === 'megarampe' || what === 'rampeU') { H.leaveMeal(); H.jeux.leave(); skate.start(H.cat, hopTo, GRAVITY); H.stopKeys(); } },
    // la bulle F
    action: A => {
      if (skate.busyFor(A)) return { txt: 'Descendre de la planche', quiet: true, run: leaveSkate };
      if (A === H.cat && H.freeFor(A) && A.kit.ground && !A.hop && skate.near(A) !== null) return { txt: 'Faire du skate', run: () => startSkate() };
      return null;
    },
    actionActi: (ac, A) => ac.kind === 'boxe' ? { txt: ac.txt, run: () => openBoxMenu(A.kind) } : null,
    // les touches
    toucheF: () => {
      if (concours.on) { concours.stop(); return true; }
      if (!bxMenu.hidden) { startBoxe('concours'); return true; }
      if (skate.busyFor(H.ctrl)) { leaveSkate(); return true; }   // sur la planche : F fait descendre
      return false;
    },
    presse: k => {
      if (skate.busyFor(H.ctrl)) return k !== 'jump';          // sur la planche : on pousse, on freine, on tourne (Espace, c'est l'ollie)
      if (k !== 'run' && concours.on) { if (k !== 'jump') concours.key(k); return false; }   // le concours : les flèches frappent
      if (!bxMenu.hidden) closeBoxMenu();
      return null;
    },
    echap: () => {
      if (concours.on) concours.stop(); else if (!bxMenu.hidden) closeBoxMenu(); else if (skate.on) leaveSkate(); else return false;
      return true;
    },
    clavier: e => {
      if (!bxMenu.hidden && (e.code === 'Digit1' || e.code === 'Numpad1' || e.code === 'Enter')) { startBoxe('concours'); e.preventDefault(); return true; }
      if (!bxMenu.hidden && (e.code === 'Digit2' || e.code === 'Numpad2')) { startBoxe('libre'); e.preventDefault(); return true; }
      if (riding() && e.code !== 'KeyC' && e.code !== 'KeyB') {
        e.preventDefault();
        if (SK[e.code]) { skate.input(SK[e.code], true); H.touch(); return true; }
        if (e.code === 'KeyF') { leaveSkate(); return true; }
        const k = MOVE[e.code]; if (k) { H.keys[k] = 1; H.touch(); }
        return true;
      }
      if (e.code === 'KeyK') { skateHere(); e.preventDefault(); return true; }   // K : sortir la planche ici et monter dessus
      return false;
    },
    clavierHaut: e => { if (skate.on) { if (e.code === 'Space') skate.input('ollie', false); if (e.code === 'KeyG') skate.input('grind', false); if (e.code === 'KeyH') skate.input('board', false); } },
    perteFocus: () => { if (skate.on) { skate.input('ollie', false); skate.input('grind', false); } },
    // à chaque image
    avant: () => { concours.update(); return concours.on; },
    maj: (dt, realDt) => {
      // le skate : seul le chat dirigé pilote (flèches : pousser, freiner, tourner) ; sinon la planche finit de rouler seule
      const K = H.keys, mine = H.ctrl === H.cat && !state.freeCam && !state.crow;
      const sk = skate.update(dt, H.cat, mine ? { mx: K.right - K.left, mz: K.up - K.down, run: !!K.run } : { mx: 0, mz: 0, run: false }, hopTo, GRAVITY);
      hud.update(realDt, skate);
      { const b = acti.bagAt(BAG.bot + 10); BAG_DYN.x = b[0]; BAG_DYN.z = b[2]; }
      for (const A of [H.cat, H.dog]) A.boxing = acti.st.kind === 'boxe' && acti.busyFor(A);
      const bagMoving = Math.hypot(...acti.bag.v) + Math.hypot(...acti.bag.q) > 0.02;
      return { lock: { cat: sk.lock }, dirty: skate.moving || bagMoving };
    },
    // le sac de frappe ne traverse personne (il s'arrête et rebondit)
    pres: () => [H.cat, H.dog, H.human].some(A => Math.hypot(A.kit.x - BAG.x, A.kit.z - BAG.z) < 70),
    contact: parts => acti.bagBlock(parts),
    // sur la planche : la caméra se range derrière le chat et suit les sauts en douceur
    camera: () => riding() ? () => skate.camGoal() : null,
    textes: (toScreen, floatTxt) => { while (notes.length) { const E = notes.shift(); const sp = toScreen(E.at); if (sp) floatTxt(sp, E.txt); } },
    pose: (A, gait, J) => A === H.cat && skate.busyFor(A) ? skate.pose(gait, A, J) : null,   // null pendant les bonds (la montée, la chute)
    // style dessin animé (moteur/dessin-anime.js) : sur la planche, l'élan et la réception sont ceux du skate
    toon: A => A === H.cat && skate.busyFor(A) && skate.st.phase === 'ride' ? { air: skate.B.mode === 'air' ? 1 : 0, crouch: skate.st.cat.crouch * 0.8 } : acti.toonOf ? acti.toonOf(A) : null,
    // le dessin
    prepare: () => {
      const bossK = acti.bag.bossK; F.bagK = clamp(1 - bossK, 0, 1);
      F.bagM = pendM(acti.bag.twist, F.bagK); F.bossM = bossK > 0.01 ? pendM(acti.bag.face + 0.35 * acti.bag.twist, bossK) : null;
      F.chainM = pendM(acti.bag.twist, 1); F.skM = skate.matrix();
    },
    ombres: (D, lc) => {
      if (nearBagXZ(lc, 320)) {
        if (F.bagK > 0.01) D.drawShadowObj(spVAO.bagBody, F.bagM);
        if (F.bossM) { D.drawShadowObj(bossVAO.bossFelt, F.bossM); D.drawShadowObj(bossVAO.bossPink, F.bossM); }
        for (const k of ['pullWood', 'pullSteel', 'dipWood', 'dipSteel']) D.drawShadowObj(spVAO[k]);
      }
      if (skNear(lc)) for (const k of ['grip', 'art', 'trucks', 'wheels']) D.drawShadowObj(skVAO[k], F.skM);
    },
    ombresFixes: D => { D.drawShadowObj(spVAO.pullWood); D.drawShadowObj(spVAO.dipWood); for (const k of SK_CAST) D.drawShadowObj(skVAO[k]); },
    ombresProches: (D, lc, VP) => { if (inPark(lc[0], lc[2], 160)) for (const k of SK_CAST) if (D.visible(skVAO[k].bb, VP)) D.drawShadowObj(skVAO[k]); },
    dessin: D => {
      const u = D.pGround.u, eye = D.eyeW, drawP = (o, M = D.I4) => { gl.uniform1f(u.uFabric, o.fabric); D.drawObj(o, o.col, M, D.ZERO3, o.gloss); };
      // le punching-ball, le boss souris (feutre, rose, ventre, yeux, moustaches) et les agrès, dans les bois
      if (nearBagXZ(eye, 1250)) {
        gl.uniform1f(u.uIndoor, 0);
        drawP(spVAO.bagChain, F.chainM);
        if (F.bagK > 0.01) { drawP(spVAO.bagBody, F.bagM); drawP(spVAO.bagBlack, F.bagM); }
        if (F.bossM) for (const k in bossVAO) drawP(bossVAO[k], F.bossM);
        for (const k of ['pullWood', 'pullSteel', 'dipWood', 'dipSteel', 'dipGrip']) drawP(spVAO[k]);
      }
      // le skatepark (béton, muret, barre, plateforme, tremplin), la planche et les étincelles du 50-50
      gl.uniform1f(u.uFabric, 0);
      if (Math.hypot(Math.max(SKATE_AREA.x0 - eye[0], 0, eye[0] - SKATE_AREA.x1), Math.max(SKATE_AREA.z0 - eye[2], 0, eye[2] - SKATE_AREA.z1)) < 1500) {
        gl.uniform1f(u.uIndoor, 0);
        for (const k of SK_PARK) { const o = skVAO[k]; if (!D.visible(o.bb, D.VPw)) continue; gl.uniform1f(u.uPattern, o.pattern); D.drawObj(o, o.col, D.I4, D.ZERO3, o.gloss); }
      }
      gl.uniform1f(u.uPattern, 0);
      const B = skate.B;
      D.indoorAt([B.x, 0, B.z]);                                // la planche, où qu'elle soit (et les étincelles du 50-50)
      for (const k of SK_BOARD) D.drawObj(skVAO[k], skVAO[k].col, F.skM, D.ZERO3, skVAO[k].gloss);
      for (const [M, g] of skate.sparkMats()) D.drawObj(H.spark, SPARK_COL, M, vscale(SPARK_GLOW, 3 * g), 0);
    },
    // mise au point : le sac contre les corps
    penetre: (P, note, segDist) => {
      const top = acti.bagAt(BAG.top), bot = acti.bagAt(BAG.bot);
      const pen = P.r + BAG.r - segDist(P.a, P.b || P.a, top, bot);
      if (pen > 0.6) note(P.A, P.n + ' ↔ sac', pen);
    },
    debug: { skate, concours, openBoxMenu, startBoxe, skateHere },
  };
}

// l'extension que la page du jeu donne au monde (animaux/monde.js : lancer({ extensions: [JEU] }))
const JEU = {
  nom: 'jeu',
  construction: new URL('./construction.js?v=3a843b11ee', import.meta.url).href,
  decor: CONSTRUCTION,
  solides: [...AGRES_SOLIDS, BAG_DYN, ...SKATE_SOLIDS],
  activites: [installerSport],
  terrain: { dans: inPark, hauteur: skateGround },
  zonesOmbre: [{ ...SKATE_NEAR, h: 20 }],
  installer,
};

export { JEU };
