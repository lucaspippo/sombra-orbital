# Sombra Orbital · Oil From Orbit

**Cuánto crudo guarda YPF en su refinería de La Plata, medido desde el espacio por la sombra de sus tanques.**

**App en vivo:** https://lucaspippo.github.io/sombra-orbital/ · **Votá el proyecto:** https://supabase.com/builderday/city/rosario/p/sombra-orbital

![Sombra Orbital](img/captura.jpg)

Construido en vivo en la Supabase Builder Day Rosario (10/12/2026, 90 minutos).

## Cómo mide

El techo de un tanque de techo flotante flota sobre el crudo. Con el sol de costado, la pared tira dos sombras en medialuna: una afuera (`W_out = H / tan e`) y otra sobre el techo (`W_in = (H − h) / tan e`). Al dividirlas se cancela la elevación del sol:

```
llenado f = 1 − W_in / W_out
volumen V = π · (D/2)² · f · H        barriles = V · 6,29
```

- **Tanques:** los 149 de la refinería en OpenStreetMap. Los clasifiqué a mano por tipo de techo: 12 de techo flotante abierto, que son los que se miden; 14 domos geodésicos y el resto de techo fijo o chicos, que desde arriba no muestran el nivel.
- **Fotos:** 9 fechas distintas de Esri World Imagery Wayback (Maxar, GeoEye, Vantor; 0,31–0,5 m), entre 2017 y 2026, cada una con su fecha real de captura.
- **Sol:** azimut y elevación calculados para cada fecha a las 10:30 hora solar. Se dibujan sobre el tanque junto con W_in y W_out.
- **Medición en vivo:** desde el celular, cualquiera ajusta W_out y W_in sobre la foto. La medición se guarda en Supabase y la pantalla grande la suma en tiempo real.

## Modelo de "próxima lectura" (experimental)

`retorno de YPF en el trimestre siguiente = a + b × variación trimestral del crudo procesado en YPF La Plata`

- **Datos:** 39 trimestres (2016–2026) de la Secretaría de Energía y velas semanales de YPF (NYSE).
- **Ajuste:** a = +7,0 %, b = 1,15, correlación 0,29.
- **Backtest fuera de muestra** (ventana creciente): acertó la dirección en **18 de 31 trimestres (58 %)**. Decir siempre "sube" acertaba 20 de 31.
- **Conclusión:** la señal es débil, y la app lo dice en pantalla. Es una demostración del método, no un consejo de inversión.

El cálculo está en [`data/modelo.json`](data/modelo.json).

## Supabase

| Producto | Uso | Archivo |
|---|---|---|
| Database (Postgres) | tablas `tanques` (149) y `mediciones` | [`supabase/schema.sql`](supabase/schema.sql), [`supabase/seed_tanques.sql`](supabase/seed_tanques.sql) |
| Row Level Security | lectura pública; la clave anónima solo puede **insertar** mediciones manuales válidas; nadie edita ni borra | [`supabase/schema.sql`](supabase/schema.sql) |
| Realtime | `postgres_changes` sobre `mediciones`: la sala mide desde el celular y la pantalla suma en vivo, sin login | [`app.js`](app.js) |

El front usa la clave publicable, que es pública por diseño ([`config.js`](config.js)). Nunca se usa la clave de servicio.

## Qué es real y qué es estimado

| Dato | Fuente | Estado |
|---|---|---|
| Posición y diámetro de los tanques | OpenStreetMap | real (los contornos pueden correrse unos metros respecto de la foto) |
| Fotos, fecha, sensor y resolución | Esri Wayback + metadatos | real |
| Tipo de techo | clasificación visual propia | criterio propio |
| Llenado "proxy automático" | detección de píxeles oscuros en las medialunas | **proxy ruidoso** |
| Llenado "medido a mano" | personas, desde la app | medido |
| Altura de pared H = 16 m y hora de la foto (10:30 hora solar) | supuestos típicos | **supuesto** |
| Total en barriles | suma de lo anterior | **estimado** |
| Crudo procesado en YPF La Plata | Secretaría de Energía | real, oficial |
| Brent y velas de YPF | FRED (DCOILBRENTEU) y Yahoo Finance | real |
| Ilustraciones de la portada | generadas con IA, rotuladas así en pantalla | ilustrativo |

## Stack, fuentes y licencias

- **Stack:** sitio estático en GitHub Pages, sin build. Usa MapLibre GL 5, lightweight-charts 4 y supabase-js 2; el medidor automático es Python + NumPy.
- **Imágenes:** © Esri, Maxar, GeoEye, Vantor, según los términos de Esri.
- **Tanques:** © colaboradores de OpenStreetMap (ODbL).
- **Refinación:** Secretaría de Energía de la Nación (datos abiertos).
- **Brent:** FRED / U.S. EIA.
- **YPF:** Yahoo Finance.
- **Método:** inspirado en la literatura pública sobre volumen de tanques de techo flotante por sombras. El código es propio y se escribió durante el evento.

*Modelo experimental, no es consejo de inversión ni dato oficial de YPF.*
