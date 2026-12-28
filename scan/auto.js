/* Cuenta de Sistema: propone comprar las señales de cada cierre en la apertura siguiente, y vender según las reglas de sistema.js. No hace nada sin permiso del dueño,
   que contesta al correo del aviso; el stop va incluido en el permiso de la compra. El dinero sin invertir está en un fondo del S&P 500.
   10.000 € ficticios, con las comisiones de Interactive Brokers (costes.js). La lleva GitHub Actions cada noche: node scan/auto.js <carpeta de datos> <señales.json> */
const fs=require('fs'),path=require('path');
const S=require('../sistema.js'),IB=require('../costes.js'),{sigue}=require('./motores.js'),PERM=require('../permiso.js');
const CAP=10000,RET=0.19,SLIP=0.0005,SIN=5; // retención de dividendos, deslizamiento y sesiones sin cotizar antes de darla por perdida
/* v: importe en euros; q: acciones; eur: dólares por euro. La comisión y el cambio de divisa */
const comision=(v,q,eur)=>+(IB.eeuu(v*eur,q)/eur).toFixed(2),gasto=(v,q,eur)=>comision(v,q,eur)+v*IB.cambio;
const FONDO=0.0027,ordenF=IB.fondoEUR; // fondo cotizado en euros: gastos e impuestos sobre sus dividendos, al año, y lo que cuesta cada orden
const nueva=()=>({v:2,fecha:null,eur:null,efe:CAP,fondo:null,pos:[],pend:[],prop:null,ops:[],curva:[],sen:[]});
const r2=v=>+v.toFixed(2),r4=v=>+v.toFixed(4);
const iso=n=>new Date(n*864e5).toISOString().slice(0,10),nd=f=>Math.round(Date.parse(f)/864e5),semanaDe=n=>Math.floor((n+3)/7);
const valor=(E,eur)=>E.efe+E.pos.reduce((s,p)=>s+p.q*p.u/eur,0);
/* Mover v euros entre el fondo y las acciones también cuesta */
const mueve=(E,v)=>{if(!E.fondo)return 0;const x=ordenF(v);E.fondo.c+=x;return x};
function vende(E,p,px,f,eur,motivo){px=r4(px*(1-SLIP));const v=p.q*px/eur,neto=v-gasto(v,p.q,eur);E.efe+=neto-mueve(E,v);E.pos=E.pos.filter(x=>x!==p);
  const g=neto+p.div-p.eur;E.ops.push({f,t:'v',s:p.s,n:p.n,q:p.q,p:px,e:r2(v),m:motivo,ent:p.f,g:r2(g),r:r2(g/p.riesgo),pc:+((px/p.px-1)*100).toFixed(1)})}
/* Una sesión d (número de día). velas(s) → {bs,i}: velas hasta d e índice de la de d; null si ese día no cotizó. eur: dólares por euro.
   div(s) → dividendo por acción con esa fecha. sen: señales del cierre de d, por orden. alcista: S&P 500 sobre su media de 200 al cierre.
   sp: fondo del S&P 500, {a: cierre anterior, o: apertura, c: cierre, div: dividendo}; sin él, el dinero parado no renta */
