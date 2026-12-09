// L'onglet « Histoire » du panneau des quêtes (phase 8, mission Jorys 6 ; T27, T43) : le carnet du grand-père comme un
// livre. Le chapitre en cours en tête : son titre, sa phrase, sa barre, ce qu'il débloque et sa récompense, puis ses
// objectifs en cartes (faits, en cours, à venir), chacune avec sa barre, « Montrer » et, quand l'objectif attend un
// chantier, « Accélérer » (la fenêtre Accélérer de socle/economie). Le chapitre suivant en titre seulement, les chapitres
// passés repliés, qu'on rouvre pour relire l'histoire.
// V1 (mission B3) : sous le chapitre, les cinq actes de l'histoire (le seigneur, la scène d'ouverture, sa réplique) et la
// grille des 17 pages du journal du grand-père, trouvées et à trouver ; l'acte en cours est ouvert, les suivants restent fermés.
// Le bandeau de l'objectif du haut (barres.js, socle/interface) montre le même objectif : un toucher dessus ouvre cet
// onglet sur sa carte. Le toucher est vu en capture depuis cette zone (comme le tutoriel), sauf pendant une étape guidée.

import { lireDonnees, texte } from '../noyau/noyau.js';
import { creer, fermerPanneau, ouvrirPanneau, panneauOuvert } from '../interface/interface.js';
import { adresse, barreDeProgression, carteDeQuete, etatEcrit, lotEnIcones } from './cartes.js';
import { chapitresDuCarnet, evenementsDuCarnet, objectifEnCours } from './carnets.js';
import { listeDesActes, phrasesDeLaScene, repliqueDuSeigneur } from './actes.js';
import { bonusDesPages, listeDesPages, phraseDuBonus } from './pages.js';
import { montrer } from './montrer.js';
import { NOM_DU_PANNEAU, boutonDeCarte, declarerOnglet } from './panneauQuetes.js';
import { tutorielGuide } from './tutoriel.js';

const ZONE = 'socle/progression';
const ID = 'histoire';
const ETATS_DES_CARTES = { fait: 'recue', en_cours: 'en_cours', a_venir: 'verrouillee' };

function reglages() {
  return lireDonnees(ZONE).histoire;
}

// Un nom de bâtiment dans une phrase : « Scierie » devient « scierie ».
function dansLaPhrase(nom) {
  return nom.charAt(0).toLocaleLowerCase() + nom.slice(1);
}

// « a, b et c ».
function enListe(noms) {
  const mots = noms.map(dansLaPhrase);
  if (mots.length < 2) return mots.join('');
  return texte(ZONE, 'liste.et', { debut: mots.slice(0, -1).join(texte(ZONE, 'liste.virgule')), fin: mots[mots.length - 1] });
}

// Texte accordé : pour un seul élément, la clé « .un ».
function accorde(cle, noms) {
  return texte(ZONE, noms.length === 1 ? `${cle}.un` : cle, { liste: enListe(noms) });
}

// Ce qu'annonce un chapitre : ce qui sortira du brouillard, ce qui s'ouvrira ; à défaut, le niveau du manoir.
function phraseDesDeblocages({ niveau, brouillard, ouvre }) {
  const parties = [];
  if (brouillard.length) parties.push(accorde('histoire.brouillard', brouillard));
  if (ouvre.length) parties.push(accorde('histoire.ouvre', ouvre));
  if (!parties.length) return texte(ZONE, 'histoire.manoir', { n: niveau });
  return texte(ZONE, 'histoire.debloque', { parties: parties.join(texte(ZONE, 'liste.point_virgule')) });
}

// Ce qu'a débloqué un chapitre passé (aussi pour l'écran de fin de chapitre).
export function phraseDuPasse({ niveau, brouillard, ouvre }) {
  const noms = [...brouillard, ...ouvre];
  return noms.length ? texte(ZONE, 'histoire.a_debloque', { liste: enListe(noms) }) : texte(ZONE, 'histoire.manoir_atteint', { n: niveau });
}

// ----- Le chapitre en cours -----

function ouvrirLAccelerationDe(idBatiment) {
  // Chargée au toucher : la fenêtre de socle/economie n'est pas importée au démarrage de la progression.
  import('../economie/accelerationVue.js').then(({ ouvrirLAcceleration }) => ouvrirLAcceleration(idBatiment));
}

