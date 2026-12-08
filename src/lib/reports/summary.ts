import {
  GAUGES,
  MESSAGES,
  OPERATORS,
  coilReferenceDate,
  isGaugeType,
} from '../../constants';
import type { CoilRow, ProductionRow } from '../../types';
import type {
  CoilsDayGroup,
  CoilsGaugeSummary,
  PrintOperatorFilter,
  ProductionReportGroup,
  ProductionReportOptions,
} from './types';

export function formatWeightSourceLabel(source: string): string {
  if (source === 'ETIQUETA') return 'Etiqueta';
  if (source === 'AMBOS') return 'Ambos';
  return 'Balança';
}

export function getProductionReportSummary(
  rows: ProductionRow[],
  operatorFilter: PrintOperatorFilter = 'all',
  options?: ProductionReportOptions
): {
  targetRows: ProductionRow[];
  groups: ProductionReportGroup[];
  grandTotal: number;
  totalLabel: string;
  title: string;
  filename: string;
} {
  const targetRows =
    operatorFilter === 'all' ? rows : rows.filter((r) => r.operator === operatorFilter);

  const groups: ProductionReportGroup[] = [];
  for (const op of OPERATORS) {
    const list = targetRows.filter((r) => r.operator === op);
    if (list.length) {
      groups.push({
        operator: op,
        rows: list,
        subtotal: list.reduce((acc, r) => acc + Number(r.total_pieces), 0),
      });
    }
  }

  const grandTotal = targetRows.reduce((sum, row) => sum + Number(row.total_pieces), 0);
  const totalLabel =
    operatorFilter === 'all'
      ? 'TOTAL GERAL'
      : `TOTAL ${operatorFilter.toLocaleUpperCase('pt-BR')}`;
  const baseTitle = options?.titleBase || MESSAGES.reportTitle;
  const title =
    operatorFilter === 'all' ? baseTitle : `${baseTitle} — ${operatorFilter}`;
  const suffix =
    operatorFilter === 'all' ? '' : `_${operatorFilter.toLocaleLowerCase('pt-BR')}`;
  const filePrefix = options?.filenamePrefix || 'relatorio_producao_estribos';

  return {
    targetRows,
    groups,
    grandTotal,
    totalLabel,
    title,
    filename: `${filePrefix}${suffix}.pdf`,
  };
}

export function getCoilsMonthlyReportSummary(
  coilRows: CoilRow[],
  month: string
): {
  monthRows: CoilRow[];
  totalCount: number;
  totalWeightKg: number;
  byGauge: CoilsGaugeSummary[];
  byDay: CoilsDayGroup[];
} {
  const monthRows = coilRows.filter((c) => coilReferenceDate(c).slice(0, 7) === month);

  const totalCount = monthRows.length;
  const totalWeightKg = monthRows.reduce((sum, c) => sum + Number(c.weight_kg || 0), 0);

  const gaugeMap = new Map<string, { count: number; totalWeightKg: number }>();
  for (const c of monthRows) {
    const g = String(c.gauge || '');
    const entry = gaugeMap.get(g) || { count: 0, totalWeightKg: 0 };
    entry.count += 1;
    entry.totalWeightKg += Number(c.weight_kg || 0);
    gaugeMap.set(g, entry);
  }

  const orderedGauges = [
    ...GAUGES.filter((g) => gaugeMap.has(g)),
    ...Array.from(gaugeMap.keys()).filter((g) => !isGaugeType(g)),
  ];

  const byGauge: CoilsGaugeSummary[] = orderedGauges.map((g) => {
    const entry = gaugeMap.get(g) ?? { count: 0, totalWeightKg: 0 };
    return { gauge: g, count: entry.count, totalWeightKg: entry.totalWeightKg };
  });

  const dayMap = new Map<string, CoilRow[]>();
  for (const c of monthRows) {
    const day = coilReferenceDate(c) || 'Sem data';
    const list = dayMap.get(day);
    if (list) list.push(c);
    else dayMap.set(day, [c]);
  }

  const byDay: CoilsDayGroup[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, rows]) => ({
      date,
      count: rows.length,
      totalWeightKg: rows.reduce((sum, c) => sum + Number(c.weight_kg || 0), 0),
      rows,
    }));

  return {
    monthRows,
    totalCount,
    totalWeightKg,
    byGauge,
    byDay,
  };
}
