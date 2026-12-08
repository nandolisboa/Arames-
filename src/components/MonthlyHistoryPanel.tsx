import { CalendarCheck2, FileText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  GAUGES,
  MESSAGES,
  OPERATORS,
  coilReferenceDate,
  fmtDate,
  fmtMonthYear,
  gaugeTextClass,
  isGaugeType,
  localDateFromIso,
  nextMonthFirstDay,
  rowDate,
} from '../constants';
import { formatCoilWeights } from '../lib/coilWeights';
import {
  createProductionPdfPreview,
  type PdfPreviewData,
  type PrintOperatorFilter,
} from '../lib/reports';
import { filterCoilsBySearch, filterProductionRowsBySearch } from '../lib/search';
import type {
  AppProfile,
  CoilRow,
  GoalTargets,
  OperatorName,
  ProductionRow,
} from '../types';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { ProductionRecordsList } from './ProductionRecordsList';

interface MonthlyHistoryPanelProps {
  visible: boolean;
  allRows: ProductionRow[];
  coilRows: CoilRow[];
  showCoils: boolean;
  profile: AppProfile | null;
  readAll: boolean;
  goalTargets: GoalTargets;
  currentMonth: string;
  loadingRows: boolean;
  loadError: string;
  onRetryLoad: () => void;
  onNotify: (msg: string) => void;
}

interface ClosedMonthGroup {
  month: string;
  label: string;
  closedOn: string;
  rows: ProductionRow[];
  coils: CoilRow[];
  totalCoilWeight: number;
  totalPieces: number;
  byOperator: Record<string, number>;
  byGauge: { gauge: string; pieces: number }[];
}

