import { METRIC_LABEL } from './config.js';
import { fmt, usd, safe } from './formato.js';

const $ = id => document.getElementById(id);

const OPCIONES = [
  ['deaths', 'Víctimas mortales'],
  ['affected', 'Personas afectadas'],
  ['damageK', 'Daños económicos'],
  ['events', 'Número de desastres'],
];

let metric = 'deaths';
let ultimo = null;
let alElegir = null;

export function valorMetric(totals, clave) {
  if (!totals) return 'Sin dato';
  if (clave === 'damageK') return usd(totals.damageK * 1000);
  return fmt(totals[clave] || 0);
}

export function initRanking({ onSelect }) {
  alElegir = onSelect;
  const selector = $('rankingMetric');
  if (selector) {
    selector.innerHTML = OPCIONES.map(
      ([clave, texto]) => `<option value="${clave}">${texto}</option>`
    ).join('');
    selector.value = metric;
    selector.addEventListener('change', () => {
      metric = selector.value;
      if (ultimo) renderRanking(ultimo);
    });
  }

  const lista = $('rankingList');
  if (lista) {
    lista.addEventListener('click', event => {
      const boton = event.target.closest('[data-iso]');
      if (boton && alElegir) alElegir(boton.dataset.iso);
    });
  }
}

export function rankingMensaje({ countryTotals, summary, chosen }) {
  const iso = chosen?.properties?.ISO;
  if (!iso) return 'Elige un país para ver su posición en el ranking.';
  const filas = Array.from(countryTotals.keys());
  const ordenadas = filas.sort(
    (a, b) => (countryTotals.get(b)[metric] || 0) - (countryTotals.get(a)[metric] || 0)
  );
  const puesto = ordenadas.indexOf(iso);
  const nombre = summary[iso]?.Pais || iso;
  return puesto >= 0
    ? `${nombre}: puesto ${puesto + 1} de ${ordenadas.length} en ${METRIC_LABEL[metric].toLowerCase()}.`
    : 'El país seleccionado no tiene registros con estos filtros.';
}

export function renderRanking({ countryTotals, summary, chosen }) {
  ultimo = { countryTotals, summary, chosen };
  const lista = $('rankingList');
  const posicion = $('rankingPosition');
  if (!lista) return;

  const filas = Array.from(countryTotals, ([iso, totals]) => ({
    iso,
    totals,
    nombre: summary[iso]?.Pais || iso,
  })).sort((a, b) => (b.totals[metric] || 0) - (a.totals[metric] || 0));

  const total = filas.reduce((suma, fila) => suma + (fila.totals[metric] || 0), 0);
  const diez = filas.slice(0, 10);

  lista.innerHTML = diez.length
    ? diez
        .map((fila, index) => {
          const porcentaje = total
            ? ((fila.totals[metric] || 0) / total) * 100
            : 0;
          return `
            <li>
              <button type="button" data-iso="${safe(fila.iso)}"
                aria-label="Seleccionar ${safe(fila.nombre)}">
                <span class="rk-num">${index + 1}</span>
                <span class="rk-name">${safe(fila.nombre)}</span>
                <span class="rk-value">${valorMetric(fila.totals, metric)}</span>
              </button>
              <small>${porcentaje.toFixed(1)} % del total filtrado</small>
            </li>`;
        })
        .join('')
    : '<li class="hint">Sin registros para estos filtros.</li>';

  if (posicion) {
    posicion.textContent = rankingMensaje({ countryTotals, summary, chosen });
  }
}
