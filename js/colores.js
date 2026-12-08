/**
 * Escala de color compartida por el globo 3D y el mapa 2D.
 *
 * El color depende de la métrica seleccionada y del valor máximo del
 * periodo. Se usa una escala logarítmica para que los países con valores
 * muy altos no dejen a los demás prácticamente sin color.
 *
 * La paleta tiene siete paradas (verde, verde claro, amarillo, naranja y
 * rojos) para que los valores bajos, medios y altos se distingan bien.
 */

import { COLORS, isoOf } from './config.js';

export function createColorScale(countryTotals, metric) {
  const d3 = window.d3;
  const max = Math.max(
    1,
    ...Array.from(countryTotals.values(), totals => totals[metric] || 0)
  );

  // Distribuye las paradas de color de forma uniforme entre 0 y 1.
  const domain = COLORS.scaleStops.map(
    (_, index) => index / (COLORS.scaleStops.length - 1)
  );

  const escala = d3
    .scaleLinear()
    .domain(domain)
    .range(COLORS.scaleStops)
    .interpolate(d3.interpolateRgb);

  return feature => {
    const value = countryTotals.get(isoOf(feature))?.[metric] || 0;
    if (!value) return COLORS.noData;

    const intensity = Math.log1p(value) / Math.log1p(max);
    return escala(Math.max(0.05, intensity));
  };
}

/**
 * Segunda variable: devuelve un valor normalizado entre 0 y 1.
 * El globo lo usa como altura y el mapa 2D como grosor del borde.
 * Si la métrica está vacía ("Sin segunda variable"), todo queda en 0.
 *
 * La curva de potencia 0.8 realza los valores medios: así las diferencias
 * de altura se notan más y no solo el país con el máximo termina elevado.
 */
const HEIGHT_GAMMA = 0.8;

export function createHeightScale(countryTotals, metric) {
  if (!metric) return () => 0;

  const max = Math.max(
    1,
    ...Array.from(countryTotals.values(), totals => totals[metric] || 0)
  );

  return feature => {
    const value = countryTotals.get(isoOf(feature))?.[metric] || 0;
    if (!value) return 0;
    const intensity = Math.log1p(value) / Math.log1p(max);
    return Math.pow(intensity, HEIGHT_GAMMA);
  };
}
