// Troupes et engins de siège (phase 5). Les troupes (infanterie, cavalerie, archers) se forment au camp d'entraînement et
// chargent à l'assaut des villes, un bataillon par type, avec un triangle de contres. Les engins (bélier, catapulte) se
// fabriquent à l'armurerie, partent avec le prochain siège, abattent les murs plus vite et frappent la garnison au début de
// l'assaut ; ils reviennent toujours. Les soldats tombés sont perdus (jamais un bâtiment ni un niveau).
// Réglages : data/guerre/equilibrage.json, clés troupes et engins. État : etat.guerre.armee = { troupes, engins }.
// Événements émis : troupes_formees, engin_fabrique, troupes_revenues.

import { emettre, texte } from '../socle/noyau/noyau.js';
import { payer, peutPayer } from '../socle/economie/economie.js';
import { ZONE, donnees, entrees, partie } from './etat.js';
import { niveauDe } from './batiments.js';
import { declarerContributionDuSiege, etatDeLaVille } from './villes.js';
import { declarerTypeDesUnites } from './combat.js';
import { membre } from './heros.js';
import { imageDuCombattant, portraitDuCombattant } from './images.js';
import { declarerUnGeste, faireUnGeste } from '../socle/effets/gestes.js';
import { refusDuGeste } from './commun.js';

function reglages() {
  return donnees().troupes;
}

function armee() {
  return partie().armee;
}

export function typesDeTroupes() {
  return entrees(reglages().types);
}

export function typesDEngins() {
  return entrees(donnees().engins);
}

export function nomDeLaTroupe(type) {
  return texte(ZONE, `troupe.${type}.nom`);
}

export function nomDeLEngin(id) {
  return texte(ZONE, `engin.${id}.nom`);
}

// ----- Troupes -----

export function troupes() {
  return { ...armee().troupes };
}

export function nombreDeSoldats() {
  return Object.values(armee().troupes).reduce((total, n) => total + n, 0);
}

export function placesDesTroupes() {
  return niveauDe('camp_entrainement') * reglages().placesParNiveau;
}

export function coutDesSoldats(type, nombre) {
  return Object.fromEntries(Object.entries(reglages().types[type].cout).map(([id, n]) => [id, n * nombre]));
}

// Pourquoi on ne peut pas former : 'camp' (pas rénové), 'places', 'stock', ou null.
export function raisonDeNePasFormer(type, nombre = 1) {
  if (niveauDe('camp_entrainement') <= 0) return 'camp';
  if (nombreDeSoldats() + nombre > placesDesTroupes()) return 'places';
  if (!peutPayer(coutDesSoldats(type, nombre))) return 'stock';
  return null;
}

function formerIci(type, nombre = 1) {
  if (raisonDeNePasFormer(type, nombre) || !payer(coutDesSoldats(type, nombre))) return false;
  armee().troupes[type] = (armee().troupes[type] || 0) + nombre;
  emettre('troupes_formees', { type, nombre });
  return true;
}

// ----- Engins -----

export function engins() {
  return { ...armee().engins };
}

// Les engins pas encore partis avec un siège.
export function enginsLibres() {
  const libres = engins();
  for (const v of Object.values(partie().villes)) {
    for (const [id, n] of Object.entries(v.siege?.engins || {})) libres[id] = (libres[id] || 0) - n;
  }
  return libres;
}

// Pourquoi on ne peut pas fabriquer : 'armurerie' (niveau trop bas), 'stock', ou null.
export function raisonDeNePasFabriquer(id) {
  const fiche = donnees().engins[id];
  if (niveauDe('armurerie') < fiche.armurerie) return 'armurerie';
  if (!peutPayer(fiche.cout)) return 'stock';
  return null;
}

function fabriquerIci(id) {
  if (raisonDeNePasFabriquer(id) || !payer(donnees().engins[id].cout)) return false;
  armee().engins[id] = (armee().engins[id] || 0) + 1;
  emettre('engin_fabrique', { id, nombre: armee().engins[id] });
  return true;
}

// ----- Au siège et à l'assaut -----

function enginsDuSiege(idVille) {
  return etatDeLaVille(idVille).siege?.engins || {};
}

function mursAbattusParLesEngins(idVille) {
  return Object.entries(enginsDuSiege(idVille)).reduce((total, [id, n]) => total + n * donnees().engins[id].murs, 0);
}

