// Le rendu vu par les autres zones : tous les noms de docs/contrats.md, section socle/rendu.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { ouvrirVueVille, afficherBatiment } from '../socle/rendu/rendu.js';

import { Interieur } from './interieur.js';
import { CLE_COMBAT, CLE_DONJON, CLE_INTERIEUR, CLE_MONDE, CLE_VILLE_GARDEE, CLE_VISITE, CLE_VUE_VILLE, leJeu } from './jeu.js';
import { Monde, demanderLeLieuDuMonde } from './monde.js';
import { SceneDeCombat } from './combat.js';
export { placesDuCombat } from './combat.js';
import { SceneDuDonjon } from './donjon.js';
import { allerVers, sceneOuverte } from './scenes.js';
import { SceneDeLaVilleGardee } from './villeGardee.js';
import { SceneDeVisite } from './visite.js';
import { declarerObjetDeCarte } from './bulles.js';
import { aUnInterieur, pieceDuBatiment } from './pieces.js';
import { nombreDePoints } from './nettoyage.js';
import { visuelActuel } from './batiments.js';
import { VueVille } from './vueVille.js';
import { combatEnCours, descenteEnCours, etapeNumero, villeDeLAssaut, villesGardees } from '../../guerre/guerre.js';
import { brancherLaLiberation } from './liberation.js';
import { brancherLInterception } from './interception.js';
import { demanderLesFlammes } from './flammes.js';
import { ficheDuBatiment } from './batiments.js';
import { selonLEcran } from './format.js';
import { emettre, lireDonnees } from '../noyau/noyau.js';
import { effetsReduits } from './ambiance.js';
import { demanderLeLieuAuRetour, prochaineEtape } from './dehors.js';
import { entourer } from '../effets/effets.js';
import { plongerVers } from './transitions.js';

const ZONE = 'socle/rendu';

export { ficheDuBatiment, imagePeinteDuBatiment, niveauDuBatiment } from './batiments.js';
export { ecran as formatDeLEcran, estEnPaysage, mesurerLEcran, selonLEcran, cadre } from './format.js';
export { poserBulle, retirerBulle, declarerObjetDeCarte, poserBulleDuMonde, retirerBulleDuMonde } from './bulles.js';
export { declarerToutRamasser } from './toutRamasser.js';
export { chantierDe } from './echafaudages.js';
export { montrerLeDouble, zonesDeLHabillage } from './habillage.js';
export { aUnInterieur, declarerAchats, declarerAtelier, declarerBoucle, declarerTypeDePoste, declarerVieDInterieur } from './pieces.js';
export { jouerLePlanDeLHistoire, finirLePlanDeLHistoire } from './histoire.js';
export { dessinDuPersonnage } from './personnage.js';
export { declarerLieuDuMonde } from './monde.js';
export { declarerLeRamassage } from './vie.js';

function jeu() {
  return leJeu([VueVille, Interieur, SceneDuDonjon, SceneDeCombat, SceneDeLaVilleGardee, Monde, SceneDeVisite]);
}

function vueVilleOuverte() {
  return jeu().isBooted && jeu().scene.isActive(CLE_VUE_VILLE);
}

// Vrai quand le jeu Phaser est démarré et qu'une scène est ouverte : on peut alors en changer (allerVers).
export function scenePrete() {
  return Boolean(jeu().isBooted && sceneOuverte(jeu()));
}

// Ouvre la vue ville. Le premier appel crée le jeu Phaser dans #jeu ; renvoie le jeu.
export function ouvrirVueVille() {
  if (jeu().isBooted && jeu().scene.isActive(CLE_INTERIEUR)) jeu().scene.getScene(CLE_INTERIEUR).sortir();
  else if (jeu().isBooted && [CLE_DONJON, CLE_COMBAT, CLE_VILLE_GARDEE, CLE_MONDE, CLE_VISITE].includes(sceneOuverte(jeu()))) allerVers(jeu(), CLE_VUE_VILLE);
  else if (jeu().isBooted && !vueVilleOuverte()) jeu().scene.start(CLE_VUE_VILLE);
  return jeu();
}

