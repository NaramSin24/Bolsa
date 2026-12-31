/* Pestaña Cortos: cuenta CFD propia, sin tocar la cartera ni el sistema en largo */
const cfd=()=>{const c=S.cortos||(S.cortos={});c.caja??=CORTO0.capital;c.lista||(c.lista=[]);c.pos||(c.pos={});c.cerradas||(c.cerradas=[]);return c};
const comisionCfd=(e,sym,q,r)=>{if(S.cfg.com.modo!=='ibkr')return comision(e);const d=r||tasaYa('USD')||1.07;return+(!sym||esUSA(sym)?IBKR.cfd(e*d,q)/d:IBKR.cfdEuropa(e)).toFixed(2)};
async function velasCorto(sym,desde){const d=await diarias(sym,desde);if(!d)return null;return{bs:d.bs,hoy:d.hoy,mon:(d.r.meta&&d.r.meta.currency)||'USD'}}
async function mercadoDe(){const d=await diarias('SPY',Date.now()/1000-600*86400);if(!d||d.bs.length<200)return null;
  const m=new Map();d.bs.forEach((b,i)=>{const x=mediaC(d.bs,i,200);if(x!=null)m.set(dia(b),b.c>x)});return m}
const alcistaEn=(m,d)=>{for(let k=d;k>d-10;k--)if(m.has(k))return m.get(k);return true};
const eqCorto=()=>cfd().caja+Object.values(cfd().pos).reduce((s,p)=>s+p.q*(p.px-p.ult)/p.porEuro,0);
function cerrarCorto(sym,px,t,motivo){const c=cfd(),p=c.pos[sym];if(!p)return;const slip=num(S.cfg.slip)/100;px*=1+slip;
  const bruto=p.q*(p.px-px)/p.porEuro,e=p.q*px/p.porEuro,noches=Math.max(0,Math.round((t-p.t)/864e5));
  const g=comisionCfd(e,sym,p.q,p.porEuro)+e*p.fx+costeNoche(p.q*p.px/p.porEuro,noches);c.caja+=bruto-g;const pl=bruto-g-p.gEnt;
  c.cerradas.push({sym,ent:p.t,sal:t,eur:+pl.toFixed(2),r:pl/p.riesgo,motivo});delete c.pos[sym]}
/* Cortos se retiró de la app: no se vigilan valores nuevos. Lo que quedara abierto sigue cerrándose por sus reglas */
if(S.cortos&&!S.sinCortos){S.cortos.lista=[];S.sinCortos=1}
/* Pone al día la cuenta CFD sesión a sesión */
async function gestionCortos(){
  const c=cfd();if(!c.lista.length&&!Object.keys(c.pos).length)return 0;
  const merc=await mercadoDe();if(!merc)return 0;let n=0;
  for(const f of [...c.lista]){
    if(c.pos[f.sym])continue;const d=await velasCorto(f.sym,f.desde/1000-600*86400);if(!d)continue;
    const bs=d.hoy?d.bs.concat(d.hoy):d.bs;
    for(let i=221;i<d.bs.length;i++){if(dia(bs[i])<dia({t:f.desde/1000,gmt:bs[i].gmt}))continue;
      const s=senalCorto(d.bs,i);if(!s||alcistaEn(merc,dia(bs[i])))continue;
      const e=bs[i+1];if(!e)break; // se entra en la apertura siguiente
      const tc=await tasa(d.mon);if(tc==null)break;const porEuro=tc*factorSub(d.mon),px=e.o*(1-num(S.cfg.slip)/100),eq=eqCorto();
      let motivo=e.o<d.bs[i].c*(1-CORTO0.persecucion/100)?'hueco de más del 5 % a la baja':!stopCortoValido(px,s.stop)?'stop a más del 8 %':Object.keys(c.pos).length>=CORTO0.maxPos?'sin huecos libres':null;
      const du=(s.stop-px)/porEuro,q=motivo?0:Math.floor(Math.min(eq*CORTO0.riesgo/100/du,eq*CORTO0.maxPeso/100/(px/porEuro)));
      if(!motivo&&q<1)motivo='cuenta demasiado pequeña';
      if(motivo)toast(f.sym+': señal en corto, pero no se abre ('+motivo+')',1);
      else{const fx=divisaReal(d.mon)!=='EUR'?num(S.cfg.fx)/100:0,v=q*px/porEuro,gEnt=comisionCfd(v,f.sym,q,porEuro)+v*fx;c.caja-=gEnt;
        c.pos[f.sym]={t:e.t*1000,oRef:e.o,px,stop:s.stop,q,porEuro,fx,gEnt,riesgo:q*du,mon:d.mon,ult:e.o,rev:0,arriba:false,salir:null,tipo:s.tipo};n++}
      c.lista=c.lista.filter(x=>x!==f);break}
  }
  for(const [sym,p] of Object.entries(c.pos)){
    const d=await velasCorto(sym,p.t/1000-600*86400);if(!d)continue;const bs=d.bs;
    const ult=d.hoy||bs[bs.length-1];if(ult)p.ult=ult.c;
    const ei=bs.findIndex(b=>dia(b)>=dia({t:p.t/1000,gmt:b.gmt}));if(ei<0)continue;
    const k=bs[ei].o/p.oRef;if(Math.abs(k-1)>0.02){p.px*=k;p.stop*=k;p.q/=k;p.oRef=bs[ei].o} // split
    const est={px:p.px,stop:p.stop,i:ei,arriba:p.arriba,salir:p.salir};
    for(let j=ei;j<bs.length;j++){if(p.rev&&bs[j].t<=p.rev)continue;
      const x=sesionCorto(est,bs,j,alcistaEn(merc,dia(bs[j])));
      if(x){cerrarCorto(sym,x.px,bs[j].t*1000,x.motivo);n++;break}p.rev=bs[j].t}
    Object.assign(p,{stop:est.stop,arriba:est.arriba,salir:est.salir})}
  return n}
