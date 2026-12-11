// Animation du squelette, image par image :
// 1. la colonne (racine, lombaires, bassin, thorax), le cou et la tête suivent l'attitude demandée par gait.js ;
// 2. le corps ne passe jamais sous le sol (contrainte de contact) ;
// 3. chaque patte vise une place au sol, gardée immobile dans le monde tant qu'elle est en appui,
//    puis la cinématique inverse (ik.js) en déduit les angles ;
// 4. la queue ondule, s'enroule quand le chaton est assis et glisse sur le sol au lieu de le traverser.
import { clamp, lerp, rotX, rotY, rotZ, m3mul, m3t, m3v, vnorm, vsub, vadd, vcross, vdot, vscale, rotFromTo, m4mul, m4pivot, m4pt, m4invRigid, rotAxis, partialRot } from './maths.js?v=3a843b11ee';
import { ROOT, PELVIS, LUMBAR, THORAX, NECK, NECK2, HEAD, JAW, EAR0, TAIL0, TAIL_N, SCAP0, NB, legBone } from './quadrupede.js?v=3a843b11ee';
import { makeLeg, solveLeg } from './ik.js?v=3a843b11ee';
import { sqM, unsqM } from './dessin-anime.js?v=3a843b11ee';

const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
const sat = x => clamp(x, 0, 1);

// Pose assise complète du chaton (atteinte quand toutes les phases de sitPhases valent 1)
const CAT_SIT = {
  pitch: 0.45,      // le corps bascule vers l'arrière autour des épaules
  lumbar: 0.2,     // le dos s'arrondit...
  pelvis: 0.2,     // ...et le bassin se couche jusqu'au sol
  drop: -0.6,       // un peu trop bas : la contrainte de contact pose les fesses exactement au sol
  chest: 0.10,      // le poitrail se redresse encore à la fin
  rise: 0.35,
  neck: -0.18, head: -0.2,  // la tête compense la bascule et reste à l'horizontale
  hindAhead: 3.3,   // les pattes arrière se posent à plat, devant la hanche
  frontZ: 1.75,     // les pattes avant se rapprochent
};
// Tête baissée (bow = 1) : bascule du corps vers l'avant, descente de l'avant, flexion du cou et de la tête.
// Le chien, plus grand, a son propre réglage (aussie/rig.js) : son long cou plonge davantage jusqu'au sol.
const CAT_BOW = { pitch: 0.33, drop: 1.3, neck: 0.32, head: 0.62 };
const MAX_SLIP = 2.2, STEP_TIME = 0.2, CLEAR = 0.45;
// Dressé sur les pattes arrière (jeu avec le pompon) : le corps bascule autour des hanches
const REAR_PITCH = 1.0;

// spec : la pose assise (SIT) et la façon de poser la queue quand l'animal est assis
// (« wrap » : le chat l'enroule autour de ses pattes ; « ground » : le chien la laisse traîner au sol derrière lui).
const CAT_SPEC = { SIT: CAT_SIT, tailSit: 'wrap', tailPath: { R: 4.8, RZ: -6.0, cx: 4.2, cz: -0.5 } };

