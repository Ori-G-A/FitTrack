// Spec 015 (FR-001/FR-002): un registro por fecha, el último del orden guardado.
// Puro: no modifica la lista recibida y devuelve el resultado ordenado por fecha.
export function onePerDay(records = []) {
  if (!Array.isArray(records)) return [];
  const byDate = new Map();
  for (const record of records) byDate.set(record.date, record);
  return [...byDate.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
