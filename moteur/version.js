/* Toujours la dernière version (script classique, chargé dans la tête de chaque page, juste après la ligne
   window.CHATMALO_VERSION = { v, t } que l'outil d'empaquetage remplit). À l'ouverture, en revenant sur l'onglet et
   chaque minute, la page demande au site son numéro de version (version.json, à la racine du site) sans passer par
   aucun cache. Si le site a plus récent que cette page, elle se recharge sur une adresse neuve (?v=…) que ni le
   navigateur ni GitHub Pages n'ont gardée en mémoire. Les fichiers portent le même numéro (?v=…), donc jamais de
   mélange entre anciens et nouveaux fichiers. Après 3 minutes de partie, une bulle (#maj) le propose au lieu de recharger. */
(function () {
  var V = window.CHATMALO_VERSION || { v: 'dev', t: 0 };
  if (V.v === 'dev' || location.protocol === 'file:' || !window.fetch) return;
  var src = document.currentScript && document.currentScript.src;
  var json = src ? new URL('../version.json', src).href.split('?')[0] : 'version.json';
  var t0 = Date.now(), last = null, later = null;
  function go(r) {
    var u = new URL(location.href);
    if (u.searchParams.get('v') === r.v) return;          // déjà sur cette adresse : pas de boucle
    u.searchParams.set('v', r.v); location.replace(u.href);
  }
  function check(auto) {
    fetch(json + '?t=' + Date.now(), { cache: 'no-store' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (r) {
        if (!r || !r.v || r.v === V.v || !(r.t > V.t)) return;
        last = r;
        if (auto || Date.now() - t0 < 180000) { go(r); return; }
        var b = document.getElementById('maj'); if (b && later !== r.v) b.hidden = false;   // en pleine partie : on propose
      })
      .catch(function () {});
  }
  check(true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(true); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) check(true); });
  setInterval(function () { if (!document.hidden) check(false); }, 60000);
  document.addEventListener('click', function (e) {
    if (!e.target || !e.target.closest) return;
    if (e.target.closest('#maj-x')) { document.getElementById('maj').hidden = true; later = last && last.v; return; }   // la croix : plus tard
    if (last && e.target.closest('#maj')) go(last);
  });
})();
