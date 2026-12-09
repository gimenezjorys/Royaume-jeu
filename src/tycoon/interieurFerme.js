// La pièce de la ferme (moule commun de socle/rendu) : des champs et un grenier.
// V4-J4 (décision V4-3) : chaque champ produit tout seul sa part du blé de la ferme (rythme.js) ; ce qu'il a produit
// s'empile à côté de lui, et le personnage le ramasse en passant (il entre dans le stock). Se tenir près d'un champ,
// c'est y travailler : la ferme produit plus vite tant qu'on y reste. Un champ dont la pile attend est mûr (son image) et
// bat ; le grenier est le décor du stock. Plus de récolte à porter ni de dépôt au grenier.
// Forme de la pièce : data/tycoon/equilibrage.json, clé interieurs.ferme.

import { declarerTypeDePoste, declarerVieDInterieur } from '../socle/rendu/rendu.js';
import { partDuBonus, texteDuBonus } from './travail.js';
import { pileDuPoste } from './rythme.js';

const FERME = 'ferme';
const CHAMP_QUI_POUSSE = 'assets/tycoon/poste-champ-pousse.svg';
const CHAMP_MUR = 'assets/tycoon/poste-champ-mur.svg';
const GRENIER = 'assets/tycoon/poste-grenier.svg';

// Un champ est mûr quand sa pile de blé attend d'être ramassée.
function estMur(idPoste) {
  return (pileDuPoste(FERME, idPoste)?.nombre ?? 0) > 0;
}

// etat : pour l'image peinte du champ (mission Jorys 8, socle/rendu postesPeints.js) : poste-champ-mur-… ou -pousse-….
declarerTypeDePoste('champ', {
  images: [CHAMP_QUI_POUSSE, CHAMP_MUR],
  image: ({ poste }) => (estMur(poste.id) ? CHAMP_MUR : CHAMP_QUI_POUSSE),
  etat: ({ poste }) => (estMur(poste.id) ? 'mur' : 'pousse'),
  action: () => null,
  signe: ({ poste }) => estMur(poste.id),
});

declarerTypeDePoste('grenier', { images: [GRENIER], image: () => GRENIER, action: () => null, signe: () => false });

declarerVieDInterieur(FERME, { images: [], bonus: () => texteDuBonus(FERME), partDuBonus: () => partDuBonus(FERME), ouvrir: () => null });
