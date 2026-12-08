import { METRIC_LABEL, RESPONSE_TIME_TEXT } from './config.js';
import { fmt, usd, safe } from './formato.js';
import { drawTrend } from './panel.js';
import { valorMetric } from './ranking.js';

const $ = id => document.getElementById(id);

let datos = null;
let botonAnterior = null;

const OPCIONES_TREND = [
  ['events', 'Eventos'],
  ['deaths', 'Fallecimientos'],
  ['affected', 'Afectados'],
  ['damageK', 'Daños (miles de millones USD 2025)'],
];

function cobertura(totals) {
  if (!totals?.events) return 'Sin eventos en el filtro activo';
  const partes = [];
  for (const [id, texto] of [
    ['reportedDeaths', 'fallecimientos'],
    ['reportedAffected', 'afectados'],
    ['reportedDamage', 'daños'],
  ]) {
    const n = totals[id] || 0;
    partes.push(
      `${texto}: ${fmt(n)} de ${fmt(totals.events)} (${((n / totals.events) * 100).toFixed(1)} %)`
    );
  }
  return partes.join(' · ');
}

function tarjetas(totals) {
  return ['events', 'deaths', 'affected', 'damageK']
    .map(
      clave => `
        <div class="dt-card">
          <small>${safe(METRIC_LABEL[clave])}</small>
          <b>${valorMetric(totals, clave)}</b>
        </div>`
    )
    .join('');
}

function contexto(info) {
  if (!info) {
    return '<p class="hint">No hay información socioeconómica disponible para este país.</p>';
  }
  return `
    <dl class="dt-contexto">
      <dt>Población</dt><dd>${fmt(info.poblacion)}</dd>
      <dt>Producto interno bruto</dt><dd>${usd(info.pib_usd)}</dd>
      <dt>Superficie</dt><dd>${fmt(info.superficie_km2)} km²</dd>
      <dt>Tiempo promedio de respuesta</dt><dd>${RESPONSE_TIME_TEXT}</dd>
    </dl>
    <p class="hint">EM-DAT no registra tiempos de respuesta, por lo que no se imputa un valor.</p>`;
}

function indicadores(info, totals) {
  const poblacion = Number(info?.poblacion) || 0;
  const pib = Number(info?.pib_usd) || 0;
  const muertes = poblacion && totals?.reportedDeaths
    ? ((totals.deaths / poblacion) * 100000).toFixed(1)
    : 'Sin dato';
  const afectados = poblacion && totals?.reportedAffected
    ? ((totals.affected / poblacion) * 100000).toFixed(1)
    : 'Sin dato';
  const danoPib = pib && totals?.reportedDamage
    ? `${(((totals.damageK * 1000) / pib) * 100).toFixed(2)} %`
    : 'Sin dato';
  return `
    <dl class="dt-contexto">
      <dt>Fallecimientos por 100 mil hab.</dt><dd>${muertes}</dd>
      <dt>Afectados por 100 mil hab.</dt><dd>${afectados}</dd>
      <dt>Daños como % del PIB</dt><dd>${danoPib}</dd>
      <dt>Tiempo promedio de respuesta</dt><dd>${RESPONSE_TIME_TEXT}</dd>
    </dl>`;
}

function barrasTipo(rows) {
  const d3 = window.d3;
  const conteos = d3
    .rollups(rows, valores => d3.sum(valores, row => row.events), row => row.type)
    .sort((a, b) => b[1] - a[1]);
  if (!conteos.length) return '<p class="hint">Sin registros para estos filtros.</p>';
  const max = conteos[0][1] || 1;
  return conteos
    .map(
      ([tipo, valor]) => `
        <div class="dt-barra">
          <span>${safe(tipo)}</span>
          <i><b style="width:${(valor / max) * 100}%"></b></i>
          <strong>${fmt(valor)}</strong>
        </div>`
    )
    .join('');
}

function abrirDialogo(dialog) {
  if (!dialog) return;
  botonAnterior = document.activeElement;
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

export function showCountryPopup(data) {
  datos = data;
  const popup = $('countryPopup');
  if (!popup) return;
  const nombre = data.info?.Pais || data.chosen?.properties?.name || 'País';
  popup.innerHTML = `
    <div class="cp-head">
      <div>
        <small>Vista rápida del país</small>
        <h2>${safe(nombre)}</h2>
      </div>
      <button type="button" id="cpClose" aria-label="Cerrar vista rápida">×</button>
    </div>
    <div class="cp-cards">${tarjetas(data.totals)}</div>
    <p class="hint">${safe(cobertura(data.totals))}</p>
    <button type="button" id="cpDetail" class="cp-detail">Ver información detallada →</button>`;
  popup.hidden = false;
  $('cpClose')?.addEventListener('click', hideCountryPopup);
  $('cpDetail')?.addEventListener('click', () => openCountryDialog());
}

export function hideCountryPopup() {
  const popup = $('countryPopup');
  if (popup) popup.hidden = true;
}

export function openCountryDialog() {
  const dialog = $('detailDialog');
  if (!dialog || !datos) return;
  const nombre = datos.info?.Pais || datos.chosen?.properties?.name || 'País';
  $('detailTitle').textContent = nombre;
  $('detailSubtitle').textContent = datos.info?.Region || 'Información territorial';
  $('detailCards').innerHTML = tarjetas(datos.totals);
  $('detailContext').innerHTML = contexto(datos.info);
  $('detailIndicators').innerHTML = indicadores(datos.info, datos.totals);
  $('detailRanking').textContent = datos.rankingText || '';
  $('detailCoverage').textContent = cobertura(datos.totals);
  $('detailBars').innerHTML = barrasTipo(datos.rows || []);

  const selector = $('modalTrendMetric');
  if (selector && !selector.options.length) {
    selector.innerHTML = OPCIONES_TREND.map(
      ([valor, texto]) => `<option value="${valor}">${texto}</option>`
    ).join('');
    selector.value = 'events';
    selector.addEventListener('change', () => {
      drawTrend(datos.rows || [], datos.filters, selector.value, '#modalTrend');
    });
  }
  drawTrend(datos.rows || [], datos.filters, selector?.value || 'events', '#modalTrend');
  abrirDialogo(dialog);
}

export function initVentanas() {
  const dialog = $('detailDialog');
  dialog?.addEventListener('click', event => {
    if (event.target === dialog) dialog.close();
  });
  dialog?.addEventListener('close', () => {
    hideCountryPopup();
    botonAnterior?.focus?.();
  });

  for (const boton of document.querySelectorAll('[data-close-dialog]')) {
    boton.addEventListener('click', () => {
      const objetivo = $(boton.dataset.closeDialog);
      if (objetivo?.open && typeof objetivo.close === 'function') objetivo.close();
      else if (objetivo) objetivo.removeAttribute('open');
    });
  }

  $('helpButton')?.addEventListener('click', () => {
    const ayuda = $('helpDialog');
    if (!ayuda) return;
    if (typeof ayuda.showModal === 'function') ayuda.showModal();
    else ayuda.setAttribute('open', '');
  });

  $('onboardingClose')?.addEventListener('click', () => {
    const guia = $('onboarding');
    if (guia) guia.hidden = true;
  });
}
