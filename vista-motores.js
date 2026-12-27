/* Pestaña Tres Motores: la lista y la cartera ficticia se calculan cada noche en GitHub; aquí se muestran */
const MOT_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/motores.json',MOT_KEY='bolsa_motores';
const NMOT={T:'Tendencia',C:'Calidad',A:'Accionista'},MESES=['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
let mot=null,motT=0,motC=null,zMotor='T';
const motCfg=()=>S.motores||(S.motores={freno:false}),cualMot=()=>motCfg().freno?'freno':'normal';
const dol=n=>Math.round(n).toLocaleString('es-ES',{useGrouping:'always'})+' $';
const fMot=f=>new Date(f+'T12:00:00').toLocaleDateString('es-ES',{weekday:'long',day:'numeric',month:'long'}).replace(',',''),fNum=f=>f.split('-').reverse().join('/'),fMed=f=>fNum(f).slice(0,6)+f.slice(2,4);
async function cargarMot(){
  if(mot&&Date.now()-motT<30*6e4)return mot;
  try{const r=await fetch(MOT_URL+'?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);mot=await r.json();motT=Date.now();try{localStorage.setItem(MOT_KEY,JSON.stringify(mot))}catch(e){}}
  catch(e){console.log(e);if(!mot)try{mot=JSON.parse(localStorage.getItem(MOT_KEY)||'null')}catch(x){}} // sin red: la última copia
  return mot}
async function renderMot(){
  $('zFreno').checked=!!motCfg().freno;if(!mot)$('zCta').innerHTML='<div class="mut small">Cargando…</div>';
  const j=await cargarMot();if(!$('vMot').classList.contains('on'))return;
  if(!j){$('zCta').innerHTML='<div class="aviso" style="margin:0">No llegan los datos. Prueba en un rato.</div>';return}
  pintaMotCta(j);pintaMotRev(j);pintaMotPos(j);pintaMotLista(j);
  $('zFrenoTxt').innerHTML=`Si el S&P 500 cierra el mes bajo su media de 200 sesiones, deja la cartera a la mitad. Hoy está un <b>${n1(Math.abs(j.sp.dist))} % por ${j.sp.bajo?'debajo':'encima'}</b>.`}
function pintaMotCta(j){
  const viejo=Date.now()-Date.parse(j.fecha)>5*864e5?'<div class="aviso">Los datos tienen varios días: revisa en GitHub la tarea «Buscador».</div>':'',cu=j.curva,u=cu[cu.length-1];
  if(motC){motC.remove();motC=null}$('zGraf').style.display='none';$('zLey').innerHTML='';
  if(!u){$('zCta').innerHTML=`<h2>Cartera ficticia</h2><p style="margin:8px 0 0">Empieza con <b>10.000 $</b> al cierre del <b>${fMot(j.prox.para)}</b>, con la lista que salga el ${fMot(j.prox.f)}.</p><p class="mut small" style="margin:8px 0 0">Se compara con el S&P 500 desde ese mismo día. En Resultados compite, en euros, con los demás sistemas.</p>`+viejo;return}
  const k=motCfg().freno?2:1,cap=cu[0][3],dif=(v,b)=>(v/b-1)*100,m=dif(u[k],cap),b=dif(u[3],cap),caida=i=>{let p=cap,d=0;for(const x of cu){p=Math.max(p,x[i]);d=Math.min(d,x[i]/p-1)}return d*100};
  const kv=(a,c)=>`<div class="kv"><span>${a}</span><b>${c}</b></div>`,sp=v=>`<span class="${cls(v)}">${pct(v,1)}</span>`;
  $('zCta').innerHTML=`<div class="between"><h2>Cartera ficticia</h2><span class="mut small">cierre del ${fNum(j.fecha)}</span></div>
    <div style="font-size:30px;font-weight:800;margin:4px 0 6px" class="num">${dol(u[k])}</div>`+
    kv('Desde el '+fNum(cu[0][0]),sp(m))+kv('S&P 500, con dividendos',sp(b))+kv('Diferencia',`<span class="${cls(m-b)}">${pct(m-b,1).replace(' %',' puntos')}</span>`)+kv('Peor caída (S&P 500)',`${n1(caida(k))} % (${n1(caida(3))} %)`)+'<p class="mut small" style="margin:8px 0 0">En dólares y desde su primera compra. En Resultados compite, en euros, con los demás sistemas.</p>'+viejo;
  if(cu.length<2){$('zLey').textContent='El gráfico aparecerá cuando haya dos días.';return}
  $('zGraf').style.display='block';$('zGraf').innerHTML='';
  motC=LightweightCharts.createChart($('zGraf'),{height:220,layout:{background:{type:'solid',color:'transparent'},textColor:'#8aa0b3',fontSize:11},grid:{vertLines:{color:'#1c2f40'},horzLines:{color:'#1c2f40'}},rightPriceScale:{borderColor:'#24394c'},timeScale:{borderColor:'#24394c'},handleScroll:{vertTouchDrag:false},localization:{locale:'es-ES',priceFormatter:p=>Math.round(p).toLocaleString('es-ES',{useGrouping:'always'})}});
  const linea=(i,color,w)=>motC.addLineSeries({color,lineWidth:w,priceLineVisible:false}).setData(cu.map(x=>({time:x[0],value:x[i]})));
  linea(3,'#f0b429',1.5);linea(k,'#3b9eff',2.5);motC.timeScale().fitContent();
  $('zLey').innerHTML=`<span><i style="background:#3b9eff"></i>Tres Motores${k===2?' con freno':''}</span><span><i style="background:#f0b429"></i>S&P 500</span>`}
function pintaMotRev(j){
  const r=j.revs[j.revs.length-1],prox=`<p class="mut small" style="margin:10px 0 0">Próxima revisión: ${fMot(j.prox.f)}. También llega en los avisos por correo.</p>`;
  if(!r){$('zRev').innerHTML=`<h2>Primera revisión</h2><p class="small" style="margin:8px 0 0">El ${fMot(j.prox.f)} se eligen las 30 acciones y se compran al cierre del ${fMot(j.prox.para)}. Te llegará en los avisos por correo.</p>`;return}
  const d=r[cualMot()],it=(x,t)=>`<div class="it" data-sym="${esc(x[0])}"><div class="tx"><b>${esc(x[0])}<span class="tag ${t==='c'?'c">COMPRA':'v">VENTA'}</span></b><span>${esc(x[1])} · ${NMOT[x[2]]}</span></div>${x[3]!=null?`<div class="vl"><b class="${cls(x[3])}">${pct(x[3],1)}</b></div>`:''}</div>`;
  $('zRev').innerHTML=`<h2>Revisión de ${MESES[+r.f.slice(5,7)-1]}</h2><p class="mut small" style="margin:6px 0 0">${r.ej?'Hecha al cierre del '+fMot(r.ej):'Se hará al cierre del '+fMot(r.para)}${motCfg().freno&&r.bajo?', con la cartera a la mitad por el freno':''}.</p>`+
    (d.vende.length+d.compra.length?d.vende.map(x=>it(x,'v')).join('')+d.compra.map(x=>it(x,'c')).join(''):'<p style="margin:10px 0 0">Sin cambios: se mantiene la cartera.</p>')+(r.ej?prox:'')}
function pintaMotPos(j){
  const c=j.carteras&&j.carteras[cualMot()],v=c?c.ops.filter(o=>o.g!=null):[];$('zPos').style.display=c&&c.pos.length?'':'none';$('zDia').style.display=v.length?'':'none';
  if(v.length)$('zDia').innerHTML=`<div class="between"><h2>Ventas hechas</h2><span class="mut small">${v.filter(o=>o.g>0).length} de ${v.length} con ganancia</span></div>`+v.slice(-20).reverse().map(o=>`<div class="kv"><span>${esc(o.s)} <span class="mut small">${fMed(o.de)} – ${fMed(o.f)}</span></span><b class="${cls(o.g)}">${pct(o.g,1)}</b></div>`).join('');
  if(!c||!c.pos.length)return;const E=c.efe+c.pos.reduce((s,p)=>s+p.v,0);
  $('zPos').innerHTML=`<div class="between"><h2>Posiciones</h2><span class="mut small">${c.pos.length} · efectivo ${n1(c.efe*100/E)} %</span></div>`+[...c.pos].sort((a,b)=>b.v-a.v).map(p=>{const g=(p.v/p.c-1)*100;
    return`<div class="it" data-sym="${esc(p.s)}"><div class="tx"><b>${esc(p.s)}<span class="tag">${NMOT[p.m]}</span></b><span>${esc(p.n)} · desde ${fMed(p.f)}</span></div><div class="vl"><b>${dol(p.v)}</b><span class="${cls(g)}">${pct(g,1)}</span> <span class="mut">· ${n1(p.v*100/E)} %</span></div></div>`}).join('')}
function pintaMotLista(j){
  const dentro=new Set(((j.carteras||{})[cualMot()]||{pos:[]}).pos.map(p=>p.s)),x=v=>zMotor==='T'?[pct(v,0),'en 12 meses']:zMotor==='C'?[Math.round(v)+' %','de sus activos']:[pct(v,1),'acciones'];
  $('zFecha').textContent='Lo que elegirían las reglas empezando de cero con los cierres del '+fNum(j.fecha)+'.';
  [...$('zSeg').children].forEach(b=>b.classList.toggle('on',b.dataset.m===zMotor));
  $('zLista').innerHTML=j.lista[zMotor].map(([s,n,v])=>{const [a,b]=x(v);return`<div class="it" data-sym="${esc(s)}"><div class="tx"><b>${esc(s)}${dentro.has(s)?'<span class="tag c">EN CARTERA</span>':''}</b><span>${esc(n)}</span></div><div class="vl"><b>${a}</b><span class="mut">${b}</span></div></div>`}).join('')+
    `<p class="mut small" style="margin:8px 0 0">${{T:'Subida de los últimos 12 meses, sin contar el último.',C:'Beneficio operativo de un año entre los activos. El orden usa la media de tres medidas.',A:'Cambio en el número de acciones en un año.'}[zMotor]}</p>`}
$('zFreno').onchange=e=>{motCfg().freno=e.target.checked;save();renderMot()};
$('zSeg').onclick=e=>{const b=e.target.closest('button');if(b&&mot){zMotor=b.dataset.m;pintaMotLista(mot)}};
$('vMot').addEventListener('click',e=>{const it=e.target.closest('.it[data-sym]');if(it)abrirGrafico(it.dataset.sym)});
