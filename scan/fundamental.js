/* Fundamental: el 70 % en las 30 mayores empresas de EE. UU. que generan mucha caja con lo que tienen y el 30 % en un fondo índice de Europa. Cuatro señales económicas dicen cuánto se invierte.
   Lleva tres cuentas de 10.000 € ficticios, en euros y con las comisiones de Interactive Brokers (costes.js): la del método; la misma, siempre invertida, para medir si la liquidez ayuda;
   y su rival, dos fondos índice con el mismo reparto. Decide con los cierres de un día y opera al cierre de la sesión siguiente.
   Lo ejecuta GitHub Actions cada noche después de Tres Motores, que deja en cuentas.json las empresas del índice y sus cuentas: node scan/fundamental.js <carpeta de datos> */
const fs=require('fs'),path=require('path'),IB=require('../costes.js'),Y=require('./yahoo.js');
const {sigue,finDeMes,ultimaDelMes}=require('./motores.js'),{cuentasYahoo,YAHOO}=require('./cuentas.js');
const REG={capital:10000,eeuu:0.7,n:30,guarda:39,entra:70,sigue:50,cara:10,empresa:0.07,sector:0.3,banda:0.25,reparto:0.05,escala:[1,1,0.7,0.4,0.25],meses:[5,11]};
const PAGOS=['Transaction & Payment Processing Services','Financial Exchanges & Data']; // figuran como financieras, pero no prestan dinero: Visa, Mastercard, las bolsas…
const FONDO={s:'EUNK.DE',n:'iShares Core MSCI Europe'};
const RET=0.19,SLIP=0.0005,GASTOF=0.0027,SIN=10; // retención de dividendos, deslizamiento, gastos e impuestos al año del fondo del S&P 500, y sesiones sin precio antes de darla por perdida (si solo ha cambiado de símbolo, da tiempo a saberlo)
const nd=f=>Math.round(Date.parse(f+'T00:00:00Z')/864e5),iso=d=>new Date(d*864e5).toISOString().slice(0,10),r1=v=>+v.toFixed(1),r2=v=>+v.toFixed(2),r4=v=>+v.toFixed(4);
const mas=(m,n)=>new Date(Date.UTC(+m.slice(0,4),+m.slice(5,7)-1+n,1)).toISOString().slice(0,7); // suma meses a «AAAA-MM»

/* ---------- Qué empresas y con qué peso ---------- */
/* Entran las del S&P 500 sin bancos, aseguradoras, gestoras ni inmobiliarias */
const sirve=x=>x.sec!=='Real Estate'&&(x.sec!=='Financials'||PAGOS.includes(x.sub));
/* Puesto de 0 a 100 en una medida (100 = la mejor). Las que no la tienen no salen */
function puestos(U,mide){const L=U.map(x=>[x.s,mide(x)]).filter(x=>x[1]!=null&&isFinite(x[1])).sort((a,b)=>a[1]-b[1]);return new Map(L.map((x,i)=>[x[0],(i+1)/L.length*100]))}
/* Recorta los sectores que pasan del máximo. w: Map símbolo → peso */
function porSector(w,sec,max){
  for(let i=0;i<50;i++){let t=0;const s={};for(const [k,v] of w){t+=v;s[sec(k)]=(s[sec(k)]||0)+v}
    const mal=Object.keys(s).filter(a=>s[a]/t>max+1e-6);if(!mal.length)break;for(const [k,v] of w)if(mal.includes(sec(k)))w.set(k,v*max*t/s[sec(k)])}
  return w}
/* Peso según el tamaño, sin pasar del máximo por empresa ni por sector: lo que sobra se reparte entre las demás */
function topes(w,sec){
  for(let i=0;i<500;i++){let bien=true;const t=[...w.values()].reduce((a,b)=>a+b,0),s={};
    for(const [k,v] of w){let x=v/t;if(x>REG.empresa+1e-6){x=REG.empresa;bien=false}w.set(k,x);s[sec(k)]=(s[sec(k)]||0)+x}
    for(const a of Object.keys(s))if(s[a]>REG.sector+1e-6){bien=false;for(const [k,v] of w)if(sec(k)===a)w.set(k,v*REG.sector/s[a])}
    if(bien)break}
  const t=[...w.values()].reduce((a,b)=>a+b,0);return new Map([...w].map(([k,v])=>[k,v/t]))}
