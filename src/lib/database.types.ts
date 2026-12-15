import type {
  GaugeType,
  OperatorName,
  PackageKind,
  RecordId,
  WeightSource,
} from '../types';

export interface Database {
  public: {
    Tables: {
      machine_status: {
        Row: { machine_number: number; is_active: boolean };
        Insert: { machine_number: number; is_active?: boolean };
        Update: { is_active?: boolean };
        Relationships: [];
      };
      app_profiles: {
        Row: {
          user_id: string;
          display_name: string;
          role: string;
        };
        Insert: {
          user_id: string;
          display_name: string;
          role: string;
        };
        Update: {
          user_id?: string;
          display_name?: string;
          role?: string;
        };
        Relationships: [];
      };
      monthly_goals: {
        Row: {
          operator: string;
          target: number;
          updated_by: string | null;
        };
        Insert: {
          operator: string;
          target: number;
          updated_by?: string | null;
        };
        Update: {
          operator?: string;
          target?: number;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      productions: {
        Row: {
          id: RecordId;
          production_date: string;
          operator: OperatorName | string;
          gauge: GaugeType | string;
          measure: string;
          package_type: PackageKind | string;
          pieces_per_unit: number;
          units: number;
          total_pieces: number | null;
          created_at: string;
          created_by: string | null;
        };
        Insert: {
          id?: RecordId;
          production_date: string;
          operator: OperatorName;
          gauge: GaugeType;
          measure: string;
          package_type: PackageKind;
          pieces_per_unit: number;
          units: number;
          total_pieces?: number | null;
          created_at?: string;
          created_by?: string | null;
        };
        Update: {
          production_date?: string;
          operator?: OperatorName;
          gauge?: GaugeType;
          measure?: string;
          package_type?: PackageKind;
          pieces_per_unit?: number;
          units?: number;
          total_pieces?: number | null;
          created_by?: string | null;
        };
        Relationships: [];
      };
      coils: {
        Row: {
          id: RecordId;
          gauge: GaugeType | string;
          manufacturer: string;
          weight_kg: number;
          weight_label_kg: number | null;
          weight_scale_kg: number | null;
          weight_source: WeightSource | string;
          invoice_number: string | null;
          invoice_series: string | null;
          created_at: string;
          created_by: string | null;
          machine_number: number | null;
          installed_on: string | null;
          finished_on: string | null;
          is_finalized: boolean;
        };
        Insert: {
          id?: RecordId;
          gauge: GaugeType;
          manufacturer: string;
          weight_kg: number;
          weight_label_kg?: number | null;
          weight_scale_kg?: number | null;
          weight_source: WeightSource;
          invoice_number: string;
          invoice_series?: string | null;
          created_at?: string;
          created_by?: string | null;
          machine_number: number;
          installed_on: string;
          finished_on?: string | null;
          is_finalized?: boolean;
        };
        Update: {
          gauge?: GaugeType;
          manufacturer?: string;
          weight_kg?: number;
          weight_label_kg?: number | null;
          weight_scale_kg?: number | null;
          weight_source?: WeightSource;
          invoice_number?: string | null;
          invoice_series?: string | null;
          created_by?: string | null;
          machine_number?: number | null;
          installed_on?: string | null;
          finished_on?: string | null;
          is_finalized?: boolean;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
