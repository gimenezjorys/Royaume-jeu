// Le style des textes que Phaser écrit par-dessus le jeu (V3, mission R2 : un seul style à l'écran). Les mêmes polices et
// la même encre que les fenêtres du kit (src/socle/interface/interface.css) : Cinzel pour un nom, Alegreya Sans pour un
// chiffre ; l'encre brune du kit sur un fond clair, ou un texte parchemin à contour brun chaud posé sur le décor.
// Une taille s'écrit en px de la maquette, comme calc(N * var(--ut)) : « Grand texte » (Paramètres) l'agrandit aussi.
// Les couleurs ne sont pas des chiffres de jeu (comme palette.js).

import { densite } from './jeu.js';

export const POLICES = {
  nom: 'Cinzel, Georgia, serif',
  chiffre: '"Alegreya Sans", ui-rounded, system-ui',
};
const GRAISSES = { nom: '700', chiffre: '800' };
export const ENCRE = '#3A2414';
export const CLAIR = '#F4E7C5';
export const OR = '#F0BE4B';

// Le facteur de « Grand texte », tel que l'interface le pose (--grand-texte sur #interface) ; 1 sans lui.
export function facteurDuTexte() {
  const interface_ = document.getElementById('interface');
  const valeur = interface_ ? parseFloat(getComputedStyle(interface_).getPropertyValue('--grand-texte')) : NaN;
  return valeur > 0 ? valeur : 1;
}

// Le style Phaser d'un texte. role : 'nom' (Cinzel) ou 'chiffre' (Alegreya Sans) ; taillePx : sa taille en px de la
// maquette (sans Grand texte). Options : fond 'decor' (par défaut : parchemin à contour brun, lisible sur l'image) ou
// 'clair' (encre du kit, sans contour, sur un fond de parchemin) ; couleur (à la place du parchemin, ex. OR pour un prix).
export function styleDuTexte(role, taillePx, { fond = 'decor', couleur } = {}) {
  const taille = Math.round(taillePx * facteurDuTexte());
  const style = {
    fontFamily: POLICES[role] ?? POLICES.nom,
    fontStyle: GRAISSES[role] ?? GRAISSES.nom,
    fontSize: `${taille}px`,
    resolution: densite(),
  };
  if (fond === 'clair') return { ...style, color: couleur ?? ENCRE };
  return { ...style, color: couleur ?? CLAIR, stroke: ENCRE, strokeThickness: Math.max(3, Math.round(taille * 0.26)) };
}

// Les polices viennent de interface.css (font-display: swap) : on les demande dès le chargement, pour qu'un texte
// Phaser écrit juste après ne parte pas avec la police de secours.
export const policesPretes = Promise.all([
  document.fonts?.load(`700 16px ${POLICES.nom}`),
  document.fonts?.load(`800 16px ${POLICES.chiffre}`),
]).catch(() => {});
