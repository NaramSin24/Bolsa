/* Cuenta automática de Sistema: compra las señales de cada cierre en la apertura siguiente y gestiona las salidas con las reglas de sistema.js.
   10.000 € ficticios, con los costes que trae la app. La lleva GitHub Actions cada noche: node scan/auto.js <carpeta de datos> <señales.json> */
const fs=require('fs'),path=require('path');
const S=require('../sistema.js'),{sigue}=require('./motores.js');
const CAP=10000,RET=0.19,SLIP=0.0005,SIN=5; // retención de dividendos, deslizamiento y sesiones sin cotizar antes de darla por perdida
const comision=v=>Math.max(1,+(1+v*0.0005).toFixed(2)),gasto=v=>comision(v)+v*0.0025; // 1 € + 0,05 % y 0,25 % de cambio de divisa
const nueva=()=>({v:1,fecha:null,eur:null,efe:CAP,pos:[],pend:[],ops:[],curva:[],sen:[]});
const r2=v=>+v.toFixed(2),r4=v=>+v.toFixed(4);
const iso=n=>new Date(n*864e5).toISOString().slice(0,10),nd=f=>Math.round(Date.parse(f)/864e5),semanaDe=n=>Math.floor((n+3)/7);
const valor=(E,eur)=>E.efe+E.pos.reduce((s,p)=>s+p.q*p.u/eur,0);
function vende(E,p,px,f,eur,motivo){px=r4(px*(1-SLIP));const v=p.q*px/eur,neto=v-gasto(v);E.efe+=neto;E.pos=E.pos.filter(x=>x!==p);
  const g=neto+p.div-p.eur;E.ops.push({f,t:'v',s:p.s,n:p.n,q:p.q,p:px,e:r2(v),m:motivo,ent:p.f,g:r2(g),r:r2(g/p.riesgo),pc:+((px/p.px-1)*100).toFixed(1)})}
/* Una sesión d (número de día). velas(s) → {bs,i}: velas hasta d e índice de la de d; null si ese día no cotizó. eur: dólares por euro.
   div(s) → dividendo por acción con esa fecha. sen: señales del cierre de d, por orden. alcista: S&P 500 sobre su media de 200 al cierre */
function sesion(E,d,velas,eur,div,sen,alcista,c=S.SIS0){
  const f=iso(d),sig=nd(sigue(f));
  for(const p of E.pos){const x=velas(p.s);if(!x)continue;
    if(p.uf){const j=x.bs.findIndex(b=>S.dia(b)===nd(p.uf)),k=j>=0?x.bs[j].c/p.u:1; // si ha habido desdoblamiento, Yahoo ya ha cambiado los precios anteriores
      if(Math.abs(k-1)>0.02){p.px*=k;p.stop=r4(p.stop*k);p.u*=k;p.q=r4(p.q/k)}}
    const y=div(p.s);if(y&&p.f<f){const e=p.q*y/eur*(1-RET);E.efe+=e;p.div+=e;E.ops.push({f,t:'d',s:p.s,n:p.n,q:p.q,p:y,e:r2(e)})}}
  // ventas decididas en el cierre anterior
  for(const p of [...E.pos]){const x=velas(p.s);if(x&&p.salir)vende(E,p,x.bs[x.i].o,f,eur,p.salir)}
  // compras de las señales de la sesión anterior
  for(const o of E.pend){const x=velas(o.s),b=x&&x.bs[x.i],no=r=>{o.r=r};if(!b){no('no cotizó');continue}
    const px=r4(b.o*(1+SLIP)),vale=q=>{const v=q*px/eur;return v+gasto(v)};let q=o.q;
    if(px>o.piv*(1+c.persecucion/100)*1.0006){no('abrió a más del 5 % del pivote');continue}
    if(!S.stopValido(px,o.st,c)){no(px>o.st?'el stop quedaba a más del 8 %':'abrió bajo el stop');continue}
    if(vale(q)>E.efe){q=Math.floor(q*E.efe/vale(q)*0.999);if(q<1||q<o.q/2){no('sin efectivo');continue}}
    E.efe-=vale(q);E.pos.push({s:o.s,n:o.n,q,px,eur:r2(vale(q)),stop:o.st,riesgo:r2(q*(px-o.st)/eur),f,u:px,uf:null,div:0,lider:false,arriba:false,salir:null});
    E.ops.push({f,t:'c',s:o.s,n:o.n,q,p:px,e:r2(q*px/eur),st:o.st})}
  E.fallidas=E.pend.filter(o=>o.r).map(o=>[o.s,o.r]);
  // la sesión de cada posición: stop, paso a break-even y cierre semanal bajo la media de 50
  for(const p of [...E.pos]){const x=velas(p.s);
    if(!x){p.sin=(p.sin||0)+1;if(p.sin>=SIN)vende(E,p,p.u,f,eur,'dejó de cotizar');continue}p.sin=0;
    const est={px:p.px,stop:p.stop,i:x.bs.findIndex(b=>S.dia(b)>=nd(p.f)),lider:p.lider,arriba:p.arriba,salir:null};
    const y=S.sesion(est,[...x.bs,{t:sig*86400,gmt:0}],x.i,c); // con la fecha de la sesión siguiente se sabe si acaba la semana
    if(y){vende(E,p,y.px,f,eur,y.motivo);continue}
    Object.assign(p,{stop:r4(est.stop),lider:est.lider,arriba:est.arriba,salir:est.salir,u:x.bs[x.i].c,uf:f})}
  const eq=valor(E,eur);E.curva.push([f,r2(eq)]);E.fecha=f;E.eur=+eur.toFixed(5);
  // órdenes para la próxima apertura
  const salen=E.pos.filter(p=>p.salir),tiene=new Set(E.pos.map(p=>p.s)),vendida=s=>E.ops.some(o=>o.t==='v'&&o.s===s&&semanaDe(nd(o.f))===semanaDe(sig));
  let huecos=c.maxPos-E.pos.length+salen.length,caja=E.efe+salen.reduce((s,p)=>s+p.q*p.u/eur*0.99,0);E.pend=[];const nota=[];
  for(const s of sen){let r=null;const pu=s.p/eur,du=(s.p-s.stop)/eur;
    if(!alcista)r='mercado defensivo';else if(tiene.has(s.s))r='ya en cartera';else if(vendida(s.s))r='vendida esta semana';else if(huecos<1)r='sin hueco';else if(!(du>0))r='cerró bajo el stop';
    else{const lim=Math.min(Math.floor(eq*c.riesgo/100/du),Math.floor(eq*c.maxPeso/100/pu)),vale=k=>k*pu+gasto(k*pu);let q=lim;if(q>0&&vale(q)>caja)q=Math.max(0,Math.floor(q*caja/vale(q)*0.999));
      if(lim<1)r='una acción ya pesa demasiado';else if(q<1||q<lim/2)r='sin efectivo';else{huecos--;caja-=vale(q);E.pend.push({s:s.s,n:s.n,piv:s.pivr,st:s.stop,p:s.p,q})}}
    nota.push([s.s,r])}
  return{f,alcista,sen:nota}}

