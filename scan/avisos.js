/* Redacta el aviso de la noche, para la notificación (breve), para la portada de la app (novedades.json) y para el correo (aviso): si Sistema tiene algo que pedir en la app, lo que hace Rebote, lo que está a punto de romper, la revisión de Tres Motores a fin de mes y lo que decide Fundamental.
   Sin novedades no escribe nada.
   node scan/avisos.js <carpeta de datos> <archivo de salida>  → correo; imprime el título
   node scan/avisos.js <carpeta de datos> app  → lo añade a novedades.json */
const fs=require('fs'),path=require('path');
const {filtrosSistema,filtrar}=require('../buscador.js'),PERM=require('../permiso.js');
const CERCA=3,MAX=10,GUARDA=15; // «a punto de romper»: a un 3 % o menos del pivote; avisos que se quedan en la app
const n=(v,d=2)=>v.toFixed(d).replace('.',',').replace('-','−');
const larga=f=>new Date(f+'T12:00:00Z').toLocaleDateString('es-ES',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).replace(',','');
const mil=v=>Math.round(v).toLocaleString('es-ES',{useGrouping:'always'}),acc=q=>n(q,q%1?2:0)+(q===1?' acción':' acciones'),sig=v=>(v>0?'+':'')+n(v,1)+' %';
/* Lo que Sistema puede pedir en la app para la próxima apertura. Su cuenta está en el móvil y aquí no se ve: las compras son las señales del cierre y las ventas, las de una cuenta de muestra (scan/auto.js) */
function pideSistema(j,m){const d=j.dias[j.dias.length-1];return{c:d.al?d.sen:[],v:m&&m.fecha===j.fecha&&m.prop?m.prop.lista.filter(x=>x.t==='v'):[],lim:PERM.apertura(d.para),tarde:Date.now()>=PERM.apertura(d.para)}} // tarde: la tarea ha salido con la bolsa ya abierta
function avisoPermiso(j,m,app){
  const {c,v,lim,tarde}=pideSistema(j,m);if(!c.length&&!v.length)return'';
  const t=(tit,x)=>x.length?`\n**${tit}**\n\n`+x.join('\n')+'\n':'';
  return(tarde?'\n## Sistema\n\nEste aviso ha salido con la bolsa ya abierta: no se ha podido pedir permiso y no se hace nada.\n':app?`\n## Sistema\n\nTienes hasta el **${PERM.cuando(lim)}** para autorizar. Lo que no autorices no se hace.\n`:`\n## Sistema: permiso pendiente en la app\n\nAbre la app Bolsa en el móvil antes del **${PERM.cuando(lim)}** y toca «Autorizar» o «No». Lo que no autorices no se hace. No contestes a este correo: es solo un aviso.\n`)+
    t('Compras, si caben en tu cuenta',c.map(x=>`- **${x.s}** ${x.n}: cerró a ${n(x.p)} $, con el stop en ${n(x.stop)} $`))+
    t('Ventas, si las tienes',v.map(x=>`- **${x.s}** ${x.n}: ha cerrado la semana por debajo de su media de 50 sesiones`))}
/* Rebote opera solo: lo que ha hecho hoy y lo que hará en la próxima apertura. Las noches sin operaciones no dice nada */
const SALE={rebote:'ya ha rebotado',plazo:'lleva 10 sesiones'},PARO={media:'tras 200 operaciones, la media es de pérdida',caida:'ha caído más de un 45 % desde su máximo'};
function avisoRebote(r,app){
  const hoy=t=>r.ops.filter(o=>r.nuevas.includes(o.f)&&o.t===t),c=hoy('c'),v=hoy('v'),P=r.plan,dia=r.nuevas.length>1?` en las últimas ${r.nuevas.length} sesiones`:' hoy',u=r.curva[r.curva.length-1],nace=r.curva.length===1,paro=r.parado&&r.parado.f===r.fecha,k=r.pos.length,
    tiene=[k?k+(k>1?' posiciones':' posición'):'',r.fondo>1?mil(r.fondo/r.eur)+' € en el fondo del S&P 500':r.efe>u[2]/50?mil(r.efe/r.eur)+' € en efectivo':''].filter(Boolean);
  if(!c.length&&!v.length&&!P.vende.length&&!P.compra.length&&!r.mal.length&&!nace&&!paro)return'';
  const t=(tit,x)=>x.length?`\n**${tit}**\n\n`+x.join('\n')+'\n':'',de=x=>`**${x.s}** ${x.n}`,nom=s=>[...r.pos,...r.lista,...r.ops.slice().reverse()].find(x=>x.s===s)||{s,n:''};
  return`\n## Rebote\n\n${nace?'Empieza hoy con 10.000 € ficticios, ya cambiados a dólares.':`Va en ${mil(u[1])} € (${sig((u[1]/1e4-1)*100)}): ${tiene.join(' y ')||'todo en efectivo'}. Dinero ficticio.`}${app?'':' Opera solo: no tienes que contestar.'}\n`+
    (paro?`\n**Deja de comprar**: ${PARO[r.parado.m]}. Es una de sus dos señales de parada.\n`:'')+
    t('Ha comprado'+dia,c.map(o=>`- ${de(o)}: ${acc(o.q)} a ${n(o.p)} $`))+
    t('Ha vendido'+dia,v.map(o=>`- ${de(o)}: ${sig(o.pc)} en ${o.ses} ${o.ses===1?'sesión':'sesiones'}`))+
    t('No se ha hecho',r.mal.map(([s,m,q])=>`- ${q==='v'?'Vender':'Comprar'} ${de(nom(s)).trim()}: ${m}`))+
    t(`Hará al abrir la bolsa, el ${PERM.cuando(PERM.apertura(P.para))}`,[...P.vende.map(o=>`- Vender ${de(nom(o.s))}: ${SALE[o.m]||o.m}`),...P.compra.map(o=>`- Comprar ${de(o)}: ${acc(o.q)}, unos ${mil(o.v/r.eur)} €`),
      ...(nace&&P.fondo>0?[`- Poner unos ${mil(P.fondo/r.eur)} € en el fondo del S&P 500, donde espera el dinero parado`]:[])])}