/* U: [{s,n,sec,mc,NI,CFO,RD,CPX,A}] ; tengo: símbolos que ya están en cartera. Devuelve los pesos dentro de la parte de EE. UU. y, de lo que se tenía y sale, el motivo */
function elige(U,tengo=new Set()){
  const V=U.filter(x=>x.mc>0&&x.A>0&&(x.NI!=null||x.CFO!=null)),L=new Map(V.map(x=>[x.s,x])),sec=k=>L.get(k).sec;
  const q=puestos(V,x=>x.CFO==null?null:(x.CFO+Math.abs(x.RD||0))/x.A),cl=puestos(V,x=>x.CFO==null||x.CPX==null?null:(x.CFO-Math.abs(x.CPX))/x.mc),be=puestos(V,x=>x.NI==null?null:x.NI/x.mc);
  const gana=x=>x.NI>0&&x.CFO>0,cara=x=>(cl.get(x.s)??50)<REG.cara&&(be.get(x.s)??50)<REG.cara,pasa=x=>gana(x)&&!cara(x)&&(q.get(x.s)||0)>=(tengo.has(x.s)?REG.sigue:REG.entra);
  const T=porSector(new Map(V.filter(pasa).map(x=>[x.s,x.mc])),sec,REG.sector),orden=[...T.keys()].sort((a,b)=>T.get(b)-T.get(a)),el=orden.filter((k,i)=>tengo.has(k)&&i<REG.guarda).slice(0,REG.n);
  for(const k of orden){if(el.length>=REG.n)break;if(!el.includes(k))el.push(k)}
  const w=topes(new Map(el.map(k=>[k,L.get(k).mc])),sec);
  const motivo=s=>{const x=L.get(s);return!x?U.some(y=>y.s===s)?'faltan sus cuentas':'ya no está en el índice':!gana(x)?'pierde dinero':cara(x)?'está demasiado cara':(q.get(s)||0)<REG.sigue?'genera poca caja':'ya no está entre las mayores'};
  return{w,L,validas:V.length,pasan:T.size,fuera:[...tengo].filter(s=>!w.has(s)).map(s=>[s,motivo(s)])}}
/* Órdenes de la revisión. Lo que ya se tiene y no se aparta más de una cuarta parte de su objetivo se queda como está. Si entonces sobra más de un 1 % o falta dinero, se llevan a su objetivo
   las que más se apartan, de una en una, hasta que cuadra. w (objetivo) y hay (lo que se tiene): Map símbolo → peso dentro de la parte de EE. UU. */
function ajusta(w,hay){
  const o=new Map([...w].map(([k,v])=>[k,hay.has(k)&&Math.abs(v-hay.get(k))<REG.banda*v?hay.get(k):v])),lejos=k=>Math.abs(hay.get(k)/w.get(k)-1),cuadra=()=>d>=-1e-9&&d<=0.01;let d=1-[...o.values()].reduce((a,b)=>a+b,0);
  for(const k of [...o.keys()].filter(k=>hay.has(k)&&o.get(k)===hay.get(k)).sort((a,b)=>lejos(b)-lejos(a))){if(cuadra())break;const x=w.get(k)-hay.get(k);if(x*d>0){const p=Math.abs(x)<Math.abs(d)?x:d;o.set(k,hay.get(k)+p);d-=p}}
  if(cuadra())return o;const t=[...o.values()].reduce((a,b)=>a+b,0);return new Map([...o].map(([x,v])=>[x,v/t]))}

/* ---------- Las cuatro señales ---------- */
/* F: series mensuales {SAHMREALTIME,GS10,TB3MS,CPIAUCSL,BAA}, Map «AAAA-MM» → valor. Si a una le falta el último mes, vale el anterior.
   v: subida del paro desde su mínimo de un año; interés a 10 años menos a 3 meses; inflación; lo que pagan de más las empresas medianas. lim: su media de 10 años. a: cuáles están en alerta */
