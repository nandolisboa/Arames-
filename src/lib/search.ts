import { coilReferenceDate, fmtDate, localDateFromIso, rowDate } from '../constants';
import type { CoilRow, ProductionRow } from '../types';
import { formatCoilWeights } from './coilWeights';

export function tokenizeSearch(query: string): string[] {
  return query.trim().toLocaleLowerCase('pt-BR').split(/\s+/).filter(Boolean);
}

export function filterProductionRowsBySearch(
  rows: ProductionRow[],
  query: string
): ProductionRow[] {
  const tokens = tokenizeSearch(query);
  if (!tokens.length) return rows;

  return rows.filter((r) => {
    const rawDate = rowDate(r.production_date);
    const formattedDate = fmtDate(rawDate);
    const haystack = [
      r.operator,
      formattedDate,
      rawDate,
      r.measure,
      r.gauge,
      `${r.gauge} mm`,
      r.package_type,
      String(r.pieces_per_unit),
      Number(r.pieces_per_unit).toLocaleString('pt-BR'),
      String(r.units),
      Number(r.units).toLocaleString('pt-BR'),
      String(r.total_pieces),
      Number(r.total_pieces).toLocaleString('pt-BR'),
    ]
      .join(' ')
      .toLocaleLowerCase('pt-BR');

    return tokens.every((token) => haystack.includes(token));
  });
}

export function filterCoilsBySearch(rows: CoilRow[], query: string): CoilRow[] {
  const tokens = tokenizeSearch(query);
  if (!tokens.length) return rows;

  return rows.filter((c) => {
    const installed = c.installed_on || '';
    const created = localDateFromIso(c.created_at);
    const refDate = coilReferenceDate(c);
    const haystack = [
      c.gauge,
      `${c.gauge} mm`,
      c.manufacturer,
      c.invoice_number,
      c.invoice_series,
      c.machine_number,
      refDate,
      refDate ? fmtDate(refDate) : '',
      installed,
      installed ? fmtDate(installed) : '',
      created,
      created ? fmtDate(created) : '',
      c.finished_on || '',
      c.finished_on ? fmtDate(c.finished_on) : '',
      c.is_finalized ? 'finalizada acabou' : 'em uso',
      formatCoilWeights(c),
    ]
      .join(' ')
      .toLocaleLowerCase('pt-BR');

    return tokens.every((token) => haystack.includes(token));
  });
}
