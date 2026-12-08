// Écran des gérants : les places ouvertes par le manoir, les gérants embauchés (salaire, trait, payé ou non,
// renvoyer), leur vitesse face au joueur (V1 : ils n'améliorent rien), les consignes du capitaine, et les candidats de la taverne.
// Au retour, la partie « Gérants » de la fenêtre « Pendant ton absence » (phase 7, mission Paulin 3) : ce que chacun a
// fait pendant l'absence, et les salaires. Tout ce qu'ils montrent vient de la ville (docs/contrats.md, section ville).

import { ecouter, lireDonnees, pubPossible, texte } from '../noyau/noyau.js';
import { accepterOffre, gemmes } from '../economie/economie.js';
import {
  candidats, changerConsigne, consignesDuCapitaine, efficacite, embaucher, emplacementsDeGerant, gerantsEmbauches,
  gerantsPayes, gerantsSurLesPlaces, raisonDeNePasEmbaucher, renvoyer, salaireParHeure, secondesAvantNouveauxCandidats,
  gouverneurDe, gouverneursOuverts, gouvernerSoiMeme, raisonDeNePasGouverner, rendreLaVille, texteDuGouverneur, villesAGouverner,
  rattraperLAbsence, relancerParUnePub,
} from '../../ville/ville.js';
import { pseudoConnecte } from '../noyau/noyau.js';
import { creer } from './elements.js';
import { PANNEAU_DES_GERANTS } from './noms.js';
import { declarerPanneau } from './panneaux.js';
import { declarerSectionDAbsence } from './absence.js';
import { surTap } from './tap.js';
import { texteDeDuree } from './duree.js';
import { afficherMessage } from './messages.js';

const ZONE = 'socle/interface';
const POURCENT = 100;

function bouton(classe, contenu, signal, auTap) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: contenu });
  surTap(element, auTap, signal);
  return element;
}

// « Albin · Intendant · Rare », puis le trait, le salaire et la vitesse (100 % = « Gérant : × 1 »).
function lignesDuGerant(gerant) {
  return [
    creer('p.gerant-titre', { texte: texte(ZONE, 'gerants.titre_gerant', { nom: gerant.nom, type: texte('ville', `gerant.type.${gerant.type}`), rarete: texte('ville', `gerant.rarete.${gerant.rarete}`) }) }),
    creer('p.gerant-role', { texte: texte('ville', `gerant.role.${gerant.type}`) }),
    creer('p.gerant-trait', { texte: texte('ville', `gerant.trait.${gerant.trait}`) }),
    creer('p.gerant-salaire', { texte: texte(ZONE, 'gerants.salaire', { n: salaireParHeure(gerant), vitesse: Math.round(efficacite(gerant) / lireDonnees('ville').gerants.vitesse * POURCENT) }) }),
  ];
}

// Une ligne de choix : un bouton par valeur, celui de la valeur en cours en couleur.
function ligneDeChoix(nom, valeurs, signal, rafraichir) {
  const actuelle = consignesDuCapitaine()[nom];
  const boutons = valeurs.map((valeur) => {
    const choisi = valeur === actuelle;
    return bouton(`gerant-ordre${choisi ? '.choisi' : ''}`, texte(ZONE, `capitaine.${nom}.${valeur}`), signal, () => { changerConsigne(nom, valeur); rafraichir(); });
  });
  return creer('div.gerant-ordre-bloc', {}, [creer('p.gerant-ordre-titre', { texte: texte(ZONE, `capitaine.${nom}`) }), creer('div.gerant-ordre-liste', {}, boutons)]);
}

// Les consignes du capitaine : attaquer les camps, prudence.
function consignesDuCapitaineVue(signal, rafraichir) {
  const reglages = lireDonnees('ville').gerants.capitaine;
  return creer('div.gerant-consignes', {}, [
    ligneDeChoix('camps', [true, false], signal, rafraichir),
    ligneDeChoix('prudence', Object.keys(reglages.prudences), signal, rafraichir),
  ]);
}

