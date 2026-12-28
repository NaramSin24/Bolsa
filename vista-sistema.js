/* Sistema CANSLIM-Momentum: la cuenta que opera sola (cuenta-auto.js) y, a mano, lista semanal, vigilancia, gestión, ranking y prueba.
   Lo elegido a mano va a la cuenta 'sistema', «Sistema a mano» */
const sis=()=>{const s=S.sis||(S.sis={});s.lista||(s.lista=[]);s.pos||(s.pos={});s.cerradas||(s.cerradas=[]);return s};
const CHECK=[['c','C · BPA trimestral +20 %'],['a','A · BPA anual creciendo 5 años'],['n','N · Catalizador nuevo'],['sd','S · Volumen seco en la base'],['l','L · Líder, fuerza relativa > 80'],['i','I · Fondos entrando'],['roic','ROIC > 25 % (Greenblatt)'],['z','Zacks Rank 1 o 2'],['base','Base válida: copa con asa, doble suelo o plana']];
const conGmt=(r,bs)=>{const g=(r.meta&&r.meta.gmtoffset)||0;bs.forEach(b=>b.gmt=g);return bs};
async function diarias(sym,desde){const r=await chart(sym,'interval=1d&events=split&period1='+Math.floor(desde)+'&period2='+Math.floor(Date.now()/1000));if(!r)return null;
  const bs=conGmt(r,barras(r)),tp=r.meta&&r.meta.currentTradingPeriod&&r.meta.currentTradingPeriod.regular;
  // la vela de hoy no cuenta hasta que cierra el mercado
  const u=bs[bs.length-1];let hoy=null;if(u&&tp&&Date.now()/1000<tp.end&&u.t>=tp.start-3600)hoy=bs.pop();
  return{r,bs,hoy}}
async function mirarRegimen(forzar){const s=sis();if(!forzar&&s.reg&&Date.now()-s.reg.t<3*36e5)return s.reg;
  try{const j=await cargarScan();if(j.spy&&Date.now()-Date.parse(j.fecha)<5*864e5)return s.reg={t:Date.now(),c:j.spy.c,m:j.spy.m,alcista:j.alcista}}catch(e){} // lo calcula la tarea nocturna
  const d=await diarias('SPY',Date.now()/1000-420*86400);if(!d||d.bs.length<200)return s.reg||null;
  const i=d.bs.length-1,m=mediaC(d.bs,i,200);return s.reg={t:Date.now(),c:d.bs[i].c,m,alcista:d.bs[i].c>m}}
function sisEjecutada(o,precio,t){ // llamada tras ejecutar una compra del sistema
  const hija=S.ordenes.find(x=>x.padre===o.id&&x.tipo==='stop'),r=tasaYa(o.mon)||1;
  if(hija)hija.sis=true; // sus salidas las decide gestionSistema, sesión a sesión
  sis().pos[o.sym]={t,stop:o.sl,oco:hija&&hija.oco,riesgoEur:+(o.q*(precio-o.sl)/(r*factorSub(o.mon))).toFixed(2),base:precio,lider:false,arriba:false,rev:0,pl:0,nombre:o.nombre}}
function sisCierre(sym,pl,motivo,t){const s=sis(),p=s.pos[sym];if(!p)return;p.pl+=pl;if(cantidad(sym,'sistema')>1e-9)return;
  s.lista.filter(f=>f.sym===sym).forEach(f=>f.usada=true);
  s.cerradas.push({sym,ent:p.t,sal:t,eur:+p.pl.toFixed(2),r:p.riesgoEur>0?p.pl/p.riesgoEur:0,motivo});delete s.pos[sym]}