// Un bataillon : un soldat × leur nombre, avec la même forme qu'un membre de l'équipe (sans capacité).
function bataillon(type, nombre) {
  const t = reglages().types[type];
  const vieMax = Math.round(t.vie * nombre * donnees().combat.vieEnCombat);
  return {
    cote: 'equipe', cle: `troupe-${type}`, uid: `troupe-${type}`, troupe: type, nombre, type, nom: `${nombre} × ${nomDeLaTroupe(type)}`,
    image: imageDuCombattant('troupe', type), portrait: portraitDuCombattant('troupe', type), vieMax, vie: vieMax, attaque: t.attaque * nombre, defense: t.defense, vitesse: t.vitesse,
    capacite: 'aucune', attente: Math.random() / t.vitesse,
  };
}

// Le commandement des héros du siège (phase 6, D11) : ils mènent jusqu'à la somme de leurs troupes en soldats, qui
// reçoivent un bonus selon la somme de leurs commandements ; une armée plus grande partage ce bonus. Aucun soldat retiré.
export function bonusDeCommandement(idVille) {
  const uids = etatDeLaVille(idVille)?.siege?.uids || [];
  const chefs = uids.map(membre).filter(Boolean).map((m) => m.statistiques);
  const menes = chefs.reduce((total, s) => total + (s.troupes || 0), 0);
  const commandement = chefs.reduce((total, s) => total + (s.commandement || 0), 0);
  const soldats = nombreDeSoldats();
  if (!soldats || !menes || !commandement) return 0;
  const { parPoint, bonusMax } = reglages().commandement;
  return Math.min(bonusMax, parPoint * commandement) * Math.min(1, menes / soldats);
}

function unitesDeLAssaut(idVille) {
  const bonus = 1 + bonusDeCommandement(idVille);
  return Object.entries(armee().troupes).filter(([, n]) => n > 0).map(([type, n]) => {
    const unite = bataillon(type, n);
    unite.attaque *= bonus;
    unite.defense *= bonus;
    return unite;
  });
}

// La frappe des catapultes : chaque ennemi perd une part de sa vie avant le premier coup.
function frappeDeDepart(idVille, combat) {
  const part = Object.entries(enginsDuSiege(idVille)).reduce((total, [id, n]) => total + n * donnees().engins[id].frappeDeDepart, 0);
  if (part <= 0) return;
  for (const ennemi of combat.ennemis) ennemi.vie = Math.max(1, Math.round(ennemi.vie * (1 - Math.min(part, reglages().frappeMaxDesEngins))));
}

// Après l'assaut : chaque bataillon garde la part de ses soldats qui correspond à sa vie restante.
function compterLesPertes(idVille, combat) {
  const pertes = {};
  for (const u of combat.equipe.filter((unite) => unite.troupe)) {
    const restants = Math.ceil(u.nombre * (u.vie / u.vieMax));
    pertes[u.troupe] = u.nombre - restants;
    armee().troupes[u.troupe] = Math.max(0, (armee().troupes[u.troupe] || 0) - pertes[u.troupe]);
  }
  if (Object.keys(pertes).length) emettre('troupes_revenues', { ville: idVille, pertes, troupes: troupes() });
  return pertes;
}

// Le type d'un ennemi pour le triangle des contres.
function typeDeLEnnemi(id) {
  return reglages().typeDesEnnemis[id] || null;
}

export function multiplicateurDeContre(source, cible) {
  return source.type && cible.type && reglages().types[source.type]?.contre === cible.type ? reglages().bonusContre : 1;
}

export function brancherLesTroupes() {
  declarerTypeDesUnites(typeDeLEnnemi, multiplicateurDeContre);
  declarerContributionDuSiege('enginsDuSiege', enginsLibres);
  declarerContributionDuSiege('degatsAuxMurs', mursAbattusParLesEngins);
  declarerContributionDuSiege('unitesDeLAssaut', unitesDeLAssaut);
  declarerContributionDuSiege('debutDeLAssaut', frappeDeDepart);
  declarerContributionDuSiege('finDeLAssaut', compterLesPertes);
}

// ----- Partie commune (phase 9, mission Jorys 9-1) : chaque geste passe par agir (socle/effets/gestes.js) : joué
// ici en solo et chez le meneur, envoyé au meneur chez un suiveur. -----

export function former(...args) {
  return faireUnGeste('guerre.former', ...args);
}
declarerUnGeste('guerre.former', formerIci, { raison: refusDuGeste });

export function fabriquer(...args) {
  return faireUnGeste('guerre.fabriquer', ...args);
}
declarerUnGeste('guerre.fabriquer', fabriquerIci, { raison: refusDuGeste });
