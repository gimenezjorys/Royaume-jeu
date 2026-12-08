// La création du personnage (phase 8, mission Paulin 2 ; document §3.8) : au début d'une partie neuve, avant l'arrivée
// (Jorys 5). Une fenêtre en paysage : à gauche l'aperçu du personnage (le dessin actuel à ses couleurs, socle/rendu),
// à droite les choix : genre, visage, couleurs de la peau, des cheveux et de la tenue, nom. Valider (ou fermer la
// fenêtre) range le choix dans la partie (changerLeJoueur). Choix possibles : data/socle/noyau, clé joueur ; textes :
// creation.* ; mise en page : interface.css (« création du personnage »).
// V3-PA3 (décision 2) : plus d'écran de création avant de jouer. Une partie solo neuve part avec un personnage tiré au
// hasard (joueur.js) ; la fiche s'ouvre d'elle-même quand le manoir est libéré (proposerLePersonnagePlusTard : les
// moments de data/socle/noyau, clé joueur.proposerLaFiche), et dit qu'elle reste ouverte depuis le profil.
// Les visages peints (mission Jorys 8 : personnage-visage-<n> du registre, imageDuVisage de la guerre) : un visage qui a
// son image la montre sur son bouton, et le visage choisi s'affiche en médaillon sur l'aperçu ; sans image, le dessin.

import { changerLeJoueur, ecouter, joueur, lireDonnees, sauvegarder, texte } from '../noyau/noyau.js';
import { tutorielEnCours } from '../progression/progression.js';
import { dessinDuPersonnage } from '../rendu/personnage.js';
// La feuille des images de la guerre (elle ne lit que le noyau et le registre) : pas de boucle d'imports.
import { corpsAZones, imageDuVisage } from '../../guerre/images.js';
import { creer } from './elements.js';
import { PANNEAU_DE_CREATION } from './noms.js';
import { declarerPanneau, fermerPanneau, ouvrirPanneau } from './panneaux.js';
import { surTap } from './tap.js';

const ZONE = 'socle/interface';
const RACINE_DU_DEPOT = new URL('../../../', import.meta.url);

function adresse(chemin) {
  return new URL(chemin, RACINE_DU_DEPOT).href;
}

// L'aperçu du personnage (le dessin à ses couleurs) et, en médaillon, le visage choisi s'il a son image peinte ; sans
// elle, l'aperçu seul, comme avant. classe : celle de l'image de l'aperçu (sa taille). Pour la création et le profil :
// { element, montrer(apparence) }.
export function apercuDuPersonnage(classe, apparence) {
  const apercu = creer(`img.${classe}`, { alt: '' });
  const visage = creer('img.apercu-visage', { alt: '' });
  const montrer = (choix) => {
    apercu.src = dessinDuPersonnage(choix).adresse;
    const peint = imageDuVisage(choix.visage, choix.couleurs?.peau);
    visage.hidden = !peint;
    if (peint) visage.src = adresse(peint);
    // Un seul personnage à l'écran (retour de Paulin, 29 nov. 2026) : le visage peint remplace l'ancien dessin.
    apercu.hidden = Boolean(peint);
    cadre.classList.toggle('apercu-peint', Boolean(peint));
  };
  const cadre = creer('span.apercu-cadre', {}, [apercu, visage]);
  montrer(apparence);
  return { element: cadre, montrer };
}

// L'image du bouton d'un visage : son image peinte, sinon le dessin à ces couleurs avec ce visage.
function imageDuBoutonDeVisage(choix, visage) {
  const peint = imageDuVisage(visage, choix.couleurs?.peau);
  return peint ? adresse(peint) : dessinDuPersonnage({ ...choix, visage }).adresse;
}

function choixPossibles() {
  return lireDonnees('socle/noyau').joueur;
}

// Une rangée de boutons, dont un seul est choisi ; choisir(valeur) est appelé au toucher.
function rangee(classe, valeurs, choisie, contenu, choisir, signal) {
  const boutons = valeurs.map((valeur) => {
    const element = creer(`button.bouton.secondaire.creation-option.${classe}`, { type: 'button', 'aria-pressed': String(valeur === choisie) }, contenu(valeur));
    surTap(element, () => {
      boutons.forEach((b) => { b.setAttribute('aria-pressed', String(b === element)); b.classList.toggle('choisi', b === element); });
      choisir(valeur);
    }, signal);
    element.classList.toggle('choisi', valeur === choisie);
    return element;
  });
  return creer('div.creation-rangee', {}, boutons);
}

// Une rangée de pastilles de couleur (la couleur de chacune est sa variable --teinte, interface.css).
function teintes(valeurs, choisie, choisir, signal) {
  const bloc = rangee('creation-teinte', valeurs, choisie, () => null, choisir, signal);
  [...bloc.children].forEach((pastille, rang) => {
    pastille.style.setProperty('--teinte', valeurs[rang]);
    pastille.setAttribute('aria-label', texte(ZONE, 'creation.teinte', { n: rang + 1 }));
  });
  return bloc;
}

function ligne(titre, contenu) {
  return creer('div.creation-ligne', {}, [creer('span.creation-titre', { texte: titre }), contenu]);
}