function actionsDeLObjectif(objectif, rafraichir, signal) {
  if (objectif.etat === 'fait') return [etatEcrit(texte(ZONE, 'histoire.fait'))];
  return [
    objectif.montrer ? boutonDeCarte('carte-montrer', texte(ZONE, 'histoire.montrer'), () => montrer(objectif.montrer), signal, () => {}) : null,
    objectif.chantier ? boutonDeCarte('carte-accelerer', texte(ZONE, 'histoire.accelerer'), () => ouvrirLAccelerationDe(objectif.chantier), signal, rafraichir) : null,
  ];
}

function carteDeLObjectif(objectif, rafraichir, signal) {
  return carteDeQuete({
    id: objectif.id, icone: objectif.icone, titre: objectif.texte, fait: objectif.fait, cible: objectif.cible,
    recompense: objectif.recompense, etat: ETATS_DES_CARTES[objectif.etat], actions: actionsDeLObjectif(objectif, rafraichir, signal),
  });
}

function teteDuChapitre(chapitre) {
  const total = chapitre.objectifs.length;
  return creer('div.fenetre-carte.histoire-tete', {}, [
    creer('h3.histoire-titre', { texte: chapitre.titre }),
    creer('p.histoire-intro', { texte: chapitre.intro }),
    barreDeProgression(chapitre.faits, total, texte(ZONE, 'histoire.chapitre', { n: chapitre.faits, total })),
    creer('p.histoire-debloque', { texte: phraseDesDeblocages(chapitre.deblocages) }),
    creer('p.histoire-recompense', {}, [creer('span', { texte: texte(ZONE, 'histoire.recompense') }), lotEnIcones(chapitre.recompense)]),
  ]);
}

function blocDuChapitre(chapitre, rafraichir, signal) {
  const cartes = chapitre.objectifs.map((objectif) => carteDeLObjectif(objectif, rafraichir, signal));
  return creer('div.histoire-chapitre', {}, [teteDuChapitre(chapitre), creer('ol.carte-liste.histoire-objectifs', {}, cartes)]);
}

// ----- Les chapitres passés, repliés -----

function pageDuPasse(chapitre) {
  const objectifs = chapitre.objectifs.map((objectif) => creer('li.histoire-relu', {}, [
    creer('span.histoire-relu-objectif', { texte: objectif.texte }),
    creer('span.histoire-relu-note', { texte: objectif.note }),
  ]));
  return creer('details.fenetre-carte.histoire-passe', { 'data-chapitre': chapitre.id }, [
    creer('summary.histoire-passe-titre', {}, [creer('span', { texte: chapitre.titre }), creer('span.fenetre-pastille.histoire-passe-etat', { texte: texte(ZONE, 'histoire.termine') })]),
    creer('p.histoire-intro', { texte: chapitre.intro }),
    creer('p.histoire-debloque', { texte: phraseDuPasse(chapitre.deblocages) }),
    creer('p.histoire-recompense', {}, [lotEnIcones(chapitre.recompense)]),
    creer('ol.histoire-relus', {}, objectifs),
  ]);
}

function blocDesPasses(passes) {
  if (!passes.length) return null;
  return creer('div.histoire-passes', {}, [
    creer('h3.jour-titre', { texte: texte(ZONE, 'histoire.passes') }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'histoire.relire') }),
    ...passes.map(pageDuPasse),
  ]);
}

// ----- Les cinq actes et les pages du journal (B3) -----

// Les pages d'un acte : celle trouvée montre sa phrase, les autres restent à trouver.
function pagesDeLActe(pages) {
  const lignes = pages.map((page) => creer('li.page-ligne', { 'data-page': page.id, 'data-etat': page.trouvee ? 'trouvee' : 'a_trouver' }, [
    creer('span.page-ligne-texte', { texte: page.trouvee ? `« ${page.texte} »` : texte(ZONE, 'histoire.page.a_trouver') }),
    page.trouvee ? creer('span.page-ligne-bonus', { texte: phraseDuBonus(page.bonus) }) : null,
  ]));
  return creer('ol.pages-du-journal', {}, lignes);
}

