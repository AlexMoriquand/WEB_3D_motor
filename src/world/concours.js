// Le concours de boxe en musique : trois rounds contre le punching-ball, calés sur le tempo de la musique (85 temps
// par minute). Des coups arrivent sur une piste, chacun sur un temps : on appuie sur la bonne flèche (ou Z Q S D,
// ou les gros boutons sur téléphone) au moment où il passe dans le rond.
//   ← crochet gauche · → crochet droit · ↑ direct · ↓ uppercut
// Chaque frappe reçoit son verdict, qui s'affiche et s'anime : « Parfait ! », « Bien », « Trop tôt », « Trop tard »,
// « Raté », « Mauvais coup ». Plus on enchaîne en rythme, plus la jauge de force monte et plus l'animal cogne fort :
// le sac part loin, l'image s'arrête un instant, la caméra tremble, un « BAM ! » éclate (main.js), la musique se tasse.
// La jauge de rythme suit la justesse des dernières frappes. À la fin : score, meilleure série, précision, médaille, record.
// Round 3, le boss final : le sac laisse la place à un énorme coussin en forme de souris (world/boss.js). Il a sa jauge
// de vie, que les coups en rythme font fondre ; entre deux coups, et après chaque coup raté, il riposte (« pouic ! »).
// Mis K.O. avant la cloche : il tourne sur lui-même, sonné, et le score prend un gros bonus.
import { BEAT, BEAT0 } from '../audio/musique.js?v=bcd1dee125';

const TYPES = {
  left: { p: 'h', arm: -1, label: 'Crochet gauche', glyph: '←' },
  right: { p: 'h', arm: 1, label: 'Crochet droit', glyph: '→' },
  up: { p: 'c', arm: 0, label: 'Direct', glyph: '↑' },
  down: { p: 'u', arm: 0, label: 'Uppercut', glyph: '↓' },
};
const ORDER = ['left', 'up', 'right', 'down'];
// les trois rounds : temps (comptés depuis le début du round) où tombent les coups demandés
const cum = (gaps, n) => { const o = [0]; for (let i = 1; i < n; i++) o.push(o[i - 1] + gaps[(i - 1) % gaps.length]); return o; };
const ROUNDS = [cum([2], 12), cum([2, 2, 1, 3], 16), cum([1, 1, 2], 20)];
const WIN = { perfect: 0.075, good: 0.15, late: 0.32 };          // fenêtres de jugement (secondes, de part et d'autre du temps)
const START_BEAT = 8;                                           // le concours commence sur ce temps du morceau (avant, l'intro est très douce)
const KEY = 'chatmalo-boxe-record';

