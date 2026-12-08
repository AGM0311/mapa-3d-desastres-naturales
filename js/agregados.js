/**
 * Filtrado y agregación de los registros de desastres.
 *
 * Cada fila de events_aggregated.json ya viene agrupada por país, año y
 * tipo de desastre. Aquí solo se filtra por periodo, tipo y región, y se
 * suman los totales por país y a nivel mundial.
 */

export function emptyTotals() {
  return {
    events: 0,
    deaths: 0,
    affected: 0,
    damageK: 0,
    reportedDeaths: 0,
    reportedAffected: 0,
    reportedDamage: 0,
  };
}

export function addTotals(target, row) {
  for (const key of Object.keys(target)) {
    target[key] += row[key] || 0;
  }
}

export function filterRecords(records, filters, summary) {
  const { from, to, type, region } = filters;

  return records.filter(row => {
    if (row.year < from || row.year > to) return false;
    if (type && row.type !== type) return false;
    if (region && summary[row.iso]?.Region !== region) return false;
    return true;
  });
}

export function aggregate(records) {
  const countryTotals = new Map();
  const globalTotal = emptyTotals();

  for (const row of records) {
    if (!countryTotals.has(row.iso)) {
      countryTotals.set(row.iso, emptyTotals());
    }
    addTotals(countryTotals.get(row.iso), row);
    addTotals(globalTotal, row);
  }

  return { countryTotals, globalTotal };
}
