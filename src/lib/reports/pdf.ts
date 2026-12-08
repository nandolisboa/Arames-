import type { jsPDF } from 'jspdf';
import { ARAMES_LOGO_DATA_URL } from '../../assets/logo';
import {
  MESSAGES,
  coilReferenceDate,
  fmtDate,
  fmtKg,
  fmtMonthYear,
  fmtTimeFromIso,
  rowDate,
  today,
} from '../../constants';
import type { CoilRow, ProductionRow } from '../../types';
import { formatCoilWeightsForReport } from '../coilWeights';
import {
  formatWeightSourceLabel,
  getCoilsMonthlyReportSummary,
  getProductionReportSummary,
} from './summary';
import {
  COILS_MONTHLY_DAY_COLUMNS,
  COILS_REPORT_COLUMNS,
  PRODUCTION_REPORT_COLUMNS,
  type CoilsDayGroup,
  type PdfPreviewData,
  type PrintOperatorFilter,
  type ProductionReportOptions,
} from './types';

function addCompanyLogo(doc: jsPDF): void {
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.addImage(
      ARAMES_LOGO_DATA_URL,
      'PNG',
      doc.internal.pageSize.getWidth() - 55,
      4,
      50,
      7.14,
      'arames-brasil-logo',
      'FAST'
    );
  }
}

async function buildProductionPDFDoc(
  rows: ProductionRow[],
  operatorFilter: PrintOperatorFilter = 'all',
  filterNote?: string,
  options?: ProductionReportOptions
): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf');
  const { targetRows, groups, grandTotal, totalLabel, title } =
    getProductionReportSummary(rows, operatorFilter, options);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const margin = 5;
  const pageW = 210;
  const pageH = 297;
  let y = 0;

  const metaLine = filterNote
    ? `Emitido em ${fmtDate(today())} • ${filterNote}`
    : `Emitido em ${fmtDate(today())}`;

  const pageTop = () => {
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(title, margin, 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text(metaLine, margin, 15);
    doc.setDrawColor(100, 100, 100);
    doc.setLineWidth(0.15);
    doc.line(margin, 17, pageW - margin, 17);
    y = 19;
  };

  const tableHead = () => {
    const h = 10;
    let x = margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(0, 0, 0);
    doc.setDrawColor(120, 120, 120);
    doc.setLineWidth(0.12);
    for (const col of PRODUCTION_REPORT_COLUMNS) {
      doc.rect(x, y, col.pdfWidth, h);
      const label = doc.splitTextToSize(col.label, col.pdfWidth - 2);
      doc.text(label, x + 1, y + 3.5, { lineHeightFactor: 1.1 });
      x += col.pdfWidth;
    }
    y += h;
  };

  const operatorHeader = (operator: string, continuation = false) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(`${operator}${continuation ? ' (continuação)' : ''}`, margin, y + 3);
    y += 5;
    tableHead();
  };

  const nextPage = (operator?: string) => {
    doc.addPage('a4', 'portrait');
    pageTop();
    if (operator) operatorHeader(operator, true);
  };

  pageTop();
  if (!targetRows.length) {
    doc.setFontSize(9);
    doc.text(MESSAGES.reportNoRows, margin, y + 6);
  } else {
    for (const [groupIndex, group] of groups.entries()) {
      if (groupIndex > 0) nextPage();
      operatorHeader(group.operator);

      for (const [index, row] of group.rows.entries()) {
        const values = [
          fmtDate(rowDate(row.production_date)),
          `${String(row.gauge)} mm`,
          String(row.measure || ''),
          String(row.package_type),
          Number(row.pieces_per_unit).toLocaleString('pt-BR'),
          Number(row.units).toLocaleString('pt-BR'),
          Number(row.total_pieces).toLocaleString('pt-BR'),
        ];
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.4);
        const cells = values.map((v, i) => {
          const col = PRODUCTION_REPORT_COLUMNS[i];
          return doc.splitTextToSize(v, (col?.pdfWidth ?? 20) - 2) as string[];
        });
        const lineCount = Math.max(...cells.map((cell) => cell.length));
        const rowHeight = Math.max(7.55, lineCount * 3.1 + 2);
        const lastOfGroup = index === group.rows.length - 1;
        const lastGroup = groupIndex === groups.length - 1;
        const footer = lastOfGroup
          ? (groups.length > 1 ? 8 : 0) + (lastGroup ? 8 : 0)
          : 0;
        if (y + rowHeight + footer > pageH - margin) nextPage(group.operator);
        let x = margin;
        doc.setDrawColor(160, 160, 160);
        doc.setLineWidth(0.1);
        for (let i = 0; i < PRODUCTION_REPORT_COLUMNS.length; i++) {
          const col = PRODUCTION_REPORT_COLUMNS[i];
          const cellText = cells[i] ?? [];
          if (!col) continue;
          doc.rect(x, y, col.pdfWidth, rowHeight);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.4);
          doc.setTextColor(0, 0, 0);
          if (col.align === 'right') {
            doc.text(cellText, x + col.pdfWidth - 1, y + 4.8, {
              align: 'right',
              lineHeightFactor: 1.1,
            });
          } else {
            doc.text(cellText, x + 1, y + 4.8, { lineHeightFactor: 1.1 });
          }
          x += col.pdfWidth;
        }
        y += rowHeight;
      }

      if (groups.length > 1) {
        if (y + 8 > pageH - margin) nextPage();
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.text(
          `Subtotal ${group.operator}: ${group.subtotal.toLocaleString('pt-BR')} peças`,
          pageW - margin,
          y + 4.5,
          { align: 'right' }
        );
        y += 8;
      }
    }

    if (y + 8 > pageH - margin) nextPage();
    doc.setDrawColor(0, 0, 0);
    doc.line(margin, y, pageW - margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(
      `${totalLabel}: ${grandTotal.toLocaleString('pt-BR')} peças`,
      pageW - margin,
      y + 5,
      { align: 'right' }
    );
  }
  addCompanyLogo(doc);
  return doc;
}

