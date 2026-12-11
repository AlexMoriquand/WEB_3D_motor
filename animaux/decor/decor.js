// Tout le décor fixe des animaux, construit d'un seul coup et toujours dans le même ordre : le salon, les flammes des bougies,
// le pompon, les croquettes, le jardin, la litière, les jouets et la potence, la corneille, les bibelots de la cheminée.
// Cet ordre fixe permet de répartir les maillages entre plusieurs ouvriers (moteur/ouvrier.js), puis de les reprendre ici.
// (une extension, comme le jeu, construit le sien juste après : voir jeu/construction.js)
import { buildCorner, buildFlame, buildKibble } from './salon.js?v=3a843b11ee';
import { buildGarden } from './jardin.js?v=3a843b11ee';
import { buildPompom } from './arbre.js?v=3a843b11ee';
import { buildLitterProps } from '../scenes/litiere.js?v=3a843b11ee';
import { buildActivityProps } from '../scenes/activites.js?v=3a843b11ee';
import { buildCrow } from '../scenes/corneille.js?v=3a843b11ee';
import { buildBetisesProps } from '../scenes/betises.js?v=3a843b11ee';

function buildDecor() {
  const corner = buildCorner(), flame = buildFlame(), pom = buildPompom(), kibble = buildKibble();
  const garden = buildGarden(), litter = buildLitterProps(), act = buildActivityProps(), crow = buildCrow();
  const betises = buildBetisesProps();
  return { corner, flame, pom, kibble, garden, litter, act, crow, betises };
}
export { buildDecor };
