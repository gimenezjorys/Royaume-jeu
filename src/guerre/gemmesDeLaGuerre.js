// Les gemmes dans la guerre (phase 8, mission Jorys 2 ; document §3.7) : finir tout de suite le chantier d'un bâtiment de
// la guerre (amélioration ou étape de rénovation, défenses comprises), sur le modèle du tycoon : le prix suit le temps qui
// reste (coutPourFinir de socle/economie), l'offre se confirme sur l'écran des gemmes. Jamais imposé : le chantier finit
// aussi tout seul. Les offres vont dans le groupe commun « chantiers » de l'écran des gemmes (onglet Accélérer), avec
// la ville et le tycoon (registre à plusieurs domaines de la mission Romain 3) ; comme eux, elles donnent reste et
// accelerer(secondes), et Finir tout de suite paie en un toucher, ou ouvre la fenêtre Accélérer s'il manque des gemmes.

import { texte } from '../socle/noyau/noyau.js';
import { accelererChantier, coutPourFinir, declarerOffres } from '../socle/economie/economie.js';
import { finirOuAccelerer } from '../socle/economie/accelerationVue.js';
import { ZONE, batiment, fichesDesBatiments } from './etat.js';
import { nomDuBatiment } from './batiments.js';

export const GROUPE_DES_CHANTIERS = 'chantiers';
const SECONDES_PAR_MINUTE = 60;

// Le chantier est payé ; il ne reste que le temps : le prochain tic de l'horloge le termine.
function finirLeChantier(idBatiment) {
  const { chantier } = batiment(idBatiment);
  if (chantier) chantier.reste = 0;
}

// Pour la fenêtre Améliorer et le panneau des défenses : le prix pour finir ce chantier et ce qui ouvre l'écran des
// gemmes, ou null sans chantier.
export function finirEnGemmes(idBatiment) {
  const chantier = batiment(idBatiment)?.chantier;
  return chantier ? { cout: coutPourFinir(chantier.reste), auTap: () => finirOuAccelerer(idBatiment) } : null;
}

function offresDeChantier() {
  return fichesDesBatiments().filter((fiche) => batiment(fiche.id)?.chantier).map((fiche) => {
    const { chantier } = batiment(fiche.id);
    const nom = nomDuBatiment(fiche.id, Math.max(1, chantier.niveau));
    return {
      id: fiche.id,
      titre: chantier.niveau > 0 ? texte(ZONE, 'gemmes.chantier.titre', { batiment: nom, n: chantier.niveau }) : texte(ZONE, 'gemmes.chantier.renovation', { batiment: nom }),
      detail: texte(ZONE, 'gemmes.chantier.detail', { m: Math.ceil(chantier.reste / SECONDES_PAR_MINUTE) }),
      cout: coutPourFinir(chantier.reste),
      reste: chantier.reste,
      acheter: () => finirLeChantier(fiche.id),
      accelerer: (secondes) => accelererChantier(batiment(fiche.id), secondes),
    };
  });
}

export function brancherLesGemmesDeLaGuerre() {
  declarerOffres(GROUPE_DES_CHANTIERS, offresDeChantier, { onglet: 'accelerer' });
}
