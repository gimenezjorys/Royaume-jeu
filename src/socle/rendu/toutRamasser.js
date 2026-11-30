// Le bouton rond « Tout ramasser » sur la ville (phase 8, mission Romain 5, P19). Le domaine qui sait ramasser le déclare
// (declarerToutRamasser) ; la vue ville le montre tant qu'elle est ouverte et que le domaine dit qu'il y a de quoi.
// Sa place est celle que la barre lui réserve (placeDansLaBarre('ramasser'), phase 8, Paulin 3 : au-dessus de la Carte).
// Mise en page : scenes.css (.ville-tout-ramasser) ; sa place : interface.css.

import { creer, placeDansLaBarre, surTap } from '../interface/interface.js';
import { adresse } from './jeu.js';
import { chargerLeStyleDesScenes } from './sceneHtml.js';

// La déclaration du domaine ({ etat() → { texte, nombre, icone } | null, ramasser() }), rangée sur une fonction : elle
// existe dès le début du module, même si un domaine se déclare pendant un cycle d'imports.
// Une déclaration par cible : 'ville' (par défaut) ou 'monde' (la carte du monde, mission Romain 6).
const declarations = new Map();

function declaration(cible) {
  return declarations.get(cible) ?? null;
}

// etat() : ce que montre le bouton ({ texte, nombre, icone }) ou null pour le cacher ; ramasser() : ce que fait un toucher.
export function declarerToutRamasser(fonctions, cible = 'ville') {
  declarations.set(cible, fonctions);
}

// Pose le bouton pour la vue ville ouverte et renvoie { mettreAJour(), retirer() }.
export function poserToutRamasser(cible = 'ville') {
  chargerLeStyleDesScenes();
  const icone = creer('img.ville-tout-ramasser-icone', { alt: '' });
  const texte = creer('span.ville-tout-ramasser-texte');
  const nombre = creer('span.ville-tout-ramasser-nombre');
  const bouton = creer('button.bouton.ville-tout-ramasser', { type: 'button', 'data-action': 'tout-ramasser' }, [icone, texte, nombre]);
  bouton.hidden = true;
  surTap(bouton, () => declaration(cible)?.ramasser());
  placeDansLaBarre('ramasser', bouton);
  let signature = '';
  return {
    mettreAJour() {
      const vue = declaration(cible)?.etat() ?? null;
      const voulue = JSON.stringify(vue);
      if (voulue === signature) return;
      signature = voulue;
      bouton.hidden = !vue;
      if (!vue) return;
      icone.src = adresse(vue.icone);
      texte.textContent = vue.texte;
      nombre.textContent = String(vue.nombre);
    },
    retirer: () => bouton.remove(),
  };
}
