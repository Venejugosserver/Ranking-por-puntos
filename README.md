# Ranking comercial Venejugos

Sitio estático para GitHub Pages. Todos los archivos van sueltos en la raíz del repositorio.

## Archivos

- `index.html`, `styles.css`, `app.js`: la página. Tablero (ranking general, por bloque, grupos y control especial) y panel administrativo (cargas, modelo y pesos, conexión GitHub).
- `modelo.js`: reglas del ranking (pesos por facturación, Rolling en kilos, activación y otras líneas).
- `historico-core.js` y `historico-worker.js`: leen el HISTORICO (.xlsx, hoja DINAMICA) por partes, sin trabarse con archivos de 200 MB.
- `rolling.js`: lee el archivo de Rolling (hojas NESTLE y PEPSICO Y SAN DOMINGO) y detecta los subtotales de grupo.
- `github.js`: publica y trae `ranking-data.json` con la API de GitHub.
- `ranking-data.json`: datos ya procesados (histórico enero a octubre 2026 y Rolling). La página lo lee al abrir.
- `logo-venejugos.png`: logo del encabezado.
- `chart.umd.min.js` (Chart.js 4.4.1, licencia MIT) y `xlsx.full.min.js` (SheetJS 0.18.5, licencia Apache 2.0): librerías alojadas en el propio sitio; la página no carga nada de terceros salvo la API de GitHub al publicar.

## Diseño

Colorimetría y movimiento del portal NEXUS, con tipografía Helvetica (Arial en Windows): fondo azul con degradado, títulos plateados, cinta azul y roja que se dibuja al abrir, superficies claras con marco plateado y rojo metálico como acento. Todos los colores están en el primer bloque de `styles.css`.

La pestaña "MVP y coordinaciones" muestra al MVP Venejugos (primer lugar del mes) con su foto, la coordinación del mes, el ranking de coordinaciones y el ranking general de vendedores. Las fotos se cargan en Panel administrativo, Fotos de asesores, y se publican dentro de `ranking-data.json`.

En Por bloque, Otras líneas, hay un desglose por marca con gráficos de venta contra promedio y de cumplimiento por línea, filtrable por asesor.

La lectura del mes se elige con chips: "Equipo" o cada asesor, con un análisis adaptado a sus resultados. La descripción del reporte va como nota metodológica al final.

## Publicar

1. Sube todos los archivos a la raíz del repositorio.
2. En Settings, Pages, elige la rama `main` y la carpeta `/ (root)`.
3. En Panel administrativo, Conexión GitHub: si el sitio ya está en GitHub Pages, usuario y repositorio se detectan solos. Pega el token (código `github_pat_…`) y pulsa Guardar conexión y Probar conexión. El panel trae los pasos y un enlace para crear el token con permiso Contents: Read and write solo sobre este repositorio.
4. Cada vez que cargues un histórico, un Rolling, cambies el modelo o subas fotos, pulsa Publicar JSON ahora (o activa la publicación automática). "Revisar el JSON publicado" muestra tamaño, fecha y autor del último cambio.

Al abrir, la página toma la versión más nueva entre la copia del navegador, el `ranking-data.json` del sitio y el del repositorio (leído por la API de GitHub), así que una publicación se ve al recargar sin esperar a GitHub Pages.

Si el repositorio es público, `ranking-data.json` (ventas por asesor) queda visible para cualquiera.

Si en el repositorio quedaron `bricolage.woff2`, `hanken.woff2` y sus licencias `OFL-*.txt` de la versión anterior, se pueden borrar: ya no se usan.
