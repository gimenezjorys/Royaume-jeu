// Les effets vus par les autres zones : tous les noms de docs/contrats.md, section socle/effets.
// On importe toujours depuis ce fichier, jamais depuis les autres fichiers du dossier :
//   import { jouerSon } from '../socle/effets/effets.js';
// Charger ce fichier branche les sons, la musique et les sensations sur les gestes du joueur et les événements du jeu.
// V1 (mission B4) : moments.js (les étoiles qui tombent, reveler) ; les célébrations des gestes nouveaux sont des données.
// Phase 9 (mission Jorys 9-1) : dans une partie commune, l'effet d'un geste est pour celui qui l'a fait (relais.js : tu
// chez le meneur quand le geste est d'un autre, rejoué chez son auteur, un message court chez les autres).

import { ecouter, estNuit, lireDonnees, surChaqueTic } from '../noyau/noyau.js';
import { jouerTheme } from './musique.js';
import { brancherSensations, ecouterSiDeclare } from './sensations.js';
import { brancherLesMoments } from './moments.js';
import { brancherLAlerte } from './alerte.js';
import { audio, brancherDeblocage, jouerSon } from './sons.js';
import { brancherLeRelais, surEffet } from './relais.js';

export { jouerSon, reglerVolume, reglerLesPreferences, vibrer } from './sons.js';
export { jouerTheme, themeEnCours } from './musique.js';
export { celebrer, entourer, envolerDepuis, envolerGain, faireDefiler, pointDeLaPage, pointDeLElement, rebondir, secouer } from './sensations.js';
export { faireTomberLesEtoiles, reveler, revelerEnGrand } from './moments.js';
export { bordureDe, imageDe, imagePeinte, ligneDImage } from './images.js';
export { avecLAuteur, auteurDuGeste } from './auteurs.js';
export { estDUnAutre } from './relais.js';

const ZONE = 'socle/effets';

function declencheurs() {
  return lireDonnees(ZONE).declencheurs;
}

// Un toucher court, n'importe où, fait le son du tap ; un doigt qui a glissé (la carte) n'en fait pas.
function brancherLeTap(fenetre) {
  let depart = null;
  fenetre.addEventListener('pointerdown', (e) => { depart = { x: e.clientX, y: e.clientY }; }, { capture: true, passive: true });
  fenetre.addEventListener('pointerup', (e) => {
    if (depart && Math.hypot(e.clientX - depart.x, e.clientY - depart.y) <= declencheurs().tapMaxPx) jouerSon(declencheurs().sonDuTap);
    depart = null;
  }, { capture: true, passive: true });
}

function sonDuGain({ id, variation }) {
  const son = declencheurs().sonDesGains[id];
  if (son && variation > 0) jouerSon(son);
}

// La musique suit le jour et la nuit, sauf pendant un combat ou une attaque de nuit (thème de combat).
// Dans un intérieur qui a son thème (données, clé themesDesInterieurs), ce thème remplace celui du jour ou de la nuit.
let enCombat = false;
let enAttaque = false;
let themeDeLInterieur = null;
function suivreLeJourEtLaNuit() {
  jouerTheme(enCombat || enAttaque ? 'combat' : themeDeLInterieur || (estNuit() ? 'nuit' : 'jour'));
}

brancherDeblocage(window);

// Pendant une pub d'un portail de jeux (src/socle/noyau/portail.js) : plus aucun son.
ecouter('pub_commencee', () => audio()?.contexte.suspend?.());
ecouter('pub_finie', () => audio()?.contexte.resume?.());
brancherLeTap(window);
brancherSensations(window);
brancherLesMoments(ecouterSiDeclare);
brancherLeRelais(ecouterSiDeclare);
const effet = (nom, fonction) => surEffet(nom, fonction, ecouterSiDeclare);
effet('ressource_changee', sonDuGain);
effet('chantier_lance', () => jouerSon(declencheurs().sonDuChantier));
effet('batiment_ameliore', () => jouerSon(declencheurs().sonDuChantier));
surChaqueTic(suivreLeJourEtLaNuit);
// Chez un suiveur, l'horloge ne tourne pas : la musique suit aussi l'état reçu (jour, nuit).
ecouterSiDeclare('etat_synchronise', suivreLeJourEtLaNuit);
effet('combat_commence', () => { enCombat = true; suivreLeJourEtLaNuit(); });
// Une attaque de nuit garde le thème de combat jusqu'à sa fin, même après une interception (phase 7, Jorys 3).
effet('attaque_lancee', () => { enAttaque = true; suivreLeJourEtLaNuit(); });
effet('attaque_terminee', () => { enAttaque = false; suivreLeJourEtLaNuit(); });
ecouterSiDeclare('interieur_ouvert', ({ id }) => { themeDeLInterieur = declencheurs().themesDesInterieurs[id] || null; suivreLeJourEtLaNuit(); });
ecouterSiDeclare('interieur_ferme', () => { themeDeLInterieur = null; suivreLeJourEtLaNuit(); });
brancherLAlerte();
effet('combat_termine', ({ issue }) => {
  enCombat = false;
  suivreLeJourEtLaNuit();
  if (issue === 'defaite') jouerSon(declencheurs().sonDeLaDefaite);
});
for (const [nom, son] of Object.entries(declencheurs().sonsDesEvenements)) {
  if (!nom.startsWith('_')) effet(nom, () => jouerSon(son));
}
