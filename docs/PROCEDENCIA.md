# Procedencia y transformación de los datos

Este documento describe de dónde salen los archivos de `data/`, cómo se
transformaron y qué límites tienen. La aplicación no inventa datos. La vista
mundial trabaja con **agregados por país** construidos a partir de EM-DAT y de
indicadores del Banco Mundial; la vista de México añade capas de CENAPRED,
CONAFOR, CONAGUA, INEGI, USGS, Protección Civil y cartografía estatal/municipal.

## 1. Artefactos que consume la aplicación

| Archivo | Contenido | Tamaño lógico |
|---|---|---|
| `data/countries.geojson` | Polígonos de países y territorios | 242 geometrías |
| `data/summary.json` | Catálogo por país con totales 2000–2026 y contexto WDI | 220 filas |
| `data/events_aggregated.json` | Desastres por país, año y tipo, 2000–2025 | 6,071 filas · 10,745 eventos |
| `data/world_states.geojson` | Provincias/estados de Natural Earth Admin-1 con ISO del país | 4,596 geometrías |
| `data/mexico_states.geojson` | Límites estatales de México | 32 geometrías |
| `data/mexico_municipalities.geojson` | Municipios de México simplificados | 2,478 geometrías |
| `data/mexico.json` | Totales, estados, municipios y puntos de fuentes mexicanas | CENAPRED, CONAFOR, CONAGUA, INEGI, USGS y DOF |
| `data/usgs_global.json` | Sismos globales USGS de magnitud ≥ 6 con coordenadas | 3,874 sismos (2000–2025) |
| `data/oceano.png` | Textura del globo generada localmente | 1024 × 512 px |

La aplicación usa `events_aggregated.json` para el mapa, el panel y la barra de
estado. `summary.json` aporta el nombre, la región, la población, el PIB y la
superficie del país seleccionado. Los totales de desastres de `summary.json`
incluyen 2026 y **no** se usan para los totales interactivos.

## 2. Fuentes primarias

### 2.1 EM-DAT

- **Producto:** EM-DAT Public, CRED/UCLouvain.
- **Versión:** 2026-10-09.
- **Archivo:** `public_emdat_2026-10-12.xlsx`, hoja `EM-DAT Data`.
- **Contenido:** 17,082 registros y 47 columnas; desastres naturales y
  tecnológicos del periodo 2000–2026. El corte de la exportación es el
  2026-10-12.
- **Uso:** fuente de los conteos, fallecimientos, personas afectadas y daños
  económicos.
- **Sitio:** <https://www.emdat.be>.
- **Cita sugerida:** EM-DAT, CRED / UCLouvain, Bruselas, Bélgica.
  <https://www.emdat.be>. Consulta: 2026-10-12.

El archivo original y el conjunto procesado se conservan en el proyecto de
análisis:

```text
Proyecto_Desastres_Naturales/
├── data/raw/public_emdat_2026-10-12.xlsx
└── data/processed/emdat_natural_integrado.csv
```

### 2.2 World Development Indicators (WDI)

- **Producto:** World Development Indicators, Banco Mundial.
- **Acceso:** API de datos, <https://api.worldbank.org>.
- **Indicadores descargados:**
  - `SP.POP.TOTL` — población total.
  - `NY.GDP.MKTP.CD` — PIB en US$ corrientes.
  - `NY.GDP.PCAP.CD` — PIB per cápita en US$ corrientes.
  - `AG.SRF.TOTL.K2` — superficie total en km².
- **Archivo:** `data/raw/wdi_paises.csv` (261 filas, 5 columnas).
- **Uso:** contexto socioeconómico del panel.
- **Año de referencia:** el último disponible para cada país e indicador. La
  mayoría de los países tiene población y PIB de 2025 y superficie de 2024; unos
  pocos tienen años anteriores o ningún dato. El panel muestra el año junto a la
  población y el PIB.
- **Licencia:** CC BY 4.0.

### 2.3 Natural Earth

- **Producto:** Natural Earth, *Admin 0 Countries*, escala 1:50m.
- **Archivo:** `fuentes/world_countries.geojson`; identificador interno
  `ne_50m_admin_0_countries`.
