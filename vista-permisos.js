/* Permisos: ni Sistema ni Método compran sin que lo autorices. Sistema pregunta por correo, porque su cuenta la lleva GitHub; Método pregunta aquí.
   Las compras de Método llevan .perm: 0 sin contestar, 1 autorizada tal como está en .vale, -1 rechazada */
const REPO='NaramSin24/Bolsa';
const faltaPermiso=o=>o.perm!==undefined&&!(o.perm===1&&o.vale&&o.vale.stop===o.stop&&o.vale.sl===o.sl&&o.q<=o.vale.q+1e-9);
/* Dijiste que no a comprarla a ese precio, o llegó a él sin permiso: no se vuelve a proponer hasta que cambie */
const rechazada=(sym,stop)=>S.ordenes.some(o=>de(o,CTA_MOD)&&o.perm===-1&&o.sym===sym&&o.stop===stop);
const conPermisos=()=>!window.PRIV||!!PRIV.propuestas; // los módulos anteriores no saben pedir permiso para los cortos

/* Lo que has contestado al correo: los comentarios del aviso son públicos */
let permA=null;
async function leePermiso(ya){
  const p=aut&&aut.prop;if(!p){permA=null;return}
  if(permA&&permA.f===p.f&&Date.now()-permA.t<(ya?1e4:5*6e4))return; // GitHub deja 60 peticiones por hora
  const pide=async u=>{const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw new Error('GitHub: HTTP '+r.status);return r.json()};
  try{const i=(await pide('https://api.github.com/repos/'+REPO+'/issues?state=all&per_page=30')).find(x=>x.user.login===PERM.ROBOT&&x.title.startsWith(PERM.TITULO+p.f));
    const coms=i&&i.comments?(await pide(i.comments_url+'?per_page=100')).map(PERM.deGitHub):[];
    permA=Object.assign({f:p.f,t:Date.now(),url:i?i.html_url:''},PERM.decide(p,coms,REPO.split('/')[0]))}
  catch(e){console.log(e);if(!permA||permA.f!==p.f)permA={f:p.f,t:Date.now(),url:'',mal:true,lista:p.lista}}}
/* Propuestas de Sistema para la próxima apertura, con tu respuesta en .r */
const enPlazo=()=>!!(aut&&aut.prop)&&Date.now()<Date.parse(aut.prop.lim);
const propAuto=()=>aut&&aut.prop?(permA&&permA.f===aut.prop.f?permA.lista:aut.prop.lista):[];
/* «sí 2» ya es una respuesta: el resto se queda sin permiso y no se vuelve a pedir */
const faltaAuto=()=>{const L=propAuto();return enPlazo()&&!L.some(x=>x.r==='si')?L.filter(x=>!x.r):[]};
/* Propuestas de Método sin autorizar: sus órdenes de compra y los cortos que lleve el módulo */
const propMod=()=>[...S.ordenes.filter(o=>o.estado==='pendiente'&&faltaPermiso(o)).map(o=>({id:o.id,sym:o.sym,lado:'compra',q:o.q,px:o.stop,stop:o.sl,mon:o.mon,cambia:o.perm===1,eur:aEUR(o.q*o.stop,o.mon),riesgo:o.sl?aEUR(o.q*(o.stop-o.sl),o.mon):0})),
  ...(window.PRIV&&PRIV.propuestas?PRIV.propuestas():[])];

