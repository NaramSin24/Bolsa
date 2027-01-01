/* Cuentas de una empresa tal como se conocían en una fecha, a partir de lo presentado a la SEC (companyfacts).
   Si a la SEC le falta la última presentación, se usan las de Yahoo. Todo en dólares; los flujos, sumados en 12 meses. */
const dia=s=>Math.round(Date.parse(s+'T00:00:00Z')/864e5);
const VIEJAS=200; // unas cuentas presentadas hace más de 200 días no valen
const FLUJOS={
  NI:['NetIncomeLoss','ProfitLoss','NetIncomeLossAvailableToCommonStockholdersBasic'],
  OI:['OperatingIncomeLoss'],
  PBT:['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest','IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments','IncomeLossFromContinuingOperationsBeforeIncomeTaxesDomestic','IncomeLossFromContinuingOperationsBeforeIncomeTaxes'],
  CFO:['NetCashProvidedByUsedInOperatingActivities','NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  // investigación e inversiones: solo las usa Fundamental
  RD:['ResearchAndDevelopmentExpense','ResearchAndDevelopmentExpenseExcludingAcquiredInProcessCost','ResearchAndDevelopmentExpenseSoftwareExcludingAcquiredInProcessCost'],
  CPX:['PaymentsToAcquirePropertyPlantAndEquipment','PaymentsToAcquireProductiveAssets','PaymentsForCapitalImprovements','PaymentsToAcquireOtherPropertyPlantAndEquipment','PaymentsToAcquireOilAndGasPropertyAndEquipment','PaymentsToAcquireOtherProductiveAssets','PaymentsToAcquireMachineryAndEquipment','PaymentsToExploreAndDevelopOilAndGasProperties','PaymentsToAcquireOilAndGasProperty']};
const SALDOS={
  A:['Assets'],EQ:['StockholdersEquity','StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  LTD:['LongTermDebt','LongTermDebtNoncurrent','LongTermDebtAndCapitalLeaseObligations'],STD:['DebtCurrent','LongTermDebtCurrent','ShortTermBorrowings']};
const ACCIONES=['WeightedAverageNumberOfDilutedSharesOutstanding','WeightedAverageNumberOfSharesOutstandingBasic','WeightedAverageNumberOfShareOutstandingBasicAndDiluted'];
const minPor=(a,f)=>a.reduce((m,x)=>m===undefined||f(x)<f(m)?x:m,undefined),maxPor=(a,f)=>minPor(a,x=>-f(x));
/* Suma de 12 meses de un concepto en el cierre E. d: Map('inicio,fin' -> {i,f,v}) */
function ttm(d,E){
  const z=[...d.values()],ks=z.filter(x=>Math.abs(x.f-E)<=8),dur=x=>x.f-x.i;if(!ks.length)return null;
  const an=x=>dur(x)>=345&&dur(x)<=385,a=ks.filter(an);if(a.length)return maxPor(a,x=>x.f).v;
  const y=ks.filter(x=>dur(x)>=75&&dur(x)<345);if(!y.length)return null;
  const k=maxPor(y,dur),fy=z.find(x=>an(x)&&Math.abs(x.f-(k.i-1))<=8),lejos=x=>Math.abs(x.f-(k.f-364));
  const py=z.filter(x=>Math.abs(dur(x)-dur(k))<=10&&lejos(x)<=12);
  if(fy&&py.length)return fy.v+k.v-minPor(py,lejos).v; // año cerrado + lo que va de este - lo mismo del anterior
  let t=0,e=k.f;for(let n=0;n<4;n++){const q=z.find(x=>dur(x)>=75&&dur(x)<=105&&Math.abs(x.f-e)<=8);if(!q)return null;t+=q.v;e=q.i-1}
  return t}
/* hechos: los JSON de companyfacts de la empresa y, si cambió de matriz, de la anterior. hasta: solo cuenta lo presentado antes de ese día */
function cuentasSEC(hechos,hasta){
  const h=dia(hasta),ev=[],vale=f=>f.startsWith('10-')||f.startsWith('8-K')||f.startsWith('20-F')||f.startsWith('40-F');
  for(const j of hechos){const g=(j.facts&&j.facts['us-gaap'])||{};
    const mete=(tipo,tags,usd)=>tags.forEach((t,p)=>{for(const [u,L] of Object.entries((g[t]||{}).units||{})){if(usd&&u!=='USD')continue;
      for(const x of L)if(x.val!=null&&vale(x.form)&&dia(x.filed)<h&&(tipo in SALDOS||x.start))ev.push({F:dia(x.filed),per:!x.form.startsWith('8-K'),c:tipo+p,i:tipo in SALDOS?0:dia(x.start),f:dia(x.end),v:x.val})}});
    for(const [k,t] of Object.entries(FLUJOS))mete(k,t,true);mete('SH',ACCIONES,false);for(const [k,t] of Object.entries(SALDOS))mete(k,t,true)}
  ev.sort((a,b)=>a.F-b.F);
  for(const F of [...new Set(ev.filter(x=>x.per).map(x=>x.F))].reverse()){
    if(h-F>VIEJAS)return null;
    const st={},de=c=>st[c]||(st[c]=new Map());for(const x of ev){if(x.F>F)break;de(x.c).set(x.i+','+x.f,x)}
    const cierres=[...new Set([...de('A0').values()].map(x=>x.f).filter(e=>e<F&&F-e<VIEJAS))].sort((a,b)=>b-a).slice(0,4);
    for(const E of cierres){const r={F,E};
      for(const [k,t] of Object.entries(FLUJOS)){r[k]=null;for(let p=0;p<t.length&&r[k]==null;p++)r[k]=ttm(de(k+p),E)}
      if(r.NI==null&&r.CFO==null)continue;
      for(const k of ['RD','CPX'])if(r[k]==null){const u=new Map();for(let p=FLUJOS[k].length-1;p>=0;p--)for(const [i,x] of de(k+p))u.set(i,x);r[k]=ttm(u,E)} // si cambió de etiqueta a mitad de año, se juntan
      for(const [k,t] of Object.entries(SALDOS)){r[k]=null;for(let p=0;p<t.length&&r[k]==null;p++){const q=[...de(k+p).values()].find(x=>Math.abs(x.f-E)<=8);if(q)r[k]=q.v}}
      // acciones medias de este periodo y del mismo periodo un año antes, las dos de la misma presentación
      r.dA=r.SH=null;for(let p=0;p<ACCIONES.length&&r.dA==null;p++){const z=[...de('SH'+p).values()],dur=x=>x.f-x.i,k=minPor(z.filter(x=>Math.abs(x.f-E)<=8),dur);if(!k)continue;if(r.SH==null)r.SH=k.v;
        const ant=minPor(z.filter(x=>Math.abs(x.f-(E-364))<=12&&Math.abs(dur(x)-dur(k))<=12),x=>Math.abs(x.f-(E-364)));
        if(ant&&k.v>0&&ant.v>0&&k.v/ant.v<20&&k.v/ant.v>1/20)r.dA=k.v/ant.v-1}
      return r}}
  return null}
/* Respaldo: series de fundamentales de Yahoo */
const YAHOO='trailingNetIncome,trailingOperatingIncome,trailingPretaxIncome,trailingOperatingCashFlow,trailingResearchAndDevelopment,trailingCapitalExpenditure,quarterlyTotalAssets,quarterlyStockholdersEquity,quarterlyTotalDebt,quarterlyOrdinarySharesNumber';
function cuentasYahoo(res,hasta){
  const h=dia(hasta),serie=k=>{const x=(res||[]).find(r=>r.meta.type[0]===k);return x&&x[k]?x[k].filter(Boolean).map(v=>({f:dia(v.asOfDate),v:v.reportedValue.raw})).filter(v=>v.f<h).sort((a,b)=>a.f-b.f):[]};
  const ni=serie('trailingNetIncome').pop();if(!ni||h-ni.f>VIEJAS)return null;
  const en=k=>{const x=serie(k).filter(v=>Math.abs(v.f-ni.f)<=100).pop();return x?x.v:null};
  const ac=serie('quarterlyOrdinarySharesNumber'),u=ac[ac.length-1],ant=u&&ac.find(x=>Math.abs(x.f-(u.f-364))<=20);
  return{F:ni.f,E:ni.f,NI:ni.v,OI:en('trailingOperatingIncome'),PBT:en('trailingPretaxIncome'),CFO:en('trailingOperatingCashFlow'),A:en('quarterlyTotalAssets'),EQ:en('quarterlyStockholdersEquity'),
    RD:en('trailingResearchAndDevelopment'),CPX:en('trailingCapitalExpenditure'),SH:u?u.v:null,LTD:en('quarterlyTotalDebt'),STD:null,dA:ant&&u.v>0&&ant.v>0&&u.v/ant.v<20&&u.v/ant.v>1/20?u.v/ant.v-1:null,y:1}}
module.exports={cuentasSEC,cuentasYahoo,YAHOO,VIEJAS};
