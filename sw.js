// Guarda la app en el móvil para que abra sin cobertura. Cambia VERSION al publicar cambios.
const VERSION='bolsa-v18';
const FILES=['./','./index.html','./manifest.json','./icon-180.png','./icon-512.png','./lw-charts.js','./costes.js','./metodos.js','./vista-metodos.js','./sistema.js','./vista-sistema.js','./buscador.js','./vista-buscador.js','./cortos.js','./vista-cortos.js','./vista-motores.js','./vista-rebote.js','./permiso.js','./motor-sistema.js','./fondo.js','./vista-permisos.js','./cuenta-auto.js','./carrera.js','./modulo.js','./extras.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bolsa-v')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const cp=r.clone();caches.open(VERSION).then(c=>c.put(e.request,cp));return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
});
