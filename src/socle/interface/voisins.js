// Voir et être vu (V1, mission Paulin 8 ; conception §12.12) : la fiche d'un royaume voisin, montée dans la fenêtre du
// lieu (sorte « voisin », id : son pseudo ; la carte du monde l'ouvre) ; le rapport « On t'a attaqué » dans la fenêtre
// « Pendant ton absence », avec sa Revanche, qui ouvre la fiche de l'attaquant ; le classement de renommée de la saison
// (onglet Rang du profil). Les voisins et l'attaque sont ceux de la guerre (A8 : voisinsDuMonde, essaisRestants,
// attaquerLaCopie, attaque_subie, émis après la lecture des rapports, P7) ; le classement vient du serveur (P7).
// Réglages : data/socle/interface, clé voisin ; textes : voisin.*, attaque.*, classement.saison.*.
// Les pseudos venus des autres joueurs sont posés en texte, jamais en HTML.

import { attaquerLaCopie, blocDeDiplomatie, essaisRestants, relationAvec, voisinsDuMonde } from '../../guerre/guerre.js';
import { classementDeRenommee, ecouter, joueur, lireDonnees, partieCommune, pseudoConnecte, texte } from '../noyau/noyau.js';
import { renommee } from '../progression/progression.js';
import { ajouterALAbsence } from './absence.js';
import { creer } from './elements.js';
import { texteDeRessources } from './nombres.js';
import { declarerBlocDeLieu } from './lieu.js';
import { PANNEAU_DU_JOUEUR, PANNEAU_DU_LIEU } from './noms.js';
import { ouvrirPanneau } from './panneaux.js';

const ZONE = 'socle/interface';
const SORTE = 'voisin';
const MINUTES_PAR_HEURE = 60;

function reglages() {
  return lireDonnees(ZONE).voisin;
}

function nomDuRang(id) {
  return id ? texte('socle/progression', `rang.${id}.nom`) : '?';
}

// ----- La fiche d'un voisin -----

// L'image du manoir au palier le plus haut atteint par le niveau du manoir de la copie.
function allure(niveau = 0) {
  const paliers = reglages().allure.filter((palier) => palier.niveau <= niveau);
  return paliers.at(-1)?.image ?? reglages().allure[0].image;
}

function liste(elements, nom) {
  if (!elements?.length) return texte(ZONE, 'voisin.aucun');
  return elements.map((e) => texte(ZONE, 'voisin.niveau', { nom: nom(e), n: e.niveau })).join(', ');
}

// Attaquer : la guerre dit elle-même pourquoi elle refuse ; grisé seulement quand les essais du jour sont finis.
function action(voisin, essais) {
  return { texte: texte(ZONE, 'voisin.attaquer'), desactivee: essais <= 0, faire: () => attaquerLaCopie(voisin) };
}

// La copie (A8) : { manoir, defenses: [{ id, niveau }], heros: [{ nom, niveau, force }] }. Un attaquant qui n'est pas
// parmi les voisins du moment (la Revanche) a une fiche réduite ; la guerre l'attaque comme un bot de son rang.
export function ficheDuVoisin(pseudo) {
  if (!pseudo) return null;
  const voisin = voisinsDuMonde().find((v) => v.pseudo === pseudo) ?? { pseudo, copie: null };
  const copie = voisin.copie ?? null;
  const essais = essaisRestants(voisin);
  const lignes = [
    { libelle: texte(ZONE, 'voisin.rang'), valeur: nomDuRang(voisin.rang) },
    { libelle: texte(ZONE, 'voisin.renommee'), valeur: voisin.renommee ?? '?' },
  ];
  if (copie) {
    lignes.push({ libelle: texte(ZONE, 'voisin.defenses'), valeur: liste(copie.defenses, ({ id }) => texte('guerre', `batiment.${id}.nom`)) });
    lignes.push({ libelle: texte(ZONE, 'voisin.heros'), valeur: liste(copie.heros, (h) => h.nom) });
  }
  lignes.push({ libelle: texte(ZONE, 'voisin.essais'), valeur: essais });
  // La diplomatie (B6) : l'alliance se propose, se rompt et se confirme ici ; un allié ne s'attaque pas.
  const diplomatie = blocDeDiplomatie(pseudo, () => ouvrirPanneau(PANNEAU_DU_LIEU, { sorte: SORTE, id: pseudo }));
  const allie = relationAvec(pseudo) === 'alliance';
  // V3-PA7 : un royaume de la machine (serveur) est marqué ; pas d'alliance avec lui, mais sa fiche et sa visite.
  if (voisin.machine) {
    return {
      nom: voisin.pseudo, image: allure(copie?.manoir), etat: `${texte(ZONE, 'voisin.etat')} · ${texte(ZONE, 'royaumes.machine')}`, lignes,
      actions: [action(voisin, essais), copie ? { texte: texte(ZONE, 'voisin.fiche'), faire: () => ouvrirPanneau(PANNEAU_DU_JOUEUR, { pseudo }) } : null].filter(Boolean),
    };
  }
  return {
    nom: voisin.pseudo, image: allure(copie?.manoir), etat: `${texte(ZONE, 'voisin.etat')} · ${diplomatie.etat}`, lignes: [...lignes, ...diplomatie.lignes],
    // V2, mission M : un vrai joueur a sa fiche (visiter son village, sa guilde) ; un bot n'en a pas.
    actions: [allie ? null : action(voisin, essais), ...(diplomatie.actions ?? [diplomatie.action]), voisin.bot || !copie ? null : { texte: texte(ZONE, 'voisin.fiche'), faire: () => ouvrirPanneau(PANNEAU_DU_JOUEUR, { pseudo }) }].filter(Boolean),
  };
}

