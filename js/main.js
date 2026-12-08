/**
 * Punto de entrada de la aplicación.
 *
 * Coordina los módulos: carga datos, inicializa filtros, crea el globo y el
 * mapa 2D, y mantiene sincronizados el mapa, el panel, las capas adicionales
 * (estados, municipios y puntos de México) y la barra de estado.
 */

import { isoOf, sequiaAfectados, METRIC_LABEL } from './config.js';
import { loadData, loadGeoJson, extraPath } from './datos.js';
import { initFilters, bindFilters, readFilters, resetFilters } from './filtros.js';
import { aggregate, emptyTotals, filterRecords } from './agregados.js';
import { createColorScale, createHeightScale } from './colores.js';
import { createGlobe } from './mapa3d.js';
import { createMap2D } from './mapa2d.js';
import { renderPanel } from './panel.js';
import { fmt, usd } from './formato.js';
import { initRanking, renderRanking, rankingMensaje } from './ranking.js';
import {
  initVentanas,
  showCountryPopup,
  hideCountryPopup,
} from './ventanas.js';

const $ = id => document.getElementById(id);

const state = {
  geo: [],
  summary: {},
  records: [],
  mexico: null,
  usgsGlobal: [],
  countryTotals: new Map(),
  globalTotal: emptyTotals(),
  chartRows: [],
  chosen: null,
  selectedState: null,
  selectedMuni: null,
  focusPoint: null,
  mode: '3d',
  worldStates: null,
  mexicoStates: null,
  municipalities: null,
  stateFeatures: [],
  globeStates: [],
  points: [],
  muniMax: null,
  stateMax: null,
  loading: {},
  statesKey: '',
  pendingGlobeReset: false,
};

let filters = null;
let globeApi = null;
let map2dApi = null;

/** Actualiza el texto que aparece sobre el mapa al pasar el cursor.
 * Se limita a un cambio por fotograma (rAF) para no saturar la CPU en equipos
 * menos potentes al mover el cursor rápidamente sobre el mapa. */
let hintPendiente = false;
let hintFeature = null;
let hintEntrando = false;
function showHint(feature, entering) {
  hintFeature = feature;
  hintEntrando = entering;
  if (hintPendiente) return;
  hintPendiente = true;
  requestAnimationFrame(() => {
    hintPendiente = false;
    const f = hintFeature;
    const e = hintEntrando;
    if (e && f) {
      const props = f.properties || {};
      // Los polígonos estatales comparten el ISO de México; se distinguen por
      // CVEGEO y se anuncian como estado para no confundirlos con el país.
      $('countryHint').textContent =
        f.__state || props.CVEGEO
          ? `México · ${props.name || 'Estado'}`
          : props.name || 'País';
    } else {
      $('countryHint').textContent = state.selectedState?.nombre
        ? `México · ${state.selectedState.nombre}`
        : state.chosen?.properties.name || 'Selecciona un país en el mapa';
    }
  });
}

/** Carga un GeoJSON una sola vez y lo guarda en el estado. */
function loadOnce(key, path) {
  if (state.loading[key]) return state.loading[key];
  state.loading[key] = loadGeoJson(path)
    .then(features => {
      state[key] = features;
      return features;
    })
    .catch(error => {
      console.error(error);
      return null;
    });
  return state.loading[key];
}

function populateStateSelect() {
  const sel = $('mxStateSelect');
  if (!sel || !state.mexico) return;
  sel.innerHTML = '<option value="">Elige un estado…</option>';
  Object.entries(state.mexico.estados)
    .sort((a, b) => a[1].nombre.localeCompare(b[1].nombre, 'es'))
    .forEach(([cve, info]) => sel.add(new Option(info.nombre, cve)));

  sel.onchange = () => {
    const cve = sel.value;
    if (!cve) {
      state.selectedState = null;
      renderPanelView();
      return;
    }
    const info = state.mexico.estados[cve];
    const aplicar = feature => {
      if (!feature) return;
      selectState(feature, info);
    };
    const feature = (state.mexicoStates || []).find(
      item => item.properties.CVEGEO === cve
    );
    if (feature) {
      aplicar(feature);
    } else {
      loadOnce('mexicoStates', extraPath('mexicoStates')).then(() => {
        aplicar(
          (state.mexicoStates || []).find(
            item => item.properties.CVEGEO === cve
          )
        );
      });
    }
  };
}

