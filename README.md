# ATLAS · Desastres naturales del mundo y México

Aplicación web interactiva para explorar los desastres naturales registrados por
EM-DAT entre 2000 y 2025. Combina un globo 3D y un mapa 2D, filtros por periodo,
tipo y región, y una capa temática de dos variables: **color** para una métrica y
**altura en 3D / grosor del borde en 2D** para otra. Al seleccionar un país se
muestra su contexto socioeconómico y sus desastres por tipo y año, y el resto de
países se atenúa para resaltar únicamente el territorio elegido. El panel indica
la cobertura de cada métrica y calcula indicadores por habitante y como porcentaje
del PIB cuando la fuente aporta esos datos.

Incluye cartografía estatal/provincial de **todo el mundo**, límites estatales de
México, municipios de México y capas opcionales de fuentes nacionales: CENAPRED,
CONAFOR, CONAGUA, INEGI, USGS y Protección Civil.

Esta carpeta es la versión consolidada del proyecto: conserva la base y los datos
del proyecto sencillo, incorpora la interfaz del atlas y añade la capa temática.
Las carpetas originales no se modificaron.

> **Análisis de la aplicación:** arquitectura, mejoras priorizadas y validación de
> los datos frente al mundo real en
> [`README_ANALISIS.md`](README_ANALISIS.md).

## Cómo ejecutar

Requisitos:

- Python 3.9 o superior. El servidor local solo usa la biblioteca estándar.
- Navegador moderno con WebGL para la vista 3D.
- No se necesita conexión a Internet ni instalar paquetes de Python o Node.

En Windows, haz doble clic en `iniciar.bat` o ejecuta desde esta carpeta:

```powershell
python servir.py
```

En macOS o Linux:

```bash
chmod +x iniciar.command   # solo la primera vez
./iniciar.command
# o bien:
python3 servir.py
```

El servidor abre el navegador en `http://localhost:8000/`. Si el puerto está
ocupado, prueba automáticamente los siguientes diez puertos. Opciones útiles:

```bash
python servir.py --port 8080      # puerto inicial
python servir.py --no-browser     # no abrir el navegador
```

Para detener el servidor, pulsa `Ctrl+C` en la terminal.

> **No abras `index.html` con doble clic.** La aplicación usa módulos ES y
> `fetch`, que el navegador bloquea bajo `file://`. Si se abre así, la barra de
> estado muestra un mensaje indicando que se use el servidor local.

## Uso

- **Vista inicial:** la aplicación abre centrada en México y lista para explorar por
  estados: los 32 estados se colorean con la métrica estatal activa y el panel
  muestra el detalle al hacer clic en cualquiera. El botón **México** de la
  cabecera vuelve a ese modo desde cualquier vista; **Restablecer** regresa al
  panorama mundial.
- **Globo 3D / Mapa 2D:** alterna entre las dos vistas con los botones de la cabecera.
- **Seleccionar un país:** haz clic en el globo o en el mapa 2D. El panel derecho
  muestra sus totales, población, PIB, superficie, desastres por tipo y evolución
  anual. El resto de países se atenúa para resaltar solo el país seleccionado;
  la opción “Resaltar solo el país seleccionado” permite desactivar ese efecto.
- **Límites estatales:** activa o desactiva las provincias/estados. En el mapa 2D
  se muestran los del país elegido; en el globo solo los de México para no sumar
  cientos de polígonos al WebGL. La vista mundial no dibuja los 4,596 estados.
- **Datos por estado (México):** colorea los 32 estados por eventos CENAPRED,
  incendios CONAFOR, población 2020, sequía, declaratorias o sismos USGS.
- **Seleccionar un estado:** haz clic en el estado desde el globo o el mapa 2D,
  o usa el selector **“Ver datos por estado”** del panel. El estado se resalta en
  violeta, la cámara se centra en él y el panel se desplaza automáticamente a su
  detalle (población, municipios, CENAPRED, CONAFOR, declaratorias, sismos y
  sequía). Abajo aparece el ranking de estados para la métrica elegida.
