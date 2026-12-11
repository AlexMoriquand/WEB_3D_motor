// Ce que les ouvriers (moteur/ouvrier.js) construisent pour le jeu, après le décor des animaux et toujours dans cet
// ordre : le skatepark et sa planche, le boss souris du concours de boxe, le punching-ball et les agrès.
import { buildSkateProps } from './skate.js?v=3a843b11ee';
import { buildBossProps } from './boss.js?v=3a843b11ee';
import { buildSportProps } from './sport.js?v=3a843b11ee';

const construireDecor = () => ({ skate: buildSkateProps(), boss: buildBossProps(), sport: buildSportProps() });

export { construireDecor };
