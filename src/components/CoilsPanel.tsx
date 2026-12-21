import { Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  COILS_PAGE_SIZE,
  coilReferenceDate,
  fmtDate,
  fmtKg,
  fmtMonthYear,
  gaugeTextClass,
} from '../constants';
import { formatCoilWeights } from '../lib/coilWeights';
import {
  createCoilsMonthlyPdfPreview,
  createCoilsPdfPreview,
  downloadCoilsPDF,
  formatWeightSourceLabel,
  type PdfPreviewData,
} from '../lib/reports';
import { filterCoilsBySearch } from '../lib/search';
import type {
  CoilCreatePayload,
  CoilRow,
  CoilUpdatePayload,
  MachineStatus,
  RecordId,
} from '../types';
import { CoilForm, type EditCoilRequest } from './CoilForm';
import { ConfirmDialog } from './ConfirmDialog';
import { PaginationBar } from './PaginationBar';
import { PdfPreviewDialog } from './PdfPreviewDialog';

interface CoilsPanelProps {
  visible: boolean;
  isAdmin: boolean;
  canSeeCoils: boolean;
  todayStr: string;
  currentMonth: string;
  coilsLoaded: boolean;
  coilsLoading: boolean;
  coilsError: string;
  coilRows: CoilRow[];
  machineStatuses: MachineStatus[];
  machineStatusError: string;
  onUpdateMachineStatus: (machineNumber: number, isActive: boolean) => Promise<boolean>;
  onSaveCoil: (payload: CoilCreatePayload) => Promise<boolean>;
  onUpdateCoil: (id: RecordId, payload: CoilUpdatePayload) => Promise<boolean>;
  onNotify: (msg: string) => void;
}

function coilListDate(c: CoilRow): string {
  return c.is_finalized && c.finished_on ? c.finished_on : coilReferenceDate(c);
}

function formatMobileCoilWeight(c: CoilRow): ReactNode {
  if (
    c.weight_source === 'AMBOS' &&
    c.weight_label_kg != null &&
    c.weight_scale_kg != null
  ) {
    return (
      <>
        {formatCoilWeights(c)
          .split(' / ')
          .map((weight) => (
            <div key={weight}>
              {weight.replace('Etiqueta:', 'Etiq.').replace('Balança:', 'Bal.')}
            </div>
          ))}
      </>
    );
  }
  if (c.weight_source === 'AMBOS') {
    if (c.weight_label_kg != null) {
      return `Etiq. ${formatCoilWeights(c)}`;
    }
    if (c.weight_scale_kg != null) {
      return `Bal. ${formatCoilWeights(c)}`;
    }
    return formatCoilWeights(c);
  }
  const prefix = c.weight_source === 'ETIQUETA' ? 'Etiq.' : 'Bal.';
  return `${prefix} ${formatCoilWeights(c)}`;
}

