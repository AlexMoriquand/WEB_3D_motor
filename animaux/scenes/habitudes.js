// Petites habitudes : un animal qu'on laisse tranquille quelques secondes vit sa vie.
// Le berger se lèche la truffe, renifle le sol, creuse (dehors), s'ébroue, se gratte le cou, bâille, s'étire, halète après
// une course. Le chat fait sa toilette (patte léchée puis passée sur la tête), se lèche le derrière une patte arrière levée
// bien haut, se gratte l'oreille avec la patte arrière, s'étire, bâille, secoue la tête, guette une mouche.
// Au repos, même sans habitude en cours : la tête se tourne par petits coups (regards), le poids passe d'une patte à l'autre,
// le berger porte la tête haute. Tout s'efface dès qu'on le dirige ou qu'une scène commence.
// update() choisit et fait avancer l'habitude ; pose() modifie l'attitude (gait.js) juste avant l'animateur, comme les scènes.
import { clamp, lerp, m4pt } from '../../moteur/maths.js?v=3a843b11ee';
import { HEAD, PELVIS, THORAX } from '../../moteur/quadrupede.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const TAU = Math.PI * 2;
// enveloppe : monte en a secondes, tient, redescend en b secondes avant la fin T
const env = (t, T, a = 0.35, b = 0.35) => smooth(t / a) * (1 - smooth((t - (T - b)) / b));
const pulse = (t, t0, t1) => smooth((t - t0) / ((t1 - t0) * 0.35)) * (1 - smooth((t - t1 + (t1 - t0) * 0.35) / ((t1 - t0) * 0.35)));

// durée, assis ou non, dehors seulement, poids du tirage
const HABITS = {
  dog: {
    truffe: { T: 1.7, w: 3 }, renifle: { T: 4.6, w: 3 }, creuse: { T: 4.0, w: 2, outdoor: true }, ebroue: { T: 1.5, w: 2 },
    gratte: { T: 3.2, w: 2, sit: true }, baille: { T: 2.3, w: 2 }, etire: { T: 3.0, w: 2 },
  },
  cat: {
    toilette: { T: 5.6, w: 3, sit: true }, derriere: { T: 5.2, w: 2, sit: true }, oreille: { T: 3.4, w: 3, sit: true },
    etire: { T: 2.9, w: 2 }, baille: { T: 1.9, w: 2 }, secoue: { T: 0.8, w: 2 }, guette: { T: 3.8, w: 2 },
  },
};
const NAMES = {
  truffe: 'se lèche la truffe', renifle: 'renifle le sol', creuse: 'creuse', ebroue: "s'ébroue", gratte: 'se gratte le cou', baille: 'bâille', etire: "s'étire",
  toilette: 'fait sa toilette', derriere: 'se lèche le derrière', oreille: "se gratte l'oreille", secoue: 'secoue la tête', guette: 'guette une mouche',
};