- **Contenido:** 242 geometrías con atributos `ADM0_A3`, `NAME`, `NAME_ES`,
  `CONTINENT`, entre otros.
- **Uso:** polígonos del globo 3D y del mapa 2D.
- **Origen:** <https://www.naturalearthdata.com> y conjunto publicado en
  <https://naturalearth.s3.amazonaws.com/50m_cultural/ne_50m_admin_0_countries.zip>.
- **Licencia:** dominio público.

`ADM0_A3` es un identificador cartográfico de Natural Earth; no siempre coincide
con un código ISO 3166 oficial. Por eso la aplicación normaliza dos casos
especiales (véase la sección 4).

### 2.4 Natural Earth Admin-1

- **Producto:** Natural Earth, *Admin 1 States/Provinces*, escala 1:10m.
- **Archivo fuente:** `fuentes/estados_mundo.geojson` (derivado del shapefile
  oficial; contiene 4,596 provincias/estados).
- **Uso:** límites estatales/provinciales del mundo.
- **Transformación:** se añade el código ISO3 del país mediante los nombres de
  Admin-0 y una tabla de alias para territorios pequeños; las coordenadas se
  redondean a tres decimales.
- **Licencia:** dominio público.

### 2.5 Fuentes mexicanas

- **CENAPRED:** afectaciones por desastres en México; 4,077 registros con
  referencia estatal o municipal. Los eventos con referencia estatal se usan
  para totales por entidad y los de referencia municipal también como puntos.
- **CONAFOR:** 78,105 incendios forestales (2015–2025); se agregan por estado y
  municipio y se suman las superficies reportadas.
- **CONAGUA:** monitor de sequía municipal (2003–2025); se usa la categoría de
  la última medición de 2025 y el número de mediciones con sequía.
- **INEGI:** población municipal del Censo 2020; no se estiman años intermedios.
- **USGS:** 12,057 sismos dentro del territorio mexicano (2000–2025); se
  cuentan por estado con punto en polígono y se dibujan los de magnitud ≥ 5.
- **Protección Civil:** 315 declaratorias publicadas en el DOF; 314 tienen un
  punto municipal utilizable.

Todas las fuentes mexicanas se procesaron en el proyecto
`Proyecto_Desastres_Organizado` y se resumen en `data/mexico.json`. Las cifras
de impacto de cada fuente **no se suman entre sí** para evitar dobles conteos.

### 2.6 Sismos globales USGS

- **Producto:** catálogo FDSN de USGS (US Geological Survey), dominio público.
- **Consulta:** sismos de magnitud ≥ 6.0 entre 2000-01-01 y 2025-12-31,
  ordenados por tiempo.
- **Archivo fuente:** `fuentes/usgs_global_raw.geojson` (3,874 eventos).
- **Transformación:** `scripts/preparar_sismos_globales.py` reduce el GeoJSON a
  `data/usgs_global.json` con latitud, longitud, magnitud, año, lugar, hora y
  bandera de tsunami por sismo. No se estiman ni se descartan valores.
- **Uso:** capa opcional de puntos geolocalizados a escala mundial. Complementa
  a EM-DAT, cuya cobertura de coordenadas es del 17.1 %; los sismos globales
  permiten visualizar la distribución espacial de uno de los desastres más
  frecuentes sin depender de las coordenadas de EM-DAT.
- **Sitio:** <https://earthquake.usgs.gov/fdsnws/event/1/>.

Esta capa **no se suma** a los totales de EM-DAT: es una fuente distinta, con
otra definición de evento (todo sismo M ≥ 6, haya causado o no un desastre).

## 3. Cadena de transformación

### 3.1 Preprocesamiento de EM-DAT

El proyecto de análisis (`Proyecto_Desastres_Naturales/src/preprocesamiento.py`
y el cuaderno `notebooks/01_Analisis_y_Preprocesamiento_EMDAT.ipynb`) realizó:

1. **Filtro de desastres naturales.** Se excluyeron 6,171 registros
   tecnológicos. Quedaron 10,911 registros naturales.
