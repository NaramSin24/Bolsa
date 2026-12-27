/* Carga de un módulo privado: un archivo que se guarda solo en este móvil */
const MOD_KEY='bolsa_modulo',CTA_MOD='metodo';
/* El módulo trabaja con su propia cuenta: para él, S.cash, S.pos y S.ordenes son los suyos y su capital son los 10.000 € */
const ordMod=()=>{const a=S.ordenes.filter(o=>de(o,CTA_MOD));a.push=(...x)=>{for(const o of x)S.ordenes.push(Object.assign(o,{cta:CTA_MOD,met:o.met||CTA_MOD}));return a.length+x.length};return a};
const vistaMod=new Proxy({},{
  get:(_,k)=>k==='cash'?cta(CTA_MOD).cash+valorCfd(cfdMod()):k==='pos'?cta(CTA_MOD).pos:k==='ordenes'?ordMod():k==='cfg'?Object.assign({},S.cfg,{capital:CAP_SIS}):S[k],
  set:(_,k,v)=>{if(k==='cash'||k==='pos')cta(CTA_MOD)[k]=v;else S[k]=v;return true},deleteProperty:(_,k)=>delete S[k]});
function ejecutaModulo(code){NCTA[CTA_MOD]='Método';
  try{new Function('S','cantidad','posDe','resumen',code)(vistaMod,s=>cantidad(s,CTA_MOD),s=>posDe(s,CTA_MOD),()=>resumen(CTA_MOD));if(window.PRIV&&PRIV.limites)PRIV.limites();cta(CTA_MOD);return true} // deja repartido su dinero desde el principio
  catch(e){delete NCTA[CTA_MOD];console.log(e);toast('El módulo ha fallado: '+e.message,1);return false}}
function cargarModulo(){let c=null;try{c=localStorage.getItem(MOD_KEY)}catch(e){}
  const ok=c?ejecutaModulo(c):false;$('modTxt').textContent=ok?'✅ Módulo cargado en este móvil.':c?'❌ El módulo guardado no arranca.':'Ninguno cargado.';$('modQuitar').style.display=c?'':'none'}
$('modBtn').onclick=()=>$('modFile').click();
$('modFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const t=await f.text();
  if(!t.startsWith('/* bolsa-modulo */'))return toast('Ese archivo no es un módulo de Bolsa',1);
  try{localStorage.setItem(MOD_KEY,t)}catch(x){return toast('No se pudo guardar',1)}location.reload()};
$('modQuitar').onclick=()=>{if(confirm('¿Quitar el módulo de este móvil? Tus datos se conservan.')){localStorage.removeItem(MOD_KEY);location.reload()}};
