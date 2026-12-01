// Les données du tutoriel et des dialogues (phase 7, missions Jorys 1 et 6 ; document §3.9) : deux fichiers à part,
// séparés du code, dans data/socle/progression : tutoriel.json (les étapes) et dialogues.fr.json (tout ce que disent le
// grand-père et le mentor). Ils sont lus une seule fois, avant le démarrage, comme les données du noyau (donnees.js).

import { partieDe } from '../noyau/noyau.js';
import { langueDuJeu, lireLesPhrases } from '../noyau/donnees.js';

const RACINE = new URL('../../../data/socle/progression/', import.meta.url);

async function lireFichier(nom) {
  const reponse = await fetch(new URL(nom, RACINE));
  if (!reponse.ok) throw new Error(`données introuvables : data/socle/progression/${nom}`);
  try {
    return await reponse.json();
  } catch {
    throw new Error(`données mal écrites (JSON) : data/socle/progression/${nom}`);
  }
}

const [tutoriel, dialogues] = await Promise.all([lireFichier('tutoriel.json'), lireLesPhrases(lireFichier, 'dialogues.fr.json')]);

// Les réglages et les étapes du tutoriel : le contenu de tutoriel.json.
export function donneesDuTutoriel() {
  return tutoriel;
}

// Les espaces de la ponctuation française ne se coupent pas en fin de ligne : après « et avant » : ; ? !
// Seulement en français : l'anglais et l'espagnol n'ont pas ces espaces.
function typographier(phrase) {
  if (langueDuJeu() !== 'fr') return phrase;
  return phrase.replace(/« /g, '«\u00a0').replace(/ ([»:;?!])/g, '\u00a0$1');
}

// Vrai si dialogues.fr.json a cette phrase (une bulle par ressource n'existe que pour celles qui en ont une).
export function repliqueExiste(cle) {
  return dialogues[cle] !== undefined;
}

// Une phrase de dialogues.fr.json, ses trous remplis : « Je suis {mentor} » avec { mentor: 'Aubin' }.
// Une clé absente est renvoyée telle quelle : elle se voit à l'écran et se corrige vite.
export function replique(cle, variables = {}) {
  let genre = null;
  try { genre = partieDe('socle/noyau')?.joueur?.genre ?? null; } catch { genre = null; }
  const modele = (genre && dialogues[`${cle}.${genre}`]) ?? dialogues[cle]; // cle.femme : les textes selon le genre (V2 FIN)
  if (modele === undefined) return cle;
  return typographier(modele.replace(/\{(\w+)\}/g, (trou, nom) => (variables[nom] !== undefined ? String(variables[nom]) : trou)));
}
