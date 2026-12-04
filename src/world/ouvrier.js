// Un ouvrier (Web Worker) qui construit une partie des maillages pendant que le jeu fait le reste :
// - « decor » : il refait toute la suite des maillages du décor (decor.js) et ne calcule que sa part, choisie pour que
//   les ouvriers aient à peu près autant de travail chacun (les plus gros maillages d'abord, au moins chargé) ;
// - « creature » : le chat tricolore ou le berger, entier.
import { JOBS } from './sdfmesh.js?v=bcd1dee125';
import { buildDecor } from './decor.js?v=bcd1dee125';
import { buildKitten, buildCreature } from '../kitten/mesh.js?v=bcd1dee125';
import { shadeVertex as shadeCalico } from '../kitten/coat.js?v=bcd1dee125';
import { shadeVertex as shadeAussie } from '../aussie/coat.js?v=bcd1dee125';
import * as AUSSIE_SHAPE from '../aussie/shape.js?v=bcd1dee125';
import { AUSSIE_RIG } from '../aussie/rig.js?v=bcd1dee125';

// les tableaux typés d'un objet (et de ses sous-objets), pour les transférer sans copie
function buffers(o, out = new Set()) {
  if (!o || typeof o !== 'object') return out;
  if (ArrayBuffer.isView(o)) { out.add(o.buffer); return out; }
  for (const k in o) buffers(o[k], out);
  return out;
}

onmessage = async e => {
  const d = e.data;
  try {
    if (d.kind === 'decor') {
      const { k, K } = d;
      // 1. un premier passage à vide : le coût de chaque maillage (taille de sa zone / taille des cellules)
      JOBS.n = 0; JOBS.cost = []; JOBS.own = () => false;
      buildDecor();
      const cost = JOBS.cost; JOBS.cost = null;
      // 2. répartition : du plus cher au moins cher, chacun va à l'ouvrier le moins chargé (même calcul chez tous)
      const order = cost.map((c, i) => [c, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
      const load = new Array(K).fill(0), owner = [];
      for (const [c, i] of order) { let b = 0; for (let j = 1; j < K; j++) if (load[j] < load[b]) b = j; owner[i] = b; load[b] += c; }
      // 3. le vrai passage : seulement les siens
      JOBS.n = 0; JOBS.own = n => owner[n] === k; JOBS.done = {};
      buildDecor();
      const res = JOBS.done; JOBS.done = null; JOBS.own = null;
      postMessage({ ok: true, res }, [...buffers(res)]);
    } else if (d.kind === 'creature') {
      const m = d.which === 'dog'
        ? await buildCreature(() => {}, { sdf: AUSSIE_SHAPE.sdf, grad: AUSSIE_SHAPE.grad, shade: shadeAussie, skin: AUSSIE_RIG.skinWeights, box: AUSSIE_SHAPE.BOX, cell: 0.2, smooth: 6 })
        : await buildKitten(() => {}, shadeCalico);
      postMessage({ ok: true, res: m }, [...buffers(m)]);
    }
  } catch (err) { postMessage({ ok: false, err: String(err && err.stack || err) }); }
};
