import{auteurDeLAction as r}from"../noyau/noyau.js";let t;export function avecLAuteur(e,n){const u=t;t=e??null;try{return n()}finally{t=u}}export function auteurDuGeste(){return t!==void 0?t:r()}
