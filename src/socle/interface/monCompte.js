// La fenêtre « Mon compte » (V2, G3+ ; demande de la mission C, obligatoire avant d'ouvrir le jeu au public), ouverte
// depuis l'écran du manoir (accueilDuJeu.js) quand on est connecté :
// - changer son mot de passe (ancien, nouveau, nouveau confirmé) ; un mot de passe posé par un administrateur
//   (motDePasseAChanger) ouvre cette fenêtre d'elle-même, et elle ne se ferme qu'une fois le mot de passe changé ;
// - effacer son compte, en deux confirmations (taper son pseudo, puis son mot de passe) ; la partie de ce téléphone
//   reste, et on revient à l'accueil sans compte ;
// - « Tes données » : ce que le serveur garde, pourquoi, combien de temps, comment tout effacer.
// Le serveur et le noyau font le travail (changerLeMotDePasse, supprimerSonCompte) ; textes : data/socle/interface.

import { changerLeMotDePasse, ecouter, lireDonnees, motDePasseAChanger, pseudoConnecte, supprimerSonCompte, texte } from '../noyau/noyau.js';
import { retenirSansCompte } from './compte.js';
import { creer } from './elements.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_DE_MON_COMPTE, PANNEAU_DES_DONNEES, PANNEAU_DE_L_EFFACEMENT, PANNEAU_DU_MOT_DE_PASSE } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';

function bouton(classe, libelle, signal, auTap) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: libelle });
  surTap(element, auTap, signal);
  return element;
}

function champ(nom, cleDuTexte, remplissage) {
  return creer('input.village-champ.compte-champ', { type: nom === 'pseudo' ? 'text' : 'password', name: nom, autocomplete: remplissage, autocapitalize: 'none', spellcheck: 'false', placeholder: texte(ZONE, cleDuTexte) });
}

// Le texte d'un refus du serveur : celui de cette fenêtre s'il existe, sinon celui du village.
function refus(raison) {
  const propres = lireDonnees(ZONE).monCompte.refusPropres;
  return texte(ZONE, propres.includes(raison) ? `moncompte.refus.${raison}` : `village.refus.${raison ?? 'erreur'}`);
}

// ----- Le menu -----

function monterMonCompte(donnees, signal) {
  return creer('section.compte.mon-compte', {}, [
    creer('h2', { texte: texte(ZONE, 'moncompte.titre') }),
    creer('p.compte-explication', { texte: texte(ZONE, 'moncompte.connecte', { pseudo: pseudoConnecte() ?? '' }) }),
    creer('div.mon-compte-choix', {}, [
      bouton('mon-compte-mot-de-passe', texte(ZONE, 'moncompte.mot_de_passe'), signal, () => ouvrirPanneau(PANNEAU_DU_MOT_DE_PASSE)),
      bouton('secondaire.mon-compte-donnees', texte(ZONE, 'moncompte.donnees'), signal, () => ouvrirPanneau(PANNEAU_DES_DONNEES)),
      bouton('secondaire.mon-compte-effacer', texte(ZONE, 'moncompte.effacer'), signal, () => ouvrirPanneau(PANNEAU_DE_L_EFFACEMENT)),
    ]),
  ]);
}

// ----- Changer mon mot de passe -----

function monterLeMotDePasse({ force = false }, signal) {
  const ancien = champ('ancien', 'motdepasse.ancien', 'current-password');
  const nouveau = champ('nouveau', 'motdepasse.nouveau', 'new-password');
  const confirme = champ('confirme', 'motdepasse.confirme', 'new-password');
  const avis = creer('p.compte-avis', { role: 'status' });
  const valider = bouton('mot-de-passe-valider', texte(ZONE, 'motdepasse.valider'), signal, async () => {
    if (valider.disabled) return;
    if (nouveau.value !== confirme.value) { avis.textContent = texte(ZONE, 'motdepasse.different'); return; }
    if (nouveau.value === ancien.value) { avis.textContent = texte(ZONE, 'motdepasse.identique'); return; }
    valider.disabled = true;
    avis.textContent = texte(ZONE, 'village.attente');
    const resultat = await changerLeMotDePasse(ancien.value, nouveau.value);
    valider.disabled = false;
    if (!resultat.ok) { avis.textContent = refus(resultat.raison); return; }
    fermerPanneau(PANNEAU_DU_MOT_DE_PASSE);
    afficherMessage(ZONE, 'motdepasse.fait');
  });
  confirme.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') valider.click(); }, { signal });
  return creer(`section.compte.mot-de-passe${force ? '.force' : ''}`, {}, [
    creer('h2', { texte: texte(ZONE, 'motdepasse.titre') }),
    creer('p.compte-explication', { texte: texte(ZONE, force ? 'motdepasse.force' : 'motdepasse.explication') }),
    creer('div.compte-champs.mot-de-passe-champs', {}, [ancien, nouveau, confirme]),
    creer('p.compte-regles', { texte: texte(ZONE, 'motdepasse.regle') }),
    avis,
    creer('div.compte-boutons', {}, [valider]),
  ]);
}

