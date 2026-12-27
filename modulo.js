/* Carga de un módulo privado: un archivo que se guarda solo en este móvil */
const MOD_KEY='bolsa_modulo';
function ejecutaModulo(code){try{new Function(code)();return true}catch(e){console.log(e);toast('El módulo ha fallado: '+e.message,1);return false}}
function cargarModulo(){let c=null;try{c=localStorage.getItem(MOD_KEY)}catch(e){}
  const ok=c?ejecutaModulo(c):false;$('modTxt').textContent=ok?'✅ Módulo cargado en este móvil.':c?'❌ El módulo guardado no arranca.':'Ninguno cargado.';$('modQuitar').style.display=c?'':'none'}
$('modBtn').onclick=()=>$('modFile').click();
$('modFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const t=await f.text();
  if(!t.startsWith('/* bolsa-modulo */'))return toast('Ese archivo no es un módulo de Bolsa',1);
  try{localStorage.setItem(MOD_KEY,t)}catch(x){return toast('No se pudo guardar',1)}location.reload()};
$('modQuitar').onclick=()=>{if(confirm('¿Quitar el módulo de este móvil? Tus datos se conservan.')){localStorage.removeItem(MOD_KEY);location.reload()}};
