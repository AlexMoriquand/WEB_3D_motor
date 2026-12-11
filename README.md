# ChatMalo 3D
https://alexmoriquand.github.io/WEB_3D_motor/ (l'accueil ; les animaux : `animaux/`, le jeu : `jeu/`)

Un chaton tricolore en 3D, avec sa fourrure, qu'on peut faire tourner dans le navigateur. Il est **sculpté et peint uniquement par le code** : pas de fichier 3D, pas d'image, pas de bibliothèque. Juste du JavaScript et du WebGL 2.

![Aperçu du chaton](docs/apercu.png)

## Fonctionnalités

- **Forme modélisée en mathématiques** : le corps est une surface implicite (SDF) faite d'ellipsoïdes et de cônes fondus entre eux, puis transformée en maillage d'environ 100 000 triangles.
- **Fourrure en 3D** : technique des *shells*, où le même maillage est redessiné en 32 couches (ou plus) poussées le long des poils. Le poil est long sur le dos, ras sur le visage et les pattes, et la largeur des brins s'adapte au zoom.
- **Robe peinte sommet par sommet** : écaille de tortue et blanc, avec un masque noir sur les yeux, une joue rousse, une barbiche noire au menton, le poitrail et les chaussettes blancs.
- **Yeux détaillés** : iris vert doré fibré, pupille, reflets sur la cornée et paupières qui clignent.
- **Salon au coucher du soleil** : à côté du départ, un très grand salon parisien à trois murs lilas (`#B6B1C8`), avec moulures, corniche, rosace au plafond et parquet en point de Hongrie. Une porte-fenêtre à petits bois et garde-corps en fer forgé donne sur les toits de Paris et la tour Eiffel au soleil couchant ; le soleil bas y entre en une longue traînée dorée, avec l'ombre des croisillons et des barreaux sur le parquet. Cheminée en marbre surmontée d'un miroir doré, pendule et bougeoirs aux flammes qui vacillent, deux grands fauteuils en velours tournés vers la cheminée, canapé, plaid, table basse, deux tapis, pelote de laine, bibliothèque, lampe sur pied, tableaux, radiateur, gamelles du chat et du berger, plantes vertes.
- **Fauteuils** : près d'un fauteuil, `F` (ou `E`) y fait monter le chat ou le berger (il fixe le coussin, se ramasse, bondit dessus, fait demi-tour et s'assoit) ; l'humain s'arrête devant, se retourne et s'y assoit en douceur, adossé, les mains sur les cuisses. `F` à nouveau (ou une touche de déplacement) : l'animal saute par terre, l'humain se relève.
- **Jouer avec l'humain** : l'humain près du chat, `F` (ou `R`) : il s'accroupit et agite une canne à pompon ; le chat guette le pompon qui traîne au sol, lui donne des coups de patte, se dresse pour le boxer quand l'humain le lève, puis bondit pour l'attraper. Près du berger, `F` : il lance une balle, le berger file la chercher, la rapporte dans sa gueule, la lâche à ses pieds et s'assoit en remuant la queue ; l'humain s'accroupit pour la ramasser. Ça marche aussi en dirigeant le chat ou le berger, près de l'humain.
- **Jardin** : un chemin de terre battue part de l'ouverture du salon et serpente sur la pelouse, bordé d'arbres (troncs évasés au pied, écorce sillonnée, houppiers en grosses touffes) qui projettent leur ombre sur l'herbe et le chemin.
- **Caméra libre** : `V` (ou la case des réglages) détache la caméra des personnages pour se promener partout.
- **Arbre à chat** : dans le coin, près de la fenêtre, une niche, des poteaux en sisal, deux plateformes, un hamac et un panier tout en haut. Au pied de l'arbre, `F` fait grimper le chat de plateforme en plateforme jusqu'au panier, où il s'assoit face au coucher du soleil (`F` à nouveau pour redescendre). Plus près du pompon, `F` le fait jouer avec le pompon qui pend au bout d'un élastique, comme un vrai chat : à l'affût ventre à terre, il frétille de l'arrière-train, bondit, le pétrit entre ses pattes avant, sursaute le dos rond, le tape en rafales à demi dressé, fait un bond de côté et bondit encore pour l'attraper.
- **Déplacements** : le chaton marche, court et saute sur une grande pelouse, et la caméra le suit.
- **Squelette et cinématique inverse** : 38 os (colonne en trois parties, cou en deux parties, tête, mâchoire, deux oreilles, queue en dix vertèbres, omoplates, quatre os par patte). Chaque patte vise une place au sol et y reste immobile tant qu'elle est en appui ; les angles d'épaule, de coude, de poignet, de hanche, de genou et de jarret en sont déduits.
- **Allures de chat** : au pas, il pose une patte après l'autre, la queue dressée ; à la course, il galope, les arrière poussent ensemble puis les avant se reçoivent. Les pattes ne glissent plus sur le sol.
- **S'asseoir** : l'arrière-train descend, les pattes arrière se posent à plat sous le corps, le poitrail se redresse, les pattes avant se rapprochent et la queue s'enroule au sol.
- **Saut félin** : il se ramasse avant de bondir, tend les arrière à la montée, tend les avant vers le sol à la descente et amortit la réception. La gravité est proche de celle d'un vrai corps à cette échelle : des sauts vifs et une retombée franche, et pendant les bonds des scènes le corps se tourne en douceur vers la réception.
- **Petits détails** : il se penche dans les virages, donne un coup de queue au repos, respire, cligne des yeux et suit le curseur du regard.
- **Éclairage** : ombres portées, occlusion ambiante, reflets le long des poils et duvet à contre-jour.
- **Réglages** : nombre de couches de poils, longueur du poil, pelage visible ou non, animation, rotation automatique.
- **Qualité adaptative** : le nombre de couches baisse automatiquement si l'affichage devient saccadé.

## Lancer le projet

Le projet utilise des modules JavaScript. Le navigateur refuse de les charger si on ouvre une page en double-cliquant dessus (adresse en `file://`) : il faut passer par un petit serveur local.

Dans le dossier du projet, au choix :

```bash
npm start                      # avec Node.js
python -m http.server 8000     # avec Python, puis ouvrir http://localhost:8000 (l'accueil),
                               # http://localhost:8000/animaux/ ou http://localhost:8000/jeu/
```

Dans VS Code, tu peux aussi faire un clic droit sur `index.html` puis *Open with Live Server*.

Il faut un navigateur qui gère WebGL 2 : Chrome, Edge, Firefox ou Safari récent.

### Toujours la dernière version (GitHub Pages)

Le jeu se joue sur https://alexmoriquand.github.io/WEB_3D_motor/. Après un envoi sur GitHub, GitHub Pages met une à deux minutes à publier, et les navigateurs gardent les anciens fichiers jusqu'à dix minutes. Pour ne jamais tomber sur une vieille version :

- chaque zip est **tamponné** : tous les fichiers du jeu sont appelés avec le même numéro (chaque `import`, le Web Worker, les modules que les ouvriers chargent, les feuilles de style et les scripts des trois pages), donc une nouvelle version a de nouvelles adresses et ne peut pas se mélanger avec d'anciens fichiers gardés en mémoire ;
- `version.json` donne le numéro de la version en ligne. À l'ouverture, en revenant sur l'onglet et chaque minute, la page le lit sans passer par le cache ; s'il est plus récent qu'elle, elle se recharge toute seule sur une adresse neuve (`?v=…`). En pleine partie (après trois minutes), une bulle « Nouvelle version » propose de la charger d'un toucher ;
- la date de la version est écrite sous le titre « ChatMalo ».

Le numéro et `version.json` sont fabriqués au moment du zip ; dans les sources de travail, la page porte `v: 'dev'` et ne vérifie rien. `.nojekyll` évite à GitHub Pages un passage inutile par Jekyll (publication plus rapide).

## Commandes

