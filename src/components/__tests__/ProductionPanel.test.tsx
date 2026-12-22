import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_GOALS } from '../../constants';
import type { ProductionRow } from '../../types';
import { ProductionPanel } from '../ProductionPanel';

const SAMPLE_ROWS: ProductionRow[] = [
  {
    id: '1',
    production_date: '2026-11-15',
    operator: 'Fernando',
    gauge: '3,8',
    measure: '10x20',
    package_type: 'PACOTE',
    pieces_per_unit: 100,
    units: 3,
    total_pieces: 300,
    created_at: '2026-11-15T10:00:00Z',
  },
  {
    id: '2',
    production_date: '2026-11-14',
    operator: 'Fernando',
    gauge: '4,2',
    measure: '15x25',
    package_type: 'CAIXA',
    pieces_per_unit: 250,
    units: 2,
    total_pieces: 500,
    created_at: '2026-11-14T10:00:00Z',
  },
];

describe('ProductionPanel', () => {
  it('shows Today, Month totals, goal progress and expands day group by default', () => {
    const { container } = render(
      <ProductionPanel
        allRows={SAMPLE_ROWS}
        currentMonth="2026-11"
        goalTargets={DEFAULT_GOALS}
        isAdmin={false}
        loadError=""
        loadingRows={false}
        onlineOperators={new Set(['Fernando'])}
        profile={{ display_name: 'Fernando', role: 'operator' }}
        readAll={false}
        todayStr="2026-11-15"
        visible
        onDeleteProduction={vi.fn(async () => {})}
        onNotify={vi.fn()}
        onRetryLoad={vi.fn()}
        onLoadHistory={vi.fn()}
        historyLoading={false}
        historyLoadError=""
        onSaveProduction={vi.fn(async () => ({ ok: true }))}
      />
    );

    const summaryStrip = container.querySelector(
      '.production-grand-total'
    ) as HTMLElement;
    expect(summaryStrip).toBeTruthy();
    expect(within(summaryStrip).getByText('Hoje')).toBeTruthy();
    expect(within(summaryStrip).getByText('300 peças')).toBeTruthy();
    expect(within(summaryStrip).getByText('800 peças')).toBeTruthy();
    expect(within(summaryStrip).getByText('Meta do mês')).toBeTruthy();
    expect(within(summaryStrip).getByText('1% (800 / 100.000)')).toBeTruthy();

    const toggles = screen.getAllByRole('button', { name: /15\/11\/2026/ });
    const toggle = toggles.at(-1);
    expect(toggle).toBeDefined();
    expect(toggle?.getAttribute('aria-expanded')).toBe('true');
  });

  it('shows selected day productions with daily total', () => {
    const onLoadHistory = vi.fn();
    render(
      <ProductionPanel
        allRows={SAMPLE_ROWS}
        currentMonth="2026-11"
        goalTargets={DEFAULT_GOALS}
        isAdmin={false}
        loadError=""
        loadingRows={false}
        onlineOperators={new Set()}
        profile={{ display_name: 'Fernando', role: 'operator' }}
        readAll={false}
        todayStr="2026-11-15"
        visible
        onDeleteProduction={vi.fn(async () => {})}
        onNotify={vi.fn()}
        onRetryLoad={vi.fn()}
        onLoadHistory={onLoadHistory}
        historyLoading={false}
        historyLoadError=""
        onSaveProduction={vi.fn(async () => ({ ok: true }))}
      />
    );
    fireEvent.click(
      screen.getByRole('button', {
        name: 'Ver produção do dia: Selecione a data. Abrir calendário',
      })
    );
    fireEvent.click(screen.getByRole('gridcell', { name: '14 novembro 2026' }));
    expect(screen.getByText('Produção de 14/11/2026')).toBeTruthy();
    expect(screen.getByText('500 peças no total')).toBeTruthy();
    const dayToggles = screen.getAllByRole('button', { name: /14\/11\/2026/ });
    expect(dayToggles.some((b) => b.textContent?.includes('500 peças'))).toBe(true);
  });

  it('does not show Repetir; Alterar/Apagar remain for admin', () => {
    const { container } = render(
      <ProductionPanel
        allRows={SAMPLE_ROWS}
        currentMonth="2026-11"
        goalTargets={DEFAULT_GOALS}
        isAdmin
        loadError=""
        loadingRows={false}
        onlineOperators={new Set(['Fernando'])}
        profile={{ display_name: 'Fernando', role: 'master' }}
        readAll={false}
        todayStr="2026-11-15"
        visible
        onDeleteProduction={vi.fn(async () => {})}
        onNotify={vi.fn()}
        onRetryLoad={vi.fn()}
        onLoadHistory={vi.fn()}
        historyLoading={false}
        historyLoadError=""
        onSaveProduction={vi.fn(async () => ({ ok: true }))}
      />
    );
    expect(screen.queryAllByRole('button', { name: 'Repetir' })).toHaveLength(0);
    expect(container.textContent).not.toContain('Repetir');
    // Admin actions still present (desktop table and/or mobile cards)
    expect(screen.getAllByRole('button', { name: 'Alterar' }).length).toBeGreaterThan(
      0
    );
    expect(screen.getAllByRole('button', { name: 'Apagar' }).length).toBeGreaterThan(0);
  });
});