// Un mot de passe posé par un administrateur : la fenêtre s'ouvre d'elle-même, sans croix, et revient si on la ferme
// autrement (Retour du téléphone) tant que le mot de passe n'est pas changé.
export function exigerLeNouveauMotDePasse() {
  if (!pseudoConnecte() || !motDePasseAChanger()) return false;
  if (document.querySelector('.mot-de-passe.force')) return true;
  const contenu = ouvrirPanneau(PANNEAU_DU_MOT_DE_PASSE, { force: true }, { fermerDehors: false });
  const croix = contenu?.closest('.fenetre')?.querySelector('.fenetre-croix');
  if (croix) croix.hidden = true; // on cache, on ne retire pas (piège 22)
  return true;
}

// ----- Effacer mon compte : deux confirmations -----

function monterLEffacement(donnees, signal) {
  const pseudo = pseudoConnecte() ?? '';
  const saisie = champ('pseudo', 'effacer.pseudo', 'off');
  const motDePasse = champ('mot_de_passe', 'effacer.mot_de_passe', 'current-password');
  const avis = creer('p.compte-avis', { role: 'status' });
  const etape1 = creer('div.effacer-etape', {}, [creer('p.effacer-consigne', { texte: texte(ZONE, 'effacer.etape1', { pseudo }) }), saisie]);
  const etape2 = creer('div.effacer-etape', { hidden: '' }, [creer('p.effacer-consigne', { texte: texte(ZONE, 'effacer.etape2') }), motDePasse]);
  const garder = bouton('secondaire.effacer-garder', texte(ZONE, 'effacer.annuler'), signal, () => fermerPanneau(PANNEAU_DE_L_EFFACEMENT));
  const continuer = bouton('danger.effacer-continuer', texte(ZONE, 'effacer.continuer'), signal, () => {
    if (saisie.value.trim().toLowerCase() !== pseudo.toLowerCase()) { avis.textContent = texte(ZONE, 'effacer.mauvais_pseudo'); return; }
    avis.textContent = '';
    etape1.hidden = true;
    continuer.hidden = true;
    etape2.hidden = false;
    effacer.hidden = false;
  });
  const effacer = bouton('danger.effacer-valider', texte(ZONE, 'effacer.valider'), signal, async () => {
    if (effacer.disabled) return;
    effacer.disabled = true;
    avis.textContent = texte(ZONE, 'village.attente');
    const resultat = await supprimerSonCompte(motDePasse.value);
    if (!resultat.ok) { effacer.disabled = false; avis.textContent = refus(resultat.raison); return; }
    // Sans compte désormais : l'accueil ne redemande pas de se connecter, la partie de ce téléphone continue en solo.
    retenirSansCompte();
    avis.textContent = texte(ZONE, 'effacer.fait');
    fermerPanneau(PANNEAU_DE_L_EFFACEMENT);
    fermerPanneau(PANNEAU_DE_MON_COMPTE);
    setTimeout(() => window.location.reload(), lireDonnees(ZONE).monCompte.retourALAccueilMs); // piège 47 : au tour suivant
  });
  effacer.hidden = true;
  return creer('section.compte.effacer', {}, [
    creer('h2', { texte: texte(ZONE, 'effacer.titre') }),
    creer('p.compte-explication.effacer-explication', { texte: texte(ZONE, 'effacer.explication') }),
    etape1, etape2, avis,
    creer('div.compte-boutons', {}, [garder, continuer, effacer]),
  ]);
}

// ----- Tes données -----

function monterLesDonnees(donnees, signal) {
  const lignes = lireDonnees(ZONE).monCompte.donnees.map((id) => creer('li.donnees-ligne', {}, [
    creer('strong', { texte: texte(ZONE, `donnees.${id}.quoi`) }),
    creer('span', { texte: texte(ZONE, `donnees.${id}.pourquoi`) }),
    creer('em', { texte: texte(ZONE, `donnees.${id}.duree`) }),
  ]));
  return creer('section.compte.donnees', {}, [
    creer('h2', { texte: texte(ZONE, 'donnees.titre') }),
    creer('p.compte-explication', { texte: texte(ZONE, 'donnees.intro') }),
    creer('ul.donnees-liste', {}, lignes),
    creer('p.compte-explication', { texte: texte(ZONE, 'donnees.effacer') }),
    pseudoConnecte() ? creer('div.compte-boutons', {}, [bouton('secondaire.donnees-effacer', texte(ZONE, 'moncompte.effacer'), signal, () => ouvrirPanneau(PANNEAU_DE_L_EFFACEMENT))]) : null,
  ]);
}

// Fermée par le Retour du téléphone alors que le mot de passe est encore à changer : elle revient.
ecouter('fenetre_fermee', ({ nom }) => { if (nom === PANNEAU_DU_MOT_DE_PASSE) setTimeout(exigerLeNouveauMotDePasse); });

declarerPanneau(PANNEAU_DE_MON_COMPTE, monterMonCompte);
declarerPanneau(PANNEAU_DU_MOT_DE_PASSE, monterLeMotDePasse);
declarerPanneau(PANNEAU_DE_L_EFFACEMENT, monterLEffacement);
declarerPanneau(PANNEAU_DES_DONNEES, monterLesDonnees);