/* Candidatas para quien prefiera elegir a mano: cumplen también los años de beneficio creciente */
const rozan=j=>{const filas=j.filas.map(x=>Object.fromEntries(j.campos.map((c,i)=>[c,x[i]]))),cfg=Object.assign(filtrosSistema(),{roic:'',bajo:CERCA}); // los avisos no exigen ROIC
  return filtrar(filas.filter(f=>!f.rompe),cfg).ok};
function avisoSistema(j,app){
  const cerca=rozan(j);return cerca.length?'\n## A punto de romper\n\nSi rompen con volumen y queda hueco, Sistema te pedirá permiso'+(app?'':' en la app')+' para comprarlas.\n\n'+cerca.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · a ${n(-f.dpiv,1)} % del pivote ${n(f.piv)} · stop ${n(f.stop)}`).join('\n')+'\n':''}
const NM={T:'Tendencia',C:'Calidad',A:'Accionista'};
/* Solo la noche en que se hace la revisión */
function avisoMotores(j){
  const r=j.revs[j.revs.length-1];if(!r||r.creada!==j.fecha)return'';
  const {vende,compra}=r.normal,c=j.carteras&&j.carteras.normal,u=j.curva[j.curva.length-1],pc=v=>(v>=1e4?'+':'')+n((v/1e4-1)*100,1)+' %',mes=larga(r.f).split(' de ')[1];
  const fuera=new Set(vende.map(x=>x[0])),queda=c?c.pos.filter(p=>!fuera.has(p.s)).map(p=>[p.s,p.n,p.m]):[],por=(L,m)=>L.filter(x=>x[2]===m);
  let t=`\n## Tres Motores: revisión de ${mes}\n\nCartera ficticia. ${!vende.length&&!compra.length?'**Sin cambios este mes**':r.ej?'Operaciones hechas al cierre del '+larga(r.ej):'Operaciones para el cierre del '+larga(r.para)}.\n`;
  if(u)t+=`\nVa en ${Math.round(u[1]).toLocaleString('es-ES',{useGrouping:'always'})} $ (${pc(u[1])}). El S&P 500, ${pc(u[3])} desde el mismo día.\n`;
  if(vende.length)t+='\n**Vende**\n\n'+vende.map(x=>`- **${x[0]}** ${x[1]} (${NM[x[2]]}), ${x[3]>0?'+':''}${n(x[3],1)} %`).join('\n')+'\n';
  if(compra.length)t+='\n**Compra**, con 1/30 de la cartera cada una\n\n'+Object.keys(NM).filter(m=>por(compra,m).length).map(m=>`- ${NM[m]}: ${por(compra,m).map(x=>`**${x[0]}** ${x[1]}`).join(', ')}`).join('\n')+'\n';
  if(queda.length)t+='\n**Mantiene**\n\n'+Object.keys(NM).filter(m=>por(queda,m).length).map(m=>`- ${NM[m]}: ${por(queda,m).map(x=>x[0]).join(', ')}`).join('\n')+'\n';
  return t+`\nFreno opcional: ${r.bajo?'**actúa**. El S&P 500 ha cerrado el mes bajo su media de 200 sesiones; con el freno, la cartera va a la mitad':'no actúa. El S&P 500 ha cerrado el mes sobre su media de 200 sesiones'}.\n`}