2. **Eliminación de fechas imposibles.** Se quitaron dos registros con
   `End Year < Start Year`: `1988-0424-VEN` y `1995-0275-NPL`. El conjunto
   natural limpio quedó en **10,909 registros**.
3. **Construcción de fechas y duración.** Se combinaron año, mes y día de
   inicio y fin; las duraciones negativas por fechas imprecisas se llevaron a
   `NaN` en lugar de inventar un valor.
4. **Banderas de reporte.** Se crearon columnas como
   `reporta_Total_Deaths`, `reporta_No_Affected` y `reporta_impacto` para
   distinguir “dato desconocido” de “cero real”. No se imputó cero.
5. **Daño económico canónico.** Se usó `Total Damage, Adjusted` con respaldo en
   la versión sin ajustar; el resultado se guardó en `dano_total_miles_usd`
   (miles de US$).
6. **Integración WDI.** Se unieron población, PIB, PIB per cápita y superficie
   por código ISO3, verificando que no se multiplicaran las filas.
7. **Exportación.** Se generaron, entre otros:
   - `emdat_natural_integrado.csv`: 10,909 filas × 76 columnas.
   - `paises_resumen.csv`: 220 filas × 17 columnas.

El año 2026 está incompleto en la fuente. La tabla pública contiene 309 registros
de 2026 (corte 2026-10-12); al filtrar solo desastres naturales quedan **164**.
Por eso la aplicación excluye 2026 de los totales y de la tendencia anual.

### 3.2 `summary.json`: catálogo por país

`summary.json` se deriva de `paises_resumen.csv` y del contexto WDI:

- Se conservan los **220 países** con al menos un desastre natural en EM-DAT.
- La clave `Country` se renombra a `Pais`; los nombres y las regiones se
  presentan en español (`América`, `África`, `Asia`, `Europa`, `Oceanía`).
- Se agregan los años de referencia de población, PIB, PIB per cápita y
  superficie (`poblacion_anio`, `pib_usd_anio`, etc.).
- Los campos numéricos se guardan como números JSON; los valores ausentes se
  conservan como `null`, sin imputación.
- Los totales (`eventos`, `muertes`, `afectados`, `dano_miles_usd`) cubren
  **2000–2026** y suman 10,909 eventos. La aplicación no los usa para el mapa;
  solo usa `Pais`, `Region`, población, PIB, superficie y sus años.
- Hay 17 países sin población/superficie y 20 sin PIB/PIB per cápita; el panel
  muestra “Sin dato” en esos casos.

Este archivo es un catálogo curado: los años de referencia WDI varían por país y
no se reconstruyen con un script único. Las reglas anteriores permiten auditarlo
y actualizarlo.

### 3.3 `events_aggregated.json`: capa interactiva

Se deriva de `emdat_natural_integrado.csv` con estas reglas:

1. Filtrar `Start Year` entre **2000 y 2025**, ambos inclusive. Quedan **10,745
   eventos**.
2. Agrupar por `ISO`, `Start Year` y `Disaster Type`.
3. Contar los registros del grupo y sumar los impactos informados.
4. Traducir los tipos de desastre al español.
5. Escribir una fila por grupo, ordenada por ISO, año y tipo, con indentación de
   dos espacios y sin escapes Unicode para que el archivo sea legible.

El resultado tiene **6,071 filas**, **220 países** y **14 tipos**. El script
`scripts/preparar_eventos_web.py` reproduce exactamente estas filas y valores a
partir del CSV integrado; se comprobó que no hay diferencias en las 6,071 claves
`(iso, year, type)`.

#### Campos de cada fila

| Campo | Definición |
|---|---|
| `iso` | Código ISO3 del país según EM-DAT |
| `year` | Año de inicio del desastre (2000–2025) |
| `type` | Tipo de desastre en español |
| `events` | Número de registros del grupo |
| `deaths` | Suma de `Total Deaths` de los registros con valor informado |
| `affected` | Suma de `Total Affected` de los registros con valor informado |
| `damageK` | Suma de `dano_total_miles_usd` (miles de US$) |
| `reportedDeaths` | Número de registros del grupo con `Total Deaths` informado |
| `reportedAffected` | Número de registros con `Total Affected` informado |
| `reportedDamage` | Número de registros con daño informado |

