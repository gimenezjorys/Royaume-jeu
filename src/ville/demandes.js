// Les petites demandes des habitants (document §3.2) : « on veut une boulangerie ». Elles servent de quêtes :
// une seule à la fois. D'abord celles de la liste des données, dans l'ordre ; satisfaite, une demande de la liste rend
// les habitants plus heureux pour de bon et rapporte sa récompense. L'état est etat.ville.demandes :
// { enCours, faites, passees, prochaineDans, sansFin, sansFinFaites }.
// V3-PA5 (D2) : une demande de la liste n'est proposée que si son bâtiment est débloqué (possible, donné par la ville) ;
// déjà remplie au moment d'être proposée, elle compte comme faite (récompense et bonheur). « passees » ne garde que
// celles qu'une ancienne partie avait sautées.
// V3-PA5 (D3) : la liste finie, les demandes ne s'arrêtent plus. Chacune est tirée au hasard parmi les modèles des
// données (clé demandes.sansFin), portée par un villageois nommé, et se remplit par des événements qui existent déjà
// (récolte, villageois logé, combat gagné) ou par une soirée servie à la taverne. Elle paie en or, en bonheur
// temporaire (le bonheur monte, puis revient vers sa cible), et parfois une clé. sansFin vaut
// { modele, porteur (id du villageois), quantite, compte, depuis (temps de jeu), recompense } ou null.

import { ecouter, emettre, jeMene, lireDonnees, partieDe, tempsDeJeu } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { ficheDe, niveauDe } from './batiments.js';
import { decalerLeBonheur } from './bonheur.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).demandes;
}

function etat() {
  return partieDe(ZONE).demandes;
}

export function demandesDeDepart() {
  return { enCours: null, faites: [], passees: [], prochaineDans: reglages().secondesEntreDemandes, sansFin: null, sansFinFaites: 0 };
}

function ficheDeLaDemande(id) {
  return reglages().liste.find((demande) => demande.id === id) ?? null;
}

function estRemplie(demande) {
  return niveauDe(demande.batiment) >= demande.niveau;
}

export function nombreDeDemandesSatisfaites() {
  return etat().faites.length;
}

function modele(id) {
  return reglages().sansFin.modeles.find((m) => m.id === id) ?? null;
}

// La demande en cours, prête à afficher, ou null. Une demande de la liste : { id, batiment, niveau, recompense } ;
// une demande sans fin : { id: 'sansFin.<modele>', sansFin: true, modele, porteur, quantite, compte, recompense }.
export function demandeEnCours() {
  const sansFin = etat().sansFin;
  if (sansFin) return { id: `sansFin.${sansFin.modele}`, sansFin: true, ...sansFin, recompense: { ...sansFin.recompense } };
  return etat().enCours ? ficheDeLaDemande(etat().enCours) : null;
}

// La liste est finie quand chacune de ses demandes est faite ou passée.
function listeFinie() {
  const traitees = new Set([...etat().faites, ...etat().passees]);
  return reglages().liste.every((demande) => traitees.has(demande.id) || !ficheDe(demande.batiment));
}

// La prochaine demande de la liste : pas encore traitée, dont le bâtiment existe et est possible (débloqué, hors du
// brouillard). Une demande dont le bâtiment n'est pas encore possible attend son tour sans bloquer les suivantes.
function prochaineDemande(possible) {
  const traitees = new Set([...etat().faites, ...etat().passees]);
  return reglages().liste.find((demande) => !traitees.has(demande.id) && ficheDe(demande.batiment) && (estRemplie(demande) || possible(demande.batiment))) ?? null;
}

function satisfaire(demande) {
  etat().faites.push(demande.id);
  etat().enCours = null;
  etat().prochaineDans = reglages().secondesEntreDemandes;
  encaisser(demande.recompense);
  emettre('demande_satisfaite', { id: demande.id, recompense: demande.recompense });
}

// ----- Les demandes sans fin -----

// Un modèle est possible si son bâtiment (s'il en a un) est construit.
function modelesPossibles() {
  return reglages().sansFin.modeles.filter((m) => !m.batiment || (ficheDe(m.batiment) && niveauDe(m.batiment) >= 1));
}

