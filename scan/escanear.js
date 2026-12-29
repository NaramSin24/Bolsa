/* Analiza cada noche las acciones de EE. UU. y escribe scan.json, las señales para las cuentas de Sistema y Rebote y velas.json (lo ejecuta GitHub Actions). */
const fs=require('fs'),path=require('path');
const S=require('../sistema.js'),K=require('../cortos.js'),{senales}=require('../buscador.js'),R=require('./rebote.js');
const MINCAP=+process.env.MINCAP||1e9,MINDV=5,SALIDA=process.env.SALIDA||'scan.json';
// Yahoo responde 429 a un User-Agent de navegador completo desde GitHub: usar el corto
const UA={'User-Agent':'Mozilla/5.0','Accept':'application/json'};
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function json(u,intentos=3){
  for(let i=0;i<intentos;i++){
    try{const r=await fetch(u,{headers:UA,signal:AbortSignal.timeout(20000)});
      if(r.ok)return await r.json();if(r.status===404)return null}catch(e){}
    await espera(1500*2**i)}
  return null}
const NO_ACCION=/\b(Warrants?|Units?|Rights?|Preferred|Notes|Debentures?|Fund)\b|%/i;
const corto=n=>n.replace(/( - .*| (Common Stock|Ordinary Shares?|Class [A-C] .*|American Depositary .*))$/i,'');
async function deNasdaq(){
  const j=await json('https://api.nasdaq.com/api/screener/stocks?tableonly=true&limit=10000&download=true',2);
  const rows=j&&j.data&&(j.data.rows||(j.data.table&&j.data.table.rows));if(!rows)return null;
  return rows.filter(r=>+String(r.marketCap||'').replace(/,/g,'')>=MINCAP&&!NO_ACCION.test(r.name))
    .map(r=>({s:String(r.symbol).trim().replace('/','-'),n:corto(String(r.name))})).filter(r=>/^[A-Z]+(-[A-Z])?$/.test(r.s))}
/* Respaldo: directorio oficial de valores (sin capitalización; después se filtra por liquidez) */
async function deDirectorio(){
  const r=await fetch('https://www.nasdaqtrader.com/dynamic/SymDir/nasdaqtraded.txt',{headers:{'User-Agent':UA['User-Agent']},signal:AbortSignal.timeout(60000)});
  if(!r.ok)throw new Error('No llega ningún listado de valores (HTTP '+r.status+')');
  const [cab,...lineas]=(await r.text()).trim().split(/\r?\n/),k=cab.split('|');
  return lineas.map(l=>Object.fromEntries(l.split('|').map((v,i)=>[k[i],v])))
    .filter(x=>x.ETF==='N'&&x['Test Issue']==='N'&&/^[A-Z]{1,5}(\.[A-Z])?$/.test(x.Symbol)&&!NO_ACCION.test(x['Security Name']))
    .map(x=>({s:x.Symbol.replace('.','-'),n:corto(x['Security Name'])}))}
async function universo(){const a=await deNasdaq();if(a&&a.length)return a;console.log('Nasdaq no responde: uso el directorio de valores');return deDirectorio()}
/* Velas diarias. En .a, el cierre con los dividendos sumados (empieza en 1). Las escisiones a veces vienen contadas dos veces: si ese día sale un cambio
   de más del 25 %, vale el del cierre, y si también es absurdo, ninguno */
function barras(r,viva){const ts=r.timestamp||[],q=r.indicators.quote[0],aj=((r.indicators.adjclose||[])[0]||{}).adjclose||q.close,g=(r.meta&&r.meta.gmtoffset)||0,out=[],bien=x=>Math.abs(x-1)<=0.25;
  const esc=new Set(Object.values((r.events||{}).splits||{}).map(e=>Math.floor((e.date+g)/86400)));let u=null,ua=null;
  for(let i=0;i<ts.length;i++)if(q.open[i]!=null&&q.high[i]!=null&&q.low[i]!=null&&q.close[i]!=null){
    const b={t:ts[i],o:q.open[i],h:q.high[i],l:q.low[i],c:q.close[i],v:q.volume[i]||0,gmt:g,a:1},a=aj[i]??null;
    if(u){const rc=b.c/u.c,ra=a!=null&&ua!=null?a/ua:rc;b.a=u.a*(esc.has(S.dia(b))&&!bien(ra)?(bien(rc)?rc:1):ra)}
    out.push(b);u=b;ua=a}
  const tp=r.meta&&r.meta.currentTradingPeriod&&r.meta.currentTradingPeriod.regular;
  if(!viva&&u&&tp&&Date.now()/1000<tp.end&&u.t>=tp.start-3600)out.pop(); // la sesión sin cerrar no cuenta
  return out}
