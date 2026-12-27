/* Redacta el aviso diario con los filtros del sistema. Sin señales no escribe nada. */
const {filtrosSistema,filtrar}=require('../buscador.js');
const CERCA=3,MAX=10; // «a punto de romper»: a un 3 % o menos del pivote
function aviso(j,dueno){
  const filas=j.filas.map(x=>Object.fromEntries(j.campos.map((c,i)=>[c,x[i]]))),cfg=Object.assign(filtrosSistema(),{roic:''}); // los avisos no exigen ROIC
  const roto=filtrar(filas.filter(f=>f.rompe&&(f.p-f.stop)/f.p<=0.08),Object.assign({},cfg,{bajo:'',stop:'',apto:false})).ok;
  const cerca=filtrar(filas.filter(f=>!f.rompe),Object.assign({},cfg,{bajo:CERCA})).ok;
  if(!roto.length&&!cerca.length)return'';
  const n=(v,d=2)=>v.toFixed(d).replace('.',',');
  let t=(dueno?'@'+dueno+'\n\n':'')+(j.alcista?'Mercado **alcista**.':'Mercado **defensivo**: el sistema no abre posiciones.')+'\n';
  if(roto.length&&j.alcista)t+='\n## Han roto hoy con volumen\n\nSi ya lo vigilabas, abre la app y se procesará la compra.\n\n'+roto.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · pivote ${n(f.pivr)} · stop ${n(f.stop)}`).join('\n')+'\n';
  if(cerca.length)t+='\n## A punto de romper\n\nRevisa el gráfico, añádelo a la lista y pulsa Vigilar.\n\n'+cerca.slice(0,MAX).map(f=>`- **${f.s}** cierre ${n(f.p)} $ · a ${n(-f.dpiv,1)} % del pivote ${n(f.piv)} · stop ${n(f.stop)}`).join('\n')+'\n';
  return t+'\nNo es asesoramiento.\n'}
if(require.main===module)process.stdout.write(aviso(JSON.parse(require('fs').readFileSync(process.argv[2],'utf8')),process.env.DUENO));
module.exports={aviso};
