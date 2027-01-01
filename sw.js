// Guarda la app en el móvil para que abra sin cobertura. Cambia VERSION al publicar cambios.
const VERSION='bolsa-v23';
const FILES=['./','./index.html','./manifest.json','./icon-180.png','./icon-512.png','./lw-charts.js','./costes.js','./metodos.js','./vista-metodos.js','./sistema.js','./vista-sistema.js','./buscador.js','./vista-buscador.js','./cortos.js','./vista-cortos.js','./vista-motores.js','./vista-rebote.js','./vista-fundamental.js','./permiso.js','./motor-sistema.js','./fondo.js','./vista-permisos.js','./cuenta-auto.js','./carrera.js','./modulo.js','./vista-avisos.js','./extras.js','./vista-cuentas.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('bolsa-v')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const cp=r.clone();caches.open(VERSION).then(c=>c.put(e.request,cp));return r})
    .catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
});
/* Aviso de la noche (scan/notifica.js). El iPhone sabe enseñarlo solo; si pasa por aquí, se enseña lo mismo */
self.addEventListener('push',e=>{let n=null;try{n=e.data.json().notification}catch(x){}n=n||e.notification||{title:'Bolsa',body:'Hay novedades'};
  const pide=n.data&&n.data.pide&&navigator.setAppBadge;
  e.waitUntil(Promise.all([self.registration.showNotification(n.title,{body:n.body,lang:'es',tag:'bolsa',silent:!!n.silent,icon:'icon-180.png',data:n.data}),pide?navigator.setAppBadge(1).catch(()=>{}):0]))});
self.addEventListener('notificationclick',e=>{e.notification.close();
  e.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(L=>{if(!L.length)return clients.openWindow('./index.html#aviso');L[0].postMessage('aviso');return L[0].focus()}))});
