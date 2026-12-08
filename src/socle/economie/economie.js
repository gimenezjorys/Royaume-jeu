// L'économie vue par les autres zones : tous les noms de docs/contrats.md, section socle/economie.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { quantite, payer, coutDuNiveau } from '../socle/economie/economie.js';

import { surChaqueTic } from '../noyau/noyau.js';
import { brancherLePartage } from './partage.js';
import { avancerLeDeblayage } from './deblayage.js';

export { ficheRessource, listeDesRessources, nomDeRessource, ressourcesVues, ressourcesDecouvertes, estDecouverte } from './ressources.js';
export { quantite, ajouter, retirer, peutPayer, payer, encaisser, rendreAuStock, plafond, placeLibre, fixerPlafond, declarerBonusDePlafond, migrer } from './stock.js';
export { apresSynchro, declarerGeste, faire, faireEtAttendre, jeMene } from './gestes.js';
export { partieCommune, envoyerPosition, positionsDesJoueurs } from '../noyau/noyau.js';
export { coutDuNiveau, dureeDuNiveau, productionParMinute, multiplicateurDePalier, prochainPalier, facteurDuMoment, declarerFacteurDeProduction } from './formules.js';
export { declarerProducteur, productionTotaleParMinute, productionParHeure, productionNetteParHeure, partEnRegime, gainsHorsLigne, bilanHorsLigne } from './horsLigne.js';
export { declarerRevenuDuMonde, cumulerLeRevenuDuMonde, joursDuMonde, revenusDuMonde, encaisserLeRevenuDuMonde } from './revenuDuMonde.js';
export { raisonDuRefus, lancerChantier, avancerChantier, accelererChantier } from './chantier.js';
export { declarerProtection, partProtegee, stockExpose, volPossible, piller } from './coffre.js';
export { tirerButinRare, gagnerButinRare } from './butin.js';
export { pagesDeLAlbum, avanceeDeLAlbum } from './album.js';
export { objetsADeblayer, etatDeLObjet, resteDuDeblayage, coutDuDeblayage, raisonDeNePasDeblayer, deblayer, gainDuDeblayage } from './deblayage.js';
export { GEMME, gemmes, coutPourFinir, declarerOffres, offresEnGemmes, offreEnGemmes, raisonDeNePasAccepter, accepterOffre, crediterDesGemmes } from './gemmes.js';
export { ajouterAccelerateur, accelerateursPossedes, dureesDesAccelerateurs, chantierAAccelerer, meilleureCombinaison, raisonDeNePasAccelerer, utiliserAccelerateurs } from './accelerateurs.js';
export { joueurLocal, declarerTransport, villagePartage, appliquerLesOperations, contributions, operationsEnAttente } from './partage.js';

// Le partage du village écoute les changements du stock dès le chargement (solo tant qu'aucun transport n'est déclaré) ;
// les déblayages avancent avec l'horloge.
brancherLePartage();
surChaqueTic(avancerLeDeblayage);