- **Municipios de México:** al seleccionar México, dibuja los 2,478 municipios y
  permite colorearlos por sequía (CONAGUA), población (INEGI) o incendios
  (CONAFOR). Al hacer clic en un municipio se muestra su contexto en el panel.
- **Capas de México:** eventos CENAPRED, declaratorias de Protección Civil y
  sismos USGS de magnitud ≥ 5. Los puntos se filtran con el periodo seleccionado.
  Al hacer clic en un punto del mapa 2D se muestra su detalle. En el globo, los
  conjuntos grandes se fusionan en una sola malla para acelerar el dibujo y no
  admiten clic individual.
- **Sismos globales:** la capa “Sismos globales USGS (M ≥ 6)” dibuja los 3,874
  sismos de magnitud 6 o superior ocurridos en el mundo entre 2000 y 2025. Es la
  única capa de puntos geolocalizados a escala mundial y complementa a EM-DAT,
  que solo tiene coordenadas en el 17.1 % de sus eventos. Se filtra con el
  periodo activo y se muestra tanto en el globo como en el mapa 2D.
- **Filtros del mapa:** despliega el panel “Filtros del mapa” para elegir periodo,
  tipo de desastre y región.
- **Color: variable 1:** colorea los países según número de desastres,
  fallecimientos, afectados acumulados o daños ajustados a 2025.
- **Altura 3D / borde 2D: variable 2:** representa otra métrica con la altura del
  polígono en 3D o con el grosor del borde en 2D. La opción “Sin segunda variable”
  deja todos los países planos y con el borde mínimo.
- **Restablecer:** vuelve al periodo completo, quita tipo y región, restaura las
  variables por defecto y deselecciona el país.
- **Exportar a CSV:** el botón **CSV** de la cabecera descarga los registros del
  filtro activo (país, año, tipo, impactos y cobertura) en un archivo CSV listo
  para abrir en Excel o analizar con pandas.
- **Zoom:** usa la rueda del ratón o los botones `+` y `−`.
- **Panel:** el botón “Panel” lo muestra u oculta; la `×` lo cierra.
- **Panel por país:** al seleccionar un país muestra su información general
  (población, PIB y superficie con sus años de referencia), los totales de
  desastres y la cobertura de cada métrica: cuántos eventos del filtro tienen
  fallecimientos, afectados o daños informados. Los daños se etiquetan como
  ajustados a 2025 y los afectados como suma acumulada.
- **Indicadores de impacto:** cuando la fuente aporta población y PIB, el panel
  calcula fallecimientos y afectados por 100 mil habitantes y daños como
  porcentaje del PIB. Si falta el dato, muestra “Sin dato” y explica por qué.
- **Distribución y tendencia:** las barras por tipo se pueden expandir a los 14
  tipos; la gráfica anual permite cambiar entre eventos, fallecimientos,
  afectados y daños (miles de millones de USD de 2025).

## Variables visuales

Las dos escalas se calculan con los datos del periodo y filtros activos.

| Representación | Métrica | Escala |
|---|---|---|
| Color | Variable 1 | `log1p(valor) / log1p(máximo)` sobre siete paradas: `#1a9850 → #91cf60 → #fee08b → #fdae61 → #f46d43 → #d73027 → #a50026` |
| Altura 3D | Variable 2 | La misma normalización elevada a `0.8`, entre `0.01` y `0.12` radios del globo |
| Borde 2D | Variable 2 | La misma normalización elevada a `0.8`, entre `1.15 px` y `4.8 px` |
| Sin dato | Cualquiera | Color gris claro; altura mínima y borde mínimo |

La escala sigue el esquema típico verde → amarillo → naranja → rojo: verde para
los valores bajos, amarillo para los medios y rojo para los altos. La potencia
`0.8` de la segunda variable realza los valores medios para que la altura y el
borde no dependan solo del país con el máximo. En 3D, las paredes laterales usan
el color del país oscurecido, de modo que la altura se lee como un bloque y no
como una púa de color uniforme. El país seleccionado se resalta en violeta
(`#8e44ad` con borde `#2d0a4e`), un color que no aparece en la escala y que
conserva su valor temático en el panel. La altura mínima de `0.01` evita que la
textura azul del océano atraviese los polígonos cuando no hay segunda variable.

