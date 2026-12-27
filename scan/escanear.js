/* Analiza cada noche las acciones de EE. UU. y escribe scan.json (lo ejecuta GitHub Actions). */
const fs=require('fs');
const S=require('../sistema.js'),K=require('../cortos.js');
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
function barras(r){const ts=r.timestamp||[],q=r.indicators.quote[0],g=(r.meta&&r.meta.gmtoffset)||0,out=[];
  for(let i=0;i<ts.length;i++)if(q.open[i]!=null&&q.high[i]!=null&&q.low[i]!=null&&q.close[i]!=null)out.push({t:ts[i],o:q.open[i],h:q.high[i],l:q.low[i],c:q.close[i],v:q.volume[i]||0,gmt:g});
  const tp=r.meta&&r.meta.currentTradingPeriod&&r.meta.currentTradingPeriod.regular,u=out[out.length-1];
  if(u&&tp&&Date.now()/1000<tp.end&&u.t>=tp.start-3600)out.pop(); // la sesión sin cerrar no cuenta
  return out}
async function diarias(sym){const j=await json(`https://query1.finance.yahoo.com/v8/finance/chart/${sym}?interval=1d&range=2y`);
  const r=j&&j.chart&&j.chart.result&&j.chart.result[0];return r&&r.indicators.quote[0].close?barras(r):null}
/* ¿La última sesión rompió, con volumen, el pivote que había antes de ella? */
function ruptura(bs,i){const pr=S.pivote(bs,i,S.SIS0.base),m=S.momento(bs,i-1);
  return{rompe:m&&m.apto&&S.rupturaConfirmada(bs,i,pr,S.SIS0)&&bs[i].c<=pr*(1+S.SIS0.persecucion/100)?1:0,pivr:pr}}
function metricas(bs){
  const n=bs.length;if(n<200)return null;const i=n-1,p=bs[i].c;
  const m=S.momento(bs,i),piv=S.pivote(bs,n,S.SIS0.base),stop=Math.min(...bs.slice(-S.SIS0.asa).map(b=>b.l));
  const max=Math.max(...bs.slice(-252).map(b=>b.h)),vm=S.volMedio(bs,i);
  const ret=k=>p/bs[Math.max(0,i-k)].c-1;
  return{p,dv:bs.slice(-50).reduce((s,b)=>s+b.c*b.v,0)/50/1e6,mom:m.score,apto:m.apto?1:0,s200:p>S.mediaC(bs,i,200)?1:0,dmax:(1-p/max)*100,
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
const red=(v,d=1)=>v==null||!isFinite(v)?null:+v.toFixed(d);
async function main(){
  const uni=await universo();console.log('Universo:',uni.length);
  const filas=[];let fallos=0,fecha=0;
  if(!await diarias('AAPL'))throw new Error('Yahoo no responde: no se publica');
  await enParalelo(uni,5,async(u,k)=>{const bs=await diarias(u.s);if(!bs){fallos++;return}
    const m=metricas(bs);if(m&&m.dv>=MINDV){filas.push(Object.assign({s:u.s,n:u.n},m));fecha=Math.max(fecha,bs[bs.length-1].t)}
    if(k%250===0)console.log(k,'revisados,',fallos,'sin datos')});
  if(fallos>uni.length*0.3)throw new Error(`Faltan ${fallos} de ${uni.length}: no se publica`);
  [...filas].sort((a,b)=>a.fuerza-b.fuerza).forEach((f,i,arr)=>f.rs=1+Math.round(98*i/Math.max(1,arr.length-1)));
  // Las cuentas solo se piden para los que están en tendencia
  const spy=await diarias('SPY');if(!spy)throw new Error('No llega SPY');
  const alcista=spy[spy.length-1].c>S.mediaC(spy,spy.length-1,200);
  const tend=filas.filter(f=>f.s200&&f.dmax<=35&&f.dv>=5);console.log('Con cuentas:',tend.length);
  await enParalelo(tend,4,async f=>Object.assign(f,await fundamentales(f.s)));
  const campos=['s','n','p','dv','mom','apto','s200','dmax','piv','dpiv','stop','dstop','vr','rs','c','a','roic','rompe','pivr','corto'];
  const dec={p:2,piv:2,stop:2,rs:0,a:0,apto:0,s200:0,rompe:0,pivr:2,corto:0};
  fs.writeFileSync(SALIDA,JSON.stringify({fecha:new Date(fecha*1000).toISOString().slice(0,10),total:filas.length,alcista,campos,
    filas:filas.map(f=>campos.map(c=>c==='s'||c==='n'?f[c]:red(f[c],dec[c]??1)))}));
  console.log('Escrito',SALIDA,filas.length,'valores')}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exit(1)});
module.exports={main,metricas,cuentas};
