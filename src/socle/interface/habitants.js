// Écran des habitants : leur bonheur et ce qui le compose, leur demande en cours, combien ils sont,
// combien de place, puis deux onglets : les métiers (une ligne par métier, avec − et +) et les personnes (V3-PA5 :
// chaque villageois avec son visage, son nom, son métier et ses aptitudes, triables). Toucher quelqu'un ouvre sa fiche
// (« Changer de métier ») ; toucher un métier montre ses travailleurs et « Le meilleur disponible ».
// Il s'ouvre depuis le compteur d'habitants de la barre du haut. Tout ce qu'il montre vient de la ville.
// Les messages courts des habitants (départ, famine, demandes) partent d'ici aussi.

import { ecouter, lireDonnees, texte } from '../noyau/noyau.js';
import { nomDeRessource } from '../economie/economie.js';
import { ficheDuBatiment } from '../rendu/rendu.js';
import {
  affecter, batimentsAvecMetier, bonheur, bonheurPermetLesArrivees, capaciteDeLogement, cibleDuBonheur, demandeEnCours,
  facteurDeBonheur, liberer, logementsPleins, metierDe, peutAffecter, placesDeTravail, population, prochaineArrivee,
  termesDeLaCible, villageoisAffectes, villageoisSansMetier, aptitudeDuMetier, villageoisEnAttente, aptitudeDuVillage,
  listeDesVillageois, listeDesAptitudes, villageoisParId, meilleurDisponible, changerDeMetier, nomDuVillageois, apparenceDuVillageois,
  ceQuiManqueAuBonheur,
} from '../../ville/ville.js';
import { celebrer } from '../effets/effets.js';
import { dessinDuPersonnage } from '../rendu/personnage.js';
import { creer } from './elements.js';
import { fermerPanneau, ouvrirPanneau, declarerPanneau, panneauOuvert } from './panneaux.js';
import { surTap } from './tap.js';
import { texteDeDuree } from './duree.js';
import { bonusDesVillageois } from './infos.js';
import { ouvrirLAmelioration } from './amelioration.js';
import { afficherMessage } from './messages.js';
import { PANNEAU_DES_GERANTS, PANNEAU_DES_HABITANTS } from './noms.js';

const ZONE = 'socle/interface';
const NOM = PANNEAU_DES_HABITANTS;
const POURCENT = 100;

function nomDuBatiment(idBatiment) {
  return texte(ficheDuBatiment(idBatiment).zone, `batiment.${idBatiment}.nom`);
}

function texteDeLArrivee() {
  if (logementsPleins()) return texte(ZONE, 'habitants.plein');
  if (!bonheurPermetLesArrivees()) return texte(ZONE, 'habitants.trop_tristes');
  return texte(ZONE, 'habitants.arrivee', { duree: texteDeDuree(Math.ceil(prochaineArrivee())) });
}

// Ce qui manque pour monter (V3-PA4) : « Pour monter : Temple +6 · Logements +4 », ou l'âge d'or à portée.
function texteDuManque() {
  const manque = ceQuiManqueAuBonheur().map(({ id, points }) => texte(ZONE, `bonheur.terme.${id}`, { n: `+${points}` }));
  return manque.length ? texte('ville', 'bonheur.manque', { liste: manque.join(' · ') }) : texte('ville', 'bonheur.au_plus_haut');
}

// « Bonheur 58 / 100 · production +3 % », puis ce qui compose sa cible : « Nourris +10 · Logements +4 ».
function blocDuBonheur() {
  const effet = Math.round((facteurDeBonheur() - 1) * POURCENT);
  const signe = effet > 0 ? '+' : '';
  const termes = termesDeLaCible().map(({ id, points }) => texte(ZONE, `bonheur.terme.${id}`, { n: points > 0 ? `+${points}` : String(points) }));
  const tendance = texte(ZONE, cibleDuBonheur() > bonheur() ? 'bonheur.monte' : cibleDuBonheur() < bonheur() ? 'bonheur.baisse' : 'bonheur.stable');
  return creer('div.habitants-bonheur', {}, [
    creer('p.habitants-bonheur-valeur', { texte: texte(ZONE, 'bonheur.valeur', { n: Math.round(bonheur()), effet: `${signe}${effet}` }) }),
    creer('p.habitants-bonheur-termes', { texte: [...termes, tendance].join(' · ') }),
    creer('p.habitants-bonheur-termes.habitants-bonheur-manque', { texte: texteDuManque() }),
  ]);
}

