// La musique du jeu et les bruitages des coups.
// La musique : « Bliss » (cloud music, libre de droits), en boucle, douce. Son tempo a été mesuré sur le fichier :
// 85 battements par minute, premier temps à 0,585 s ; le concours de boxe se cale sur ces temps-là.
// Les bruitages sont synthétisés (Web Audio) : un gros « boum » de cuir, d'autant plus lourd que le coup est fort,
// qui contraste exprès avec la musique (la musique se tasse une fraction de seconde sous les plus gros coups).
// Le navigateur n'accepte le son qu'après un premier geste : la musique part au premier toucher ou à la première touche.

const BPM = 85, BEAT = 60 / BPM, BEAT0 = 0.585;
const KEY = 'chatmalo-musique', KEY_VOL = 'chatmalo-volumes';

// src : l'adresse du fichier de musique (la page la donne : audio/bliss.mp3 à la racine du site)
function createMusique(src) {
  const el = new Audio();
  el.src = src;
  el.loop = true; el.preload = 'auto';
  // les volumes (0 → 1), réglables dans Réglages et gardés d'une visite à l'autre : la musique bien plus discrète qu'avant
  // (0,5 auparavant ; elle passe derrière les bruitages), les bruitages à part
  const VOLS = { music: 0.35, sfx: 0.8 };
  const MUSIC_MAX = 0.5;                                    // 100 % sur le curseur : l'ancien volume de la musique
  let on = true;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* stockage indisponible : musique par défaut */ }
  try { const v = JSON.parse(localStorage.getItem(KEY_VOL) || 'null'); if (v) for (const k of ['music', 'sfx']) if (typeof v[k] === 'number') VOLS[k] = Math.max(0, Math.min(1, v[k])); } catch (e) { /* rien */ }
  const saveVols = () => { try { localStorage.setItem(KEY_VOL, JSON.stringify(VOLS)); } catch (e) { /* rien */ } };
  let unlocked = false, ctx = null, master = null, duck = 1, duckT = 0;
  // horloge de secours (musique coupée ou pas encore partie) : on compte le temps comme si elle jouait
  let virt = { at: performance.now() / 1000, t: 0 };

  const setVol = () => { el.volume = Math.max(0, Math.min(1, MUSIC_MAX * VOLS.music * duck)); };
  const sfxGain = () => 1.1 * VOLS.sfx;
  setVol();
  function play() {
    if (!on || !unlocked) return;
    const p = el.play(); if (p && p.catch) p.catch(() => {});
  }
  function unlock() {
    if (unlocked) return;
    unlocked = true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { ctx = new AC(); master = ctx.createGain(); master.gain.value = sfxGain(); master.connect(ctx.destination); }
    } catch (e) { ctx = null; }
    play();
  }
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, unlock, { once: false, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) el.pause(); else play(); });

  // le temps de la musique (en secondes depuis le début du morceau)
  function time() {
    if (on && unlocked && !el.paused && el.readyState >= 2) { virt = { at: performance.now() / 1000, t: el.currentTime }; return el.currentTime; }
    return virt.t + (performance.now() / 1000 - virt.at);
  }
  function seek(t) {
    virt = { at: performance.now() / 1000, t };
    try { if (el.readyState >= 1) el.currentTime = t; else el.addEventListener('loadedmetadata', () => { el.currentTime = t; }, { once: true }); } catch (e) { /* rien */ }
    play();
  }
  function setOn(v) {
    on = !!v;
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* rien */ }
    if (on) play(); else { virt = { at: performance.now() / 1000, t: el.currentTime || virt.t }; el.pause(); }
  }
  // la musique se tasse sous un gros coup, puis revient
  function tick(dt) {
    if (duckT > 0) { duckT -= dt; if (duckT <= 0) duckT = 0; }
    const goal = duckT > 0 ? 0.25 : 1;
    duck += (goal - duck) * (1 - Math.exp(-dt * (duckT > 0 ? 30 : 3.5)));
    setVol();
  }

  /* ---- bruitages ---- */
  let noiseBuf = null;
  const noise = () => {
    if (noiseBuf) return noiseBuf;
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.6, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noiseBuf;
  };
  const env = (g, t0, a, peak, dec) => { g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec); };
  // un coup dans le sac : power de 0,3 (effleuré) à 2,6 (le coup du siècle)
  function punch(power = 1) {
    if (!ctx || !on) return;
    if (ctx.state === 'suspended') ctx.resume();
    const t0 = ctx.currentTime + 0.005, p = Math.max(0.2, Math.min(2.8, power));
    // le « boum » : une sinusoïde qui plonge (le cuir lourd qui encaisse)
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150 + 30 * p, t0); o.frequency.exponentialRampToValueAtTime(38, t0 + 0.16 + 0.08 * p);
    env(g, t0, 0.004, 0.35 + 0.25 * Math.min(p, 2), 0.18 + 0.12 * p);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.5 + 0.2 * p);
    // la claque du cuir : un bruit filtré, très court
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    n.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 900 + 500 * p; f.Q.value = 0.8;
    env(gn, t0, 0.002, 0.25 + 0.15 * Math.min(p, 2), 0.07 + 0.04 * p);
    n.connect(f); f.connect(gn); gn.connect(master); n.start(t0); n.stop(t0 + 0.3);
    // les très gros coups : une basse qui fait trembler, et la musique qui se tasse (effet décalé)
    if (p > 1.5) {
      const s = ctx.createOscillator(), gs = ctx.createGain();
      s.type = 'triangle'; s.frequency.setValueAtTime(70, t0); s.frequency.exponentialRampToValueAtTime(28, t0 + 0.5);
      env(gs, t0, 0.01, 0.45, 0.6);
      s.connect(gs); gs.connect(master); s.start(t0); s.stop(t0 + 0.8);
      duckT = 0.12 + 0.12 * (p - 1.5);
    }
  }
  // un coup dans le vide : un souffle
  function whoosh() {
    if (!ctx || !on) return;
    const t0 = ctx.currentTime + 0.005, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(); f.type = 'bandpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(400, t0); f.frequency.exponentialRampToValueAtTime(2200, t0 + 0.15);
    env(g, t0, 0.04, 0.12, 0.14);
    n.connect(f); f.connect(g); g.connect(master); n.start(t0); n.stop(t0 + 0.3);
  }
  // la cloche du ring (début et fin de round) ; n coups
  function bell(n = 1) {
    if (!ctx || !on) return;
    for (let i = 0; i < n; i++) {
      const t0 = ctx.currentTime + 0.01 + i * 0.28;
      for (const [fq, a] of [[1180, 0.16], [2950, 0.06], [4400, 0.03]]) {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = fq; env(g, t0, 0.003, a, 1.1);
        o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 1.2);
      }
    }
  }
  // petit « tic » (décompte) et « ding » clair (coup parfait)
  function tick2(high = false) {
    if (!ctx || !on) return;
    const t0 = ctx.currentTime + 0.005, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.value = high ? 1760 : 880; env(g, t0, 0.002, high ? 0.08 : 0.1, high ? 0.25 : 0.09);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.3);
  }

  /* ---- le skate : le roulement sur le béton, le « clac » du pop, la réception, le grind sur le métal ---- */
  let loopBuf = null;
  const loopNoise = () => {                                      // un bruit plus grave et plus long (2 s), pour les sons en boucle
    if (loopBuf) return loopBuf;
    loopBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = loopBuf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = 0.97 * b + 0.03 * (Math.random() * 2 - 1); d[i] = 0.55 * b * 6 + 0.45 * (Math.random() * 2 - 1); }
    return loopBuf;
  };
  const loop = (type, fq, q, extra) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = loopNoise(); s.loop = true; f.type = type; f.frequency.value = fq; f.Q.value = q; g.gain.value = 0.0001;
    s.connect(f); if (extra) { f.connect(extra); extra.connect(g); } else f.connect(g); g.connect(master); s.start();
    return { s, f, g };
  };
  let rollL = null, grindL = null;
  const ready = () => { if (!ctx) return false; if (ctx.state === 'suspended') ctx.resume(); return true; };
  // le roulement : level de 0 (arrêt) à 1 (pleine vitesse) ; sur l'herbe, un frottement sourd
  function roll(level, grass = false) {
    if (!ctx) return;
    const v = on ? Math.max(0, Math.min(1, level)) : 0;
    if (!rollL) { if (v < 0.01) return; ready(); rollL = loop('bandpass', 400, 0.8); }
    const t = ctx.currentTime;
    rollL.g.gain.setTargetAtTime(v < 0.01 ? 0.0001 : v * (grass ? 0.08 : 0.2), t, 0.06);
    rollL.f.frequency.setTargetAtTime(grass ? 160 : 240 + 760 * v, t, 0.1);
  }
  // le grind : un crissement métallique (aigu, avec une résonance), plus fort quand ça va vite
  function grind(onNow, level = 0.6) {
    if (!ctx) return;
    const v = on && onNow ? 0.08 + 0.1 * Math.max(0, Math.min(1, level)) : 0;
    if (!grindL) { if (!v) return; ready(); const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 3400; pk.Q.value = 6; pk.gain.value = 14; grindL = loop('highpass', 1500, 0.7, pk); grindL.pk = pk; }
    const t = ctx.currentTime;
    grindL.g.gain.setTargetAtTime(v || 0.0001, t, v ? 0.015 : 0.05);
    grindL.pk.frequency.setTargetAtTime(2900 + 900 * level + 200 * Math.random(), t, 0.05);
  }
  // le « clac » du pop : la queue qui frappe le béton (bois sec), plus un petit coup sourd
  function pop(k = 0.8) {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.003;
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 2.2;
    env(g, t0, 0.001, 0.32 * (0.7 + 0.3 * k), 0.05);
    n.connect(f); f.connect(g); g.connect(master); n.start(t0); n.stop(t0 + 0.12);
    const o = ctx.createOscillator(), go = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(420, t0); o.frequency.exponentialRampToValueAtTime(140, t0 + 0.06);
    env(go, t0, 0.001, 0.22, 0.07);
    o.connect(go); go.connect(master); o.start(t0); o.stop(t0 + 0.12);
  }
  // la patte qui chasse la planche (kickflip, shove-it) : un frottement bref sur le grip
  function flick() {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.003, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(); f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(1800, t0); f.frequency.exponentialRampToValueAtTime(4200, t0 + 0.08);
    env(g, t0, 0.01, 0.08, 0.07);
    n.connect(f); f.connect(g); g.connect(master); n.start(t0); n.stop(t0 + 0.15);
  }
  // la réception : les quatre roues et le plateau qui claquent ensemble ; k de 0 (en douceur) à 1 (de haut)
  function land(k = 0.6) {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.003;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(170, t0); o.frequency.exponentialRampToValueAtTime(55, t0 + 0.12);
    env(g, t0, 0.002, 0.2 + 0.3 * k, 0.12 + 0.08 * k);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.35);
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    n.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.1;
    env(gn, t0, 0.001, 0.12 + 0.18 * k, 0.06);
    n.connect(f); f.connect(gn); gn.connect(master); n.start(t0); n.stop(t0 + 0.15);
  }
  // le petit « tac » des roues sur un joint de dalle
  function joint() {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.003, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 1.5;
    env(g, t0, 0.001, 0.07, 0.03);
    n.connect(f); f.connect(g); g.connect(master); n.start(t0); n.stop(t0 + 0.08);
  }
  // contre un muret : un choc creux
  function bonk(k = 0.5) {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.003, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(260, t0); o.frequency.exponentialRampToValueAtTime(90, t0 + 0.09);
    env(g, t0, 0.002, 0.15 + 0.25 * Math.min(1, k), 0.12);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.25);
  }
  // la chute : un souffle, puis la planche qui claque toute seule
  function bail() { whoosh(); if (!on || !ctx) return; setTimeout(() => { land(0.9); setTimeout(() => land(0.4), 140); }, 90); }

  /* ---- le boss souris : un « pouic » de jouet en caoutchouc ---- */
  function pouic(k = 1) {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.004;
    for (const [d, f0, f1, f2, dur, a] of [[0, 650, 980, 900, 0.07, 0.16], [0.075, 1450, 2350, 1750, 0.16, 0.2]]) {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), vib = ctx.createOscillator(), vg = ctx.createGain();
      const t = t0 + d, s = 0.85 + 0.3 * Math.random() * k;
      o.type = 'square'; o2.type = 'sine';
      for (const x of [o, o2]) { x.frequency.setValueAtTime(f0 * s, t); x.frequency.exponentialRampToValueAtTime(f1 * s, t + dur * 0.35); x.frequency.exponentialRampToValueAtTime(f2 * s, t + dur); }
      vib.frequency.value = 38; vg.gain.value = 40 * s; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency);
      lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 3;
      env(g, t, 0.008, a, dur);
      o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
      for (const x of [o, o2, vib]) { x.start(t); x.stop(t + dur + 0.08); }
    }
  }
  /* ---- un objet qui tombe de la table : un « plaf » (et un « tink » de céramique pour la tasse) ---- */
  function plaf(kind = 'soft', k = 1) {
    if (!on || !ready()) return;
    const t0 = ctx.currentTime + 0.003, h = Math.max(0.3, Math.min(1.3, k));
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(kind === 'soft' ? 140 : 200, t0); o.frequency.exponentialRampToValueAtTime(50, t0 + 0.1);
    env(g, t0, 0.002, 0.22 * h, 0.12);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + 0.3);
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    n.buffer = noise(); f.type = 'lowpass'; f.frequency.value = kind === 'soft' ? 700 : 1400;
    env(gn, t0, 0.002, 0.18 * h, 0.08);
    n.connect(f); f.connect(gn); gn.connect(master); n.start(t0); n.stop(t0 + 0.2);
    if (kind === 'mug' || kind === 'pot') {
      for (const [fq, a] of kind === 'mug' ? [[2350, 0.07], [3920, 0.035]] : [[880, 0.06], [1630, 0.03]]) {
        const s = ctx.createOscillator(), gs = ctx.createGain();
        s.type = 'sine'; s.frequency.value = fq * (0.95 + 0.1 * Math.random()); env(gs, t0 + 0.004, 0.002, a * h, 0.22);
        s.connect(gs); gs.connect(master); s.start(t0); s.stop(t0 + 0.35);
      }
    }
  }

  return {
    BPM, BEAT, BEAT0, el, time, seek, tick, punch, whoosh, bell, ding: () => tick2(true), click: () => tick2(false), unlock,
    skate: { roll, grind, pop, flick, catch: () => land(0.15), land, joint, bonk, bail }, pouic, plaf,
    get on() { return on; }, set on(v) { setOn(v); },
    get musicVol() { return VOLS.music; }, set musicVol(v) { VOLS.music = Math.max(0, Math.min(1, +v || 0)); setVol(); saveVols(); },
    get sfxVol() { return VOLS.sfx; }, set sfxVol(v) { VOLS.sfx = Math.max(0, Math.min(1, +v || 0)); if (master) master.gain.setTargetAtTime(sfxGain(), ctx.currentTime, 0.02); saveVols(); },
    get playing() { return on && unlocked && !el.paused; },
  };
}

export { createMusique, BPM, BEAT, BEAT0 };