async function diarias(sym){const j=await json(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=2y&events=split`);
  const r=j&&j.chart&&j.chart.result&&j.chart.result[0];if(!r||!r.indicators.quote[0].close)return null;
  const bs=barras(r);bs.sp=Object.values((r.events||{}).splits||{});return bs}
/* ¿La última sesión rompió, con volumen, el pivote que había antes de ella? */
function ruptura(bs,i){const pr=S.pivote(bs,i,S.SIS0.base),m=S.momento(bs,i-1);
  return{rompe:m&&m.apto&&S.rupturaConfirmada(bs,i,pr,S.SIS0)&&bs[i].c<=pr*(1+S.SIS0.persecucion/100)?1:0,pivr:pr}}
function metricas(bs){
  const n=bs.length;if(n<200)return null;const i=n-1,p=bs[i].c;
  const m=S.momento(bs,i),piv=S.pivote(bs,n,S.SIS0.base),stop=Math.min(...bs.slice(-S.SIS0.asa).map(b=>b.l));
  const max=Math.max(...bs.slice(-252).map(b=>b.h)),vm=S.volMedio(bs,i);
  const ret=k=>p/bs[Math.max(0,i-k)].c-1;
  return{p,d:S.dia(bs[i]),dv:bs.slice(-50).reduce((s,b)=>s+b.c*b.v,0)/50/1e6,mom:m.score,apto:m.apto?1:0,s200:p>S.mediaC(bs,i,200)?1:0,dmax:(1-p/max)*100,
    piv,dpiv:(p/piv-1)*100,stop,dstop:(piv-stop)/piv*100,vr:vm?(bs[i].v/vm-1)*100:null,
    ...ruptura(bs,i),
    corto:K.senalCorto(bs,i)?2:K.contextoCorto(bs,i)?1:0,
    fuerza:0.4*ret(63)+0.2*ret(126)+0.2*ret(189)+0.2*ret(252)}}
/* C, A y ROIC a partir de las cuentas publicadas (beneficio neto; Yahoo no da el BPA de forma fiable) */
function cuentas(res){
  const serie=k=>{const x=(res||[]).find(r=>r.meta.type[0]===k);return x&&x[k]?x[k].filter(Boolean).map(v=>({f:v.asOfDate,v:v.reportedValue.raw})).sort((a,b)=>a.f<b.f?-1:1):[]};
  const q=serie('quarterlyNetIncome'),an=serie('annualNetIncome'),ebit=serie('annualEBIT'),cap=serie('annualInvestedCapital');
  let c=null;if(q.length){const u=q[q.length-1],t=Date.parse(u.f),ant=q.find(x=>Math.abs(t-Date.parse(x.f)-365*864e5)<30*864e5);if(ant&&ant.v>0)c=(u.v/ant.v-1)*100}
  let a=null;if(an.length>1){a=0;for(let i=an.length-1;i>0&&an[i].v>an[i-1].v&&an[i].v>0;i--)a++}
  const e=ebit[ebit.length-1],k=cap[cap.length-1];
  return{c,a,roic:e&&k&&e.f===k.f&&k.v>0?e.v/k.v*100:null}}
async function fundamentales(sym){
  const ahora=Math.floor(Date.now()/1000);
  const j=await json(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${sym}?type=quarterlyNetIncome,annualNetIncome,annualEBIT,annualInvestedCapital&period1=${ahora-6*366*86400}&period2=${ahora}`,3);
  return cuentas(j&&j.timeseries&&j.timeseries.result)}
async function enParalelo(lista,n,fn){let k=0;await Promise.all(Array.from({length:n},async()=>{while(k<lista.length){const x=lista[k++];await fn(x,k)}}))}
const fino=x=>x>=10?+x.toFixed(2):+x.toFixed(4);
const red=(v,d=1)=>v==null||!isFinite(v)?null:+v.toFixed(d);
const iso=d=>new Date(d*864e5).toISOString().slice(0,10);
/* Sesiones cerradas que una cuenta aún no ha procesado: normalmente, la última. Si la tarea falló algún día, también las anteriores */
function pendientes(dias,cuenta){let f=null;try{f=JSON.parse(fs.readFileSync(path.join(path.dirname(SALIDA),cuenta+'.json'),'utf8')).fecha}catch(e){}
  return f?dias.filter(d=>iso(d)>f).slice(-15):dias.slice(-1)}
