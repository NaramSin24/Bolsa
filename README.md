# Bolsa de práctica

Simulador de bolsa con dinero virtual: órdenes a mercado, limitadas, stop, stop limitada y stop dinámico, stop loss y take profit, comisiones, cambio de divisa, dividendos, splits, ventas en corto y gráficos con indicadores.

Cada sistema tiene su propia cuenta de 10.000 € y la clasificación de Resultados los compara en euros, con las mismas comisiones y frente al S&P 500.

Cada noche GitHub Actions analiza las acciones de EE. UU. y publica el resultado en la rama `datos`:

- `scan.json`: las métricas para el buscador.
- `sistema.json`: la cuenta de Sistema, que compra las rupturas de cada cierre en la apertura siguiente y las gestiona sin intervención.
- `motores.json`: la cartera de Tres Motores, un método de selección de acciones del S&P 500.
- `velas.json` y `dias.json`: velas de los valores más cercanos a sus máximos o mínimos y las diez últimas sesiones de todos, para no depender de los intermediarios de precios.

Cotizaciones de Yahoo Finanzas. Cuentas de empresas: SEC. Gráficos con TradingView Lightweight Charts (licencia Apache 2.0, ver LICENSE-lightweight-charts.txt).

Los datos se guardan solo en el móvil de cada persona.
