// Animations de l'humain, calculées à chaque image à partir du squelette seul (skeleton.js) :
// repos (respiration, transfert du poids d'une jambe sur l'autre), marche, course, saut, accroupi (touche F),
// s'asseoir dans un fauteuil (o.seat) et tendre la main droite vers un point (o.handR : la canne à pompon, le lancer de balle).
// Rien ici ne dépend de la forme du corps : un autre maillage branché sur les mêmes os bougera de la même façon.
//
// 1. Le bassin et la colonne suivent l'allure (balancement, rotation, roulis, inclinaison).
// 2. Chaque pied a sa place au sol, gardée immobile dans le monde tant qu'il est en appui ; pendant le pas,
//    il vole vers sa prochaine place. Le pied se déroule : attaque du talon, pied à plat, talon levé sur la pointe.
// 3. Les jambes sont posées par cinématique inverse (deux os, genou dirigé vers l'avant du pied) ;
//    le bassin descend juste ce qu'il faut pour que chaque pied d'appui reste atteignable.
// 4. Les bras balancent à l'opposé des jambes ; la tête regarde ce qu'on lui montre (le chat, en général).
//
// Convention des os : au repos, chaque os a la même orientation que le modèle (repères alignés).
// G[i] : rotation de l'os i (repère du modèle), P[i] : position de son articulation ; la matrice de peau vaut
// T(P[i]) · G[i] · T(-repos[i]). Les membres sont posés par directions (pas par angles relatifs au repos),
// ce qui permettra d'animer un modèle dont la pose de repos est différente (pose « T » par exemple).
import { clamp, lerp, sstep, vnorm, vcross, vdot, vadd, vsub, vscale, rotX, rotY, rotZ, m3mul, m3v, m3t, rotAxis, m4fromR } from '../../moteur/maths.js?v=3a843b11ee';

const TAU = Math.PI * 2;
const sat = x => clamp(x, 0, 1);
const smoother = x => x * x * x * (x * (x * 6 - 15) + 10);
const frac = x => x - Math.floor(x);
const X = [1, 0, 0], Y = [0, 1, 0];
const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

// rotation qui amène l'axe a0 sur a1, la torsion étant fixée par les repères b0 et b1 (rendus perpendiculaires à l'axe)
function frameRot(a0, b0, a1, b1) {
  const x0 = vnorm(a0), z0 = vnorm(vcross(x0, b0)), y0 = vcross(z0, x0);
  const x1 = vnorm(a1), z1 = vnorm(vcross(x1, b1)), y1 = vcross(z1, x1);
  const R = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = x1[i] * x0[j] + y1[i] * y0[j] + z1[i] * z0[j];
  return R;
}
// une fraction t d'une rotation (axe et angle)
function partial(Rm, t) {
  const c = clamp((Rm[0] + Rm[4] + Rm[8] - 1) / 2, -1, 1), a = Math.acos(c);
  if (a < 1e-5) return I3;
  const s = 2 * Math.sin(a), ax = [(Rm[7] - Rm[5]) / s, (Rm[2] - Rm[6]) / s, (Rm[3] - Rm[1]) / s];
  return rotAxis(vnorm(ax), a * t);
}
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// Doigts : angles de flexion des trois phalanges (radians), au repos (un peu repliés, l'auriculaire un peu plus),
// le poing serré sur un manche (la canne, la pelle), la main ouverte (caresser le chat) ; le pouce a les siens,
// plus une rotation qui l'amène devant la paume quand la main se ferme (opposition).
const FINGER_POSE = { rest: [0.16, 0.26, 0.16], grip: [1.3, 1.5, 0.95], open: [-0.12, 0.02, 0.02] };
const THUMB_POSE = { rest: [0.08, 0.14, 0.1], grip: [0.35, 0.55, 0.5], open: [-0.12, 0, 0], opp: [0.1, 0.75, 0] };

