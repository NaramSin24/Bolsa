/* Rebote: compra acciones muy fuertes justo después de una caída brusca y las vende en cuanto rebotan. Opera solo, sin pedir permiso.
   La lista sale con cada cierre y todo se hace en la apertura siguiente. Son 10.000 € ficticios en una cuenta en dólares, con las comisiones de Interactive Brokers (costes.js);
   lo que no está en acciones va a un fondo del S&P 500 mientras el índice cierre sobre su media de 200.
   Lo ejecuta GitHub Actions cada noche: node scan/rebote.js <carpeta de datos> <listas.json> (las listas las prepara escanear.js) */
const fs=require('fs'),path=require('path'),IB=require('../costes.js');
const REB0={huecos:7,universo:1000,precio:5,fuerza:90,rsi:10,caida:2.5,noticia:8,volumen:3,salida:50,plazo:10,ajuste:15,minimo:2,parada:200,tope:45};
const CAP=10000,CAMBIO=IB.cambio,SLIP=0.0005,RET=0.19,GASTOF=0.0027,SIN=5; // cambio a dólares (una vez), deslizamiento, retención de dividendos, gastos del fondo al año y sesiones sin cotizar antes de darla por perdida
const FUERA=/\bL\.?P\.?(?![a-z])/i; // a las «L.P.» les retienen un 10 % de la venta
const EXTRA=[{s:'ITUB',n:'Itaú Unibanco'},{s:'PBR-A',n:'Petrobras preferente'},{s:'MOG-A',n:'Moog Inc.'}]; // están entre las más negociadas y el buscador no las trae

/* ---------- Medidas de una acción ---------- */
/* RSI de 2 sesiones al cierre i, con los cierres ajustados (.a) */
function rsi2(bs,i){let s=0,b=0;for(let j=Math.max(1,i-60);j<=i;j++){const d=bs[j].a-bs[j-1].a;s=(s+Math.max(d,0))/2;b=(b+Math.max(-d,0))/2}return s+b>0?100*s/(s+b):50}
/* bs: velas con el cierre ajustado por dividendos y desdoblamientos en .a. Con menos de 100 sesiones, null; con menos de un año, sin fuerza.
   dv: millones negociados al día (mediana de 50 sesiones); z: volatilidades diarias por debajo de su media de 20 */
function medidas(bs,i){
  if(i<100)return null;const a=k=>bs[k].a;let m=0,s=0,ss=0,v=0,vivas=0;
  for(let j=i-19;j<=i;j++)m+=a(j)/20;
  for(let j=i-99;j<=i;j++){const r=Math.log(a(j)/a(j-1));s+=r;ss+=r*r}
  for(let j=i-50;j<i;j++)v+=bs[j].v/50;
  for(let j=i-252;i>=252&&j<=i;j++)if(bs[j].v>0)vivas++; // si el símbolo era de otra empresa, no hay volumen de todo el año
  const num=v=>isFinite(v)?v:null,vol=Math.max(0.004,Math.sqrt(Math.max(0,(ss-s*s/100)/99))),neg=bs.slice(i-49,i+1).map(b=>b.c*b.v).sort((x,y)=>x-y);
  return{p:bs[i].c,dv:(neg[24]+neg[25])/2e6,m12:vivas>240?num(a(i-21)/a(i-252)-1):null,m6:i>=126?num(a(i)/a(i-126)-1):null,rsi:rsi2(bs,i),z:(a(i)/m-1)/vol,r1:a(i)/a(i-1)-1,vr:v>0?bs[i].v/v:0}}

/* ---------- La lista de cada noche ---------- */
/* Puesto de 0 a 1 en la medida k, de menos a más */
const puesto=(L,k)=>L.filter(x=>x[k]!=null).sort((x,y)=>x[k]-y[k]).forEach((x,i,o)=>x['q'+k]=(i+0.5)/o.length);
/* Dos clases de la misma empresa comparten nombre (GOOG y GOOGL) o la raíz del símbolo (BRK-A y BRK-B) */
const claves=x=>[x.s.split('-')[0]+'-',(x.n||x.s).toLowerCase().replace(/\s+(class|series)\s+[a-z]\b.*$/,'').replace(/[^a-z0-9]/g,'')||x.s];
/* filas: {s,n,...medidas}. Devuelve las que dan señal, primero la que más ha caído */
function lista(filas,c=REB0){
  const U=filas.filter(x=>x.dv>=5&&x.p>=c.precio&&!FUERA.test(x.n||'')).sort((x,y)=>y.dv-x.dv).slice(0,c.universo);if(U.length<50)return[];
  puesto(U,'m12');puesto(U,'m6');for(const x of U)x.f=x.qm12!=null&&x.qm6!=null?x.qm12+x.qm6:null;puesto(U,'f');
  const de=new Map();for(const x of U)for(const k of claves(x))if(!de.has(k))de.set(k,x); // de dos clases de la misma empresa, solo la más negociada
  return U.filter(x=>x.qf>c.fuerza/100&&x.rsi<c.rsi&&x.z<-c.caida&&!(x.r1<-c.noticia/100&&x.vr>c.volumen)&&claves(x).every(k=>de.get(k)===x)).sort((x,y)=>x.z-y.z)
    .map(x=>({s:x.s,n:x.n,p:r4(x.p),f:r1(x.qf*100),r:r1(x.rsi),z:r2(x.z)}))}

