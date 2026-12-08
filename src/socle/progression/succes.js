// Les succès (deuxième vague du 30 nov. 2026 ; idée « salle des trophées et succès » de journal/demandes.md) : des buts
// de long terme, en paliers, qui donnent des gemmes et des coffres. Chaque succès est une fiche de données
// (data/socle/progression/equilibrage.json, clé succes.liste) :
//   - compté : { id, evenement, filtre, mesure ('nombre' ou 'quantite'), champ, paliers } : chaque événement du jeu qui
//     correspond l'avance, depuis le jour où les succès existent (une ancienne partie repart de zéro, sans rien perdre) ;
//   - mesuré : { id, niveau: <bâtiment>, paliers } : le niveau d'un bâtiment, lu dans la partie (déjà atteint : déjà compté).
// La récompense d'un palier vient de succes.recompenses (par rang de palier ; le dernier vaut pour les suivants).
// L'état est etat.socle.progression.succes : { compteurs: { id: nombre }, reclames: { id: paliers reçus } }.
// Partie commune : seul le meneur compte, la réclamation passe par un geste (une fois pour tous).

import { ecouter, emettre, jeMene, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { declarerUnGeste, faireUnGeste } from '../effets/gestes.js';
import { niveauDuBatiment } from '../rendu/rendu.js';
import { afficherMessage } from '../interface/interface.js';
import { donnerLeLot } from './recompenses.js';

const ZONE = 'socle/progression';

export function succesNeufs() {
  return { compteurs: {}, reclames: {} };
}

function reglages() {
  return lireDonnees(ZONE).succes;
}

function etat() {
  const partie = partieDe(ZONE);
  if (!partie.succes) partie.succes = succesNeufs();
  return partie.succes;
}

function avancee(fiche) {
  return fiche.niveau ? niveauDuBatiment(fiche.niveau) : Math.floor(etat().compteurs[fiche.id] || 0);
}

function recompenseDuPalier(rang) {
  const lots = reglages().recompenses;
  return lots[Math.min(rang, lots.length - 1)];
}

// Les succès, prêts à afficher : { id, titre, palier (reçus), paliers (en tout), fait, cible, recompense, etat } avec etat
// 'pret' (un palier à réclamer), 'en_cours' ou 'fini' (tous les paliers reçus).
// Un titre accordé (V3-JB2, F14) : pour n = 1, la clé « .un » si elle existe (« Libérer 1 village »).
function titreAccorde(cle, n) {
  const singulier = n === 1 ? texte(ZONE, `${cle}.un`) : null;
  return singulier && singulier !== `${cle}.un` ? singulier : texte(ZONE, cle, { n });
}

export function listeDesSucces() {
  return reglages().liste.map((fiche) => {
    const palier = Math.min(etat().reclames[fiche.id] || 0, fiche.paliers.length);
    const fini = palier >= fiche.paliers.length;
    const cible = fiche.paliers[Math.min(palier, fiche.paliers.length - 1)];
    const fait = avancee(fiche);
    return {
      id: fiche.id, titre: titreAccorde(`succes.${fiche.id}`, cible), palier, paliers: fiche.paliers.length, fait: Math.min(fait, cible), cible,
      recompense: fini ? {} : recompenseDuPalier(palier), etat: fini ? 'fini' : fait >= cible ? 'pret' : 'en_cours',
    };
  });
}

// Les records du royaume (profil, onglet Partie) : les compteurs des fiches marquées record, [{ id, nom, valeur }].
export function recordsDuRoyaume() {
  return reglages().liste.filter((fiche) => fiche.record).map((fiche) => ({ id: fiche.id, nom: texte(ZONE, `record.${fiche.id}`), valeur: avancee(fiche) }));
}

// Nombre de succès dont un palier attend d'être réclamé (pastille du bouton Quêtes).
export function succesPrets() {
  return listeDesSucces().filter((succes) => succes.etat === 'pret').length;
}

function reclamerIci(id) {
  const succes = listeDesSucces().find((autre) => autre.id === id);
  if (!succes || succes.etat !== 'pret') return null;
  const recompense = donnerLeLot(succes.recompense);
  etat().reclames[id] = succes.palier + 1;
  emettre('succes_reclame', { id, palier: succes.palier + 1, recompense });
  return recompense;
}

export function reclamerLeSucces(...args) {
  return faireUnGeste('progression.succes', ...args);
}
declarerUnGeste('progression.succes', reclamerIci, { raison: () => texte(ZONE, 'commune.refus.recompense') });

function correspond(filtre = {}, donnees = {}) {
  return Object.entries(filtre).every(([cle, valeur]) => donnees?.[cle] === valeur);
}

// Un événement fait avancer les succès qui le comptent ; un palier atteint s'annonce une fois (succes_atteint).
function compter(nom, donnees) {
  for (const fiche of reglages().liste) {
    if (fiche.evenement !== nom || !correspond(fiche.filtre, donnees)) continue;
    const avant = etat().compteurs[fiche.id] || 0;
    const apport = fiche.mesure === 'quantite' ? Math.max(0, Number(donnees?.[fiche.champ]) || 0) : 1;
    if (!apport) continue;
    etat().compteurs[fiche.id] = avant + apport;
    const cible = fiche.paliers[etat().reclames[fiche.id] || 0];
    if (cible && avant < cible && avant + apport >= cible) emettre('succes_atteint', { id: fiche.id });
  }
}

export function brancherLesSucces() {
  const noms = new Set(reglages().liste.map((fiche) => fiche.evenement).filter(Boolean));
  for (const nom of noms) ecouter(nom, (donnees) => { if (jeMene()) compter(nom, donnees); });
  ecouter('succes_atteint', () => afficherMessage(ZONE, 'succes.atteint'));
}
