/* Avisos en el móvil (tarjeta de Ajustes). La clave se crea aquí y se guarda en GitHub como secreto; con ella, la tarea de la noche manda la notificación (scan/notifica.js) y sw.js la enseña.
   Es propia de este móvil: no entra en la copia de seguridad */
const AV_KEY='bolsa_avisos',AV_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/avisos.json',AV_GH='https://github.com/NaramSin24/Bolsa/';
const puedeAv=()=>'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window,esIPhone=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;
const miAv=()=>{try{return JSON.parse(localStorage.getItem(AV_KEY)||'null')}catch(e){return null}};
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,''),enBytes=t=>new TextEncoder().encode(t);
/* La misma huella que apunta la tarea de la noche en avisos.json */
const huellaAv=async e=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',enBytes(e)))].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,12);
let avGH=null,avT=0,avPar=null; // avGH: lo que dice GitHub del último envío; avPar: las claves, listas antes de tocar el botón, porque el permiso hay que pedirlo en ese mismo toque
async function creaPar(){if(!avPar){const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),{d,x,y}=await crypto.subtle.exportKey('jwk',k.privateKey);avPar={d,x,y,pub:new Uint8Array(await crypto.subtle.exportKey('raw',k.publicKey))}}return avPar}
async function activaAv(){
  try{
    if(await Notification.requestPermission()!=='granted')return toast('Sin permiso no hay avisos. Puedes darlo en Ajustes del iPhone, Notificaciones, Bolsa',1);
    const r=await navigator.serviceWorker.getRegistration();if(!r)throw new Error('cierra la app y vuelve a abrirla');
    const k=await creaPar(),antes=await r.pushManager.getSubscription();if(antes)await antes.unsubscribe();
    const s=await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:k.pub}),q=s.toJSON().keys;
    localStorage.setItem(AV_KEY,JSON.stringify({clave:'bolsa1.'+b64u(enBytes(JSON.stringify({e:s.endpoint,p:q.p256dh,a:q.auth,d:k.d,x:k.x,y:k.y}))),id:await huellaAv(s.endpoint)}));avPar=null;toast('Ahora guarda la clave en GitHub')}
  catch(e){console.log(e);toast('No se han podido activar: '+e.message,1)}
  pintaAv()}
async function quitaAv(){if(!confirm('¿Desactivar los avisos en este móvil? El aviso de la noche volverá a llegar por correo.'))return;
  try{const r=await navigator.serviceWorker.getRegistration(),s=r&&await r.pushManager.getSubscription();if(s)await s.unsubscribe()}catch(e){console.log(e)}
  localStorage.removeItem(AV_KEY);pintaAv()}
async function pintaAv(){
  const c=$('avCard'),t=x=>`<p class="small" style="margin:8px 0 0">${x}</p>`,b=(id,x,p)=>`<button class="mt${p?' pri':''}" style="width:100%" data-av="${id}">${x}</button>`,va=(u,x)=>`<a href="${AV_GH+u}" target="_blank" rel="noopener"><button class="mt" style="width:100%">${x}</button></a>`,prueba=va('actions/workflows/buscador.yml','Enviar una prueba')+'<p class="mut small" style="margin:6px 0 0">En GitHub, toca «Run workflow» dos veces.</p>',pon=x=>c.innerHTML='<h2>Avisos en el móvil</h2>'+x;
  if(!puedeAv())return pon(esIPhone&&!navigator.standalone?t('En el iPhone solo funcionan si abres Bolsa desde su icono en la pantalla de inicio.')+t('¿No tienes el icono? Guarda una copia más abajo, toca «Compartir» y «Añadir a pantalla de inicio», y restaura la copia en la app nueva, que guarda sus datos aparte. Allí tendrás que cargar otra vez el módulo privado.'):t('Este navegador no admite avisos.'));
  let m=miAv();const r=await navigator.serviceWorker.getRegistration().catch(()=>null),s=r&&await r.pushManager.getSubscription().catch(()=>null),anulada=m&&(!s||await huellaAv(s.endpoint)!==m.id);
  if(!m||anulada||Notification.permission!=='granted'){creaPar().catch(()=>{});
    return pon((m?t('<span class="warn">El móvil ha anulado los avisos.</span> Actívalos otra vez y guarda la clave nueva en GitHub.'):t('Una notificación cada noche, en lugar del correo: si Sistema te pide permiso, lo que hace Rebote y lo que está a punto de romper. Llega sin sonido, porque suele ser de madrugada.')+'<p class="mut small" style="margin:6px 0 0">Mientras no los actives, el aviso llega por correo.</p>')+b('si','Activar avisos',1))}
  if(Date.now()-avT>6e4)try{const x=await fetch(AV_URL+'?_='+Date.now(),{cache:'no-store'});avGH=x.ok?await x.json():null;avT=Date.now()}catch(e){}
  m=miAv();if(!m)return;const g=avGH&&avGH.id===m.id?avGH:null;
  if(!g)return pon(t('<b>Falta un paso:</b> guardar la clave en GitHub, con la cuenta dueña del repositorio.')+b('copia','1. Copiar la clave',1)+(avGH&&avGH.id // ya hubo otra: se cambia
    ?va('settings/secrets/actions/AVISOS','2. Abrir GitHub')+t('3. Pega la clave y toca «Update secret».'):va('settings/secrets/actions/new','2. Abrir GitHub')+t('3. En «Name» escribe <b>AVISOS</b>. En «Secret» pega la clave. Toca «Add secret».'))+t('Después, pruébalo:')+prueba+'<p class="mut small" style="margin:10px 0 0">Esta tarjeta puede tardar cinco minutos en enterarse. La clave solo sirve para mandarte avisos: no la pegues en ningún otro sitio.</p>');
  pon((g.ok===false?t('<span class="warn">El último aviso no pudo llegar.</span> '+([404,410].includes(g.r)||g.m==='VapidPkHashMismatch'?'Desactívalos, actívalos otra vez y guarda la clave nueva en GitHub.':'Respuesta: '+esc(g.m||g.r||'sin conexión')+'. Prueba otra vez en un rato.')):t('✅ Activados. '+(g.t?'Último envío: '+fFecha(g.t)+'.':'Todavía no ha habido nada que avisar.')))+prueba+b('no','Desactivar'))}
$('avCard').onclick=e=>{const x=e.target.closest('[data-av]');if(!x)return;const m=miAv();
  if(x.dataset.av==='si')activaAv();else if(x.dataset.av==='no')quitaAv();
  else if(m)navigator.clipboard.writeText(m.clave).then(()=>toast('Clave copiada'),()=>prompt('Copia la clave:',m.clave))};
/* Número en el icono: lo que falta por autorizar */
let insig=-1;function insignia(n){if(n===insig||!navigator.setAppBadge||!puedeAv()||Notification.permission!=='granted')return;insig=n;(n?navigator.setAppBadge(n):navigator.clearAppBadge()).catch(()=>{})}
/* Al tocar un aviso con la app abierta: trae los datos nuevos y va a la portada */
if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='aviso'){show('vCar');actualizar(true)}});