// Où peut tomber une trouvaille (socle/progression) : un point d'un chemin dégagé de la ville, en px du monde ; null si
// la ville n'est pas à l'écran.
export function placeDUneTrouvaille() {
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).vie?.placeLibre() ?? null : null;
}

// Vrai quand le joueur est loin de sa ville sans être en combat : sur la carte du monde, dans une pièce ou devant une
// ville gardée. L'alerte d'une attaque lui propose alors de rentrer d'un toucher (retour de Paulin, 29 nov. 2026).
export function loinDeLaVille() {
  if (!jeu().isBooted) return false;
  return [CLE_MONDE, CLE_INTERIEUR, CLE_VILLE_GARDEE].some((cle) => jeu().scene.isActive(cle));
}

// Entre dans un bâtiment rénové qui a une pièce (clé interieurs des données de son domaine). Renvoie faux sinon.
// V2, mission G2 : la caméra de la ville plonge d'abord vers la porte (transitions.js).
let plongeeEnCours = false;
export function ouvrirInterieur(idBatiment) {
  if (!aUnInterieur(idBatiment) || !vueVilleOuverte()) return false;
  if (plongeeEnCours) return true;
  const ville = jeu().scene.getScene(CLE_VUE_VILLE);
  plongeeEnCours = true;
  plongerVers(ville, idBatiment, () => {
    plongeeEnCours = false;
    if (vueVilleOuverte()) ville.scene.start(CLE_INTERIEUR, { idBatiment });
  });
  return true;
}

// Vrai si ce bâtiment a une pièce (même en ruine) : on peut y entrer pour la nettoyer à la main (phase 8, Romain 2).
export function aUnePiece(idBatiment) {
  return Boolean(pieceDuBatiment(idBatiment));
}

// Entre dans la pièce d'un bâtiment à nettoyer, sale (phase 8, mission Romain 2, E2) : rang, le niveau du manoir qui l'a
// débloqué (plus de saletés pour les suivants) ; finir(), ce que fait son domaine quand tout est propre (l'étape
// « nettoyer » par son chemin habituel ; renvoie faux si elle ne peut pas se faire). Renvoie faux sans pièce ou sans ville.
export function nettoyerALaMain(idBatiment, { rang = 1, finir }) {
  if (!aUnePiece(idBatiment) || !vueVilleOuverte()) return false;
  jeu().scene.getScene(CLE_VUE_VILLE).scene.start(CLE_INTERIEUR, { idBatiment, nettoyage: { points: nombreDePoints(rang), finir } });
  return true;
}

// Met à jour l'image d'un bâtiment après une amélioration. Sans effet si la vue ville n'est pas ouverte.
export function afficherBatiment(idBatiment) {
  if (vueVilleOuverte()) jeu().scene.getScene(CLE_VUE_VILLE).afficherBatiment(idBatiment);
}

// Où se trouve un emplacement de la carte à l'écran, en px de la maquette ; null hors de la vue ville.
export function positionALEcran(idEmplacement) {
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).positionALEcran(idEmplacement) : null;
}

// ----- Guidage (phase 7, mission Jorys 1 : tutoriel ; mission Jorys 5 : bouton « Montrer ») -----

// Le milieu d'un quartier à l'écran, en px de la maquette ; null hors de la vue ville.
export function positionDuQuartier(idQuartier) {
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).positionDuQuartier(idQuartier) : null;
}

// La bulle « prêt » d'un emplacement (la récolte à ramasser), à l'écran ; null s'il n'en a pas ou hors de la vue ville.
export function positionDeLaBulle(idEmplacement) {
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).positionDeLaBulle(idEmplacement) : null;
}

