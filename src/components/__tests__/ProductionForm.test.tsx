import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProductionForm } from '../ProductionForm';

describe('ProductionForm', () => {
  const baseProps = {
    profile: { display_name: 'Fernando', role: 'master' as const },
    isAdmin: true,
    todayStr: '2026-11-15',
    currentMonth: '2026-11',
    mobileHidden: false,
    editRequest: null,
    onCancelEdit: vi.fn(),
    onSaveProduction: vi.fn(async () => ({ ok: true })),
    onSavedSuccess: vi.fn(),
    onNotify: vi.fn(),
  };

  it('computes total pieces dynamically and applies M.LIVRE / CAIXA presets in 1 click', () => {
    render(<ProductionForm {...baseProps} />);

    const pacoteBtn = screen.getByRole('radio', { name: 'PACOTE' });
    const mlivreBtn = screen.getByRole('radio', { name: 'M.LIVRE' });
    const caixaBtn = screen.getByRole('radio', { name: 'CAIXA' });
    const gauge38Btn = screen.getByRole('radio', { name: '3,8' });
    const gauge42Btn = screen.getByRole('radio', { name: '4,2' });
    const piecesInput = screen.getByLabelText(
      'QUANTIDADE DE ESTRIBOS'
    ) as HTMLInputElement;
    const unitsInput = screen.getByLabelText(
      'QUANTIDADE DE PACOTES'
    ) as HTMLInputElement;

    // Initial state: PACOTE / 3,8
    expect(pacoteBtn.getAttribute('aria-checked')).toBe('true');
    expect(gauge38Btn.getAttribute('aria-checked')).toBe('true');

    fireEvent.change(piecesInput, { target: { value: '50' } });
    fireEvent.change(unitsInput, { target: { value: '4' } });
    expect(screen.getByLabelText('TOTAL').textContent).toContain('200');

    // Direct 1-click selection of M.LIVRE sets gauge 4,2 and clears pieces
    fireEvent.click(mlivreBtn);
    expect(mlivreBtn.getAttribute('aria-checked')).toBe('true');
    expect(gauge42Btn.getAttribute('aria-checked')).toBe('true');
    expect(piecesInput.value).toBe('');

    // Direct 1-click selection of CAIXA sets gauge 4,2 and pieces 250
    fireEvent.click(caixaBtn);
    expect(caixaBtn.getAttribute('aria-checked')).toBe('true');
    expect(gauge42Btn.getAttribute('aria-checked')).toBe('true');
    expect(piecesInput.value).toBe('250');

    // Direct 1-click return to PACOTE restores prior gauge 3,8 and pieces 50
    fireEvent.click(pacoteBtn);
    expect(pacoteBtn.getAttribute('aria-checked')).toBe('true');
    expect(gauge38Btn.getAttribute('aria-checked')).toBe('true');
    expect(piecesInput.value).toBe('50');
  });

  it('allows direct 1-click operator selection when admin', () => {
    render(<ProductionForm {...baseProps} />);

    const fernandoBtn = screen.getByRole('radio', { name: 'Fernando' });
    const angeloBtn = screen.getByRole('radio', { name: 'Angelo' });
    expect(fernandoBtn.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(angeloBtn);
    expect(angeloBtn.getAttribute('aria-checked')).toBe('true');
    expect(fernandoBtn.getAttribute('aria-checked')).toBe('false');
  });

  it('highlights missing required fields instead of opening confirm modal', () => {
    const onNotify = vi.fn();
    render(<ProductionForm {...baseProps} onNotify={onNotify} />);

    fireEvent.click(screen.getByRole('button', { name: 'Salvar produção' }));

    expect(onNotify).toHaveBeenCalledTimes(1);
    const measureInput = screen.getByLabelText('ESTRIBO');
    expect(measureInput.getAttribute('aria-invalid')).toBe('true');
  });
});
