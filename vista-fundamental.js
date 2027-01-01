/* Pantalla de Fundamental. La cuenta se lleva sola cada noche en GitHub (scan/fundamental.js → fundamental.json); aquí se lee y se enseña */
const FUN_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/fundamental.json',FUN_KEY='bolsa_fundamental';
let fun=null,funT=0,funC=null,funTodas=false;
const valeFun=j=>!!(j&&j.v&&j.curva&&j.curva.length&&j.metodo&&j.prox);
try{const j=JSON.parse(localStorage.getItem(FUN_KEY)||'null');if(valeFun(j))fun=j}catch(e){}
async function cargarFun(){
  if(fun&&Date.now()-funT<30*6e4)return fun;
  try{const r=await fetch(FUN_URL+'?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();if(valeFun(j)){fun=j;funT=Date.now();try{localStorage.setItem(FUN_KEY,JSON.stringify(j))}catch(e){}}}
  catch(e){console.log(e)} // sin red: la última copia
  return fun}
/* Para la clasificación: desde la sesión b, con 10.000 € y las comisiones de Ajustes (la cuenta lleva ya las de Interactive Brokers, que son las que trae la app) */
function pistaFun(b){
  if(!fun)return[];const C=fun.curva;let s=null;for(const x of C)if(x[0]<=b)s=x;const k=CAP_SIS/(s?s[1]:CAP_SIS);
  const mas=fun.metodo.ops.filter(o=>!s||o.f>s[0]).map(o=>{const v=Math.abs(o.i)*k,q=(o.q||0)*k,eu=o.t==='f',lleva=eu?+IBKR.europa(v).toFixed(2)+v*0.0005:+(IBKR.eeuu(v*o.r,q)/o.r).toFixed(2)+v*(IBKR.cambio+0.0005);
    return[o.f,comision(v,o.s,q,o.r)+v*((eu?0:num(S.cfg.fx))+num(S.cfg.slip))/100-lleva]});
  let a=0,i=0;return C.filter(x=>x[0]>b).map(x=>{while(i<mas.length&&mas[i][0]<=x[0])a+=mas[i++][1];return[x[0],x[1]*k-a]})}
/* Lo que dice su línea de la clasificación mientras no tiene posiciones */
const notaFun=()=>fun.metodo.pos.length?'':fun.pend?'compra al cierre del '+fMot(fun.pend.para):'espera los datos para empezar';

const SECTOR={'Information Technology':'tecnología','Health Care':'salud','Communication Services':'comunicación',Financials:'pagos y bolsas','Consumer Staples':'consumo básico','Consumer Discretionary':'consumo','Industrials':'industria',Materials:'materiales',Energy:'energía',Utilities:'electricidad y agua'};
/* Las cuatro señales: nombre, qué mide, valor, límite y unidad */
const SENAL=[['Paro','Subida desde su mínimo de un año',x=>n2(x)+' puntos',()=>'alerta desde 0,5'],['Tipos de interés','Los de 10 años menos los de 3 meses',x=>n2(x)+' puntos',()=>'alerta por debajo de 0'],
  ['Inflación','Subida de los precios en un año',x=>n1(x)+' %',()=>'alerta por encima del 4 %'],['Crédito','Lo que pagan de más las empresas',x=>n2(x)+' puntos',l=>'alerta por encima de '+n2(l)]];
const inviertePc=w=>w===1?'todo el dinero':`el ${Math.round(w*100)} % del dinero`,deA=(a,b)=>`de invertir ${inviertePc(a)} a invertir ${inviertePc(b)}`.replace(/( % del dinero)(.*) del dinero$/,'$1$2'),plural=(n,t)=>`${n} ${t}${n===1?'':'s'}`,cuantas=n=>n===0?'ninguna alerta':n===1?'1 alerta de 4':n+' alertas de 4';
async function renderFun(){
  if(!fun)$('fCta').innerHTML='<div class="mut small">Cargando…</div>';
  const j=await cargarFun();if(!$('vFun').classList.contains('on'))return;
  ['fSen','fPlan','fDon','fPos','fOps'].forEach(k=>$(k).style.display=j?'':'none');
  if(!j){$('fCta').innerHTML='<h2>Cuenta de Fundamental</h2><p class="mut small" style="margin:8px 0 0">Todavía no llegan los datos. Prueba en un rato.</p>';return}
  pintaFunCta(j);pintaFunSen(j);pintaFunPlan(j);pintaFunDon(j);pintaFunPos(j);pintaFunOps(j)}
function pintaFunCta(j){
  const C=j.curva,u=C[C.length-1],M=j.metodo,de=v=>(v/CAP_SIS-1)*100,g=de(u[1]),b=de(u[3]),sp=v=>`<span class="${cls(Math.round(v*10))}">${pct(v,1)}</span>`,caida=i=>{let p=CAP_SIS,d=0;for(const x of C){p=Math.max(p,x[i]);d=Math.min(d,x[i]/p-1)}return n1(Math.abs(d*100))+' %'};
  const rival='<p class="mut small" style="margin:8px 0 0">Su rival son dos fondos índice con el mismo reparto: 70 % EE. UU. y 30 % Europa. Si no le gana, elegir empresas no merece la pena.</p>',viejo=Date.now()-Date.parse(j.fecha)>5*864e5?'<div class="aviso">Los datos tienen varios días: revisa en GitHub la tarea «Buscador».</div>':'';
  $('fCta').innerHTML=`<div class="between"><h2>Cuenta de Fundamental</h2><span class="mut small">cierre del ${fNum(j.fecha)}</span></div>
    <div style="font-size:30px;font-weight:800;margin:4px 0 6px" class="num">${eur(u[1],0)}</div>`+
    (M.est.ord?kvR('Desde el '+fNum(j.ini),sp(g))+kvR('Su rival',sp(b))+kvR('Diferencia',`<span class="${cls(Math.round((g-b)*10))}">${pct(g-b,1).replace(' %',' puntos')}</span>`)+kvR('Peor caída (su rival)',`${caida(1)} (${caida(3)})`)+
      kvR('Costes',`${eur(M.est.com,0)} en ${M.est.ord} órdenes`)+(M.est.div>=0.5?kvR('Dividendos cobrados',eur(M.est.div,0)):'')
     :`<p style="margin:4px 0 0">${j.pend?`Empieza con la compra del <b>${fMot(j.pend.para)}</b>, al cierre de Nueva York.`:'Espera los datos para hacer la primera compra.'}</p>`)+rival+viejo;
  if(funC){funC.remove();funC=null}$('fGraf').style.display='none';$('fLey').innerHTML='';if(!M.est.ord)return;
  if(C.length<3){$('fLey').textContent='El gráfico aparecerá tras la segunda sesión.';return}
  $('fGraf').style.display='block';$('fGraf').innerHTML='';
  funC=LightweightCharts.createChart($('fGraf'),{height:220,layout:{background:{type:'solid',color:'transparent'},textColor:'#8aa0b3',fontSize:11},grid:{vertLines:{color:'#1c2f40'},horzLines:{color:'#1c2f40'}},rightPriceScale:{borderColor:'#24394c'},timeScale:{borderColor:'#24394c'},handleScroll:{vertTouchDrag:false},localization:{locale:'es-ES',priceFormatter:p=>Math.round(p).toLocaleString('es-ES',{useGrouping:'always'})}});
  const n=Math.ceil(C.length/500),G=C.filter((x,i)=>i%n===0||i===C.length-1),linea=(i,color,w)=>funC.addLineSeries({color,lineWidth:w,priceLineVisible:false}).setData(G.map(x=>({time:x[0],value:x[i]}))); // en el ancho del móvil caben unos 500 puntos
  linea(3,'#8aa0b3',1.5);linea(1,COLOR.fundamental,2.5);funC.timeScale().fitContent();
  $('fLey').innerHTML=`<span><i style="background:${COLOR.fundamental}"></i>Fundamental</span><span><i style="background:#8aa0b3"></i>Su rival</span>`}
/* Cuánto se invierte y por qué */
function pintaFunSen(j){
  const x=j.sen[j.sen.length-1];if(!x){$('fSen').innerHTML='<h2>Cuánto invierte</h2><p class="mut small" style="margin:8px 0 0">Todavía no han llegado las señales económicas. Se vuelve a intentar cada noche.</p>';return}
  const w=j.pend?j.pend.w:j.w,E=[1,1,0.7,0.4,0.25],C=j.curva,u=C[C.length-1],dif=u[1]-u[2],hubo=C.some(c=>c[0]>j.ini&&Math.abs(c[1]-c[2])>=1),
    cambia=x.n!==j.nivel&&E[x.n]!==w?`<p class="small" style="margin:8px 0 0"><b>Aviso:</b> ahora hay ${cuantas(x.n)}. Si el mes que viene se repite, invertirá ${inviertePc(E[x.n])}.</p>`:'';
  $('fSen').innerHTML=`<div class="between"><h2>Cuánto invierte</h2><span class="tag ${w===1?'c':'v'}" style="margin:0">${cuantas(j.nivel).toUpperCase()}</span></div><p style="margin:8px 0 4px">${j.metodo.pos.length&&w===j.w?'Tiene invertido':'Invertirá'} <b>${inviertePc(w)}</b>.</p>`+
    SENAL.map(([n,q,v,l],i)=>`<div class="it" style="cursor:default"><div class="tx"><b>${n}</b><span style="white-space:normal">${q}</span></div><div class="vl"><b class="${x.a[i]?'down':'up'}">${v(x.v[i])}</b><span class="mut">${l(x.lim)}</span></div></div>`).join('')+cambia+
    (hubo?kvR('Lo que ha aportado tener liquidez',`<span class="${cls(Math.round(dif))}">${dif>0?'+':''}${eur(dif,0)}</span>`):'')+
    `<p class="mut small" style="margin:8px 0 0">Datos de EE. UU. de ${MESES[+x.m.slice(5)-1]}. Se miran al acabar cada mes; la próxima vez, el ${fMot(j.prox.lee)}. Con dos alertas invierte el 70 %, con tres el 40 % y con las cuatro el 25 %, si se repiten dos meses seguidos.</p>`}
/* Lo que va a hacer o, si no hay nada pendiente, lo último que hizo y la próxima revisión */
function pintaFunPlan(j){
  const P=j.pend,r=j.revs[j.revs.length-1],V=10,T=j.curva[j.curva.length-1][1],it=(s,n,a,b,t='')=>itR(s,t,[esc(n)],a,b),at=j.atasco?`<div class="aviso">${j.atasco.que==='revisión'?'La revisión':'La lectura de las señales'} espera desde el ${fMed(j.atasco.desde)} porque faltan datos. Se vuelve a intentar cada noche.</div>`:'',C='<span class="tag c">COMPRA</span>',W='<span class="tag v">VENTA</span>';
  const sigue=j.atasco&&j.atasco.que==='revisión'?'':`<p class="small" style="margin:8px 0 0">Próxima revisión: el <b>${fMot(j.prox.rev)}</b>, con las operaciones al cierre del ${fMot(j.prox.para)}. Hasta entonces solo compra o vende si cambian las señales.</p>`;
  if(!P&&!r){$('fPlan').innerHTML='<h2>Próximos pasos</h2><p class="mut small" style="margin:8px 0 0">Elegirá las empresas en cuanto lleguen los datos.</p>'+at;return}
  if(!P||P.tipo==='liquidez'){
    const t=P?`<p class="small" style="margin:8px 0 0">Al cierre del <b>${fMot(P.para)}</b> ${P.w<j.w?'vende':'compra'} un poco de todo: pasa ${deA(j.w,P.w)}.</p>`:sigue,k=j.metodo.ops.filter(o=>r&&o.f===r.ej),n=q=>k.filter(o=>o.t===q).length,
      h=!P&&r&&r.ej?`<h3 class="mt">Lo último que hizo, el ${fNum(r.ej)}</h3><p class="small" style="margin:6px 0 0">${r.tipo==='inicio'?`Primera compra: ${n('c')} empresas y el fondo de Europa.`:r.tipo==='liquidez'?`${r.w<r.antes?'Vendió':'Compró'} un poco de todo para pasar ${deA(r.antes,r.w)}.`:n('c')+n('v')+n('a')?`Revisión: ${plural(n('c'),'compra')}, ${plural(n('v'),'venta')} y ${plural(n('a'),'ajuste')} de peso.`:'Revisión sin cambios.'}</p>`:'';
    $('fPlan').innerHTML='<h2>Próximos pasos</h2>'+(t||at)+h+(t?at:'');return}
  const de=new Map(j.metodo.pos.map(p=>[p.s,p])),nuevas=P.lista.filter(y=>!de.has(y[0])),L=nuevas.map(([s,n,sec,p])=>it(s,n,'unos '+eur(p*0.7*P.w*T,0),`<span class="mut">${SECTOR[sec]||esc(sec)}</span>`,C)),F=(P.fuera||[]).map(([s,m])=>{const p=de.get(s)||{n:'',v:0};return it(s,p.n,eur(p.v/j.fx,0),`<span class="mut">${esc(m)}</span>`,W)});
  $('fPlan').innerHTML=`<h2>${P.tipo==='inicio'?'Primera compra':'Revisión'}</h2><p class="small" style="margin:8px 0 0">Al cierre del <b>${fMot(P.para)}</b> ${P.tipo==='inicio'?`compra ${nuevas.length} empresas de EE. UU. y unos ${eur(0.3*P.w*T,0)} del fondo de Europa.`:nuevas.length||F.length?`compra ${nuevas.length}, vende ${F.length} y ajusta los pesos que se hayan apartado.`:'no cambia de empresas. Solo ajusta los pesos que se hayan apartado.'}</p>`+
    F.join('')+L.slice(0,V).join('')+(L.length>V?`<details class="mt"><summary class="small">Ver las otras ${L.length-V}</summary>${L.slice(V).join('')}</details>`:'')+at}
function pintaFunDon(j){
  const M=j.metodo,us=M.pos.reduce((s,p)=>s+p.v,0)/j.fx,T=us+M.eu+M.efe,q=v=>`${eur(v,0)} <span class="mut" style="font-weight:400">· ${n1(v*100/T)} %</span>`,s={};$('fDon').style.display=us?'':'none';if(!us)return;
  for(const p of M.pos)s[p.sec]=(s[p.sec]||0)+p.v/j.fx/us*100;
  $('fDon').innerHTML='<h2 style="margin-bottom:4px">Dónde está el dinero</h2>'+kvR(`${M.pos.length} empresas de EE. UU.`,q(us))+kvR('Fondo índice de Europa',q(M.eu))+kvR('Efectivo',q(Math.max(0,M.efe)))+
    `<p class="mut small" style="margin:8px 0 0">Las de EE. UU., por sectores: ${Object.entries(s).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${SECTOR[k]||esc(k)} ${Math.round(v)}\u00a0%`).join(', ')}. El efectivo renta el ${n2(j.tipo)} % al año.</p>`}
function pintaFunPos(j){
  const L=[...j.metodo.pos].sort((a,b)=>b.v-a.v),T=j.curva[j.curva.length-1][1],V=10;$('fPos').style.display=L.length?'':'none';if(!L.length)return;
  const fila=p=>{const e=p.v/j.fx,g=(e/p.c-1)*100;return itR(p.s,p.sin?'<span class="tag v">NO COTIZA</span>':'',[esc(p.n)+' · desde '+fMed(p.f)],eur(e,0),`<span class="${cls(Math.round(g*10))}">${pct(g,1)}</span> <span class="mut">· ${n1(e*100/T)} %</span>`)};
  $('fPos').innerHTML=`<div class="between"><h2>Empresas</h2><span class="mut small">ganancia en euros · peso</span></div>`+L.slice(0,V).map(fila).join('')+(L.length>V?`<details class="mt" id="fMas"${funTodas?' open':''}><summary class="small">Ver las otras ${L.length-V}</summary>${L.slice(V).map(fila).join('')}</details>`:'');
  const d=$('fMas');if(d)d.ontoggle=()=>funTodas=d.open}
function pintaFunOps(j){
  const v=j.metodo.ops.filter(o=>o.t==='v');$('fOps').style.display=v.length?'':'none';if(!v.length)return;
  $('fOps').innerHTML=`<div class="between"><h2>Ventas hechas</h2><span class="mut small">${v.filter(o=>o.g>0).length} de ${v.length} con ganancia</span></div>`+v.slice(-20).reverse().map(o=>`<div class="kv"><span>${esc(o.s)} <span class="mut small">${fMed(o.de)} – ${fMed(o.f)}<br>${esc(o.m)}</span></span><b class="${cls(o.g)}" style="white-space:nowrap">${pct(o.g,1)}</b></div>`).join('')}
$('vFun').addEventListener('click',e=>{const it=e.target.closest('.it[data-sym]');if(it)abrirGrafico(it.dataset.sym)});
