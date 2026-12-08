import type { jsPDF } from 'jspdf';
import type { CoilRow, OperatorName, ProductionRow } from '../../types';

export type PrintOperatorFilter = 'all' | OperatorName;

export interface ExcelExportOptions {
  dateFilter: 'month' | 'today';
  month: string;
  monthLabel: string;
  operatorFilter?: PrintOperatorFilter;
}

export interface PdfPreviewData {
  type: 'production' | 'coils' | 'coils-monthly';
  title: string;
  issuedAt: string;
  filterNote?: string;
  filename: string;
  doc: jsPDF;
  downloadSuccessMessage: string;
  operatorFilter?: PrintOperatorFilter;
  monthFilter?: string;
  availableMonths?: string[];
  productionRows?: ProductionRow[];
  coilRows?: CoilRow[];
}

export interface ProductionReportColumn {
  label: string;
  pdfWidth: number;
  htmlWidthPct: number;
  align: 'left' | 'right';
}

export const PRODUCTION_REPORT_COLUMNS: readonly ProductionReportColumn[] = [
  { label: 'Data', pdfWidth: 26, htmlWidthPct: 13, align: 'left' },
  { label: 'Bitola', pdfWidth: 18, htmlWidthPct: 9, align: 'left' },
  { label: 'Medida do estribo', pdfWidth: 43, htmlWidthPct: 21.5, align: 'left' },
  { label: 'Pacote', pdfWidth: 23, htmlWidthPct: 11.5, align: 'left' },
  { label: 'Qtd de peças', pdfWidth: 29, htmlWidthPct: 14.5, align: 'right' },
  { label: 'Qtd de pacotes', pdfWidth: 39, htmlWidthPct: 19.5, align: 'right' },
  { label: 'Total', pdfWidth: 22, htmlWidthPct: 11, align: 'right' },
];

export interface CoilsReportColumn {
  label: string;
  pdfWidth: number;
  align: 'left' | 'right';
}

export const COILS_REPORT_COLUMNS: readonly CoilsReportColumn[] = [
  { label: 'Data', pdfWidth: 27, align: 'left' },
  { label: 'Bobina (mm)', pdfWidth: 24, align: 'left' },
  { label: 'Fabricante', pdfWidth: 64, align: 'left' },
  { label: 'Nº da NF', pdfWidth: 50, align: 'left' },
  { label: 'Série', pdfWidth: 16, align: 'left' },
  { label: 'Peso (kg)', pdfWidth: 46, align: 'right' },
  { label: 'Origem do peso', pdfWidth: 42, align: 'left' },
];

export const COILS_MONTHLY_DAY_COLUMNS: readonly CoilsReportColumn[] = [
  { label: 'Hora', pdfWidth: 22, align: 'left' },
  { label: 'Bobina (mm)', pdfWidth: 24, align: 'left' },
  { label: 'Fabricante', pdfWidth: 66, align: 'left' },
  { label: 'Nº da NF', pdfWidth: 53, align: 'left' },
  { label: 'Série', pdfWidth: 16, align: 'left' },
  { label: 'Peso (kg)', pdfWidth: 46, align: 'right' },
  { label: 'Origem do peso', pdfWidth: 42, align: 'left' },
];

export interface ProductionReportGroup {
  operator: OperatorName;
  rows: ProductionRow[];
  subtotal: number;
}

export interface CoilsGaugeSummary {
  gauge: string;
  count: number;
  totalWeightKg: number;
}

export interface CoilsDayGroup {
  date: string;
  count: number;
  totalWeightKg: number;
  rows: CoilRow[];
}

export interface ProductionReportOptions {
  titleBase?: string;
  filenamePrefix?: string;
}
