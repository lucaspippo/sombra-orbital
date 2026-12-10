# Sombra Orbital

**Cuánto crudo guarda una petrolera, medido desde el espacio por la sombra de sus tanques — antes de que salga su balance.**

App en vivo: https://lucaspippo.github.io/sombra-orbital/

Construido en vivo en la **Supabase Builder Day Rosario** (10/12/2026, 90 minutos).

## Qué es

Una sola empresa: **YPF, Refinería La Plata (Ensenada, Buenos Aires)**. Sobre la imagen satelital de alta resolución (0,3–1 m) dibujamos los 149 tanques que OpenStreetMap tiene mapeados en la refinería, medimos cuánto están llenos los de techo flotante y sumamos los barriles. Después repetimos la medición en las 12 fotos históricas distintas que Esri Wayback tiene del lugar (2008 → 2026) y graficamos cómo sube y baja el crudo almacenado.

Es la idea que popularizaron firmas de "datos alternativos" (Orbital Insight, Ursa Space, Kayrros): mirar desde órbita la operación física de una empresa para anticipar sus números antes que el balance. Acá lo mostramos como **inferencia y demostración técnica**, no como consejo de inversión ni como el stock real de YPF.

## Cómo mide

Un tanque de techo flotante tiene un techo que flota sobre el crudo. Cuando el sol pega de costado, la pared tira dos sombras en forma de medialuna:

- **afuera** del tanque, sobre el piso: `W_out = H / tan(e)`
- **sobre el techo**, adentro: `W_in = (H − h) / tan(e)`

donde `H` es la altura de la pared, `h` la altura del crudo y `e` la elevación del sol. Dividiendo, la elevación del sol se cancela:

```
f = h / H = 1 − W_in / W_out          (fracción de llenado)
V = π · (D/2)² · h                    (m³)
barriles = V · 6,29
```

Tanque lleno → techo arriba → casi sin sombra adentro. Tanque vacío → techo abajo → la sombra interior es tan ancha como la exterior.

## Qué es real y qué es estimado

| Dato | Origen | Estado |
|---|---|---|
| Posición y diámetro de los 149 tanques | OpenStreetMap (`man_made=storage_tank`) vía Overpass | real |
| 12 fotos históricas y su fecha de captura, sensor y resolución | Esri World Imagery Wayback + metadatos (Maxar, GeoEye, Vantor) | real |
| Llenado "por sombra auto" | script que detecta píxeles oscuros en la medialuna exterior e interior de cada tanque ≥ 20 m | **proxy medido**, ruidoso: no distingue techos fijos de flotantes ni corrige nubes o desalineaciones |
| Llenado "medido a mano" | personas que ajustan W_out y W_in sobre la foto desde la app; se guarda en Supabase | medido por personas |
| Altura de pared `H = 16 m` | supuesto típico para tanques de crudo grandes | **supuesto** |
| Crudo procesado por mes en YPF La Plata | Secretaría de Energía, datos.energia.gob.ar (petróleo procesado por refinería, m³) | real, oficial |
| Brent en la fecha de cada foto | FRED, serie DCOILBRENTEU (USD/bbl) | real |
| Dirección y altura del sol | cálculo astronómico para la fecha de captura a las 10:30 hora solar | **supuesto** (la hora exacta de la toma no es pública en Wayback) |
| Ilustraciones de la portada | generadas con IA y rotuladas así en pantalla | ilustrativo, no es dato |
| Tanques sin medición | se completan con el llenado promedio de los medidos en esa fecha | **estimado** |
| Total en barriles | suma de los anteriores | **estimado** |

## Supabase

- Tabla `tanques`: los 149 tanques de la refinería.
- Tabla `mediciones`: cada medición (tanque, foto de Wayback, W_out, W_in, f, barriles, fuente).
- **RLS**: cualquiera puede leer; el rol anónimo solo puede **insertar** mediciones manuales válidas; nadie puede editar ni borrar.
- **Realtime**: la sala mide tanques desde el celular y la pantalla grande suma en vivo, sin login.

Esquema en [`supabase/schema.sql`](supabase/schema.sql) y datos iniciales en [`supabase/seed_tanques.sql`](supabase/seed_tanques.sql).

## Stack

Sitio estático (sin build) en GitHub Pages · MapLibre GL 5 (globo) · Esri World Imagery y Wayback · supabase-js 2 · Python + NumPy para el medidor automático.

## Fuentes y licencias

- Imágenes: Esri World Imagery / World Imagery Wayback (© Esri, Maxar, GeoEye, Vantor y colaboradores), uso de visualización según los términos de Esri.
- Tanques: © colaboradores de OpenStreetMap, licencia ODbL.
- Refinación: Secretaría de Energía de la Nación, datos abiertos.
- Brent: Federal Reserve Bank of St. Louis (FRED), serie DCOILBRENTEU, fuente original U.S. EIA.
- Método: basado en la literatura pública sobre estimación de volumen de tanques de techo flotante por sombras (p. ej. el repo `kheyer/Oil-Tank-Volume-Estimation` y el dataset de Kaggle "Airbus Oil Storage Detection"/"Oil Storage Tanks"). Código propio, escrito durante el evento.

## Aviso

Sombra Orbital es una demostración técnica hecha en 90 minutos. Las cifras son estimaciones con supuestos explícitos; no representan datos oficiales de YPF ni constituyen recomendación de inversión.