function lectura(F,mes){
  const de=(k,m,atras=2)=>{for(let i=0;i<=atras;i++){const v=F[k].get(mas(m,-i));if(v!=null)return v}return null};
  const ipc=m=>{const v=F.CPIAUCSL.get(m);if(v!=null)return v;for(let a=1;a<3;a++){const x=F.CPIAUCSL.get(mas(m,-a));if(x==null)continue;for(let b=1;b<=3-a;b++){const y=F.CPIAUCSL.get(mas(m,b));if(y!=null)return x+(y-x)*a/(a+b)}return x}return null}; // un mes sin publicar se saca de los de al lado
  const paro=de('SAHMREALTIME',mes),largo=de('GS10',mes),corto=de('TB3MS',mes),i1=ipc(mes),i0=ipc(mas(mes,-12)),B=[];
  for(let i=0;i<120;i++){const a=F.BAA.get(mas(mes,-i)),b=F.GS10.get(mas(mes,-i));if(a!=null&&b!=null)B.push(a-b)}
  const baa=de('BAA',mes);if([paro,largo,corto,i1,i0,baa].some(v=>v==null)||B.length<60)throw new Error('Faltan datos económicos de '+mes);
  const v=[paro,largo-corto,(i1/i0-1)*100,baa-largo],lim=B.reduce((a,b)=>a+b,0)/B.length,a=[v[0]>=0.5-1e-9,v[1]<0,v[2]>4,v[3]>lim].map(x=>x?1:0);
  return{m:mes,v:v.map(x=>+x.toFixed(3)),lim:+lim.toFixed(3),a,n:a.reduce((x,y)=>x+y)}}
/* El número de alertas solo cuenta cuando se repite dos lecturas seguidas */
const confirma=(nivel,L)=>L.length>1&&L[L.length-1].n===L[L.length-2].n?L[L.length-1].n:nivel;

/* ---------- Las cuentas. En euros; las acciones se llevan en dólares (.v) ---------- */
const cuenta=()=>({efe:REG.capital,pos:[],eu:0,ops:[],est:{com:0,div:0,ord:0}});
const nueva=()=>({v:1,ini:null,fecha:null,fx:null,tipo:null,metodo:cuenta(),siempre:cuenta(),rival:{efe:REG.capital,us:0,eu:0,com:0,dv:[]},w:null,nivel:null,sen:[],curva:[],revs:[],pend:null,debe:{lee:null,rev:null},mes:null,atasco:null,fondo:FONDO});
const acciones=(c,fx)=>c.pos.reduce((s,p)=>s+p.v,0)/fx,valor=(c,fx)=>c.efe+c.eu+acciones(c,fx),valorR=r=>r.efe+r.us+r.eu;
const gastoUS=(v,px,fx)=>IB.eeuu(v*fx,v*fx/px)/fx+v*(SLIP+IB.cambio); // comisión, deslizamiento y cambio de divisa de una orden de v euros
/* Cambia la cartera: obj, euros que tiene que haber en cada empresa; eu, en el fondo de Europa. Primero vende y luego compra con lo que haya, sin quedarse en números rojos */
function mueve(c,obj,eu,x,t,motivos=new Map()){
  const fx=x.fx,apunta=(o,k)=>{c.efe-=k;c.est.com+=k;c.est.ord++;c.ops.push(Object.assign({f:x.f,r:fx},o))},ops=[];
  for(const p of c.pos){const v=obj.get(p.s)||0,d=v-p.v/fx;if(Math.abs(d)>(v&&t==='a'?10:0.01))ops.push([d,p])} // en la revisión no se hacen ajustes de menos de 10 €
  for(const [s,v] of obj)if(v>0.01&&!c.pos.some(p=>p.s===s))ops.push([v,x.ficha(s)]);
  for(const [d,p] of ops.filter(o=>o[0]<0)){const v=-d,todo=!obj.get(p.s),g=(p.v/fx/p.c-1)*100;c.efe+=v;
    apunta({t:todo?'v':t,s:p.s,n:p.n,i:-r2(v),q:r4(v*fx/p.px),...(todo?{g:r1(g),de:p.f,m:motivos.get(p.s)||''}:{})},gastoUS(v,p.px,fx));
    if(todo)c.pos=c.pos.filter(y=>y!==p);else{p.c*=1-v*fx/p.v;p.v-=v*fx}}
  const e=eu-c.eu,fondo=(d,k)=>{c.eu+=d;c.efe-=d;apunta({t:'f',s:FONDO.s,n:FONDO.n,i:r2(d)},k)};if(e<-0.01)fondo(e,IB.fondoEUR(-e));
  const C=ops.filter(o=>o[0]>0).map(([d,p])=>({d,p,k:gastoUS(d,p.px,fx)}));if(e>0.01)C.push({d:e,k:IB.fondoEUR(e)});
  const pide=C.reduce((s,o)=>s+o.d+o.k,0),k=pide>c.efe?Math.max(0,c.efe-C.reduce((s,o)=>s+o.k,0))/C.reduce((s,o)=>s+o.d,0):1;
  for(const o of C){const d=o.d*k;if(!o.p){fondo(d,IB.fondoEUR(d));continue}
    const p=o.p,ya=c.pos.includes(p);c.efe-=d;if(ya){p.v+=d*fx;p.c+=d}else c.pos.push(Object.assign(p,{f:x.f,v:d*fx,c:d}));apunta({t:ya?t:'c',s:p.s,n:p.n,i:r2(d),q:r4(d*fx/p.px)},gastoUS(d,p.px,fx))}}
