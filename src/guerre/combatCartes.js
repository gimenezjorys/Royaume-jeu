// Le HTML du combat, par-dessus la scène de socle/rendu (phase 8, mission Jorys 4 ; T32, T33, T34, P37).
// En bas, un rond par combattant (V1, mission A2) : son portrait est le bouton de sa compétence (un anneau montre la
// recharge, il brille quand elle est prête), avec sa vie dessous et son ultime dessus (sa jauge ; il brille quand elle
// est pleine). Sur le champ, une zone à toucher par ennemi : elle pose la marque de la cible (marquerLaCible).
// En haut à droite : Auto, ×2, Passer, Fuir ; à gauche sous la barre du haut, « Mené par toi » tant que le butin doublé est en jeu.
// Avant un combat d'attaque lancé par le joueur, l'écran de préparation (preparation.js, V1 mission A1) par-dessus.
// V1, mission A4 : le rapport montre les étoiles d'une victoire (et les gemmes des 3 étoiles), et après une défaite d'attaque
// la part de butin gardée, un conseil et Rejouer ; la préparation dit quel couloir l'ennemi a renforcé.
// À la fin : le résultat (issue, butin, expérience) et Continuer. Les boutons sont cachés, jamais retirés : un doigt
// peut être dessus (règle de docs/contrats.md, socle/rendu).
// V3-R5 (zone prêtée à Romain) : les commandes sont en colonne à droite et la barre de la ville est cachée pendant le
// combat (classe combat-fini de la racine : elle revient avec le résultat) ; le résultat arrive delaiDuResultatMs après
// le dernier coup (le vaincu a le temps de tomber), dans le cadre parchemin du kit, avec les portraits de l'équipe ;
// le butin s'envole de sa ligne vers ses compteurs.
// Textes : data/guerre/textes.fr.json, clés combat.*. Style : guerre.css (« Combat »).

import { texte } from '../socle/noyau/noyau.js';
import { nomDeRessource } from '../socle/economie/economie.js';
import { creer, surTap } from '../socle/interface/interface.js';
import { envolerGain } from '../socle/effets/effets.js';
import { ZONE, donnees } from './etat.js';
import { AVANT, autoActif, basculerAuto } from './formation.js';
import { herosDe } from './heros.js';
import { imageDeLEtoile, imageDeLaCapacite } from './images.js';
import {
  changerLaVitesse, cibleMarquee, combatEnCours, competencePrete, encoreMene, fuir, lancerCapacite, lancerUltime, marquerLaCible,
  passerLeCombat, peutPasser, peutRejouer, rejouerLeCombat, ultimePret,
} from './combat.js';
import { ouvrirLaPreparation } from './preparation.js';
import { ouvrirSceneDeCombat, placesDuCombat } from '../socle/rendu/rendu.js';

// Trois étoiles dont les n premières sont pleines : l'image de l'étoile si le registre l'a, sinon ★ et ☆.
function etoilesDeLaNote(n) {
  const image = imageDeLEtoile();
  const phrase = t(n > 1 ? 'etoilesPlusieurs' : 'etoiles', { n });
  return creer('p.combat-etoiles', { title: phrase, 'aria-label': phrase }, [0, 1, 2].map((i) => (image
    ? creer(`img.combat-etoile${i < n ? '' : '.combat-etoile-vide'}`, { src: adresse(image), alt: '' })
    : creer(`span.combat-etoile${i < n ? '' : '.combat-etoile-vide'}`, { texte: i < n ? '★' : '☆' }))));
}

const FEUILLE_DE_STYLE = new URL('./guerre.css', import.meta.url).href;
const RACINE_DU_DEPOT = new URL('../../', import.meta.url);

function chargerLeStyle() {
  if (!document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) document.head.append(creer('link', { rel: 'stylesheet', href: FEUILLE_DE_STYLE }));
}

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

function t(cle, variables) {
  return texte(ZONE, `combat.${cle}`, variables);
}

function bouton(classe, libelle, action) {
  const element = creer(`button.bouton.${classe}`, { type: 'button', texte: libelle });
  surTap(element, action);
  return element;
}

function texteDuLot(lot) {
  return Object.entries(lot).filter(([, n]) => n > 0).map(([id, n]) => `${Math.floor(n)} ${nomDeRessource(id).toLowerCase()}`).join(', ');
}

