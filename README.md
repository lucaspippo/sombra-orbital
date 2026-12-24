# Sombra Orbital · Oil From Orbit

**Cuánto crudo guarda YPF en su refinería de La Plata, medido desde el espacio por la sombra de sus tanques.**

**App en vivo:** https://lucaspippo.github.io/sombra-orbital/ · **Votá el proyecto:** https://supabase.com/builderday/city/rosario/p/sombra-orbital

![Sombra Orbital](img/captura.jpg)

Prototipo construido en vivo en la Supabase Builder Day Rosario (10/12/2026, 90 minutos) y después ordenado: geometría con tests, backtest reproducible y CI.

## Qué problema ataca y por qué importa

Los inventarios de crudo de una petrolera son una señal que el mercado mira (existen empresas que venden estimaciones desde satélite), pero se conocen con rezago, en balances trimestrales. Muchos tanques tienen **techo flotante**: el techo sube y baja con el nivel de crudo, y desde arriba se ve la sombra que la pared proyecta sobre él. Medir esa sombra permite estimar cuán lleno está el tanque **sin acceso a datos de la empresa**.

Este proyecto prueba la idea de punta a punta sobre la refinería de YPF en La Plata: geometría de sombras, imágenes satelitales históricas reales, una app de medición colaborativa en tiempo real y un intento honesto de ver si la señal predice algo del precio de la acción. **Spoiler: la parte de medición funciona como demostración; la parte predictiva, no demostró valor** (ver "Resultados y limitaciones").

## Cómo funciona

```mermaid
flowchart LR
  OSM[OpenStreetMap: 149 tanques] --> APP
  WB[Esri Wayback: 9 fotos 2017-2026] --> APP
  SUN[lib/geometry.js: posición del sol] --> APP
  AUTO[data/auto.json: proxy automático de llenado] --> APP
  PHONE[Celular: medición manual W_out / W_in] --> SB[(Supabase: Postgres + RLS + Realtime)]
  SB --> APP[Sitio estático: MapLibre + gráficos]
  SE[Sec. de Energía: crudo procesado por mes] --> BT[eval/backtest.py]
  YF[Yahoo Finance: YPF semanal] --> BT
  BT --> MOD[data/modelo.json] --> APP
```

**Medición por sombra.** Con el sol de costado, la pared proyecta dos sombras en medialuna: una afuera (`W_out = H / tan e`) y otra sobre el techo (`W_in = (H − h) / tan e`), con `h` la profundidad del techo respecto del borde. Al dividirlas se cancela la elevación del sol:

```
llenado f = 1 − W_in / W_out
volumen V = π · (D/2)² · f · H        barriles = V · 6,29
```

- **Tanques:** los 149 de la refinería en OpenStreetMap, clasificados a mano por tipo de techo: 12 de techo flotante abierto (los medibles), 14 domos geodésicos y el resto de techo fijo o chicos, cuyo nivel no se ve desde arriba.
- **Fotos:** 9 fechas de Esri World Imagery Wayback (Maxar, GeoEye, Vantor; 0,31–0,5 m), entre 2017 y 2026, con su fecha real de captura.
- **Sol:** azimut y elevación por fecha, a las 10:30 hora solar (**supuesto**), en [`lib/geometry.js`](lib/geometry.js).
- **Medición colaborativa:** desde el celular se ajustan `W_out` y `W_in` sobre la foto; se guarda en Supabase y la pantalla grande suma en vivo.
- **Proxy automático:** [`data/auto.json`](data/auto.json) tiene un llenado por tanque y foto, obtenido detectando píxeles oscuros en las medialunas. Es ruidoso y **el script que lo generó no está versionado en este repo** (se corrió durante el evento); los valores no se validaron contra una verdad terreno.

## Cómo correrlo

```bash
python3 -m http.server 8000      # y abrir http://localhost:8000  (sitio estático, sin build)
npm test                         # tests de geometría y de datos (Node >= 20)
npm run typecheck                # chequeo de tipos de lib/ con JSDoc + tsc
python3 -m unittest discover -s tests -p 'test_*.py'   # tests del modelo (solo biblioteca estándar)
python3 eval/backtest.py         # reproduce el backtest y escribe eval/results.json
python3 eval/backtest.py --check # falla si difiere de data/modelo.json (lo corre la CI)
```

Para usar tu propio Supabase: correr [`supabase/schema.sql`](supabase/schema.sql) y [`seed_tanques.sql`](supabase/seed_tanques.sql) y poner URL y clave publicable en [`config.js`](config.js).

## Modelo de "próxima lectura" (experimental)

`retorno de YPF en el trimestre q+1 = a + b × Δ crudo procesado en La Plata en el trimestre q`