Une seule touche d'action, `F` : une bulle au-dessus du personnage dit ce qu'elle va faire à cet endroit (monter sur le fauteuil, grimper à l'arbre à chat, jouer, manger, faire caca, lever la patte contre un arbre (le berger), nettoyer la litière…). S'il n'y a rien à faire, `F` assoit ou relève le personnage. On peut aussi toucher la bulle.

| Action | Téléphone, tablette | Clavier |
| --- | --- | --- |
| Marcher | le rond en bas à gauche | `ZQSD` ou flèches |
| Courir | pousser le rond jusqu'au bord | maintenir `Maj` |
| Sauter | bouton *Saut* | `Espace` |
| Agir (ce que dit la bulle), s'asseoir s'il n'y a rien à faire | grand bouton rose *F*, ou toucher la bulle | `F` |
| Changer de personnage (chat / berger australien / humain) | Réglages, *Personnage contrôlé* | `C` |
| Caméra libre (avancer, monter avec `Espace`, descendre avec `X`, `Maj` pour aller vite, glisser pour regarder) | Réglages, *Caméra libre* | `V` |
| Voir seulement le squelette | Réglages, *Afficher seulement le squelette* | `B` |
| Tourner la caméra | glisser | |
| Zoomer | pincement | molette, `+` / `-` |
| Recentrer | double toucher | bouton *Recentrer la vue* |
| Quitter une scène (fauteuil, jeu, câlin, agrès…) | bouger le rond, ou *Agir* | n'importe quelle touche de déplacement, ou `F` |
| Concours de boxe : frapper le coup demandé | les quatre gros boutons | flèches ou `ZQSD` : ← crochet gauche, → crochet droit, ↑ direct, ↓ uppercut |
| Mode photo (figer, angle, lumière, cadre, enregistrer) | l'appareil photo en haut à droite | `P` (`L` lumière, `K` cadre, `Entrée` enregistrer, `Échap` quitter) |
| Skate (le chat) : sortir la planche ici et monter dessus, n'importe où | Aide › *Faire du skate ici* | `K` |
| Skate (le chat) : monter sur la planche, en descendre | *Agir* près de la planche ; la croix en haut | `F` |
| Skate : pousser, freiner, tourner | le rond | `Z`, `S`, `Q` `D` (ou flèches) |
| Skate : ollie (tenu : plus haut), kickflip, pop shove-it, treflip, 50-50 (tenu) | les gros boutons à droite | `Espace`, `J`, `K`, `L`, `G` |
| Les zoomies (trois tours du salon à fond) | *Agir* sur le tapis rond du salon, ou l'aide | `N` |
| Faire tomber les objets de la cheminée | *Agir* devant la cheminée, ou l'aide | `T` |
| Musique | Réglages, *Musique* | Réglages, *Musique* |

La petite étiquette *Aide* (en bas à gauche sur ordinateur, sous le titre sur téléphone) s'ouvre d'un clic pour voir toutes les commandes. Les anciennes touches `E` (fauteuil, escalade), `R` (jouer) et `G` (manger) marchent toujours comme raccourcis.

## Trois parties : le moteur, les animaux, le jeu

Le projet est rangé en **trois répertoires dans le même dépôt** (et non trois branches) :

- **`moteur/`** : le moteur 3D, qui ne connaît ni chat ni salon. Il ne charge rien des deux autres.
- **`animaux/`** : les animations mignonnes (le chat, le berger, l'humain, la corneille), le salon et le jardin. Il ne charge que `moteur/`.
- **`jeu/`** : le skate, la boxe, la barre de traction et les dips. Il charge `moteur/` et `animaux/` (le monde où l'on joue).

Pourquoi des répertoires plutôt que des branches : le jeu utilise le moteur et les animaux tels qu'ils sont *maintenant*. Avec trois branches, chaque correction du moteur devrait être recopiée (fusionnée) dans les deux autres, et elles finiraient par diverger. Avec trois répertoires, un seul envoi met tout à jour, GitHub Pages publie les trois pages ensemble, et aucun fichier n'existe en double.

Le sens des dépendances est fixe : `jeu → animaux → moteur`. Le monde des animaux (`animaux/monde.js`) ne sait rien du jeu : il expose des **points d'accroche** (`lancer({ extensions })`) et le jeu (`jeu/jeu.js`) s'y branche : ses solides, son relief (le skatepark), ses activités (boxe, tractions, dips, dans le registre de `animaux/scenes/activites.js`), ses touches et gestes, sa caméra, ce qu'il dessine.

### Les pages

- `index.html` : l'accueil, qui mène aux deux pages ;
- `animaux/index.html` : les animaux seuls ;
- `jeu/index.html` : le même monde, avec le skate, la boxe et les agrès.

Les deux pages partagent la même interface (`animaux/interface.js`, où le jeu ajoute la sienne par `jeu/interface.js`) et la même feuille de style (`animaux/styles.css`, plus `jeu/jeu.css` pour le jeu).

```
index.html                 l'accueil (les animaux, le jeu)
moteur/
  maths.js                 vecteurs, matrices, bruit
  sdf.js                   surfaces implicites → maillages (« surface nets »), tâches réparties entre ouvriers (JOBS)
  formes.js                formes implicites et petits maillages de base (boîtes arrondies, cylindres, capsules, tubes)
  creature.js              maillage d'une créature à fourrure (peau, couleurs, longueur des poils, poids de peau)
  shaders.js               shaders GLSL (fourrure en couches, sol et décor, yeux, moustaches, ombres)
  quadrupede.js            squelette générique d'un quadrupède (os, articulations)
  ik.js                    cinématique inverse d'une patte à trois segments
  allures.js               allures et postures : pas, galop, saut, assis, queue
  animateur.js             pose le squelette à chaque image : colonne, contact au sol, pattes, queue
  details.js               yeux, texture des brins, ombre de contact au sol
  langue.js                la langue (ruban recalculé à chaque image)
  vue-squelette.js         vue « squelette seul »
  photo.js                 le mode photo
  son.js                   la musique en boucle et les bruitages synthétisés
  ouvrier.js               Web Worker générique : construit une part des maillages des modules qu'on lui donne
  version.js               toujours la dernière version en ligne (version.json)
animaux/
  index.html, main.js      la page des animaux
  monde.js                 l'hôte : WebGL, caméra, déplacements, scènes, boucle d'affichage ; lancer({ extensions })
  interface.js, styles.css l'interface commune des pages (menu, bulles, commandes tactiles)
  construction.js          ce que les ouvriers construisent : le décor, le chat, le berger
  chat/                    forme, robes (tricolore, roux), squelette, maillage, moustaches
  berger/                  forme, robe bleu merle, squelette
  humain/                  squelette (noms Mixamo), corps, mouvement, physique, rendu
  decor/                   salon, jardin, arbre à chat, meubles, milieu du salon, tableaux, vue de Paris, contacts
  scenes/                  repas, litière, fauteuils, jeux avec l'humain, arbre à chat, activités (jouets, câlins,
                           promenade, potence), corneille, zoomies, bêtises, habitudes
jeu/
  index.html, main.js      la page du jeu
  jeu.js                   le jeu branché sur le monde : skate, boxe, agrès (touches, gestes, caméra, dessin)
  interface.js, jeu.css    ce que le jeu ajoute à l'interface (raccourcis, tuto skate, écrans)
  construction.js          ce que les ouvriers construisent pour le jeu : skatepark, boss, sac et agrès
  skate.js, skatehud.js    la planche, le skatepark, la rampe en U, la megaramp ; l'écran du skate
  sport.js                 le punching-ball, la barre de traction, les barres parallèles
  concours.js, boss.js     le concours de boxe en musique ; le boss souris
```

## Comment ça marche

1. **La forme.** `sdf(x, y, z)` renvoie la distance d'un point à la peau du chaton : négative à l'intérieur, positive à l'extérieur. Chaque partie (crâne, joues, oreilles, pattes, queue…) est une forme simple, et `smin` les fond entre elles en douceur.
2. **Le maillage.** On évalue cette fonction sur une grille de 0,18 unité, seulement près de la surface pour aller plus vite. On place un sommet dans chaque cellule traversée par la surface, puis on recale chaque sommet exactement sur la peau.
3. **La peinture.** Pour chaque sommet, `shadeVertex` calcule la couleur (taches obtenues avec du bruit), la longueur et la direction du poil, et l'occlusion ambiante.
4. **La fourrure.** Le maillage est dessiné une fois en instanciation pour chaque couche. Chaque couche est poussée un peu plus loin le long du poil, et le shader ne garde que les pixels qui tombent sur un brin, d'après une texture 3D de points tirés au hasard.
5. **Le rendu.** Il se fait en deux passes : une carte d'ombres vue depuis la lumière, puis l'image (sol, peau, yeux, couches de poils, moustaches).

6. **Le squelette.** Le maillage est modelé une seule fois, debout. Au modelage, chaque sommet reçoit jusqu'à 4 os et leurs poids, déduits de la partie de la forme à laquelle il appartient (tronc, patte, cou, tête, queue) et de sa position le long de cette partie. À l'affichage, le shader déplace chaque sommet avec la moyenne pondérée des matrices de ses os (*skinning*).
7. **Les pattes.** `gait.js` dit où chaque patte doit se poser par rapport au corps ; pendant l'appui, `animator.js` garde ce point fixe dans le monde. `ik.js` calcule ensuite les angles : à l'arrière, cuisse et métatarse restent presque parallèles, comme chez un vrai chat ; à l'avant, l'avant-bras et le métacarpe forment un bloc et c'est le coude qui plie. Le problème revient alors à deux os, résolu exactement.
8. **Le contact.** Le tronc ne descend jamais sous le sol (c'est ce qui pose les fesses au sol quand il s'assoit), et la queue glisse sur le sol au lieu de le traverser.
9. **Les déplacements.** Le chaton a une position, un cap et une hauteur. À chaque image, on applique la marche, la gravité et la collision avec le bloc. Il est dessiné dans son propre repère : on y ramène la caméra et la lumière.

Le modèle se construit au chargement de la page, ce qui prend une à deux secondes.

## Licence

[MIT](LICENSE) pour le code. La musique « Bliss » (`audio/bliss.mp3`) est un morceau libre de droits fourni à part.


## Améliorations anatomiques

Cette variante enrichit le volume procédural du chat avec des reliefs bilatéraux
fondus dans la silhouette : pectoraux, masses scapulaires, trapèzes, grand dorsal,
fessiers, ischio-jambiers, quadriceps et gastrocnémien. L'animation accentue
également la flexion lombaire au galop et maintient une queue relevée pendant
la course.


## Ajustements de la démarche féline

- Les pattes sont posées par cinématique inverse : pendant l'appui, chaque patte recule exactement à la vitesse du corps, donc elle reste immobile au sol. À l'arrêt, une patte restée écartée se replace d'un petit pas.
- La tête accompagne la marche par de très petits ajustements de tangage deux fois par foulée, et de roulis/lacet une fois par foulée. Le regard reste globalement stabilisé vers l'avant.
- Ces mouvements sont volontairement subtils : les mesures publiées sur des chats marchant à plat rapportent environ 1,5 cm de déplacement vertical crête-à-crête et environ 3° de tangage crête-à-crête de la tête, avec une orientation générale légèrement nez vers le bas.

## Le berger australien

Un berger australien bleu merle partage la scène avec le chat. Il est modelé, peint et animé avec le même moteur,
au même niveau de détail que le chaton :

- **La forme** (`animaux/berger/forme.js`) : tête en coin au museau carré (stop modéré, arcades sourcilières, babines, menton,
  truffe avec narines et sillon), oreilles en triangle cassées aux deux tiers (la pointe se replie vers l'avant),
  yeux en amande, cou fort, poitrine descendue au coude, reliefs musculaires (omoplates, côtes, grand dorsal, fessiers,
  cuisses qui suivent le fémur, jarrets), pieds compacts à quatre doigts. Le volume de la collerette et du jabot est
  modelé dans la forme, le poil l'habille ensuite.
- **La robe** (`animaux/berger/robe.js`) : fond gris argenté et gris-bleu en nuages, taches noires aux bords déchirés de trois
  tailles (avec des éclaircies grises dans les grandes plages), plus de noir sur la tête et les oreilles ; liste blanche,
  museau, collier, poitrail, chaussettes blanches ; feu cuivré aux sourcils, aux joues, sur les pattes et sous la queue ;
  truffe noire avec une petite tache rosée.
- **Le poil** : ras sur la face et le devant des pattes, collerette et jabot fournis, franges derrière les avant-bras,
  culotte sur les cuisses, queue en panache ; les longues mèches ondulent doucement et retombent sous leur poids.
- **Les yeux** sont vairons : l'un bleu glacier, l'autre noisette avec un éclat bleu (œil « fendu », fréquent chez les merles).
- **L'animation** : `moteur/quadrupede.js` fabrique son squelette à partir d'une description (`makeRig`), `moteur/animateur.js`
  et `moteur/allures.js` prennent les réglages de l'espèce (grandes enjambées, pose assise, queue basse qui se relève
  en courbe à la marche et remue large).

Sa queue est portée haute en arc et remue de côté ; de temps en temps, un élan de joie la fait monter encore et
remuer plus vite. Au galop elle flotte vers l'arrière, assis il la laisse au sol et balaie le parquet.

**Vue squelette.** La case *Afficher seulement le squelette* (ou `B`) cache la peau, les poils et les yeux et montre
les os des deux animaux : colonne, côtes et sternum, crâne, museau et mâchoire, omoplates, os des pattes, queue,
avec les articulations en rose. Chaque os suit la matrice de son os dans le squelette animé, la même que pour la
peau : on voit exactement ce que fait l'animation (marche, course, saut, assis).

Dans *Réglages*, « Animal contrôlé » (ou la touche `C`) choisit l'animal que l'on dirige ; la caméra le suit,
l'autre reste sur place. Les deux ne peuvent pas se traverser.

## Les fauteuils, les jeux avec l'humain et le jardin

- **Les fauteuils** (`animaux/scenes/fauteuils.js`) : l'animal marche jusque devant le fauteuil, se tourne vers le coussin en le fixant, se ramasse (le chat remue l'arrière-train), puis bondit : un bond calculé, une parabole exacte jusqu'au coussin. Il fait demi-tour sur l'assise et s'assoit. L'humain s'arrête devant le fauteuil, se retourne, puis s'assoit (option `seat` de `animaux/humain/mouvement.js`) : le buste penche en avant, le bassin recule et descend jusqu'au coussin, les pieds restent posés devant, il s'adosse et pose les mains sur les cuisses. Pour se relever, il se penche en avant et pousse sur ses jambes.
- **La canne à pompon** (`animaux/scenes/jouer.js`) : la main droite de l'humain vise un point (option `handR`, bras posé par cinématique inverse) ; la tige part de son poing, et le pompon pend au bout d'un élastique, le même pendule que celui de l'arbre à chat, dont l'attache suit la pointe de la tige. Le chat reprend les postures du jeu de l'arbre (guet, coups de patte, dressé, bond) et ses pattes frappent le pompon pour de vrai.
- **La balle** : lancée au moment où la main passe devant l'épaule, elle vole sous la gravité, rebondit, roule et ralentit, et rebondit sur les murs, les meubles et les troncs. L'humain lance vers le plus grand espace libre devant lui. Le berger court vers l'endroit où elle va tomber, baisse la tête pour la saisir (elle suit alors sa gueule, calculée à partir de l'os de la tête), la rapporte et la lâche.
- **La marche de l'humain dans les virages** (`animaux/humain/physique.js`) : il freine avant de repartir dans l'autre sens au lieu de faire demi-tour d'un coup, tourne les épaules et les hanches à vitesse limitée et se penche vers l'intérieur. Les pieds pivotent sur la plante pendant l'appui, un pas de rattrapage part dès que le corps s'éloigne trop des appuis, et un pied resté en arrière repart aussitôt : il ne se tord plus les chevilles et ne tombe plus. Quand un pied d'appui reste à la traîne (demi-tour, virage serré, joystick qui tourne en rond) ou passe de l'autre côté du corps, la cadence monte et les pas raccourcissent, comme on le fait d'instinct : de petits pas rapides au lieu d'une jambe qui reste loin derrière, en grand écart.
- **Le jardin** (`animaux/decor/jardin.js`) : le chemin est un ruban posé sur la pelouse ; chaque sommet garde sa place sur la largeur, que le shader du sol mêle à du bruit pour un bord irrégulier où l'herbe reprend, avec des plaques plus sombres, des gravillons et une terre tassée au milieu. Les arbres sont trois modèles (tronc, branches maîtresses, touffes du houppier) tournés et mis à l'échelle ; une carte d'ombres fixe du jardin, calculée une fois, porte leur ombre sur toute l'étendue du chemin.
- **La caméra libre** : elle avance là où elle regarde ; les personnages restent sur place.
- Pour la mise au point, `index.html?debug` expose la scène dans la console (`ChatMalo`).

## Le salon au coucher du soleil et l'arbre à chat

- **La lumière du soir** : le soleil bas a sa propre carte d'ombres, cadrée sur la pièce. Le décor fixe y est dessiné une seule fois, au premier affichage, puis recopié à chaque image avant d'y ajouter ce qui bouge (personnages, pompons, canne, balle). Le reste de la pièce baigne dans une lumière rose et mauve venue du ciel, la lampe et les deux bougies réchauffent les coins (les bougies vacillent), et il ne reste presque rien du plein jour de dehors. Les animaux reçoivent la même lumière dorée, avec un liseré sur le contour de la fourrure, dès qu'ils entrent dans le salon.
- **La vue** (`animaux/decor/paris.js`) n'est pas modélisée : un simple rectangle est posé derrière la fenêtre et, pour chaque pixel, le shader prend la direction du regard et peint ce qu'on verrait dans cette direction : ciel dégradé de l'orange au bleu nuit, nuages étirés, disque du soleil, tour Eiffel (profil des piliers, arches, étages, treillis, illumination dorée, phare et scintillement), trois rangées de toits en zinc avec cheminées, lucarnes et fenêtres allumées. Le paysage glisse derrière la fenêtre quand la caméra bouge, un peu moins qu'un vrai paysage lointain, pour que la tour reste dans l'encadrement d'à peu près partout dans la pièce.
- **L'escalade** (`animaux/scenes/arbre-a-chat.js`) : le chat se place au pied de l'arbre, se tourne vers la prochaine plateforme en la regardant, se ramasse en remuant l'arrière-train (options `wiggle` et `lookAt` de l'animateur), puis bondit. Chaque bond est une parabole calculée d'une place à l'autre ; à la réception, les pattes amortissent. Les plateformes sont des planches : on passe dessous, on peut se poser dessus.
- **Le pompon** est un pendule au bout d'un élastique, avec rebond et amorti. Les pattes avant du chat le frappent pour de vrai : leur position dans le monde est calculée à partir des os, et un coup assez rapide le pousse. Dressé sur ses pattes arrière (option `rear` de l'animateur : le corps pivote autour des hanches), le chat le boxe des deux pattes, puis le rattrape au vol et le garde entre ses pattes jusqu'à la réception.

