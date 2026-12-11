// La page du jeu : le monde des animaux (animaux/monde.js) avec, en plus, le skate, la boxe et les agrès (jeu.js).
import { monterInterface } from '../animaux/interface.js?v=3a843b11ee';
import { lancer } from '../animaux/monde.js?v=3a843b11ee';
import { AJOUTS } from './interface.js?v=3a843b11ee';
import { JEU } from './jeu.js?v=3a843b11ee';

monterInterface(AJOUTS);
lancer({ extensions: [JEU] });