`reportedDeaths`, `reportedAffected` y `reportedDamage` son **conteos**, no
booleanos. El panel los usa como indicador de cobertura: si el conteo es cero,
muestra “Sin dato” en lugar de un cero que podría significar “no se reportó”.

En el conjunto 2000–2025 hay 7,708 eventos con fallecimientos informados, 8,695
con personas afectadas y 3,317 con daño informado. Las sumas solo incluyen esos
valores; **no se imputan ceros**.

#### Tipos de desastre

| EM-DAT | Interfaz |
|---|---|
| Animal incident | Incidente con animales |
| Drought | Sequía |
| Earthquake | Terremoto |
| Epidemic | Epidemia |
| Extreme temperature | Temperatura extrema |
| Flood | Inundación |
| Glacial lake outburst flood | Inundación por desborde glaciar |
| Impact | Impacto |
| Infestation | Infestación |
| Mass movement (dry) | Movimiento en masa (seco) |
| Mass movement (wet) | Movimiento en masa (húmedo) |
| Storm | Tormenta |
| Volcanic activity | Actividad volcánica |
| Wildfire | Incendio forestal |

### 3.4 Cartografía

`scripts/preparar_cartografia.py` lee `fuentes/world_countries.geojson` y
escribe `data/countries.geojson`:

- Conserva la geometría original; no genera coordenadas nuevas.
- Convierte `ADM0_A3` en `ISO`.
- Convierte `NAME_ES` (o `NAME` si falta) en `name`.
- Conserva 242 territorios.

El resultado se usa tanto en Globe.gl como en D3. Los territorios sin registros
en EM-DAT se pintan con el color de “sin dato”.

### 3.4.1 Cartografía estatal y municipal

`scripts/preparar_cartografia_extra.py` genera, sin dependencias externas:

- `data/world_states.geojson`: las 4,596 provincias/estados de Admin-1 con
  `ISO`, `name` y `admin`.
- `data/mexico_states.geojson`: los 32 estados de México con `CVEGEO`, `ISO` y
  `name`.
- `data/mexico_municipalities.geojson`: los 2,478 municipios con `CVEGEO`,
  `CVE_ENT` y `name`, simplificados con Douglas-Peucker (tolerancia 0.0025°).
- `data/mexico.json`: totales nacionales, agregados por estado, contexto por
  municipio y puntos de CENAPRED, declaratorias y USGS.

La simplificación de municipios reduce el archivo de 52 MB a ~4 MB. No altera
las claves CVEGEO ni el número de polígonos.


### 3.5 Textura del globo

`scripts/generar_textura.py` crea `data/oceano.png` con un degradado matemático
de 1024 × 512 px. No descarga ni copia imágenes de terceros; la textura es
propia y reproducible.

## 4. Correspondencia geográfica

- `summary.json` tiene 220 códigos; `countries.geojson` tiene 242 geometrías.
- **211 códigos del resumen tienen polígono** y pueden seleccionarse en el mapa.
- **Nueve códigos no tienen polígono** en Natural Earth:

  `AZO` (Azores), `GLP` (Guadalupe), `GUF` (Guayana Francesa), `MTQ`
  (Martinica), `MYT` (Mayotte), `REU` (Reunión), `SCG` (Serbia y Montenegro),
  `SPI` (Islas Canarias) y `TKL` (Tokelau).

  Sus registros existen en los datos, pero no se pueden seleccionar en el mapa.

- **Dos alias** resuelven discrepancias entre fuentes:

  | Natural Earth | EM-DAT | País |
  |---|---|---|
  | `PSX` | `PSE` | Estado de Palestina |
  | `SDS` | `SSD` | Sudán del Sur |

  La función `isoOf` de `js/config.js` aplica estos alias al pintar y al
  seleccionar un país.

