/* Método Tres Motores: lista diaria, revisión a cierre de mes y cartera ficticia frente al S&P 500.
   Lo ejecuta GitHub Actions cada noche: node scan/motores.js <carpeta con motores.json y cuentas.json anteriores> */
const fs=require('fs'),path=require('path');
const {cuentasSEC,cuentasYahoo,YAHOO}=require('./cuentas.js'),{cambio}=require('./yahoo.js');
const REG={porMotor:10,compra:0.8,venta:0.7,tope:0.10,porSector:9,coste:0.002,minimo:0.003,capital:10000,inicio:'2026-12-31'};
const MOTORES=['T','C','A'];

/* ---------- Calendario de la bolsa de Nueva York ---------- */
const nDia=s=>Math.round(Date.parse(s+'T00:00:00Z')/864e5),iso=d=>new Date(d*864e5).toISOString().slice(0,10);
function pascua(a){const c=Math.floor(a/100),g=a%19,h=(c-Math.floor(c/4)-Math.floor((8*c+13)/25)+19*g+15)%30,i=h-Math.floor(h/28)*(1-Math.floor(29/(h+1))*Math.floor((21-g)/11));
  const j=(a+Math.floor(a/4)+i+2-c+Math.floor(c/4))%7,l=i-j,m=3+Math.floor((l+40)/44);return nDia(a+'-0'+m+'-'+String(l+28-31*Math.floor(m/4)).padStart(2,'0'))}
function festivo(d){
  const x=new Date(d*864e5),a=x.getUTCFullYear(),m=x.getUTCMonth()+1,n=x.getUTCDate(),w=x.getUTCDay();
  if(w===1&&((m===1||m===2)&&n>=15&&n<=21||m===5&&n>=25||m===9&&n<=7))return true;
  if(w===4&&m===11&&n>=22&&n<=28||d===pascua(a)-2)return true;
  if(m===1&&(n===1||n===2&&w===1))return true;
  return ['-06-19','-07-04','-12-25'].some(f=>{const k=nDia(a+f);return d===k||w===5&&d===k-1||w===1&&d===k+1})}
const habil=d=>new Date(d*864e5).getUTCDay()%6!==0&&!festivo(d);
const sigue=f=>{let d=nDia(f)+1;while(!habil(d))d++;return iso(d)};
const finDeMes=f=>sigue(f).slice(0,7)!==f.slice(0,7);
const ultimaDelMes=f=>{let g=f;while(!finDeMes(g))g=sigue(g);return g};

/* ---------- Precios ---------- */
/* Serie de rentabilidad total por día (con dividendos). Las escisiones a veces vienen contadas dos veces: si ese día sale un cambio
   de más del 25 %, vale el del cierre, y si también es absurdo, ninguno */
function serie(r){
  const ts=r.timestamp||[],q=r.indicators.quote[0].close||[],aj=((r.indicators.adjclose||[])[0]||{}).adjclose||q,g=(r.meta&&r.meta.gmtoffset)||0,dd=t=>iso(Math.floor((t+g)/86400));
  const esc=new Set(Object.values((r.events||{}).splits||{}).map(s=>dd(s.date))),bien=x=>Math.abs(x-1)<=0.25,tp=r.meta&&r.meta.currentTradingPeriod&&r.meta.currentTradingPeriod.regular,o=new Map();let v=1,pc=null,pa=null;
  ts.forEach((t,i)=>{if(q[i]==null||aj[i]==null)return;if(tp&&t>=tp.start-3600&&Date.now()/1000<tp.end)return; // la sesión sin cerrar no cuenta
    if(pc!=null){const rc=q[i]/pc,ra=aj[i]/pa;v*=esc.has(dd(t))&&!bien(ra)?(bien(rc)?rc:1):ra}
    pc=q[i];pa=aj[i];o.set(dd(t),v)});
  return o}
/* Alinea una serie con las sesiones; rellena huecos de hasta 5 días */
function alinea(o,ses){let u=null,h=0;return ses.map(s=>{if(o.has(s)){u=o.get(s);h=0}else if(++h>5)u=null;return u})}