// Un groupe d'ennemis en marche pendant une attaque de nuit (sans id : le premier), à l'écran ; null s'il n'y en a pas.
export function positionDuGroupe(idGroupe = null) {
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).positionDuGroupe(idGroupe) : null;
}

// Un poste de la pièce où l'on est (son id, ou un type de poste), à l'écran ; null hors d'un intérieur.
export function positionDuPoste(idOuType) {
  return jeu().isBooted && jeu().scene.isActive(CLE_INTERIEUR) ? jeu().scene.getScene(CLE_INTERIEUR).positionDuPoste(idOuType) : null;
}

// Entoure un poste de la pièce où l'on est (son id, ou un type de poste) d'un halo et d'une flèche (phase 7, mission
// Romain 4, pour le tutoriel) ; le halo se cache hors de la pièce. options : celles d'entourer (dureeMs, ombre).
// Renvoie la fonction qui le retire.
export function montrerLePoste(idPoste, options = {}) {
  return entourer(() => positionDuPoste(idPoste), { fleche: true, ...options });
}

// Vrai pendant une scène de révélation sur la ville (vueVille.js), attente des fenêtres comprise : les bulles des
// premières rencontres et les fenêtres de la progression attendent qu'elle finisse.
export function revelationEnCours() {
  return vueVilleOuverte() && Boolean(jeu().scene.getScene(CLE_VUE_VILLE).sceneEnCours);
}

// Vrai si l'on est dans la pièce d'un bâtiment (son id), ou dans n'importe quelle pièce sans id.
export function interieurOuvert(idBatiment = null) {
  if (!jeu().isBooted || !jeu().scene.isActive(CLE_INTERIEUR)) return false;
  return idBatiment === null || jeu().scene.getScene(CLE_INTERIEUR).idBatiment === idBatiment;
}

// Le bas de l'image d'un bâtiment, d'un objet de la carte ou d'une défense, à l'écran, en px de la maquette (là où
// poser ses boutons : phase 7, mission Romain 2 pour Paulin 2) ; null s'il n'est pas dessiné ou hors de la vue ville.
export function positionDuPied(id) {
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).positionDuPied(id) : null;
}

// Le cadre de l'image d'un bâtiment, d'un objet de la carte ou d'une défense à l'écran, en px de la maquette :
// { x, y (son milieu), largeur, hauteur }, son bas au milieu étant positionDuPied(id) ; null s'il n'est pas dessiné ou
// hors de la vue ville (phase 7, mission Paulin 2 : le halo du bâtiment touché). Une défense de la bordure : la même
// image que positionDuPied, à la taille des données (ville.defenses).
export function cadreALEcran(id) {
  const pied = positionDuPied(id);
  if (!pied) return null;
  const scene = jeu().scene.getScene(CLE_VUE_VILLE);
  const image = scene.images.get(id);
  const cote = selonLEcran(lireDonnees('socle/rendu').ville).defenses?.[id]?.taillePx;
  const taille = image ? { largeur: image.displayWidth, hauteur: image.displayHeight } : { largeur: cote, hauteur: cote };
  if (!taille.largeur || !taille.hauteur) return null;
  const echelle = scene.pointALEcran({ x: 1, y: 0 }).x - scene.pointALEcran({ x: 0, y: 0 }).x;
  const hauteur = taille.hauteur * echelle;
  return { x: pied.x, y: pied.y - hauteur / 2, largeur: taille.largeur * echelle, hauteur, visible: formeVisible(scene, id, echelle) };
}

// Les parties peintes des autres bâtiments dessinés sur la ville, à l'écran (px de la maquette) : la rangée de boutons
// d'un bâtiment ne se pose pas dessus (V3-R2 : B9, A13). [] hors de la vue ville.
export function formesDesAutresBatiments(id) {
  if (!vueVilleOuverte()) return [];
  const scene = jeu().scene.getScene(CLE_VUE_VILLE);
  const echelle = scene.pointALEcran({ x: 1, y: 0 }).x - scene.pointALEcran({ x: 0, y: 0 }).x;
  return [...scene.images.keys()].filter((autre) => autre !== id).map((autre) => formeVisible(scene, autre, echelle)).filter(Boolean);
}

