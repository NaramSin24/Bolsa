/* Cuenta de Sistema. La lleva la app con motor-sistema.js: cada noche llegan las señales y los precios (scan/auto.js → senales.json) y se hace lo que hayas autorizado en vista-permisos.js.
   Se guarda en S.auto, con lo demás; aquí se enseña como una cuenta más, de solo lectura */
const AUTO_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/senales.json';
let aut=null,autT=0,autK=null,autM=[],autBaja=null,autMal=''; // aut: S.auto, si ya ha pasado por algún cierre
const cuentaAuto=()=>autK||(autK={cash:CAP_SIS,depositos:CAP_SIS,pos:{},hist:[],inicio:Date.now(),fija:true,dia:0});
/* Pasa S.auto a la forma de las demás cuentas. Las posiciones llevan .r (dólares por euro) y valen lo del último cierre */
function leeAuto(){
  const j=S.auto;aut=j&&j.curva.length?j:null;autT=0;autK=null;autM=[];if(!aut)return;
  const t=f=>Date.parse(f+'T15:00:00Z'),C=j.curva,u=C[C.length-1],a=C[C.length-2];
  autK={cash:j.efe,depositos:CAP_SIS,pos:{},hist:C.map(([d,v])=>({d,v,dep:CAP_SIS})),inicio:t(C[0][0]),fija:true,dia:a?u[1]-a[1]:0,fondo:j.fondo||null};
  for(const p of j.pos)autK.pos[p.s]={sym:p.s,nombre:p.n,mon:'USD',desde:t(p.f),ult:p.u,r:j.eur,stop:p.stop,lotes:[{met:'sistema',q:p.q,p:p.px,eur:p.eur,t:t(p.f)}]};
  autM=j.ops.map((o,i)=>{const b={id:'a'+i,cta:'auto',t:t(o.f),sym:o.s,nombre:o.n,mon:'USD',q:o.q,p:o.p,r:j.eur,eur:o.e,itf:0};
    if(o.t==='d')return Object.assign(b,{tipo:'div',bruto:+(o.e/0.81).toFixed(2),nota:'Dividendo neto (retención 19 %)'});
    return Object.assign(b,{tipo:o.t==='c'?'compra':'venta',com:+(IBKR.eeuu(o.q*o.p,o.q)*o.e/(o.q*o.p)).toFixed(2),fxc:+(o.e*IBKR.cambio).toFixed(2),pl:o.t==='v'?o.g:null,nota:o.t==='v'?o.m:''})})}