- **Datos:** 39 trimestres (2016–2026): crudo procesado mensual de la Secretaría de Energía y velas semanales de YPF (NYSE). Cálculo reproducible en [`eval/`](eval/).
- **Importante:** el modelo usa el dato **oficial** de refinación, **no** las mediciones satelitales. Las sombras se muestran al lado como contexto; hoy no alimentan la predicción.
- **Ajuste con todos los datos:** a = +7,0 %, b = 1,15, correlación en muestra 0,29.

## Resultados y limitaciones

Backtest fuera de muestra con ventana creciente (cada trimestre se predice ajustando solo con los anteriores; 31 trimestres, desde 2018T4):

| Métrica | Valor |
|---|---|
| Acierto de dirección (sube/baja) | **18 de 31 (58 %)**, IC 95 % bootstrap ≈ 39–74 % |
| Referencia "siempre sube" | 20 de 31 (65 %), es decir **mejor que el modelo** |
| p-valor vs. azar 50 % | 0,24 (no distinguible de tirar una moneda) |
| Correlación predicción–real fuera de muestra | 0,12 |
| Error absoluto medio | 28,1 % del modelo vs. 28,6 % de predecir 0 |

**Lectura honesta:** con 31 observaciones, una señal que acierta 58 % no se distingue del azar, y el 65 % de "siempre sube" refleja que YPF subió en la mayoría de esos trimestres (la ordenada a = +7 % hace casi todo el trabajo). Además la última lectura publicada en la app esperaba +2,1 % para el 4T de 2026 y la acción acumulaba −33 % al 10/12 (período aún abierto). **La señal es débil y no hay evidencia de poder predictivo.** La app lo dice en pantalla.

**Variantes probadas** ([`eval/variants.py`](eval/variants.py), resultados en [`eval/variants.txt`](eval/variants.txt)): solo media histórica (17/31), ventana móvil de 20 trimestres (17/31), Δ promedio de 2 trimestres (16/31) y un control de momentum de precio (21/31). Ninguna se adoptó: son 5 intentos sobre las mismas 31 muestras, así que el 21/31 del momentum (p ≈ 0,04 vs. azar, p ≈ 0,43 contra la tasa base de 65 %; sin corregir por los 5 intentos) no alcanza para promoverlo sin datos nuevos.

**Otras limitaciones**
- Solo 12 tanques medibles, 9 fotos y supuestos fuertes: pared H = 16 m y hora de captura 10:30 solar (la hora real del satélite no se conoce por foto).
- Los contornos de OSM pueden estar corridos unos metros respecto de la imagen; el proxy automático es ruidoso y no está validado.
- El total en barriles es un estimado: los tanques sin medición se rellenan con el llenado medio.
- La refinería de La Plata es una parte de YPF; el precio de la acción depende sobre todo de macro, Vaca Muerta, tipo de cambio y riesgo país.

**Qué haría falta para mejorarlo:** validar la medición por sombra contra un nivel conocido (datos de inventario públicos o de un tanque de referencia), usar la serie satelital como regresor y compararla contra el dato oficial, más imágenes (Sentinel/Planet con hora de captura real), más empresas y refinerías para tener muestra, y evaluar contra benchmarks (retorno del sector, Brent) en lugar de contra cero.

## Qué se aprendió

- Una señal bien explicada y bien graficada **parece** más convincente que lo que los datos soportan; el backtest honesto fue lo más valioso del proyecto.
- Comparar contra la tasa base ("siempre sube") es el mínimo para no engañarse con un 58 %.
- La geometría de sombras es elegante (la elevación del sol se cancela), pero convertirla en medición confiable exige validar con verdad terreno.
- Supabase (Postgres + RLS + Realtime) permite montar una experiencia colaborativa en vivo en minutos, sin backend propio.

## Estructura

```
index.html, app.js      app (sitio estático, sin build)
lib/geometry.js         geometría pura: sol, llenado, capacidad (con JSDoc, testeada)
data/                   tanques, fechas de imágenes, proxy automático, modelo, fuentes externas
eval/                   backtest walk-forward, variantes, resultados
supabase/               esquema con RLS y semilla
tests/                  Node (geometría y datos) y Python (modelo y reproducibilidad)
.github/workflows/ci.yml
```

La clave de `config.js` es la **publicable** de Supabase, pública por diseño; la seguridad la da RLS (lectura pública, solo inserción de mediciones manuales válidas). No hay claves de servicio ni secretos en el repo ni en su historial.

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

## Licencia

Código bajo [MIT](LICENSE). Los datos e imágenes de terceros mantienen sus licencias (ver arriba).

*Modelo experimental, no es consejo de inversión ni dato oficial de YPF.*