## Datos incluidos

| Archivo | Contenido | Registros |
|---|---|---|
| `data/countries.geojson` | Territorios de Natural Earth, escala 1:50m | 242 geometrías |
| `data/summary.json` | Catálogo por país: totales 2000–2026 y contexto WDI | 220 países |
| `data/events_aggregated.json` | Desastres agregados por país, año y tipo, 2000–2025 | 6,071 filas · 10,745 eventos |
| `data/world_states.geojson` | Provincias/estados de Natural Earth Admin-1, con ISO del país | 4,596 geometrías |
| `data/mexico_states.geojson` | Límites estatales de México (mapa 2D y consultas) | 32 geometrías |
| `data/mexico_municipalities.geojson` | Municipios de México simplificados | 2,478 geometrías |
| `data/mexico.json` | Totales, estados, municipios y puntos de fuentes nacionales | 4,077 CENAPRED · 78,105 incendios · 315 declaratorias · 12,057 sismos |
| `data/usgs_global.json` | Sismos globales USGS de magnitud ≥ 6, geolocalizados | 3,874 sismos (2000–2025) |
| `data/oceano.png` | Textura oceánica generada localmente | 1024 × 512 px |

La aplicación usa `events_aggregated.json` para los totales interactivos. Por eso
la barra de estado y el panel muestran **10,745 eventos de 2000–2025**, aunque
`summary.json` incluya también 2026: ese año está incompleto en la fuente y se
excluye de las comparaciones. La diferencia es de **164 eventos naturales de 2026**.

`events_aggregated.json` está indentado con dos espacios y ordenado por código de
país, año y tipo de desastre. Así se puede abrir en un editor y localizar un país
sin recorrer una sola línea de texto.

### Cobertura de las métricas

La app distingue entre el total de eventos y los eventos que tienen un valor
informado. El panel muestra esa cobertura en cada tarjeta y las sumas solo
incluyen valores informados:

| Métrica | Eventos con dato | Cobertura |
|---|---:|---:|
| Fallecimientos | 7,708 de 10,745 | 71.7 % |
| Afectados | 8,695 de 10,745 | 80.9 % |
| Daños | 3,317 de 10,745 | 30.9 % |

Los daños corresponden a `Total Damage, Adjusted` (USD ajustados a 2025) y los
afectados son una suma acumulada de eventos, no personas únicas. Las tasas por
100 mil habitantes y el porcentaje del PIB se calculan solo cuando la fuente
aporta población y PIB; son indicadores aproximados para comparar países.

### Variables e indicadores del panel

| Variable | Definición | Fuente | Disponibilidad |
|---|---|---|---|
| Eventos | Registros EM-DAT del país en el filtro activo | EM-DAT | 100 % de las filas |
| Fallecimientos | Suma de muertes informadas por evento | EM-DAT | 71.7 % de los eventos |
| Afectados acumulados | Suma de personas afectadas por evento | EM-DAT | 80.9 % de los eventos |
| Daños | `Total Damage, Adjusted` en USD de 2025 | EM-DAT | 30.9 % de los eventos |
| Población, PIB y superficie | Contexto socioeconómico con año de referencia | WDI / Banco Mundial | Varía por país |
| Fallecimientos y afectados por 100 mil hab. | Métrica / población × 100,000 | Cálculo propio | Solo si hay población |
| Daños como % del PIB | Daños en USD / PIB × 100 | Cálculo propio | Solo si hay PIB |
| Distribución por tipo | Eventos agrupados por tipo EM-DAT | EM-DAT | Tipos presentes en el filtro |
| Evolución anual | Serie por año de la métrica elegida | EM-DAT | Según la cobertura de la métrica |
| Fuentes nacionales de México | CENAPRED, CONAFOR, CONAGUA, INEGI, USGS y DOF | Fuentes nacionales | Solo México |

Cuando una variable no existe para un país, el panel muestra “Sin dato” y no
imputa un cero. La cobertura se indica en cada tarjeta y la barra de estado
resume el número de eventos del filtro.

