/**
 * Carga y validación de los datos de la aplicación.
 *
 * Los tres archivos se piden en paralelo y se valida su estructura antes
 * de entregarlos al resto de los módulos. Así los errores de datos se
 * muestran como un mensaje claro en la barra de estado.
 */

import { DATA_PATHS, EXTRA_PATHS } from './config.js';

export async function loadData() {
  let responses;
  try {
    responses = await Promise.all(
      Object.values(DATA_PATHS).map(path => fetch(path))
    );
  } catch {
    throw new Error(
      'No se pudieron leer los datos. Abre la aplicación con el servidor local.'
    );
  }

  if (responses.some(response => !response.ok)) {
    throw new Error(
      'No se pudieron cargar los datos. Ejecuta la aplicación mediante un servidor local.'
    );
  }

  const [countries, summaryRows, records, mexico, usgsGlobal] =
    await Promise.all(responses.map(response => response.json()));

  if (
    countries.type !== 'FeatureCollection' ||
    !Array.isArray(countries.features)
  ) {
    throw new Error(
      'El archivo countries.geojson no contiene una colección de países válida.'
    );
  }

  if (!Array.isArray(summaryRows) || !Array.isArray(records)) {
    throw new Error('Los archivos de estadísticas no tienen el formato esperado.');
  }

  if (!mexico || !mexico.totales || !mexico.estados || !mexico.municipios) {
    throw new Error('El archivo mexico.json no tiene el formato esperado.');
  }

  if (!usgsGlobal || !Array.isArray(usgsGlobal.sismos)) {
    throw new Error('El archivo usgs_global.json no tiene el formato esperado.');
  }

  return {
    geo: countries.features,
    summary: Object.fromEntries(summaryRows.map(row => [row.ISO, row])),
    summaryRows,
    records,
    mexico,
    usgsGlobal: usgsGlobal.sismos,
  };
}

/** Descarga un GeoJSON adicional (estados del mundo o municipios de México). */
export async function loadGeoJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`No se pudo cargar ${path}.`);
  }
  const data = await response.json();
  if (data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error(`${path} no contiene una colección GeoJSON válida.`);
  }
  return data.features;
}

export const extraPath = name => EXTRA_PATHS[name];
