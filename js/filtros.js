/**
 * Controles de filtro: periodo, tipo de desastre, región y métrica.
 *
 * initFilters llena los <select> con los valores disponibles.
 * readFilters devuelve el estado actual de los controles.
 * bindFilters conecta los cambios con la función que recalcula la vista.
 */

import { YEAR_MIN, YEAR_MAX } from './config.js';

const $ = id => document.getElementById(id);

export function initFilters({ summaryRows, records }) {
  for (let year = YEAR_MIN; year <= YEAR_MAX; year++) {
    for (const id of ['from', 'to']) {
      const option = document.createElement('option');
      option.value = year;
      option.textContent = year;
      $(id).append(option);
    }
  }
  $('from').value = YEAR_MIN;
  $('to').value = YEAR_MAX;

  const types = [...new Set(records.map(row => row.type))].sort();
  for (const type of types) {
    $('type').add(new Option(type, type));
  }

  const regions = [
    ...new Set(summaryRows.map(row => row.Region).filter(Boolean)),
  ].sort();
  for (const region of regions) {
    $('region').add(new Option(region, region));
  }
}

export function readFilters() {
  return {
    from: +$('from').value,
    to: +$('to').value,
    type: $('type').value,
    region: $('region').value,
    metric: $('metric').value,
    metricHeight: $('metricHeight').value,
    states: $('statesLayer').checked,
    stateMetric: $('stateMetric').value,
    municipalities: $('municipalitiesLayer').checked,
    muniMetric: $('muniMetric').value,
    cenapred: $('cenapredLayer').checked,
    declaratorias: $('declaratoriasLayer').checked,
    sismos: $('sismosLayer').checked,
    sismosGlobal: $('sismosGlobalLayer').checked,
    highlight: $('highlightCountry').checked,
  };
}

const selectIds = ['from', 'to', 'type', 'region', 'metric', 'metricHeight'];
const layerIds = [
  'statesLayer',
  'stateMetric',
  'municipalitiesLayer',
  'muniMetric',
  'cenapredLayer',
  'declaratoriasLayer',
  'sismosLayer',
  'sismosGlobalLayer',
  'highlightCountry',
];

export function bindFilters(onChange, onLayers) {
  for (const id of selectIds) {
    $(id).addEventListener('change', () => {
      // Si el usuario cruza los años, se ajusta el extremo contrario.
      if (+$('from').value > +$('to').value) {
        if (id === 'from') $('to').value = $('from').value;
        else $('from').value = $('to').value;
      }
      onChange();
    });
  }
  for (const id of layerIds) {
    $(id).addEventListener('change', () => {
      const metric = $('muniMetric');
      metric.disabled = !$('municipalitiesLayer').checked;
      $('stateMetric').disabled = !$('statesLayer').checked;
      onLayers();
    });
  }
}

export function resetFilters() {
  $('type').value = '';
  $('region').value = '';
  $('from').value = YEAR_MIN;
  $('to').value = YEAR_MAX;
  $('metric').value = 'events';
  $('metricHeight').value = 'affected';
  $('statesLayer').checked = true;
  $('stateMetric').value = 'cenapred';
  $('stateMetric').disabled = false;
  $('municipalitiesLayer').checked = false;
  $('muniMetric').value = 'sequia';
  $('muniMetric').disabled = true;
  $('cenapredLayer').checked = false;
  $('declaratoriasLayer').checked = false;
  $('sismosLayer').checked = false;
  $('sismosGlobalLayer').checked = false;
  $('highlightCountry').checked = true;
}
