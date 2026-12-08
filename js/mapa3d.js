/**
 * Globo tridimensional (Globe.gl).
 *
 * Encapsula la creación del globo, el coloreado de los países, la selección,
 * las capas de estados y de puntos, y los controles de cámara. No conoce los
 * filtros ni el panel: recibe funciones de color y notifica los clics.
 */

import { COLORS, stateMetricValue } from './config.js';

// La altura se expresa como fracción del radio del globo. El mínimo no es
// cero: una separación de 0.01 evita que la textura azul del océano atraviese
// los polígonos (z-fighting) cuando no hay segunda variable.
const ALTITUDE_MIN = 0.01;
const ALTITUDE_MAX = 0.12;
const STATE_LIFT = 0.008; // separa los límites estatales del país

export function createGlobe({
  container,
  area,
  geo,
  onSelect,
  onHover,
  onState,
  onPoint,
}) {
  const globe = window.Globe()(container)
    .width(Math.max(300, area.clientWidth))
    .height(Math.max(300, area.clientHeight))
    .globeImageUrl('data/oceano.png')
    .backgroundColor('rgba(0,0,0,0)')
    .showAtmosphere(false)
    .polygonsData(geo)
    .polygonAltitude(ALTITUDE_MIN)
    .polygonCapCurvatureResolution(3)
    .polygonsTransitionDuration(0)
    .polygonCapColor(() => COLORS.noData)
    .polygonSideColor(() => COLORS.side3d)
    .polygonStrokeColor(() => COLORS.stroke3d)
    .onPolygonHover(feature => onHover(feature, Boolean(feature)))
    .polygonLabel(() => '')
    .onPolygonClick(feature => {
      if (feature?.__state) {
        onState?.(feature);
        return;
      }
      onSelect(feature);
    })
    .pointsData([])
    .pointLat('lat')
    .pointLng('lon')
    .pointColor('color')
    .pointAltitude(0.015)
    .pointRadius('radius')
    .pointResolution(5)
    .pointsTransitionDuration(0)
    .pointLabel('label')
    .onPointClick(point => {
      // Con miles de puntos se usa la geometría fusionada (mucho más rápida);
      // en ese modo el clic devuelve el arreglo completo y no un punto.
      if (!Array.isArray(point)) onPoint?.(point);
    });

  const controls = globe.controls();
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.autoRotate = false;
  controls.enablePan = false;

  globe.pointOfView({ lat: 15, lng: -20, altitude: 2.4 });

  // Render bajo demanda: el globo se anima al interactuar y se pausa tras unos
  // segundos de inactividad. Así no consume GPU de forma continua cuando solo
  // se está leyendo el panel o el mapa 2D.
  let idleTimer = null;
  function touch() {
    globe.resumeAnimation?.();
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => globe.pauseAnimation?.(), 3000);
  }
  for (const evento of ['pointermove', 'pointerdown', 'wheel']) {
    container.addEventListener(evento, touch, { passive: true });
  }
  touch();

  // Limita la resolución en pantallas de alta densidad para reducir el costo.
  const renderer = typeof globe.renderer === 'function' ? globe.renderer() : null;
  if (renderer?.setPixelRatio) {
    renderer.setPixelRatio(1);
  }

  let stateFeatures = [];

  function altitude(feature, heightFor, chosen, highlight) {
    if (feature.__state) {
      const base = chosen
        ? ALTITUDE_MIN + (heightFor?.(feature) || 0) * (ALTITUDE_MAX - ALTITUDE_MIN)
        : ALTITUDE_MIN;
      return base + STATE_LIFT;
    }
    if (chosen && highlight && feature !== chosen) return ALTITUDE_MIN;
    return ALTITUDE_MIN + (heightFor?.(feature) || 0) * (ALTITUDE_MAX - ALTITUDE_MIN);
  }

  function stateColor(feature, mexico, layers, stateMax) {
    const metric = layers?.stateMetric;
    if (!metric) return 'rgba(0,0,0,0)';
    const info = mexico?.estados?.[feature.properties.CVEGEO];
    const value = stateMetricValue(info, metric);
    const max = stateMax?.[metric] || 0;
    if (!value || !max) return '#eef2f5';
    const interpolators = {
      cenapred: d3.interpolateYlOrRd,
      conafor: d3.interpolateOranges,
      poblacion: d3.interpolateBlues,
      sequia: d3.interpolateYlOrBr,
      declaratorias: d3.interpolatePurples,
      sismos: d3.interpolateBuPu,
    };
    const scale = d3
      .scaleSequential(interpolators[metric] || d3.interpolateBlues)
      .domain([0, max]);
    return scale(value);
  }

  function paint({ colorFor, heightFor, chosen, highlight, mexico, layers, stateMax, selectedState }) {
    globe.polygonCapColor(feature => {
      if (feature.__state) {
        if (selectedState && feature.properties.CVEGEO === selectedState.cve) {
          return COLORS.selectedCap;
        }
        return stateColor(feature, mexico, layers, stateMax);
      }
      if (chosen && highlight) {
        return feature === chosen ? COLORS.selectedCap : COLORS.muted3d;
      }
      return feature === chosen ? COLORS.selectedCap : colorFor(feature);
    });

    globe.polygonStrokeColor(feature => {
      if (feature.__state) {
        return selectedState && feature.properties.CVEGEO === selectedState.cve
          ? COLORS.selectedStroke
          : COLORS.state3d;
      }
      if (chosen && highlight) {
        return feature === chosen ? COLORS.selectedStroke : '#c5d0da';
      }
      return feature === chosen ? COLORS.selectedStroke : COLORS.stroke3d;
    });

    // Las paredes laterales heredan el color del país, oscurecido. Así la
    // altura se lee como un bloque y no como una púa de color uniforme.
    globe.polygonSideColor(feature => {
      if (feature.__state) return 'rgba(0,0,0,0)';
      if (chosen && highlight && feature !== chosen) return 'rgba(0,0,0,0.02)';
      if (feature === chosen) return COLORS.selectedStroke;
      const color = window.d3.color(colorFor(feature));
      return color ? color.darker(0.72).toString() : COLORS.side3d;
    });

    globe.polygonAltitude(feature => altitude(feature, heightFor, chosen, highlight));
    touch();
  }

  /** Reemplaza los límites estatales que se dibujan sobre el país elegido. */
  function setStates(features) {
    stateFeatures = features || [];
    for (const feature of stateFeatures) feature.__state = true;
    globe.polygonsData([...geo, ...stateFeatures]);
    touch();
  }

  /** Puntos de capas de México (CENAPRED, declaratorias y sismos). */
  function setPoints(points) {
    const lista = points || [];
    // A partir de unos cientos de puntos conviene fusionarlos en una sola
    // malla: baja de miles de draw calls a uno y el globo gira mucho más fluido.
    const fusionar = lista.length > 300;
    globe.pointsMerge(fusionar);
    // En modo fusionado no hay un punto individual que etiquetar.
    globe.pointLabel(fusionar ? () => '' : 'label');
    globe.pointsData(lista);
    touch();
  }

  function focus(feature) {
    const [lng, lat] = window.d3.geoCentroid(feature);
    touch();
    globe.pointOfView({ lat, lng, altitude: 1.7 }, 800);
  }

  function resetView() {
    touch();
    globe.pointOfView({ lat: 15, lng: -20, altitude: 2.4 }, 800);
  }

  function zoomBy(factor) {
    touch();
    const view = globe.pointOfView();
    const altitude = Math.min(5, Math.max(0.45, view.altitude * factor));
    globe.pointOfView({ ...view, altitude }, 400);
  }

  function resize() {
    touch();
    globe.width(Math.max(300, area.clientWidth));
    globe.height(Math.max(300, area.clientHeight));
  }

  function resume() {
    touch();
  }

  function pause() {
    clearTimeout(idleTimer);
    globe.pauseAnimation?.();
  }

  return { paint, setStates, setPoints, focus, resetView, zoomBy, resize, resume, pause };
}