La procedencia, las transformaciones y las limitaciones se detallan en
[`docs/PROCEDENCIA.md`](docs/PROCEDENCIA.md).

### Regenerar las capas interactivas

Si tienes el CSV integrado del proyecto de análisis, puedes reconstruir
`events_aggregated.json` con las mismas reglas de agregación:

```bash
python scripts/preparar_eventos_web.py
```

Por defecto lee `../../Proyecto_Desastres_Naturales/data/processed/emdat_natural_integrado.csv`
y escribe en `data/events_aggregated.json`. También acepta `--entrada` y `--salida`.
Este script requiere **pandas**; la aplicación para ejecutarse no lo necesita.

La cartografía estatal mundial, los estados y municipios de México y
`mexico.json` se reconstruyen desde `fuentes/` con:

```bash
python3 scripts/preparar_cartografia_extra.py
```

Ese script usa solo la biblioteca estándar (incluye una simplificación
Douglas-Peucker para los municipios) y tarda menos de un minuto.

## Estructura del código

```text
Proyecto_Desastres_Naturales_Final/
├── README.md                  Documentación principal
├── README_ANALISIS.md         Análisis, mejoras y validación de datos
├── index.html                 Interfaz y carga de librerías locales
├── style.css                  Estilos de la aplicación
├── servir.py                  Servidor local (solo biblioteca estándar)
├── iniciar.bat                Lanzador para Windows
├── iniciar.command            Lanzador para macOS/Linux
├── js/
│   ├── main.js                Arranque y coordinación general
│   ├── config.js              Años, rutas, alias ISO y paleta
│   ├── datos.js               Carga y validación de JSON/GeoJSON
│   ├── filtros.js             Controles de periodo, tipo, región y métricas
│   ├── agregados.js           Filtrado y sumas por país y mundo
│   ├── colores.js             Escalas de color y de altura/borde
│   ├── mapa3d.js              Globo Globe.gl, cámara, alturas y puntos
│   ├── mapa2d.js              Mapa D3, zoom, estados, municipios y puntos
│   ├── panel.js               Panel, cobertura, indicadores, tipos, tendencia y México
│   └── formato.js             Números, USD y escape de texto
├── data/                      Datos y textura que consume la app
├── libs/                      Globe.gl 2.45.0 y D3 7.9.0 locales
├── scripts/
│   ├── preparar_cartografia.py       Natural Earth → countries.geojson
│   ├── preparar_cartografia_extra.py Estados del mundo, México y mexico.json
│   ├── preparar_eventos_web.py       CSV integrado → events_aggregated.json
│   ├── preparar_sismos_globales.py   GeoJSON USGS → usgs_global.json
│   ├── generar_textura.py            Textura oceánica procedural
│   └── verificar_datos.py            Comprobación de las cifras documentadas
├── fuentes/
│   ├── world_countries.geojson       Natural Earth Admin-0
│   ├── estados_mundo.geojson         Natural Earth Admin-1 (todo el mundo)
│   ├── usgs_global_raw.geojson       Sismos globales USGS (M ≥ 6)
│   └── mexico/                       Límites y CSV de fuentes mexicanas
├── ml/                                Clasificación/predicción (XGBoost y red neuronal)
│   ├── preparar_dataset.py
│   ├── entrenar_modelos.py
│   ├── dataset_desastres.csv
│   ├── resultados.json
│   └── figuras/ · modelos/
├── tests/
│   └── pruebas.mjs                     Pruebas de la lógica de datos (Node)
├── requirements.txt                   Dependencias del análisis y el ML
├── package.json                       Declara los módulos ES y el script de pruebas
└── docs/
    └── PROCEDENCIA.md           Fuentes, transformaciones y límites
```

El código está dividido en módulos con responsabilidades separadas y comentarios
en español. `main.js` no contiene lógica de mapas ni de datos: solo conecta los
módulos y mantiene el estado de la vista.

## Verificación

Comprueba la integridad de los datos sin abrir el navegador:

```bash
python scripts/verificar_datos.py
```

También hay pruebas automatizadas de la lógica de datos (requieren Node.js):

```bash
node tests/pruebas.mjs
```

Salida esperada:

```text
ATLAS · verificación de datos
  summary.json:               220 filas
  events_aggregated.json:    6071 filas
  eventos 2000-2025:        10745
  eventos 2026 (excluidos):   164
  países con registros:       220
  tipos de desastre:           14
  geometrías:                 242
  México:                     168 eventos EM-DAT
  Palestina:                    9 eventos
  estados del mundo:         4596
  estados de México:           32
  municipios de México:      2478
  CENAPRED:                  4077
  incendios CONAFOR:        78105
  declaratorias:              315
  sismos USGS:              12057

Todo coincide con las cifras documentadas.
```

También se probó la aplicación servida por HTTP con Chromium en modo headless:

- Carga inicial en ~1.3 s; 10,745 eventos EM-DAT y 220 países con registros.
- El globo 3D crea su canvas y conserva su contexto WebGL al alternar con el mapa 2D.
- El mapa 2D dibuja 242 países y, al elegir un país, sus provincias/estados.
- Al seleccionar México se dibujan sus 32 estados y el resto de países se atenúa.
- Al activar municipios se dibujan 2,478 polígonos con las tres métricas disponibles.
- Las capas CENAPRED, declaratorias y USGS suman 2,612 puntos en el periodo completo
  y se reducen a 654 en 2010–2015.
- “Restablecer” vuelve a 10,745 eventos, quita las capas de México y restaura el
  panorama mundial.
- El panel muestra la cobertura por métrica (México: 84.5 %, 76.2 % y 40.5 %;
  mundo: 71.7 %, 80.9 % y 30.9 %) y calcula tasas por 100 mil habitantes y daños
  como porcentaje del PIB.
- La gráfica anual cambia entre eventos, fallecimientos, afectados y daños; la
  distribución por tipo se expande de 8 a los 14 tipos, y los países sin
  población/PIB o sin registros muestran “Sin dato” sin cifras heredadas.
- Los estados de México se colorean por la métrica elegida y al hacer clic
  muestran población, sequía, incendios, declaratorias y sismos.
- Sin errores de consola, sin recursos externos y sin peticiones fallidas.
- Abierto con `file://`, muestra el aviso para usar el servidor local.

### Rendimiento del globo

El globo se optimizó para equipos sin GPU dedicada:

- Los puntos grandes (más de 300) se fusionan en una sola malla (`pointsMerge`),
  lo que reduce miles de llamadas de dibujo a una.
- La resolución de los puntos se redujo para disminuir la geometría de cada marcador.
- El render se hace a escala 1:1 de píxeles, sin multiplicar por la densidad Retina.
- El globo se pausa tras tres segundos sin interacción y se reanuda al mover el
  ratón o tocar la pantalla.
- Los 4,596 estados del mundo se descargan solo al elegir un país distinto de
  México y se dibujan en el mapa 2D; en el globo solo se añaden los estados de
  México. La vista mundial no dibuja los 4,596 polígonos.

Si aun así se siente pesado, conviene comprobar que el navegador tenga activada
la aceleración por hardware (en Chrome/Edge: Configuración → Sistema).

La segunda variable también se comprobó en 2D: con “Afectados acumulados” los bordes
van de 1.15 a 4.8 px (México 4.128, Estados Unidos 4.407, China 4.8, Santo Tomé
3.505); con “Fallecimientos” cambian (México 3.690, Estados Unidos 4.064, China
4.626, Santo Tomé 2.486); con “Sin segunda variable” todos quedan en 1.15 px. En
3D, China aparece elevada al centrar el globo en ese país.

## Limitaciones y decisiones

- **EM-DAT se agrega por país.** Solo el 17.1 % de los desastres naturales tiene
  coordenadas (10.9 % si se cuenta el total original con los tecnológicos); por
  eso el mapa mundial usa polígonos y totales por país. Los puntos individuales
  solo existen en las capas mexicanas (CENAPRED, declaratorias y USGS).
- **Los datos faltantes no se imputan como cero.** En EM-DAT el cero se registra
  como ausencia. Si un país no tiene fallecimientos, afectados o daños informados,
  el panel muestra “Sin dato”; las sumas solo incluyen valores informados.