const filaPerm=(sym,lado,marca,l1,l2,mas='')=>`<div class="it" style="cursor:default${mas}"><div class="tx"><b>${esc(sym)}<span class="tag ${lado==='compra'?'c':'v'}">${lado.toUpperCase()}</span>${marca||''}</b><span style="white-space:normal">${l1}</span>${l2?`<span style="white-space:normal">${l2}</span>`:''}</div></div>`;
const accs=q=>qf(q)+(q===1?' acción':' acciones');
/* Las de Sistema, numeradas como en el correo */
function cajaAuto(){
  const L=propAuto();if(!L.length)return'';const plazo=enPlazo(),E={si:['autorizada','c'],no:['rechazada','v']},falta=faltaAuto().length,lim=Date.parse(aut.prop.lim);
  const filas=L.map((x,i)=>{const c=x.t==='c',e=E[x.r]||[falta?'falta tu permiso':'sin permiso',''];
    return filaPerm(`${i+1}. ${x.s}`,c?'compra':'venta',`<span class="tag ${e[1]}">${e[0]}</span>`,`${accs(x.q)}, unos ${eur(x.e,0)}`,c?`Stop ${money(x.st,'USD')}; si salta, perderías unos ${eur(x.rg,0)}${x.dep?'. Solo cabe si autorizas también una venta':''}`:x.m==='cierre semanal bajo MM50'?'Ha cerrado la semana por debajo de su media de 50 sesiones':esc(x.m))}).join('');
  const url=permA&&permA.f===aut.prop.f&&permA.url;
  return filas+`<p class="small" style="margin:10px 0 0">${permA&&permA.mal?'<span class="warn">No se ha podido leer tu respuesta en GitHub.</span> ':plazo&&permA&&permA.ult==='duda'?'<span class="warn">No se ha entendido tu última respuesta.</span> ':''}${!plazo?'La bolsa ya ha abierto: esta noche verás el resultado.':
    falta?`Contesta al correo «${PERM.TITULO+aut.prop.f}» antes del <b>${PERM.cuando(lim)}</b>: <b>sí</b>, <b>no</b> o los números. Si no contestas, no se hace nada.`:L.some(x=>x.r==='si')?`Lo autorizado se hará al abrir la bolsa, el ${PERM.cuando(lim)}. Hasta entonces puedes cambiarlo contestando otra vez al correo.`:`No se hará nada. Hasta el ${PERM.cuando(lim)} puedes cambiarlo contestando otra vez al correo.`}</p>`+
    (plazo&&url?`<a href="${esc(url)}" target="_blank" rel="noopener"><button class="mt" style="width:100%">Contestar en GitHub</button></a>`:'')}
/* Las de Método, con sus botones. El módulo la enseña también en su pestaña */
function cajaMod(){return propMod().map(x=>{const c=x.lado==='compra';
  return filaPerm(x.sym,x.lado,x.cambia?'<span class="tag">ha cambiado</span>':'',`${accs(x.q)} si ${c?'sube':'baja'} a ${money(x.px,x.mon)}, unos ${eur(x.eur,0)}`,`Stop ${money(x.stop,x.mon)}; si salta, perderías unos ${eur(x.riesgo,0)}`,';border:0;padding-bottom:8px')+
    `<div class="row" style="padding-bottom:14px;border-bottom:1px solid var(--line)"><button class="pri" data-perm="${esc(x.id)}" data-si="1">Autorizar</button><button data-perm="${esc(x.id)}" data-si="0">No</button></div>`}).join('')}
/* Tarjeta de la portada: solo sale si falta algo por contestar */
function pintaPermisos(){
  const a=faltaAuto().length,m=NCTA[CTA_MOD]?propMod().length:0,viejo=!conPermisos(),n=a+m;$('nPerm').textContent=n;$('nPerm').style.display=n?'inline':'none';
  $('permCard').style.display=n||viejo?'':'none';if(!n&&!viejo)return;
  $('permCard').innerHTML=`<h2>${n?'Falta tu permiso':'Carga el módulo nuevo'}</h2>`+(a?`<h3 class="mt">Sistema</h3>${cajaAuto()}`:'')+(m?`<h3 class="mt">${esc(NCTA[CTA_MOD])}</h3>${cajaMod()}`:'')+
    (n?'<p class="mut small" style="margin:8px 0 0">El permiso para comprar incluye el stop, que vende sin volver a preguntarte.</p>':'')+
    (viejo?'<p class="small" style="margin:8px 0 0">El que tienes no sabe pedirte permiso para los cortos, así que no los abrirá. Carga el archivo nuevo en Ajustes, «Módulo privado».</p>':'')}
function responde(id,si){
  const o=S.ordenes.find(x=>x.id===id);let t='';
  if(!o){if(!window.PRIV||!PRIV.responde||!PRIV.responde(id,si))return renderAll();t=si?'Autorizado':'Rechazado'}
  else{if(o.estado!=='pendiente'||!faltaPermiso(o))return renderAll();
    if(si){const p=(S.info[o.sym]||{}).precio;if(p>=o.stop&&!confirm(`${o.sym} ya está a ${money(p,o.mon)}, por encima de su precio de compra (${money(o.stop,o.mon)}). Si la autorizas, se comprará al precio que tenga. ¿Seguir?`))return;
      o.perm=1;o.vale={q:o.q,stop:o.stop,sl:o.sl};o.tRev=Date.now();t='Autorizada: se comprará si sube a '+money(o.stop,o.mon)}
    else{o.perm=-1;o.estado='cancelada';o.motivoFin='Dijiste que no';o.tFin=Date.now();t='No se comprará'}}
  save();renderAll();toast(t)}
document.addEventListener('click',e=>{const b=e.target.closest('[data-perm]');if(b)responde(b.dataset.perm,b.dataset.si==='1')});
