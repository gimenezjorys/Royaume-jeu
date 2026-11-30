// Les domaines qui ont des bâtiments (tycoon, ville, guerre) vus par l'interface. Le démarrage donne ici le module de
// chacun (infosDuBatiment, ameliorer, rattraperLesChantiers : docs/contrats.md) ; les actions d'un bâtiment, ses
// fenêtres Améliorer et Infos, et la partie « Chantiers terminés » de la fenêtre d'absence le lisent.

import { texte } from '../noyau/noyau.js';
import { ficheDuBatiment } from '../rendu/rendu.js';
import { declarerSectionDAbsence } from './absence.js';
import { fermerPanneau, ouvrirPanneau, panneauOuvert } from './panneaux.js';

const ZONE = 'socle/interface';
const domaines = new Map(); // zone → { infosDuBatiment, ameliorer, rattraperLesChantiers }

export function declarerBatimentsDe(zone, module) {
  domaines.set(zone, module);
}

// Le module du domaine d'un bâtiment, ou null (un objet de la carte, un bâtiment sans domaine déclaré).
export function domaineDuBatiment(idBatiment) {
  const fiche = ficheDuBatiment(idBatiment);
  return fiche ? domaines.get(fiche.zone) ?? null : null;
}

export function nomDuBatiment(idBatiment) {
  return texte(ficheDuBatiment(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

// Ouvre une fenêtre d'un bâtiment (Améliorer, Infos) au-dessus de ce qui est ouvert : la fermer y ramène. La même
// fenêtre déjà au-dessus est remplacée. Sans domaine déclaré, rien ne s'ouvre. Renvoie vrai si elle s'ouvre.
export function ouvrirLaFenetreDuBatiment(nom, idBatiment) {
  if (!domaineDuBatiment(idBatiment)) return false;
  if (panneauOuvert() === nom) fermerPanneau();
  return Boolean(ouvrirPanneau(nom, { idBatiment }));
}

// Le rôle du bâtiment en une phrase (texte batiment.<id>.role de son domaine), ou null s'il n'en a pas.
export function roleDuBatiment(idBatiment) {
  const cle = `batiment.${idBatiment}.role`;
  const role = texte(ficheDuBatiment(idBatiment).zone, cle);
  return role === cle ? null : role;
}

// ----- Les chantiers pendant l'absence (phase 7, mission Paulin 3) -----

// La partie « Chantiers terminés » de la fenêtre « Pendant ton absence » : les chantiers des domaines avancent du temps
// pas encore rattrapé (rattraperLesChantiers de chacun), et ceux qui ont fini sont nommés.
function partieDesChantiers({ aRattraper }) {
  if (aRattraper <= 0) return null;
  const finis = [...domaines.values()].flatMap((domaine) => domaine.rattraperLesChantiers?.(aRattraper) ?? []);
  const lignes = finis.map(({ id, niveau }) => texte(ZONE, niveau > 0 ? 'absence.chantier.niveau' : 'absence.chantier.etape', { batiment: nomDuBatiment(id), n: niveau }));
  return lignes.length ? { lignes } : null;
}

// À appeler une fois, au démarrage : au retour, les chantiers des domaines rattrapent l'absence.
export function brancherLesChantiersDAbsence() {
  declarerSectionDAbsence('chantiers', partieDesChantiers);
}
