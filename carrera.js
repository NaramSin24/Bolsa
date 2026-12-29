/* La clasificación: cada sistema con 10.000 € desde el mismo día, todo en euros y con las mismas comisiones */
const COLOR={sp:'#f0b429',motores:'#3b9eff',rebote:'#5eead4',auto:'#26c281',sistema:'#a5d66b',metodo:'#c77dff',cortos:'#ef5350','':'#8aa0b3'};
let carC=null;
/* Día de salida (d) y última sesión de Nueva York ya cerrada en ese momento (b): todos parten de ahí con 10.000 € */
const salida=()=>{const n=new Date().toLocaleString('sv-SE',{timeZone:'America/New_York'});return{d:hoyISO(),b:new Date(Date.parse(n.slice(0,10))-(+n.slice(11,13)<16?864e5:0)).toISOString().slice(0,10)}};
/* Una sola vez: lo que Sistema y el módulo ya tuvieran en tu cartera pasa a su cuenta, con el dinero que costó */
function separaCuentas(){
  if(S.sep)return;S.sep=1;S.carrera=salida();
  const lar=(S.priv||{}).largos||{},sp=(S.sis||{}).pos||{},x=cfdMod(); // las de Sistema pasan a «Sistema a mano»
  if(x&&!Object.keys(x.pos||{}).length&&!(x.cerradas||[]).length){S.priv.listaC=x.lista;delete S.priv.cortos} // sin estrenar: el módulo la crea de nuevo con la parte que toque de los 10.000 €
  for(const o of S.ordenes)if(!o.cta)o.cta=o.met==='sistema'?'sistema':o.ev||o.cierra&&lar[o.sym]?'metodo':undefined;
  for(const [sym,p] of Object.entries(S.pos)){
    const c=sp[sym]?'sistema':lar[sym]?'metodo':null,van=c?p.lotes.filter(l=>l.q>0&&(c==='metodo'||l.met==='sistema')):[];if(!van.length)continue;
    const coste=van.reduce((s,l)=>s+l.eur,0),K=cta(c);K.pos[sym]=Object.assign({},p,{lotes:van});K.cash-=coste;S.cash+=coste;
    p.lotes=p.lotes.filter(l=>!van.includes(l));if(!p.lotes.length)delete S.pos[sym];
    S.movs.filter(m=>m.sym===sym&&m.tipo==='compra'&&van.some(l=>l.t===m.t)).forEach(m=>m.cta=c)}}
/* Motores y S&P 500 vienen en dólares: se pasan a euros. mercado: [fecha, S&P 500 con dividendos, dólares por euro] */
function deMercado(j,b){
  const M=j&&j.mercado;if(!M||!M.length)return null;let i0=0;M.forEach((x,i)=>{if(x[0]<=b)i0=i});
  const ult=(L,f)=>{let r=null;for(const x of L)if(x[0]<=f)r=x;return r},fx=f=>(ult(M,f)||M[0])[2];
  const sp=M.slice(i0).map(x=>[x[0],CAP_SIS*x[1]/M[i0][1]*M[i0][2]/x[2]]),q=cualMot(),k=q==='freno'?2:1,C=j.curva||[];
  if(!C.length)return{sp,mo:M.slice(i0).map(x=>[x[0],CAP_SIS])};
  const t1=C[0][0],s=ult(C,b),base=s?s[k]/fx(s[0]):C[0][3]/fx(t1),eurDe=(v,f)=>CAP_SIS*(v/fx(f))/base;
  // su cartera descuenta un 0,2 % por operación: aquí se cambia por las comisiones de Ajustes
  const mas=j.carteras[q].ops.filter(o=>!s||o.f>s[0]).map(o=>{const v=eurDe(Math.abs(o.i),o.f);return[o.f,comision(v)+v*(num(S.cfg.fx)+num(S.cfg.slip))/100-v*0.002]});
  return{sp,mo:M.slice(i0).map(x=>{const u=ult(C,x[0]);return[x[0],!u||x[0]<t1?CAP_SIS:eurDe(u[k],x[0])-mas.reduce((a,o)=>a+(o[0]<=x[0]?o[1]:0),0)]})}}
