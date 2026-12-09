// La fenêtre de la tour sans fin (V3, mission JA5) : le record, la récompense du jour, le prochain palier ; sans course,
// l'équipe à choisir ; pendant une course, l'étage (faction, ennemis, force), la vie de l'équipe, les bonus pris, puis
// les trois cartes de bonus après un étage gagné. Le combat d'un étage se joue dans la scène de combat (décor de donjon)
// et la fenêtre se rouvre après Continuer. La porte est une ligne de la fenêtre des expéditions (donjonVue.js).

import { ecouter, texte } from '../socle/noyau/noyau.js';
import { creer, declarerPanneau, fermerPanneau, ouvrirPanneau, panneauOuvert, surTap } from '../socle/interface/interface.js';
import { ouvrirSceneDeCombat } from '../socle/rendu/rendu.js';
import { niveauQuiDebloque } from '../ville/ville.js';
import { ZONE, donnees } from './etat.js';
import { membre } from './heros.js';
import { membresLibres } from './expeditions.js';
import { fuir, oublierLeCombat } from './combat.js';
import { nomDeLaFaction } from './factions.js';
import {
  choisirLeBonusDeLaTour, combattreLEtageDeLaTour, contenuDuPalier, courseEnCours, derniereNouvelle, entrerDansLaTour, etageACombattre,
  ficheDuBonusDeLaTour, finirLaCourse, oublierLaNouvelle, prochainPalier, raisonDeNePasCombattre, raisonDeNePasEntrerDansLaTour,
  reclamerLaRecompenseDuJour, recompenseDuJour, recordDeLaTour, tourOuverte,
} from './tour.js';

export const PANNEAU_DE_LA_TOUR = 'tour';
const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);
const EVENEMENTS = ['combat_oublie', 'tour_etage_gagne', 'heros_recrute', 'bete_adoptee', 'etat_synchronise'];
const POUR_CENT = 100;

// L'équipe choisie avant d'entrer (gardée tant que le jeu est ouvert).
const choix = { uids: [] };

const SECONDAIRES = new Set(['tour-finir']);

function bouton(classe, cle, variables, action, signal, rafraichir, desactive = false) {
  // V4-J6 : doré pour le geste principal et pour ce qui est prêt à prendre ; parchemin pour le reste.
  const sorte = SECONDAIRES.has(classe) ? '.secondaire' : '';
  const element = creer(`button.bouton${sorte}.fenetre-bouton.${classe}`, { type: 'button', texte: texte(ZONE, cle, variables), disabled: desactive });
  surTap(element, () => { action(); rafraichir(); }, signal);
  return element;
}

const detail = (cle, variables) => creer('p.guerre-detail', { texte: texte(ZONE, cle, variables) });

function texteDuBonus(id) {
  return texte(ZONE, ficheDuBonusDeLaTour(id)?.texte || `bonus.${id}.texte`);
}

// ----- Le haut : record, jour, palier -----

function blocDuRecord(rafraichir, signal) {
  const recompense = recompenseDuJour();
  const palier = prochainPalier();
  const { gemmes, coffre } = contenuDuPalier(palier);
  const coffreEnPlus = coffre ? texte(ZONE, 'tour.palier.coffre', { rarete: texte(ZONE, `tour.rarete.${coffre}`) }) : '';
  const jour = recompense
    ? [detail('tour.jour', recompense), bouton('tour-reclamer', 'tour.reclamer', {}, reclamerLaRecompenseDuJour, signal, rafraichir)]
    : [detail(recordDeLaTour() ? 'tour.jour.fait' : 'tour.jour.aucun')];
  return creer('div.expe-bloc.tour-record', {}, [
    creer('p.tour-chiffre', { texte: texte(ZONE, 'tour.record', { n: recordDeLaTour() }) }),
    detail('tour.palier', { n: palier, gemmes, coffre: coffreEnPlus }),
    ...jour,
  ]);
}

// ----- Sans course : l'équipe, puis Entrer -----

