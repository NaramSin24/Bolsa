/* Prueba rápida de qué fuentes responden desde GitHub */
const UAS={largo:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/124 Safari/537.36',corto:'Mozilla/5.0',nada:''};
(async()=>{for(const h of ['query1','query2'])for(const [n,ua] of Object.entries(UAS))for(const s of ['AAPL','MU']){
  try{const r=await fetch(`https://${h}.finance.yahoo.com/v8/finance/chart/${s}?interval=1d&range=2y`,{headers:ua?{'User-Agent':ua}:{},signal:AbortSignal.timeout(15000)});
    console.log('SONDA',h,n,s,r.status,(await r.text()).length)}catch(e){console.log('SONDA',h,n,s,e.name,e.cause&&e.cause.code)}}})();
