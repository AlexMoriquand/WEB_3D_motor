// Un ouvrier (Web Worker) qui construit une partie des maillages pendant que la page fait le reste.
// Il ne connaît aucun décor ni aucun animal : on lui donne les adresses des modules à charger.
// - « decor » : mods = les modules du décor (chacun exporte construireDecor()), toujours dans le même ordre.
//   Il refait toute la suite des maillages et ne calcule que sa part (k sur K), choisie pour que les ouvriers aient à peu
//   près autant de travail chacun (les plus gros maillages d'abord, à l'ouvrier le moins chargé) ;
// - « appel » : mod, fn, args : il charge le module et appelle sa fonction (une créature entière, par exemple).
import { JOBS } from './sdf.js?v=3a843b11ee';

// les tableaux typés d'un objet (et de ses sous-objets), pour les transférer sans copie
function buffers(o, out = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (ArrayBuffer.isView(o)) { out.add(o.buffer); return out; }
  for (const k in o) buffers(o[k], out);
  return out;
}

// toute la suite du décor : chaque module, dans l'ordre
const decorDe = mods => mods.map(m => m.construireDecor());

onmessage = async e => {
  const d = e.data;
  try {
    if (d.kind === 'decor') {
      const { k, K } = d, mods = await Promise.all(d.mods.map(u => import(u)));
      // 1. un premier passage à vide : le coût de chaque maillage (taille de sa zone / taille des cellules)
      JOBS.n = 0; JOBS.cost = []; JOBS.own = () => false;
      decorDe(mods);
      const cost = JOBS.cost; JOBS.cost = null;
      // 2. répartition : du plus cher au moins cher, chacun va à l'ouvrier le moins chargé (même calcul chez tous)
      const order = cost.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      const load = new Array(K).fill(0), owner = [];
      for (const [c, i] of order) { let b = 0; for (let j = 1; j < K; j++) if (load[j] < load[b]) b = j; owner[i] = b; load[b] += c; }
      // 3. le vrai passage : seulement les siens
      JOBS.n = 0; JOBS.own = n => owner[n] === k; JOBS.done = {};
      decorDe(mods);
      const res = JOBS.done; JOBS.done = null; JOBS.own = null;
      postMessage({ ok: true, res }, [...buffers(res)]);
    } else if (d.kind === 'appel') {
      const m = await import(d.mod), res = await m[d.fn](...(d.args || []));
      postMessage({ ok: true, res }, [...buffers(res)]);
    }
  } catch (err) { postMessage({ ok: false, err: String(err && err.stack || err) }); }
};
