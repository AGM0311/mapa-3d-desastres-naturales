# ATLAS · Análisis de la aplicación y validación de datos

**Fecha de la revisión:** 2026-10-28  
**Objeto revisado:** `Proyecto_Desastres_Naturales_Final`  
**Alcance:** arquitectura, calidad del código, experiencia de uso, mejoras priorizadas y concordancia de los datos con casos del mundo real.

**Documentos relacionados:** [README.md](README.md) · [docs/PROCEDENCIA.md](docs/PROCEDENCIA.md)

> Este documento es un análisis técnico, no una guía de instalación. Para ejecutar
> la aplicación, consulta el [README.md](README.md). Para conocer el origen y las
> transformaciones de los datos, consulta [docs/PROCEDENCIA.md](docs/PROCEDENCIA.md).

> **Actualización (2026-11-11).** Este análisis describe la entrega del
> 2026-10-28. La versión actual añade: cartografía de provincias/estados de todo
> el mundo, estados y municipios de México, capas de CENAPRED, CONAFOR, CONAGUA,
> INEGI, USGS y Protección Civil, y resaltado del país seleccionado. Algunas
> afirmaciones de las secciones 1 y 4 (por ejemplo, “CENAPRED no está integrado”)
> corresponden al estado anterior; la referencia vigente es [README.md](README.md).

## Contenido

