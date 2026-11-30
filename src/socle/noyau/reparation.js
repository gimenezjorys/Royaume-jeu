// Réparation d'une partie relue, par fusion avec le modèle d'une partie neuve. Repris de Fort Boutique.
// Un champ absent ou du mauvais type reprend la valeur du modèle ; le reste est gardé tel quel.
// C'est ce qui permet d'ajouter un champ à l'état sans casser les anciennes sauvegardes.

function estObjet(valeur) {
  return valeur !== null && typeof valeur === 'object' && !Array.isArray(valeur);
}

function copier(valeur) {
  return JSON.parse(JSON.stringify(valeur));
}

function completerObjet(valeur, modele) {
  if (!estObjet(valeur)) return copier(modele);
  for (const cle of Object.keys(modele)) valeur[cle] = completer(valeur[cle], modele[cle]);
  return valeur;
}

export function completer(valeur, modele) {
  if (Array.isArray(modele)) return Array.isArray(valeur) ? valeur : copier(modele);
  if (estObjet(modele)) return completerObjet(valeur, modele);
  if (modele === null) return valeur === undefined ? null : valeur;
  if (typeof modele === 'number') return Number.isFinite(valeur) ? valeur : modele;
  return typeof valeur === typeof modele ? valeur : modele;
}
