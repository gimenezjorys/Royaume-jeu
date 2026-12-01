// Les barres de l'écran (document §5, « Interface ») :
// - en haut, l'or et les ressources, les habitants (un tap ouvre l'écran de répartition), le soleil ou la lune
//   et le temps avant le changement ;
// - dessous (en paysage : en haut à droite), le bandeau de l'objectif en cours (phase 7, mission Jorys 5) : son icône,
//   sa phrase, une barre de progression, sa récompense en icônes et un bouton « Montrer » qui conduit au bon endroit ;
//   un tap sur le bandeau ouvre ou ferme la note du grand-père ; la récompense d'un objectif atteint part de là ;
//   pendant que le tutoriel guide le joueur, le bandeau est caché : le mentor dit quoi faire (mission Jorys 1) ;
// - le bouton Aide : le portrait du mentor (mission Jorys 6), à la place que la barre lui réserve (placeDansLaBarre,
//   phase 8, mission Paulin 3) ; un tap l'appelle ;
// - en haut à gauche, le blason du joueur : son portrait, le nom du royaume, son nom et le niveau du manoir ; un tap ouvre
//   le profil (phase 8, mission Paulin 3 : profil.js). Le compteur des gemmes ouvre l'écran des gemmes (socle/economie) ;
// - en bas, 4 boutons : Ville, Héros, Carte, Quêtes (ceux des phases suivantes sont grisés). Quêtes ouvre le panneau
//   des quêtes de socle/progression, avec une pastille : ce qui attend d'être réclamé (route, quêtes du jour, calendrier).
// Dans un intérieur, le carnet et les boutons du bas s'effacent : l'habillage de l'intérieur prend la place.

import { poserLeBoutonDesChantiers } from './chantiers.js';
import { poserLeBoutonDesRoyaumes } from './royaumes.js';
import { ecouter, estNuit, joueur, lireDonnees, nomDuRoyaume, secondesAvantChangement, texte } from '../noyau/noyau.js';
import { ficheRessource, nomDeRessource, plafond, productionNetteParHeure, quantite, ressourcesVues } from '../economie/economie.js';
import { ouvrirLesGemmes } from '../economie/gemmesVue.js';
import { faireDefiler, imageDe } from '../effets/effets.js';
import { portraitDuPersonnage } from '../../guerre/guerre.js';
import { ficheDuBatiment, niveauDuBatiment } from '../rendu/rendu.js';
import {
  NOM_DU_PANNEAU as PANNEAU_DES_QUETES, barreDeProgression, calendrierPret, declarerOrigineDeLaRecompense, evenementsDuCarnet, lotEnIcones, mentor, montrer,
  estDevoile, objectifEnCours, ouvrirLAide, paliersPrets, quetesPretes, succesPrets, rangDuJoueur, tutorielGuide,
} from '../progression/progression.js';
import { capaciteDeLogement, population } from '../../ville/ville.js';
import { fermerCarteDuMonde, ouvrirLeMonde, ouvrirVueVille } from '../rendu/rendu.js';
import './lieu.js';
import { creer } from './elements.js';
import { nombreCourt } from './nombres.js';
import { afficherMessage } from './messages.js';
import { fermerPanneau, ouvrirPanneau, panneauOuvert } from './panneaux.js';
import { ouvrirHabitants } from './habitants.js';
import { ouvrirLEquipe } from './ecranEquipe.js';
import { PANNEAU_DU_PROFIL } from './noms.js';
import { placeDansLaBarre } from './places.js';
import './parametres.js';
import './profil.js';
import { surTap } from './tap.js';
import { texteDeDuree } from './duree.js';

const ZONE = 'socle/interface';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

let noteOuverte = false;

// Chez un suiveur d'une partie commune (phase 9), l'état du meneur arrive sans les événements qui l'ont changé
// (etat_synchronise, zones : celles qui ont changé) : ce qui montre l'une de ces zones se redessine.
function apresLaSynchro(zones, fonction) {
  ecouter('etat_synchronise', ({ zones: posees } = {}) => { if (posees?.some((zone) => zones.includes(zone))) fonction(); });
}