function choixDEquipe(rafraichir, signal) {
  const libres = membresLibres();
  choix.uids = choix.uids.filter((uid) => libres.includes(uid));
  const max = donnees().expeditions.membresMax;
  return creer('div.expe-choix', {}, libres.map((uid) => {
    const m = membre(uid);
    const pris = choix.uids.includes(uid);
    const element = creer(`button.fenetre-carte.expe-membre${pris ? '.actif.choisie' : ''}`, { type: 'button' }, [
      creer('img.expe-portrait', { src: new URL(m.portrait ?? m.image, RACINE_DU_DEPOT).href, alt: '' }),
      creer('span', { texte: m.nom }),
      creer('span.guerre-detail', { texte: texte(ZONE, 'tour.niveau', { n: m.niveau }) }),
    ]);
    surTap(element, () => {
      choix.uids = pris ? choix.uids.filter((u) => u !== uid) : [...choix.uids, uid].slice(0, max);
      rafraichir();
    }, signal);
    return element;
  }));
}

function blocDEntree(rafraichir, signal) {
  const raison = raisonDeNePasEntrerDansLaTour(choix.uids);
  const max = donnees().expeditions.membresMax;
  const entrer = () => { const uids = [...choix.uids]; choix.uids = []; entrerDansLaTour(uids); };
  const explication = raison && raison !== 'equipe' ? detail(`tour.raison.${raison}`, { n: niveauQuiDebloque(donnees().tour.ouvreAvec), max }) : null;
  return creer('div.expe-bloc', {}, [
    detail('tour.equipe', { n: choix.uids.length, max }),
    membresLibres().length ? choixDEquipe(rafraichir, signal) : creer('p.fenetre-vide.guerre-vide', { texte: texte(ZONE, 'expe.aucun') }),
    explication,
    bouton('expe-attaquer', 'tour.entrer', {}, entrer, signal, rafraichir, Boolean(raison)),
  ].filter(Boolean));
}

// ----- Pendant une course -----

function ligneDeLEquipe(course) {
  return course.uids.filter((uid) => membre(uid)).map((uid) => texte(ZONE, 'tour.vie', { nom: membre(uid).nom, n: Math.round(POUR_CENT * (course.vies[uid] ?? 1)) })).join(' · ');
}

function ligneDesBonus(course) {
  if (!course.bonus.length) return detail('tour.bonus.aucun');
  return detail('tour.bonus.pris', { liste: course.bonus.map((id) => texte(ZONE, `bonus.${id}.nom`)).join(', ') });
}

// Toutes les fenêtres se ferment (la tour et, dessous, les expéditions) : le combat prend l'écran.
function combattre() {
  while (panneauOuvert()) fermerPanneau();
  if (!combattreLEtageDeLaTour()) return;
  if (ouvrirSceneDeCombat({ apres: () => ouvrirPanneau(PANNEAU_DE_LA_TOUR) })) return;
  // La scène n'a pas pu s'ouvrir : le combat commencé ne doit pas bloquer les suivants (la course s'arrête, sans perte).
  fuir();
  oublierLeCombat();
}

function blocDeLaSalle(course, rafraichir, signal) {
  const etage = etageACombattre();
  const liste = etage.ennemis.map(({ id, nombre }) => `${nombre} × ${texte(ZONE, `ennemi.${id}.nom`)}`).join(', ');
  const raison = raisonDeNePasCombattre();
  return creer('div.expe-bloc', {}, [
    creer('h3.expe-titre', { texte: texte(ZONE, etage.boss ? 'tour.etage.boss' : 'tour.etage', { n: etage.numero, faction: nomDeLaFaction(etage.faction) }) }),
    detail('tour.ennemis', { liste }),
    detail('tour.force', { n: Math.round(POUR_CENT * etage.force) }),
    detail('tour.equipe.vie', { liste: ligneDeLEquipe(course) }),
    ligneDesBonus(course),
    raison && raison !== 'course' ? detail(`tour.raison.${raison}`, { max: donnees().expeditions.membresMax }) : null,
    creer('div.tour-boutons', {}, [
      bouton('expe-attaquer', 'tour.combattre', {}, combattre, signal, rafraichir, Boolean(raison)),
      bouton('tour-finir', 'tour.abandonner', {}, finirLaCourse, signal, rafraichir),
    ]),
  ].filter(Boolean));
}