const rangos=filas=>[...filas].sort((a,b)=>a.fuerza-b.fuerza).forEach((f,i,arr)=>f.rs=1+Math.round(98*i/Math.max(1,arr.length-1)));
async function main(){
  const spy=await diarias('SPY');if(!spy)throw new Error('Yahoo no responde: no se publica');
  const dias=spy.map(S.dia),hoy=dias[dias.length-1],porDia=new Map(pendientes(dias,'senales').map(d=>[d,[]])),paraReb=new Map(pendientes(dias,'rebote').map(d=>[d,[]])),alcistaEn=d=>{const i=dias.indexOf(d);return spy[i].c>S.mediaC(spy,i,200)};
  const uni=await universo();console.log('Universo:',uni.length);
  const filas=[],ultimas=new Map(),extra=R.EXTRA.filter(e=>!uni.some(u=>u.s===e.s)).map(e=>({...e,solo:1}));let fallos=0,fecha=0,conVelas=0;
  await enParalelo([...uni,...extra],5,async(u,k)=>{const bs=await diarias(u.s);if(!bs){fallos++;return}
    if(bs.length>200)conVelas++;for(const [d,L] of paraReb){const i=bs.findIndex(b=>S.dia(b)===d),m=i<0?null:R.medidas(bs,i);if(i>=200)L.con=(L.con||0)+1;if(m&&m.dv>=MINDV)L.push({s:u.s,n:u.n,...m})}
    if(u.solo)return;
    const mete=(L,m)=>{if(m&&m.dv>=MINDV)L.push(Object.assign({s:u.s,n:u.n},m));return m&&m.dv>=MINDV};
    if(mete(filas,metricas(bs))){fecha=Math.max(fecha,bs[bs.length-1].t);const x=bs.slice(-10);x.sp=bs.sp;ultimas.set(u.s,x)}
    for(const [d,L] of porDia){const i=bs.findIndex(b=>S.dia(b)===d);if(i>=0)mete(L,metricas(bs.slice(0,i+1)))}
    if(k%250===0)console.log(k,'revisados,',fallos,'sin datos')});
  if(fallos>uni.length*0.3)throw new Error(`Faltan ${fallos} de ${uni.length}: no se publica`);
  try{guardaRebote(paraReb,conVelas)}catch(e){console.log('Rebote, sin listas:',e.message)}
  rangos(filas);
  // Las cuentas solo se piden para los que están en tendencia
  const alcista=alcistaEn(hoy);
  const tend=filas.filter(f=>f.s200&&f.dmax<=35&&f.dv>=5);console.log('Con cuentas:',tend.length);
  await enParalelo(tend,4,async f=>Object.assign(f,await fundamentales(f.s)));
  await guardaSenales(porDia,new Map(tend.map(f=>[f.s,f])),alcistaEn);
  guardaDias(dias.slice(-10),ultimas);
  try{await guardaVelas(filas,alcista)}catch(e){console.log('Sin velas:',e.message)}
  const campos=['s','n','p','dv','mom','apto','s200','dmax','piv','dpiv','stop','dstop','vr','rs','c','a','roic','rompe','pivr','corto'];
  const dec={p:2,piv:2,stop:2,rs:0,a:0,apto:0,s200:0,rompe:0,pivr:2,corto:0};
  const u=spy.length-1;
  fs.writeFileSync(SALIDA,JSON.stringify({fecha:new Date(fecha*1000).toISOString().slice(0,10),total:filas.length,alcista,spy:{c:red(spy[u].c,2),m:red(S.mediaC(spy,u,200),2)},campos,
    filas:filas.map(f=>campos.map(c=>c==='s'||c==='n'?f[c]:red(f[c],dec[c]??1)))}));
  console.log('Escrito',SALIDA,filas.length,'valores')}
/* Listas de Rebote de cada sesión pendiente. Si de alguna faltan muchas acciones, esa y las siguientes esperan a la noche siguiente */
function guardaRebote(paraReb,total){
  if(!process.env.REBOTE)return;const o=[];
  for(const [d,L] of paraReb){if(!(L.con>=total*0.9)){console.log('Rebote: el',iso(d),'faltan demasiados precios');break}o.push({d,sen:R.lista(L)})}
  fs.writeFileSync(process.env.REBOTE,JSON.stringify(o));console.log('Rebote',o.map(x=>iso(x.d)+': '+(x.sen.map(f=>f.s).join(' ')||'ninguna')).join(' · '))}