/* ---------- Notas de cada motor ---------- */
/* Puesto de 0 a 1 (1 = el mejor), con los empates promediados */
function puestos(v){const ok=v.map((x,i)=>[x,i]).filter(([x])=>x!=null&&isFinite(x)).sort((a,b)=>a[0]-b[0]),o=v.map(()=>null);if(ok.length<5)return o;
  for(let i=0;i<ok.length;){let j=i;while(j+1<ok.length&&ok[j+1][0]===ok[i][0])j++;for(let k=i;k<=j;k++)o[ok[k][1]]=((i+j)/2+1)/ok.length;i=j+1}return o}
/* emp: [{s,n,sec,fin,cu}] ; px: Map símbolo -> valores por sesión ; m: índice de la sesión. Devuelve, por motor, las empresas con nota de mejor a peor */
function notas(emp,px,m){
  const L=[];for(const e of emp){const p=px.get(e.s),c=e.cu;if(!p||!c||c.NI==null||!(c.A>0)||m<252||p[m-21]==null||p[m-252]==null)continue;
    const oi=c.OI??c.PBT??c.NI,k=c.EQ==null?null:c.EQ+(c.LTD||0)+(c.STD||0);
    L.push({e,ok:c.NI>0,T:p[m-21]/p[m-252]-1,oiK:e.fin||k==null||!(k>0.05*c.A)?null:oi/k,oiA:e.fin?null:oi/c.A,cfA:e.fin||c.CFO==null?null:c.CFO/c.A,A:c.dA==null||c.dA<-0.35?null:-c.dA})}
  const q=['oiK','oiA','cfA'].map(k=>puestos(L.map(x=>x[k])));
  L.forEach((x,i)=>{const z=q.map(r=>r[i]).filter(r=>r!=null);x.C=z.length?z.reduce((a,b)=>a+b)/z.length:null});
  const N={};for(const k of MOTORES){const r=puestos(L.map(x=>x[k]));
    N[k]=L.map((x,i)=>({s:x.e.s,r:r[i],ok:x.ok,x:k==='C'?x.oiA:k==='A'?-x.A:x.T})).filter(x=>x.r!=null).sort((a,b)=>b.r-a.r)}
  return N}

/* ---------- Cartera ---------- */
const total=c=>c.efe+c.pos.reduce((s,p)=>s+p.v,0);
/* Qué se vende y qué se compra según las notas del cierre de mes. inf: Map símbolo -> {n,sec}. sinDato: no han llegado sus precios, no se tocan */
function decidir(car,N,inf,sinDato=new Set()){
  const nota={};for(const k of MOTORES)nota[k]=new Map(N[k].map(x=>[x.s,x]));
  const sigueBien=p=>{const q=nota[p.m].get(p.s);return sinDato.has(p.s)||q&&q.ok&&q.r>=REG.venta},vende=car.pos.filter(p=>!sigueBien(p)).map(p=>p.s);
  const tiene=new Set(),sec={},hay={T:0,C:0,A:0},suma=(s,m)=>{tiene.add(s);const x=(inf.get(s)||{}).sec;sec[x]=(sec[x]||0)+1;hay[m]++};
  car.pos.filter(sigueBien).forEach(p=>suma(p.s,p.m));
  const compra=[];for(const m of MOTORES)for(const q of N[m]){if(hay[m]>=REG.porMotor||q.r<REG.compra)break;
    if(!q.ok||tiene.has(q.s)||(sec[(inf.get(q.s)||{}).sec]||0)>=REG.porSector)continue;compra.push({s:q.s,m});suma(q.s,m)}
  return{vende,compra}}
