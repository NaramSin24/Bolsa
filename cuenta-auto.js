/* Cuenta de Sistema. La lleva GitHub cada noche (scan/auto.js → sistema.json), con los permisos que das por correo; aquí se lee y se enseña como una cuenta más, de solo lectura */
const AUTO_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/sistema.json',AUTO_KEY='bolsa_sistema';
let aut=null,autT=0,autK=null,autM=[];
const cuentaAuto=()=>autK||(autK={cash:CAP_SIS,depositos:CAP_SIS,pos:{},hist:[],inicio:Date.now(),fija:true,dia:0});
/* Pasa el archivo a la forma de las demás cuentas. Las posiciones llevan .r (dólares por euro) y valen lo del último cierre */
function leeAuto(j){
  const t=f=>Date.parse(f+'T15:00:00Z'),C=j.curva,u=C[C.length-1],a=C[C.length-2];aut=j;
  autK={cash:j.efe,depositos:CAP_SIS,pos:{},hist:C.map(([d,v])=>({d,v,dep:CAP_SIS})),inicio:t(C[0][0]),fija:true,dia:a?u[1]-a[1]:0,fondo:j.fondo||null};
  for(const p of j.pos)autK.pos[p.s]={sym:p.s,nombre:p.n,mon:'USD',desde:t(p.f),ult:p.u,r:j.eur,stop:p.stop,lotes:[{met:'sistema',q:p.q,p:p.px,eur:p.eur,t:t(p.f)}]};
  autM=j.ops.map((o,i)=>{const b={id:'a'+i,cta:'auto',t:t(o.f),sym:o.s,nombre:o.n,mon:'USD',q:o.q,p:o.p,r:j.eur,eur:o.e,itf:0};
    if(o.t==='d')return Object.assign(b,{tipo:'div',bruto:+(o.e/0.81).toFixed(2),nota:'Dividendo neto (retención 19 %)'});
    return Object.assign(b,{tipo:o.t==='c'?'compra':'venta',com:+(IBKR.eeuu(o.q*o.p,o.q)*o.e/(o.q*o.p)).toFixed(2),fxc:+(o.e*IBKR.cambio).toFixed(2),pl:o.t==='v'?o.g:null,nota:o.t==='v'?o.m:''})})}
try{const j=JSON.parse(localStorage.getItem(AUTO_KEY)||'null');if(j&&j.curva&&j.curva.length)leeAuto(j)}catch(e){}
async function cargarAuto(){
  if(aut&&Date.now()-autT<30*6e4)return aut;
  try{const r=await fetch(AUTO_URL+'?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();if(j.curva&&j.curva.length){leeAuto(j);autT=Date.now();try{localStorage.setItem(AUTO_KEY,JSON.stringify(j))}catch(e){}}}
  catch(e){console.log(e)} // sin red: la última copia
  return aut}
/* Para la clasificación: desde la sesión b, con 10.000 € y las comisiones de Ajustes (la cuenta lleva ya las que trae la app) */
function pistaAuto(b){
  if(!aut)return[];const C=aut.curva;let s=null;for(const x of C)if(x[0]<=b)s=x;const k=CAP_SIS/(s?s[1]:CAP_SIS);
  const mas=aut.ops.filter(o=>o.t!=='d'&&(!s||o.f>s[0])).map(o=>{const v=o.e*k,q=o.q*k,r=o.q*o.p/o.e;return[o.f,comision(v,o.s,q,r)+v*(num(S.cfg.fx)+num(S.cfg.slip))/100-+(IBKR.eeuu(v*r,q)/r).toFixed(2)-v*(IBKR.cambio+0.0005)]});
  return C.filter(x=>x[0]>b).map(x=>[x[0],x[1]*k-mas.reduce((a,o)=>a+(o[0]<=x[0]?o[1]:0),0)])}
/* Tarjeta de la pestaña Sistema */
function pintaAuto(){
  const kv=(a,b)=>`<div class="kv"><span>${a}</span><b>${b}</b></div>`,j=aut;
  if(!j){$('gCta').innerHTML='<h2>Cuenta de Sistema</h2><p class="mut small" style="margin:8px 0 0">Todavía no llegan los datos. Prueba en un rato.</p>';return}
  const v=valorCta('auto'),g=(v/CAP_SIS-1)*100,viejo=Date.now()-Date.parse(j.fecha)>5*864e5,ult=(j.sen||[])[(j.sen||[]).length-1],caja=cajaAuto();
  $('gCta').innerHTML=`<div class="between"><h2>Cuenta de Sistema</h2><span class="mut small">cierre del ${fNum(j.fecha)}</span></div>
    <p class="mut small" style="margin:6px 0 8px">Cada noche busca lo que ha roto con volumen y te pide permiso por correo para comprarlo al abrir. También para vender, si una acción acaba la semana por debajo de su media de 50 sesiones. El stop de cada compra ya va autorizado con ella.</p>
    ${kv('Valor',eur(v))+kv('Resultado',`<span class="${cls(Math.round(g*100))}">${pct(g)}</span>`)+(j.fondo?kv('En el fondo del S&P 500',eur(j.efe))+kv('Ganancia del fondo, menos comisiones',`<span class="${cls(j.fondo.g-j.fondo.c)}">${eur(j.fondo.g-j.fondo.c)}</span>`):kv('Efectivo disponible',eur(j.efe)))}${viejo?'<div class="aviso">Los datos tienen varios días: revisa en GitHub la tarea «Buscador».</div>':''}`+
    (caja?'<h3 class="mt">Próxima apertura</h3>'+caja:'')+
    (j.pos.length?'<h3 class="mt">Posiciones</h3>'+filasPos('auto'):'<p class="mut small" style="margin:10px 0 0">Sin posiciones todavía.</p>')+
    (ult?`<p class="mut small" style="margin:10px 0 0">${ult.sen.length?'Señales del último cierre: '+ult.sen.map(([s,r])=>`${esc(s)} (${r?esc(r):'pide permiso'})`).join(', ')+'.':'En el último cierre no rompió ninguna acción que cumpla los filtros.'}</p>`:'')+
    ((j.fallidas||[]).length?`<p class="mut small" style="margin:6px 0 0">No se ha hecho: ${j.fallidas.map(([s,r,t])=>`${t==='v'?'vender':'comprar'} ${esc(s)} (${esc(r)})`).join(', ')}.</p>`:'')}
