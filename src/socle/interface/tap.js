// Un tap = une action (règle du §5). Repris de Fort Boutique et allégé : les navigateurs d'aujourd'hui n'envoient
// plus de faux clic après un tap, il reste donc l'effet « pressé » sous le doigt et l'action au relâchement.
// Le signal, facultatif, retire les écouteurs quand le panneau se ferme (voir panneaux.js).

export function surTap(element, fonction, signal) {
  const options = { signal };
  const presser = (oui) => element.classList.toggle('presse', oui);
  element.addEventListener('pointerdown', () => presser(true), options);
  for (const nom of ['pointerup', 'pointercancel', 'pointerleave']) element.addEventListener(nom, () => presser(false), options);
  element.addEventListener('click', (evenement) => {
    evenement.stopPropagation();
    fonction(evenement);
  }, options);
}