function sesion(E,d,velas,eur,div,sen,alcista,c=S.SIS0,sp=null){
  const f=iso(d),sig=nd(sigue(f)),crece=k=>{const a=E.efe;E.efe*=k;E.fondo.g+=E.efe-a};
  if(E.fondo)crece((sp.o+sp.div)/sp.a*E.eur/eur*(1-FONDO/252));
  const dicho=(t,s)=>((E.prop?E.prop.lista:[]).find(x=>x.t===t&&x.s===s)||{}).r,POR={no:'dijiste que no',fallo:'esa noche falló la tarea y no se te pudo preguntar'},sin=r=>POR[r]||'sin tu permiso',mal=[];
  for(const p of E.pos){const x=velas(p.s);if(!x)continue;
    if(p.uf){const j=x.bs.findIndex(b=>S.dia(b)===nd(p.uf)),k=j>=0?x.bs[j].c/p.u:1; // si ha habido desdoblamiento, Yahoo ya ha cambiado los precios anteriores
      if(Math.abs(k-1)>0.02){p.px*=k;p.stop=r4(p.stop*k);p.u*=k;p.q=r4(p.q/k)}}
    const y=div(p.s);if(y&&p.f<f){const e=p.q*y/eur*(1-RET);E.efe+=e;p.div+=e;E.ops.push({f,t:'d',s:p.s,n:p.n,q:p.q,p:y,e:r2(e)})}}
  // ventas propuestas en el cierre anterior. Si dijo que no, la conserva hasta que otra semana acabe mal; si no contestó, se le vuelve a preguntar
  for(const p of [...E.pos]){if(!p.salir)continue;const x=velas(p.s),y=dicho('v',p.s);
    if(y==='si'){if(x)vende(E,p,x.bs[x.i].o,f,eur,p.salir);else mal.push([p.s,'no cotizó','v'])}else{mal.push([p.s,sin(y),'v']);if(y==='no')p.salir=null}}
  // compras propuestas en el cierre anterior
  for(const o of E.pend){const x=velas(o.s),b=x&&x.bs[x.i],no=r=>mal.push([o.s,r,'c']),y=dicho('c',o.s);if(y!=='si'){no(sin(y));continue}if(!b){no('no cotizó');continue}
    if(E.pos.length>=c.maxPos){no('sin hueco');continue}
    const px=r4(b.o*(1+SLIP)),vale=q=>{const v=q*px/eur;return v+gasto(v,q,eur)+(E.fondo?ordenF(v):0)};let q=o.q;
    if(px>o.piv*(1+c.persecucion/100)*1.0006){no('abrió a más del 5 % del pivote');continue}
    if(!S.stopValido(px,o.st,c)){no(px>o.st?'el stop quedaba a más del 8 %':'abrió bajo el stop');continue}
    if(vale(q)>E.efe){q=Math.floor(q*E.efe/vale(q)*0.999);if(q<1||q<o.q/2){no('sin efectivo');continue}}
    const v=q*px/eur;E.efe-=v+gasto(v,q,eur)+mueve(E,v);E.pos.push({s:o.s,n:o.n,q,px,eur:r2(v+gasto(v,q,eur)),stop:o.st,riesgo:r2(q*(px-o.st)/eur),f,u:px,uf:null,div:0,lider:false,arriba:false,salir:null});
    E.ops.push({f,t:'c',s:o.s,n:o.n,q,p:px,e:r2(v),st:o.st})}
  E.fallidas=mal;if(E.fondo)crece(sp.c/sp.o); // lo que se venda por stop entra en el fondo al cierre
  // la sesión de cada posición: stop, paso a break-even y cierre semanal bajo la media de 50
  for(const p of [...E.pos]){const x=velas(p.s);
    if(!x){p.sin=(p.sin||0)+1;if(p.sin>=SIN)vende(E,p,p.u,f,eur,'dejó de cotizar');continue}p.sin=0;
    const est={px:p.px,stop:p.stop,i:x.bs.findIndex(b=>S.dia(b)>=nd(p.f)),lider:p.lider,arriba:p.arriba,salir:null};
    const bs=[...x.bs,{t:sig*86400,gmt:0}],y=S.sesion(est,bs,x.i,c); // con la fecha de la sesión siguiente se sabe si acaba la semana
    if(y){vende(E,p,y.px,f,eur,y.motivo);continue}
    Object.assign(p,{stop:r4(est.stop),lider:est.lider,arriba:est.arriba,salir:est.salir||(S.finSemana(bs,x.i)?null:p.salir),u:x.bs[x.i].c,uf:f})}
  if(sp&&!E.fondo){const x=ordenF(E.efe);E.efe-=x;E.fondo={desde:f,g:0,c:x}} // el dinero entra en el fondo al cierre del primer día
  const eq=valor(E,eur);E.curva.push([f,r2(eq)]);E.fecha=f;E.eur=+eur.toFixed(5);
  // propuestas para la próxima apertura
  const salen=E.pos.filter(p=>p.salir),tiene=new Set(E.pos.map(p=>p.s)),vendida=s=>E.ops.some(o=>o.t==='v'&&o.s===s&&semanaDe(nd(o.f))===semanaDe(sig));
  let huecos=c.maxPos-E.pos.length+salen.length,caja=E.efe+salen.reduce((s,p)=>s+p.q*p.u/eur*0.99,0);E.pend=[];const nota=[];
  for(const s of sen){let r=null;const pu=s.p/eur,du=(s.p-s.stop)/eur;
    if(!alcista)r='mercado defensivo';else if(tiene.has(s.s))r='ya en cartera';else if(vendida(s.s))r='vendida esta semana';else if(huecos<1)r='sin hueco';else if(!(du>0))r='cerró bajo el stop';
    else{const lim=Math.min(Math.floor(eq*c.riesgo/100/du),Math.floor(eq*c.maxPeso/100/pu)),vale=k=>k*pu+gasto(k*pu,k,eur)+(E.fondo?ordenF(k*pu):0);let q=lim;if(q>0&&vale(q)>caja)q=Math.max(0,Math.floor(q*caja/vale(q)*0.999));
      if(lim<1)r='una acción ya pesa demasiado';else if(q<1||q<lim/2)r='sin efectivo';else{huecos--;caja-=vale(q);E.pend.push({s:s.s,n:s.n,piv:s.pivr,st:s.stop,p:s.p,q})}}
    nota.push([s.s,r])}
  const para=iso(sig),lista=[...salen.map(p=>({t:'v',s:p.s,n:p.n,q:p.q,e:r2(p.q*p.u/eur),m:p.salir,pc:+((p.u/p.px-1)*100).toFixed(1)})),...E.pend.map((o,i)=>({t:'c',s:o.s,n:o.n,q:o.q,e:r2(o.q*o.p/eur),st:o.st,rg:r2(o.q*(o.p-o.st)/eur),tope:r2(o.piv*(1+c.persecucion/100)),dep:i>=c.maxPos-E.pos.length?1:0}))]; // dep: solo cabe si también se vende
  E.prop=lista.length?{f,para,lim:new Date(PERM.apertura(para)).toISOString(),lista}:null;
  return{f,alcista,sen:nota}}

