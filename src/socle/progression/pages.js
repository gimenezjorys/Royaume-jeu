// Les pages du journal du grand-père (V1, mission Jorys B3) : 17 pages, une par village libéré (12), une par place
// forte (4) et une pour la capitale. Chaque page donne une phrase d'histoire et un petit bonus pour toujours (data/socle/
// progression, clé pages : { id, acte, lieu, bonus }). Les phrases sont page.<id> de textes.fr.json.
// Une page se gagne quand une ville ennemie tombe (ville_prise) ou qu'un village est libéré (village_libere, V1.3).
// Un village donne la prochaine page de sa contrée, une seule fois.
// État : etat.socle.progression.pages = { trouvees, villages, aMontrer } : ids des pages trouvées, village libéré → sa
// page, pages dont la fenêtre n'est pas encore passée. Une ancienne partie reçoit au chargement les pages de ses places
// fortes déjà tombées et de leurs villages, sans fenêtre (rattrapage, rien ne se reverse).

import { declarerBonusDePlafond, declarerFacteurDeProduction } from '../economie/economie.js';
import { declarerFacteurDeGuerre } from '../../guerre/guerre.js';
import { ecouter, emettre, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { listeDesActes } from './actes.js';

const ZONE = 'socle/progression';

export function pagesNeuves() {
  return { trouvees: [], villages: {}, aMontrer: [] };
}

// Sauvegarde : complète une ancienne partie (sans pages) avec des listes vides.
export function migrerLesPages(ancien) {
  return { ...pagesNeuves(), ...ancien, trouvees: [...(ancien?.trouvees ?? [])], villages: { ...ancien?.villages }, aMontrer: [...(ancien?.aMontrer ?? [])] };
}

function etat() {
  return partieDe(ZONE).pages;
}

function fiches() {
  return lireDonnees(ZONE).pages;
}

// Les pages du journal, dans l'ordre des données : { id, acte, lieu, bonus, texte, trouvee }.
export function listeDesPages() {
  return fiches().map((fiche) => ({ ...fiche, texte: texte(ZONE, `page.${fiche.id}`), trouvee: etat().trouvees.includes(fiche.id) }));
}

// Les ids des pages trouvées.
export function pagesTrouvees() {
  return fiches().filter((fiche) => etat().trouvees.includes(fiche.id)).map((fiche) => fiche.id);
}

// Les bonus de toutes les pages trouvées : { type: part }, par exemple { butin: 0.03, production: 0.01 }. Les zones qui
// veulent un bonus le lisent (butin : butin des combats ; production ; stock ; experience).
export function bonusDesPages() {
  const total = {};
  for (const fiche of fiches()) {
    if (!etat().trouvees.includes(fiche.id)) continue;
    for (const [type, part] of Object.entries(fiche.bonus)) total[type] = Math.round(((total[type] ?? 0) + part) * 1000) / 1000;
  }
  return total;
}

// Un bonus écrit pour une phrase : « +1 % de butin ».
export function phraseDuBonus(bonus) {
  return Object.entries(bonus).map(([type, part]) => texte(ZONE, `page.bonus.${type}`, { n: Math.round(part * 1000) / 10 })).join(', ');
}

// Les pages dont la fenêtre attend, prises une à une par fenetres.js.
export function pageEnAttente() {
  return etat().aMontrer.length > 0;
}

export function prendreUnePage() {
  const id = etat().aMontrer.shift();
  return id ? listeDesPages().find((page) => page.id === id) ?? null : null;
}

// Donne une page. `silence` : rattrapage d'une ancienne partie (pas de fenêtre, pas d'événement).
function trouver(fiche, silence = false) {
  if (etat().trouvees.includes(fiche.id)) return false;
  etat().trouvees.push(fiche.id);
  if (silence) return true;
  etat().aMontrer.push(fiche.id);
  emettre('page_trouvee', { id: fiche.id, acte: fiche.acte, bonus: fiche.bonus });
  return true;
}

function acteDeLaVille(idVille) {
  return listeDesActes().find((acte) => acte.ville === idVille);
}

// L'acte d'une contrée : l'id de l'acte ou celui de sa place forte (A5 peut écrire l'un ou l'autre).
function acteDeLaContree(contree) {
  return listeDesActes().find((acte) => acte.id === contree || acte.ville === contree);
}

// Une ville ennemie vient de tomber : la page de sa place forte.
function pageDeLaPlaceForte(idVille) {
  const acte = acteDeLaVille(idVille);
  const fiche = acte && fiches().find((page) => page.acte === acte.id && page.lieu === 'place');
  if (fiche) trouver(fiche);
}

// Un village est libéré : la prochaine page de sa contrée, une seule fois par village.
function pageDuVillage({ id, contree }) {
  if (etat().villages[id]) return;
  const acte = acteDeLaContree(contree);
  const fiche = acte && fiches().find((page) => page.acte === acte.id && page.lieu === 'village' && !etat().trouvees.includes(page.id));
  if (!fiche) return;
  etat().villages[id] = fiche.id;
  trouver(fiche);
}

// Rattrapage : une contrée dont la place forte est tombée a ses 4 pages (A5 libère ses villages avec elle).
function rattraper() {
  for (const acte of listeDesActes()) {
    if (acte.etat !== 'fait') continue;
    for (const fiche of fiches()) if (fiche.acte === acte.id) trouver(fiche, true);
  }
}

// À appeler une fois (progression.js le fait en se chargeant). Les pages avancent là où la partie avance (chez le meneur).
export function brancherLesPages() {
  // Les bonus des pages s'appliquent enfin (30 nov. 2026 : ils étaient affichés, lus par personne) : production et
  // place du stock (économie), butin et expérience des combats (guerre). Avant qu'une partie soit chargée : rien.
  const part = (type) => (partieDe(ZONE)?.pages ? bonusDesPages()[type] ?? 0 : 0);
  declarerFacteurDeProduction(() => 1 + part('production'));
  declarerBonusDePlafond(() => 1 + part('stock'));
  declarerFacteurDeGuerre('butin', () => 1 + part('butin'));
  declarerFacteurDeGuerre('experience', () => 1 + part('experience'));
  ecouter('ville_prise', ({ ville }) => jeMene() && pageDeLaPlaceForte(ville));
  ecouter('village_libere', (donnees) => jeMene() && pageDuVillage(donnees));
  ecouter('partie_chargee', () => jeMene() && rattraper());
}