function texteDuLot(lot) {
  return Object.entries(lot).map(([id, n]) => texte(ZONE, 'cout.ressource', { n, ressource: nomDeRessource(id).toLowerCase() })).join(', ');
}

// La demande des habitants, comme une petite quête : ce qu'ils veulent et ce qu'ils donneront.
function blocDeLaDemande() {
  const demande = demandeEnCours();
  if (!demande) return creer('p.habitants-demande.vide', { texte: texte(ZONE, 'demande.aucune') });
  // Une demande sans fin (V3-PA5) est portée par un villageois : son visage, son nom, et où elle en est.
  const porteur = demande.sansFin ? villageoisParId(demande.porteur) : null;
  const titre = porteur ? texte(ZONE, 'demande.porteur', { nom: nomDuVillageois(porteur) }) : texte(ZONE, 'demande.titre');
  const avancement = demande.sansFin && demande.quantite > 1
    ? creer('p.habitants-demande-avancement', { texte: texte(ZONE, 'demande.avancement', { n: Math.min(demande.compte, demande.quantite), max: demande.quantite }) })
    : null;
  return creer('div.habitants-demande', {}, [
    porteur ? creer('img.habitants-visage', { src: adresseDuVisage(porteur), alt: '' }) : null,
    creer('div.habitants-demande-texte-bloc', {}, [
      creer('p.habitants-demande-titre', { texte: titre }),
      creer('p.habitants-demande-texte', { texte: texte('ville', `demande.${demande.id}`, { n: demande.quantite }) }),
      avancement,
      creer('p.habitants-demande-recompense', { texte: texte(ZONE, 'demande.recompense', { lot: texteDuLot(demande.recompense) }) }),
    ]),
  ]);
}

function petitBouton(cle, signal, auTap) {
  const bouton = creer('button.bouton.habitants-pas', { type: 'button', texte: texte(ZONE, cle) });
  surTap(bouton, auTap, signal);
  return bouton;
}

// Une ligne : « Ferme · Fermiers (agriculture) », « 1 / 2 · +15 % », − et +. Toucher le nom montre le poste.
function ligneDuMetier(idBatiment, signal, rafraichir, allerAuPoste) {
  const places = placesDeTravail(idBatiment);
  const moins = petitBouton('villageois.moins', signal, () => { liberer(idBatiment); rafraichir(); });
  const plus = petitBouton('villageois.plus', signal, () => { affecter(idBatiment); rafraichir(); });
  moins.disabled = villageoisAffectes(idBatiment) === 0;
  plus.disabled = !peutAffecter(idBatiment);
  const aptitude = aptitudeDuMetier(idBatiment);
  const titre = texte(ZONE, aptitude ? 'habitants.ligne_aptitude' : 'habitants.ligne', {
    batiment: nomDuBatiment(idBatiment), metier: texte('ville', `metier.${metierDe(idBatiment)}`), aptitude: aptitude ? texte('ville', `aptitude.${aptitude}`) : '',
  });
  const affectes = villageoisAffectes(idBatiment);
  const compte = places > 0
    ? texte(ZONE, affectes > 0 ? 'habitants.compte_bonus' : 'habitants.compte', { n: affectes, max: places, bonus: bonusDesVillageois(idBatiment) })
    : texte(ZONE, 'habitants.aucune_place');
  const nom = creer('button.habitants-nom', { type: 'button', texte: titre });
  surTap(nom, () => allerAuPoste(idBatiment), signal);
  return creer('li.habitants-ligne', { 'data-batiment': idBatiment }, [
    nom,
    moins,
    creer('span.habitants-compte', { texte: compte }),
    plus,
  ]);
}

