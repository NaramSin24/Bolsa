/* Cuenta de Sistema: propone comprar las señales de cada cierre en la apertura siguiente, y vender según las reglas de sistema.js. No hace nada sin tu permiso, que se da en la app
   (vista-permisos.js); el stop va incluido en el permiso de la compra. El dinero sin invertir está en un fondo del S&P 500. 10.000 € ficticios, con las comisiones de costes.js.
   La lleva la app con las señales y los precios que publica la tarea nocturna (scan/auto.js → senales.json) */
const MotorSis=(()=>{
const enNode=typeof module!=='undefined',S=enNode?require('./sistema.js'):{SIS0,dia,finSemana,stopValido,sesion},IB=enNode?require('./costes.js'):IBKR,P=enNode?require('./permiso.js'):PERM;
const CAP=10000,RET=0.19,SLIP=0.0005,SIN=5; // retención de dividendos, deslizamiento y sesiones sin cotizar antes de darla por perdida
/* v: importe en euros; q: acciones; eur: dólares por euro. La comisión y el cambio de divisa */
const comision=(v,q,eur)=>+(IB.eeuu(v*eur,q)/eur).toFixed(2),gasto=(v,q,eur)=>comision(v,q,eur)+v*IB.cambio;
const FONDO=0.0027,ordenF=IB.fondoEUR; // fondo cotizado en euros: gastos e impuestos sobre sus dividendos, al año, y lo que cuesta cada orden
/* ini: fecha del cierre desde el que cuenta; sin ella, el primero que haya publicado */
const nueva=(ini='')=>({v:3,ini,fecha:null,eur:null,efe:CAP,fondo:null,pos:[],pend:[],prop:null,ops:[],curva:[],sen:[]});
const r2=v=>+v.toFixed(2),r4=v=>+v.toFixed(4);
const iso=n=>new Date(n*864e5).toISOString().slice(0,10),nd=f=>Math.round(Date.parse(f)/864e5),semanaDe=n=>Math.floor((n+3)/7);
const valor=(E,eur)=>E.efe+E.pos.reduce((s,p)=>s+p.q*p.u/eur,0);
/* Mover v euros entre el fondo y las acciones también cuesta */
const mueve=(E,v)=>{if(!E.fondo)return 0;const x=ordenF(v);E.fondo.c+=x;return x};
function vende(E,p,px,f,eur,motivo){px=r4(px*(1-SLIP));const v=p.q*px/eur,neto=v-gasto(v,p.q,eur);E.efe+=neto-mueve(E,v);E.pos=E.pos.filter(x=>x!==p);
  const g=neto+p.div-p.eur;E.ops.push({f,t:'v',s:p.s,n:p.n,q:p.q,p:px,e:r2(v),m:motivo,ent:p.f,g:r2(g),r:r2(g/p.riesgo),pc:+((px/p.px-1)*100).toFixed(1)})}
/* La sesión f. x: {f, para: la sesión siguiente, eur: dólares por euro, al: S&P 500 sobre su media de 200 al cierre, sen: señales del cierre, por orden}.
   velas(s) → {bs,i}: velas hasta f e índice de la de f; null si ese día no cotizó. div(s) → dividendo por acción con esa fecha.
   sp: fondo del S&P 500, {a: cierre anterior, o: apertura, c: cierre, div: dividendo} */
function sesionCuenta(E,x,velas,div,sp,c=S.SIS0){
  const {f,eur,sen}=x,sig=nd(x.para),crece=k=>{const a=E.efe;E.efe*=k;E.fondo.g+=E.efe-a};
  if(E.fondo)crece((sp.o+sp.div)/sp.a*E.eur/eur*(1-FONDO/252));
  const dicho=(t,s)=>((E.prop?E.prop.lista:[]).find(y=>y.t===t&&y.s===s)||{}).r,POR={no:'dijiste que no',tarde:'no se te pudo preguntar a tiempo'},sin=r=>POR[r]||'sin tu permiso',mal=[];
  for(const p of E.pos){const x=velas(p.s);if(!x)continue;
    if(p.uf){const j=x.bs.findIndex(b=>S.dia(b)===nd(p.uf)),k=j>=0?x.bs[j].c/p.u:1; // si ha habido desdoblamiento, Yahoo ya ha cambiado los precios anteriores
      if(Math.abs(k-1)>0.02){p.px*=k;p.stop=r4(p.stop*k);p.u*=k;p.q=r4(p.q/k)}}
    const y=div(p.s);if(y&&p.f<f){const e=p.q*y/eur*(1-RET);E.efe+=e;p.div+=e;E.ops.push({f,t:'d',s:p.s,n:p.n,q:p.q,p:y,e:r2(e)})}}
  // ventas propuestas en el cierre anterior. Si dijiste que no, la conserva hasta que otra semana acabe mal; si no contestaste, se vuelve a preguntar
  for(const p of [...E.pos]){if(!p.salir)continue;const x=velas(p.s),y=dicho('v',p.s);
    if(y==='si'){if(x)vende(E,p,x.bs[x.i].o,f,eur,p.salir);else mal.push([p.s,'no cotizó','v'])}else{mal.push([p.s,sin(y),'v']);if(y==='no')p.salir=null}}
  // compras propuestas en el cierre anterior
  for(const o of E.pend){const x=velas(o.s),b=x&&x.bs[x.i],no=r=>mal.push([o.s,r,'c']),y=dicho('c',o.s);if(y!=='si'){no(sin(y));continue}if(!b){no('no cotizó');continue}
    const u=x.bs.findLast(z=>S.dia(z)<=nd(E.fecha)),k=u?u.c/o.p:1;if(Math.abs(k-1)>0.02){o.piv*=k;o.st=r4(o.st*k);o.q=Math.floor(o.q/k)} // otro desdoblamiento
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
  if(!E.fondo){const x=ordenF(E.efe);E.efe-=x;E.fondo={desde:f,g:0,c:x}} // el dinero entra en el fondo al cierre del primer día
  const eq=valor(E,eur);E.curva.push([f,r2(eq)]);E.fecha=f;E.eur=+eur.toFixed(5);
  // propuestas para la próxima apertura
  const salen=E.pos.filter(p=>p.salir),tiene=new Set(E.pos.map(p=>p.s)),vendida=s=>E.ops.some(o=>o.t==='v'&&o.s===s&&semanaDe(nd(o.f))===semanaDe(sig));
  let huecos=c.maxPos-E.pos.length+salen.length,caja=E.efe+salen.reduce((s,p)=>s+p.q*p.u/eur*0.99,0);E.pend=[];const nota=[];
  for(const s of sen){let r=null;const pu=s.p/eur,du=(s.p-s.stop)/eur;
    if(!x.al)r='mercado defensivo';else if(tiene.has(s.s))r='ya en cartera';else if(vendida(s.s))r='vendida esta semana';else if(huecos<1)r='sin hueco';else if(!(du>0))r='cerró bajo el stop';
    else{const lim=Math.min(Math.floor(eq*c.riesgo/100/du),Math.floor(eq*c.maxPeso/100/pu)),vale=k=>k*pu+gasto(k*pu,k,eur)+(E.fondo?ordenF(k*pu):0);let q=lim;if(q>0&&vale(q)>caja)q=Math.max(0,Math.floor(q*caja/vale(q)*0.999));
      if(lim<1)r='una acción ya pesa demasiado';else if(q<1||q<lim/2)r='sin efectivo';else{huecos--;caja-=vale(q);E.pend.push({s:s.s,n:s.n,piv:s.pivr,st:s.stop,p:s.p,q})}}
    nota.push([s.s,r])}
  const lista=[...salen.map(p=>({t:'v',s:p.s,n:p.n,q:p.q,e:r2(p.q*p.u/eur),m:p.salir,pc:+((p.u/p.px-1)*100).toFixed(1)})),...E.pend.map((o,i)=>({t:'c',s:o.s,n:o.n,q:o.q,e:r2(o.q*o.p/eur),st:o.st,rg:r2(o.q*(o.p-o.st)/eur),dep:i>=c.maxPos-E.pos.length?1:0}))]; // dep: solo cabe si también se vende
  E.prop=lista.length?{f,para:x.para,lim:P.apertura(x.para),lista}:null;
  return{f,alcista:!!x.al,sen:nota}}
/* Pone la cuenta E al día con los cierres publicados en j (senales.json). La respuesta a cada propuesta está en E.prop.lista[].r: 'si' o 'no'; 'tarde' si la bolsa abrió antes de poder preguntar.
   todo: autorizarlo todo, para saber qué haría; c: otras reglas. Devuelve cuántas sesiones ha hecho */
function alDia(E,j,{ahora=Date.now(),todo=false,c}={}){
  const D=j.dias,H={},hist=s=>{if(!(s in H)){const v=j.v[s];H[s]=null;if(v){const bs=[];for(let i=0;i<v.b.length;i+=5)bs.push({t:v.b[i]*86400,gmt:0,o:v.b[i+1],h:v.b[i+2],l:v.b[i+3],c:v.b[i+4]});H[s]={bs,div:new Map(v.div)}}}return H[s]};let n=0;
  for(const [k,x] of D.entries()){
    if(E.fecha?x.f<=E.fecha:x.f<E.ini)continue;
    const falta=E.pos.find(p=>!j.v[p.s]);if(falta)throw new Error('Faltan los precios de '+falta.s); // no hay que darla por perdida
    const a=(E.fecha&&D.findLast(y=>y.f<=E.fecha))||D[k-1]||x,d=nd(x.f),velas=s=>{const h=hist(s);if(!h)return null;const i=h.bs.findIndex(b=>S.dia(b)===d);return i<0?null:{bs:h.bs.slice(0,i+1),i}};
    if(todo&&E.prop)E.prop.lista.forEach(y=>y.r='si');
    const y=sesionCuenta(E,x,velas,s=>hist(s)&&hist(s).div.get(d),{a:a.c,o:x.o,c:x.c,div:D.reduce((s,z)=>z.f>a.f&&z.f<=x.f?s+z.div:s,0)},c);n++;
    E.sen=[...E.sen,y].slice(-10);if(E.prop&&E.prop.lim<=ahora)E.prop.lista.forEach(y=>y.r='tarde')}
  if(n){E.ops=E.ops.slice(-600);E.efe=r4(E.efe);E.fondo.g=r4(E.fondo.g);E.fondo.c=r4(E.fondo.c);E.pos.forEach(p=>{p.px=r4(p.px);p.u=r4(p.u);p.div=r4(p.div)})}
  return n}
return{nueva,alDia,valor,comision,gasto,CAP,iso,nd}})();
if(typeof module!=='undefined')module.exports=MotorSis;