function corpsDeLActe(acte, pages) {
  if (acte.etat === 'a_venir') return [creer('p.histoire-intro', { texte: texte(ZONE, 'histoire.acte.inconnu') })];
  return [
    creer('p.acte-seigneur', { texte: texte(ZONE, 'histoire.acte.seigneur', { nom: acte.seigneur.nom }) }),
    ...phrasesDeLaScene(acte.id).map((phrase) => creer('p.histoire-intro', { texte: phrase })),
    acte.repliqueDite ? creer('p.acte-replique', { texte: `${acte.seigneur.nom} : « ${repliqueDuSeigneur(acte.id)} »` }) : null,
    pagesDeLActe(pages),
  ];
}

function carteDeLActe(acte, pages) {
  const etat = texte(ZONE, `histoire.acte.${acte.etat}`);
  const portrait = acte.etat === 'a_venir' ? null : creer('img.acte-portrait', { src: adresse(acte.seigneur.portrait), alt: acte.seigneur.nom });
  return creer(`details.fenetre-carte.histoire-acte${acte.etat === 'a_venir' ? '.fermee' : ''}`, { 'data-acte': acte.id, 'data-etat': acte.etat, open: acte.etat === 'en_cours' }, [
    creer('summary.histoire-acte-titre', {}, [portrait, creer('span', { texte: acte.titre }), creer('span.fenetre-pastille.histoire-passe-etat', { texte: etat })]),
    ...corpsDeLActe(acte, pages).filter(Boolean),
  ]);
}

function blocDesActes() {
  const pages = listeDesPages();
  const trouvees = pages.filter((page) => page.trouvee).length;
  const bonus = bonusDesPages();
  return creer('div.histoire-actes', {}, [
    creer('h3.jour-titre', { texte: texte(ZONE, 'histoire.actes') }),
    creer('p.quetes-explication', { texte: texte(ZONE, 'histoire.actes.explication') }),
    creer('p.histoire-pages-compte', { texte: texte(ZONE, 'histoire.pages', { n: trouvees, total: pages.length }) }),
    trouvees ? creer('p.histoire-pages-bonus', { texte: texte(ZONE, 'histoire.pages.bonus', { liste: phraseDuBonus(bonus) }) }) : null,
    ...listeDesActes().map((acte) => carteDeLActe(acte, pages.filter((page) => page.acte === acte.id))),
  ].filter(Boolean));
}

function remplirLHistoire(conteneur, rafraichir, signal) {
  const livre = chapitresDuCarnet();
  const enCours = livre.find((chapitre) => chapitre.etat === 'en_cours');
  const suivant = livre.find((chapitre) => chapitre.etat === 'a_venir');
  conteneur.replaceChildren(...[
    enCours ? blocDuChapitre(enCours, rafraichir, signal) : creer('p.quetes-explication', { texte: texte(ZONE, 'carnet.fin') }),
    suivant ? creer('p.histoire-suivant', { texte: texte(ZONE, 'histoire.suivant', { titre: suivant.titre }) }) : null,
    blocDesActes(),
    blocDesPasses(livre.filter((chapitre) => chapitre.etat === 'fait').reverse()),
  ].filter(Boolean));
}

declarerOnglet({
  id: ID,
  remplir: remplirLHistoire,
  evenements: [...evenementsDuCarnet(), 'chantier_lance', 'accelerateurs_utilises', 'gemmes_depensees', 'page_trouvee', 'ville_prise'],
}, { enPremier: true });

// ----- Le bandeau du haut ouvre l'onglet sur sa carte -----

// Ouvre le panneau des quêtes sur l'onglet Histoire, la carte de cet objectif en vue (par défaut, celui en cours).
export function ouvrirLHistoire(idObjectif = objectifEnCours()?.id) {
  while (panneauOuvert()) fermerPanneau();
  ouvrirPanneau(NOM_DU_PANNEAU, { onglet: ID, carte: idObjectif ?? null });
}

// Un toucher sur le bandeau (vu en capture, avant l'action du bandeau) ouvre l'onglet, une fois cette action faite.
// Pendant le guidage, seulement à l'étape qui montre le bandeau (l'étape du carnet).
function surUnToucher(evenement) {
  if (!evenement.target?.closest?.(reglages().bandeau) || tutorielGuide()) return;
  setTimeout(() => ouvrirLHistoire(), 0);
}

// À appeler une fois (progression.js le fait en se chargeant).
export function brancherLeBandeau() {
  document.addEventListener('click', surUnToucher, true);
}