function createConcours({ musique, acti, root, onState }) {
  const $ = s => root.querySelector(s);
  root.innerHTML = `
    <div class="bx-top"><b id="bx-round">Round 1/3</b><span class="bx-score"><i>Score</i> <b id="bx-score">0</b></span><button type="button" class="bx-x" id="bx-x" aria-label="Arrêter le concours">×</button></div>
    <div class="bx-gauges">
      <div class="bx-g"><span>Force</span><i id="bx-force"><b></b></i></div>
      <div class="bx-g"><span>Rythme</span><i id="bx-rythme"><b></b></i></div>
      <div class="bx-combo" id="bx-combo"></div>
      <div class="bx-g bx-boss" id="bx-boss-g"><span>Souris</span><i id="bx-hp"><b></b></i></div>
    </div>
    <div class="bx-lane" id="bx-lane"><div class="bx-ring" id="bx-ring"></div></div>
    <div class="bx-help desk-only">Flèches ou Z Q S D : ← crochet gauche · → crochet droit · ↑ direct · ↓ uppercut — Échap pour arrêter</div>
    <div class="bx-pads touch-only">${ORDER.map(k => `<button type="button" data-bx="${k}"><b>${TYPES[k].glyph}</b><span>${TYPES[k].label}</span></button>`).join('')}</div>
    <div class="bx-banner" id="bx-banner"></div>
    <div class="bx-pops" id="bx-pops"></div>
    <div class="bx-end" id="bx-end" hidden></div>`;
  const lane = $('#bx-lane'), ring = $('#bx-ring'), pops = $('#bx-pops'), banner = $('#bx-banner'), endCard = $('#bx-end');
  const forceBar = $('#bx-force b'), rythBar = $('#bx-rythme b'), hpBar = $('#bx-hp b');
  const BOSS_KO = 1000;                                           // le bonus du K.O.
  const S = { on: false, who: 'cat', phase: 'idle', cues: [], streak: 0, best: 0, force: 0.45, ryth: 0.5, score: 0, round: 0, n: { perfect: 0, good: 0, off: 0, miss: 0 }, marks: [], lastBeat: -1 };

  const beatT = b => BEAT0 + b * BEAT;                            // le temps du morceau où tombe le temps n° b
  function plan() {
    // un plan de concours : bannière et décompte avant chaque round, puis les coups, puis la cloche
    const cues = [], marks = [];
    let b = START_BEAT, last = null;
    ROUNDS.forEach((offs, r) => {
      marks.push({ b, kind: 'round', r });                       // « Round n » + cloche
      for (let i = 0; i < 3; i++) marks.push({ b: b + 4 + i, kind: 'count', n: 3 - i });
      marks.push({ b: b + 7, kind: 'go' });
      const b0 = b + 8;
      // le boss riposte entre deux coups, quand la musique laisse un temps libre
      if (r === 2) for (let i = 0; i < offs.length - 1; i++) if (offs[i + 1] - offs[i] >= 2) marks.push({ b: b0 + offs[i] + 1, kind: 'riposte' });
      for (const o of offs) {
        let k; do { k = ORDER[Math.floor(Math.random() * 4)]; } while (k === last && Math.random() < 0.6);
        last = k;
        cues.push({ b: b0 + o, t: beatT(b0 + o), k, r, done: false, el: null });
      }
      b = b0 + offs[offs.length - 1] + 3;
      marks.push({ b, kind: 'endRound', r });
      b += 2;
    });
    marks.push({ b: b + 1, kind: 'final' });
    marks.sort((p, q) => p.b - q.b);
    return { cues, marks };
  }

  /* ---- les petits textes animés ---- */
  function pop(txt, cls, big = false) {
    const d = document.createElement('div');
    d.className = 'bx-pop ' + cls + (big ? ' big' : '');
    d.textContent = txt;
    d.style.setProperty('--dx', ((Math.random() - 0.5) * 30).toFixed(0) + 'px');
    pops.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }
  function showBanner(txt, cls = '') {
    banner.className = 'bx-banner show ' + cls; banner.textContent = txt;
    banner.style.animation = 'none'; void banner.offsetWidth; banner.style.animation = '';
  }

  /* ---- départ, arrêt ---- */
  function start(A, who) {
    stop(true);
    S.on = true; S.who = who; S.phase = 'wait'; S.streak = 0; S.best = 0; S.force = 0.45; S.ryth = 0.5; S.score = 0; S.round = 0; S.hp = 1; S.ko = false;
    root.classList.remove('boss');
    S.n = { perfect: 0, good: 0, off: 0, miss: 0 };
    const P = plan(); S.cues = P.cues; S.marks = P.marks; S.mi = 0;
    for (const c of S.cues) {
      const e = document.createElement('div'); e.className = 'bx-cue c-' + c.k;
      e.innerHTML = `<b>${TYPES[c.k].glyph}</b><span>${TYPES[c.k].label}</span>`;
      e.style.display = 'none'; lane.appendChild(e); c.el = e;
    }
    endCard.hidden = true; root.hidden = false; document.body.classList.add('boxing');
    $('#bx-round').textContent = 'Round 1/3'; $('#bx-score').textContent = '0'; $('#bx-combo').textContent = '';
    showBanner(who === 'cat' ? 'Le chat se met en garde…' : 'Le berger se met en garde…', 'small');
    acti.st.contest = true;
    onState && onState(true);
  }
  function stop(silent = false) {
    if (!S.on && root.hidden) return;
    S.on = false; S.phase = 'idle';
    for (const c of S.cues) if (c.el) c.el.remove();
    S.cues = [];
    root.hidden = true; document.body.classList.remove('boxing'); root.classList.remove('boss');
    if (acti.setBoss) acti.setBoss(false);
    if (acti.st.kind === 'boxe' && acti.st.contest) acti.st.contest = 'end';   // il retombe sur ses quatre pattes
    if (!silent) onState && onState(false);
  }

  /* ---- une frappe du joueur ---- */
  function key(k) {
    if (!S.on) return;
    if (S.phase === 'end') return;
    const T = TYPES[k]; if (!T) return;
    const now = musique.time();
    if (S.phase !== 'play') { acti.punch(T.p, T.arm, 0.4); return; }   // avant le début : il s'échauffe
    let best = null, bd = 1e9;
    for (const c of S.cues) { if (c.done) continue; const d = Math.abs(now - c.t); if (d < bd) { bd = d; best = c; } if (c.t > now + 1) break; }
    if (!best || bd > WIN.late) {                                   // rien à frapper maintenant
      pop('Hors temps', 'off'); S.streak = 0; grade(0.15);
      acti.punch(T.p, T.arm, 0.35); musique.whoosh();
      return;
    }
    best.done = true; best.el.classList.add('hit');
    const d = now - best.t;
    if (best.k !== k) {
      pop('Mauvais coup !', 'wrong'); S.streak = 0; S.n.miss++; grade(0.1); best.el.classList.add('bad');
      acti.punch(T.p, T.arm, 0.4); musique.whoosh();
      bossRiposte(0.7);
      return;
    }
    let g, txt, cls, pts;
    if (Math.abs(d) <= WIN.perfect) { g = 1; txt = 'Parfait !'; cls = 'perfect'; pts = 100; S.n.perfect++; }
    else if (Math.abs(d) <= WIN.good) { g = 0.7; txt = 'Bien'; cls = 'good'; pts = 60; S.n.good++; }
    else { g = 0.3; txt = d < 0 ? 'Trop tôt' : 'Trop tard'; cls = d < 0 ? 'early' : 'late'; pts = 15; S.n.off++; }
    if (g >= 0.7) { S.streak++; S.best = Math.max(S.best, S.streak); } else S.streak = 0;
    // la force : elle monte avec la série en rythme ; un coup parfait en ajoute encore
    S.force = Math.min(2.6, 0.45 + 0.16 * S.streak + (g === 1 ? 0.15 : 0));
    const power = g >= 0.7 ? S.force : 0.45;
    grade(g);
    S.score += Math.round(pts * (g >= 0.7 ? power : 1));
    pop(txt, cls, g === 1);
    if (g === 1 && S.force >= 2.5) pop('SUPER COUP !', 'super', true);
    else if (g >= 0.7 && S.streak > 0 && S.streak % 5 === 0) pop('Série ×' + S.streak, 'combo', true);
    if (g === 1) musique.ding();
    acti.punch(T.p, T.arm, power);
    musique.punch(power);
    // le boss : sa vie fond avec les coups en rythme ; à zéro, K.O.
    if (S.round === 2 && !S.ko && acti.bag.boss) {
      S.hp = Math.max(0, S.hp - (g === 1 ? 0.075 : g >= 0.7 ? 0.05 : 0.015) * (0.8 + 0.2 * power));
      if (S.hp <= 0) {
        S.ko = true; S.score += BOSS_KO; acti.bossKO();
        showBanner('K.O. !', 'go'); pop('La souris est sonnée ! +' + BOSS_KO, 'super', true);
        musique.pouic(2.2); setTimeout(() => musique.bell(3), 250);
      }
    }
  }
  // la riposte du boss (entre deux coups, ou après un coup raté) : il fonce sur le boxeur, « pouic ! »
  function bossRiposte(k = 1) {
    if (S.round !== 2 || S.ko || !acti.bag.boss || S.phase !== 'play') return;
    if (acti.riposte(k)) { musique.pouic(k); pop('Pouic !', 'pouic', k >= 1); }
  }
  function grade(g) { S.ryth += (g - S.ryth) * 0.22; }

  /* ---- chaque image ---- */
  function update() {
    if (!S.on) return;
    const now = musique.time();
    if (S.phase === 'wait') {                                        // il se met en place devant le sac : le morceau repart d'un temps fort
      if (acti.st.kind !== 'boxe') { stop(); return; }
      if (acti.st.phase === 'box') { musique.seek(beatT(START_BEAT) - 0.25); S.phase = 'play'; S.mi = 0; }
      return;
    }
    // les repères : bannières, décompte, cloches
    while (S.mi < S.marks.length && now >= beatT(S.marks[S.mi].b) - 0.02) {
      const m = S.marks[S.mi++];
      if (m.kind === 'round' && m.r === 2) {                       // le boss final : le sac disparaît, la souris géante arrive
        S.round = 2; $('#bx-round').textContent = 'Round 3/3 · Boss'; showBanner('Boss final : la Souris géante !', 'boss');
        acti.setBoss(true); root.classList.add('boss'); musique.bell(1); setTimeout(() => musique.pouic(1.4), 380);
      } else if (m.kind === 'round') { S.round = m.r; $('#bx-round').textContent = 'Round ' + (m.r + 1) + '/3'; showBanner('Round ' + (m.r + 1)); musique.bell(1); }
      else if (m.kind === 'riposte') bossRiposte(1);
      else if (m.kind === 'count') { showBanner(String(m.n), 'count'); musique.click(); }
      else if (m.kind === 'go') { showBanner('Boxe !', 'go'); musique.click(); }
      else if (m.kind === 'endRound') { showBanner(m.r < 2 ? 'Fin du round ' + (m.r + 1) : 'Fin du combat !', 'small'); musique.bell(2); }
      else if (m.kind === 'final') finish();
    }
    if (S.phase !== 'play') return;
    // la piste : chaque coup glisse vers le rond et y arrive pile sur son temps
    const W = lane.clientWidth, x0 = ring.offsetLeft + ring.offsetWidth / 2, ahead = 3.2 * BEAT, pxs = (W - x0 - 20) / ahead;
    for (const c of S.cues) {
      const dt = c.t - now;
      if (!c.done && dt < -WIN.late) { c.done = true; c.el.classList.add('miss'); pop('Raté', 'miss'); S.streak = 0; S.n.miss++; grade(0); S.force = 0.45; bossRiposte(0.8); }
      if (dt > ahead || dt < -0.6) { c.el.style.display = 'none'; continue; }
      c.el.style.display = '';
      c.el.style.transform = `translate(${(x0 + dt * pxs).toFixed(1)}px, -50%)`;
      c.el.style.opacity = dt < 0 ? Math.max(0, 1 + dt / 0.6).toFixed(2) : '1';
    }
    // le rond bat la mesure
    const ph = ((now - BEAT0) / BEAT) % 1, pulse = Math.exp(-((ph + 1) % 1) * 7);
    ring.style.transform = `translate(-50%, -50%) scale(${(1 + 0.18 * pulse).toFixed(3)})`;
    forceBar.style.width = (100 * (S.force - 0.45) / (2.6 - 0.45)).toFixed(1) + '%';
    forceBar.parentNode.classList.toggle('max', S.force >= 2.5);
    rythBar.style.width = (100 * S.ryth).toFixed(1) + '%';
    hpBar.style.width = (100 * S.hp).toFixed(1) + '%';
    $('#bx-score').textContent = S.score;
    $('#bx-combo').textContent = S.streak >= 2 ? 'Série ×' + S.streak : '';
  }

  function finish() {
    S.phase = 'end';
    const tot = S.cues.length, acc = Math.round(100 * (S.n.perfect + S.n.good) / tot);
    const medal = acc >= 85 ? ['Médaille d’or', 'gold'] : acc >= 65 ? ['Médaille d’argent', 'silver'] : acc >= 40 ? ['Médaille de bronze', 'bronze'] : null;
    let rec = {};
    try { rec = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { rec = {}; }
    const isRec = S.score > (rec[S.who] || 0);
    if (isRec) { rec[S.who] = S.score; try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) { /* rien */ } }
    endCard.innerHTML = `
      <h3>${S.who === 'cat' ? 'Le chat' : 'Le berger'} a fini ses trois rounds</h3>
      ${medal ? `<div class="bx-medal ${medal[1]}">${medal[0]}</div>` : '<div class="bx-medal none">Pas de médaille cette fois</div>'}
      <dl><dt>Score</dt><dd>${S.score}${isRec ? ' <em>record !</em>' : ''}</dd>
      <dt>Boss souris</dt><dd>${S.ko ? 'K.O. ! <em>+' + BOSS_KO + '</em>' : 'il a tenu bon (' + Math.round(100 * S.hp) + ' % de vie)'}</dd>
      <dt>Précision</dt><dd>${acc} %</dd><dt>Parfaits</dt><dd>${S.n.perfect} sur ${tot}</dd><dt>Meilleure série</dt><dd>${S.best}</dd></dl>
      <div class="bx-btns"><button type="button" id="bx-again">Rejouer</button><button type="button" id="bx-quit">Terminer</button></div>`;
    endCard.hidden = false;
    endCard.querySelector('#bx-again').onclick = () => { const A = acti.st.kind === 'boxe'; if (A) { const w = S.who; again(w); } else stop(); };
    endCard.querySelector('#bx-quit').onclick = () => stop();
    for (const c of S.cues) if (c.el) c.el.style.display = 'none';
  }
  let again = () => {};
  root.querySelector('#bx-x').addEventListener('click', () => stop());
  root.querySelectorAll('[data-bx]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); key(b.dataset.bx); b.classList.remove('tap'); void b.offsetWidth; b.classList.add('tap'); }));

  return {
    S, start, stop, key, update, pop,
    set again(f) { again = f; },
    get on() { return S.on; },
  };
}

export { createConcours, TYPES };