// Le rond d'un combattant : pour qui a une compétence, c'est son bouton (portrait, anneau de recharge, icône de la
// capacité si le registre l'a) ; un bataillon de troupes n'a que son portrait. L'ultime est un petit bouton au-dessus.
function carteDe(unite) {
  const vie = creer('div.combat-vie', {}, [creer('i')]);
  const portrait = creer('img.combat-portrait', { src: adresse(unite.portrait ?? unite.image), alt: '' });
  const boutons = {};
  let rond = creer('div.combat-rond', {}, [portrait]);
  let nom = unite.nom;
  if (unite.competence) {
    nom = texte(ZONE, `capacite.${unite.competence}`);
    const icone = imageDeLaCapacite(unite.competence);
    rond = creer('button.combat-rond.combat-competence', { type: 'button', 'aria-label': nom }, [portrait, icone && creer('img.combat-icone', { src: adresse(icone), alt: '' })]);
    surTap(rond, () => lancerCapacite(unite.uid));
    boutons.competence = rond;
  }
  if (unite.ultime) boutons.ultime = bouton('combat-ultime', texte(ZONE, `capacite.${unite.ultime}`), () => lancerUltime(unite.uid));
  const carte = creer('div.combat-carte', { 'data-uid': unite.uid }, [boutons.ultime, rond, vie, creer('span.combat-nom', { texte: nom })]);
  return { carte, vie: vie.firstChild, ...boutons };
}

// Une zone à toucher par ennemi, posée sur lui : elle marque la cible, et dessine la marque.
function cibleDe(unite) {
  const cible = creer('button.combat-cible', { type: 'button', 'aria-label': t('cible', { nom: unite.nom }) });
  surTap(cible, () => marquerLaCible(unite.cle));
  return cible;
}

// Les portraits de l'équipe dans le résultat : ceux qui sont tombés sont grisés.
function portraitsDe(equipe) {
  return creer('div.combat-equipe', {}, equipe.map((unite) => creer(`img.combat-membre${unite.vie > 0 ? '' : '.combat-membre-tombe'}`, { src: adresse(unite.portrait ?? unite.image), alt: unite.nom })));
}

// Le butin part de sa ligne du résultat vers les compteurs de la barre du haut (les sensations du socle).
function envolerLeButin(butin, ligne) {
  const cadre = ligne.getBoundingClientRect();
  if (!cadre.width) return;
  for (const [id, n] of Object.entries(butin || {})) if (n > 0) envolerGain(id, n, { x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 });
}

