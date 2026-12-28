/* Sistema CANSLIM-Momentum unificado: ruptura confirmada al cierre, entrada al día siguiente, sin objetivo fijo. */
const SIS0={riesgo:0.75,maxPos:6,maxPeso:15,offset:0.1,persecucion:5,volumen:40,stopMax:8,breakEven:15,objetivo:0,lider:40,base:35,asa:10};
const dia=b=>Math.floor((b.t+(b.gmt||0))/86400);
const semana=b=>Math.floor((dia(b)+3)/7);
const finSemana=(bs,i)=>i+1<bs.length?semana(bs[i+1])!==semana(bs[i]):new Date(dia(bs[i])*864e5).getUTCDay()===5;
const mediaC=(bs,i,n)=>{if(i<n-1)return null;let s=0;for(let j=i-n+1;j<=i;j++)s+=bs[j].c;return s/n};
const volMedio=(bs,i,n=50)=>{if(i<n)return null;let s=0;for(let j=i-n;j<i;j++)s+=bs[j].v;return s/n};
/* Momentum Clenow: pendiente exponencial de 90 días anualizada x R², sobre MM100 y sin saltos > 15 % */
function momento(bs,i){
  if(i<99)return null;const n=90,y=[];for(let j=i-n+1;j<=i;j++)y.push(Math.log(bs[j].c));
  const xm=(n-1)/2,ym=y.reduce((s,v)=>s+v,0)/n;let sxy=0,sxx=0,syy=0;
  y.forEach((v,k)=>{sxy+=(k-xm)*(v-ym);sxx+=(k-xm)**2;syy+=(v-ym)**2});
  const b=sxy/sxx,r2=syy?sxy*sxy/(sxx*syy):0,score=(Math.exp(b*250)-1)*100*r2;
  let salto=0;for(let j=i-n+1;j<=i;j++)salto=Math.max(salto,Math.abs(bs[j].c/bs[j-1].c-1));
  return{score,r2,sobre100:bs[i].c>mediaC(bs,i,100),salto:salto*100,apto:score>0&&bs[i].c>mediaC(bs,i,100)&&salto<=0.15}}
const pivote=(bs,i,n)=>{let m=0;for(let j=Math.max(0,i-n);j<i;j++)m=Math.max(m,bs[j].h);return m};
const stopValido=(entrada,stop,c)=>stop<entrada&&stop>=entrada*(1-c.stopMax/100);
/* Señal al cierre de la sesión i: cruza el pivote con volumen */
function rupturaConfirmada(bs,i,piv,c){const v=volMedio(bs,i);return i>0&&!!v&&bs[i-1].c<piv&&bs[i].c>piv*(1+c.offset/100)&&bs[i].v>=v*(1+c.volumen/100)}
/* Cierre de una sesión ya terminada: actualiza el estado p {px,stop,i,lider,arriba} y devuelve motivo de venta para la apertura siguiente */
function cierreSesion(p,bs,i,c){
  const b=bs[i];if(b.h>=p.px*(1+c.breakEven/100)){p.arriba=true;p.stop=Math.max(p.stop,p.px)}
  if((p.lider||p.arriba)&&finSemana(bs,i)){const m=mediaC(bs,i,50);if(m!=null&&b.c<m)return'cierre semanal bajo MM50'}
  return null}
/* Una sesión de una posición abierta: devuelve {px,motivo} si hay que vender */
function sesion(p,bs,i,c){
  const b=bs[i];
  if(i>p.i&&p.salir)return{px:b.o,motivo:p.salir};
  if(b.l<=p.stop)return{px:i>p.i?Math.min(b.o,p.stop):p.stop,motivo:p.stop>=p.px?'break-even':'stop'};
  const obj=p.px*(1+c.objetivo/100);
  if(c.objetivo>0&&i>p.i&&!p.lider&&b.h>=obj){if(i-p.i>c.lider)return{px:Math.max(b.o,obj),motivo:'objetivo'};p.lider=true}
  p.salir=cierreSesion(p,bs,i,c);return null}