export function MonthlyHistoryPanel({
  visible,
  allRows,
  coilRows,
  showCoils,
  profile,
  readAll,
  goalTargets,
  currentMonth,
  loadingRows,
  loadError,
  onRetryLoad,
  onNotify,
}: MonthlyHistoryPanelProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [expandedMonthOps, setExpandedMonthOps] = useState<Record<string, boolean>>({});
  const [pages, setPages] = useState<Record<string, number>>({});
  const [printOperator, setPrintOperator] = useState<PrintOperatorFilter>('all');
  const [pdfContext, setPdfContext] = useState<{
    month: string;
    closedOn: string;
    rows: ProductionRow[];
    preview: PdfPreviewData;
  } | null>(null);

  const closedAllRows = useMemo(
    () =>
      allRows.filter((r) => {
        const ym = rowDate(r.production_date).slice(0, 7);
        return /^\d{4}-\d{2}$/.test(ym) && ym < currentMonth;
      }),
    [allRows, currentMonth]
  );

  const closedAllCoils = useMemo(
    () =>
      coilRows.filter((c) => {
        const ym = coilReferenceDate(c).slice(0, 7);
        return /^\d{4}-\d{2}$/.test(ym) && ym < currentMonth;
      }),
    [coilRows, currentMonth]
  );

  const availableClosedMonths = useMemo(() => {
    const set = new Set<string>();
    for (const r of closedAllRows) {
      set.add(rowDate(r.production_date).slice(0, 7));
    }
    if (showCoils) {
      for (const c of closedAllCoils) {
        set.add(coilReferenceDate(c).slice(0, 7));
      }
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [closedAllRows, closedAllCoils, showCoils]);

  const effectiveSelectedMonth =
    selectedMonth === 'all' || availableClosedMonths.includes(selectedMonth)
      ? selectedMonth
      : 'all';

  const filteredClosedRows = useMemo(() => {
    const byMonth =
      effectiveSelectedMonth === 'all'
        ? closedAllRows
        : closedAllRows.filter(
            (r) => rowDate(r.production_date).slice(0, 7) === effectiveSelectedMonth
          );

    return filterProductionRowsBySearch(byMonth, historySearch);
  }, [closedAllRows, effectiveSelectedMonth, historySearch]);

  const filteredClosedCoils = useMemo(() => {
    if (!showCoils) return [];
    const byMonth =
      effectiveSelectedMonth === 'all'
        ? closedAllCoils
        : closedAllCoils.filter(
            (c) => coilReferenceDate(c).slice(0, 7) === effectiveSelectedMonth
          );
    return filterCoilsBySearch(byMonth, historySearch);
  }, [closedAllCoils, effectiveSelectedMonth, historySearch, showCoils]);

  const monthGroups = useMemo<ClosedMonthGroup[]>(() => {
    const map = new Map<string, { rows: ProductionRow[]; coils: CoilRow[] }>();
    const ensure = (month: string) => {
      const found = map.get(month);
      if (found) return found;
      const created = { rows: [] as ProductionRow[], coils: [] as CoilRow[] };
      map.set(month, created);
      return created;
    };
    for (const r of filteredClosedRows) {
      ensure(rowDate(r.production_date).slice(0, 7)).rows.push(r);
    }
    for (const c of filteredClosedCoils) {
      ensure(coilReferenceDate(c).slice(0, 7)).coils.push(c);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([month, items]) => {
        const byOperator: Record<string, number> = {};
        const gaugeMap = new Map<string, number>();
        let totalPieces = 0;
        for (const r of items.rows) {
          const pcs = Number(r.total_pieces || 0);
          totalPieces += pcs;
          byOperator[r.operator] = (byOperator[r.operator] || 0) + pcs;
          const g = String(r.gauge || '');
          gaugeMap.set(g, (gaugeMap.get(g) || 0) + pcs);
        }
        const orderedGauges = [
          ...GAUGES.filter((g) => gaugeMap.has(g)),
          ...Array.from(gaugeMap.keys()).filter((g) => !isGaugeType(g)),
        ];
        return {
          month,
          label: fmtMonthYear(month),
          closedOn: nextMonthFirstDay(month),
          rows: items.rows,
          coils: items.coils,
          totalCoilWeight: items.coils.reduce(
            (sum, c) => sum + Number(c.weight_kg || 0),
            0
          ),
          totalPieces,
          byOperator,
          byGauge: orderedGauges.map((g) => ({
            gauge: g,
            pieces: gaugeMap.get(g) || 0,
          })),
        };
      });
  }, [filteredClosedRows, filteredClosedCoils]);

  if (!visible) return null;

  const opsToRender = readAll
    ? OPERATORS
    : profile?.display_name
      ? [profile.display_name]
      : [];

  const hasSearch = historySearch.trim().length > 0;

  const openMonthPdf = (
    group: ClosedMonthGroup,
    nextOp: PrintOperatorFilter = printOperator
  ) => {
    const filterParts = [`Mês de referência: ${group.label}`];
    if (hasSearch) filterParts.push(`Busca: "${historySearch.trim()}"`);

    void createProductionPdfPreview(
      group.rows,
      onNotify,
      readAll ? nextOp : 'all',
      filterParts.join(' • '),
      {
        titleBase: `${MESSAGES.monthlyClosingTitle} — ${group.label}`,
        filenamePrefix: `resumo_mensal_${group.month}`,
      }
    ).then((preview) => {
      if (preview) {
        setPdfContext({
          month: group.month,
          closedOn: group.closedOn,
          rows: group.rows,
          preview,
        });
      }
    });
  };

  return (
    <section className="card history-panel" id="historyPanel">
      <div className="sectionhead history-sectionhead">
        <div>
          <h2>Histórico mensal</h2>
          <p className="history-subtitle">
            Produção e bobinas dos meses anteriores a {fmtMonthYear(currentMonth)},
            agrupadas automaticamente pelos registros salvos.
          </p>
        </div>
        {availableClosedMonths.length > 0 && (
          <span className="history-count-badge">
            {availableClosedMonths.length}{' '}
            {availableClosedMonths.length === 1 ? 'mês anterior' : 'meses anteriores'}
          </span>
        )}
      </div>

      {availableClosedMonths.length > 0 && (
        <div className="production-filters-bar history-filters-bar">
          <div className="field coil-search-field search-input-wrap">
            <Search aria-hidden="true" className="search-icon" size={16} />
            <input
              aria-label="Pesquisar no histórico mensal"
              id="historySearch"
              maxLength={120}
              placeholder="Buscar no histórico: operador, data, estribo, bobina, NF ou bitola"
              type="search"
              value={historySearch}
              onChange={(e) => {
                setHistorySearch(e.target.value);
                setPages({});
              }}
            />
          </div>

          <select
            aria-label="Filtrar mês anterior"
            className="coil-month-filter"
            id="historyMonthFilter"
            value={effectiveSelectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setPages({});
            }}
          >
            <option value="all">Todos os meses anteriores</option>
            {availableClosedMonths.map((ym) => (
              <option key={ym} value={ym}>
                {fmtMonthYear(ym)}
              </option>
            ))}
          </select>
        </div>
      )}

      {loadingRows ? (
        <div className="empty">Carregando histórico mensal…</div>
      ) : loadError ? (
        <div className="empty load-error" role="alert">
          <p>{loadError}</p>
          <button className="btn secondary small" type="button" onClick={onRetryLoad}>
            Tentar novamente
          </button>
        </div>
      ) : !availableClosedMonths.length ? (
        <div className="empty history-empty-box">
          <strong>Nenhum registro de meses anteriores ainda.</strong>
          <p>
            Os registros de {fmtMonthYear(currentMonth)} ficam na aba Produção. A partir
            de {nextMonthFirstDay(currentMonth)}, os registros desse mês serão agrupados
            aqui com base nos dados existentes.
          </p>
        </div>
      ) : !monthGroups.length ? (
        <div className="empty">
          Nenhum registro encontrado no histórico para a busca informada.
        </div>
      ) : (
        <div className="history-months-list">
          {monthGroups.map((group) => {
            const isMonthExpanded = hasSearch || !!expandedMonths[group.month];

            return (
              <article key={group.month} className="history-month-card">
                <div className="history-month-head">
                  <div className="history-month-title-wrap">
                    <div className="history-month-title-row">
                      <h3>{group.label}</h3>
                      <span className="history-closing-badge">
                        <CalendarCheck2 aria-hidden="true" size={14} />
                        <span>Período até {group.closedOn}</span>
                      </span>
                    </div>
                    <div className="history-month-meta">
                      {group.rows.length > 0 && (
                        <>
                          <span>
                            {group.rows.length}{' '}
                            {group.rows.length === 1 ? 'registro' : 'registros'}
                          </span>
                          <span aria-hidden="true" className="meta-sep">
                            ·
                          </span>
                          <strong>
                            {group.totalPieces.toLocaleString('pt-BR')} peças
                          </strong>
                        </>
                      )}
                      {group.coils.length > 0 && (
                        <>
                          {group.rows.length > 0 && (
                            <span aria-hidden="true" className="meta-sep">
                              ·
                            </span>
                          )}
                          <strong>
                            {group.coils.length}{' '}
                            {group.coils.length === 1 ? 'bobina' : 'bobinas'} · Peso
                            cadastrado:{' '}
                            {group.totalCoilWeight.toLocaleString('pt-BR', {
                              minimumFractionDigits: 3,
                              maximumFractionDigits: 3,
                            })}{' '}
                            kg
                          </strong>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="history-month-actions">
                    <button
                      aria-expanded={isMonthExpanded}
                      className="btn secondary small"
                      type="button"
                      onClick={() =>
                        setExpandedMonths((prev) => ({
                          ...prev,
                          [group.month]: !prev[group.month],
                        }))
                      }
                    >
                      {isMonthExpanded ? 'Ocultar registros' : 'Ver registros'}
                    </button>
                    {group.rows.length > 0 && (
                      <button
                        className="btn small history-pdf-btn"
                        type="button"
                        onClick={() => openMonthPdf(group)}
                      >
                        <FileText aria-hidden="true" size={14} />
                        <span>PDF produção</span>
                      </button>
                    )}
                  </div>
                </div>

                {group.rows.length > 0 && (
                  <div className="history-summary-strip">
                    <div className="history-ops-grid">
                      {opsToRender.map((op) => {
                        const pieces = group.byOperator[op] || 0;
                        const goal = Number(goalTargets[op as OperatorName] || 100000);
                        const pct = goal > 0 ? Math.floor((pieces / goal) * 100) : 0;
                        return (
                          <div key={op} className="history-op-chip">
                            <span className="history-op-name">{op}</span>
                            <strong className="history-op-total">
                              {pieces.toLocaleString('pt-BR')} pç
                            </strong>
                            <span className="history-op-pct">{pct}% da meta</span>
                          </div>
                        );
                      })}
                    </div>

                    {group.byGauge.length > 0 && (
                      <div className="history-gauges-row">
                        {group.byGauge.map((g) => (
                          <span key={g.gauge} className="history-gauge-pill">
                            <strong className={gaugeTextClass(g.gauge)}>
                              {g.gauge} mm
                            </strong>
                            <span>{g.pieces.toLocaleString('pt-BR')} pç</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {isMonthExpanded && (
                  <div className="history-records-body">
                    <div className="groups">
                      {opsToRender.map((op) => {
                        const list = group.rows.filter((r) => r.operator === op);
                        if (!list.length) return null;
                        const opKey = `${group.month}:${op}`;
                        const currentPage = pages[opKey] || 0;
                        const sum = list.reduce(
                          (acc, r) => acc + Number(r.total_pieces),
                          0
                        );
                        const isOpExpanded =
                          hasSearch ||
                          opsToRender.length === 1 ||
                          expandedMonthOps[opKey] !== false;

                        return (
                          <section key={opKey} className="operator">
                            <button
                              aria-expanded={isOpExpanded}
                              className="operator-title operator-toggle"
                              type="button"
                              onClick={() =>
                                setExpandedMonthOps((prev) => ({
                                  ...prev,
                                  [opKey]: prev[opKey] === false,
                                }))
                              }
                            >
                              <span className="presence-name">
                                <span className="operator-btn-label">{op}</span>
                                <span aria-hidden="true" className="operator-chevron">
                                  {isOpExpanded ? '▾' : '▸'}
                                </span>
                              </span>
                              <span className="count">
                                {sum.toLocaleString('pt-BR')} peças
                              </span>
                            </button>

                            {isOpExpanded && (
                              <ProductionRecordsList
                                currentPage={currentPage}
                                rows={list}
                                onPageChange={(nextPage) =>
                                  setPages((prev) => ({
                                    ...prev,
                                    [opKey]: nextPage,
                                  }))
                                }
                              />
                            )}
                          </section>
                        );
                      })}
                    </div>
                    {group.coils.length > 0 && (
                      <section className="operator history-coils-records">
                        <div className="operator-title">
                          <span className="presence-name">
                            <span className="operator-btn-label">Bobinas do mês</span>
                          </span>
                          <span className="count">
                            {group.coils.length}{' '}
                            {group.coils.length === 1 ? 'bobina' : 'bobinas'} · Peso
                            cadastrado:{' '}
                            {group.totalCoilWeight.toLocaleString('pt-BR', {
                              minimumFractionDigits: 3,
                              maximumFractionDigits: 3,
                            })}{' '}
                            kg
                          </span>
                        </div>
                        <div className="saved-table-wrap">
                          <table className="saved-table">
                            <thead>
                              <tr>
                                <th>COLOCADA</th>
                                <th>ACABOU</th>
                                <th>MÁQUINA</th>
                                <th>BOBINA</th>
                                <th>FABRICANTE</th>
                                <th>NF</th>
                                <th className="num">PESO (KG)</th>
                                <th>STATUS</th>
                              </tr>
                            </thead>
                            <tbody>
                              {group.coils.map((c) => (
                                <tr key={`coil-${c.id}`}>
                                  <td>
                                    {c.installed_on
                                      ? fmtDate(c.installed_on)
                                      : `Não informado (cadastro: ${fmtDate(localDateFromIso(c.created_at))})`}
                                  </td>
                                  <td>
                                    {c.finished_on ? fmtDate(c.finished_on) : '—'}
                                  </td>
                                  <td>{c.machine_number || '—'}</td>
                                  <td>
                                    <span className={gaugeTextClass(c.gauge)}>
                                      {c.gauge} mm
                                    </span>
                                  </td>
                                  <td>{c.manufacturer || '—'}</td>
                                  <td>
                                    {c.invoice_number || '—'}
                                    {c.invoice_series ? ` / ${c.invoice_series}` : ''}
                                  </td>
                                  <td className="num">{formatCoilWeights(c)}</td>
                                  <td>
                                    {c.installed_on
                                      ? c.is_finalized
                                        ? 'Finalizada'
                                        : 'Em uso'
                                      : 'Não informado'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <div className="mobile-record-list">
                          {group.coils.map((c) => (
                            <article
                              key={`coil-mobile-${c.id}`}
                              className="mobile-record-card"
                            >
                              <div className="mobile-record-top">
                                <div className="mobile-record-main">
                                  <strong
                                    className={`mobile-record-gauge ${gaugeTextClass(c.gauge)}`}
                                  >
                                    {c.gauge} mm
                                  </strong>
                                  <span className="meta-sep">·</span>
                                  <span className="mobile-record-measure">
                                    {c.manufacturer || '—'}
                                  </span>
                                </div>
                                <div className="mobile-record-total">
                                  {formatCoilWeights(c)}
                                </div>
                              </div>
                              <div className="mobile-record-bottom">
                                <div className="mobile-record-meta">
                                  <span>
                                    Colocada:{' '}
                                    {c.installed_on
                                      ? fmtDate(c.installed_on)
                                      : 'Não informado'}
                                  </span>
                                  {!c.installed_on && (
                                    <span>
                                      Cadastro:{' '}
                                      {fmtDate(localDateFromIso(c.created_at))}
                                    </span>
                                  )}
                                  <span>
                                    Acabou:{' '}
                                    {c.finished_on ? fmtDate(c.finished_on) : '—'}
                                  </span>
                                  <span>Máquina {c.machine_number || '—'}</span>
                                  <span>NF {c.invoice_number || '—'}</span>
                                  <span>
                                    {c.installed_on
                                      ? c.is_finalized
                                        ? 'Finalizada'
                                        : 'Em uso'
                                      : 'Status não informado'}
                                  </span>
                                </div>
                              </div>
                            </article>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <PdfPreviewDialog
        preview={pdfContext?.preview ?? null}
        selectedOperator={readAll ? printOperator : undefined}
        onChangeOperator={
          readAll && pdfContext
            ? (nextOp) => {
                setPrintOperator(nextOp);
                void createProductionPdfPreview(
                  pdfContext.rows,
                  onNotify,
                  nextOp,
                  `Mês de referência: ${fmtMonthYear(pdfContext.month)}`,
                  {
                    titleBase: `${MESSAGES.monthlyClosingTitle} — ${fmtMonthYear(pdfContext.month)}`,
                    filenamePrefix: `resumo_mensal_${pdfContext.month}`,
                  }
                ).then((preview) => {
                  if (preview) {
                    setPdfContext((prev) => (prev ? { ...prev, preview } : null));
                  }
                });
              }
            : undefined
        }
        onClose={() => setPdfContext(null)}
        onNotify={onNotify}
      />
    </section>
  );
}