function createHabitudes() {
  const S = new Map();
  const st = A => { if (!S.has(A)) S.set(A, { cur: null, t: 0, idle: 0, next: 4 + 4 * Math.random(), last: null, w: 0, sat: false, life: 0, look: [0, 0], lookT: 1, lookV: [0, 0], tired: 0, pant: 0, dirt: [] }); return S.get(A); };

  function pick(A, s, outdoor) {
    const list = Object.entries(HABITS[A.kind]).filter(([n, h]) => n !== s.last && (!h.outdoor || outdoor));
    let tot = list.reduce((a, [, h]) => a + h.w, 0), r = Math.random() * tot;
    for (const [n, h] of list) { r -= h.w; if (r <= 0) return n; }
    return list[0][0];
  }
  function begin(A, s, name) {
    s.cur = name; s.t = 0; s.last = name;
    const H = HABITS[A.kind][name];
    if (H.sit && !A.sitTarget) { A.sitTarget = 1; s.sat = true; }
  }
  function end(A, s) {
    if (s.sat) { A.sitTarget = 0; s.sat = false; }
    s.cur = null; s.idle = 0; s.next = 6 + 8 * Math.random();
  }

  // ctx : free (aucune scène, pas tenu), input (on le dirige en ce moment), outdoor (dans le jardin)
  function update(dt, A, ctx) {
    if (A.kind === 'human') return;
    const s = st(A), k = A.kit;
    // fatigue : après une bonne course, le berger halète un moment
    const runK = k.speed / (A.sp.run || 1);
    s.tired = clamp(s.tired + dt * (runK > 0.6 ? 1 : -0.22), 0, 8);
    if (s.tired > 3.5) s.pant = Math.min(1, s.pant + dt * 2); else if (s.tired < 0.5) s.pant = Math.max(0, s.pant - dt * 0.5);
    const calm = ctx.free && !ctx.input && k.ground && k.speed < 1.5 && !A.hop;
    s.life += ((calm ? 1 : 0) - s.life) * (1 - Math.exp(-dt * 3));
    if (!ctx.free || ctx.input) {
      if (s.cur) end(A, s);
      s.idle = 0; s.w = Math.max(0, s.w - dt / 0.18);
      return;
    }
    if (s.cur) {
      s.t += dt; s.w = Math.min(1, s.w + dt / 0.3);
      if (s.t >= HABITS[A.kind][s.cur].T) end(A, s);
    } else {
      s.w = Math.max(0, s.w - dt / 0.3);
      if (calm) s.idle += dt;
      if (s.idle > s.next && k.speed < 0.5) begin(A, s, pick(A, s, ctx.outdoor));
    }
    // regards : de temps en temps la tête se tourne vers autre chose, d'un petit coup rapide
    s.lookT -= dt;
    if (s.lookT <= 0) { s.lookT = 1.2 + 2.8 * Math.random(); s.look = Math.random() < 0.3 ? [0, 0] : [(Math.random() - 0.5) * 0.9, (Math.random() - 0.35) * 0.35]; }
    for (let i = 0; i < 2; i++) { const a = 120 * (s.look[i] - s.lookV[i]) - 18 * (s.lookV[2 + i] || 0); s.lookV[2 + i] = (s.lookV[2 + i] || 0) + a * dt; s.lookV[i] += s.lookV[2 + i] * dt; }
    // la terre que le berger projette en creusant
    for (const d of s.dirt) { d.v[1] -= 380 * dt; for (let i = 0; i < 3; i++) d.p[i] += d.v[i] * dt; if (d.p[1] < 0.3) { d.p[1] = 0.3; d.v = [0, 0, 0]; } d.age += dt; }
    s.dirt = s.dirt.filter(d => d.age < 2.2);
  }

  // rest : les articulations au repos (CAT_J / DOG_J), sh : la forme (h2w), rig : le squelette (EARS, JAW_P)
  function pose(gait, A, J, sh, rig) {
    const o = {};
    if (A.kind === 'human') return o;
    const s = st(A), k = A.kit, B = A.rig && A.rig.bones, bm = b => B.subarray(b * 16, b * 16 + 16);
    const L = s.life * (1 - gait.moving);
    const add = (key, v) => { o[key] = (o[key] || 0) + v; };
    const addH = v => { o.headAdd = o.headAdd || [0, 0, 0]; for (let i = 0; i < 3; i++) o.headAdd[i] += v[i]; };
    const T = s.t;
    // la vie au repos : regards par petits coups, poids qui passe d'une patte à l'autre, tête haute pour le berger
    if (L > 0.01) {
      const tt = performance.now() / 1000 + (A.kind === 'dog' ? 3 : 0);
      addH([s.lookV[1] * 0.55 * L * (1 - s.w), 0.08 * s.lookV[0] * L, s.lookV[0] * 0.7 * L * (1 - s.w)]);
      gait.body.roll += 0.018 * Math.sin(tt * 0.55) * L;
      gait.body.y += 0.06 * Math.sin(tt * 0.55 * 2) * L;
      if (A.kind === 'dog') { add('neckAdd', 0.2 * L * (1 - s.w)); addH([-0.12 * L * (1 - s.w), 0, 0]); }
    }
    // halètement (berger) : gueule entrouverte, langue qui pend et va-et-vient au rythme du souffle
    if (A.kind === 'dog' && s.pant > 0.01 && !s.cur) {
      const ph = performance.now() / 1000 * TAU * 3.2, p = s.pant;
      o.jaw = Math.max(o.jaw || 0, (0.3 + 0.05 * Math.sin(ph)) * p);
      o.tongue = { ext: 0.55 * p + 0.06 * Math.sin(ph) * p, curl: -0.55 };
      gait.body.y += 0.12 * Math.sin(ph) * p;
      add('neckAdd', 0.05 * p);
    }
    if (!s.cur || s.w <= 0.001) return o;
    const w = s.w, H = HABITS[A.kind][s.cur], e = env(T, H.T) * w;
    // le pied visé (repère de l'animal) pour une patte levée
    const lift = (i, tg, curl = 0.6, ab = 1.2) => {
      const f = gait.feet[i], r = J[i][3];
      f.dx = lerp(f.dx, tg[0] - r[0], e); f.dy = lerp(f.dy, tg[1] - r[1], e); f.dz = lerp(f.dz, tg[2] - r[2], e);
      f.curl = lerp(f.curl, curl, e); f.abMax = lerp(0.45, ab, e);
      if (e > 0.02) { f.planted = 0; f.free = true; }
    };
    const P = (b, p) => B ? m4pt(bm(b), p) : p;              // point d'un os, d'après la pose de l'image précédente
    if (A.kind === 'dog') {
      switch (s.cur) {
        case 'truffe': {                                    // deux coups de langue qui remontent sur la truffe
          const l = Math.max(pulse(T, 0.2, 0.75), pulse(T, 0.85, 1.4));
          o.jaw = 0.16 * l * w; o.tongue = { ext: 0.95 * l * w, curl: 1.25 };
          addH([0.1 * e, 0, 0]); add('neckAdd', 0.06 * e);
          break;
        }
        case 'renifle': {                                   // le nez au ras du sol, il balaie de gauche à droite, petits coups de truffe
          o.bow = 0.95 * e;
          addH([0.03 * Math.sin(T * TAU * 4.5) * e, 0.06 * Math.sin(T * 1.7) * e, 0.32 * Math.sin(T * 1.25) * e]);
          o.alert = 0.4 * e; gait.tail.sway += 0.08 * e;
          // un pas de côté au milieu
          const st2 = pulse(T, 2.0, 2.5), f = gait.feet[T < 2.25 ? 0 : 1]; f.dy += 1.2 * st2; f.dx += 1.5 * st2;
          break;
        }
        case 'creuse': {                                    // les pattes avant grattent la terre l'une après l'autre, la terre vole derrière
          o.bow = 0.45 * e; gait.body.pitch -= 0.06 * e;
          const per = 0.24, n = Math.floor(T / per), u = (T % per) / per, i = n % 2, f = gait.feet[i], wv = Math.sin(Math.PI * u);
          if (T > 0.35 && T < H.T - 0.4) {
            f.dx += lerp(2.6, -2.2, smooth(u)) * e; f.dy += 1.8 * wv * e; f.curl = 0.9 * wv; f.planted = 0;
            if (u < 0.08 && Math.random() < 0.9) {           // une poignée de terre projetée entre les pattes arrière
              const cy = Math.cos(k.yaw), sy = Math.sin(k.yaw), side = i === 0 ? 1 : -1;
              for (let q = 0; q < 4; q++) {
                const bx = 6 + Math.random() * 2, bz = side * (1.5 + Math.random() * 2), vb = -(60 + 50 * Math.random()), vz = (Math.random() - 0.5) * 40;
                s.dirt.push({ p: [k.x + cy * bx + sy * bz, 0.8, k.z - sy * bx + cy * bz], v: [cy * vb + sy * vz, 70 + 60 * Math.random(), -sy * vb + cy * vz], age: 0 });
              }
            }
          }
          gait.tail.lift += 0.3 * e; gait.tail.sway += 0.1 * e; o.wiggle = 0.01 * Math.sin(T * 26) * e;
          break;
        }
        case 'ebroue': {                                    // il se secoue du bout du nez au bout de la queue
          const shk = Math.sin(T * TAU * 4.2) * pulse(T, 0.1, 1.35);
          gait.body.roll += 0.3 * shk * w; addH([0, 0.55 * Math.sin(T * TAU * 4.2 + 0.5) * pulse(T, 0.05, 1.3) * w, 0.25 * shk * w]);
          o.wiggle = 0.09 * Math.sin(T * TAU * 4.2 + 1.2) * pulse(T, 0.15, 1.4) * w; gait.tail.sway += 0.25 * e;
          o.ears = { back: 0.1 * e, out: 0.35 * shk * w, turn: 0 };
          break;
        }
        case 'gratte': {                                    // assis, la patte arrière gratte vite le cou, la tête penchée vers elle
          const side = 1, i = 2, nk = P(HEAD, sh.h2w(-2.5, -2.6, 2.6)), sc = Math.sin(T * TAU * 6.5) * pulse(T, 0.5, H.T - 0.3);
          lift(i, [nk[0] - 3.0 + 0.9 * sc, nk[1] - 3.5 + 1.2 * sc, side * 5.2], 0.9, 1.25);
          addH([-0.15 * e, 0.42 * side * e, 0.3 * side * e]); add('neckAdd', -0.1 * e);
          o.jaw = 0.08 * e; o.tongue = { ext: 0.2 * e, curl: -0.3 };
          gait.body.roll += 0.07 * side * e; o.ears = { back: 0.15 * e, out: 0.2 * e, turn: 0 };
          break;
        }
        case 'baille': {                                    // la gueule grande ouverte, la tête qui monte, les oreilles en arrière
          const y = pulse(T, 0.3, 1.9);
          o.jaw = 0.62 * y * w; o.tongue = { ext: 0.25 * y * w, curl: 0.6 };
          addH([0.28 * y * w, 0, 0]); add('neckAdd', 0.12 * y * w); o.ears = { back: 0.4 * y * w, out: 0.1 * y * w, turn: 0 };
          break;
        }
        case 'etire': {                                     // le salut : avant-train au sol, pattes avant tendues, arrière-train en l'air
          const b = pulse(T, 0.2, H.T - 0.2);
          o.bow = 0.55 * b * w; gait.body.pitch -= 0.12 * b * w;
          for (const i of [0, 1]) { gait.feet[i].dx += 5.0 * b * w; }
          gait.tail.lift += 0.5 * b * w; gait.tail.sway += 0.12 * b * w;
          if (T > 1.4) { const y = pulse(T, 1.4, 2.6); o.jaw = 0.4 * y * w; addH([0.25 * y * w, 0, 0]); }
          break;
        }
      }
    } else {
      switch (s.cur) {
        case 'toilette': {                                  // la patte avant léchée à petits coups, puis passée sur la tête
          const i = 0, side = 1, m = P(HEAD, sh.h2w(3.5, -2.6, 0.4)), lick = T < 3.0;
          if (lick) {
            lift(i, [m[0] + 0.6, m[1] - 1.6, side * 1.4], 0.8, 0.9);
            const l = 0.5 + 0.5 * Math.sin(T * TAU * 3.2);
            addH([-0.32 * e - 0.1 * l * e, 0.1 * side * e, 0.15 * side * e]); add('neckAdd', -0.12 * e);
            o.jaw = 0.08 * l * w; o.tongue = { ext: 0.55 * l * w * smooth(T / 0.6), curl: 0.6 };
          } else {                                          // la patte mouillée frotte la joue jusque derrière l'oreille
            const u = (T - 3.0) / 0.8, ph = u * TAU, ear = P(HEAD, sh.h2w(0.8, 0.8, 3.0));
            lift(i, [lerp(m[0], ear[0], 0.5 + 0.5 * Math.sin(ph)) + 0.8, lerp(m[1], ear[1], 0.5 + 0.5 * Math.sin(ph)) - 0.8, side * (2.2 + 0.6 * Math.cos(ph))], 0.9, 1.1);
            addH([-0.25 * e, 0.45 * side * e, 0.3 * side * e]); add('neckAdd', -0.15 * e);
            o.ears = { back: 0.25 * e, out: 0.2 * e, turn: 0 };
          }
          break;
        }
        case 'derriere': {                                  // assis, une patte arrière levée toute droite, la tête plonge vers la croupe
          const side = 1, i = 2, hip = P(PELVIS, J[i][0]), l = 0.5 + 0.5 * Math.sin(T * TAU * 2.6);
          lift(i, [hip[0] + 2.2, hip[1] + 7.6, side * 4.2], 0.2, 1.35);
          const j = 3; gait.feet[j].dx += 1.0 * e;
          gait.body.pitch -= 0.28 * e; gait.body.flex += 1.6 * e; gait.body.roll -= 0.1 * side * e;
          add('neckAdd', -0.95 * e); addH([-0.75 * e - 0.08 * l * e, 0.2 * side * e, 0.3 * side * e]);
          o.jaw = 0.07 * l * w; o.tongue = { ext: 0.45 * l * w, curl: 0.4 };
          gait.tail.lift -= 0.2 * e; gait.tail.wrap = (gait.tail.wrap || 0) * (1 - e);
          break;
        }
        case 'oreille': {                                   // la patte arrière gratte vite derrière l'oreille, la tête penchée, les yeux mi-clos
          const side = 1, i = 2, ear = P(HEAD, sh.h2w(-1.2, 1.2, 3.2)), sc = Math.sin(T * TAU * 7) * pulse(T, 0.6, H.T - 0.4);
          lift(i, [ear[0] - 1.6 + 0.6 * sc, ear[1] - 2.2 + 1.0 * sc, side * 4.4], 1.0, 1.3);
          addH([-0.35 * e, 0.55 * side * e, 0.45 * side * e]); add('neckAdd', -0.35 * e);
          gait.body.roll += 0.12 * side * e; gait.body.pitch -= 0.12 * e;
          o.ears = { back: 0.35 * e, out: 0.3 * e, turn: 0 }; o.squint = 0.7 * e;
          break;
        }
        case 'etire': {                                     // étirement : pattes avant loin devant, dos creusé, puis bâillement
          const b = pulse(T, 0.2, 2.0);
          o.bow = 0.5 * b * w; gait.body.pitch -= 0.14 * b * w; gait.body.flex -= 1.2 * b * w;
          for (const i of [0, 1]) gait.feet[i].dx += 3.0 * b * w;
          gait.tail.lift += 0.6 * b * w;
          const y = pulse(T, 1.6, 2.8); o.jaw = 0.6 * y * w; o.tongue = { ext: 0.2 * y * w, curl: 0.8 }; addH([0.3 * y * w, 0, 0]);
          o.ears = { back: 0.3 * y * w, out: 0, turn: 0 };
          break;
        }
        case 'baille': {
          const y = pulse(T, 0.2, 1.7);
          o.jaw = 0.75 * y * w; o.tongue = { ext: 0.25 * y * w, curl: 0.9 }; addH([0.32 * y * w, 0, 0]); add('neckAdd', 0.1 * y * w);
          o.ears = { back: 0.45 * y * w, out: 0.15 * y * w, turn: 0 }; o.squint = 0.8 * y * w;
          break;
        }
        case 'secoue': {                                    // un vif secouement de tête, les oreilles qui claquent
          const sh2 = Math.sin(T * TAU * 9) * pulse(T, 0.02, 0.75);
          addH([0, 0.55 * sh2 * w, 0.2 * sh2 * w]); o.ears = { back: 0.1 * e, out: 0.3 * sh2 * w, turn: 0 };
          break;
        }
        case 'guette': {                                    // il suit des yeux une mouche invisible, la mâchoire qui claque (« chatter »)
          const u = T * 1.6, fx = 10 + 3 * Math.sin(u), fy = 18 + 3 * Math.sin(u * 2.1), fz = 5 * Math.sin(u * 0.9);
          o.lookAt = [fx, fy, fz]; o.lookW = 0.9 * e; o.alert = e;
          const c = pulse(T, 1.4, 2.6); o.jaw = 0.07 * (0.5 + 0.5 * Math.sin(T * TAU * 11)) * c * w;
          gait.tail.flick = 0.25 * Math.sin(T * 9) * e;
          break;
        }
      }
    }
    void THORAX;
    return o;
  }
  const busy = A => { const s = S.get(A); return !!(s && s.cur); };
  const start = (A, name) => { const s = st(A); if (s.cur) end(A, s); begin(A, s, name || pick(A, s, true)); s.w = 0; return NAMES[s.cur]; };
  const stop = A => { const s = S.get(A); if (s && s.cur) end(A, s); };
  const dirt = () => { const out = []; for (const s of S.values()) out.push(...s.dirt); return out; };
  const info = A => { const s = S.get(A); return s ? { cur: s.cur, t: s.t, w: s.w } : {}; };
  return { update, pose, busy, start, stop, dirt, info, name: A => { const s = S.get(A); return s && s.cur ? NAMES[s.cur] : null; }, list: kind => Object.keys(HABITS[kind] || {}) };
}

export { createHabitudes, HABITS };
