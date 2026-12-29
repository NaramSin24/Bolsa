/* El dinero sin invertir de Método está en un fondo del S&P 500, como el de Sistema (que lo lleva motor-sistema.js).
   Sigue la serie diaria de motores.json: [fecha, S&P 500 con dividendos, dólares por euro] */
const FONDO_ANUAL=0.0027,ordenF=IBKR.fondoEUR; // gastos e impuestos sobre sus dividendos, al año, y lo que cuesta cada orden
const serieF=()=>(mot&&mot.mercado)||[];
/* Fecha del último cierre de Nueva York antes del instante t */
const cierreAntes=t=>{const n=new Date(t).toLocaleString('sv-SE',{timeZone:'America/New_York'});return new Date(Date.parse(n.slice(0,10))-(+n.slice(11,13)<16?864e5:0)).toISOString().slice(0,10)};
/* Lo que crece el fondo, en euros, del cierre a al cierre b */
function creceF(a,b){let i=-1,j=-1;const M=serieF();M.forEach((x,k)=>{if(x[0]<=a)i=k;if(x[0]<=b)j=k});if(i<0||j<=i)return 1;const v=x=>x[1]/x[2];return v(M[j])/v(M[i])*(1-FONDO_ANUAL/252)**(j-i)}
/* Pone al día el fondo de Método con los cierres que hayan llegado. El dinero entra en el primer cierre después de estrenarlo */
function ponFondo(){
  const M=serieF();if(!NCTA[CTA_MOD]||!M.length)return;const u=M[M.length-1][0],K=cta(CTA_MOD);
  if(!K.fondo){const c=ordenF(K.cash);K.cash-=c;K.fondo={f:null,t:Date.now(),g:0,c}}
  const F=K.fondo;if(!F.f){const x=M.find(x=>x[0]>cierreAntes(F.t));if(!x)return;F.ini=F.f=x[0]}
  if(F.f<u){const a=K.cash;K.cash*=creceF(F.f,u);F.g+=K.cash-a;F.f=u}}
/* Cuánto ha crecido ya el fondo desde el instante t: las órdenes se ejecutan con fecha pasada si la app estaba cerrada */
const crecidoDesde=(K,t)=>{const F=K.fondo;if(!F||!F.f)return 1;const a=cierreAntes(t);return creceF(a<F.ini?F.ini:a,F.f)};
/* Suma (o resta) neto a la caja con fecha t. v: importe de la orden, si obliga a mover el fondo */
function mueveCaja(K,neto,t,v){
  if(!K.fondo){K.cash+=neto;return}
  const g=crecidoDesde(K,t),c=v?ordenF(v):0;K.cash+=neto*g-c;K.fondo.g+=neto*(g-1);K.fondo.c+=c}
