// Monter sur les fauteuils (touche E près d'un fauteuil du salon) :
// - le chat s'approche, se ramasse en remuant l'arrière-train, bondit sur le coussin, fait demi-tour et s'assoit ;
// - le berger pose son regard sur l'assise, prend son élan et saute dessus, se retourne et s'assoit, la queue qui balaie ;
// - l'humain s'arrête devant le fauteuil, se retourne, puis s'assoit : il penche le buste en avant, recule le bassin
//   et descend en douceur jusqu'au coussin, s'adosse et pose les mains sur les cuisses.
// E à nouveau (ou une touche de déplacement) : l'animal saute par terre, l'humain se relève.
// Comme les autres scènes, ce module ne dessine rien : il conduit le personnage et dit à main.js comment le poser.
import { clamp, lerp } from '../../moteur/maths.js?v=3a843b11ee';
import { toW, dirW, toL, dirL, ROOM, wallBetween } from '../decor/formes.js?v=3a843b11ee';
import { CHAIRS, SEAT_H } from '../decor/salon.js?v=3a843b11ee';
import { hopTo } from './arbre-a-chat.js?v=3a843b11ee';

const smooth = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// chaque fauteuil, dans le monde : centre, direction vers laquelle il regarde (f), places utiles
const SEATS = CHAIRS.map(C => {
  const c = toW(C.x, 0, C.z), f = dirW(Math.cos(C.a), 0, Math.sin(C.a)), K = C.k;
  const at = d => [c[0] + f[0] * d * K, c[2] + f[2] * d * K];
  return {
    c, f, K, h: SEAT_H,
    yawOut: Math.atan2(-f[2], f[0]), yawIn: Math.atan2(f[2], -f[0]),
    seat: at(1.5),                       // où l'animal se pose sur le coussin
    front: { cat: at(21), dog: at(25), human: at(15.5) },   // où l'on se place devant le fauteuil (hors de la boîte de collision du fauteuil)
    hips: at(-2.6),                      // l'humain assis : son bassin, adossé
    // le haut des deux accoudoirs, vers l'avant (là où l'humain pose les mains pour s'asseoir, se relever, ou s'accouder)
    arms: [-1, 1].map(side => { const l = [-f[2], f[0]]; return [c[0] + f[0] * 4 * K + l[0] * 11.4 * K * side, 19.0 * K, c[2] + f[2] * 4 * K + l[1] * 11.4 * K * side]; }),
  };
});

// Réglages par personnage : vitesse d'approche, durée de l'appel, hauteur du bond au-dessus de l'assise
const SPEC = {
  cat: { speed: 30, aim: 0.7, extra: 6, down: 3.5 },
  dog: { speed: 40, aim: 0.55, extra: 5, down: 3 },
  human: { speed: 40 },
};

