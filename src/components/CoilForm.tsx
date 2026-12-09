import { useRef, useState } from 'react';
import {
  GAUGES,
  MESSAGES,
  WEIGHT_SOURCES,
  gaugeTextClass,
  isGaugeType,
  isWeightSource,
} from '../constants';
import { formatWeightSourceLabel } from '../lib/reports';
import {
  parseCoilWeight,
  validateCoilField,
  validateCoilForm,
  type CoilFieldId,
} from '../lib/validation';
import type {
  CoilCreatePayload,
  CoilRow,
  CoilUpdatePayload,
  GaugeType,
  WeightSource,
} from '../types';

export interface EditCoilRequest {
  coil: CoilRow;
  seq: number;
}

interface CoilFormProps {
  visible: boolean;
  desktopHidden?: boolean;
  todayStr: string;
  editRequest: EditCoilRequest | null;
  recentManufacturers?: string[];
  onCancelEdit: () => void;
  onCloseForm?: () => void;
  onCreateCoil: (payload: CoilCreatePayload) => Promise<boolean>;
  onRequestUpdateCoil: (coil: CoilRow, payload: CoilUpdatePayload) => void;
  onNotify: (msg: string) => void;
}

function getInitialCoilValues(editRequest: EditCoilRequest | null, todayStr: string) {
  if (!editRequest) {
    return {
      editingCoil: null as CoilRow | null,
      gauge: '' as GaugeType | '',
      manufacturer: '',
      source: 'ETIQUETA' as WeightSource,
      labelWeight: '',
      scaleWeight: '',
      invoiceNumber: '',
      invoiceSeries: '',
      machine: '',
      waitingMachine: false,
      installedOn: todayStr,
      installedOnTouched: false,
      editingFinalized: false,
      finishedOn: '',
    };
  }

  const { coil } = editRequest;
  const source: WeightSource = isWeightSource(coil.weight_source)
    ? coil.weight_source
    : 'ETIQUETA';

  return {
    editingCoil: coil,
    gauge: isGaugeType(coil.gauge) ? coil.gauge : ('' as GaugeType | ''),
    manufacturer: coil.manufacturer,
    source,
    labelWeight:
      coil.weight_label_kg == null
        ? source === 'ETIQUETA'
          ? String(coil.weight_kg)
          : ''
        : String(coil.weight_label_kg),
    scaleWeight:
      coil.weight_scale_kg == null
        ? source === 'BALANCA'
          ? String(coil.weight_kg)
          : ''
        : String(coil.weight_scale_kg),
    invoiceNumber: coil.invoice_number || '',
    invoiceSeries: coil.invoice_series || '',
    machine: coil.machine_number ? String(coil.machine_number) : '',
    waitingMachine: !!coil.waiting_machine_4_or_5,
    installedOn: coil.installed_on || '',
    installedOnTouched: true,
    editingFinalized: !!coil.is_finalized,
    finishedOn: coil.finished_on || '',
  };
}

