import { useEffect, useMemo, useRef, useState } from 'react';
import {
  GAUGES,
  KINDS,
  MESSAGES,
  OPERATORS,
  fmtDate,
  fmtMonthYear,
  gaugeTextClass,
  isGaugeType,
  isOperatorName,
  isPackageKind,
  rowDate,
  validDate,
} from '../constants';
import {
  isValidProductionSpecialKind,
  validateProductionField,
  validateProductionForm,
  type ProductionFieldId,
} from '../lib/validation';
import type {
  AppProfile,
  GaugeType,
  OperatorName,
  PackageKind,
  ProductionRow,
  ProductionSavePayload,
  RecordId,
} from '../types';

export interface EditProductionRequest {
  row: ProductionRow;
  seq: number;
}

interface ProductionFormProps {
  profile: AppProfile | null;
  isAdmin: boolean;
  todayStr: string;
  currentMonth: string;
  mobileHidden: boolean;
  editRequest: EditProductionRequest | null;
  repeatRequest?: EditProductionRequest | null;
  recentMeasures?: string[];
  onCancelEdit: () => void;
  onSaveProduction: (
    params: ProductionSavePayload
  ) => Promise<{ ok: boolean; savedId?: RecordId }>;
  onSavedSuccess: (info: {
    wasEdit: boolean;
    operator: OperatorName;
    productionDate: string;
    gauge: GaugeType;
    measure: string;
    packageType: PackageKind;
    piecesPerUnit: number;
    units: number;
    savedId?: RecordId;
  }) => void;
  onNotify: (msg: string) => void;
}