- **31 geometrías no tienen filas** en el resumen (por ejemplo, Aruba, Andorra,
  la Antártida, Baréin, Brunéi, Groenlandia, Mónaco, Nauru, San Marino o el
  Vaticano). Aparecen en gris y no tienen datos que mostrar.

## 5. Validaciones realizadas

### 5.1 Verificación automática

```bash
python scripts/verificar_datos.py
```

Comprueba:

- 220 filas en `summary.json`.
- 6,071 filas y 10,745 eventos en `events_aggregated.json`.
- Años 2000–2025, 220 países y 14 tipos.
- Diferencia de 164 eventos de 2026 entre el resumen y la capa interactiva.
- 242 geometrías.
- Los nueve códigos sin geometría.
- México: 168 eventos, 2,626 fallecimientos y 14,860,260 afectados.
- Palestina: 9 eventos.
- Terremotos 2010–2025: 409 eventos en 66 países.

### 5.2 Pruebas en navegador

Con la app servida por HTTP y un navegador Edge en modo headless:

- Carga inicial: 10,745 eventos, 220 países, canvas 3D y 242 polígonos en 2D.
- México: 168 eventos, 2,626 fallecimientos, 14,860,260 afectados, 76.96 mil M
  USD en daños; población 131,946,900; PIB 1.83 B USD; superficie 1,957,194 km².
- Palestina: 9 eventos y 35 fallecimientos; el alias `PSX → PSE` funciona.
- Filtro “Terremoto, 2010–2025”: 409 eventos en 66 países.
- “Restablecer”: vuelve a 10,745 eventos y “Panorama mundial”.
- Sin errores de consola y sin peticiones a recursos externos.
- Abierto con `file://`: muestra el aviso para usar el servidor local.
- `servir.py`: HTTP 200 para `index.html` y para `countries.geojson`.

### 5.3 Segunda variable

En el mapa 2D, con “Afectados acumulados” como segunda variable:

| País | Grosor del borde |
|---|---|
| México | 4.128 px |
| Estados Unidos | 4.407 px |
| China | 4.800 px |
| Santo Tomé y Príncipe | 3.505 px |

Al cambiar a “Fallecimientos”, los grosores cambian (México 3.690, Estados
Unidos 4.064, China 4.626, Santo Tomé y Príncipe 2.486); con “Sin segunda
variable”, todos quedan en 1.15 px. En 3D, China aparece elevada al centrar el
globo en ese país.

### 5.4 Codificación visual

- **Color (variable 1):** escala logarítmica normalizada entre 0 y 1, con siete
  paradas `#1a9850 → #91cf60 → #fee08b → #fdae61 → #f46d43 → #d73027 → #a50026`.
  El verde representa valores bajos, el amarillo los medios y el rojo oscuro los
  máximos del filtro activo.
- **Altura 3D (variable 2):** normalización logarítmica elevada a la potencia
  `0.8`, interpolada entre `0.01` y `0.12` radios del globo. El mínimo no es cero:
  deja una separación de una centésima de radio para evitar que la textura del
  océano atraviese los polígonos (z-fighting) cuando no hay segunda variable.
  Las paredes laterales heredan el color del país oscurecido.
- **Borde 2D (variable 2):** la misma normalización con potencia `0.8`,
  interpolada entre `1.15 px` y `4.8 px`.
- **Selección:** violeta (`#8e44ad` en 2D, `rgba(142,68,173,.95)` en 3D) con
  borde `#2d0a4e`, elegido porque no aparece en la escala verde-roja.
- **Sin dato:** gris claro, altura mínima y borde mínimo; no se confunde con el
  verde de los valores bajos.

## 6. Limitaciones y sesgos

1. **EM-DAT no es un censo.** Incluye desastres que superan umbrales de impacto
   (aproximadamente 10 fallecimientos o 100 personas afectadas) y depende de la
   capacidad de reporte de cada país. La ausencia de registros no implica
   ausencia de desastres.
2. **Subregistro histórico.** Los primeros años del periodo tienen menos
   registros que los recientes; las tendencias deben leerse con cautela.
3. **Datos faltantes.** El daño económico falta en una proporción alta de los
   eventos; fallecimientos y afectados también tienen ausencias. No se imputan
   ceros porque EM-DAT registra la ausencia en lugar del cero.
