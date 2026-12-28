/* Redacta el aviso por correo: lo que la cuenta de Sistema pide permiso para hacer, cómo va, lo que hace Rebote, lo que está a punto de romper y, a fin de mes, la revisión de Tres Motores.
   Sin novedades no escribe nada.
   node scan/avisos.js <carpeta de datos> <archivo de salida>  → imprime el título */
const fs=require('fs'),path=require('path');
const {filtrosSistema,filtrar}=require('../buscador.js'),PERM=require('../permiso.js');
const CERCA=3,MAX=10; // «a punto de romper»: a un 3 % o menos del pivote
const n=(v,d=2)=>v.toFixed(d).replace('.',',').replace('-','−');
const larga=f=>new Date(f+'T12:00:00Z').toLocaleDateString('es-ES',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).replace(',','');
const mil=v=>Math.round(v).toLocaleString('es-ES',{useGrouping:'always'}),acc=q=>n(q,q%1?2:0)+(q===1?' acción':' acciones'),sig=v=>(v>0?'+':'')+n(v,1)+' %';
/* Lo que Sistema quiere hacer en la próxima apertura, numerado para contestar */
function avisoPermiso(a){
  if(!a.prop)return'';const L=a.prop.lista,cuando=PERM.cuando(Date.parse(a.prop.lim)),k=L.length;
  const que=x=>x.t==='c'?`Comprar **${x.s}** (${x.n}): ${acc(x.q)}, unos ${mil(x.e)} €. Con el stop en ${n(x.st)} $; si salta, perderías unos ${mil(x.rg)} €.${x.dep?' Solo cabe si autorizas también una venta.':''}`
    :`Vender **${x.s}** (${x.n}): ${acc(x.q)}, unos ${mil(x.e)} €. ${x.m==='cierre semanal bajo MM50'?'Ha cerrado la semana por debajo de su media de 50 sesiones':x.m}. La operación va ${sig(x.pc)}.`;
  return`\n## Sistema te pide permiso\n\n${L.map((x,i)=>`${i+1}. ${que(x)}`).join('\n')}\n\nContesta a este correo **antes del ${cuando}**, la hora a la que abre la bolsa:\n\n- **sí**${k>1?': '+(k===2?'las dos':'todas'):''}\n- **no**${k>1?': ninguna':''}\n${k>1?`- **sí ${k}**: solo la ${k}\n`:''}\n`+
    `Si no contestas, no se hace nada.${L.some(x=>x.t==='c')?' El permiso para comprar incluye el stop: si el precio cae hasta él, vende sin preguntarte. Si abre a más de un 5 % por encima del punto de ruptura, no compra.':''}\n\nEscribe solo eso, sin firma: GitHub publica las respuestas.\n`}
/* Cómo va la cuenta y qué ha pasado en la última sesión */
function avisoCuenta(a){
  const hoy=t=>a.ops.filter(o=>o.f===a.fecha&&o.t===t),c=hoy('c'),v=hoy('v'),mal=a.fallidas||[],u=a.curva[a.curva.length-1][1];
  if(!c.length&&!v.length&&!mal.length&&!a.prop)return'';
  const t=(tit,x)=>x.length?`\n**${tit}**\n\n`+x.join('\n')+'\n':'',nom=s=>[...a.pos,...a.ops.slice().reverse()].find(x=>x.s===s);
  return avisoPermiso(a)+`\n## Cuenta de Sistema\n\nVa en ${mil(u)} € (${sig((u/1e4-1)*100)}), con ${a.pos.length?a.pos.length+(a.pos.length>1?' posiciones':' posición')+' y ':''}${mil(a.efe)} € en el fondo del S&P 500. Dinero ficticio.\n`+
    t('Ha comprado hoy',c.map(o=>`- **${o.s}** ${o.n}: ${acc(o.q)} a ${n(o.p)} $, stop ${n(o.st)} $`))+
    t('Ha vendido hoy',v.map(o=>`- **${o.s}** ${o.n}: ${sig(o.pc)} (${o.m})`))+
    t('No se ha hecho',mal.map(([s,r,k])=>`- ${k==='v'?'Vender':'Comprar'} **${s}**${nom(s)?' '+nom(s).n:''}: ${r}`))}
