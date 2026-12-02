export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      edokumen_bapp_bast_bap_number_series: {
        Row: {
          document_type: string
          last_serial: number
          year: number
        }
        ComputedFields: never
        Insert: {
          document_type: string
          last_serial: number
          year: number
        }
        Update: {
          document_type?: string
          last_serial?: number
          year?: number
        }
        Relationships: []
      }
      portal_mitra_lookup_attempts: {
        Row: {
          attempted_at: string
          ip_hash: string
          subject_hash: string
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          ip_hash: string
          subject_hash: string
        }
        Update: {
          attempted_at?: string
          ip_hash?: string
          subject_hash?: string
        }
        Relationships: []
      }
      pulsa_bulanan: {
        Row: {
          bulan: number
          created_at: string | null
          daftar_petugas: string[] | null
          id: string
          jumlah_petugas: number | null
          keterangan: string | null
          status: string
          tahun: number
          total_nominal: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          bulan: number
          created_at?: string | null
          daftar_petugas?: string[] | null
          id?: string
          jumlah_petugas?: number | null
          keterangan?: string | null
          status?: string
          tahun: number
          total_nominal?: number | null
          updated_at?: string | null
        }
        Update: {
          bulan?: number
          created_at?: string | null
          daftar_petugas?: string[] | null
          id?: string
          jumlah_petugas?: number | null
          keterangan?: string | null
          status?: string
          tahun?: number
          total_nominal?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      pulsa_items: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          bulan: number
          catatan: string | null
          created_at: string | null
          created_by: string
          id: string
          kegiatan: string
          mitra: string | null
          nama_petugas: string
          nip: string | null
          nominal: number
          organik: string
          status: string
          tahun: number
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          bulan: number
          catatan?: string | null
          created_at?: string | null
          created_by: string
          id?: string
          kegiatan: string
          mitra?: string | null
          nama_petugas: string
          nip?: string | null
          nominal: number
          organik: string
          status?: string
          tahun: number
          updated_at?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          bulan?: number
          catatan?: string | null
          created_at?: string | null
          created_by?: string
          id?: string
          kegiatan?: string
          mitra?: string | null
          nama_petugas?: string
          nip?: string | null
          nominal?: number
          organik?: string
          status?: string
          tahun?: number
          updated_at?: string | null
        }
        Relationships: []
      }
      sitatan_number_reservations: {
        Row: {
          letter_type: string
          reserved_at: string
          reserved_by: string
          serial: number
          year: number
        }
        ComputedFields: never
        Insert: {
          letter_type: string
          reserved_at?: string
          reserved_by: string
          serial: number
          year: number
        }
        Update: {
          letter_type?: string
          reserved_at?: string
          reserved_by?: string
          serial?: number
          year?: number
        }
        Relationships: []
      }
      sitatan_number_series_reservations: {
        Row: {
          archive_code: string | null
          archive_subcode: string | null
          letter_type: string
          reserved_at: string
          reserved_by: string
          serial: number
          series_key: string
          year: number
        }
        ComputedFields: never
        Insert: {
          archive_code?: string | null
          archive_subcode?: string | null
          letter_type: string
          reserved_at?: string
          reserved_by: string
          serial: number
          series_key: string
          year: number
        }
        Update: {
          archive_code?: string | null
          archive_subcode?: string | null
          letter_type?: string
          reserved_at?: string
          reserved_by?: string
          serial?: number
          series_key?: string
          year?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      edokumen_bapp_bast_bap_reserve_number: {
        Args: {
          p_document_type: string
          p_minimum_next_serial: number
          p_year: number
        }
        Returns: number
      }
      portal_mitra_check_rate_limit: {
        Args: { p_ip_hash: string; p_subject_hash: string }
        Returns: boolean
      }
      sitatan_reserve_number: {
        Args: {
          p_letter_type: string
          p_minimum_next_serial: number
          p_reserved_by: string
          p_year: number
        }
        Returns: number
      }
      sitatan_reserve_number_by_series:
        | {
            Args: {
              p_archive_code: string
              p_archive_subcode: string
              p_letter_type: string
              p_minimum_next_serial: number
              p_reserved_by: string
              p_year: number
            }
            Returns: number
          }
        | {
            Args: {
              p_archive_code: string
              p_archive_subcode: string
              p_letter_type: string
              p_minimum_next_serial: number
              p_reserved_by: string
              p_satker_id: string
              p_year: number
            }
            Returns: number
          }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