// La partie peinte (opaque) de l'image d'un bâtiment à l'écran, en px de la maquette : { x, y (son milieu), largeur,
// hauteur } ; null pour ce qui n'a pas d'image posée. Le repère du bâtiment touché l'entoure (retour de Paulin, 29 nov.).
function formeVisible(scene, id, echelle) {
  const emplacement = scene.emplacement(id);
  if (!emplacement || !scene.images.has(id)) return null;
  const cadre = scene.cadreDeLImage(emplacement);
  const milieu = scene.pointALEcran({ x: (cadre.gauche + cadre.droite) / 2, y: (cadre.haut + cadre.bas) / 2 });
  return { x: milieu.x, y: milieu.y, largeur: (cadre.droite - cadre.gauche) * echelle, hauteur: (cadre.bas - cadre.haut) * echelle };
}

// Ce qui est à faire sur la ville attend qu'elle soit ouverte (on revient d'un intérieur, d'une ville gardée, d'un combat).
function quandLaVilleEstOuverte(action) {
  const scene = jeu().scene.getScene(CLE_VUE_VILLE);
  if (vueVilleOuverte()) action(scene);
  else scene.events.once('create', () => action(scene));
}

// Fait glisser la caméra de la ville vers un emplacement de la carte ou vers le milieu d'un quartier, en duree
// millisecondes. Si l'on était ailleurs (intérieur, ville gardée, combat), on revient d'abord à la ville.
export function centrerSur(id, { duree = 0 } = {}) {
  ouvrirVueVille();
  quandLaVilleEstOuverte((scene) => scene.centrerSur(id, duree));
}

// Les remparts brûlent (scène d'arrivée du tutoriel), ou plus : la ville les redessine quand on y revient.
export function allumerLesRemparts() {
  demanderLesFlammes(true);
  if (vueVilleOuverte()) jeu().scene.getScene(CLE_VUE_VILLE).flammes.allumer();
}

export function eteindreLesRemparts() {
  demanderLesFlammes(false);
  if (vueVilleOuverte()) jeu().scene.getScene(CLE_VUE_VILLE).flammes.eteindre();
}

// Le chemin de l'image d'un bâtiment à son niveau actuel (assets/…), pour l'afficher ailleurs que sur la carte.
export function imageDuBatiment(idBatiment) {
  return visuelActuel(idBatiment).chemin;
}

// ----- La carte du monde est dans la ville (phase 7, mission Romain 3) -----

// Fait faire quelque chose à la ville, une fois revenu dessus (depuis un intérieur, une ville gardée, un combat).
function surLaVille(action) {
  ouvrirVueVille();
  quandLaVilleEstOuverte(action);
}

// Dézoome la ville jusqu'à voir le royaume et ses environs : tout ce qui est sorti du brouillard au-delà des remparts
// (« Montrer » de l'objectif « première étape vue », bouton Carte). Tant que le dehors n'est pas ouvert, un message dit
// ce qui l'ouvrira. Renvoie faux si le jeu n'est pas prêt.
export function ouvrirCarteDuMonde() {
  if (!jeu().isBooted) return false;
  return ouvrirLeMonde();
}

// Revient sur la ville si l'on regarde la vue d'ensemble ou le dehors (bouton Ville du bas) ; sinon rien.
export function fermerCarteDuMonde() {
  if (mondeOuvert()) ouvrirVueVille();
  else if (vueVilleOuverte()) jeu().scene.getScene(CLE_VUE_VILLE).revenirSurLaVille({ siDehors: true });
}