/* Trae los cierres que falten y pone la cuenta al día. Empieza el mismo día que la clasificación. ya: sin esperar cinco minutos desde la última vez, lo que tarda GitHub en renovar los datos */
const cargarAuto=ya=>autBaja||(!ya&&aut&&Date.now()-autT<5*6e4?Promise.resolve(aut):autBaja=traeAuto().finally(()=>autBaja=null));
async function traeAuto(){
  let j=null;try{const r=await fetch(AUTO_URL+'?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);j=await r.json()}catch(e){console.log(e);return aut} // sin red: se queda como estaba
  try{const E=S.auto?JSON.parse(JSON.stringify(S.auto)):MotorSis.nueva(S.carrera?S.carrera.b:'');autMal=''; // sobre una copia: si algo falla, no se queda a medias
    if(MotorSis.alDia(E,j)||!S.auto){S.auto=E;leeAuto();save()}autT=Date.now()}
  catch(e){console.log(e);autMal=e.message}
  return aut}
/* Para la clasificación: desde la sesión b, con 10.000 € y las comisiones de Ajustes (la cuenta lleva ya las que trae la app) */
function pistaAuto(b){
  if(!aut)return[];const C=aut.curva;let s=null;for(const x of C)if(x[0]<=b)s=x;const k=CAP_SIS/(s?s[1]:CAP_SIS);
  const mas=aut.ops.filter(o=>o.t!=='d'&&(!s||o.f>s[0])).map(o=>{const v=o.e*k,q=o.q*k,r=o.q*o.p/o.e;return[o.f,comision(v,o.s,q,r)+v*(num(S.cfg.fx)+num(S.cfg.slip))/100-+(IBKR.eeuu(v*r,q)/r).toFixed(2)-v*(IBKR.cambio+0.0005)]});
  return C.filter(x=>x[0]>b).map(x=>[x[0],x[1]*k-mas.reduce((a,o)=>a+(o[0]<=x[0]?o[1]:0),0)])}
/* Lo que hizo en su última sesión */
function hechoAuto(j){
  const L=j.ops.filter(o=>o.f===j.fecha),una=(q,s)=>accs(q)+' de '+esc(s),de=t=>L.filter(o=>o.t===t);
  const x=[...de('c').map(o=>`Compró ${una(o.q,o.s)} a ${money(o.p,'USD')}, con el stop en ${money(o.st,'USD')}.`),...de('v').map(o=>`Vendió ${una(o.q,o.s)}: <span class="${cls(o.pc)}">${pct(o.pc,1)}</span> (${esc(o.m)}).`),...(j.fallidas||[]).map(([s,r,t])=>`No ${t==='v'?'vendió':'compró'} ${esc(s)}: ${esc(r)}.`)];
  return x.length?`<h3 class="mt">Última sesión</h3>`+x.map(t=>`<p class="small" style="margin:6px 0 0">${t}</p>`).join(''):''}
/* La cuenta, en la pantalla de Sistema */
function pintaAuto(){
  const j=aut,mal=autMal?`<div class="aviso">No se ha podido poner al día: ${esc(autMal)}.</div>`:'';
  if(!j){$('gCta').innerHTML=`<h2>Cuenta de Sistema</h2><p class="mut small" style="margin:8px 0 0">${S.auto?'Empieza con 10.000 € en el próximo cierre.':'Todavía no llegan los datos. Prueba en un rato.'}</p>`+mal;$('gRie').style.display='none';return}
  const v=valorCta('auto'),r=resumen('auto'),col=x=>`<span class="${cls(Math.round(x))}">${masE(x)}</span>`,viejo=Date.now()-Date.parse(j.fecha)>5*864e5,ult=(j.sen||[])[(j.sen||[]).length-1],caja=cajaAuto();
  $('gCta').innerHTML=`<div class="between"><h2>Cuenta de Sistema</h2><span class="mut small">cierre del ${fNum(j.fecha)}</span></div>
    <div style="font-size:30px;font-weight:800;margin:4px 0 6px" class="num">${eur(v,0)}</div>
    ${kvR('Desde el '+fNum(j.curva[0][0]),gana(v-CAP_SIS,CAP_SIS))+kvR('Última sesión',col(r.dia))+kvR('En acciones',eur(r.largo,0))+(j.fondo?kvR('En el fondo del S&P 500',eur(j.efe,0))+kvR('Ganancia del fondo, menos comisiones',col(j.fondo.g-j.fondo.c)):kvR('En efectivo',eur(j.efe,0)))}
    <p class="mut small" style="margin:8px 0 0">Cada noche busca lo que ha roto con volumen y te pide permiso para comprarlo al abrir. También para vender, si una acción acaba la semana por debajo de su media de 50 sesiones. El stop de cada compra ya va autorizado con ella.</p>${viejo?'<div class="aviso">Los datos tienen varios días: revisa en GitHub la tarea «Buscador».</div>':''}`+mal+
    (caja?`<h3 class="mt">${enPlazo()?'Próxima':'Última'} apertura</h3>`+caja:'')+
    (j.pos.length?'<h3 class="mt">Posiciones</h3>'+filasPos('auto'):'<p class="mut small" style="margin:10px 0 0">Sin posiciones todavía.</p>')+hechoAuto(j)+
    (ult?`<p class="mut small" style="margin:10px 0 0">${ult.sen.length?'Señales del último cierre: '+ult.sen.map(([s,r])=>`${esc(s)} (${r?esc(r):'pide permiso'})`).join(', ')+'.':'En el último cierre no rompió ninguna acción que cumpla los filtros.'}</p>`:'');pintaRiesgo('gRie','auto')}