/* Hace las operaciones al cierre del día f. freno: parte invertida (1 o 0,5) */
function ejecutar(car,plan,f,freno,inf,cotiza=()=>true){
  const E=total(car),op=(t,p,i,x={})=>car.ops.push(Object.assign({f,t,s:p.s,n:p.n,m:p.m,i:+i.toFixed(2)},x)),mueve=(p,d)=>{car.efe-=d+Math.abs(d)*REG.coste;p.c*=d<0?1+d/p.v:1;if(d>0)p.c+=d;p.v+=d};
  if(freno!==car.freno){let k=freno/car.freno;car.freno=freno; // al quitarlo, el efectivo se reparte por igual entre todas
    const inv=E-car.efe;if(k>1&&inv>0)k=Math.min(k,1+Math.max(0,car.efe)/(1+REG.coste)/inv);
    for(const p of car.pos){const d=p.v*(k-1);if(Math.abs(d)>1e-9){mueve(p,d);op('freno',p,d)}}}
  for(const s of plan.vende){const p=car.pos.find(x=>x.s===s);if(!p)continue;car.efe+=p.v*(1-REG.coste);op('venta',p,p.v,{g:+((p.v/p.c-1)*100).toFixed(1),de:p.f});car.pos=car.pos.filter(x=>x!==p)}
  for(const p of car.pos)if(p.v>REG.tope*E*1.0000001&&(p.v-REG.tope*E)/E>=REG.minimo){const d=REG.tope*E-p.v;mueve(p,d);op('recorte',p,-d)}
  for(const {s,m} of plan.compra){if(!cotiza(s))continue;const v=Math.min(E*freno/(REG.porMotor*MOTORES.length),Math.max(0,car.efe)/(1+REG.coste));if(v<REG.minimo*E)continue;
    const p={s,n:(inf.get(s)||{}).n||s,k:(inf.get(s)||{}).k,m,f,v,c:v,u:f};car.efe-=v*(1+REG.coste);car.pos.push(p);op('compra',p,v)}
  return car}
/* Lleva la cartera hasta la sesión j: precios y letras del Tesoro. Lo que deja de cotizar pasa a efectivo */
function avanza(car,px,ses,j,letras){
  car.efe*=1+letras[j];
  for(const p of [...car.pos]){const a=px.get(p.s);if(!a)continue; // no ha llegado su precio: se queda con el último
    const u=ses.indexOf(p.u);if(a[j]!=null){if(u>=0&&a[u]!=null)p.v*=a[j]/a[u];p.u=ses[j]}
    else if(u>=0&&j-u>5){car.efe+=p.v*(1-REG.coste);car.ops.push({f:ses[j],t:'baja',s:p.s,n:p.n,m:p.m,i:+p.v.toFixed(2),g:+((p.v/p.c-1)*100).toFixed(1),de:p.f});car.pos=car.pos.filter(x=>x!==p)}}}

/* ---------- Descargas ---------- */
const espera=ms=>new Promise(r=>setTimeout(r,ms));
// La SEC pide identificar el programa y no pasar de 10 peticiones por segundo
const UA_SEC='BolsaPractica/1.0 (NaramSin24)',UA='Mozilla/5.0';
async function pide(u,ua,intentos=4){
  for(let i=0;i<intentos;i++){try{const r=await fetch(u,{headers:{'User-Agent':ua,Accept:'application/json'},signal:AbortSignal.timeout(60000)});
    if(r.ok)return{ok:1,j:await r.json()};if(r.status===404)return{ok:0,no:1};ultimo='HTTP '+r.status}catch(e){ultimo=e.message}
    await espera(2000*2**i)}
  return{ok:0}}
let turno=0,ultimo='',fallos=0;
async function sec(u){if(fallos>=12)return{ok:0}; // si falla doce veces seguidas, no se insiste esta noche
  const t=Math.max(Date.now(),turno);turno=t+170;await espera(t-Date.now());const x=await pide(u,UA_SEC,3);fallos=x.ok||x.no?0:fallos+1;return x}