/* Prueba de cartera. valores:[{sym,bs,porEuro,fx,itf}], regimen: Map(día -> alcista) */
function probarSistema(valores,regimen,o){
  const c=o.cfg,slip=o.slip/100;let caja=o.capital,pico=o.capital,dd=0;const pos=new Map(),ops=[],bloqueo=new Map();
  for(const v of valores){v.idx=new Map(v.bs.map((b,i)=>[dia(b),i]));v.ultimo=0}
  const dias=[...new Set(valores.flatMap(v=>v.bs.map(dia)))].sort((a,b)=>a-b).filter(d=>d>=o.desde);
  const gasto=(v,q,px)=>{const eur=q*px/v.porEuro;return o.comision(eur,v.sym,q,v.porEuro)+eur*(v.fx+v.itf)};
  const vender=(v,p,px,d,motivo)=>{const neto=p.q*px/v.porEuro-gasto(v,p.q,px);caja+=neto;const pl=neto-p.coste;
    ops.push({sym:v.sym,ent:p.dia,sal:d,pl,r:pl/p.riesgo,pct:pl*100/p.coste,motivo});pos.delete(v.sym);bloqueo.set(v.sym,Math.floor((d+3)/7))};
  let ayer=null,alcista=false;
  const capital=()=>caja+[...pos].reduce((s,[,p])=>s+p.q*p.v.ultimo/p.v.porEuro,0);
  for(const d of dias){
    if(ayer!=null&&regimen.has(ayer))alcista=regimen.get(ayer);
    const eq=capital(),cand=[];
    for(const v of valores){const i=v.idx.get(d);if(i==null)continue;const b=v.bs[i];let p=pos.get(v.sym);
      if(p){const x=sesion(p,v.bs,i,c);if(x)vender(v,p,x.px*(1-slip),d,x.motivo);else v.ultimo=b.c;continue}
      v.ultimo=b.c;
      if(!alcista||i<100||bloqueo.get(v.sym)===semana(b))continue;
      const j=i-1,m=momento(v.bs,j-1);if(!m||!m.apto)continue;
      const piv=pivote(v.bs,j,c.base);
      if(rupturaConfirmada(v.bs,j,piv,c)&&b.o<=piv*(1+c.persecucion/100))cand.push({v,i,b,m})}
    cand.sort((a,b)=>b.m.score-a.m.score);
    for(const {v,i,b} of cand){if(pos.size>=c.maxPos)break;
      const px=b.o*(1+slip);let mn=Infinity;for(let j=i-c.asa;j<i;j++)mn=Math.min(mn,v.bs[j].l);
      if(!stopValido(px,mn,c))continue;const stop=mn,du=(px-stop)/v.porEuro;
      let q=Math.floor(eq*c.riesgo/100/du);const objetivo=q;q=Math.min(q,Math.floor(eq*c.maxPeso/100/(px/v.porEuro)));
      const limPeso=q;while(q>0&&q*px/v.porEuro+gasto(v,q,px)>caja)q--;
      if(q<1||q<Math.min(limPeso,objetivo)*0.5)continue;
      const coste=q*px/v.porEuro+gasto(v,q,px);caja-=coste;
      const p={v,q,px,stop,i,dia:d,coste,riesgo:q*du,lider:false,arriba:false,salir:null};pos.set(v.sym,p);v.ultimo=b.c;
      const x=sesion(p,v.bs,i,c);if(x)vender(v,p,x.px*(1-slip),d,x.motivo)}
    const e=capital();pico=Math.max(pico,e);dd=Math.min(dd,(e-pico)*100/pico);ayer=d}
  const gan=ops.filter(x=>x.pl>0),per=ops.filter(x=>x.pl<=0),sm=a=>a.reduce((s,x)=>s+x.pl,0);
  let racha=0,peor=0;for(const x of ops){racha=x.pl<=0?racha+1:0;peor=Math.max(peor,racha)}
  return{ops,abiertas:pos.size,rent:(capital()-o.capital)*100/o.capital,dd,peor,ganadoras:gan.length,
    r:ops.length?ops.reduce((s,x)=>s+x.r,0)/ops.length:0,factor:sm(per)?sm(gan)/Math.abs(sm(per)):null}}
if(typeof module!=='undefined')module.exports={SIS0,dia,mediaC,volMedio,momento,pivote,stopValido,rupturaConfirmada,cierreSesion,sesion,probarSistema,finSemana};
