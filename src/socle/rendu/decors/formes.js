// Toutes les formes que les pièces dessinées savent peindre (V3-JB6), par leur nom dans les données
// (data/socle/rendu, clé interieur.decors.familles.<famille>.objets).

import { FORMES as communs } from './communs.js';
import { FORMES as scierie } from './scierie.js';
import { FORMES as carriere } from './carriere.js';
import { FORMES as moulin } from './moulin.js';
import { FORMES as boulangerie } from './boulangerie.js';
import { FORMES as forgeron } from './forgeron.js';
import { FORMES as alchimiste } from './alchimiste.js';
import { FORMES as mine } from './mine.js';

export const FORMES = { ...communs, ...scierie, ...carriere, ...moulin, ...boulangerie, ...forgeron, ...alchimiste, ...mine };