/* Participantes: {id,n,h:[[fecha,valor]],pos,ven:[ganancias]} */
function participantes(j){
  const {d:d0,b}=S.carrera||(S.carrera=salida()),L=[],m=deMercado(j,b),ini=[m?m.sp[0][0]:b,CAP_SIS];
  for(const c of ctas()){
    if(c==='auto'){const a=aut||{pos:[],ops:[]};L.push({id:c,n:NCTA[c],h:[ini,...pistaAuto(b)],pos:a.pos.length,ven:a.ops.filter(o=>o.t==='v'&&o.f>b).map(o=>o.g),nota:faltaAuto().length?'te pide permiso':a.fondo?'todo en el fondo':''});continue}
    const K=cta(c),h=K.hist.filter(x=>x.d>=d0),movs=S.movs.filter(x=>de(x,c)&&x.t>=Date.parse(d0)),ven=movs.filter(x=>x.pl!=null).map(x=>x.pl);let pos=Object.keys(K.pos).length,p;
    if(c){p=[ini,...h.map(x=>[x.d,x.v])];p.push([hoyISO(),valorCta(c)]);const x=c==='metodo'&&cfdMod();if(x){pos+=Object.keys(x.pos).length;ven.push(...x.cerradas.filter(o=>o.sal>=Date.parse(d0)).map(o=>o.eur))}}
    else{ // tu cartera solo entra si has operado; no cuentan los ingresos ni las retiradas
      if(!pos&&!movs.some(x=>x.tipo==='compra'||x.tipo==='venta')||!h.length)continue;let idx=CAP_SIS,a=K.hist.filter(x=>x.d<d0).pop()||h[0];p=[ini,...h.map(x=>{idx*=(x.v-(x.dep-a.dep))/a.v;a=x;return[x.d,idx]})]}
    L.push({id:c,n:NCTA[c],h:p,pos,ven,nota:K.fondo?'todo en el fondo':''})}
  if(reb)L.push({id:'rebote',n:'Rebote',h:[ini,...pistaReb(b)],pos:reb.pos.length,ven:reb.ops.filter(o=>o.t==='v'&&o.f>b).map(o=>o.pc),nota:reb.fondo>1?'todo en el fondo':''});
  if(S.cortos&&!NCTA.metodo){const c=S.cortos,h=(c.hist||[]).filter(x=>x.d>=d0),v0=h.length?h[0].v:valorCfd(c);
    L.push({id:'cortos',n:'Cortos CFD',h:[ini,...h.map(x=>[x.d,CAP_SIS*x.v/v0]),[hoyISO(),CAP_SIS*valorCfd(c)/v0]],pos:Object.keys(c.pos||{}).length,ven:(c.cerradas||[]).filter(o=>o.sal>=Date.parse(d0)).map(o=>o.eur)})}
  if(m){const c=j.carteras&&j.carteras[cualMot()];L.push({id:'motores',n:'Motores'+(motCfg().freno?' con freno':''),h:m.mo,pos:c?c.pos.length:0,ven:c?c.ops.filter(o=>o.g!=null&&o.f>b).map(o=>o.g):[],nota:c?'':'compra al cierre del '+fMot(j.prox.para)});
    L.push({id:'sp',n:'S&P 500',h:m.sp,ref:true})}
  for(const x of L){const u=new Map(x.h);x.h=[...u].sort((a,b)=>a[0]<b[0]?-1:1);x.v=x.h[x.h.length-1][1]}
  return L.sort((a,b)=>b.v-a.v)}