/* Revisión (o primera compra): w, parte del dinero que se invierte; lista: Map símbolo → peso dentro de EE. UU. El fondo de Europa solo se toca si el reparto se ha ido más de 5 puntos */
function revisa(c,w,lista,x,motivos){
  const T=w*valor(c,x.fx),eu=Math.abs(c.eu/T-(1-REG.eeuu))>REG.reparto?(1-REG.eeuu)*T:c.eu,U=T-eu,o=ajusta(lista,new Map(c.pos.map(p=>[p.s,p.v/x.fx/U])));
  mueve(c,new Map([...o].map(([s,v])=>[s,v*U])),eu,x,'a',motivos)}
/* Cambio de liquidez: se vende, o se compra, un poco de todo */
function escala(c,w,x){const k=w*valor(c,x.fx)/(c.eu+acciones(c,x.fx));mueve(c,new Map(c.pos.map(p=>[p.s,p.v/x.fx*k])),c.eu*k,x,'l')}
function revisaRival(r){
  const T=valorR(r);if(r.us+r.eu>0&&Math.abs(r.us/(r.us+r.eu)-REG.eeuu)<=REG.reparto)return;
  const d=[REG.eeuu*T-r.us,(1-REG.eeuu)*T-r.eu],k=d.reduce((s,v)=>s+IB.fondoEUR(Math.abs(v)),0);r.com+=k;r.efe=0;r.us+=d[0]-k*REG.eeuu;r.eu+=d[1]-k*(1-REG.eeuu)}
/* Dividendos por acción de las dos últimas semanas que aún no se han cobrado, por si Yahoo los publica tarde. c: quien los cobra, con las fechas ya cobradas en .dv y la de compra en .f */
function dividendos(c,L,hoy){const o=(L||[]).filter(d=>d.f>c.f&&d.f<=hoy&&nd(hoy)-nd(d.f)<=15&&!(c.dv||[]).includes(d.f));if(o.length)c.dv=[...(c.dv||[]),...o.map(d=>d.f)].slice(-8);return o.reduce((t,d)=>t+d.x,0)}
/* Una sesión. x: {f, fx: dólares por euro, dias: desde la sesión anterior, eu: lo que ha cambiado el fondo de Europa, que acumula los dividendos, de(s, u): {p: lo que ha cambiado el precio desde la sesión u, o desde la anterior,
   c: cierre, div: dividendos} o null si no cotiza (también para SPY), ficha(s): la empresa que se compra} */