/* Fundamental: solo la noche en que decide algo, que es su primera compra, una revisión (mayo y noviembre) o un cambio en lo que invierte */
const SENAL=['el paro','los tipos de interés','la inflación','el crédito de las empresas'],todo=w=>w===1?'todo el dinero':`el ${Math.round(w*100)} % del dinero`;
const alertas=r=>{const x=(r.a||[]).map((v,i)=>v?SENAL[i]:'').filter(Boolean);return!x.length?'Ninguna de las cuatro señales económicas está en alerta':x.length===1?`Una de las cuatro señales económicas está en alerta: ${x[0]}`:`${['','','Dos','Tres','Las cuatro'][x.length]}${x.length<4?' de las cuatro':''} señales económicas están en alerta: ${junta(x)}`};
function avisoFundamental(j,app){
  const r=j.revs[j.revs.length-1];if(!r||r.creada!==j.fecha)return'';
  const u=j.curva[j.curva.length-1],va=`Va en ${mil(u[1])} € (${sig((u[1]/1e4-1)*100)}); su rival, dos fondos índice, ${sig((u[3]/1e4-1)*100)}. Dinero ficticio.${app?'':' Opera solo: no tienes que contestar.'}`,cuando=`el cierre del ${larga(r.para)}`,L=(tit,x)=>x.length?`\n**${tit}**\n\n`+x.join('\n')+'\n':'';
  if(r.tipo==='liquidez')return`\n## Fundamental: cambia lo que invierte\n\n${va}\n\nPor segundo mes seguido, ${alertas(r).replace(/^./,x=>x.toLowerCase())}. Para ${cuando} ${r.w<r.antes?'vende':'compra'} un poco de todo: pasa a invertir ${todo(r.w)}.\n`;
  const peso=x=>`- **${x[0]}** ${x[1]}, ${n(x[2]*70*r.w,1)} % de la cuenta`;
  if(r.tipo==='inicio')return`\n## Fundamental: primera compra\n\nEmpieza con 10.000 € ficticios. Para ${cuando} compra ${r.compra.length} empresas de EE. UU. y un fondo índice de Europa. ${alertas(r)}: invierte ${todo(r.w)}.\n`+L('Las diez mayores',r.compra.slice(0,10).map(peso))+(r.compra.length>10?`\nY ${r.compra.length-10} más: ${junta(r.compra.slice(10).map(x=>x[0]),99)}.\n`:'');
  return`\n## Fundamental: revisión de ${larga(r.f).split(' de ')[1]}\n\n${va}\n\n${r.compra.length||r.vende.length?`Operaciones para ${cuando}`:`**No cambia de empresas**. Para ${cuando} solo ajusta los pesos que se hayan apartado`}. ${alertas(r)}: invierte ${todo(r.w)}.\n`+
    L('Vende',r.vende.map(x=>`- **${x[0]}** ${x[1]}, ${sig(x[3])}: ${x[2]}`))+L('Compra',r.compra.map(peso))}
/* Los archivos pueden faltar o ser de otro día: solo cuenta lo del último cierre. fallo: por qué no llegó el aviso al móvil */
function aviso({scan,mot,sen,muestra,reb,fun},dueno,fallo,app){
  const fecha=[scan,mot,sen,reb,fun].map(x=>x&&x.fecha).filter(Boolean).sort().pop(),de=(x,fn)=>x&&x.fecha===fecha?fn(x,app):'',pide=de(sen,x=>avisoPermiso(x,muestra,app)),t=pide+de(reb,avisoRebote)+de(scan,avisoSistema)+de(mot,avisoMotores)+de(fun,avisoFundamental);
  if(!t)return null;const m=scan&&scan.fecha===fecha?(scan.alcista?'Mercado **alcista**.':'Mercado **defensivo**: Sistema no abre posiciones.')+'\n':'';
  return{fecha,titulo:PERM.TITULO+fecha+(pide&&!pideSistema(sen,muestra).tarde?': permiso pendiente en la app':''),texto:(dueno?'@'+dueno+'\n\n':'')+(fallo?'El aviso no ha podido llegar al móvil: '+fallo+'.\n\n':'')+(t+(m?'\n'+m:'')).trimStart()+(app?'':'\nLos permisos de Sistema y de Método se dan en la app. No es asesoramiento.\n')}}
