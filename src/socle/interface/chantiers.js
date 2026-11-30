// « À améliorer » (idée de Paulin, 29 nov. 2026 : voir d'un coup d'œil les bâtiments qui restent à améliorer).
// Un petit bouton à sa place réservée (placeDansLaBarre('chantiers'), au-dessus de « Tout ramasser ») porte le nombre
// d'améliorations qu'on peut lancer tout de suite ; il ouvre une fenêtre qui liste les bâtiments révélés qui ne sont pas
// au maximum : d'abord ceux qu'on peut améliorer, puis les chantiers en cours, puis ceux à qui il manque quelque chose.
// Un toucher sur une ligne ouvre la fenêtre Améliorer du bâtiment. Tout vient du domaine du bâtiment (infosDuBatiment).
// Réglages : data/socle/interface, clé chantiers ; textes : chantiers.*.

import { ecouter, lireDonnees, partieDe, texte } from '../noyau/noyau.js';
import { lotManquant } from '../economie/gemmes.js';
import { nomDeRessource } from '../economie/economie.js';
import { imageDuBatiment } from '../rendu/rendu.js';
import { estRevele } from '../../guerre/guerre.js';
import { ouvrirLAmelioration } from './amelioration.js';
import { domaineDuBatiment, nomDuBatiment } from './domaines.js';
import { creer } from './elements.js';
import { declarerPanneau, ouvrirPanneau } from './panneaux.js';
import { placeDansLaBarre } from './places.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
export const PANNEAU_DES_CHANTIERS = 'chantiers';
const DOMAINES = ['tycoon', 'ville', 'guerre'];
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);
const ORDRE = { pret: 0, travaux: 1, manque: 2, bloque: 3 };

// Les bâtiments révélés qui ne sont pas au maximum : [{ id, infos, etat, manque }].
function batimentsAAmeliorer() {
  const liste = [];
  for (const zone of DOMAINES) {
    for (const id of Object.keys(lireDonnees(zone).batiments ?? {})) {
      if (id.startsWith('_') || !estRevele(id)) continue;
      const infos = domaineDuBatiment(id)?.infosDuBatiment(id);
      if (!infos || (!infos.cout && !infos.chantier && !infos.renovation)) continue;
      const manque = infos.cout ? lotManquant(infos.cout) : {};
      const etat = infos.chantier ? 'travaux' : infos.blocage ? 'bloque' : Object.keys(manque).length ? 'manque' : 'pret';
      liste.push({ id, infos, etat, manque });
    }
  }
  return liste.sort((a, b) => ORDRE[a.etat] - ORDRE[b.etat] || a.infos.niveau - b.infos.niveau);
}

function texteDeLEtat({ infos, etat, manque }) {
  if (etat === 'manque') return texte(ZONE, 'chantiers.manque', { liste: Object.entries(manque).map(([id, n]) => `${n} ${nomDeRessource(id).toLowerCase()}`).join(', ') });
  if (etat === 'bloque') return infos.texteDuBlocage || texte(ZONE, 'chantiers.bloque');
  return texte(ZONE, `chantiers.${etat}`);
}

function ligne(batiment, signal) {
  const { id, infos, etat } = batiment;
  const element = creer('button.chantiers-ligne', { type: 'button', 'data-etat': etat }, [
    creer('img.chantiers-image', { src: new URL(imageDuBatiment(id), RACINE_DU_DEPOT).href, alt: '' }),
    creer('span.chantiers-textes', {}, [
      creer('strong', { texte: nomDuBatiment(id) }),
      creer('span', { texte: texte(ZONE, infos.niveau > 0 ? 'chantiers.niveau' : 'chantiers.ruine', { n: infos.niveau, max: infos.niveauMax ?? '' }) }),
    ]),
    creer('span.chantiers-etat', { texte: texteDeLEtat(batiment) }),
  ]);
  surTap(element, () => ouvrirLAmelioration(id), signal);
  return element;
}

function monter(_options, signal) {
  const corps = creer('div.chantiers-liste');
  const remplir = () => {
    const liste = batimentsAAmeliorer();
    const signature = JSON.stringify(liste.map(({ id, etat, infos, manque }) => [id, etat, infos.niveau, manque]));
    if (corps.dataset.signature === signature) return;
    corps.dataset.signature = signature;
    corps.replaceChildren(...(liste.length ? liste.map((batiment) => ligne(batiment, signal)) : [creer('p.chantiers-vide', { texte: texte(ZONE, 'chantiers.vide') })]));
  };
  remplir();
  const minuterie = setInterval(remplir, lireDonnees(ZONE).chantiers.rafraichissementMs);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  return creer('section.chantiers', {}, [creer('h2', { texte: texte(ZONE, 'chantiers.titre') }), corps]);
}

// Le bouton : caché tant qu'aucun bâtiment n'est à améliorer ; son chiffre, les améliorations possibles tout de suite.
export function poserLeBoutonDesChantiers() {
  const compte = creer('span.chantiers-compte');
  const bouton = creer('button.bouton.secondaire.chantiers-bouton', { type: 'button', hidden: true, 'aria-label': texte(ZONE, 'chantiers.titre') }, [creer('span', { texte: texte(ZONE, 'chantiers.bouton') }), compte]);
  surTap(bouton, () => ouvrirPanneau(PANNEAU_DES_CHANTIERS));
  placeDansLaBarre('chantiers', bouton);
  const relire = () => {
    let liste = [];
    try { liste = batimentsAAmeliorer(); } catch { return; } // partie pas encore chargée
    const prets = liste.filter(({ etat }) => etat === 'pret').length;
    // Pas pendant le tutoriel : le bouton n'arrive qu'une fois les premiers pas finis (il ne doit pas distraire).
    const tutoriel = partieDe('socle/progression')?.tutoriel;
    bouton.hidden = liste.length === 0 || !(tutoriel?.fini || tutoriel?.passe);
    compte.textContent = prets ? String(prets) : '';
    compte.hidden = !prets;
  };
  ecouter('partie_chargee', relire);
  setInterval(relire, lireDonnees(ZONE).chantiers.rafraichissementMs);
}

declarerPanneau(PANNEAU_DES_CHANTIERS, monter);
