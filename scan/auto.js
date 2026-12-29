/* Publica lo que la app necesita para llevar la cuenta de Sistema (motor-sistema.js): las señales de cada cierre y los precios de todo lo que ha dado señal, en senales.json.
   También lleva una cuenta de muestra, muestra.json, que lo compra todo: solo sirve para que el correo avise de las ventas.
   Lo ejecuta GitHub Actions cada noche: node scan/auto.js <carpeta de datos> <señales del buscador> */
const fs=require('fs'),path=require('path');
const S=require('../sistema.js'),{sigue}=require('./motores.js'),M=require('../motor-sistema.js'),{iso,nd}=M,r4=v=>+v.toFixed(4);
const ANTES=60; // velas de cada valor desde esas sesiones antes de su primera señal: la media de 50 en cualquier momento en que esté en cartera
const espera=ms=>new Promise(r=>setTimeout(r,ms));
/* Velas diarias de dos años y dividendos. null: Yahoo ya no conoce el valor. Si no llega, se para todo y mañana se hace el día pendiente */
async function historia(s,viva){
  for(let i=0;i<5;i++){
    try{const r=await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1d&range=2y&events=div%2Csplit`,{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},signal:AbortSignal.timeout(30000)});
      if(r.status===404)return null;
      if(r.ok){const x=(await r.json()).chart.result[0],g=(x.meta&&x.meta.gmtoffset)||0;if(x.timestamp){const {barras}=require('./escanear.js');
        return{bs:barras(x,viva),div:new Map(Object.values((x.events||{}).dividends||{}).map(d=>[Math.floor((d.date+g)/86400),d.amount]))}}}}catch(e){}
    await espera(1500*2**i)}
  throw new Error('No llegan los precios de '+s)}
/* Lo que rinde el fondo en la sesión d desde la última que se procesó */
function fondoEn(h,d,fecha){const i=h.bs.findIndex(b=>S.dia(b)===d),j=fecha?h.bs.findLastIndex(b=>S.dia(b)<=nd(fecha)):i-1;if(i<0||j<0||j>=i)throw new Error('Faltan precios del S&P 500');
  let div=0;for(const [k,v] of h.div)if(k>S.dia(h.bs[j])&&k<=d)div+=v;return{a:h.bs[j].c,o:h.bs[i].o,c:h.bs[i].c,div}}
async function main(dir,fSen,trae=historia){
  const lee=(f,x)=>fs.existsSync(path.join(dir,f))?JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')):x, // si está pero no se puede leer, se para: no hay que perder las señales
    j=lee('senales.json',{fecha:null,dias:[],v:{}}),muestra=lee('muestra.json',{...M.nueva(),efe:1e9});
  const nuevos=JSON.parse(fs.readFileSync(fSen,'utf8')).filter(x=>!j.fecha||iso(x.d)>j.fecha).sort((a,b)=>a.d-b.d);
  if(!nuevos.length){console.log('Señales de Sistema: ya estaban al día ('+j.fecha+')');return j}
  const eu=await trae('EURUSD=X',true),sp=await trae('SPY');if(!eu||!sp)throw new Error('No llegan el S&P 500 o el cambio del euro');
  const fx=d=>{let v=null;for(const b of eu.bs){if(S.dia(b)>d)break;v=b.c}if(!(v>0))throw new Error('No llega el cambio del euro');return+v.toFixed(5)};
  const sen=new Map(j.dias.map(x=>[x.f,x])),ult=nuevos[nuevos.length-1].d,ini=j.dias.length?nd(j.dias[0].f):nuevos[0].d;
  for(const x of nuevos)sen.set(iso(x.d),{al:x.alcista,sen:x.sen.map(({s,n,p,pivr,stop})=>({s,n,p,pivr,stop}))});
  // todas las sesiones desde la primera, con el fondo y el cambio de divisa al día
  j.dias=sp.bs.filter(b=>S.dia(b)>=ini&&S.dia(b)<=ult).map(b=>{const d=S.dia(b),f=iso(d),x=sen.get(f)||{al:false,sen:[]};return{f,para:sigue(f),eur:fx(d),al:x.al,o:r4(b.o),c:r4(b.c),div:sp.div.get(d)||0,sen:x.sen}});
  j.fecha=iso(ult);if(!j.dias.length||j.dias[j.dias.length-1].f!==j.fecha)throw new Error('Faltan precios del S&P 500');
  const sigo=new Map(),v={};for(const x of j.dias)if(x.al)for(const y of x.sen)if(!sigo.has(y.s))sigo.set(y.s,{n:y.n,d:nd(x.f)});
  for(const [s,{n,d}] of sigo){const h=await trae(s);if(!h){if(j.v[s])v[s]=j.v[s];continue} // Yahoo ya no la conoce: se quedan los últimos precios
    const i=h.bs.findIndex(b=>S.dia(b)>=d),bs=h.bs.slice(i<0?-ANTES:Math.max(0,i-ANTES));v[s]={n,b:bs.flatMap(b=>[S.dia(b),r4(b.o),r4(b.h),r4(b.l),r4(b.c)]),div:[...h.div].filter(([k])=>k>=d)}}
  j.v=v;M.alDia(muestra,j,{todo:true,c:{...S.SIS0,maxPos:1e4,riesgo:0.001,maxPeso:0.01}});
  fs.writeFileSync(path.join(dir,'senales.json'),JSON.stringify(j));fs.writeFileSync(path.join(dir,'muestra.json'),JSON.stringify(muestra));
  console.log('Señales de Sistema al cierre del',j.fecha,'·',j.dias[j.dias.length-1].sen.map(x=>x.s).join(' ')||'ninguna','· precios de',Object.keys(v).length,'valores ·',(JSON.stringify(j).length/1000).toFixed(0),'kB');
  return j}
if(require.main===module)main(process.argv[2],process.argv[3]).catch(e=>{console.error(e.message);process.exit(1)});
module.exports={historia,fondoEn,main};
