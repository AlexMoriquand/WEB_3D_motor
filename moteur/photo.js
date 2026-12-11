// Le mode photo : la scène se fige (les animaux restent en plein mouvement), on choisit l'angle (glisser pour tourner,
// pincer ou molette pour s'approcher, ou les boutons), la lumière (des ambiances, de la plus fidèle aux plus marquées),
// un cadre (vignette douce, bandes de cinéma, polaroïd), puis on enregistre l'image (un fichier .png).
// L'image est copiée juste après avoir été dessinée (main.js appelle afterRender), avec l'ambiance et le cadre choisis.

const LIGHTS = [
  { name: 'Telle quelle', f: 'none' },
  { name: 'Heure dorée', f: 'sepia(0.28) saturate(1.35) brightness(1.06) contrast(1.05) hue-rotate(-8deg)' },
  { name: 'Matin frais', f: 'saturate(0.9) brightness(1.12) contrast(0.96) hue-rotate(12deg)' },
  { name: 'Nuit bleue', f: 'brightness(0.62) saturate(0.75) contrast(1.15) hue-rotate(195deg) sepia(0.15)' },
  { name: 'Éclatante', f: 'saturate(1.6) contrast(1.15) brightness(1.04)' },
  { name: 'Pastel', f: 'saturate(0.65) brightness(1.15) contrast(0.85)' },
  { name: 'Noir et blanc', f: 'grayscale(1) contrast(1.18) brightness(1.04)' },
  { name: 'Vieille photo', f: 'sepia(0.85) contrast(1.05) brightness(0.98) saturate(0.85)' },
];
const FRAMES = ['Sans cadre', 'Vignette', 'Cinéma', 'Polaroïd'];

