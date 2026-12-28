/* Lee las respuestas del dueño al aviso y le confirma qué ha quedado autorizado. Solo escribe en la página del aviso: la cuenta la lleva auto.js, que vuelve a leerlas por la noche.
   node scan/respuestas.js <número de incidencia>   (con PRUEBA=1 solo enseña lo que contestaría) */
const PERM=require('../permiso.js');
const espera=ms=>new Promise(r=>setTimeout(r,ms));
async function gh(ruta,o={}){
  let e;for(let i=0;i<4;i++){if(i)await espera(2000*2**i);
    try{const r=await fetch('https://api.github.com/repos/'+process.env.GITHUB_REPOSITORY+ruta,{method:o.method||'GET',body:o.body&&JSON.stringify(o.body),signal:AbortSignal.timeout(20000),
        headers:{Authorization:'Bearer '+process.env.GH_TOKEN,Accept:o.accept||'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
      if(r.ok)return r.status===204?null:await r.json();e=new Error('GitHub contesta '+r.status+' a '+(o.method||'GET')+' '+ruta);if(r.status<500&&r.status!==429&&r.status!==403)throw Object.assign(e,{fin:true})}
    catch(x){if(x.fin)throw x;e=x}
    if(o.method)break} // lo que escribe no se repite: podría duplicarse
  throw e}
async function todos(ruta){const o=[];for(let p=1;;p++){const L=await gh(ruta+(ruta.includes('?')?'&':'?')+'per_page=100&page='+p);o.push(...L);if(L.length<100)return o}}
const delAviso=async n=>(await todos(`/issues/${n}/comments`)).map(PERM.deGitHub);
/* Comentarios del aviso del cierre f. Si no se llegó a enviar, no hay ninguno */
async function comentarios(f){const L=await gh('/issues?state=all&per_page=50'),i=L.find(x=>x.user.login===PERM.ROBOT&&x.title.startsWith(PERM.TITULO+f));return i?delAviso(i.number):[]}

const hace=x=>(x.t==='c'?'Comprar ':'Vender ')+'**'+x.s+'**';
/* Texto de la confirmación. dudas: no se ha entendido la última respuesta */
function confirma(prop,d,ahora=Date.now()){
  const cuando=PERM.cuando(Date.parse(prop.lim)),abierta=ahora<Date.parse(prop.lim),lista=d.lista.map((x,i)=>`${i+1}. ${hace(x)}: ${x.r==='si'?'**sí**':x.r==='no'?'no':'sin permiso'}`).join('\n'),si=d.lista.some(x=>x.r==='si');
  if(d.ult==='duda')return`No he entendido la respuesta, así que no hay nada autorizado.\n\nContesta solo con **sí** (todas), **no** (ninguna) o los números que autorizas, por ejemplo **sí 1**. Hay tiempo hasta el ${cuando}.`;
  if(d.ult==='tarde')return`Tu respuesta ha llegado después de abrir la bolsa (${cuando}) y ya no cuenta. Queda así:\n\n${lista}`;
  return`Anotado:\n\n${lista}\n\n${si?'Lo autorizado se hace al abrir la bolsa, el '+cuando+'.':'No se hará nada.'}${abierta?` Hasta ${si?'entonces':'el '+cuando} puedes cambiarlo con otra respuesta.`:''}`}
async function main(n,prueba){
  const inc=await gh('/issues/'+n),f=(inc.title.match(/^Avisos al cierre del (\d{4}-\d\d-\d\d)/)||[])[1];if(!f||inc.user.login!==PERM.ROBOT){console.log('No es un aviso');return null}
  const E=await gh('/contents/sistema.json?ref=datos',{accept:'application/vnd.github.raw+json'}),coms=await delAviso(n),dueno=process.env.DUENO,hay=E.prop&&E.prop.f===f,prop=hay?E.prop:{lim:0,lista:[]};
  const caduca=!hay&&E.fecha>f&&/falta tu permiso$/.test(inc.title),nuevas=PERM.respuestas(prop,coms,dueno).filter(x=>!x.hecha),d=PERM.decide(prop,coms,dueno);
  // a un aviso sin propuestas también se puede contestar «sí», para probar que el correo llega
  const dice=x=>(PERM.entiende(PERM.texto(coms.find(c=>c.id===x.id).body),[{t:'c',s:'',n:''}])||{})[1];
  const texto=!nuevas.length?null:hay?(nuevas.every(x=>x.e&&!Object.keys(x.e).length)?null:confirma(prop,d)):caduca?'Este aviso ya ha caducado: hay uno más reciente o la sesión ya se ha cerrado. No se ha cambiado nada.':nuevas.some(dice)?'He recibido tu respuesta. Este aviso no pide permiso para nada, así que no cambia nada.':null;
  if(prueba){console.log(texto?'Contestaría:\n'+texto:'Nada que contestar ('+coms.length+' comentarios)');return texto}
  if(texto)await gh(`/issues/${n}/comments`,{method:'POST',body:{body:texto+'\n'+nuevas.map(x=>PERM.marca({id:x.id,t:x.t,e:x.e})).join('')}});
  // la página es pública: fuera las firmas y los correos citados que GitHub haya copiado
  for(const x of nuevas){const c=coms.find(c=>c.id===x.id);if(c&&PERM.texto(c.body)!==c.body.trim()||c&&c.body.includes('\n\n'))try{await gh('/issues/comments/'+x.id,{method:'DELETE'})}catch(e){console.log(e.message)}}
  console.log(texto?'Contestado':'Nada que contestar');return texto}
if(require.main===module)main(process.argv[2],!!process.env.PRUEBA).catch(e=>{console.error(e.message);process.exit(1)});
module.exports={comentarios,confirma,main};
