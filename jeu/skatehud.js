// L'écran du skate : le score de la session et le meilleur combo, la suite de figures en cours (avec son
// multiplicateur), la réception (« Propre ! », « Limite… »), la chute, la jauge d'équilibre du 50-50, la charge du pop,
// les commandes (clavier : un rappel en bas ; téléphone : des gestes n'importe où sur l'écran, rappelés en bas, une flèche
// s'affiche là où le doigt a glissé ; le rond garde la marche ; la croix, en haut, fait descendre de la planche).
// Le timing de la figure après l'ollie : « Parfait ! » (points × 1,5), « Trop tard ! » (la planche n'est pas rattrapée).
// Tout se fabrique ici, en DOM ; main.js lui passe les événements de la planche (world/skate.js) à chaque image.

const KEYS_HELP = 'Z pousser · S freiner · Q D tourner · Espace ollie, puis en l\'air : J kickflip · K shove-it · L treflip · U heelflip · I varial · O 360 shove · Y impossible · G 50-50 · H boardslide · F descendre';
const TOUCH_HELP = 'Glisse ↑ : ollie, puis glisse une figure en l\'air (← → ↓ ↗ ↖ ↘ ↙) · doigt posé : 50-50 · Menu › Tuto skate';
const HOW = { propre: 'Propre !', limite: 'Limite…' };
const WHY = { tard: 'Trop tard !', figure: 'Pas fini la figure !', mur: 'Dans le mur !', barre: 'Tombé de la barre !', muret: 'Tombé du muret !', travers: 'Reçu de travers !' };

function createSkateHud({ root, input, quit }) {
  root.innerHTML = `
    <div class="sk-top"><b>Skate</b><span class="sk-score">0</span><span class="sk-best"><i>Meilleur combo</i> <em>0</em></span><button type="button" class="sk-x" aria-label="Descendre de la planche">×</button></div>
    <div class="sk-line" aria-live="polite"><span class="sk-tricks"></span><span class="sk-pts"></span></div>
    <div class="sk-pop"></div>
    <div class="sk-bal" hidden><i></i><b></b><span>Équilibre</span></div>
    <div class="sk-charge" hidden><i></i></div>
    <p class="sk-help desk-only">${KEYS_HELP}</p>
    <p class="sk-help sk-touch touch-only">${TOUCH_HELP}</p>
    <div class="sk-swipes" aria-hidden="true"></div>`;
  const $ = s => root.querySelector(s);
  const score = $('.sk-score'), best = $('.sk-best em'), tricks = $('.sk-tricks'), ptsEl = $('.sk-pts'), popEl = $('.sk-pop');
  const bal = $('.sk-bal'), needle = $('.sk-bal b'), charge = $('.sk-charge'), chargeBar = $('.sk-charge i');
  $('.sk-x').addEventListener('click', e => { e.preventDefault(); quit(); });
  // les boutons du téléphone : Ollie et 50-50 se tiennent (Ollie tenu charge le pop) ; les figures partent au toucher
  root.querySelectorAll('.sk-b').forEach(b => {
    const t = b.dataset.t, hold = t === 'ollie' || t === 'grind';
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (_) { /* pointeur déjà relâché */ } b.classList.add('on'); input(t, true); });
    const up = e => { if (!b.classList.contains('on')) return; b.classList.remove('on'); if (hold) input(t, false); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  let shown = false, lineT = 0, lastScore = -1;
  const pop = (txt, cls) => {
    const d = document.createElement('div');
    d.className = 'sk-msg ' + (cls || ''); d.textContent = txt;
    popEl.appendChild(d); setTimeout(() => d.remove(), 1500);
  };
  function show(on) {
    if (on === shown) return;
    shown = on; root.hidden = !on; document.body.classList.toggle('skating', on);
    if (!on) { tricks.textContent = ''; ptsEl.textContent = ''; bal.hidden = true; charge.hidden = true; popEl.textContent = ''; }
  }
  // à chaque image : les événements de la planche, puis l'état (combo en cours, équilibre, charge)
  function update(dt, sk) {
    const st = sk.st;
    show(st.on);
    for (const E of st.events.splice(0)) {
      if (E.kind === 'trick') { lineT = 0; }
      else if (E.kind === 'land') {
        pop((HOW[E.how] || 'Propre !') + '  +' + E.pts.toLocaleString('fr-FR'), E.how === 'limite' ? 'meh' : E.mult >= 3 ? 'huge' : 'good');
        tricks.textContent = E.combo.join(' + ') + (E.mult > 1 ? '  × ' + E.mult : ''); ptsEl.textContent = ''; lineT = 1.6;
      } else if (E.kind === 'record' && E.pts >= 600) pop('Nouveau record !', 'rec');
      else if (E.kind === 'bail') { pop(WHY[E.why] || 'Chute !', 'bail'); tricks.textContent = ''; ptsEl.textContent = ''; lineT = 0; }
      else if (E.kind === 'wobble') pop('Oups…', 'meh');
      else if (E.kind === 'timing') { if (E.q === 'parfait') pop('Parfait !', 'huge'); else if (E.q === 'ollie') pop('Ollie d\'abord, puis la figure', 'meh'); }
    }
    if (!st.on) return;
    // la suite en cours (tant qu'elle n'est pas reçue) : les figures, les points, le multiplicateur
    // (la figure en l'air s'affiche tout de suite, elle ne compte qu'à la réception)
    const a = st.air, cur = a && a.popped && a.trick && !a.counted ? a.T : null, names = cur ? [...st.combo, cur.name] : st.combo;
    if (names.length) {
      tricks.textContent = names.join(' + ');
      const n = names.length, p = st.comboPts + (cur ? cur.pts : 0);
      ptsEl.textContent = Math.round(p).toLocaleString('fr-FR') + (n > 1 ? ' × ' + n : '');
      lineT = 0.01;
    } else if (lineT > 0) { lineT -= dt; if (lineT <= 0) { tricks.textContent = ''; ptsEl.textContent = ''; } }
    if (st.score !== lastScore) { lastScore = st.score; score.textContent = st.score.toLocaleString('fr-FR'); best.textContent = st.best.toLocaleString('fr-FR'); }
    // l'équilibre sur la barre ou le muret : l'aiguille dérive, il faut la ramener au milieu (gauche, droite)
    const g = st.grind && sk.B.mode === 'grind';
    bal.hidden = !g;
    if (g) { const b = Math.max(-1, Math.min(1, st.grind.bal)); needle.style.left = (50 + 46 * b).toFixed(1) + '%'; bal.classList.toggle('warn', Math.abs(b) > 0.65); }
    // la charge du pop (Espace ou Ollie tenu)
    charge.hidden = !st.chargeOn;
    if (st.chargeOn) chargeBar.style.width = (100 * Math.min(1, st.charge)).toFixed(0) + '%';
  }
  // la trace d'un geste : une flèche qui file dans le sens du doigt, là où il a glissé
  const swipes = $('.sk-swipes'), ANG = { e: 0, ne: -45, n: -90, nw: -135, w: 180, sw: 135, s: 90, se: 45 };
  function gesture(dir, x, y) {
    const d = document.createElement('i');
    d.style.left = x + 'px'; d.style.top = y + 'px'; d.style.setProperty('--a', ANG[dir] + 'deg');
    swipes.appendChild(d); setTimeout(() => d.remove(), 900);
  }
  return { update, show, gesture, get shown() { return shown; } };
}

export { createSkateHud };