/* ---------- La cuenta, en dólares ---------- */
const r1=v=>+v.toFixed(1),r2=v=>+v.toFixed(2),r4=v=>+v.toFixed(4);
const iso=n=>new Date(n*864e5).toISOString().slice(0,10),nd=f=>Math.round(Date.parse(f)/864e5),dia=b=>Math.floor((b.t+(b.gmt||0))/86400);
const COSTE={accion:IB.eeuu,fondo:IB.fondoUSD}; // en dólares: accion(importe, acciones) y fondo(importe)
const nueva=()=>({v:2,ini:null,fecha:null,eur:null,eur0:null,efe:0,fondo:0,ref:1,pos:[],plan:null,parado:null,ops:[],curva:[],lista:[],mal:[],est:{n:0,g:0,pc:0,pg:0,pp:0,max:0,caida:0,ord:0,com:0}});
const enAcciones=E=>E.pos.reduce((s,p)=>s+p.q*p.u,0),valor=E=>E.efe+E.fondo+enAcciones(E);
function paga(E,k,eur){E.efe-=k;E.est.ord++;E.est.com+=k/eur}
function vende(E,p,px,f,eur,m,K){
  px*=1-SLIP;const v=p.q*px;E.efe+=v;paga(E,K.accion(v,p.q),eur);E.pos=E.pos.filter(x=>x!==p);
  const pc=((v+p.div)/(p.q*p.px)-1)*100,s=E.est;s.n++;s.pc+=pc;if(pc>0){s.g++;s.pg+=pc}else s.pp+=pc;
  E.ops.push({f,t:'v',s:p.s,n:p.n,q:r4(p.q),p:r4(px),v:r2(v),m,ent:p.f,ses:p.ses,pc:r1(pc)})}
/* Lo que hay que meter (+) o sacar (−) del fondo. Le toca la cuenta menos las acciones que quedan y las compras (h); solo se toca si falta efectivo, si se desvía más de un 15 % o si el índice cruza su media */
function mueveFondo(E,V,inv,h,sobre,c,K){
  if(!sobre)return-E.fondo;const quiero=Math.max(0,V-inv-h),falta=h-E.efe,tengo=E.fondo;
  if(falta>1)return-Math.min(tengo,Math.max(falta+K.fondo(falta+K.fondo(falta)),tengo-quiero));
  if(Math.abs(quiero-tengo)<=c.ajuste/100*V)return 0;if(quiero<tengo)return quiero-tengo;
  const m=Math.min(quiero-tengo,-falta);return Math.max(0,Math.min(m,-falta-K.fondo(m)))}
/* Una sesión d (número de día). velas(s) → {bs,i}: velas hasta d e índice de la de d; null si ese día no cotizó. eur: dólares por euro. div(s): dividendo por acción con esa fecha.
   sen: la lista del cierre de d. sobre: S&P 500 sobre su media de 200 al cierre. sp: fondo, {a: cierre anterior, o: apertura, c: cierre, div: dividendo} */
