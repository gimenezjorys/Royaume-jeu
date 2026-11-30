// Installation du jeu sur l'écran d'accueil du téléphone.
// Android et ordinateur : le navigateur fournit une invite, qu'on garde pour la lancer depuis notre bouton.
// iPhone : pas d'invite, le joueur passe par le bouton Partager ; on lui affiche seulement la consigne.

let invite = null;
const abonnes = [];

function prevenir(vientDEtreInstalle = false) {
  for (const fonction of abonnes) fonction(vientDEtreInstalle);
}

window.addEventListener('beforeinstallprompt', (evenement) => {
  evenement.preventDefault();
  invite = evenement;
  prevenir();
});

window.addEventListener('appinstalled', () => {
  invite = null;
  prevenir(true);
});

// Vrai quand le jeu est ouvert depuis son icône de l'écran d'accueil.
export function estInstalle() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

// Vrai quand le navigateur accepte de lancer l'installation depuis notre bouton.
export function peutProposer() {
  return invite !== null;
}

export function estIphone() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

// Lance l'invite du navigateur. Elle ne sert qu'une fois : on l'oublie ensuite.
export async function proposerInstallation() {
  if (!invite) return;
  const invitation = invite;
  invite = null;
  await invitation.prompt();
  prevenir();
}

// Appelle la fonction chaque fois que la situation change (invite reçue, jeu installé).
// Elle reçoit vrai quand le jeu vient d'être installé.
export function quandInstallationChange(fonction) {
  abonnes.push(fonction);
}
