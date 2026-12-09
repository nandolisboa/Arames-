import { describe, expect, it } from 'vitest';
import {
  isValidProductionSpecialKind,
  parseCoilWeight,
  validateCoilForm,
  validateProductionField,
  validateProductionForm,
} from '../validation';

describe('production form validation', () => {
  const baseValues = {
    date: '2026-11-15',
    operator: 'Fernando',
    kind: 'PACOTE',
    measure: '15x20',
    gauge: '4,2',
    pieces: '50',
    units: '10',
  };

  it('accepts valid production form values', () => {
    const result = validateProductionForm(
      ['date', 'operator', 'kind', 'gauge', 'measure', 'pieces', 'units'],
      baseValues
    );
    expect(result.firstInvalid).toBeNull();
    expect(result.errors).toEqual({});
  });

  it('rejects empty measure, HTML brackets, or overflowing totals', () => {
    expect(
      validateProductionField('measure', { ...baseValues, measure: '<script>' })
    ).not.toBe('');
    expect(
      validateProductionField('units', {
        ...baseValues,
        pieces: '100000',
        units: '30000',
      })
    ).not.toBe('');
  });

  it('identifies special package kinds', () => {
    expect(isValidProductionSpecialKind('M.LIVRE')).toBe(true);
    expect(isValidProductionSpecialKind('CAIXA')).toBe(true);
    expect(isValidProductionSpecialKind('PACOTE')).toBe(false);
  });
});

describe('coil form validation', () => {
  const today = '2026-11-20';
  const baseCoil = {
    gauge: '5,0' as const,
    manufacturer: 'Gerdau',
    labelWeight: '150,5',
    scaleWeight: '',
    coilSource: 'ETIQUETA' as const,
    invoiceNumber: '12345',
    invoiceSeries: '1',
    machine: '2',
    installedOn: '2026-11-18',
    isEditing: false,
    editingFinalized: false,
    finishedOn: '',
  };

  it('parses comma and dot weights up to 3 decimals', () => {
    expect(parseCoilWeight('150,250')).toBe(150.25);
    expect(parseCoilWeight('150.25')).toBe(150.25);
    expect(parseCoilWeight('0')).toBeNull();
    expect(parseCoilWeight('12,3456')).toBeNull();
  });

  it('validates label, scale, or both weights depending on weight source', () => {
    expect(validateCoilForm(baseCoil, today).firstInvalid).toBeNull();

    const bothMissingScale = validateCoilForm(
      { ...baseCoil, coilSource: 'AMBOS', scaleWeight: '' },
      today
    );
    expect(bothMissingScale.firstInvalid).toBe('scaleWeight');

    const scaleOnlyValid = validateCoilForm(
      {
        ...baseCoil,
        coilSource: 'BALANCA',
        labelWeight: '',
        scaleWeight: '148,0',
      },
      today
    );
    expect(scaleOnlyValid.firstInvalid).toBeNull();
  });

  it('allows a coil awaiting machine 4 or 5 without an installation date or machine assignment', () => {
    const result = validateCoilForm({ ...baseCoil, machine: '', installedOn: '', waitingMachine: true }, today);
    expect(result.firstInvalid).toBeNull();
  });

  it('enforces finishedOn >= installedOn when editing a finalized coil', () => {
    const invalidFinish = validateCoilForm(
      {
        ...baseCoil,
        isEditing: true,
        editingFinalized: true,
        finishedOn: '2026-11-10',
      },
      today
    );
    expect(invalidFinish.firstInvalid).toBe('finishedOn');
  });
});
