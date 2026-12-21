import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CoilRow } from '../../types';
import { CoilsPanel } from '../CoilsPanel';

const SAMPLE_COILS: CoilRow[] = [
  {
    id: 'c1',
    machine_number: 1,
    installed_on: '2026-11-15',
    finished_on: null,
    is_finalized: false,
    gauge: '4,2',
    manufacturer: 'Gerdau',
    invoice_number: '1001',
    invoice_series: '1',
    weight_kg: 1200,
    weight_source: 'ETIQUETA',
    weight_label_kg: 1200,
    weight_scale_kg: null,
    created_at: '2026-11-15T08:00:00Z',
  },
  {
    id: 'c2',
    machine_number: 3,
    installed_on: '2026-11-10',
    finished_on: '2026-11-14',
    is_finalized: true,
    gauge: '5,0',
    manufacturer: 'Belgo',
    invoice_number: '998',
    invoice_series: '1',
    weight_kg: 1100,
    weight_source: 'BALANCA',
    weight_label_kg: null,
    weight_scale_kg: 1100,
    created_at: '2026-11-10T08:00:00Z',
  },
];

describe('CoilsPanel', () => {
  it('displays active coil status for Machines 1-5 and filters coils by status', () => {
    render(
      <CoilsPanel
        canSeeCoils
        coilRows={SAMPLE_COILS}
        machineStatuses={[1, 2, 3, 4, 5].map((machine_number) => ({
          machine_number,
          is_active: true,
        }))}
        machineStatusError=""
        onUpdateMachineStatus={vi.fn(async () => true)}
        coilsError=""
        coilsLoaded
        coilsLoading={false}
        currentMonth="2026-11"
        isAdmin
        todayStr="2026-11-15"
        visible
        onNotify={vi.fn()}
        onSaveCoil={vi.fn(async () => true)}
        onUpdateCoil={vi.fn(async () => true)}
      />
    );

    const statusGrid = screen.getByLabelText('Bobinas em uso por máquina');
    expect(within(statusGrid).getByText('Máquina 1')).toBeTruthy();
    expect(within(statusGrid).getByText('4,2 mm')).toBeTruthy();
    expect(within(statusGrid).getByText('Gerdau')).toBeTruthy();
    expect(within(statusGrid).getByText('Máquina 2')).toBeTruthy();
    expect(within(statusGrid).getAllByText('Sem bobina em uso')).toHaveLength(4);

    // The complete machine card opens the material-change screen.
    fireEvent.click(
      within(statusGrid).getByRole('button', {
        name: /Máquina 1, em funcionamento, em uso/,
      })
    );
    expect(
      screen.getByRole('heading', { name: /Máquina 1 · trocar material/ })
    ).toBeTruthy();
    expect(
      screen.queryByRole('combobox', { name: /Material que vai entrar/ })
    ).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: /Selecione um material cadastrado/ })
    );
    expect(
      screen.getByRole('listbox', { name: 'Material que vai entrar' })
    ).toBeTruthy();
    expect(screen.getByText('Não há material livre cadastrado.')).toBeTruthy();
    expect(screen.getByText('Não, vou trocar antes de acabar')).toBeTruthy();
    expect(screen.getByLabelText('Sim, acabou')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

    // The dated list stays hidden until the user chooses to view it.
    expect(document.querySelector('.operator-toggle')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver lista por data' }));
    expect(document.querySelector('.operator-toggle')?.textContent).toContain(
      '15/11/2026'
    );
    fireEvent.click(screen.getByRole('button', { name: 'Ocultar lista por data' }));
    expect(document.querySelector('.operator-toggle')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver lista por data' }));

    // Filter to active ("Em uso")
    const filterGroup = screen.getByRole('group', {
      name: 'Filtrar bobinas por status',
    });
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Em uso' }));
    expect(document.querySelector('.operator-toggle')?.textContent).toContain(
      '15/11/2026'
    );
    expect(document.querySelector('.operator-toggle')?.textContent).not.toContain(
      '10/11/2026'
    );

    // Filter to finished ("Finalizadas")
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Finalizadas' }));
    expect(document.querySelector('.operator-toggle')?.textContent).toContain(
      '14/11/2026'
    );
    expect(document.querySelector('.operator-toggle')?.textContent).not.toContain(
      '15/11/2026'
    );
  });
});
