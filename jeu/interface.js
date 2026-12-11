// Ce que le jeu ajoute à l'interface commune (animaux/interface.js) : la puce et les raccourcis Skate et Sport,
// le tuto skate, les commandes du skate et de la boxe, et ses écrans (le concours de boxe, le skate, le menu du punching-ball).
const AJOUTS = {
  titre: 'ChatMalo <small>le jeu</small>',
  chips: `
          <button type="button" data-g="skate" aria-pressed="false">Skate</button>
          <button type="button" data-g="sport" aria-pressed="false">Sport</button>`,
  boutons: `
          <button type="button" data-g="skate" data-goto="rampeU">La rampe en U <small>half-pipe : d'un mur à l'autre, figures en l'air</small></button>
          <button type="button" data-g="skate" data-goto="megarampe">La megaramp <small>la tour, le grand tremplin, le mur</small></button>
          <button type="button" data-g="skate" data-goto="skate">Le skatepark <small>funbox, pyramide, escalier, gap, barres</small></button>
          <button type="button" data-g="skate" data-goto="skateIci">Faire du skate ici <small>la planche se pose devant lui, n'importe où</small></button>
          <button type="button" data-g="sport" data-goto="boxeChat">Le punching-ball <small>chat : concours en musique ou entraînement</small></button>
          <button type="button" data-g="sport" data-goto="boxeChien">Le punching-ball <small>berger : concours en musique ou entraînement</small></button>
          <button type="button" data-g="sport" data-goto="tractionChat">La barre de traction <small>chat, des tractions</small></button>
          <button type="button" data-g="sport" data-goto="tractionChien">La barre de traction <small>berger, des tractions</small></button>
          <button type="button" data-g="sport" data-goto="dipsChat">Les barres parallèles <small>chat, des dips</small></button>
          <button type="button" data-g="sport" data-goto="dipsChien">Les barres parallèles <small>berger, des dips</small></button>`,
  categories: `
    <details class="cat" name="menu-cat" id="cat-tuto">
      <summary>Tuto skate</summary>
      <div class="cat-b tuto">
        <ol class="desk-only">
          <li><b>Monter sur la planche.</b> <span class="k">K</span> n'importe où : la planche se pose devant le chat. Ou Aller directement à › Skate.</li>
          <li><b>Rouler.</b> <span class="k">Z</span> pousse (<span class="k">Maj</span> : plus fort), <span class="k">S</span> freine, <span class="k">Q</span> <span class="k">D</span> tournent. Les pentes donnent de la vitesse, sans limite.</li>
          <li><b>L'ollie.</b> <span class="k">Espace</span> : tiens pour charger, lâche pour sauter. Plus longtemps tenu, plus haut.</li>
          <li><b>La figure : d'abord l'ollie, puis la touche</b>, juste après le saut, pendant qu'il monte. Au bon moment : <i>Parfait !</i> et les points × 1,5. Trop tard : il n'a plus le temps de la finir et il tombe.</li>
        </ol>
        <dl class="tk desk-only">
          <dt><span class="k">J</span></dt><dd>Kickflip</dd><dt><span class="k">U</span></dt><dd>Heelflip</dd>
          <dt><span class="k">K</span></dt><dd>Pop shove-it</dd><dt><span class="k">O</span></dt><dd>360 shove-it</dd>
          <dt><span class="k">L</span></dt><dd>Treflip</dd><dt><span class="k">I</span></dt><dd>Varial kickflip</dd>
          <dt><span class="k">Y</span></dt><dd>Impossible (un ollie bien haut)</dd>
        </dl>
        <ol class="desk-only" start="5">
          <li><b>Barres et murets.</b> Un ollie au-dessus, puis tiens <span class="k">G</span> : 50-50 (sur les roues), ou <span class="k">H</span> : boardslide (la planche en travers). <span class="k">Q</span> <span class="k">D</span> gardent l'aiguille au milieu. <span class="k">Espace</span> pour en sauter.</li>
          <li><b>Enchaîner.</b> En l'air, la figure suivante pendant la première : elle part dès que la planche est rattrapée. Il faut du temps en l'air : la rampe en U, la megaramp, le gap.</li>
          <li><b>La rampe en U.</b> <span class="k">Z</span> pour plonger, puis pousse dans le fond plat. En haut de chaque mur il s'envole plus d'une seconde : deux ou trois figures d'affilée (<span class="k">J</span> puis <span class="k">L</span> puis <span class="k">U</span>…). <span class="k">Espace</span> (l'ollie) saute haut, d'autant plus haut que tu vas vite : dans le fond plat, il passe au-dessus des murs et retombe dans la courbe ; en montant le mur, il s'envole encore plus haut.</li>
          <li><b>Descendre.</b> <span class="k">F</span> ou <span class="k">Échap</span>.</li>
        </ol>
        <ol class="touch-only">
          <li><b>Monter sur la planche.</b> Aller directement à › Skate › Faire du skate ici (ou Agir près de la planche).</li>
          <li><b>Rouler.</b> Le rond à gauche : vers le haut pour pousser, vers le bas pour freiner, sur les côtés pour tourner.</li>
          <li><b>L'ollie.</b> Glisse le doigt vers le haut, n'importe où sur l'écran. Plus le geste est vif, plus il saute haut.</li>
          <li><b>La figure : d'abord l'ollie, puis un geste</b>, juste après, pendant qu'il monte. Au bon moment : <i>Parfait !</i> et les points × 1,5. Trop tard : il tombe.</li>
        </ol>
        <div class="gest touch-only" aria-label="Les gestes en l'air">
          <span>↖<small>Varial kickflip</small></span><span>↑<small>Boardslide (sur la barre)</small></span><span>↗<small>Treflip</small></span>
          <span>←<small>Kickflip</small></span><span class="mid">en l'air</span><span>→<small>Heelflip</small></span>
          <span>↙<small>Impossible</small></span><span>↓<small>Pop shove-it</small></span><span>↘<small>360 shove-it</small></span>
        </div>
        <ol class="touch-only" start="5">
          <li><b>Barres et murets.</b> Un ollie au-dessus, puis un doigt posé sur l'écran : 50-50. Ou glisse vers le haut en l'air : boardslide. Le rond garde l'aiguille au milieu ; glisse vers le haut pour en sauter.</li>
          <li><b>Enchaîner.</b> Un autre geste pendant la figure : la suivante part dès que la planche est rattrapée (rampe en U, megaramp, gap).</li>
          <li><b>La rampe en U.</b> Pousse avec le rond : il plonge, traverse le fond plat et s'envole en haut de chaque mur, plus d'une seconde. Enchaîne deux ou trois gestes par envol. L'ollie (glisser vers le haut) saute haut, d'autant plus haut que tu vas vite, dans le fond plat comme en montant le mur.</li>
          <li><b>Descendre.</b> La croix en haut.</li>
        </ol>
        <div class="tuto-go"><button type="button" data-goto="skate">Essayer au skatepark</button><button type="button" data-goto="rampeU">La rampe en U</button><button type="button" data-goto="megarampe">La megaramp</button></div>
      </div>
    </details>`,
  touchesPC: `
          <dt>Skate</dt><dd>K n'importe où : la planche se pose devant le chat ; ou F près de la planche. Z pousser (Maj : plus fort), S freiner, Q et D tourner ; Espace ollie (tenu : plus haut), puis en l'air la figure : J kickflip, U heelflip, K pop shove-it, O 360 shove-it, L treflip, I varial kickflip, Y impossible ; G 50-50, H boardslide (Q et D gardent l'équilibre) ; F ou Échap pour descendre. Tout est expliqué dans Tuto skate</dd>
          <dt>En l'air</dt><dd>la figure se lance après l'ollie, au bon moment (Parfait : points × 1,5 ; trop tard : chute) ; la suivante s'enchaîne si on la tape pendant la première</dd>
          <dt>Boxe</dt><dd>F devant le sac : 1 (ou Entrée) concours en musique, 2 entraînement libre ; pendant le concours, ← crochet gauche, → crochet droit, ↑ direct, ↓ uppercut, quand le coup arrive dans le rond ; Échap pour arrêter</dd>`,
  touchesTel: `
          <dt>Skate</dt><dd>Aller directement à › Skate › Faire du skate ici. Le rond pousse, freine et tourne ; tout le reste se fait en glissant le doigt n'importe où sur l'écran : vers le haut, l'ollie, puis en l'air une direction par figure. Tout est expliqué dans Tuto skate ; la croix en haut pour descendre</dd>
          <dt>Boxe</dt><dd>Agir devant le sac : concours en musique ou entraînement ; les quatre gros boutons quand le coup arrive dans le rond</dd>`,
  ecrans: `
<div class="boxe" id="boxe" hidden></div>
<div class="skate" id="skate" hidden></div>
<div class="bx-menu" id="bx-menu" hidden role="dialog" aria-label="Le punching-ball">
  <p>Le punching-ball</p>
  <button type="button" data-m="concours"><b>Concours en musique</b><small>3 rounds en rythme : frappe le bon coup au bon moment</small><kbd class="desk-only">1</kbd></button>
  <button type="button" data-m="libre"><b>Entraînement libre</b><small>il enchaîne ses séries tout seul</small><kbd class="desk-only">2</kbd></button>
</div>`,
};

export { AJOUTS };