function sesion(E,d,velas,eur,div,sen,sobre,sp,c=REB0,K=COSTE){
  const f=iso(d),P=E.plan||{vende:[],compra:[],sobre:false};E.mal=[];
  if(!E.fecha){E.ini=f;E.eur0=eur;E.efe=CAP*eur*(1-CAMBIO)}
  else E.ref*=(sp.c+sp.div)/sp.a;
  const V=valor(E);
  for(const p of E.pos){const x=velas(p.s);if(!x)continue; // si ha habido desdoblamiento, Yahoo ya ha cambiado los precios anteriores
    const j=p.uf?x.bs.findIndex(b=>dia(b)===nd(p.uf)):-1,k=j>=0?x.bs[j].c/p.u:1;if(Math.abs(k-1)>0.02){p.q/=k;p.px*=k;p.u*=k}
    const y=div(p.s);if(y&&p.f<f){const e=p.q*y*(1-RET);E.efe+=e;p.div+=e;E.ops.push({f,t:'d',s:p.s,n:p.n,q:r4(p.q),p:y,v:r2(e)})}}
  if(E.fondo)E.fondo*=(sp.o+sp.div)/sp.a*(1-GASTOF/252);
  // apertura: ventas, ajuste del fondo y compras
  for(const o of P.vende){const p=E.pos.find(x=>x.s===o.s),x=p&&velas(p.s);if(x)vende(E,p,x.bs[x.i].o,f,eur,o.m,K);else if(p)E.mal.push([o.s,'no cotizó','v'])}
  const inv=enAcciones(E);let libres=c.huecos-E.pos.length,h=0;const van=[];
  for(const o of P.compra){const x=velas(o.s);if(libres<1){E.mal.push([o.s,'no quedó hueco','c']);continue}libres--;
    if(!x){E.mal.push([o.s,'no cotizó','c']);continue} // el hueco espera a la lista siguiente
    const px=x.bs[x.i].o*(1+SLIP),v=o.q*px,k=K.accion(v,o.q);van.push({o,px,v,k});h+=v+k}
  if(E.plan){const m=mueveFondo(E,V,inv,h,P.sobre,c,K);
    if(Math.abs(m)>1){E.fondo+=m;E.efe-=m;paga(E,K.fondo(Math.abs(m)),eur);E.ops.push({f,t:'f',v:r2(m)})}}
  for(let {o,px,v,k} of van){let q=o.q;if(v+k>E.efe+0.01){q=Math.floor(E.efe/px);while(q>0&&q*px+K.accion(q*px,q)>E.efe)q--;v=q*px;k=K.accion(v,q); // abrió más cara y no llega el dinero: las que quepan
      if(!(v>=c.minimo/100*V)){E.mal.push([o.s,'no llegó el dinero','c']);continue}}
    E.efe-=v;paga(E,k,eur);E.pos.push({s:o.s,n:o.n,q,px,f,ses:0,u:px,uf:null,div:0,rsi:null,salir:null});E.ops.push({f,t:'c',s:o.s,n:o.n,q:r4(q),p:r4(px),v:r2(v)})}
  // cierre: valorar y decidir las ventas
  if(E.fondo)E.fondo*=sp.c/sp.o;
  for(const p of[...E.pos]){const x=velas(p.s);p.ses++;
    if(!x){p.sin=(p.sin||0)+1;if(p.sin>SIN)vende(E,p,p.u,f,eur,'dejó de cotizar',K);continue}
    p.sin=0;p.u=x.bs[x.i].c;p.uf=f;p.rsi=r1(rsi2(x.bs,x.i));
    if(p.rsi>c.salida)p.salir='rebote';else if(p.ses>=c.plazo){if(sen.some(s=>s.s===p.s))p.ses=0;else p.salir='plazo'}} // si en la sesión 10 vuelve a dar señal, se conserva y la cuenta empieza otra vez
  const W=valor(E),s=E.est;s.max=Math.max(s.max,W);s.caida=Math.min(s.caida,(W/s.max-1)*100);E.fecha=f;E.eur=+eur.toFixed(5);
  E.curva.push([f,r2(W/eur),r2(W),r2(CAP*E.ref*E.eur0/eur)]);
  if(!E.parado&&(s.n>=c.parada&&s.pc<0||s.caida<-c.tope))E.parado={f,m:s.caida<-c.tope?'caida':'media'}; // las dos señales de parada: deja de comprar y lo que tiene se vende por regla
  // plan para la apertura siguiente
  const salen=E.pos.filter(p=>p.salir),quedan=E.pos.filter(p=>!p.salir),q0=quedan.reduce((a,p)=>a+p.q*p.u,0),tiene=new Set(E.pos.map(p=>p.s)),compra=[];let hueco=c.huecos-quedan.length,g=0;
  E.lista=sen.map(x=>{let r='';const pone=()=>{
      if(tiene.has(x.s))return'ya la tiene';if(E.parado)return'está parado';if(hueco<1)return'sin hueco';
      const w=Math.min(W/c.huecos,W-q0-g);if(w<c.minimo/100*W)return'sin dinero';
      let q=Math.floor(w/x.p);if(q*x.p+K.accion(q*x.p,q)>W-q0-g)q--; // la última compra usa lo que quede
      if(q<=0)return'una acción cuesta más que el hueco';
      compra.push({s:x.s,n:x.n,q,p:x.p,v:r2(q*x.p)});hueco--;g+=q*x.p+K.accion(q*x.p,q);return''};r=pone();return{...x,e:r}});
  E.plan={para:null,sobre,vende:salen.map(p=>({s:p.s,m:p.salir})),compra};
  const caja=E.efe+salen.reduce((a,p)=>a+p.q*p.u,0);E.plan.fondo=r2(mueveFondo({efe:caja,fondo:E.fondo},W,q0,g,sobre,c,K));
  return E}