function populateCountrySelect(summaryRows) {
  const selector = $('countrySelect');
  if (!selector) return;
  const grupos = new Map();
  for (const fila of summaryRows) {
    const region = fila.Region || 'Otros territorios';
    if (!grupos.has(region)) grupos.set(region, []);
    grupos.get(region).push(fila);
  }
  for (const [region, filas] of [...grupos].sort()) {
    const grupo = document.createElement('optgroup');
    grupo.label = region;
    for (const fila of filas.sort((a, b) => a.Pais.localeCompare(b.Pais, 'es'))) {
      grupo.append(new Option(fila.Pais, fila.ISO));
    }
    selector.append(grupo);
  }
}

function countryFeature(iso) {
  return (
    state.geo.find(feature => isoOf(feature) === iso) || {
      properties: { ISO: iso, name: state.summary[iso]?.Pais || iso },
    }
  );
}

function selectIso(iso) {
  if (!iso) {
    resetView();
    return;
  }
  const feature = countryFeature(iso);
  selectCountry(feature, Boolean(feature.geometry));
  if ($('countrySelect')) $('countrySelect').value = iso;
}

function windowsData() {
  const iso = isoOf(state.chosen);
  return {
    chosen: state.chosen,
    info: state.summary[iso] || null,
    totals: state.countryTotals.get(iso) || state.globalTotal,
    rows: iso ? state.chartRows.filter(row => row.iso === iso) : state.chartRows,
    filters,
    rankingText: rankingMensaje({
      countryTotals: state.countryTotals,
      summary: state.summary,
      chosen: state.chosen,
    }),
  };
}

function ensureWorldStates() {
  return loadOnce('worldStates', extraPath('worldStates')).then(() => {
    if (state.chosen || state.mode === '2d') {
      syncExtras();
      paintMaps();
    }
  });
}

function computeMuniMax() {
  if (state.muniMax || !state.mexico) return;
  let poblacion = 0;
  let conafor = 0;
  for (const info of Object.values(state.mexico.municipios)) {
    poblacion = Math.max(poblacion, info.poblacion || 0);
    conafor = Math.max(conafor, info.conafor || 0);
  }
  state.muniMax = { poblacion, conafor };
}

function computeStateMax() {
  if (state.stateMax || !state.mexico) return;
  const max = {
    cenapred: 0,
    conafor: 0,
    poblacion: 0,
    sequia: 0,
    declaratorias: 0,
    sismos: 0,
  };
  for (const info of Object.values(state.mexico.estados)) {
    max.cenapred = Math.max(max.cenapred, info.cenapred || 0);
    max.conafor = Math.max(max.conafor, info.conafor || 0);
    max.poblacion = Math.max(max.poblacion, info.poblacion || 0);
    max.sequia = Math.max(max.sequia, sequiaAfectados(info));
    max.declaratorias = Math.max(max.declaratorias, info.declaratorias || 0);
    max.sismos = Math.max(max.sismos, info.sismos || 0);
  }
  state.stateMax = max;
}

/** Límites estatales que corresponden al país seleccionado. */
function statesForChosen() {
  if (!state.chosen || !filters?.states) return [];
  const iso = isoOf(state.chosen);
  if (iso === 'MEX') return state.mexicoStates || [];
  if (!state.worldStates) return [];
  return state.worldStates.filter(feature => feature.properties.ISO === iso);
}

/** Estados de México en su versión ligera para el globo 3D. */
function globeStatesForChosen() {
  if (!state.chosen || !filters?.states) return [];
  return isoOf(state.chosen) === 'MEX' ? state.mexicoStates || [] : [];
}