function tirerUneDemandeSansFin(aleatoire = Math.random) {
  const r = reglages().sansFin;
  const possibles = modelesPossibles().filter((m) => m.id !== etat().dernierModele);
  const choisi = possibles[Math.floor(aleatoire() * possibles.length)] ?? modelesPossibles()[0];
  const gens = partieDe(ZONE).villageois.liste;
  if (!choisi || !gens.length) return null;
  const recompense = { or: choisi.or };
  if (aleatoire() < r.chanceDeCle) recompense[r.cle] = 1;
  return {
    modele: choisi.id, porteur: gens[Math.floor(aleatoire() * gens.length)].id ?? null, quantite: choisi.quantite ?? 1, compte: 0,
    depuis: tempsDeJeu(), recompense,
  };
}

function satisfaireSansFin() {
  const demande = demandeEnCours();
  etat().sansFin = null;
  etat().dernierModele = demande.modele;
  etat().sansFinFaites = (etat().sansFinFaites ?? 0) + 1;
  etat().prochaineDans = reglages().sansFin.secondesEntreDemandes;
  encaisser(demande.recompense);
  decalerLeBonheur(reglages().sansFin.bonheur);
  emettre('demande_satisfaite', { id: demande.id, recompense: demande.recompense });
}

// Une soirée servie à la taverne depuis que la demande est proposée (la soirée n'a pas d'événement : l'état le dit).
function soireeServieDepuis(depuis) {
  const jusqua = partieDe(ZONE).bonheur?.soireeJusqua ?? 0;
  return jusqua - lireDonnees(ZONE).bonheur.soireeSecondes >= depuis;
}

// Ce qu'un événement apporte à la demande sans fin en cours : le nombre de la ressource récoltée, ou 1.
function avancerSansFin(evenement, donnees = {}) {
  const sansFin = etat()?.sansFin;
  const m = sansFin && modele(sansFin.modele);
  if (!m || m.evenement !== evenement || !jeMene()) return;
  if (m.ressource && (m.batiment && donnees.id !== m.batiment)) return;
  sansFin.compte += m.ressource ? Number(donnees.lot?.[m.ressource]) || 0 : 1;
}

for (const nom of ['recolte_faite', 'villageois_arrive', 'combat_gagne']) ecouter(nom, (donnees) => avancerSansFin(nom, donnees));

function avancerLaDemandeSansFin() {
  const sansFin = etat().sansFin;
  if (modele(sansFin.modele)?.evenement === 'soiree' && soireeServieDepuis(sansFin.depuis)) sansFin.compte = sansFin.quantite;
  if (sansFin.compte >= sansFin.quantite) satisfaireSansFin();
}

// ----- Le tic -----

function proposer(possible) {
  if (!listeFinie()) {
    const demande = prochaineDemande(possible);
    if (!demande) return;
    // Déjà remplie : elle compte comme faite, récompense et bonheur compris (D2).
    if (estRemplie(demande)) { satisfaire(demande); return; }
    etat().enCours = demande.id;
    emettre('demande_proposee', { id: demande.id });
    return;
  }
  const sansFin = tirerUneDemandeSansFin();
  if (!sansFin) return;
  etat().sansFin = sansFin;
  emettre('demande_proposee', { id: `sansFin.${sansFin.modele}` });
}

// possible(idBatiment) : vrai si le bâtiment peut être monté maintenant (la ville le sait : débloqué, hors du brouillard).
export function avancerLesDemandes(secondes, possible = () => true) {
  if (etat().sansFin) { avancerLaDemandeSansFin(); return; }
  const demande = demandeEnCours();
  if (demande) {
    if (estRemplie(demande)) satisfaire(demande);
    // Une ancienne partie peut avoir en cours une demande que rien ne permet encore de remplir (D2 : les logements
    // demandés avant le manoir 3) : elle retourne attendre son tour, et la suivante possible prend sa place.
    else if (!possible(demande.batiment)) etat().enCours = null;
    return;
  }
  etat().prochaineDans -= secondes;
  if (etat().prochaineDans > 0) return;
  etat().prochaineDans = reglages().secondesEntreDemandes;
  proposer(possible);
}
