import{vitesseDuTemps as t}from"../noyau/noyau.js";let e=null;export function amenerLaNuit(n){e===null&&(e=t(),t(Math.max(e,n)))}export function rendreLaVitesse(){e!==null&&(t(e),e=null)}
