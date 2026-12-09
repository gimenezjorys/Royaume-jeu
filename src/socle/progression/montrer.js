// « Montrer » (phase 7, mission Jorys 5) : conduit le joueur là où un objectif du carnet ou une quête du jour se fait.
// Une cible est écrite dans la fiche (clé montrer) :
//   { batiment: id }          un emplacement de la carte (bâtiment ou objet) : on revient à la ville, la caméra glisse
//                             vers lui et un halo l'entoure quelques secondes ; un bâtiment montre aussi ses boutons
//                             (ses actions, sous lui : phase 7, mission Paulin 2) ;
//   { quartier: id }          le milieu d'un quartier (un brouillard à libérer, une attaque en cours) : pareil ;
//   { fenetre: nom, onglet }  une fenêtre s'ouvre : un panneau de l'interface (quetes, equipe…) ; carte : la ville dézoome
//                             vers ses environs, jusqu'à la prochaine étape, qu'un halo entoure (phase 7, mission Romain 3).
// Un objectif de niveau (« Améliore la ferme au niveau 2 ») montre son bâtiment sans qu'on l'écrive.
// L'icône d'une fiche suit sa cible : l'image du bâtiment à son niveau actuel, celle de l'objet de la carte, ou une
// ressource quand la fiche le demande (clé icone : { ressource: id }).
// Réglages : data/socle/progression/equilibrage.json, clé montrer.
// V4-J2 : la caméra centre la cible dans la place que la boîte du mentor laisse libre. Le cadrage de socle/rendu
// (cadrage.js) compte déjà ce que l'interface pose sur l'écran, la boîte comprise : elle est donc posée à sa place
// avant que la caméra ne glisse (placerLaBoite), et non au milieu de ce que la cible occupera.

import { lireDonnees } from '../noyau/noyau.js';
import { ficheRessource } from '../economie/economie.js';
import { ouvrirLesActions } from '../interface/interface.js';
import { entourer } from '../effets/effets.js';
import { fermerPanneau, ouvrirPanneau, panneauOuvert } from '../interface/interface.js';
import { placerLaBoite } from './placementDuGuidage.js';
import { centrerSur, ficheDuBatiment, imageDuBatiment, positionALEcran, positionDuLieu, positionDuQuartier, selonLEcran, voirLaProchaineEtape } from '../rendu/rendu.js';

const ZONE = 'socle/progression';

// Les fenêtres qui ne sont pas des panneaux de l'interface.
const FENETRES = {
  carte: () => {
    voirLaProchaineEtape();
    entourer(() => positionDuLieu());
  },
};

function reglages() {
  return lireDonnees(ZONE).montrer;
}

// La cible d'une fiche (objectif du carnet ou quête du jour), ou null.
export function cibleAMontrer(fiche) {
  return fiche.montrer ?? (fiche.batiment ? { batiment: fiche.batiment } : null);
}

// L'emplacement de la carte qui porte cet id (bâtiment ou objet), ou null (un bâtiment sans place : défenses de la bordure).
export function emplacementDeLaCarte(idEmplacement) {
  return selonLEcran(lireDonnees('socle/rendu').ville).emplacements.find((e) => e.id === idEmplacement) || null;
}

// Le chemin de l'image qui représente une fiche, ou null.
export function iconeDe(fiche) {
  if (fiche.icone?.ressource) return ficheRessource(fiche.icone.ressource).icone;
  const id = cibleAMontrer(fiche)?.batiment;
  if (!id) return null;
  return ficheDuBatiment(id) ? imageDuBatiment(id) : emplacementDeLaCarte(id)?.image ?? null;
}

// Conduit le joueur à la cible. Les panneaux ouverts se ferment d'abord. Renvoie faux sans cible.
export function montrer(cible) {
  if (!cible) return false;
  while (panneauOuvert()) fermerPanneau();
  placerLaBoite({ nouvelle: true });
  if (cible.fenetre) {
    if (FENETRES[cible.fenetre]) FENETRES[cible.fenetre]();
    else ouvrirPanneau(cible.fenetre, cible.onglet ? { onglet: cible.onglet } : {});
    return true;
  }
  if (cible.quartier) {
    centrerSur(cible.quartier, { duree: reglages().glissementMs });
    entourer(() => positionDuQuartier(cible.quartier));
    return true;
  }
  centrerSur(cible.batiment, { duree: reglages().glissementMs });
  entourer(() => positionALEcran(cible.batiment));
  ouvrirLesActions(cible.batiment);
  return true;
}
