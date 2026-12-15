import {
  DEFAULT_GOALS,
  MESSAGES,
  isGaugeType,
  isOperatorName,
  isPackageKind,
  isWeightSource,
  rowDate,
} from '../constants';
import type {
  CoilCreatePayload,
  CoilRow,
  CoilUpdatePayload,
  GaugeType,
  GoalTargets,
  OperatorName,
  PackageKind,
  ProductionRow,
  ProductionSavePayload,
  RecordId,
  WeightSource,
  MachineStatus,
} from '../types';
import type { Database } from './database.types';
import { supabase } from './supabase';

type RawProductionRow = Database['public']['Tables']['productions']['Row'];
type RawCoilRow = Database['public']['Tables']['coils']['Row'];

function normalizeProductionRow(raw: RawProductionRow): ProductionRow {
  const pieces = Number(raw.pieces_per_unit || 0);
  const units = Number(raw.units || 0);
  const total =
    raw.total_pieces == null || !Number.isFinite(Number(raw.total_pieces))
      ? pieces * units
      : Number(raw.total_pieces);

  const operator: OperatorName = isOperatorName(raw.operator)
    ? raw.operator
    : (raw.operator as OperatorName);
  const gauge: GaugeType = isGaugeType(raw.gauge)
    ? raw.gauge
    : (raw.gauge as GaugeType);
  const packageType: PackageKind = isPackageKind(raw.package_type)
    ? raw.package_type
    : (raw.package_type as PackageKind);

  return {
    id: raw.id,
    production_date: rowDate(raw.production_date),
    operator,
    gauge,
    measure: raw.measure,
    package_type: packageType,
    pieces_per_unit: pieces,
    units,
    total_pieces: total,
    created_at: raw.created_at,
    created_by: raw.created_by,
  };
}

function normalizeCoilRow(raw: RawCoilRow): CoilRow {
  const gauge: GaugeType = isGaugeType(raw.gauge)
    ? raw.gauge
    : (raw.gauge as GaugeType);
  const weightSource: WeightSource = isWeightSource(raw.weight_source)
    ? raw.weight_source
    : (raw.weight_source as WeightSource);

  return {
    id: raw.id,
    gauge,
    manufacturer: raw.manufacturer,
    weight_kg: Number(raw.weight_kg || 0),
    weight_label_kg: raw.weight_label_kg,
    weight_scale_kg: raw.weight_scale_kg,
    weight_source: weightSource,
    invoice_number: raw.invoice_number,
    invoice_series: raw.invoice_series,
    created_at: raw.created_at,
    machine_number: raw.machine_number,
    installed_on: raw.installed_on,
    finished_on: raw.finished_on,
    is_finalized: raw.is_finalized,
  };
}

export async function fetchMonthlyGoals(): Promise<GoalTargets> {
  const { data, error } = await supabase
    .from('monthly_goals')
    .select('operator,target');
  if (error) throw error;

  const nextGoals: GoalTargets = { ...DEFAULT_GOALS };
  for (const row of data || []) {
    if (
      isOperatorName(row.operator) &&
      Number.isSafeInteger(Number(row.target)) &&
      Number(row.target) > 0
    ) {
      nextGoals[row.operator] = Number(row.target);
    }
  }
  return nextGoals;
}

export async function saveMonthlyGoal(
  operator: OperatorName,
  target: number,
  userId: string
): Promise<void> {
  const { data, error } = await supabase
    .from('monthly_goals')
    .upsert({ operator, target, updated_by: userId }, { onConflict: 'operator' })
    .select('operator,target');

  if (error) throw error;
  if (!data?.length) {
    throw new Error('O banco não confirmou a meta.');
  }
}

async function fetchProductionsByBoundary(
  mode: 'gte' | 'lt',
  monthBoundary: string
): Promise<ProductionRow[]> {
  const batchSize = 500;
  let offset = 0;
  const records: RawProductionRow[] = [];
  const dateFloor = `${monthBoundary}-01`;

  while (true) {
    const baseQuery = supabase
      .from('productions')
      .select(
        'id,production_date,operator,gauge,measure,package_type,pieces_per_unit,units,total_pieces,created_at,created_by'
      )
      .order('production_date', { ascending: false })
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    const filteredQuery =
      mode === 'gte'
        ? baseQuery.gte('production_date', dateFloor)
        : baseQuery.lt('production_date', dateFloor);

    const { data, error } = await filteredQuery.range(offset, offset + batchSize - 1);

    if (error) throw error;
    const batch = (data as RawProductionRow[]) || [];
    records.push(...batch);
    if (batch.length < batchSize) break;
    offset += batch.length;
  }

  return records.map(normalizeProductionRow);
}

