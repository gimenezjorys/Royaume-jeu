// La carte « nom du royaume » (phase 8, mission Jorys 5 ; V3-JB7) : Aubin fait nommer le royaume une fois le manoir
// libéré (« c'est chez toi »). Le nom rangé, royaume_nomme l'annonce (V3-PA3 y propose le personnage).
// Un champ de texte rempli d'une proposition, « Une autre idée » (la proposition suivante) et « Valider ». Le nom est
// rangé par nommerLeRoyaume (noyau, Paulin 2) ; un champ vide garde la proposition.
// Réglages : data/socle/progression/tutoriel.json, clé royaume ; textes : dialogues.fr.json (royaume.*).
// Mise en page : le voile des fenêtres, le champ du village (village-champ) et quetes.css (« carte du nom du royaume »).

import { creer, surTap } from '../interface/interface.js';
import { chargerLeStyleDesQuetes } from './cartes.js';
import { donneesDuTutoriel, replique } from './donneesDuTutoriel.js';
import { emettre, nomDuRoyaume, nommerLeRoyaume } from '../noyau/noyau.js';

let carte = null;

function proposition(rang) {
  return replique(`royaume.proposition.${(rang % donneesDuTutoriel().royaume.propositions) + 1}`);
}

// Ouvre la carte (une seule à la fois) ; auBout est appelé une fois le nom rangé.
export function demanderLeNomDuRoyaume({ mentor, auBout }) {
  fermerLeNomDuRoyaume();
  chargerLeStyleDesQuetes();
  let rang = 0;
  const champ = creer('input.village-champ.royaume-champ', { type: 'text', maxlength: String(donneesDuTutoriel().royaume.longueurMax), autocomplete: 'off', spellcheck: 'false' });
  champ.value = proposition(rang);
  const autre = creer('button.bouton.secondaire.royaume-autre', { type: 'button', texte: replique('royaume.autre') });
  const valider = creer('button.bouton.royaume-valider', { type: 'button', texte: replique('royaume.valider') });
  surTap(autre, () => { rang += 1; champ.value = proposition(rang); });
  surTap(valider, () => {
    nommerLeRoyaume(champ.value.trim() || proposition(rang));
    fermerLeNomDuRoyaume();
    emettre('royaume_nomme', { nom: nomDuRoyaume() });
    auBout?.();
  });
  champ.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') valider.click(); });
  const boutons = creer('div.royaume-boutons', {}, [autre, valider]);
  carte = creer('div.voile.royaume', {}, [creer('div.absence-carte.royaume-carte', {}, [
    creer('h2.absence-titre', { texte: replique('royaume.titre') }),
    creer('p', { texte: replique('royaume.question', { mentor }) }),
    champ,
    boutons,
  ])]);
  document.getElementById('interface').append(carte);
}

export function fermerLeNomDuRoyaume() {
  carte?.remove();
  carte = null;
}
