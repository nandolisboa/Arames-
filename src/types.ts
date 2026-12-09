export type OperatorName = 'Fernando' | 'Angelo' | 'Denerval';
export type GaugeType = '3,8' | '4,2' | '5,0' | '6,0';
export type PackageKind = 'PACOTE' | 'AMARRADO' | 'CAIXA' | 'M.LIVRE';
export type WeightSource = 'ETIQUETA' | 'BALANCA' | 'AMBOS';
export type DateFilter = 'month' | 'today';
export type AppTab = 'production' | 'history' | 'coils';
export type RecordId = string | number;
export type UserRole = 'master' | 'administration' | 'operator' | (string & {});

export interface AppProfile {
  display_name: string;
  role: UserRole;
}

export interface ProductionRow {
  id: RecordId;
  production_date: string;
  operator: OperatorName;
  gauge: GaugeType;
  measure: string;
  package_type: PackageKind;
  pieces_per_unit: number;
  units: number;
  total_pieces: number;
  created_at: string;
  created_by?: string | null;
}

export interface ProductionSavePayload {
  editingId: RecordId | null;
  production_date: string;
  operator: OperatorName;
  gauge: GaugeType;
  measure: string;
  package_type: PackageKind;
  pieces_per_unit: number;
  units: number;
}

export interface CoilRow {
  id: RecordId;
  gauge: GaugeType;
  manufacturer: string;
  weight_kg: number;
  weight_label_kg?: number | null;
  weight_scale_kg?: number | null;
  weight_source: WeightSource;
  invoice_number: string | null;
  invoice_series: string | null;
  created_at: string;
  machine_number?: number | null;
  installed_on?: string | null;
  finished_on?: string | null;
  is_finalized?: boolean;
  waiting_machine_4_or_5?: boolean;
}

export interface CoilCreatePayload {
  gauge: GaugeType;
  manufacturer: string;
  weight_kg: number;
  weight_label_kg: number | null;
  weight_scale_kg: number | null;
  weight_source: WeightSource;
  invoice_number: string;
  invoice_series: string | null;
  machine_number: number | null;
  installed_on: string | null;
  waiting_machine_4_or_5: boolean;
}

export type CoilUpdatePayload = Partial<Omit<CoilRow, 'id' | 'created_at'>>;

export type GoalTargets = Record<OperatorName, number>;
