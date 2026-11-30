// La feuille de style commune du HTML posé par-dessus les scènes de combat et de donjon (scenes.css).

const FEUILLE_DE_STYLE = new URL('./scenes.css', import.meta.url).href;

export function chargerLeStyleDesScenes() {
  if (document.querySelector(`link[href="${FEUILLE_DE_STYLE}"]`)) return;
  const lien = document.createElement('link');
  lien.rel = 'stylesheet';
  lien.href = FEUILLE_DE_STYLE;
  document.head.append(lien);
}
