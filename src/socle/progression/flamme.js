// La flamme de la série (V3-JB2, F7) : une petite flamme dessinée en CSS et le nombre de jours d'affilée, posées sur le
// bouton « Quêtes » de la barre du bas (socle/interface le crée ; on y ajoute un élément, on ne le retire jamais : on le
// cache quand la série est à zéro). Relue au chargement, à chaque nouveau jour et chez un suiveur à chaque état reçu.

import { ecouter, partieDe, texte } from '../noyau/noyau.js';
import { creer } from '../interface/interface.js';
import { chargerLeStyleDesQuetes } from './cartes.js';

const ZONE = 'socle/progression';
const SELECTEUR_DU_BOUTON = '.barre-bas [data-bouton="quetes"]';

function elementDeLaFlamme() {
  const bouton = document.querySelector(SELECTEUR_DU_BOUTON);
  if (!bouton) return null;
  let flamme = bouton.querySelector('.serie-flamme');
  if (!flamme) {
    chargerLeStyleDesQuetes();
    flamme = creer('span.serie-flamme', {}, [creer('span.serie-flamme-feu'), creer('span.serie-flamme-nombre')]);
    bouton.append(flamme);
  }
  return flamme;
}

function mettreAJourLaFlamme() {
  const jours = partieDe(ZONE)?.serie?.jours ?? 0;
  const flamme = elementDeLaFlamme();
  if (!flamme) return;
  flamme.hidden = jours <= 0;
  flamme.title = texte(ZONE, 'serie.flamme', { n: jours });
  flamme.querySelector('.serie-flamme-nombre').textContent = String(jours);
}

// À appeler une fois (panneauQuetes.js le fait en se chargeant).
export function brancherLaFlamme() {
  for (const nom of ['partie_chargee', 'quotidien_renouvele', 'etat_synchronise']) ecouter(nom, mettreAJourLaFlamme);
}
