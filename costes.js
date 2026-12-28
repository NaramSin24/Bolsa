/* Lo que cuesta cada orden: las comisiones de Interactive Brokers (Irlanda), tarifa por niveles, consultadas el 28/12/2026, y el deslizamiento del fondo.
   No incluyen las tasas de las bolsas, de unos céntimos por orden. Lo usan la app y la tarea nocturna */
const IBKR=(()=>{
  const entre=(v,a,b)=>Math.min(Math.max(v,a),b);
  return{
    /* Acciones de EE. UU., en dólares. v: importe; q: número de acciones (si no se sabe, como si costaran 50 $) */
    eeuu:(v,q=v/50)=>Math.min(Math.max(0.35,0.0035*q),0.01*v),
    /* Bolsas de Europa y, con su propia tarifa, la española. En euros */
    europa:v=>entre(0.0005*v,1.25,29),espana:v=>Math.max(3,0.0005*v),
    /* CFD sobre acciones: los de EE. UU. en dólares, los demás en euros */
    cfd:(v,q=v/50)=>Math.max(1,0.005*q),cfdEuropa:v=>Math.max(3,0.0005*v),
    /* Una orden del fondo del S&P 500, con un 0,05 % de deslizamiento: el que cotiza en euros y el que cotiza en dólares */
    fondoEUR:v=>entre(0.0005*v,1.25,29)+v*0.0005,fondoUSD:v=>entre(0.0005*v,1.7,39)+v*0.0005,
    cambio:0.0003}})(); // conversión automática de divisa
if(typeof module!=='undefined')module.exports=IBKR;
