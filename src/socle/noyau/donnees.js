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

// Les langues du jeu (2 déc. 2026) : leur code de fichier (textes.<code>.json) et leur format des dates et des nombres.
// Le français est la langue d'origine : une phrase absente d'une autre langue reste en français, rien ne casse.
export const LANGUES = { fr: 'fr-FR', en: 'en-US', es: 'es-ES' };
const CLE_DE_LA_LANGUE = 'jeu-du-royaume.langue';

// La langue gardée sur ce téléphone, sinon celle du navigateur si le jeu la parle, sinon le français.
function langueDeDepart() {
  try {
    const gardee = window.localStorage.getItem(CLE_DE_LA_LANGUE);
    if (gardee && LANGUES[gardee]) return gardee;
  } catch {
    // Pas de stockage : la langue du navigateur.
  }
  const navigateur = String(globalThis.navigator?.language ?? '').slice(0, 2).toLowerCase();
  return LANGUES[navigateur] ? navigateur : 'fr';
}

const LANGUE = langueDeDepart();
if (globalThis.document) document.documentElement.lang = LANGUE;

// Le code de la langue du jeu (fr, en, es) et son format pour toLocaleString (fr-FR…).
export function langueDuJeu() {
  return LANGUE;
}
export function formatDeLaLangue() {
  return LANGUES[LANGUE];
}

// Garde la langue sur ce téléphone : elle vaut au prochain chargement de la page.
export function choisirLaLangue(code) {
  if (!LANGUES[code]) return;
  try {
    window.localStorage.setItem(CLE_DE_LA_LANGUE, code);
  } catch {
    // Pas de stockage : rien à garder.
  }
}

// Les phrases d'un fichier .fr.json, recouvertes par celles de la langue du jeu quand elle n'est pas le français.
export async function lireLesPhrases(lire, nomFrancais) {
  const francais = await lire(nomFrancais);
  if (LANGUE === 'fr') return francais;
  const traduites = await lire(nomFrancais.replace('.fr.json', `.${LANGUE}.json`)).catch(() => ({}));
  return { ...francais, ...traduites };
}

async function chargerZone(zone) {
  const [equilibrage, textes] = await Promise.all([
    lireFichier(zone, 'equilibrage.json'),
    lireLesPhrases((nom) => lireFichier(zone, nom), 'textes.fr.json'),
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

// Renvoie le texte affiché (data/<zone>/textes.<langue>.json), en remplissant ses trous : « Niveau {n} » avec { n: 3 }.
// Une clé absente est renvoyée telle quelle : elle se voit à l'écran et se corrige vite.
// Le genre du joueur (V2 FIN : textes selon joueur().genre) : un texte « cle.<genre> » (cle.femme, cle.non_binaire),
// s'il existe, remplace « cle ». joueur.js déclare la fonction qui lit le genre (sans cycle d'imports).
let genreDuJoueur = () => null;
export function declarerGenreDuTexte(fonction) {
  genreDuJoueur = fonction;
}

export function texte(zone, cle, variables = {}) {
  const textes = zoneChargee(zone).textes;
  let genre = null;
  try { genre = genreDuJoueur(); } catch { genre = null; }
  const modele = (genre && textes[`${cle}.${genre}`]) ?? textes[cle];
  if (modele === undefined) return cle;
  return modele.replace(/\{(\w+)\}/g, (trou, nom) => (variables[nom] !== undefined ? String(variables[nom]) : trou));
}