async function gestionSistema(){
  const s=sis();let n=0;
  if(s.lista.length||Object.keys(s.pos).length){const reg=await mirarRegimen();
    if(reg&&!reg.alcista)S.ordenes.filter(o=>o.estado==='pendiente'&&o.met==='sistema'&&!o.cierra).forEach(o=>{o.estado='cancelada';o.motivoFin='Mercado defensivo (SPY bajo MM200)';o.tFin=Date.now();n++})}
  for(const [sym,p] of Object.entries(s.pos)){
    const pos=posDe(sym,'sistema');if(!pos||cantidad(sym,'sistema')<=0){delete s.pos[sym];continue}
    const d=await diarias(sym,p.t/1000-120*86400);if(!d)continue;
    const bs=d.hoy?d.bs.concat(d.hoy):d.bs,cerradas=d.bs.length;if(!bs.length)continue;
    const ei=bs.findIndex(b=>dia(b)>=dia({t:p.t/1000,gmt:bs[0].gmt}));if(ei<0)continue;
    const k=p.base?pos.lotes[0].p/p.base:1;p.base=pos.lotes[0].p; // tras un split el stop se ajusta igual que la compra
    if(Math.abs(k-1)>1e-6){p.stop*=k;S.ordenes.filter(o=>o.sym===sym&&o.sis&&o.estado==='pendiente').forEach(o=>o.stop*=k)}
    const est={px:pos.lotes[0].p,stop:p.stop,i:ei,lider:p.lider,arriba:p.arriba,salir:p.salir||null};
    let venta=null,cuando=0,j=ei;while(p.rev&&j<bs.length&&bs[j].t<=p.rev)j++;
    for(;j<cerradas&&!venta;j++){const antes=est.lider;venta=sesion(est,bs,j,SIS0);cuando=bs[j].t;
      if(!venta){p.rev=bs[j].t;if(est.lider&&!antes)toast(sym+': posible líder, no se vende en el objetivo')}}
    // sesión en curso: solo venta pendiente a la apertura o stop tocado
    if(!venta&&d.hoy&&cerradas>=ei){const h=d.hoy;cuando=h.t;
      if(est.salir&&cerradas>ei)venta={px:h.o,motivo:est.salir};else if(h.l<=est.stop)venta={px:cerradas>ei?Math.min(h.o,est.stop):est.stop,motivo:est.stop>=est.px?'break-even':'stop'}}
    Object.assign(p,{stop:est.stop,lider:est.lider,arriba:est.arriba,salir:est.salir});
    const sl=S.ordenes.find(o=>o.sym===sym&&o.oco===p.oco&&o.tipo==='stop'&&o.estado==='pendiente');
    if(sl&&p.stop>sl.stop){sl.stop=p.stop;sl.nota='Break-even'}
    if(venta){const t=Math.max(cuando*1000,p.t),o={id:nid('o'),cta:'sistema',sym,nombre:pos.nombre,mon:pos.mon,lado:'venta',tipo:/stop|break/.test(venta.motivo)?'stop':'mercado',q:cantidad(sym,'sistema'),validez:'gtc',estado:'pendiente',cierra:true,oco:p.oco,met:'sistema',salidaSis:true,nota:venta.motivo,t,tRev:t};
      S.ordenes.push(o);if(await ejecutarOrden(o,+(venta.px*(1-num(S.cfg.slip)/100)).toFixed(4),t))n++}
  }
  return n}