/* ---------- Tarea nocturna ---------- */
const espera=ms=>new Promise(r=>setTimeout(r,ms));
/* Velas diarias de dos años y dividendos. null: Yahoo ya no conoce el valor. Si no llega, se para todo y mañana se hace el día pendiente */
async function historia(s){
  for(let i=0;i<5;i++){
    try{const r=await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1d&range=2y&events=div%2Csplit`,{headers:{'User-Agent':'Mozilla/5.0',Accept:'application/json'},signal:AbortSignal.timeout(30000)});
      if(r.status===404)return null;
      if(r.ok){const x=(await r.json()).chart.result[0],g=(x.meta&&x.meta.gmtoffset)||0;if(x.timestamp){const {barras}=require('./escanear.js');
        return{bs:barras(x),div:new Map(Object.values((x.events||{}).dividends||{}).map(d=>[Math.floor((d.date+g)/86400),d.amount]))}}}}catch(e){}
    await espera(1500*2**i)}
  throw new Error('No llegan los precios de '+s)}
async function main(dir,fSen,trae=historia){
  const ruta=path.join(dir,'sistema.json'),E=fs.existsSync(ruta)?JSON.parse(fs.readFileSync(ruta,'utf8')):nueva(); // si está pero no se puede leer, se para: no hay que perder la cuenta
  const dias=JSON.parse(fs.readFileSync(fSen,'utf8')).filter(x=>!E.fecha||iso(x.d)>E.fecha).sort((a,b)=>a.d-b.d);
  if(!dias.length){console.log('Cuenta de Sistema: ya estaba al día ('+E.fecha+')');return E}
  const eu=await trae('EURUSD=X'),fx=d=>{let v=null;for(const b of eu.bs){if(S.dia(b)>d)break;v=b.c}return v},H=new Map();
  for(const x of dias){const eur=fx(x.d);if(!(eur>0))throw new Error('No llega el cambio del euro');
    for(const s of new Set([...E.pos,...E.pend].map(p=>p.s)))if(!H.has(s))H.set(s,await trae(s));
    const velas=s=>{const h=H.get(s);if(!h)return null;const i=h.bs.findIndex(b=>S.dia(b)===x.d);return i<0?null:{bs:h.bs.slice(0,i+1),i}};
    E.sen=[...(E.sen||[]),sesion(E,x.d,velas,eur,s=>H.get(s)&&H.get(s).div.get(x.d),x.sen,x.alcista)].slice(-10)}
  E.ops=E.ops.slice(-600);E.efe=r4(E.efe);E.pos.forEach(p=>{p.px=r4(p.px);p.u=r4(p.u);p.div=r4(p.div)});
  fs.writeFileSync(ruta,JSON.stringify(E));
  console.log('Cuenta de Sistema al cierre del',E.fecha,'·',E.curva[E.curva.length-1][1],'€ ·',E.pos.length,'posiciones ·',E.pend.length?'compra '+E.pend.map(o=>o.q+' '+o.s).join(', '):'sin compras');
  return E}
if(require.main===module)main(process.argv[2],process.argv[3]).catch(e=>{console.error(e.message);process.exit(1)});
module.exports={nueva,sesion,valor,comision,gasto,historia,main,CAP,iso,nd};