export async function createProductionPdfPreview(
  rows: ProductionRow[],
  onNotify: (msg: string) => void,
  operatorFilter: PrintOperatorFilter = 'all',
  filterNote?: string,
  options?: ProductionReportOptions
): Promise<PdfPreviewData | null> {
  try {
    const { targetRows, title, filename } = getProductionReportSummary(
      rows,
      operatorFilter,
      options
    );
    const doc = await buildProductionPDFDoc(
      targetRows,
      operatorFilter,
      filterNote,
      options
    );
    return {
      type: 'production',
      title,
      issuedAt: fmtDate(today()),
      filterNote,
      filename,
      doc,
      downloadSuccessMessage: MESSAGES.pdfProductionOk,
      operatorFilter,
      productionRows: targetRows,
    };
  } catch (e) {
    console.error(e);
    onNotify('Não foi possível gerar o PDF da produção. Tente novamente.');
    return null;
  }
}

async function buildCoilsPDFDoc(
  coilRows: CoilRow[],
  filterNote?: string
): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  const margin = 14;
  const pageH = 210;
  let y = 0;

  const metaLine = filterNote
    ? `Emitido em ${fmtDate(today())} • ${filterNote}`
    : `Emitido em ${fmtDate(today())}`;

  const pageTop = () => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(MESSAGES.coilsTitle, margin, 15);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(metaLine, margin, 21);
    y = 28;
  };

  const header = () => {
    let x = margin;
    const h = 9;
    doc.setDrawColor(195, 202, 208);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    for (const c of COILS_REPORT_COLUMNS) {
      doc.text(c.label, x + 2, y + 6);
      x += c.pdfWidth;
    }
    doc.line(margin, y + h, 283, y + h);
    y += h;
  };

  const nextPage = () => {
    doc.addPage('a4', 'landscape');
    pageTop();
    header();
  };

  pageTop();
  header();

  const rows = coilRows.length
    ? coilRows.map((c) => [
        fmtDate(coilReferenceDate(c)) || '—',
        `${String(c.gauge)} mm`,
        String(c.manufacturer || ''),
        String(c.invoice_number || ''),
        String(c.invoice_series || ''),
        formatCoilWeightsForReport(c),
        formatWeightSourceLabel(c.weight_source),
      ])
    : [['', '', '', '', '', '', 'Nenhuma bobina cadastrada']];

  for (const row of rows) {
    const cells = row.map((v, i) => {
      const col = COILS_REPORT_COLUMNS[i];
      return doc.splitTextToSize(String(v), (col?.pdfWidth ?? 30) - 4) as string[];
    });
    let lines = 1;
    for (const c of cells) lines = Math.max(lines, c.length);
    const h = Math.max(9, lines * 4.5 + 3);
    if (y + h > pageH - 13) nextPage();
    let x = margin;
    for (let i = 0; i < COILS_REPORT_COLUMNS.length; i++) {
      const col = COILS_REPORT_COLUMNS[i];
      const cellText = cells[i] ?? [];
      if (!col) continue;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(cellText, x + 2, y + 5.8);
      x += col.pdfWidth;
    }
    doc.setDrawColor(230, 233, 236);
    doc.line(14, y + h, 283, y + h);
    y += h;
  }

  addCompanyLogo(doc);
  return doc;
}

