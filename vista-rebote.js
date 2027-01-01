/* Pantalla de Rebote. El sistema opera solo cada noche en GitHub (scan/rebote.js → rebote.json); aquí se lee y se enseña */
const REB_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/rebote.json',REB_KEY='bolsa_rebote';
let reb=null,rebT=0,rebC=null;
const valeReb=j=>!!(j&&j.v&&j.curva&&j.curva.length&&j.plan);
try{const j=JSON.parse(localStorage.getItem(REB_KEY)||'null');if(valeReb(j))reb=j}catch(e){}
async function cargarReb(){
  if(reb&&Date.now()-rebT<30*6e4)return reb;
  try{const r=await fetch(REB_URL+'?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();if(valeReb(j)){reb=j;rebT=Date.now();try{localStorage.setItem(REB_KEY,JSON.stringify(j))}catch(e){}}}
  catch(e){console.log(e)} // sin red: la última copia
  return reb}
/* Para la clasificación: desde la sesión b, con 10.000 € y las comisiones de Ajustes (la cuenta lleva ya las de Interactive Brokers, que son las que trae la app). Como está en dólares, no paga el cambio de divisa en cada orden */
function pistaReb(b){
  if(!reb)return[];const C=reb.curva;let s=null;for(const x of C)if(x[0]<=b)s=x;const k=CAP_SIS/(s?s[1]:CAP_SIS),fx=new Map(C.map(x=>[x[0],x[2]/x[1]]));
  const mas=reb.ops.filter(o=>o.t!=='d'&&(!s||o.f>s[0])).map(o=>{const r=fx.get(o.f)||reb.eur,v=Math.abs(o.v)*k/r,q=o.q*k,ib=S.cfg.com.modo==='ibkr';
    const lleva=o.t==='f'?IBKR.fondoUSD(v*r)/r:+(IBKR.eeuu(v*r,q)/r).toFixed(2)+v*0.0005;return[o.f,(o.t==='f'&&ib?lleva-v*0.0005:comision(v,o.s,q,r))+v*num(S.cfg.slip)/100-lleva]});
  let a=0,i=0;return C.filter(x=>x[0]>b).map(x=>{while(i<mas.length&&mas[i][0]<=x[0])a+=mas[i++][1];return[x[0],x[1]*k-a]})}

const kvR=(a,b)=>`<div class="kv"><span>${a}</span><b>${b}</b></div>`,accR=q=>qf(q)+(q===1?' acción':' acciones');
const itR=(s,tag,l2,a,b)=>`<div class="it" data-sym="${esc(s)}"><div class="tx"><b>${esc(s)}${tag}</b>${l2.map(x=>`<span>${x}</span>`).join('')}</div><div class="vl"><b>${a}</b><span>${b}</span></div></div>`;
async function renderReb(){
  if(!reb)$('rebCta').innerHTML='<div class="mut small">Cargando…</div>';
  const j=await cargarReb();if(!$('vReb').classList.contains('on'))return;
  ['rebPlan','rebPos','rebSen','rebOps'].forEach(k=>$(k).style.display=j?'':'none');
  if(!j){$('rebCta').innerHTML='<h2>Cuenta de Rebote</h2><p class="mut small" style="margin:8px 0 0">Todavía no llegan los datos. Prueba en un rato.</p>';return}
  pintaRebCta(j);pintaRebPlan(j);pintaRebPos(j);pintaRebSen(j);pintaRebOps(j)}
function pintaRebCta(j){
  const C=j.curva,u=C[C.length-1],de=v=>(v/CAP_SIS-1)*100,g=de(u[1]),b=de(u[3]),sp=v=>`<span class="${cls(Math.round(v*10))}">${pct(v,1)}</span>`,e=v=>eur(v/j.eur,0),acc=j.pos.reduce((s,p)=>s+p.q*p.u,0);
  const caida=i=>{let p=CAP_SIS,d=0;for(const x of C){p=Math.max(p,x[i]);d=Math.min(d,x[i]/p-1)}return n1(Math.abs(d*100))+' %'};
  $('rebCta').innerHTML=`<div class="between"><h2>Cuenta de Rebote</h2><span class="mut small">cierre del ${fNum(j.fecha)}</span></div>
    <div style="font-size:30px;font-weight:800;margin:4px 0 6px" class="num">${eur(u[1],0)}</div>`+
    kvR('Desde el '+fNum(j.ini),sp(g))+kvR('S&P 500, con dividendos',sp(b))+kvR('Diferencia',`<span class="${cls(Math.round((g-b)*10))}">${pct(g-b,1).replace(' %',' puntos')}</span>`)+kvR('Peor caída (S&P 500)',`${caida(1)} (${caida(3)})`)+
    (j.est.ord?kvR('Comisiones pagadas',`${eur(j.est.com,0)} en ${j.est.ord} órdenes`):'')+
    `<h3 style="margin:14px 0 2px">Dónde está el dinero</h3>`+kvR(`En acciones (${j.pos.length} de 7)`,e(acc))+kvR('En el fondo del S&P 500',e(j.fondo))+kvR('En efectivo',e(Math.max(0,j.efe)))+
    `<p class="mut small" style="margin:8px 0 0">La cuenta está en dólares y se ve en euros al cambio de cada cierre: el resultado incluye lo que gane o pierda el dólar.</p>`+
    (j.parado?`<div class="aviso">Ha dejado de comprar desde el ${fNum(j.parado.f)}: ${j.parado.m==='caida'?'la cuenta ha caído más de un 45 % desde su máximo':'tras 200 operaciones, la media es de pérdida'}.</div>`:'')+
    (Date.now()-Date.parse(j.fecha)>5*864e5?'<div class="aviso">Los datos tienen varios días: revisa en GitHub la tarea «Buscador».</div>':'');
  if(rebC){rebC.remove();rebC=null}$('rebGraf').style.display='none';$('rebLey').innerHTML='';
  if(C.length<2){$('rebLey').textContent='El gráfico aparecerá cuando haya dos días.';return}
  $('rebGraf').style.display='block';$('rebGraf').innerHTML='';
  rebC=LightweightCharts.createChart($('rebGraf'),{height:220,layout:{background:{type:'solid',color:'transparent'},textColor:'#8aa0b3',fontSize:11},grid:{vertLines:{color:'#1c2f40'},horzLines:{color:'#1c2f40'}},rightPriceScale:{borderColor:'#24394c'},timeScale:{borderColor:'#24394c'},handleScroll:{vertTouchDrag:false},localization:{locale:'es-ES',priceFormatter:p=>Math.round(p).toLocaleString('es-ES',{useGrouping:'always'})}});
  const linea=(i,color,w)=>rebC.addLineSeries({color,lineWidth:w,priceLineVisible:false}).setData(C.map(x=>({time:x[0],value:x[i]})));
  linea(3,COLOR.sp,1.5);linea(1,COLOR.rebote,2.5);rebC.timeScale().fitContent();
  $('rebLey').innerHTML=`<span><i style="background:${COLOR.rebote}"></i>Rebote</span><span><i style="background:${COLOR.sp}"></i>S&P 500</span>`}
/* Lo que hará, o acaba de hacer, en la apertura que sigue al último cierre */
const SALEN={rebote:'ya ha rebotado',plazo:'lleva 10 sesiones'};
function pintaRebPlan(j){
  const P=j.plan,ab=PERM.apertura(P.para),ya=Date.now()>ab,m=Math.abs(P.fondo)>1?P.fondo:0;
  const L=P.vende.map(o=>{const p=j.pos.find(x=>x.s===o.s);return itR(o.s,'<span class="tag v">VENTA</span>',[esc(p.n)],eur(p.q*p.u/j.eur,0),`<span class="mut">${SALEN[o.m]||esc(o.m)}</span>`)}).concat(P.compra.map(o=>itR(o.s,'<span class="tag c">COMPRA</span>',[esc(o.n)],eur(o.v/j.eur,0),`<span class="mut">${accR(o.q)}</span>`)));
  if(m)L.push(kvR('Fondo del S&P 500',`${m>0?'mete':'saca'} unos ${eur(Math.abs(m)/j.eur,0)}`));
  $('rebPlan').innerHTML=`<h2>${ya?'Última apertura':'Próxima apertura'}</h2><p class="mut small" style="margin:6px 0 0">${L.length?ya?`Hecho el ${PERM.cuando(ab)}. El resultado llega esta noche, con los datos del cierre.`:`El ${PERM.cuando(ab)} hará esto sin preguntarte. Son cantidades aproximadas: dependen del precio de apertura.`:`${ya?'No tenía':'No tiene'} nada que hacer el ${PERM.cuando(ab)}.`}</p>`+L.join('')+
    (j.mal.length?`<p class="mut small" style="margin:8px 0 0">La vez anterior no se hizo: ${j.mal.map(([s,r,t])=>`${t==='v'?'vender':'comprar'} ${esc(s)} (${esc(r)})`).join(', ')}.</p>`:'')}
function pintaRebPos(j){
  $('rebPos').innerHTML=`<div class="between"><h2>Posiciones</h2><span class="mut small">al último cierre</span></div>`+(j.pos.length?[...j.pos].sort((a,b)=>b.q*b.u-a.q*a.u).map(p=>{const g=((p.q*p.u+p.div)/(p.q*p.px)-1)*100;
    return itR(p.s,p.salir?'<span class="tag v">SE VENDE</span>':'',[esc(p.n),`${p.sin?'no cotiza':p.ses?`sesión ${p.ses} de 10`:'vuelve a contar 10 sesiones'}${p.rsi!=null?' · RSI '+Math.round(p.rsi):''}`],eur(p.q*p.u/j.eur,0),`<span class="${cls(g)}">${pct(g,1)}</span>`)}).join(''):'<p class="mut small" style="margin:8px 0 0">No tiene acciones ahora mismo.</p>')}
function pintaRebSen(j){
  const L=j.lista,V=12;
  $('rebSen').innerHTML='<h2>Señales del último cierre</h2>'+(L.length?L.slice(0,V).map(x=>itR(x.s,x.e?'':'<span class="tag c">COMPRA</span>',[esc(x.n)+(x.e?' · '+esc(x.e):'')],n1(-x.z),`<span class="mut">fuerza ${Math.floor(x.f)} · RSI ${Math.round(x.r)}</span>`)).join('')+
      (L.length>V?`<p class="mut small" style="margin:8px 0 0">Y ${L.length-V} más.</p>`:'')+'<p class="mut small" style="margin:8px 0 0">El número grande es la caída: cuántos movimientos diarios normales está por debajo de su media de 20 sesiones. Fuerza: su puesto entre las 1.000, de 0 a 100.</p>'
    :'<p class="mut small" style="margin:8px 0 0">Ninguna. Es normal: pasa casi 4 de cada 10 noches.</p>')}
function pintaRebOps(j){
  const v=j.ops.filter(o=>o.t==='v'),s=j.est,m=s.n?s.pc/s.n:0;
  $('rebOps').innerHTML=`<div class="between"><h2>Ventas hechas</h2>${s.n?`<span class="mut small">${s.g} de ${s.n} con ganancia</span>`:''}</div>`+(s.n?`<p class="mut small" style="margin:6px 0 4px">Media por operación, sin comisiones: <b class="${cls(Math.round(m*10))}">${pct(m,1)}</b>. En la prueba histórica fue de +0,95 %. ${s.n<200?'Hasta unas 200 operaciones no se puede saber si funciona.':''}</p>`+
    v.slice(-30).reverse().map(o=>`<div class="kv"><span>${esc(o.s)} <span class="mut small">${fMed(o.ent)} – ${fMed(o.f)}${o.m==='plazo'?' · 10 sesiones':o.m==='rebote'?'':' · '+esc(o.m)}</span></span><b class="${cls(o.pc)}">${pct(o.pc,1)}</b></div>`).join(''):'<p class="mut small" style="margin:8px 0 0">Todavía ninguna. Suele vender a los 3 o 4 días de comprar.</p>')}
$('vReb').addEventListener('click',e=>{const it=e.target.closest('.it[data-sym]');if(it)abrirGrafico(it.dataset.sym)});
