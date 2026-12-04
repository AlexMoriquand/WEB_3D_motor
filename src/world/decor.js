// Tout le décor fixe, construit d'un seul coup et toujours dans le même ordre : le salon, les flammes des bougies,
// les croquettes, le jardin, la litière, les jouets et le punching-ball, le pompon, la corneille, le skatepark, le boss souris de la boxe.
// Cet ordre fixe permet de répartir les maillages entre plusieurs ouvriers (world/ouvrier.js), puis de les reprendre ici.
import { buildCorner, buildFlame, buildKibble } from './salon.js?v=bcd1dee125';
import { buildGarden } from './jardin.js?v=bcd1dee125';
import { buildPompom } from './arbre.js?v=bcd1dee125';
import { buildLitterProps } from './litiere.js?v=bcd1dee125';
import { buildActivityProps } from './activites.js?v=bcd1dee125';
import { buildCrow } from './corneille.js?v=bcd1dee125';
import { buildSkateProps } from './skate.js?v=bcd1dee125';
import { buildBossProps } from './boss.js?v=bcd1dee125';
import { buildBetisesProps } from './betises.js?v=bcd1dee125';

function buildDecor() {
  const corner = buildCorner(), flame = buildFlame(), pom = buildPompom(), kibble = buildKibble();
  const garden = buildGarden(), litter = buildLitterProps(), act = buildActivityProps(), crow = buildCrow();
  const skate = buildSkateProps(), boss = buildBossProps(), betises = buildBetisesProps();   // (toujours à la fin, dans cet ordre)
  return { corner, flame, pom, kibble, garden, litter, act, crow, skate, boss, betises };
}
export { buildDecor };
