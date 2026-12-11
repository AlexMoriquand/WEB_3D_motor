// Ce que les ouvriers (moteur/ouvrier.js) construisent pour la page des animaux : le décor (salon, jardin, accessoires)
// et les deux animaux à fourrure, chacun dans son ouvrier.
import { buildDecor } from './decor/decor.js?v=3a843b11ee';
import { buildCreature } from '../moteur/creature.js?v=3a843b11ee';
import { buildKitten } from './chat/maillage.js?v=3a843b11ee';
import { shadeVertex as shadeCalico } from './chat/robe.js?v=3a843b11ee';
import { shadeVertex as shadeAussie } from './berger/robe.js?v=3a843b11ee';
import * as AUSSIE_SHAPE from './berger/forme.js?v=3a843b11ee';
import { AUSSIE_RIG } from './berger/squelette.js?v=3a843b11ee';

const construireDecor = () => buildDecor();
const chat = (report = () => {}) => buildKitten(report, shadeCalico);
const berger = (report = () => {}) => buildCreature(report, { sdf: AUSSIE_SHAPE.sdf, grad: AUSSIE_SHAPE.grad, shade: shadeAussie, skin: AUSSIE_RIG.skinWeights, box: AUSSIE_SHAPE.BOX, cell: 0.2, smooth: 6 });

export { construireDecor, chat, berger };