function sesion(E,x){
  for(const c of [E.metodo,E.siempre]){
    if(c.efe>0&&E.w!=null)c.efe*=1+E.tipo/100*x.dias/365;
    for(const p of [...c.pos]){const y=x.de(p.s,p.u);
      if(!y){if(!p.sin)p.u=E.fecha;p.sin=(p.sin||0)+1;if(p.sin>SIN){const v=p.v/x.fx,k=v*(SLIP+IB.cambio);c.efe+=v-k;c.est.com+=k;c.est.ord++;c.pos=c.pos.filter(z=>z!==p);c.ops.push({f:x.f,r:x.fx,t:'v',s:p.s,n:p.n,i:-r2(v),q:r4(p.v/p.px),g:r1((v/p.c-1)*100),de:p.f,m:'ha dejado de cotizar'})}continue}
      delete p.sin;delete p.u;p.v*=y.p;p.px=y.c;const d=dividendos(p,y.div,x.f);if(d){const e=p.v/p.px*d*(1-RET)/x.fx*(1-IB.cambio);c.efe+=e;c.est.div+=e}}
    c.eu*=x.eu}
  const r=E.rival,s=x.de('SPY');r.us*=s.p*E.fx/x.fx*(1-GASTOF/252);r.us*=1+dividendos(r,s.div,x.f)/s.c;r.eu*=x.eu;E.fx=x.fx;
  const P=E.pend;
  if(P&&x.f>P.f){
    if(P.tipo==='liquidez')escala(E.metodo,P.w,x);
    else{const L=new Map(P.lista.filter(y=>x.ficha(y[0])||E.metodo.pos.some(p=>p.s===y[0])).map(y=>[y[0],y[3]])),m=new Map(P.fuera||[]);revisa(E.metodo,P.w,L,x,m);revisa(E.siempre,1,L,x,m);if(!r.us)r.f=x.f;revisaRival(r)}
    E.w=P.w;E.revs[E.revs.length-1].ej=x.f;E.pend=null}
  const V=valor(E.metodo,x.fx);E.curva.push([x.f,r2(V),r2(valor(E.siempre,x.fx)),r2(valorR(r)),r1((1-E.metodo.efe/V)*100)]);E.fecha=x.f}

