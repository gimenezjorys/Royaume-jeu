// Les postes qui s'achètent sur leur dalle (V1, mission Romain R2 : les cases à prix). La pièce liste aAcheter
// (data/tycoon/equilibrage.json, clé interieurs) ; ici l'état : batiment.achetes ({ idPoste: vrai }) et batiment.verses
// ({ idPoste: or déjà versé }). Verser est un geste (partie commune : joué chez le meneur). Tout versé : le poste est
// acheté et l'événement poste_achete part. Améliorer le bâtiment n'ajoute pas de poste : son niveau ouvre les dalles.

import { emettre, lireDonnees } from '../socle/noyau/noyau.js';
import { quantite, retirer } from '../socle/economie/economie.js';
import { declarerAchats } from '../socle/rendu/rendu.js';
import { declarerGeste, faireEtAttendre } from '../socle/economie/gestes.js';
import { ZONE, batiment } from './etat.js';

const OR = 'or';

function achatDe(idBatiment, idPoste) {
  return lireDonnees(ZONE).interieurs?.[idBatiment]?.aAcheter?.find((a) => a.poste === idPoste) || null;
}

function estAchete(idBatiment, idPoste) {
  return !achatDe(idBatiment, idPoste) || Boolean(batiment(idBatiment).achetes?.[idPoste]);
}

function verse(idBatiment, idPoste) {
  return batiment(idBatiment).verses?.[idPoste] || 0;
}

// Verse au plus montant or (ce qu'on a, ce qui reste à payer) ; rend l'or pris (0 : rien n'a eu lieu).
function jouerVerser(idBatiment, idPoste, montant) {
  const achat = achatDe(idBatiment, idPoste);
  if (!achat || estAchete(idBatiment, idPoste)) return 0;
  const etat = batiment(idBatiment);
  const pris = Math.max(0, Math.min(Math.floor(montant), achat.prix - verse(idBatiment, idPoste), Math.floor(quantite(OR))));
  if (pris <= 0 || !retirer(OR, pris)) return 0;
  etat.verses = { ...etat.verses, [idPoste]: verse(idBatiment, idPoste) + pris };
  if (etat.verses[idPoste] >= achat.prix) {
    etat.achetes = { ...etat.achetes, [idPoste]: true };
    delete etat.verses[idPoste];
    emettre('poste_achete', { batiment: idBatiment, poste: idPoste });
  }
  return pris;
}
declarerGeste('tycoon.verserSurLaDalle', jouerVerser, { refus: (pris) => !pris });

declarerAchats(ZONE, {
  estAchete,
  verse,
  verser: (idBatiment, idPoste, montant) => faireEtAttendre('tycoon.verserSurLaDalle', idBatiment, idPoste, montant),
});

