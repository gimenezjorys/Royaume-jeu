// La fenêtre Accélérer (phase 8, mission Romain 3) : pour un chantier en cours, le temps qui reste, les accélérateurs
// qu'on a avec la combinaison la plus économe déjà choisie (− et + pour la changer), Utiliser, puis en dessous « Finir en
// gemmes » et son prix. S'il manque des gemmes, elle le dit et dit d'où elles viennent. Les travaux finis, elle se ferme.
// Ouverte par ouvrirLAcceleration(idBatiment) : bouton Accélérer sous un bâtiment en chantier, écran des gemmes, Finir
// tout de suite sans assez de gemmes. Textes : data/socle/economie/textes.fr.json. Mise en page : gemmes.css.

import { lireDonnees, surChaqueTic, texte } from '../noyau/noyau.js';
import { creer, declarerPanneau, declarerTriche, fermerPanneau, ouvrirPanneau, panneauOuvert, surTap } from '../interface/interface.js';
import { accepterOffre, gemmes } from './gemmes.js';
import { apresSynchro } from './gestes.js';
import { accelerateursPossedes, ajouterAccelerateur, chantierAAccelerer, meilleureCombinaison, utiliserAccelerateurs } from './accelerateurs.js';
import { chargerLeStyleDesGemmes } from './gemmesVue.js';

const ZONE = 'socle/economie';
const NOM = 'acceleration';
const GROUPE_DES_CHANTIERS = 'chantiers';
const SECONDES_PAR_MINUTE = 60;
const MINUTES_PAR_HEURE = 60;
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const RAFRAICHISSEMENT_SECONDES = 0.5;

// « 5 min », « 1 h ».
export function nomDeLAccelerateur(minutes) {
  return minutes >= MINUTES_PAR_HEURE && minutes % MINUTES_PAR_HEURE === 0
    ? texte(ZONE, 'accelerateur.heures', { h: minutes / MINUTES_PAR_HEURE })
    : texte(ZONE, 'accelerateur.minutes', { m: minutes });
}

// « 45 s », « 4 min 10 s », « 1 h 5 min ».
function texteDeDuree(secondes) {
  const s = Math.max(0, Math.ceil(secondes));
  const h = Math.floor(s / (SECONDES_PAR_MINUTE * MINUTES_PAR_HEURE));
  const m = Math.floor(s / SECONDES_PAR_MINUTE) % MINUTES_PAR_HEURE;
  if (h > 0) return texte(ZONE, 'duree.heures', { h, m });
  if (m > 0 && s % SECONDES_PAR_MINUTE === 0) return nomDeLAccelerateur(m);
  if (m > 0) return texte(ZONE, 'duree.minutes', { m, s: s % SECONDES_PAR_MINUTE });
  return texte(ZONE, 'duree.secondes', { s });
}

function secondesDu(choix) {
  return Object.entries(choix).reduce((somme, [m, n]) => somme + m * SECONDES_PAR_MINUTE * n, 0);
}

// Ce que donnera le choix : il restera tant, ou le chantier sera fini (avec le temps perdu s'il y en a).
function texteDuResultat(choix, reste) {
  const total = secondesDu(choix);
  if (total < reste) return texte(ZONE, 'acceleration.restera', { duree: texteDeDuree(reste - total) });
  const perdu = total - reste;
  return perdu >= SECONDES_PAR_MINUTE ? texte(ZONE, 'acceleration.gache', { duree: texteDeDuree(perdu) }) : texte(ZONE, 'acceleration.fini');
}

function fermerSiDessus() {
  if (panneauOuvert() === NOM) fermerPanneau();
}