/* ---------- Descargas ---------- */
const espera=ms=>new Promise(r=>setTimeout(r,ms)),YO='BolsaPractica/1.0 (NaramSin24)'; // la Reserva Federal rechaza a los programas que dicen ser un navegador
async function baja(u,lee,ua='Mozilla/5.0'){let m='';for(let i=0;i<5;i++){try{const r=await fetch(u,{headers:{'User-Agent':ua,Accept:'*/*'},signal:AbortSignal.timeout(40000)});if(r.ok)return await lee(r);m='HTTP '+r.status;if(r.status===404)return null}catch(e){m=e.message}await espera(2000*2**i)}throw new Error('No llega '+u.replace(/^https:\/\/|\?.*$/g,'')+' ('+m+')')}
/* Serie de la Reserva Federal de San Luis. Las diarias se quedan con el último valor de cada mes */
const fred=id=>baja('https://fred.stlouisfed.org/graph/fredgraph.csv?id='+id,async r=>{const o=new Map();for(const l of (await r.text()).split(/\r?\n/).slice(1)){const [f,v]=l.split(',');if(/^\d{4}-\d\d/.test(f)&&v&&isFinite(+v))o.set(f.slice(0,7),+v)}if(!o.size)throw new Error('vacía');return o},YO);
const RED={pide:Y.pide,cambio:Y.cambio,fred,fundamentales:s=>{const t=Math.floor(Date.now()/1000);return baja(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${s}?type=${YAHOO}&period1=${t-3*366*86400}&period2=${t}`,async r=>((await r.json()).timeseries||{}).result||[])}};
/* Del gráfico de Yahoo: Map fecha → {p: precio, como índice que empieza en 1, c: cierre}, los desdoblamientos y los dividendos por acción.
   En un desdoblamiento, si el precio da un salto de más del 25 % vale la serie ajustada, y si también es absurda, ninguna */
function serie(r){
  const o=new Map(),spl=[],div=[];if(!r)return{o,spl,div};const ts=r.timestamp||[],q=r.indicators.quote[0].close||[],aj=((r.indicators.adjclose||[])[0]||{}).adjclose||q,gm=(r.meta&&r.meta.gmtoffset)||0,dd=t=>iso(Math.floor((t+gm)/86400));
  for(const s of Object.values((r.events||{}).splits||{}))if(s.numerator>0&&s.denominator>0)spl.push({f:dd(s.date),x:s.numerator/s.denominator});
  for(const d of Object.values((r.events||{}).dividends||{}))if(d.amount>0)div.push({f:dd(d.date),x:d.amount});
  const esc=new Set(spl.map(s=>s.f)),bien=x=>Math.abs(x-1)<=0.25,tp=r.meta&&r.meta.currentTradingPeriod&&r.meta.currentTradingPeriod.regular;let p=1,pc=null,pa=null;
  ts.forEach((t,i)=>{if(!(q[i]>0)||!(aj[i]>0))return;if(tp&&t>=tp.start-3600&&Date.now()/1000<tp.end)return; // la sesión sin cerrar no cuenta
    if(pc!=null){const a=q[i]/pc,b=aj[i]/pa;p*=!esc.has(dd(t))||bien(a)?a:bien(b)?b:1}
    pc=q[i];pa=aj[i];o.set(dd(t),{p,c:q[i]})});
  return{o,spl,div}}
/* En cada sesión, el último dato hasta ese día, con una semana de margen: Europa no cierra los mismos días que Nueva York */
function alinea(o,ses){const F=[...o.keys()].sort();let i=-1;return ses.map(s=>{while(i+1<F.length&&F[i+1]<=s)i++;return i>=0&&nd(s)-nd(F[i])<=7?o.get(F[i]):null})}
/* Acciones de la empresa, de todas las clases, para saber cuánto vale en bolsa. Yahoo tarda en contar un desdoblamiento: si lo hubo después, se decide con las que declara a la SEC */
function numAcciones(res,cu,spl,hoy){
  const x=(res||[]).find(r=>r.meta.type[0]==='quarterlyOrdinarySharesNumber'),a=((x&&x[x.meta.type[0]])||[]).filter(v=>v&&v.asOfDate<=hoy&&v.reportedValue.raw>0).pop(),por=f=>spl.filter(s=>s.f>f&&s.f<=hoy).reduce((t,s)=>t*s.x,1);
  const sec=cu&&cu.SH>1e5&&cu.F?cu.SH*por(iso(cu.F)):null;if(!a)return sec;const n=a.reportedValue.raw,k=por(a.asOfDate);if(k===1||!sec)return n*k;
  const lejos=v=>Math.abs(Math.log(v/sec));return lejos(n)<lejos(n*k)?n:n*k}
/* Las empresas que entran en el método, con sus cuentas de 12 meses y su valor en bolsa al cierre de hoy */
async function empresas(gd,hoy,R,sinEsperar,hay=new Set()){
  const L=gd.l.filter(sirve),o=new Map();let quedan=L,mal='';
  for(let v=0;v<2&&quedan.length;v++){if(v)await espera(R.pausa??20000);let k=0;const otra=[];
    await Promise.all(Array.from({length:5},async()=>{while(k<quedan.length){const x=quedan[k++];
      try{const [g,res]=[serie(await R.pide(x.s,'interval=1d&range=1y&events=div%2Csplit')),await R.fundamentales(x.s)],e=gd.e[x.k]||{},y=cuentasYahoo(res,iso(nd(hoy)+1))||{},c=e.cu&&nd(hoy)-e.cu.F<=200?e.cu:null,px=alinea(g.o,[hoy])[0],n=numAcciones(res,c,g.spl,hoy);
        const de=z=>(c&&c[z]!=null)?c[z]:c&&y.E&&Math.abs(c.E-y.E)>100?null:y[z]??null;o.set(x.s,{s:x.s,n:x.n,sec:x.sec,k:x.k,px:px&&px.c,mc:px&&n?px.c*n:null,NI:de('NI'),CFO:de('CFO'),RD:de('RD'),CPX:de('CPX'),A:de('A')})}
      catch(err){otra.push(x);mal=err.message}}}));quedan=otra}
  if(quedan.length&&!sinEsperar)throw new Error(`Faltan datos de ${quedan.length} empresas: ${mal}`);
  const U=[...o.values()],bien=x=>x.mc>0&&x.A>0&&x.CFO!=null,coja=U.filter(x=>hay.has(x.s)&&!(bien(x)&&x.NI!=null));if(coja.length&&!sinEsperar)throw new Error('Faltan datos de '+coja.map(x=>x.s).join(' '));
  const ok=U.filter(bien).length;if(ok<L.length*0.9)throw new Error(`Solo hay datos de ${ok} de ${L.length} empresas`);
  return U}

/* ---------- La tarea de cada noche ---------- */
async function main(dir,R=RED){
  const lee=(f,d)=>fs.existsSync(path.join(dir,f))?JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')):d; // si está pero no se puede leer, se para: no hay que perder la cartera
  const E=lee('fundamental.json',null)||nueva(),gd=lee('cuentas.json',null);if(!gd||!gd.l||!gd.v)throw new Error('Falta cuentas.json, que prepara Tres Motores');
  const DOS='interval=1d&range=2y&events=div%2Csplit',spy=serie(await R.pide('SPY',DOS)),ses=[...spy.o.keys()];if(ses.length<20)throw new Error('No llega SPY');
  const fx=await R.cambio();let J=ses.length-1;while(J>0&&!fx(ses[J])&&(!E.fecha||ses[J]>E.fecha))J--; // sin el cambio del euro de un día, se espera a tenerlo
  const hoy=ses[J],mesDe=f=>f.slice(0,7),eu=alinea(serie(await R.pide(FONDO.s,DOS)).o,ses);
  const bce=await R.fred('ECBDFR').catch(()=>null),u=bce&&[...bce.values()].pop();E.tipo=u!=null?Math.max(0,+(u-0.2).toFixed(2)):E.tipo??2; // el efectivo renta como un fondo monetario en euros: el tipo del BCE menos 0,2 puntos
  // cambios de símbolo de lo que hay en cartera o pendiente
  for(const p of [...E.metodo.pos,...E.siempre.pos]){const y=!gd.l.some(z=>z.s===p.s)&&gd.l.find(z=>z.k===p.k);if(y){if(E.pend&&E.pend.lista)for(const q of E.pend.lista)if(q[0]===p.s)q[0]=y.s;p.s=y.s;p.n=y.n}}
  const toca=(m,f)=>{E.mes=m;E.debe.lee=m;if(REG.meses.includes(+m.slice(5)))E.debe.rev=f};
  if(!E.fecha){if(!eu[J])throw new Error('No llega el fondo de Europa');E.ini=E.fecha=hoy;E.fx=fx(hoy);E.curva=[[hoy,REG.capital,REG.capital,REG.capital,0]];E.mes=finDeMes(hoy)?mesDe(hoy):mas(mesDe(hoy),-1);E.debe={lee:E.mes,rev:hoy}}
  else{
    const j0=ses.findIndex(s=>s>E.fecha);
    if(j0>0&&j0<=J){const px=new Map([['SPY',{a:alinea(spy.o,ses),div:spy.div}]]),syms=[...new Set([...E.metodo.pos,...E.siempre.pos].map(p=>p.s).concat(E.pend&&E.pend.lista?E.pend.lista.map(y=>y[0]):[]))];let k=0;
      await Promise.all(Array.from({length:5},async()=>{while(k<syms.length){const s=syms[k++],g=serie(await R.pide(s,DOS));px.set(s,{a:alinea(g.o,ses),div:g.div})}}));
      for(let j=j0;j<=J;j++){const s=ses[j],cre=L=>{const v=L[j]&&L[j-1]?L[j].p/L[j-1].p:1;if(Math.abs(v-1)>0.2)throw new Error('Un fondo cambia un '+((v-1)*100).toFixed(0)+' % el '+s);return v};if(!fx(s))throw new Error('No llega el cambio del euro del '+s);cre(px.get('SPY').a);
        const de=(y,u)=>{const G=px.get(y),A=G&&G.a,a=A&&(A[ses.indexOf(u)]||A[j-1]);return A&&A[j]?{p:a?A[j].p/a.p:1,c:A[j].c,div:G.div}:null},ficha=y=>{const q=E.pend&&E.pend.lista&&E.pend.lista.find(z=>z[0]===y),d=de(y);return q&&d?{s:q[0],n:q[1],sec:q[2],k:q[4],px:d.c}:null};
        sesion(E,{f:s,fx:fx(s),dias:nd(s)-nd(ses[j-1]),eu:cre(eu),de,ficha});
        if(finDeMes(s))toca(mesDe(s),s);else if(mesDe(s)>mas(E.mes,1))toca(mas(mesDe(s),-1),s)}}} // también si la bolsa cerró por sorpresa el último día
  /* Lo que toca decidir. Si faltan datos, se intenta otra vez la noche siguiente: las órdenes pueden esperar dos semanas */
  const atasca=(que,e)=>{const a=E.atasco&&E.atasco.que===que?E.atasco:{que,desde:hoy,n:0,f:null};if(a.f!==hoy){a.n++;a.f=hoy}a.por=e.message;E.atasco=a;console.log('Pendiente:',que,'·',e.message)};
  if(!E.pend&&E.fecha===hoy){
    if(E.debe.lee)try{
      const F={};for(const k of ['SAHMREALTIME','GS10','TB3MS','CPIAUCSL','BAA'])F[k]=await R.fred(k);const m=mas(E.debe.lee,-1);
      if(!E.sen.length){const A=[];for(let i=240;i>0;i--){A.push(lectura(F,mas(m,-i)));E.nivel=confirma(E.nivel??A[0].n,A)}E.sen=A.slice(-23)} // el nivel de partida sale de las lecturas anteriores
      E.sen.push(lectura(F,m));E.nivel=confirma(E.nivel,E.sen);E.sen=E.sen.slice(-24);E.debe.lee=null;if(E.atasco&&E.atasco.que==='señales')E.atasco=null}
    catch(e){atasca('señales',e)}
    if(E.nivel!=null){const w=REG.escala[E.nivel],x=E.sen[E.sen.length-1],base={f:hoy,creada:hoy,para:sigue(hoy),ej:null,w,antes:E.w,n:E.nivel,a:x.a};
      if(E.debe.rev)try{
        const hay=new Map(E.metodo.pos.map(p=>[p.s,p])),U=await empresas(gd,hoy,R,E.atasco&&E.atasco.que==='revisión'&&E.atasco.n>=5,hay),R0=elige(U,new Set(hay.keys())),ficha=([s,v])=>{const y=R0.L.get(s);return[s,y.n,y.sec,+v.toFixed(6),y.k]},lista=[...R0.w].map(ficha).sort((a,b)=>b[3]-a[3]),tipo=E.w==null?'inicio':'revision';
        E.pend={f:hoy,para:base.para,tipo,w,lista,fuera:R0.fuera};E.revs.push(Object.assign(base,{tipo,validas:R0.validas,pasan:R0.pasan,compra:lista.filter(y=>!hay.has(y[0])).map(y=>[y[0],y[1],r4(y[3])]),
          vende:R0.fuera.map(([s,m])=>{const p=hay.get(s);return[s,p.n,m,r1((p.v/E.fx/p.c-1)*100)]}),sigue:lista.filter(y=>hay.has(y[0])).length}));E.debe.rev=null;if(E.atasco&&E.atasco.que==='revisión')E.atasco=null}
      catch(e){atasca('revisión',e)}
      if(!E.pend&&E.w!=null&&w!==E.w){E.pend={f:hoy,para:base.para,tipo:'liquidez',w};E.revs.push(Object.assign(base,{tipo:'liquidez'}))}}}
  let l=ultimaDelMes(sigue(E.fecha)),rev=l;while(!REG.meses.includes(+rev.slice(5,7)))rev=ultimaDelMes(sigue(rev));E.prox={lee:l,rev,para:sigue(rev)};
  E.revs=E.revs.slice(-24);for(const c of [E.metodo,E.siempre]){c.efe=r4(c.efe);c.eu=r4(c.eu);c.est.com=r4(c.est.com);c.est.div=r4(c.est.div);c.pos.forEach(p=>{p.v=r4(p.v);p.c=r4(p.c)})}E.metodo.ops=E.metodo.ops.slice(-900);E.siempre.ops=[];
  for(const k of ['efe','us','eu','com'])E.rival[k]=r4(E.rival[k]);
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'fundamental.json'),JSON.stringify(E));
  const c=E.curva[E.curva.length-1];console.log('Fundamental al cierre del',E.fecha,'· método',c[1],'€ · siempre invertido',c[2],'€ · rival',c[3],'€ · alertas',E.nivel,'·',E.pend?'pendiente: '+E.pend.tipo+' para el '+E.pend.para:'sin nada pendiente');
  return E}
if(require.main===module)main(process.argv[2]||'.').catch(e=>{console.error(e.message);process.exit(1)});
module.exports={REG,FONDO,sirve,puestos,porSector,topes,elige,ajusta,lectura,confirma,nueva,valor,valorR,acciones,sesion,serie,alinea,numAcciones,empresas,mas,main};
