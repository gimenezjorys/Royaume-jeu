// Le panneau des défenses, ouvert par le bouton Défenses de la tour de guet et des défenses de la bordure, sur la ville, et
// par le bouton « Préparer » de l'alerte : remparts, tours, pièges et la tour elle-même, avec leur effet et Améliorer.
// Remparts, tours et pièges n'ont pas d'emplacement sur la carte : ils vivent dans la bordure (dessinée par socle/rendu) ;
// on les construit d'ici.
// Phase 8 (mission Jorys 2) : il ne propose que ce qui se construit maintenant (en premier) ; pour le reste, il dit ce qui
// manque (le niveau du manoir, les ressources qui manquent, les travaux en cours) ; un chantier peut se finir en gemmes ;
// en tête, la cible de l'attaque annoncée et ce qu'elle pillerait. Le niveau 1 des remparts s'appelle la palissade.

import { ecouter, texte } from '../socle/noyau/noyau.js';
import { nomDeRessource, quantite } from '../socle/economie/economie.js';
import { creer, declarerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { imagePeinteDuBatiment } from '../socle/rendu/rendu.js';
import { ouvrirLesGemmes } from '../socle/economie/gemmesVue.js';
import { ZONE, donnees } from './etat.js';
import { ameliorer, declarerAction, infosDuBatiment, nomDuBatiment } from './batiments.js';
import { DEFENSES } from './defenses.js';
import { attaqueAnnoncee, attaqueEnCours, brancheLaPlusFaible, defenseDeLaBranche, nomDeLaCible, preavisSecondes } from './nuits.js';
import { texteCourtDuPillage } from './pillageCourt.js';
import { factionsPresentes, nomDeLaFaction } from './factions.js';
import { bouclierRestant, offresDuBouclier, texteDeLaDuree } from './bouclier.js';
import { suivreLEtatRecu } from './commun.js';

export const PANNEAU_DES_DEFENSES = 'defenses';
const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['chantier_lance', 'batiment_ameliore', 'ressource_changee', 'heros_equipe'];
const SECONDES_PAR_HEURE = 3600;
const LISTE = [...DEFENSES, 'tour_de_guet'];

function texteDuCout(cout) {
  return Object.entries(cout).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Ce qui manque du coût dans le stock : { idRessource: nombre }.
function manque(cout) {
  return Object.fromEntries(Object.entries(cout || {}).map(([id, n]) => [id, Math.ceil(n - quantite(id))]).filter(([, n]) => n > 0));
}

// Le niveau d'une défense, ou pour une ruine l'étape de sa rénovation (« Rénovation : 1 / 3 »).
function texteDuNiveau(infos) {
  if (infos.niveau > 0) return texte(ZONE, 'defenses.niveau', { n: infos.niveau });
  return infos.renovation ? texte(ZONE, 'defenses.renovation', infos.renovation) : texte(ZONE, 'defenses.ruine');
}

// Le verbe du bouton : Améliorer, ou pour une ruine l'étape de rénovation en cours (Nettoyer, Retaper, Ajouter : textes de
// la ville), comme la fenêtre Améliorer de l'interface.
function texteDeLAction(infos) {
  if (infos.niveau > 0) return texte(ZONE, 'defenses.monter');
  return infos.renovation ? texte('ville', `renovation.${infos.renovation.etape}`) : texte(ZONE, 'defenses.renover');
}

// Pourquoi on ne peut pas construire maintenant : ce qui manque (ressources), sinon la raison du bâtiment. Pour la
// palissade en ruine (defenses.indiceDesCommandes), il dit aussi où trouver la pierre et le bois : les commandes.
function texteDeLaRaison(id, infos) {
  if (infos.blocage !== 'cout') return infos.texteDuBlocage;
  const manquant = manque(infos.cout);
  const indice = donnees().defenses.indiceDesCommandes;
  const versLesCommandes = indice && id === indice.batiment && infos.niveau === 0 && indice.ressources.some((r) => manquant[r]);
  return texte(ZONE, versLesCommandes ? 'defenses.manque_commandes' : 'defenses.manque', { lot: texteDuCout(manquant) });
}

function bouton(classe, libelle, auTap, signal) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: libelle });
  surTap(element, auTap, signal);
  return element;
}

// Le bouton d'une ligne : finir en gemmes pendant les travaux, construire ou améliorer si c'est possible, rien sinon.
function actionDeLaLigne(id, infos, rafraichir, signal) {
  if (infos.chantier && infos.finir) return bouton('guerre-action', texte(ZONE, 'defenses.finir', { n: infos.finir.cout }), infos.finir.auTap, signal);
  if (!infos.cout || infos.blocage) return null;
  const libelle = texte(ZONE, 'defenses.ameliorer', { action: texteDeLAction(infos), cout: texteDuCout(infos.cout), duree: texteDeLaDuree(infos.duree) });
  return bouton('guerre-action', libelle, () => { ameliorer(id); rafraichir(); }, signal);
}

