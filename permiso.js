/* Hora límite para dar permiso a Sistema: la apertura de Nueva York. Lo usan la app, la tarea nocturna y el correo */
const PERM=(()=>{
/* Instante en que son las hm («09:30») en Nueva York el día f */
const horaNY=(f,hm)=>{for(const z of['-04:00','-05:00']){const t=Date.parse(f+'T'+hm+':00'+z);if(new Date(t).toLocaleString('sv-SE',{timeZone:'America/New_York'}).slice(11,16)===hm)return t}return NaN};
const apertura=f=>horaNY(f,'09:30');
/* «martes 29 de diciembre a las 15:30», en hora de Madrid */
const cuando=t=>{const p=Object.fromEntries(new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));return`${p.weekday} ${p.day} de ${p.month} a las ${p.hour}:${p.minute}`};
return{apertura,cuando,TITULO:'Avisos al cierre del '}})();
if(typeof module!=='undefined')module.exports=PERM;
