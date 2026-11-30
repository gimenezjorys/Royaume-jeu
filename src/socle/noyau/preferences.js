// Les réglages gardés sur ce téléphone (pas dans la partie) : lus par l'interface (Paramètres), les effets et le rendu.
// Une seule clé de stockage, la même que les Paramètres (src/socle/interface/parametres.js).

export const CLE_DES_PREFERENCES = 'jeu-du-royaume.preferences';

// La valeur d'un réglage, ou parDefaut s'il n'a jamais été changé (ou sans stockage).
export function preference(nom, parDefaut = null) {
  try {
    return JSON.parse(window.localStorage.getItem(CLE_DES_PREFERENCES) ?? '{}')[nom] ?? parDefaut;
  } catch {
    return parDefaut;
  }
}
