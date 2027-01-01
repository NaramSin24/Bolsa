/* Precios de Yahoo para las cuentas de Sistema, Rebote y Fundamental, y el cambio del euro para todas */
const PERM=require('../permiso.js');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
/* Gráfico de un valor. null: Yahoo ya no lo conoce. Si no llega, se para todo y mañana se hace el día pendiente */
async function pide(s,q){
  for(let i=0;i<5;i++){
    try{const r=await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?${q}`,{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},signal:AbortSignal.timeout(30000)});
      if(r.status===404)return null;
      if(r.ok){const x=(await r.json()).chart.result[0];if(x.timestamp)return x}}catch(e){}
    await espera(1500*2**i)}
  throw new Error('No llegan los precios de '+s)}
/* Velas diarias de dos años y dividendos */
async function historia(s){
  const x=await pide(s,'interval=1d&range=2y&events=div%2Csplit');if(!x)return null;const {barras}=require('./escanear.js'),g=(x.meta&&x.meta.gmtoffset)||0;
  return{bs:barras(x),div:new Map(Object.values((x.events||{}).dividends||{}).map(d=>[Math.floor((d.date+g)/86400),d.amount]))}}
/* Dólares por euro al cierre de Nueva York: devuelve una función, fecha → cambio (null si no lo hay). No valen las velas diarias: en los días ya pasados,
   Yahoo da como cierre el precio de las 0 h, veintiuna horas antes. Con las de una hora sale el de las 16:00 */
async function cambio(){
  const x=await pide('EURUSD=X','interval=60m&range=6mo');if(!x)throw new Error('No llega el cambio del euro');
  const c=x.indicators.quote[0].close,H=x.timestamp.map((t,i)=>[t+3600,c[i]]).filter(h=>h[1]>0); // [fin de la hora, precio]
  return f=>{const T=PERM.apertura(f)/1000+6.5*3600;let v=null;for(const h of H){if(h[0]>T)break;v=h}return v&&T-v[0]<12*3600?+v[1].toFixed(5):null}}
module.exports={pide,historia,cambio};