// Ce que montre l'écran, résumé en une chaîne : on ne redessine que si elle change, pour ne pas remplacer
// un bouton sous le doigt du joueur.
function signature(vue) {
  return JSON.stringify([vue, population(), capaciteDeLogement(), villageoisEnAttente(), villageoisSansMetier(), texteDeLArrivee(), Math.round(bonheur()),
    termesDeLaCible(), cibleDuBonheur() - bonheur() > 0, demandeEnCours(),
    batimentsAvecMetier().map((id) => [id, villageoisAffectes(id), placesDeTravail(id), peutAffecter(id), bonusDesVillageois(id)]),
    vue.onglet === 'metiers' && !vue.fiche && !vue.poste ? null : listeDesVillageois().map((v) => [v.id, v.metier])]);
}

// « 3 villageois attendent un logement » : un toucher ouvre l'amélioration des logements (V1, mission Paulin 5).
function boutonDeLAttente(signal) {
  const bouton = creer('button.bouton.habitants-attente', { type: 'button', texte: texte(ZONE, 'habitants.attente', { n: villageoisEnAttente() }) });
  surTap(bouton, () => ouvrirLAmelioration('logements'), signal);
  return bouton;
}

// ----- Les personnes (V3-PA5) -----
// La vue de l'écran : { onglet: 'metiers' | 'personnes', tri, fiche (id d'un villageois), poste (id d'un bâtiment) }.

const visages = new Map(); // clé de l'apparence -> adresse du dessin (le même visage se dessine une fois)

function adresseDuVisage(villageois) {
  const apparence = apparenceDuVillageois(villageois);
  const cle = JSON.stringify(apparence);
  if (!visages.has(cle)) visages.set(cle, dessinDuPersonnage(apparence).adresse);
  return visages.get(cle);
}

function niveauDeLAptitude(villageois, aptitude) {
  return villageois.aptitudes?.[aptitude] ?? 'moyen';
}

function nomDeLAptitude(aptitude) {
  return texte('ville', `aptitude.${aptitude}`);
}

function nomDuNiveau(niveau) {
  return texte('ville', `aptitude.niveau.${niveau}`);
}

// Une pastille par aptitude : l'initiale, à la couleur du niveau ; « excellent » est dorée et étoilée.
function pastilles(villageois) {
  return creer('span.habitants-pastilles', {}, listeDesAptitudes().map((aptitude) => {
    const niveau = niveauDeLAptitude(villageois, aptitude);
    return creer(`span.habitants-pastille.niveau-${niveau}`, {
      texte: `${nomDeLAptitude(aptitude).charAt(0).toUpperCase()}${niveau === 'excellent' ? '★' : ''}`,
      title: `${nomDeLAptitude(aptitude)} : ${nomDuNiveau(niveau)}`,
    });
  }));
}

function texteDuTravail(villageois) {
  return villageois.metier ? nomDuBatiment(villageois.metier) : texte(ZONE, 'habitants.sans_metier_court');
}

// Une personne dans une liste : visage, nom, où elle travaille, ses aptitudes. Un toucher ouvre sa fiche.
function ligneDePersonne(villageois, signal, ouvrirFiche) {
  const ligne = creer('li.habitants-personne', { 'data-villageois': villageois.id }, [
    creer('img.habitants-visage', { src: adresseDuVisage(villageois), alt: '' }),
    creer('span.habitants-personne-nom', { texte: nomDuVillageois(villageois) }),
    creer('span.habitants-personne-metier', { texte: texteDuTravail(villageois) }),
    pastilles(villageois),
  ]);
  ligne.setAttribute('role', 'button');
  surTap(ligne, () => ouvrirFiche(villageois.id), signal);
  return ligne;
}

const FACTEURS = { faible: 0, moyen: 1, bon: 2, excellent: 3 };

