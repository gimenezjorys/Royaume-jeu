// Les postes de la pièce toute faite « production » (data/socle/rendu, clé modeles.production), communs à tous
// les ateliers : l'apport (on y verse les matières du stock), l'établi (on y travaille à la main pour un bonus)
// et la sortie (on y récolte ce qui a été produit). Ce que chaque geste fait vient de l'atelier du domaine (pieces.js).
// Récolter à la sortie se fait tout seul en arrivant ; apporter et travailler attendent le bouton au-dessus du poste.
// Un signe bat sur l'apport quand des matières manquent et que le stock en a, sur la sortie quand il y a de quoi récolter.

import { texte } from '../noyau/noyau.js';
import { atelierDe, declarerTypeDePoste } from './pieces.js';

const ZONE = 'socle/rendu';
const APPORT = 'assets/socle/rendu/poste-apport.svg';
const ATELIER = 'assets/socle/rendu/poste-atelier.svg';
const SORTIE = 'assets/socle/rendu/poste-sortie.svg';

// Une action d'un poste : possible ou grisée, avec son texte ; auto : elle se fait toute seule à l'arrivée.
function action(cle, possible, agir, auto = false) {
  return { texte: texte(ZONE, cle), possible, agir, auto };
}

function actionDeLApport({ idBatiment }) {
  const atelier = atelierDe(idBatiment);
  const possible = atelier.aApporter(idBatiment);
  return action(possible ? 'atelier.apporter' : 'atelier.apport_vide', possible, () => atelier.apporter(idBatiment));
}

function actionDeLEtabli({ idBatiment }) {
  return action('atelier.travailler', true, () => atelierDe(idBatiment).travailler(idBatiment));
}

function actionDeLaSortie({ idBatiment }) {
  const atelier = atelierDe(idBatiment);
  const possible = atelier.aRecolter(idBatiment);
  return action(possible ? 'atelier.recolter' : 'atelier.rien', possible, () => atelier.recolter(idBatiment), true);
}

// Des matières manquent (l'atelier peut le dire, sinon on le croit dès qu'on peut en apporter) et le stock en a.
function apportAttendu({ idBatiment }) {
  const atelier = atelierDe(idBatiment);
  return atelier.aApporter(idBatiment) && (atelier.manqueDeMatieres?.(idBatiment) ?? true);
}

declarerTypeDePoste('production_apport', { images: [APPORT], image: () => APPORT, action: actionDeLApport, signe: apportAttendu });
declarerTypeDePoste('production_atelier', { images: [ATELIER], image: () => ATELIER, action: actionDeLEtabli });
declarerTypeDePoste('production_sortie', {
  images: [SORTIE], image: () => SORTIE, action: actionDeLaSortie, signe: ({ idBatiment }) => atelierDe(idBatiment).aRecolter(idBatiment),
});
