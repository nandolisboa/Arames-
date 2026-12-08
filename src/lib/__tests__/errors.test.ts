import { describe, expect, it } from 'vitest';
import { formatAppError } from '../errors';

describe('formatAppError', () => {
  it('translates common Supabase auth and network errors to Portuguese', () => {
    expect(formatAppError(new Error('Invalid login credentials'), 'Fallback')).toBe(
      'E-mail ou senha incorretos.'
    );

    expect(formatAppError(new Error('Failed to fetch'), 'Fallback')).toBe(
      'Falha de conexão. Verifique a internet e tente novamente.'
    );

    expect(
      formatAppError(
        { message: 'new row violates row-level security policy' },
        'Fallback'
      )
    ).toBe('Você não tem permissão para executar esta operação.');
  });

  it('preserves Portuguese domain errors and falls back on empty values', () => {
    expect(
      formatAppError(new Error('O banco não confirmou a gravação.'), 'Fallback')
    ).toBe('O banco não confirmou a gravação.');
    expect(formatAppError(null, 'Erro padrão')).toBe('Erro padrão');
  });
});
