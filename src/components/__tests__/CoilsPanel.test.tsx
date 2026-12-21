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

    // Lista corrida em sequência, sem agrupar por dia e sem botão de data.
    expect(document.querySelector('.operator-toggle')).toBeNull();
    expect(screen.queryByRole('button', { name: /lista por data/ })).toBeNull();
    // Verify the list independently from the persistent machine status cards.
    const records = document.getElementById('coilsRecords');
    expect(records).not.toBeNull();
    const list = within(records!);
    expect(list.getAllByText(/15\/11\/2026/).length).toBeGreaterThan(0);
    expect(list.queryByText(/14\/11\/2026/)).toBeNull();

    // Filter to active ("Em uso")
    const filterGroup = screen.getByRole('group', {
      name: 'Filtrar bobinas por status',
    });
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Em uso' }));
    expect(list.getAllByText(/15\/11\/2026/).length).toBeGreaterThan(0);

    // Filter to finished ("Finalizadas"): mostra colocada e quando acabou.
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Finalizadas' }));
    expect(list.getAllByText(/10\/11\/2026/).length).toBeGreaterThan(0);
    expect(list.getAllByText(/14\/11\/2026/).length).toBeGreaterThan(0);
    expect(list.queryByText(/15\/11\/2026/)).toBeNull();
  });
});