// Le bouton Carte du bas : un appui dézoome vers les environs, le suivant revient sur la ville.
export function basculerCarteDuMonde() {
  if (mondeOuvert()) {
    ouvrirVueVille();
    return true;
  }
  if (carteDuMondeOuverte()) {
    jeu().scene.getScene(CLE_VUE_VILLE).revenirSurLaVille();
    return true;
  }
  return ouvrirCarteDuMonde();
}

// ----- La carte du monde, une scène à part (V1, mission Romain 5 ; src/socle/rendu/monde.js) -----

// Vrai quand la carte du monde est ouverte.
export function mondeOuvert() {
  return jeu().isBooted && jeu().scene.isActive(CLE_MONDE);
}

// V2, G3+ : le passage ville → monde est un recul de caméra : la ville recule pendant son fondu (monde.transition.departMs),
// puis le monde s'ouvre serré sur le royaume et recule à son tour ; une seconde au plus en tout.
function reculerVersLeMonde(ville) {
  if (ville.versLeMonde) return;
  ville.versLeMonde = true;
  const { departMs } = lireDonnees(ZONE).monde.transition;
  ville.camera?.voyager({ zoom: ville.camera.zoomMin() }, departMs);
  ville.cameras.main.fadeOut(departMs);
  ville.time.delayedCall(departMs, () => { ville.versLeMonde = false; ville.scene.start(CLE_MONDE); });
  ville.events.once('shutdown', () => { ville.versLeMonde = false; });
}

// Le bouton Carte : la vue recule jusqu'au monde, le royaume au centre. Depuis une pièce, on sort d'abord dans la ville ;
// pendant un combat ou un donjon, rien. Renvoie faux si le jeu n'est pas prêt ou si la carte ne peut pas s'ouvrir.
export function ouvrirLeMonde() {
  if (!jeu().isBooted || [CLE_COMBAT, CLE_DONJON].includes(sceneOuverte(jeu()))) return false;
  if (mondeOuvert()) return true;
  if (jeu().scene.isActive(CLE_INTERIEUR)) surLaVille((scene) => scene.scene.start(CLE_MONDE));
  else if (vueVilleOuverte() && !effetsReduits()) reculerVersLeMonde(jeu().scene.getScene(CLE_VUE_VILLE));
  else if (!allerVers(jeu(), CLE_MONDE)) return false;
  emettre('carte_du_monde_ouverte');
  return true;
}

// Vrai quand la ville montre sa vue d'ensemble (la caméra a reculé jusqu'à voir tout ce qui est révélé).
export function carteDuMondeOuverte() {
  return vueVilleOuverte() && jeu().scene.getScene(CLE_VUE_VILLE).enVueDEnsemble();
}

// Un lieu du dehors (une étape ou une ville ennemie, par son id ; sans id, la prochaine étape) à l'écran, en px de la
// maquette (guidage : « Montrer » de la carte) ; null s'il est sous le brouillard ou hors de la vue ville.
export function positionDuLieu(idLieu = null) {
  if (mondeOuvert()) return jeu().scene.getScene(CLE_MONDE).positionDuLieu(`etape:${idLieu ?? prochaineEtape()}`);
  return vueVilleOuverte() ? jeu().scene.getScene(CLE_VUE_VILLE).positionDuLieu(idLieu ?? prochaineEtape()) : null;
}

// Le blason des villes : la caméra va voir la ville ennemie à voir (assiégée, à prendre, sinon gardée) ; tant qu'aucune
// n'est sortie du brouillard, la vue d'ensemble, et un message dit quelle étape ouvre la première. Renvoie faux si le jeu
// n'est pas prêt.
export function ouvrirCarteDesVilles() {
  if (!jeu().isBooted) return false;
  return ouvrirLeMonde();
}

// La caméra va voir la prochaine étape (celle qui bat), en reculant depuis la ville (poteau de la carte, « Montrer » de
// l'objectif « première étape vue ») ; la vue d'ensemble s'il n'y en a pas. Renvoie faux si le jeu n'est pas prêt.
export function voirLaProchaineEtape() {
  if (!jeu().isBooted) return false;
  const etape = prochaineEtape();
  if (etape) demanderLeLieuDuMonde(`etape:${etape}`);
  return ouvrirLeMonde();
}

