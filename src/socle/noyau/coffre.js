// Le coffre range une sauvegarde dans le stockage, avec sa somme de contrôle et deux copies de secours.
// Repris de Fort Boutique : si la sauvegarde principale est abîmée, on retrouve la copie la plus récente encore lisible.
// Il ne sait pas ce que contient une partie. Phase 8 (Paulin 2) : une sauvegarde par emplacement ; base est le nom de
// celle de l'emplacement (sauvegarde.1), ses copies sont <base>.copie1 et <base>.copie2.

import { sommeDeControle } from './controle.js';
import { noter } from './journal.js';
import { ecrireStockage, lireStockage } from './stockage.js';

const SEPARATEUR_DES_NOMS = '.';
const SEPARATEUR = '\n';

// Les noms d'une sauvegarde, de la plus récente à la plus ancienne.
export function nomsDe(base) {
  return [base, `${base}${SEPARATEUR_DES_NOMS}copie1`, `${base}${SEPARATEUR_DES_NOMS}copie2`];
}

// Transforme une partie en texte : la somme de contrôle sur la première ligne, la partie en JSON ensuite.
export function emballer(partie) {
  const contenu = JSON.stringify(partie);
  return sommeDeControle(contenu) + SEPARATEUR + contenu;
}

// Retrouve la partie dans un texte. Renvoie null si le texte est absent, coupé ou modifié.
export function deballer(texte) {
  if (typeof texte !== 'string') return null;
  const coupure = texte.indexOf(SEPARATEUR);
  const contenu = texte.slice(coupure + 1);
  if (coupure < 0 || sommeDeControle(contenu) !== texte.slice(0, coupure)) return null;
  try {
    return JSON.parse(contenu);
  } catch {
    return null;
  }
}

// La sauvegarde en place glisse en copie 1, la copie 1 en copie 2. Une sauvegarde abîmée ne remplace jamais une copie saine.
function decalerLesCopies(texteEnPlace, noms) {
  if (deballer(texteEnPlace) === null) return;
  const copie1 = lireStockage(noms[1]);
  if (deballer(copie1) !== null) ecrireStockage(noms[2], copie1);
  ecrireStockage(noms[1], texteEnPlace);
}

// Range la partie. Rien n'est écrit si elle n'a pas changé depuis la dernière fois.
export function ranger(partie, base) {
  const noms = nomsDe(base);
  const texte = emballer(partie);
  const texteEnPlace = lireStockage(noms[0]);
  if (texte === texteEnPlace) return;
  decalerLesCopies(texteEnPlace, noms);
  ecrireStockage(noms[0], texte);
}

// Relit la partie : la sauvegarde principale, sinon la copie la plus récente encore lisible.
// Renvoie { partie, reparee } (reparee est vrai si une copie a servi), ou null s'il n'y a rien à relire.
export function retrouver(base) {
  for (const [rang, nom] of nomsDe(base).entries()) {
    const texte = lireStockage(nom);
    if (texte === null) continue;
    const partie = deballer(texte);
    if (partie !== null) return { partie, reparee: rang > 0 };
    noter('sauvegarde illisible', nom);
    // On garde la sauvegarde principale abîmée de côté : elle peut encore servir à comprendre ce qui s'est passé.
    if (rang === 0) ecrireStockage(`${base}${SEPARATEUR_DES_NOMS}illisible`, texte);
  }
  return null;
}

// Vrai si ce texte est déjà dans le coffre : la sauvegarde ou une de ses copies de secours.
export function dejaDansLeCoffre(base, texte) {
  return nomsDe(base).some((nom) => lireStockage(nom) === texte);
}

// Met un texte de côté sous <base>.<nom>, sans rien perdre (V3-PA1) : ce qui y était déjà glisse en <base>.<nom>.avant.
// Les deux dernières mises de côté sont donc gardées ; rien n'est écrit si le texte y est déjà.
export function garderACote(base, nom, texte) {
  const cle = `${base}${SEPARATEUR_DES_NOMS}${nom}`;
  const enPlace = lireStockage(cle);
  if (texte === null || texte === enPlace) return;
  if (enPlace !== null) ecrireStockage(`${cle}${SEPARATEUR_DES_NOMS}avant`, enPlace);
  ecrireStockage(cle, texte);
}