/** Puntos de las capas nacionales y de los sismos globales. */
function buildPoints() {
  const { from, to } = filters;
  const points = [];
  const esMexico = state.mexico && isoOf(state.chosen) === 'MEX';

  if (esMexico) {
    if (filters.cenapred) {
      state.mexico.cenapred.forEach((evento, index) => {
        if (evento.anio < from || evento.anio > to) return;
        const label =
          `CENAPRED · ${evento.tipo} (${evento.anio}) · ${evento.estado}` +
          (evento.municipio ? ` · ${evento.municipio}` : '');
        points.push({
          key: `cenapred-${index}`,
          kind: 'cenapred',
          lat: evento.lat,
          lon: evento.lon,
          r: 2.6,
          radius: 0.18,
          color: '#e67e22',
          label,
          data: evento,
        });
      });
    }

    if (filters.declaratorias) {
      state.mexico.declaratorias.forEach((evento, index) => {
        if (evento.anio < from || evento.anio > to) return;
        points.push({
          key: `declaratoria-${index}`,
          kind: 'declaratoria',
          lat: evento.lat,
          lon: evento.lon,
          r: 3.1,
          radius: 0.24,
          color: '#2980b9',
          label: `Declaratoria · ${evento.fenomeno} (${evento.anio}) · ${evento.estado}`,
          data: evento,
        });
      });
    }

    if (filters.sismos) {
      state.mexico.sismos.forEach((evento, index) => {
        if (evento.anio < from || evento.anio > to) return;
        const r = Math.min(6, 1.8 + Math.max(0, evento.magnitud - 5) * 1.4);
        points.push({
          key: `sismo-${index}`,
          kind: 'sismo',
          lat: evento.lat,
          lon: evento.lon,
          r,
          radius: 0.12 + r * 0.025,
          color: '#c0392b',
          label: `USGS · Sismo M ${evento.magnitud} (${evento.anio}) · ${evento.lugar}`,
          data: evento,
        });
      });
    }
  }

  // Sismos globales USGS (M >= 6): se muestran en la vista mundial y en
  // cualquier país, filtrados por el periodo activo. Son la única capa de
  // puntos geolocalizados a escala mundial.
  if (filters.sismosGlobal && state.usgsGlobal) {
    state.usgsGlobal.forEach((evento, index) => {
      if (evento.anio < from || evento.anio > to) return;
      const r = Math.min(6, 1.4 + Math.max(0, evento.mag - 6) * 1.2);
      points.push({
        key: `usgs-global-${index}`,
        kind: 'sismoGlobal',
        lat: evento.lat,
        lon: evento.lon,
        r,
        radius: 0.1 + r * 0.02,
        color: '#16a085',
        label: `USGS · Sismo global M ${evento.mag} (${evento.anio}) · ${evento.place}`,
        data: evento,
      });
    });
  }

  return points;
}

/** Vuelve a calcular las capas derivadas de la selección y los filtros. */
function syncExtras() {
  if (!filters || !state.mexico) return;
  state.stateFeatures = statesForChosen();
  // En el globo solo se añaden los estados de México: es el país con datos
  // estatales y evita sumar cientos de polígonos de otros países al WebGL.
  state.globeStates = globeStatesForChosen();

  state.points = buildPoints();

  // Solo se reconstruyen los polígonos del globo cuando cambia el país o la
  // capa de estados; así los filtros de año/tipo no recrean miles de objetos.
  // Además no se toca el WebGL mientras el globo está oculto: al volver a 3D
  // se aplican los datos actuales (esto evita recrear capas sobre un canvas
  // oculto, que puede perder su contexto de WebGL).
  if (state.mode === '3d') {
    const key = state.globeStates
      .map(feature => `${feature.properties.ISO}|${feature.properties.name}`)
      .join(',');
    if (key !== state.statesKey) {
      state.statesKey = key;
      globeApi?.setStates(state.globeStates);
    }
    globeApi?.setPoints(state.points);
  }
}

/** Contexto compartido por el globo y el mapa 2D. */
function mapContext() {
  const colorFor = createColorScale(state.countryTotals, filters.metric);
  const heightFor = createHeightScale(state.countryTotals, filters.metricHeight);
  // Solo se dibujan los estados del país elegido. Así la vista mundial no
  // carga 4,596 polígonos adicionales y el mapa responde mucho más rápido.
  return {
    colorFor,
    heightFor,
    chosen: state.chosen,
    highlight: filters.highlight,
    stateFeatures: state.stateFeatures,
    municipalities:
      isoOf(state.chosen) === 'MEX' && filters.municipalities
        ? state.municipalities || []
        : [],
    points: state.points,
    mexico: state.mexico,
    layers: filters,
    muniMax: state.muniMax,
    stateMax: state.stateMax,
    selectedState: state.selectedState,
  };
}