// Les villageois triés : par arrivée, par métier (dans l'ordre des métiers, sans métier à la fin), ou par une
// aptitude (le plus doué d'abord).
function personnesTriees(tri) {
  const liste = listeDesVillageois();
  if (tri === 'metier') {
    const rang = (v) => (v.metier ? batimentsAvecMetier().indexOf(v.metier) : batimentsAvecMetier().length);
    return liste.sort((a, b) => rang(a) - rang(b));
  }
  if (listeDesAptitudes().includes(tri)) return liste.sort((a, b) => (FACTEURS[niveauDeLAptitude(b, tri)] ?? 1) - (FACTEURS[niveauDeLAptitude(a, tri)] ?? 1));
  return liste;
}

function puce(libelle, choisie, signal, auTap) {
  const bouton = creer('button.bouton.habitants-puce', { type: 'button', texte: libelle, 'aria-pressed': String(choisie) });
  bouton.classList.toggle('choisi', choisie);
  surTap(bouton, auTap, signal);
  return bouton;
}

function blocDesPersonnes(vue, signal, changer) {
  const tris = ['arrivee', 'metier', ...listeDesAptitudes()];
  const libelle = (tri) => (listeDesAptitudes().includes(tri) ? nomDeLAptitude(tri) : texte(ZONE, `habitants.tri.${tri}`));
  return creer('div.habitants-personnes', {}, [
    creer('div.habitants-tris', {}, [
      creer('span.habitants-tris-titre', { texte: texte(ZONE, 'habitants.trier') }),
      ...tris.map((tri) => puce(libelle(tri), vue.tri === tri, signal, () => changer({ tri }))),
    ]),
    creer('ul.habitants-gens', {}, personnesTriees(vue.tri).map((v) => ligneDePersonne(v, signal, (id) => changer({ fiche: id })))),
  ]);
}

function boutonRetour(signal, auTap) {
  const bouton = creer('button.bouton.habitants-retour', { type: 'button', texte: texte(ZONE, 'habitants.retour') });
  surTap(bouton, auTap, signal);
  return bouton;
}

// La fiche d'un villageois : son visage, son nom, depuis quand il est là, ses aptitudes, et « Changer de métier ».
function blocDeLaFiche(vue, signal, changer) {
  const villageois = villageoisParId(vue.fiche);
  if (!villageois) return [boutonRetour(signal, () => changer({ fiche: null }))];
  const choix = (idBatiment) => {
    const actuel = villageois.metier === idBatiment;
    const libelle = idBatiment
      ? texte(ZONE, 'habitants.fiche.place', {
        batiment: nomDuBatiment(idBatiment), n: villageoisAffectes(idBatiment), max: placesDeTravail(idBatiment),
        niveau: nomDuNiveau(niveauDeLAptitude(villageois, aptitudeDuMetier(idBatiment))),
      })
      : texte(ZONE, 'habitants.sans_metier_court');
    const bouton = creer('button.bouton.habitants-choix', { type: 'button', texte: libelle, 'aria-pressed': String(actuel) });
    bouton.classList.toggle('choisi', actuel);
    bouton.disabled = actuel || (idBatiment !== null && villageoisAffectes(idBatiment) >= placesDeTravail(idBatiment));
    surTap(bouton, () => { changerDeMetier(villageois.id, idBatiment); changer({}); }, signal);
    return bouton;
  };
  const postes = batimentsAvecMetier().filter((id) => placesDeTravail(id) > 0);
  return [
    creer('div.habitants-fiche', {}, [
      creer('img.habitants-visage.grand', { src: adresseDuVisage(villageois), alt: '' }),
      creer('div.habitants-fiche-texte', {}, [
        creer('p.habitants-fiche-nom', { texte: nomDuVillageois(villageois) }),
        creer('p.habitants-fiche-arrive', { texte: texte(ZONE, 'habitants.fiche.arrive', { jour: villageois.arrive ?? 1 }) }),
        creer('p.habitants-fiche-travail', { texte: texte(ZONE, 'habitants.fiche.travail', { lieu: texteDuTravail(villageois) }) }),
        creer('ul.habitants-fiche-aptitudes', {}, listeDesAptitudes().map((aptitude) => {
          const niveau = niveauDeLAptitude(villageois, aptitude);
          return creer(`li.niveau-${niveau}`, { texte: `${nomDeLAptitude(aptitude)} : ${nomDuNiveau(niveau)}${niveau === 'excellent' ? ' ★' : ''}` });
        })),
      ]),
    ]),
    creer('p.habitants-fiche-changer', { texte: texte(ZONE, 'habitants.fiche.changer') }),
    creer('div.habitants-choix-liste', {}, [...postes.map(choix), choix(null)]),
    boutonRetour(signal, () => changer({ fiche: null })),
  ];
}