## Le repas des animaux

Dans le salon, à gauche en entrant, le chat a son coin repas (une gamelle de croquettes et une d'eau sur un set de table vert) et le berger sa grande gamelle en inox, sur un tapis en forme d'os. Près de sa gamelle, `F` (ou `G`) envoie l'animal dirigé manger ses croquettes (`animaux/scenes/repas.js`) :

- il marche jusqu'à sa gamelle en arrivant par devant, se place face à elle et renifle les croquettes ;
- **le chat** se tasse un peu sur ses pattes, plonge le museau, attrape une bouchée, se redresse à peine et mâche en penchant la tête d'un côté puis de l'autre, comme un vrai chat qui mâche avec les dents du fond. Il finit en se léchant les babines, puis s'assoit, repu ;
- **le berger** plonge la tête au fond de sa gamelle et avale à toute vitesse en poussant les croquettes d'un bord à l'autre, la queue qui remue de plus belle ; de temps en temps il relève un peu la tête pour avaler. Il finit la tête haute, content ;
- la caméra se place de profil, depuis l'intérieur de la pièce, pour qu'on voie la tête dans la gamelle (glisser la souris rend la main) ;
- le tas de croquettes baisse à chaque bouchée. La gamelle se remplit de nouveau quand l'animal est reparti ;
- une touche de déplacement interrompt le repas. Chacun mange dans sa gamelle : on peut lancer le repas du chat, passer au berger avec `C` et l'envoyer manger aussi.

Les croquettes sont de petits palets arrondis posés au hasard en dôme dans la gamelle (une forme implicite par cellules, comme des galets), plus gros et plus foncés pour le chien. La tête baissée réutilise l'option `bow` de l'animateur, avec un réglage propre au berger (son long cou plonge jusqu'au fond de la gamelle), et deux nouvelles options : `headAdd` (tangage, roulis et lacet ajoutés à la tête : mâcher, pencher la tête) et `neckAdd`.

## L'humain

Un mannequin gris uni, sans texture, à droite du départ, tourné vers le chat. Il mesure environ 97 unités (le chaton en fait 18, l'assise des fauteuils est à 22). Choisis « L'humain » dans les réglages (ou appuie sur `C` jusqu'à lui) pour le diriger : il marche, court, saute avec les mêmes touches que les animaux, et `F` (loin de tout) le fait s'accroupir, une main tendue vers le sol pour caresser le chat. Quand on ne le dirige pas, il porte son poids d'une jambe sur l'autre, respire et suit le chat du regard.

- **Squelette** (`animaux/humain/squelette.js`) : 52 os aux noms de la convention Mixamo : 22 pour le corps (`Hips`, `Spine`, `Spine1`, `Spine2`, `Neck`, `Head`, `LeftShoulder`, `LeftArm`, `LeftForeArm`, `LeftHand`, `LeftUpLeg`, `LeftLeg`, `LeftFoot`, `LeftToeBase`, et leurs équivalents `Right…`) et 30 pour les doigts, trois phalanges par doigt (`LeftHandThumb1` à `3`, `LeftHandIndex1` à `3`, `…Middle…`, `…Ring…`, `…Pinky…`). Pose de repos : debout, bras écartés d'environ 24°.
- **Animation** (`animaux/humain/mouvement.js`) : chaque pied garde sa place au sol pendant l'appui et se déroule (attaque du talon, pied à plat, talon levé sur la pointe) ; les jambes sont posées par cinématique inverse ; le bassin tourne et se balance, les épaules tournent en sens inverse, les bras balancent à l'opposé des jambes et la tête reste stable.
- **Une marche naturelle** : les angles de la hanche, du genou et de la cheville suivent les courbes classiques de l'analyse de la marche humaine.
  - Chaque pied se pose sous sa hanche, à peine rentré (environ 15 cm entre les deux) : vu de dos, il ne marche plus sur une seule ligne comme un mannequin, et le bassin ne roule presque plus.
  - La hauteur du bassin découle de la jambe d'appui : genou presque tendu, qui fléchit d'une quinzaine de degrés à la réception pour amortir. Le bassin monte quand la jambe passe à la verticale et descend quand les deux pieds touchent, sans à-coup au moment où un pied se pose.
  - Le pied quitte le sol par la pointe (le talon se lève à mi-appui, 55° au décollement), reste pointe en bas au début du pas, puis se remet à plat et relève la pointe juste avant l'attaque du talon. La pointe frôle le sol.
  - Le genou plie d'une soixantaine de degrés au début du pas, puis la jambe se tend vers l'avant sans se verrouiller d'un coup.
  - Les bras balancent comme des pendules, avec un léger retard sur les jambes, le coude à peine plié : la main reste près de la cuisse au lieu de partir devant.
  - Les épaules tournent à l'opposé du bassin, à peu près autant que lui, et le buste penche très légèrement en avant.
  - Le pied qui quitte le sol se remet vite à plat : la pointe ne traîne plus vers le bas pendant le pas.
- **Corps** (`animaux/humain/corps.js`) : forme implicite modelée à la main (tête, mains à quatre doigts et un pouce, pieds à plante plate), transformée en maillage comme le chat ; chaque sommet suit jusqu'à 4 os.

### Remplacer le mannequin par un modèle 3D

Le corps est volontairement séparé du reste : les animations ne connaissent que les noms des os et leurs positions au repos, jamais la forme. Pour brancher un modèle 3D (glTF exporté depuis Blender ou Mixamo, par exemple) :

1. charger son maillage et sa peau (positions, normales, indices et poids des os) ;
2. associer ses os aux 52 noms ci-dessus (un modèle sans doigts marche aussi : ses doigts suivent la main ; d'autres os en plus sont rattachés à leur os parent) ;
3. le mettre à l'échelle (environ 97 de haut) et dans le repère de la scène (x vers l'avant, y vers le haut, z vers sa droite) ;
4. passer à `createHuman` ce maillage (`mesh`) et les positions de ses articulations au repos (`joints`, `ends`).

Les bras sont posés par directions et non par angles relatifs au repos : un modèle livré en pose « T » s'animera comme le mannequin en pose « A ».


## La litière, le pipi et la touche F

**Pour y aller tout de suite** : ouvre *Aide* (en bas à gauche) et touche un bouton de « Aller directement à » : *La litière (chat)*, *Nettoyer la litière (humain)*, *Pipi contre un arbre (chat)* ou *(berger)*. Le bon personnage est posé devant la litière ou au pied d'un arbre, la caméra derrière lui ; appuie ensuite sur `F`. Au démarrage, une bulle « Nouveau » rappelle ces raccourcis et donne la date de la version.

- **Le chat est plus petit** : 80 % de sa taille d'avant (`CAT_SIZE` dans `moteur/quadrupede.js`). Le maillage ne change pas ; on le réduit à l'affichage, et les distances de marche, de jeu, de saut et de caméra suivent.
- **La litière** (`animaux/scenes/litiere.js`), dans le salon à côté de l'arbre à chat : un bac bleu-gris rempli de litière en grains, une petite poubelle avec son sac et une pelle posée dessus. Près du bac, `F` → *Faire caca* : le chat va devant le bac, le fixe, saute dedans, gratte un trou, se tourne, s'accroupit la queue levée, se relève, renifle, recouvre en ramenant la litière de ses pattes avant, saute dehors et secoue une patte. Il reste une petite crotte à moitié couverte ; au bout de quatre, la bulle dit que la litière est trop sale.
- **Nettoyer la litière** : l'humain près du bac, `F` → *Nettoyer la litière* : il prend la pelle sur la poubelle, s'accroupit devant le bac, ramasse chaque crotte (la pelle plonge, gratte, se relève et secoue la litière), se relève, vide la pelle dans la poubelle et la repose.
- **Le pipi contre les arbres** : seul le berger lève la patte contre un tronc (le chat ne le fait plus, à la demande).
- **Le berger** : près d'un tronc, `F` → *Lever la patte contre l'arbre* : il renifle longuement l'écorce, fait deux pas de côté pour se placer le long du tronc, l'arrière-train à sa hauteur, lève la patte arrière côté arbre (cuisse ouverte, genou plié, le poids reporté sur les trois autres pattes) et marque le tronc d'un jet bien plus généreux que celui du chat. Puis il gratte fièrement le sol de grands coups de pattes arrière avant de repartir.
- **Les jeux mieux coordonnés** : avant de donner un coup de patte, le chat attend que le pompon soit vraiment à portée, choisit la patte du bon côté et vise là où le pompon sera au moment de l'impact. La patte frappe le pompon sur tout son trajet (plus de coup qui passe à travers entre deux images).
- **Le pompon et la balle ne traversent plus rien** (`animaux/decor/contacts.js`) : à chaque petit pas de calcul, ils rebondissent sur les meubles (dessus, dessous et côtés), les plateformes de l'arbre à chat, les troncs et les branches ; le feuillage les freine. Le pompon bute aussi sur la tête, le poitrail, le dos et les pattes du chat.
- **Sur téléphone** : un rond pour marcher (poussé jusqu'au bord pour courir), *Saut* et un grand bouton *Agir*. L'aide est une petite étiquette qui s'ouvre quand on la touche, et les réglages restent repliés en haut à droite, sans jamais passer sur les commandes. Aucun texte ne parle de touches du clavier sur un écran tactile : l'aide, la bulle, les raccourcis et la caméra libre y parlent des boutons (classes `desk-only` / `touch-only`, `pointer: coarse`).

## Des os en plus

- **Chat et berger : 38 os au lieu de 30.** La queue a dix vertèbres au lieu de six (elle ondule et s'enroule plus souplement), le cou plie en deux endroits (au garrot et au milieu : il s'arrondit quand l'animal baisse la tête, et le haut du cou accompagne la tête quand elle se tourne), la mâchoire s'ouvre (le chat attrape ses croquettes et mâche, le berger happe les siennes et garde la gueule ouverte sur la balle), et chaque oreille a son os : elles se couchent en arrière à la course et en vol, se dressent vers l'avant quand le chat guette, s'écartent quand il mange ou se concentre dans la litière, et frémissent de temps en temps au repos.
- **L'humain : 52 os**, avec trois phalanges par doigt. Au repos, les doigts restent souples et un peu repliés (l'auriculaire un peu plus que l'index) ; en courant, les poings se ferment à moitié ; la main droite se referme sur la canne, la pelle ou la balle, et s'ouvre quand il s'accroupit pour caresser le chat.
- **Les shaders** reçoivent chaque os en `mat3x4` (les trois lignes utiles de sa matrice) : un squelette plus riche tient ainsi dans les registres des téléphones modestes.
- La vue squelette (`B`) montre les nouveaux os : les deux parties du cou, la mâchoire, les oreilles, les phalanges.

## Tableaux, eau, jouets, câlins, promenade et punching-ball

**Pour y aller tout de suite** : *Aide* → « Aller directement à » a maintenant aussi *Boire de l'eau*, *La souris en feutre*, *La corde à nœuds*, *Câlin avec le chat*, *Câlin avec le berger*, *Promener le berger* et *Le punching-ball* (chat ou berger). Puis `F`.

- **Les murs** (`animaux/decor/tableaux.js`) : les cadres de moulure vides ont disparu ; huit vrais tableaux dans leurs cadres (dorés, en bois ou noirs) les remplacent : Paris au soir, un chaton, un berger australien, un bouquet, une marine, un champ de lavande, une nuit étoilée et une composition abstraite. Ils sont peints au démarrage (Canvas 2D) dans une seule grande toile, que le shader du décor applique (motif 12).
- **Un tapis persan** sous la table basse : médaillon central, écoinçons, bordure à rosettes et franges, peint de la même façon.
- **Les genoux de l'humain** plient droit devant, dans l'axe du pied, en marchant comme en courant (ils ne partaient plus vers l'extérieur) ; le talon monte franchement derrière, comme dans un vrai pas. Ils ne s'ouvrent qu'assis ou accroupi.
- **L'eau** (`animaux/scenes/repas.js`, mode « water ») : la gamelle d'eau du chat, à droite de ses croquettes, et une nouvelle gamelle bleue pour le berger, à côté de son tapis. `F` → *Boire de l'eau* (la plus proche des deux gamelles est proposée) : le chat, tête basse et immobile, lape à petits coups de langue rapides ; le berger lape à grands coups, toute la tête qui suit, la queue qui remue. Des ronds se forment à la surface et le niveau baisse ; la gamelle se remplit quand l'animal est parti.
- **La souris en feutre** (chat, dans le salon) : il s'approche à pas de loup, se tapit, remue l'arrière-train, bondit, la frappe d'une patte (elle file en tournoyant et rebondit sur les meubles), la regarde partir, court après… quatre fois, puis s'assoit.
- **La corde à nœuds** (berger) : il plonge et l'attrape dans la gueule, la secoue de toutes ses forces, la lance d'un coup de tête, fait la révérence du jeu et lui court après, trois fois.
- **Les câlins** : l'humain près du chat, `F` → *Câlin avec le chat* : il s'accroupit, le prend dans ses bras, se relève et le berce contre lui (le chat frotte sa tête, de petits cœurs montent), puis le repose. Près du berger, *Câlin avec le berger* : le berger s'assoit, l'humain s'accroupit devant lui et le serre, les bras autour du cou, le berger pose la tête contre son épaule. Le chat ou le berger peuvent aussi le demander (*Câlin avec l'humain*).
- **La promenade** : un crochet avec une laisse rouge sur le mur des gamelles, près de l'ouverture du salon, sous le tableau du berger. L'humain près du crochet, `F` → *Promener le berger en laisse* : il décroche la laisse, appelle le berger qui accourt, s'accroupit pour l'attacher au collier, puis on se promène où l'on veut : le berger trottine à droite, un peu en arrière, s'arrête et renifle le sol quand on s'arrête ; la laisse pend ou se tend, et le retient s'il s'éloigne. `F` → *Détacher la laisse*.
- **Le punching-ball** (`animaux/scenes/activites.js`), caché dans une clairière au fond des bois (loin du chemin, à droite en s'éloignant du salon, entouré d'arbres) : un sac de cuir rouge pendu par une chaîne à une potence de bois (un seul poteau, un bras au-dessus du sac). Le chat ou le berger près du sac, `F` → *Boxer le punching-ball* : il se dresse sur ses pattes arrière, garde haute, sautille (jeu de jambes, il tourne un peu autour du sac et attend qu'il reparte), et enchaîne des séries : directs, direct du bras arrière (l'épaule tourne), crochets qui arrivent par le côté, uppercuts de bas en haut. Le sac part et revient en pendule, et tourne sur sa chaîne après un crochet.

## Griffoir palmier, panier douillet, petites habitudes, collisions et chargement rapide

**Pour y aller tout de suite** : *Aide* → « Aller directement à » → *Le griffoir palmier* (chat) ou *Le panier douillet* (berger), puis `F`. *Une petite habitude* (chat ou berger) en lance une tout de suite.

- **Le griffoir palmier** (`animaux/decor/meubles.js`), contre le mur du fond entre le ficus et la porte-fenêtre : un socle rond en moquette, un tronc un peu courbé entouré de corde de sisal (des anneaux, comme un vrai palmier), sept palmes en peluche et trois noix de coco. Le chat près du palmier, `F` → *Faire ses griffes sur le palmier* : il se place côté pièce, se dresse, pose ses pattes avant sur la corde et tire vers le bas, une patte après l'autre, griffes sorties, la queue dressée, les yeux mi-clos.
- **Le panier douillet** du berger, près de ses gamelles : un gros boudin bleu (plus bas devant, pour entrer), un matelas crème, et ses jouets dedans (un os en peluche, une balle de tennis, un petit canard). `F` → *Se coucher dans son panier* : il y monte, tourne deux fois sur lui-même, se couche en sphinx, puis pose la tête sur ses pattes et s'endort (souffle lent, yeux fermés). N'importe quelle touche le relève. Pendant qu'il dort, on peut jouer avec le chat ou l'humain.
- **Petites habitudes** (`animaux/scenes/habitudes.js`) : laissés tranquilles, le chat et le berger vivent. Le berger se lèche la truffe, renifle le sol, creuse dehors (la terre vole), s'ébroue, se gratte l'oreille avec la patte arrière, bâille, s'étire, et halète après une course. Le chat fait sa toilette (il lèche sa patte puis se frotte la tête), se lèche le derrière une patte en l'air, se gratte l'oreille avec la patte arrière, s'étire, bâille, se secoue et guette une mouche en claquant des dents. Entre deux habitudes, leur regard bouge et ils déplacent leur poids.
- **La langue** (`moteur/langue.js`) : elle sort vraiment de la gueule (truffe, toilette, halètement, bâillement).
- **Les oreilles** sont des ressorts amortis : elles rebondissent à chaque foulée, se rabattent quand la tête monte vite et ballottent quand il se secoue ; celles du berger, plus lourdes, plus souples.
- **Le berger** a un museau plus fin (plus de « dents de lapin ») et une tenue plus vivante au repos.
- **Le câlin** : le chat ne s'envole plus ; il monte avec les bras de l'humain qui se relève, et redescend avec lui.
- **Le chat ne fait plus pipi contre les arbres** (le berger, oui).
- **Collisions** : tout le corps (avant, milieu, arrière, tête) est tenu hors des murs et des meubles, aussi pendant les scènes ; le chat, le berger et l'humain ne se traversent plus (le plus léger s'écarte). Les plantes en pot, le palmier et le bord du panier arrêtent aussi.
- **Les arbres** : moins nombreux, bien plus grands (à la bonne échelle) ; quand un tronc passe entre la caméra et le personnage, il devient transparent autour de lui, et ce qui est tout près de la caméra s'efface.
- **La boxe cogne** : la force est dans le coup, sans aucun tremblement. La patte s'arme, accélère et s'arrête net sur le cuir (elle n'entre jamais dans le sac) ; tout le poids du corps passe dans le coup (il plonge vers le sac, la tête rentre, les oreilles se couchent) ; à l'impact, un très court arrêt sur image, le sac s'écrase une fois, part loin et vrille sur sa chaîne après un crochet, et la poussière jaillit du cuir. La caméra reste immobile.
- **Le chat et le berger jouent ensemble** (`animaux/scenes/activites.js`, scène « jeu ») : le chat près du berger (ou le berger près du chat), `F` → *Jouer avec le berger* (*avec le chat*), ou Aide, « Aller directement à », « Le chat et le berger jouent ». Ils vont sur la pelouse dégagée la plus proche (jamais dans le salon, loin des troncs) et se mettent face à face. Le berger fait deux révérences (l'avant au ras du sol, l'arrière en l'air, la queue en hélice, la gueule entrouverte), le chat se tapit en remuant l'arrière-train puis bondit ; le berger saute de côté et file en rond, le chat derrière lui. Demi-tour : le berger s'aplatit, le chat fait un bond de côté, le dos rond et la queue dressée, et c'est lui qui se fait poursuivre dans l'autre sens. Pour finir, le chat se retourne, se dresse et tapote le nez du berger qui baisse la tête en remuant la queue, puis ils s'assoient côte à côte (petits cœurs). Pendant le jeu, leurs corps se repoussent comme d'habitude : ils ne se traversent pas.
- **La corneille** (`animaux/scenes/corneille.js`) : une corneille noire vit dans le jardin. Posée, elle picore (tout le corps se penche, le bec touche l'herbe), marche une patte après l'autre en hochant la tête, sautille, regarde autour d'elle par petits coups secs, croasse deux ou trois fois de suite (le bec s'ouvre, la queue bat), se lisse les plumes de l'aile ; sa tête reste à l'horizontale quand le corps bouge, comme chez tous les oiseaux. Quand le chat, le berger ou l'humain approche, elle s'envole : elle se ramasse, bondit, bat des ailes (le bras puis la main, qui suit avec un peu de retard, les six rémiges du bout écartées comme des doigts), plane, tourne en grands cercles, puis se pose (ailes en avant, queue ouverte, pattes tendues) dans l'herbe ou en travers du bras de la potence du punching-ball. Ses vols restent sous les plus basses branches, loin des troncs, du salon et de la potence. Posée, ses ailes sont repliées le long du flanc, les grandes plumes croisées en pointe sur la queue. Aide, « Aller directement à », « La corneille » : le chat la guette de loin.
- **Diriger la corneille** (Réglages, « La corneille », touche `C`, ou Aide, « Diriger la corneille ») : posée, le rond ou ZQSD la font marcher (jusqu'au bord, ou Maj : une suite de grands bonds), `F` la fait croasser ; Espace (Saut) la fait s'envoler. En vol, la direction donne le cap (elle vire en penchant, la caméra se range peu à peu derrière elle), Saut tenu la fait monter à grands battements, lâché elle plane en descendant doucement, `X` (ou Agir, « Se poser ») la fait piquer vers le sol ; près du sol elle se cabre et se pose. En descendant tout près du bras de la potence, elle s'y perche (ou Agir, « Se percher sur la potence »). Elle ne traverse ni les troncs, ni le salon, ni la potence, ni le chat, le berger ou l'humain. Choisir un autre personnage lui rend sa vie à elle.
- **Les plumes de la corneille** : sur le corps et la tête, des plumes de couverture se recouvrent comme des tuiles, le bout tourné vers la queue, avec une ombre fine sous chaque bord ; sur l'aile, des rangées de couvertures puis les rémiges secondaires côte à côte (chacune sa tige, le bord de fuite festonné) ; les six rémiges primaires écartées, avec leur tige ; la queue en douze rectrices ; la gorge hérissée de plumes pointues. Le crâne est plat et file en pente jusqu'au bout du bec, les joues sont plates, une petite arête au-dessus de l'œil.
- **Le pelage merle du berger** : un fond gris-bleu plus soutenu, et dans le gris, des poils noirs et des poils argentés mêlés un à un (« poivre et sel »), comme sur un vrai bleu merle ; le blanc et le feu restent nets.
- **Les vrais squelettes** (touche `B`, ou Réglages, « Afficher seulement le squelette ») : le chat et le berger ont un squelette de carnivore, os par os, qui bouge avec l'animation (`moteur/vue-squelette.js`) : 7 vertèbres cervicales (l'atlas et ses ailes, l'axis et sa crête), 13 thoraciques aux apophyses épineuses hautes au garrot, 13 paires de côtes (9 jusqu'au sternum, 3 sur l'arc costal, une flottante) et 8 sternèbres, 7 lombaires aux longues apophyses transverses, le sacrum soudé, une vingtaine de caudales ; le bassin (ilium, ischium, pubis, acétabulum) ; l'omoplate et son épine ; humérus, radius, ulna et olécrane, carpe, métacarpes, l'ergot, 4 doigts de 3 phalanges (et les griffes rentrées du chat) ; fémur, grand trochanter, rotule, tibia, fibula, calcanéum, tarse, métatarses ; le crâne avec sa crête, les orbites, les arcades zygomatiques, les bulles tympaniques, les crocs, les incisives, les prémolaires et la mandibule. Les disques intervertébraux et les cartilages sont bleutés, les articulations des pattes en rose. Tous les petits os d'un même os d'animation sont cuits en un seul maillage à la première demande : une centaine de dessins par animal au lieu de plusieurs centaines.
- **Rien ne se traverse** : le sac s'arrête et rebondit sur les corps (il ne passe plus à travers le chat, le berger ou l'humain qui passent à côté) ; à quatre pattes, le boxeur se tient un peu plus loin du sac et s'avance en se dressant ; l'humain a un disque de collision assez large pour que ses bras et ses épaules restent hors des murs ; il garde ses distances avec le berger quand il attache et détache la laisse ; un personnage pris par une scène ne bouge plus, c'est l'autre qui s'écarte. En mode `?debug`, `ChatMalo.FUSE` liste, scène par scène, la pire interpénétration mesurée entre les corps (sphères et capsules calées sur les os), les meubles, les murs et le sac.
- **Plus fluide sur téléphone** : moins de pixels et moins de couches de poils au départ (la qualité s'ajuste ensuite toute seule pour garder l'image fluide), cartes d'ombres plus petites, et on ne dessine plus ce qui est hors du champ (meubles, arbres, aussi dans les ombres). Le décor utilise un shader sans découpe, que les GPU des téléphones traitent bien plus vite ; seuls les arbres gardent la découpe.
- **Chargement plus rapide** : le décor, le chat et le berger sont construits en parallèle par des Web Workers (`moteur/ouvrier.js`), puis assemblés ; le chat roux n'est préparé que si on le choisit. Il faut toujours ouvrir le jeu par un petit serveur local (voir *Lancer le projet*) ; sans Workers, il se construit comme avant.


## Boxe en musique, tractions, dips, mode photo, corneille en piqué et milieu du salon

**Pour y aller tout de suite** : *Aide* → « Aller directement à » → *La barre de traction* ou *Les barres parallèles* (chat ou berger), ou *Le punching-ball*, puis `F`.

- **Quitter à tout moment** : n'importe quelle touche de déplacement (ou le rond, ou `F`) arrête la scène en cours, où qu'elle en soit (fauteuil, arbre à chat, pompon, jeu, câlin, agrès, punching-ball…) ; l'humain se relève du fauteuil sans à-coup, depuis la position où il est.
- **Plus rien à travers les murs** : `F` ne propose plus une scène dont l'objet est de l'autre côté d'un mur (le chat dehors et l'arbre à chat dedans, les gamelles, la litière, un camarade de jeu).
- **Les fauteuils** : l'humain s'assoit en s'appuyant sur les accoudoirs, puis, s'il reste, change de position : un bras sur l'accoudoir, puis l'autre, les jambes croisées, le dos qui se cale. La caméra ne passe plus derrière le mur.
- **Le pompon** : le chat suit la boule des yeux et de la patte ; il ne frappe que quand elle est à portée (sinon il attend, ou passe au coup suivant), et la touche vraiment.
- **La barre de traction et les barres parallèles**, au bout du terrain du punching-ball : le chat ou le berger saute, s'accroche des pattes avant et enchaîne les tractions (le menton passe la barre, les pattes arrière pendent et se replient) ou les dips (les épaules descendent entre les barres et remontent). Les répétitions s'affichent au-dessus de lui.
- **Le concours de boxe en musique** : devant le sac, `F` ouvre un petit menu, *Concours en musique* (`1` ou `Entrée`) ou *Entraînement libre* (`2`). Trois rounds sur la musique (85 battements par minute) : le coup demandé glisse vers le rond, il faut le frapper quand il y arrive, avec la bonne touche (flèches ou `ZQSD` : ← crochet gauche, → crochet droit, ↑ direct, ↓ uppercut ; sur téléphone, quatre gros boutons). Chaque coup reçoit sa bulle animée : *Parfait !*, *Bien*, *Trop tôt*, *Trop tard*, *Mauvais coup !*, *Hors temps*, *Série ×5*. Plus on frappe en rythme, plus la jauge de force monte et plus le chat (ou le berger) cogne fort : onomatopées (*Paf*, *Pow !*, *Bam !*, *Ka-boum !*), éclair, secousse de l'écran, gros « boum » qui fait taire la musique douce une fraction de seconde. À la fin : score, précision, parfaits, meilleure série, médaille d'or, d'argent ou de bronze, et le record gardé dans le navigateur.
- **La musique** : « Bliss » (libre de droits) joue en boucle dès le premier geste ; une case *Musique* dans Réglages la coupe (le choix est retenu).
- **Le mode photo** (`P`, ou l'appareil photo en haut à droite) : la scène se fige en plein mouvement ; on tourne autour, on monte, on s'approche (glisser, molette ou pincer, flèches, `+` et `-`), on choisit la lumière (*Telle quelle*, *Heure dorée*, *Matin frais*, *Nuit bleue*, *Éclatante*, *Pastel*, *Noir et blanc*, *Vieille photo*) et un cadre (*Vignette*, *Cinéma*, *Polaroïd*), puis *Enregistrer la photo* : un fichier `.png` est téléchargé.
- **La corneille pique** : en vol, avancer tout droit (Z, ou le rond vers l'avant) la fait piquer comme un rapace, ailes à demi repliées et rejetées en arrière, de plus en plus vite ; elle se redresse toute seule au ras de l'herbe et file en rase-mottes. Reculer la cabre (elle remonte en ralentissant), gauche et droite la font virer. Contre un tronc, elle vire d'elle-même du côté dégagé.
- **De nouveaux tableaux** : *Sa Majesté*, le chat écaille de tortue assis bien droit sur un coussin de velours cramoisi, une petite couronne de travers, devant une draperie, et *La sieste*, le berger bleu merle couché dans un pré au couchant, le chat roulé en boule endormi sur son dos et un papillon bleu devant la truffe. Ils sont peints touche par touche (des milliers de petits traits qui suivent le poil).
- **Le milieu du salon** (`animaux/decor/milieu.js`) : un grand tapis rond tressé (anneaux jute, crème, terracotta, sauge, rose), une table basse ronde en chêne avec un plateau de laiton, une théière et deux tasses, deux livres, une petite plante grasse et des magazines sur l'étagère du bas ; un pouf tricoté moutarde et un pouf de velours vert sauge ; un gros coussin de sol terracotta à pompons ; un panier à jouets en osier (une balle rouge, un poisson en peluche, une canne à plumes). On bute contre chacun et on peut sauter dessus ; sur la table, la théière et les livres arrêtent aussi.

## Skatepark, boss souris, zoomies et bêtises

- **Le skate partout et le grand skatepark** (`jeu/skate.js`) : `K` (ou l'aide, *Faire du skate ici*) pose la planche devant le chat, où qu'il soit (jardin, chemin, salon, dessus d'un meuble bas), s'il y a la place, et il monte dessus. Chaque sol freine à sa façon (option `surface` de `createSkate`, donnée par `animaux/monde.js`) : béton et parquet glissent, le dessus des meubles presque autant, la terre du chemin freine un peu, l'herbe beaucoup, d'autant plus qu'on va vite. La planche voit le dessus des meubles bas comme un sol : un ollie assez haut monte sur le coussin de sol, un pouf ou le canapé, on roule dessus et l'on retombe de l'autre côté ; plus haut, c'est un mur (on rebondit, ou l'on tombe si l'on va vite). Au nord du coin street, le grand parc (six fois plus de béton en tout) : un long muret à deux arêtes, une longue barre, une funbox (deux plans inclinés et deux arêtes à coping), une pyramide, un escalier de quatre marches avec sa rampe en pente au milieu (le 50-50 y prend de la vitesse) et un plan incliné pour remonter, deux tremplins face à face avec 40 de vide entre eux. Sauter le gap et descendre les quatre marches d'un ollie rapportent des points (« Gap des tremplins », « Les quatre marches ») ; sans ollie, on tombe dans le gap.
- **Le skatepark** (`jeu/skate.js`, `jeu/skatehud.js`), un coin « street » dans le jardin : une dalle de béton (joints, taches, traces de gomme), un muret à coping, une barre de slide, un tremplin, une plateforme avec son plan incliné et trois marches. Le chat près de la planche, `F` → *Faire du skate* (ou l'aide, « Le skatepark »). Il pousse, freine et tourne ; `Espace` fait un ollie (tenu, il monte plus haut), `J` un kickflip, `K` un pop shove-it, `L` un treflip, `G` (tenu) un 50-50 sur la barre ou le muret, où il faut garder l'équilibre (gauche, droite). La planche a sa propre physique : gravité plus franche que dans le reste du jeu (une demi-seconde en l'air), appui sur les deux trucks, réception à plat ou de travers, chutes (figure pas finie, dans le mur, tombé de la barre). Elle tourne sous les pattes repliées sans jamais les traverser. Les figures s'enchaînent en suite, avec un multiplicateur ; l'écran garde le score de la session et le meilleur combo. Tout est original (code, formes, noms) : les réglages s'inspirent de la physique réelle du skate et de ce que les créateurs de jeux de skate réputés ont expliqué publiquement, sans aucun code ni aucune ressource de ces jeux.
- **Le boss final de la boxe** (`jeu/boss.js`, `jeu/concours.js`) : au round 3 du concours, le sac laisse la place à une énorme souris en feutre (le grand frère de la souris du chat), qui pend à la même chaîne et regarde toujours le boxeur. Elle a une jauge de vie ; elle riposte en fonçant sur lui avec un petit « pouic » (aux moments prévus, et quand on rate un coup), il recule et se protège. La mettre K.O. rapporte 1 000 points.
- **Les zoomies** (`animaux/scenes/zoomies.js`) : le chat sur le tapis rond, `F` → *Faire les zoomies*, ou `N`, ou l'aide. Déclenchées par une action, jamais par l'heure : il se ramasse, puis fait trois tours du salon à fond, oreilles plaquées et queue dressée qui fouette ; il bondit sur le canapé et le traverse en courant, rebondit sur un fauteuil puis sur l'autre, et recommence. Pour finir, il s'assoit sur le tapis et halète, la langue un peu sortie.
- **Le chat qui fait tomber les objets** (`animaux/scenes/betises.js`) : sur la tablette de la cheminée, une tasse, un petit cadre photo (un chat noir sur une colline), un vase avec sa marguerite et une pelote de laine. Devant la cheminée, `F` → *Faire tomber les objets*, ou `T`, ou l'aide. Le chat saute sur la tablette, s'assoit devant le premier bibelot, vous regarde droit dans les yeux (clignement lent), le tapote deux fois du bout de la patte, vous regarde encore… et le pousse dans le vide ; il le suit des yeux et sursaute au bruit. Puis le suivant. Les objets tombent pour de vrai (corps rigides : ils basculent au bord, tournoient, rebondissent sur le marbre de l'âtre et roulent sur le tapis) ; par terre, on les bouscule en passant. On recommence : tout est remis en place.

## Megaramp, figures enchaînées, pompon scénarisé et menu

- **La megaramp** (`jeu/skate.js`, profils `rollin`, `mkick`, `kback`, `knollback`, `land`, `qp`) : au nord du grand parc, une zone de béton plus large et plus aérée porte une tour de départ (70 de haut, plateforme et descente), un grand tremplin, sa piste de réception en pente et un mur en quart de lune pour une figure en vert. Les pentes n'ont pas de limite de vitesse, la vitesse se conserve à la réception (elle suit la pente), le chemin et l'herbe freinent beaucoup moins qu'avant. Menu › *Aller directement à* › *Skate* › *La megaramp* pose le chat en haut de la tour, planche aux pattes.
- **Plusieurs figures d'affilée** : en l'air, J, K ou L pendant une figure la met en file d'attente ; elle part dès que la précédente a fini de tourner, s'il reste assez de temps de vol (calculé à partir de la vitesse verticale et de la hauteur). Chaque figure terminée compte dans le combo, une seule fois.
- **Les pattes entraînent la planche** : pour le kickflip, la patte avant reste collée au bord du plateau pendant le début de la rotation (le « flick »), puis accompagne le mouvement et se replie ; pour le shove-it, la patte arrière pousse la queue (le « scoop ») ; le treflip combine les deux. La rotation de la planche démarre lentement tant que la patte la tient, puis accélère quand elle la lâche.
- **Le pompon de l'arbre à chat, entièrement scénarisé** (`animaux/scenes/arbre-a-chat.js`) : au lieu d'une simulation libre, toute la scène est calculée à l'avance quand elle commence. Le pompon est un pendule amorti, intégré pas à pas (1/240 s) ; chaque coup de patte est placé à l'instant où la balle passe devant le chat, sur la face qu'elle présente, et la vitesse du coup est choisie puis vérifiée sur toute la trajectoire contre l'arbre à chat (poteaux, niches, plateformes, socle) et contre le corps du chat dans la pose prévue à chaque instant (sphères mesurées : tête, poitrail, flancs, croupe) ; si un passage est trop près, le coup précédent est adouci et tout est recalculé. Le chat se met à l'affût, s'assoit, tape (une tape, trois coups, un grand coup), se dresse pour boxer (quatre coups), recule, se ramasse et bondit pour l'attraper au moment où la balle revient au centre, puis la relâche en la poussant devant lui (ce lancer est lui aussi vérifié contre son vrai corps à cet instant). Les pattes vont chercher le point de contact exact : armé, frappe, accompagnement, retour.
- **Le son** : la musique est plus basse par défaut ; Menu › *Son* règle le volume de la musique et celui des bruitages (retenus d'une visite à l'autre).
- **Un seul menu** : en haut à droite, *Menu* ouvre des catégories qui s'ouvrent une à une : *Aller directement à* (par groupe : chat, skate, berger, humain, sport, corneille), *Commandes*, *Personnage*, *Son*, *Affichage et caméra*, *Nouveautés*. En bas à gauche, il ne reste qu'une petite ligne de touches (clavier), qui ouvre les commandes.

## Figures au timing, boardslide, impossible, gestes au doigt et tuto skate

- **D'abord l'ollie, puis la figure** (`jeu/skate.js`, `WIN`) : les figures ne partent plus du sol. On saute (Espace, ou glisser vers le haut sur téléphone), puis on lance la figure en l'air, dans la fenêtre qui suit le pop : entre 0,06 et 0,2 s, c'est *Parfait !* (points × 1,5) ; jusqu'à 0,32 s, c'est bon ; plus tard, s'il ne reste pas le temps de la finir, le chat la tente quand même, la planche n'est pas rattrapée et c'est la chute (*Trop tard !*). Avec beaucoup de temps en l'air (megaramp, quart de lune, gap), on peut toujours la lancer et en enchaîner d'autres. Une figure demandée au sol affiche « Ollie d'abord, puis la figure ».
- **Nouvelles figures** : heelflip (U), varial kickflip (I), 360 shove-it (O) et impossible (Y), en plus du kickflip (J), du pop shove-it (K) et du treflip (L). Chaque figure a sa patte qui entraîne la planche (le heelflip, la patte avant gauche vers l'autre bord). L'impossible enroule la planche autour de la patte arrière (rotation autour de l'axe en travers, pivot à la queue, `WRAP_PX`), en passant à côté du chat et pas à travers lui ; il demande un ollie haut.
- **Le boardslide** (H, ou glisser vers le haut en l'air sur téléphone) : sur une barre ou l'arête d'un muret, la planche se met en travers, le plateau posé sur la barre entre les deux essieux ; l'équilibre se garde comme au 50-50 ; sur la rampe d'escalier, la pente devient un roulis. À la sortie, la planche se remet dans l'axe en un éclair.
- **La caméra à la troisième personne** : sur la planche, la caméra se range derrière le chat, plus près et plus bas, et suit le sens où il file (le sens de la glisse sur une barre, le sens du vol en l'air) ; elle reprend sa place moins d'une seconde après qu'on l'a tournée soi-même. Sur téléphone, elle suit toujours (les doigts servent aux figures).
- **Au doigt, sur téléphone** : plus de boutons de figures. Le rond à gauche pousse, freine et tourne ; tout le reste se fait en glissant le doigt n'importe où sur l'écran : vers le haut, l'ollie (plus le geste est vif, plus il saute haut) ; puis en l'air ← kickflip, → heelflip, ↓ pop shove-it, ↗ treflip, ↖ varial kickflip, ↘ 360 shove-it, ↙ impossible, ↑ boardslide ; un doigt posé en l'air, le 50-50. Une flèche s'affiche là où le doigt a glissé.
- **Le tuto skate** : Menu › *Tuto skate* explique tout pas à pas (monter, rouler, l'ollie, la figure au bon moment, les barres, enchaîner, descendre), au clavier ou au doigt selon l'appareil, avec deux boutons pour aller essayer au skatepark ou sur la megaramp.

## Rampe en U, vitesse et pompon vivant

- **La rampe en U** (`jeu/skate.js`, `HP`) : un half-pipe au fond de l'esplanade du nord, à côté de la megaramp. Deux murs en quart de cercle (rayon 28, presque verticaux en haut, 84°), un fond plat de 40, une plateforme et un garde-corps en haut de chaque côté, un tube d'acier sur chaque lèvre. On part de la plateforme ouest (Menu › Aller directement à › Skate › *La rampe en U*) : on pousse, le chat plonge, traverse le fond plat et monte le mur d'en face. En haut, il s'envole tout droit, fait demi-tour en l'air et retombe dans la courbe ; monté en marche arrière, il redescend en avant. Pousser dans le fond plat entretient la vitesse.
- **Beaucoup de temps en l'air** : dans la rampe en U, l'envol au-dessus de la lèvre flotte (gravité réduite, `HP_G`) : plus d'une seconde en l'air, de quoi enchaîner deux ou trois figures (J puis L puis U…, ou trois gestes au doigt). Chaque envol rapporte un *Air 180* dans le combo.
- **L'ollie dans la rampe en U** (`HP_OLLIE`) : il saute haut, et d'autant plus haut que le chat va vite. Dans le fond plat (entre les deux lèvres), le saut flotte (gravité réduite) et monte au-dessus des murs ; en l'air, la planche file moins vite pour retomber dans la courbe d'en face plutôt que par-dessus la lèvre, et retrouve tout son élan en se posant (elle continue de monter le mur). En montant le mur, l'ollie part tout droit, encore plus haut qu'en se laissant porter, avec un bonus qui grandit avec la vitesse.
- **La caméra de profil** : dans la rampe en U, la caméra se place sur le côté et assez loin pour voir les deux murs (sinon elle ferait demi-tour à chaque mur).
- **Plus de vitesse, plus vite** : le chat pousse plus fort et plus souvent (de 0 à 120 en une seconde environ, au lieu de trois), va jusqu'à 185 en poussant (255 avec Maj) et la planche freine moins d'elle-même.
- **Le pompon, un chat vif** (`animaux/scenes/arbre-a-chat.js`) : le jeu dure une dizaine de secondes au lieu de vingt et suit les gestes d'un vrai chat. L'affût ventre à terre, la tête verrouillée sur le pompon et le bout de la queue qui fouette ; l'arrière-train qui frétille et les pattes arrière qui piétinent ; le bond au moment où le pompon passe au milieu ; il le tient, le pétrit (la mâchoire, la tête qui plonge, le corps qui roule) en pédalant des pattes arrière ; il le lâche en sursautant, le dos rond et la queue dressée ; à demi dressé, il le tape en rafales (un coup tous les 0,17 s, une patte puis l'autre, le dernier l'envoie loin), avec des pauses vives où il penche la tête ; un bond de côté le dos en arc ; il se ramasse, frétille et bondit pour l'attraper au vol. Tout reste calculé d'avance et vérifié : chaque patte arrive au contact du pompon à l'instant du coup (écart mesuré : moins de 0,25), et le pompon ne traverse jamais le chat ni l'arbre.


## Trois parties et fluidité sur PC

Le projet est maintenant rangé en `moteur/`, `animaux/` et `jeu/` (voir « Trois parties » plus haut), avec une page d'accueil, une page pour les animaux et une page pour le jeu.

Plus fluide, sans rien changer à l'image :

- **Ce qui est hors du champ n'est plus dessiné.** Le chat, le berger et l'humain ne passent plus par l'image ni par les cartes d'ombres quand ils sont hors du champ de la caméra ou de la lumière (une boîte large autour de chacun, poses et poils compris).
- **La carte d'ombres du soleil couchant n'est refaite que si le salon est dans le champ.**
- **Les couches de poils suivent la taille à l'écran.** De près, il y en a autant que demandé (32 par défaut). De loin, quand le poil ne fait plus que quelques pixels d'épaisseur, il en faut moins pour la même image : on garde au moins 2,5 couches par pixel d'épaisseur (l'écart entre deux couches reste sous la moitié d'un pixel), et jamais moins de 12.

Mesuré sur le même parcours (rendu logiciel, 960 × 540 : les chiffres comparent avant et après, ce ne sont pas les images par seconde d'un vrai PC) : temps d'une image −39 % au skatepark, −27 % à la boxe, −23 % en vue large, −82 % en dirigeant la corneille ; identique au départ, où tout est dans le champ et tout près.

## Style film d'animation (à la Pixar)

Le chat, le berger, l'humain et le jeu (skate, boxe, tractions, dips) prennent un style de film d'animation, pour l'allure et pour les mouvements.

- **L'allure** : têtes plus grosses (chat ×1,27, berger ×1,19) et grands yeux (chat ×1,22, berger ×1,42), pupilles qui s'ouvrent quand l'animal s'excite. L'humain a maintenant des couleurs (peau, cheveux avec frange, t-shirt corail, jean, baskets à semelle corail, sourcils, joues, lèvres), de grands yeux qui clignent, une lumière chaude qui traverse la peau et un liseré de lumière sur les bords.
- **Les mouvements** (`moteur/dessin-anime.js`, `createToon`) : une couche qui s'applique à tout le monde, par-dessus la marche et les scènes. Écrasement et étirement à volume constant autour des pieds (on se ramasse avant de sauter, on s'étire en l'air, on s'écrase à la réception et on rebondit), le corps qui plonge en freinant et part en arrière en accélérant, la tête qui mène les virages et suit le saut avec un temps de retard, la queue qui traîne et se soulève. Les pattes posées restent exactement à leur place (`kit.sq`, `sqM`/`unsqM`). Réglages par animal dans `TOON`.
- **Le jeu** : en skate, la planche commande l'écrasement (accroupi avant l'ollie, étiré en l'air) ; à la boxe, un armé plus franc avant chaque coup, le corps qui se ramasse puis s'allonge à l'impact, et un retour qui dépasse un peu avant de revenir ; aux tractions, une petite descente avant chaque montée qui dépasse légèrement, la tête passe derrière la barre.
- **Le pompon** : le chat ne le mordille plus, il le pétrit entre ses pattes avant.

## Jeux entièrement écrits d'avance

Les jeux ne s'ajustent plus en route : chacun est écrit d'un bout à l'autre au moment où il commence (ou, pour la balle, au moment où elle quitte la main), puis il se lit au temps qui passe. Les animaux suivent un trajet écrit (`A.rail` dans `animaux/monde.js` : place, cap et vitesse à chaque instant, sans poussée ni collision) ; les outils de trajet sont dans `animaux/scenes/trajets.js` (chemin adouci, allure qui accélère et freine pile au bout, durée d'un bond).

- **La balle du berger** (`animaux/scenes/jouer.js`, `planThrow`) : le vol, les rebonds, le roulé et l'arrêt sont calculés d'un coup (avec les contacts du décor). Le berger suit le trajet de la balle et s'arrête la gueule pile au-dessus d'elle (tête baissée, mesurée sur l'animation), la prend, fait un demi-tour serré, revient face à l'humain et la pose ; sa chute est écrite aussi. L'humain se penche et la ramasse : la main arrive sur la balle. Le sens du lancer est choisi pour que tout le trajet du berger passe sans toucher un mur, un meuble ou un tronc. Même son arrivée à côté de l'humain est écrite (`planApproach`) : il le contourne à 40 de distance et finit dans l'axe du lancer.
- **La canne à pompon** (`planCat`) : l'affût (le pompon glisse au sol d'un côté à l'autre puis s'immobilise), le bond qui le plaque, le pétrissage (jamais de mordillement), cinq coups de patte assis et quatre tapes dressé (le pompon fait la navette d'une patte à l'autre ; chaque patte part à temps et le touche pile à l'instant prévu), puis un grand bond pour l'attraper au vol, la fierté et l'humain qui le reprend. Le chat vient à sa place par un trajet écrit lui aussi. Vérifié d'avance contre le corps du chat, posture par posture.
- **Le chat et le berger** (`activites.js`, `planPlay`) : les places, les révérences, le bond, la course en rond (le berger devant), le demi-tour (le chat fait un bond de côté), l'autre sens (le chat devant), les tapes sur la truffe (la patte arrive sur la truffe, sans y entrer) et le repos. Les écarts entre les deux corps sont vérifiés à chaque centième de seconde des courses.
- Reste à faire de même pour le pompon de l'arbre à chat (il garde sa petite correction en route autour de la tête du chat).

