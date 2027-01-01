/* Riesgo abierto, mapa de calor y comparador */

/* ---------- Riesgo abierto ---------- */
// Precio al que saltaría una orden de stop que cierra una posición (null si no es un stop)
function disparoStop(o){
  if(o.tipo==='stop'||o.tipo==='stoplim')return o.stop;
  if(o.tipo==='trailing'){const ref=o.ext||(S.info[o.sym]||{}).precio;return ref?ref*(o.lado==='venta'?1-o.trail/100:1+o.trail/100):null}
  return null}
// La cuenta automática (p.r, p.stop) no tiene órdenes: lleva su stop y vale lo del último cierre
function riesgoAbierto(c){
  let riesgo=0,sin=0;const filas=[];
  for(const p of Object.values(cta(c).pos)){
    const q=cantidad(p.sym,c);if(!q)continue;
    const px=(p.r?null:(S.info[p.sym]||{}).precio)??p.ult,largo=q>0,lado=largo?'venta':'compra';
    const stops=p.stop?[{q:Math.abs(q),px:p.stop}]:S.ordenes.filter(o=>de(o,c)&&o.sym===p.sym&&o.estado==='pendiente'&&o.lado===lado)
      .map(o=>({q:o.q,px:disparoStop(o)})).filter(x=>x.px>0).sort((a,b)=>largo?b.px-a.px:a.px-b.px);
    let resto=Math.abs(q),perdida=0,nivel=null;
    for(const s of stops){const u=Math.min(resto,s.q);if(u<=0)break;
      perdida+=aEUR(u*Math.max(0,largo?px-s.px:s.px-px),p.mon,p.r);resto-=u;if(nivel==null)nivel=s.px}
    const descubierto=resto>1e-9?aEUR(resto*px,p.mon,p.r):0;
    riesgo+=perdida;sin+=descubierto;
    filas.push({sym:p.sym,mon:p.mon,nivel,perdida,descubierto,parcial:resto>1e-9&&nivel!=null})}
  return{riesgo,sin,filas:filas.sort((a,b)=>b.descubierto-a.descubierto||b.perdida-a.perdida)}}
function pintaRiesgo(id,cu){
  const c=$(id),r=riesgoAbierto(cu);
  c.style.display=r.filas.length?'':'none';if(!r.filas.length)return;
  const cap=valorCta(cu)||1;
  c.innerHTML=`<div class="between"><h2>Riesgo abierto</h2><span class="mut small">${esc(NCTA[cu])}</span></div>
    <div class="kv mt"><span>Si saltan todos los stops</span><b class="${r.riesgo?'down':''}">${r.riesgo?'−':''}${eur(r.riesgo)} · ${(r.riesgo*100/cap).toFixed(1).replace('.',',')} %</b></div>
    <div class="kv"><span>Valor sin stop</span><b class="${r.sin?'warn':''}">${eur(r.sin)} · ${(r.sin*100/cap).toFixed(1).replace('.',',')} %</b></div>`+
    r.filas.map(f=>`<div class="it" data-sym="${esc(f.sym)}"><div class="tx"><b>${esc(f.sym)}</b><span>${f.nivel==null?'<span class="warn">Sin stop</span>':'Stop en '+money(f.nivel,f.mon)+(f.parcial?' · <span class="warn">solo cubre una parte</span>':'')}</span></div>
      <div class="vl"><b class="${f.nivel==null?'warn':f.perdida?'down':''}">${f.nivel==null?eur(f.descubierto):(f.perdida?'−':'')+eur(f.perdida)}</b></div></div>`).join('')+
    '<p class="mut small" style="margin:8px 0 0">Desde el precio actual. Con un hueco de apertura podrías perder más. No incluye comisiones ni la cuenta CFD.</p>'}
['riesgoCard','gRie'].forEach(id=>$(id).onclick=e=>{const it=e.target.closest('.it');if(it)abrirGrafico(it.dataset.sym)});

/* ---------- Mapa de calor ---------- */
function renderCalor(){
  const enCartera=new Set(todasPos().map(p=>p.sym)),syms=[...new Set([...enCartera,...S.watch])];
  const dat=syms.map(s=>{const i=S.info[s]||{};return{s,d:i.prev&&i.precio!=null?(i.precio-i.prev)*100/i.prev:null,m:enCartera.has(s)}})
    .sort((a,b)=>(b.d??-1e9)-(a.d??-1e9));
  $('calor').innerHTML=dat.length?'<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(88px,1fr));gap:5px;margin-top:8px">'+dat.map(x=>{
    const a=x.d==null?0:(.22+.68*Math.min(1,Math.abs(x.d)/3)).toFixed(2),col=x.d==null?'var(--card2)':x.d>=0?`rgba(38,194,129,${a})`:`rgba(239,83,80,${a})`;
    return `<button data-sym="${esc(x.s)}" style="border:0;border-radius:10px;padding:10px 4px;background:${col};color:var(--tx);min-width:0"><b style="display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${x.m?'● ':''}${esc(x.s)}</b><span style="font-size:12px">${x.d==null?'—':pct(x.d)}</span></button>`}).join('')+'</div>'
    :'<div class="vacio">Sigue o compra algún valor para verlo aquí.</div>'}