// Un métier : qui y travaille, « Le meilleur disponible » en un toucher, puis les villageois sans métier, du plus doué
// pour ce métier au moins doué.
function blocDuPoste(vue, signal, changer) {
  const id = vue.poste;
  const aptitude = aptitudeDuMetier(id);
  const meilleur = meilleurDisponible(id);
  const bouton = creer('button.bouton.habitants-meilleur', {
    type: 'button',
    texte: meilleur && aptitude
      ? texte(ZONE, 'habitants.meilleur', { nom: nomDuVillageois(meilleur), niveau: nomDuNiveau(niveauDeLAptitude(meilleur, aptitude)) })
      : texte(ZONE, meilleur ? 'habitants.meilleur_simple' : 'habitants.meilleur_personne'),
  });
  bouton.disabled = !peutAffecter(id);
  surTap(bouton, () => { affecter(id); changer({}); }, signal);
  const ouvrir = (idVillageois) => changer({ fiche: idVillageois });
  const tri = aptitude ?? 'arrivee';
  const gens = personnesTriees(tri);
  return [
    creer('p.habitants-poste-titre', {
      texte: texte(ZONE, 'habitants.poste', { batiment: nomDuBatiment(id), metier: texte('ville', `metier.${metierDe(id)}`), n: villageoisAffectes(id), max: placesDeTravail(id) }),
    }),
    bouton,
    creer('ul.habitants-gens', {}, gens.filter((v) => v.metier === id).map((v) => ligneDePersonne(v, signal, ouvrir))),
    creer('p.habitants-poste-libres', { texte: texte(ZONE, 'habitants.sans_metier', { n: villageoisSansMetier() }) }),
    creer('ul.habitants-gens', {}, gens.filter((v) => v.metier === null).map((v) => ligneDePersonne(v, signal, ouvrir))),
    boutonRetour(signal, () => changer({ poste: null })),
  ];
}

function blocDesMetiers(signal, rafraichir, changer) {
  const bonus = Math.round(lireDonnees('socle/economie').formules.bonusParVillageois * POURCENT);
  return [
    creer('p.habitants-libres', { texte: texte(ZONE, 'habitants.sans_metier', { n: villageoisSansMetier() }) }),
    creer('ul.habitants-liste', {}, batimentsAvecMetier().map((id) => ligneDuMetier(id, signal, rafraichir, (poste) => changer({ poste })))),
    creer('p.habitants-explication', { texte: texte(ZONE, 'habitants.explication', { n: bonus }) }),
  ];
}

function remplir(corps, signal, vue) {
  const voulue = signature(vue);
  if (corps.dataset.signature === voulue) return;
  corps.dataset.signature = voulue;
  const rafraichir = () => remplir(corps, signal, vue);
  // Changer de vue : une fiche se pose sur le poste ou la liste ; la fermer y ramène.
  const changer = (modif) => { Object.assign(vue, modif); rafraichir(); corps.scrollIntoView?.({ block: 'start' }); };
  if (vue.fiche) { corps.replaceChildren(...blocDeLaFiche(vue, signal, changer)); return; }
  if (vue.poste) { corps.replaceChildren(...blocDuPoste(vue, signal, changer)); return; }
  const onglets = creer('div.habitants-onglets', {}, ['metiers', 'personnes'].map((onglet) => (
    puce(texte(ZONE, `habitants.onglet.${onglet}`), vue.onglet === onglet, signal, () => changer({ onglet }))
  )));
  corps.replaceChildren(
    blocDuBonheur(),
    blocDeLaDemande(),
    creer('p.habitants-population', { texte: texte(ZONE, 'habitants.population', { n: population(), max: capaciteDeLogement() }) }),
    creer('p.habitants-arrivee', { texte: texteDeLArrivee() }),
    ...(villageoisEnAttente() > 0 ? [boutonDeLAttente(signal)] : []),
    onglets,
    ...(vue.onglet === 'personnes' ? [blocDesPersonnes(vue, signal, changer)] : blocDesMetiers(signal, rafraichir, changer)),
  );
}