function vigilarCorto(sym){const c=cfd();sym=sym.trim().toUpperCase();if(!sym)return;
  if(c.pos[sym]||c.lista.some(x=>x.sym===sym))return toast(sym+' ya está en cortos',1);
  c.lista.push({sym,desde:Date.now()});save();renderCortos();toast('Vigilando '+sym+' para corto')}
async function renderCortos(){
  const c=cfd(),eq=eqCorto(),ab=Object.entries(c.pos),marg=ab.reduce((s,[,p])=>s+p.q*p.ult/p.porEuro*CORTO0.margen/100,0);
  const kv=(k,v)=>`<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  $('kCta').innerHTML=kv('Valor de la cuenta CFD',eur(eq))+kv('Resultado',`<span class="${cls(eq-CORTO0.capital)}">${pct((eq/CORTO0.capital-1)*100,2)}</span>`)+kv('Garantía usada (20 %)',eur(marg));
  $('kPos').innerHTML=ab.length?ab.map(([s,p])=>{const g=p.q*(p.px-p.ult)/p.porEuro;return`<div class="it"><div class="tx"><b>${esc(s)} <span class="${cls(g)}">${eur(g)}</span></b><span>corto a ${n2(p.px)} · ahora ${n2(p.ult)} · stop ${n2(p.stop)}</span></div><button class="sm fit" data-cerrar="${esc(s)}">Cerrar</button></div>`}).join(''):'<div class="vacio">Sin posiciones en corto.</div>';
  $('kLista').innerHTML=c.lista.length?c.lista.map(f=>`<div class="it"><div class="tx"><b>${esc(f.sym)}</b><span>esperando señal</span></div><button class="sm fit" data-quitar="${esc(f.sym)}">Quitar</button></div>`).join(''):'<div class="mut small">Nada en vigilancia.</div>';
  const h=c.cerradas,r=h.length?h.reduce((s,x)=>s+x.r,0)/h.length:0;
  $('kDia').innerHTML=h.length?kv('Expectancy',n2(r)+' R en '+h.length)+h.slice(-15).reverse().map(x=>kv(esc(x.sym)+' · '+esc(x.motivo),`<span class="${cls(x.r)}">${n2(x.r)} R</span>`)).join(''):'<div class="mut small">Aún no hay operaciones cerradas.</div>';
  const g=await mirarRegimen();
  $('kMer').innerHTML=g?`<h2>Mercado ${g.alcista?'<span class="up">alcista</span>':'<span class="down">defensivo</span>'}</h2><p class="mut small" style="margin:6px 0 0">${g.alcista?'El método <b>no abre cortos</b> mientras el SPY esté sobre su media de 200.':'Se pueden abrir cortos.'}</p>`:'<p class="mut small">No llega SPY ahora mismo.</p>'}
async function candidatosCortos(){
  $('kBtn').disabled=true;$('kCan').innerHTML='<div class="mut small mt">Cargando…</div>';
  try{const j=await cargarScan(),ok=j.filas.filter(f=>f.corto>=1).sort((a,b)=>b.corto-a.corto||a.rs-b.rs);
    $('kCan').innerHTML=`<p class="mut small mt">Cierre del ${j.fecha.split('-').reverse().join('/')} · <b>${ok.length}</b> antiguos líderes en caída</p>`+
      ok.slice(0,25).map(f=>`<div class="it"><div class="tx"><b>${esc(f.s)} <span class="mut small">${n2(f.p)} $</span></b><span>${esc(f.n)}</span><span>${f.corto===2?'<span class="down">señal hoy</span>':'sin señal aún'} · FR ${f.rs} · ${Math.round(f.dmax)} % bajo máximos</span></div><button class="sm fit" data-vig="${esc(f.s)}">Vigilar</button></div>`).join('')}
  catch(e){console.log(e);$('kCan').innerHTML='<div class="aviso">No llegan los datos. Prueba en un rato.</div>'}
  $('kBtn').disabled=false}
const pruebaCortos=()=>conBloqueo('kProbar','kRes',async aviso=>{
  const syms=[...new Set($('kSyms').value.split(/[,;\s]+/).map(x=>x.trim().toUpperCase()).filter(Boolean))].slice(0,30);if(!syms.length)return aviso('Escribe algún símbolo.');
  const desdeT=Date.now()/1000-(+$('kAnos').value)*365.25*86400,ini=desdeT-600*86400;
  aviso('Descargando SPY…');const spy=await diarias('SPY',ini);if(!spy)return aviso('No llega SPY.');
  const reg=new Map();spy.bs.forEach((b,i)=>{const m=mediaC(spy.bs,i,200);if(m!=null)reg.set(dia(b),b.c>m)});
  const valores=[];for(const {sym,d} of await cargarVarios(syms,ini,aviso)){if(!d||d.bs.length<250)continue;const mon=(d.r.meta&&d.r.meta.currency)||'USD',tc=await tasa(mon);if(tc==null)continue;
    valores.push({sym,bs:d.bs,porEuro:tc*factorSub(mon),fx:divisaReal(mon)!=='EUR'?num(S.cfg.fx)/100:0})}
  if(!valores.length)return aviso('No han llegado datos.');
  const r=probarCortos(valores,reg,{capital:CORTO0.capital,slip:num(S.cfg.slip),comision:comisionCfd,desde:Math.floor(desdeT/86400)});
  const kv=(k,v)=>`<div class="kv"><span>${k}</span><b>${v}</b></div>`;
  $('kRes').innerHTML='<div class="mt">'+kv('Rentabilidad',`<span class="${cls(r.rent)}">${pct(r.rent,1)}</span>`)+kv('Peor caída',pct(r.dd,1))+kv('Operaciones',r.ops.length)+kv('Aciertos',r.ops.length?Math.round(r.ganadoras*100/r.ops.length)+' %':'—')+kv('R por operación',r.ops.length?n2(r.r):'—')+'</div>'+(r.ops.length<30?'<div class="aviso">Menos de 30 operaciones: no permite sacar conclusiones.</div>':'')});
$('kBtn').onclick=candidatosCortos;$('kProbar').onclick=pruebaCortos;
$('kAdd').onclick=()=>{vigilarCorto($('kSym').value);$('kSym').value=''};
$('vCor').addEventListener('click',e=>{const d=e.target.dataset;if(d.vig)vigilarCorto(d.vig);
  else if(d.quitar){cfd().lista=cfd().lista.filter(x=>x.sym!==d.quitar);save();renderCortos()}
  else if(d.cerrar&&confirm('¿Cerrar el corto de '+d.cerrar+' al último precio?')){cerrarCorto(d.cerrar,cfd().pos[d.cerrar].ult,Date.now(),'manual');save();renderCortos()}});
$('kReset').onclick=()=>{if(confirm('¿Reiniciar solo la cuenta de cortos?')){delete S.cortos;save();renderCortos()}};
