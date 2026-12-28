/* Carga de un módulo privado: un archivo que se guarda solo en este móvil */
const MOD_KEY='bolsa_modulo',CTA_MOD='metodo';
/* El módulo trabaja con su propia cuenta: para él, S.cash, S.pos y S.ordenes son los suyos y su capital son los 10.000 € */
const entrada=o=>o.lado==='compra'&&!o.cierra;
/* Las compras que propone quedan a la espera de tu permiso (vista-permisos.js) */
const ordMod=()=>{const a=S.ordenes.filter(o=>de(o,CTA_MOD));a.push=(...x)=>{for(const o of x){if(entrada(o)){if(rechazada(o.sym,o.stop))continue;o.perm=0}S.ordenes.push(Object.assign(o,{cta:CTA_MOD,met:o.met||CTA_MOD}))}return a.length+x.length};return a};
const vistaMod=new Proxy({},{
  get:(_,k)=>k==='cash'?cta(CTA_MOD).cash+valorCfd(cfdMod()):k==='pos'?cta(CTA_MOD).pos:k==='ordenes'?ordMod():k==='cfg'?Object.assign({},S.cfg,{capital:CAP_SIS}):S[k],
  set:(_,k,v)=>{if(k==='cash'||k==='pos')cta(CTA_MOD)[k]=v;else S[k]=v;return true},deleteProperty:(_,k)=>delete S[k]});
/* Velas mensuales y semanales que publica la tarea nocturna (velas.json) para que un módulo pueda elegir valores sin pedirlos uno a uno.
   {fecha,alcista,v:{símbolo:{n,p,mom,d,mes(),sem()}}} */
let velasM=null;
async function velasNoche(){
  if(velasM&&Date.now()-velasM.t0<2*36e5)return velasM;
  const r=await fetch('https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/velas.json?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
  const vela=a=>()=>{const o=[];for(let i=0;i<a.length;i+=6)o.push({t:a[i]*86400,o:a[i+1],h:a[i+2],l:a[i+3],c:a[i+4],v:a[i+5]*1000});return o};
  return velasM={t0:Date.now(),fecha:j.fecha,alcista:j.alcista,v:Object.fromEntries(Object.entries(j.v).map(([s,x])=>[s,{n:x.n,p:x.p,mom:x.mom,d:x.d,mes:vela(x.m),sem:vela(x.w)}]))}}
function ejecutaModulo(code){NCTA[CTA_MOD]='Método';
  try{new Function('S','cantidad','posDe','resumen',code)(vistaMod,s=>cantidad(s,CTA_MOD),s=>posDe(s,CTA_MOD),()=>resumen(CTA_MOD));if(window.PRIV&&PRIV.limites)PRIV.limites();cta(CTA_MOD); // deja repartido su dinero desde el principio
    if(!conPermisos()){const g=gestionCortos,frena=()=>{const x=cfdMod();if(x)x.lista.forEach(f=>f.q=0)};gestionCortos=async()=>{frena();try{return await g()}finally{frena()}}} // sin permiso no hay cortos
    return true}
  catch(e){delete NCTA[CTA_MOD];console.log(e);toast('El módulo ha fallado: '+e.message,1);return false}}
function cargarModulo(){let c=null;try{c=localStorage.getItem(MOD_KEY)}catch(e){}
  const ok=c?ejecutaModulo(c):false;$('modTxt').textContent=ok?'✅ Módulo cargado en este móvil.'+(conPermisos()?'':' Es una versión anterior: carga la nueva para que pueda pedirte permiso para los cortos.'):c?'❌ El módulo guardado no arranca.':'Ninguno cargado.';$('modQuitar').style.display=c?'':'none'}
$('modBtn').onclick=()=>$('modFile').click();
$('modFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const t=await f.text();
  if(!t.startsWith('/* bolsa-modulo */'))return toast('Ese archivo no es un módulo de Bolsa',1);
  try{localStorage.setItem(MOD_KEY,t)}catch(x){return toast('No se pudo guardar',1)}location.reload()};
$('modQuitar').onclick=()=>{if(confirm('¿Quitar el módulo de este móvil? Tus datos se conservan.')){localStorage.removeItem(MOD_KEY);location.reload()}};
