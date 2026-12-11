// Le maillage du chat : sa forme (forme.js), sa robe (robe.js ou robe-roux.js) et ses poids de peau, passés au
// constructeur de créatures du moteur (moteur/creature.js).
import { buildCreature } from '../../moteur/creature.js?v=3a843b11ee';
import * as CAT from './forme.js?v=3a843b11ee';
import { CAT_RIG } from './squelette.js?v=3a843b11ee';

const CAT_BOX = [-22.9, -0.71, -8.93, 41, 25.2, 17.9];
// shadeVertex : la peinture du pelage (coat.js pour le tricolore, coat-red.js pour le roux)
const buildKitten = (report, shadeVertex) => buildCreature(report, { sdf: CAT.sdf, grad: CAT.grad, shade: shadeVertex, skin: CAT_RIG.skinWeights, box: CAT_BOX });

export { buildKitten, CAT_BOX };