/** Aplica los colores actuales al globo y al mapa 2D. */
function paintMaps() {
  if (!filters) return;
  const ctx = mapContext();
  if (state.mode === '3d') globeApi?.paint(ctx);
  map2dApi?.paint(ctx);
  updateLegend();
}

/** Vuelve a dibujar el panel con el país seleccionado y los filtros actuales. */
function renderPanelView() {
  if (!filters) return;
  renderPanel({
    chosen: state.chosen,
    summary: state.summary,
    countryTotals: state.countryTotals,
    globalTotal: state.globalTotal,
    chartRows: state.chartRows,
    filters,
    mexico: state.mexico,
    selectedState: state.selectedState,
    selectedMuni: state.selectedMuni,
    focusPoint: state.focusPoint,
  });
}

function updateLegend() {
  const leyenda = $('mapLegend');
  if (leyenda && filters) {
    const clave = filters.metric;
    const maximo = Math.max(
      0,
      ...Array.from(state.countryTotals.values(), total => total[clave] || 0)
    );
    $('legendMetric').textContent = `Colorea por ${METRIC_LABEL[clave].toLowerCase()}`;
    $('legendMax').textContent = maximo
      ? clave === 'damageK' ? usd(maximo * 1000) : fmt(maximo)
      : 'sin registros';
  }

  const legend = $('muniLegend');
  if (!legend) return;
  const visible =
    isoOf(state.chosen) === 'MEX' &&
    filters.municipalities &&
    filters.muniMetric === 'sequia';
  legend.hidden = !visible;
}

/** Carga las capas que falten para el país elegido. */
function ensureLayers() {
  if (!state.chosen || !filters) return;
  const iso = isoOf(state.chosen);

  if (filters.states) {
    if (iso === 'MEX' && !state.mexicoStates) {
      loadOnce('mexicoStates', extraPath('mexicoStates')).then(() => {
        if (!state.chosen) return;
        syncExtras();
        paintMaps();
      });
    } else if (iso !== 'MEX') {
      ensureWorldStates();
    }
  }

  if (filters.municipalities && iso === 'MEX' && !state.municipalities) {
    loadOnce('municipalities', extraPath('mexicoMunicipalities')).then(() => {
      if (isoOf(state.chosen) !== 'MEX') return;
      syncExtras();
      paintMaps();
    });
  }
}

/** Territorio de México dentro de la cartografía de países. */
function mexicoCountry() {
  return state.geo.find(feature => isoOf(feature) === 'MEX') || null;
}

/** Abre el modo de exploración por estados de México. */
function gotoMexico(inicial = false) {
  const feature = mexicoCountry();
  if (!feature) return;
  // Al pedir México de forma explícita se garantiza que la capa estatal esté
  // activa y con una métrica, aunque el usuario la hubiera apagado antes.
  $('statesLayer').checked = true;
  $('stateMetric').disabled = false;
  if (!$('stateMetric').value) $('stateMetric').value = 'cenapred';
  filters = readFilters();
  selectCountry(feature, true, { inicial });
}

/** Muestra u oculta las capas específicas de México según la selección. */
function syncMexicoFilters() {
  const filtros = $('filters');
  if (filtros) filtros.classList.toggle('mx-mode', isoOf(state.chosen) === 'MEX');
}

/** Selecciona un país, actualiza la vista y (opcionalmente) acerca la cámara. */
function selectCountry(feature, focus = true, { inicial = false } = {}) {
  state.chosen = feature;
  state.selectedState = null;
  state.selectedMuni = null;
  state.focusPoint = null;
  if ($('mxStateSelect')) $('mxStateSelect').value = '';
  const onboarding = $('onboarding');
  if (onboarding) onboarding.hidden = !inicial;
  showHint(feature, true);
  syncMexicoFilters();

  ensureLayers();
  syncExtras();
  paintMaps();
  renderPanelView();
  updateStatus();
  renderRanking({
    countryTotals: state.countryTotals,
    summary: state.summary,
    chosen: state.chosen,
  });
  if (inicial) hideCountryPopup();
  else showCountryPopup(windowsData());

  if (focus && feature?.geometry) globeApi?.focus(feature);
  if (state.mode === '2d' && feature?.geometry) map2dApi?.focusCountry(feature);
}

