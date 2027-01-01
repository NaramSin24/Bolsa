# Bolsa de práctica

Simulador de bolsa con dinero virtual: órdenes a mercado, limitadas, stop, stop limitada y stop dinámico, stop loss y take profit, comisiones, cambio de divisa, dividendos, splits, ventas en corto y gráficos con indicadores.

Cada sistema tiene su propia cuenta de 10.000 €. Cartera enseña lo que vale y lo que gana cada una, «Métodos» explica qué hace cada sistema y abre su pantalla, y la clasificación de Resultados los compara en euros, con las mismas comisiones (las de Interactive Brokers, en `costes.js`) y frente al S&P 500.

Cada noche GitHub Actions analiza las acciones de EE. UU. y publica el resultado en la rama `datos`:

- `scan.json`: las métricas para el buscador.
- `senales.json`: las rupturas de cada cierre y los precios que la app necesita para llevar la cuenta de Sistema. Propone comprarlas en la apertura siguiente y no hace nada sin permiso. `muestra.json` es una cuenta de prueba que solo sirve para el correo.
- `motores.json`: la cartera de Tres Motores, un método de selección de acciones del S&P 500.
- `fundamental.json`: la cuenta de Fundamental. Invierte el 70 % en 30 empresas grandes del S&P 500 que generan mucha caja y el 30 % en un fondo índice de Europa, y cuatro señales económicas deciden cuánto dinero se invierte. Opera sola. Al lado lleva la misma cuenta siempre invertida y su rival, dos fondos índice con el mismo reparto.
- `rebote.json`: la cuenta de Rebote. Compra acciones fuertes tras una caída brusca, las vende al rebotar y opera sola, sin pedir permiso.
- `velas.json` y `dias.json`: velas de los valores más cercanos a sus máximos o mínimos y las diez últimas sesiones de todos, para no depender de los intermediarios de precios.

## Permisos

Sistema y los módulos privados preguntan dentro de la app, con dos botones: «Autorizar» y «No». Motores, Rebote y Fundamental no preguntan: llevan sus carteras ficticias solos.

- La respuesta a Sistema se puede cambiar hasta que abre la bolsa. Sin respuesta, no se hace nada.
- El permiso para comprar incluye el stop.

La cuenta de Sistema se guarda en el móvil. Si la app pasa días cerrada, al abrirla se pone al día con los precios de cada sesión. El dinero que Sistema y el módulo no tienen en acciones sigue a un fondo del S&P 500.

## Avisos

Cada noche, `scan/notifica.js` manda una notificación al móvil del dueño del repositorio (Web Push, sin servidor propio ni librerías). La app crea la clave en Ajustes, y se guarda en GitHub como secreto, `AVISOS`. Sin ella, o si el envío falla, el aviso sale por correo como una incidencia de este repositorio, que no hay que contestar. `avisos.json` solo lleva la huella del móvil y el resultado del último envío.

El texto se queda en la portada de la app, con su detalle y los anteriores: son los quince últimos, en `novedades.json`.

## Datos

Cotizaciones de Yahoo Finanzas. Cuentas de empresas: SEC. Datos económicos: Reserva Federal de San Luis (FRED). Gráficos con TradingView Lightweight Charts (licencia Apache 2.0, ver LICENSE-lightweight-charts.txt).

Los datos se guardan solo en el móvil de cada persona.