4. **Coordenadas escasas en EM-DAT.** Solo el 17.1 % de los desastres naturales
   tiene latitud y longitud (10.9 % del total original, que incluye tecnológicos);
   por eso el mapa mundial usa agregados por país. Los puntos individuales solo
   se muestran en las capas mexicanas que sí los aportan.
5. **2026 parcial.** Se excluye de los totales interactivos y de la tendencia.
6. **Agregación por país.** Un evento que afecta a varios países se contabiliza
   en cada país según los registros de EM-DAT; no se reconstruyen eventos
   individuales ni se eliminan posibles solapamientos.
7. **Códigos sin polígono.** Nueve países o territorios del resumen no tienen
   geometría en Natural Earth y no se pueden seleccionar en el mapa.
8. **Años WDI heterogéneos.** La población, el PIB y la superficie pueden
   referirse a años distintos; el panel muestra el año disponible.
9. **Daño en miles de US$.** `damageK` está en miles de dólares; la interfaz
   multiplica por 1,000 y muestra el resultado en formato compacto.
10. **Fuentes mexicanas heterogéneas.** CENAPRED, CONAFOR, CONAGUA, USGS y las
    declaratorias miden cosas distintas; sus cifras no se suman entre sí. Las
    referencias estatales y municipales son aproximadas cuando la fuente no
    aporta coordenadas exactas.
11. **Escalas relativas.** Color, altura y borde se normalizan con el máximo del
    filtro activo. Un mismo país puede cambiar de intensidad al cambiar el
    periodo o el tipo; no son valores absolutos.
12. **Vista 2D sin altura.** El grosor del borde es una variable visual
    sustituta; la altura real solo existe en el globo 3D.

## 7. Reproducibilidad

### 7.1 Ejecutar la aplicación

```bash
python servir.py
```

No requiere pandas ni conexión a Internet: las librerías y los datos ya están en
la carpeta.

### 7.2 Regenerar la capa interactiva

Desde esta carpeta, con el CSV integrado del proyecto de análisis:

```bash
python scripts/preparar_eventos_web.py
python scripts/verificar_datos.py
```

Si el CSV está en otra ruta:

```bash
python scripts/preparar_eventos_web.py --entrada RUTA/emdat_natural_integrado.csv
```

`preparar_eventos_web.py` requiere pandas. La aplicación no.

### 7.3 Regenerar cartografía y textura

```bash
python scripts/preparar_cartografia.py
python scripts/generar_textura.py
```

Ambos scripts usan solo la biblioteca estándar y conservan las geometrías
originales.

### 7.4 Actualizar `summary.json`

`summary.json` es un catálogo curado a partir de `paises_resumen.csv` y del
contexto WDI. Para actualizarlo se debe volver a ejecutar el preprocesamiento del
proyecto de análisis, revisar los nombres y regiones en español, y conservar los
años de referencia de cada indicador. Las reglas están en la sección 3.2.

### 7.5 Regenerar la capa de sismos globales

```bash
python scripts/preparar_sismos_globales.py --entrada fuentes/usgs_global_raw.geojson
```

Para actualizar la capa se vuelve a descargar el GeoJSON desde el servicio FDSN
de USGS y se ejecuta el script; usa solo la biblioteca estándar.

## 8. Licencias y atribución

- **EM-DAT:** CRED/UCLouvain. Uso académico; consultar los términos de uso en
  <https://www.emdat.be>.
- **World Development Indicators:** Banco Mundial, CC BY 4.0.
- **Natural Earth:** dominio público.
- **Globe.gl 2.45.0:** Vasco Asturiano, licencia MIT; texto en
  `libs/globe.gl.LICENSE`.
- **D3 7.9.0:** Mike Bostock, licencia ISC; texto en `libs/d3.LICENSE`.
- **CENAPRED:** datos abiertos del Centro Nacional de Prevención de Desastres;
  uso académico.

Las geometrías representan el conjunto cartográfico de Natural Earth y no
constituyen una postura sobre límites o soberanía.
