/* Permisos de la cuenta de Sistema: no compra ni vende nada sin el sí del dueño, salvo el stop, que se autoriza con la compra.
   Se contesta al correo del aviso (una incidencia de GitHub) con «sí», «no» o los números. Lo usan la tarea nocturna, la que confirma cada respuesta y la app */
const PERM=(()=>{
/* Instante en que son las hm («09:30») en Nueva York el día f */
const horaNY=(f,hm)=>{for(const z of['-04:00','-05:00']){const t=Date.parse(f+'T'+hm+':00'+z);if(new Date(t).toLocaleString('sv-SE',{timeZone:'America/New_York'}).slice(11,16)===hm)return t}return NaN};
const apertura=f=>horaNY(f,'09:30');
/* «martes 29 de diciembre a las 15:30», en hora de Madrid */
const cuando=t=>{const p=Object.fromEntries(new Intl.DateTimeFormat('es-ES',{timeZone:'Europe/Madrid',weekday:'long',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(t)).map(x=>[x.type,x.value]));return`${p.weekday} ${p.day} de ${p.month} a las ${p.hour}:${p.minute}`};
/* Lo que ha escrito, sin la firma del móvil ni el correo citado */
const FIN=[/^\s*[_-]{5,}/,/^\s*(de|from|enviado el|enviado|sent|para|to|asunto|subject)\s*:/i,/(escribi[oó]|wrote)\s*:?\s*$/i,/^\s*(el|on)\s.*\d{4}.*\d{1,2}[:.]\d{2}/i,/notifications@github\.com/i,/^\s*(enviado desde|sent from|obtener outlook|descargar outlook|get outlook)/i,/^\s*-- ?$/,/^\s*-+\s*(mensaje original|original message)/i];
function texto(cuerpo){const o=[];for(const l of String(cuerpo||'').replace(/<!--[\s\S]*?-->/g,'').split(/\r?\n/)){
    if(/^\s*>/.test(l)||FIN.some(r=>r.test(l))){if(o.some(x=>x))break;continue}o.push(l.trim())}
  return o.join('\n').trim()}

const PAL={},pal=(t,s)=>s.split(' ').forEach(w=>PAL[w]=t);
pal('S','si sii ok okay okey vale yes dale venga adelante autorizo autoriza autorizar autorizado autorizada autorizadas conforme perfecto hazlo hacedlo');
pal('N','no ni nop rechazo rechaza rechazar rechazada cancela cancelar');pal('Z','ninguna ninguno nada');
pal('T','todas todos todo ambas ambos');pal('M','menos excepto salvo');pal('O','solo solamente unicamente');pal('D','resto demas otras otros');
pal('C','compra compras comprar compres compro');pal('V','vende ventas venta vender vendas vendo');pal('X','y e pero');
pal('F','a al la las el los lo de del por favor gracias hola buenas buenos dias noches tardes claro mejor hoy operacion operaciones numero orden ordenes permiso');
const NUM={primera:1,primero:1,uno:1,segunda:2,segundo:2,dos:2,tercera:3,tercero:3,tres:3,cuarta:4,cuarto:4,cuatro:4,quinta:5,quinto:5,cinco:5,sexta:6,sexto:6,seis:6};
const DUDA=/\b(espera|esperar|luego|despues|manana|duda|dudo|creo|quizas?|aunque|cuando|cuidado|antes|aun|todavia|mira|revisa)/;
const llano=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

/* Qué dice el texto sobre cada operación de la lista: {número:'si'|'no'}. {} si no dice nada. null si algo no se entiende o se puede leer de dos maneras: nunca se supone un sí */
function entiende(tx,lista){
  const a=interpreta(tx,lista);if(a)return a;
  // «Sí» y, tras una línea en blanco, solo una firma
  const m=tx.match(/^([^\n]+)\n\n+([\s\S]+)$/);if(!m)return null;const f=llano(m[2]).split(/[^a-z0-9ñ]+/).filter(Boolean);
  return f.length<=12&&!DUDA.test(llano(m[2]))&&!f.some(w=>PAL[w]&&!'FX'.includes(PAL[w])||w==='pero'||NUM[w]||/^\d{1,2}$/.test(w)||lista.some(x=>llano(x.s)===w))?interpreta(m[1],lista):null}
function interpreta(tx,lista){
  const n=lista.length,todas=lista.map((_,i)=>i+1);if(!n)return{};
  if(/[?¿]/.test(tx)||tx.length>240)return null;
  let t=llano(tx.replace(/[\u{1F3FB}-\u{1F3FF}\uFE0F]/gu,'').replace(/👍|✅|👌/gu,' si ').replace(/👎|❌|🚫/gu,' no '));
  t=t.replace(/n[.º°]+\s*(?=\d)/g,' ').replace(/(\d)\s*[ªºao]\b/g,'$1').replace(/[*_~`#"'«»“”()!¡:]/g,' ').replace(/[\n,;.\/]+/g,' y ').replace(/\s[-–—]\s/g,' ');
  let mal=false;t=t.replace(/\bl[ao]s (\d|dos|tres|cuatro|cinco|seis)\b(?!\s*y\s*\d)/g,(_,k)=>{if((NUM[k]||+k)!==n)mal=true;return' todas '});if(mal)return null; // «sí a las dos»
  const nombres=lista.map(x=>new Set(llano(x.n||'').split(/[^a-z0-9]+/).filter(w=>w.length>3&&!PAL[w]&&!NUM[w]))),mayus=new Set(tx.match(/\b[A-Z]+\b/g)||[]),gritos=tx===tx.toUpperCase();
  const fichas=[];
  for(const w of t.split(/[\s+&]+/).filter(Boolean)){
    const s=todas.filter(k=>llano(lista[k-1].s)===w);
    if(s.length&&(PAL[w]||NUM[w])&&n>1){if(gritos||!mayus.has(w.toUpperCase()))return null;fichas.push({r:s});continue} // símbolos como DE o ALL: solo si van en mayúsculas
    if(/^\d+$/.test(w)||NUM[w]){const k=NUM[w]||+w;if(k<1||k>n)return null;fichas.push({r:[k]});continue}
    if(PAL[w]){if(PAL[w]!=='F')fichas.push({k:PAL[w]});continue}
    const m=s.length?s:todas.filter(k=>nombres[k-1].has(w));if(m.length!==1)return null;fichas.push({r:m})}
  // grupos: un sí o un no con las operaciones a las que se refiere, detrás («sí 1») o delante («1 sí»)
  const G=[];let g=null,delante=false,ant=null;const nuevo=()=>{g={p:null,r:[],exc:[],todas:false,solo:false,resto:false,tipo:null,men:false};G.push(g);delante=false};
  const algo=x=>x.r.length+x.exc.length>0||x.todas||x.resto||x.tipo,tipo=t=>todas.filter(k=>lista[k-1].t===t);
  for(const f of fichas){const y=ant==='X';ant=f.k;
    if(f.k==='X'){if(g&&g.p&&delante)g=null;continue}
    if(!g)nuevo();
    if(f.k==='Z'&&g.p==='no')continue; // «no compres nada»
    if('SNZ'.includes(f.k||'-')){const p=f.k==='S'?'si':'no';if(g.p===p&&!algo(g))continue; // «sí, adelante»
      if(g.p||y&&algo(g))nuevo();else if(algo(g)&&!g.todas&&!g.men)delante=true; // el sí o el no llega después de nombrarlas
      g.p=p;continue}
    if(delante&&g.p)nuevo();
    if(f.k==='T')g.todas=true;else if(f.k==='D')g.resto=true;else if(f.k==='M')g.men=true;else if(f.k==='O')g.solo=true;
    else if(f.k==='C'||f.k==='V'){const c=f.k==='C'?'c':'v';if(g.men)g.exc.push(...tipo(c));else{if(g.r.length&&g.tipo!==c)nuevo();g.tipo=c}}
    else{if(!g.men&&g.tipo&&f.r.some(k=>lista[k-1].t!==g.tipo))return null;(g.men?g.exc:g.r).push(...f.r)}}
  const L=G.filter(x=>x.p||algo(x)||x.men||x.solo);if(!L.length)return{};
  const d={},otro=p=>p==='si'?'no':'si';
  for(const [i,x] of L.entries()){if(!x.p&&!x.tipo&&i>0)return null;const p=x.p||'si'; // «1 no 2»: no está claro qué pasa con la 2
    if(x.men&&!x.exc.length||x.solo&&(!x.r.length||p==='no'))return null; // «no, solo la 1» se puede leer al revés
    if(!algo(x)&&L.length>1)return null; // un sí o un no suelto junto a otra respuesta
    const r=x.r.length?x.r:x.resto?todas.filter(k=>!d[k]):x.tipo?tipo(x.tipo):todas;
    if(x.solo)todas.forEach(k=>d[k]=otro(p));
    r.forEach(k=>d[k]=p);x.exc.forEach(k=>d[k]=otro(p))}
  return d}

/* Comentarios del aviso. Al leer una respuesta, el robot la apunta en el suyo con una marca oculta y borra la original si traía algo más (firma o correo citado): la página es pública */
const ROBOT='github-actions[bot]',MARCA=/<!-- permiso (\{.*?\}) -->/g,marca=x=>'<!-- permiso '+JSON.stringify(x)+' -->';
const mismo=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
const deGitHub=c=>({id:c.id,user:c.user&&c.user.login,t:c.updated_at>c.created_at?c.updated_at:c.created_at,body:c.body||''});
/* Respuestas del dueño, por orden: {id,t,e: lo que dice, hecha: ya apuntada} */
function respuestas(prop,coms,dueno){
  const o=[];for(const c of coms)if(c.user===ROBOT)for(const m of c.body.matchAll(MARCA))try{o.push(Object.assign(JSON.parse(m[1]),{hecha:true}))}catch(e){}
  for(const c of coms)if(mismo(c.user,dueno)&&!o.some(x=>x.id===c.id&&x.t>=c.t))o.push({id:c.id,t:c.t,e:entiende(texto(c.body),prop.lista)});
  return o.sort((a,b)=>Date.parse(a.t)-Date.parse(b.t))}
/* Permiso de cada operación (.r: 'si', 'no' o null). Vale la última respuesta que llegó antes de abrir la sesión; una que no se entiende deja todo sin autorizar.
   ult: qué ha pasado con la última («bien», «duda», «tarde») */
function decide(prop,coms,dueno){
  const lim=Date.parse(prop.lim),lista=prop.lista.map(x=>Object.assign({},x,{r:null}));let ult=null;
  for(const {t,e} of respuestas(prop,coms,dueno)){
    if(e&&!Object.keys(e).length)continue; // un «gracias» no cambia nada
    if(!(Date.parse(t)<lim)){ult='tarde';continue}ult=e?'bien':'duda';
    if(!e)lista.forEach(x=>x.r=null);else for(const k in e)if(lista[k-1])lista[k-1].r=e[k]}
  return{lista,ult}}
return{apertura,cuando,texto,entiende,respuestas,decide,deGitHub,marca,ROBOT,TITULO:'Avisos al cierre del '}})();
if(typeof module!=='undefined')module.exports=PERM;