const viernes=()=>{const d=new Date();d.setDate(d.getDate()+((5-d.getDay()+7)%7||7));return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
let fila=null;
function editarFila(f){fila=f&&f.id?f.id:null;const v=f||{};$('w_sym').value=v.sym||'';$('w_pivot').value=v.pivot||'';$('w_stop').value=v.stop||'';$('w_caduca').value=v.caduca||viernes();
  $('w_check').innerHTML=CHECK.map(([k,n])=>`<label style="display:flex;gap:8px;align-items:center;font-size:14px;color:var(--tx);font-weight:500"><input type="checkbox" data-k="${k}" style="width:auto"${v.check&&v.check[k]?' checked':''}> ${n}</label>`).join('');
  $('wBorrar').style.display=fila?'block':'none';$('wModal').classList.add('on')}
function guardarFila(){const s=sis(),sym=$('w_sym').value.trim().toUpperCase(),piv=num($('w_pivot').value);let stop=num($('w_stop').value);
  if(!sym||!(piv>0)||!(stop>0&&stop<piv))return toast('Pon símbolo, pivote y un stop por debajo',1);
  if(!fila&&s.lista.length>=SIS0.maxPos)return toast('La lista admite '+SIS0.maxPos+' valores',1);
  if(!stopValido(piv,stop,SIS0))toast('Stop a más del 8 % del pivote: si al entrar sigue así, no se comprará',1);
  const check={};$('w_check').querySelectorAll('input').forEach(e=>check[e.dataset.k]=e.checked);
  const v={sym,pivot:piv,stop,caduca:$('w_caduca').value||viernes(),check,usada:false,desde:null};
  if(fila)Object.assign(s.lista.find(x=>x.id===fila),v);else s.lista.push(Object.assign({id:nid('w')},v));
  save();$('wModal').classList.remove('on');renderSis()}
const ocupados=()=>Object.keys(sis().pos).length+S.ordenes.filter(o=>o.estado==='pendiente'&&o.met==='sistema'&&!o.cierra).length;
function vigilar(id){
  const f=sis().lista.find(x=>x.id===id);if(!f)return;
  if(f.desde){f.desde=null;save();renderSis();return toast('Ya no se vigila '+f.sym)}
  if(f.usada)return toast('Este valor ya tuvo su oportunidad esta semana. Revisa la fila y guárdala de nuevo',1);
  const falta=CHECK.filter(([k])=>!f.check[k]).length;if(falta)return toast('Faltan '+falta+' puntos de la lista de comprobación',1);
  if(f.caduca<hoyISO())return toast('La fila está caducada: revísala',1);
  f.desde=Date.now();save();renderSis();toast('Vigilando '+f.sym+': se comprará si cierra sobre el pivote con volumen')}
/* Busca cierres que confirmen la ruptura y deja la compra para la apertura siguiente */
async function buscarEntradas(){
  const activas=sis().lista.filter(f=>f.desde&&!f.usada);if(!activas.length)return 0;
  const spy=await diarias('SPY',Date.now()/1000-420*86400);if(!spy)return 0;let n=0;
  const alcistaEn=d=>{let i=-1;while(i+1<spy.bs.length&&dia(spy.bs[i+1])<=d)i++;const m=i>=0?mediaC(spy.bs,i,200):null;return m!=null&&spy.bs[i].c>m};
  for(const f of activas){
    if(cantidad(f.sym,'sistema')||S.ordenes.some(o=>de(o,'sistema')&&o.estado==='pendiente'&&o.sym===f.sym&&!o.cierra))continue;
    const d=await diarias(f.sym,f.desde/1000-220*86400);if(!d)continue;const bs=d.bs;
    for(let i=1;i<bs.length;i++){const hoy=dia(bs[i]);
      if(hoy<dia({t:f.desde/1000,gmt:bs[i].gmt})||new Date(hoy*864e5).toISOString().slice(0,10)>f.caduca)continue;
      if(!rupturaConfirmada(bs,i,f.pivot,SIS0))continue;
      const m=momento(bs,i-1);let motivo=!alcistaEn(hoy)?'mercado defensivo':!m||!m.apto?'momentum no válido':ocupados()>=SIS0.maxPos?'sin huecos libres':null;
      if(!motivo){const mon=(d.r.meta&&d.r.meta.currency)||'USD',r=await tasa(mon);if(r==null)break;
        const px=bs[i].c,res=resumen('sistema'),eurU=x=>x/(r*factorSub(mon)),du=eurU(px-f.stop);
        if(!(du>0))motivo='cierre bajo el stop';else{
          const objetivo=Math.floor(res.capital*SIS0.riesgo/100/du),lim=Math.min(objetivo,Math.floor(res.capital*SIS0.maxPeso/100/eurU(px)));let q=lim;
          while(q>0&&costes(f.sym,'compra',q,px,mon,r).v+costes(f.sym,'compra',q,px,mon,r).total>res.disponible)q--;
          if(q<1||q<lim*0.5)motivo='sin efectivo suficiente';else{
            const c=costes(f.sym,'compra',q,px,mon,r),t=bs[i].t*1000+12*36e5;
            S.ordenes.push({id:nid('o'),cta:'sistema',sym:f.sym,nombre:(d.r.meta&&(d.r.meta.shortName||d.r.meta.longName))||f.sym,mon,lado:'compra',tipo:'mercado',q,sl:f.stop,tp:null,tope:f.pivot*(1+SIS0.persecucion/100),stopMax:SIS0.stopMax,validez:'gtc',met:'sistema',t,tRev:t,estado:'pendiente',nota:'Sistema: cierre sobre '+money(f.pivot,mon)+' con volumen',reserva:+(c.v+c.total).toFixed(2)});n++}}}
      f.desde=null;f.usada=true;f.motivo=motivo;if(motivo)toast(f.sym+' rompió, pero no se compra: '+motivo,1);break}
  }
  return n}
async function cargarVarios(syms,desde,aviso){const out=[];for(const [k,sym] of syms.entries()){aviso('Descargando '+sym+' ('+(k+1)+' de '+syms.length+')…');const d=await diarias(sym,desde);out.push({sym,d})}return out}
const leerSyms=()=>[...new Set($('rSyms').value.split(/[,;\s]+/).map(x=>x.trim().toUpperCase()).filter(Boolean))].slice(0,30);
let ocupadoSis=false;
async function conBloqueo(boton,caja,fn){if(ocupadoSis)return;ocupadoSis=true;$(boton).disabled=true;
  try{await fn(t=>$(caja).innerHTML='<div class="mut small mt">'+esc(t)+'</div>')}catch(e){console.log(e);$(caja).innerHTML='<div class="aviso">No se ha podido completar. Inténtalo otra vez.</div>'}
  ocupadoSis=false;$(boton).disabled=false}
const ranking=()=>conBloqueo('rBtn','rRes',async aviso=>{
  const syms=leerSyms();if(!syms.length)return aviso('Escribe algún símbolo.');sis().universo=$('rSyms').value;save();
  const filas=(await cargarVarios(syms,Date.now()/1000-220*86400,aviso)).map(({sym,d})=>{const m=d&&momento(d.bs,d.bs.length-1);return{sym,m,piv:m?pivote(d.bs,d.bs.length,SIS0.base):0,asa:m?Math.min(...d.bs.slice(-SIS0.asa).map(b=>b.l)):0}}).sort((a,b)=>(b.m?b.m.score:-1e9)-(a.m?a.m.score:-1e9));
  const top=Math.max(1,Math.ceil(filas.length*0.2));
  $('rRes').innerHTML='<table class="mt"><tr><th>Valor</th><th class="r">Momentum</th><th>Filtros</th><th></th></tr>'+filas.map((f,k)=>f.m?
    `<tr><td>${esc(f.sym)}${k<top&&f.m.apto?' <span class="tag c">TOP 20 %</span>':''}</td><td class="r ${cls(f.m.score)}">${n1(f.m.score)}</td><td class="small">${f.m.apto?'✓':(f.m.sobre100?'':'bajo MM100 ')+(f.m.salto>15?'salto '+Math.round(f.m.salto)+' % ':'')+(f.m.score<=0?'sin tendencia':'')}</td><td class="r"><button class="sm" style="white-space:nowrap" data-add="${esc(f.sym)}" data-piv="${f.piv.toFixed(2)}" data-st="${f.asa.toFixed(2)}">+ Lista</button></td></tr>`:
    `<tr><td>${esc(f.sym)}</td><td colspan="3" class="mut">sin datos suficientes</td></tr>`).join('')+'</table><p class="mut small">El pivote y el stop que propone son orientativos: valida la base en el gráfico.</p>'});
const pruebaSis=()=>conBloqueo('sBtn','sRes',async aviso=>{
  const syms=leerSyms();if(!syms.length)return aviso('Escribe los valores en «Momentum».');
  const desdeT=Date.now()/1000-(+$('sAnos').value)*365.25*86400,ini=desdeT-420*86400;
  aviso('Descargando SPY…');const spy=await diarias('SPY',ini);if(!spy)return aviso('No llega SPY. Prueba en un rato.');
  const reg=new Map();spy.bs.forEach((b,i)=>{const m=mediaC(spy.bs,i,200);if(m!=null)reg.set(dia(b),b.c>m)});
  const valores=[],sin=[];
  for(const {sym,d} of await cargarVarios(syms,ini,aviso)){if(!d||d.bs.length<150){sin.push(sym);continue}
    const mon=(d.r.meta&&d.r.meta.currency)||'USD',tc=await tasa(mon);if(tc==null){sin.push(sym);continue}
    valores.push({sym,bs:d.bs,porEuro:tc*factorSub(mon),fx:divisaReal(mon)!=='EUR'?num(S.cfg.fx)/100:0,itf:S.cfg.itf&&/\.MC$/.test(sym)?0.001:0})}
  if(!valores.length)return aviso('No han llegado datos.');
  const r=probarSistema(valores,reg,{cfg:SIS0,capital:S.cfg.capital,slip:num(S.cfg.slip),comision,desde:Math.floor(desdeT/86400)});
  const b0=spy.bs.find(b=>b.t>=desdeT)||spy.bs[0],idx=(spy.bs[spy.bs.length-1].c/b0.o-1)*100;
  const kv=(k,v)=>`<div class="kv"><span>${k}</span><b>${v}</b></div>`,sp=v=>`<span class="${cls(v)}">${pct(v,1)}</span>`,motivos={};r.ops.forEach(o=>motivos[o.motivo]=(motivos[o.motivo]||0)+1);
  $('sRes').innerHTML='<div class="mt">'+kv('Rentabilidad de la cartera',sp(r.rent))+kv('SPY comprar y mantener',sp(idx))+kv('Peor caída',sp(r.dd))+kv('Operaciones',r.ops.length)+
    kv('Aciertos',r.ops.length?Math.round(r.ganadoras*100/r.ops.length)+' %':'—')+kv('Expectancy (R por operación)',r.ops.length?n2(r.r)+' R':'—')+kv('Factor de beneficio',r.factor!=null?n2(r.factor):'—')+kv('Peor racha de pérdidas',r.peor+' seguidas')+kv('Posiciones aún abiertas',r.abiertas)+'</div>'+
    (r.ops.length?'<h3 class="mt">Motivo de salida</h3>'+Object.entries(motivos).map(([k,v])=>kv(k,v)).join(''):'')+
    (r.ops.length<30?`<div class="aviso">Solo ${r.ops.length} operaciones: muy pocas para juzgar el sistema (mínimo 30).</div>`:'')+(sin.length?`<div class="aviso">Sin datos: ${esc(sin.join(', '))}</div>`:'')+
    '<p class="mut small">Es el esqueleto mecánico: mercado, momentum, cierre sobre el máximo de 35 días con volumen, entrada al día siguiente, stop máximo del 8 % y salidas. No puede probar CAN SLIM, Zacks ni la forma de la base. Además elegir hoy los valores infla el resultado (sesgo de supervivencia). Sin dividendos, divisa al cambio de hoy.</p>'});
async function renderSis(){
  const s=sis();pintaAuto();cargarAuto().then(()=>{if($('vMet').classList.contains('on'))pintaAuto()});
  if(enUso('sistema')){const v=valorCta('sistema'),g=(v/CAP_SIS-1)*100;$('wCta').innerHTML=`Va en <b>${eur(v)}</b> (<span class="${cls(Math.round(g*100))}">${pct(g)}</span>).`}else $('wCta').textContent='';
  $('wLista').innerHTML=s.lista.length?s.lista.map(f=>{const ok=CHECK.filter(([k])=>f.check[k]).length;return`<div class="it" data-w="${f.id}"><div class="tx"><b>${esc(f.sym)}${s.pos[f.sym]?'<span class="tag c">EN CARTERA</span>':''}</b><span>pivote ${n2(f.pivot)} · stop ${n2(f.stop)} · ${f.usada&&f.motivo?'descartada: '+f.motivo:f.usada?'ya usada':f.caduca<hoyISO()?'caducada':'hasta '+f.caduca.slice(8)+'/'+f.caduca.slice(5,7)} · ${ok}/${CHECK.length} ✓</span></div><button class="sm fit ${f.desde?'':'pri'}" data-op="${f.id}">${f.desde?'Parar':'Vigilar'}</button></div>`}).join(''):'<div class="mut small" style="padding:10px 0 0">Lista vacía (admite 6 valores).</div>';
  if(!$('rSyms').value)$('rSyms').value=s.universo||S.watch.filter(x=>!/^\^|=/.test(x)).join(', ');
  if(!$('bqFil').children.length)pintaFiltros();
  const c=[...autM.map((m,i)=>[m,aut.ops[i]]).filter(([m])=>m.tipo==='venta').map(([m,o])=>({sym:m.sym,r:o.r,motivo:o.m,sal:m.t})),...s.cerradas.map(x=>Object.assign({mano:1},x))].sort((a,b)=>a.sal-b.sal),r=c.length?c.reduce((a,x)=>a+x.r,0)/c.length:0;
  $('dRes').innerHTML=c.length?`<div class="kv"><span>Expectancy</span><b class="${cls(r)}">${n2(r)} R en ${c.length} operaciones</b></div><table><tr><th>Valor</th><th class="r">R</th><th>Salida</th></tr>`+c.slice(-20).reverse().map(x=>`<tr><td>${esc(x.sym)}${x.mano?' <span class="mut small">a mano</span>':''}</td><td class="r ${cls(x.r)}">${n2(x.r)}</td><td class="small">${x.motivo==='manual'?'<span class="warn">manual: ¿sistema o emoción?</span>':esc(x.motivo)}</td></tr>`).join('')+'</table>'+(c.length<30?'<p class="mut small">Hasta las 30 operaciones no saques conclusiones.</p>':''):'<div class="mut small">Aquí aparecerá cada operación cerrada en R.</div>';
  const pinta=g=>$('gReg').innerHTML=g?`<div class="between"><h2>Mercado ${g.alcista?'<span class="up">alcista</span>':'<span class="down">defensivo</span>'}</h2></div><p class="mut small" style="margin:6px 0 0">SPY ${n2(g.c)} · media de 200 ${n2(g.m)}. ${g.alcista?'Se pueden abrir posiciones.':'No se abren posiciones nuevas.'}</p>`:'<p class="mut small">Comprobando el mercado…</p>';
  pinta(s.reg);const g=await mirarRegimen();if(g)pinta(g);else if(!s.reg)$('gReg').innerHTML='<p class="mut small">No llega SPY ahora mismo.</p>'}
$('wNuevo').onclick=()=>editarFila();$('wClose').onclick=()=>$('wModal').classList.remove('on');$('wGuardar').onclick=guardarFila;
$('wBorrar').onclick=()=>{sis().lista=sis().lista.filter(x=>x.id!==fila);save();$('wModal').classList.remove('on');renderSis()};
$('wLista').onclick=e=>{const op=e.target.dataset.op;if(op)return vigilar(op);const it=e.target.closest('.it');if(it)editarFila(sis().lista.find(x=>x.id===it.dataset.w))};
$('rRes').onclick=e=>{const d=e.target.dataset;if(d.add)editarFila({sym:d.add,pivot:d.piv,stop:d.st})};
$('rBtn').onclick=ranking;$('sBtn').onclick=pruebaSis;
$('gCta').onclick=e=>{const it=e.target.closest('.it');if(it)abrirGrafico(it.dataset.sym)};