export function CoilForm({
  visible,
  desktopHidden = false,
  todayStr,
  editRequest,
  recentManufacturers = [],
  onCancelEdit,
  onCloseForm,
  onCreateCoil,
  onRequestUpdateCoil,
  onNotify,
}: CoilFormProps) {
  const initial = getInitialCoilValues(editRequest, todayStr);

  const [coilGauge, setCoilGauge] = useState<GaugeType | ''>(initial.gauge);
  const [coilManufacturer, setCoilManufacturer] = useState(initial.manufacturer);
  const [labelWeight, setLabelWeight] = useState(initial.labelWeight);
  const [scaleWeight, setScaleWeight] = useState(initial.scaleWeight);
  const [coilSource, setCoilSource] = useState<WeightSource>(initial.source);
  const [coilInvoiceNumber, setCoilInvoiceNumber] = useState(initial.invoiceNumber);
  const [coilInvoiceSeries, setCoilInvoiceSeries] = useState(initial.invoiceSeries);
  const [coilMachine, setCoilMachine] = useState(initial.machine);
  const [waitingMachine, setWaitingMachine] = useState(initial.waitingMachine);
  const [installedOn, setInstalledOn] = useState(initial.installedOn);
  const [installedOnTouched, setInstalledOnTouched] = useState(
    initial.installedOnTouched
  );
  const [editingFinalized, setEditingFinalized] = useState(initial.editingFinalized);
  const [finishedOn, setFinishedOn] = useState(initial.finishedOn);
  const [editingCoil, setEditingCoil] = useState<CoilRow | null>(initial.editingCoil);
  const [saving, setSaving] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CoilFieldId, string>>>(
    {}
  );

  const gaugeRef = useRef<HTMLButtonElement>(null);
  const manufacturerRef = useRef<HTMLInputElement>(null);
  const labelWeightRef = useRef<HTMLInputElement>(null);
  const scaleWeightRef = useRef<HTMLInputElement>(null);
  const invoiceNumberRef = useRef<HTMLInputElement>(null);
  const invoiceSeriesRef = useRef<HTMLInputElement>(null);
  const machineRef = useRef<HTMLSelectElement>(null);
  const installedOnRef = useRef<HTMLInputElement>(null);
  const finishedOnRef = useRef<HTMLInputElement>(null);

  const resetForm = (nextToday = todayStr) => {
    setEditingCoil(null);
    setCoilGauge('');
    setCoilManufacturer('');
    setLabelWeight('');
    setScaleWeight('');
    setCoilSource('ETIQUETA');
    setCoilInvoiceNumber('');
    setCoilInvoiceSeries('');
    setCoilMachine('');
    setWaitingMachine(false);
    setInstalledOn(nextToday);
    setInstalledOnTouched(false);
    setEditingFinalized(false);
    setFinishedOn('');
    setFieldErrors({});
  };

  // Keep default installation date synchronized across midnight when untouched.
  const effectiveInstalledOn =
    editingCoil || installedOnTouched ? installedOn : todayStr;

  const getFormValues = (
    overrides?: Partial<{
      gauge: GaugeType | '';
      manufacturer: string;
      labelWeight: string;
      scaleWeight: string;
      coilSource: WeightSource;
      invoiceNumber: string;
      invoiceSeries: string;
      machine: string;
      waitingMachine: boolean;
      installedOn: string;
      editingFinalized: boolean;
      finishedOn: string;
    }>
  ) => ({
    gauge: overrides?.gauge ?? coilGauge,
    manufacturer: overrides?.manufacturer ?? coilManufacturer,
    labelWeight: overrides?.labelWeight ?? labelWeight,
    scaleWeight: overrides?.scaleWeight ?? scaleWeight,
    coilSource: overrides?.coilSource ?? coilSource,
    invoiceNumber: overrides?.invoiceNumber ?? coilInvoiceNumber,
    invoiceSeries: overrides?.invoiceSeries ?? coilInvoiceSeries,
    machine: overrides?.machine ?? coilMachine,
    waitingMachine: overrides?.waitingMachine ?? waitingMachine,
    installedOn: overrides?.installedOn ?? effectiveInstalledOn,
    isEditing: editingCoil !== null,
    editingFinalized: overrides?.editingFinalized ?? editingFinalized,
    finishedOn: overrides?.finishedOn ?? finishedOn,
  });

  const checkField = (
    id: CoilFieldId,
    overrides?: Parameters<typeof getFormValues>[0]
  ) => {
    const msg = validateCoilField(id, getFormValues(overrides), todayStr);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (msg) next[id] = msg;
      else delete next[id];
      return next;
    });
  };

  const focusField = (id: CoilFieldId) => {
    const map: Record<CoilFieldId, React.RefObject<HTMLElement | null>> = {
      gauge: gaugeRef,
      manufacturer: manufacturerRef,
      labelWeight: labelWeightRef,
      scaleWeight: scaleWeightRef,
      invoiceNumber: invoiceNumberRef,
      invoiceSeries: invoiceSeriesRef,
      machine: machineRef,
      installedOn: installedOnRef,
      finishedOn: finishedOnRef,
    };
    map[id]?.current?.focus();
  };

  const handleSave = async () => {
    const { errors, firstInvalid } = validateCoilForm(getFormValues(), todayStr);
    setFieldErrors(errors);

    if (firstInvalid || !isGaugeType(coilGauge)) {
      if (firstInvalid) focusField(firstInvalid);
      onNotify(MESSAGES.requiredFields);
      return;
    }

    const label = parseCoilWeight(labelWeight);
    const scale = parseCoilWeight(scaleWeight);
    const weight = coilSource === 'BALANCA' ? scale : label;
    if (weight === null) return;

    const payload: CoilCreatePayload = {
      gauge: coilGauge,
      manufacturer: coilManufacturer.trim(),
      weight_kg: weight,
      weight_label_kg: coilSource === 'BALANCA' ? null : label,
      weight_scale_kg: coilSource === 'ETIQUETA' ? null : scale,
      weight_source: coilSource,
      invoice_number: coilInvoiceNumber.trim(),
      invoice_series: coilInvoiceSeries.trim() || null,
      machine_number: waitingMachine ? null : Number(coilMachine),
      installed_on: waitingMachine ? null : effectiveInstalledOn,
      waiting_machine_4_or_5: waitingMachine,
    };

    if (editingCoil) {
      onRequestUpdateCoil(editingCoil, {
        ...payload,
        is_finalized: editingFinalized,
        finished_on: editingFinalized ? finishedOn : null,
      });
      return;
    }

    setSaving(true);
    try {
      const ok = await onCreateCoil(payload);
      if (ok) resetForm();
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      className={`card${!visible ? ' mobile-pane-hidden' : ''}${desktopHidden ? ' desktop-form-hidden' : ''}`}
      id="coilFormCard"
    >
      <h2>{editingCoil ? 'Editar bobina' : 'Cadastrar bobina'}</h2>
      <div className="coil-form">
        <div
          className={`field coil-gauge-field${fieldErrors.gauge ? ' is-invalid' : ''}`}
          data-error={fieldErrors.gauge || undefined}
        >
          <span className="field-label" id="coilGaugeLabel">
            Bobina (mm)
          </span>
          <div
            aria-invalid={fieldErrors.gauge ? 'true' : undefined}
            aria-labelledby="coilGaugeLabel"
            aria-required="true"
            className="segmented-group segmented-4"
            id="coilGauge"
            role="radiogroup"
          >
            {GAUGES.map((g, idx) => {
              const selected = coilGauge === g;
              return (
                <button
                  key={g}
                  ref={idx === 0 ? gaugeRef : undefined}
                  aria-checked={selected}
                  className={`seg-btn ${gaugeTextClass(g)}${selected ? ' is-active' : ''}`}
                  role="radio"
                  type="button"
                  onClick={() => {
                    setCoilGauge(g);
                    checkField('gauge', { gauge: g });
                  }}
                >
                  {g}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`field coil-maker-field${fieldErrors.manufacturer ? ' is-invalid' : ''}`}
          data-error={fieldErrors.manufacturer || undefined}
        >
          <label htmlFor="coilManufacturer">Fabricante</label>
          <input
            ref={manufacturerRef}
            aria-invalid={fieldErrors.manufacturer ? 'true' : undefined}
            autoComplete="off"
            id="coilManufacturer"
            list={
              recentManufacturers.length > 0 ? 'recentManufacturersList' : undefined
            }
            maxLength={80}
            placeholder="Fabricante"
            type="text"
            value={coilManufacturer}
            onChange={(e) => {
              const val = e.target.value;
              setCoilManufacturer(val);
              checkField('manufacturer', { manufacturer: val });
            }}
          />
          {recentManufacturers.length > 0 && (
            <datalist id="recentManufacturersList">
              {recentManufacturers.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          )}
        </div>

        {(coilSource === 'ETIQUETA' || coilSource === 'AMBOS') && (
          <div
            className={`field${fieldErrors.labelWeight ? ' is-invalid' : ''}`}
            data-error={fieldErrors.labelWeight || undefined}
          >
            <label htmlFor="coilWeightLabel">Peso etiqueta (kg)</label>
            <input
              ref={labelWeightRef}
              aria-invalid={fieldErrors.labelWeight ? 'true' : undefined}
              id="coilWeightLabel"
              inputMode="decimal"
              maxLength={12}
              placeholder="0,000"
              type="text"
              value={labelWeight}
              onChange={(e) => {
                const val = e.target.value;
                setLabelWeight(val);
                checkField('labelWeight', { labelWeight: val });
              }}
            />
          </div>
        )}

        {(coilSource === 'BALANCA' || coilSource === 'AMBOS') && (
          <div
            className={`field${fieldErrors.scaleWeight ? ' is-invalid' : ''}`}
            data-error={fieldErrors.scaleWeight || undefined}
          >
            <label htmlFor="coilWeightScale">Peso balança (kg)</label>
            <input
              ref={scaleWeightRef}
              aria-invalid={fieldErrors.scaleWeight ? 'true' : undefined}
              id="coilWeightScale"
              inputMode="decimal"
              maxLength={12}
              placeholder="0,000"
              type="text"
              value={scaleWeight}
              onChange={(e) => {
                const val = e.target.value;
                setScaleWeight(val);
                checkField('scaleWeight', { scaleWeight: val });
              }}
            />
          </div>
        )}

        <div className="field coil-source-field">
          <span className="field-label" id="coilSourceLabel">
            Peso informado por
          </span>
          <div
            aria-labelledby="coilSourceLabel"
            className="segmented-group segmented-3"
            id="coilSource"
            role="radiogroup"
          >
            {WEIGHT_SOURCES.map((src) => {
              const selected = coilSource === src;
              return (
                <button
                  key={src}
                  aria-checked={selected}
                  className={`seg-btn${selected ? ' is-active' : ''}`}
                  role="radio"
                  type="button"
                  onClick={() => {
                    setCoilSource(src);
                    setFieldErrors((prev) => {
                      const next = { ...prev };
                      if (src === 'BALANCA') delete next.labelWeight;
                      if (src === 'ETIQUETA') delete next.scaleWeight;
                      return next;
                    });
                  }}
                >
                  {formatWeightSourceLabel(src)}
                </button>
              );
            })}
          </div>
        </div>

        <div
          className={`field${fieldErrors.invoiceNumber ? ' is-invalid' : ''}`}
          data-error={fieldErrors.invoiceNumber || undefined}
        >
          <label htmlFor="coilInvoiceNumber">Nº da nota fiscal</label>
          <input
            ref={invoiceNumberRef}
            aria-invalid={fieldErrors.invoiceNumber ? 'true' : undefined}
            id="coilInvoiceNumber"
            maxLength={40}
            placeholder="Número da NF"
            type="text"
            value={coilInvoiceNumber}
            onChange={(e) => {
              const val = e.target.value;
              setCoilInvoiceNumber(val);
              checkField('invoiceNumber', { invoiceNumber: val });
            }}
          />
        </div>

        <div
          className={`field${fieldErrors.invoiceSeries ? ' is-invalid' : ''}`}
          data-error={fieldErrors.invoiceSeries || undefined}
        >
          <label htmlFor="coilInvoiceSeries">Série</label>
          <input
            ref={invoiceSeriesRef}
            aria-invalid={fieldErrors.invoiceSeries ? 'true' : undefined}
            id="coilInvoiceSeries"
            maxLength={20}
            placeholder="Série (opcional)"
            type="text"
            value={coilInvoiceSeries}
            onChange={(e) => {
              const val = e.target.value;
              setCoilInvoiceSeries(val);
              checkField('invoiceSeries', { invoiceSeries: val });
            }}
          />
        </div>

        {!editingFinalized && (coilGauge === '5,0' || coilGauge === '6,0') && (
          <label className="field" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input type="checkbox" checked={waitingMachine} onChange={(e) => {
              const checked = e.target.checked;
              setWaitingMachine(checked);
              if (checked) { setCoilMachine(''); setInstalledOn(''); setInstalledOnTouched(true); }
              else { setInstalledOn(todayStr); setInstalledOnTouched(false); }
              setFieldErrors((prev) => { const next = { ...prev }; delete next.machine; delete next.installedOn; return next; });
            }} />
            Aguardando máquina 4 ou 5
          </label>
        )}

        {!waitingMachine && (
          <>
            <div className={`field${fieldErrors.machine ? ' is-invalid' : ''}`} data-error={fieldErrors.machine || undefined}>
              <label htmlFor="coilMachine">Máquina onde será colocada</label>
              <select ref={machineRef} aria-invalid={fieldErrors.machine ? 'true' : undefined} id="coilMachine" value={coilMachine} onChange={(e) => {
                const val = e.target.value;
                setCoilMachine(val);
                checkField('machine', { machine: val, waitingMachine: false });
              }}>
                <option value="">Selecione o número</option>
                {[1, 2, 3, 4, 5].map((number) => <option key={number} value={number}>{number}</option>)}
              </select>
            </div>
            <div className={`field${fieldErrors.installedOn ? ' is-invalid' : ''}`} data-error={fieldErrors.installedOn || undefined}>
              <label htmlFor="coilInstalledOn">Dia em que foi colocada</label>
              <input ref={installedOnRef} aria-invalid={fieldErrors.installedOn ? 'true' : undefined} id="coilInstalledOn" max={todayStr} type="date" value={effectiveInstalledOn} onChange={(e) => {
                const val = e.target.value;
                setInstalledOn(val);
                setInstalledOnTouched(true);
                checkField('installedOn', { installedOn: val, waitingMachine: false });
                if (editingCoil && editingFinalized) checkField('finishedOn', { installedOn: val });
              }} />
            </div>
          </>
        )}

        {editingCoil && (
          <div className="field">
            <label htmlFor="coilEditStatus">Status da bobina</label>
            <select id="coilEditStatus" value={editingFinalized ? 'finalizada' : 'em-uso'} onChange={(e) => {
              const finalized = e.target.value === 'finalizada';
              setEditingFinalized(finalized);
              if (!finalized) setFieldErrors((prev) => { const next = { ...prev }; delete next.finishedOn; return next; });
            }}>
              <option value="em-uso">Em uso</option>
              <option value="finalizada">Finalizada</option>
            </select>
          </div>
        )}

        {editingCoil && editingFinalized && (
          <div
            className={`field${fieldErrors.finishedOn ? ' is-invalid' : ''}`}
            data-error={fieldErrors.finishedOn || undefined}
          >
            <label htmlFor="coilFinishedOn">Dia em que acabou</label>
            <input
              ref={finishedOnRef}
              aria-invalid={fieldErrors.finishedOn ? 'true' : undefined}
              id="coilFinishedOn"
              max={todayStr}
              min={effectiveInstalledOn || undefined}
              type="date"
              value={finishedOn}
              onChange={(e) => {
                const val = e.target.value;
                setFinishedOn(val);
                checkField('finishedOn', { finishedOn: val });
              }}
            />
          </div>
        )}
      </div>

      <div className="actions">
        {editingCoil ? (
          <button
            className="btn secondary"
            type="button"
            onClick={() => {
              resetForm();
              onCancelEdit();
            }}
          >
            Cancelar edição
          </button>
        ) : (
          onCloseForm && (
            <button
              className="btn secondary desktop-only-btn"
              type="button"
              onClick={onCloseForm}
            >
              Fechar
            </button>
          )
        )}
        <button
          className="btn"
          disabled={saving}
          id="saveCoilBtn"
          type="button"
          onClick={() => void handleSave()}
        >
          {saving ? 'Salvando…' : editingCoil ? 'Revisar edição' : 'Salvar bobina'}
        </button>
      </div>
    </section>
  );
}
