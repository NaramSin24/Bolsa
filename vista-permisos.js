/* Permisos: ni Sistema ni Método compran sin que lo autorices aquí, y Sistema tampoco vende. El stop va incluido en el permiso de la compra.
   Las compras de Método llevan .perm: 0 sin contestar, 1 autorizada tal como está en .vale, -1 rechazada. Las propuestas de Sistema, S.auto.prop.lista, llevan .r: 'si', 'no' o nada */
const faltaPermiso=o=>o.perm!==undefined&&!(o.perm===1&&o.vale&&o.vale.stop===o.stop&&o.vale.sl===o.sl&&o.q<=o.vale.q+1e-9);
/* Dijiste que no a comprarla a ese precio, o llegó a él sin permiso: no se vuelve a proponer hasta que cambie */
const rechazada=(sym,stop)=>S.ordenes.some(o=>de(o,CTA_MOD)&&o.perm===-1&&o.sym===sym&&o.stop===stop);
const conPermisos=()=>!window.PRIV||!!PRIV.propuestas; // los módulos anteriores no saben pedir permiso para los cortos

/* Propuestas de Sistema para la próxima apertura. Hasta entonces se puede cambiar la respuesta */
const enPlazo=()=>!!(aut&&aut.prop)&&Date.now()<aut.prop.lim,propAuto=()=>aut&&aut.prop?aut.prop.lista:[],faltaAuto=()=>enPlazo()?propAuto().filter(x=>!x.r):[];
/* Propuestas de Método sin autorizar: sus órdenes de compra y los cortos que lleve el módulo */
const propMod=()=>[...S.ordenes.filter(o=>o.estado==='pendiente'&&faltaPermiso(o)).map(o=>({id:o.id,sym:o.sym,lado:'compra',q:o.q,px:o.stop,stop:o.sl,mon:o.mon,cambia:o.perm===1,eur:aEUR(o.q*o.stop,o.mon),riesgo:o.sl?aEUR(o.q*(o.stop-o.sl),o.mon):0})),
  ...(window.PRIV&&PRIV.propuestas?PRIV.propuestas():[])];

const filaPerm=(sym,lado,marca,l1,l2,mas='')=>`<div class="it" data-sym="${esc(sym)}"${mas?` style="${mas}"`:''}><div class="tx"><b>${esc(sym)}<span class="tag ${lado==='compra'?'c':'v'}">${lado.toUpperCase()}</span>${marca||''}</b><span style="white-space:normal">${l1}</span>${l2?`<span style="white-space:normal">${l2}</span>`:''}</div></div>`;
const accs=q=>qf(q)+(q===1?' acción':' acciones');
const bPerm=(id,si,t,pri)=>`<button${pri?' class="pri"':''} data-perm="${esc(id)}" data-si="${si}">${t}</button>`,filaB=b=>`<div class="row" style="padding-bottom:14px;border-bottom:1px solid var(--line)">${b}</div>`;
/* Las de Sistema */
function cajaAuto(){
  const L=propAuto();if(!L.length)return'';const plazo=enPlazo(),falta=faltaAuto().length,E={si:['autorizada','c'],no:['rechazada','v']},cuando=PERM.cuando(aut.prop.lim);
  const filas=L.map(x=>{const c=x.t==='c',e=E[x.r]||(plazo?null:['sin permiso','']),id='auto:'+x.t+x.s;
    return filaPerm(x.s,c?'compra':'venta',e?`<span class="tag ${e[1]}">${e[0]}</span>`:'',`${x.n?esc(x.n)+': ':''}${accs(x.q)}, unos ${eur(x.e,0)}`,c?`Stop ${money(x.st,'USD')}; si salta, perderías unos ${eur(x.rg,0)}${x.dep?'. Solo cabe si autorizas también una venta':''}`:`${x.m==='cierre semanal bajo MM50'?'Ha cerrado la semana por debajo de su media de 50 sesiones':esc(x.m)}. Va ${pct(x.pc,1)}`,plazo?'border:0;padding-bottom:8px':'')+
      (!plazo?'':filaB(x.r==='si'?bPerm(id,0,'Cambiar a no'):x.r==='no'?bPerm(id,1,'Cambiar a autorizar'):bPerm(id,1,'Autorizar',1)+bPerm(id,0,'No')))}).join('');
  return filas+(plazo&&falta>1?`<div class="row" style="padding-top:12px">${bPerm('auto:*',1,falta===L.length?'Autorizar todas':'Autorizar las '+falta+' que faltan')}</div>`:'')+
    `<p class="small" style="margin:10px 0 0">${!plazo?'La bolsa ya ha abierto: esta noche verás el resultado.':falta?`Tienes hasta el <b>${cuando}</b>, cuando abre la bolsa. Lo que no contestes no se hace.`:L.some(x=>x.r==='si')?`Lo autorizado se hará al abrir la bolsa, el ${cuando}. Hasta entonces puedes cambiarlo.`:`No se hará nada. Puedes cambiarlo hasta el ${cuando}.`}</p>`}