const enParalelo=async(L,n,fn)=>{let k=0;await Promise.all(Array.from({length:n},async()=>{while(k<L.length)await fn(L[k++])}))};
const barras=async(s,forma=serie)=>{const x=await pide(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1d&range=2y&events=div%2Csplit`,UA),r=x.j&&x.j.chart&&x.j.chart.result&&x.j.chart.result[0];
  return r&&r.timestamp?forma(r):x.no?null:undefined}; // null: ya no existe; undefined: no ha llegado
const cierres=r=>new Map(r.timestamp.map((t,i)=>[iso(Math.floor((t+((r.meta&&r.meta.gmtoffset)||0))/86400)),r.indicators.quote[0].close[i]]).filter(x=>x[1]!=null));
/* Lista del S&P 500 (una clase de acciones por empresa) */
function miembros(csv){const [cab,...L]=csv.trim().split(/\r?\n/).map(l=>[...l.matchAll(/("([^"]*)"|[^,]*)(,|$)/g)].map(m=>m[2]??m[1])),c=n=>cab.indexOf(n),vistos=new Set(),o=[];
  for(const x of L){const s=x[c('Symbol')].replace('.','-'),k=+x[c('CIK')];if(['GOOG','FOX','NWS'].includes(s)||vistos.has(k)||!k)continue;vistos.add(k);o.push({s,n:x[c('Security')],sec:x[c('GICS Sector')],sub:x[c('GICS Sub-Industry')],k})}
  return o}
const V_CUENTAS=2; // al cambiar lo que se guarda de cada empresa, se vuelven a pedir todas
const LISTA='https://raw.githubusercontent.com/datasets/s-and-p-500-companies/main/data/constituents.csv';
// Empresas que cambiaron de matriz hace poco: sus cuentas del año anterior están en la antigua
const ANTES={2115436:[34088],2012383:[1364742],2041610:[813828],2005951:[1732845,1636023]};
const esFinanciera=sic=>sic>=6000&&sic<6300||sic>=6300&&sic<6412&&sic!==6324;

async function main(dir){
  const lee=(f,d)=>fs.existsSync(path.join(dir,f))?JSON.parse(fs.readFileSync(path.join(dir,f),'utf8')):d; // si está pero no se puede leer, se para: no hay que perder la cartera
  const antes=lee('motores.json',null),gd=lee('cuentas.json',{e:{},t:null,l:null});
  const spy=await barras('SPY'),irx=await barras('^IRX',cierres);if(!spy||spy.size<300)throw new Error('No llega SPY');
  const ses=[...spy.keys()],J=ses.length-1,hoy=ses[J],vSpy=ses.map(s=>spy.get(s));
  const E=antes||{v:1,fecha:null,carteras:null,curva:[],revs:[],pend:null};
  const nuevas=ses.filter(s=>E.fecha?s>E.fecha:s===hoy),j0=nuevas.length?ses.indexOf(nuevas[0]):J+1;
  // cierres de mes por revisar, también el de ayer si la bolsa cerró por sorpresa el último día
  const cambia=j=>j<J?ses[j+1].slice(0,7)!==ses[j].slice(0,7):finDeMes(ses[j]);
  const revisar=nuevas.length?ses.filter((s,j)=>j>=j0-1&&s>=REG.inicio&&cambia(j)&&!E.revs.some(r=>r.f===s)):[];
  // Miembros del índice
  let l=null;try{const r=await fetch(LISTA,{signal:AbortSignal.timeout(30000)});if(r.ok)l=miembros(await r.text())}catch(e){}
  if(!l||l.length<480){console.log('Sin lista nueva del índice: uso la última');l=gd.l;if(!l)throw new Error('No llega la lista del S&P 500')}gd.l=l;
  const inf=new Map(l.map(x=>[x.s,x]));
  // Cambios de símbolo de lo que hay en cartera
  const cars=E.carteras?Object.values(E.carteras):[];for(const c of cars)for(const p of c.pos)if(!inf.has(p.s)){const x=l.find(y=>y.k===p.k);if(x){p.s=x.s;p.n=x.n}}
  // Precios
  const px=new Map(),sin=[],pedir=[...new Set([...l.map(x=>x.s),...cars.flatMap(c=>c.pos.map(p=>p.s))])];
  await enParalelo(pedir,5,async s=>{const o=await barras(s);if(o)px.set(s,alinea(o,ses));else{sin.push(s);if(o===null)px.set(s,ses.map(()=>null))}});
  console.log('Precios',px.size,'sin precio',sin.join(' ')||'—');if(sin.length>l.length*0.05)throw new Error('Faltan demasiados precios');
  // Cuentas: todas los viernes, en cada revisión y la primera vez; el resto de días, solo las que falten
  const todas=!gd.t||gd.v!==V_CUENTAS||revisar.length>0||new Date(nDia(hoy)*864e5).getUTCDay()===5&&gd.t!==hoy,hechos=new Map();let mal=0;
  const fechas=[...new Set([...revisar,hoy])];
  const lista=l.filter(x=>todas||!gd.e[x.k]);
  await enParalelo(lista,4,async x=>{const e=gd.e[x.k]||{},r=[];
    for(const k of [x.k,...(ANTES[x.k]||[])]){const z=await sec(`https://data.sec.gov/api/xbrl/companyfacts/CIK${String(k).padStart(10,'0')}.json`);if(z.ok)r.push(z.j);else if(!z.no&&k===x.k)mal++}
    if(e.sic==null){const z=await sec(`https://data.sec.gov/submissions/CIK${String(x.k).padStart(10,'0')}.json`);if(z.ok)e.sic=+z.j.sic||0}
    const por={};for(const f of fechas)por[f]=r.length?cuentasSEC(r,f):null;
    const vale=f=>e.cu&&nDia(f)-e.cu.F<=200?e.cu:null;if(!r.length)for(const f of fechas)if(e.cu&&!e.cu.y)por[f]=vale(f);
    if(fechas.some(f=>!por[f])){const p2=Math.floor(Date.now()/1000),y=await pide(`https://query1.finance.yahoo.com/ws/fundamentals-timeseries/v1/finance/timeseries/${x.s}?type=${YAHOO}&period1=${p2-3*366*86400}&period2=${p2}`,UA,3);
      if(y.ok)for(const f of fechas)por[f]=por[f]||cuentasYahoo(y.j.timeseries&&y.j.timeseries.result,iso(nDia(f)+1))}
    for(const f of fechas)por[f]=por[f]||vale(f);
    hechos.set(x.k,por);e.cu=por[hoy]||e.cu||null;gd.e[x.k]=e});
  if(mal)console.log('La SEC no ha respondido para',mal,'empresas ('+ultimo+'): uso las cuentas guardadas o las de Yahoo');
  if(todas&&mal<lista.length*0.1){gd.t=hoy;gd.v=V_CUENTAS}
  const empresas=f=>l.map(x=>{const e=gd.e[x.k]||{},por=hechos.get(x.k);let cu=por?por[f]:e.cu;if(cu&&nDia(f)-cu.F>200)cu=null;return Object.assign({},x,{fin:e.sic?esFinanciera(e.sic):x.sec==='Financials',cu})});
  // Sesión a sesión desde la última vez
  let lt=3;const letras=ses.map(s=>{const v=lt/100/252;if(irx&&irx.has(s))lt=irx.get(s);return v}); // interés de las letras a 3 meses (^IRX)
  const sma=j=>j<199?null:vSpy.slice(j-199,j+1).reduce((a,b)=>a+b)/200;
  for(let j=Math.max(0,j0-1);j<=J;j++){const s=ses[j],nueva=j>=j0;
    if(nueva&&E.carteras)for(const c of Object.values(E.carteras))avanza(c,px,ses,j,letras);
    if(nueva&&E.pend&&s>E.pend.f){const P=E.pend,hay=x=>px.get(x)&&px.get(x)[j]!=null;if(!E.carteras)E.carteras={normal:{efe:REG.capital,freno:1,pos:[],ops:[]},freno:{efe:REG.capital,freno:1,pos:[],ops:[]}};
      for(const [n,c] of Object.entries(E.carteras))ejecutar(c,P[n],s,n==='freno'&&P.bajo?0.5:1,inf,hay);
      E.revs.find(r=>r.f===P.f).ej=s;E.pend=null}
    if(nueva&&E.carteras){E.ref=E.ref==null?REG.capital:E.ref*vSpy[j]/vSpy[j-1]; // el S&P 500 arranca el mismo día y con el mismo dinero
      E.curva.push([s,...['normal','freno'].map(n=>+total(E.carteras[n]).toFixed(2)),+E.ref.toFixed(2)])}
    if(revisar.includes(s)){const N=notas(empresas(s),px,j),bajo=vSpy[j]<=sma(j),c0={pos:[]},C=E.carteras||{normal:c0,freno:c0},sd=new Set(sin.filter(x=>!px.has(x))),pl=Object.fromEntries(Object.entries(C).map(([n,c])=>[n,decidir(c,N,inf,sd)]));
      if(N.T.length<l.length*0.85)throw new Error('Solo hay datos de '+N.T.length+' empresas: no se hace la revisión');
      E.pend=Object.assign({f:s,bajo},pl);E.revs.push({f:s,creada:hoy,para:sigue(s),bajo,normal:nombres(pl.normal,C.normal),freno:nombres(pl.freno,C.freno)})}}
  function nombres(p,c){return{vende:p.vende.map(s=>{const q=c.pos.find(x=>x.s===s);return[s,q.n,q.m,+((q.v/q.c-1)*100).toFixed(1)]}),compra:p.compra.map(({s,m})=>[s,inf.get(s).n,m])}}
  // S&P 500 con dividendos y dólares por euro, para comparar todos los sistemas en euros. Empieza unos días antes
  const eu=await cambio().catch(()=>null),W=E.mercado||(E.mercado=[]);
  if(eu)for(let j=W.length?ses.indexOf(W[W.length-1][0])+1:J-5;j<=J;j++){const fx=eu(ses[j]),u=W[W.length-1];if(!fx)break; // sin el cambio de un día, espera a tenerlo
    W.push([ses[j],u?+(u[1]*vSpy[j]/vSpy[ses.indexOf(u[0])]).toFixed(4):100,fx])}
  // Lista de hoy: lo que se compraría empezando de cero
  const N=notas(empresas(hoy),px,J),D=decidir({pos:[]},N,inf),red=(v,d)=>v==null?null:+v.toFixed(d);
  E.lista=Object.fromEntries(MOTORES.map(m=>[m,D.compra.filter(x=>x.m===m).map(({s})=>{const q=N[m].find(x=>x.s===s);return[s,inf.get(s).n,red(q.x*100,1)]})]));
  E.revs=E.revs.slice(-24);for(const c of Object.values(E.carteras||{})){c.ops=c.ops.slice(-600);c.efe=+c.efe.toFixed(4);c.pos.forEach(p=>{p.v=+p.v.toFixed(4);p.c=+p.c.toFixed(4)})}
  const med=sma(J),fin=E.pend?E.pend.f:[ultimaDelMes(sigue(hoy)),REG.inicio].sort()[1]; // próxima revisión, o la que espera a ejecutarse
  Object.assign(E,{fecha:hoy,total:l.length,datos:N.T.length,sp:{dist:+((vSpy[J]/med-1)*100).toFixed(1),bajo:vSpy[J]<=med},prox:{f:fin,para:sigue(fin)}});
  fs.mkdirSync(dir,{recursive:true});fs.writeFileSync(path.join(dir,'motores.json'),JSON.stringify(E));fs.writeFileSync(path.join(dir,'cuentas.json'),JSON.stringify(gd));
  console.log('Tres Motores al cierre del',hoy,'·',N.T.length,'de',l.length,'con datos ·',revisar.length?'revisión de '+revisar.join(', '):'sin revisión')}
if(require.main===module)main(process.argv[2]||'.').catch(e=>{console.error(e.message);process.exit(1)});
module.exports={REG,festivo,habil,sigue,finDeMes,ultimaDelMes,serie,alinea,puestos,notas,decidir,ejecutar,avanza,total,miembros,main};
