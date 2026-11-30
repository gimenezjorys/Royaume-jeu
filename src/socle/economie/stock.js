// Le stock du royaume : la partie socle/economie de l'état, { stock: { idRessource: nombre }, plafond, vues, album, partage }.
// album : { betes: { idBete: true } } pour les bêtes déjà adoptées (album.js) ; les ressources de l'album sont les vues.
// partage : opérations et contributions du village à plusieurs (partage.js). gemmes : ce que les gemmes ont lancé et qui dure
// ({ siegeJusqua } : temps de jeu où finit le renfort d'un siège) ; les gemmes elles-mêmes sont dans le stock.
// deblayage : les arbres, rochers et forêts en cours de déblayage ou déblayés (deblayage.js).
// accelerateurs : { minutes: nombre } des accélérateurs possédés (phase 8, accelerateurs.js) ; vides pour une ancienne partie.
// vues : { idRessource: true } pour chaque ressource que le joueur a déjà eue (la barre du haut n'affiche qu'elles).
// Contrat (docs/contrats.md) : quantite, ajouter, retirer. Tout changement émet ressource_changee.
// Le plafond vaut pour chaque ressource dont la fiche dit « plafonne » ; c'est l'entrepôt qui le fixe.

import { declarerPartieNeuve, emettre, lireDonnees, partieDe } from '../noyau/noyau.js';
import { ajouterDans, contient, quantiteDans, retirerDe } from './inventaire.js';
import { ficheRessource } from './ressources.js';
import { partageNeuf } from './partage.js';
import { declarerGeste, faire } from './gestes.js';

const ZONE = 'socle/economie';

function partieNeuve() {
  const { stock: { depart, plafondDeDepart, vuesAuDepart }, accelerateurs } = lireDonnees(ZONE);
  return { stock: { ...depart }, plafond: plafondDeDepart, vues: Object.fromEntries(vuesAuDepart.map((id) => [id, true])), album: { betes: {} }, partage: partageNeuf(), gemmes: { siegeJusqua: 0 }, deblayage: {}, monde: { secondes: 0 }, accelerateurs: Object.fromEntries(accelerateurs.minutes.map((m) => [m, 0])) };
}

declarerPartieNeuve(ZONE, partieNeuve);

// Migration de ma partie de la sauvegarde : une ancienne partie garde tout ce qu'elle a, ce qui manque prend la valeur de départ.
// Une partie d'avant « vues » connaît déjà les ressources qu'elle possède ; une partie d'avant l'album ou le partage les reçoit vides.
export function migrer(partieAncienne = {}) {
  const neuve = partieNeuve();
  const stock = { ...neuve.stock, ...partieAncienne.stock };
  const possedees = Object.fromEntries(Object.entries(stock).filter(([, n]) => n > 0).map(([id]) => [id, true]));
  const album = { betes: { ...partieAncienne.album?.betes } };
  const partage = { ...neuve.partage, ...partieAncienne.partage, contributions: { ...partieAncienne.partage?.contributions } };
  const gemmes = { ...neuve.gemmes, ...partieAncienne.gemmes };
  const deblayage = { ...partieAncienne.deblayage };
  const monde = { ...neuve.monde, ...partieAncienne.monde };
  const accelerateurs = { ...neuve.accelerateurs, ...partieAncienne.accelerateurs };
  return { ...neuve, ...partieAncienne, stock, vues: { ...neuve.vues, ...possedees, ...partieAncienne.vues }, album, partage, gemmes, deblayage, monde, accelerateurs };
}

function prevenir(idRessource, variation) {
  if (variation !== 0) emettre('ressource_changee', { id: idRessource, quantite: quantite(idRessource), variation });
}

export function quantite(idRessource) {
  return quantiteDans(partieDe(ZONE).stock, ficheRessource(idRessource).id);
}

// Le plus qu'on peut avoir de cette ressource. Infini pour une ressource non plafonnée (l'or).
export function plafond(idRessource) {
  if (!ficheRessource(idRessource).plafonne) return Infinity;
  return Math.round(partieDe(ZONE).plafond * bonusDePlafond.reduce((produit, fonction) => produit * fonction(), 1));
}

// Une autre zone agrandit la place du stock (les pages du journal du grand-père, socle/progression : « +1 % de stock »).
const bonusDePlafond = [];
export function declarerBonusDePlafond(fonction) {
  bonusDePlafond.push(fonction);
}

export function placeLibre(idRessource) {
  return Math.max(0, plafond(idRessource) - quantite(idRessource));
}

// Fixe le plafond du stock (appelé par l'entrepôt). Ce qui dépasse déjà reste au joueur.
export function fixerPlafond(nombre) {
  if (!Number.isFinite(nombre) || nombre < 0) throw new Error(`plafond du stock refusé : ${nombre}`);
  partieDe(ZONE).plafond = nombre;
}

// Ajoute jusqu'au plafond. Renvoie ce qui a vraiment été ajouté.
export function ajouter(idRessource, nombre) {
  const id = ficheRessource(idRessource).id;
  const ajoute = ajouterDans(partieDe(ZONE).stock, id, nombre, plafond(idRessource));
  const nouvelle = ajoute > 0 && !partieDe(ZONE).vues[id];
  if (ajoute > 0) partieDe(ZONE).vues[id] = true;
  prevenir(idRessource, ajoute);
  if (nouvelle) emettre('ressource_decouverte', { id });
  return ajoute;
}

// Retire si le stock suffit ; renvoie faux sinon, sans rien changer.
export function retirer(idRessource, nombre) {
  if (!retirerDe(partieDe(ZONE).stock, ficheRessource(idRessource).id, nombre)) return false;
  prevenir(idRessource, -nombre);
  return true;
}

// Vrai si tout un coût { idRessource: nombre } est disponible.
export function peutPayer(cout) {
  return contient(partieDe(ZONE).stock, cout);
}

// Paie tout le coût, ou rien du tout.
export function payer(cout) {
  if (!peutPayer(cout)) return false;
  for (const [id, nombre] of Object.entries(cout)) retirer(id, nombre);
  return true;
}

// Ajoute tout un lot { idRessource: nombre } (récolte, paiement, gains hors ligne). Renvoie ce qui est vraiment entré.
export function encaisser(lot) {
  const entre = {};
  for (const [id, nombre] of Object.entries(lot)) entre[id] = ajouter(id, nombre);
  return entre;
}

// Partie commune (phase 9, mission Romain 9-1) : ce que le personnage rapporte d'un intérieur (ses mains) entre au stock
// commun par une action. Renvoie ce qui est entré (solo, meneur), ou vrai si c'est parti au meneur.
export function rendreAuStock(lot) {
  return faire('economie.rendreAuStock', lot);
}
declarerGeste('economie.rendreAuStock', (lot) => encaisser(lot ?? {}));