/* Lo mismo en unas líneas, para el móvil. f: cierre; pide: Sistema tiene algo que autorizar, hasta lim */
const junta=(L,n=6)=>{const x=L.length>n?[...L.slice(0,n-1),L.length-n+1+' más']:L;return x.length<2?x.join(''):x.slice(0,-1).join(', ')+' y '+x[x.length-1]};
function breve(D){
  const {scan,mot,sen,muestra,reb,fun}=D,a=aviso(D);if(!a)return null;const f=a.fecha,hay=(x,fn)=>x&&x.fecha===f&&fn(x),L=[],s=L=>junta(L.map(x=>x.s));let pide=false,lim=null;
  if(hay(sen,x=>avisoPermiso(x,muestra))){const p=pideSistema(sen,muestra),que=[p.c.length&&'comprar '+s(p.c),p.v.length&&'vender '+s(p.v)].filter(Boolean).join(' y ');pide=!p.tarde;lim=p.lim;
    L.push(p.tarde?`Sistema no ha podido pedirte permiso a tiempo para ${que}.`:`Sistema puede ${que}. Tienes hasta el ${PERM.cuando(lim).replace(/ \d+ de \S+/,'')}.`)}
  if(hay(reb,avisoRebote)){const h=t=>reb.ops.filter(o=>reb.nuevas.includes(o.f)&&o.t===t),P=reb.plan,x=[h('c').length&&'compró '+s(h('c')),h('v').length&&'vendió '+s(h('v'))].filter(Boolean),y=[P.compra.length&&'comprará '+s(P.compra),P.vende.length&&'venderá '+s(P.vende)].filter(Boolean);
    L.push('Rebote: '+(reb.curva.length===1?'empieza con 10.000 €':[x.join(' y '),y.length&&'al abrir '+y.join(' y '),reb.parado&&reb.parado.f===f&&'deja de comprar',!x.length&&!y.length&&reb.mal.length&&'no pudo hacer '+(reb.mal.length>1?reb.mal.length+' operaciones':'una operación')].filter(Boolean).join('; '))+'.')}
  if(hay(mot,avisoMotores)){const r=mot.revs[mot.revs.length-1].normal,n=(k,t)=>k+' '+t+(k===1?'':'s');L.push(`Motores: revisión del mes, ${r.compra.length+r.vende.length?n(r.compra.length,'compra')+' y '+n(r.vende.length,'venta'):'sin cambios'}.`)}
  if(hay(fun,avisoFundamental)){const r=fun.revs[fun.revs.length-1],k=(a,t)=>a+' '+t+(a===1?'':'s');
    L.push('Fundamental: '+(r.tipo==='inicio'?`el ${larga(r.para)} compra ${r.compra.length} empresas y un fondo de Europa`:r.tipo==='liquidez'?`${r.w<r.antes?'baja':'sube'} al ${Math.round(r.w*100)} % lo que invierte`:`revisión de ${larga(r.f).split(' de ')[1]}, ${r.compra.length+r.vende.length?k(r.compra.length,'compra')+' y '+k(r.vende.length,'venta'):'sin cambiar de empresas'}`)+'.')}
  if(hay(scan,avisoSistema))L.push('A punto de romper: '+s(rozan(scan))+'.');
  return{f,pide,lim,titulo:pide?'Falta tu permiso':'Cierre del '+larga(f),cuerpo:L.join('\n')}}
/* Los últimos avisos, para la app: {f: cierre, t: título, b: en unas líneas, x: detalle, lim: hasta cuándo se puede autorizar}. El más nuevo, el primero */
function suma(L,D){const b=breve(D);return b?[{f:b.f,t:'Cierre del '+larga(b.f),b:b.cuerpo,x:aviso(D,'','',true).texto.trim(),lim:b.pide?b.lim:null},...L.filter(y=>y.f!==b.f)].slice(0,GUARDA):L}
if(require.main===module){const [dir,sal]=process.argv.slice(2),lee=f=>{try{return JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))}catch(e){return null}},D={scan:lee('scan.json'),mot:lee('motores.json'),sen:lee('senales.json'),muestra:lee('muestra.json'),reb:lee('rebote.json'),fun:lee('fundamental.json')};
  if(sal==='app'){fs.writeFileSync(path.join(dir,'novedades.json'),JSON.stringify(suma(lee('novedades.json')||[],D)));return}
  const z=lee('avisos.json'),a=aviso(D,process.env.DUENO,z&&z.ok===false&&([404,410].includes(z.r)?'entra en Ajustes, en la app, y vuelve a activar los avisos':'el servicio de avisos ha respondido '+(z.m||z.r||'nada')));
  if(a){fs.writeFileSync(sal,a.texto);process.stdout.write(a.titulo)}}
module.exports={aviso,breve,suma};