/* Las de Método, con sus botones. El módulo la enseña también en su pantalla */
function cajaMod(){return propMod().map(x=>{const c=x.lado==='compra';
  return filaPerm(x.sym,x.lado,x.cambia?'<span class="tag">ha cambiado</span>':'',`${accs(x.q)} si ${c?'sube':'baja'} a ${money(x.px,x.mon)}, unos ${eur(x.eur,0)}`,`Stop ${money(x.stop,x.mon)}; si salta, perderías unos ${eur(x.riesgo,0)}`,'border:0;padding-bottom:8px')+
    filaB(bPerm(x.id,1,'Autorizar',1)+bPerm(x.id,0,'No'))}).join('')}
/* Tarjeta de la portada: solo sale si falta algo por contestar */
function pintaPermisos(){
  const a=faltaAuto().length,m=NCTA[CTA_MOD]?propMod().length:0,viejo=!conPermisos(),n=a+m;$('nPerm').textContent=n;$('nPerm').style.display=n?'inline':'none';insignia(n);
  $('permCard').style.display=n||viejo?'':'none';if(!n&&!viejo)return;
  $('permCard').innerHTML=`<h2>${n?'Falta tu permiso':'Carga el módulo nuevo'}</h2>`+(a?`<h3 class="mt">Sistema</h3>${cajaAuto()}`:'')+(m?`<h3 class="mt">${esc(NCTA[CTA_MOD])}</h3>${cajaMod()}`:'')+
    (n?'<p class="mut small" style="margin:8px 0 0">El permiso para comprar incluye el stop, que vende sin volver a preguntarte. Toca una acción para ver su gráfico.</p>':'')+
    (viejo?'<p class="small" style="margin:8px 0 0">El que tienes no sabe pedirte permiso para los cortos, así que no los abrirá. Carga el archivo nuevo en Ajustes, «Módulo privado».</p>':'')}
function responde(id,si){
  if(id.startsWith('auto:'))return respondeAuto(id.slice(5),si);
  const o=S.ordenes.find(x=>x.id===id);let t='';
  if(!o){if(!window.PRIV||!PRIV.responde||!PRIV.responde(id,si))return renderAll();t=si?'Autorizado':'Rechazado'}
  else{if(o.estado!=='pendiente'||!faltaPermiso(o))return renderAll();
    if(si){const p=(S.info[o.sym]||{}).precio;if(p>=o.stop&&!confirm(`${o.sym} ya está a ${money(p,o.mon)}, por encima de su precio de compra (${money(o.stop,o.mon)}). Si la autorizas, se comprará al precio que tenga. ¿Seguir?`))return;
      o.perm=1;o.vale={q:o.q,stop:o.stop,sl:o.sl};o.tRev=Date.now();t='Autorizada: se comprará si sube a '+money(o.stop,o.mon)}
    else{o.perm=-1;o.estado='cancelada';o.motivoFin='Dijiste que no';o.tFin=Date.now();t='No se comprará'}}
  save();renderAll();toast(t)}
/* k: tipo y símbolo, o * para las que falten */
function respondeAuto(k,si){
  const L=k==='*'?faltaAuto():propAuto().filter(x=>x.t+x.s===k),x=L[0];if(!enPlazo()||!x){renderAll();return toast('La bolsa ya ha abierto: ya no se puede cambiar',1)}
  L.forEach(o=>o.r=si?'si':'no');save();renderAll();
  toast(L.length>1?'Autorizadas: se harán al abrir la bolsa':x.t==='c'?si?'Autorizada: se comprará al abrir la bolsa':'No se comprará':si?'Autorizada: se venderá al abrir la bolsa':'No se venderá')}
document.addEventListener('click',e=>{const b=e.target.closest('[data-perm]');if(b)responde(b.dataset.perm,b.dataset.si==='1')});
$('permCard').onclick=e=>{const it=e.target.closest('.it');if(it)abrirGrafico(it.dataset.sym)};