function reglages() {
  return lireDonnees(ZONE).barres;
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

// Ce que fait le toucher d'un compteur (phase 8, mission Paulin 3) : les gemmes ouvrent l'écran des gemmes, sur Accélérer.
const ACTIONS_DES_COMPTEURS = { gemme: () => ouvrirLesGemmes() };

// Un compteur par ressource ; il porte data-ressource : c'est vers lui que les gains s'envolent (socle/effets).
// Sous la quantité, en petit, ce que la ressource rapporte à l'heure (phase 8, mission Jorys 9), caché quand c'est rien.
function compteur(ressource) {
  const nombre = creer('span.compteur-nombre');
  const production = creer('small.compteur-production', { hidden: true });
  const action = ACTIONS_DES_COMPTEURS[ressource.id];
  const boite = creer(action ? 'button.compteur' : 'span.compteur', { 'data-ressource': ressource.id }, [
    creer('img.compteur-icone', { src: adresse(imageDe(`icone-${ressource.id}`, ressource.icone)), alt: nomDeRessource(ressource.id) }),
    creer('span.compteur-valeurs', {}, [nombre, production]),
  ]);
  if (action) {
    boite.type = 'button';
    surTap(boite, action);
  }
  return { boite, nombre, production, id: ressource.id };
}

// Les grands nombres sont raccourcis (nombres.js) ; le blé et les autres ressources plafonnées montrent aussi le plafond
// de l'entrepôt.
function formatDe(idRessource) {
  const max = plafond(idRessource);
  return Number.isFinite(max) ? (n) => texte(ZONE, 'barre.plafond', { n: nombreCourt(n), max: nombreCourt(max) }) : nombreCourt;
}

function estPlein(id) {
  return Number.isFinite(plafond(id)) && quantite(id) >= plafond(id);
}

function mettreAJourLesCompteurs(compteurs) {
  for (const { boite, nombre, id } of compteurs) {
    faireDefiler(nombre, Math.floor(quantite(id)), formatDe(id));
    // Stock plein : la capsule et son chiffre passent au rouge (phase 8, mission Jorys 9).
    boite.classList.toggle('plein', estPlein(id));
  }
}

// La production nette à l'heure d'une ressource (productionNetteParHeure de l'économie), relue au plus une fois par
// productionMs : les compteurs et le volet la demandent à chaque gain. Un bâtiment amélioré ou une partie chargée
// l'oublient. Arrondie à productionChiffres chiffres significatifs (2 452 devient 2 500) : elle ne bouge plus à chaque
// petit changement du bonheur ou de la nuit.
const productionsLues = new Map();

function productionLue(id) {
  const lue = productionsLues.get(id);
  const instant = performance.now();
  if (lue && instant - lue.instant < reglages().productionMs) return lue.parHeure;
  const parHeure = arrondiSignificatif(productionNetteParHeure(id), reglages().productionChiffres);
  productionsLues.set(id, { parHeure, instant });
  return parHeure;
}

function arrondiSignificatif(n, chiffres) {
  if (n <= 0) return 0;
  const pas = 10 ** Math.max(0, Math.floor(Math.log10(n)) + 1 - chiffres);
  return Math.round(n / pas) * pas;
}

// « +520/h » sous la quantité, ou rien quand la ressource ne rapporte rien.
function texteDeProduction(id) {
  const parHeure = productionLue(id);
  return parHeure > 0 ? texte(ZONE, 'barre.production', { n: nombreCourt(parHeure) }) : '';
}

// Renvoie vrai si un texte a changé : la largeur des capsules aussi, peut-être.
function mettreAJourLesProductions(compteurs) {
  let change = false;
  for (const { production, id } of compteurs) {
    const ecrit = texteDeProduction(id);
    if (production.textContent === ecrit) continue;
    production.textContent = ecrit;
    production.hidden = !ecrit;
    change = true;
  }
  return change;
}

const SECONDES_PAR_MINUTE = 60;

// « 4 min » tant qu'il reste au moins une minute, puis « 38 s ».
function texteCourt(secondes) {
  const arrondi = Math.ceil(secondes);
  if (arrondi >= SECONDES_PAR_MINUTE) return texte(ZONE, 'barre.court.minutes', { m: Math.ceil(arrondi / SECONDES_PAR_MINUTE) });
  return texte(ZONE, 'barre.court.secondes', { s: arrondi });
}

function mettreAJourLeMoment(icone, temps) {
  const nuit = estNuit();
  const moment = nuit ? 'nuit' : 'jour';
  const chemin = adresse(imageDe(`icone-${moment}`, reglages().icones[moment]));
  if (icone.getAttribute('src') !== chemin) icone.setAttribute('src', chemin);
  // À l'écran, une durée courte (le soleil ou la lune dit ce qui vient) ; en entier pour les lecteurs d'écran.
  const reste = secondesAvantChangement();
  const court = texteCourt(reste);
  if (temps.textContent !== court) temps.textContent = court;
  temps.setAttribute('aria-label', texte(ZONE, nuit ? 'barre.jour_dans' : 'barre.nuit_dans', { duree: texteDeDuree(reste) }));
}

// Les habitants : population et place de logement. Un tap ouvre l'écran de répartition.
function compteurDesHabitants() {
  const nombre = creer('span.compteur-nombre');
  const boite = creer('button.compteur.compteur-habitants', { type: 'button', 'aria-label': texte(ZONE, 'barre.habitants') }, [
    creer('img.compteur-icone', { src: adresse(imageDe('icone-habitants', reglages().icones.habitants)), alt: '' }),
    nombre,
  ]);
  const mettreAJour = () => { nombre.textContent = texte(ZONE, 'barre.plafond', { n: nombreCourt(population()), max: nombreCourt(capaciteDeLogement()) }); };
  surTap(boite, ouvrirHabitants);
  for (const nom of ['villageois_arrive', 'batiment_ameliore', 'partie_chargee']) ecouter(nom, mettreAJour);
  apresLaSynchro(['ville'], mettreAJour);
  mettreAJour();
  return boite;
}

// Les compteurs des ressources déjà vues (ressourcesVues de l'économie) : une ressource jamais eue ne prend pas
// de place. Quand une nouvelle apparaît, les compteurs sont refaits ; s'ils sont trop nombreux, ils défilent au doigt.
// Les ressources principales d'abord (données : principales), puis les autres dans l'ordre de l'économie.
// Les ressources à place fixe (phase 8, mission Paulin 5, E10 recommandation A : l'or avant la bande, les gemmes après)
// ne sont pas dans la bande qui défile : elles restent toujours visibles, comme les habitants.
function ressourcesFixes() {
  const { avant = [], apres = [] } = reglages().fixes ?? {};
  return { avant, apres, toutes: [...avant, ...apres] };
}

function ressourcesEnOrdre() {
  const principales = reglages().principales ?? [];
  const fixes = ressourcesFixes().toutes;
  const rang = (id) => (principales.includes(id) ? principales.indexOf(id) : principales.length);
  // Les principales sont toujours là, même pas encore découvertes (les gemmes à 0 au départ).
  const vues = ressourcesVues();
  const manquantes = principales.filter((id) => !vues.some((r) => r.id === id)).map(ficheRessource).filter(Boolean);
  return [...vues, ...manquantes].filter((r) => !fixes.includes(r.id)).sort((a, b) => rang(a.id) - rang(b.id));
}

// La bande remplit la place de la barre du haut (retours de Jorys du 23 novembre) : autant de capsules entières qu'il en
// tient (les principales d'abord), puis la place qui reste est partagée en écarts égaux entre toutes les pièces (capsules,
// habitants, flèche). Les autres ressources se voient au doigt ou dans le volet.
function ajusterLaBande(groupe) {
  requestAnimationFrame(() => {
    const barre = groupe.parentElement;
    const capsules = [...groupe.children];
    if (!barre || !capsules.length) return;
    const { ecartMinPx } = reglages();
    const marge = parseFloat(getComputedStyle(groupe).paddingLeft) || 0;
    const autres = [...barre.children].filter((enfant) => enfant !== groupe && enfant.offsetParent && getComputedStyle(enfant).position !== 'absolute');
    const place = barre.clientWidth - marge - autres.reduce((somme, enfant) => somme + enfant.offsetWidth, 0);
    // Autant de capsules entières qu'il en tient avec l'écart le plus petit entre toutes les pièces.
    let n = 0;
    let largeur = 0;
    for (const capsule of capsules) {
      if (n >= 1 && largeur + capsule.offsetWidth + ecartMinPx * (n + autres.length) > place) break;
      largeur += capsule.offsetWidth;
      n += 1;
    }
    // Puis la place qui reste, partagée en écarts égaux, dans la bande comme entre la bande, les habitants et la flèche.
    const morceaux = n - 1 + autres.length;
    const ecart = morceaux > 0 ? (place - largeur) / morceaux : ecartMinPx;
    groupe.style.columnGap = `${ecart}px`;
    barre.style.columnGap = `${ecart}px`;
    groupe.style.width = `${Math.floor(marge + largeur + ecart * (n - 1))}px`;
  });
}

// fixes : les compteurs à place fixe, posés dans la barre hors de la bande ; ils sont mis à jour avec elle.
// La production à l'heure se relit toutes les productionMs, et tout de suite quand un bâtiment change.
function suivreLesRessources(groupe, fixes) {
  let compteurs = [];
  let vues = '';
  const tous = () => [...fixes, ...compteurs];
  const relireLesProductions = () => { if (mettreAJourLesProductions(tous())) ajusterLaBande(groupe); };
  const oublierLesProductions = () => { productionsLues.clear(); relireLesProductions(); };
  const mettreAJour = () => {
    const ids = ressourcesEnOrdre().map((r) => r.id).join(',');
    if (ids !== vues) {
      vues = ids;
      compteurs = ressourcesEnOrdre().map(compteur);
      groupe.replaceChildren(...compteurs.map((c) => c.boite));
      mettreAJourLesProductions(tous());
    }
    mettreAJourLesCompteurs(tous());
    ajusterLaBande(groupe);
  };
  mettreAJour();
  apresLaSynchro(['socle/economie'], mettreAJour);
  for (const nom of ['ressource_changee', 'partie_chargee', 'batiment_ameliore']) ecouter(nom, mettreAJour);
  for (const nom of ['partie_chargee', 'batiment_ameliore']) ecouter(nom, oublierLesProductions);
  setInterval(relireLesProductions, reglages().productionMs);
  window.addEventListener('resize', () => ajusterLaBande(groupe));
}

// Le blason du joueur, en haut à gauche (phase 8, mission Jorys 9) : son portrait dans un médaillon cerclé d'or, et un
// cartouche avec le nom du royaume, son nom et le niveau du manoir. Un tap ouvre le profil (phase 8, mission Paulin 3).
// Sous le portrait, le nom du rang (V1, mission Paulin 6 : rangDuJoueur de socle/progression).
// Le portrait suit le visage choisi quand il a son image peinte (mission Jorys 8 : portraitDuPersonnage de la guerre).
function blasonDuJoueur() {
  const nom = creer('span.blason-royaume');
  const niveau = creer('span.blason-niveau');
  const rang = creer('span.blason-rang');
  const jauge = creer('i');
  const portrait = creer('img.blason-portrait', { src: adresse(portraitDuPersonnage()), alt: '' });
  const bouton = creer('button.blason', { type: 'button', 'aria-label': texte(ZONE, 'profil.bouton') }, [
    creer('span.blason-medaillon', {}, [portrait, rang]),
    creer('span.blason-cartouche', {}, [nom, niveau, creer('span.blason-jauge', {}, [jauge])]),
  ]);
  const mettreAJour = () => {
    const n = niveauDuBatiment('manoir');
    nom.textContent = nomDuRoyaume() || texte(ZONE, 'blason.sans_nom');
    niveau.textContent = texte(ZONE, 'blason.joueur', { nom: joueur().nom || texte(ZONE, 'creation.nom_propose'), n });
    jauge.style.width = `${Math.round((100 * n) / (ficheDuBatiment('manoir')?.niveauMax || n || 1))}%`;
    const { id, nom: nomDuRang } = rangDuJoueur();
    rang.textContent = nomDuRang;
    rang.dataset.rang = id;
    const image = adresse(portraitDuPersonnage());
    if (portrait.src !== image) portrait.src = image;
  };
  surTap(bouton, () => ouvrirPanneau(PANNEAU_DU_PROFIL));
  // etat_synchronise : chez un suiveur d'une partie commune, le nom change quand le meneur l'a joué (phase 9).
  for (const evenement of ['batiment_ameliore', 'partie_chargee', 'fenetre_fermee', 'etat_synchronise', 'rang_gagne']) ecouter(evenement, mettreAJour);
  mettreAJour();
  return bouton;
}

// Le volet de toutes les ressources (phase 8, mission Jorys 9) : une flèche au bout de la bande ; la bande défile
// aussi au doigt. Le volet range les ressources vues par famille (type de leur fiche), avec leur quantité.
function ligneDuVolet(ressource) {
  const max = plafond(ressource.id);
  const n = Math.floor(quantite(ressource.id));
  const production = texteDeProduction(ressource.id);
  return creer(`span.volet-ressource${estPlein(ressource.id) ? '.plein' : ''}`, {}, [
    creer('img', { src: adresse(imageDe(`icone-${ressource.id}`, ressource.icone)), alt: '' }),
    creer('span.volet-quantite', {}, [
      creer('span.volet-nombre', { texte: Number.isFinite(max) ? texte(ZONE, 'barre.plafond', { n: nombreCourt(n), max: nombreCourt(max) }) : nombreCourt(n) }),
      production ? creer('small.compteur-production', { texte: production }) : null,
    ]),
    creer('small', { texte: nomDeRessource(ressource.id) }),
  ]);
}

function remplirLeVolet(volet) {
  const familles = new Map();
  for (const ressource of ressourcesVues()) {
    if (!familles.has(ressource.type)) familles.set(ressource.type, []);
    familles.get(ressource.type).push(ressource);
  }
  volet.replaceChildren(...[...familles].flatMap(([type, liste]) => [
    creer('h4', { texte: texte(ZONE, `ressources.famille.${type}`) }),
    creer('div.volet-grille', {}, liste.map(ligneDuVolet)),
  ]));
}

function voletDesRessources() {
  const volet = creer('div.volet-ressources', { hidden: true });
  const fleche = creer('button.volet-fleche', { type: 'button', 'aria-label': texte(ZONE, 'ressources.tout'), texte: texte(ZONE, 'ressources.ouvrir') });
  const montrer = (oui) => {
    volet.hidden = !oui;
    fleche.textContent = texte(ZONE, oui ? 'ressources.refermer' : 'ressources.ouvrir');
    fleche.setAttribute('aria-label', texte(ZONE, oui ? 'ressources.fermer' : 'ressources.tout'));
    if (oui) remplirLeVolet(volet);
  };
  surTap(fleche, () => montrer(volet.hidden));
  surTap(volet, () => montrer(false));
  ecouter('ressource_changee', () => { if (!volet.hidden) remplirLeVolet(volet); });
  apresLaSynchro(['socle/economie'], () => { if (!volet.hidden) remplirLeVolet(volet); });
  return { fleche, volet };
}

function barreDuHaut() {
  const ressources = creer('div.barre-ressources');
  const icone = creer('img.moment-icone', { alt: '' });
  const temps = creer('span.moment-temps');
  const { fleche, volet } = voletDesRessources();
  const { avant, apres } = ressourcesFixes();
  const fixe = (id) => {
    const c = compteur(ficheRessource(id));
    c.boite.classList.add('compteur-fixe');
    return c;
  };
  const fixesAvant = avant.map(fixe);
  const fixesApres = apres.map(fixe);
  const barre = creer('div.barre-haut', {}, [
    ...fixesAvant.map((c) => c.boite), ressources, ...fixesApres.map((c) => c.boite), compteurDesHabitants(),
    creer('span.moment', {}, [icone, temps]), fleche, volet,
  ]);
  suivreLesRessources(ressources, [...fixesAvant, ...fixesApres]);
  mettreAJourLeMoment(icone, temps);
  setInterval(() => mettreAJourLeMoment(icone, temps), reglages().rafraichissementMs);
  return barre;
}

// Ce que montre le bandeau : l'icône de l'objectif (celle de son bâtiment ou de sa ressource), sa phrase, sa barre
// (« 1 / 2 »), sa récompense en icônes, et la note du grand-père quand elle est ouverte. Réduit, il ne reste que la
// pastille : la même icône et la même barre, en petit.
function remplirLeCarnet(corps, boutonMontrer, pastille) {
  const objectif = objectifEnCours();
  const lignes = objectif
    ? [
      creer('span.carnet-objectif', { texte: objectif.texte }),
      creer('span.carnet-suivi', {}, [barreDeProgression(objectif.avancee, objectif.cible), lotEnIcones(objectif.recompense)]),
      noteOuverte ? creer('span.carnet-note', { texte: objectif.note }) : null,
    ]
    : [creer('span.carnet-objectif', { texte: texte(ZONE, 'carnet.vide') })];
  const icone = () => creer('img.carnet-icone', { src: adresse(objectif?.icone ?? lireDonnees('socle/progression').carnets.icone), alt: texte('socle/progression', 'carnet.titre') });
  corps.replaceChildren(icone(), creer('span.carnet-lignes', {}, lignes));
  const barre = objectif ? [barreDeProgression(objectif.avancee, objectif.cible)] : [];
  pastille.replaceChildren(icone(), ...barre, creer('span.carnet-signe', { texte: texte(ZONE, 'carnet.plus') }));
  boutonMontrer.hidden = !objectif?.montrer;
}

// Bandeau réduit ou ouvert : un choix de cet appareil (localStorage), pas de la partie. Ouvert par défaut.
const CLE_CARNET_REDUIT = 'jeu-du-royaume.carnet-reduit';

function carnetReduitIci() {
  try {
    return window.localStorage.getItem(CLE_CARNET_REDUIT) === '1';
  } catch {
    return false;
  }
}

function retenirLeCarnetReduit(oui) {
  try {
    if (oui) window.localStorage.setItem(CLE_CARNET_REDUIT, '1');
    else window.localStorage.removeItem(CLE_CARNET_REDUIT);
  } catch { /* stockage refusé : le choix vaut jusqu'au rechargement */ }
}

// Le bandeau de l'objectif : un tap dessus ouvre ou ferme la note du grand-père ; « Montrer » conduit à sa cible
// (la caméra glisse vers le bâtiment et un halo l'entoure, ou la bonne fenêtre s'ouvre : socle/progression).
// « − » le réduit en une pastille (icône et barre) ; un tap sur la pastille le rouvre.
function boutonDuCarnet() {
  const corps = creer('button.carnet-corps', { type: 'button' });
  const boutonMontrer = creer('button.bouton.carnet-montrer', { type: 'button', texte: texte(ZONE, 'carnet.montrer') });
  const boutonReduire = creer('button.carnet-reduire', { type: 'button', 'aria-label': texte(ZONE, 'carnet.reduire') }, [
    creer('span.carnet-signe', { texte: texte(ZONE, 'carnet.moins') }),
  ]);
  const pastille = creer('button.carnet-pastille', { type: 'button', 'aria-label': texte(ZONE, 'carnet.ouvrir') });
  const bandeau = creer('div.carnet', {}, [corps, boutonMontrer, boutonReduire, pastille]);
  const remplir = () => remplirLeCarnet(corps, boutonMontrer, pastille);
  const reduire = (oui) => {
    bandeau.classList.toggle('carnet-reduit', oui);
    retenirLeCarnetReduit(oui);
  };
  surTap(corps, () => { noteOuverte = !noteOuverte; remplir(); });
  surTap(boutonMontrer, () => montrer(objectifEnCours()?.montrer));
  surTap(boutonReduire, () => reduire(true));
  surTap(pastille, () => reduire(false));
  bandeau.classList.toggle('carnet-reduit', carnetReduitIci());
  remplir();
  for (const nom of evenementsDuCarnet()) {
    ecouter(nom, () => {
      if (nom === 'objectif_atteint') noteOuverte = true;
      remplir();
    });
  }
  apresLaSynchro(['socle/progression'], remplir);
  // La récompense d'un objectif atteint s'envole depuis la récompense affichée dans le bandeau (ou depuis la pastille).
  declarerOrigineDeLaRecompense(() => {
    const lot = bandeau.querySelector('.carnet-corps .lot');
    const cadre = (lot?.getClientRects().length ? lot : bandeau).getBoundingClientRect();
    return bandeau.isConnected && cadre.width > 0 ? { x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 } : null;
  });
  return bandeau;
}

// Le bouton Aide : petit, rond, le portrait du mentor. Un tap : le mentor dit la chose la plus utile à faire
// maintenant (socle/progression) ; pendant le tutoriel, il rappelle l'étape en cours.
function boutonDAide() {
  const { nom, portrait } = mentor();
  const bouton = creer('button.aide-bouton', { type: 'button', 'aria-label': texte(ZONE, 'aide.bouton', { nom }) }, [
    creer('img.aide-portrait', { src: adresse(portrait), alt: '' }),
  ]);
  surTap(bouton, ouvrirLAide);
  return placeDansLaBarre('aide', bouton);
}

// Pendant que le tutoriel guide le joueur, l'écran le sait (classe tutoriel-en-cours) : le bandeau de l'objectif attend.
function suivreLeTutoriel(ecran) {
  const mettreAJour = () => ecran.classList.toggle('tutoriel-en-cours', tutorielGuide());
  for (const nom of ['partie_chargee', 'tutoriel_commence', 'tutoriel_etape', 'tutoriel_termine']) ecouter(nom, mettreAJour);
  apresLaSynchro(['socle/progression'], mettreAJour);
  mettreAJour();
}

// Ville : ferme les panneaux et revient à la carte ; si elle montrait ses environs, la caméra revient sur la ville.
function retourALaVille() {
  while (panneauOuvert()) fermerPanneau();
  ouvrirVueVille();
  fermerCarteDuMonde();
}

// Quêtes : le panneau des quêtes et de la route du royaume (socle/progression), par-dessus la ville.
function ouvrirLesQuetes() {
  while (panneauOuvert()) fermerPanneau();
  ouvrirPanneau(PANNEAU_DES_QUETES);
}

// Carte (V1, mission Paulin 6) : panneaux fermés, la vue recule jusqu'au monde (ouvrirLeMonde de R5).
function ouvrirLaCarte() {
  while (panneauOuvert()) fermerPanneau();
  ouvrirLeMonde();
}

// Le bouton Carte reste caché tant que le tutoriel ne l'a pas dévoilé (estDevoile('carte'), socle/progression).
function suivreLeDevoilement(bouton) {
  const mettreAJour = () => { bouton.hidden = !estDevoile('carte'); };
  for (const evenement of ['systeme_devoile', 'partie_chargee', 'etat_synchronise']) ecouter(evenement, mettreAJour);
  mettreAJour();
}

const ACTIONS_DU_BAS = { ville: retourALaVille, heros: ouvrirLEquipe, carte: ouvrirLaCarte, quetes: ouvrirLesQuetes };

// Ce qui attend d'être réclamé dans le panneau des quêtes.
function recompensesEnAttente() {
  return paliersPrets() + quetesPretes() + succesPrets() + (calendrierPret() ? 1 : 0);
}

// La pastille du bouton Quêtes : le nombre de récompenses qui attendent.
function suivreLesRecompenses(bouton) {
  const pastille = creer('span.pastille');
  bouton.append(pastille);
  const mettreAJour = () => {
    const prets = recompensesEnAttente();
    pastille.textContent = String(prets);
    pastille.hidden = prets === 0;
  };
  mettreAJour();
  setInterval(mettreAJour, reglages().rafraichissementMs);
}

function boutonDuBas({ id, disponible }) {
  const icone = imageDe(`icone-onglet-${id}`);
  const bouton = creer(`button.bouton-bas${disponible ? '' : '.bientot'}`, { type: 'button', 'data-bouton': id }, [
    icone ? creer('img.bouton-bas-icone', { src: adresse(icone), alt: '' }) : null,
    creer('span.bouton-bas-nom', { texte: texte(ZONE, `bas.${id}`) }),
  ]);
  const action = disponible ? ACTIONS_DU_BAS[id] : null;
  surTap(bouton, action || (() => afficherMessage(ZONE, 'bas.bientot')));
  if (id === 'quetes' && disponible) suivreLesRecompenses(bouton);
  if (id === 'carte') suivreLeDevoilement(bouton);
  return bouton;
}

function barreDuBas() {
  return creer('nav.barre-bas', {}, reglages().boutonsDuBas.map(boutonDuBas));
}

// À appeler une fois, au démarrage, avant les autres panneaux.
export function afficherBarres() {
  const ecran = document.getElementById('interface');
  ecran.append(blasonDuJoueur(), barreDuHaut(), boutonDuCarnet());
  boutonDAide();
  poserLeBoutonDesChantiers();
  poserLeBoutonDesRoyaumes();
  ecran.append(barreDuBas());
  suivreLeTutoriel(ecran);
  ecouter('interieur_ouvert', () => ecran.classList.add('dans-un-interieur'));
  ecouter('interieur_ferme', () => ecran.classList.remove('dans-un-interieur'));
}
