// Les zones ne s'appellent pas directement : elles émettent et écoutent les événements listés dans evenements.js.
// Un nom absent de la liste est refusé : on le déclare d'abord, dans sa section.

import { EVENEMENTS } from './evenements.js';
import { noter } from './journal.js';

const nomsDeclares = new Set(Object.values(EVENEMENTS).flat().map((evenement) => evenement.nom));
const ecouteurs = new Map();
let temoin = null;

function verifier(nom) {
  if (!nomsDeclares.has(nom)) throw new Error(`événement non déclaré dans evenements.js : ${nom}`);
}

// Un écouteur en erreur ne doit pas empêcher les autres de recevoir l'événement.
function appeler(fonction, nom, donnees) {
  try {
    fonction(donnees);
  } catch (erreur) {
    console.error(`écouteur de « ${nom} » en erreur`, erreur);
    noter(`écouteur de « ${nom} » en erreur`, erreur?.message ?? String(erreur));
  }
}

// Appelle la fonction à chaque fois que l'événement est émis. Renvoie une fonction qui arrête l'écoute.
export function ecouter(nom, fonction) {
  verifier(nom);
  if (!ecouteurs.has(nom)) ecouteurs.set(nom, new Set());
  ecouteurs.get(nom).add(fonction);
  return () => ecouteurs.get(nom).delete(fonction);
}

// La boîte noire (phase 8, mission Paulin 5) voit passer le nom de chaque événement émis.
export function suivreLesEvenements(fonction) {
  temoin = fonction;
}

// Prévient tous ceux qui écoutent cet événement.
export function emettre(nom, donnees = {}) {
  verifier(nom);
  temoin?.(nom);
  for (const fonction of [...(ecouteurs.get(nom) || [])]) appeler(fonction, nom, donnees);
}
