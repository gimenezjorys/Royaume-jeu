// Les postes de la pièce toute faite « production » (data/socle/rendu, clé modeles.production), communs à tous
// les ateliers : l'apport (les matières du stock y arrivent toutes seules), l'établi (il produit ; s'y tenir, c'est y
// travailler) et la sortie (ce qui a été produit s'y empile ; on le ramasse en passant).
// V4-J4 (décision V4-3) : plus aucun bouton. Le rythme, la pile, le travail et l'apport sont ceux de la boucle du domaine
// (pieces.js, declarerBoucle ; boucle.js les montre). La sortie bat (lueur au sol) quand une pile l'attend.

import { boucleDe, declarerTypeDePoste } from './pieces.js';

const APPORT = 'assets/socle/rendu/poste-apport.svg';
const ATELIER = 'assets/socle/rendu/poste-atelier.svg';
const SORTIE = 'assets/socle/rendu/poste-sortie.svg';

const aucuneAction = () => null;
const rienAFaire = () => false;

function pileQuiAttend({ idBatiment, poste }) {
  return (boucleDe(idBatiment)?.pile(idBatiment, poste.id)?.nombre ?? 0) > 0;
}

declarerTypeDePoste('production_apport', { images: [APPORT], image: () => APPORT, action: aucuneAction, signe: rienAFaire });
declarerTypeDePoste('production_atelier', { images: [ATELIER], image: () => ATELIER, action: aucuneAction, signe: rienAFaire });
declarerTypeDePoste('production_sortie', { images: [SORTIE], image: () => SORTIE, action: aucuneAction, signe: pileQuiAttend });
