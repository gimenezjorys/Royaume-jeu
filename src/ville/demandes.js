// Les petites demandes des habitants (document §3.2) : « on veut une boulangerie ». Elles servent de quêtes :
// une seule à la fois, dans l'ordre des données ; satisfaite, elle rend les habitants plus heureux pour de bon
// et rapporte sa récompense. L'état est etat.ville.demandes : { enCours, faites, passees, prochaineDans }.
// Une demande dont le bâtiment n'existe pas encore dans le jeu attend son tour, sans être perdue.

import { emettre, lireDonnees, partieDe } from '../socle/noyau/noyau.js';
import { encaisser } from '../socle/economie/economie.js';
import { ficheDe, niveauDe } from './batiments.js';

const ZONE = 'ville';

function reglages() {
  return lireDonnees(ZONE).demandes;
}

function etat() {
  return partieDe(ZONE).demandes;
}

export function demandesDeDepart() {
  return { enCours: null, faites: [], passees: [], prochaineDans: reglages().secondesEntreDemandes };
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

// La demande en cours, prête à afficher : { id, batiment, niveau, recompense }, ou null.
export function demandeEnCours() {
  return etat().enCours ? ficheDeLaDemande(etat().enCours) : null;
}

// La prochaine demande à proposer : pas encore traitée, et dont le bâtiment existe déjà.
// Celles déjà remplies au moment de les proposer sont passées : elles n'auraient pas de sens pour le joueur.
function prochaineDemande() {
  const traitees = new Set([...etat().faites, ...etat().passees]);
  for (const demande of reglages().liste) {
    if (traitees.has(demande.id) || !ficheDe(demande.batiment)) continue;
    if (!estRemplie(demande)) return demande;
    etat().passees.push(demande.id);
  }
  return null;
}

function proposer() {
  const demande = prochaineDemande();
  if (!demande) return;
  etat().enCours = demande.id;
  emettre('demande_proposee', { id: demande.id });
}

function satisfaire(demande) {
  etat().faites.push(demande.id);
  etat().enCours = null;
  etat().prochaineDans = reglages().secondesEntreDemandes;
  encaisser(demande.recompense);
  emettre('demande_satisfaite', { id: demande.id, recompense: demande.recompense });
}

export function avancerLesDemandes(secondes) {
  const demande = demandeEnCours();
  if (demande) {
    if (estRemplie(demande)) satisfaire(demande);
    return;
  }
  etat().prochaineDans -= secondes;
  if (etat().prochaineDans > 0) return;
  etat().prochaineDans = reglages().secondesEntreDemandes;
  proposer();
}