$('calor').onclick=e=>{const b=e.target.closest('button');if(b)abrirGrafico(b.dataset.sym)};

/* ---------- Comparador ---------- */
const CMP_COL=['#3b9eff','#e5a83b','#c792ea'];
const CMP_RAN=[['1M','1mo'],['3M','3mo'],['6M','6mo'],['1A','1y'],['5A','5y']];
let cmpSel=null,cmpRango='6mo',cmpC=null,cmpClave='',cmpPide=0;
const cmpNombre=s=>(IND.find(x=>x[0]===s)||[])[1]||s;
function renderCmp(){
  const syms=[...new Set([...todasPos().map(p=>p.sym),...S.watch,...IND.map(x=>x[0])])];
  if(!cmpSel)cmpSel=syms.slice(0,2);
  cmpSel=cmpSel.filter(s=>syms.includes(s));
  $('cmpSyms').innerHTML=syms.map(s=>`<button class="chip${cmpSel.includes(s)?' on':''}" data-s="${esc(s)}">${esc(cmpNombre(s))}</button>`).join('');
  $('cmpRan').innerHTML=CMP_RAN.map(([n,r])=>`<button class="chip${r===cmpRango?' on':''}" data-r="${r}">${n}</button>`).join('');
  const clave=cmpSel.join()+cmpRango;if(clave!==cmpClave){cmpClave=clave;dibujaCmp()}}
async function dibujaCmp(){
  const n=++cmpPide,sel=[...cmpSel],ley=$('cmpLey');
  if(cmpC){cmpC.remove();cmpC=null}
  if(!sel.length){ley.textContent='Toca un valor para compararlo.';return}
  ley.textContent='Cargando…';
  const res=await Promise.all(sel.map(s=>chart(s,'interval='+(cmpRango==='5y'?'1wk':'1d')+'&range='+cmpRango)));
  if(n!==cmpPide)return;
  const series=sel.map((s,k)=>{const r=res[k];if(!r)return null;const gmt=(r.meta&&r.meta.gmtoffset)||0,m=new Map();
    for(const b of barras(r)){const d=new Date((b.t+gmt)*1000);if(cmpRango==='5y')d.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7);m.set(d.toISOString().slice(0,10),b.c)}
    return m.size?{s,col:CMP_COL[k],m}:null}).filter(Boolean);
  if(!series.length){ley.textContent='No se pudieron cargar los datos. Prueba otra vez.';cmpClave='';return}
  // misma fecha de partida para todos: la primera en la que hay dato de cada uno
  const ini=series.map(x=>[...x.m.keys()][0]).sort().pop();
  cmpC=LightweightCharts.createChart($('cmpChart'),{autoSize:false,width:$('cmpChart').clientWidth||320,height:240,layout:{background:{type:'solid',color:'transparent'},textColor:'#8aa0b3',fontSize:11},
    grid:{vertLines:{color:'#1c2f40'},horzLines:{color:'#1c2f40'}},rightPriceScale:{borderColor:'#24394c'},timeScale:{borderColor:'#24394c'},handleScroll:{vertTouchDrag:false},
    localization:{locale:'es-ES',priceFormatter:p=>pct(p,1)}});
  const fin=[];
  for(const x of series){const pts=[...x.m].filter(([d])=>d>=ini);if(!pts.length)continue;const base=pts[0][1];
    const data=pts.map(([time,c])=>({time,value:(c/base-1)*100}));
    cmpC.addLineSeries({color:x.col,lineWidth:2,priceLineVisible:false,lastValueVisible:false}).setData(data);
    fin.push(`<span style="color:${x.col};font-weight:700;margin-right:10px;white-space:nowrap">${esc(cmpNombre(x.s))} ${pct(data[data.length-1].value,1)}</span>`)}
  cmpC.timeScale().fitContent();
  const falta=sel.filter(s=>!series.some(x=>x.s===s));
  ley.innerHTML=fin.join('')+`<div class="mut">Desde el ${ini.split('-').reverse().join('/')}, en la divisa de cada uno${falta.length?' · sin datos: '+esc(falta.join(', ')):''}.</div>`}
$('cmpSyms').onclick=e=>{const s=e.target.dataset.s;if(!s)return;
  if(cmpSel.includes(s))cmpSel=cmpSel.filter(x=>x!==s);else if(cmpSel.length<3)cmpSel.push(s);else return toast('Máximo 3: quita uno antes',1);renderCmp()};
$('cmpRan').onclick=e=>{const r=e.target.dataset.r;if(r){cmpRango=r;renderCmp()}};

/* ---------- Enganche con las vistas ---------- */
{const car=renderCar,mer=renderMer;
renderCar=function(){car();pintaRiesgo('riesgoCard','')};
renderMer=function(){mer();renderCalor();renderCmp()};}
