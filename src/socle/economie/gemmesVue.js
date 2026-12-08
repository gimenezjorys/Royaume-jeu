// L'écran des gemmes, en HTML par-dessus le jeu (phase 8, mission Romain 3 : en onglets). En haut, le nombre de gemmes
// et d'où elles viennent ; puis les onglets Accélérer (chantiers en cours, siège), Booster (productions), Acheter (lots de
// ressources) et Accélérateurs (ce qu'on a). Chaque groupe d'offres dit son onglet (declarerOffres). Dépenser demande deux
// taps : le premier arme le bouton (« Confirmer »), le second paie (§5 : confirmation pour la monnaie rare). Un chantier
// a aussi son bouton Accélérer, qui ouvre la fenêtre des accélérateurs (accelerationVue.js).
// Ouvert par ouvrirLesGemmes({ onglet, groupe, id }) : bouton Booster d'un bâtiment, marché, compteur de la barre du haut.
// Textes : data/socle/economie/textes.fr.json. Réglages : data/socle/economie, clé gemmes.onglets. Mise en page : gemmes.css.

import { ecouter, lireDonnees, surChaqueTic, texte } from '../noyau/noyau.js';
import { afficherMessage, creer, declarerPanneau, ouvrirPanneau, panneauOuvert, surTap } from '../interface/interface.js';
import { accepterOffre, cadeauDuJourPret, completerEnGemmes, gemmes, gemmesDUnePub, montantDuCadeau, offresEnGemmes, prendreLeCadeauDuJour, prixEnGemmes, pubsRestantes, raisonDeNePasCompleter, regarderUnePub } from './gemmes.js';
import { apresSynchro } from './gestes.js';
import { accelerateursPossedes, dureesDesAccelerateurs } from './accelerateurs.js';
import { nomDeLAccelerateur, ouvrirLAcceleration } from './accelerationVue.js';

const ZONE = 'socle/economie';
const NOM = 'gemmes';
const ONGLET_DES_ACCELERATEURS = 'accelerateurs';
const FEUILLE_DE_STYLE = new URL('./gemmes.css', import.meta.url).href;
const RAFRAICHISSEMENT_SECONDES = 1;
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

let arme = null; // « groupe/id » de l'offre dont le bouton attend la confirmation

function reglages() {
  return lireDonnees(ZONE).gemmes.onglets;
}

export function chargerLeStyleDesGemmes() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

function cleDe(offre) {
  return `${offre.groupe}/${offre.id}`;
}

function boutonDeLOffre(offre, signal, rafraichir) {
  const attendLaConfirmation = arme === cleDe(offre);
  const libelle = attendLaConfirmation ? texte(ZONE, 'gemmes.confirmer', { n: offre.cout }) : texte(ZONE, 'gemmes.prix', { n: offre.cout });
  const bouton = creer(`button.bouton.gemmes-bouton${attendLaConfirmation ? '.gemmes-arme' : ''}`, { type: 'button', texte: libelle });
  bouton.disabled = !offre.possible || !offre.abordable;
  surTap(bouton, () => {
    if (attendLaConfirmation) { arme = null; accepterOffre(offre.groupe, offre.id); } else arme = cleDe(offre);
    rafraichir();
  }, signal);
  return bouton;
}

// Un chantier qu'on peut raccourcir : le bouton Accélérer, à côté du prix en gemmes.
function boutonAccelerer(offre, signal) {
  const bouton = creer('button.bouton.gemmes-accelerer', { type: 'button', texte: texte(ZONE, 'gemmes.accelerer') });
  surTap(bouton, () => ouvrirLAcceleration(offre.id), signal);
  return bouton;
}

function ligneDeLOffre(offre, signal, rafraichir) {
  const raison = offre.possible && !offre.abordable ? texte(ZONE, 'gemmes.manque') : null;
  const boutons = creer('div.gemmes-boutons', {}, [
    typeof offre.accelerer === 'function' && boutonAccelerer(offre, signal),
    boutonDeLOffre(offre, signal, rafraichir),
  ].filter(Boolean));
  return creer('li.gemmes-offre', { 'data-offre': cleDe(offre) }, [
    creer('div.gemmes-textes', {}, [
      creer('strong.gemmes-offre-titre', { texte: offre.titre }),
      creer('span.gemmes-detail', { texte: raison ? `${offre.detail} · ${raison}` : offre.detail }),
    ]),
    boutons,
  ]);
}