// Visite le village d'un autre joueur, en lecture seule (V2, mission M ; visite.js). fiche : celle du serveur
// (ficheDuRoyaume du noyau : { pseudo, rang, renommee, copie, guilde, allies, bouclier }). Renvoie faux si le jeu n'est
// pas prêt, si on est dans un intérieur ou si la fiche n'a pas de copie.
export function ouvrirLaVisite(fiche) {
  if (!jeu().isBooted || jeu().scene.isActive(CLE_INTERIEUR) || !fiche?.copie) return false;
  return allerVers(jeu(), CLE_VISITE, { fiche });
}

// Passe dans une ville gardée (scène de la ville gardée). Renvoie faux si elle n'est pas gardée ou si le jeu n'est pas prêt.
export function ouvrirLaVilleGardee(idVille) {
  if (!jeu().isBooted || jeu().scene.isActive(CLE_INTERIEUR) || !villesGardees().includes(idVille)) return false;
  return allerVers(jeu(), CLE_VILLE_GARDEE, { id: idVille });
}

// Vrai quand on est dans une ville gardée (la seule scène des villes qui reste : la carte des villes est dans la ville).
export function carteDesVillesOuverte() {
  return jeu().isBooted && jeu().scene.isActive(CLE_VILLE_GARDEE);
}

// Le poteau posé dans la ville (data/socle/rendu, emplacement objet poteau_de_la_carte) va voir la prochaine étape.
declarerObjetDeCarte('poteau_de_la_carte', voirLaProchaineEtape);

// Le lieu d'un combat qui se joue au dehors (un camp, l'assaut d'une ville), où la caméra revient après ; null sinon
// (libération d'un quartier, interception d'une nuit : la caméra reste où elle était).
function lieuDuCombat() {
  const combat = combatEnCours();
  if (!combat) return null;
  if (combat.options?.siege) return villeDeLAssaut();
  return combat.options?.franchir ? etapeNumero(combat.etape)?.id ?? null : null;
}

// Ouvre la scène de combat sur le combat en cours de la guerre (combatEnCours). Continuer ramène à la scène d'où l'on
// vient (dans la ville, la caméra sur le lieu du combat), puis appelle apres s'il est donné. Renvoie faux si le jeu n'est
// pas prêt.
export function ouvrirSceneDeCombat({ apres } = {}) {
  const retour = sceneOuverte(jeu()) === CLE_COMBAT ? CLE_VUE_VILLE : sceneOuverte(jeu()) || CLE_VUE_VILLE;
  if (retour === CLE_VUE_VILLE) demanderLeLieuAuRetour(lieuDuCombat());
  return allerVers(jeu(), CLE_COMBAT, { retour, apres, fond: retour === CLE_DONJON ? 'donjon' : 'camp' });
}

// Ouvre le moule du donjon sur la descente en cours de la guerre (descenteEnCours). À la fin, Continuer ramène à la ville,
// la caméra sur le donjon.
export function ouvrirLeMouleDuDonjon() {
  demanderLeLieuAuRetour(etapeNumero(descenteEnCours()?.etape)?.id);
  return allerVers(jeu(), CLE_DONJON, { retour: CLE_VUE_VILLE });
}

// Le panneau « libérer » ouvre la scène de combat ; les noms des bâtiments viennent des textes de leur domaine.
brancherLaLiberation({ combattre: () => ouvrirSceneDeCombat(), zoneDesTextes: (id) => ficheDuBatiment(id)?.zone || 'tycoon' });
// La fenêtre « Intercepter » d'une attaque de nuit ouvre la même scène de combat (phase 7, mission Jorys 3).
brancherLInterception({ combattre: () => ouvrirSceneDeCombat() });

