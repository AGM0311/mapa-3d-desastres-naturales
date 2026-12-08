/**
 * Pruebas automatizadas de la lógica de datos de ATLAS.
 *
 * Comprueba las funciones puras (agregados.js y config.js) contra los archivos
 * reales de data/ y valida la integridad de las capas. No requiere navegador ni
 * dependencias: solo Node.js.
 *
 * Uso:
 *     node tests/pruebas.mjs
 *
 * Devuelve 0 si todo pasa y 1 si alguna comprobación falla.
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  emptyTotals,
  addTotals,
  filterRecords,
  aggregate,
} from '../js/agregados.js';
import { isoOf, ISO_ALIAS } from '../js/config.js';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let fallos = 0;
let totales = 0;

function comprobar(condicion, mensaje) {
  totales += 1;
  if (condicion) {
    console.log(`  ok   ${mensaje}`);
  } else {
    fallos += 1;
    console.error(`  FALLO ${mensaje}`);
  }
}

function cargar(nombre) {
  return JSON.parse(readFileSync(resolve(RAIZ, 'data', nombre), 'utf8'));
}

console.log('ATLAS · pruebas de lógica de datos\n');

// --- Funciones puras ---
const t = emptyTotals();
addTotals(t, { events: 2, deaths: 5, affected: 10, damageK: 1, reportedDeaths: 1 });
comprobar(t.events === 2 && t.deaths === 5, 'addTotals acumula los totales');

comprobar(isoOf({ properties: { ISO: 'PSX' } }) === 'PSE', 'alias PSX → PSE');
comprobar(isoOf({ properties: { ISO: 'SDS' } }) === 'SSD', 'alias SDS → SSD');
comprobar(isoOf({ properties: { ISO: 'MEX' } }) === 'MEX', 'isoOf conserva códigos sin alias');
comprobar(isoOf(null) === undefined, 'isoOf tolera entradas nulas');

// --- Datos reales ---
const eventos = cargar('events_aggregated.json');
const resumen = cargar('summary.json');
const resumenMap = Object.fromEntries(resumen.map((r) => [r.ISO, r]));

const todo = filterRecords(eventos, { from: 2000, to: 2025, type: '', region: '' }, resumenMap);
const agregado = aggregate(todo);
comprobar(agregado.globalTotal.events === 10745, 'total mundial = 10,745 eventos');
comprobar(agregado.countryTotals.size === 220, '220 países con registros');

const mexico = agregado.countryTotals.get('MEX');
comprobar(mexico.events === 168, 'México = 168 eventos');
comprobar(mexico.deaths === 2626, 'México = 2,626 fallecimientos');
comprobar(mexico.affected === 14860260, 'México = 14,860,260 afectados');

const palestina = agregado.countryTotals.get('PSE');
comprobar(palestina?.events === 9, 'Palestina = 9 eventos');

const terremotos = filterRecords(
  eventos,
  { from: 2010, to: 2025, type: 'Terremoto', region: '' },
  resumenMap
);
const agregadoTerr = aggregate(terremotos);
comprobar(agregadoTerr.globalTotal.events === 409, 'terremotos 2010-2025 = 409 eventos');
comprobar(agregadoTerr.countryTotals.size === 66, 'terremotos en 66 países');

const inundaciones = filterRecords(
  eventos,
  { from: 2000, to: 2025, type: 'Inundación', region: '' },
  resumenMap
);
comprobar(aggregate(inundaciones).globalTotal.events > 0, 'el filtro por tipo reduce a inundaciones');
comprobar(
  aggregate(inundaciones).globalTotal.events < agregado.globalTotal.events,
  'el filtro por tipo no devuelve más eventos que el total'
);

// --- Capa de sismos globales ---
const usgs = cargar('usgs_global.json');
comprobar(usgs.sismos.length === 3874, '3,874 sismos globales');
comprobar(usgs.sismos.every((s) => s.mag >= 6), 'todos los sismos tienen M ≥ 6');
comprobar(
  usgs.sismos.every((s) => s.anio >= 2000 && s.anio <= 2025),
  'todos los sismos dentro de 2000-2025'
);

// --- Cartografía ---
const paises = cargar('countries.geojson');
comprobar(paises.features.length === 242, '242 geometrías de países');
const estadosMx = cargar('mexico_states.geojson');
comprobar(estadosMx.features.length === 32, '32 estados de México');
const municipios = cargar('mexico_municipalities.geojson');
comprobar(municipios.features.length === 2478, '2,478 municipios de México');

console.log(`\n${totales - fallos}/${totales} comprobaciones pasaron.`);
if (fallos > 0) {
  console.error(`${fallos} comprobaciones fallaron.`);
  process.exit(1);
}
console.log('Todo coincide con las cifras documentadas.');