function createMotion(skel, spec) {
  const { NB, B, H } = skel;
  // axes de flexion des doigts, au repos : chaque phalange plie vers la paume
  const digitsOf = S => {
    if (!S.digits || !S.digits.length) return [];
    const hu = vnorm(vsub(S.handEnd, H[S.hand])), hv = vnorm(vsub(X, vscale(hu, hu[0])));
    let hw = vcross(hu, hv); if (hw[2] * S.s > 0) hw = vscale(hw, -1);         // vers la paume (vers le corps)
    const opp = vnorm(vcross(hv, hw));
    return S.digits.map(b => ({ b, axis: vnorm(vcross(vnorm(vsub(H[b[1]], H[b[0]])), hw)), opp }));
  };
  const bones = new Float32Array(NB * 16);
  const G = new Array(NB).fill(I3), P = H.map(p => p.slice());
  const sides = [skel.L, skel.R].map((S, k) => {
    const ua = vsub(H[S.fore], H[S.arm]), fa = vsub(H[S.hand], H[S.fore]), hd = vsub(S.handEnd, H[S.hand]);
    const palm = vnorm([0, -0.38, -0.92 * S.s]);                         // la paume regarde la cuisse
    return {
      ...S, off: k === 0 ? 0 : 0.5,
      ua, fa, elbowAxis: vnorm(vcross(vnorm(ua), X)), wristAxis: vnorm(vcross(vnorm(hd), palm)),
      pitchAxis: vnorm(vcross(S.footDir, Y)),                                // axe de flexion de la cheville (lever la pointe > 0)
      pole: vnorm([S.footDir[0], 0, S.footDir[2] + S.s * 0.08]),            // direction du genou au repos (vers l'avant du pied)
      heelC: vsub(S.heel, H[S.foot]), ballC: vsub(S.ball, H[S.foot]),
      dig: digitsOf(S),
    };
  });
  // au repos, les pieds sous les hanches (à peine rentrés) : sinon les jambes s'ouvrent en A, genoux écartés
  const stZ = S => S.s * 4.4;
  const fingerS = sides.map(() => ({ grip: 0, open: 0 }));
  // état des pieds : appui (place gardée dans le monde), pas (vol vers la prochaine place) ou saut
  const feet = sides.map(S => ({ S, mode: 'init', w: [0, 0], yaw: 0, t0: 0, len: 1, from: [0, 0], fromYaw: 0, beta: 0, q: 0, u: 0, h: 0 }));
  let phase = 0, clock = 0, stopped = true, walkYs = 0, dropS = 0, urgS = 0;
  const look = { yaw: 0, pitch: 0 };
  const out = { bones, G, P, feet, busy: false };

  const put = i => {
    const R = G[i], p = P[i], h = H[i], q = m3v(R, h[0], h[1], h[2]);
    bones.set(m4fromR(R, [p[0] - q[0], p[1] - q[1], p[2] - q[2]]), i * 16);
  };
  // os enfant posé par rapport à son parent (rotation locale L, repères alignés au repos)
  const fk = (i, p, L) => {
    const Rp = G[p], d = vsub(H[i], H[p]);
    P[i] = vadd(P[p], m3v(Rp, d[0], d[1], d[2])); G[i] = L ? m3mul(Rp, L) : Rp;
  };
  const headOf = (i, p) => { const d = vsub(H[i], H[p]); return vadd(P[p], m3v(G[p], d[0], d[1], d[2])); };
  // bras posé par cinématique inverse : la main (poignet) va au point T du repère du modèle, le coude vers le bas et l'extérieur
  const reach = (Sd, T, pole) => {
    const Sh = P[Sd.arm], L1 = Math.hypot(...Sd.ua), L2 = Math.hypot(...Sd.fa);
    let D = vsub(T, Sh), dl = Math.hypot(...D);
    const d = clamp(dl, Math.abs(L1 - L2) + 0.5, (L1 + L2) * 0.985);
    const rest = Math.acos(clamp(vdot(Sd.ua, Sd.fa) / (L1 * L2), -1, 1));
    const bendA = Math.PI - Math.acos(clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1));
    const el = Math.max(0, bendA - rest), Re = rotAxis(Sd.elbowAxis, el);
    const hl = vadd(Sd.ua, m3v(Re, ...Sd.fa));                         // la main au repos du bras, coude plié
    const pl = vsub(Sd.ua, vscale(vnorm(hl), vdot(Sd.ua, vnorm(hl))));   // où pointe le coude, dans ce même repère
    const pw = pole || [-0.45, -1, 0.55 * Sd.s];
    G[Sd.arm] = frameRot(hl, pl, D, pw);
    fk(Sd.fore, Sd.arm, Re);
    fk(Sd.hand, Sd.fore, rotAxis(Sd.wristAxis, 0.25));
  };

  // kit : état de la physique (position, cap, vitesse, saut, accroupi) ; o.lookAt : point du monde à regarder (ou null) ;
  // o.seat : { k : 0 debout → 1 assis, h : hauteur de l'assise, move : 0 → 1 → 0 pendant qu'il s'assoit ou se relève } ;
  // o.handR : point du repère du modèle que la main droite doit atteindre (bras posé par cinématique inverse) ;
  // o.gripR : 0 à 1, la main droite se referme sur ce qu'elle tient ; o.handL, o.handPoleL, o.gripL : de même pour la main gauche
  function update(kit, dt, o = {}) {
    clock += dt;
    const seatO = o.seat, sk = seatO ? smoother(sat(seatO.k)) : 0, sMove = seatO ? (seatO.move || 0) : 0;
    const cy = Math.cos(kit.yaw), sy = Math.sin(kit.yaw);
    const toWx = (x, z) => [kit.x + cy * x + sy * z, kit.z - sy * x + cy * z];
    const toMx = (wx, wz) => { const dx = wx - kit.x, dz = wz - kit.z; return [cy * dx - sy * dz, sy * dx + cy * dz]; };
    const v = kit.speed, walk = spec.walk, run = spec.run;

    /* ---- allure : cadence, longueur du pas, part d'appui ---- */
    const g = smoother(sat((v - walk * 1.15) / (run * 0.75 - walk * 1.15)));
    const m = sat(v / (walk * 0.3)) * (1 - kit.sit);
    const f = lerp(0.62 + 0.30 * v / walk, 1.30 + 0.10 * v / run, g);   // pas par seconde (un cycle = deux pas)
    let S = v / f;                                                        // distance parcourue pendant un cycle
    const duty = lerp(0.60, 0.36, g);
    const lift = lerp(lerp(2.0, 4.8, sat(S / 60)), 12.5, g);               // hauteur du pas : le talon monte franchement derrière (genou plié vers 55° en marchant, comme un vrai pas)
    // en marchant, chaque pied se pose sous sa hanche, à peine rentré (environ 15 cm entre les deux) : sur une seule ligne,
    // vu de dos, on aurait une démarche de mannequin ; en courant, ils se rapprochent un peu
    const track = lerp(3.9, 2.8, g);
    const air = kit.air, grounded = kit.ground && air < 0.5;

    // les pieds sont-ils loin de leur place de repos ? (après un arrêt, un demi-tour, une poussée du chien…)
    let needStep = false, swinging = false;
    for (const F of feet) {
      if (F.mode === 'swing') swinging = true;
      if (F.mode !== 'stance') continue;
      const mp = toMx(F.w[0], F.w[1]), r = H[F.S.foot];
      if (Math.hypot(mp[0] - r[0], mp[1] - stZ(F.S)) > 3.2 || Math.abs(Math.atan2(Math.sin(F.yaw - kit.yaw), Math.cos(F.yaw - kit.yaw))) > 0.4) needStep = true;
    }
    // départ : le pied le plus en arrière fait un premier pas court, l'autre est déjà à mi-appui
    if (v > 0.5 && stopped && grounded) {
      const back = feet.map(F => { const mp = toMx(F.w[0], F.w[1]); return mp[0] - H[F.S.foot][0]; });
      const k = back[0] <= back[1] ? 0 : 1;
      phase = Math.floor(phase) + 1 + frac(0.8 - sides[k].off);
      stopped = false;
    }
    // pied à la traîne : dans un virage serré ou un demi-tour, le corps part ailleurs pendant que le pied d'appui reste
    // loin derrière (ou passe de l'autre côté du corps, jambes croisées) ; on fait alors de petits pas rapides,
    // comme on le fait d'instinct pour ne pas perdre l'équilibre : la cadence monte, le pas raccourcit
    let urg = 0;
    for (const F of feet) {
      if (F.mode !== 'stance' || F.late || !grounded) continue;
      const mp = toMx(F.w[0], F.w[1]), r = H[F.S.foot], ex = mp[0] - r[0], ez = mp[1] - lerp(stZ(F.S), F.S.s * track, m);
      const rel = Math.abs(Math.atan2(Math.sin(F.yaw - kit.yaw), Math.cos(F.yaw - kit.yaw)));
      urg = Math.max(urg, sat((Math.hypot(ex, ez) - duty * S / 2 - 6) / 10), sat((-F.S.s * mp[1] + 1) / 4), sat((rel - 0.45) / 0.6));
    }
    urgS = Math.max(urg, urgS * Math.exp(-dt * 5));
    const fe = f * (1 + 1.4 * urgS);
    S = v / fe;
    if (v > 0.5) phase += fe * dt;
    else if (grounded && (needStep || swinging) && kit.sit < 0.05 && sk < 0.02) phase += dt * (1.5 + 2 * urgS);
    out.busy = swinging || needStep;
    if (v <= 0.5 && !swinging) stopped = true;
    const ph = frac(phase);

    /* ---- pieds ---- */
    for (const F of feet) {
      const Sd = F.S, r = H[Sd.foot];
      // placé ailleurs d'un coup (téléporté) : le pied se replace sous la hanche au lieu de traverser la scène en un pas
      if ((F.mode === 'stance' || F.mode === 'swing') && F.cur) { const mp = toMx(F.cur[0], F.cur[1]); if (Math.hypot(mp[0] - r[0], mp[1] - stZ(Sd)) > 70) F.mode = 'init'; }
      if (F.mode === 'init' || !grounded) {
        if (F.mode === 'init' || F.mode !== 'air') { const w = toWx(r[0], stZ(Sd)); F.w = w; F.yaw = kit.yaw; }
        F.mode = grounded ? 'stance' : 'air';
        F.cur = F.w; F.curYaw = kit.yaw;
      } else if (F.mode === 'air') {                                     // réception : le pied se pose là où il est
        const w = toWx(r[0] + (F.ax || 0), stZ(Sd)); F.w = w; F.yaw = kit.yaw; F.mode = 'stance';
      }
      const q = frac(phase + Sd.off);
      // pied resté au sol au-delà de la fin de son appui (l'autre pied n'avait pas fini son pas) : il est « en retard »,
      // il ne porte plus le corps et partira dès que possible
      // (un pied qui vient de se poser, en fin de cycle, après un pas de rattrapage, n'est pas en retard : son appui commence)
      if (F.mode === 'stance' && v > 0.5 && F.q > 0.8 && q < 0.2 && phase - (F.land ?? -1e9) > 0.25) F.late = true;
      if (F.mode !== 'stance') F.late = false;
      F.q = q;
      const other = feet[F === feet[0] ? 1 : 0];
      // place visée pour la fin du pas : là où sera le corps, un demi-appui devant la hanche
      const target = () => {
        const rest = F.mode === 'swing' ? Math.max(0, F.t0 + F.len - phase) : 1 - q;
        const ahead = rest * S + duty * S / 2 - lerp(4.5, 1.8, g) * m;
        const w = toWx(r[0], lerp(stZ(Sd), Sd.s * track, m));
        return [w[0] + kit.dx * ahead, w[1] + kit.dz * ahead];
      };
      if (F.block && q < duty * 0.5) F.block = false;
      if (F.mode === 'stance' && !F.block && q >= duty && q < 0.985 && (other.mode !== 'swing' || g > 0.5) && (v > 0.5 || needStep)) {
        F.mode = 'swing'; F.t0 = phase; F.len = Math.max(0.05, 1 - q); F.from = F.w.slice(); F.fromYaw = F.yaw;
      }
      // pas de rattrapage : dans un virage serré, le pied d'appui finit loin sous le côté du corps ;
      // il repart aussitôt (comme on le fait d'instinct pour ne pas perdre l'équilibre), et le cycle reprend ensuite
      if (F.late && F.mode === 'stance' && other.mode === 'stance' && grounded) {
        F.mode = 'swing'; F.t0 = phase; F.len = clamp(duty - q, 0.25, 0.4); F.from = F.w.slice(); F.fromYaw = F.yaw; F.block = true; F.late = false;
      }
      if (F.mode === 'stance' && grounded && v > 0.5) {
        const mp = toMx(F.w[0], F.w[1]), ex = mp[0] - r[0], ez = mp[1] - lerp(stZ(Sd), Sd.s * track, m);
        const half = duty * S / 2, xe = half * (1 - 2 * q / duty);
        // loin de sa place (quelle que soit la phase), ou de l'autre côté du corps : il faut un pas de rattrapage
        const far = Math.hypot(ex, ez) > half + 10 || -Sd.s * mp[1] > 2.5;
        if (far || ((q < duty || F.late) && (Math.abs(ez) > 7 + 0.04 * S || Math.abs(ex - xe) > 8 + 0.12 * S))) {
          if (other.mode === 'stance') {
            F.mode = 'swing'; F.t0 = phase; F.len = clamp(1 - q, 0.28, 0.42); F.from = F.w.slice(); F.fromYaw = F.yaw; F.block = q + F.len < 0.985;
          } else if (other.mode === 'swing') {
            // l'autre pied est en l'air : il se pose plus tôt (sans à-coup, sa progression continue), pour libérer celui-ci
            const u0 = sat((phase - other.t0) / other.len), left = (1 - u0) * other.len;
            if (left > 0.09 && u0 < 1) { const nl = 0.09 / (1 - u0); other.len = nl; other.t0 = phase - u0 * nl; }
          }
        }
      }
      if (F.mode === 'swing') {
        const u = sat((phase - F.t0) / F.len), tg = target();
        F.u = u;
        if (u >= 1) { F.mode = 'stance'; F.w = tg; F.yaw = kit.yaw; F.h = 0; F.land = phase; }
        else {
          // le pied part en avant dès le décollement et se pose en douceur (vitesse nulle au contact)
          const e = Math.min(1, smoother(u) + lerp(0.4, 0, g) * u * (1 - u) * (1 - u));
          F.cur = [lerp(F.from[0], tg[0], e), lerp(F.from[1], tg[1], e)];
          // la jambe qui passe contourne le pied d'appui (dans les virages, sans cela les chevilles se croiseraient)
          if (other.mode === 'stance') {
            const ox = F.cur[0] - other.cur[0], oz = F.cur[1] - other.cur[1], lat = ox * sy + oz * cy, gap = 4.2 - Math.abs(lat) * 0.6 - Math.hypot(ox, oz) * 0.4;
            if (gap > 0) { const k = gap * Math.sin(Math.PI * u) * Sd.s; F.cur = [F.cur[0] + sy * k, F.cur[1] + cy * k]; }
          }
          let dyaw = Math.atan2(Math.sin(kit.yaw - F.fromYaw), Math.cos(kit.yaw - F.fromYaw));
          F.curYaw = F.fromYaw + dyaw * e;
          // le talon monte d'abord (le pied quitte le sol par la pointe), puis la jambe se tend et le pied redescend en rasant le sol
          F.h = lift * lerp(u * Math.pow(1 - u, 2.2) / 0.137, Math.sin(Math.PI * Math.pow(u, 0.75)), g);
        }
      }
      if (F.mode === 'stance') {
        // virage serré : le pied d'appui pivote sur l'avant-pied au lieu de rester tordu sous un corps qui a déjà tourné
        // (au-delà d'environ 30°, la cheville et le genou ne suivraient plus et il basculerait)
        const rel = Math.atan2(Math.sin(F.yaw - kit.yaw), Math.cos(F.yaw - kit.yaw)), lim = 0.5;
        if (Math.abs(rel) > lim) {
          const ny = kit.yaw + Math.sign(rel) * lim, b = Sd.ballC;
          // pivot autour de l'avant-pied : la cheville tourne autour de la pointe posée
          const c0 = Math.cos(F.yaw), s0 = Math.sin(F.yaw), c1 = Math.cos(ny), s1 = Math.sin(ny);
          const bw = [F.w[0] + c0 * b[0] + s0 * b[2], F.w[1] - s0 * b[0] + c0 * b[2]];
          F.w = [bw[0] - (c1 * b[0] + s1 * b[2]), bw[1] - (-s1 * b[0] + c1 * b[2])];
          F.yaw = ny;
        }
        F.cur = F.w; F.curYaw = F.yaw; F.h = 0;
      }
      // déroulé du pied : > 0 la pointe se lève (attaque du talon), < 0 le talon se lève (appui sur la pointe)
      if (F.mode === 'stance') {
        const qs = sat(q / duty);
        // marche : attaque du talon pointe relevée (17°), pied à plat vers 10 % du cycle, le talon décolle à mi-appui
        // et le pied se déroule jusqu'à la pointe (55° au décollement)
        const bw = 0.30 * (1 - sstep(0, 0.17, qs)) - 0.95 * Math.pow(sat((qs - 0.52) / 0.48), 2.6);
        const br = 0.06 * (1 - sstep(0, 0.1, qs)) - 0.75 * sstep(0.35, 1.0, qs);
        F.beta = lerp(bw, br, g) * m;
      } else if (F.mode === 'swing') {
        // le pied quitte le sol pointe en bas, se remet vite à plat (la pointe ne racle pas), puis relève la pointe avant de se poser
        const bw = lerp(-0.95, 0, sstep(0.0, 0.55, F.u)) + 0.30 * sstep(0.6, 1.0, F.u), br = lerp(-0.75, 0.06, smoother(sat(F.u / 0.8)));
        F.beta = lerp(bw, br, g) * lerp(0.3, 1, m);
      } else F.beta = -0.35;
    }

    /* ---- bassin ---- */
    const idle = 1 - m, s = smoother(kit.sit), crouch = Math.max(0, kit.crouch);
    const br = Math.sin(clock * 1.35);                                    // respiration
    const sway = idle * (1 - s) * Math.sin(clock * 0.42);                 // il porte son poids d'une jambe sur l'autre
    const bobR = -2.8 + 1.6 * Math.cos(2 * TAU * (ph - (duty + 0.5) / 2));
    const pYaw = -lerp(0.075, 0.11, g) * m * Math.cos(TAU * ph);
    const pRoll = lerp(0.032, 0.025, g) * m * Math.sin(TAU * ph) + 0.022 * sway;
    const lean = -lerp(0.055, 0.17, g) * m;
    const dx = -6.5 * s;
    const dz = -lerp(0.9, 0.35, g) * m * Math.sin(TAU * ph) - 0.75 * sway;
    // assis : le bassin bascule un peu en arrière (il s'adosse) ; pendant qu'il s'assoit ou se relève, le buste part en avant
    const sLean = seatO ? (seatO.lean || 0) * sk : 0;                     // bien calé contre le dossier
    const pPitch = -0.32 * s - 0.12 * crouch + 0.3 * lean + 0.12 * sk - 0.62 * sMove + 0.09 * sLean;
    const Rh = m3mul(rotY(pYaw), m3mul(rotX(pRoll + kit.lean * 0.5), rotZ(pPitch)));

    // pieds dans le repère du modèle : cheville et orientation
    const ank = [], footR = [];
    for (const F of feet) {
      const Sd = F.S, r = H[Sd.foot];
      const mp = toMx(F.cur[0], F.cur[1]), dpsi = F.curYaw - kit.yaw;
      const Ry = rotY(dpsi), Rp = rotAxis(Sd.pitchAxis, F.beta), Rf = m3mul(Ry, Rp);
      const c = F.beta >= 0 ? Sd.heelC : Sd.ballC, rc = m3v(Rp, -c[0], -c[1], -c[2]), piv = m3v(Ry, c[0] + rc[0], c[1] + rc[1], c[2] + rc[2]);
      let a = [mp[0] + piv[0], r[1] + F.h + piv[1], mp[1] + piv[2]];
      if (F.mode === 'air' || air > 0.01) {                              // en l'air : genoux remontés, pointes tendues
        const k = F.mode === 'air' ? 1 : air;
        const ta = [r[0] + 2.5, r[1] + 9 - 4 * s, stZ(Sd)];
        a = [lerp(a[0], ta[0], k), lerp(a[1], ta[1], k), lerp(a[2], ta[2], k)];
      }
      // assis, jambes allongées : les pieds glissent vers l'avant et se croisent aux chevilles (le droit par-dessus)
      if (seatO && seatO.cross) { const c = seatO.cross * sk; a = [a[0] + 8.5 * c, a[1] + (Sd.s > 0 ? 1.6 : 0) * c, a[2] - Sd.s * 2.6 * c]; }
      ank.push(a); footR.push(Rf);
    }
    // Hauteur du bassin en marchant : elle découle de la jambe d'appui, dont le genou reste presque tendu (4°)
    // sauf à la réception, où il fléchit pour amortir (15°). Le bassin est donc au plus haut quand la jambe d'appui
    // passe à la verticale et au plus bas quand les deux pieds touchent le sol, sans à-coup quand un pied se pose :
    // le pied qui va se poser compte déjà un peu avant le contact, celui qui part s'efface pendant que son talon se lève.
    const hipAt = (Sd, y) => vadd([H[B.Hips][0] + dx, H[B.Hips][1] + y, H[B.Hips][2] + dz], m3v(Rh, ...vsub(H[Sd.up], H[B.Hips])));
    let walkY = 0;
    if (m > 0.01 && g < 0.999) {
      let acc = 1e9;
      feet.forEach((F, k) => {
        let w = 0, kn = 0.07;
        if (F.mode === 'stance') {
          const qs = sat(F.q / duty);
          w = F.late ? 0 : v > 0.5 ? 1 - sstep(0.75, 1.0, qs) : 1;
          kn = 0.07 + 0.2 * sstep(0, 0.2, qs) * (1 - sstep(0.2, 0.55, qs));
        } else if (F.mode === 'swing') { w = sstep(0.5, 1.0, F.u); kn = 0.05; }
        if (w <= 0) return;
        const Sd = F.S, hp = hipAt(Sd, 0), a = ank[k], hx = a[0] - hp[0], hz = a[2] - hp[2];
        const d2 = Sd.L1 * Sd.L1 + Sd.L2 * Sd.L2 + 2 * Sd.L1 * Sd.L2 * Math.cos(kn);
        const c = a[1] + Math.sqrt(Math.max(1, d2 - hx * hx - hz * hz)) - hp[1] + (1 - w) * 5;
        acc = acc > 1e8 ? c : smin(acc, c, 1.5);
      });
      if (acc < 1e8) walkY = Math.min(acc, 0.5);
    }
    walkYs += (walkY - walkYs) * (1 - Math.exp(-dt / 0.05));             // un léger amorti efface les derniers à-coups
    walkY = walkYs;
    let dy = lerp(walkY, bobR, g) * m - 21 * s - 7.5 * crouch + 2.5 * air * (1 - s);
    // sécurité : le bassin descend si un pied d'appui serait hors d'atteinte ; le pied qui va se poser compte déjà
    // un peu avant le contact (en courant surtout), pour que le bassin descende en douceur au lieu de tomber d'un coup
    let drop = 0;
    feet.forEach((F, k) => {
      let w = 0;
      if (F.mode === 'stance') w = v > 0.5 && (F.q / duty > 0.9 || F.late) ? 0 : 1;
      else if (F.mode === 'swing') w = g * sstep(0.55, 1.0, F.u);
      if (w <= 0) return;
      const Sd = F.S, hp = hipAt(Sd, dy);
      const a = ank[k], hx = a[0] - hp[0], hz = a[2] - hp[2], Lm = (Sd.L1 + Sd.L2) * lerp(0.9995, 0.985, g);
      const hy = Math.sqrt(Math.max(1, Lm * Lm - hx * hx - hz * hz)), need = a[1] + hy - hp[1] + (1 - w) * 4;
      drop = Math.min(drop, smin(0, need, lerp(0.3, 1.2, g)));
    });
    drop = Math.max(drop, -lerp(5, 8, g) - 14 * Math.max(s, crouch));   // jamais d'effondrement : la jambe se tend, le pas suivant rattrape
    dropS += (drop - dropS) * (1 - Math.exp(-dt / lerp(0.02, 0.05, g)));
    dy += Math.min(dropS, drop * 0.6);
    // assis : le bassin repose sur le coussin (l'articulation de la hanche est à 6 au-dessus de l'assise)
    if (sk > 0) dy = lerp(dy, seatO.h + 6 - H[B.Hips][1], sk);
    G[B.Hips] = Rh; P[B.Hips] = [H[B.Hips][0] + dx, H[B.Hips][1] + dy, H[B.Hips][2] + dz];

    /* ---- colonne, cou, tête ---- */
    // o.bow : 0 → 1, il se penche en avant (le buste s'enroule, pour serrer le chien dans ses bras)
    const bw = o.bow || 0;
    const bend = k => rotZ(lean * k + br * 0.006 - 0.13 * s - 0.05 * crouch + 0.03 * sk - 0.14 * sMove - 0.24 * bw + 0.05 * sLean);
    // les épaules tournent à l'opposé du bassin (environ autant que lui) : c'est ce contre-balancement qui rend la marche naturelle
    fk(B.Spine, B.Hips, m3mul(rotY(-0.5 * pYaw), m3mul(rotX(-0.45 * pRoll), bend(0.4))));
    fk(B.Spine1, B.Spine, m3mul(rotY(-0.65 * pYaw), m3mul(rotX(-0.3 * pRoll), bend(0.35))));
    fk(B.Spine2, B.Spine1, m3mul(rotY(-0.75 * pYaw), m3mul(rotX(-0.25 * pRoll), rotZ(lean * 0.25 + br * 0.010 - 0.12 * s - 0.03 * crouch - 0.16 * bw))));
    // regard : vers le point demandé s'il est devant, sinon il flâne
    let ty = 0.32 * Math.sin(clock * 0.23) * idle, tp = 0.06 * Math.sin(clock * 0.31) - 0.04;
    if (o.lookAt) {
      const hm = toMx(o.lookAt[0], o.lookAt[2]), hy = o.lookAt[1] - kit.y, hp = P[B.Spine2];
      const vx = hm[0] - hp[0], vz = hm[1] - hp[2], vy = hy - (hp[1] + 17);
      const yw = Math.atan2(-vz, vx);
      if (Math.abs(yw) < 1.7) { ty = clamp(yw, -1.15, 1.15); tp = clamp(Math.atan2(vy, Math.hypot(vx, vz)), -0.75, 0.45); }
    }
    const kl = 1 - Math.exp(-dt * 4);
    look.yaw += (ty - look.yaw) * kl; look.pitch += (tp - look.pitch) * kl;
    // orientation voulue pour la tête (repère du modèle), répartie entre le cou (40 %) et la tête
    const want = m3mul(rotY(look.yaw), rotZ(look.pitch));
    const rel = m3mul(m3t(G[B.Spine2]), want);
    fk(B.Neck, B.Spine2, partial(rel, 0.4));
    fk(B.Head, B.Neck, m3mul(m3t(G[B.Neck]), want));

    /* ---- jambes : cinématique inverse ---- */
    sides.forEach((Sd, k) => {
      const hip = headOf(Sd.up, B.Hips);
      let a = ank[k];
      let D = vsub(a, hip), dl = Math.hypot(D[0], D[1], D[2]);
      // jambe qui avance : elle se tend vers l'avant sans jamais se verrouiller d'un coup (le genou garde quelques degrés)
      if (feet[k].mode === 'swing') {
        const dmax = Math.sqrt(Sd.L1 * Sd.L1 + Sd.L2 * Sd.L2 + 2 * Sd.L1 * Sd.L2 * Math.cos(0.07)), k0 = dmax - 0.8;
        if (dl > k0) { const nd = k0 + 0.8 * (1 - Math.exp(-(dl - k0) / 0.8)); D = vscale(D, nd / dl); dl = nd; a = vadd(hip, D); }
      }
      const d = clamp(dl, Math.abs(Sd.L1 - Sd.L2) + 0.05, (Sd.L1 + Sd.L2) * 0.9995), Dn = vscale(D, 1 / dl);
      // le genou part droit devant, dans l'axe du pied (sans l'ouverture de la pointe : sinon, à chaque pas, les genoux
      // s'écartent en dehors, jambes arquées) ; il ne s'ouvre vers l'extérieur qu'assis ou accroupi
      // le genou vise droit devant le corps (un soupçon vers l'intérieur, comme un vrai genou) ; le pied ne le tourne qu'un peu
      const fd = m3v(footR[k], 1, 0, 0), fdx = lerp(1, fd[0], 0.3), fdz = lerp(0, fd[2], 0.3);
      let n = vadd([fdx, 0, fdz], [0, 0, Sd.s * (-0.07 + 0.42 * s + 0.1 * sk + 0.3 * crouch)]);
      n = vnorm(vsub(n, vscale(Dn, vdot(n, Dn))));
      const al = (Sd.L1 * Sd.L1 - Sd.L2 * Sd.L2 + d * d) / (2 * d), hh = Math.sqrt(Math.max(0, Sd.L1 * Sd.L1 - al * al));
      const knee = vadd(hip, vadd(vscale(Dn, al), vscale(n, hh))), ankle = vadd(hip, vscale(Dn, d));
      G[Sd.up] = frameRot(vsub(H[Sd.leg], H[Sd.up]), Sd.pole, vsub(knee, hip), n); P[Sd.up] = hip;
      G[Sd.leg] = frameRot(vsub(H[Sd.foot], H[Sd.leg]), Sd.pole, vsub(ankle, knee), n); P[Sd.leg] = knee;
      G[Sd.foot] = footR[k]; P[Sd.foot] = ankle;
      const F = feet[k], toe = Math.max(0, -F.beta) * (F.mode === 'swing' ? 1 - sstep(0, 0.35, F.u) : F.mode === 'stance' ? 1 : 0.45);
      fk(Sd.toe, Sd.foot, rotAxis(Sd.pitchAxis, toe));
    });

    /* ---- bras ---- */
    sides.forEach(Sd => {
      const sgn = Sd.s, right = sgn > 0;
      // en courant : coude plié, plus fermé quand le bras passe devant (la main monte vers la poitrine), plus ouvert derrière
      // en marchant : le bras balance comme un pendule, avec un léger retard sur la jambe opposée ; l'avant-bras suit
      // encore un peu après (le coude se plie quand la main passe devant, se détend derrière)
      const A = lerp(0.26, 0.50, g) * m, cyc = sgn * Math.cos(TAU * (ph - lerp(0.04, 0.0, g))), cycE = sgn * Math.cos(TAU * (ph - lerp(0.09, 0.0, g)));
      let th = A * cyc + lerp(-0.07, -0.10, g) * m - 0.75 * crouch + 0.55 * air;
      let al = lerp(0.13, lerp(0.12, 0.20, g), m) + 0.25 * air + 0.004 * br;
      let el = lerp(0.18, lerp(0.05 + 0.24 * (0.5 + 0.5 * cycE), 1.30 + 0.42 * sat(cyc), g), m) + 0.25 * crouch;
      // accroupi : la main droite se tend vers le sol devant lui (pour caresser le chat), l'avant-bras gauche repose sur le genou
      th = lerp(th, right ? 1.05 : 0.72, s); al = lerp(al, right ? 0.2 : 0.32, s); el = lerp(el, right ? 0.25 : 1.2, s);
      // assis : les mains reposent sur les cuisses ; en s'asseyant, les bras partent en avant pour l'équilibre
      th = lerp(th, 0.50, sk) + 0.55 * sMove; al = lerp(al, 0.30, sk) + 0.1 * sMove; el = lerp(el, 0.85, sk) + 0.3 * sMove;
      fk(Sd.clav, B.Spine2, m3mul(rotY(-sgn * 0.06 * th), rotX(-sgn * (0.012 * br + 0.06 * air))));
      const Rpose = m3mul(rotZ(th), rotX(-sgn * al));
      const dir = m3v(Rpose, 0, -1, 0), ant = m3v(Rpose, 1, 0, 0);
      const Gc = G[Sd.clav];
      P[Sd.arm] = headOf(Sd.arm, Sd.clav);
      G[Sd.arm] = frameRot(Sd.ua, X, m3v(Gc, ...dir), m3v(Gc, ...ant));
      fk(Sd.fore, Sd.arm, rotAxis(Sd.elbowAxis, el));
      fk(Sd.hand, Sd.fore, rotAxis(Sd.wristAxis, 0.12 + 0.12 * m + 0.2 * s));
      if (right && o.handR) reach(Sd, o.handR, o.handPole);
      else if (!right && o.handL) reach(Sd, o.handL, o.handPoleL);   // la main gauche (câlins : elle tient le chat, entoure le cou du berger)
      else if (sk > 0.02 || (seatO && seatO.push > 0.02)) {
        // assis : les mains viennent se poser sur le haut des cuisses, un peu avant le genou (le poignet juste derrière)
        const hip = P[Sd.up], knee = P[Sd.leg], u = 0.58;
        let T = [lerp(hip[0], knee[0], u) - 3.5, lerp(hip[1], knee[1], u) + 6.5, lerp(hip[2], knee[2], u) + sgn * 1.2];
        let w = sk * (1 - 0.8 * sMove), pole = [-0.8, -0.45, 0.65 * sgn];
        // l'accoudoir de ce côté : il s'y appuie pour s'asseoir et se relever, ou y pose l'avant-bras
        let arm = null;
        for (const a of seatO.arms || []) { const q = toMx(a[0], a[2]); if (q[1] * sgn > 0) arm = [q[0] - 1.5, a[1] - kit.y + 1.2, q[1] - sgn * 0.6]; }
        const push = seatO.push || 0, rest = sgn > 0 ? seatO.armR || 0 : seatO.armL || 0, aw = Math.max(push, rest * sk);
        if (arm && aw > 0) {
          const e = smoother(sat(aw));
          T = [lerp(T[0], arm[0], e), lerp(T[1], arm[1], e), lerp(T[2], arm[2], e)];
          w = Math.max(w, e * 0.95);
          pole = [lerp(pole[0], -0.9, e), lerp(pole[1], -0.2, e), lerp(pole[2], 0.9 * sgn, e)];   // le coude part en arrière, vers l'extérieur
        }
        const H0 = P[Sd.hand];
        reach(Sd, [lerp(H0[0], T[0], w), lerp(H0[1], T[1], w), lerp(H0[2], T[2], w)], pole);
      }
    });

    /* ---- doigts ---- */
    // la main droite serre ce qu'elle tient (o.gripR : la canne, la pelle, la balle) ; en courant, les poings se ferment à moitié ;
    // accroupi, la main droite s'ouvre pour caresser le chat ; sinon les doigts restent souples, un peu repliés
    sides.forEach((Sd, k) => {
      if (!Sd.dig.length) return;
      const fs = fingerS[k], right = Sd.s > 0;
      const grip = Math.max(right ? (o.gripR || 0) : (o.gripL || 0), 0.5 * g * m), open = right ? s * (1 - grip) * (1 - sk) : 0;
      const kf = 1 - Math.exp(-dt * 9);
      fs.grip += (grip - fs.grip) * kf; fs.open += (open - fs.open) * kf;
      Sd.dig.forEach((D, d) => {
        const T = d === 0, R = T ? THUMB_POSE : FINGER_POSE, casc = T ? 1 : 1 + 0.2 * (d - 1);
        for (let j = 0; j < 3; j++) {
          let L = rotAxis(D.axis, lerp(lerp(R.rest[j] * casc, R.grip[j], fs.grip), R.open[j], fs.open));
          if (T && j === 0) L = m3mul(rotAxis(D.opp, lerp(lerp(R.opp[0], R.opp[1], fs.grip), R.opp[2], fs.open)), L);
          fk(D.b[j], j === 0 ? Sd.hand : D.b[j - 1], L);
        }
      });
    });

    for (let i = 0; i < NB; i++) put(i);
    return out;
  }
  return { update, out, get busy() { return out.busy; } };
}

export { createMotion, frameRot };