function carteEmbauche(gerant, signal, rafraichir) {
  return creer('li.gerant', { 'data-gerant': gerant.id }, [
    ...lignesDuGerant(gerant),
    gerant.type === 'capitaine' ? consignesDuCapitaineVue(signal, rafraichir) : null,
    bouton('gerant-renvoyer', texte(ZONE, 'gerants.renvoyer'), signal, () => { renvoyer(gerant.id); rafraichir(); }),
  ]);
}

function carteCandidat(candidat, signal, rafraichir) {
  const raison = raisonDeNePasEmbaucher(candidat.id);
  const embaucherLe = bouton('gerant-embaucher', texte(ZONE, raison ? `gerants.refus.${raison}` : 'gerants.embaucher'), signal, () => { embaucher(candidat.id); rafraichir(); });
  embaucherLe.disabled = Boolean(raison);
  return creer('li.gerant.candidat', { 'data-candidat': candidat.id }, [...lignesDuGerant(candidat), embaucherLe]);
}

// « Nouveaux candidats » tout de suite (V3-PA4) : en gemmes, ou par une pub choisie sur un portail.
function boutonsDeRelance(signal, rafraichir) {
  const cout = lireDonnees('ville').gerants.gemmesPourNouveauxCandidats;
  const enGemmes = bouton('gerant-relancer', texte('ville', 'gerant.relancer.gemmes', { n: cout }), signal, () => {
    if (accepterOffre('gerants', 'candidats')) rafraichir();
  });
  enGemmes.disabled = gemmes() < cout;
  const parPub = pubPossible() ? bouton('gerant-relancer', texte('ville', 'gerant.relancer.pub'), signal, async () => {
    if (await relancerParUnePub()) rafraichir();
  }) : null;
  return creer('div.gerant-relance', {}, [enGemmes, parPub].filter(Boolean));
}

// Les gouverneurs des villes gardées (manoir 10) : qui gouverne chaque ville, et le joueur connecté au village
// peut en gouverner une lui-même, ou la rendre.
function ligneDeVille(idVille, signal, rafraichir) {
  const gouverneur = gouverneurDe(idVille);
  let action = null;
  if (gouverneur?.joueur && gouverneur.joueur === pseudoConnecte()) {
    action = bouton('gerant-renvoyer', texte(ZONE, 'gouverneurs.rendre'), signal, () => { rendreLaVille(idVille); rafraichir(); });
  } else if (!gouverneur) {
    const raison = raisonDeNePasGouverner(idVille);
    action = bouton('gerant-embaucher', texte(ZONE, raison ? `gouverneurs.refus.${raison}` : 'gouverneurs.gouverner'), signal, () => { gouvernerSoiMeme(idVille); rafraichir(); });
    action.disabled = Boolean(raison);
  }
  return creer('li.gerant', { 'data-ville': idVille }, [
    creer('p.gerant-titre', { texte: texte('guerre', `ville.${idVille}.nom`) }),
    creer('p.gerant-role', { texte: texteDuGouverneur(idVille) }),
    action,
  ].filter(Boolean));
}

function blocDesGouverneurs(signal, rafraichir) {
  if (!gouverneursOuverts()) return [];
  const villes = villesAGouverner();
  return [
    creer('p.gerants-sous-titre', { texte: texte(ZONE, 'gouverneurs.titre') }),
    villes.length ? creer('ul.gerants-liste', {}, villes.map((id) => ligneDeVille(id, signal, rafraichir))) : creer('p.gerants-vide', { texte: texte(ZONE, 'gouverneurs.aucune_ville') }),
  ];
}

