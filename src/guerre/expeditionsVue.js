// Le panneau de la porte des expéditions, devenu celui des routes (V1, mission A7) : le revenu des routes, chaque route et
// son prochain niveau, le coffre d'exploration, les étapes de la carte (camp, donjon, ruine) et l'équipe (1 à 4).
// Ouvert par le bouton « Expéditions » de la fiche de la porte.

import { ecouter, texte } from '../socle/noyau/noyau.js';
import { creer, declarerPanneau, fermerPanneau, ouvrirPanneau, surTap } from '../socle/interface/interface.js';
import { ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { ZONE, donnees } from './etat.js';
import { declarerAction } from './batiments.js';
import { niveauQuiDebloque } from '../ville/ville.js';
import { membre } from './heros.js';
import {
  contenuDuCoffre, etapeNumero, etapesDeLaCarte, forceDeLEquipe, fouillerLaRuine, membresLibres, membresOccupes, ouvrirLeCoffre,
  raisonDeNePasFouiller, texteDuLot,
} from './expeditions.js';
import {
  etatDuNiveau, ficheDuNiveau, jouerLeNiveau, joursCumules, nomDeLaRoute, passerLeNiveau, raisonDeNePasJouer, revenuAToucher, revenuDesRoutes,
  routes, toucherLesRoutes,
} from './routes.js';
import { raisonDeNePasAttaquer } from './combat.js';
import { imageDuPosteDeRoute } from './images.js';
import { ouvrirLeCombat } from './combatVue.js';
import { croissanceDuCamp, ennemisDuCamp } from './camps.js';
import { raisonDeNePasEntrer } from './donjons.js';
import { descenteAReprendre, ouvrirLeDonjon, porteDeLaTour } from './donjonVue.js';
import { listeDesVilles, villeOuverte } from './villes.js';
import { ouvrirLesVilles } from './villesVue.js';
import { suivreLEtatRecu, texteDeLOccupation } from './commun.js';
import { blessureDe, herosBlesses } from './blessures.js';

export const PANNEAU_DES_EXPEDITIONS = 'expeditions';
const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['route_montee', 'route_reprise', 'etape_franchie', 'coffre_ouvert', 'heros_recrute', 'bete_adoptee', 'batiment_ameliore', 'combat_oublie'];
const RAFRAICHISSEMENT_MS = 1000;
const ANCIENNE_IMAGE = 'assets/socle/rendu/carte/poteau-de-la-carte.webp';

// Le choix en cours (gardé tant que le jeu est ouvert).
const choix = { etape: null, uids: [] };

const SECONDAIRES = new Set(['expe-action']);

function bouton(classe, cle, variables, action, signal, rafraichir, desactive = false) {
  // V4-J6 : doré pour le geste principal et pour ce qui est prêt à prendre ; parchemin pour le reste.
  const sorte = SECONDAIRES.has(classe) ? '.secondaire' : '';
  const element = creer(`button.bouton${sorte}.fenetre-bouton.${classe}`, { type: 'button', texte: texte(ZONE, cle, variables), disabled: desactive });
  surTap(element, () => { action(); rafraichir(); }, signal);
  return element;
}

function blocDuCoffre(rafraichir, signal) {
  const lot = contenuDuCoffre();
  if (!Object.keys(lot).length) return null;
  return creer('div.expe-bloc', {}, [
    creer('h3.expe-titre', { texte: texte(ZONE, 'expe.coffre') }),
    creer('p.guerre-detail', { texte: texteDuLot(lot) }),
    bouton('expe-prendre', 'expe.coffre.ouvrir', {}, ouvrirLeCoffre, signal, rafraichir),
  ]);
}

// ----- Les routes -----

function texteDuRevenu() {
  const lot = revenuDesRoutes();
  return Object.keys(lot).length ? texte(ZONE, 'route.revenu', { lot: texteDuLot(lot) }) : texte(ZONE, 'route.revenu.aucun');
}

// Le revenu par jour et, en attendant R6 (touché à la connexion), le bouton « Toucher ».
function blocDuRevenu(rafraichir, signal) {
  const lot = revenuAToucher();
  const vide = !Object.keys(lot).length;
  return creer('div.expe-bloc', {}, [
    creer('p.guerre-detail', { 'data-revenu': '', texte: texteDuRevenu() }),
    vide ? null : creer('p.guerre-detail', { texte: texte(ZONE, 'route.a_toucher', { lot: texteDuLot(lot), jours: joursCumules().toFixed(1) }) }),
    vide ? null : bouton('expe-prendre', 'route.toucher', {}, toucherLesRoutes, signal, rafraichir),
  ].filter(Boolean));
}

function apresLeCombat() {
  ouvrirSceneDeCombat({ apres: () => ouvrirPanneau(PANNEAU_DES_EXPEDITIONS) });
}

function jouer(id, niveau) {
  if (!jouerLeNiveau(id, niveau, choix.uids)) return;
  fermerPanneau();
  apresLeCombat();
}

function passer(id, niveau) {
  const resultat = passerLeNiveau(id, niveau, choix.uids);
  if (resultat && !resultat.issue) { fermerPanneau(); apresLeCombat(); }
}

function ligneDeRoute(route, rafraichir, signal) {
  const prochain = route.niveau + 1;
  const ouvert = prochain <= route.niveauMax && etatDuNiveau(route.id, prochain) === 'ouvert';
  const fiche = ouvert ? ficheDuNiveau(route.id, prochain) : null;
  const etat = route.reprise ? texte(ZONE, 'route.reprise.court') : '';
  const lignes = [
    creer('span.guerre-nom', { texte: `${nomDeLaRoute(route.id)} · ${texte(ZONE, 'route.niveau', { n: route.niveau, max: route.niveauMax })} ${etat}`.trim() }),
    fiche ? creer('span.guerre-detail', { texte: texte(ZONE, 'route.prochain', { n: prochain, force: fiche.force, equipe: forceDeLEquipe(choix.uids) }) }) : null,
    !ouvert && route.niveau < route.niveauMax ? creer('span.guerre-detail', { texte: texte(ZONE, 'route.fermee') }) : null,
  ].filter(Boolean);
  const actions = [];
  if (fiche) {
    const element = bouton('expe-attaquer', route.reprise ? 'route.reprendre' : 'route.jouer', { n: prochain }, () => jouer(route.id, prochain), signal, () => {}, Boolean(raisonDeNePasJouer(route.id, prochain, choix.uids)));
    element.dataset.route = route.id;
    actions.push(element);
  }
  if (route.niveau > 0) {
    actions.push(bouton('expe-action', 'route.passer', { n: route.niveau }, () => passer(route.id, route.niveau), signal, rafraichir, Boolean(raisonDeNePasJouer(route.id, route.niveau, choix.uids))));
  }
  const image = creer('img.route-image', { src: new URL(imageDuPosteDeRoute(route.reprise, ANCIENNE_IMAGE), RACINE_DU_DEPOT).href, alt: '' });
  return creer('li.fenetre-carte.expe-ligne.route-ligne', {}, [image, creer('div.route-lignes', {}, [...lignes, ...actions])]);
}

function blocDesRoutes(rafraichir, signal) {
  return creer('div.expe-bloc', {}, [
    creer('h3.expe-titre', { texte: texte(ZONE, 'route.titre') }),
    creer('ol.guerre-liste', {}, routes().map((route) => ligneDeRoute(route, rafraichir, signal))),
  ]);
}

// ----- Les étapes de la carte -----

function choixDEtape(rafraichir, signal) {
  const ouvertes = etapesDeLaCarte().filter((e) => e.etat !== 'fermee');
  if (!ouvertes.some((e) => e.numero === choix.etape)) choix.etape = ouvertes[ouvertes.length - 1].numero;
  return creer('div.expe-choix', {}, ouvertes.map((e) => {
    const element = creer(`button.fenetre-carte.expe-pastille${e.numero === choix.etape ? '.actif.choisie' : ''}`, { type: 'button', texte: texte(ZONE, 'expe.etape', { n: e.numero, type: texte(ZONE, `type.${e.type}`), nom: e.nom }) });
    surTap(element, () => { choix.etape = e.numero; rafraichir(); }, signal);
    return element;
  }));
}

// Pourquoi les boutons sont grisés tant que l'équipe est vide (E19, E20) : la choisir, attendre un héros blessé, ou que
// les membres occupés (donjon, siège, combat) reviennent.
function raisonDeLEquipeVide(libres) {
  if (choix.uids.length) return null;
  const repos = herosBlesses().map(blessureDe).filter((s) => s > 0);
  if (!libres.size && repos.length) return texte(ZONE, 'expe.grise.blesses', { s: Math.min(...repos) });
  if (libres.size) return texte(ZONE, 'expe.grise.equipe');
  return membresOccupes().size ? texte(ZONE, 'expe.grise.occupes') : null;
}

function choixDEquipe(rafraichir, signal) {
  const occupes = membresOccupes();
  const libres = new Set(membresLibres());
  choix.uids = choix.uids.filter((uid) => libres.has(uid));
  const max = donnees().expeditions.membresMax;
  const tous = [...occupes, ...libres];
  const raison = raisonDeLEquipeVide(libres);
  return creer('div.expe-bloc', {}, [
    creer('p.guerre-detail', { texte: texte(ZONE, 'expe.equipe', { n: choix.uids.length, max }) }),
    raison ? creer('p.guerre-detail.expe-raison', { texte: raison }) : null,
    creer('div.expe-choix', {}, tous.map((uid) => {
      const m = membre(uid);
      const pris = choix.uids.includes(uid);
      const element = creer(`button.fenetre-carte.expe-membre${pris ? '.actif.choisie' : ''}`, { type: 'button', disabled: !libres.has(uid) }, [
        creer('img.expe-portrait', { src: new URL(m.portrait ?? m.image, RACINE_DU_DEPOT).href, alt: '' }),
        creer('span', { texte: m.nom }),
        creer('span.guerre-detail', { texte: libres.has(uid) ? texte(ZONE, 'expe.libre') : texteDeLOccupation(uid) }),
      ]);
      surTap(element, () => {
        choix.uids = pris ? choix.uids.filter((u) => u !== uid) : [...choix.uids, uid].slice(0, max);
        rafraichir();
      }, signal);
      return element;
    })),
  ].filter(Boolean));
}

// Pour un camp : ce qui l'occupe, et le bouton pour l'attaquer avec l'équipe choisie (un camp se franchit en l'attaquant).
function blocDuCamp() {
  const camp = etapeNumero(choix.etape ?? 1);
  if (camp?.etages) return [creer('p.guerre-detail', { texte: texte(ZONE, 'donjon.etages', { n: camp.etages.length }) })];
  if (!camp?.ennemis) return [];
  const liste = ennemisDuCamp(camp.numero).map(({ id, nombre }) => `${nombre} × ${texte(ZONE, `ennemi.${id}.nom`)}`).join(', ');
  const croissance = croissanceDuCamp(camp.numero);
  const grossi = croissance ? creer('p.guerre-detail', { texte: texte(ZONE, 'camp.grossi', { n: Math.round(100 * croissance * donnees().camps.parCroissance) }) }) : null;
  return [creer('p.guerre-detail', { texte: texte(ZONE, 'combat.camp', { liste }) }), grossi, creer('p.guerre-detail', { texte: texte(ZONE, 'expe.camp.note') })].filter(Boolean);
}

function boutonDuDonjon(signal) {
  const donjon = etapeNumero(choix.etape ?? 1);
  if (!donjon?.etages) return null;
  const reprendre = descenteAReprendre(choix.etape);
  const raison = reprendre ? null : raisonDeNePasEntrer(choix.etape, choix.uids);
  const libelle = reprendre ? texte(ZONE, 'donjon.reprendre') : raison === 'manoir' ? texte(ZONE, 'donjon.manoir', { n: niveauQuiDebloque('donjons') }) : texte(ZONE, 'donjon.entrer');
  const element = creer('button.bouton.fenetre-bouton.expe-attaquer', { type: 'button', texte: libelle, disabled: Boolean(raison) });
  surTap(element, () => { const uids = [...choix.uids]; choix.uids = []; ouvrirLeDonjon(choix.etape, uids); }, signal);
  return element;
}

function boutonDAttaque(signal) {
  if (!etapeNumero(choix.etape ?? 1)?.ennemis) return null;
  const raison = raisonDeNePasAttaquer(choix.etape, choix.uids);
  const element = creer('button.bouton.fenetre-bouton.expe-attaquer', { type: 'button', texte: texte(ZONE, 'combat.attaquer'), disabled: Boolean(raison) });
  surTap(element, () => { const uids = [...choix.uids]; choix.uids = []; ouvrirLeCombat(choix.etape, uids); }, signal);
  return element;
}

// Une ruine se fouille tout de suite, si l'équipe est assez forte.
function boutonDeFouille(signal, rafraichir) {
  const ruine = etapeNumero(choix.etape ?? 1);
  if (ruine?.type !== 'ruine') return null;
  const ligne = creer('p.guerre-detail', { texte: texte(ZONE, 'expe.force', { equipe: forceDeLEquipe(choix.uids), etape: ruine.force }) });
  return [ligne, bouton('expe-partir', 'expe.fouiller', {}, () => fouillerLaRuine(choix.etape, choix.uids), signal, rafraichir, Boolean(raisonDeNePasFouiller(choix.etape, choix.uids)))];
}

function blocDeLEtape(rafraichir, signal) {
  if (etapesDeLaCarte().every((e) => e.etat === 'franchie')) return null;
  return creer('div.expe-bloc', {}, [
    creer('h3.expe-titre', { texte: texte(ZONE, 'expe.carte') }),
    choixDEtape(rafraichir, signal),
    ...blocDuCamp(),
    boutonDAttaque(signal),
    boutonDuDonjon(signal),
    ...(boutonDeFouille(signal, rafraichir) || []),
  ].filter(Boolean));
}

function remplir(contenu, rafraichir, signal) {
  const villes = listeDesVilles().some((ville) => villeOuverte(ville.id)) ? bouton('expe-action', 'expe.villes', {}, ouvrirLesVilles, signal, () => {}) : null;
  const equipe = membresLibres().length || membresOccupes().size ? choixDEquipe(rafraichir, signal) : creer('p.fenetre-vide.guerre-vide', { texte: texte(ZONE, 'expe.aucun') });
  contenu.replaceChildren(...[
    villes,
    blocDuRevenu(rafraichir, signal),
    equipe,
    blocDesRoutes(rafraichir, signal),
    blocDuCoffre(rafraichir, signal),
    blocDeLEtape(rafraichir, signal),
    porteDeLaTour(signal),
  ].filter(Boolean));
}

// parametres.numero : l'étape touchée sur la carte (phase 7, mission Romain 3), choisie d'avance si elle est ouverte.
function monter(parametres, signal) {
  if (parametres?.numero) choix.etape = parametres.numero;
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
  const contenu = creer('div.guerre-contenu');
  const rafraichir = () => remplir(contenu, rafraichir, signal);
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  signal.addEventListener('abort', suivreLEtatRecu(rafraichir, { avecLeStock: false }));
  // Le revenu cumulé avance avec l'horloge : on le redessine chaque seconde s'il a changé.
  let dernier = JSON.stringify(revenuAToucher());
  const minuterie = setInterval(() => {
    const maintenant = JSON.stringify(revenuAToucher());
    if (maintenant !== dernier) { dernier = maintenant; rafraichir(); }
  }, RAFRAICHISSEMENT_MS);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  rafraichir();
  return creer('section.guerre-panneau', {}, [creer('h2.guerre-titre.fenetre-titre', { texte: texte(ZONE, 'expe.titre') }), contenu]);
}

export function brancherLaVueDesExpeditions() {
  declarerPanneau(PANNEAU_DES_EXPEDITIONS, monter);
  declarerAction('porte_des_expeditions', { id: 'expeditions', auTap: () => ouvrirPanneau(PANNEAU_DES_EXPEDITIONS) });
}
