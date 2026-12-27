/* Métodos y prueba con el pasado. Motor puro (sin pantalla) + vista. */
const METODO0={id:'m_ruptura',nombre:'Ruptura con soporte',entrada:'ruptura',n:20,tendencia:true,stopTipo:'soporte',stopN:20,stopV:3,objetivo:0,salidaMedia:50,maxDias:0,riesgo:2};
const ENTRADAS={ruptura:'Ruptura: cierra sobre el máximo de N días',media:'Recupera la media de N días',rsi:'RSI 14 vuelve a subir de 30'};

/* bs: velas diarias {t,o,h,l,c}. coste(valor) devuelve los gastos de una operación en la divisa del valor.
   La señal se mira al cierre y se entra en la apertura siguiente. Si una vela toca stop y objetivo, cuenta el stop. */
function probar(bs,m,o){
  const cs=bs.map(b=>b.c),n=Math.max(2,Math.round(m.n)||20),sn=Math.max(2,Math.round(m.stopN)||20);
  const media=(i,k)=>{if(i<k-1)return null;let s=0;for(let j=i-k+1;j<=i;j++)s+=cs[j];return s/k};
  const rs=m.entrada==='rsi'?rsi(cs):null;
  const senal=i=>{
    if(m.tendencia){const s=media(i,200);if(s==null||cs[i]<=s)return false}
    if(m.entrada==='ruptura'){let mx=0;for(let j=i-n;j<i;j++)mx=Math.max(mx,bs[j].h);return cs[i]>mx}
    if(m.entrada==='media'){const a=media(i-1,n),b=media(i,n);return a!=null&&cs[i-1]<=a&&cs[i]>b}
    return rs[i-1]!=null&&rs[i-1]<30&&rs[i]>=30};
  const slip=o.slip/100,ini=Math.max(n,sn,15,m.tendencia?200:0,m.salidaMedia||0,o.desde||0);
  let caja=o.capital,p=null,pico=o.capital,dd=0;const ops=[];
  const cerrar=(i,px,motivo)=>{const v=p.q*px,g=o.coste(v);caja+=v-g;const pl=v-g-p.coste;
    ops.push({ent:bs[p.i].t,sal:bs[i].t,pe:p.px,ps:px,pl,r:p.riesgo>0?pl/p.riesgo:0,pct:pl*100/p.coste,dias:i-p.i,motivo});p=null};
  for(let i=ini+1;i<bs.length;i++){const b=bs[i];
    if(!p&&senal(i-1)){
      const px=b.o*(1+slip);let stop;
      if(m.stopTipo==='pct')stop=px*(1-m.stopV/100);
      else{let mn=Infinity;for(let j=i-sn;j<i;j++)mn=Math.min(mn,bs[j].l);stop=mn*(1-m.stopV/100)}
      const d=px-stop;if(d>0){
        let q=Math.min(caja*m.riesgo/100/d,caja/px);q=o.frac?q:Math.floor(q);
        while(q>0&&q*px+o.coste(q*px)>caja)q=o.frac?q*0.995:q-1;
        if(q>0){const c=q*px+o.coste(q*px);caja-=c;p={i,px,q,stop,coste:c,riesgo:q*d,obj:m.objetivo>0?px+m.objetivo*d:null}}}}
    if(p){
      if(b.l<=p.stop)cerrar(i,Math.min(b.o,p.stop)*(1-slip),'stop');
      else if(p.obj&&b.h>=p.obj)cerrar(i,Math.max(b.o,p.obj),'objetivo');
      else if(m.maxDias>0&&i-p.i>=m.maxDias)cerrar(i,b.c*(1-slip),'plazo');
      else if(m.salidaMedia>0&&i+1<bs.length){const s=media(i,m.salidaMedia);
        if(s!=null&&b.c<s){const sig=bs[i+1];cerrar(i+1,sig.o*(1-slip),'media');i++;}}}
    const bi=bs[i],eq=caja+(p?p.q*bi.c:0);pico=Math.max(pico,eq);dd=Math.min(dd,(eq-pico)*100/pico)}
  const fin=caja+(p?p.q*cs[cs.length-1]:0);
  const gan=ops.filter(x=>x.pl>0),per=ops.filter(x=>x.pl<=0),suma=a=>a.reduce((s,x)=>s+x.pl,0);
  let racha=0,peor=0;for(const x of ops){racha=x.pl<=0?racha+1:0;peor=Math.max(peor,racha)}
  const t0=bs[Math.min(ini+1,bs.length-1)];
  return{ops,abierta:!!p,rent:(fin-o.capital)*100/o.capital,dd,peor,ganadoras:gan.length,
    mediaG:gan.length?gan.reduce((s,x)=>s+x.pct,0)/gan.length:0,mediaP:per.length?per.reduce((s,x)=>s+x.pct,0)/per.length:0,
    r:ops.length?ops.reduce((s,x)=>s+x.r,0)/ops.length:0,factor:suma(per)?suma(gan)/Math.abs(suma(per)):null,
    mantener:t0?(cs[cs.length-1]/t0.o-1)*100:0,desde:t0?t0.t:0}}
if(typeof module!=='undefined')module.exports={probar,METODO0};
