import { MESSAGES, OPERATORS, fmtDate, rowDate } from '../../constants';
import type { ProductionRow } from '../../types';
import type { ExcelExportOptions } from './types';

/** Export the currently filtered production rows as a workbook grouped by operator. */
export async function exportProductionExcel(
  rows: ProductionRow[],
  options: ExcelExportOptions,
  onNotify: (msg: string) => void
): Promise<void> {
  const { dateFilter, month, monthLabel, operatorFilter = 'all' } = options;
  const period = dateFilter === 'today' ? 'Hoje' : monthLabel;
  const targetOperators = operatorFilter === 'all' ? OPERATORS : [operatorFilter];

  const groups = targetOperators.map((operator) => ({
    operator,
    rows: rows.filter((row) => row.operator === operator),
  }));

  const headers = [
    'Data',
    'Bitola mm',
    'Medida do estribo',
    'Pacote',
    'Peças por pacote',
    'Pacotes',
    'Total peças',
  ];
  const blockWidth = 8;
  const maxRows = Math.max(0, ...groups.map((group) => group.rows.length));
  const subtotalRow = 4 + maxRows;
  const grandTotalRow = subtotalRow + 1;
  const sheet: (string | number)[][] = [];

  sheet[0] = ['RELATÓRIO DE PRODUÇÃO POR OPERADOR'];
  sheet[1] = ['Período', period];

  groups.forEach((group, index) => {
    const start = index * blockWidth;
    const headerRow = (sheet[2] ??= []);
    headerRow[start] = 'OPERADOR';
    headerRow[start + 1] = group.operator;
    const labelsRow = (sheet[3] ??= []);
    headers.forEach((header, col) => {
      labelsRow[start + col] = header;
    });
    group.rows.forEach((row, indexInGroup) => {
      const values: (string | number)[] = [
        fmtDate(rowDate(row.production_date)),
        row.gauge,
        row.measure,
        row.package_type,
        Number(row.pieces_per_unit),
        Number(row.units),
        Number(row.total_pieces),
      ];
      const targetRow = (sheet[4 + indexInGroup] ??= []);
      values.forEach((value, col) => {
        targetRow[start + col] = value;
      });
    });
    const subtotalTarget = (sheet[subtotalRow] ??= []);
    subtotalTarget[start] = `SUBTOTAL ${group.operator}`;
    subtotalTarget[start + 6] = group.rows.reduce(
      (sum, row) => sum + Number(row.total_pieces || 0),
      0
    );
  });

  const totalTarget = (sheet[grandTotalRow] ??= []);
  totalTarget[0] = 'TOTAL GERAL';
  totalTarget[6] = groups.reduce(
    (sum, group) =>
      sum +
      group.rows.reduce((subtotal, row) => subtotal + Number(row.total_pieces || 0), 0),
    0
  );

  try {
    const XLSX = await import('xlsx');
    const worksheet = XLSX.utils.aoa_to_sheet(sheet);
    worksheet['!cols'] = groups.flatMap(() => [
      { wch: 13 },
      { wch: 12 },
      { wch: 22 },
      { wch: 15 },
      { wch: 17 },
      { wch: 12 },
      { wch: 14 },
      { wch: 3 },
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Produção');
    const opSuffix =
      operatorFilter === 'all' ? '' : `_${operatorFilter.toLocaleLowerCase('pt-BR')}`;
    const filename = `relatorio_producao_${month}${opSuffix}.xlsx`;
    XLSX.writeFile(workbook, filename);
    onNotify(MESSAGES.xlsxOk);
  } catch (e) {
    console.error(e);
    onNotify('Não foi possível exportar o arquivo Excel. Tente novamente.');
  }
}
