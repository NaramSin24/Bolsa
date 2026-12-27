/* Redacta el aviso por correo: señales del sistema y, a fin de mes, la revisión de Tres Motores. Sin novedades no escribe nada.
   node scan/avisos.js <carpeta de datos> <archivo de salida>  → imprime el título */
const fs=require('fs'),path=require('path');
const {filtrosSistema,filtrar}=require('../buscador.js');
const CERCA=3,MAX=10; // «a punto de romper»: a un 3 % o menos del pivote
const n=(v,d=2)=>v.toFixed(d).replace('.',',').replace('-','−');
function avisoSistema(j){
  const filas=j.filas.map(x=>Object.fromEntries(j.campos.map((c,i)=>[c,x[i]]))),cfg=Object.assign(filtrosSistema(),{roic:''}); // los avisos no exigen ROIC
  const roto=filtrar(filas.filter(f=>f.rompe&&(f.p-f.stop)/f.p<=0.08),Object.assign({},cfg,{bajo:'',stop:'',apto:false})).ok;
  const cerca=filtrar(filas.filter(f=>!f.rompe),Object.assign({},cfg,{bajo:CERCA})).ok;
  if(!roto.length&&!cerca.length)return'';
  let t=(j.alcista?'Mercado **alcista**.':'Mercado **defensivo**: el sistema no abre posiciones.')+'\n';
  if(roto.length&&j.alcista)t+='\n## Han roto hoy con volumen\n\nSi ya lo vigilabas, abre la app y se procesará la compra.\n\n'+roto.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · pivote ${n(f.pivr)} · stop ${n(f.stop)}`).join('\n')+'\n';
  if(cerca.length)t+='\n## A punto de romper\n\nRevisa el gráfico, añádelo a la lista y pulsa Vigilar.\n\n'+cerca.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · a ${n(-f.dpiv,1)} % del pivote ${n(f.piv)} · stop ${n(f.stop)}`).join('\n')+'\n';
  return t}
const NM={T:'Tendencia',C:'Calidad',A:'Accionista'};
const larga=f=>new Date(f+'T12:00:00Z').toLocaleDateString('es-ES',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).replace(',','');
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
/* scan y mot pueden faltar o ser de otro día: solo cuenta lo del último cierre */
function aviso(scan,mot,dueno){
  const fecha=[scan&&scan.fecha,mot&&mot.fecha].filter(Boolean).sort().pop(),t=[mot&&mot.fecha===fecha?avisoMotores(mot):'',scan&&scan.fecha===fecha?avisoSistema(scan):''];
  if(!t[0]&&!t[1])return null;
  return{titulo:'Avisos al cierre del '+fecha,texto:(dueno?'@'+dueno+'\n\n':'')+(t[0]&&t[1]?t[1]+t[0]:t[0].trimStart()||t[1])+'\nNo es asesoramiento.\n'}}
if(require.main===module){const [dir,sal]=process.argv.slice(2),lee=f=>{try{return JSON.parse(fs.readFileSync(path.join(dir,f),'utf8'))}catch(e){return null}},a=aviso(lee('scan.json'),lee('motores.json'),process.env.DUENO);
  if(a){fs.writeFileSync(sal,a.texto);process.stdout.write(a.titulo)}}
module.exports={aviso};
