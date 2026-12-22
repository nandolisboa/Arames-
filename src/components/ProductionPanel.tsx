import { Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  OPERATORS,
  PAGE_SIZE,
  fmtMonthYear,
  isOperatorName,
  rowDate,
} from '../constants';
import {
  createProductionPdfPreview,
  exportProductionExcel,
  type PdfPreviewData,
  type PrintOperatorFilter,
} from '../lib/reports';
import { filterProductionRowsBySearch } from '../lib/search';
import type {
  AppProfile,
  DateFilter,
  GoalTargets,
  ProductionRow,
  ProductionSavePayload,
  RecordId,
} from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { PdfPreviewDialog } from './PdfPreviewDialog';
import { ProductionForm, type EditProductionRequest } from './ProductionForm';
import { ProductionRecordsList } from './ProductionRecordsList';
import { ProductionSummaryDialog } from './ProductionSummaryDialog';
import { CalendarPicker } from './CalendarPicker';

interface ProductionPanelProps {
  visible: boolean;
  profile: AppProfile | null;
  isAdmin: boolean;
  readAll: boolean;
  todayStr: string;
  currentMonth: string;
  goalTargets: GoalTargets;
  loadingRows: boolean;
  loadError: string;
  onRetryLoad: () => void;
  onLoadHistory: () => void;
  historyLoading: boolean;
  historyLoadError: string;
  allRows: ProductionRow[];
  onlineOperators: Set<string>;
  onSaveProduction: (
    params: ProductionSavePayload
  ) => Promise<{ ok: boolean; savedId?: RecordId }>;
  onDeleteProduction: (id: RecordId) => Promise<void>;
  onNotify: (msg: string) => void;
}

export type ProductionViewMode = 'operator' | 'day' | 'week' | 'production' | 'month';

const VIEW_MODE_OPTIONS: { value: ProductionViewMode; label: string }[] = [
  { value: 'operator', label: 'Por operador' },
  { value: 'day', label: 'Por dia' },
  { value: 'week', label: 'Por semana' },
  { value: 'production', label: 'Por produção' },
  { value: 'month', label: 'Por mês' },
];

const fmtDayLabel = (iso: string): string => {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
};

const weekKeyAndLabel = (iso: string): { key: string; label: string } => {
  const [yStr, mStr, dStr] = iso.split('-').map(Number);
  const d = new Date(yStr, (mStr || 1) - 1, dStr || 1);
  if (Number.isNaN(d.getTime())) return { key: iso, label: iso };
  // Segunda-feira da semana (semana seg-dom)
  const dow = (d.getDay() + 6) % 7;
  const monday = new Date(d);
  monday.setDate(d.getDate() - dow);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const f = (x: Date) =>
    `${String(x.getDate()).padStart(2, '0')}/${String(x.getMonth() + 1).padStart(2, '0')}/${x.getFullYear()}`;
  const mk = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  return { key: mk(monday), label: `Semana de ${f(monday)} a ${f(sunday)}` };
};

interface ProductionGroup {
  key: string;
  title: string;
  rows: ProductionRow[];
  total: number;
}

const groupLabel = (mode: ProductionViewMode, r: ProductionRow): string => {
  const iso = rowDate(r.production_date);
  switch (mode) {
    case 'day':
      return fmtDayLabel(iso);
    case 'week':
      return weekKeyAndLabel(iso).label;
    case 'month':
      return fmtMonthYear(iso.slice(0, 7));
    case 'production':
      return `${r.measure || '—'} · ${r.gauge} mm · ${r.package_type}`;
    case 'operator':
    default:
      return String(r.operator || '—');
  }
};

const groupKey = (mode: ProductionViewMode, r: ProductionRow): string => {
  const iso = rowDate(r.production_date);
  switch (mode) {
    case 'day':
      return iso;
    case 'week':
      return weekKeyAndLabel(iso).key;
    case 'month':
      return iso.slice(0, 7);
    case 'production':
      return `${r.measure}|${r.gauge}|${r.package_type}`;
    case 'operator':
    default:
      return String(r.operator || '—');
  }
};

const DATE_FILTER_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: 'month', label: 'Este mês' },
  { value: 'today', label: 'Hoje' },
];