/* Señales de cada sesión pendiente, con su puesto y sus cuentas, para scan/auto.js */
async function guardaSenales(porDia,cuentasDe,alcistaEn){
  if(!process.env.SENALES)return;const o=[];
  for(const [d,L] of porDia){rangos(L);const mira=L.filter(f=>f.rompe);
    for(const f of mira){let c=cuentasDe.get(f.s);if(!c)cuentasDe.set(f.s,c=await fundamentales(f.s));Object.assign(f,{c:c.c,a:c.a,roic:c.roic})}
    o.push({d,alcista:alcistaEn(d),sen:senales(L).map(f=>({s:f.s,n:f.n,p:red(f.p,4),pivr:red(f.pivr,4),stop:red(f.stop,4),mom:red(f.mom),rs:f.rs,c:red(f.c,0),a:f.a}))})}
  fs.writeFileSync(process.env.SENALES,JSON.stringify(o));console.log('Señales',o.map(x=>iso(x.d)+': '+(x.sen.map(f=>f.s).join(' ')||'ninguna')).join(' · '))}
/* Las diez últimas sesiones de todas: respaldo de la app para precios y órdenes cuando fallan los intermediarios. [apertura, máximo, mínimo, cierre] seguidos */
function guardaDias(ses,ultimas){
  const v={},sp={};for(const [s,bs] of ultimas){const z=(bs.sp||[]).filter(e=>Math.floor(e.date/86400)>=ses[0]);if(z.length)sp[s]=z;const m=new Map(bs.map(b=>[S.dia(b),b]));v[s]=ses.flatMap(d=>{const b=m.get(d);return b?[fino(b.o),fino(b.h),fino(b.l),fino(b.c)]:[0,0,0,0]})}
  fs.writeFileSync(path.join(path.dirname(SALIDA),'dias.json'),JSON.stringify({d:ses,sp,v}))}
/* Velas mensuales (toda la historia) y semanales de las más fuertes cerca de máximos o, con el mercado bajista, de las más hundidas.
   Sirven para que un método propio elija en el móvil sin pedir los datos una a una */
const VELAS=80;
async function guardaVelas(filas,alcista){
  const L=alcista?filas.filter(f=>f.dmax<=15).sort((a,b)=>b.mom-a.mom):filas.filter(f=>f.p>=4&&f.dmax>=50).sort((a,b)=>b.dmax-a.dmax),v={};
  const pide=async(s,iv)=>{const j=await json(`https://query1.finance.yahoo.com/v8/finance/chart/${s}?interval=${iv}&period1=0&period2=${Math.floor(Date.now()/1000)}`),r=j&&j.chart&&j.chart.result&&j.chart.result[0];return r&&r.timestamp?r:null};
  const n=fino,plano=(r,desde)=>{const q=r.indicators.quote[0],g=(r.meta&&r.meta.gmtoffset)||0,o=[];
    r.timestamp.forEach((t,i)=>{if(t>=desde&&q.open[i]!=null&&q.high[i]!=null&&q.low[i]!=null&&q.close[i]!=null)o.push(Math.floor((t+g)/86400),n(q.open[i]),n(q.high[i]),n(q.low[i]),n(q.close[i]),Math.round((q.volume[i]||0)/1000))});return o};
  await enParalelo(L.slice(0,VELAS),4,async f=>{const [m,w]=await Promise.all([pide(f.s,'1mo'),pide(f.s,'1wk')]);if(!m||!w)return;
    const viejo=m.timestamp.length>120; // de las que llevan más de diez años, las semanas de los tres últimos
    v[f.s]={n:f.n,p:n(f.p),mom:red(f.mom),d:red(f.dmax),m:plano(m,0),w:plano(w,viejo?Date.now()/1000-3*366*86400:0)}});
  fs.writeFileSync(path.join(path.dirname(SALIDA),'velas.json'),JSON.stringify({fecha:iso(Math.max(...filas.map(f=>f.d))),alcista,v}));console.log('Velas de',Object.keys(v).length,'valores')}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exit(1)});
module.exports={main,metricas,cuentas,barras};