export function CoilsPanel({
  visible,
  isAdmin,
  canSeeCoils,
  todayStr,
  currentMonth,
  coilsLoaded,
  coilsLoading,
  coilsError,
  coilRows,
  machineStatuses,
  machineStatusError,
  onUpdateMachineStatus,
  onSaveCoil,
  onUpdateCoil,
  onNotify,
}: CoilsPanelProps) {
  const [editRequest, setEditRequest] = useState<EditCoilRequest | null>(null);
  const [pendingAction, setPendingAction] = useState<
    | { type: 'finish'; coil: CoilRow }
    | { type: 'edit'; coil: CoilRow; payload: CoilUpdatePayload }
    | null
  >(null);
  const [machineDialog, setMachineDialog] = useState<{
    machineNumber: number;
    coil: CoilRow | null;
  } | null>(null);
  const [selectedCoilId, setSelectedCoilId] = useState('');
  const [materialOptionsOpen, setMaterialOptionsOpen] = useState(false);
  const [finishCurrentCoil, setFinishCurrentCoil] = useState(false);
  const machineDialogRef = useRef<HTMLDialogElement>(null);
  const [coilSearch, setCoilSearch] = useState('');
  const [coilMonthFilter, setCoilMonthFilter] = useState<string>('all');
  const [coilStatusFilter, setCoilStatusFilter] = useState<
    'all' | 'active' | 'finished'
  >('active');
  const [reportMonth, setReportMonth] = useState<string>(() => currentMonth);
  const [page, setPage] = useState(0);
  const [showDateList, setShowDateList] = useState(false);
  const [expandedDays, setExpandedDays] = useState<Record<string, boolean>>({});
  const [searchExpandedDays, setSearchExpandedDays] = useState<Record<string, boolean>>(
    {}
  );
  const [mobileView, setMobileView] = useState<'form' | 'list'>('list');
  const [formOpen, setFormOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [pdfPreview, setPdfPreview] = useState<PdfPreviewData | null>(null);

  const recentManufacturers = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const c of coilRows) {
      const m = c.manufacturer.trim();
      if (!m) continue;
      const key = m.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push(m);
      if (list.length >= 15) break;
    }
    return list;
  }, [coilRows]);

  const activeByMachine = useMemo(() => {
    const machines = [1, 2, 3, 4, 5] as const;
    return machines.map((machineNumber) => {
      const activeCoil = coilRows.find(
        (c) => Number(c.machine_number) === machineNumber && c.is_finalized === false
      );
      const status = machineStatuses.find(
        (item) => item.machine_number === machineNumber
      );
      return {
        machineNumber,
        coil: activeCoil ?? null,
        // Do not label an unknown/missing shared status as stopped. The admin
        // controls remain disabled until all five seeded rows are present.
        isActive: status?.is_active !== false,
      };
    });
  }, [coilRows, machineStatuses]);
  useEffect(() => {
    const dialog = machineDialogRef.current;
    if (!dialog) return;
    if (machineDialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } else if (!machineDialog && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [machineDialog]);

  const unassignedCoils = useMemo(
    () =>
      coilRows.filter(
        (coil) => coil.is_finalized === false && coil.machine_number == null
      ),
    [coilRows]
  );

  const availableMonths = useMemo(() => {
    const months = new Set<string>([currentMonth]);
    for (const c of coilRows) {
      const ym = coilListDate(c).slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) months.add(ym);
    }
    return Array.from(months).sort((a, b) => b.localeCompare(a));
  }, [coilRows, currentMonth]);

  const activeReportMonth = availableMonths.includes(reportMonth)
    ? reportMonth
    : availableMonths[0] || currentMonth;

  const filteredCoils = useMemo(() => {
    const byMonth =
      coilMonthFilter === 'all'
        ? coilRows
        : coilRows.filter((c) => coilListDate(c).slice(0, 7) === coilMonthFilter);
    const byStatus =
      coilStatusFilter === 'active'
        ? byMonth.filter((c) => c.is_finalized === false)
        : coilStatusFilter === 'finished'
          ? byMonth.filter((c) => c.is_finalized === true)
          : byMonth;
    return filterCoilsBySearch(byStatus, coilSearch);
  }, [coilRows, coilSearch, coilMonthFilter, coilStatusFilter]);

  const dayGroups = useMemo(() => {
    const map = new Map<string, CoilRow[]>();
    for (const c of filteredCoils) {
      const day = coilListDate(c) || 'Sem data';
      const list = map.get(day);
      if (list) list.push(c);
      else map.set(day, [c]);
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, coils]) => ({
        date,
        coils,
        totalKg: coils.reduce((sum, c) => sum + Number(c.weight_kg || 0), 0),
      }));
  }, [filteredCoils]);

  const pageCount = Math.max(1, Math.ceil(dayGroups.length / COILS_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const shownDayGroups = useMemo(
    () =>
      dayGroups.slice(
        currentPage * COILS_PAGE_SIZE,
        (currentPage + 1) * COILS_PAGE_SIZE
      ),
    [dayGroups, currentPage]
  );

  const hasSearch = coilSearch.trim().length > 0;

  const requestFinish = (coil: CoilRow) => {
    if (!coil.installed_on) {
      onNotify(
        'Edite a bobina e informe o dia em que foi colocada antes de finalizá-la.'
      );
      return;
    }
    setPendingAction({ type: 'finish', coil });
  };

  const startEdit = (coil: CoilRow) => {
    setFormOpen(true);
    setEditRequest((prev) => ({ coil, seq: (prev?.seq ?? 0) + 1 }));
    setMobileView('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const confirmPendingAction = async () => {
    const action = pendingAction;
    setPendingAction(null);
    if (!action) return;
    if (action.type === 'finish') {
      const ok = await onUpdateCoil(action.coil.id, {
        is_finalized: true,
        finished_on: todayStr,
      });
      if (ok) onNotify('Bobina marcada como finalizada');
      return;
    }
    const ok = await onUpdateCoil(action.coil.id, action.payload);
    if (ok) {
      onNotify('Edição da bobina salva');
      setEditRequest(null);
      setFormOpen(false);
      setMobileView('list');
    }
  };

  const buildActiveFilterNote = (): string | undefined => {
    const parts: string[] = [];
    if (coilMonthFilter !== 'all') {
      parts.push(`Mês: ${fmtMonthYear(coilMonthFilter)}`);
    }
    if (coilStatusFilter === 'active') {
      parts.push('Status: Em uso');
    } else if (coilStatusFilter === 'finished') {
      parts.push('Status: Finalizadas');
    }
    const trimmedQuery = coilSearch.trim();
    if (trimmedQuery) {
      parts.push(`Busca: "${trimmedQuery}"`);
    }
    return parts.length ? parts.join(' • ') : undefined;
  };

  const handlePdf = (print: boolean) => {
    if (!canSeeCoils) return;
    if (!coilsLoaded) {
      onNotify('Aguarde as bobinas carregarem antes de gerar o PDF.');
      return;
    }
    const filterNote = buildActiveFilterNote();
    setExporting(true);
    if (print) {
      void createCoilsPdfPreview(filteredCoils, onNotify, filterNote)
        .then((preview) => {
          if (preview) setPdfPreview(preview);
        })
        .finally(() => setExporting(false));
    } else {
      void downloadCoilsPDF(filteredCoils, onNotify, filterNote).finally(() =>
        setExporting(false)
      );
    }
  };

  const handleOpenMonthlyReport = () => {
    if (!canSeeCoils) return;
    if (!coilsLoaded) {
      onNotify('Aguarde as bobinas carregarem antes de gerar o relatório.');
      return;
    }
    setExporting(true);
    void createCoilsMonthlyPdfPreview(
      coilRows,
      activeReportMonth,
      availableMonths,
      onNotify
    )
      .then((preview) => {
        if (preview) setPdfPreview(preview);
      })
      .finally(() => setExporting(false));
  };

  if (!visible) return null;

  return (
    <section id="coilsPanel">
      {isAdmin && (
        <div
          aria-label="Alternar entre cadastro e lista de bobinas"
          className="mobile-view-switch"
          role="tablist"
        >
          <button
            aria-selected={mobileView === 'list'}
            className={`mobile-view-btn${mobileView === 'list' ? ' active' : ''}`}
            role="tab"
            type="button"
            onClick={() => setMobileView('list')}
          >
            Bobinas ({filteredCoils.length})
          </button>
          <button
            aria-selected={mobileView === 'form'}
            className={`mobile-view-btn${mobileView === 'form' ? ' active' : ''}`}
            role="tab"
            type="button"
            onClick={() => setMobileView('form')}
          >
            {editRequest ? 'Editar' : 'Cadastrar'}
          </button>
        </div>
      )}

      {isAdmin && (
        <CoilForm
          key={editRequest ? `edit-${editRequest.seq}` : 'create'}
          desktopHidden={!formOpen && !editRequest}
          editRequest={editRequest}
          recentManufacturers={recentManufacturers}
          todayStr={todayStr}
          visible={mobileView === 'form'}
          onCancelEdit={() => {
            setEditRequest(null);
            setFormOpen(false);
            setMobileView('list');
          }}
          onCloseForm={() => setFormOpen(false)}
          onCreateCoil={async (payload) => {
            const ok = await onSaveCoil(payload);
            if (ok) setPage(0);
            return ok;
          }}
          onNotify={onNotify}
          onRequestUpdateCoil={(coil, payload) =>
            setPendingAction({ type: 'edit', coil, payload })
          }
        />
      )}

      <section
        className={`card${isAdmin && mobileView !== 'list' ? ' mobile-pane-hidden' : ''}`}
      >
        <div className="sectionhead">
          <h2>Bobinas salvas por dia</h2>
          <div className="tools">
            {isAdmin && (
              <button
                aria-expanded={formOpen || !!editRequest}
                className="btn small desktop-only-btn"
                id="toggleCoilFormBtn"
                type="button"
                onClick={() => {
                  if (editRequest) {
                    setEditRequest(null);
                    setFormOpen(false);
                  } else {
                    setFormOpen((prev) => !prev);
                  }
                }}
              >
                {formOpen || editRequest ? 'Ocultar cadastro' : '+ Cadastrar bobina'}
              </button>
            )}
            <select
              aria-label="Mês para relatório mensal de bobinas"
              className="print-operator-select"
              id="coilReportMonthSelect"
              value={activeReportMonth}
              onChange={(e) => setReportMonth(e.target.value)}
            >
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {fmtMonthYear(ym)}
                </option>
              ))}
            </select>
            <button
              className="btn secondary small"
              disabled={exporting}
              id="monthlyCoilsReportBtn"
              type="button"
              onClick={handleOpenMonthlyReport}
            >
              Relatório mensal
            </button>
            <button
              className="btn secondary small"
              disabled={exporting}
              id="pdfCoilsBtn"
              type="button"
              onClick={() => handlePdf(false)}
            >
              PDF
            </button>
            <button
              className="btn secondary small"
              disabled={exporting}
              id="printCoilsBtn"
              type="button"
              onClick={() => handlePdf(true)}
            >
              Imprimir
            </button>
          </div>
        </div>

        {coilsLoaded && !coilsLoading && !coilsError && (
          <div aria-label="Bobinas em uso por máquina" className="machine-status-grid">
            {activeByMachine.map(({ machineNumber, coil, isActive }) => (
              <button
                key={machineNumber}
                aria-label={`Máquina ${machineNumber}, ${isActive ? 'em funcionamento' : 'máquina parada'}, ${coil ? `em uso: bobina ${coil.gauge} mm ${coil.manufacturer}` : 'livre'}. Abrir opções`}
                className={`machine-status-card machine-status-card-button${coil ? ' has-coil' : ''}${!isActive ? ' machine-inactive' : ''}`}
                disabled={!isAdmin}
                type="button"
                onClick={() => {
                  setSelectedCoilId('');
                  setMaterialOptionsOpen(false);
                  setFinishCurrentCoil(false);
                  setMachineDialog({ machineNumber, coil });
                }}
              >
                <div className="machine-status-head">
                  <span className="machine-status-title">Máquina {machineNumber}</span>
                  <span className="machine-status-state">
                    {isActive ? 'Em funcionamento' : 'Máquina parada'}
                  </span>
                </div>
                {coil ? (
                  <div className="machine-status-body">
                    <strong className={gaugeTextClass(coil.gauge)}>
                      {coil.gauge} mm
                    </strong>
                    <span className="machine-status-maker" title={coil.manufacturer}>
                      {coil.manufacturer}
                    </span>
                  </div>
                ) : (
                  <div className="machine-status-empty">Sem bobina em uso</div>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="production-filters-bar">
          <div className="field coil-search-field search-input-wrap">
            <Search aria-hidden="true" className="search-icon" size={16} />
            <input
              aria-label="Buscar bobina por data, NF, série, fabricante ou bitola"
              id="coilSearch"
              maxLength={80}
              placeholder="Buscar: data, NF, série, fabricante ou bitola"
              type="search"
              value={coilSearch}
              onChange={(e) => {
                setCoilSearch(e.target.value);
                setPage(0);
                setSearchExpandedDays({});
              }}
            />
          </div>
          <div
            aria-label="Filtrar bobinas por status"
            className="period-filter-group"
            role="group"
          >
            {(
              [
                { value: 'all', label: 'Todas' },
                { value: 'active', label: 'Em uso' },
                { value: 'finished', label: 'Finalizadas' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                aria-pressed={coilStatusFilter === opt.value}
                className={`period-filter-btn${coilStatusFilter === opt.value ? ' active' : ''}`}
                type="button"
                onClick={() => {
                  setCoilStatusFilter(opt.value);
                  setPage(0);
                  setSearchExpandedDays({});
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <select
            aria-label="Filtrar lista de bobinas por mês"
            className="coil-month-filter"
            id="coilMonthFilter"
            value={coilMonthFilter}
            onChange={(e) => {
              setCoilMonthFilter(e.target.value);
              setPage(0);
              setSearchExpandedDays({});
            }}
          >
            <option value="all">Todos os meses</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {fmtMonthYear(ym)}
              </option>
            ))}
          </select>
        </div>

        {coilsLoaded && !coilsLoading && !coilsError && coilRows.length > 0 && (
          <div className="coil-date-list-toggle-wrap">
            <button
              aria-controls="coilsRecords"
              aria-expanded={showDateList}
              className="btn secondary small coil-date-list-toggle"
              type="button"
              onClick={() => setShowDateList((visible) => !visible)}
            >
              {showDateList ? 'Ocultar lista por data' : 'Ver lista por data'}
            </button>
          </div>
        )}

        {coilsLoading ? (
          <div className="empty" id="coilsRecords">
            Carregando bobinas…
          </div>
        ) : coilsError ? (
          <div className="empty" id="coilsRecords">
            {coilsError}
          </div>
        ) : !coilRows.length ? (
          <div className="empty" id="coilsRecords">
            Nenhuma bobina cadastrada.
          </div>
        ) : !filteredCoils.length ? (
          <div className="empty" id="coilsRecords">
            Nenhuma bobina encontrada para essa busca.
          </div>
        ) : showDateList ? (
          <div className="groups" id="coilsRecords">
            {shownDayGroups.map((group) => {
              const dateLabel =
                group.date === 'Sem data' ? 'Sem data' : fmtDate(group.date);
              const isExpanded = hasSearch
                ? searchExpandedDays[group.date] !== false
                : !!expandedDays[group.date];

              return (
                <section key={group.date} className="operator">
                  <button
                    aria-expanded={isExpanded}
                    className="operator-title operator-toggle"
                    type="button"
                    onClick={() => {
                      if (hasSearch) {
                        setSearchExpandedDays((prev) => ({
                          ...prev,
                          [group.date]: prev[group.date] === false,
                        }));
                      } else {
                        setExpandedDays((prev) => ({
                          ...prev,
                          [group.date]: !prev[group.date],
                        }));
                      }
                    }}
                  >
                    <span className="presence-name">
                      <span className="operator-btn-label">{dateLabel}</span>
                      <span aria-hidden="true" className="operator-chevron">
                        {isExpanded ? '▾' : '▸'}
                      </span>
                    </span>
                    <span className="count">
                      {group.coils.length}{' '}
                      {group.coils.length === 1 ? 'bobina' : 'bobinas'} •{' '}
                      {fmtKg(group.totalKg)}
                    </span>
                  </button>

                  {isExpanded && (
                    <>
                      <div className="coils-table-wrap">
                        <table className="coils-table">
                          <thead>
                            <tr>
                              <th>Máquina</th>
                              <th>Instalada em</th>
                              <th>Acabou em</th>
                              <th>Status</th>
                              <th>Bobina</th>
                              <th>Fabricante</th>
                              <th>NF</th>
                              <th>Série</th>
                              <th className="num">Peso (kg)</th>
                              <th>Origem do peso</th>
                              {isAdmin && <th />}
                            </tr>
                          </thead>
                          <tbody>
                            {group.coils.map((c) => (
                              <tr key={c.id}>
                                <td>{c.machine_number || '—'}</td>
                                <td>
                                  {c.installed_on
                                    ? fmtDate(c.installed_on)
                                    : 'Não informado'}
                                </td>
                                <td>{c.finished_on ? fmtDate(c.finished_on) : '—'}</td>
                                <td>
                                  {c.is_finalized === undefined
                                    ? 'Não informado'
                                    : c.is_finalized
                                      ? 'Finalizada'
                                      : 'Em uso'}
                                </td>
                                <td>
                                  <strong className={gaugeTextClass(c.gauge)}>
                                    {c.gauge} mm
                                  </strong>
                                </td>
                                <td>{c.manufacturer}</td>
                                <td>{c.invoice_number || '—'}</td>
                                <td>{c.invoice_series || '—'}</td>
                                <td className="num">{formatCoilWeights(c)}</td>
                                <td>{formatWeightSourceLabel(c.weight_source)}</td>
                                {isAdmin && (
                                  <td className="saved-actions">
                                    {!c.is_finalized && (
                                      <button
                                        className="btn secondary small"
                                        type="button"
                                        onClick={() => requestFinish(c)}
                                      >
                                        Confirmar que acabou
                                      </button>
                                    )}
                                    <button
                                      className="btn secondary small"
                                      type="button"
                                      onClick={() => startEdit(c)}
                                    >
                                      Editar
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="mobile-record-list">
                        {group.coils.map((c) => (
                          <article key={c.id} className="mobile-record-card">
                            <div
                              className={
                                c.weight_source === 'AMBOS'
                                  ? 'mobile-record-top mobile-coil-both'
                                  : 'mobile-record-top'
                              }
                            >
                              <div className="mobile-record-main">
                                <strong
                                  className={`mobile-record-gauge ${gaugeTextClass(c.gauge)}`}
                                >
                                  {c.gauge} mm
                                </strong>
                                <span aria-hidden="true" className="meta-sep">
                                  ·
                                </span>
                                <span className="mobile-record-measure">
                                  {c.manufacturer}
                                </span>
                              </div>
                              <div className="mobile-record-total">
                                {formatMobileCoilWeight(c)}
                              </div>
                            </div>
                            <div className="mobile-record-bottom">
                              <div className="mobile-record-meta">
                                <strong>
                                  Máquina {c.machine_number || '—'} ·{' '}
                                  {c.is_finalized === undefined
                                    ? 'Não informado'
                                    : c.is_finalized
                                      ? 'Finalizada'
                                      : 'Em uso'}
                                </strong>
                                <span>
                                  Colocada:{' '}
                                  {c.installed_on
                                    ? fmtDate(c.installed_on)
                                    : 'Não informado'}
                                </span>
                                <span>
                                  Acabou: {c.finished_on ? fmtDate(c.finished_on) : '—'}
                                </span>
                                <span>NF {c.invoice_number || '—'}</span>
                                <span aria-hidden="true" className="meta-sep">
                                  ·
                                </span>
                                <span>Série {c.invoice_series || '—'}</span>
                                <span aria-hidden="true" className="meta-sep">
                                  ·
                                </span>
                                <span>{formatWeightSourceLabel(c.weight_source)}</span>
                              </div>
                              {isAdmin && (
                                <div className="mobile-record-actions">
                                  {!c.is_finalized && (
                                    <button
                                      className="btn secondary small"
                                      type="button"
                                      onClick={() => requestFinish(c)}
                                    >
                                      Confirmar que acabou
                                    </button>
                                  )}
                                  <button
                                    className="btn secondary small"
                                    type="button"
                                    onClick={() => startEdit(c)}
                                  >
                                    Editar
                                  </button>
                                </div>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    </>
                  )}
                </section>
              );
            })}

            <PaginationBar
              currentPage={currentPage}
              itemUnit="dias"
              pageCount={pageCount}
              pageSize={COILS_PAGE_SIZE}
              totalItems={dayGroups.length}
              onPageChange={setPage}
            />
          </div>
        ) : null}
      </section>

      <PdfPreviewDialog
        preview={pdfPreview}
        selectedMonth={
          pdfPreview?.type === 'coils-monthly' ? activeReportMonth : undefined
        }
        onChangeMonth={
          pdfPreview?.type === 'coils-monthly'
            ? (nextMonth) => {
                setReportMonth(nextMonth);
                void createCoilsMonthlyPdfPreview(
                  coilRows,
                  nextMonth,
                  availableMonths,
                  onNotify
                ).then((nextPreview) => {
                  if (nextPreview) setPdfPreview(nextPreview);
                });
              }
            : undefined
        }
        onClose={() => setPdfPreview(null)}
        onNotify={onNotify}
      />

      {machineDialog && (
        <dialog
          ref={machineDialogRef}
          aria-labelledby="machineDialogTitle"
          className="confirm-dialog machine-change-dialog"
          onCancel={(event) => {
            event.preventDefault();
            setMachineDialog(null);
          }}
          onClose={() => {
            if (machineDialog) setMachineDialog(null);
          }}
        >
          <h2 id="machineDialogTitle">
            Máquina {machineDialog.machineNumber} ·{' '}
            {machineDialog.coil ? 'trocar material' : 'colocar material'}
          </h2>
          {machineDialog.coil && (
            <p>
              Em uso:{' '}
              <strong>
                {machineDialog.coil.gauge} mm · {machineDialog.coil.manufacturer}
              </strong>
            </p>
          )}
          {(() => {
            const machineStatus = machineStatuses.find(
              (status) => status.machine_number === machineDialog.machineNumber
            );
            const isActive = machineStatus?.is_active !== false;
            return (
              <section
                className="machine-status-dialog-section"
                aria-label="Status da máquina"
              >
                <p className="machine-status-dialog-current">
                  Status atual:{' '}
                  <strong>{isActive ? 'Em funcionamento' : 'Máquina parada'}</strong>
                </p>
                {machineStatusError && <p role="alert">{machineStatusError}</p>}
                {isAdmin && (
                  <button
                    aria-label={`${isActive ? 'Marcar máquina parada' : 'Marcar em funcionamento'}: máquina ${machineDialog.machineNumber}`}
                    className="btn secondary small machine-status-dialog-toggle"
                    type="button"
                    disabled={machineStatuses.length !== 5}
                    onClick={() =>
                      void onUpdateMachineStatus(machineDialog.machineNumber, !isActive)
                    }
                  >
                    {isActive ? 'Máquina parada' : 'Em funcionamento'}
                  </button>
                )}
              </section>
            );
          })()}
          {machineDialog.coil && (
            <fieldset className="machine-change-options">
              <legend>O material atual acabou?</legend>
              <label>
                <input
                  checked={!finishCurrentCoil}
                  name="finishCurrentCoil"
                  type="radio"
                  onChange={() => setFinishCurrentCoil(false)}
                />
                Não, vou trocar antes de acabar
              </label>
              <label>
                <input
                  checked={finishCurrentCoil}
                  name="finishCurrentCoil"
                  type="radio"
                  onChange={() => setFinishCurrentCoil(true)}
                />
                Sim, acabou
              </label>
            </fieldset>
          )}
          <span className="machine-change-label" id="machineCoilSelectLabel">
            {machineDialog.coil ? 'Material que vai entrar' : 'Material para colocar'}
          </span>
          <div className="machine-material-picker">
            <button
              aria-controls="machineCoilOptions"
              aria-expanded={materialOptionsOpen}
              aria-labelledby="machineCoilSelectLabel machineCoilSelectedLabel"
              className="machine-assign-select machine-material-picker-trigger"
              id="machineCoilSelect"
              type="button"
              onClick={() => setMaterialOptionsOpen((open) => !open)}
            >
              <span id="machineCoilSelectedLabel">
                {unassignedCoils.find((coil) => String(coil.id) === selectedCoilId)
                  ? `${unassignedCoils.find((coil) => String(coil.id) === selectedCoilId)?.gauge} mm · ${unassignedCoils.find((coil) => String(coil.id) === selectedCoilId)?.manufacturer}`
                  : 'Selecione um material cadastrado'}
              </span>
              <span aria-hidden="true" className="machine-material-chevron">
                {materialOptionsOpen ? '▴' : '▾'}
              </span>
            </button>
            {materialOptionsOpen && (
              <div
                className="machine-material-options"
                id="machineCoilOptions"
                role="listbox"
                aria-labelledby="machineCoilSelectLabel"
              >
                {unassignedCoils.map((availableCoil) => {
                  const optionId = String(availableCoil.id);
                  const label = `${availableCoil.gauge} mm · ${availableCoil.manufacturer}${availableCoil.invoice_number ? ` · NF ${availableCoil.invoice_number}` : ''}`;
                  return (
                    <button
                      key={availableCoil.id}
                      aria-selected={selectedCoilId === optionId}
                      className="machine-material-option"
                      role="option"
                      type="button"
                      onClick={() => {
                        setSelectedCoilId(optionId);
                        setMaterialOptionsOpen(false);
                      }}
                    >
                      <span>{label}</span>
                      <span aria-hidden="true" className="machine-material-option-mark">
                        {selectedCoilId === optionId ? '✓' : ''}
                      </span>
                    </button>
                  );
                })}
                {!unassignedCoils.length && (
                  <p className="machine-change-note machine-material-empty">
                    Não há material livre cadastrado.
                  </p>
                )}
              </div>
            )}
          </div>
          {!unassignedCoils.length && (
            <p className="machine-change-note">
              Não há outro material sem máquina atribuída.
            </p>
          )}
          <div className="confirm-actions">
            <button
              className="btn secondary"
              type="button"
              onClick={() => setMachineDialog(null)}
            >
              Cancelar
            </button>
            <button
              className="btn primary"
              disabled={!selectedCoilId}
              type="button"
              onClick={() => {
                const nextCoil = unassignedCoils.find(
                  (item) => String(item.id) === selectedCoilId
                );
                if (!nextCoil || !machineDialog) return;
                void (async () => {
                  const currentCoil = machineDialog.coil;
                  if (currentCoil) {
                    const currentOk = finishCurrentCoil
                      ? await onUpdateCoil(currentCoil.id, {
                          is_finalized: true,
                          finished_on: todayStr,
                        })
                      : await onUpdateCoil(currentCoil.id, {
                          machine_number: null,
                        });
                    if (!currentOk) return;
                    setMachineDialog((previous) =>
                      previous ? { ...previous, coil: null } : previous
                    );
                  }
                  const nextOk = await onUpdateCoil(nextCoil.id, {
                    machine_number: machineDialog.machineNumber,
                    installed_on: todayStr,
                    is_finalized: false,
                    finished_on: null,
                  });
                  if (!nextOk) {
                    onNotify(
                      currentCoil
                        ? finishCurrentCoil
                          ? 'O material atual foi finalizado, mas não foi possível colocar o próximo.'
                          : 'O material anterior foi liberado, mas não foi possível colocar o próximo.'
                        : 'Não foi possível colocar o material na máquina.'
                    );
                    return;
                  }
                  onNotify(
                    `Material colocado na máquina ${machineDialog.machineNumber}`
                  );
                  setMachineDialog(null);
                  setSelectedCoilId('');
                  setFinishCurrentCoil(false);
                })();
              }}
            >
              Confirmar troca
            </button>
          </div>
        </dialog>
      )}

      <ConfirmDialog
        acceptLabel={pendingAction?.type === 'edit' ? 'Sim, salvar' : 'Sim, acabou'}
        message={
          pendingAction?.type === 'edit'
            ? `Confirma a edição? Máquina ${pendingAction.payload.machine_number}, bobina ${pendingAction.payload.gauge} mm, ${pendingAction.payload.manufacturer}, NF ${pendingAction.payload.invoice_number}, colocada em ${fmtDate(pendingAction.payload.installed_on || '')}, ${pendingAction.payload.is_finalized ? `finalizada em ${fmtDate(pendingAction.payload.finished_on || '')}` : 'em uso'}.`
            : pendingAction?.type === 'finish'
              ? `Confirma que a bobina da máquina ${pendingAction.coil.machine_number || '—'} acabou? A data de hoje será registrada.`
              : ''
        }
        open={!!pendingAction}
        title={
          pendingAction?.type === 'edit' ? 'Confirmar edição' : 'Confirmar encerramento'
        }
        onCancel={() => setPendingAction(null)}
        onConfirm={() => void confirmPendingAction()}
      />
    </section>
  );
}
