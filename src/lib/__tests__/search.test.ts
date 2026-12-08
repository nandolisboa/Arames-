import { describe, expect, it } from 'vitest';
import type { CoilRow, ProductionRow } from '../../types';
import { filterCoilsBySearch, filterProductionRowsBySearch } from '../search';

const sampleProductions: ProductionRow[] = [
  {
    id: 1,
    production_date: '2026-12-05',
    operator: 'Fernando',
    gauge: '4,2',
    measure: '15x25',
    package_type: 'PACOTE',
    pieces_per_unit: 50,
    units: 20,
    total_pieces: 1000,
    created_at: '2026-12-05T10:00:00Z',
  },
  {
    id: 2,
    production_date: '2026-12-06',
    operator: 'Angelo',
    gauge: '5,0',
    measure: '12x18',
    package_type: 'CAIXA',
    pieces_per_unit: 250,
    units: 4,
    total_pieces: 1000,
    created_at: '2026-12-06T11:00:00Z',
  },
];

const sampleCoils: CoilRow[] = [
  {
    id: 10,
    gauge: '4,2',
    manufacturer: 'Gerdau',
    weight_kg: 1150,
    weight_source: 'ETIQUETA',
    invoice_number: '99881',
    invoice_series: '2',
    created_at: '2026-11-29T12:00:00Z',
    installed_on: '2026-11-30',
    finished_on: null,
    is_finalized: false,
    machine_number: 3,
  },
  {
    id: 11,
    gauge: '3,8',
    manufacturer: 'Belgo',
    weight_kg: 950,
    weight_source: 'BALANCA',
    invoice_number: '55110',
    invoice_series: '1',
    created_at: '2026-12-01T08:00:00Z',
    installed_on: '2026-12-01',
    finished_on: '2026-12-04',
    is_finalized: true,
    machine_number: 1,
  },
];

describe('search filters', () => {
  it('filters production rows across multiple tokens and pt-BR formats', () => {
    expect(filterProductionRowsBySearch(sampleProductions, '')).toHaveLength(2);
    expect(filterProductionRowsBySearch(sampleProductions, 'fernando 15x25')).toEqual([
      sampleProductions[0],
    ]);
    expect(filterProductionRowsBySearch(sampleProductions, '06/12/2026 caixa')).toEqual(
      [sampleProductions[1]]
    );
    expect(filterProductionRowsBySearch(sampleProductions, '1.000 angelo')).toEqual([
      sampleProductions[1],
    ]);
  });

  it('filters coils by manufacturer, invoice, gauge, date, and lifecycle status', () => {
    expect(filterCoilsBySearch(sampleCoils, 'gerdau 99881')).toEqual([sampleCoils[0]]);
    expect(filterCoilsBySearch(sampleCoils, 'finalizada belgo')).toEqual([
      sampleCoils[1],
    ]);
    expect(filterCoilsBySearch(sampleCoils, '30/11/2026')).toEqual([sampleCoils[0]]);
  });
});
