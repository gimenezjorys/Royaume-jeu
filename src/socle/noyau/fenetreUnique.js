// Une seule fenêtre du jeu à la fois (corrigé le 25 novembre 2026, Jorys : « ça me remet sur mon ancienne partie »).
// Deux fenêtres ouvertes (le jeu installé et un onglet, deux onglets) partagent le même stockage : l'ancienne, restée
// derrière avec l'ancienne partie en mémoire, l'écrivait encore dans l'emplacement et l'envoyait en ligne par-dessus la
// nouvelle. Désormais, la dernière fenêtre ouverte prend la main ; les autres s'arrêtent tout de suite (plus aucune
// écriture, plus aucun envoi : la page est remplacée) et disent « le jeu est ouvert ailleurs », un tap reprend ici.

import { texte } from './donnees.js';
import { ecrireStockage, lireStockage } from './stockage.js';

const ZONE = 'socle/noyau';
const CLE = 'fenetre-du-jeu';
const PARAMETRE = 'ailleurs';
const moi = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let mainPrise = false;

// Cette fenêtre a été arrêtée parce que le jeu s'est ouvert ailleurs : elle ne montre que le message.
export function ouverteAilleurs() {
  return new URL(window.location.href).searchParams.has(PARAMETRE);
}

function adresse(avecParametre) {
  const url = new URL(window.location.href);
  if (avecParametre) url.searchParams.set(PARAMETRE, '1');
  else url.searchParams.delete(PARAMETRE);
  return url.href;
}

// Arrête cette fenêtre : la page est remplacée (minuteries, connexions et sauvegardes s'en vont avec elle).
function ceder() {
  mainPrise = false;
  window.location.replace(adresse(true));
}

// Au lancement : cette fenêtre devient celle du jeu ; une autre qui la prend ensuite l'arrête.
export function prendreLaMain() {
  ecrireStockage(CLE, moi);
  mainPrise = true;
  window.addEventListener('storage', (evenement) => {
    if (mainPrise && evenement.key?.endsWith(CLE) && evenement.newValue && evenement.newValue !== moi) ceder();
  });
}

// Avant d'écrire ou d'envoyer la partie : faux (et la fenêtre s'arrête) si le jeu a été ouvert ailleurs depuis.
export function aLaMain() {
  if (!mainPrise) return true;
  if (lireStockage(CLE) === moi) return true;
  ceder();
  return false;
}

// Le message de la fenêtre arrêtée ; un tap rouvre le jeu ici (et arrête l'autre).
export function montrerOuverteAilleurs() {
  const message = document.createElement('button');
  message.type = 'button';
  message.className = 'fenetre-ailleurs';
  message.textContent = texte(ZONE, 'fenetre.ailleurs');
  message.style.cssText = 'position:fixed;inset:0;z-index:200;border:0;padding:8vh 8vw;background:#1A1446;color:#F2F6EE;font:800 clamp(16px,4vh,28px)/1.4 system-ui,sans-serif;text-align:center;';
  message.addEventListener('click', () => window.location.replace(adresse(false)));
  document.body.append(message);
}