export function ProductionForm({
  profile,
  isAdmin,
  todayStr,
  currentMonth,
  mobileHidden,
  editRequest,
  repeatRequest = null,
  recentMeasures = [],
  onCancelEdit,
  onSaveProduction,
  onSavedSuccess,
  onNotify,
}: ProductionFormProps) {
  const isEditMode = !!(editRequest && isAdmin);
  const prefillRow = isEditMode
    ? editRequest.row
    : repeatRequest
      ? repeatRequest.row
      : null;

  const [date, setDate] = useState(() =>
    isEditMode && prefillRow ? rowDate(prefillRow.production_date) : todayStr
  );
  const [dateTouched, setDateTouched] = useState(() => isEditMode);
  const [operator, setOperator] = useState<OperatorName>(() =>
    prefillRow && isOperatorName(prefillRow.operator) ? prefillRow.operator : 'Fernando'
  );
  const [kind, setKind] = useState<PackageKind>(() =>
    prefillRow && isPackageKind(prefillRow.package_type)
      ? prefillRow.package_type
      : 'PACOTE'
  );
  const [measure, setMeasure] = useState(() => prefillRow?.measure || '');
  const [gauge, setGauge] = useState<GaugeType>(() =>
    prefillRow && isGaugeType(prefillRow.gauge) ? prefillRow.gauge : '3,8'
  );
  const [pieces, setPieces] = useState(() =>
    prefillRow ? String(prefillRow.pieces_per_unit) : ''
  );
  const [units, setUnits] = useState(() =>
    isEditMode && prefillRow ? String(prefillRow.units) : ''
  );
  const [editingId, setEditingId] = useState<RecordId | null>(() =>
    isEditMode && prefillRow ? prefillRow.id : null
  );
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<ProductionFieldId, string>>
  >({});

  const [confirmModalOpen, setConfirmModalOpen] = useState(false);

  const dateRef = useRef<HTMLInputElement>(null);
  const operatorRef = useRef<HTMLButtonElement>(null);
  const kindRef = useRef<HTMLButtonElement>(null);
  const beforeSpecialKindRef = useRef<{
    gauge: GaugeType;
    pieces: string;
  } | null>(null);
  const measureRef = useRef<HTMLInputElement>(null);
  const gaugeRef = useRef<HTMLButtonElement>(null);
  const piecesRef = useRef<HTMLInputElement>(null);
  const unitsRef = useRef<HTMLInputElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const confirmBtnRef = useRef<HTMLButtonElement>(null);

  const effectiveDate =
    editingId !== null
      ? date
      : !dateTouched || !date || date.slice(0, 7) < currentMonth
        ? todayStr
        : date;

  useEffect(() => {
    const dlg = confirmDialogRef.current;
    if (!dlg) return;
    if (confirmModalOpen && !dlg.open) {
      dlg.showModal();
      confirmBtnRef.current?.focus();
    } else if (!confirmModalOpen && dlg.open) {
      dlg.close();
    }
  }, [confirmModalOpen]);

  const computedTotal = useMemo(() => {
    const p = Number(pieces) || 0;
    const u = Number(units) || 0;
    return (p * u).toLocaleString('pt-BR');
  }, [pieces, units]);

  const getActiveOperator = (): OperatorName => {
    if (isAdmin) return operator;
    return profile && isOperatorName(profile.display_name)
      ? profile.display_name
      : 'Fernando';
  };

  const getFormValues = (
    overrides?: Partial<{
      date: string;
      operator: string;
      kind: PackageKind;
      measure: string;
      gauge: GaugeType;
      pieces: string;
      units: string;
    }>
  ) => ({
    date: overrides?.date ?? effectiveDate,
    operator: overrides?.operator ?? getActiveOperator(),
    kind: overrides?.kind ?? kind,
    measure: overrides?.measure ?? measure,
    gauge: overrides?.gauge ?? gauge,
    pieces: overrides?.pieces ?? pieces,
    units: overrides?.units ?? units,
  });

  const checkField = (
    id: ProductionFieldId,
    overrides?: Parameters<typeof getFormValues>[0]
  ): boolean => {
    const msg = validateProductionField(id, getFormValues(overrides));
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (msg) {
        next[id] = msg;
      } else {
        delete next[id];
      }
      return next;
    });
    return !msg;
  };

  const focusField = (id: ProductionFieldId) => {
    const map: Record<ProductionFieldId, React.RefObject<HTMLElement | null>> = {
      date: dateRef,
      operator: operatorRef,
      kind: kindRef,
      measure: measureRef,
      gauge: gaugeRef,
      pieces: piecesRef,
      units: unitsRef,
    };
    map[id]?.current?.focus();
  };

  const activeSequence = (): ProductionFieldId[] => {
    const fields: ProductionFieldId[] = [
      'date',
      'operator',
      'kind',
      'gauge',
      'measure',
      'pieces',
      'units',
    ];
    return fields.filter((k) => k !== 'operator' || isAdmin);
  };

  const handleFieldEnter = (
    id: ProductionFieldId,
    e: React.KeyboardEvent<HTMLElement>
  ) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
    e.preventDefault();
    const seq = activeSequence();
    const idx = seq.indexOf(id);
    const nextField = idx >= 0 ? seq[idx + 1] : undefined;
    if (nextField) {
      focusField(nextField);
    } else if (id === 'units') {
      handleRequestConfirmation();
    }
  };

  const applyKindValue = (nextKind: PackageKind) => {
    setKind(nextKind);
    let nextGauge: GaugeType = gauge;
    let nextPieces = pieces;
    if (isValidProductionSpecialKind(nextKind) && !isValidProductionSpecialKind(kind)) {
      beforeSpecialKindRef.current = { gauge, pieces };
    }
    if (nextKind === 'M.LIVRE') {
      nextGauge = '4,2';
      nextPieces = '';
      setGauge('4,2');
      setPieces('');
    } else if (nextKind === 'CAIXA') {
      nextGauge = '4,2';
      nextPieces = '250';
      setGauge('4,2');
      setPieces('250');
    } else if (isValidProductionSpecialKind(kind) && beforeSpecialKindRef.current) {
      const before = beforeSpecialKindRef.current;
      if (gauge === '4,2') {
        nextGauge = before.gauge;
        setGauge(before.gauge);
      }
      if (pieces === '' || (kind === 'CAIXA' && pieces === '250')) {
        nextPieces = before.pieces;
        setPieces(before.pieces);
      }
      beforeSpecialKindRef.current = null;
    }

    checkField('kind', { kind: nextKind, gauge: nextGauge, pieces: nextPieces });
    checkField('gauge', { gauge: nextGauge });
    if (nextPieces) {
      checkField('pieces', { pieces: nextPieces });
    } else {
      setFieldErrors((prev) => {
        if (!prev.pieces) return prev;
        const next = { ...prev };
        delete next.pieces;
        return next;
      });
    }
  };

  const resetForm = (
    preserveDate = false,
    operatorToKeep: OperatorName | null = null,
    keepChoices: { gauge: GaugeType; kind: PackageKind } | null = null
  ) => {
    beforeSpecialKindRef.current = null;
    setEditingId(null);
    setDate((prev) => (preserveDate && validDate(prev) ? prev : todayStr));
    setDateTouched(preserveDate);
    setGauge((prev) =>
      keepChoices && isGaugeType(keepChoices.gauge)
        ? keepChoices.gauge
        : isGaugeType(prev)
          ? prev
          : '3,8'
    );
    setMeasure('');
    setKind(() =>
      keepChoices && isPackageKind(keepChoices.kind) ? keepChoices.kind : 'PACOTE'
    );
    setPieces('');
    setUnits('');
    setFieldErrors({});
    if (isAdmin) {
      setOperator(
        operatorToKeep && isOperatorName(operatorToKeep) ? operatorToKeep : 'Fernando'
      );
    } else if (profile && isOperatorName(profile.display_name)) {
      setOperator(profile.display_name);
    }
  };

  const handleRequestConfirmation = () => {
    const { errors, firstInvalid } = validateProductionForm(
      activeSequence(),
      getFormValues()
    );
    setFieldErrors(errors);

    if (firstInvalid) {
      focusField(firstInvalid);
      onNotify(MESSAGES.requiredFields);
      return;
    }
    setConfirmModalOpen(true);
  };

  const executeSave = async () => {
    setConfirmModalOpen(false);
    if (!profile || profile.role === 'administration') return;

    const p = Number(pieces);
    const u = Number(units);
    const op = getActiveOperator();

    if (
      !Number.isSafeInteger(p) ||
      p < 1 ||
      !Number.isSafeInteger(u) ||
      u < 1 ||
      !Number.isSafeInteger(p * u) ||
      p * u > 2147483647
    ) {
      onNotify('Informe quantidades inteiras válidas (total máximo: 2.147.483.647)');
      return;
    }

    const trimmedMeasure = measure.trim();
    if (
      !validDate(effectiveDate) ||
      !isOperatorName(op) ||
      !isGaugeType(gauge) ||
      !trimmedMeasure ||
      trimmedMeasure.length > 40 ||
      /[<>]/.test(trimmedMeasure) ||
      !isPackageKind(kind)
    ) {
      onNotify('Preencha uma medida válida do estribo');
      return;
    }

    const wasEdit = editingId !== null;
    const savedDate = effectiveDate;
    const savedChoices = { gauge, kind };
    const currentEditingId = editingId;

    setSaving(true);
    try {
      const res = await onSaveProduction({
        editingId: currentEditingId,
        production_date: savedDate,
        operator: op,
        gauge,
        measure: trimmedMeasure,
        package_type: kind,
        pieces_per_unit: p,
        units: u,
      });

      if (res.ok) {
        resetForm(!wasEdit, op, savedChoices);
        onSavedSuccess({
          wasEdit,
          operator: op,
          productionDate: savedDate,
          gauge,
          measure: trimmedMeasure,
          packageType: kind,
          piecesPerUnit: p,
          units: u,
          savedId: res.savedId,
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <aside
        className={`production-sidebar${mobileHidden ? ' mobile-pane-hidden' : ''}${kind === 'M.LIVRE' ? ' mlivre-active' : ''}${kind === 'PACOTE' ? ' package-active' : ''}`}
      >
        <section className="card sidebar-identity-card" id="identityCard">
          <h3 className="identity-section-title">IDENTIFICAÇÃO DO LANÇAMENTO</h3>
          <div className="grid">
            <div
              className={`field identity-field${fieldErrors.date ? ' is-invalid' : ''}`}
              data-label="Data"
              data-error={fieldErrors.date || undefined}
            >
              <input
                ref={dateRef}
                aria-invalid={fieldErrors.date ? 'true' : undefined}
                aria-label="Data"
                aria-required="true"
                id="date"
                required
                type="date"
                value={effectiveDate}
                onBlur={() => {
                  if (effectiveDate) checkField('date');
                }}
                onChange={(e) => {
                  setDate(e.target.value);
                  setDateTouched(true);
                  checkField('date', { date: e.target.value });
                }}
                onKeyDown={(e) => handleFieldEnter('date', e)}
              />
            </div>

            {isAdmin ? (
              <div
                className={`field identity-field identity-operator-field${fieldErrors.operator ? ' is-invalid' : ''}`}
                data-error={fieldErrors.operator || undefined}
                data-label="Responsável"
                id="operatorWrap"
              >
                <div
                  aria-invalid={fieldErrors.operator ? 'true' : undefined}
                  aria-label="Responsável"
                  aria-required="true"
                  className="segmented-group segmented-3"
                  id="operator"
                  role="radiogroup"
                >
                  {OPERATORS.map((op, idx) => {
                    const selected = operator === op;
                    const opClass =
                      op === 'Fernando'
                        ? 'operator-fernando'
                        : op === 'Angelo'
                          ? 'operator-angelo'
                          : 'operator-denerval';
                    return (
                      <button
                        key={op}
                        ref={idx === 0 ? operatorRef : undefined}
                        aria-checked={selected}
                        className={`seg-btn ${opClass}${selected ? ' is-active' : ''}`}
                        role="radio"
                        type="button"
                        onClick={() => {
                          setOperator(op);
                          checkField('operator', { operator: op });
                        }}
                      >
                        {op}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className="field identity-field"
                data-label="Responsável"
                id="operatorStatic"
              >
                <div className="total" id="operatorName">
                  {profile?.display_name || ''}
                </div>
              </div>
            )}
          </div>
          {validDate(effectiveDate) && effectiveDate.slice(0, 7) < currentMonth && (
            <p className="date-archive-hint">
              Esta data pertence a {fmtMonthYear(effectiveDate.slice(0, 7))} e aparecerá
              no Histórico mensal, calculado a partir dos lançamentos existentes.
            </p>
          )}
        </section>

        <section className="card sidebar-form-card" id="formCard">
          <h2 id="formTitle">
            {editingId !== null ? 'Alterar produção' : 'Registrar produção'}
          </h2>
          <section
            aria-label="Configuração do lançamento"
            className="production-form-section package-gauge-section"
          >
            <h3 className="form-section-title">CONFIGURAÇÃO</h3>
            <div className="grid production-config-grid">
              <div
                className={`field config-choice-field${fieldErrors.kind ? ' is-invalid' : ''}`}
                data-error={fieldErrors.kind || undefined}
                data-label="Pacote"
              >
                <div
                  aria-invalid={fieldErrors.kind ? 'true' : undefined}
                  aria-label="Pacote"
                  aria-required="true"
                  className="segmented-group segmented-2x2"
                  id="kind"
                  role="radiogroup"
                >
                  {KINDS.map((k, idx) => {
                    const selected = kind === k;
                    return (
                      <button
                        key={k}
                        ref={idx === 0 ? kindRef : undefined}
                        aria-checked={selected}
                        className={`seg-btn${selected ? ' is-active' : ''}`}
                        role="radio"
                        type="button"
                        onClick={() => applyKindValue(k)}
                      >
                        {k}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div
                className={`field config-choice-field${fieldErrors.gauge ? ' is-invalid' : ''}`}
                data-error={fieldErrors.gauge || undefined}
                data-label="Bitola"
              >
                <div
                  aria-invalid={fieldErrors.gauge ? 'true' : undefined}
                  aria-label="Bitola"
                  aria-required="true"
                  className="segmented-group segmented-4"
                  id="gauge"
                  role="radiogroup"
                >
                  {GAUGES.map((g, idx) => {
                    const selected = gauge === g;
                    return (
                      <button
                        key={g}
                        ref={idx === 0 ? gaugeRef : undefined}
                        aria-checked={selected}
                        className={`seg-btn ${gaugeTextClass(g)}${selected ? ' is-active' : ''}`}
                        role="radio"
                        type="button"
                        onClick={() => {
                          setGauge(g);
                          checkField('gauge', { gauge: g });
                        }}
                      >
                        {g}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
          <section
            aria-label="Dados do registro"
            className="production-form-section record-fields-section"
          >
            <h3 className="form-section-title">DADOS DO REGISTRO</h3>
            <div className="grid production-entry-grid">
              <div
                className={`field measure-field${fieldErrors.measure ? ' is-invalid' : ''}`}
                data-error={fieldErrors.measure || undefined}
              >
                <input
                  ref={measureRef}
                  aria-invalid={fieldErrors.measure ? 'true' : undefined}
                  aria-label="ESTRIBO"
                  aria-required="true"
                  autoComplete="off"
                  id="measure"
                  list={recentMeasures.length > 0 ? 'recentMeasuresList' : undefined}
                  maxLength={40}
                  placeholder="ESTRIBO"
                  required
                  type="text"
                  value={measure}
                  onBlur={() => {
                    if (measure) checkField('measure');
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setMeasure(val);
                    checkField('measure', { measure: val });
                  }}
                  onKeyDown={(e) => handleFieldEnter('measure', e)}
                />
                {recentMeasures.length > 0 && (
                  <datalist id="recentMeasuresList">
                    {recentMeasures.map((m) => (
                      <option key={m} value={m} />
                    ))}
                  </datalist>
                )}
              </div>

              <div
                className={`field${fieldErrors.pieces ? ' is-invalid' : ''}`}
                data-error={fieldErrors.pieces || undefined}
              >
                <input
                  ref={piecesRef}
                  aria-invalid={fieldErrors.pieces ? 'true' : undefined}
                  aria-label="QUANTIDADE DE ESTRIBOS"
                  aria-required="true"
                  id="pieces"
                  inputMode="numeric"
                  min={1}
                  placeholder="QTD. ESTRIBOS"
                  required
                  step={1}
                  type="number"
                  value={pieces}
                  onBlur={() => {
                    if (pieces) checkField('pieces');
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setPieces(val);
                    checkField('pieces', { pieces: val });
                  }}
                  onKeyDown={(e) => handleFieldEnter('pieces', e)}
                />
              </div>

              <div
                className={`field${fieldErrors.units ? ' is-invalid' : ''}`}
                data-error={fieldErrors.units || undefined}
              >
                <input
                  ref={unitsRef}
                  aria-invalid={fieldErrors.units ? 'true' : undefined}
                  aria-label="QUANTIDADE DE PACOTES"
                  aria-required="true"
                  id="units"
                  inputMode="numeric"
                  min={1}
                  placeholder="QTD. PACOTES"
                  required
                  step={1}
                  type="number"
                  value={units}
                  onBlur={() => {
                    if (units) checkField('units');
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setUnits(val);
                    checkField('units', { units: val });
                  }}
                  onKeyDown={(e) => handleFieldEnter('units', e)}
                />
              </div>

              <div className="field total-field">
                <div aria-label="TOTAL" className="total" id="total">
                  <span className="total-label">Total</span>
                  <span className="total-value">{computedTotal}</span>
                </div>
              </div>
            </div>
          </section>

          <div className="actions">
            {(editingId !== null || repeatRequest !== null) && (
              <button
                className="btn secondary"
                id="cancelBtn"
                type="button"
                onClick={() => {
                  resetForm(false);
                  onCancelEdit();
                }}
              >
                {editingId !== null ? 'Cancelar' : 'Limpar'}
              </button>
            )}
            <button
              className="btn"
              disabled={saving}
              id="saveBtn"
              type="button"
              onClick={handleRequestConfirmation}
            >
              {saving
                ? 'Salvando…'
                : editingId !== null
                  ? 'Salvar alterações'
                  : 'Salvar produção'}
            </button>
          </div>
        </section>
      </aside>

      <dialog
        ref={confirmDialogRef}
        aria-describedby="productionConfirmHint"
        aria-labelledby="productionConfirmTitle"
        className="confirm-dialog"
        id="productionConfirm"
        onCancel={(e) => {
          e.preventDefault();
          setConfirmModalOpen(false);
        }}
        onClose={() => {
          if (confirmModalOpen) setConfirmModalOpen(false);
        }}
      >
        <h2 id="productionConfirmTitle">Confirme os dados da produção</h2>
        <p id="productionConfirmHint">
          Confira antes de registrar. Nada será salvo até tocar no botão.
        </p>
        <dl className="production-confirm-list" id="productionConfirmDetails">
          <dt>Operador</dt>
          <dd>{getActiveOperator() || '—'}</dd>
          <dt>Data</dt>
          <dd>{effectiveDate ? fmtDate(effectiveDate) : '—'}</dd>
          <dt>Tipo de pacote</dt>
          <dd>{kind || '—'}</dd>
          <dt>Estribo</dt>
          <dd>{measure.trim() || '—'}</dd>
          <dt>Bitola</dt>
          <dd>{gauge ? `${gauge} mm` : '—'}</dd>
          <dt>Quantidade de estribos</dt>
          <dd>{Number(pieces || 0).toLocaleString('pt-BR')}</dd>
          <dt>Quantidade de pacotes</dt>
          <dd>{Number(units || 0).toLocaleString('pt-BR')}</dd>
          <dt>Total de peças</dt>
          <dd>{computedTotal}</dd>
        </dl>
        <div className="confirm-actions">
          <button
            className="btn secondary"
            type="button"
            onClick={() => setConfirmModalOpen(false)}
          >
            Cancelar
          </button>
          <button
            ref={confirmBtnRef}
            className="btn"
            id="confirmProductionBtn"
            type="button"
            onClick={() => void executeSave()}
          >
            Confirmar e registrar
          </button>
        </div>
      </dialog>
    </>
  );
}