function createFauteuils(gravity) {
  // un état par personnage (chacun peut être sur son fauteuil)
  const states = new Map();
  const S = A => { if (!states.has(A)) states.set(A, { phase: 'idle', t: 0, seat: null, sk: 0, kind: A.kind, camFree: false }); return states.get(A); };
  const busy = A => { const s = S(A); return s.phase !== 'idle' && s.phase !== 'done'; };
  const go = (s, ph) => { s.phase = ph; s.t = 0; };
  const taken = (i, A) => { for (const [B, s] of states) if (B !== A && s.seat === i && s.phase !== 'idle' && s.phase !== 'done') return true; return false; };

  // le fauteuil le plus proche, s'il est assez près (ou celui où l'on est assis)
  function near(A) {
    const s = S(A);
    if (s.phase === 'seated') return { i: s.seat, mode: 'down' };
    if (busy(A)) return null;
    const k = A.kit;
    if (!k.ground || k.y > 3) return null;
    let best = null, bd = 1e9;
    SEATS.forEach((T, i) => { const d = Math.hypot(k.x - T.c[0], k.z - T.c[2]); if (d < bd && !wallBetween(k.x, k.z, T.c[0], T.c[2])) { bd = d; best = i; } });
    if (best === null || bd > 30 * SEATS[best].K + (A.kind === 'human' ? 20 : 10)) return null;
    return { i: best, mode: 'up', taken: taken(best, A) };
  }
  function start(A, i) {
    const s = S(A);
    if (busy(A) && s.phase !== 'seated') return false;
    if (s.phase === 'seated') { s.camFree = false; go(s, A.kind === 'human' ? 'standUp' : 'rise'); return true; }
    s.seat = i; A.sitTarget = 0; s.camFree = false; s.quit = false; s.fast = false; s.from = null; s.idle = 0;
    go(s, 'toFront');
    return true;
  }
  // une touche de déplacement : on quitte le fauteuil (si l'on y est), sinon on rend la main
  function leave(A) {
    const s = S(A);
    if (s.phase === 'seated') { go(s, A.kind === 'human' ? 'standUp' : 'rise'); return true; }
    if (s.phase === 'toFront' || s.phase === 'face') { go(s, 'idle'); return false; }
    if (s.phase === 'done') s.phase = 'idle';
    return busy(A);
  }
  // quitter tout de suite (une touche de déplacement, F) : à terre, il rend la main ; sur le coussin, l'animal reste debout
  // sur l'assise (le fauteuil le porte) et l'on peut sauter où l'on veut ; en plein bond, il s'arrête dès qu'il touche ;
  // l'humain se relève aussitôt, plus vite, depuis là où il en est (même au milieu de son mouvement pour s'asseoir)
  function abort(A) {
    const s = S(A), ph = s.phase;
    if (ph === 'idle' || ph === 'done') return false;
    if (A.kind === 'human') {
      if (ph === 'toFront' || ph === 'face') { go(s, 'idle'); return true; }
      if (ph === 'sitDown') { const u = clamp(s.t / 1.7, 0, 1); s.from = [A.kit.x, A.kit.z]; go(s, 'standUp'); s.t = (1 - u) * 1.5; s.u0 = 1 - u; s.fast = true; return true; }
      if (ph === 'seated') { s.from = null; go(s, 'standUp'); s.fast = true; return true; }
      if (ph === 'standUp') { s.fast = true; return true; }
      return false;
    }
    if (ph === 'hop' || ph === 'hopDown') { s.quit = true; return true; }
    A.sitTarget = 0; s.quit = false;
    go(s, ph === 'landDown' ? 'done' : 'idle');
    return true;
  }
  function walkTo(kit, x, z, speed, tol = 0.9) {
    const dx = x - kit.x, dz = z - kit.z, d = Math.hypot(dx, dz);
    if (d < tol) return null;
    return { dx: dx / d, dz: dz / d, speed: Math.min(speed, 6 + d * 2.0) };
  }
  function settle(kit, x, z, yaw, dt, rate = 4, tol = 0.05) {
    const k = 1 - Math.exp(-dt * rate);
    if (x !== null) { kit.x += (x - kit.x) * k; kit.z += (z - kit.z) * k; }
    const dy = wrap(yaw - kit.yaw); kit.yaw += dy * k;
    return Math.abs(dy) < tol && (x === null || Math.hypot(x - kit.x, z - kit.z) < 0.4);
  }

  // Une image pour le personnage A. Renvoie la conduite (drive), l'accroupissement (crouch), lock (commandes ignorées),
  // ghost (pas de collision avec le fauteuil : l'humain s'y assoit), seat (l'humain : 0 debout, 1 assis, et le mouvement),
  // wiggle (le chat remue l'arrière-train avant de sauter), lookAt (point du monde à regarder), wag (le berger, content).
  function update(dt, A) {
    const s = S(A), kit = A.kit, out = { drive: null, crouch: 0, lock: false, ghost: false, seat: null, wiggle: 0, lookAt: null, wag: 0 };
    s.t += dt;
    if (s.seat === null || s.phase === 'idle') { s.sk = 0; return out; }
    const T = SEATS[s.seat], sp = SPEC[A.kind] || SPEC.cat;
    const fr = T.front[A.kind] || T.front.cat;
    if (A.kind === 'human') {
      switch (s.phase) {
        case 'toFront': {
          out.drive = walkTo(kit, fr[0], fr[1], sp.speed, 1.2);
          out.ghost = Math.hypot(fr[0] - kit.x, fr[1] - kit.z) < 26;   // les derniers pas : tout contre le fauteuil, sans buter
          if (!out.drive && kit.speed < 8) go(s, 'face');
          if (s.t > 8) go(s, 'face');
          break;
        }
        case 'face': {                                       // dos au fauteuil
          out.ghost = true;
          if (settle(kit, fr[0], fr[1], T.yawOut, dt, 5, 0.04) || s.t > 1.8) go(s, 'sitDown');
          break;
        }
        case 'sitDown': {                                    // le buste penche, le bassin recule et descend jusqu'au coussin
          out.ghost = true;
          const u = clamp(s.t / 1.7, 0, 1), e = smooth(u);
          kit.yaw += wrap(T.yawOut - kit.yaw) * (1 - Math.exp(-dt * 6));
          kit.x = lerp(fr[0], T.hips[0], smooth(u * 1.15)); kit.z = lerp(fr[1], T.hips[1], smooth(u * 1.15));
          // il cherche les accoudoirs des deux mains et s'y appuie pour descendre en douceur
          s.sk = e; out.seat = { k: e, h: T.h, move: Math.sin(Math.PI * u), arms: T.arms, push: smooth(u / 0.35) * (1 - smooth((u - 0.8) / 0.2)) };
          if (u >= 1) go(s, 'seated');
          break;
        }
        case 'seated': {                                     // il prend ses aises, et change de position de temps en temps
          out.ghost = true;
          kit.x = T.hips[0]; kit.z = T.hips[1]; kit.yaw += wrap(T.yawOut - kit.yaw) * (1 - Math.exp(-dt * 6));
          const c = s.t % 34, win = (a, b) => smooth((c - a) / 1.2) * (1 - smooth((c - b) / 1.2));
          // 0-6 s : les mains sur les cuisses, il s'adosse ; puis le bras droit sur l'accoudoir ;
          // puis les deux bras, les jambes allongées et croisées aux chevilles ; puis il se redresse un peu
          const armR = win(6, 29), armL = win(14, 29), cross = win(15, 28.5), lean = Math.min(1, s.t / 3) * (0.6 + 0.4 * win(14, 29));
          s.sk = 1; out.seat = { k: 1, h: T.h, move: 0, arms: T.arms, armR, armL, cross, lean };
          break;
        }
        case 'standUp': {                                    // il se penche en avant, pousse sur ses jambes et se redresse
          out.ghost = true;
          if (s.fast) s.t += dt * 0.7;                       // on veut repartir : il se lève plus vite
          const u = clamp(s.t / 1.5, 0, 1), e = 1 - smooth(u);
          const u0 = s.from ? (s.u0 || 0) : 0, w0 = smooth(clamp((u0 - 0.12) / 0.88, 0, 1) * 1.1);
          const w = (smooth(clamp((u - 0.12) / 0.88, 0, 1) * 1.1) - w0) / Math.max(1e-3, 1 - w0);
          const from = s.from || T.hips;
          kit.x = lerp(from[0], fr[0], w); kit.z = lerp(from[1], fr[1], w);
          s.sk = e; out.seat = { k: e, h: T.h, move: Math.sin(Math.PI * u), arms: T.arms, push: Math.sin(Math.PI * clamp(u / 0.7, 0, 1)) };
          if (u >= 1) { s.sk = 0; s.from = null; s.fast = false; go(s, 'done'); }
          break;
        }
      }
      out.lock = s.phase === 'face' || s.phase === 'sitDown' || s.phase === 'seated' || s.phase === 'standUp';
      return out;
    }
    // le chat ou le berger
    const seatP = [T.seat[0], T.h, T.seat[1]];
    switch (s.phase) {
      case 'toFront': {
        out.drive = walkTo(kit, fr[0], fr[1], sp.speed);
        // arrivé (ou tout près, s'il bute contre le fauteuil) : il se tourne vers le coussin
        const df = Math.hypot(fr[0] - kit.x, fr[1] - kit.z);
        if ((!out.drive && kit.speed < 6) || (df < 4 && s.t > 0.3)) go(s, 'face');
        if (s.t > 5) go(s, 'face');
        break;
      }
      case 'face': {                                         // face au fauteuil, les yeux sur le coussin
        out.lookAt = [seatP[0], seatP[1] + 4, seatP[2]];
        if (settle(kit, fr[0], fr[1], T.yawIn, dt, 6) || s.t > 1.4) go(s, 'aim');
        break;
      }
      case 'aim': {                                          // il mesure son saut, ramassé (le chat remue l'arrière-train)
        out.lookAt = [seatP[0], seatP[1] + 4, seatP[2]];
        out.crouch = smooth(s.t / 0.25) * (A.kind === 'cat' ? 0.85 : 0.6);
        if (A.kind === 'cat') out.wiggle = 0.11 * Math.sin(s.t * 15) * smooth(s.t / 0.3);
        if (s.t > sp.aim) { hopTo(A, seatP, gravity, sp.extra); go(s, 'hop'); }
        break;
      }
      case 'hop': { out.ghost = !!A.hop; if (!A.hop && kit.ground) { if (s.quit) { s.quit = false; go(s, 'idle'); return out; } go(s, 'land'); } break; }      // posé : il compte de nouveau sur le coussin
      case 'land': { out.ghost = false; if (s.t > 0.3) go(s, 'turn'); break; }
      case 'turn': {                                         // demi-tour sur le coussin, puis il s'assoit
        if (settle(kit, seatP[0], seatP[2], T.yawOut, dt, 3.2, 0.06) || s.t > 2.4) { A.sitTarget = 1; go(s, 'seated'); }
        break;
      }
      case 'seated': { kit.x += (seatP[0] - kit.x) * 0.05; kit.z += (seatP[2] - kit.z) * 0.05; out.wag = A.kind === 'dog' ? 0.5 : 0; break; }
      case 'rise': {                                         // il se relève, regarde le sol où il va se poser
        A.sitTarget = 0;
        const land = T.front[A.kind] || T.front.cat;
        out.lookAt = [land[0], 0, land[1]];
        if (s.t > 0.55) go(s, 'aimDown');
        break;
      }
      case 'aimDown': {
        const land = T.front[A.kind] || T.front.cat;
        out.lookAt = [land[0], 0, land[1]];
        out.crouch = smooth(s.t / 0.2) * 0.55;
        if (s.t > 0.4) { hopTo(A, [land[0] + T.f[0] * 4, 0, land[1] + T.f[2] * 4], gravity, sp.down); go(s, 'hopDown'); }
        break;
      }
      case 'hopDown': { out.ghost = !!A.hop; if (!A.hop && kit.ground) { if (s.quit) { s.quit = false; go(s, 'done'); return out; } go(s, 'landDown'); } break; }
      case 'landDown': { if (s.t > 0.35) go(s, 'done'); break; }
    }
    out.lock = s.phase !== 'toFront' && s.phase !== 'done' && s.phase !== 'idle';
    return out;
  }

  // cadrage de la scène : de trois quarts, depuis le côté du fauteuil qui donne sur le milieu du salon
  const MID = toW((ROOM.x0 + ROOM.x1) / 2, 0, (ROOM.z0 + ROOM.z1) / 2);
  const CAM = { cat: { h: 9, dist: 90 }, dog: { h: 14, dist: 130 }, human: { h: 46, dist: 205 } };
  // jusqu'où l'on peut reculer depuis (x, z) dans la direction (dx, dz) sans sortir du salon (trois murs ; ouvert sur le jardin)
  function reach(x, z, dx, dz) {
    const p = toL(x, 0, z), d = dirL(dx, 0, dz), m = 10;
    let r = 1e9;
    if (d[0] < -1e-6) r = Math.min(r, (ROOM.x0 + m - p[0]) / d[0]);
    if (d[0] > 1e-6) r = Math.min(r, (ROOM.x1 - m - p[0]) / d[0]);
    if (d[2] > 1e-6) r = Math.min(r, (ROOM.z1 - m - p[2]) / d[2]);
    return r;
  }
  function camOf(A) {
    const s = S(A); if (s.seat === null) return null;
    const T = SEATS[s.seat], c = CAM[A.kind] || CAM.cat;
    let p = [-T.f[2], T.f[0]];
    if (p[0] * (MID[0] - T.c[0]) + p[1] * (MID[2] - T.c[2]) < 0) p = [-p[0], -p[1]];
    const el = A.kind === 'human' ? 0.2 : 0.26, need = c.dist * Math.cos(el) + 6;
    const tgt = [T.c[0] + T.f[0] * 4, T.h + c.h * (A.kind === 'human' ? 0.6 : 1), T.c[2] + T.f[2] * 4];
    // de trois quarts côté salon ; si le mur est trop près derrière la caméra, on tourne vers l'avant du fauteuil
    let best = null, br = -1;
    for (const th of [0.64, 0.9, 1.15, 1.4, 0.4, 1.65]) {
      const d = [p[0] * Math.cos(th) + T.f[0] * Math.sin(th), p[1] * Math.cos(th) + T.f[2] * Math.sin(th)];
      const r = reach(tgt[0], tgt[2], d[0], d[1]);
      if (r >= need) { best = d; break; }
      if (r > br) { br = r; best = d; }
    }
    return { tgt, az: Math.atan2(best[0], best[1]), el, dist: c.dist };
  }

  return {
    near, start, leave, abort, update, busy, S, SEATS, camOf,
    seated: A => S(A).phase === 'seated',
    phase: A => S(A).phase,
  };
}

export { createFauteuils, SEATS };
