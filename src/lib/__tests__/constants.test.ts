import { describe, expect, it } from 'vitest';
import {
  coilReferenceDate,
  fmtDate,
  nextMonthFirstDay,
  rowDate,
  validDate,
} from '../../constants';

describe('constants helpers', () => {
  it('validates and formats calendar dates properly', () => {
    expect(validDate('2026-12-07')).toBe(true);
    expect(validDate('2026-02-29')).toBe(false);
    expect(validDate('2024-02-29')).toBe(true);
    expect(validDate('07/12/2026')).toBe(false);

    expect(fmtDate('2026-12-07')).toBe('07/12/2026');
    expect(fmtDate('Sem data')).toBe('Sem data');
    expect(rowDate('2026-12-07T14:20:00Z')).toBe('2026-12-07');
  });

  it('computes next month closing boundary across year rollover', () => {
    expect(nextMonthFirstDay('2026-11')).toBe('01/12/2026');
    expect(nextMonthFirstDay('2026-12')).toBe('01/01/2027');
  });

  it('uses installed_on as canonical coil reference date with created_at fallback', () => {
    expect(
      coilReferenceDate({
        installed_on: '2026-11-30',
        created_at: '2026-12-01T10:00:00Z',
      })
    ).toBe('2026-11-30');

    expect(
      coilReferenceDate({
        installed_on: null,
        created_at: '2026-11-28T15:00:00Z',
      })
    ).toBe('2026-11-28');
  });
});