- **2026 está incompleto.** Se excluye de los totales interactivos y de la
  tendencia anual para no comparar un año parcial con años completos.
- **Nueve códigos del resumen no tienen polígono** en Natural Earth: `AZO`, `GLP`,
  `GUF`, `MTQ`, `MYT`, `REU`, `SCG`, `SPI` y `TKL`. Sus registros existen en los
  datos, pero no se pueden seleccionar en el mapa.
- **Palestina y Sudán del Sur** usan códigos distintos en las fuentes: Natural Earth
  usa `PSX` y `SDS`; EM-DAT usa `PSE` y `SSD`. La app normaliza ambos con alias.
- **La vista 2D no tiene altura.** El grosor del borde es una representación
  sustituta de la segunda variable, no una extrusión tridimensional.
- **Las escalas son relativas al filtro activo.** Un mismo país puede verse más
  oscuro o más alto al cambiar el periodo o el tipo; no son valores absolutos.
- **Los años de referencia WDI varían por país e indicador.** El panel muestra el
  año disponible junto a población, PIB y superficie; algunos países no tienen dato.
- **Las tasas y el porcentaje del PIB son aproximados.** Comparan los daños
  ajustados a 2025 con un PIB de otro año de referencia y acumulan 26 años de
  eventos; sirven para ordenar países, no para contabilidad exacta.
- **Las fuentes mexicanas no son un censo único.** CENAPRED registra afectaciones
  (varias pueden ser el mismo acontecimiento), CONAFOR incluye incendios de causas
  humanas y naturales, CONAGUA mide sequía por municipio y fecha, y USGS registra
  sismos aunque no hayan causado desastres. No deben sumarse entre sí como si
  fueran eventos independientes.
- **Las referencias estatales y municipales son aproximadas.** CENAPRED y las
  declaratorias usan centroides cuando la fuente no aporta coordenadas exactas.
  Los totales estatales de eventos multiestado se reparten entre las entidades
  mencionadas, por lo que la suma por estado puede superar el total nacional.
- **Los municipios se simplificaron para la web.** La geometría conserva la forma
  general y las claves CVEGEO, pero no debe usarse para mediciones de precisión.
- **Los puntos fusionados del globo no son clicables uno por uno.** Es una
  decisión de rendimiento; el detalle individual está disponible en el mapa 2D.
- **Las métricas estatales son agregados de fuentes distintas.** CENAPRED cuenta
  afectaciones, CONAFOR incendios, CONAGUA municipios con sequía, USGS sismos y
  DOF declaratorias; no son comparables entre sí ni deben sumarse.
- **EM-DAT no es un censo.** Registra desastres que superan umbrales de impacto y
  depende de la capacidad de reporte de cada país; la ausencia de registros no
  implica ausencia de desastres.

## Créditos y licencias

- **EM-DAT:** CRED/UCLouvain, *EM-DAT Public*, versión 2026-10-09, consultada el
  2026-10-12. <https://www.emdat.be>. Uso académico; consulta los términos de la fuente.
- **World Development Indicators:** Banco Mundial, API de datos.
  <https://databank.worldbank.org>. Licencia CC BY 4.0.
- **Natural Earth:** *Admin 0 Countries*, escala 1:50m, dominio público.
  <https://www.naturalearthdata.com>.
- **Globe.gl 2.45.0:** Vasco Asturiano, licencia MIT.
  <https://github.com/vasturiano/globe.gl>.
- **D3 7.9.0:** Mike Bostock, licencia ISC. <https://d3js.org>.
- **CENAPRED:** datos abiertos del Centro Nacional de Prevención de Desastres.
- **CONAFOR:** Estadísticas de incendios forestales.
- **CONAGUA:** Monitor de Sequía de México.
- **INEGI:** Censo de Población y Vivienda 2020.
- **USGS:** ANSS Comprehensive Earthquake Catalog.
- **Protección Civil:** Declaratorias de desastre y emergencia publicadas en el DOF.
- **Natural Earth Admin-1:** provincias y estados, dominio público.

Las licencias completas de Globe.gl y D3 están en `libs/`.