// Monte le HTML dans #interface. revenir : ce que fait Continuer ; delaiDuResultatMs : le temps laissé au dernier coup
// avant le résultat. Renvoie { mettreAJour, retirer, cibleMarquee } (cibleMarquee : la clé de l'ennemi marqué, ou null).
export function monterLesCartesDuCombat({ revenir, delaiDuResultatMs = 0 }) {
  chargerLeStyle();
  const combat = combatEnCours();
  combat.aLEcran = true; // montré au joueur jusqu'à ce qu'il soit oublié (combatALEcran)
  const cartes = new Map(combat.equipe.map((unite) => [unite.uid, carteDe(unite)]));
  const auto = bouton('combat-auto', t('auto'), () => basculerAuto());
  const vitesse = bouton('combat-vitesse', t('vitesse', { n: combat.acceleration }), () => { vitesse.textContent = t('vitesse', { n: changerLaVitesse() }); });
  const passer = bouton('combat-passer', t('passer'), () => passerLeCombat());
  const fuite = bouton('combat-fuir', t('fuir'), () => fuir());
  const commandes = creer('div.combat-commandes', {}, [auto, vitesse, passer, fuite]);
  const resultat = creer('div.combat-resultat', { hidden: true });
  const rangee = creer('div.combat-cartes', {}, [...cartes.values()].map((c) => c.carte));
  const cibles = new Map(combat.ennemis.map((unite) => [unite.cle, cibleDe(unite)]));
  const champ = creer('div.combat-cibles', {}, [...cibles.values()]);
  const texteMene = t('mene', { n: donnees().combat.meneParLeJoueur });
  const mene = creer('p.combat-mene', { texte: texteMene });
  const racine = creer('div.combat-html', {}, [champ, mene, commandes, resultat, rangee]);
  document.getElementById('interface').append(racine);
  const avis = combat.appris ? t('attendent', { couloir: t(`couloirOu.${combat.appris}`) }) : '';
  const preparation = combat.enPreparation ? ouvrirLaPreparation(combat, { avis }) : null;
  let resultatAffiche = false;
  let finDepuis = null; // l'heure (performance.now) où l'issue a été vue

  function afficherLeResultat(fini) {
    resultatAffiche = true;
    racine.classList.add('combat-fini');
    const lot = texteDuLot(fini.butin || {});
    const heros = fini.equipe.some((u) => herosDe(u.uid));
    resultat.className = `combat-resultat combat-${fini.issue}`;
    // append écrirait « null » pour la ligne d'expérience absente : elle est retirée de la liste.
    const perdu = fini.issue === 'defaite' && fini.chute; // un combat d'attaque perdu : une part du butin et un conseil
    const part = Math.round(100 * donnees().combat.partEnCasDeDefaite);
    resultat.append(...[
      creer('p.combat-issue', { texte: t(`issue.${fini.issue}`) }),
      fini.etoiles > 0 ? etoilesDeLaNote(fini.etoiles) : null,
      fini.meneParLeJoueur ? creer('p.combat-detail.combat-mene-gagne', { texte: texteMene }) : null,
      portraitsDe(fini.equipe),
      creer('p.combat-detail.combat-butin', { texte: perdu ? t('butinDefaite', { part, lot: lot || t('rien') }) : lot ? t('butin', { lot }) : t('rien') }),
      fini.gemmes > 0 ? creer('p.combat-detail.combat-gemmes', { texte: t('gemmesDesEtoiles', { n: fini.gemmes }) }) : null,
      fini.experience > 0 && heros ? creer('p.combat-detail', { texte: t('experience', { n: fini.experience }) }) : null,
      perdu ? creer('p.combat-detail.combat-conseil', { texte: t('conseil', { couloir: t(`couloirDu.${fini.chute}`) }) }) : null,
      creer('div.combat-suite', {}, [
        peutRejouer() ? bouton('combat-rejouer', t('rejouer'), () => { if (rejouerLeCombat()) ouvrirSceneDeCombat(); }) : null,
        bouton('combat-continuer', t('continuer'), revenir),
      ].filter(Boolean)),
    ].filter(Boolean));
    resultat.hidden = false;
    envolerLeButin(fini.butin, resultat.querySelector('.combat-butin'));
  }

  function mettreAJourUneCarte(unite, dessin, fini) {
    dessin.vie.style.width = `${Math.max(0, (100 * unite.vie) / unite.vieMax)}%`;
    dessin.carte.classList.toggle('combat-devant', unite.ligne === AVANT);
    dessin.carte.classList.toggle('combat-tombe', unite.vie <= 0);
    const enJeu = !fini && !combatEnCours().enPreparation;
    if (dessin.competence) {
      dessin.competence.style.setProperty('--part', String(1 - unite.recharge / (unite.rechargeMax || 1)));
      dessin.competence.disabled = !enJeu || !competencePrete(unite);
      dessin.competence.classList.toggle('combat-prete', enJeu && competencePrete(unite));
    }
    if (dessin.ultime) {
      dessin.ultime.style.setProperty('--part', String(unite.jauge / donnees().combat.ultime.jauge));
      dessin.ultime.disabled = !enJeu || !ultimePret(unite);
      dessin.ultime.classList.toggle('combat-pleine', enJeu && ultimePret(unite));
    }
  }

  // Chaque zone à toucher suit la place de son ennemi dans la scène ; la marque est sur l'ennemi visé.
  function mettreAJourLesCibles(enCours) {
    const marque = cibleMarquee();
    for (const { cle, x, y, taille } of placesDuCombat()) {
      const cible = cibles.get(cle);
      if (!cible) continue;
      const place = `${x} ${y} ${taille}`;
      if (cible.dataset.place !== place) {
        cible.dataset.place = place;
        for (const [nom, valeur] of [['left', x], ['top', y], ['width', taille], ['height', taille]]) cible.style[nom] = `calc(${valeur} * var(--u))`;
      }
      cible.classList.toggle('combat-marque', cle === marque);
      cible.hidden = enCours.ennemis.find((u) => u.cle === cle).vie <= 0;
    }
  }

  function mettreAJour() {
    const enCours = combatEnCours();
    if (!enCours) return;
    const fini = Boolean(enCours.issue);
    for (const unite of enCours.equipe) mettreAJourUneCarte(unite, cartes.get(unite.uid), fini);
    // L'ordre des cartes suit la formation (devant d'abord).
    enCours.equipe.forEach((unite, i) => { cartes.get(unite.uid).carte.style.order = String(i); });
    auto.classList.toggle('combat-actif', autoActif());
    preparation?.mettreAJour();
    rangee.hidden = enCours.enPreparation;
    champ.hidden = fini || enCours.enPreparation;
    if (!champ.hidden) mettreAJourLesCibles(enCours);
    mene.hidden = fini || enCours.enPreparation || !encoreMene();
    commandes.hidden = fini;
    passer.hidden = !peutPasser();
    vitesse.hidden = enCours.enPreparation;
    if (fini) finDepuis ??= performance.now();
    if (fini && !resultatAffiche && performance.now() - finDepuis >= delaiDuResultatMs) afficherLeResultat(enCours);
  }

  mettreAJour();
  return { mettreAJour, retirer: () => racine.remove(), cibleMarquee };
}