function remplir(corps, signal) {
  const rafraichir = () => { corps.dataset.signature = ''; remplir(corps, signal); };
  const gouverneurs = gouverneursOuverts() ? villesAGouverner().map((id) => [id, gouverneurDe(id)]) : [];
  const signature = JSON.stringify([emplacementsDeGerant(), gerantsEmbauches().map((g) => g.id), candidats(), consignesDuCapitaine(), gerantsPayes(), Math.ceil(secondesAvantNouveauxCandidats() / 60), gouverneurs, pseudoConnecte(), gemmes() >= lireDonnees('ville').gerants.gemmesPourNouveauxCandidats]);
  if (corps.dataset.signature === signature) return;
  corps.dataset.signature = signature;
  const places = emplacementsDeGerant();
  if (places === 0) {
    corps.replaceChildren(creer('p.gerants-vide', { texte: texte(ZONE, 'gerants.aucune_place', { n: lireDonnees('ville').gerants.emplacements[0] }) }));
    return;
  }
  corps.replaceChildren(...[
    creer('p.gerants-places', { texte: texte(ZONE, 'gerants.places', { n: gerantsSurLesPlaces().length, max: places }) }),
    creer('p.gerants-vitesse', { texte: texte(ZONE, 'gerants.vitesse') }),
    creer('p.gerants-regle', { texte: texte(ZONE, 'gerants.regle') }),
    gerantsPayes() ? null : creer('p.gerants-alerte', { texte: texte('ville', 'gerant.non_paye') }),
    creer('ul.gerants-liste', {}, gerantsEmbauches().map((g) => carteEmbauche(g, signal, rafraichir))),
    creer('p.gerants-sous-titre', { texte: texte(ZONE, 'gerants.candidats', { duree: texteDeDuree(secondesAvantNouveauxCandidats()) }) }),
    candidats().length ? creer('ul.gerants-liste', {}, candidats().map((c) => carteCandidat(c, signal, rafraichir))) : creer('p.gerants-vide', { texte: texte('ville', 'gerant.aucun_candidat') }),
    boutonsDeRelance(signal, rafraichir),
    ...blocDesGouverneurs(signal, rafraichir),
  ].filter(Boolean));
}

function monter(parametres, signal) {
  const corps = creer('div.gerants-corps');
  remplir(corps, signal);
  const minuterie = setInterval(() => remplir(corps, signal), lireDonnees(ZONE).ecrans.rafraichissementMs * 4);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return creer('section.gerants', {}, [
    creer('h2.gerants-titre', { texte: texte(ZONE, 'gerants.titre') }),
    corps,
  ]);
}

function texteDuTravail(ligne) {
  if (ligne.type === 'intendant') return texte(ZONE, 'rapport.intendant', { recoltes: ligne.recoltes });
  if (ligne.type === 'capitaine') return texte(ZONE, 'rapport.capitaine', { combats: ligne.combats ?? 0 });
  if (ligne.type === 'gouverneur') return texte(ZONE, 'rapport.gouverneur');
  if (ligne.type === 'general') return texte(ZONE, 'rapport.general', { armes: ligne.armes });
  return texte(ZONE, 'rapport.tresorier', { commandes: ligne.commandes, ventes: ligne.ventes, or: ligne.or });
}

// Les gérants rattrapent la part de l'absence pas encore rattrapée (ville : rattraperLAbsence) : une ligne par gérant
// (ce qu'il a fait, ce qu'il a gardé pour lui), puis les salaires.
function partieDesGerants({ aRattraper }) {
  if (!gerantsEmbauches().length || aRattraper <= 0) return null;
  const rapport = rattraperLAbsence(aRattraper);
  const lignes = rapport.lignes.flatMap((ligne) => {
    const qui = texte(ZONE, 'rapport.qui', { nom: ligne.nom, type: texte('ville', `gerant.type.${ligne.type}`) });
    const garde = ligne.garde > 0 ? [texte(ZONE, 'rapport.garde', { n: ligne.garde })] : [];
    return [texte(ZONE, 'absence.gerant', { qui, fait: texteDuTravail(ligne) }), ...garde];
  });
  lignes.push(rapport.payes ? texte(ZONE, 'rapport.salaires', { n: rapport.salaires }) : texte('ville', 'gerant.non_paye'));
  return { lignes };
}

declarerPanneau(PANNEAU_DES_GERANTS, monter);
declarerSectionDAbsence('gerants', partieDesGerants);
ecouter('gerant_recrute', ({ nom, type }) => afficherMessage('ville', 'gerant.recrute', { nom, type: texte('ville', `gerant.type.${type}`).toLowerCase() }));
ecouter('gerants_non_payes', () => afficherMessage('ville', 'gerant.non_paye'));
