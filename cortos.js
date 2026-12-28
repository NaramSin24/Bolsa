/* Método «Cortos CFD» (O'Neil + Weinstein, normas CNMV). Independiente del sistema en largo. */
const Sx=typeof module!=='undefined'?require('./sistema.js'):{dia,mediaC,volMedio,finSemana};
const CORTO0={riesgo:0.75,maxPos:4,maxPeso:15,margen:20,vol:40,stopMax:8,breakEven:10,objetivo:20,base:35,stopBase:10,persecucion:5,subida:50,coste:3,capital:10000,precioMin:10,volMin:1e6};
/* ¿Antiguo líder en fase bajista? */
function contextoCorto(bs,i,c=CORTO0){
  if(i<220)return false;let hi=i;for(let j=Math.max(0,i-377);j<=i;j++)if(bs[j].h>bs[hi].h)hi=j;
  let lo=bs[hi].l;for(let j=Math.max(0,hi-252);j<hi;j++)lo=Math.min(lo,bs[j].l);
  const m150=Sx.mediaC(bs,i,150),vm=Sx.volMedio(bs,i);
  return bs[hi].h/lo-1>=c.subida/100&&i-hi>=40&&bs[i].c<m150&&m150<Sx.mediaC(bs,i-20,150)&&Sx.mediaC(bs,i,50)<Sx.mediaC(bs,i,200)&&vm>=c.volMin&&bs[i].c>=c.precioMin}
/* Señal al cierre: pierde la media de 50 o el soporte, con volumen */
function senalCorto(bs,i,c=CORTO0){
  if(!contextoCorto(bs,i,c)||!(bs[i].v>=Sx.volMedio(bs,i)*(1+c.vol/100)))return null;
  let sup=Infinity;for(let j=i-c.base;j<i;j++)sup=Math.min(sup,bs[j].l);
  let stop=0;for(let j=i-c.stopBase+1;j<=i;j++)stop=Math.max(stop,bs[j].h);
  if(bs[i-1].c>=Sx.mediaC(bs,i-1,50)&&bs[i].c<Sx.mediaC(bs,i,50))return{tipo:'pierde la media de 50',stop};
  if(bs[i-1].c>=sup&&bs[i].c<sup)return{tipo:'rompe el soporte',stop};
  return null}
const stopCortoValido=(px,stop,c=CORTO0)=>stop>px&&stop<=px*(1+c.stopMax/100);
/* Una sesión de un corto abierto {px,stop,i,salir}: devuelve {px,motivo} si hay que recomprar */
function sesionCorto(p,bs,i,alcista,c=CORTO0){
  const b=bs[i];
  if(i>p.i&&p.salir)return{px:b.o,motivo:p.salir};
  if(b.h>=p.stop)return{px:i>p.i?Math.max(b.o,p.stop):p.stop,motivo:p.stop<=p.px?'break-even':'stop'};
  const obj=p.px*(1-c.objetivo/100);
  if(b.l<=obj)return{px:i>p.i?Math.min(b.o,obj):obj,motivo:'objetivo'};
  if(b.l<=p.px*(1-c.breakEven/100)){p.arriba=true;p.stop=Math.min(p.stop,p.px)}
  const m=Sx.mediaC(bs,i,50);
  p.salir=alcista?'el mercado vuelve a ser alcista':p.arriba&&Sx.finSemana(bs,i)&&b.c>m?'cierre semanal sobre MM50':null;
  return null}
/* Financiación y préstamo del CFD, en la divisa de la posición */
const costeNoche=(nocional,dias,c=CORTO0)=>nocional*c.coste/100*dias/360;
/* valores:[{sym,bs,porEuro,fx}], regimen: Map(día -> alcista) */
function probarCortos(valores,regimen,o,c=CORTO0){
  const slip=o.slip/100;let caja=o.capital,pico=o.capital,dd=0;const pos=new Map(),ops=[];
  for(const v of valores){v.idx=new Map(v.bs.map((b,i)=>[Sx.dia(b),i]))}
  const dias=[...new Set(valores.flatMap(v=>v.bs.map(Sx.dia)))].sort((a,b)=>a-b).filter(d=>d>=o.desde);
  const gasto=(v,q,px)=>{const e=q*px/v.porEuro;return o.comision(e,v.sym,q,v.porEuro)+e*v.fx};
  const flot=()=>[...pos].reduce((s,[,p])=>s+p.q*(p.px-p.ult)/p.v.porEuro,0);
  const cerrar=(p,px,d,motivo)=>{px*=1+slip;const bruto=p.q*(p.px-px)/p.v.porEuro,g=gasto(p.v,p.q,px)+costeNoche(p.q*p.px/p.v.porEuro,d-p.dia,c);
    caja+=bruto-g;const pl=bruto-g-p.gEnt;ops.push({sym:p.v.sym,ent:p.dia,sal:d,pl,r:pl/p.riesgo,motivo});pos.delete(p.v.sym)};
  let ayer=null,alcista=true;
  for(const d of dias){
    if(ayer!=null&&regimen.has(ayer))alcista=regimen.get(ayer);
    const eq=caja+flot(),nuevos=[];
    for(const v of valores){const i=v.idx.get(d);if(i==null)continue;const b=v.bs[i],p=pos.get(v.sym);
      if(p){const hoy=regimen.has(d)?regimen.get(d):alcista,x=sesionCorto(p,v.bs,i,hoy,c);if(x)cerrar(p,x.px,d,x.motivo);else p.ult=b.c;continue}
      if(alcista||i<221)continue;const s=senalCorto(v.bs,i-1,c);
      if(s&&b.o>=v.bs[i-1].c*(1-c.persecucion/100))nuevos.push({v,i,b,s,fuerza:v.bs[i-1].c/v.bs[i-127].c})}
    nuevos.sort((a,b)=>a.fuerza-b.fuerza);
    for(const {v,i,b,s} of nuevos){if(pos.size>=c.maxPos)break;const px=b.o*(1-slip);if(!stopCortoValido(px,s.stop,c))continue;
      const du=(s.stop-px)/v.porEuro,q=Math.floor(Math.min(eq*c.riesgo/100/du,eq*c.maxPeso/100/(px/v.porEuro)));if(q<1)continue;
      const gEnt=gasto(v,q,px);caja-=gEnt;const p={v,q,px,stop:s.stop,i,dia:d,gEnt,riesgo:q*du,ult:b.c,salir:null};pos.set(v.sym,p);
      const x=sesionCorto(p,v.bs,i,regimen.get(d)||false,c);if(x)cerrar(p,x.px,d,x.motivo)}
    const e=caja+flot();pico=Math.max(pico,e);dd=Math.min(dd,(e-pico)*100/pico);ayer=d}
  const gan=ops.filter(x=>x.pl>0),sm=a=>a.reduce((s,x)=>s+x.pl,0),per=ops.filter(x=>x.pl<=0);
  return{ops,abiertas:pos.size,rent:(caja+flot()-o.capital)*100/o.capital,dd,ganadoras:gan.length,
    r:ops.length?ops.reduce((s,x)=>s+x.r,0)/ops.length:0,factor:sm(per)?sm(gan)/Math.abs(sm(per)):null}}
if(typeof module!=='undefined')module.exports={CORTO0,contextoCorto,senalCorto,stopCortoValido,sesionCorto,costeNoche,probarCortos};