function carteDuBonus(id, rafraichir, signal) {
  const fiche = ficheDuBonusDeLaTour(id);
  const carte = creer(`button.fenetre-carte.fenetre-rarete.tour-carte.tour-${fiche.rarete}`, { type: 'button', style: `--rarete: ${donnees().raretes[fiche.rarete]?.couleur}` }, [
    creer('span.tour-carte-rarete', { texte: texte(ZONE, `tour.rarete.${fiche.rarete}`) }),
    creer('span.tour-carte-nom', { texte: texte(ZONE, `bonus.${id}.nom`) }),
    creer('span.tour-carte-texte', { texte: texteDuBonus(id) }),
  ]);
  surTap(carte, () => { choisirLeBonusDeLaTour(id); rafraichir(); }, signal);
  return carte;
}

function blocDuChoix(course, rafraichir, signal) {
  return creer('div.expe-bloc', {}, [
    creer('h3.expe-titre', { texte: texte(ZONE, 'tour.choisir', { n: course.etage }) }),
    detail('tour.equipe.vie', { liste: ligneDeLEquipe(course) }),
    creer('div.tour-cartes', {}, course.propositions.map((id) => carteDuBonus(id, rafraichir, signal))),
  ]);
}

function blocDeLaNouvelle() {
  const fait = derniereNouvelle();
  if (!fait) return null;
  return creer(`p.fenetre-carte.tour-nouvelle.tour-${fait.sorte}`, { texte: texte(ZONE, `tour.${fait.sorte}`, { n: fait.etage }) });
}

function remplir(contenu, rafraichir, signal) {
  const course = courseEnCours();
  let corps;
  if (!tourOuverte()) corps = detail('tour.raison.ferme', { n: niveauQuiDebloque(donnees().tour.ouvreAvec) });
  else if (!course) corps = blocDEntree(rafraichir, signal);
  else if (course.phase === 'choix') corps = blocDuChoix(course, rafraichir, signal);
  else corps = blocDeLaSalle(course, rafraichir, signal);
  contenu.replaceChildren(...[blocDeLaNouvelle(), blocDuRecord(rafraichir, signal), corps].filter(Boolean));
}

function monter(parametres, signal) {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
  const contenu = creer('div.guerre-contenu');
  const rafraichir = () => remplir(contenu, rafraichir, signal);
  for (const nom of EVENEMENTS) signal.addEventListener('abort', ecouter(nom, rafraichir));
  // La nouvelle (fin de course, second souffle) se lit une fois : elle s'efface quand la fenêtre se ferme.
  signal.addEventListener('abort', oublierLaNouvelle);
  rafraichir();
  return creer('section.guerre-panneau.tour-panneau', {}, [creer('h2.guerre-titre.fenetre-titre', { texte: texte(ZONE, 'tour.titre') }), contenu]);
}

// La ligne de la porte, dans la fenêtre des expéditions : le record et le bouton qui ouvre la tour (rien tant qu'elle est
// fermée).
export function porteDeLaTour(signal) {
  if (!tourOuverte()) return null;
  const element = creer('button.bouton.fenetre-bouton.expe-action', { type: 'button', texte: texte(ZONE, 'tour.monter') });
  surTap(element, () => ouvrirPanneau(PANNEAU_DE_LA_TOUR), signal);
  return creer('div.expe-bloc.tour-porte', {}, [
    creer('h3.expe-titre', { texte: texte(ZONE, 'tour.titre') }),
    detail(courseEnCours() ? 'tour.porte.course' : 'tour.porte', { n: recordDeLaTour(), etage: (courseEnCours()?.etage ?? 0) + 1 }),
    element,
  ]);
}

export function brancherLaVueDeLaTour() {
  declarerPanneau(PANNEAU_DE_LA_TOUR, monter);
}
