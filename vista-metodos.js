/* Pantalla de métodos (usa las funciones de index.html) */
let mEd=null,probando=false;
const metodos=()=>S.metodos||(S.metodos=[Object.assign({},METODO0)]);
const nomMet=id=>id==='sistema'?'Sistema':id==='metodo'&&NCTA.metodo?NCTA.metodo:(metodos().find(m=>m.id===id)||{}).nombre||(id?'Método borrado':'Sin método');
const n1=n=>n.toFixed(1).replace('.',','),n2=n=>n.toFixed(2).replace('.',',');
function textoMet(m){return({ruptura:'Ruptura '+m.n+'d',media:'Recupera media '+m.n,rsi:'Rebote RSI'})[m.entrada]+' · stop '+(m.stopTipo==='pct'?m.stopV+' %':m.stopV+' % bajo soporte '+m.stopN+'d')+
  (m.objetivo?' · objetivo '+m.objetivo+'R':'')+(m.salidaMedia?' · sale bajo media '+m.salidaMedia:'')+' · riesgo '+m.riesgo+' %'}
function renderMet(){
  $('mLista').innerHTML=metodos().map(m=>`<div class="it" data-m="${m.id}"><div class="tx"><b>${esc(m.nombre)}</b><span>${esc(textoMet(m))}</span></div><button class="sm fit">Editar</button></div>`).join('')||'<div class="vacio">Crea tu primer método.</div>';
  const s=$('pMet').value;$('pMet').innerHTML=metodos().map(m=>`<option value="${m.id}">${esc(m.nombre)}</option>`).join('');if(metodos().some(m=>m.id===s))$('pMet').value=s;
  if(!$('pSyms').value)$('pSyms').value=S.watch.filter(x=>!/^\^|=/.test(x)).join(', ');
  // Operaciones ficticias por método
  const g={};for(const x of S.movs.filter(x=>x.mets))for(const [id,pl] of Object.entries(x.mets)){const a=g[id]||(g[id]={n:0,g:0,pl:0});a.n++;if(pl>0)a.g++;a.pl+=pl}
  $('mReal').innerHTML=Object.keys(g).length?'<table><tr><th>Método</th><th class="r">Cierres</th><th class="r">Aciertos</th><th class="r">Resultado</th></tr>'+Object.entries(g).map(([id,a])=>`<tr><td>${esc(nomMet(id==='-'?'':id))}</td><td class="r">${a.n}</td><td class="r">${Math.round(a.g*100/a.n)} %</td><td class="r ${cls(a.pl)}">${eur(a.pl)}</td></tr>`).join('')+'</table>':'<div class="mut small">Elige el método al comprar y aquí se comparará el resultado de cada uno.</div>'}
const CAMPOS=['nombre','entrada','n','tendencia','stopTipo','stopN','stopV','objetivo','salidaMedia','maxDias','riesgo'];
function editarMet(m){mEd=m?m.id:null;const v=m||Object.assign({},METODO0,{nombre:''});
  for(const k of CAMPOS){const e=$('f_'+k);if(e.type==='checkbox')e.checked=!!v[k];else e.value=v[k]}
  $('fBorrar').style.display=m?'block':'none';$('fModal').classList.add('on')}
function guardarMet(){const v={};for(const k of CAMPOS){const e=$('f_'+k);v[k]=e.type==='checkbox'?e.checked:e.type==='number'?Math.max(0,num(e.value)):e.value.trim()}
  if(!v.nombre)return toast('Ponle un nombre',1);
  if(!(v.riesgo>0&&v.n>=2&&v.stopN>=2))return toast('Revisa los días y el riesgo',1);
  if(v.stopTipo==='pct'&&!(v.stopV>0&&v.stopV<100))return toast('El stop en % debe ser mayor que 0',1);
  if(!v.objetivo&&!v.salidaMedia&&!v.maxDias)toast('Sin salida: solo venderá al tocar el stop');
  if(mEd)Object.assign(metodos().find(m=>m.id===mEd),v);else metodos().push(Object.assign({id:nid('me')},v));
  save();$('fModal').classList.remove('on');renderMet()}
