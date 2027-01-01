/* Manda el aviso de la noche al móvil como notificación, sin librerías (Web Push: cifrado de la RFC 8291 y firma de la RFC 8292).
   La clave la crea la app en Ajustes y se guarda en GitHub como secreto, AVISOS. De ella no se enseña ni se publica nada: en avisos.json solo va la huella del móvil y cómo fue el último envío.
   node scan/notifica.js <carpeta de datos> [prueba]  → imprime «correo» si hay que avisar por correo */
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const APP='https://naramsin24.github.io/Bolsa/',ESPERA=310e3; // GitHub sirve hasta cinco minutos la copia anterior de los datos: al tocar el aviso, la app ya tiene que encontrar los nuevos
const a64=b=>Buffer.from(b).toString('base64url'),de64=s=>Buffer.from(s,'base64url'),espera=ms=>new Promise(r=>setTimeout(r,ms));
/* {e: dirección del móvil, p y a: para cifrar, d, x e y: para firmar}. null si no es la clave de la app */
function abre(t){const m=/^\s*bolsa1\.([\w-]+)\s*$/.exec(t||'');if(!m)return null;
  try{const c=JSON.parse(de64(m[1]).toString('utf8'));return/^https:/.test(c.e)&&de64(c.p).length===65&&c.a&&c.d&&c.x&&c.y?c:null}catch(e){return null}}
const huella=c=>crypto.createHash('sha256').update(c.e).digest('hex').slice(0,12);
function cifra(c,texto,sal=crypto.randomBytes(16),privada){
  const ec=crypto.createECDH('prime256v1');if(privada)ec.setPrivateKey(privada);else ec.generateKeys();
  const mia=ec.getPublicKey(),suya=de64(c.p),hk=(k,s,info,n)=>Buffer.from(crypto.hkdfSync('sha256',k,s,info,n));
  const k=hk(ec.computeSecret(suya),de64(c.a),Buffer.concat([Buffer.from('WebPush: info\0'),suya,mia]),32);
  const g=crypto.createCipheriv('aes-128-gcm',hk(k,sal,'Content-Encoding: aes128gcm\0',16),hk(k,sal,'Content-Encoding: nonce\0',12)),cab=Buffer.alloc(21);
  sal.copy(cab);cab.writeUInt32BE(4096,16);cab[20]=mia.length;
  return Buffer.concat([cab,mia,g.update(Buffer.from(texto)),g.update(Buffer.from([2])),g.final(),g.getAuthTag()])}
function firma(c,ahora=Date.now()){
  const t=[{typ:'JWT',alg:'ES256'},{aud:new URL(c.e).origin,exp:Math.floor(ahora/1000)+12*3600,sub:APP}].map(x=>a64(JSON.stringify(x))).join('.');
  const s=crypto.sign('sha256',Buffer.from(t),{key:crypto.createPrivateKey({key:{kty:'EC',crv:'P-256',d:c.d,x:c.x,y:c.y},format:'jwk'}),dsaEncoding:'ieee-p1363'});
  return`vapid t=${t}.${a64(s)}, k=${a64(Buffer.concat([Buffer.from([4]),de64(c.x),de64(c.y)]))}`}
/* Devuelve {r: código de respuesta, 0 si no se ha podido conectar; m: motivo del rechazo}. segs: cuánto vale el aviso si el móvil está apagado.
   Sin la cabecera Topic: es opcional y Apple rechaza las que no son base64 de verdad (BadWebPushTopic) */
async function envia(c,aviso,segs,urge){
  const Authorization=firma(c),body=cifra(c,JSON.stringify(aviso));let r=0,m='';
  for(let i=0;i<4;i++){if(i)await espera(5000*3**i);
    try{const x=await fetch(c.e,{method:'POST',headers:{Authorization,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:String(Math.max(60,Math.round(segs))),Urgency:urge?'high':'normal'},body,signal:AbortSignal.timeout(30e3)});
      r=x.status;m='';if(x.ok)return{r,m};m=((/"reason"\s*:\s*"(\w{1,40})"/.exec(await x.text())||[])[1])||'';console.error('El servicio de avisos responde',r,m);if(r<500&&r!==429)return{r,m}}catch(e){r=0;m='';console.error('Sin conexión con el servicio de avisos')}}
  return{r,m}}
/* Formato de los avisos declarativos: el iPhone los enseña solo; en los demás lo hace sw.js. Sin sonido, porque suelen llegar de madrugada */
const paquete=(title,body,pide)=>({web_push:8030,notification:{title,body,lang:'es',navigate:APP+'index.html#aviso',tag:'bolsa',silent:true,data:{pide:pide?1:0}}});
async function main(dir,prueba,clave=process.env.AVISOS,ms=ESPERA){
  const lee=f=>{try{return JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))}catch(e){return null}},c=abre(clave);
  if(!c){if(clave)console.error('El secreto AVISOS no es la clave que da la app');return'correo'}
  const a=require('./avisos.js').breve({scan:lee('scan.json'),mot:lee('motores.json'),sen:lee('senales.json'),muestra:lee('muestra.json'),reb:lee('rebote.json'),fun:lee('fundamental.json')}),x=lee('avisos.json'),id=huella(c),ant=x&&x.id===id?x:{};
  const apunta=y=>fs.writeFileSync(path.join(dir,'avisos.json'),JSON.stringify({...ant,id,...y}));
  if(!prueba&&(!a||ant.ok&&ant.f===a.f&&(ant.pide||!a.pide))){if(!ant.id)apunta({});return''} // nada que contar, o ya contado
  if(!prueba)await espera(ms);
  const {r,m}=await envia(c,prueba?paquete('Los avisos funcionan',a?a.titulo+'\n'+a.cuerpo:'Aquí te llegará lo que haya que mirar.',0):paquete(a.titulo,a.cuerpo,a.pide),a&&a.pide&&!prueba?(a.lim-Date.now())/1000:86400,prueba||a.pide),ok=r>=200&&r<300;
  apunta({ok,r,m,t:new Date().toISOString(),...(prueba?{}:{f:a.f,pide:a.pide?1:0})});console.error(ok?'Aviso enviado':'Aviso no enviado');
  return ok||prueba?'':'correo'} // la prueba no manda correos: el resultado sale en la tarjeta de Ajustes
if(require.main===module)main(process.argv[2],process.argv[3]==='prueba').then(x=>process.stdout.write(x)).catch(e=>{console.error(e.message);process.stdout.write('correo')});
module.exports={abre,huella,cifra,firma,envia,paquete,main};