function createPhoto({ root, canvas, cam, touch, onChange }) {
  root.innerHTML = `
    <div class="ph-bar">
      <div class="ph-group"><span class="ph-lab">Angle</span>
        <button type="button" data-ph="left" aria-label="Tourner à gauche">◀</button><button type="button" data-ph="right" aria-label="Tourner à droite">▶</button>
        <button type="button" data-ph="up" aria-label="Plus haut">▲</button><button type="button" data-ph="down" aria-label="Plus bas">▼</button>
        <button type="button" data-ph="in" aria-label="Plus près">+</button><button type="button" data-ph="out" aria-label="Plus loin">−</button></div>
      <div class="ph-group"><span class="ph-lab">Lumière</span><button type="button" data-ph="lprev" aria-label="Lumière précédente">◀</button><b id="ph-light"></b><button type="button" data-ph="lnext" aria-label="Lumière suivante">▶</button></div>
      <div class="ph-group"><span class="ph-lab">Cadre</span><button type="button" data-ph="fprev" aria-label="Cadre précédent">◀</button><b id="ph-frame"></b><button type="button" data-ph="fnext" aria-label="Cadre suivant">▶</button></div>
      <div class="ph-group ph-main"><button type="button" class="ph-shot" data-ph="shot">Enregistrer la photo</button><button type="button" class="ph-quit" data-ph="quit">Quitter</button></div>
      <p class="ph-hint desk-only">Glisse pour tourner, molette pour t'approcher · flèches, + et − · L lumière · K cadre · Entrée : enregistrer · Échap : quitter</p>
      <p class="ph-hint touch-only">Glisse pour tourner, pince pour t'approcher</p>
    </div>
    <div class="ph-vig" id="ph-vig"></div><div class="ph-cine" id="ph-cine"><i></i><i></i></div>
    <div class="ph-flash" id="ph-flash"></div><div class="ph-done" id="ph-done" hidden></div>`;
  const $ = s => root.querySelector(s);
  const S = { on: false, light: 0, frame: 1, want: false, cam0: null };
  function apply() {
    $('#ph-light').textContent = LIGHTS[S.light].name; $('#ph-frame').textContent = FRAMES[S.frame];
    canvas.style.filter = S.on && LIGHTS[S.light].f !== 'none' ? LIGHTS[S.light].f : '';
    root.dataset.frame = String(S.frame);
    touch();
  }
  function open() {
    if (S.on) return;
    S.on = true; S.cam0 = { az: cam.az, el: cam.el, dist: cam.dist };
    root.hidden = false; document.body.classList.add('photomode');
    apply(); onChange && onChange(true);
  }
  function close() {
    if (!S.on) return;
    S.on = false; root.hidden = true; document.body.classList.remove('photomode');
    canvas.style.filter = '';
    onChange && onChange(false); touch();
  }
  function act(a) {
    if (a === 'left') cam.vaz = -0.035; else if (a === 'right') cam.vaz = 0.035;
    else if (a === 'up') cam.vel = 0.02; else if (a === 'down') cam.vel = -0.02;
    else if (a === 'in') cam.dist *= 0.88; else if (a === 'out') cam.dist *= 1.12;
    else if (a === 'lnext') S.light = (S.light + 1) % LIGHTS.length; else if (a === 'lprev') S.light = (S.light + LIGHTS.length - 1) % LIGHTS.length;
    else if (a === 'fnext') S.frame = (S.frame + 1) % FRAMES.length; else if (a === 'fprev') S.frame = (S.frame + FRAMES.length - 1) % FRAMES.length;
    else if (a === 'shot') S.want = true;
    else if (a === 'quit') { close(); return; }
    apply();
  }
  root.querySelectorAll('[data-ph]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); act(b.dataset.ph); }));
  function key(code) {
    const m = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
      Equal: 'in', NumpadAdd: 'in', Minus: 'out', NumpadSubtract: 'out', KeyL: 'lnext', KeyK: 'fnext', Enter: 'shot', Space: 'shot', KeyP: 'quit' }[code];
    if (!m) return false;
    act(m); return true;
  }

  // l'image vient d'être dessinée : on la copie (ambiance et cadre compris) et on l'enregistre
  function afterRender(cv) {
    if (!S.on || !S.want) return;
    S.want = false;
    const w = cv.width, h = cv.height, pol = S.frame === 3, pad = pol ? Math.round(w * 0.045) : 0, bottom = pol ? Math.round(h * 0.16) : 0;
    const out = document.createElement('canvas'); out.width = w + 2 * pad; out.height = h + pad + bottom;
    const g = out.getContext('2d');
    if (pol) { g.fillStyle = '#fbf8f1'; g.fillRect(0, 0, out.width, out.height); }
    const f = LIGHTS[S.light].f;
    if (f !== 'none' && 'filter' in g) g.filter = f;
    g.drawImage(cv, pad, pad);
    g.filter = 'none';
    if (S.frame === 1) {                                         // vignette douce
      const r = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,0.55)');
      g.fillStyle = r; g.fillRect(0, 0, w, h);
    } else if (S.frame === 2) {                                  // bandes de cinéma
      const b = Math.round(h * 0.11); g.fillStyle = '#000'; g.fillRect(0, 0, w, b); g.fillRect(0, h - b, w, b);
    } else if (pol) {
      g.fillStyle = '#3b352c'; g.font = `${Math.round(bottom * 0.3)}px "Segoe Print", "Bradley Hand", cursive`;
      g.textAlign = 'center'; g.fillText('ChatMalo', out.width / 2, h + pad + bottom * 0.6);
    }
    const name = 'chatmalo-' + new Date().toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.png';
    out.toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      const done = $('#ph-done'); done.textContent = 'Photo enregistrée : ' + name; done.hidden = false;
      clearTimeout(done._t); done._t = setTimeout(() => { done.hidden = true; }, 2600);
    }, 'image/png');
    const fl = $('#ph-flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');   // l'éclair de l'appareil
  }

  return { open, close, key, afterRender, get on() { return S.on; }, S };
}

export { createPhoto, LIGHTS };
