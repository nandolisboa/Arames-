import { describe, expect, it } from 'vitest';
import type { CoilRow, ProductionRow } from '../../types';
import { getCoilsMonthlyReportSummary, getProductionReportSummary } from '../reports';

describe('reports summaries', () => {
  it('groups production totals by operator and computes grand total', () => {
    const rows: ProductionRow[] = [
      {
        id: 1,
        production_date: '2026-12-01',
        operator: 'Fernando',
        gauge: '3,8',
        measure: '10x20',
        package_type: 'PACOTE',
        pieces_per_unit: 50,
        units: 10,
        total_pieces: 500,
        created_at: '2026-12-01T10:00:00Z',
      },
      {
        id: 2,
        production_date: '2026-12-02',
        operator: 'Angelo',
        gauge: '4,2',
        measure: '15x20',
        package_type: 'AMARRADO',
        pieces_per_unit: 25,
        units: 8,
        total_pieces: 200,
        created_at: '2026-12-02T10:00:00Z',
      },
    ];

    const allSummary = getProductionReportSummary(rows, 'all');
    expect(allSummary.grandTotal).toBe(700);
    expect(allSummary.groups).toHaveLength(2);
    expect(allSummary.totalLabel).toBe('TOTAL GERAL');

    const fernandoSummary = getProductionReportSummary(rows, 'Fernando');
    expect(fernandoSummary.grandTotal).toBe(500);
    expect(fernandoSummary.groups).toHaveLength(1);
    expect(fernandoSummary.filename).toBe('relatorio_producao_estribos_fernando.pdf');
  });

  it('groups monthly coil summaries using installed_on consistently with history', () => {
    const coils: CoilRow[] = [
      {
        id: 1,
        gauge: '4,2',
        manufacturer: 'Belgo',
        weight_kg: 1100,
        weight_source: 'ETIQUETA',
        invoice_number: '100',
        invoice_series: null,
        installed_on: '2026-11-30',
        created_at: '2026-12-01T09:00:00Z',
      },
      {
        id: 2,
        gauge: '4,2',
        manufacturer: 'Gerdau',
        weight_kg: 900,
        weight_source: 'BALANCA',
        invoice_number: '101',
        invoice_series: null,
        installed_on: '2026-12-02',
        created_at: '2026-12-02T09:00:00Z',
      },
    ];

    const novSummary = getCoilsMonthlyReportSummary(coils, '2026-11');
    expect(novSummary.totalCount).toBe(1);
    expect(novSummary.totalWeightKg).toBe(1100);
    expect(novSummary.byDay[0]?.date).toBe('2026-11-30');

    const decSummary = getCoilsMonthlyReportSummary(coils, '2026-12');
    expect(decSummary.totalCount).toBe(1);
    expect(decSummary.totalWeightKg).toBe(900);
  });
});
