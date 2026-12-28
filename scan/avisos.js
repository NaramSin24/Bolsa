/* Redacta el aviso por correo: lo que hace la cuenta de Sistema, lo que está a punto de romper y, a fin de mes, la revisión de Tres Motores.
   Sin novedades no escribe nada.
   node scan/avisos.js <carpeta de datos> <archivo de salida>  → imprime el título */
const fs=require('fs'),path=require('path');
const {filtrosSistema,filtrar}=require('../buscador.js'),{sigue}=require('./motores.js');
const CERCA=3,MAX=10; // «a punto de romper»: a un 3 % o menos del pivote
const n=(v,d=2)=>v.toFixed(d).replace('.',',').replace('-','−');
const larga=f=>new Date(f+'T12:00:00Z').toLocaleDateString('es-ES',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).replace(',','');
/* Operaciones de la cuenta automática en el último cierre y órdenes para la próxima apertura */
function avisoCuenta(a){
  const hoy=t=>a.ops.filter(o=>o.f===a.fecha&&o.t===t),c=hoy('c'),v=hoy('v'),sale=a.pos.filter(p=>p.salir),u=a.curva[a.curva.length-1][1],g=(u/1e4-1)*100,acc=q=>n(q,q%1?2:0)+(q===1?' acción':' acciones');
  if(!c.length&&!v.length&&!sale.length&&!a.pend.length)return'';
  let t=`\n## Cuenta de Sistema\n\nVa en ${Math.round(u).toLocaleString('es-ES',{useGrouping:'always'})} € (${g>=0?'+':''}${n(g,1)} %), ${a.pos.length?'con '+a.pos.length+(a.pos.length>1?' posiciones':' posición'):'sin posiciones'}. Dinero ficticio.\n`;
  const L=(tit,x)=>{if(x.length)t+=`\n**${tit}**\n\n`+x.join('\n')+'\n'},ap='el '+larga(sigue(a.fecha))+' al abrir';
  L('Compra '+ap,a.pend.map(o=>`- **${o.s}** ${o.n}: ${acc(o.q)}, stop ${n(o.st)} $`));
  L('Vende '+ap,sale.map(p=>`- **${p.s}** ${p.n}: ${p.salir}`));
  L('Ha comprado hoy',c.map(o=>`- **${o.s}** ${o.n}: ${acc(o.q)} a ${n(o.p)} $, stop ${n(o.st)} $`));
  L('Ha vendido hoy',v.map(o=>`- **${o.s}** ${o.n}: ${o.pc>0?'+':''}${n(o.pc,1)} % (${o.m})`));
  return t}
/* Candidatas para quien prefiera elegir a mano: cumplen también los años de beneficio creciente */
function avisoSistema(j){
  const filas=j.filas.map(x=>Object.fromEntries(j.campos.map((c,i)=>[c,x[i]]))),cfg=Object.assign(filtrosSistema(),{roic:'',bajo:CERCA}); // los avisos no exigen ROIC
  const cerca=filtrar(filas.filter(f=>!f.rompe),cfg).ok;if(!cerca.length)return'';
  let t='';
  if(cerca.length)t+='\n## A punto de romper\n\nSi rompen con volumen, Sistema las compra solo mientras tenga hueco. Si prefieres elegir tú, añádelas a tu lista y pulsa Vigilar.\n\n'+cerca.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · a ${n(-f.dpiv,1)} % del pivote ${n(f.piv)} · stop ${n(f.stop)}`).join('\n')+'\n';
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
function aviso(scan,mot,dueno,cta){
  const fecha=[scan,mot,cta].map(x=>x&&x.fecha).filter(Boolean).sort().pop(),de=(x,fn)=>x&&x.fecha===fecha?fn(x):'',t=de(cta,avisoCuenta)+de(scan,avisoSistema)+de(mot,avisoMotores);
  if(!t)return null;const m=scan&&scan.fecha===fecha?(scan.alcista?'Mercado **alcista**.':'Mercado **defensivo**: Sistema no abre posiciones.')+'\n':'';
  return{titulo:'Avisos al cierre del '+fecha,texto:(dueno?'@'+dueno+'\n\n':'')+(m+t).trimStart()+'\nNo es asesoramiento.\n'}}
if(require.main===module){const [dir,sal]=process.argv.slice(2),lee=f=>{try{return JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))}catch(e){return null}},a=aviso(lee('scan.json'),lee('motores.json'),process.env.DUENO,lee('sistema.json'));
  if(a){fs.writeFileSync(sal,a.texto);process.stdout.write(a.titulo)}}
module.exports={aviso};
