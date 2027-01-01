/* Todas las cuentas juntas: la lista de Cartera, la pestaña «Métodos» y las cuentas que no tienen otra pantalla.
   Cada método tiene un botón escondido en la barra, y estas listas lo tocan. El del módulo privado lo pone el propio módulo */
const MET={
  vMet:{c:'auto',pide:1,t:'Acciones de EE. UU. que superan sus máximos recientes con mucho volumen.'},
  vMot:{c:'motores',t:'30 acciones del S&P 500 por su tendencia, calidad y recompras. Las revisa cada mes.'},
  vReb:{c:'rebote',t:'Acciones muy fuertes justo después de una caída brusca. Las vende en cuanto rebotan.'},
  vFun:{c:'fundamental',t:'30 empresas grandes que generan mucha caja y un fondo de Europa. Las revisa dos veces al año.'}};
const botones=()=>[...document.querySelectorAll('nav button:not(.b)')],botPriv=()=>botones().find(b=>!MET[b.dataset.v]),vistaPriv=()=>(botPriv()||{dataset:{v:null}}).dataset.v;
const nomB=b=>{const c=b.cloneNode(true);c.querySelectorAll('.i,.badge').forEach(x=>x.remove());return c.textContent.trim()};
/* Los métodos, primero los que preguntan. c: su cuenta, b: su botón, i: icono, n: nombre, t: qué hace */
function susMetodos(){
  const mod={c:CTA_MOD,pide:1,t:'Tu módulo privado. Solo está en este móvil.'},L=botones().map(b=>Object.assign({b,i:(b.querySelector('.i')||{}).textContent||'📐',n:nomB(b)},MET[b.dataset.v]||mod));
  if(NCTA[CTA_MOD]&&!botPriv())L.push(Object.assign({i:'📐',n:NCTA[CTA_MOD]},mod)); // un módulo sin pantalla propia
  return L.sort((a,b)=>(b.pide||0)-(a.pide||0))}
/* Cuántas operaciones esperan tu permiso */
const pidePerm=c=>c==='auto'?faltaAuto().length:c===CTA_MOD&&NCTA[c]?propMod().length:0;

/* Lo que vale una cuenta (v), el dinero que se puso (d) y qué tiene (s). Es lo mismo que enseña su pantalla */
function datosCta(c){
  const nPos=n=>n===1?'1 posición':n+' posiciones',dm=(f,m='long')=>new Date(f+'T12:00:00').toLocaleDateString('es-ES',{day:'numeric',month:m}),ojo=t=>`<span class="warn">${t}</span>`,viejo=f=>Date.now()-Date.parse(f)>5*864e5?ojo('sin datos desde el '+dm(f,'short')):'';
  const x=(v,s)=>({v,d:CAP_SIS,s}),nada={s:'sin datos todavía'},queda=(n,fondo)=>n?nPos(n):fondo?'todo en el fondo':'en efectivo';
  if(c==='motores'){if(!mot)return nada;const e=eurosMot(mot),K=(mot.carteras||{})[cualMot()];return x(e?e.C[e.C.length-1][1]:CAP_SIS,viejo(mot.fecha)||(K?queda(K.pos.length):'compra el '+dm(mot.prox.para)))}
  if(c==='rebote')return reb?x(reb.curva[reb.curva.length-1][1],viejo(reb.fecha)||(reb.parado?ojo('ha dejado de comprar'):queda(reb.pos.length,reb.fondo>1))):nada;
  if(c==='fundamental'){if(!fun)return nada;const M=fun.metodo;return x(fun.curva[fun.curva.length-1][1],viejo(fun.fecha)||(M.pos.length||!fun.pend?M.est.ord?queda(M.pos.length+(M.eu>0?1:0)):'espera los datos para empezar':'compra el '+dm(fun.pend.para)))}
  if(c==='auto'&&!aut)return S.auto?x(CAP_SIS,'empieza en el próximo cierre'):nada;
  const K=cta(c),n=Object.keys(K.pos).length+cortosDe(c).length;
  return{v:valorCta(c),d:K.depositos,s:pidePerm(c)?ojo('te pide permiso'):c==='auto'&&viejo(aut.fecha)||(n||c?queda(n,K.fondo):'sin posiciones')}}
const masE=(n,d=0)=>{n=+(+n||0).toFixed(d)||0;return(n>0?'+':'')+eur(n,d)},gana=(g,d)=>`<span class="${cls(Math.round(g))||'mut'}">${masE(g)} · ${pct(g*100/(d||1),1)}</span>`;