1. [Resumen ejecutivo](#1-resumen-ejecutivo)
2. [Cómo está construida](#2-cómo-está-construida)
3. [Fortalezas](#3-fortalezas)
4. [Mejoras priorizadas](#4-mejoras-priorizadas)
5. [¿Los datos concuerdan con el mundo real?](#5-los-datos-concuerdan-con-el-mundo-real)
6. [Orden de mejora recomendado](#6-orden-de-mejora-recomendado)
7. [Método y límites de esta revisión](#7-método-y-límites-de-esta-revisión)

---

## 1. Resumen ejecutivo

### 1.1 Ficha técnica

| Aspecto | Estado |
|---|---|
| Tipo de aplicación | Web estática, 100 % del lado del cliente |
| Tecnologías | HTML5, CSS, JavaScript con módulos ES, Globe.gl 2.45.0 y D3 7.9.0 |
| Datos | EM-DAT Public 2026-10-09, WDI, Natural Earth Admin-0/Admin-1 y fuentes mexicanas (CENAPRED, CONAFOR, CONAGUA, INEGI, USGS, DOF) |
| Cobertura | 2000–2025; 220 países; 14 tipos de desastre; 242 geometrías |
| Volumen interactivo | 6,071 filas y 10,745 eventos; `events_aggregated.json` de 1.4 MB |
| Ejecución | `python servir.py` o `iniciar.bat`; no requiere backend ni Internet |
| APIs externas en ejecución | Ninguna; solo se leen archivos locales con `fetch()` |
| Verificación | `python scripts/verificar_datos.py` y pruebas con navegador headless |
| Estado general | Prototipo funcional, modular y con datos creíbles; deuda en móvil, transparencia y requisitos del enunciado |

### 1.2 Veredicto en cinco ideas

- **La aplicación está bien construida.** La separación en módulos es clara,
  `main.js` solo coordina y las responsabilidades de datos, escalas, mapas y panel
  están bien delimitadas.
- **Los datos son creíbles en lo esencial.** La fuente es EM-DAT y los casos
  mayores coinciden con las cifras ampliamente citadas: tsunami del Índico de 2004,
  Haití 2010, Nargis 2008, Japón 2011, Turquía-Siria 2023 o Pakistán 2022.
- **El riesgo principal no es que los datos sean inventados**, sino comunicar
  como totales exhaustivos lo que en realidad son **mínimos reportados**. Solo el
  30.9 % de los eventos tiene daño económico informado.
- **La experiencia móvil es el problema más visible.** A 390 × 844 el panel se
  abre por defecto y tapa casi todo el mapa; además, la cabecera recorta
  “Restablecer” y el pie se corta.
- **Faltan tres piezas del enunciado:** rankings de países, vista México/CENAPRED
  y panel modal. La app cubre mapa 3D/2D, filtros, panel lateral y capa temática,
  pero no esas tres.

---

## 2. Cómo está construida

### 2.1 Arquitectura general

ATLAS es una **aplicación estática**: no tiene servidor de aplicaciones, base de
datos ni API propia. `servir.py` únicamente sirve los archivos de la carpeta por
HTTP para que el navegador pueda usar módulos ES y `fetch()` sin las restricciones
de `file://`.

```text
Navegador
  ├── index.html
  ├── style.css
  ├── js/ (módulos ES)
  ├── libs/ (Globe.gl y D3 locales)
  └── data/ (JSON, GeoJSON y textura)
        ▲
        │ fetch() a rutas relativas
        │
servir.py (http.server de la biblioteca estándar)
```

Consecuencias de este diseño:

- **Ventajas:** funciona sin Internet, no hay claves ni telemetría, es fácil de
  entregar y de ejecutar en cualquier equipo con Python.
- **Límites:** no hay persistencia, autenticación ni cálculo en servidor; todo el
  JSON se carga en el navegador. Para el tamaño actual —1.4 MB y 6,071 filas— es
  suficiente.
- **Reproducibilidad:** las librerías están dentro de `libs/`, no se descargan
  desde un CDN.

### 2.2 Cadena de datos

```text
EM-DAT Public (.xlsx, 17,082 registros, 2000–2026)
  → filtro de desastres naturales (10,911)
  → eliminación de 2 fechas imposibles (10,909)
  → emdat_natural_integrado.csv
  → filtro 2000–2025 (10,745 eventos)
  → agrupación por ISO, año y tipo
  → events_aggregated.json (6,071 filas)

paises_resumen.csv + indicadores WDI
  → summary.json (220 países, totales 2000–2026 y contexto socioeconómico)

Natural Earth 1:50m
  → countries.geojson (242 geometrías)

generar_textura.py
  → oceano.png (1024 × 512 px)
```

La aplicación usa `events_aggregated.json` para el mapa, el panel y la barra de
estado. `summary.json` aporta nombre, región, población, PIB y superficie del país
seleccionado; sus totales de desastres **no** se usan para los totales
interactivos porque incluyen 2026.

El año 2026 está incompleto en la fuente: la tabla pública tiene 309 registros de
2026 y, al filtrar solo desastres naturales, quedan **164**. Por eso la app excluye
2026 de los totales y de la tendencia anual.

### 2.3 Módulos principales

| Archivo | Responsabilidad | Observación |
|---|---|---|
| `js/main.js` | Estado global, coordinación y cambio 3D/2D | No contiene lógica de mapas ni de datos |
| `js/config.js` | Años, rutas, alias ISO y paleta | Fuente única de constantes visuales |
| `js/datos.js` | Carga en paralelo y validación básica | Solo comprueba arrays y tipo de GeoJSON |
| `js/filtros.js` | Periodo, tipo, región y métricas | Llena y lee los controles |
| `js/agregados.js` | Filtrado y sumas por país y mundo | Devuelve totales y filas para el panel |
| `js/colores.js` | Escalas de color y altura/borde | Normalización logarítmica |
| `js/mapa3d.js` | Globo Globe.gl, cámara y alturas | Gestiona textura, polígonos y selección |
| `js/mapa2d.js` | Mapa D3, zoom y grosores de borde | Proyección Natural Earth |
| `js/panel.js` | Panel, barras por tipo y tendencia anual | Usa `safe()` antes de insertar HTML |
| `js/formato.js` | Números, USD y escape de texto | `Intl.NumberFormat('es-MX')` |

Los scripts de `scripts/` generan la cartografía, la textura y la capa interactiva,
y `verificar_datos.py` comprueba la integridad de los archivos. La documentación de
fuentes y transformaciones está en `docs/PROCEDENCIA.md`.

### 2.4 Flujo de una interacción

1. `loadData()` pide en paralelo `countries.geojson`, `summary.json` y
   `events_aggregated.json`.
2. `initFilters()` llena los selectores con años, tipos y regiones.
3. `aggregate()` filtra los registros y calcula totales por país y mundo.
4. `createColorScale()` y `createHeightScale()` normalizan la métrica activa.
5. `mapa3d.js` o `mapa2d.js` pintan los polígonos; `panel.js` actualiza las cifras,
   las barras por tipo y la tendencia anual.
6. Al cambiar un filtro, seleccionar un país o alternar 3D/2D, `main.js` recalcula
   y vuelve a pintar sin recargar la página.

### 2.5 Decisiones visuales

- **Paleta de siete paradas:** `#1a9850 → #91cf60 → #fee08b → #fdae61 → #f46d43
  → #d73027 → #a50026`. Verde para valores bajos, amarillo para medios y rojo para
  altos.
- **Color y altura/borde:** el color representa la primera variable; la altura en
  3D o el grosor del borde en 2D representan la segunda. Así se comparan dos
  métricas sin saturar el color.
- **Altura 3D:** normalización logarítmica elevada a `0.8`, entre `0.01` y `0.12`
  radios del globo. El mínimo de `0.01` evita el z-fighting con la textura del
  océano.
- **Borde 2D:** la misma normalización, entre `1.15 px` y `4.8 px`.
- **Selección:** violeta `#8e44ad` con borde `#2d0a4e`, un color que no aparece en
  la escala verde-roja.
- **Sin dato:** gris claro, altura mínima y borde mínimo; no se confunde con el
  verde de los valores bajos.

Los detalles técnicos de estas decisiones están en el
[README.md](README.md#variables-visuales) y en
[docs/PROCEDENCIA.md](docs/PROCEDENCIA.md#54-codificación-visual).

---

## 3. Fortalezas

- **Modularidad real.** Cada archivo tiene una responsabilidad concreta y los
  comentarios están en español. `main.js` no mezcla lógica de datos con lógica de
  mapas, lo que facilita cambiar una vista sin tocar la otra.
- **Funciona sin Internet.** Globe.gl, D3, los datos y la textura están locales.
  No hay CDN, claves de API ni telemetría. Es una entrega portable.
- **Documentación poco habitual en un proyecto de este tamaño.** `README.md` y
  `docs/PROCEDENCIA.md` explican fuentes, transformaciones, límites y decisiones
  visuales.
- **Verificación reproducible.** `scripts/verificar_datos.py` comprueba conteos,
  años, tipos, geometrías, cobertura geográfica y algunos totales conocidos.
- **Capa temática de dos variables.** La combinación color + altura/borde está
  bien resuelta y es más informativa que un mapa de una sola variable.
- **Corrección del z-fighting.** La altura mínima de `0.01` y las paredes laterales
  oscurecidas hacen que los polígonos se lean como bloques y no como púas.
- **Manejo cuidadoso de datos faltantes.** No se imputan ceros: el panel muestra
  “Sin dato” y las sumas solo incluyen valores informados.
- **Escape de texto.** El único `innerHTML` del panel usa `safe()` para escapar
  nombres y valores; no se inserta texto sin sanear.
- **Actualización y corte de datos claros.** EM-DAT 2026-10-09, exportación
  2026-10-12, y exclusión explícita de 2026 por estar incompleto.
- **Rendimiento adecuado.** 6,071 filas y 242 polígonos se cargan y dibujan sin
  problemas en un equipo de escritorio.

---

## 4. Mejoras priorizadas

### 4.1 Prioridad alta

#### 1. Diseño móvil

**Problema observado.** En una prueba a 390 × 844, el panel se abre por defecto y
tapa casi todo el mapa; la cabecera recorta “Restablecer” y el pie se corta.

**Causa.** En pantallas pequeñas el panel pasa a `position: absolute` con
`top: 9px; bottom: 9px; width: min(310px, 86vw)`, pero sigue abierto por defecto.
La cabecera se envuelve y la altura de `main` se calcula con valores fijos, así que
los controles y el pie compiten por el espacio.

**Cómo resolverlo.**

- Cerrar el panel por defecto en `max-width: 750px` mediante `matchMedia`, sin
  afectar la preferencia de escritorio.
- Convertirlo en **panel inferior o modal**: `position: fixed`, ancho completo,
  `max-height: 55dvh`, esquinas redondeadas, fondo oscuro y cierre con `Esc`, con
  la `×` o al tocar el fondo.
- Reorganizar la cabecera con CSS Grid: en móvil, dejar solo el cambio 3D/2D,
  “Restablecer” y “Panel”; mover periodo, tipo y región al panel de filtros.
- Usar `display: grid; grid-template-rows: auto 1fr auto; height: 100dvh` para que
  cabecera, mapa y pie no se solapen.
- Probar al menos 360 × 640, 390 × 844 y 768 × 1024, sin scroll horizontal y con
  el mapa visible al menos la mitad de la pantalla.

**Criterio de aceptación:** al abrir la app en un teléfono, el mapa ocupa la mayor
parte de la pantalla, todos los controles son alcanzables y el panel se puede abrir
y cerrar sin perder el contexto.

#### 2. Transparencia de la cobertura

**Problema.** El panel muestra cifras agregadas, pero no indica cuántos eventos
tienen dato. Hay una nota genérica al pie (“no representan necesariamente totales
exhaustivos”), pero no cuantifica la cobertura ni distingue una métrica de otra.

**Datos disponibles.** Cada fila de `events_aggregated.json` ya incluye
`reportedDeaths`, `reportedAffected` y `reportedDamage`, que son conteos de eventos
con valor informado.

| Métrica | Eventos con dato | Cobertura |
|---|---:|---:|
| Fallecimientos | 7,708 de 10,745 | 71.7 % |
| Personas afectadas | 8,695 de 10,745 | 80.9 % |
| Daños económicos | 3,317 de 10,745 | 30.9 % |

**Cómo resolverlo.**

- Mostrar junto a cada métrica: “7,708 de 10,745 eventos con dato (71.7 %)”.
- Añadir un icono de información con la definición y la cobertura.
- Sustituir la nota genérica por una explicación específica por métrica.
- Mantener “Sin dato” cuando el conteo sea cero, en lugar de mostrar un cero que
  parezca un valor real.

**Criterio de aceptación:** cualquier cifra del panel se puede interpretar sin
salir de la app: qué mide, en qué unidad y sobre cuántos eventos se calculó.

#### 3. Aclarar que los daños están ajustados por inflación

**Problema.** La interfaz dice “Daños reportados (USD)”, pero la app usa
`Total Damage, Adjusted` de EM-DAT. No son dólares nominales.

**Contexto de la fuente.** EM-DAT ajusta los daños con el CPI de EE. UU. de la
OCDE y lo reescala para que el último año disponible valga 100. En esta
exportación, 2025 es el año base; 2026 no tiene CPI ajustado y queda fuera de los
totales interactivos. El daño de 2026 que aparece en `summary.json` es nominal.

**Cómo resolverlo.**

- Cambiar la etiqueta a “Daños (USD ajustados a 2025)”.
- Añadir un tooltip: “Total Damage, Adjusted; CPI de EE. UU.; solo el 30.9 % de los
  eventos tiene daño informado”.
- Usar la misma aclaración en el filtro de métricas y en la leyenda.

#### 4. Aclarar que “personas afectadas” es una suma acumulada

**Problema.** “Personas afectadas” puede leerse como personas únicas. En realidad
es la suma de afectados por evento: una misma persona puede contarse en varios
desastres.

**Ejemplo.** China acumula 1,771,247,903 personas afectadas en 2000–2025, más que
su población actual, porque suma eventos. El mundo acumula 4,861,243,526, una cifra
plausible como suma, no como población única.

**Cómo resolverlo.**

- Etiquetar “Personas afectadas (suma de eventos)” o “Afectados acumulados”.
- Añadir un tooltip con la definición.
- Cuando el valor supere la población del país, mostrar una nota: “La suma supera
  la población porque cuenta eventos, no personas únicas”.

#### 5. Evitar la ambigüedad de “B” en el formato compacto

**Problema.** `Intl.NumberFormat('es-MX', { notation: 'compact' })` muestra
`5.2 B` para 5.2 billones (5.2 × 10¹²). En inglés, “B” suele significar *billion*
(10⁹), así que un lector puede interpretar que son 5.2 mil millones.

**Cómo resolverlo.**

- Usar `compactDisplay: 'long'` en `js/formato.js`.
- Comprobar estos casos:

| Valor | Formato actual | Formato largo |
|---:|---|---|
| 5,200,000,000 | `5200 M` | `5.2 mil millones` |
| 5,200,000,000,000 | `5.2 B` | `5.2 billones` |
| 1,830,000,000,000 | `1.83 B` | `1.83 billones` |
| 742,000,000,000 | `742 mil M` | `742 mil millones` |

- Añadir una prueba unitaria de `usd()` con esos valores.

#### 6. Cubrir las brechas del enunciado

La app actual cubre mapa 3D/2D, filtros, panel lateral y capa temática. Faltan tres
piezas que el enunciado pide o sugiere:

1. **Rankings de países.** Una tabla con los diez primeros por la métrica activa
   (eventos, fallecimientos, afectados o daños), con valor, porcentaje del total y
   clic para seleccionar el país.
2. **Vista México/CENAPRED.** Un modo o pestaña que compare EM-DAT con CENAPRED
   2000–2022. Debe explicar que son fuentes y definiciones distintas, y mostrar
   solo los años comparables.
3. **Panel modal.** En móvil, el panel lateral debe comportarse como modal o panel
   inferior; esto también resuelve el problema de espacio.

**Criterio de aceptación:** cada requisito se puede demostrar en la interfaz en
menos de tres clics y está documentado en el README.

### 4.2 Prioridad media

#### 7. Reproducibilidad de `summary.json`

**Problema.** `summary.json` es un archivo curado: no hay un script que lo
regenere desde `paises_resumen.csv` y WDI. Si cambia la fuente, hay que reconstruirlo
a mano.

**Cómo resolverlo.**

- Añadir `scripts/preparar_resumen.py`, con entradas `paises_resumen.csv` y
  `wdi_paises.csv`, que reproduzca los 220 países, los nombres en español, las
  regiones, los totales 2000–2026 y los años de referencia.
- Incluir un modo `--check` que compare el resultado con `summary.json` sin
  sobrescribirlo.
- Documentar el procedimiento en `docs/PROCEDENCIA.md`.

#### 8. Dependencia del CSV fuente y de pandas

**Problema.** `scripts/preparar_eventos_web.py` lee por defecto
`../../Proyecto_Desastres_Naturales/data/processed/emdat_natural_integrado.csv`,
una ruta fuera de la carpeta de entrega. Si se entrega solo esta carpeta, el script
no se puede ejecutar. Tampoco hay `requirements.txt`.

**Cómo resolverlo.**

- Incluir el CSV integrado (o un extracto comprimido) dentro de la entrega, o
  documentar claramente que se necesita el proyecto de análisis.
- Añadir un checksum SHA-256 del CSV y la fecha de descarga en
  `docs/PROCEDENCIA.md`.
- Añadir `requirements.txt` con `pandas` y `openpyxl` para el preprocesamiento.
- Mantener la app libre de dependencias: pandas solo debe hacer falta para
  regenerar datos, no para ejecutar la web.

#### 9. Accesibilidad

**Problemas.**

- Los polígonos del mapa no son navegables por teclado ni tienen `aria-label` por
  país.
- La escala verde-roja es difícil de distinguir para personas con deuteranopia.
- El resumen del panel se actualiza sin `aria-live`; solo el aviso sobre el mapa
  anuncia cambios.
- No hay alternativa textual para seleccionar un país.

**Cómo resolverlo.**

- Añadir `tabindex="0"`, `role="button"` y `aria-label` a cada país; seleccionar con
  `Enter` o `Espacio`; mostrar un anillo de foco visible.
- Incluir un buscador o `<select>` de países como alternativa al mapa; resolvería
  también los nueve códigos sin polígono.
- Añadir `aria-live="polite"` al estado y al resumen del panel.
- Ofrecer un “modo accesible” con una paleta secuencial segura para daltonismo
  (por ejemplo, viridis o cividis) y/o tramas; mantener la paleta verde-roja como
  opción por defecto.
- Respetar `prefers-reduced-motion` en las transiciones de cámara y zoom.
- Revisar el contraste de textos pequeños y el foco visible.

#### 10. Leyenda persistente

**Problema.** La leyenda está dentro de `<details id="filters">`, que empieza
cerrado. El usuario ve colores y alturas, pero no la escala hasta desplegar el
panel.

**Cómo resolverlo.**

- Sacar una leyenda compacta del desplegable y dejarla visible en una esquina.
- Mostrar el nombre de la métrica, los valores mínimo y máximo del filtro activo y
  una muestra de “sin dato”.
- En móvil, permitir colapsarla, pero que esté abierta por defecto.

#### 11. Países sin polígono

**Problema.** Nueve códigos del resumen no tienen geometría en Natural Earth:
`AZO`, `GLP`, `GUF`, `MTQ`, `MYT`, `REU`, `SCG`, `SPI` y `TKL`. Sus registros
existen, pero no se pueden seleccionar en el mapa.

**Cómo resolverlo.**

- Añadir una lista o buscador de países en el panel.
- Al seleccionar uno sin polígono, mostrar sus datos y un aviso: “Este territorio no
  tiene geometría en el mapa; se muestran sus registros”.
- Si se añaden centroides, usar una fuente cartográfica verificable; no inventar
  coordenadas.

#### 12. Exportación y estado compartible

**Problema.** No se pueden descargar los datos filtrados ni compartir una vista
concreta: los filtros y el país seleccionado se pierden al recargar.

**Cómo resolverlo.**

- Añadir “Descargar CSV” con las filas filtradas y las columnas `iso`, `year`,
  `type`, `events`, `deaths`, `affected`, `damageK`, `reportedDeaths`,
  `reportedAffected` y `reportedDamage`.
- Guardar el estado en la URL: `from`, `to`, `type`, `region`, `metric`,
  `metricHeight`, `iso` y `view`.
- Leer la URL al cargar y usar `history.replaceState` al cambiar filtros.
- Añadir “Copiar enlace”.

**Criterio de aceptación:** al recargar el enlace se recupera la misma vista,
filtros y país seleccionado.

#### 13. Detalles de experiencia de uso

- **“Restablecer” no reinicia el zoom del mapa 2D.** `resetView()` llama a
  `globeApi.resetView()`, pero `mapa2d.js` no expone un `resetZoom()`. Añadirlo y
  llamarlo también en 2D.
- **El panel de tipos muestra solo 8 de 14.** `panel.js` usa `slice(0, 8)`. Mostrar
  todos o añadir “Ver los 14”.
- **La tendencia anual no aclara qué cuenta.** Se titula “Evolución anual” y su
  `aria-label` dice “Gráfica de desastres por año”, pero no especifica que cuenta
  eventos, no fallecimientos. Titularla “Eventos por año” y añadir un tooltip con
  el número de eventos.
- **Falta el año de referencia de la superficie.** `summary.json` tiene
  `superficie_km2_anio`; el panel solo muestra los años de población y PIB.
- **Estados de carga y error.** Añadir un indicador de carga y un botón de
  reintento si falla `fetch()`.
- **Barras por tipo.** Mostrar el valor numérico y la unidad, no solo la longitud.
- **“Restablecer” en móvil.** Debe cerrar el panel o dejar el mapa visible.

### 4.3 Prioridad baja o mantenimiento

#### 14. Limpieza del CSS

**Problema.** `style.css` está minificado, tiene breakpoints duplicados
(`980/1050` y `700/750`) y reglas globales posteriores que se pisan entre sí. Es
difícil de mantener y de revisar.

**Cómo resolverlo.**

- Formatear el CSS y consolidar los breakpoints.
- Usar variables CSS para colores, espaciados y alturas.
- Eliminar reglas duplicadas o que quedan anuladas por otras posteriores.
- Añadir `prefers-reduced-motion` y revisar `100dvh` en navegadores antiguos.

#### 15. Pruebas automatizadas

**Situación actual.** Hay un script de verificación de datos y pruebas manuales
con navegador headless, pero no hay tests unitarios ni E2E reproducibles.

**Cómo resolverlo.**

- Tests unitarios de `agregados.js` (filtrado y sumas), `colores.js` (dominio y
  rangos) y `formato.js` (números y USD).
- Tests E2E con Playwright: carga inicial, filtro, selección de país, cambio 3D/2D,
  “Restablecer” y viewport móvil.
- Añadir a `verificar_datos.py` los casos internacionales conocidos: tsunami de
  2004, Haití 2010, Nargis 2008, Japón 2011, Rusia 2010, Turquía-Siria 2023,
  Pakistán 2022 y ola de calor europea de 2003.
- Ejecutar `verificar_datos.py` y los tests en cada entrega.

#### 16. Validación de esquema en `datos.js`

**Problema.** `datos.js` comprueba que los archivos sean arrays y que el GeoJSON
sea una `FeatureCollection`, pero no valida cada fila. Un JSON corrupto podría
producir `NaN` silenciosos.

**Cómo resolverlo.**

- Validar que cada fila tenga `iso` (string), `year` (número entero entre 2000 y
  2025), `type` (string), `events` (entero positivo), `deaths`, `affected` y
  `damageK` (números finitos no negativos) y `reported*` (enteros no negativos).
- Comprobar que `reportedDeaths <= events`, `reportedAffected <= events` y
  `reportedDamage <= events`.
- Detectar claves duplicadas `(iso, year, type)`.
- Fallar con un mensaje que incluya el índice de la fila y el campo inválido.

#### 17. Limpieza de la entrega

- Hay dos carpetas `__pycache__` dentro de la entrega (raíz y `scripts/`). Deben
  eliminarse antes de comprimir o entregar.
- Añadir un `.gitignore` con `__pycache__/`, `.DS_Store` y `Thumbs.db`, aunque el
  proyecto no sea todavía un repositorio git.
- Verificar que `iniciar.command` conserve el bit de ejecución si se empaqueta en
  ZIP.

#### 18. Rendimiento futuro

Con 6,071 filas y 242 polígonos el rendimiento actual es suficiente. Si se añaden
puntos individuales, más años o varios países comparados:

- Precalcular agregados por año, país y tipo.
- Cargar los datos del panel bajo demanda.
- Usar Canvas o WebGL para series grandes.
- Servir JSON comprimido con gzip y cabeceras de caché desde `servir.py`.
- Medir con DevTools y documentar el tiempo de carga objetivo.

---

## 5. ¿Los datos concuerdan con el mundo real?

### 5.1 Veredicto

**Sí, en lo esencial.** La fuente es EM-DAT, una base reconocida y utilizada en
informes de riesgo de desastres. Los casos mayores coinciden con las cifras
ampliamente citadas, y los totales globales son plausibles para el periodo
2000–2025.

Ahora bien, “concordar” no significa que los totales sean exhaustivos. EM-DAT
registra desastres que superan umbrales de impacto, depende de la capacidad de
reporte de cada país y deja muchos campos vacíos. Los totales de la app son
**mínimos reportados**, no censos.

### 5.2 Casos conocidos

| Caso | Registro en la app | Referencia aproximada | Comentario |
|---|---:|---:|---|
| Terremoto y tsunami del Índico, 2004 | 227,290 muertes | ~227,900 | Suma de 29 países; el evento se registra por país |
| Terremoto de Haití, 2010 | 222,570 muertes | 222,570 | Coincide con la cifra más citada |
| Ciclón Nargis, Myanmar, 2008 | 138,366 muertes | 138,366 | Coincide |
| Terremoto y tsunami de Japón, 2011 | 19,848 muertes | ~19,800 | Dos registros de terremoto |
| Ola de calor en Rusia, 2010 | 55,760 muertes | ~55,700 | Tres registros de temperatura extrema |
| Terremotos Turquía-Siria, 2023 | 58,677 muertes | ~59,000 | Turquía 53,007 + Siria 5,670 |
| Inundaciones de Pakistán, 2022 | 33,012,865 afectados | ~33 millones | Un evento de inundación |
| Ola de calor europea, 2003 | 74,698 muertes | ~70,000 | Suma de 23 países |

La coincidencia es buena, especialmente en los eventos con registro internacional
amplio. Las diferencias pequeñas son esperables: las estimaciones de muertes por
ola de calor y sequía varían según la metodología, y algunos organismos revisan sus
cifras durante meses o años.

### 5.3 Totales globales 2000–2025

| Métrica | Total en la app | Lectura |
|---|---:|---|
| Eventos | 10,745 | Registros de EM-DAT, no todos los desastres ocurridos |
| Fallecimientos | 1,720,546 | Suma de eventos con dato (71.7 %) |
| Personas afectadas | 4,861,243,526 | Suma acumulada, no personas únicas |
| Daños | 5.202 billones USD | Ajustados por inflación a 2025; solo 30.9 % de eventos con dato |

**Países con más registros:** China (670), Estados Unidos (649), India (431),
Indonesia (416) y Filipinas (399). Refleja tanto la exposición como la capacidad de
reporte: los países con más recursos y sistemas de registro tienden a documentar más
eventos.

**Países con más fallecimientos:** Haití (240,563), Indonesia (191,039), Myanmar
(144,818), China (115,672) e India (93,030). Haití e Indonesia están dominados por
un solo evento catastrófico (2010 y 2004, respectivamente).

**Países con más afectados:** China (1,771,247,903), India (1,146,879,516),
Filipinas (248,268,318), Bangladés (181,870,567) y Estados Unidos (104,705,726).
Son sumas de eventos; China supera su población porque acumula 25 años de
afectados.

**Países con más daños:** Estados Unidos (2.09 billones USD), China (0.74), Japón
(0.60), India (0.17) y Alemania (0.13). Es un patrón plausible: economías grandes,
alta exposición y mejor registro de pérdidas.

### 5.4 Cobertura de los datos

| Métrica | Eventos con dato | Cobertura | Implicación |
|---|---:|---:|---|
| Eventos | 10,745 de 10,745 | 100 % | El conteo de registros es completo para el periodo |
| Fallecimientos | 7,708 de 10,745 | 71.7 % | El total es un mínimo; faltan muertes en 3,037 eventos |
| Personas afectadas | 8,695 de 10,745 | 80.9 % | El total es una suma de valores informados |
| Daños | 3,317 de 10,745 | 30.9 % | El total económico es especialmente incompleto |

No se imputan ceros: en EM-DAT la ausencia de un valor no significa que el impacto
haya sido cero. Por eso las sumas solo incluyen los eventos con dato y el panel
muestra “Sin dato” cuando corresponde.

### 5.5 Matices y límites que la app debería comunicar

1. **EM-DAT no es un censo.** Incluye desastres que superan umbrales de impacto
   (aproximadamente 10 fallecimientos o 100 personas afectadas) y depende de la
   capacidad de reporte de cada país. La ausencia de registros no implica ausencia
   de desastres.
2. **Los totales son mínimos.** Solo el 30.9 % de los eventos tiene daño informado;
   los fallecimientos faltan en el 28.3 % y los afectados en el 19.1 %.
3. **“Afectados” es una suma acumulada.** No son personas únicas; un mismo habitante
   puede contarse en varios desastres.
4. **Los daños están ajustados por inflación.** No son dólares nominales. La app usa
   `Total Damage, Adjusted`, con CPI de EE. UU. reescalado a 2025.
5. **2025 puede seguir revisándose.** Es el último año completo de la serie y sus
   cifras pueden cambiar en futuras versiones de EM-DAT.
6. **2026 está excluido.** La tabla pública tiene 164 eventos naturales de 2026,
   pero el año está incompleto. La app no los suma a los totales ni a la tendencia.
7. **La agregación es por país.** Un evento multi-país se contabiliza en cada país
   según los registros de EM-DAT; no se deduplican eventos ni personas.
8. **`summary.json` mezcla bases.** Incluye 2026: sus 10,909 eventos y 5.265
   billones USD de daño combinan los 5.202 billones ajustados de 2000–2025 con
   unos 63.5 mil millones USD nominales de 2026. La app no usa esos totales, pero el
   archivo puede confundir a quien lo inspeccione.
9. **CENAPRED no está integrado.** La comparación México EM-DAT/CENAPRED existe en
   el proyecto de análisis, pero no en la app.
10. **Sesgo de reporte.** Los países de renta alta suelen tener más registros de
    daños económicos; los de renta baja, menos. Los rankings deben leerse con esa
    advertencia.
11. **Muertes por calor y sequía.** Son estimaciones indirectas y varían según la
    metodología; pueden revisarse y no son comparables con conteos directos.
12. **Categorías heterogéneas.** “Impacto” o “Incidente con animales” no son
    desastres naturales en el sentido habitual; conviene explicar qué incluye cada
    categoría.

### 5.6 Cómo reforzar la validación

- Añadir a `scripts/verificar_datos.py` los casos internacionales de la tabla 5.2,
  no solo México, Palestina y terremotos.
- Contrastar los totales con informes de UNDRR, el Banco Mundial y las agencias
  nacionales; documentar las diferencias.
- Para México, comparar EM-DAT con CENAPRED 2000–2022 y explicar las diferencias de
  definición, cobertura y metodología.
- Incluir en la app una sección “Metodología y límites” con la versión de EM-DAT, la
  fecha de corte, la cobertura por métrica y el año base de los daños.
- Añadir un sello de “última actualización” visible en la interfaz.

---

## 6. Orden de mejora recomendado

1. **Móvil.** Cerrar el panel por defecto, convertirlo en panel inferior o modal,
   reorganizar la cabecera y usar un layout de tres filas. Es el problema más
   visible y además cubre el requisito de panel modal.
2. **Transparencia.** Cobertura por métrica, daños ajustados a 2025, afectados
   acumulados y formato largo de “billones”. Son cambios pequeños con alto impacto
   en la interpretación.
3. **Requisitos del enunciado.** Rankings de países, vista México/CENAPRED y panel
   modal. Pueden hacerse después de estabilizar la interfaz móvil.
4. **Reproducibilidad.** Script de `summary.json`, CSV fuente o checksum,
   `requirements.txt` y documentación de la regeneración.
5. **Accesibilidad y pruebas.** Teclado, ARIA, leyenda persistente, modo apto para
   daltonismo, tests unitarios/E2E y validación de esquema.
6. **Mantenimiento.** Formatear el CSS, eliminar `__pycache__`, consolidar
   breakpoints y medir el rendimiento si se amplía la escala.

### 6.1 Quick wins (1–2 horas)

- Cambiar `compactDisplay` a `'long'` en `js/formato.js`.
- Etiquetar “Daños (USD ajustados a 2025)” y “Afectados acumulados”.
- Cerrar el panel por defecto en móvil.
- Añadir `resetZoom()` a `mapa2d.js` y llamarlo desde `resetView()`.
- Mostrar los 14 tipos o un enlace “Ver todos”.
- Mostrar el año de referencia de la superficie.
- Eliminar las dos carpetas `__pycache__`.

---

## 7. Método y límites de esta revisión

### 7.1 Qué se revisó

- Los 10 módulos de `js/`, `index.html`, `style.css` y los scripts de `scripts/`.
- Los archivos `data/events_aggregated.json`, `data/summary.json` y
  `data/countries.geojson`.
- La documentación `README.md` y `docs/PROCEDENCIA.md`.
- La documentación oficial de EM-DAT sobre ajuste económico por inflación.
- La app servida por HTTP y una captura con Edge headless a 390 × 844.

### 7.2 Comprobaciones de datos

- Totales globales: 10,745 eventos; 1,720,546 fallecimientos; 4,861,243,526
  afectados; 5,201,984,906 miles de USD.
- Cobertura: 7,708 eventos con fallecimientos, 8,695 con afectados y 3,317 con daño.
- Casos conocidos de la tabla 5.2.
- Consistencia entre `summary.json` y `events_aggregated.json`: la diferencia es
  exactamente 2026 (164 eventos y 63.5 mil millones USD nominales).
- Estructura y orden de `events_aggregated.json` (6,071 filas, 72,854 líneas).

### 7.3 Límites

- Esta revisión no es una auditoría estadística formal ni una validación fuente por
  fuente de los 10,909 registros.
- No se integró CENAPRED en la app; la comparación México queda como trabajo
  pendiente.
- La prueba móvil se hizo en un solo viewport (390 × 844); conviene ampliarla a más
  tamaños y navegadores.
- No se modificó el código de la aplicación: este documento es un análisis y una
  lista de mejoras.

---

**Conclusión.** ATLAS es un prototipo visual sólido, modular y con una base de
datos creíble. Los riesgos principales no son la invención de datos, sino la
**comunicación de sus límites** y la **experiencia en pantallas pequeñas**. Con las
mejoras de prioridad alta —móvil, transparencia, etiquetas claras y formato
inequívoco— la app daría un salto grande en utilidad sin necesidad de rehacer su
arquitectura.