// Les cibles du tutoriel reconnaissent un groupe à son sous-titre (socle/progression, cibles.js) : il reste un h3.
function sectionDuGroupe(nom, offres, signal, rafraichir) {
  return creer('section.gemmes-groupe', { 'data-groupe': nom }, [
    creer('h3.gemmes-sous-titre', { texte: texte(ZONE, `gemmes.groupe.${nom}`) }),
    creer('ul.gemmes-liste', {}, offres.map((offre) => ligneDeLOffre(offre, signal, rafraichir))),
  ]);
}

// L'onglet Accélérateurs : chaque durée, avec son nombre (rien ne s'achète ici).
function contenuDesAccelerateurs() {
  const possedes = accelerateursPossedes();
  const icone = new URL(lireDonnees(ZONE).accelerateurs.icone, RACINE_DU_DEPOT).href;
  return [
    creer('p.gemmes-aide', { texte: texte(ZONE, 'gemmes.accelerateurs.aide') }),
    creer('ul.gemmes-accelerateurs', {}, dureesDesAccelerateurs().map((m) => creer(`li.gemmes-accelerateur${possedes[m] ? '' : '.gemmes-aucun'}`, { 'data-minutes': m }, [
      creer('img.gemmes-icone', { src: icone, alt: '' }),
      creer('strong', { texte: nomDeLAccelerateur(m) }),
      creer('span', { texte: texte(ZONE, 'gemmes.accelerateurs.nombre', { n: possedes[m] || 0 }) }),
    ]))),
  ];
}

// Le bouton « Compléter (N gemmes) » : paie en gemmes ce qui manque (lotManquant = { ressource: nombre }). Un seul bouton pour
// tous les écrans. Deux taps (confirmation de la monnaie rare) ; apres() est appelé une fois payé. Renvoie null s'il ne
// manque rien. Grisé s'il n'y a pas assez de gemmes ; le toucher dit alors combien il en faut.
export function boutonCompleter(lotManquant, apres = () => {}, signal) {
  if (!Object.keys(lotManquant).length) return null;
  chargerLeStyleDesGemmes();
  const prix = prixEnGemmes(lotManquant);
  let attend = false;
  const bouton = creer('button.bouton.gemmes-completer', { type: 'button', 'data-action': 'completer', texte: texte(ZONE, 'completer.bouton', { n: prix }) });
  surTap(bouton, () => {
    if (raisonDeNePasCompleter(lotManquant)) { afficherMessage(ZONE, 'completer.pasAssez', { n: prix }); return; }
    if (!attend) { attend = true; bouton.textContent = texte(ZONE, 'completer.confirmer', { n: prix }); bouton.classList.add('gemmes-arme'); return; }
    if (completerEnGemmes(lotManquant)) apres();
  }, signal);
  bouton.classList.toggle('gemmes-grise', gemmes() < prix);
  return bouton;
}

// Le cadeau du jour, au-dessus des onglets : un bouton tant qu'il n'est pas pris, une phrase ensuite.
function blocDuCadeau(signal, rafraichir) {
  const pret = cadeauDuJourPret();
  if (!pret) return creer('p.gemmes-cadeau-pris', { texte: texte(ZONE, 'gemmes.cadeau.pris') });
  const bouton = creer('button.bouton.gemmes-cadeau', { type: 'button', 'data-action': 'cadeau', texte: texte(ZONE, montantDuCadeau() === 1 ? 'gemmes.cadeau.pret.un' : 'gemmes.cadeau.pret', { n: montantDuCadeau() }) });
  surTap(bouton, () => {
    const recu = prendreLeCadeauDuJour();
    if (recu > 0) afficherMessage(ZONE, 'gemmes.cadeau.message', { n: recu });
    rafraichir();
  }, signal);
  return bouton;
}

// Sur un portail de jeux : regarder une pub pour des gemmes, au choix du joueur ; rien ailleurs.
function blocDeLaPub(signal, rafraichir) {
  const reste = pubsRestantes();
  if (reste <= 0) return null;
  const bouton = creer('button.bouton.gemmes-cadeau.gemmes-pub', { type: 'button', 'data-action': 'pub', texte: texte(ZONE, 'gemmes.pub.bouton', { n: gemmesDUnePub(), reste }) });
  surTap(bouton, async () => {
    bouton.disabled = true;
    const recu = await regarderUnePub();
    afficherMessage(ZONE, recu > 0 ? 'gemmes.pub.message' : 'gemmes.pub.rate', { n: recu });
    rafraichir();
  }, signal);
  return bouton;
}