function monterLaCreation({ auBout, proposee = false }, signal) {
  const choix = joueur();
  if (!choix.nom) choix.nom = texte(ZONE, 'creation.nom_propose');
  const apercu = apercuDuPersonnage('creation-apercu', choix);
  const visages = [];
  const lignesDesCouleurs = [];
  const nomAffiche = creer('p.creation-nom-affiche');
  const redessiner = () => {
    apercu.montrer(choix);
    visages.forEach(({ image, visage }) => { image.src = imageDuBoutonDeVisage(choix, visage); });
    // Les couleurs ne changent que l'ancien dessin : elles ne sont proposées que pour un visage sans image peinte.
    // V2 FIN : la peau se choisit toujours (portraits peints brune et noire) ; cheveux et tenue, quand le visage a le corps
    // à zones (ses couleurs s'y posent) ou pas d'image peinte (l'ancien dessin).
    lignesDesCouleurs.forEach((element, rang) => {
      const partie = Object.keys(possibles.couleurs)[rang];
      element.hidden = partie !== 'peau' && Boolean(imageDuVisage(choix.visage)) && !corpsAZones(choix.visage);
    });
  };
  const possibles = choixPossibles();
  // Le genre propose le visage qui lui va (joueur.visageDuGenre) : le choisir se voit tout de suite.
  const genre = rangee('creation-genre', possibles.genres, choix.genre, (g) => texte(ZONE, `creation.genre.${g}`), (g) => {
    choix.genre = g;
    const propose = possibles.visageDuGenre?.[g];
    const bouton = propose ? visage.children[possibles.visages.indexOf(propose)] : null;
    if (!bouton || propose === choix.visage) return;
    choix.visage = propose;
    [...visage.children].forEach((b) => { b.setAttribute('aria-pressed', String(b === bouton)); b.classList.toggle('choisi', b === bouton); });
    redessiner();
  }, signal);
  const visage = rangee('creation-visage', possibles.visages, choix.visage, (v) => {
    const image = creer('img.creation-mini', { alt: texte(ZONE, `creation.visage.${v}`) });
    visages.push({ image, visage: v });
    return image;
  }, (v) => { choix.visage = v; redessiner(); }, signal);
  const couleurs = Object.keys(possibles.couleurs).map((partie) => ligne(texte(ZONE, `creation.${partie}`), teintes(possibles.couleurs[partie], choix.couleurs[partie], (c) => { choix.couleurs[partie] = c; redessiner(); }, signal)));
  const nom = creer('input.village-champ.creation-nom', { type: 'text', maxlength: String(possibles.nomMax), autocomplete: 'off', spellcheck: 'false', placeholder: texte(ZONE, 'creation.nom_propose') });
  nom.value = choix.nom;
  nomAffiche.textContent = choix.nom;
  nom.addEventListener('input', () => { nomAffiche.textContent = nom.value.trim() || texte(ZONE, 'creation.nom_propose'); }, { signal });
  lignesDesCouleurs.push(...couleurs);
  const valider = creer('button.bouton.creation-valider', { type: 'button', texte: texte(ZONE, 'creation.valider'), 'data-reponse': '' });
  surTap(valider, () => {
    changerLeJoueur({ ...choix, nom: nom.value.trim() || texte(ZONE, 'creation.nom_propose') });
    sauvegarder();
    auBout();
    fermerPanneau(PANNEAU_DE_CREATION);
  }, signal);
  nom.addEventListener('keydown', (evenement) => { if (evenement.key === 'Enter') nom.blur(); }, { signal });
  redessiner();
  return creer('section.creation', {}, [
    creer('h2', { texte: texte(ZONE, 'creation.titre') }),
    creer('p.creation-note', { texte: texte(ZONE, proposee ? 'creation.proposee' : 'creation.plus_tard') }),
    creer('div.creation-corps', {}, [
      creer('div.creation-gauche', {}, [apercu.element, nomAffiche, valider]),
      creer('div.creation-choix', {}, [
        ligne(texte(ZONE, 'creation.genre'), genre),
        ligne(texte(ZONE, 'creation.visage'), visage),
        ...couleurs,
        ligne(texte(ZONE, 'creation.nom'), nom),
      ]),
    ]),
  ]);
}

// Ouvre la création du personnage et attend qu'elle soit finie (le choix est rangé dans la partie).
export function creerLePersonnage() {
  return new Promise((resoudre) => {
    let fini = false;
    ouvrirPanneau(PANNEAU_DE_CREATION, {
      auBout: () => {
        if (fini) return;
        fini = true;
        resoudre();
      },
    });
  });
}

// Vrai si ces données d'événement ont les valeurs voulues par le moment.
function convient(moment, donnees) {
  if (moment.horsTutoriel && tutorielEnCours()) return false;
  return Object.entries(moment.filtre ?? {}).every(([cle, valeur]) => donnees?.[cle] === valeur);
}

// Partie solo dont le personnage n'est pas encore fait : la fiche s'ouvre au premier moment de la liste qui arrive
// (data/socle/noyau, joueur.proposerLaFiche). Fermée sans valider, elle ne revient pas : le profil la garde ouverte.
export function proposerLePersonnagePlusTard() {
  if (joueur().cree) return;
  const arrets = [];
  const finir = () => arrets.splice(0).forEach((arreter) => arreter());
  for (const moment of lireDonnees('socle/noyau').joueur.proposerLaFiche ?? []) {
    arrets.push(ecouter(moment.evenement, (donnees) => {
      if (!convient(moment, donnees)) return;
      finir();
      if (!joueur().cree) ouvrirPanneau(PANNEAU_DE_CREATION, { auBout: () => {}, proposee: true });
    }));
  }
}

declarerPanneau(PANNEAU_DE_CREATION, monterLaCreation);
