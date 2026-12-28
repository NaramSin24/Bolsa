/* Buscador de acciones: lee el análisis nocturno y aplica los filtros en el móvil */
const SCAN_URL='https://raw.githubusercontent.com/NaramSin24/Bolsa/datos/scan.json';
let scan=null,scanN=30;
const filtrosAct=()=>Object.assign(filtrosSistema(),sis().filtros||{});
function pintaFiltros(){const cfg=filtrosAct();
  $('bqFil').innerHTML=FILTROS.map(([k,n])=>`<label for="bq_${k}">${n}</label><input id="bq_${k}" data-k="${k}" type="number" inputmode="decimal" placeholder="sin filtro" value="${cfg[k]===''?'':esc(cfg[k])}">`).join('')+
    CASILLAS.map(([k,n])=>`<label style="display:flex;gap:8px;align-items:center;font-size:14px;color:var(--tx);font-weight:500;margin-top:12px"><input type="checkbox" data-k="${k}" style="width:auto"${cfg[k]?' checked':''}> ${n}</label>`).join('')}
function leerFiltros(){const c={};$('bqFil').querySelectorAll('input').forEach(e=>c[e.dataset.k]=e.type==='checkbox'?e.checked:(e.value.trim()===''?'':num(e.value)));sis().filtros=c;save()}
async function cargarScan(){
  if(scan&&Date.now()-scan.t<30*6e4)return scan;
  const r=await fetch(SCAN_URL+'?_='+Math.floor(Date.now()/6e5),{cache:'no-store'});if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();
  return scan={t:Date.now(),fecha:j.fecha,alcista:j.alcista,spy:j.spy,filas:j.filas.map(x=>Object.fromEntries(j.campos.map((c,i)=>[c,x[i]])))}}
const opc=(v,s='')=>v==null?'—':Math.round(v)+s;
function pintaRes(){
  const {ok,solo}=filtrar(scan.filas,filtrosAct()),viejo=Date.now()-Date.parse(scan.fecha)>5*864e5;
  $('bqRes').innerHTML=`<p class="mut small mt">Cierre del ${scan.fecha.split('-').reverse().join('/')} · <b>${ok.length}</b> de ${scan.filas.length} cumplen</p>`+
    (viejo?'<div class="aviso">Los datos tienen varios días: revisa en GitHub la tarea «Buscador».</div>':'')+
    ok.slice(0,scanN).map(f=>`<div class="it" data-sym="${esc(f.s)}"><div class="tx"><b>${esc(f.s)} <span class="mut small">${n2(f.p)} $</span></b><span>${esc(f.n)}</span><span>mom ${opc(f.mom)} · FR ${opc(f.rs)} · pivote ${f.dpiv>0?'+':''}${n1(f.dpiv)} % · stop ${n1(f.dstop)} %</span><span>trim. ${opc(f.c,' %')} · ${opc(f.a)} años · ROIC ${opc(f.roic,' %')}</span></div><button class="sm fit" data-add="${esc(f.s)}">+ Lista</button></div>`).join('')+
    (ok.length>scanN?'<button id="bqMas" class="mt" style="width:100%">Ver más</button>':'')+
    (ok.length<5&&solo.length?'<div class="aviso">Lo que más descarta: '+solo.slice(0,3).map(([n,k])=>`${esc(n)} (+${k} si lo quitas)`).join('; ')+'.</div>':'')}
async function buscarAcciones(){
  leerFiltros();scanN=30;$('bqBtn').disabled=true;$('bqRes').innerHTML='<div class="mut small mt">Cargando…</div>';
  try{await cargarScan();pintaRes()}catch(e){console.log(e);$('bqRes').innerHTML='<div class="aviso">Todavía no hay datos del buscador o no llegan. Prueba en un rato.</div>'}
  $('bqBtn').disabled=false}
$('bqBtn').onclick=buscarAcciones;
$('bqReset').onclick=()=>{delete sis().filtros;save();pintaFiltros();if(scan)pintaRes()};
$('bqRes').onclick=e=>{if(e.target.id==='bqMas'){scanN+=30;return pintaRes()}
  const a=e.target.dataset.add;if(a){const f=scan.filas.find(x=>x.s===a);return editarFila({sym:a,pivot:f.piv,stop:f.stop})}
  const it=e.target.closest('.it');if(it)abrirGrafico(it.dataset.sym)};
