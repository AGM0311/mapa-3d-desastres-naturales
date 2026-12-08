/**
 * Constantes compartidas por la aplicación.
 * Centralizarlas evita repetir rutas, años y códigos en varios módulos.
 */

export const YEAR_MIN = 2000;
export const YEAR_MAX = 2025;

export const DATA_PATHS = {
  countries: 'data/countries.geojson',
  summary: 'data/summary.json',
  events: 'data/events_aggregated.json',
  mexico: 'data/mexico.json',
  usgsGlobal: 'data/usgs_global.json',
};

/**
 * Cartografía adicional. Se descarga aparte porque los estados del mundo
 * ocupan varios megabytes y solo se necesitan al elegir un país.
 */
export const EXTRA_PATHS = {
  worldStates: 'data/world_states.geojson',
  mexicoStates: 'data/mexico_states.geojson',
  mexicoMunicipalities: 'data/mexico_municipalities.geojson',
};

/**
 * Natural Earth usa PSX y SDS para Palestina y Sudán del Sur;
 * EM-DAT usa PSE y SSD. Normalizamos ambos códigos para que las
 * estadísticas se encuentren al seleccionar el país en el mapa.
 */
export const ISO_ALIAS = {
  PSX: 'PSE',
  SDS: 'SSD',
};

export const METRIC_LABEL = {
  events: 'Desastres registrados',
  deaths: 'Fallecimientos reportados',
  affected: 'Personas afectadas (suma de eventos)',
  damageK: 'Daños (USD ajustados a 2025)',
};

export const RESPONSE_TIME_TEXT = 'Sin dato (no disponible en EM-DAT)';

export const isoOf = feature =>
  ISO_ALIAS[feature?.properties?.ISO] || feature?.properties?.ISO;

/**
 * Paleta compartida por el globo 3D y el mapa 2D.
 *
 * La escala sigue el esquema típico verde → amarillo → naranja → rojo:
 * verde para valores bajos, amarillo para los medios y rojo para los altos.
 * El violeta queda reservado para el país elegido, porque no aparece en la
 * escala y se distingue incluso de los verdes y rojos.
 */
export const COLORS = {
  noData: 'rgba(160,172,184,.18)',
  scaleStops: [
    '#1a9850',
    '#91cf60',
    '#fee08b',
    '#fdae61',
    '#f46d43',
    '#d73027',
    '#a50026',
  ],
  selectedCap: 'rgba(142,68,173,.95)',
  selectedStroke: '#2d0a4e',
  selected2d: '#8e44ad',
  selectedStroke2d: '#2d0a4e',
  stroke3d: 'rgba(35,35,35,.92)',
  side3d: 'rgba(80,80,80,.42)',
  stroke2d: '#4a4a4a',
  // Resaltado del país elegido: el resto se atenúa para que solo destaque uno.
  muted2d: 'rgba(203,211,219,.28)',
  mutedStroke2d: 'rgba(130,145,160,.35)',
  muted3d: 'rgba(176,186,196,.35)',
  state2d: '#4e7292',
  state2dMexico: '#3f6b53',
  state3d: '#b9cad8',
  pointCenapred: '#e67e22',
  pointDeclaratoria: '#2980b9',
  pointSismo: '#c0392b',
  pointSismoGlobal: '#16a085',
  drought: {
    'Sin sequía': '#dcebdd',
    D0: '#fee08b',
    D1: '#fdae61',
    D2: '#f46d43',
    D3: '#d73027',
    D4: '#7f1d1d',
  },
};

/** Capas adicionales y su estado inicial. */
export const DEFAULT_LAYERS = {
  states: true,
  stateMetric: 'cenapred',
  municipalities: false,
  muniMetric: 'sequia',
  cenapred: false,
  declaratorias: false,
  sismos: false,
  sismosGlobal: false,
  highlight: true,
};

/** Municipios con sequía D1–D4 en un estado. */
export const sequiaAfectados = info => {
  const seq = info?.sequia || {};
  return (seq.D1 || 0) + (seq.D2 || 0) + (seq.D3 || 0) + (seq.D4 || 0);
};

/** Valor de un estado de México según la métrica elegida. */
export const stateMetricValue = (info, metric) => {
  if (!info) return 0;
  switch (metric) {
    case 'cenapred':
      return info.cenapred || 0;
    case 'conafor':
      return info.conafor || 0;
    case 'poblacion':
      return info.poblacion || 0;
    case 'sequia':
      return sequiaAfectados(info);
    case 'declaratorias':
      return info.declaratorias || 0;
    case 'sismos':
      return info.sismos || 0;
    default:
      return 0;
  }
};

export const STATE_METRIC_LABEL = {
  cenapred: 'Eventos CENAPRED',
  conafor: 'Incendios CONAFOR',
  poblacion: 'Población 2020',
  sequia: 'Municipios con sequía D1–D4',
  declaratorias: 'Declaratorias',
  sismos: 'Sismos USGS',
};