/** Fetch productions from the active month onward for fast initial load. */
export async function fetchCurrentProductions(
  fromMonth: string
): Promise<ProductionRow[]> {
  return fetchProductionsByBoundary('gte', fromMonth);
}

/** Fetch productions prior to the active month lazily when History is opened. */
export async function fetchHistoricalProductions(
  beforeMonth: string
): Promise<ProductionRow[]> {
  return fetchProductionsByBoundary('lt', beforeMonth);
}

export async function saveProductionRecord(
  userId: string,
  isAdmin: boolean,
  payload: ProductionSavePayload
): Promise<{ id: RecordId; productionDate: string }> {
  const dbPayload = {
    production_date: payload.production_date,
    operator: payload.operator,
    gauge: payload.gauge,
    measure: payload.measure,
    package_type: payload.package_type,
    pieces_per_unit: payload.pieces_per_unit,
    units: payload.units,
  };

  if (payload.editingId !== null) {
    if (!isAdmin) {
      throw new Error(MESSAGES.adminOnlyEdit);
    }
    const { data, error } = await supabase
      .from('productions')
      .update(dbPayload)
      .eq('id', payload.editingId)
      .select('id,production_date');

    if (error) throw error;
    const updatedRow = data?.[0];
    if (!updatedRow) {
      throw new Error(
        'O banco não confirmou a gravação. Confira as políticas de acesso.'
      );
    }
    return {
      id: updatedRow.id,
      productionDate: rowDate(updatedRow.production_date),
    };
  }

  const { data, error } = await supabase
    .from('productions')
    .insert({ ...dbPayload, created_by: userId })
    .select('id,production_date');

  if (error) throw error;
  const insertedRow = data?.[0];
  if (!insertedRow) {
    throw new Error(
      'O banco não confirmou a gravação. Confira as políticas de acesso.'
    );
  }
  return {
    id: insertedRow.id,
    productionDate: rowDate(insertedRow.production_date),
  };
}

export async function deleteProductionRecord(id: RecordId): Promise<void> {
  const { data, error } = await supabase
    .from('productions')
    .delete()
    .eq('id', id)
    .select('id');

  if (error) throw error;
  if (!data?.length) {
    throw new Error('O banco não confirmou a exclusão.');
  }
}

export async function fetchMachineStatuses(): Promise<MachineStatus[]> {
  const { data, error } = await supabase
    .from('machine_status')
    .select('machine_number,is_active')
    .order('machine_number');
  if (error) throw error;
  return (data ?? []) as MachineStatus[];
}

export async function updateMachineStatus(
  machineNumber: number,
  isActive: boolean
): Promise<void> {
  const { data, error } = await supabase
    .from('machine_status')
    .update({ is_active: isActive })
    .eq('machine_number', machineNumber)
    .select('machine_number');
  if (error) throw error;
  if (!data?.length)
    throw new Error(
      'O banco não confirmou o status da máquina. Verifique se a migração está aplicada e se sua conta é master.'
    );
}

export async function fetchCoils(): Promise<CoilRow[]> {
  const records: RawCoilRow[] = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('coils')
      .select(
        'id,gauge,manufacturer,weight_kg,weight_label_kg,weight_scale_kg,weight_source,invoice_number,invoice_series,created_at,created_by,machine_number,installed_on,finished_on,is_finalized'
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) throw error;
    const page = (data as RawCoilRow[]) || [];
    records.push(...page);
    if (page.length < pageSize) break;
  }

  return records.map(normalizeCoilRow);
}

export async function createCoilRecord(
  userId: string,
  payload: CoilCreatePayload
): Promise<void> {
  const { data, error } = await supabase
    .from('coils')
    .insert({
      ...payload,
      is_finalized: false,
      finished_on: null,
      created_by: userId,
    })
    .select('id');

  if (error) throw error;
  if (!data?.length) {
    throw new Error('O banco não confirmou o cadastro.');
  }
}

export async function updateCoilRecord(
  id: RecordId,
  payload: CoilUpdatePayload
): Promise<void> {
  const { data, error } = await supabase
    .from('coils')
    .update(payload)
    .eq('id', id)
    .select('id');

  if (error) throw error;
  if (!data?.length) {
    throw new Error(
      'O banco não confirmou a alteração. Confira a permissão de administrador.'
    );
  }
}
