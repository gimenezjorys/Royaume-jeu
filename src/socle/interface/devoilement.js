// Le dévoilement dans l'interface (V1, mission B2 ; V2, mission S) : un bouton ou un système que le tutoriel n'a pas
// encore dévoilé est caché, jamais retiré (docs/pieges.md, « on cache, on ne retire pas »). La table (ids, sélecteurs,
// étapes) est dans data/socle/progression, clé devoilement.systemes ; socle/progression dit ce qui est dévoilé
// (estDevoile, systemesDeLInterface) et émet systeme_devoile. La règle CSS .pas-devoile est dans interface.css.

import { ecouter } from '../noyau/noyau.js';
import { systemesDeLInterface } from '../progression/progression.js';

const CLASSE = 'pas-devoile';

function suivreLeDevoilement() {
  for (const { selecteur, devoile } of systemesDeLInterface()) {
    for (const element of document.querySelectorAll(selecteur)) element.classList.toggle(CLASSE, !devoile);
  }
}

// Un élément posé plus tard (une barre refaite) reçoit sa classe au tour suivant.
function suivreAuTourSuivant() {
  suivreLeDevoilement();
  setTimeout(suivreLeDevoilement, 0);
}

for (const nom of ['partie_chargee', 'tutoriel_etape', 'tutoriel_termine', 'systeme_devoile', 'etat_synchronise', 'ecran_redimensionne']) ecouter(nom, suivreAuTourSuivant);