/* ---------- Tarea nocturna ---------- */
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
/* lee(fecha del cierre) → comentarios del aviso de ese día. Si GitHub no contesta, se para todo y mañana se hace el día pendiente */
async function main(dir,fSen,trae=historia,lee=f=>require('./respuestas.js').comentarios(f),dueno=process.env.DUENO){
  const ruta=path.join(dir,'sistema.json'),E=fs.existsSync(ruta)?JSON.parse(fs.readFileSync(ruta,'utf8')):nueva(); // si está pero no se puede leer, se para: no hay que perder la cuenta
  const dias=JSON.parse(fs.readFileSync(fSen,'utf8')).filter(x=>!E.fecha||iso(x.d)>E.fecha).sort((a,b)=>a.d-b.d);
  if(!dias.length){console.log('Cuenta de Sistema: ya estaba al día ('+E.fecha+')');return E}
  if(E.v===1)Object.assign(E,{v:2,fondo:null,prop:null}); // hasta el 24/12/2026 compraba sin preguntar y el dinero parado no rentaba
  if(E.prop)E.prop.lista=PERM.decide(E.prop,await lee(E.prop.f),dueno).lista;
  const [eu,sp]=[await trae('EURUSD=X'),await trae('SPY')],fx=d=>{let v=null;for(const b of eu.bs){if(S.dia(b)>d)break;v=b.c}return v},H=new Map();
  for(const [k,x] of dias.entries()){const eur=fx(x.d);if(!(eur>0))throw new Error('No llega el cambio del euro');
    if(k&&E.prop)E.prop.lista.forEach(y=>y.r='fallo'); // propuestas de una noche en la que no se llegó a preguntar
    for(const s of new Set([...E.pos,...E.pend].map(p=>p.s)))if(!H.has(s))H.set(s,await trae(s));
    const velas=s=>{const h=H.get(s);if(!h)return null;const i=h.bs.findIndex(b=>S.dia(b)===x.d);return i<0?null:{bs:h.bs.slice(0,i+1),i}};
    E.sen=[...(E.sen||[]),sesion(E,x.d,velas,eur,s=>H.get(s)&&H.get(s).div.get(x.d),x.sen,x.alcista,S.SIS0,fondoEn(sp,x.d,E.fecha))].slice(-10)}
  E.ops=E.ops.slice(-600);E.efe=r4(E.efe);E.fondo.g=r4(E.fondo.g);E.fondo.c=r4(E.fondo.c);E.pos.forEach(p=>{p.px=r4(p.px);p.u=r4(p.u);p.div=r4(p.div)});
  fs.writeFileSync(ruta,JSON.stringify(E));
  console.log('Cuenta de Sistema al cierre del',E.fecha,'·',E.curva[E.curva.length-1][1],'€ ·',E.pos.length,'posiciones ·',E.prop?'pide permiso: '+E.prop.lista.map(x=>(x.t==='c'?'comprar ':'vender ')+x.q+' '+x.s).join(', '):'sin propuestas');
  return E}
if(require.main===module)main(process.argv[2],process.argv[3]).catch(e=>{console.error(e.message);process.exit(1)});
module.exports={nueva,sesion,valor,comision,gasto,historia,main,fondoEn,CAP,iso,nd};
