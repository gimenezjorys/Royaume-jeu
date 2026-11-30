// L'installation sur l'écran d'accueil (phase 8, mission Paulin 1 : le bloc permanent « Pour installer le jeu… » a
// quitté l'écran de jeu ; le bouton Installer est dans les Paramètres et sur la page d'accueil, parametres.js), et le
// message « Tourne ton téléphone ».

import { estEnPaysage } from '../rendu/format.js';
import { texte } from '../noyau/noyau.js';
import { creer } from './elements.js';
import { quandInstallationChange } from './installation.js';
import { afficherMessage } from './messages.js';

const ZONE = 'socle/interface';

// En paysage, un téléphone tenu droit voit ce message à la place du jeu (document §3.13, question D14). Au démarrage,
// avant la fenêtre de connexion et la page d'accueil.
export function poserLeMessageDeRotation() {
  if (!estEnPaysage() || document.querySelector('.tourner')) return;
  document.body.append(creer('div.tourner', { texte: texte(ZONE, 'installation.tourner') }));
}

// Une fois la partie lancée : un mot quand le jeu vient d'être installé.
export function afficherAccueil() {
  poserLeMessageDeRotation();
  quandInstallationChange((vientDEtreInstalle) => {
    if (vientDEtreInstalle) afficherMessage(ZONE, 'installation.faite');
  });
}
