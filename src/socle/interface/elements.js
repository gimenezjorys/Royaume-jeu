// Fabrique d'éléments HTML, reprise de Fort Boutique : petite, sans bibliothèque.
//   creer('button.bouton#installer', { type: 'button', texte: 'Installer' })
//   creer('div.panneau', {}, [titre, bouton])
// « texte » remplit le contenu ; les autres attributs sont posés tels quels ; faux, null ou absent : rien n'est posé.

function poserAttribut(element, nom, valeur) {
  if (valeur === null || valeur === undefined || valeur === false) return;
  if (nom === 'texte') element.textContent = valeur;
  else element.setAttribute(nom, valeur === true ? '' : String(valeur));
}

// La description donne la balise, puis les classes (.classe) et l'identifiant (#id).
function poserClassesEtId(element, morceaux) {
  for (const morceau of morceaux) {
    if (morceau[0] === '.') element.classList.add(morceau.slice(1));
    else element.id = morceau.slice(1);
  }
}

export function creer(description, attributs = {}, enfants = []) {
  const [balise, ...morceaux] = description.split(/(?=[.#])/);
  const element = document.createElement(balise || 'div');
  poserClassesEtId(element, morceaux);
  for (const [nom, valeur] of Object.entries(attributs)) poserAttribut(element, nom, valeur);
  element.append(...[].concat(enfants).filter(Boolean));
  return element;
}

// ----- « On cache, on ne retire pas » (docs/pieges.md, point 21) -----
// Un élément retiré de la page pendant qu'un doigt appuie dessus ne reçoit jamais le lever du doigt, ni window où Phaser
// l'attend : le pointeur reste enfoncé et la carte zoome au lieu de glisser. Tant qu'un doigt touche l'écran, un élément à
// retirer est donc seulement caché ; il quitte la page quand le dernier doigt se lève.

const enAttenteDuLever = new Set();
let doigtsPoses = 0;

function retirerLesCaches() {
  if (doigtsPoses) return;
  for (const element of enAttenteDuLever) element.remove();
  enAttenteDuLever.clear();
}

// Le dernier doigt levé : les éléments cachés partent juste après, quand le lever a fini son chemin jusqu'à window.
function suivreLesDoigts(evenement) {
  doigtsPoses = evenement.touches.length;
  if (!doigtsPoses && enAttenteDuLever.size) setTimeout(retirerLesCaches);
}

for (const nom of ['touchstart', 'touchend', 'touchcancel']) globalThis.addEventListener?.(nom, suivreLesDoigts, { capture: true, passive: true });

// Vrai tant qu'un doigt touche l'écran (une fenêtre vivante attend qu'il se lève pour se remplir de nouveau).
export function unDoigtTouche() {
  return doigtsPoses > 0;
}

// Retire l'élément de la page tout de suite, ou, si un doigt touche l'écran, le cache jusqu'à ce qu'il se lève.
export function retirerApresLeDoigt(element) {
  if (!element) return;
  if (!doigtsPoses) {
    element.remove();
    return;
  }
  element.hidden = true;
  element.style.display = 'none';
  enAttenteDuLever.add(element);
}