function monter({ id }, signal) {
  chargerLeStyleDesGemmes();
  const icone = new URL(lireDonnees(ZONE).accelerateurs.icone, RACINE_DU_DEPOT).href;
  const depart = chantierAAccelerer(id);
  if (!depart) return null;
  let choix = meilleureCombinaison(depart.reste);
  const corps = creer('div.acceleration-corps');
  let signature = '';

  const changer = (minutes, pas) => {
    const possedes = accelerateursPossedes();
    const n = Math.max(0, Math.min(possedes[minutes] || 0, (choix[minutes] || 0) + pas));
    choix = { ...choix, [minutes]: n };
    if (!n) delete choix[minutes];
    remplir(true);
  };

  const ligneDeLAccelerateur = (minutes, possede) => creer('li.acceleration-ligne', { 'data-minutes': minutes }, [
    creer('img.gemmes-icone', { src: icone, alt: '' }),
    creer('span.acceleration-nom', { texte: `${nomDeLAccelerateur(minutes)} ${texte(ZONE, 'gemmes.accelerateurs.nombre', { n: possede })}` }),
    bouton('acceleration-moins', texte(ZONE, 'acceleration.moins'), (choix[minutes] || 0) > 0, () => changer(minutes, -1)),
    creer('strong.acceleration-choisi', { texte: String(choix[minutes] || 0) }),
    bouton('acceleration-plus', texte(ZONE, 'acceleration.plus'), (choix[minutes] || 0) < possede, () => changer(minutes, 1)),
  ]);

  function bouton(classe, libelle, possible, action) {
    const element = creer(`button.bouton.${classe}`, { type: 'button', texte: libelle });
    element.disabled = !possible;
    surTap(element, action, signal);
    return element;
  }

  function remplir(force = false) {
    const chantier = chantierAAccelerer(id);
    if (!chantier) { fermerSiDessus(); return; }
    const possedes = accelerateursPossedes();
    for (const m of Object.keys(choix)) if ((possedes[m] || 0) < choix[m]) delete choix[m];
    const voulu = JSON.stringify([Math.ceil(chantier.reste), chantier.cout, gemmes(), possedes, choix]);
    if (!force && voulu === signature) return;
    signature = voulu;
    const durees = Object.keys(possedes).map(Number).filter((m) => possedes[m] > 0).sort((a, b) => a - b);
    const aucun = !durees.length;
    const manque = Math.max(0, chantier.cout - gemmes());
    const vide = !Object.values(choix).some((n) => n > 0);
    corps.replaceChildren(...[
      creer('p.acceleration-chantier', { texte: texte(ZONE, 'acceleration.chantier', { titre: chantier.titre }) }),
      creer('p.acceleration-reste', { texte: texte(ZONE, 'acceleration.reste', { duree: texteDeDuree(chantier.reste) }) }),
      aucun ? creer('p.gemmes-aide', { texte: texte(ZONE, 'acceleration.aucun') }) : creer('p.gemmes-aide', { texte: texte(ZONE, 'acceleration.propose') }),
      !aucun && creer('ul.acceleration-liste', {}, durees.map((m) => ligneDeLAccelerateur(m, possedes[m]))),
      !aucun && creer('p.acceleration-resultat', { texte: vide ? texte(ZONE, 'acceleration.rien') : texteDuResultat(choix, chantier.reste) }),
      !aucun && bouton('acceleration-utiliser', vide ? texte(ZONE, 'acceleration.rien') : texte(ZONE, 'acceleration.utiliser', { duree: texteDeDuree(secondesDu(choix)) }), !vide, () => {
        if (utiliserAccelerateurs(id, choix)) { choix = meilleureCombinaison(chantierAAccelerer(id)?.reste ?? 0); remplir(true); }
      }),
      manque > 0 && creer('p.acceleration-manque', { texte: texte(ZONE, manque === 1 ? 'acceleration.manque.une' : 'acceleration.manque', { n: manque }) }),
      manque > 0 && creer('p.gemmes-detail', { texte: texte(ZONE, 'acceleration.origine') }),
      bouton('acceleration-finir', texte(ZONE, 'acceleration.finir', { n: chantier.cout }), manque === 0, () => accepterOffre(GROUPE_DES_CHANTIERS, id)),
    ].filter(Boolean));
  }

  let depuis = 0;
  const arreterLeTic = surChaqueTic((secondes) => { depuis += secondes; if (depuis >= RAFRAICHISSEMENT_SECONDES) { depuis = 0; remplir(); } });
  signal.addEventListener('abort', arreterLeTic);
  signal.addEventListener('abort', apresSynchro(() => remplir()));
  remplir(true);
  return creer('section.acceleration', { 'data-batiment': id }, [creer('h2', { texte: texte(ZONE, 'acceleration.titre') }), corps]);
}

declarerPanneau(NOM, monter);
// Panneau de test (?debug=1) : deux accélérateurs de 1 minute.
declarerTriche(ZONE, 'triche.accelerateurs', () => ajouterAccelerateur(1, 2));

// Ouvre la fenêtre Accélérer pour le chantier de ce bâtiment (rien s'il n'y en a pas). manqueDeGemmes : ouverte par
// Finir tout de suite sans assez de gemmes (gardé pour la suite : la fenêtre dit déjà ce qui manque).
export function ouvrirLAcceleration(idBatiment, { manqueDeGemmes = false } = {}) {
  if (!chantierAAccelerer(idBatiment)) return false;
  ouvrirPanneau(NOM, { id: idBatiment, manqueDeGemmes });
  return true;
}

// Finir tout de suite, en un toucher (E11) : avec assez de gemmes, le chantier est payé et fini sans rien ouvrir ;
// sinon, la fenêtre Accélérer s'ouvre. Pour le bouton Finir des fenêtres d'un bâtiment (finir.auTap des domaines).
export function finirOuAccelerer(idBatiment) {
  const chantier = chantierAAccelerer(idBatiment);
  if (!chantier) return false;
  if (gemmes() >= chantier.cout) return accepterOffre(GROUPE_DES_CHANTIERS, idBatiment);
  return ouvrirLAcceleration(idBatiment, { manqueDeGemmes: true });
}