function monter(parametres, signal) {
  chargerLeStyleDesGemmes();
  arme = null;
  const { liste, ouverture } = reglages();
  let filtre = parametres.id ? { groupe: parametres.groupe, id: parametres.id } : null;
  let actif = parametres.onglet ?? null;
  const titre = creer('h2.gemmes-titre');
  const aide = creer('p.gemmes-aide', { texte: texte(ZONE, 'gemmes.aide') });
  const onglets = creer('nav.gemmes-onglets');
  const cadeau = creer('div.gemmes-cadeau-bloc');
  const contenu = creer('div.gemmes-contenu');
  let signature = '';
  const remplir = (force = false) => {
    const offres = offresEnGemmes();
    if (!actif) actif = (parametres.groupe && offres.find((o) => o.groupe === parametres.groupe)?.onglet) || ouverture;
    const visibles = offres.filter((o) => o.onglet === actif && (!filtre || (o.groupe === filtre.groupe && o.id === filtre.id)));
    const voulu = JSON.stringify([gemmes(), arme, actif, filtre, accelerateursPossedes(), cadeauDuJourPret(), montantDuCadeau(), pubsRestantes(), visibles.map((o) => [cleDe(o), o.cout, o.possible, o.abordable, o.titre, o.detail])]);
    if (!force && voulu === signature) return;
    signature = voulu;
    titre.textContent = texte(ZONE, 'gemmes.titre', { n: gemmes() });
    cadeau.replaceChildren(blocDuCadeau(signal, () => remplir(true)), blocDeLaPub(signal, () => remplir(true)) ?? '');
    onglets.replaceChildren(...liste.map((id) => {
      const bouton = creer(`button.gemmes-onglet${id === actif ? '.gemmes-actif' : ''}`, { type: 'button', 'data-onglet': id, 'aria-pressed': String(id === actif), texte: texte(ZONE, `gemmes.onglet.${id}`) });
      surTap(bouton, () => { actif = id; filtre = null; arme = null; remplir(true); }, signal);
      return bouton;
    }));
    if (actif === ONGLET_DES_ACCELERATEURS) { contenu.replaceChildren(...contenuDesAccelerateurs()); return; }
    const groupes = [...new Set(visibles.map((o) => o.groupe))];
    const sections = groupes.map((nom) => sectionDuGroupe(nom, visibles.filter((o) => o.groupe === nom), signal, () => remplir(true)));
    const autres = filtre && creer('button.bouton.gemmes-autres', { type: 'button', texte: texte(ZONE, 'gemmes.autres') });
    if (autres) surTap(autres, () => { filtre = null; remplir(true); }, signal);
    contenu.replaceChildren(...(sections.length ? sections : [creer('p.gemmes-vide', { texte: texte(ZONE, `gemmes.vide.${actif}`) })]), ...(autres ? [autres] : []));
  };
  let depuis = 0;
  const arreterLeTic = surChaqueTic((secondes) => { depuis += secondes; if (depuis >= RAFRAICHISSEMENT_SECONDES) { depuis = 0; remplir(); } });
  signal.addEventListener('abort', arreterLeTic);
  signal.addEventListener('abort', apresSynchro(() => remplir()));
  signal.addEventListener('abort', ecouter('ressource_changee', () => remplir()));
  signal.addEventListener('abort', ecouter('accelerateurs_utilises', () => remplir()));
  remplir();
  return creer('section.gemmes-panneau', {}, [titre, aide, cadeau, onglets, contenu]);
}

declarerPanneau(NOM, monter);

// Ouvre l'écran des gemmes (une seule fois, même si on le demande deux fois). onglet : accelerer, booster, acheter,
// accelerateurs (par défaut : celui des données, Accélérer) ; groupe : l'onglet de ce groupe ; avec id, seule cette offre
// est montrée, avec « Autres offres ».
export function ouvrirLesGemmes(options = {}) {
  const parametres = options instanceof Event || typeof options !== 'object' ? {} : options;
  if (panneauOuvert() !== NOM) ouvrirPanneau(NOM, parametres);
}