function monter(parametres, signal) {
  const corps = creer('div.habitants-corps');
  const vue = { onglet: 'metiers', tri: 'arrivee', fiche: null, poste: null };
  remplir(corps, signal, vue);
  const minuterie = setInterval(() => remplir(corps, signal, vue), lireDonnees(ZONE).ecrans.rafraichissementMs * 4);
  signal.addEventListener('abort', () => clearInterval(minuterie));
  // La fenêtre Améliorer des logements et l'écran des gérants se posent sur celui-ci : les fermer y ramène.
  const logements = creer('button.bouton.habitants-logements', { type: 'button', texte: texte(ZONE, 'habitants.logements') });
  surTap(logements, () => ouvrirLAmelioration('logements'), signal);
  const gerants = creer('button.bouton.habitants-gerants', { type: 'button', texte: texte(ZONE, 'habitants.gerants') });
  surTap(gerants, () => ouvrirPanneau(PANNEAU_DES_GERANTS), signal);
  return creer('section.habitants', {}, [
    creer('h2.habitants-titre', { texte: texte(ZONE, 'habitants.titre') }),
    corps,
    creer('div.habitants-actions', {}, [logements, gerants]),
  ]);
}

// Ouvre l'écran de répartition, à la place de ce qui était ouvert.
export function ouvrirHabitants() {
  while (panneauOuvert()) fermerPanneau();
  ouvrirPanneau(NOM);
}

declarerPanneau(NOM, monter);

// Les messages courts des habitants. Leur arrivée est déjà fêtée par les effets (socle/effets).
ecouter('villageois_parti', () => afficherMessage('ville', 'villageois.parti'));
ecouter('famine_commencee', () => afficherMessage('ville', 'famine'));
// L'âge d'or (V3-PA4) : la fête se voit (célébration au milieu de l'écran) et dit ce qu'elle a rapporté.
ecouter('age_d_or', ({ recompense }) => {
  afficherMessage('ville', 'age_d_or', { lot: texteDuLot(recompense ?? {}) });
  celebrer('couronnement');
});
ecouter('demande_proposee', () => afficherMessage('ville', 'demande.nouvelle'));
ecouter('demande_satisfaite', () => afficherMessage('ville', 'demande.satisfaite'));

// ----- Les villageois d'un village libéré (V1, mission Paulin 5) -----
// Le message de la libération, puis un rappel qui reste à l'écran tant que des villageois attendent un logement :
// un toucher conduit à l'amélioration des logements.
let rappel = null;

function mettreAJourLeRappel() {
  const n = villageoisEnAttente();
  // On cache, on ne retire pas (docs/pieges.md) : le rappel peut être sous le doigt.
  if (rappel) rappel.hidden = n === 0;
  if (n === 0) return;
  if (!rappel) {
    rappel = creer('button.attente-logement', { type: 'button' });
    surTap(rappel, () => ouvrirLAmelioration('logements'));
    document.getElementById('interface').append(rappel);
  }
  rappel.textContent = texte(ZONE, 'habitants.attente', { n });
}

ecouter('village_libere', ({ id, contree, villageois }) => {
  afficherMessage('ville', 'village_libere.arrivee', { n: villageois, aptitude: texte('ville', `aptitude.${aptitudeDuVillage(id, contree)}`).toLowerCase() });
  mettreAJourLeRappel();
});
for (const nom of ['villageois_arrive', 'batiment_ameliore', 'partie_chargee']) ecouter(nom, mettreAJourLeRappel);
