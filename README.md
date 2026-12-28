# Bolsa de práctica

Simulador de bolsa con dinero virtual: órdenes a mercado, limitadas, stop, stop limitada y stop dinámico, stop loss y take profit, comisiones, cambio de divisa, dividendos, splits, ventas en corto y gráficos con indicadores.

Cada sistema tiene su propia cuenta de 10.000 € y la clasificación de Resultados los compara en euros, con las mismas comisiones (las de Interactive Brokers, en `costes.js`) y frente al S&P 500.

Cada noche GitHub Actions analiza las acciones de EE. UU. y publica el resultado en la rama `datos`:

- `scan.json`: las métricas para el buscador.
- `sistema.json`: la cuenta de Sistema. Propone comprar las rupturas de cada cierre en la apertura siguiente y no hace nada sin permiso.
- `motores.json`: la cartera de Tres Motores, un método de selección de acciones del S&P 500.
- `rebote.json`: la cuenta de Rebote. Compra acciones fuertes tras una caída brusca, las vende al rebotar y opera sola, sin pedir permiso.
- `velas.json` y `dias.json`: velas de los valores más cercanos a sus máximos o mínimos y las diez últimas sesiones de todos, para no depender de los intermediarios de precios.

## Permisos

Sistema pregunta por correo antes de comprar o vender. Motores y Rebote no preguntan: llevan sus carteras ficticias solos. Cada aviso es una incidencia de este repositorio y su dueño contesta al correo con «sí», «no» o los números de las operaciones («sí 1»):

- Vale la última respuesta que llegue antes de abrir la bolsa. Sin respuesta, no se hace nada.
- Una respuesta que no se entiende deja todo sin autorizar.
- El permiso para comprar incluye el stop.
- `permiso.yml` confirma cada respuesta y borra el original si trae firma o texto citado, porque la página es pública.

Los módulos privados piden permiso dentro de la app. El dinero que Sistema y el módulo no tienen en acciones sigue a un fondo del S&P 500.

## Datos

Cotizaciones de Yahoo Finanzas. Cuentas de empresas: SEC. Gráficos con TradingView Lightweight Charts (licencia Apache 2.0, ver LICENSE-lightweight-charts.txt).

Los datos se guardan solo en el móvil de cada persona.