// ----- Le rapport « On t'a attaqué » -----

function texteDeLaPerte(perte = []) {
  if (!perte.length) return texte(ZONE, 'attaque.sans_perte');
  // Les trois plus grosses, puis « et N autres » (texteDeRessources, demande de V3-PA2, B14).
  return texte(ZONE, 'attaque.perte', { liste: texteDeRessources(Object.fromEntries(perte.map(({ ressource, quantite }) => [ressource, quantite]))) });
}

// attaque_subie (A8) : { par, perte } ; émis après la lecture des rapports, donc souvent quand la fenêtre « Pendant ton
// absence » est déjà ouverte : la partie s'y ajoute. Le bouclier est celui que la guerre pose (data/guerre, voisins).
function surLAttaqueSubie({ par, perte, attaque = null } = {}) {
  if (!par) return;
  // V2, mission M : une attaque tenue par le serveur porte son id ; la Revanche la venge tout de suite (une fois, même
  // sous bouclier). Sinon (la triche du panneau Test, un bot) : la fiche de l'attaquant, comme avant.
  const revanche = { texte: texte(ZONE, 'attaque.revanche'), faire: () => (attaque ? attaquerLaCopie({ pseudo: par }, { revanche: attaque }) : ouvrirPanneau(PANNEAU_DU_LIEU, { sorte: SORTE, id: par })) };
  const heures = lireDonnees('guerre').voisins?.bouclierHeures;
  const lignes = [{ texte: texte(ZONE, 'attaque.perdu', { par }), bouton: revanche }, texteDeLaPerte(perte)];
  const minutes = Math.round((heures ?? 0) * MINUTES_PAR_HEURE);
  if (minutes) lignes.push(minutes < MINUTES_PAR_HEURE ? texte(ZONE, 'attaque.bouclier_min', { m: minutes }) : texte(ZONE, 'attaque.bouclier', { h: Math.round(heures) }));
  ajouterALAbsence('attaques', { lignes });
}

// ----- Le classement de la saison -----

// Toi et ta partie commune d'abord (le royaume est partagé, donc la renommée aussi), puis les autres, du plus renommé
// au moins renommé. classement : { liste, moi } du serveur, ou null (sans compte : les voisins lus).
function lignesDuClassement(classement) {
  const moi = pseudoConnecte() || joueur().nom || texte(ZONE, 'blason.sans_nom');
  const amis = (partieCommune()?.membres ?? []).map((m) => m.pseudo).filter((pseudo) => pseudo !== moi);
  const points = classement?.moi?.renommee ?? renommee();
  const devant = [{ pseudo: moi, renommee: points, qui: 'toi' }, ...amis.map((pseudo) => ({ pseudo, renommee: points, qui: 'ami' }))];
  const proches = new Set(devant.map((ligne) => ligne.pseudo));
  const autres = (classement?.liste ?? voisinsDuMonde()).filter((l) => !proches.has(l.pseudo)).sort((a, b) => b.renommee - a.renommee);
  return [...devant, ...autres].slice(0, reglages().classementMax);
}

function remplirLeClassement(liste, classement) {
  liste.replaceChildren(...lignesDuClassement(classement).map(({ pseudo, renommee: points, qui }) => creer(`li.profil-classement-ligne${qui ? `.${qui}` : ''}`, {}, [
    creer('span', {}, [creer('strong', { texte: pseudo }), qui ? creer('em', { texte: texte(ZONE, `classement.saison.${qui}`) }) : null]),
    creer('strong', { texte: String(points) }),
  ])));
}

// Le bloc du classement : tout de suite avec ce qui est connu, puis avec la réponse du serveur.
export function blocDuClassement() {
  const liste = creer('ol');
  remplirLeClassement(liste, null);
  classementDeRenommee().then((classement) => {
    if (classement && liste.isConnected) remplirLeClassement(liste, classement);
  }).catch(() => {});
  return creer('div.profil-classement', {}, [creer('h3', { texte: texte(ZONE, 'classement.saison.titre') }), liste]);
}

declarerBlocDeLieu(SORTE, ficheDuVoisin);
ecouter('attaque_subie', surLAttaqueSubie);
