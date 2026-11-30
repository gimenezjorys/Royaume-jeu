// Les pointeurs fantômes (phase 8, mission Romain 1 ; retour T2). Phaser suit un doigt posé sur un élément HTML par son
// écouteur sur window. Si l'élément disparaît pendant que le doigt est dessus (un bouton du combat remplacé, une boîte du
// mentor fermée…), le touchend n'arrive jamais : le pointeur Phaser reste enfoncé pour toujours, et la caméra prend
// ensuite chaque glissement pour un pincement. Ici, on relâche ces pointeurs :
// - à chaque nouveau toucher, tout pointeur enfoncé dont le doigt n'est plus sur l'écran ;
// - à touchcancel, à la perte du focus et quand la page est cachée, tous les pointeurs.
// Branché une fois, à la création du jeu (jeu.js).

function identifiantsPoses(evenement) {
  return new Set([...evenement.touches].map((toucher) => toucher.identifier));
}

// Relâche un pointeur Phaser enfoncé : il redevient libre, comme après un vrai lever du doigt.
function relacher(pointeur) {
  if (pointeur.isDown) pointeur.reset();
}

export function brancherLesPointeurs(jeu) {
  // Les pointeurs des doigts (le 0 est celui de la souris).
  const pointeursTactiles = () => (jeu.input?.pointers || []).filter((p) => p.id > 0);
  const nettoyer = (evenement) => {
    const poses = identifiantsPoses(evenement);
    for (const pointeur of pointeursTactiles()) if (pointeur.isDown && !poses.has(pointeur.identifier)) relacher(pointeur);
  };
  const toutRelacher = () => { for (const pointeur of jeu.input?.pointers || []) relacher(pointeur); };
  // En capture : avant que Phaser ne lise le nouveau toucher.
  window.addEventListener('touchstart', nettoyer, { capture: true, passive: true });
  window.addEventListener('touchcancel', toutRelacher, { capture: true, passive: true });
  window.addEventListener('blur', toutRelacher);
  document.addEventListener('visibilitychange', () => { if (document.hidden) toutRelacher(); });
}
