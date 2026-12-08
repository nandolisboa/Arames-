import { describe, expect, it } from 'vitest';
import type { CoilRow } from '../../types';
import { formatCoilWeights, formatCoilWeightsForReport } from '../coilWeights';

function makeCoil(overrides: Partial<CoilRow> = {}): CoilRow {
  return {
    id: 1,
    gauge: '4,2',
    manufacturer: 'Belgo',
    weight_kg: 1200.5,
    weight_label_kg: 1200.5,
    weight_scale_kg: null,
    weight_source: 'ETIQUETA',
    invoice_number: '12345',
    invoice_series: '1',
    created_at: '2026-11-15T10:30:00Z',
    ...overrides,
  };
}

describe('coilWeights', () => {
  it('formats single-source weights in pt-BR with 3 decimals', () => {
    const labelCoil = makeCoil({ weight_source: 'ETIQUETA', weight_kg: 1200.5 });
    const scaleCoil = makeCoil({
      weight_source: 'BALANCA',
      weight_kg: 980.125,
      weight_label_kg: null,
      weight_scale_kg: 980.125,
    });

    expect(formatCoilWeights(labelCoil)).toBe('1.200,500 kg');
    expect(formatCoilWeightsForReport(labelCoil)).toBe('Etiq. 1.200,500 kg');
    expect(formatCoilWeightsForReport(scaleCoil)).toBe('Bal. 980,125 kg');
  });

  it('formats AMBOS source showing both label and scale weights', () => {
    const bothCoil = makeCoil({
      weight_source: 'AMBOS',
      weight_kg: 1000,
      weight_label_kg: 1000,
      weight_scale_kg: 998.45,
    });

    expect(formatCoilWeights(bothCoil)).toBe(
      'Etiqueta: 1.000,000 kg / Balança: 998,450 kg'
    );
    expect(formatCoilWeightsForReport(bothCoil)).toBe(
      'Etiq.: 1.000,000 kg / Bal.: 998,450 kg'
    );
  });
});
