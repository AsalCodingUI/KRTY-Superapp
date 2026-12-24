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
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: []
      }
      attendance_logs: {
        Row: {
          break_start: string | null
          break_total: number | null
          clock_in: string
          clock_out: string | null
          created_at: string | null
          date: string
          id: string
          is_break: boolean | null
          notes: string | null
          status: string | null
          user_id: string
        }
        Insert: {
          break_start?: string | null
          break_total?: number | null
          clock_in?: string
          clock_out?: string | null
          created_at?: string | null
          date?: string
          id?: string
          is_break?: boolean | null
          notes?: string | null
          status?: string | null
          user_id: string
        }
        Update: {
          break_start?: string | null
          break_total?: number | null
          clock_in?: string
          clock_out?: string | null
          created_at?: string | null
          date?: string
          id?: string
          is_break?: boolean | null
          notes?: string | null
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      brief_files: {
        Row: {
          id: string
          brief_id: string
          question_id: string | null
          name: string
          file_path: string
          file_size: number
          mime_type: string | null
          project_file_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          brief_id: string
          question_id?: string | null
          name: string
          file_path: string
          file_size?: number
          mime_type?: string | null
          project_file_id?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          brief_id?: string
          question_id?: string | null
          name?: string
          file_path?: string
          file_size?: number
          mime_type?: string | null
          project_file_id?: string | null
          created_at?: string
        }
        Relationships: []
      }
      briefs: {
        Row: {
          id: string
          title: string
          client_id: string
          project_id: string | null
          token: string
          sets: string[]
          offers: string[]
          declined: string[]
          sections: Json
          answers: Json
          status: string
          opened_at: string | null
          saved_at: string | null
          submitted_at: string | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          title: string
          client_id: string
          project_id?: string | null
          token?: string
          sets?: string[]
          offers?: string[]
          declined?: string[]
          sections?: Json
          answers?: Json
          status?: string
          opened_at?: string | null
          saved_at?: string | null
          submitted_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          title?: string
          client_id?: string
          project_id?: string | null
          token?: string
          sets?: string[]
          offers?: string[]
          declined?: string[]
          sections?: Json
          answers?: Json
          status?: string
          opened_at?: string | null
          saved_at?: string | null
          submitted_at?: string | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "briefs_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "briefs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          all_day: boolean | null
          color: string
          created_at: string
          description: string | null
          end_at: string
          event_type: string | null
          guests: Json | null
          holiday_key: string | null
          id: string
          is_recurring: boolean | null
          location: string | null
          meeting_url: string | null
          organizer: string | null
          project_id: string | null
          recurrence_rule: string | null
          reminders: Json | null
          rsvp_status: string | null
          start_at: string
          title: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          all_day?: boolean | null
          color: string
          created_at?: string
          description?: string | null
          end_at: string
          event_type?: string | null
          guests?: Json | null
          holiday_key?: string | null
          id?: string
          is_recurring?: boolean | null
          location?: string | null
          meeting_url?: string | null
          organizer?: string | null
          project_id?: string | null
          recurrence_rule?: string | null
          reminders?: Json | null
          rsvp_status?: string | null
          start_at: string
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          all_day?: boolean | null
          color?: string
          created_at?: string
          description?: string | null
          end_at?: string
          event_type?: string | null
          guests?: Json | null
          holiday_key?: string | null
          id?: string
          is_recurring?: boolean | null
          location?: string | null
          meeting_url?: string | null
          organizer?: string | null
          project_id?: string | null
          recurrence_rule?: string | null
          reminders?: Json | null
          rsvp_status?: string | null
          start_at?: string
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "employee_kpi_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "calendar_events_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clients: {
        Row: {
          address: string | null
          archived_at: string | null
          contact_name: string | null
          country: string | null
          created_at: string
          created_by: string | null
          currency: string
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          updated_at: string
          website: string | null
        }
        Insert: {
          address?: string | null
          archived_at?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          website?: string | null
        }
        Update: {
          address?: string | null
          archived_at?: string | null
          contact_name?: string | null
          country?: string | null
          created_at?: string
          created_by?: string | null
          currency?: string
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      competency_library: {
        Row: {
          category: string | null
          created_at: string | null
          description: string | null
          id: string
          name: string
          role: Database["public"]["Enums"]["project_role_enum"]
        }
        Insert: {
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          role: Database["public"]["Enums"]["project_role_enum"]
        }
        Update: {
          category?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          role?: Database["public"]["Enums"]["project_role_enum"]
        }
        Relationships: []
      }
      employee_contracts: {
        Row: {
          acknowledged_at: string | null
          acknowledged_name: string | null
          created_at: string
          created_by: string | null
          end_date: string | null
          file_path: string
          has_ematerai: boolean
          id: string
          kind: string
          notes: string | null
          start_date: string
          status: string
          title: string
          updated_at: string
          user_id: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_name?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          file_path: string
          has_ematerai?: boolean
          id?: string
          kind?: string
          notes?: string | null
          start_date: string
          status?: string
          title: string
          updated_at?: string
          user_id: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_name?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          file_path?: string
          has_ematerai?: boolean
          id?: string
          kind?: string
          notes?: string | null
          start_date?: string
          status?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_contracts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_contracts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_subscriptions: {
        Row: {
          currency: string
          fx_rate: number | null
          amount_idr: number
          anchor_date: string
          category: string
          created_at: string
          created_by: string | null
          cycle: string
          ends_on: string | null
          id: string
          name: string
          notes: string | null
          updated_at: string
        }
        Insert: {
          currency?: string
          fx_rate?: number | null
          amount_idr: number
          anchor_date: string
          category?: string
          created_at?: string
          created_by?: string | null
          cycle?: string
          ends_on?: string | null
          id?: string
          name: string
          notes?: string | null
          updated_at?: string
        }
        Update: {
          currency?: string
          fx_rate?: number | null
          amount_idr?: number
          anchor_date?: string
          category?: string
          created_at?: string
          created_by?: string | null
          cycle?: string
          ends_on?: string | null
          id?: string
          name?: string
          notes?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      internal_calendar_events: {
        Row: {
          assigned_emails: string[] | null
          created_at: string | null
          created_by: string | null
          description: string | null
          end_time: string
          event_type: string | null
          google_event_id: string | null
          id: string
          start_time: string
          title: string
        }
        Insert: {
          assigned_emails?: string[] | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          end_time: string
          event_type?: string | null
          google_event_id?: string | null
          id?: string
          start_time: string
          title: string
        }
        Update: {
          assigned_emails?: string[] | null
          created_at?: string | null
          created_by?: string | null
          description?: string | null
          end_time?: string
          event_type?: string | null
          google_event_id?: string | null
          id?: string
          start_time?: string
          title?: string
        }
        Relationships: []
      }
      leave_requests: {
        Row: {
          created_at: string | null
          end_date: string
          id: number
          leave_type: string
          proof_url: string | null
          reason: string | null
          review_note: string | null
          start_date: string
          status: Database["public"]["Enums"]["request_status"]
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          end_date: string
          id?: number
          leave_type?: string
          proof_url?: string | null
          reason?: string | null
          review_note?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          end_date?: string
          id?: number
          leave_type?: string
          proof_url?: string | null
          reason?: string | null
          review_note?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["request_status"]
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string | null
          id: string
          is_read: boolean | null
          link: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          link?: string | null
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operational_costs: {
        Row: {
          amount_idr: number
          amount_original: number
          category: Database["public"]["Enums"]["operational_cost_category"]
          created_at: string | null
          currency_original: Database["public"]["Enums"]["currency_original_enum"]
          exchange_rate_assumed: number
          id: string
          is_active: boolean
          item_name: string
          updated_at: string | null
        }
        Insert: {
          amount_idr?: number
          amount_original?: number
          category?: Database["public"]["Enums"]["operational_cost_category"]
          created_at?: string | null
          currency_original?: Database["public"]["Enums"]["currency_original_enum"]
          exchange_rate_assumed?: number
          id?: string
          is_active?: boolean
          item_name: string
          updated_at?: string | null
        }
        Update: {
          amount_idr?: number
          amount_original?: number
          category?: Database["public"]["Enums"]["operational_cost_category"]
          created_at?: string | null
          currency_original?: Database["public"]["Enums"]["currency_original_enum"]
          exchange_rate_assumed?: number
          id?: string
          is_active?: boolean
          item_name?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      one_on_one_slots: {
        Row: {
          booked_at: string | null
          booked_by: string | null
          created_at: string | null
          cycle_name: string
          end_at: string
          google_event_id: string | null
          id: string
          location: string | null
          meeting_url: string | null
          mode: string
          organizer_id: string | null
          start_at: string
          status: string
          updated_at: string | null
        }
        Insert: {
          booked_at?: string | null
          booked_by?: string | null
          created_at?: string | null
          cycle_name: string
          end_at: string
          google_event_id?: string | null
          id?: string
          location?: string | null
          meeting_url?: string | null
          mode: string
          organizer_id?: string | null
          start_at: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          booked_at?: string | null
          booked_by?: string | null
          created_at?: string | null
          cycle_name?: string
          end_at?: string
          google_event_id?: string | null
          id?: string
          location?: string | null
          meeting_url?: string | null
          mode?: string
          organizer_id?: string | null
          start_at?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "one_on_one_slots_booked_by_fkey"
            columns: ["booked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "one_on_one_slots_organizer_id_fkey"
            columns: ["organizer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_reviews: {
        Row: {
          created_at: string | null
          cycle_id: string
          edited_at: string | null
          feedback_continue: string | null
          feedback_start: string | null
          feedback_stop: string | null
          id: string
          justification_communication: string | null
          justification_initiative: string | null
          justification_leadership: string | null
          justification_quality: string | null
          justification_reliability: string | null
          processed_content: Json | null
          reviewee_id: string
          reviewer_id: string
          score_communication: number | null
          score_initiative: number | null
          score_leadership: number | null
          score_quality: number | null
          score_reliability: number | null
          status: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          cycle_id: string
          edited_at?: string | null
          feedback_continue?: string | null
          feedback_start?: string | null
          feedback_stop?: string | null
          id?: string
          justification_communication?: string | null
          justification_initiative?: string | null
          justification_leadership?: string | null
          justification_quality?: string | null
          justification_reliability?: string | null
          processed_content?: Json | null
          reviewee_id: string
          reviewer_id: string
          score_communication?: number | null
          score_initiative?: number | null
          score_leadership?: number | null
          score_quality?: number | null
          score_reliability?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          cycle_id?: string
          edited_at?: string | null
          feedback_continue?: string | null
          feedback_start?: string | null
          feedback_stop?: string | null
          id?: string
          justification_communication?: string | null
          justification_initiative?: string | null
          justification_leadership?: string | null
          justification_quality?: string | null
          justification_reliability?: string | null
          processed_content?: Json | null
          reviewee_id?: string
          reviewer_id?: string
          score_communication?: number | null
          score_initiative?: number | null
          score_leadership?: number | null
          score_quality?: number | null
          score_reliability?: number | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_reviews_reviewee_id_fkey"
            columns: ["reviewee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_methods: {
        Row: {
          type: string
          details: Json
          notes: string | null
          qr_path: string | null
          verified_at: string | null
          sort: number
          created_at: string
          id: string
          is_active: boolean
          name: string
        }
        Insert: {
          type?: string
          details?: Json
          notes?: string | null
          qr_path?: string | null
          verified_at?: string | null
          sort?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
        }
        Update: {
          type?: string
          details?: Json
          notes?: string | null
          qr_path?: string | null
          verified_at?: string | null
          sort?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
        }
        Relationships: []
      }
      performance_summaries: {
        Row: {
          additional_feedback: string | null
          created_at: string | null
          cycle_id: string
          feedback_continue: string | null
          feedback_start: string | null
          feedback_stop: string | null
          id: string
          overall_percentage: number | null
          overall_score: number | null
          reviewee_id: string
          score_communication: number | null
          score_initiative: number | null
          score_leadership: number | null
          score_quality: number | null
          score_reliability: number | null
          total_user: number | null
          updated_at: string | null
        }
        Insert: {
          additional_feedback?: string | null
          created_at?: string | null
          cycle_id: string
          feedback_continue?: string | null
          feedback_start?: string | null
          feedback_stop?: string | null
          id?: string
          overall_percentage?: number | null
          overall_score?: number | null
          reviewee_id: string
          score_communication?: number | null
          score_initiative?: number | null
          score_leadership?: number | null
          score_quality?: number | null
          score_reliability?: number | null
          total_user?: number | null
          updated_at?: string | null
        }
        Update: {
          additional_feedback?: string | null
          created_at?: string | null
          cycle_id?: string
          feedback_continue?: string | null
          feedback_start?: string | null
          feedback_stop?: string | null
          id?: string
          overall_percentage?: number | null
          overall_score?: number | null
          reviewee_id?: string
          score_communication?: number | null
          score_initiative?: number | null
          score_leadership?: number | null
          score_quality?: number | null
          score_reliability?: number | null
          total_user?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "performance_summaries_cycle_id_fkey"
            columns: ["cycle_id"]
            isOneToOne: false
            referencedRelation: "review_cycles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_summaries_reviewee_id_fkey"
            columns: ["reviewee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      policy_documents: {
        Row: {
          archived_at: string | null
          category: string
          created_at: string
          created_by: string | null
          current_version_id: string | null
          id: string
          owner_role: string | null
          slug: string
          summary: string | null
          title: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          category: string
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          id?: string
          owner_role?: string | null
          slug: string
          summary?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          category?: string
          created_at?: string
          created_by?: string | null
          current_version_id?: string | null
          id?: string
          owner_role?: string | null
          slug?: string
          summary?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_documents_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_documents_current_version_id_fkey"
            columns: ["current_version_id"]
            isOneToOne: false
            referencedRelation: "policy_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      policy_versions: {
        Row: {
          body: string
          change_summary: string | null
          content: Json
          created_at: string
          created_by: string | null
          document_id: string
          effective_at: string | null
          id: string
          published_at: string | null
          status: string
          summary: string | null
          title: string
          updated_at: string
          version_number: string
        }
        Insert: {
          body?: string
          change_summary?: string | null
          content?: Json
          created_at?: string
          created_by?: string | null
          document_id: string
          effective_at?: string | null
          id?: string
          published_at?: string | null
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
          version_number: string
        }
        Update: {
          body?: string
          change_summary?: string | null
          content?: Json
          created_at?: string
          created_by?: string | null
          document_id?: string
          effective_at?: string | null
          id?: string
          published_at?: string | null
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
          version_number?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_versions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_versions_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "policy_documents"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string | null
          employment_type: string
          join_date: string | null
          full_name: string | null
          hourly_rate: number | null
          id: string
          is_super_admin: boolean | null
          job_title: Database["public"]["Enums"]["job_title"]
          kpi_role: string | null
          krt_id: string
          manager_id: string | null
          monthly_salary: number | null
          role: Database["public"]["Enums"]["app_role"]
          team_id: string | null
          updated_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          employment_type?: string
          join_date?: string | null
          full_name?: string | null
          hourly_rate?: number | null
          id: string
          is_super_admin?: boolean | null
          job_title?: Database["public"]["Enums"]["job_title"]
          kpi_role?: string | null
          krt_id?: string
          manager_id?: string | null
          monthly_salary?: number | null
          role?: Database["public"]["Enums"]["app_role"]
          team_id?: string | null
          updated_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          employment_type?: string
          join_date?: string | null
          full_name?: string | null
          hourly_rate?: number | null
          id?: string
          is_super_admin?: boolean | null
          job_title?: Database["public"]["Enums"]["job_title"]
          kpi_role?: string | null
          krt_id?: string
          manager_id?: string | null
          monthly_salary?: number | null
          role?: Database["public"]["Enums"]["app_role"]
          team_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profiles_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "profiles_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "teams"
            referencedColumns: ["id"]
          },
        ]
      }
      role_page_defaults: {
        Row: {
          created_at: string
          granted: boolean
          id: string
          page_slug: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          granted?: boolean
          id?: string
          page_slug: string
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          granted?: boolean
          id?: string
          page_slug?: string
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "role_page_defaults_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      user_page_permissions: {
        Row: {
          created_at: string | null
          granted: boolean
          granted_by: string | null
          id: string
          page_slug: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          granted?: boolean
          granted_by?: string | null
          id?: string
          page_slug: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          granted?: boolean
          granted_by?: string | null
          id?: string
          page_slug?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_page_permissions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_page_permissions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      kpi_bonuses: {
        Row: {
          id: string
          user_id: string
          month: string
          position: number
          points: number
          reason: string
        }
        Insert: {
          id?: string
          user_id: string
          month: string
          position: number
          points: number
          reason: string
        }
        Update: {
          id?: string
          user_id?: string
          month?: string
          position?: number
          points?: number
          reason?: string
        }
        Relationships: []
      }
      kpi_day_allocations: {
        Row: {
          user_id: string
          week_start: string
          month: string
          project_days: number
          internal_days: number
          other_days: number
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          week_start: string
          month: string
          project_days: number
          internal_days: number
          other_days?: number
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          week_start?: string
          month?: string
          project_days?: number
          internal_days?: number
          other_days?: number
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      kpi_briefs: {
        Row: {
          task_id: string
          output_type: string | null
          from_client: boolean | null
          client_permission: boolean
          swapped: boolean
          due_on: string | null
          paused_days: number
          paused_on: string | null
          started_on: string | null
          submitted_on: string | null
          c_brief: number | null
          c_visual: number | null
          c_consistent: number | null
          c_ready: number | null
          c_explain: number | null
          average: number | null
          note: string | null
          reviewed_on: string | null
          reviewed_by: string | null
          credited: string[]
        }
        Insert: {
          task_id: string
          output_type?: string | null
          from_client?: boolean | null
          client_permission?: boolean
          swapped?: boolean
          due_on?: string | null
          paused_days?: number
          paused_on?: string | null
          started_on?: string | null
          submitted_on?: string | null
          c_brief?: number | null
          c_visual?: number | null
          c_consistent?: number | null
          c_ready?: number | null
          c_explain?: number | null
          note?: string | null
          reviewed_on?: string | null
          reviewed_by?: string | null
          credited?: string[]
        }
        Update: {
          task_id?: string
          output_type?: string | null
          from_client?: boolean | null
          client_permission?: boolean
          swapped?: boolean
          due_on?: string | null
          paused_days?: number
          paused_on?: string | null
          started_on?: string | null
          submitted_on?: string | null
          c_brief?: number | null
          c_visual?: number | null
          c_consistent?: number | null
          c_ready?: number | null
          c_explain?: number | null
          note?: string | null
          reviewed_on?: string | null
          reviewed_by?: string | null
          credited?: string[]
        }
        Relationships: []
      }
      kpi_delay_logs: {
        Row: {
          id: string
          user_id: string
          title: string
          project_id: string | null
          reason: string
          days: number
          due_on: string
          logged_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          project_id?: string | null
          reason: string
          days: number
          due_on: string
          logged_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          project_id?: string | null
          reason?: string
          days?: number
          due_on?: string
          logged_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      kpi_disputes: {
        Row: {
          id: string
          user_id: string
          month: string
          score_published_at: string
          contested_score: number
          evidence: string
          status: string
          answer: string | null
          submitted_at: string
          answered_by: string | null
          answered_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          month: string
          score_published_at: string
          contested_score: number
          evidence: string
          status?: string
          answer?: string | null
          submitted_at?: string
          answered_by?: string | null
          answered_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          month?: string
          score_published_at?: string
          contested_score?: number
          evidence?: string
          status?: string
          answer?: string | null
          submitted_at?: string
          answered_by?: string | null
          answered_at?: string | null
        }
        Relationships: []
      }
      kpi_month_reviews: {
        Row: {
          user_id: string
          month: string
          kpi_role: string
          attitude_score: number | null
          attitude_note: string | null
          final_score: number | null
          published_at: string | null
          published_by: string | null
          dispute_until: string | null
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          month: string
          kpi_role: string
          attitude_score?: number | null
          attitude_note?: string | null
          final_score?: number | null
          published_at?: string | null
          published_by?: string | null
          dispute_until?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          month?: string
          kpi_role?: string
          attitude_score?: number | null
          attitude_note?: string | null
          final_score?: number | null
          published_at?: string | null
          published_by?: string | null
          dispute_until?: string | null
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      kpi_month_scores: {
        Row: {
          user_id: string
          month: string
          mode: string
          kpi_key: string
          weight: number
          score: number | null
          note: string | null
        }
        Insert: {
          user_id: string
          month: string
          mode: string
          kpi_key: string
          weight: number
          score?: number | null
          note?: string | null
        }
        Update: {
          user_id?: string
          month?: string
          mode?: string
          kpi_key?: string
          weight?: number
          score?: number | null
          note?: string | null
        }
        Relationships: []
      }
      kpi_period_locks: {
        Row: {
          period: string
          locked_at: string
          locked_by: string | null
        }
        Insert: {
          period: string
          locked_at?: string
          locked_by?: string | null
        }
        Update: {
          period?: string
          locked_at?: string
          locked_by?: string | null
        }
        Relationships: []
      }
      kpi_rubric_reviews: {
        Row: {
          id: string
          user_id: string
          title: string
          mode: string
          project_id: string | null
          link: string | null
          reviewed_on: string
          c_brief: number | null
          c_visual: number | null
          c_consistent: number | null
          c_ready: number | null
          c_explain: number | null
          average: number | null
          note: string | null
          created_by: string | null
          created_at: string
          updated_by: string | null
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          mode: string
          project_id?: string | null
          link?: string | null
          reviewed_on: string
          c_brief?: number | null
          c_visual?: number | null
          c_consistent?: number | null
          c_ready?: number | null
          c_explain?: number | null
          note?: string | null
          created_by?: string | null
          created_at?: string
          updated_by?: string | null
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          mode?: string
          project_id?: string | null
          link?: string | null
          reviewed_on?: string
          c_brief?: number | null
          c_visual?: number | null
          c_consistent?: number | null
          c_ready?: number | null
          c_explain?: number | null
          note?: string | null
          created_by?: string | null
          created_at?: string
          updated_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      kpi_self_scores: {
        Row: {
          user_id: string
          month: string
          mode: string
          kpi_key: string
          score: number | null
          note: string | null
          updated_at: string
        }
        Insert: {
          user_id: string
          month: string
          mode: string
          kpi_key: string
          score?: number | null
          note?: string | null
          updated_at?: string
        }
        Update: {
          user_id?: string
          month?: string
          mode?: string
          kpi_key?: string
          score?: number | null
          note?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      kpi_snapshots: {
        Row: {
          period: string
          user_id: string
          parts: Json
          final: Json
          created_at: string
        }
        Insert: {
          period: string
          user_id: string
          parts: Json
          final: Json
          created_at?: string
        }
        Update: {
          period?: string
          user_id?: string
          parts?: Json
          final?: Json
          created_at?: string
        }
        Relationships: []
      }
      project_calculations: {
        Row: {
          created_at: string
          exchange_rate: number
          freelance_squad: Json
          hours_per_day: number
          id: string
          phases: Json
          project_id: string
          revenue_usd: number
          squad: Json
          target_margin: number
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          exchange_rate?: number
          freelance_squad?: Json
          hours_per_day?: number
          id?: string
          phases?: Json
          project_id: string
          revenue_usd?: number
          squad?: Json
          target_margin?: number
          title?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          exchange_rate?: number
          freelance_squad?: Json
          hours_per_day?: number
          id?: string
          phases?: Json
          project_id?: string
          revenue_usd?: number
          squad?: Json
          target_margin?: number
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_calculations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_documents: {
        Row: {
          id: string
          project_id: string
          kind: string
          title: string
          status: string
          file_path: string | null
          file_name: string | null
          file_size: number | null
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          kind?: string
          title: string
          status?: string
          file_path?: string | null
          file_name?: string | null
          file_size?: number | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          kind?: string
          title?: string
          status?: string
          file_path?: string | null
          file_name?: string | null
          file_size?: number | null
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_files: {
        Row: {
          id: string
          project_id: string
          folder_id: string | null
          name: string
          file_path: string
          file_size: number | null
          mime_type: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          folder_id?: string | null
          name: string
          file_path: string
          file_size?: number | null
          mime_type?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          folder_id?: string | null
          name?: string
          file_path?: string
          file_size?: number | null
          mime_type?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      project_folders: {
        Row: {
          id: string
          is_internal: boolean
          project_id: string
          name: string
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          is_internal?: boolean
          project_id: string
          name: string
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          is_internal?: boolean
          project_id?: string
          name?: string
          created_by?: string | null
          created_at?: string
        }
        Relationships: []
      }
      project_phases: {
        Row: {
          id: string
          project_id: string
          name: string
          position: number
          status: string
          completed_at: string | null
          created_at: string
          due_date: string | null
          sla_weight: number | null
        }
        Insert: {
          id?: string
          project_id: string
          name: string
          position: number
          status?: string
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          sla_weight?: number | null
        }
        Update: {
          id?: string
          project_id?: string
          name?: string
          position?: number
          status?: string
          completed_at?: string | null
          created_at?: string
          due_date?: string | null
          sla_weight?: number | null
        }
        Relationships: []
      }
      process_phases: {
        Row: {
          description: string | null
          id: string
          name: string
          position: number
          process_id: string
        }
        Insert: {
          description?: string | null
          id?: string
          name: string
          position?: number
          process_id: string
        }
        Update: {
          description?: string | null
          id?: string
          name?: string
          position?: number
          process_id?: string
        }
        Relationships: []
      }
      process_steps: {
        Row: {
          description: string | null
          id: string
          phase_id: string
          position: number
          title: string
        }
        Insert: {
          description?: string | null
          id?: string
          phase_id: string
          position?: number
          title: string
        }
        Update: {
          description?: string | null
          id?: string
          phase_id?: string
          position?: number
          title?: string
        }
        Relationships: []
      }
      process_tasks: {
        Row: {
          id: string
          position: number
          step_id: string
          title: string
        }
        Insert: {
          id?: string
          position?: number
          step_id: string
          title: string
        }
        Update: {
          id?: string
          position?: number
          step_id?: string
          title?: string
        }
        Relationships: []
      }
      processes: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_default: boolean
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_default?: boolean
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_default?: boolean
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_steps: {
        Row: {
          id: string
          project_id: string
          phase_id: string
          title: string
          status: string
          position: number
          created_by: string | null
          description: string | null
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          phase_id: string
          title: string
          status?: string
          position?: number
          created_by?: string | null
          description?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          phase_id?: string
          title?: string
          status?: string
          position?: number
          created_by?: string | null
          description?: string | null
          created_at?: string
        }
        Relationships: []
      }
      project_tasks: {
        Row: {
          id: string
          project_id: string
          phase_id: string | null
          parent_id: string | null
          title: string
          assignee_id: string | null
          assignee_ids: string[]
          due_date: string | null
          done: boolean
          completed_at: string | null
          created_by: string | null
          created_at: string
          status: string
          position: number | null
          description: string | null
          priority: string
        }
        Insert: {
          id?: string
          project_id: string
          phase_id?: string | null
          parent_id?: string | null
          title: string
          assignee_id?: string | null
          assignee_ids?: string[]
          due_date?: string | null
          done?: boolean
          completed_at?: string | null
          created_by?: string | null
          created_at?: string
          status?: string
          position?: number | null
          description?: string | null
          priority?: string
        }
        Update: {
          id?: string
          project_id?: string
          phase_id?: string | null
          parent_id?: string | null
          title?: string
          assignee_id?: string | null
          assignee_ids?: string[]
          due_date?: string | null
          done?: boolean
          completed_at?: string | null
          created_by?: string | null
          created_at?: string
          status?: string
          position?: number | null
          description?: string | null
          priority?: string
        }
        Relationships: []
      }
      project_task_comments: {
        Row: {
          id: string
          task_id: string
          project_id: string
          author_id: string
          body: string
          mentions: string[]
          created_at: string
        }
        Insert: {
          id?: string
          task_id: string
          /** Set from the task by a trigger. */
          project_id?: string
          author_id?: string
          body: string
          mentions?: string[]
          created_at?: string
        }
        Update: {
          id?: string
          task_id?: string
          project_id?: string
          author_id?: string
          body?: string
          mentions?: string[]
          created_at?: string
        }
        Relationships: []
      }
      project_invoices: {
        Row: {
          payment_schedule: Json
          client_snapshot: Json | null
          payment_snapshot: Json | null
          terms_note: string | null
          currency: string
          fx_rate: number | null
          amount_idr: number
          amount_paid_idr: number
          created_at: string
          due_date: string
          id: string
          invoice_number: string
          issue_date: string
          line_items: Json
          notes: string | null
          payment_method_id: string | null
          project_id: string
          status: "Draft" | "Sent" | "Partial" | "Paid" | "Overdue" | "Refunded"
          updated_at: string
        }
        Insert: {
          payment_schedule?: Json
          client_snapshot?: Json | null
          payment_snapshot?: Json | null
          terms_note?: string | null
          currency?: string
          fx_rate?: number | null
          amount_idr?: number
          amount_paid_idr?: number
          created_at?: string
          due_date: string
          id?: string
          invoice_number: string
          issue_date: string
          line_items?: Json
          notes?: string | null
          payment_method_id?: string | null
          project_id: string
          status?:
            | "Draft"
            | "Sent"
            | "Partial"
            | "Paid"
            | "Overdue"
            | "Refunded"
          updated_at?: string
        }
        Update: {
          payment_schedule?: Json
          client_snapshot?: Json | null
          payment_snapshot?: Json | null
          terms_note?: string | null
          currency?: string
          fx_rate?: number | null
          amount_idr?: number
          amount_paid_idr?: number
          created_at?: string
          due_date?: string
          id?: string
          invoice_number?: string
          issue_date?: string
          line_items?: Json
          notes?: string | null
          payment_method_id?: string | null
          project_id?: string
          status?:
            | "Draft"
            | "Sent"
            | "Partial"
            | "Paid"
            | "Overdue"
            | "Refunded"
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_invoices_payment_method_id_fkey"
            columns: ["payment_method_id"]
            isOneToOne: false
            referencedRelation: "payment_methods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_invoices_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      project_assignments: {
        Row: {
          created_at: string | null
          id: string
          is_lead: boolean | null
          project_id: string
          role_in_project: Database["public"]["Enums"]["project_role_enum"]
          user_id: string
          weight_in_quarter: number | null
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_lead?: boolean | null
          project_id: string
          role_in_project: Database["public"]["Enums"]["project_role_enum"]
          user_id: string
          weight_in_quarter?: number | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_lead?: boolean | null
          project_id?: string
          role_in_project?: Database["public"]["Enums"]["project_role_enum"]
          user_id?: string
          weight_in_quarter?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "employee_kpi_overview"
            referencedColumns: ["project_id"]
          },
          {
            foreignKeyName: "project_assignments_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      project_sla_scores: {
        Row: {
          actual_result: string
          assignment_id: string
          created_at: string | null
          id: string
          milestone_name: string
          score_achieved: number
          score_target: number | null
          target_percentage: number | null
          weight_percentage: number
          phase_id: string | null
          override_reason: string | null
        }
        Insert: {
          actual_result: string
          assignment_id: string
          created_at?: string | null
          id?: string
          milestone_name: string
          score_achieved: number
          score_target?: number | null
          target_percentage?: number | null
          weight_percentage: number
          phase_id?: string | null
          override_reason?: string | null
        }
        Update: {
          actual_result?: string
          assignment_id?: string
          created_at?: string | null
          id?: string
          milestone_name?: string
          score_achieved?: number
          score_target?: number | null
          target_percentage?: number | null
          weight_percentage?: number
          phase_id?: string | null
          override_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_sla_scores_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "project_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      project_work_quality_scores: {
        Row: {
          assignment_id: string
          competency_id: string
          created_at: string | null
          id: string
          is_achieved: boolean | null
          notes: string | null
        }
        Insert: {
          assignment_id: string
          competency_id: string
          created_at?: string | null
          id?: string
          is_achieved?: boolean | null
          notes?: string | null
        }
        Update: {
          assignment_id?: string
          competency_id?: string
          created_at?: string | null
          id?: string
          is_achieved?: boolean | null
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "project_work_quality_scores_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "project_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_work_quality_scores_competency_id_fkey"
            columns: ["competency_id"]
            isOneToOne: false
            referencedRelation: "competency_library"
            referencedColumns: ["id"]
          },
        ]
      }
      project_categories: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          category_id: string | null
          client_id: string | null
          process_id: string | null
          phases_off: boolean
          kpi_board: boolean
          client_name: string | null
          client_contact: string | null
          client_email: string | null
          client_phone: string | null
          created_at: string | null
          description: string | null
          end_date: string
          id: string
          name: string
          quarter_id: string
          start_date: string
          status: Database["public"]["Enums"]["project_status_enum"] | null
          stage: string | null
          previous_id: string | null
          position: number | null
          updated_at: string | null
        }
        Insert: {
          category_id?: string | null
          client_id?: string | null
          process_id?: string | null
          phases_off?: boolean
          kpi_board?: boolean
          client_name?: string | null
          client_contact?: string | null
          client_email?: string | null
          client_phone?: string | null
          created_at?: string | null
          description?: string | null
          end_date: string
          id?: string
          name: string
          quarter_id: string
          start_date: string
          status?: Database["public"]["Enums"]["project_status_enum"] | null
          stage?: string | null
          previous_id?: string | null
          position?: number | null
          updated_at?: string | null
        }
        Update: {
          category_id?: string | null
          client_id?: string | null
          process_id?: string | null
          phases_off?: boolean
          kpi_board?: boolean
          client_name?: string | null
          client_contact?: string | null
          client_email?: string | null
          client_phone?: string | null
          created_at?: string | null
          description?: string | null
          end_date?: string
          id?: string
          name?: string
          quarter_id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["project_status_enum"] | null
          stage?: string | null
          previous_id?: string | null
          position?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      review_cycles: {
        Row: {
          quarter: string | null
          created_at: string | null
          end_date: string
          id: string
          is_active: boolean | null
          name: string
          start_date: string
        }
        Insert: {
          quarter?: string | null
          created_at?: string | null
          end_date: string
          id?: string
          is_active?: boolean | null
          name: string
          start_date: string
        }
        Update: {
          quarter?: string | null
          created_at?: string | null
          end_date?: string
          id?: string
          is_active?: boolean | null
          name?: string
          start_date?: string
        }
        Relationships: []
      }
      slas: {
        Row: {
          agency_info: Json
          archived_at: string | null
          client_info: Json
          client_name: string
          created_at: string
          id: string
          milestones: Json
          project_id: string | null
          project_name: string
          scope_of_work: Json
          updated_at: string
          user_id: string
        }
        Insert: {
          agency_info?: Json
          archived_at?: string | null
          client_info?: Json
          client_name: string
          created_at?: string
          id?: string
          milestones?: Json
          project_id?: string | null
          project_name: string
          scope_of_work?: Json
          updated_at?: string
          user_id: string
        }
        Update: {
          agency_info?: Json
          archived_at?: string | null
          client_info?: Json
          client_name?: string
          created_at?: string
          id?: string
          milestones?: Json
          project_id?: string | null
          project_name?: string
          scope_of_work?: Json
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "slas_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "slas_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      santuy_settings: {
        Row: {
          id: boolean
          weekday: number
          start_time: string
          duration_min: number
          timezone: string
          anchor_date: string
          anchor_index: number
          meet_url: string | null
          google_event_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          id?: boolean
          weekday?: number
          start_time?: string
          duration_min?: number
          timezone?: string
          anchor_date?: string
          anchor_index?: number
          meet_url?: string | null
          google_event_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          id?: boolean
          weekday?: number
          start_time?: string
          duration_min?: number
          timezone?: string
          anchor_date?: string
          anchor_index?: number
          meet_url?: string | null
          google_event_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      santuy_members: {
        Row: {
          profile_id: string
          position: number
          active: boolean
          added_at: string
        }
        Insert: {
          profile_id: string
          position: number
          active?: boolean
          added_at?: string
        }
        Update: {
          profile_id?: string
          position?: number
          active?: boolean
          added_at?: string
        }
        Relationships: []
      }
      santuy_weeks: {
        Row: {
          date: string
          kind: string
          profile_id: string | null
          note: string | null
          created_at: string
        }
        Insert: {
          date: string
          kind: string
          profile_id?: string | null
          note?: string | null
          created_at?: string
        }
        Update: {
          date?: string
          kind?: string
          profile_id?: string | null
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      teams: {
        Row: {
          code: string | null
          created_at: string | null
          id: string
          name: string
        }
        Insert: {
          code?: string | null
          created_at?: string | null
          id?: string
          name: string
        }
        Update: {
          code?: string | null
          created_at?: string | null
          id?: string
          name?: string
        }
        Relationships: []
      }
      whats_new_entries: {
        Row: {
          id: string
          date: string
          title: string
          summary: string
          tags: string[]
          area: string
          audience: string
          surface: string
          thumbnail_url: string | null
          body: string
          published: boolean
          sort: number
          created_by: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id: string
          date?: string
          title: string
          summary?: string
          tags?: string[]
          area?: string
          audience?: string
          surface?: string
          thumbnail_url?: string | null
          body?: string
          published?: boolean
          sort?: number
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          date?: string
          title?: string
          summary?: string
          tags?: string[]
          area?: string
          audience?: string
          surface?: string
          thumbnail_url?: string | null
          body?: string
          published?: boolean
          sort?: number
          created_by?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      employee_kpi_overview: {
        Row: {
          full_name: string | null
          project_id: string | null
          project_kpi: number | null
          project_name: string | null
          quality_score: number | null
          quarter_id: string | null
          sla_score: number | null
          user_id: string | null
          weight_in_quarter: number | null
        }
        Relationships: [
          {
            foreignKeyName: "project_assignments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      acknowledge_contract: {
        Args: { contract_id: string; typed_name: string }
        Returns: undefined
      }
      delete_project_phase: {
        Args: { p_phase_id: string }
        Returns: undefined
      }
      remove_project_phases: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      reorder_project_phases: {
        Args: { p_ids: string[]; p_project_id: string }
        Returns: undefined
      }
      apply_process: {
        Args: {
          p_process_id: string
          p_project_id: string
          p_replace?: boolean
        }
        Returns: undefined
      }
      review_cycle_averages: {
        Args: { p_cycle_id: string }
        Returns: {
          people: number
          overall_percentage: number
          score_quality: number
          score_reliability: number
          score_communication: number
          score_initiative: number
          score_leadership: number
        }[]
      }
      kpi_published_users: {
        Args: { p_month: string }
        Returns: string[]
      }
      save_kpi_month: {
        Args: {
          p_user_id: string
          p_month: string
          p_role: string
          p_attitude: number | null
          p_attitude_note: string | null
          p_scores: Json
        }
        Returns: undefined
      }
      save_kpi_month_with_bonus: {
        Args: {
          p_user_id: string
          p_month: string
          p_role: string
          p_attitude: number | null
          p_attitude_note: string | null
          p_scores: Json
          p_bonuses: Json
        }
        Returns: undefined
      }
      submit_kpi_dispute: {
        Args: { p_month: string; p_evidence: string }
        Returns: undefined
      }
      answer_kpi_dispute: {
        Args: { p_id: string; p_accept: boolean; p_answer: string }
        Returns: undefined
      }
      kpi_internal_briefs: {
        Args: { p_since: string }
        Returns: {
          task_id: string
          project_id: string
          title: string
          status: string
          people: string[]
          output_type: string | null
          from_client: boolean | null
          client_permission: boolean
          swapped: boolean
          due_on: string | null
          paused_days: number
          paused_on: string | null
          started_on: string | null
          submitted_on: string | null
          c_brief: number | null
          c_visual: number | null
          c_consistent: number | null
          c_ready: number | null
          c_explain: number | null
          average: number | null
          note: string | null
          reviewed_on: string | null
          stages: number
          stages_done: number
          draft_ready: boolean
        }[]
      }
      kpi_brief_cards: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      kpi_projects_held: {
        Args: { p_from: string; p_to: string }
        Returns: { user_id: string; name: string }[]
      }
      set_kpi_board: {
        Args: { p_project_id: string | null }
        Returns: undefined
      }
      save_phase_overrides: {
        Args: { p_assignment_id: string; p_overrides: Json }
        Returns: undefined
      }
      save_assignment_scores: {
        Args: { p_assignment_id: string; p_sla: Json; p_quality: Json }
        Returns: undefined
      }
      publish_policy: {
        Args: {
          p_document_id: string
          p_change_summary: string
          p_effective_at?: string
          p_notify?: boolean
        }
        Returns: string
      }
      review_pairs: {
        Args: { p_quarter: string }
        Returns: { reviewer_id: string; reviewee_id: string }[]
      }
      get_team_compensation: {
        Args: never
        Returns: {
          id: string
          full_name: string | null
          job_title: string | null
          role: Database["public"]["Enums"]["app_role"]
          hourly_rate: number | null
          monthly_salary: number | null
        }[]
      }
      calculate_working_days: {
        Args: { end_date: string; start_date: string }
        Returns: number
      }
      get_dashboard_stats: { Args: { quarter_input: string }; Returns: Json }
      get_kpi_rating: { Args: { p_score: number }; Returns: string }
      get_my_role: {
        Args: never
        Returns: Database["public"]["Enums"]["app_role"]
      }
      get_quarter_kpi: {
        Args: { p_quarter_id: string; p_user_id: string }
        Returns: number
      }
      is_stakeholder: { Args: never; Returns: boolean }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
    }
    Enums: {
      app_role: "stakeholder" | "employee"
      job_title: "Admin" | "Project Manager" | "Designer" | "Web Developer"
      operational_cost_category: "tools" | "facility" | "marketing" | "other"
      currency_original_enum: "IDR" | "USD" | "EUR"
      project_role_enum:
        | "UIX Designer"
        | "Brand Designer"
        | "Webflow Developer"
        | "Project Manager"
        | "Admin"
      project_status_enum:
        | "Planned"
        | "Active"
        | "Review"
        | "Paused"
        | "Completed"
        | "Archived"
      request_status: "pending" | "approved" | "rejected"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["stakeholder", "employee"],
      job_title: ["Admin", "Project Manager", "Designer", "Web Developer"],
      project_role_enum: [
        "UIX Designer",
        "Brand Designer",
        "Webflow Developer",
        "Project Manager",
        "Admin",
      ],
      project_status_enum: [
        "Planned",
        "Active",
        "Review",
        "Paused",
        "Completed",
        "Archived",
      ],
      request_status: ["pending", "approved", "rejected"],
    },
  },
} as const