function selectMunicipality(feature, info) {
  state.selectedMuni = info || null;
  state.selectedState = null;
  state.focusPoint = null;
  if ($('mxStateSelect')) $('mxStateSelect').value = '';
  renderPanelView();
  if (info) {
    $('countryHint').textContent = `México · ${info.nombre}`;
    revealMexicoDetail();
  }
}

function revealMexicoDetail() {
  $('panel').classList.remove('closed');
  const detalle = $('mxFocus');
  const panel = $('panel');
  if (!detalle || !panel) return;
  requestAnimationFrame(() => {
    const destino =
      panel.scrollTop +
      detalle.getBoundingClientRect().top -
      panel.getBoundingClientRect().top -
      16;
    panel.scrollTo({ top: Math.max(0, destino), behavior: 'smooth' });
  });
}

function selectState(feature, info) {
  const cve = feature.properties.CVEGEO;
  const datos = info || { nombre: feature.properties.name || 'Estado' };
  state.selectedState = { ...datos, cve };
  state.selectedMuni = null;
  state.focusPoint = null;
  if ($('mxStateSelect')) $('mxStateSelect').value = cve || '';
  paintMaps();
  renderPanelView();
  $('countryHint').textContent = `México · ${datos.nombre}`;
  revealMexicoDetail();
  if (feature.geometry) {
    if (state.mode === '2d') map2dApi?.focusCountry(feature);
    else globeApi?.focus(feature);
  }
}

function selectPoint(point) {
  state.focusPoint = point;
  state.selectedState = null;
  state.selectedMuni = null;
  if ($('mxStateSelect')) $('mxStateSelect').value = '';
  renderPanelView();
  $('countryHint').textContent = 'México · detalle de la capa';
  revealMexicoDetail();
}

/** Recalcula los totales con los filtros actuales y refresca toda la interfaz. */
function recalc() {
  filters = readFilters();
  computeMuniMax();
  computeStateMax();

  const rows = filterRecords(state.records, filters, state.summary);
  const totals = aggregate(rows);

  state.chartRows = rows;
  state.countryTotals = totals.countryTotals;
  state.globalTotal = totals.globalTotal;

  ensureLayers();
  syncExtras();
  paintMaps();
  renderPanelView();
  renderRanking({
    countryTotals: state.countryTotals,
    summary: state.summary,
    chosen: state.chosen,
  });
  if (state.chosen && !$('countryPopup')?.hidden) showCountryPopup(windowsData());

  updateStatus();
}

function updateStatus() {
  if (!filters || !state.mexico) return;
  let status =
    `${fmt(state.globalTotal.events)} eventos EM-DAT · ` +
    `${state.countryTotals.size} países con registros · ` +
    `${filters.from}–${filters.to}`;
  if (isoOf(state.chosen) === 'MEX') {
    const t = state.mexico.totales;
    status +=
      ` · México: ${fmt(t.cenapred)} CENAPRED · ` +
      `${fmt(t.conafor)} incendios · ${fmt(t.declaratorias)} declaratorias`;
  }
  if (filters.sismosGlobal && state.usgsGlobal) {
    const n = state.usgsGlobal.filter(
      s => s.anio >= filters.from && s.anio <= filters.to
    ).length;
    status += ` · ${fmt(n)} sismos globales M≥6`;
  }
  $('status').textContent = status;
}

