// Les cibles du guidage (phase 7, mission Jorys 1) : où poser le halo et la flèche pour une cible écrite dans les
// données. Une cible devient un point de la maquette, ou null quand on ne peut pas la montrer maintenant (le bouton
// n'est pas à l'écran, la ville n'est pas ouverte…) : le guidage prend alors la cible suivante de la liste.
//   { bouton: sélecteur }   un élément de l'interface (bouton d'un bâtiment ou de sa fenêtre, d'une pièce, d'une scène)
//   { offre: groupe }       le bouton de la première offre d'un groupe de l'écran des gemmes (« chantiers »)
//   { batiment: id }        un emplacement de la carte
//   { bulle: id }           la bulle « prêt » d'un emplacement (la récolte à ramasser)
//   { quartier: id }        le milieu d'un quartier (le brouillard à libérer)
//   { poste: id ou type }   un poste de la pièce où l'on est
//   { groupe: true }        le premier groupe d'ennemis en marche pendant une attaque de nuit
// Phase 8 (mission Jorys 1) : le halo n'est jamais par-dessus une fenêtre. Tant qu'une fenêtre est ouverte, une cible de
// la carte (bâtiment, bulle, quartier, groupe) n'est pas montrée ; un bouton ne l'est que s'il est dans la fenêtre du
// dessus (ou si aucune fenêtre ne le couvre). Le halo revient à la fermeture.

import { texte } from '../noyau/noyau.js';
import { pointDeLElement } from '../effets/effets.js';
import { panneauOuvert } from '../interface/interface.js';
import { positionALEcran, positionDeLaBulle, positionDuGroupe, positionDuPoste, positionDuQuartier } from '../rendu/rendu.js';

// L'écran des gemmes ne marque pas ses groupes : on reconnaît celui qu'on cherche à son titre.
function boutonDeLOffre(groupe) {
  const titre = texte('socle/economie', `gemmes.groupe.${groupe}`);
  const section = [...document.querySelectorAll('.gemmes-groupe')].find((s) => s.querySelector('.gemmes-sous-titre')?.textContent === titre);
  return section?.querySelector('.gemmes-bouton') || null;
}

// Vrai si une fenêtre (son voile) est par-dessus le milieu de cet élément, sans le contenir.
function couvertParUneFenetre(element) {
  const cadre = element.getBoundingClientRect();
  const dessus = document.elementFromPoint(cadre.left + cadre.width / 2, cadre.top + cadre.height / 2);
  const voile = dessus?.closest('.voile');
  return Boolean(voile && !voile.contains(element));
}

function pointDuBouton(element) {
  return element && !couvertParUneFenetre(element) ? pointDeLElement(element) : null;
}

// Le point de la maquette où montrer cette cible, ou null.
export function pointDeLaCible(cible) {
  if (cible.bouton) return pointDuBouton(document.querySelector(cible.bouton));
  if (cible.offre) return pointDuBouton(boutonDeLOffre(cible.offre));
  if (panneauOuvert()) return null;
  if (cible.bulle) return positionDeLaBulle(cible.bulle);
  if (cible.batiment) return positionALEcran(cible.batiment);
  if (cible.quartier) return positionDuQuartier(cible.quartier);
  if (cible.poste) return positionDuPoste(cible.poste);
  if (cible.groupe) return positionDuGroupe();
  return null;
}

// Le point de la première cible de la liste qu'on peut montrer maintenant, ou null.
export function pointDesCibles(cibles = []) {
  for (const cible of cibles) {
    const point = pointDeLaCible(cible);
    if (point) return point;
  }
  return null;
}

// L'élément de l'interface que montre la première cible de la liste qu'on peut montrer maintenant, ou null (une cible de
// la carte, ou rien à montrer). V4-J2 : ce bouton reste en pleine lumière quand le reste des barres passe en retrait.
export function elementDesCibles(cibles = []) {
  for (const cible of cibles) {
    if (!pointDeLaCible(cible)) continue;
    if (cible.bouton) return document.querySelector(cible.bouton);
    if (cible.offre) return boutonDeLOffre(cible.offre);
    return null;
  }
  return null;
}
