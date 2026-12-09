import {
  isGaugeType,
  isOperatorName,
  isPackageKind,
  isWeightSource,
  validDate,
} from '../constants';
import type { GaugeType, PackageKind, WeightSource } from '../types';

export type ProductionFieldId =
  'date' | 'operator' | 'kind' | 'measure' | 'gauge' | 'pieces' | 'units';

export interface ProductionFormValues {
  date: string;
  operator: string;
  kind: string;
  measure: string;
  gauge: string;
  pieces: string;
  units: string;
}

export function validateProductionField(
  id: ProductionFieldId,
  values: ProductionFormValues
): string {
  switch (id) {
    case 'date':
      return validDate(values.date) ? '' : 'Selecione uma data válida.';
    case 'operator':
      return isOperatorName(values.operator) ? '' : 'Selecione um operador válido.';
    case 'measure': {
      const trimmed = values.measure.trim();
      return trimmed && trimmed.length <= 40 && !/[<>]/.test(values.measure)
        ? ''
        : 'Informe a medida do estribo.';
    }
    case 'gauge':
      return isGaugeType(values.gauge) ? '' : 'Selecione a bitola.';
    case 'kind':
      return isPackageKind(values.kind) ? '' : 'Selecione o tipo de pacote.';
    case 'pieces':
      return Number.isSafeInteger(Number(values.pieces)) && Number(values.pieces) > 0
        ? ''
        : 'Informe a quantidade de peças.';
    case 'units': {
      const p = Number(values.pieces);
      const u = Number(values.units);
      return Number.isSafeInteger(u) &&
        u > 0 &&
        Number.isSafeInteger(p * u) &&
        p * u <= 2147483647
        ? ''
        : 'Informe uma quantidade de pacotes válida.';
    }
  }
}

export function validateProductionForm(
  fields: readonly ProductionFieldId[],
  values: ProductionFormValues
): {
  errors: Partial<Record<ProductionFieldId, string>>;
  firstInvalid: ProductionFieldId | null;
} {
  const errors: Partial<Record<ProductionFieldId, string>> = {};
  let firstInvalid: ProductionFieldId | null = null;
  for (const id of fields) {
    const msg = validateProductionField(id, values);
    if (msg) {
      errors[id] = msg;
      if (!firstInvalid) firstInvalid = id;
    }
  }
  return { errors, firstInvalid };
}

export type CoilFieldId =
  | 'gauge'
  | 'manufacturer'
  | 'labelWeight'
  | 'scaleWeight'
  | 'invoiceNumber'
  | 'invoiceSeries'
  | 'machine'
  | 'waitingMachine'
  | 'installedOn'
  | 'finishedOn';

export interface CoilFormValues {
  gauge: GaugeType | '';
  manufacturer: string;
  labelWeight: string;
  scaleWeight: string;
  coilSource: WeightSource;
  invoiceNumber: string;
  invoiceSeries: string;
  machine: string;
  waitingMachine?: boolean;
  installedOn: string;
  isEditing: boolean;
  editingFinalized: boolean;
  finishedOn: string;
}

export function parseCoilWeight(text: string): number | null {
  const normalized = text.trim().replace(',', '.');
  const n = Number(normalized);
  return /^[0-9]+(?:\.[0-9]{1,3})?$/.test(normalized) && n > 0 && n <= 100000
    ? n
    : null;
}

export function validateCoilField(
  id: CoilFieldId,
  values: CoilFormValues,
  todayStr: string
): string {
  const manufacturer = values.manufacturer.trim();
  const invoiceNumber = values.invoiceNumber.trim();
  const invoiceSeries = values.invoiceSeries.trim();

  switch (id) {
    case 'gauge':
      return isGaugeType(values.gauge) ? '' : 'Selecione a bitola.';
    case 'manufacturer':
      return manufacturer && manufacturer.length <= 80
        ? ''
        : 'Informe o fabricante (até 80 caracteres).';
    case 'labelWeight':
      if (values.coilSource === 'BALANCA') return '';
      return parseCoilWeight(values.labelWeight) !== null
        ? ''
        : 'Informe um peso válido (kg).';
    case 'scaleWeight':
      if (values.coilSource === 'ETIQUETA') return '';
      return parseCoilWeight(values.scaleWeight) !== null
        ? ''
        : 'Informe um peso válido (kg).';
    case 'invoiceNumber':
      return invoiceNumber && invoiceNumber.length <= 40
        ? ''
        : 'Informe o número da NF.';
    case 'invoiceSeries':
      return invoiceSeries.length <= 20 ? '' : 'Máximo de 20 caracteres.';
    case 'machine':
      if (values.waitingMachine === true) return '';
      return ['1', '2', '3', '4', '5'].includes(values.machine)
        ? ''
        : 'Selecione a máquina.';
    case 'waitingMachine':
      return '';
    case 'installedOn':
      if (values.waitingMachine === true) return '';
      return validDate(values.installedOn) && values.installedOn <= todayStr
        ? ''
        : 'Informe uma data válida até hoje.';
    case 'finishedOn':
      if (!values.isEditing || !values.editingFinalized) return '';
      return validDate(values.finishedOn) &&
        values.finishedOn >= values.installedOn &&
        values.finishedOn <= todayStr
        ? ''
        : 'Informe uma data entre a instalação e hoje.';
  }
}

export function validateCoilForm(
  values: CoilFormValues,
  todayStr: string
): {
  errors: Partial<Record<CoilFieldId, string>>;
  firstInvalid: CoilFieldId | null;
} {
  const source = isWeightSource(values.coilSource) ? values.coilSource : 'ETIQUETA';
  const fields: CoilFieldId[] = [
    'gauge',
    'manufacturer',
    ...(source === 'ETIQUETA' || source === 'AMBOS' ? (['labelWeight'] as const) : []),
    ...(source === 'BALANCA' || source === 'AMBOS' ? (['scaleWeight'] as const) : []),
    'invoiceNumber',
    'invoiceSeries',
    'waitingMachine',
    ...(values.waitingMachine !== true ? (['machine', 'installedOn'] as const) : []),
    ...(values.isEditing && values.editingFinalized ? (['finishedOn'] as const) : []),
  ];

  const errors: Partial<Record<CoilFieldId, string>> = {};
  let firstInvalid: CoilFieldId | null = null;
  for (const id of fields) {
    const msg = validateCoilField(id, values, todayStr);
    if (msg) {
      errors[id] = msg;
      if (!firstInvalid) firstInvalid = id;
    }
  }
  return { errors, firstInvalid };
}

export function isValidProductionSpecialKind(
  kind: string
): kind is Extract<PackageKind, 'M.LIVRE' | 'CAIXA'> {
  return kind === 'M.LIVRE' || kind === 'CAIXA';
}