/* ---------- Tarea nocturna ---------- */
/* La noche del estreno pagó un 0,25 % de cambio de divisa. Si aún no ha hecho nada, rehace la salida con las comisiones de Interactive Brokers */
function estrena(E){E.v=2;delete E.est.ib;if(E.ops.length)return;const W=CAP*E.eur0*(1-CAMBIO);
  Object.assign(E,{efe:r4(W),curva:[[E.ini,r2(W/E.eur0),r2(W),CAP]]});E.est.max=r4(W);E.plan.fondo=r2(mueveFondo(E,W,0,0,E.plan.sobre,REB0,COSTE))}
/* Lo que rinde el fondo en la sesión d desde la última que se procesó */
function fondoEn(h,d,fecha){const i=h.bs.findIndex(b=>dia(b)===d),j=fecha?h.bs.findLastIndex(b=>dia(b)<=nd(fecha)):i-1;if(i<0||j<0||j>=i)throw new Error('Faltan precios del S&P 500');
  let div=0;for(const [k,v] of h.div)if(k>dia(h.bs[j])&&k<=d)div+=v;return{a:h.bs[j].c,o:h.bs[i].o,c:h.bs[i].c,div}}
async function main(dir,fSen,trae,fx){
  const Y=require('./yahoo.js'),{sigue}=require('./motores.js'),S=require('../sistema.js');trae=trae||Y.historia;
  const ruta=path.join(dir,'rebote.json'),E=fs.existsSync(ruta)?JSON.parse(fs.readFileSync(ruta,'utf8')):nueva(); // si está pero no se puede leer, se para: no hay que perder la cuenta
  if(E.v===1){estrena(E);fs.writeFileSync(ruta,JSON.stringify(E))}
  const dias=JSON.parse(fs.readFileSync(fSen,'utf8')).filter(x=>!E.fecha||iso(x.d)>E.fecha).sort((a,b)=>a.d-b.d);
  if(!dias.length){console.log('Rebote: ninguna sesión nueva; va por la del',E.fecha);return E}
  fx=fx||await Y.cambio();const sp=await trae('SPY'),ix=await trae('^GSPC'),H=new Map();if(!sp||!ix)throw new Error('No llega el S&P 500');
  for(const x of dias){const eur=fx(iso(x.d)),k=ix.bs.findIndex(b=>dia(b)===x.d),m=S.mediaC(ix.bs,k,200);if(!(eur>0))throw new Error('No llega el cambio del euro');if(k<0||m==null)throw new Error('No llega el S&P 500 del '+iso(x.d));
    for(const s of new Set([...E.pos,...(E.plan?E.plan.compra:[])].map(p=>p.s)))if(!H.has(s))H.set(s,await trae(s));
    const velas=s=>{const h=H.get(s);if(!h)return null;const i=h.bs.findIndex(b=>dia(b)===x.d);return i<0?null:{bs:h.bs.slice(0,i+1),i}};
    sesion(E,x.d,velas,eur,s=>H.get(s)&&H.get(s).div.get(x.d),x.sen,ix.bs[k].c>m,fondoEn(sp,x.d,E.fecha));
    E.plan.para=sigue(E.fecha);E.sp={c:r2(ix.bs[k].c),m:r2(m)}}
  E.nuevas=dias.map(x=>iso(x.d)); // las sesiones de esta noche, para el correo
  E.ops=E.ops.slice(-1500);for(const k of['efe','fondo'])E[k]=r4(E[k]);E.ref=+E.ref.toFixed(7);for(const k in E.est)E.est[k]=r4(E.est[k]);
  for(const p of E.pos){p.q=r4(p.q);p.px=r4(p.px);p.u=r4(p.u);p.div=r4(p.div)}
  fs.writeFileSync(ruta,JSON.stringify(E));
  console.log('Rebote al cierre del',E.fecha,'·',E.curva[E.curva.length-1][1],'€ ·',E.pos.length,'posiciones · mañana vende',E.plan.vende.map(o=>o.s).join(' ')||'nada','y compra',E.plan.compra.map(o=>o.q+' '+o.s).join(', ')||'nada','· fondo',Math.round(E.plan.fondo),'$');
  return E}
if(require.main===module)main(process.argv[2],process.argv[3]).catch(e=>{console.error(e.message);process.exit(1)});
module.exports={REB0,FUERA,EXTRA,COSTE,rsi2,medidas,lista,nueva,sesion,valor,main,iso,nd,dia};
