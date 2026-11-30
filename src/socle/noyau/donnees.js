// Chargement des données : l'équilibrage et les textes de chaque zone (data/<zone>/).
// Tout est lu une seule fois, avant que le reste du jeu ne démarre : un module qui importe le noyau
// peut appeler lireDonnees et texte tout de suite, sans attendre.

const RACINE_DES_DONNEES = new URL('../../../data/', import.meta.url);

export const ZONES = [
  'tycoon', 'ville', 'guerre',
  'socle/economie', 'socle/rendu', 'socle/effets', 'socle/progression', 'socle/noyau', 'socle/interface',
];

async function lireFichier(zone, nom) {
  const reponse = await fetch(new URL(`${zone}/${nom}`, RACINE_DES_DONNEES));
  if (!reponse.ok) throw new Error(`données introuvables : data/${zone}/${nom}`);
  try {
    return await reponse.json();
  } catch {
    throw new Error(`données mal écrites (JSON) : data/${zone}/${nom}`);
  }
}

async function chargerZone(zone) {
  const [equilibrage, textes] = await Promise.all([
    lireFichier(zone, 'equilibrage.json'),
    lireFichier(zone, 'textes.fr.json'),
  ]);
  return [zone, { equilibrage, textes }];
}

const donnees = new Map(await Promise.all(ZONES.map(chargerZone)));

function zoneChargee(zone) {
  const contenu = donnees.get(zone);
  if (!contenu) throw new Error(`zone inconnue : ${zone}`);
  return contenu;
}

// Renvoie l'équilibrage de la zone : le contenu de data/<zone>/equilibrage.json.
export function lireDonnees(zone) {
  return zoneChargee(zone).equilibrage;
}

// Renvoie le texte affiché (data/<zone>/textes.fr.json), en remplissant ses trous : « Niveau {n} » avec { n: 3 }.
// Une clé absente est renvoyée telle quelle : elle se voit à l'écran et se corrige vite.
export function texte(zone, cle, variables = {}) {
  const modele = zoneChargee(zone).textes[cle];
  if (modele === undefined) return cle;
  return modele.replace(/\{(\w+)\}/g, (trou, nom) => (variables[nom] !== undefined ? String(variables[nom]) : trou));
}