/* Rebote opera solo: lo que ha hecho hoy y lo que hará en la próxima apertura. Las noches sin operaciones no dice nada */
const SALE={rebote:'ya ha rebotado',plazo:'lleva 10 sesiones'},PARO={media:'tras 200 operaciones, la media es de pérdida',caida:'ha caído más de un 45 % desde su máximo'};
function avisoRebote(r){
  const hoy=t=>r.ops.filter(o=>r.nuevas.includes(o.f)&&o.t===t),c=hoy('c'),v=hoy('v'),P=r.plan,dia=r.nuevas.length>1?` en las últimas ${r.nuevas.length} sesiones`:' hoy',u=r.curva[r.curva.length-1],nace=r.curva.length===1,paro=r.parado&&r.parado.f===r.fecha,k=r.pos.length,
    tiene=[k?k+(k>1?' posiciones':' posición'):'',r.fondo>1?mil(r.fondo/r.eur)+' € en el fondo del S&P 500':r.efe>u[2]/50?mil(r.efe/r.eur)+' € en efectivo':''].filter(Boolean);
  if(!c.length&&!v.length&&!P.vende.length&&!P.compra.length&&!r.mal.length&&!nace&&!paro)return'';
  const t=(tit,x)=>x.length?`\n**${tit}**\n\n`+x.join('\n')+'\n':'',de=x=>`**${x.s}** ${x.n}`,nom=s=>[...r.pos,...r.lista,...r.ops.slice().reverse()].find(x=>x.s===s)||{s,n:''};
  return`\n## Rebote\n\n${nace?'Empieza hoy con 10.000 € ficticios, ya cambiados a dólares.':`Va en ${mil(u[1])} € (${sig((u[1]/1e4-1)*100)}): ${tiene.join(' y ')||'todo en efectivo'}. Dinero ficticio.`} Opera solo: no tienes que contestar.\n`+
    (paro?`\n**Deja de comprar**: ${PARO[r.parado.m]}. Es una de sus dos señales de parada.\n`:'')+
    t('Ha comprado'+dia,c.map(o=>`- ${de(o)}: ${acc(o.q)} a ${n(o.p)} $`))+
    t('Ha vendido'+dia,v.map(o=>`- ${de(o)}: ${sig(o.pc)} en ${o.ses} ${o.ses===1?'sesión':'sesiones'}`))+
    t('No se ha hecho',r.mal.map(([s,m,q])=>`- ${q==='v'?'Vender':'Comprar'} ${de(nom(s)).trim()}: ${m}`))+
    t(`Hará al abrir la bolsa, el ${PERM.cuando(PERM.apertura(P.para))}`,[...P.vende.map(o=>`- Vender ${de(nom(o.s))}: ${SALE[o.m]||o.m}`),...P.compra.map(o=>`- Comprar ${de(o)}: ${acc(o.q)}, unos ${mil(o.v/r.eur)} €`),
      ...(nace&&P.fondo>0?[`- Poner unos ${mil(P.fondo/r.eur)} € en el fondo del S&P 500, donde espera el dinero parado`]:[])])}
/* Candidatas para quien prefiera elegir a mano: cumplen también los años de beneficio creciente */
function avisoSistema(j){
  const filas=j.filas.map(x=>Object.fromEntries(j.campos.map((c,i)=>[c,x[i]]))),cfg=Object.assign(filtrosSistema(),{roic:'',bajo:CERCA}); // los avisos no exigen ROIC
  const cerca=filtrar(filas.filter(f=>!f.rompe),cfg).ok;if(!cerca.length)return'';
  let t='';
  if(cerca.length)t+='\n## A punto de romper\n\nSi rompen con volumen y queda hueco, Sistema te pedirá permiso para comprarlas.\n\n'+cerca.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · a ${n(-f.dpiv,1)} % del pivote ${n(f.piv)} · stop ${n(f.stop)}`).join('\n')+'\n';
  return t}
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
/* Los archivos pueden faltar o ser de otro día: solo cuenta lo del último cierre */
function aviso(scan,mot,dueno,cta,reb){
  const fecha=[scan,mot,cta,reb].map(x=>x&&x.fecha).filter(Boolean).sort().pop(),de=(x,fn)=>x&&x.fecha===fecha?fn(x):'',t=de(cta,avisoCuenta)+de(reb,avisoRebote)+de(scan,avisoSistema)+de(mot,avisoMotores);
  if(!t)return null;const m=scan&&scan.fecha===fecha?(scan.alcista?'Mercado **alcista**.':'Mercado **defensivo**: Sistema no abre posiciones.')+'\n':'';
  return{titulo:PERM.TITULO+fecha+(cta&&cta.fecha===fecha&&cta.prop?': falta tu permiso':''),texto:(dueno?'@'+dueno+'\n\n':'')+(t+(m?'\n'+m:'')).trimStart()+'\nMétodo no pregunta por correo, sino en la app. No es asesoramiento.\n'}}
if(require.main===module){const [dir,sal]=process.argv.slice(2),lee=f=>{try{return JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))}catch(e){return null}},a=aviso(lee('scan.json'),lee('motores.json'),process.env.DUENO,lee('sistema.json'),lee('rebote.json'));
  if(a){fs.writeFileSync(sal,a.texto);process.stdout.write(a.titulo)}}
module.exports={aviso};