// size : taille de l'animal dans le monde (le chat est affiché plus petit que son modèle) ; le squelette reste à l'échelle du modèle
function createAnimator(mesh, rig, spec = CAT_SPEC, size = 1) {   // rig : le squelette (makeRig) ; spec : réglages de l'espèce (par défaut ceux du chat)
  const { SPINE, LEGS, TJ, TR, NECK_A, NECK_M, HEAD_PIVOT, EARS, JAW_P, JAW_AX } = rig, SIT = spec.SIT, BOW = spec.BOW || CAT_BOW;
  const TAIL_SEG = TJ.slice(1).map((p, k) => Math.hypot(p[0] - TJ[k][0], p[1] - TJ[k][1], p[2] - TJ[k][2]));
  const WAG = TJ.slice(1).map((p, k) => { const dx = p[0] - TJ[k][0], dy = p[1] - TJ[k][1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l, 0]; });
  const tailPath = (base, tip) => tailPathOf(base, tip, TR, TAIL_SEG, spec.tailPath);
  const bones = new Float32Array(NB * 16);
  const G = new Array(NB);
  const legs = LEGS.map(L => ({ ...L, ik: makeLeg(L.J, L.front ? 'front' : 'hind') }));
  const feet = LEGS.map(() => ({ locked: false, lw: [0, 0, 0], off: [0, 0, 0], step: 0, from: [0, 0, 0] }));
  const { cPos, cIdx, cW, cN } = mesh;           // échantillons du tronc et de la tête, pour le contact avec le sol
  let busy = false, wagPh = 0;
  // oreilles (repli en arrière, écart, rotation du pavillon) et mâchoire, lissées d'une image à l'autre
  // chaque oreille est un ressort amorti (trois canaux) : elle vise sa pose, dépasse un peu et revient, et ses mouvements
  // de tête la font traîner (inertie) : elle rebondit à chaque foulée, se rabat quand la tête monte vite, ballotte quand il secoue
  const ears = EARS.map(() => ({ back: 0, out: 0, turn: 0, vback: 0, vout: 0, vturn: 0 }));
  const ES = spec.ears || { k: 230, zeta: 0.5, inertia: 1 };
  const headMot = { p: null, v: [0, 0, 0], yaw: 0, roll: 0, wy: 0, wr: 0 };
  const twitch = { t: 2.5, side: 0, age: 9 };
  let jawS = 0;

  const put = (i, M) => { G[i] = M; bones.set(M, i * 16); };
  const lift = (i, dy) => { G[i][13] += dy; bones[i * 16 + 13] += dy; };

  // opt (en plus de lookRot, anim, tailPhase, bow) :
  //   wiggle : balancement de l'arrière-train avant de bondir (radians), rear : 0 à 1, dressé sur les pattes arrière,
  //   lookAt : point (repère de l'animal) que la tête doit regarder, avec headF (axe du museau au repos) et lookW (0 à 1),
  //   headAdd : [tangage, roulis, lacet] ajoutés à la tête (mâcher, pencher la tête), neckAdd : tangage ajouté au cou,
//   jaw : ouverture de la mâchoire (radians), ears : { back, out, turn } ajoutés aux oreilles, alert : 0 à 1, oreilles en avant.
  function update(kit, dt, time, gait, opt) {
    const sp = gait.sit, b = gait.body;
    const wig = opt.wiggle || 0, rear = opt.rear || 0;
    const cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw);
    const s = size, is = 1 / size;
    // kit.sq : l'écrasement du style dessin animé (dessin-anime.js) ; les pattes posées restent ainsi à leur place dans le monde
    const toW = p0 => { const p = sqM(kit.sq, p0); return [kit.x + s * (cy * p[0] + sy * p[2]), kit.y + s * p[1], kit.z + s * (-sy * p[0] + cy * p[2])]; };
    const toM = w => { const dx = w[0] - kit.x, dz = w[2] - kit.z; return unsqM(kit.sq, [is * (cy * dx - sy * dz), is * (w[1] - kit.y), is * (sy * dx + cy * dz)]); };

    /* ---- 1. colonne, cou, tête ---- */
    // bow : tête baissée vers le sol (pour attraper quelque chose dans la gueule) : l'avant du corps descend, le cou et la tête plongent
    const bow = opt.bow || 0, BW = opt.bowSpec || BOW, hA = opt.headAdd || [0, 0, 0];
    const pitch = b.pitch + SIT.pitch * sp.down + SIT.chest * sp.chest - BW.pitch * bow + REAR_PITCH * rear;
    const Rr = m3mul(rotY(b.yaw), m3mul(rotZ(pitch), rotX(b.roll + kit.lean)));
    const hipX = (LEGS[2].J[0][0] + LEGS[3].J[0][0]) / 2, hipY = LEGS[2].J[0][1];
    let piv = [lerp(SPINE.PIVOT[0], SPINE.SHOULDER[0], sp.down), lerp(SPINE.PIVOT[1], SPINE.SHOULDER[1], sp.down), 0];
    piv = [lerp(piv[0], hipX, rear), lerp(piv[1], hipY, rear), 0];
    put(ROOT, m4pivot(Rr, piv, [0, b.y + SIT.drop * sp.down + SIT.rise * sp.chest - BW.drop * bow, 0]));
    const fa = b.flex * 0.22;                                   // dos arrondi (> 0) ou creusé (< 0)
    const thA = -0.45 * fa, luA = 0.5 * fa + SIT.lumbar * sp.down, peA = 0.5 * fa + SIT.pelvis * sp.down;
    put(THORAX, m4mul(G[ROOT], m4pivot(rotZ(thA), SPINE.L0)));
    put(LUMBAR, m4mul(G[ROOT], m4pivot(m3mul(rotY(0.45 * wig), rotZ(luA)), SPINE.L0)));
    put(PELVIS, m4mul(G[LUMBAR], m4pivot(m3mul(rotY(0.65 * wig), rotZ(peA)), SPINE.L1)));
    const neckA = lerp(clamp(0.46 * b.pitch + 0.03 * b.flex, -0.28, 0.28), 0, sp.down) + SIT.neck * sp.chest - BW.neck * bow - 0.45 * rear + (opt.neckAdd || 0);
    // le cou plie en deux endroits : au garrot (60 %) et au milieu (40 %), ce qui l'arrondit quand il baisse la tête
    put(NECK, m4mul(G[THORAX], m4pivot(rotZ(0.6 * neckA), NECK_A)));
    const n2 = m4mul(G[NECK], m4pivot(rotZ(0.4 * neckA), NECK_M));
    const hg = m3mul(rotY(gait.head.yaw + hA[2]), m3mul(rotZ(gait.head.pitch + SIT.head * sp.chest - BW.head * bow - 0.35 * rear + hA[0]), rotX(gait.head.roll + hA[1])));
    let lookRot = opt.lookRot || I3;
    if (opt.lookAt && opt.headF) {
      // la tête se tourne vers un point : direction exprimée dans le repère du cou, rotation limitée
      const hp = m4pt(n2, HEAD_PIVOT), d = vnorm(vsub(opt.lookAt, hp));
      const Rh = m3mul(rotOf(n2), hg), dl = m3v(m3t(Rh), d[0], d[1], d[2]), hf = opt.headF;
      const c = clamp(vdot(hf, dl), -1, 1), lim = 0.95, a = Math.acos(c);
      let g = dl;
      if (a > lim) { const pp = vnorm(vsub(dl, vscale(hf, c))); g = vadd(vscale(hf, Math.cos(lim)), vscale(pp, Math.sin(lim))); }
      const w = opt.lookW ?? 1;
      lookRot = rotFromTo(hf, vnorm(vadd(vscale(hf, 1 - w), vscale(g, w))));
    }
    // le haut du cou prend 30 % de la rotation de la tête (regarder de côté, pencher la tête) : le cou tourne avec elle
    const Hf = m3mul(hg, lookRot), Q = partialRot(Hf, 0.3);
    put(NECK2, m4mul(G[NECK], m4pivot(m3mul(rotZ(0.4 * neckA), Q), NECK_M)));
    put(HEAD, m4mul(G[NECK2], m4pivot(m3mul(m3t(Q), Hf), HEAD_PIVOT)));

    /* ---- 1 bis. mâchoire et oreilles ---- */
    // mâchoire : ouverte de opt.jaw radians (mâcher, tenir la balle), toujours en douceur
    jawS += ((opt.jaw || 0) - jawS) * (1 - Math.exp(-dt * 18));
    put(JAW, m4mul(G[HEAD], m4pivot(rotAxis(JAW_AX, -jawS), JAW_P)));
    // oreilles : couchées en arrière à la course et en vol, dressées vers l'avant quand il guette (jeu, élan),
    // un peu écartées quand il mange ; au repos, de temps en temps, l'une frémit ou pivote vers un bruit
    const fast = clamp(gait.g || 0, 0, 1) * gait.moving, alert = clamp(Math.abs(wig) * 10 + rear + (opt.alert || 0), 0, 1);
    const eo = opt.ears || null, still = 1 - gait.moving;
    if (opt.anim) {
      twitch.t -= dt; twitch.age += dt;
      if (twitch.t <= 0) { twitch.side = Math.random() < 0.5 ? 0 : 1; twitch.age = 0; twitch.t = 2.5 + Math.random() * 4.5; twitch.k = Math.random() < 0.35 ? 2 : 1; }
    }
    // mouvement de la tête dans le monde : accélération (repère de l'animal) et vitesse de rotation (lacet, roulis)
    const hp = toW(m4pt(G[HEAD], HEAD_PIVOT)), hR = rotOf(G[HEAD]);
    const hYaw = Math.atan2(-hR[6], hR[0]) + kit.yaw, hRoll = Math.atan2(hR[7], hR[4]);
    let acc = [0, 0, 0];
    if (headMot.p && dt > 1e-4) {
      const v = [(hp[0] - headMot.p[0]) / dt, (hp[1] - headMot.p[1]) / dt, (hp[2] - headMot.p[2]) / dt];
      const aw = [(v[0] - headMot.v[0]) / dt, (v[1] - headMot.v[1]) / dt, (v[2] - headMot.v[2]) / dt];
      acc = [cy * aw[0] - sy * aw[2], aw[1], sy * aw[0] + cy * aw[2]].map(a => clamp(a, -1500, 1500));
      const dy = Math.atan2(Math.sin(hYaw - headMot.yaw), Math.cos(hYaw - headMot.yaw));
      headMot.wy += (clamp(dy / dt, -12, 12) - headMot.wy) * 0.5; headMot.wr += (clamp((hRoll - headMot.roll) / dt, -20, 20) - headMot.wr) * 0.5;
      headMot.v = v;
    }
    headMot.p = hp; headMot.yaw = hYaw; headMot.roll = hRoll;
    for (let e = 0; e < 2; e++) {
      const E = EARS[e], st = ears[e];
      const drift = opt.anim ? (0.10 * Math.sin(time * 0.37 + e * 2.1) + 0.04 * Math.sin(time * 1.13 + e * 4.0)) * still : 0;
      const tg = {
        back: 0.38 * fast + 0.3 * kit.air - 0.16 * alert + 0.08 * bow + (eo ? eo.back || 0 : 0),
        out: 0.1 * fast + 0.18 * bow + (eo ? eo.out || 0 : 0),
        turn: drift - 0.18 * alert + (eo ? eo.turn || 0 : 0),
      };
      // forces d'inertie : la tête accélère vers le haut, l'oreille plie vers l'arrière et s'écarte ; elle tourne, l'oreille traîne
      const I = ES.inertia * ES.k / 1000;
      const f = {
        back: clamp(I * (0.10 * acc[1] + 0.06 * acc[0]), -40 * I, 40 * I),
        out: clamp(I * (0.12 * acc[1] + 0.08 * E.s * acc[2] - 20 * E.s * headMot.wr), -90 * I, 90 * I),
        turn: clamp(I * (-45 * E.s * headMot.wy), -60 * I, 60 * I),
      };
      const n = dt > 0.02 ? Math.ceil(dt / 0.02) : 1, h = dt / n, c = 2 * ES.zeta * Math.sqrt(ES.k);
      for (const k of ['back', 'out', 'turn']) {
        const vk = 'v' + k;
        for (let i = 0; i < n; i++) { st[vk] += h * (ES.k * (tg[k] - st[k]) - c * st[vk] + f[k]); st[k] += h * st[vk]; }
        st[k] = clamp(st[k], -0.9, 1.3);
      }
      // frémissement : un aller-retour très vif du pavillon (deux de suite, parfois)
      let tw = 0;
      if (twitch.side === e && twitch.age < 0.3 * (twitch.k || 1)) tw = Math.sin(Math.PI * ((twitch.age / 0.3) % 1)) * still;
      const R = m3mul(rotAxis(E.back, st.back + 0.22 * tw), m3mul(rotAxis(E.out, st.out), rotAxis(E.swivel, -(st.turn + 0.5 * tw))));
      put(EAR0 + e, m4mul(G[HEAD], m4pivot(R, E.P)));
    }

    /* ---- 2. contact avec le sol : on remonte tout le corps si un point du tronc passe dessous ---- */
    let minY = 1e9;
    for (let s = 0; s < cN; s++) {
      const p = [cPos[s * 3], cPos[s * 3 + 1], cPos[s * 3 + 2]];
      let y = 0;
      for (let k = 0; k < 4; k++) { const w = cW[s * 4 + k]; if (w) y += w * m4pt(G[cIdx[s * 4 + k]], p)[1]; }
      if (y < minY) minY = y;
    }
    const up = Math.max(0, CLEAR - minY);
    if (up > 0) for (const i of [ROOT, THORAX, LUMBAR, PELVIS, NECK, NECK2, HEAD, JAW, EAR0, EAR0 + 1]) lift(i, up);

    /* ---- 3. pattes ---- */
    busy = false;
    const stepping = feet.some(f => f.step > 0);
    const rootPitch = [pitch + thA, pitch + luA + peA];
    for (let i = 0; i < 4; i++) {
      const L = legs[i], f = feet[i], gf = gait.feet[i], J = L.J;
      let rootM = G[L.root];
      // place visée au sol (repère du chaton)
      const t = [J[3][0] + gf.dx, J[3][1] + gf.dy, J[3][2] + gf.dz];
      let sitMove = false;
      if (L.front) {
        if (!gf.free) t[2] = lerp(t[2], L.side * SIT.frontZ, sp.paws);     // free : patte levée (jeu), elle va où on la vise
        sitMove = sp.paws > 0.001 && sp.paws < 0.999 && !gf.free;
      } else {
        const hip = m4pt(rootM, J[0]);
        t[0] = lerp(t[0], hip[0] + SIT.hindAhead, sp.step);
        if (sp.step > 0.001 && sp.step < 0.999) { t[1] += 0.9 * Math.sin(Math.PI * sp.step); sitMove = true; }
      }
      const planted = gf.planted > 0.5 && kit.ground && kit.air < 0.5 && !sitMove;
      if (planted && f.step === 0) {
        if (!f.locked) { f.lw = toW([t[0] + f.off[0], 0, t[2] + f.off[2]]); f.locked = true; }
        const m = toM(f.lw); let ox = m[0] - t[0], oz = m[2] - t[2];
        const d = Math.hypot(ox, oz);
        if (d > MAX_SLIP) { ox *= MAX_SLIP / d; oz *= MAX_SLIP / d; f.lw = toW([t[0] + ox, 0, t[2] + oz]); }
        f.off = [ox, 0, oz];
        // à l'arrêt, une patte restée écartée se replace d'un petit pas
        if (gait.moving < 0.05 && !stepping && d > 0.35) { f.step = 1e-4; f.from = f.off.slice(); f.locked = false; }
      } else if (f.step === 0) {
        f.locked = false;
        const k = Math.exp(-dt * 14); f.off = [f.off[0] * k, 0, f.off[2] * k];
      }
      let stepLift = 0;
      if (f.step > 0) {
        f.step = Math.min(1, f.step + dt / STEP_TIME);
        const u = smoother(f.step);
        f.off = [f.from[0] * (1 - u), 0, f.from[2] * (1 - u)];
        stepLift = 1.1 * Math.sin(Math.PI * f.step);
        if (f.step >= 1) { f.step = 0; f.locked = false; }
        busy = true;
      }
      if (Math.hypot(f.off[0], f.off[2]) > 0.35 && gait.moving < 0.05) busy = true;
      const tm = [t[0] + f.off[0], t[1] + stepLift, t[2] + f.off[2]];
      // dans le repère du thorax ou du bassin, puis mélange avec la pose en vol
      const inv = m4invRigid(rootM);
      let tl = m4pt(inv, tm);
      const ga = gait.air[i], a = kit.air;
      tl = [lerp(tl[0], J[3][0] + ga.dx, a), lerp(tl[1], J[3][1] + ga.dy, a), lerp(tl[2], J[3][2] + ga.dz, a)];
      const curl = lerp(gf.curl, ga.curl, a), wrist = lerp(gf.wrist, ga.wrist, a);
      let scapA = 0;
      if (L.front) {
        // l'omoplate prend 55 % du balancement : l'épaule avance avec la patte au lieu de s'étirer
        const tp = L.top, aim = Math.atan2(tl[1] - tp[1], tl[0] - tp[0]) - Math.atan2(J[3][1] - tp[1], J[3][0] - tp[0]);
        scapA = clamp(0.55 * aim, -0.45, 0.45);
        const Sl = m4pivot(rotZ(scapA), tp);
        tl = m4pt(m4invRigid(Sl), tl);
        rootM = m4mul(rootM, Sl);
        put(SCAP0 + i, rootM);
      }
      // écart sur le côté : la patte entière pivote autour de l'axe avant-arrière de la hanche
      const H = J[0], dx = tl[0] - H[0], dy = tl[1] - H[1], dz = tl[2] - J[3][2];
      const abM = gf.abMax || 0.45, ab = clamp(Math.atan2(-dz, -dy), -abM, abM), ca = Math.cos(ab), sa = Math.sin(ab);   // abMax : patte levée de côté (le chien contre l'arbre)
      const py = dy * ca + dz * sa;
      const s = solveLeg(L.ik, H, [H[0] + dx, H[1] + py], wrist, 0.8);
      const Mab = m4mul(rootM, m4pivot(rotX(ab), H));
      const toe = L.ik.r[3] - (rootPitch[L.front ? 0 : 1] + scapA) * (1 - a) - curl;
      const q = [s.angles[0], s.angles[1], s.angles[2], toe];
      for (let k = 0; k < 4; k++) {
        const h = J[k], n = s.joints[k];
        put(legBone(i, k), m4mul(Mab, m4pivot(rotZ(q[k] - L.ik.r[k]), h, [n[0] - h[0], n[1] - h[1], 0])));
      }
    }

    /* ---- 4. queue ---- */
    // Ondulation libre, puis, assis, chaque segment est orienté vers une courbe posée au sol
    // qui contourne la patte arrière et revient vers l'avant.
    const T = gait.tail, P = G[PELVIS];
    if (opt.anim) wagPh += dt * 3.2 * (T.freq || 1);
    const base = m4pt(P, TJ[0]), path = T.wrap > 0.001 && spec.tailSit === 'wrap' ? tailPath(base, T.tip) : null;
    let prevR = I3, parent = P;
    for (let k = 0; k < TAIL_N; k++) {
      const tt = (k + 1) / TAIL_N;
      const tb = T.base ?? 0.18;                               // part du relevé portée par la base de la queue
      const za = -T.lift * (tb + (1 - tb) * tt)
        + (opt.anim ? 0.09 * (0.3 + 0.7 * tt) * Math.sin(opt.tailPhase * 0.58 - tt * 1.35) : 0);
      // chien : la phase du remuement s'accumule, pour que la cadence puisse changer sans à-coup
      const ph = spec.wag ? wagPh : opt.tailPhase * (T.freq || 1);
      const ya = (opt.anim ? T.sway * Math.sin(ph - tt * 2.15) * (0.22 + 0.78 * tt) : 0)
        + T.flick * (0.18 * tt + 0.82 * tt * tt);
      // le balancement se fait de côté, autour d'un axe perpendiculaire au segment au repos, avant le relevé :
      // ainsi la queue remue toujours de côté, même relevée très haut
      const R = spec.wag ? m3mul(rotZ(za), rotAxis(WAG[k], ya)) : m3mul(rotY(ya), rotZ(za));
      let M = m4mul(parent, m4pivot(m3mul(m3t(prevR), R), TJ[k]));
      const hd = m4pt(M, TJ[k]);
      if (path) {                                              // visée vers la courbe au sol
        const v = vnorm(vsub(m4pt(M, TJ[k + 1]), hd)), w = vnorm(vsub(path[k + 1], hd));
        const ax = vcross(v, w), sn = Math.hypot(ax[0], ax[1], ax[2]);
        if (sn > 1e-6) M = m4mul(m4pivot(rotAxis(vscale(ax, 1 / sn), Math.atan2(sn, vdot(v, w)) * T.wrap), hd), M);
      }
      // la queue glisse sur le sol au lieu de le traverser
      const en = m4pt(M, TJ[k + 1]), r = TR[k + 1] + 0.25;
      if (en[1] < r) {
        const v = vsub(en, hd), l = Math.hypot(v[0], v[1], v[2]), hz = Math.hypot(v[0], v[2]) || 1e-6;
        const ty = clamp(r - hd[1], -l * 0.98, l * 0.98), hr = Math.sqrt(l * l - ty * ty);
        const nv = [v[0] / hz * hr, ty, v[2] / hz * hr];
        M = m4mul(m4pivot(rotFromTo(vnorm(v), vnorm(nv)), hd), M);
      }
      put(TAIL0 + k, M);
      // la rotation réellement obtenue (après visée et correction) sert de référence au segment suivant
      parent = M;
      prevR = m3mul(m3t(rotOf(P)), rotOf(M));
    }

    const breath = opt.anim ? lerp(0.55, 0.4, sp.down) * Math.sin(time * lerp(2.3, 1.5, sp.down)) : 0;
    return { bones, head: G[HEAD], breath, busy, up };
  }
  return { update, get busy() { return busy; } };
}
// Courbe de la queue assise : elle descend de la base jusqu'au sol, puis fait un arc autour de la patte arrière du côté -z
// (celui que montre la caméra au départ).
// Renvoie la position visée pour chaque articulation, espacées de la longueur de chaque segment.
function tailPathOf(base, tip, TR, TAIL_SEG, tp) {
  const R = tp.R, RZ = tp.RZ, C = [base[0] + tp.cx, 0, tp.cz], y = TR[3] + 0.3;
  const a0 = Math.PI * 0.85, g0 = [C[0] + R * Math.cos(a0), y, C[2] + RZ * Math.sin(a0)];
  const drop = Math.hypot(g0[0] - base[0], g0[1] - base[1], g0[2] - base[2]);
  const pts = [base];
  let s = 0;
  for (let k = 0; k < TAIL_N; k++) {
    s += TAIL_SEG[k];
    if (s <= drop) { const u = s / drop; pts.push([base[0] + (g0[0] - base[0]) * u, base[1] + (g0[1] - base[1]) * u, base[2] + (g0[2] - base[2]) * u]); continue; }
    const t = (s - drop) / R, q = s / (drop + R * 2.2);
    const a = a0 - t + tip * q * q, yy = TR[k + 1] + 0.3;
    pts.push([C[0] + R * Math.cos(a), yy, C[2] + RZ * Math.sin(a)]);
  }
  return pts;
}
// partie rotation d'une matrice 4x4 (colonnes) en 3x3 par lignes
const rotOf = M => [M[0], M[4], M[8], M[1], M[5], M[9], M[2], M[6], M[10]];

export { createAnimator, CAT_SPEC };
