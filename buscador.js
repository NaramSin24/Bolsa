/* Filtros del buscador. Vacío = sin filtro. [clave, etiqueta, valor del sistema, regla] */
const FILTROS=[
  ['pmin','Precio mínimo ($)',10,(f,v)=>f.p>=v],
  ['dv','Negociado al día, mínimo (millones $)',20,(f,v)=>f.dv>=v],
  ['mom','Momentum mínimo',0,(f,v)=>f.mom!=null&&f.mom>v],
  ['rs','Fuerza relativa mínima (1-99)',80,(f,v)=>f.rs!=null&&f.rs>=v],
  ['dmax','Máximo % bajo el máximo anual',15,(f,v)=>f.dmax<=v],
  ['bajo','Máximo % por debajo del pivote',5,(f,v)=>f.dpiv>=-v],
  ['stop','Stop a un máximo de (% desde el pivote)',8,(f,v)=>f.dstop>0&&f.dstop<=v],
  ['vol','Volumen de hoy sobre la media, mínimo (%)','',(f,v)=>f.vr!=null&&f.vr>=v],
  ['c','Beneficio del último trimestre, crecimiento mínimo (%)',20,(f,v)=>f.c!=null&&f.c>=v],
  ['a','Años seguidos de beneficio creciendo',3,(f,v)=>f.a!=null&&f.a>=v],
  ['roic','ROIC mínimo (%)',25,(f,v)=>f.roic!=null&&f.roic>=v]];
const CASILLAS=[['apto','Momentum válido (sobre media de 100, sin saltos de más del 15 %)',f=>f.apto],['s200','Precio sobre la media de 200',f=>f.s200]];
const filtrosSistema=()=>Object.fromEntries(FILTROS.map(x=>[x[0],x[2]]).concat(CASILLAS.map(x=>[x[0],true])));
const reglas=cfg=>FILTROS.filter(([k])=>cfg[k]!==''&&cfg[k]!=null&&!isNaN(cfg[k])).map(([k,n,,fn])=>[n,f=>fn(f,+cfg[k])]).concat(CASILLAS.filter(([k])=>cfg[k]).map(([,n,fn])=>[n,f=>!!fn(f)]));
/* Devuelve los que cumplen todo y, por filtro, cuántos se caen solo por él */
function filtrar(filas,cfg){const rs=reglas(cfg),ok=[],solo={};
  for(const f of filas){const falla=rs.filter(([,fn])=>!fn(f));if(!falla.length)ok.push(f);else if(falla.length===1)solo[falla[0][0]]=(solo[falla[0][0]]||0)+1}
  ok.sort((a,b)=>b.mom-a.mom);return{ok,solo:Object.entries(solo).sort((a,b)=>b[1]-a[1])}}
/* Señales de compra de un cierre para la cuenta de Sistema: rompieron con volumen y pasan los filtros. No exige ROIC ni años seguidos
   creciendo, porque con ellos casi no habría operaciones, pero las que cumplen esos años van primero */
function senales(filas){const anos=FILTROS.find(x=>x[0]==='a')[2],si=f=>f.a!=null&&f.a>=anos?1:0;
  return filtrar(filas.filter(f=>f.rompe&&(f.p-f.stop)/f.p<=0.08),Object.assign(filtrosSistema(),{roic:'',a:'',bajo:'',stop:'',apto:false})).ok.sort((x,y)=>si(y)-si(x)||y.mom-x.mom)}
if(typeof module!=='undefined')module.exports={FILTROS,filtrosSistema,filtrar,senales};
