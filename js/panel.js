/**
 * Panel lateral de información.
 *
 * Muestra el resumen del país seleccionado (o del mundo), las barras por
 * tipo de desastre y la evolución anual. Cuando el país es México añade un
 * bloque con las fuentes nacionales (CENAPRED, CONAFOR, CONAGUA, INEGI,
 * USGS y Protección Civil) y el detalle del municipio o punto elegido.
 */

import { isoOf, stateMetricValue, STATE_METRIC_LABEL } from './config.js';
import { emptyTotals } from './agregados.js';
import { fmt, usd, safe } from './formato.js';

const $ = id => document.getElementById(id);
const decimal = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 1 });
const compacto = new Intl.NumberFormat('es-MX', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

const TREND_LABEL = {
  events: 'Gráfica de eventos por año',
  deaths: 'Gráfica de fallecimientos por año',
  affected: 'Gráfica de afectados acumulados por año',
  damageK: 'Gráfica de daños en miles de millones de USD de 2025 por año',
};

const TREND_NOTE = {
  events: 'Número de eventos registrados por año en el filtro activo.',
  deaths: 'Fallecimientos informados por año; solo se suman los eventos con dato.',
  affected: 'Afectados acumulados informados por año; no son personas únicas.',
  damageK:
    'Daños ajustados a 2025 en miles de millones USD; solo se suman los eventos con dato.',
};

// La distribución por tipo se muestra completa solo cuando el usuario lo pide:
// ocho barras caben sin alargar demasiado el panel y el resto queda a un clic.
let typesExpanded = false;
let typesBound = false;

/** Convierte un valor de summary.json en número o null si no es utilizable. */
function numeric(value) {
  return value !== '' && value != null && Number.isFinite(+value)
    ? +value
    : null;
}

export function renderPanel({
  chosen,
  summary,
  countryTotals,
  globalTotal,
  chartRows,
  filters,
  mexico,
  selectedState,
  selectedMuni,
  focusPoint,
}) {
  const info = chosen ? summary[isoOf(chosen)] : null;
  const totals = chosen
    ? countryTotals.get(isoOf(chosen)) || emptyTotals()
    : globalTotal;

  renderSummary({ chosen, info, totals });
  renderCoverage(totals);
  renderImpact({ chosen, info, totals });

  const rows = chosen
    ? chartRows.filter(row => row.iso === isoOf(chosen))
    : chartRows;
  renderTypes(rows);
  const trendMetric = $('trendMetric')?.value || 'events';
  drawTrend(rows, filters, trendMetric);
  renderMexico({ chosen, mexico, selectedState, selectedMuni, focusPoint, filters });
}

function renderSummary({ chosen, info, totals }) {
  $('country').textContent = chosen
    ? info?.Pais || chosen.properties.name || 'País'
    : 'Panorama mundial';
  $('subtitle').textContent = chosen
    ? info?.Region || 'Información territorial'
    : 'Resumen de desastres registrados';

  $('events').textContent = fmt(totals.events);
  $('deaths').textContent = totals.reportedDeaths
    ? fmt(totals.deaths)
    : 'Sin dato';
  $('affected').textContent = totals.reportedAffected
    ? fmt(totals.affected)
    : 'Sin dato';
  $('damage').textContent = totals.reportedDamage
    ? usd(totals.damageK * 1000)
    : 'Sin dato';
  $('general').hidden = !chosen;

  if (!info) {
    $('population').textContent = 'Sin dato';
    $('gdp').textContent = 'Sin dato';
    $('area').textContent = 'Sin dato';
    $('years').textContent = chosen
      ? 'No hay información socioeconómica disponible para este país en la fuente.'
      : '';
    return;
  }

  $('population').textContent = fmt(numeric(info.poblacion));
  $('gdp').textContent = usd(numeric(info.pib_usd));
  $('area').textContent = fmt(numeric(info.superficie_km2));

  const refs = [];
  if (info.poblacion_anio) refs.push(`población ${info.poblacion_anio}`);
  if (info.pib_usd_anio) refs.push(`PIB ${info.pib_usd_anio}`);
  if (info.superficie_km2_anio) refs.push(`superficie ${info.superficie_km2_anio}`);
  $('years').textContent = refs.length ? `Referencia: ${refs.join(' · ')}` : '';
}

/**
 * Cobertura de cada métrica: cuántos eventos del filtro tienen valor informado.
 * No se imputan ceros; una métrica sin eventos informados muestra "Sin dato".
 */
function renderCoverage(totals) {
  const total = totals.events;
  const eventos = $('eventsCov');
  if (eventos) {
    eventos.textContent = total
      ? 'Registros del filtro activo'
      : 'Sin eventos para estos filtros';
  }

  const filas = [
    ['deathsCov', totals.reportedDeaths],
    ['affectedCov', totals.reportedAffected],
    ['damageCov', totals.reportedDamage],
  ];
  for (const [id, informados] of filas) {
    const element = $(id);
    if (!element) continue;
    if (!total) {
      element.textContent = '';
      continue;
    }
    const porcentaje = (informados / total) * 100;
    element.textContent =
      `${fmt(informados)} de ${fmt(total)} eventos ` +
      `(${decimal.format(porcentaje)} %)`;
  }
}

/**
 * Indicadores normalizados por país. Solo se calculan cuando la fuente aporta
 * la población o el PIB; de lo contrario se muestra "Sin dato" y se explica.
 */
function renderImpact({ chosen, info, totals }) {
  const block = $('impactBlock');
  if (!block) return;

  const hasInfo = Boolean(chosen && info);
  block.hidden = !hasInfo;
  if (!hasInfo) return;

  const poblacion = numeric(info.poblacion);
  const pib = numeric(info.pib_usd);
  const tasaMuertes =
    poblacion && totals.reportedDeaths
      ? (totals.deaths / poblacion) * 100000
      : null;
  const tasaAfectados =
    poblacion && totals.reportedAffected
      ? (totals.affected / poblacion) * 100000
      : null;
  const danosPib =
    pib && totals.reportedDamage
      ? ((totals.damageK * 1000) / pib) * 100
      : null;

  $('deathRate').textContent =
    tasaMuertes == null ? 'Sin dato' : decimal.format(tasaMuertes);
  $('affectedRate').textContent =
    tasaAfectados == null ? 'Sin dato' : decimal.format(tasaAfectados);
  $('damageGdp').textContent =
    danosPib == null ? 'Sin dato' : `${decimal.format(danosPib)} %`;

  const notas = [];
  if (!totals.events) {
    notas.push('No hay eventos con los filtros activos.');
  }
  if (!poblacion) {
    notas.push('Sin población disponible: no se pueden calcular las tasas por habitante.');
  } else {
    notas.push(
      'Las tasas usan la población de referencia indicada arriba y los eventos del filtro activo.'
    );
  }
  if (!pib) {
    notas.push('Sin PIB disponible: no se puede calcular el peso de los daños.');
  }
  if (totals.reportedAffected) {
    notas.push(
      'Los afectados son una suma acumulada de eventos, así que la tasa puede superar 100 mil.'
    );
  }
  if (totals.reportedDamage && pib) {
    notas.push(
      'Los daños están ajustados a 2025 y el PIB corresponde a su año de referencia; la comparación es aproximada.'
    );
  }
  $('impactNote').textContent = notas.join(' ');
}

function renderTypes(rows) {
  const d3 = window.d3;
  const counts = d3
    .rollups(
      rows,
      values => d3.sum(values, row => row.events),
      row => row.type
    )
    .sort((a, b) => b[1] - a[1]);

  const max = counts[0]?.[1] || 1;
  const total = d3.sum(counts, ([, value]) => value);
  const contenedor = $('typesChart');
  contenedor.dataset.total = String(counts.length);

  // Se generan todas las barras; las que pasan de ocho se ocultan con CSS
  // hasta que el usuario pulsa "Ver los N tipos".
  contenedor.innerHTML = counts.length
    ? counts
        .map(([name, value], index) => {
          const porcentaje = total
            ? decimal.format((value / total) * 100)
            : '0';
          return `
            <div class="barrow${index >= 8 ? ' extra' : ''}" title="${safe(name)}: ${fmt(value)} eventos (${porcentaje} % del total)">
              <span title="${safe(name)}">${safe(name)}</span>
              <div class="bartrack">
                <div class="barfill" style="width:${(value / max) * 100}%"></div>
              </div>
              <b>${fmt(value)}</b>
            </div>`;
        })
        .join('')
    : '<p class="hint">No hay registros para estos filtros.</p>';

  bindTypesToggle();
  applyTypesState();
}

/** Enlaza una sola vez el botón que expande la distribución por tipo. */
function bindTypesToggle() {
  if (typesBound) return;
  const boton = $('typesToggle');
  if (!boton) return;
  boton.addEventListener('click', () => {
    typesExpanded = !typesExpanded;
    applyTypesState();
  });
  typesBound = true;
}

/** Oculta las barras adicionales o las muestra según el estado del botón. */
function applyTypesState() {
  const contenedor = $('typesChart');
  const boton = $('typesToggle');
  if (!contenedor || !boton) return;

  const total = Number(contenedor.dataset.total) || 0;
  const sobra = total > 8;
  contenedor.classList.toggle('collapsed', !typesExpanded && sobra);
  boton.hidden = !sobra;
  if (!sobra) {
    boton.textContent = '';
    boton.setAttribute('aria-expanded', 'false');
    return;
  }
  boton.textContent = typesExpanded ? 'Ver menos tipos' : `Ver los ${total} tipos`;
  boton.setAttribute('aria-expanded', String(typesExpanded));
}

export function drawTrend(rows, filters, metric = 'events', selector = '#trend') {
  const d3 = window.d3;
  const { from, to } = filters;
  const years = d3.range(from, to + 1);

  // Los daños se guardan en miles de USD; para la gráfica se convierten a
  // miles de millones y así el eje queda legible.
  const valorDe = row => {
    if (metric === 'deaths') return row.deaths;
    if (metric === 'affected') return row.affected;
    if (metric === 'damageK') return row.damageK / 1e6;
    return row.events;
  };

  const counts = d3.rollup(
    rows,
    values => d3.sum(values, valorDe),
    row => row.year
  );
  const values = years.map(year => ({ year, n: counts.get(year) || 0 }));
  const maximo = d3.max(values, value => value.n) || 0;

  const svg = d3.select(selector);
  svg.selectAll('*').remove();
  svg.attr('aria-label', TREND_LABEL[metric] || TREND_LABEL.events);
  const nota = $('trendNote');
  if (nota) nota.textContent = TREND_NOTE[metric] || TREND_NOTE.events;

  const x = d3
    .scaleLinear()
    .domain([from, Math.max(from + 1, to)])
    .range([29, 327]);
  const y = d3
    .scaleLinear()
    .domain([0, Math.max(1, maximo)])
    .nice()
    .range([105, 10]);

  svg
    .append('g')
    .attr('transform', 'translate(0,105)')
    .call(
      d3
        .axisBottom(x)
        .ticks(Math.min(5, years.length))
        .tickFormat(d3.format('d'))
        .tickSize(0)
    )
    .call(group => group.select('.domain').attr('stroke', '#e4e9ee'))
    .call(group =>
      group
        .selectAll('text')
        .attr('fill', '#81909e')
        .attr('font-size', 10)
        .attr('dy', '1.3em')
    );

  svg
    .append('g')
    .attr('transform', 'translate(29,0)')
    .call(
      d3
        .axisLeft(y)
        .ticks(3)
        .tickFormat(value => compacto.format(value))
        .tickSize(-298)
    )
    .call(group => group.select('.domain').remove())
    .call(group => group.selectAll('line').attr('stroke', '#e7edf2'))
    .call(group =>
      group
        .selectAll('text')
        .attr('fill', '#81909e')
        .attr('font-size', 10)
    );

  if (!maximo) {
    svg
      .append('text')
      .attr('x', 178)
      .attr('y', 62)
      .attr('text-anchor', 'middle')
      .attr('fill', '#98a4ae')
      .attr('font-size', 11)
      .text('Sin datos para esta métrica');
    return;
  }

  svg
    .append('path')
    .datum(values)
    .attr('fill', 'none')
    .attr('stroke', '#6489aa')
    .attr('stroke-width', 2)
    .attr('d', d3.line().x(value => x(value.year)).y(value => y(value.n)));

  svg
    .append('g')
    .selectAll('circle')
    .data(values)
    .join('circle')
    .attr('cx', value => x(value.year))
    .attr('cy', value => y(value.n))
    .attr('r', 2)
    .attr('fill', '#6489aa');
}

function renderMexico({ chosen, mexico, selectedState, selectedMuni, focusPoint, filters }) {
  const block = $('mexicoBlock');
  const esMexico = chosen?.properties?.ISO === 'MEX';
  block.hidden = !esMexico;
  if (!esMexico) {
    $('mxMetrics').innerHTML = '';
    $('mxBars').innerHTML = '';
    $('mxFocus').textContent = '';
    return;
  }

  const t = mexico.totales;
  const cards = [
    ['Población 2020', fmt(t.poblacion)],
    ['Municipios', fmt(t.municipios)],
    ['CENAPRED', fmt(t.cenapred)],
    ['Incendios CONAFOR', fmt(t.conafor)],
    ['Declaratorias', fmt(t.declaratorias)],
    ['Sequía D1–D4', `${fmt(t.sequiaMunicipios)} municipios`],
    ['Sismos USGS', fmt(t.sismos)],
    ['Superficie incendiada', `${decimal.format(t.conaforHa / 1000)} mil ha`],
  ];

  $('mxMetrics').innerHTML = cards
    .map(
      ([label, value]) =>
        `<div><small>${safe(label)}</small><b>${value}</b></div>`
    )
    .join('');

  if (selectedMuni) {
    $('mxFocus').innerHTML = municipalityDetail(selectedMuni, mexico);
  } else if (selectedState) {
    $('mxFocus').innerHTML = stateDetail(selectedState);
  } else if (focusPoint) {
    $('mxFocus').innerHTML = pointDetail(focusPoint);
  } else {
    $('mxFocus').innerHTML =
      'Haz clic en un estado para ver su población, sequía, incendios y eventos CENAPRED. ' +
      'Con <b>Municipios de México</b> activado también puedes hacer clic en un municipio. ' +
      'Las capas de <b>eventos CENAPRED</b>, <b>declaratorias</b> y <b>sismos USGS</b> muestran puntos.';
  }

  renderStateBars(mexico, filters?.stateMetric);

  const tipos = Object.entries(t.cenapredTipos || {}).slice(0, 6);
  const max = tipos[0]?.[1] || 1;
  $('mxBars').innerHTML =
    '<div class="mini-title">Registros CENAPRED por tipo</div>' +
    (tipos.length
      ? tipos
          .map(
            ([name, value]) => `
            <div class="barrow">
              <span title="${safe(name)}">${safe(name)}</span>
              <div class="bartrack"><div class="barfill mxbar" style="width:${(value / max) * 100}%"></div></div>
              <b>${fmt(value)}</b>
            </div>`
          )
          .join('')
      : '<p class="hint">Sin registros.</p>');
}

function renderStateBars(mexico, metric) {
  const contenedor = $('mxStatesBars');
  if (!contenedor) return;
  if (!metric) {
    contenedor.innerHTML = '';
    return;
  }
  const rows = Object.values(mexico.estados || {})
    .map(info => ({ nombre: info.nombre, valor: stateMetricValue(info, metric) }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 6);
  const max = rows[0]?.valor || 1;
  const etiqueta = STATE_METRIC_LABEL[metric] || 'registros';
  contenedor.innerHTML =
    `<div class="mini-title">Estados con más ${safe(etiqueta)}</div>` +
    rows
      .map(
        fila => `
        <div class="barrow">
          <span title="${safe(fila.nombre)}">${safe(fila.nombre)}</span>
          <div class="bartrack"><div class="barfill statebar" style="width:${(fila.valor / max) * 100}%"></div></div>
          <b>${fmt(fila.valor)}</b>
        </div>`
      )
      .join('');
}

function stateDetail(info) {
  const seq = info.sequia || {};
  const sequia = (seq.D1 || 0) + (seq.D2 || 0) + (seq.D3 || 0) + (seq.D4 || 0);
  return `
    <div class="mxdetail">
      <b>${safe(info.nombre)}</b><br>
      Población 2020: ${fmt(info.poblacion)} · Municipios: ${fmt(info.municipios)}<br>
      CENAPRED: ${fmt(info.cenapred)} · CONAFOR: ${fmt(info.conafor)} incendios<br>
      Declaratorias: ${fmt(info.declaratorias)} · Sismos USGS: ${fmt(info.sismos)}<br>
      Sequía: ${fmt(sequia)} municipios D1–D4 (${fmt(seq.D0 || 0)} en D0)<br>
      Superficie incendiada: ${decimal.format((info.conaforHa || 0) / 1000)} mil ha
    </div>`;
}

function municipalityDetail(info, mexico) {
  const estado = mexico.estados?.[info.estado]?.nombre || '';
  const seq = info.sequia || {};
  return `
    <div class="mxdetail">
      <b>${safe(info.nombre)}</b>, ${safe(estado)}<br>
      Población 2020: ${fmt(info.poblacion)}<br>
      Sequía: ${safe(seq.categoria || 'sin dato')} · última medición ${safe(seq.ultima || 's/d')}<br>
      Mediciones CONAGUA: ${fmt(seq.mediciones)} (${fmt(seq.conSequia)} con sequía)<br>
      Incendios CONAFOR: ${fmt(info.conafor)} · CENAPRED: ${fmt(info.cenapred)}
    </div>`;
}

function pointDetail(point) {
  const d = point.data || {};
  if (point.kind === 'cenapred') {
    return `
      <div class="mxdetail">
        <b>CENAPRED · ${safe(d.tipo)}</b> (${safe(d.anio)})<br>
        ${safe(d.estado)}${d.municipio ? ` · ${safe(d.municipio)}` : ''}<br>
        Defunciones: ${fmt(d.defunciones)} · Personas afectadas: ${fmt(d.afectados)}<br>
        Daños: ${decimal.format(d.danos || 0)} millones de pesos
      </div>`;
  }
  if (point.kind === 'declaratoria') {
    return `
      <div class="mxdetail">
        <b>Protección Civil · ${safe(d.tipo)}</b> (${safe(d.anio)})<br>
        Fenómeno: ${safe(d.fenomeno)} · ${safe(d.estado)}${d.municipio ? ` · ${safe(d.municipio)}` : ''}<br>
        ${safe(d.descripcion || '')}
      </div>`;
  }
  if (point.kind === 'sismo') {
    return `
      <div class="mxdetail">
        <b>USGS · Sismo M ${decimal.format(d.magnitud || 0)}</b> (${safe(d.anio)})<br>
        ${safe(d.lugar || '')}<br>
        Latitud ${decimal.format(d.lat)} · Longitud ${decimal.format(d.lon)}
      </div>`;
  }
  if (point.kind === 'sismoGlobal') {
    return `
      <div class="mxdetail">
        <b>USGS · Sismo global M ${decimal.format(d.mag || 0)}</b> (${safe(d.anio)})<br>
        ${safe(d.place || '')}<br>
        Latitud ${decimal.format(d.lat)} · Longitud ${decimal.format(d.lon)}${d.tsunami ? ' · Alerta de tsunami' : ''}
      </div>`;
  }
  return '';
}
