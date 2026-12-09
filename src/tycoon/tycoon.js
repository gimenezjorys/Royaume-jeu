// Le tycoon vu par les autres zones : tous les noms de docs/contrats.md, section tycoon.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { ameliorer, infosDuBatiment } from '../tycoon/tycoon.js';
// Charger ce fichier branche le tycoon sur l'horloge, les gains hors ligne, le coffre du pillage et la carte,
// et ce que socle/economie raconte au retour, nuits passées hors ligne comprises (elles lisent la guerre et l'interface,
// comme l'écran de l'album).

import { ecouter, surChaqueTic } from '../socle/noyau/noyau.js';
import { apresSynchro, declarerProducteur } from '../socle/economie/economie.js';
import { appliquerLeStockage, avancerLesChantiers } from './batiments.js';
import { mettreAJourLesBulles } from './carte.js';
import { avancerLesCommandes, poserLesCommandesDeDepart } from './commandes.js';
import { produireUnTic, productionSeule } from './production.js';
import './interieurFerme.js';
import { avancerLesClients } from './interieurMagasin.js';
import { avecLesRayons } from './rayons.js';
import './postesAchetes.js';
import './atelier.js';
import './rythme.js';
import { avancerLaCaravane } from './marche.js';
import { avancerLEtal } from './etal.js';
import { brancherLaBanque } from './banque.js';
import { brancherLesGemmesDuTycoon } from './gemmesDuTycoon.js';
import { brancherPendantLAbsence } from '../socle/economie/pendantLAbsence.js';
import { brancherLesGemmesDuSiege } from '../socle/economie/gemmesDuSiege.js';
import { brancherLesSpecialites } from './specialites.js';
import { avancerLaForge, brancherLaForge } from './forge.js';
import { declarerObjetDeCarte, ouvrirCarteDesVilles } from '../socle/rendu/rendu.js';

export { facteurDeTravail, facteurAvecToi } from './travail.js';
export { gainParMinute, boosts, raisonDeLArret } from './rythme.js';
export { migrer } from './etat.js';
export { ameliorer, infosDuBatiment, raisonDuBlocage, rattraperLesChantiers } from './batiments.js';
export { recolter, recoltePossible, mettreEnVente, miseEnVentePossible } from './production.js';
export { commandesVisibles, peutRemplir, remplirCommande, peutRefuser, refuserCommande, reputation, placesDuTableau, peutDoubler, doublerAvecUnePub } from './commandes.js';
export { rangActuel, rangSuivant, partDesClientsRiches } from './rangs.js';
export { livraisonsDuJour, palierPret, reclamerUnPalier } from './piste.js';
export { ouvrirTableauDesCommandes, fermerTableauDesCommandes } from './tableau.js';
export { bonusDeTravail } from './travail.js';
export { prixDuJour, vendre, commandeSpeciale, livrerLaSpeciale, envoyerLaCaravane, recupererLaCaravane, offresDesVoisins, accepterUneOffre } from './marche.js';
export { ouvrirLeMarche, fermerLeMarche } from './marcheVue.js';
export { forger, ameliorerUnePiece, raisonDeNePasForger, raisonDeNePasAmeliorer, pieceEnForge, piecesEnStock } from './forge.js';
export { ouvrirLaForge } from './forgeVue.js';
export { recettesPossibles, choisirRecette, recetteSuivante } from './recettes.js';
export { mettreDeLEngrais, engraisRestant, raisonDeNePasMettreDEngrais } from './engrais.js';
export { ressourcesDuButin, poser, reprendre, prixALEtal, placesDeLEtal, prochaineVente } from './etal.js';
export { ouvrirLEtal } from './etalVue.js';
export { boostRestant, facteurDeBoost, coutPourFinirLeChantier } from './gemmesDuTycoon.js';
export { specialites, specialiteDe, raisonDeNePasSpecialiser, specialiser, revenuDeLaSpecialite, defenseDesVillesMilitaires } from './specialites.js';
export { ouvrirLesVillesSpecialisees, fermerLesVillesSpecialisees } from './specialitesVue.js';

// Un tic de l'horloge : chantiers, production, clients du magasin, arrivée des commandes, puis les bulles de la carte.
function unTic(secondes) {
  avancerLesChantiers(secondes);
  produireUnTic(secondes);
  avancerLesClients(secondes);
  avancerLesCommandes(secondes);
  avancerLaCaravane(secondes);
  avancerLEtal(secondes);
  avancerLaForge(secondes);
  mettreAJourLesBulles();
}

// Au chargement d'une partie : le plafond de l'entrepôt, et les premières commandes d'une partie neuve.
function partieChargee({ nouvelle }) {
  appliquerLeStockage();
  if (nouvelle) poserLesCommandesDeDepart();
  mettreAJourLesBulles();
}

surChaqueTic(unTic);
// Partie commune (phase 9) : chez un suiveur, l'horloge ne tourne pas ; les bulles et le plafond suivent l'état reçu.
apresSynchro(() => { appliquerLeStockage(); mettreAJourLesBulles(); });
ecouter('partie_chargee', partieChargee);
declarerProducteur('tycoon', () => avecLesRayons(productionSeule()));
brancherLaBanque();
brancherLesGemmesDuTycoon();
brancherLaForge();
brancherPendantLAbsence();
brancherLesGemmesDuSiege();
brancherLesSpecialites();
declarerObjetDeCarte('blason_des_villes', ouvrirCarteDesVilles);
