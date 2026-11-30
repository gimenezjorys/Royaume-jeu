// Écran des habitants : leur bonheur et ce qui le compose, leur demande en cours, combien ils sont,
// combien de place, et qui travaille où (une ligne par métier, avec − et +).
// Il s'ouvre depuis le compteur d'habitants de la barre du haut. Tout ce qu'il montre vient de la ville.
// Les messages courts des habitants (départ, famine, demandes) partent d'ici aussi.

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import { nomDeRessource } from '../economie/economie.js';
import { ficheDuBatiment } from '../rendu/rendu.js';
import {
  affecter, batimentsAvecMetier, bonheur, bonheurPermetLesArrivees, capaciteDeLogement, cibleDuBonheur, demandeEnCours,
  facteurDeBonheur, liberer, logementsPleins, metierDe, peutAffecter, placesDeTravail, population, prochaineArrivee,
  termesDeLaCible, villageoisAffectes, villageoisSansMetier, aptitudeDuMetier, villageoisEnAttente, aptitudeDuVillage,
} from '../../ville/ville.js';
import { creer } from './elements.js';
import { fermerPanneau, ouvrirPanneau, declarerPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';
import { texteDeDuree } from './duree.js';
import { bonusDesVillageois } from './infos.js';
import { ouvrirLAmelioration } from './amelioration.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_DES_GERANTS, PANNEAU_DES_HABITANTS } from './noms.js';

const ZONE = 'socle/interface';
const NOM = PANNEAU_DES_HABITANTS;
const POURCENT = 100;

function nomDuBatiment(idBatiment) {
  return texte(ficheDuBatiment(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

function texteDeLArrivee() {
  if (logementsPleins()) return texte(ZONE, 'habitants.plein');
  if (!bonheurPermetLesArrivees()) return texte(ZONE, 'habitants.trop_tristes');
  return texte(ZONE, 'habitants.arrivee', { duree: texteDeDuree(Math.ceil(prochaineArrivee())) });
}

// « Bonheur 58 / 100 · production +3 % », puis ce qui compose sa cible : « Nourris +10 · Logements +4 ».
function blocDuBonheur() {
  const effet = Math.round((facteurDeBonheur() - 1) * POURCENT);
  const signe = effet > 0 ? '+' : '';
  const termes = termesDeLaCible().map(({ id, points }) => texte(ZONE, `bonheur.terme.${id}`, { n: points > 0 ? `+${points}` : String(points) }));
  const tendance = texte(ZONE, cibleDuBonheur() > bonheur() ? 'bonheur.monte' : cibleDuBonheur() < bonheur() ? 'bonheur.baisse' : 'bonheur.stable');
  return creer('div.habitants-bonheur', {}, [
    creer('p.habitants-bonheur-valeur', { texte: texte(ZONE, 'bonheur.valeur', { n: Math.round(bonheur()), effet: `${signe}${effet}` }) }),
    creer('p.habitants-bonheur-termes', { texte: [...termes, tendance].join(' · ') }),
  ]);
}

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => texte(ZONE, 'cout.ressource', { n, ressource: nomDeRessource(id).toLowerCase() })).join(', ');
}

// La demande des habitants, comme une petite quête : ce qu'ils veulent et ce qu'ils donneront.
function blocDeLaDemande() {
  const demande = demandeEnCours();
  if (!demande) return creer('p.habitants-demande.vide', { texte: texte(ZONE, 'demande.aucune') });
  return creer('div.habitants-demande', {}, [
    creer('p.habitants-demande-titre', { texte: texte(ZONE, 'demande.titre') }),
    creer('p.habitants-demande-texte', { texte: texte('ville', `demande.${demande.id}`) }),
    creer('p.habitants-demande-recompense', { texte: texte(ZONE, 'demande.recompense', { lot: texteDuLot(demande.recompense) }) }),
  ]);
}

function petitBouton(cle, signal, auTap) {
  const bouton = creer('button.bouton.habitants-pas', { type: 'button', texte: texte(ZONE, cle) });
  surTap(bouton, auTap, signal);
  return bouton;
}

// Une ligne : « Ferme · Fermiers (agriculture) », « 1 / 2 · +15 % », − et +.
function ligneDuMetier(idBatiment, signal, rafraichir) {
  const places = placesDeTravail(idBatiment);
  const moins = petitBouton('villageois.moins', signal, () => { liberer(idBatiment); rafraichir(); });
  const plus = petitBouton('villageois.plus', signal, () => { affecter(idBatiment); rafraichir(); });
  moins.disabled = villageoisAffectes(idBatiment) === 0;
  plus.disabled = !peutAffecter(idBatiment);
  const aptitude = aptitudeDuMetier(idBatiment);
  const titre = texte(ZONE, aptitude ? 'habitants.ligne_aptitude' : 'habitants.ligne', {
    batiment: nomDuBatiment(idBatiment), metier: texte('ville', `metier.${metierDe(idBatiment)}`), aptitude: aptitude ? texte('ville', `aptitude.${aptitude}`) : '',
  });
  const affectes = villageoisAffectes(idBatiment);
  const compte = places > 0
    ? texte(ZONE, affectes > 0 ? 'habitants.compte_bonus' : 'habitants.compte', { n: affectes, max: places, bonus: bonusDesVillageois(idBatiment) })
    : texte(ZONE, 'habitants.aucune_place');
  return creer('li.habitants-ligne', { 'data-batiment': idBatiment }, [
    creer('span.habitants-nom', { texte: titre }),
    moins,
    creer('span.habitants-compte', { texte: compte }),
    plus,
  ]);
}

// Ce que montre l'écran, résumé en une chaîne : on ne redessine que si elle change, pour ne pas remplacer
// un bouton sous le doigt du joueur.
function signature() {
  return JSON.stringify([population(), capaciteDeLogement(), villageoisEnAttente(), villageoisSansMetier(), texteDeLArrivee(), Math.round(bonheur()),
    termesDeLaCible(), cibleDuBonheur() - bonheur() > 0, demandeEnCours()?.id,
    batimentsAvecMetier().map((id) => [id, villageoisAffectes(id), placesDeTravail(id), peutAffecter(id), bonusDesVillageois(id)])]);
}

// « 3 villageois attendent un logement » : un toucher ouvre l'amélioration des logements (V1, mission Paulin 5).
function boutonDeLAttente(signal) {
  const bouton = creer('button.bouton.habitants-attente', { type: 'button', texte: texte(ZONE, 'habitants.attente', { n: villageoisEnAttente() }) });
  surTap(bouton, () => ouvrirLAmelioration('logements'), signal);
  return bouton;
}

function remplir(corps, signal) {
  const voulue = signature();
  if (corps.dataset.signature === voulue) return;
  corps.dataset.signature = voulue;
  const rafraichir = () => remplir(corps, signal);
  const bonus = Math.round(lireDonnees('socle/economie').formules.bonusParVillageois * POURCENT);
  corps.replaceChildren(
    blocDuBonheur(),
    blocDeLaDemande(),
    creer('p.habitants-population', { texte: texte(ZONE, 'habitants.population', { n: population(), max: capaciteDeLogement() }) }),
    creer('p.habitants-arrivee', { texte: texteDeLArrivee() }),
    ...(villageoisEnAttente() > 0 ? [boutonDeLAttente(signal)] : []),
    creer('p.habitants-libres', { texte: texte(ZONE, 'habitants.sans_metier', { n: villageoisSansMetier() }) }),
    creer('ul.habitants-liste', {}, batimentsAvecMetier().map((id) => ligneDuMetier(id, signal, rafraichir))),
    creer('p.habitants-explication', { texte: texte(ZONE, 'habitants.explication', { n: bonus }) }),
  );
}

function monter(parametres, signal) {
  const corps = creer('div.habitants-corps');
  remplir(corps, signal);
  const minuterie = setInterval(() => remplir(corps, signal), lireDonnees(ZONE).ecrans.rafraichissementMs * 4);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  // La fenêtre Améliorer des logements et l'écran des gérants se posent sur celui-ci : les fermer y ramène.
  const logements = creer('button.bouton.habitants-logements', { type: 'button', texte: texte(ZONE, 'habitants.logements') });
  surTap(logements, () => ouvrirLAmelioration('logements'), signal);
  const gerants = creer('button.bouton.habitants-gerants', { type: 'button', texte: texte(ZONE, 'habitants.gerants') });
  surTap(gerants, () => ouvrirPanneau(PANNEAU_DES_GERANTS), signal);
  return creer('section.habitants', {}, [
    creer('h2.habitants-titre', { texte: texte(ZONE, 'habitants.titre') }),
    corps,
    creer('div.habitants-actions', {}, [logements, gerants]),
  ]);
}

// Ouvre l'écran de répartition, à la place de ce qui était ouvert.
export function ouvrirHabitants() {
  while (panneauOuvert()) fermerPanneau();
  ouvrirPanneau(NOM);
}

declarerPanneau(NOM, monter);

// Les messages courts des habitants. Leur arrivée est déjà fêtée par les effets (socle/effets).
ecouter('villageois_parti', () => afficherMessage('ville', 'villageois.parti'));
ecouter('famine_commencee', () => afficherMessage('ville', 'famine'));
ecouter('demande_proposee', () => afficherMessage('ville', 'demande.nouvelle'));
ecouter('demande_satisfaite', () => afficherMessage('ville', 'demande.satisfaite'));

// ----- Les villageois d'un village libéré (V1, mission Paulin 5) -----
// Le message de la libération, puis un rappel qui reste à l'écran tant que des villageois attendent un logement :
// un toucher conduit à l'amélioration des logements.
let rappel = null;

function mettreAJourLeRappel() {
  const n = villageoisEnAttente();
  // On cache, on ne retire pas (docs/pieges.md) : le rappel peut être sous le doigt.
  if (rappel) rappel.hidden = n === 0;
  if (n === 0) return;
  if (!rappel) {
    rappel = creer('button.attente-logement', { type: 'button' });
    surTap(rappel, () => ouvrirLAmelioration('logements'));
    document.getElementById('interface').append(rappel);
  }
  rappel.textContent = texte(ZONE, 'habitants.attente', { n });
}

ecouter('village_libere', ({ id, contree, villageois }) => {
  afficherMessage('ville', 'village_libere.arrivee', { n: villageois, aptitude: texte('ville', `aptitude.${aptitudeDuVillage(id, contree)}`).toLowerCase() });
  mettreAJourLeRappel();
});
for (const nom of ['villageois_arrive', 'batiment_ameliore', 'partie_chargee']) ecouter(nom, mettreAJourLeRappel);