async function pintaCarrera(){
  const [j]=await Promise.all([cargarMot(),cargarAuto(),cargarReb()]);if(!$('vRes').classList.contains('on'))return;
  const L=participantes(j),puesto=x=>1+L.filter(y=>!y.ref&&Math.round(y.v)>Math.round(x.v)).length; // los empates comparten puesto
  $('carLista').innerHTML=L.map(x=>{const g=(x.v/CAP_SIS-1)*100,gan=(x.ven||[]).filter(v=>v>0).length;
    const sub=x.ref?'referencia, con dividendos':[x.pos?x.pos+(x.pos>1?' posiciones':' posición'):x.nota||'en efectivo',x.ven.length?`${x.ven.length} cerrada${x.ven.length>1?'s':''}, ${Math.round(gan*100/x.ven.length)} % ganan`:''].filter(Boolean).join(' · ');
    return`<div class="it" data-ir="${x.id}"><div style="width:22px;text-align:center;font-weight:800;color:${COLOR[x.id]}">${x.ref?'–':puesto(x)}</div><div class="tx"><b>${esc(x.n)}</b><span>${esc(sub)}</span></div><div class="vl"><b>${eur(x.v,0)}</b><span class="${cls(Math.round(g*10))}">${pct(g,1)}</span></div></div>`}).join('');
  $('carNota').innerHTML=`Desde el ${fDia(S.carrera.d+'T12:00:00')}, con 10.000 € cada uno, en euros y con las comisiones de Ajustes${S.cfg.com.modo==='ibkr'?', que son las de Interactive Brokers':''}. Sistema, Motores, Rebote y el S&P 500 se actualizan al cierre de cada sesión; Motores y el S&P 500 cobran los dividendos sin retención. El dinero sin invertir de Sistema${NCTA.metodo?', Método':''} y Rebote está en un fondo del S&P 500. Rebote tiene la cuenta en dólares y solo paga el cambio al empezar.`+(j&&j.mercado?'':' <span class="warn">No llegan los datos de Motores ni del S&P 500.</span>');
  if(carC){carC.remove();carC=null}$('carGraf').style.display='none';$('carLey').innerHTML='';
  if(!L.some(x=>x.h.length>2)||!L.some(x=>x.h.some(p=>Math.abs(p[1]-CAP_SIS)>=1))){$('carLey').textContent='El gráfico aparecerá tras la primera sesión.';return}
  $('carGraf').style.display='block';$('carGraf').innerHTML='';
  carC=LightweightCharts.createChart($('carGraf'),{height:230,layout:{background:{type:'solid',color:'transparent'},textColor:'#8aa0b3',fontSize:11},grid:{vertLines:{color:'#1c2f40'},horzLines:{color:'#1c2f40'}},rightPriceScale:{borderColor:'#24394c'},timeScale:{borderColor:'#24394c'},handleScroll:{vertTouchDrag:false},localization:{locale:'es-ES',priceFormatter:p=>Math.round(p).toLocaleString('es-ES',{useGrouping:'always'})}});
  for(const x of L)carC.addLineSeries({color:COLOR[x.id],lineWidth:x.ref?1.5:2,lineStyle:x.ref?2:0,priceLineVisible:false,lastValueVisible:false}).setData(x.h.map(([time,value])=>({time,value})));
  carC.timeScale().fitContent();$('carLey').innerHTML=L.map(x=>`<span><i style="background:${COLOR[x.id]}"></i>${esc(x.n)}</span>`).join('')}
$('carLista').onclick=e=>{const it=e.target.closest('.it');if(!it)return;const c=it.dataset.ir;if(c==='sp')return abrirGrafico('^GSPC');if(c==='motores')return show('vMot');if(c==='rebote')return show('vReb');if(c==='auto')return show('vMet');if(c==='cortos')return show('vCor');vCta=c;show('vCar')};
$('carReset').onclick=()=>{if(!confirm('¿Empezar de cero? Todos los sistemas vuelven a 10.000 € y se borran sus posiciones y operaciones. Motores y Rebote siguen su curso y se comparan desde hoy. Tu cartera, tus listas y tus ajustes no cambian.'))return;
  S.cuentas={};S.ordenes=S.ordenes.filter(o=>!o.cta);S.movs=S.movs.filter(m=>!m.cta);for(const k of Object.keys(S.eventos))if(/^\w{2,}:[sd]:/.test(k))delete S.eventos[k];
  if(S.sis)Object.assign(S.sis,{pos:{},cerradas:[]});const x=cfdMod();if(S.priv)S.priv.largos={};if(x)Object.assign(x,{pos:{},cerradas:[],caja:x.ini});
  if(S.cortos)Object.assign(S.cortos,{pos:{},cerradas:[],caja:CORTO0.capital,hist:[]});
  S.carrera=salida();S.auto=MotorSis.nueva(S.carrera.b);leeAuto();cargarAuto(1).then(renderAll);ponFondo();foto();save();renderAll();toast('Todos empiezan hoy con 10.000 €')};
