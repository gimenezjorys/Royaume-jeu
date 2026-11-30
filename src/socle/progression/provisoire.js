// Provisoire (V1, mission B2), à retirer quand les vrais noms sont dans main :
// 1. Tant que l'interface (Paulin) ne lit pas estDevoile, les boutons pas encore dévoilés sont cachés ici par leur
//    sélecteur (devoilement.js) : cachés, pas retirés (docs/pieges.md, règle « on cache, on ne retire pas »).
// 2. Tant que la pastille « Toi : × 2 » de R1 (Romain) n'est pas dans main, une pastille simple s'affiche ici dans un
//    intérieur où le bonus du travail à la main est actif (facteurDeTravail du tycoon).

import { ecouter, lireDonnees, surChaqueTic, texte } from '../noyau/noyau.js';
import { interieurOuvert } from '../rendu/rendu.js';
import { facteurDeTravail } from '../../tycoon/travail.js';
import { systemesDeLInterface } from './devoilement.js';

const ZONE = 'socle/progression';

function reglages() {
  return lireDonnees(ZONE).devoilement.provisoire;
}

// ----- 1. Les boutons cachés -----

let feuille = null;

function cacherCeQuiNEstPasDevoile() {
  feuille ??= document.head.appendChild(document.createElement('style'));
  const caches = systemesDeLInterface().filter((systeme) => !systeme.devoile).map((systeme) => systeme.selecteur);
  feuille.textContent = caches.length ? `${caches.join(',\n')} { visibility: hidden !important; pointer-events: none !important; }` : '';
}

// ----- 2. La pastille « Toi : × n » -----

// Le bâtiment dont l'intérieur est ouvert (parmi ceux qui ont un bonus de travail), ou null.
function batimentOuvert() {
  return reglages().batimentsDuTravail.find((id) => interieurOuvert(id)) ?? null;
}

// Le facteur du travail à la main, écrit pour une phrase : « 2 », « 1,5 ».
export function facteurAffiche(idBatiment = batimentOuvert() ?? reglages().batimentsDuTravail[0]) {
  let facteur = 1;
  try {
    facteur = facteurDeTravail(idBatiment);
  } catch {
    return '';
  }
  if (facteur <= 1) facteur = 1 + lireDonnees('tycoon').travailALaMain.bonus;
  return String(Math.round(facteur * 10) / 10).replace('.', texte(ZONE, 'nombre.virgule'));
}

let pastille = null;
const STYLE_DE_LA_PASTILLE = {
  position: 'absolute', top: 'calc(62 * var(--u))', left: '50%', translate: '-50% 0', zIndex: '30', pointerEvents: 'none',
  padding: 'calc(3 * var(--u)) calc(10 * var(--u))', borderRadius: 'calc(12 * var(--u))', background: '#3b7d2a', color: '#fff',
  font: 'bold calc(14 * var(--u)) sans-serif', boxShadow: '0 calc(2 * var(--u)) calc(4 * var(--u)) rgba(0,0,0,.35)', visibility: 'hidden',
};

function montrerLaPastille() {
  const id = batimentOuvert();
  let actif = false;
  try {
    actif = Boolean(id) && facteurDeTravail(id) > 1;
  } catch {
    actif = false;
  }
  if (!pastille) {
    pastille = document.createElement('div');
    pastille.className = 'toi-double';
    Object.assign(pastille.style, STYLE_DE_LA_PASTILLE);
    document.getElementById('interface')?.appendChild(pastille);
  }
  pastille.style.visibility = actif ? 'visible' : 'hidden';
  if (actif) pastille.textContent = texte(ZONE, 'provisoire.toi', { facteur: facteurAffiche(id) });
}

export function brancherLeProvisoire() {
  for (const nom of ['partie_chargee', 'tutoriel_etape', 'tutoriel_termine', 'systeme_devoile']) ecouter(nom, cacherCeQuiNEstPasDevoile);
  surChaqueTic(montrerLaPastille);
}