function ligne(id, rafraichir, signal) {
  const infos = infosDuBatiment(id);
  const lignes = [
    creer('span.guerre-nom', { texte: nomDuBatiment(id, infos.niveau) }),
    creer('span.guerre-rarete', { texte: texteDuNiveau(infos) }),
    creer('span.guerre-detail', { texte: infos.effetSuivant ? `${infos.effet} → ${infos.effetSuivant}` : infos.effet }),
  ];
  if (infos.chantier) lignes.push(creer('span.guerre-detail', { texte: texte(ZONE, 'defenses.travaux', { duree: texteDeLaDuree(infos.chantier.reste) }) }));
  else if (infos.blocage) lignes.push(creer('span.guerre-detail.defense-raison', { texte: texteDeLaRaison(id, infos) }));
  // L'image peinte de son niveau quand le registre des bâtiments l'a (mission Jorys 8), sinon l'ancien SVG.
  const chemin = imagePeinteDuBatiment(id) ?? `assets/guerre/${id}-${infos.niveau > 0 ? 1 : 'ruine'}.svg`;
  const image = creer('img.guerre-portrait', { src: new URL(chemin, RACINE_DU_DEPOT).href, alt: '' });
  return creer('li.guerre-carte', { style: '--rarete: #E63946' }, [image, creer('div.guerre-lignes', {}, lignes), actionDeLaLigne(id, infos, rafraichir, signal)].filter(Boolean));
}

// D'abord ce qui se construit maintenant, puis les travaux en cours, enfin ce qui attend (dans l'ordre de la liste).
function rangDeLaLigne(id) {
  const infos = infosDuBatiment(id);
  if (infos.cout && !infos.blocage) return 0;
  return infos.chantier ? 1 : 2;
}

// La branche visée par l'attaque annoncée (ou en cours), sinon la plus faible ; et ce que l'attaque pillerait. Sa défense
// (E16) : un titre, puis une ligne par faction avec un seul nombre, celui que l'attaque affronte.
function resume() {
  const plan = attaqueEnCours() || attaqueAnnoncee();
  const branche = plan?.branche ?? brancheLaPlusFaible();
  const detail = (cle, variables) => creer('p.guerre-detail', { texte: texte(ZONE, cle, variables) });
  const lignes = [
    creer('p.guerre-detail.defense-branche', { texte: texte(ZONE, 'defenses.branche', { branche: texte(ZONE, `branche.${branche}`) }) }),
    ...factionsPresentes().map((faction) => creer('p.guerre-detail.defense-ligne', {}, [
      creer('span', { texte: texte(ZONE, 'defenses.contre', { faction: nomDeLaFaction(faction) }) }),
      creer('strong.defense-nombre', { texte: String(defenseDeLaBranche(branche, faction)) }),
    ])),
    detail('defenses.preavis', { n: preavisSecondes() }),
  ];
  if (!plan) return lignes;
  return [detail('defenses.cible', { cible: nomDeLaCible(plan), faction: nomDeLaFaction(plan.faction) }), creer('p.guerre-detail', { texte: texteCourtDuPillage(null, plan) }), ...lignes];
}

// Le bouclier (V1, mission A6) : son temps restant, ou ce qu'il manque, et ses offres en gemmes (écran des gemmes, Booster).
function blocDuBouclier(signal) {
  const restant = bouclierRestant();
  const ligne = creer('p.guerre-detail.defense-bouclier', { texte: restant > 0 ? texte(ZONE, 'defenses.bouclier', { duree: texteDeLaDuree(restant) }) : texte(ZONE, 'defenses.bouclier.aucun') });
  const offres = offresDuBouclier().map(({ heures, gemmes }) => bouton('guerre-action', texte(ZONE, 'defenses.bouclier.acheter', { duree: texteDeLaDuree(heures * SECONDES_PAR_HEURE), n: gemmes }),
    () => ouvrirLesGemmes({ onglet: 'booster', groupe: 'boucliers' }), signal));
  return creer('div.expe-bloc', {}, [ligne, creer('div.defense-offres', {}, offres)]);
}

function monter(parametres, signal) {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
  const contenu = creer('div.guerre-contenu');
  const rafraichir = () => contenu.replaceChildren(
    blocDuBouclier(signal),
    creer('div.expe-bloc', {}, resume()),
    creer('ol.guerre-liste', {}, [...LISTE].sort((a, b) => rangDeLaLigne(a) - rangDeLaLigne(b)).map((id) => ligne(id, rafraichir, signal))),
  );
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', suivreLEtatRecu(rafraichir));
  const minuterie = setInterval(rafraichir, 1000);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  rafraichir();
  return creer('section.guerre-panneau', {}, [creer('h2.guerre-titre', { texte: texte(ZONE, 'defenses.titre') }), contenu]);
}

export function brancherLaVueDesDefenses() {
  declarerPanneau(PANNEAU_DES_DEFENSES, monter);
  for (const id of LISTE) declarerAction(id, { id: 'defenses', auTap: () => ouvrirPanneau(PANNEAU_DES_DEFENSES), toujours: true });
}