export function ProductionPanel({
  visible,
  profile,
  isAdmin,
  readAll,
  todayStr,
  currentMonth,
  goalTargets,
  loadingRows,
  loadError,
  onRetryLoad,
  onLoadHistory,
  historyLoading,
  historyLoadError,
  allRows,
  onlineOperators,
  onSaveProduction,
  onDeleteProduction,
  onNotify,
}: ProductionPanelProps) {
  const [mobileView, setMobileView] = useState<'form' | 'list'>('form');
  const [editRequest, setEditRequest] = useState<EditProductionRequest | null>(null);
  const [repeatRequest, setRepeatRequest] = useState<EditProductionRequest | null>(
    null
  );

  const [dateFilter, setDateFilter] = useState<DateFilter>('month');
  const [viewMode, setViewMode] = useState<ProductionViewMode>('operator');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [selectedDay, setSelectedDay] = useState('');
  const [productionSearch, setProductionSearch] = useState('');
  const [pages, setPages] = useState<Record<string, number>>({});
  const [expandedOperators, setExpandedOperators] = useState<Record<string, boolean>>(
    {}
  );
  const [searchExpandedOperators, setSearchExpandedOperators] = useState<
    Record<string, boolean>
  >({});

  const [printOperator, setPrintOperator] = useState<PrintOperatorFilter>('all');
  const [pdfPreview, setPdfPreview] = useState<PdfPreviewData | null>(null);
  const [exporting, setExporting] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [pendingDeleteRow, setPendingDeleteRow] = useState<ProductionRow | null>(null);

  const currentMonthLabel = useMemo(() => fmtMonthYear(currentMonth), [currentMonth]);

  const currentMonthRows = useMemo(
    () =>
      allRows.filter((r) => rowDate(r.production_date).slice(0, 7) === currentMonth),
    [allRows, currentMonth]
  );

  const totalMonthPieces = useMemo(
    () =>
      currentMonthRows.reduce((sum, row) => sum + (Number(row.total_pieces) || 0), 0),
    [currentMonthRows]
  );

  const totalTodayPieces = useMemo(
    () =>
      currentMonthRows
        .filter((r) => rowDate(r.production_date) === todayStr)
        .reduce((sum, row) => sum + (Number(row.total_pieces) || 0), 0),
    [currentMonthRows, todayStr]
  );

  const recentMeasures = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const r of allRows) {
      const m = r.measure.trim();
      if (!m) continue;
      const key = m.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(m);
      if (list.length >= 12) break;
    }
    return list;
  }, [allRows]);

  const activeGoalTarget = useMemo(() => {
    if (readAll) {
      return OPERATORS.reduce((sum, op) => sum + (goalTargets[op] || 100000), 0);
    }
    const opName = profile?.display_name;
    return opName && isOperatorName(opName) ? goalTargets[opName] || 100000 : 100000;
  }, [goalTargets, profile?.display_name, readAll]);

  const goalPct =
    activeGoalTarget > 0 ? Math.round((totalMonthPieces / activeGoalTarget) * 100) : 0;

  const periodRows = useMemo(() => {
    if (selectedDay) {
      return allRows.filter((r) => rowDate(r.production_date) === selectedDay);
    }
    if (dateFilter === 'today') {
      return currentMonthRows.filter((r) => rowDate(r.production_date) === todayStr);
    }
    return currentMonthRows;
  }, [allRows, currentMonthRows, dateFilter, selectedDay, todayStr]);

  const selectedDayTotal = useMemo(
    () => periodRows.reduce((sum, row) => sum + (Number(row.total_pieces) || 0), 0),
    [periodRows]
  );

  const selectedDayLabel = selectedDay
    ? selectedDay.split('-').reverse().join('/')
    : '';

  const filteredRows = useMemo(
    () => filterProductionRowsBySearch(periodRows, productionSearch),
    [periodRows, productionSearch]
  );

  const productionGroups: ProductionGroup[] = useMemo(() => {
    const map = new Map<string, ProductionGroup>();
    const allowedOps: string[] = readAll
      ? [...OPERATORS]
      : profile?.display_name
        ? [profile.display_name]
        : [];
    const visibleRows =
      viewMode === 'operator'
        ? filteredRows.filter((r) => allowedOps.includes(String(r.operator)))
        : filteredRows;
    for (const r of visibleRows) {
      const key = groupKey(viewMode, r);
      let g = map.get(key);
      if (!g) {
        g = { key, title: groupLabel(viewMode, r), rows: [], total: 0 };
        map.set(key, g);
      }
      g.rows.push(r);
      g.total += Number(r.total_pieces) || 0;
    }
    const groups = [...map.values()];
    // Mais recente primeiro dentro do periodo; por producao, maior total primeiro.
    if (viewMode === 'production') {
      groups.sort((a, b) => b.total - a.total);
    } else if (viewMode !== 'operator') {
      groups.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
    }
    for (const g of groups) {
      g.rows.sort((a, b) =>
        rowDate(b.production_date) < rowDate(a.production_date)
          ? -1
          : rowDate(b.production_date) > rowDate(a.production_date)
            ? 1
            : 0
      );
    }
    return groups;
  }, [filteredRows, viewMode, readAll, profile?.display_name]);

  const activeFilterNote = useMemo(() => {
    const parts: string[] = [
      selectedDay ? `Data: ${selectedDayLabel}` : `Mês: ${currentMonthLabel}`,
    ];
    if (!selectedDay && dateFilter === 'today') parts.push('Período: Hoje');
    const trimmedSearch = productionSearch.trim();
    if (trimmedSearch) parts.push(`Busca: "${trimmedSearch}"`);
    return parts.join(' • ');
  }, [currentMonthLabel, dateFilter, productionSearch, selectedDay, selectedDayLabel]);

  const productionPdfOptions = useMemo(
    () => ({
      titleBase: `Relatório de Produção de Estribos — ${currentMonthLabel}`,
      filenamePrefix: `relatorio_producao_${currentMonth}`,
    }),
    [currentMonth, currentMonthLabel]
  );

  const beginEdit = (r: ProductionRow) => {
    if (!isAdmin) return;
    setRepeatRequest(null);
    setEditRequest((prev) => ({ row: r, seq: (prev?.seq ?? 0) + 1 }));
    setMobileView('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!visible) return null;

  const isAdministration = profile?.role === 'administration';
  const opsToRender = readAll
    ? OPERATORS
    : profile?.display_name
      ? [profile.display_name]
      : [];
  const isSingleOperator = !readAll && opsToRender.length === 1;

  const hasActiveFilter =
    !!selectedDay ||
    dateFilter !== 'month' ||
    viewMode !== 'operator' ||
    productionSearch.trim().length > 0;

  return (
    <section
      className={`production-workspace${isAdministration ? ' is-readonly' : ''}`}
      id="productionPanel"
    >
      {!isAdministration && (
        <div
          aria-label="Alternar entre registro e lista de produções"
          className="mobile-view-switch"
          role="tablist"
        >
          <button
            aria-selected={mobileView === 'form'}
            className={`mobile-view-btn${mobileView === 'form' ? ' active' : ''}`}
            role="tab"
            type="button"
            onClick={() => setMobileView('form')}
          >
            {editRequest ? 'Alterar' : 'Registrar'}
          </button>
          <button
            aria-selected={mobileView === 'list'}
            className={`mobile-view-btn${mobileView === 'list' ? ' active' : ''}`}
            role="tab"
            type="button"
            onClick={() => setMobileView('list')}
          >
            Produções ({filteredRows.length})
          </button>
        </div>
      )}

      {!isAdministration && (
        <ProductionForm
          key={
            editRequest
              ? `edit-${editRequest.seq}`
              : repeatRequest
                ? `repeat-${repeatRequest.seq}`
                : 'create'
          }
          currentMonth={currentMonth}
          editRequest={editRequest}
          isAdmin={isAdmin}
          mobileHidden={mobileView !== 'form'}
          profile={profile}
          recentMeasures={recentMeasures}
          repeatRequest={repeatRequest}
          todayStr={todayStr}
          onCancelEdit={() => {
            const wasEditing = editRequest !== null;
            setEditRequest(null);
            setRepeatRequest(null);
            if (wasEditing) setMobileView('list');
          }}
          onNotify={onNotify}
          onSaveProduction={onSaveProduction}
          onSavedSuccess={({
            wasEdit,
            operator: op,
            productionDate,
            gauge,
            measure,
            packageType,
            piecesPerUnit,
            units,
            savedId,
          }) => {
            setEditRequest(null);
            setRepeatRequest(null);
            if (wasEdit) {
              setMobileView('list');
              return;
            }
            if (productionSearch) {
              setProductionSearch('');
              setSearchExpandedOperators({});
            }
            const savedMonth = productionDate.slice(0, 7);
            if (savedMonth < currentMonth) {
              onNotify(
                `Produção registrada em ${fmtMonthYear(savedMonth)}; ela aparece no Histórico mensal calculado a partir dos lançamentos.`
              );
              return;
            }
            if (dateFilter === 'today' && productionDate !== todayStr) {
              setDateFilter('month');
            }
            if (savedId !== undefined) {
              const nowIso = new Date().toISOString();
              const nextRowsForOperator = [
                {
                  id: savedId,
                  production_date: productionDate,
                  operator: op,
                  gauge,
                  measure,
                  package_type: packageType,
                  pieces_per_unit: piecesPerUnit,
                  units,
                  total_pieces: piecesPerUnit * units,
                  created_at: nowIso,
                },
                ...currentMonthRows.filter((r) => String(r.id) !== String(savedId)),
              ]
                .filter((r) => r.operator === op)
                .sort((a, b) => {
                  const dateCmp = rowDate(b.production_date).localeCompare(
                    rowDate(a.production_date)
                  );
                  if (dateCmp !== 0) return dateCmp;
                  return String(b.created_at || '').localeCompare(
                    String(a.created_at || '')
                  );
                });
              const idx = nextRowsForOperator.findIndex(
                (r) => String(r.id) === String(savedId)
              );
              if (idx >= 0) {
                setPages((prev) => ({
                  ...prev,
                  [op]: Math.floor(idx / PAGE_SIZE),
                }));
              }
            }
          }}
        />
      )}

      <section
        className={`card production-records-card${
          !isAdministration && mobileView !== 'list' ? ' mobile-pane-hidden' : ''
        }`}
      >
        <div className="sectionhead">
          <h2 id="panelTitle">
            {readAll
              ? `Produção dos 3 operadores — ${currentMonthLabel}`
              : `Minha produção — ${currentMonthLabel}`}
          </h2>
          {readAll && (
            <div className="tools">
              <select
                aria-label="Escolher operador para impressão"
                className="print-operator-select"
                id="printOperatorSelect"
                value={printOperator}
                onChange={(e) =>
                  setPrintOperator(e.target.value as PrintOperatorFilter)
                }
              >
                <option value="all">Todos os operadores</option>
                {OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
              <button
                className="btn secondary small"
                disabled={exporting}
                id="printBtn"
                type="button"
                onClick={() => {
                  setExporting(true);
                  void createProductionPdfPreview(
                    filteredRows,
                    onNotify,
                    printOperator,
                    activeFilterNote,
                    productionPdfOptions
                  )
                    .then((preview) => {
                      if (preview) setPdfPreview(preview);
                    })
                    .finally(() => setExporting(false));
                }}
              >
                Imprimir
              </button>
              <button
                className="btn secondary small"
                disabled={
                  exporting || loadingRows || !!loadError || !filteredRows.length
                }
                id="exportExcelBtn"
                type="button"
                onClick={() => {
                  setExporting(true);
                  void exportProductionExcel(
                    filteredRows,
                    {
                      dateFilter,
                      month: currentMonth,
                      monthLabel: currentMonthLabel,
                      operatorFilter: printOperator,
                    },
                    onNotify
                  ).finally(() => setExporting(false));
                }}
              >
                Excel
              </button>
            </div>
          )}
        </div>

        <div className="production-grand-total" aria-live="polite">
          <div className="production-grand-total-metrics">
            <div className="production-metric">
              <span className="production-grand-total-label">Hoje</span>
              <strong>
                {loadingRows
                  ? 'Carregando…'
                  : loadError
                    ? 'Indisponível'
                    : `${totalTodayPieces.toLocaleString('pt-BR')} peças`}
              </strong>
            </div>
            <div className="production-metric">
              <span className="production-grand-total-label">
                Total de {currentMonthLabel}
              </span>
              <strong>
                {loadingRows
                  ? 'Carregando…'
                  : loadError
                    ? 'Indisponível'
                    : `${totalMonthPieces.toLocaleString('pt-BR')} peças`}
              </strong>
            </div>
            <div className="production-metric production-metric-goal">
              <span className="production-grand-total-label">Meta do mês</span>
              <strong>
                {loadingRows || loadError
                  ? '—'
                  : `${goalPct}% (${totalMonthPieces.toLocaleString('pt-BR')} / ${activeGoalTarget.toLocaleString('pt-BR')})`}
              </strong>
              {!loadingRows && !loadError && (
                <div aria-hidden="true" className="goal-inline-track">
                  <div
                    className={`goal-inline-fill${
                      totalMonthPieces >= activeGoalTarget ? ' complete' : ''
                    }`}
                    style={{ width: `${Math.min(goalPct, 100)}%` }}
                  />
                </div>
              )}
            </div>
          </div>
          {isAdministration && (
            <button
              className="btn secondary small"
              disabled={loadingRows || !!loadError}
              type="button"
              onClick={() => setSummaryOpen(true)}
            >
              Ver resumo
            </button>
          )}
        </div>
        {readAll && (
          <ProductionSummaryDialog
            monthLabel={currentMonthLabel}
            open={summaryOpen}
            rows={currentMonthRows}
            totalMonthPieces={totalMonthPieces}
            onClose={() => setSummaryOpen(false)}
          />
        )}

        <div className="production-filters-bar">
          <div className="field coil-search-field search-input-wrap">
            <Search aria-hidden="true" className="search-icon" size={16} />
            <input
              aria-label="Pesquisar por nome, data, estribo / medida, tipo, pç/unid., unidades ou total pç"
              id="productionSearch"
              maxLength={120}
              placeholder="Buscar: nome, data, estribo, tipo, qtd. ou total"
              type="search"
              value={productionSearch}
              onChange={(e) => {
                setProductionSearch(e.target.value);
                setPages({});
                setSearchExpandedOperators({});
              }}
            />
          </div>

          <div
            aria-label="Filtrar produções por período"
            className="period-filter-group"
            role="group"
          >
            {DATE_FILTER_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                aria-pressed={dateFilter === opt.value}
                className={`period-filter-btn${dateFilter === opt.value ? ' active' : ''}`}
                type="button"
                onClick={() => {
                  setDateFilter(opt.value);
                  setSelectedDay('');
                  setPages({});
                  setSearchExpandedOperators({});
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div
            aria-label="Estilo de visualização das produções"
            className="period-filter-group"
            role="group"
          >
            {VIEW_MODE_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                aria-pressed={viewMode === opt.value}
                className={`period-filter-btn${viewMode === opt.value ? ' active' : ''}`}
                type="button"
                onClick={() => {
                  setViewMode(opt.value);
                  setPages({});
                  setCollapsedGroups({});
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className="production-day-picker">
            <label className="field-label" htmlFor="productionDayPicker">
              Ver produção do dia
            </label>
            <CalendarPicker
              id="productionDayPicker"
              label="Ver produção do dia"
              max={todayStr}
              value={selectedDay}
              onChange={(date) => {
                setSelectedDay(date);
                setDateFilter('month');
                setPages({});
                setSearchExpandedOperators({});
                if (date.slice(0, 7) !== currentMonth) onLoadHistory();
              }}
            />
            {selectedDay && (
              <div className="production-day-summary" aria-live="polite">
                <strong>Produção de {selectedDayLabel}</strong>
                <span>
                  {selectedDay.slice(0, 7) !== currentMonth && historyLoading
                    ? 'Carregando produção…'
                    : selectedDay.slice(0, 7) !== currentMonth && historyLoadError
                      ? 'Histórico indisponível'
                      : `${selectedDayTotal.toLocaleString('pt-BR')} peças no total`}
                </span>
                <button
                  className="btn secondary small"
                  type="button"
                  onClick={() => {
                    setSelectedDay('');
                    setPages({});
                    setSearchExpandedOperators({});
                  }}
                >
                  Limpar data
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="groups" id="records">
          {loadingRows ? (
            <div className="empty">Carregando produções…</div>
          ) : loadError ? (
            <div className="empty load-error" role="alert">
              <p>{loadError}</p>
              <button
                className="btn secondary small"
                type="button"
                onClick={onRetryLoad}
              >
                Tentar novamente
              </button>
            </div>
          ) : selectedDay &&
            selectedDay.slice(0, 7) !== currentMonth &&
            historyLoadError ? (
            <div className="empty load-error" role="alert">
              <p>
                Não foi possível carregar o histórico dessa data: {historyLoadError}
              </p>
              <button
                className="btn secondary small"
                type="button"
                onClick={onLoadHistory}
              >
                Tentar novamente
              </button>
            </div>
          ) : selectedDay &&
            selectedDay.slice(0, 7) !== currentMonth &&
            historyLoading ? (
            <div className="empty">Carregando produção de {selectedDayLabel}…</div>
          ) : !selectedDay && !currentMonthRows.length ? (
            <div className="empty">
              Nenhuma produção registrada em {currentMonthLabel}.
              {allRows.length > 0 && (
                <span className="history-empty-note">
                  {' '}
                  Os meses anteriores estão agrupados na aba Histórico.
                </span>
              )}
            </div>
          ) : !filteredRows.length ? (
            <div className="empty">
              {selectedDay
                ? `Nenhuma produção registrada em ${selectedDayLabel}.`
                : 'Nenhuma produção encontrada para os filtros selecionados.'}
            </div>
          ) : (
            productionGroups.map((group) => {
              const list = group.rows;
              const isOperatorMode = viewMode === 'operator';
              const groupId = isOperatorMode ? group.title : `${viewMode}-${group.key}`;
              const currentPage = pages[groupId] || 0;
              const sum = group.total;
              const displayTitle = group.title;
              const presenceOp = isOperatorMode ? group.title : '';
              const isOnline = presenceOp ? onlineOperators.has(presenceOp) : false;
              // Operador: mantem comportamento atual (expande padrao p/ operador unico / filtro).
              // Outros modos: expandido por padrao; clique recolhe.
              const isExpanded = isOperatorMode
                ? hasActiveFilter
                  ? searchExpandedOperators[groupId] !== false
                  : isSingleOperator
                    ? expandedOperators[groupId] !== false
                    : !!expandedOperators[groupId]
                : collapsedGroups[groupId] !== true;

              return (
                <section key={groupId} className="operator">
                  <button
                    aria-expanded={isExpanded}
                    className="operator-title operator-toggle"
                    type="button"
                    onClick={() => {
                      if (isOperatorMode) {
                        if (hasActiveFilter) {
                          setSearchExpandedOperators((prev) => ({
                            ...prev,
                            [groupId]: prev[groupId] === false,
                          }));
                        } else if (isSingleOperator) {
                          setExpandedOperators((prev) => ({
                            ...prev,
                            [groupId]: prev[groupId] === false,
                          }));
                        } else {
                          setExpandedOperators((prev) => ({
                            ...prev,
                            [groupId]: !prev[groupId],
                          }));
                        }
                      } else {
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [groupId]: prev[groupId] !== true,
                        }));
                      }
                    }}
                  >
                    <span className="presence-name">
                      {isOperatorMode && (
                        <span
                          aria-label={isOnline ? 'Online' : 'Offline'}
                          className={`presence-dot${isOnline ? ' is-online' : ''}`}
                          role="img"
                          title={isOnline ? 'Online' : 'Offline'}
                        />
                      )}
                      <span className="operator-btn-label">{displayTitle}</span>
                      <span aria-hidden="true" className="operator-chevron">
                        {isExpanded ? '▾' : '▸'}
                      </span>
                    </span>
                    <span className="count">{sum.toLocaleString('pt-BR')} peças</span>
                  </button>
                  {isExpanded && (
                    <ProductionRecordsList
                      currentPage={currentPage}
                      isAdmin={isAdmin}
                      rows={list}
                      onDelete={(r) => setPendingDeleteRow(r)}
                      onEdit={beginEdit}
                      onPageChange={(nextPage) =>
                        setPages((prev) => ({ ...prev, [groupId]: nextPage }))
                      }
                    />
                  )}
                </section>
              );
            })
          )}
        </div>
      </section>

      <PdfPreviewDialog
        preview={pdfPreview}
        selectedOperator={readAll ? printOperator : undefined}
        onChangeOperator={
          readAll
            ? (nextOp) => {
                setPrintOperator(nextOp);
                void createProductionPdfPreview(
                  filteredRows,
                  onNotify,
                  nextOp,
                  activeFilterNote,
                  productionPdfOptions
                ).then((preview) => {
                  if (preview) setPdfPreview(preview);
                });
              }
            : undefined
        }
        onClose={() => setPdfPreview(null)}
        onNotify={onNotify}
      />

      <ConfirmDialog
        message="Apagar este registro?"
        open={!!pendingDeleteRow}
        onCancel={() => setPendingDeleteRow(null)}
        onConfirm={() => {
          const target = pendingDeleteRow;
          setPendingDeleteRow(null);
          if (target) {
            void onDeleteProduction(target.id);
          }
        }}
      />
    </section>
  );
}
