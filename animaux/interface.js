// L'interface commune des pages (le menu, les bulles, les commandes tactiles, le chargement), écrite dans la page
// au démarrage. Une autre partie (le jeu) y ajoute la sienne par A : ses puces et ses boutons du menu « Aller directement à »,
// ses catégories (le tuto skate), ses lignes de commandes (clavier, écran tactile) et ses écrans (le concours, le skate).
// La version (#vtag, .ver dans Nouveautés, #news) se change ici, une seule fois pour toutes les pages.
const VIDE = { titre: 'ChatMalo', chips: '', boutons: '', categories: '', touchesPC: '', touchesTel: '', ecrans: '' };

function monterInterface(ajouts = {}) {
  const A = { ...VIDE, ...ajouts };
  document.body.insertAdjacentHTML('afterbegin', `
<canvas id="gl" tabindex="0" aria-label="Chaton, berger australien et humain en 3D, dans un salon et un jardin. ZQSD ou flèches pour marcher, Espace pour sauter, F pour agir (la bulle dit quoi), C pour changer de personnage (chat, berger, humain, corneille), V pour la caméra libre, plus et moins pour zoomer."></canvas>

<header class="id">
  <h1>${A.titre}</h1>
  <div class="vtag" id="vtag">Version du 10 décembre, 21 h</div>
  <p>Modèle 3D sculpté et peint uniquement par le code, en WebGL 2. Aucun fichier 3D, aucune image, aucune bibliothèque.</p>
</header>

<details class="menu" id="menu">
  <summary><span class="burger" aria-hidden="true"><i></i><i></i><i></i></span><span class="menu-t">Menu</span></summary>
  <div class="menu-body">
    <details class="cat" name="menu-cat" id="cat-goto" open>
      <summary>Aller directement à</summary>
      <div class="cat-b goto">
        <div class="chips" role="group" aria-label="Pour qui">
          <button type="button" data-g="chat" aria-pressed="true">Chat</button>
          <button type="button" data-g="berger" aria-pressed="false">Berger</button>
          <button type="button" data-g="humain" aria-pressed="false">Humain</button>
          <button type="button" data-g="corneille" aria-pressed="false">Corneille</button>
${A.chips}
        </div>
        <div class="goto-b">
          <button type="button" data-g="chat" data-goto="caca">La litière <small>faire ses besoins</small></button>
          <button type="button" data-g="chat" data-goto="boire">Boire de l'eau <small>à sa gamelle</small></button>
          <button type="button" data-g="chat" data-goto="pompon">Le pompon de l'arbre à chat <small>affût, bond, il le pétrit, rafales de coups de patte</small></button>
          <button type="button" data-g="chat" data-goto="souris">La souris en feutre <small>la chasser</small></button>
          <button type="button" data-g="chat" data-goto="griffes">Le griffoir palmier <small>faire ses griffes</small></button>
          <button type="button" data-g="chat" data-goto="jeu">Le chat et le berger jouent <small>ensemble sur la pelouse</small></button>
          <button type="button" data-g="chat" data-goto="betises">Faire tomber les objets <small>les bibelots de la cheminée</small></button>
          <button type="button" data-g="chat" data-goto="zoomies">Les zoomies de minuit <small>trois tours du salon à fond</small></button>
          <button type="button" data-g="chat" data-goto="corneille">Guetter la corneille <small>dans le jardin</small></button>
          <button type="button" data-g="chat" data-habit="cat">Une petite habitude <small>toilette, oreille, derrière…</small></button>
          <button type="button" data-g="berger" data-goto="pipiChien">Pipi contre un arbre</button>
          <button type="button" data-g="berger" data-goto="boireChien">Boire de l'eau <small>à sa gamelle</small></button>
          <button type="button" data-g="berger" data-goto="corde">La corde à nœuds <small>tirer, secouer</small></button>
          <button type="button" data-g="berger" data-goto="panier">Le panier douillet <small>se coucher, dormir</small></button>
          <button type="button" data-g="berger" data-habit="dog">Une petite habitude <small>truffe, renifler, creuser…</small></button>
          <button type="button" data-g="humain" data-goto="nettoyer">Nettoyer la litière</button>
          <button type="button" data-g="humain" data-goto="calinChat">Câlin avec le chat</button>
          <button type="button" data-g="humain" data-goto="calinChien">Câlin avec le berger</button>
          <button type="button" data-g="humain" data-goto="promenade">Promener le berger <small>la laisse</small></button>
          <button type="button" data-g="corneille" data-goto="volCorneille">Diriger la corneille <small>marcher, s'envoler, planer, se percher</small></button>
          <button type="button" data-g="corneille" data-goto="corneille">La guetter avec le chat <small>dans le jardin</small></button>
        </div>
${A.boutons}
        <p class="goto-n" id="goto-note" hidden></p>
        <p class="goto-h desk-only">Puis appuie sur <span class="k">F</span> : la bulle dit ce qu'il va faire.</p>
        <p class="goto-h touch-only">Puis touche le bouton Agir (ou la bulle) : elle dit ce qu'il va faire.</p>
      </div>
    </details>
${A.categories}

    <details class="cat" name="menu-cat" id="cat-keys">
      <summary>Commandes</summary>
      <div class="cat-b">
        <dl class="keys-desk">
          <dt>ZQSD, flèches</dt><dd>marcher (Maj : courir)</dd>
          <dt>Espace</dt><dd>sauter</dd>
          <dt>F</dt><dd>agir : la bulle au-dessus du personnage dit quoi. Monter sur un fauteuil, grimper à l'arbre à chat, jouer (le pompon, la souris, la corde), manger, boire, un câlin, promener le berger en laisse, faire ses besoins, nettoyer la litière… Ailleurs, s'asseoir.</dd>
          <dt>C</dt><dd>changer de personnage : chat, berger, humain, corneille</dd>
          <dt>Bouger</dt><dd>n'importe quelle touche de déplacement (ou F) arrête la scène en cours, à tout moment</dd>
${A.touchesPC}
          <dt>T</dt><dd>faire tomber les objets de la cheminée ; F pour l'arrêter</dd>
          <dt>N</dt><dd>les zoomies : trois tours du salon à fond ; F ou une flèche pour l'arrêter</dd>
          <dt>La corneille</dt><dd>ZQSD pour marcher (Maj : grands bonds) ; Espace pour s'envoler, tenu pour monter, lâché pour planer ; en vol, Z pour piquer, S pour se cabrer, Q et D pour virer ; X pour se poser ; F pour croasser</dd>
          <dt>P</dt><dd>mode photo : flèches pour tourner, + et − pour s'approcher, L la lumière, K le cadre, Entrée pour enregistrer, P ou Échap pour quitter</dd>
          <dt>V</dt><dd>caméra libre (Espace monte, X descend)</dd>
          <dt>B</dt><dd>voir le squelette</dd>
          <dt>Souris</dt><dd>glisser pour tourner la caméra, molette pour zoomer</dd>
        </dl>
        <dl class="keys-touch">
          <dt>Rond à gauche</dt><dd>marcher ; pousse jusqu'au bord pour courir</dd>
          <dt>Saut</dt><dd>sauter</dd>
          <dt>Agir</dt><dd>la bulle au-dessus du personnage dit quoi (tu peux aussi la toucher). Ailleurs, s'asseoir.</dd>
          <dt>Écran</dt><dd>glisser pour tourner la caméra, pincer pour zoomer</dd>
          <dt>Bouger</dt><dd>le rond (ou Agir) arrête la scène en cours, à tout moment</dd>
${A.touchesTel}
          <dt>Bêtises</dt><dd>Agir devant la cheminée : il pousse les bibelots un par un ; Agir pour l'arrêter</dd>
          <dt>Zoomies</dt><dd>Agir sur le tapis rond : trois tours du salon à fond</dd>
          <dt>Appareil photo</dt><dd>en haut à droite : la scène se fige, glisse pour tourner, pince pour t'approcher, puis Enregistrer</dd>
          <dt>La corneille</dt><dd>le rond pour marcher ; Saut pour s'envoler, tenu pour monter, lâché pour planer ; en vol, le rond pour piquer, se cabrer, virer ; Agir : croasser, se poser, se percher</dd>
        </dl>
      </div>
    </details>

    <details class="cat" name="menu-cat" id="cat-perso">
      <summary>Personnage</summary>
      <div class="cat-b rows">
        <fieldset class="seg">
          <legend>Personnage contrôlé <kbd class="desk-only">C</kbd></legend>
          <label><input type="radio" name="ctrl" value="cat" checked><span>Le chat</span></label>
          <label><input type="radio" name="ctrl" value="dog"><span>Le berger</span></label>
          <label><input type="radio" name="ctrl" value="human"><span>L'humain</span></label>
          <label><input type="radio" name="ctrl" value="crow"><span>La corneille</span></label>
        </fieldset>
        <fieldset class="seg">
          <legend>Choix du chat</legend>
          <label><input type="radio" name="cat" value="calico" checked><span>Chat tricolore</span></label>
          <label><input type="radio" name="cat" value="red"><span>Chat roux</span></label>
        </fieldset>
      </div>
    </details>

    <details class="cat" name="menu-cat" id="cat-son">
      <summary>Son</summary>
      <div class="cat-b rows">
        <label class="check"><input type="checkbox" id="music" checked> Musique (« Bliss », libre de droits)</label>
        <div>
          <label class="lab" for="vol-music">Volume de la musique <output id="vol-music-out" for="vol-music">35 %</output></label>
          <input type="range" id="vol-music" min="0" max="100" step="5" value="35">
        </div>
        <div>
          <label class="lab" for="vol-sfx">Volume des bruitages <output id="vol-sfx-out" for="vol-sfx">80 %</output></label>
          <input type="range" id="vol-sfx" min="0" max="100" step="5" value="80">
        </div>
      </div>
    </details>

    <details class="cat" name="menu-cat" id="cat-vue">
      <summary>Affichage et caméra</summary>
      <div class="cat-b rows">
        <div>
          <label class="lab" for="shells">Couches de poils <output id="shells-out" for="shells">32</output></label>
          <input type="range" id="shells" min="8" max="72" step="4" value="32">
          <label class="check sub"><input type="checkbox" id="auto" checked> Ajuster selon la fluidité</label>
        </div>
        <div>
          <label class="lab" for="len">Longueur du poil <output id="len-out" for="len">100 %</output></label>
          <input type="range" id="len" min="40" max="160" step="5" value="100">
        </div>
        <label class="check"><input type="checkbox" id="fur" checked> Afficher le pelage</label>
        <label class="check"><input type="checkbox" id="bones"> Afficher seulement le squelette <kbd>B</kbd></label>
        <label class="check"><input type="checkbox" id="anim" checked> Animer la queue, le souffle, le regard</label>
        <label class="check"><input type="checkbox" id="rot"> Rotation automatique</label>
        <label class="check"><input type="checkbox" id="freecam"> Caméra libre <kbd>V</kbd></label>
        <button type="button" id="reset">Recentrer la vue</button>
      </div>
    </details>

    <details class="cat" name="menu-cat" id="cat-news">
      <summary>Nouveautés</summary>
      <div class="cat-b">
        <p class="ver">Version du 10 décembre, 21 h : l'humain a une silhouette d'homme, sans formes féminines : bassin étroit, hanches et fesses discrètes, taille droite, dos large en V, torse plat, cou plus épais, bras un peu plus forts, jean droit. Le visage aussi : mâchoire carrée, menton large, sourcils épais et droits, lèvres fines sans rose, cheveux courts avec une petite mèche relevée, t-shirt à col rond. Le squelette et les animations ne changent pas.</p>
        <p class="ver">Version du 5 décembre, 9 h : les jeux sont entièrement écrits d'avance, rien ne s'ajuste en route. La balle du berger : dès qu'elle quitte la main, tout est calculé (vol, rebonds, roulé, arrêt), le berger suit son trajet, s'arrête la gueule pile au-dessus d'elle, la rapporte et la pose ; l'humain se penche et la ramasse dans sa main. La canne à pompon : affût, bond sur le pompon (il le plaque et le pétrit), cinq coups de patte assis, quatre tapes dressé, puis un grand bond pour l'attraper au vol ; chaque patte touche le pompon pile à l'instant prévu, sans jamais entrer dedans. Le jeu du chat et du berger : places, révérences, bond, deux courses en rond, demi-tour, tapes sur la truffe et repos, tout est écrit au départ et vérifié (ils ne se touchent jamais, sauf les tapes).</p>
        <p class="ver">Version du 5 décembre, 7 h : style film d'animation (à la Pixar). Le chat, le berger et l'humain ont de plus grosses têtes et de grands yeux expressifs (les pupilles s'ouvrent quand ils jouent) ; l'humain a des couleurs (cheveux, t-shirt, jean, baskets). Les mouvements suivent les principes du dessin animé : on se ramasse avant de sauter, on s'étire en l'air, on s'écrase à la réception puis on rebondit ; le corps plonge quand on freine, la tête mène les virages, la queue traîne derrière. À la boxe, l'armé est plus franc ; aux tractions, une petite anticipation avant chaque montée, et la tête passe derrière la barre. Au pompon, le chat ne le mordille plus : il le pétrit entre ses pattes avant.</p>
        <p class="ver">Version du 5 décembre, 2 h 15 : le projet est en trois parties (le moteur 3D, les animaux, le jeu) ; l'accueil mène à la page des animaux et à celle du jeu (skate, boxe, traction, dips). Plus fluide sur PC sans perte de qualité : ce qui est hors du champ n'est plus dessiné, les poils s'adaptent à la distance ; Version du 4 décembre, 21 h 12 : dans la rampe en U, l'ollie saute haut (au-dessus des murs), d'autant plus haut qu'il va vite, puis retombe dans la courbe sans perdre son élan ; 21 h 05 : la rampe en U (un half-pipe : d'un mur à l'autre, plus d'une seconde en l'air au-dessus de chaque lèvre, deux ou trois figures d'affilée par envol, un ollie en montant le mur pour aller plus haut, la caméra de profil), un départ plus rapide et une vitesse de pointe plus haute, le jeu du pompon refait avec un chat vif (affût ventre à terre, frétillement de l'arrière-train, bond, il mordille le pompon en pédalant des pattes arrière, sursaut le dos rond, rafales de coups de patte, bond de côté, grand bond pour l'attraper) ; 20 h 45 : d'abord l'ollie, puis la figure au bon moment (Parfait : points × 1,5 ; trop tard : chute), le boardslide (la planche en travers sur la barre ou le muret), l'impossible, le heelflip, le varial kickflip et le 360 shove-it, la caméra qui suit le chat de dos en troisième personne, sur téléphone les figures en glissant le doigt n'importe où sur l'écran (plus de boutons), un onglet Tuto skate dans le menu ; 19 h : la megaramp (la tour de départ, le grand tremplin, le mur en quart de lune), plusieurs figures d'affilée en l'air, les pattes qui font tourner la planche (le flick de la patte avant pour le kickflip, la patte arrière pour le shove-it), plus de vitesse sans limite dans les pentes et la terre ne freine plus, un skatepark encore agrandi et plus aéré, le jeu du pompon entièrement scénarisé (la trajectoire de la balle est calculée à l'avance : elle ne traverse plus ni l'arbre à chat ni le chat), la musique moins forte et le son réglable, tout rangé dans un seul menu à catégories ; 16 h : le skate partout (touche K ou Aide › Faire du skate ici : jardin, chemin, salon ; l'herbe freine, le parquet glisse ; un ollie monte sur le coussin de sol, les poufs, le canapé), un skatepark six fois plus grand (funbox, pyramide, escalier de quatre marches et sa rampe en pente, gap entre deux tremplins, long muret, longue barre) ; 8 h : un skatepark street dans le jardin (le chat fait ollie, kickflip, pop shove-it, treflip et 50-50 sur la barre ou le muret, score, combos et chutes), le boss final du concours de boxe (au round 3, une souris géante qui riposte avec un « pouic »), les zoomies (trois tours du salon à fond, sur le canapé et les fauteuils), le chat qui fait tomber les bibelots de la cheminée ; 3 h : concours de boxe en musique (3 rounds en rythme, coups demandés aux flèches ou aux gros boutons, jauges de force et de rythme, bulles « Parfait ! », « Trop tôt », « Trop tard », gros impacts, médailles et record), musique « Bliss », barre de traction et barres parallèles (tractions et dips du chat et du berger), mode photo (figer, angle, lumière, cadre, enregistrer), la corneille pique quand on avance, deux nouveaux tableaux, le milieu du salon meublé (tapis rond, table basse ronde et service à thé, poufs, coussin de sol, panier à jouets), quitter une scène à tout moment en bougeant, plus rien à travers les murs, l'humain plus vivant au fauteuil, le chat touche vraiment le pompon ; 3 décembre, 23 h 30 : la corneille se dirige (marcher, grands bonds, s'envoler, planer, virer, piquer, se percher, croasser), plumes sur tout le corps, tête plus fine, pelage merle du berger plus vrai (poils noirs et argentés mêlés), mise à jour automatique (la page charge toute seule la dernière version envoyée sur GitHub, numéro écrit sous le titre) ; 23 h : le chat et le berger jouent ensemble (révérence, bond, course en rond, demi-tour, tapes sur le nez), une corneille dans le jardin (elle picore, marche, croasse, se perche sur la potence, s'envole quand on approche), vrais squelettes du chat et du berger (touche B), boxe plus puissante sans tremblement, plus rien ne se traverse (sac, câlins, laisse, murs, jouets), croix sur la bulle des nouveautés ; avant : griffoir palmier, panier douillet du berger, petites habitudes, oreilles souples, chargement plus rapide, plus fluide sur téléphone</p>
      </div>
    </details>
  </div>
</details>
<p class="hint desk-only" id="hint"><span class="k">F</span> agir <span class="dot">·</span> <span class="k">Espace</span> sauter <span class="dot">·</span> <span class="k">C</span> personnage <span class="dot">·</span> <button type="button" class="hint-more" id="hint-more">Toutes les commandes</button></p>
<div class="news" id="news" hidden role="status"><button type="button" class="news-x" id="news-x" aria-label="Fermer">×</button><b>Nouveau</b> l'humain a une silhouette d'homme : bassin étroit, dos en V, torse plat, mâchoire carrée, cheveux courts. <small>Version du 10 décembre, 21 h</small></div>
<div class="news maj" id="maj" hidden role="status"><button type="button" class="news-x" id="maj-x" aria-label="Fermer">×</button><b>Nouvelle version</b> en ligne : touche ici pour l'avoir</div>
<p class="freehint"><span class="desk-only">Caméra libre : avance, recule et tourne comme le personnage, Espace pour monter, X pour descendre. V (ou Menu › Affichage et caméra) pour revenir.</span><span class="touch-only">Caméra libre : le rond la promène, Saut la fait monter. Menu › Affichage et caméra pour revenir.</span></p>
<div class="pad" aria-label="Commandes tactiles">
  <div class="stick" id="stick" aria-label="Marcher (pousse jusqu'au bord pour courir)"><i></i></div>
  <button type="button" data-key="jump" class="jump">Saut</button>
  <button type="button" data-key="act" class="act" aria-label="Agir">Agir</button>
</div>
<button type="button" class="photo-btn" id="photo-btn" aria-label="Mode photo" title="Mode photo (P)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></button>
<div class="fx" id="fx" aria-hidden="true"></div>
${A.ecrans}
<div class="photo" id="photo" hidden></div>
<div class="prompt" id="prompt" hidden aria-live="polite"><kbd>F</kbd><span>Monter sur le fauteuil</span></div>
<div class="loader" id="loader" role="status"><span id="loader-txt">Modelage du chaton</span><div class="bar"><i id="loader-bar"></i></div></div>
`);
}

export { monterInterface };
