// Le pronostic d'un combat (V3-JA2, E3) : au moment d'ouvrir la préparation, le combat est joué combats fois en
// automatique sur des copies (simulation.js, pur ; chaque copie a sa graine), et le jeu dit honnêtement « sûr »,
// « serré » ou « perdu ». Rien n'est joué pour de vrai : ni butin, ni blessure, ni événement.
// Réglages : data/guerre/equilibrage.json, clé combat.pronostic. Textes : combat.pronostic.*.

import { texte } from '../socle/noyau/noyau.js';
import { ZONE, donnees } from './etat.js';
import { creerSimulation, dureeMaxDeJoute } from './simulation.js';
import { multiplicateurDeContre } from './troupes.js';

function copieDuCombat(combat, graine) {
  const { equipe, ennemis, marque } = JSON.parse(JSON.stringify({ equipe: combat.equipe, ennemis: combat.ennemis, marque: combat.marque ?? null }));
  return { temps: 0, equipe, ennemis, protection: null, issue: null, marque, options: { auto: true }, graine, familles: combat.familles };
}

function dureeMaxDe(combat) {
  const regles = donnees().combat;
  if (combat.options?.joute) return dureeMaxDeJoute(donnees());
  return regles.dureeMax * (combat.options?.apprentissage ? 1 : regles.longueur?.[combat.sorte] ?? 1);
}

// La part de victoires (0 à 1) du combat tel qu'il est placé, sur combats essais.
export function partDeVictoires(combat, combats = donnees().combat.pronostic.combats) {
  const regles = donnees().combat;
  const dureeMax = dureeMaxDe(combat);
  const limite = Math.ceil(dureeMax / regles.pasDuPasser) + 2;
  let gagnes = 0;
  for (let essai = 0; essai < combats; essai += 1) {
    const c = copieDuCombat(combat, ((essai + 1) * 2654435761) >>> 0);
    const sim = creerSimulation(donnees(), c, { contre: multiplicateurDeContre, dureeMax, finir: (issue) => { c.issue = issue; } });
    for (let pas = 0; pas < limite && !c.issue; pas += 1) sim.avancer(regles.pasDuPasser, true);
    if (c.issue === 'victoire') gagnes += 1;
  }
  return combats ? gagnes / combats : 0;
}

// Le pronostic : { part, mot : 'sur', 'serre' ou 'perdu', texte }.
export function pronosticDuCombat(combat) {
  const { sur, perdu } = donnees().combat.pronostic;
  const part = partDeVictoires(combat);
  const mot = part > sur ? 'sur' : part < perdu ? 'perdu' : 'serre';
  return { part, mot, texte: texte(ZONE, `combat.pronostic.${mot}`) };
}