/** Genera y descarga un CSV con los registros del filtro activo. */
function exportCsv() {
  if (!filters || !state.chartRows) return;
  const filas = state.chartRows;
  if (!filas.length) {
    $('status').textContent = 'No hay datos para exportar con estos filtros.';
    return;
  }

  const encabezados = [
    'iso',
    'pais',
    'region',
    'anio',
    'tipo',
    'eventos',
    'fallecimientos',
    'afectados',
    'danos_miles_usd',
    'con_fallecimientos',
    'con_afectados',
    'con_danos',
  ];
  const escapar = valor => {
    const texto = String(valor ?? '');
    return /[",\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
  };

  const lineas = [encabezados.join(',')];
  for (const fila of filas) {
    const info = state.summary[fila.iso] || {};
    lineas.push(
      [
        fila.iso,
        info.Pais || '',
        info.Region || '',
        fila.year,
        fila.type,
        fila.events,
        fila.deaths,
        fila.affected,
        fila.damageK,
        fila.reportedDeaths,
        fila.reportedAffected,
        fila.reportedDamage,
      ]
        .map(escapar)
        .join(',')
    );
  }

  // El BOM (U+FEFF) permite que Excel abra correctamente los acentos.
  const csv = '\uFEFF' + lineas.join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `atlas_desastres_${filters.from}-${filters.to}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);

  $('status').textContent =
    `Se exportaron ${fmt(filas.length)} filas a atlas_desastres_${filters.from}-${filters.to}.csv`;
}

/** Dibuja el mapa 2D con los datos y colores actuales. */
function draw2D() {
  if (!filters) return;
  map2dApi.draw(mapContext());
  if (state.chosen) map2dApi.focusCountry(state.chosen);
}

/** Alterna entre el globo 3D y el mapa 2D. */
function setMode(mode) {
  state.mode = mode;
  $('view3d').classList.toggle('active', mode === '3d');
  $('view2d').classList.toggle('active', mode === '2d');
  // El globo no se oculta con display:none: así conserva su contexto WebGL.
  // El mapa 2D se dibuja encima con un fondo opaco y el globo se pausa.
  $('map2d').hidden = mode !== '2d';
  const note = document.querySelector('.mapnote');
  if (note) {
    note.textContent =
      mode === '2d'
        ? 'Arrastra para mover · Rueda para acercar · Selecciona un país'
        : 'Arrastra para girar · Rueda para acercar · Selecciona un país';
  }

  if (mode === '2d') {
    globeApi?.pause();
    draw2D();
  } else {
    requestAnimationFrame(() => {
      globeApi?.resize();
      globeApi?.resume();
      // Las capas se aplican al volver a 3D, no mientras el canvas está oculto.
      globeApi?.setStates(state.globeStates);
      state.statesKey = state.globeStates
        .map(feature => `${feature.properties.ISO}|${feature.properties.name}`)
        .join(',');
      globeApi?.setPoints(state.points);
      paintMaps();
      // Si el país se eligió en el mapa 2D, el globo estaba oculto y la
      // cámara no pudo centrarse. Al volver a 3D se enfoca de nuevo.
      if (state.chosen) globeApi?.focus(state.chosen);
      else if (state.pendingGlobeReset) {
        state.pendingGlobeReset = false;
        globeApi?.resetView();
      }
    });
  }
}

/** Quita la selección y devuelve la cámara a la vista mundial. */
function resetView() {
  state.chosen = null;
  state.selectedState = null;
  state.selectedMuni = null;
  state.focusPoint = null;
  syncMexicoFilters();
  if ($('mxStateSelect')) $('mxStateSelect').value = '';
  if ($('countrySelect')) $('countrySelect').value = '';
  hideCountryPopup();
  state.stateFeatures = [];
  state.globeStates = [];
  state.statesKey = '';
  state.points = [];
  $('countryHint').textContent = 'Selecciona un país en el mapa';
  if (state.mode === '3d') {
    state.statesKey = '';
    globeApi?.setStates([]);
    globeApi?.setPoints([]);
  }
  paintMaps();
  renderPanelView();
  renderRanking({
    countryTotals: state.countryTotals,
    summary: state.summary,
    chosen: null,
  });
  updateStatus();
  if (state.mode === '3d') globeApi?.resetView();
  else state.pendingGlobeReset = true;
  map2dApi?.resetView();
}

function resize() {
  // En 2D el globo está pausado: no se redimensiona ni se reanima.
  if (state.mode === '3d') globeApi?.resize();
  if (state.mode === '2d') draw2D();
}

function bindButtons() {
  $('view3d').onclick = () => setMode('3d');
  $('view2d').onclick = () => setMode('2d');
  $('gotoMexico').onclick = () => gotoMexico();
  $('countrySelect').onchange = event => selectIso(event.target.value);

  // Los municipios solo se dibujan en el mapa 2D: al activarlos, cambia a 2D
  // y enfoca México para que se vean de inmediato.
  $('municipalitiesLayer').onchange = () => {
    if ($('municipalitiesLayer').checked) {
      gotoMexico();
      if (state.mode === '3d') setMode('2d');
    }
  };

  $('reset').onclick = () => {
    resetFilters();
    $('muniMetric').disabled = true;
    $('stateMetric').disabled = false;
    filters = readFilters();
    resetView();
    recalc();
  };

  // La métrica de la evolución anual vive en el panel, no en los filtros del
  // mapa: al cambiarla solo hace falta volver a dibujar el panel.
  $('trendMetric').onchange = () => renderPanelView();

  $('panelToggle').onclick = () => {
    $('panel').classList.toggle('closed');
    resize();
  };

  $('exportCsv').onclick = exportCsv;

  $('closePanel').onclick = () => {
    $('panel').classList.add('closed');
    resize();
  };

  $('zoomIn').onclick = () => {
    if (state.mode === '2d') {
      map2dApi?.zoomBy(1.5);
      return;
    }
    globeApi?.zoomBy(0.75);
  };

  $('zoomOut').onclick = () => {
    if (state.mode === '2d') {
      map2dApi?.zoomBy(1 / 1.5);
      return;
    }
    globeApi?.zoomBy(1.35);
  };
}

async function start() {
  try {
    if (location.protocol === 'file:') {
      throw new Error(
        'Abre la aplicación con el servidor local (iniciar.bat o servir.py), no con doble clic en index.html.'
      );
    }

    if (!window.Globe || !window.d3) {
      throw new Error(
        'No se cargaron las bibliotecas; comprueba que exista la carpeta libs.'
      );
    }

    const data = await loadData();
    state.geo = data.geo;
    state.summary = data.summary;
    state.records = data.records;
    state.mexico = data.mexico;
    state.usgsGlobal = data.usgsGlobal;
    computeMuniMax();
    computeStateMax();

    initFilters({ summaryRows: data.summaryRows, records: state.records });
    populateCountrySelect(data.summaryRows);
    populateStateSelect();
    initVentanas();
    initRanking({ onSelect: iso => selectIso(iso) });
    $('muniMetric').disabled = !$('municipalitiesLayer').checked;
    $('stateMetric').disabled = !$('statesLayer').checked;
    filters = readFilters();

    globeApi = createGlobe({
      container: $('globe'),
      area: $('maparea'),
      geo: state.geo,
      onSelect: feature => selectCountry(feature, true),
      onHover: (feature, entering) => showHint(feature, entering),
      onState: feature =>
        selectState(feature, state.mexico?.estados?.[feature.properties.CVEGEO]),
      onPoint: point => selectPoint(point),
    });

    map2dApi = createMap2D({
      container: $('map2d'),
      area: $('maparea'),
      geo: state.geo,
      onSelect: feature => selectCountry(feature, false),
      onHover: (feature, entering) => showHint(feature, entering),
      onMunicipality: (feature, info) => selectMunicipality(feature, info),
      onState: (feature, info) => selectState(feature, info),
      onPoint: point => selectPoint(point),
    });

    bindFilters(recalc, () => {
      filters = readFilters();
      ensureLayers();
      syncExtras();
      paintMaps();
      renderPanelView();
    });
    bindButtons();
    const movil = window.matchMedia('(max-width:750px)');
    if (movil.matches) $('panel').classList.add('closed');
    movil.addEventListener?.('change', evento => {
      if (evento.matches) {
        $('panel').classList.add('closed');
        resize();
      }
    });

    window.addEventListener('resize', resize);
    if (window.ResizeObserver) {
      new ResizeObserver(resize).observe($('maparea'));
    }

    requestAnimationFrame(resize);
    recalc();

    // La aplicación abre centrada en México y lista para explorar por estados.
    // El botón Restablecer devuelve la vista mundial.
    gotoMexico(true);

    // Los estados de México son pequeños y se precargan; los 4,596 estados
    // del mundo se piden solo cuando se abre el mapa 2D o se elige otro país.
    loadOnce('mexicoStates', extraPath('mexicoStates')).then(() => {
      if (isoOf(state.chosen) === 'MEX') {
        syncExtras();
        paintMaps();
      }
    });
  } catch (error) {
    console.error(error);
    $('status').textContent = `Error: ${error.message}`;
  }
}

start();