async function lanzarPrueba(){
  if(probando)return;const m=metodos().find(x=>x.id===$('pMet').value);if(!m)return toast('Crea un método',1);
  const syms=[...new Set($('pSyms').value.split(/[,;\s]+/).map(x=>x.trim().toUpperCase()).filter(Boolean))].slice(0,15);
  if(!syms.length)return toast('Escribe algún símbolo',1);
  probando=true;$('pBtn').disabled=true;const anos=+$('pAnos').value,out=$('pRes'),filas=[];
  const desdeT=Date.now()/1000-anos*365.25*86400,p1=Math.floor(desdeT-420*86400),p2=Math.floor(Date.now()/1000);
  try{
    const velas=async s=>{const r=await chart(s,'interval=1d&period1='+p1+'&period2='+p2);return r?{r,bs:barras(r)}:null};
    out.innerHTML='<div class="mut small mt">Descargando índice…</div>';
    const idx=await velas(S.cfg.bench);
    for(const [k,sym] of syms.entries()){
      out.innerHTML=`<div class="mut small mt">Probando ${esc(sym)} (${k+1} de ${syms.length})…</div>`;
      const d=await velas(sym);if(!d||d.bs.length<60){filas.push({sym,error:'sin datos'});continue}
      const mon=(d.r.meta&&d.r.meta.currency)||'USD',tc=await tasa(mon);if(tc==null){filas.push({sym,error:'sin tipo de cambio'});continue}
      const porEuro=tc*factorSub(mon),fx=divisaReal(mon)!=='EUR'?num(S.cfg.fx)/100:0,itf=S.cfg.itf&&/\.MC$/.test(sym)?0.001:0;
      const desde=d.bs.findIndex(b=>b.t>=desdeT);
      const res=probar(d.bs,m,{capital:S.cfg.capital*porEuro,slip:num(S.cfg.slip),frac:S.cfg.frac,desde:Math.max(0,desde-1),
        coste:v=>comision(v/porEuro,sym,undefined,porEuro)*porEuro+v*(fx+itf)});/* ITF: 0,2 % solo al comprar, repartido entre compra y venta */
      if(idx){const b0=idx.bs.find(b=>b.t>=res.desde)||idx.bs[0];res.indice=(idx.bs[idx.bs.length-1].c/b0.c-1)*100}
      filas.push({sym,res})}
    pintaPrueba(filas,m)
  }catch(e){console.log(e);out.innerHTML='<div class="aviso">La prueba ha fallado. Inténtalo otra vez.</div>'}
  probando=false;$('pBtn').disabled=false}
function pintaPrueba(filas,m){
  const ok=filas.filter(f=>f.res),out=$('pRes'),kv=(k,v)=>`<div class="kv"><span>${k}</span><b>${v}</b></div>`,sp=v=>`<span class="${cls(v)}">${pct(v,1)}</span>`;
  if(!ok.length){out.innerHTML='<div class="aviso">No han llegado datos de ningún valor. Prueba en un rato.</div>';return}
  const ops=ok.flatMap(f=>f.res.ops),med=k=>ok.reduce((s,f)=>s+(f.res[k]||0),0)/ok.length,gan=ops.filter(o=>o.pl>0),per=ops.filter(o=>o.pl<=0),mp=a=>a.length?a.reduce((s,o)=>s+o.pct,0)/a.length:0;
  let h='<div class="mt">'+kv('Operaciones',ops.length)+kv('Aciertos',ops.length?Math.round(gan.length*100/ops.length)+' %':'—')+kv('Ganancia / pérdida media',sp(mp(gan))+' / '+sp(mp(per)))+
    kv('Resultado medio por operación',ops.length?n2(ops.reduce((s,o)=>s+o.r,0)/ops.length)+' R':'—')+kv('Peor racha de pérdidas',Math.max(...ok.map(f=>f.res.peor))+' seguidas')+
    kv('Rentabilidad media del método',sp(med('rent')))+kv('Peor caída',sp(Math.min(...ok.map(f=>f.res.dd))))+kv('Comprar y mantener (media)',sp(med('mantener')))+
    (ok[0].res.indice!=null?kv('Índice de referencia',sp(med('indice'))):'')+'</div>';
  if(ops.length<30)h+=`<div class="aviso">Solo ${ops.length} operaciones: muy pocas para sacar conclusiones. Añade valores o años.</div>`;
  h+='<table class="mt"><tr><th>Valor</th><th class="r">Ops.</th><th class="r">Método</th><th class="r">Mantener</th><th class="r">Caída</th></tr>'+filas.map(f=>f.res?
    `<tr><td>${esc(f.sym)}${f.res.abierta?' *':''}</td><td class="r">${f.res.ops.length}</td><td class="r">${sp(f.res.rent)}</td><td class="r">${sp(f.res.mantener)}</td><td class="r">${n1(f.res.dd)} %</td></tr>`:
    `<tr><td>${esc(f.sym)}</td><td colspan="4" class="mut">${f.error}</td></tr>`).join('')+'</table>';
  h+='<p class="mut small">* termina con una posición abierta. Cada valor se prueba por separado con todo el capital inicial. Incluye comisiones, deslizamiento y cambio de divisa (al tipo de hoy). No incluye dividendos. Acertar en el pasado no garantiza nada.</p>';
  out.innerHTML=h}
$('mNuevo').onclick=()=>editarMet();$('fClose').onclick=()=>$('fModal').classList.remove('on');$('fGuardar').onclick=guardarMet;
$('mLista').onclick=e=>{const it=e.target.closest('.it');if(it)editarMet(metodos().find(m=>m.id===it.dataset.m))};
$('fBorrar').onclick=()=>{if(!confirm('¿Borrar este método?'))return;S.metodos=metodos().filter(m=>m.id!==mEd);save();$('fModal').classList.remove('on');renderMet()};
$('pBtn').onclick=lanzarPrueba;