/* Cartera: una línea por cuenta */
function pintaCuentas(){
  const fila=(c,i,n)=>{const x=datosCta(c);return`<div class="it ir${c?'':' ab'}" data-c="${c}"><span class="ic">${esc(i)}</span><div class="tx"><b>${esc(n)}</b><span>${x.s}</span></div><div class="vl"><b>${x.v==null?'—':eur(x.v,0)}</b>${x.v==null?'':gana(x.v-x.d,x.d)}</div></div>`};
  const M=susMetodos().filter((m,i,L)=>(m.c!==CTA_MOD||NCTA[m.c])&&L.findIndex(y=>y.c===m.c)===i),k=ctas().includes('sistema')?M.findIndex(m=>!m.pide):-1;if(k>=0)M.splice(k,0,{c:'sistema',i:'✍️',n:NCTA.sistema});
  $('ctasCard').innerHTML=`<div class="between"><h2>Tus cuentas</h2><span class="mut small">lo que vale y lo que gana</span></div>`+fila('','💼',NCTA[''])+M.map(m=>fila(m.c,m.i,m.n)).join('')+
    '<p class="mut small" style="margin:10px 0 0">Dinero ficticio. La ganancia es desde que empezó cada cuenta. Para compararlas, mira Resultados.</p>'}
$('ctasCard').onclick=e=>{const it=e.target.closest('.it');if(it)abreCuenta(it.dataset.c)};
/* Abre una cuenta: la pantalla de su método o, si no tiene, sus posiciones. «Mi cartera» está debajo de la lista */
let detC=''; // la cuenta de vDet cuando se abre sola
function abreCuenta(c){
  if(!c){if(!$('vCar').classList.contains('on'))show('vCar');return $('hero').scrollIntoView({behavior:'smooth'})}
  const m=susMetodos().find(x=>x.c===c&&x.b);if(m)return m.b.click();
  if(NCTA[c]){detC=c;show('vDet')}}
/* La cuenta de la pantalla abierta */
const ctaVista=()=>{const v=pila[pila.length-1];return v==='vRes'?vCta:v==='vDet'?detC:v===vistaPriv()?CTA_MOD:''};

/* La pestaña «Métodos» */
function renderMts(){
  const L=susMetodos(),fila=(m,i)=>{const n=pidePerm(m.c);return`<div class="it ir" data-m="${i}"><span class="ic">${esc(m.i)}</span><div class="tx"><b>${esc(m.n)}${n?'<span class="tag" style="background:#e5a83b22;color:var(--warn)">TE PIDE PERMISO</span>':''}</b><span style="white-space:normal">${esc(m.t)}</span></div></div>`};
  const grupo=(pide,h,t)=>{const x=L.map((m,i)=>!m.pide===!pide?fila(m,i):'').join('');return`<div class="card"><h2>${h}</h2><p class="mut small" style="margin:4px 0 2px">${t}</p>${x}</div>`};
  $('vMts').innerHTML=grupo(1,'Esperan tu permiso','Las compras se hacen si las autorizas en Cartera. Sin respuesta, no se hace nada.')+grupo(0,'Operan solos','Compran y venden sin preguntarte. El aviso de cada noche cuenta lo que han hecho.')+
    '<p class="mut small" style="margin:12px 2px 0">Cada método empieza con 10.000 € ficticios. Lo que vale su cuenta está en Cartera, y cuál va ganando, en Resultados.</p>'}
$('vMts').onclick=e=>{const it=e.target.closest('.it');if(!it)return;const m=susMetodos()[it.dataset.m];if(m.b)m.b.click();else abreCuenta(m.c)};

/* Una cuenta que se lleva en el móvil, con lo mismo que las demás: cuánto vale, dónde está el dinero, posiciones y riesgo */
function renderDet(){
  const c=ctaVista();if(!c||!NCTA[c])return;const K=cta(c),r=resumen(c),v=valorCta(c),cfd=v-r.capital,F=K.fondo,filas=filasPos(c)+filasCfd(c),col=x=>`<span class="${cls(Math.round(x))}">${masE(x)}</span>`;
  $('detCta').innerHTML=`<div class="between"><h2>Cuenta de ${esc(NCTA[c])}</h2><span class="mut small">desde el ${fDia(K.inicio)}</span></div>
    <div style="font-size:30px;font-weight:800;margin:4px 0 6px" class="num">${eur(v,0)}</div>`+
    kvR('Resultado',gana(v-K.depositos,K.depositos))+kvR('Hoy',col(r.dia))+kvR('En acciones',eur(r.largo,0))+(cfd?kvR('En su cuenta de cortos',eur(cfd,0)):'')+kvR(F?'En el fondo del S&P 500':'En efectivo',eur(r.disponible,0))+
    (r.reservado?kvR('Reservado para compras pendientes',eur(r.reservado,0)):'')+(F?kvR('Ganancia del fondo, menos comisiones',col(F.g-F.c)):'')+(filas?'':'<p class="mut small" style="margin:10px 0 0">Sin posiciones todavía.</p>');
  $('detPos').style.display=filas?'':'none';$('detPos').innerHTML='<h2>Posiciones</h2>'+filas;pintaRiesgo('detRie',c)}
['detPos','detRie'].forEach(id=>$(id).onclick=e=>{const it=e.target.closest('.it');if(it)abrirGrafico(it.dataset.sym)});