async function buildCoilsMonthlyPDFDoc(
  coilRows: CoilRow[],
  month: string
): Promise<jsPDF> {
  const { jsPDF } = await import('jspdf');
  const summary = getCoilsMonthlyReportSummary(coilRows, month);
  const monthLabel = fmtMonthYear(month);
  const title = `${MESSAGES.coilsMonthlyTitle} — ${monthLabel}`;

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  const margin = 14;
  const pageW = 297;
  const pageH = 210;
  let y = 0;

  const pageTop = () => {
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text(title, margin, 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Emitido em ${fmtDate(today())}`, margin, 20);
    doc.setDrawColor(180, 185, 192);
    doc.setLineWidth(0.2);
    doc.line(margin, 23, pageW - margin, 23);
    y = 28;
  };

  const dayTableHead = () => {
    let x = margin;
    const h = 8;
    doc.setDrawColor(195, 202, 208);
    doc.setTextColor(0, 0, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    for (const c of COILS_MONTHLY_DAY_COLUMNS) {
      doc.text(c.label, x + 2, y + 5.5);
      x += c.pdfWidth;
    }
    doc.line(margin, y + h, pageW - margin, y + h);
    y += h;
  };

  const drawDayBanner = (day: CoilsDayGroup, continuation = false) => {
    const label = day.date === 'Sem data' ? 'Sem data' : fmtDate(day.date);
    const suffix = continuation ? ' (continuação)' : '';
    const countLabel = `${day.count} ${day.count === 1 ? 'bobina' : 'bobinas'}`;
    doc.setFillColor(244, 246, 248);
    doc.rect(margin, y, pageW - margin * 2, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(17, 24, 39);
    doc.text(`${label}${suffix}`, margin + 2, y + 4.8);
    doc.text(
      `${countLabel} • ${fmtKg(day.totalWeightKg)}`,
      pageW - margin - 2,
      y + 4.8,
      { align: 'right' }
    );
    y += 8;
    dayTableHead();
  };

  const nextPage = (day?: CoilsDayGroup) => {
    doc.addPage('a4', 'landscape');
    pageTop();
    if (day) drawDayBanner(day, true);
  };

  pageTop();

  if (!summary.totalCount) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text('Nenhuma bobina cadastrada neste mês.', margin, y + 6);
    addCompanyLogo(doc);
    return doc;
  }

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(215, 220, 227);
  doc.rect(margin, y, pageW - margin * 2, 10, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(
    `Total no mês: ${summary.totalCount} ${summary.totalCount === 1 ? 'bobina' : 'bobinas'}`,
    margin + 4,
    y + 6.5
  );
  doc.text(
    `Peso total cadastrado: ${fmtKg(summary.totalWeightKg)}`,
    pageW - margin - 4,
    y + 6.5,
    { align: 'right' }
  );
  y += 14;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('Resumo por bitola', margin, y + 3);
  y += 5;

  const [col0, col1] = [45, 45];
  doc.setFontSize(8.5);
  doc.setDrawColor(195, 202, 208);
  doc.text('Bitola', margin + 2, y + 5);
  doc.text('Qtd. bobinas', margin + col0 + 2, y + 5);
  doc.text('Peso total', margin + col0 + col1 + 2, y + 5);
  doc.line(margin, y + 7, margin + 155, y + 7);
  y += 7;

  for (const g of summary.byGauge) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`${g.gauge} mm`, margin + 2, y + 5);
    doc.text(String(g.count), margin + col0 + 2, y + 5);
    doc.text(fmtKg(g.totalWeightKg), margin + col0 + col1 + 2, y + 5);
    doc.setDrawColor(230, 233, 236);
    doc.line(margin, y + 7, margin + 155, y + 7);
    y += 7;
  }
  y += 7;

  for (const day of summary.byDay) {
    if (y + 26 > pageH - 12) nextPage();
    drawDayBanner(day);

    for (const c of day.rows) {
      const row = [
        fmtTimeFromIso(c.created_at) || '—',
        `${String(c.gauge)} mm`,
        String(c.manufacturer || ''),
        String(c.invoice_number || ''),
        String(c.invoice_series || ''),
        formatCoilWeightsForReport(c),
        formatWeightSourceLabel(c.weight_source),
      ];
      const cells = row.map((v, i) => {
        const col = COILS_MONTHLY_DAY_COLUMNS[i];
        return doc.splitTextToSize(String(v), (col?.pdfWidth ?? 30) - 4) as string[];
      });
      const lines = Math.max(1, ...cells.map((cell) => cell.length));
      const h = Math.max(8, lines * 4.2 + 2.5);
      if (y + h > pageH - 12) nextPage(day);
      let x = margin;
      for (let i = 0; i < COILS_MONTHLY_DAY_COLUMNS.length; i++) {
        const col = COILS_MONTHLY_DAY_COLUMNS[i];
        const cellText = cells[i] ?? [];
        if (!col) continue;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(0, 0, 0);
        doc.text(cellText, x + 2, y + 5.2);
        x += col.pdfWidth;
      }
      doc.setDrawColor(230, 233, 236);
      doc.line(margin, y + h, pageW - margin, y + h);
      y += h;
    }
    y += 5;
  }

  addCompanyLogo(doc);
  return doc;
}

export async function downloadCoilsPDF(
  coilRows: CoilRow[],
  onNotify: (msg: string) => void,
  filterNote?: string
): Promise<void> {
  try {
    const doc = await buildCoilsPDFDoc(coilRows, filterNote);
    doc.save('relatorio_bobinas.pdf');
    onNotify(MESSAGES.pdfCoilsOk);
  } catch (e) {
    console.error(e);
    onNotify('Não foi possível gerar o PDF das bobinas. Tente novamente.');
  }
}

export async function createCoilsPdfPreview(
  coilRows: CoilRow[],
  onNotify: (msg: string) => void,
  filterNote?: string
): Promise<PdfPreviewData | null> {
  try {
    const doc = await buildCoilsPDFDoc(coilRows, filterNote);
    return {
      type: 'coils',
      title: MESSAGES.coilsTitle,
      issuedAt: fmtDate(today()),
      filterNote,
      filename: 'relatorio_bobinas.pdf',
      doc,
      downloadSuccessMessage: MESSAGES.pdfCoilsOk,
      coilRows,
    };
  } catch (e) {
    console.error(e);
    onNotify('Não foi possível gerar o PDF das bobinas. Tente novamente.');
    return null;
  }
}

export async function createCoilsMonthlyPdfPreview(
  coilRows: CoilRow[],
  month: string,
  availableMonths: string[],
  onNotify: (msg: string) => void
): Promise<PdfPreviewData | null> {
  try {
    const doc = await buildCoilsMonthlyPDFDoc(coilRows, month);
    const monthLabel = fmtMonthYear(month);
    return {
      type: 'coils-monthly',
      title: `${MESSAGES.coilsMonthlyTitle} — ${monthLabel}`,
      issuedAt: fmtDate(today()),
      filename: `relatorio_mensal_bobinas_${month}.pdf`,
      doc,
      downloadSuccessMessage: MESSAGES.pdfCoilsMonthlyOk,
      monthFilter: month,
      availableMonths,
      coilRows,
    };
  } catch (e) {
    console.error(e);
    onNotify('Não foi possível gerar o relatório mensal das bobinas. Tente novamente.');
    return null;
  }
}
