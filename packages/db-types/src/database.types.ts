// Generated from Supabase project wfdyyhemhijrhnqitgel. Regenerate after every migration; do not edit by hand.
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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      ai_logs: {
        Row: {
          at: string
          cost_usd: number
          error: string | null
          id: number
          input_tokens: number
          latency_ms: number | null
          model: string
          ok: boolean
          output_tokens: number
          task_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          at?: string
          cost_usd?: number
          error?: string | null
          id?: never
          input_tokens?: number
          latency_ms?: number | null
          model: string
          ok: boolean
          output_tokens?: number
          task_key: string
          user_id: string
        }
        Update: {
          at?: string
          cost_usd?: number
          error?: string | null
          id?: never
          input_tokens?: number
          latency_ms?: number | null
          model?: string
          ok?: boolean
          output_tokens?: number
          task_key?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_model_routes: {
        Row: {
          max_tokens: number
          model_chain: string[]
          notes: string
          task_key: string
          temperature: number
        }
        ComputedFields: never
        Insert: {
          max_tokens?: number
          model_chain: string[]
          notes?: string
          task_key: string
          temperature?: number
        }
        Update: {
          max_tokens?: number
          model_chain?: string[]
          notes?: string
          task_key?: string
          temperature?: number
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor: Database["public"]["Enums"]["actor_kind"]
          after: Json | null
          at: string
          before: Json | null
          id: number
          row_id: string | null
          table_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor?: Database["public"]["Enums"]["actor_kind"]
          after?: Json | null
          at?: string
          before?: Json | null
          id?: never
          row_id?: string | null
          table_name: string
          user_id: string
        }
        Update: {
          action?: string
          actor?: Database["public"]["Enums"]["actor_kind"]
          after?: Json | null
          at?: string
          before?: Json | null
          id?: never
          row_id?: string | null
          table_name?: string
          user_id?: string
        }
        Relationships: []
      }
      block_rules: {
        Row: {
          active_from: string
          active_until: string | null
          created_at: string
          daily_budget_minutes: number | null
          id: string
          kind: Database["public"]["Enums"]["block_kind"]
          platform: Database["public"]["Enums"]["device_platform"] | null
          schedule: Json | null
          scope: Database["public"]["Enums"]["block_scope"]
          user_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string
          active_until?: string | null
          created_at?: string
          daily_budget_minutes?: number | null
          id?: string
          kind: Database["public"]["Enums"]["block_kind"]
          platform?: Database["public"]["Enums"]["device_platform"] | null
          schedule?: Json | null
          scope?: Database["public"]["Enums"]["block_scope"]
          user_id: string
          value: string
        }
        Update: {
          active_from?: string
          active_until?: string | null
          created_at?: string
          daily_budget_minutes?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["block_kind"]
          platform?: Database["public"]["Enums"]["device_platform"] | null
          schedule?: Json | null
          scope?: Database["public"]["Enums"]["block_scope"]
          user_id?: string
          value?: string
        }
        Relationships: []
      }
      client_errors: {
        Row: {
          app_version: string
          at: string
          id: number
          message: string
          platform: string
          route: string
          stack: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string
          at?: string
          id?: never
          message: string
          platform?: string
          route?: string
          stack?: string
          user_id?: string
        }
        Update: {
          app_version?: string
          at?: string
          id?: never
          message?: string
          platform?: string
          route?: string
          stack?: string
          user_id?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          country: string
          created_at: string
          currency: string
          id: string
          industry: string
          monthly_value: number
          name: string
          notes: string
          status: Database["public"]["Enums"]["client_status"]
          user_id: string
          won_at: string | null
        }
        ComputedFields: never
        Insert: {
          country?: string
          created_at?: string
          currency?: string
          id?: string
          industry?: string
          monthly_value?: number
          name: string
          notes?: string
          status?: Database["public"]["Enums"]["client_status"]
          user_id: string
          won_at?: string | null
        }
        Update: {
          country?: string
          created_at?: string
          currency?: string
          id?: string
          industry?: string
          monthly_value?: number
          name?: string
          notes?: string
          status?: Database["public"]["Enums"]["client_status"]
          user_id?: string
          won_at?: string | null
        }
        Relationships: []
      }
      courses: {
        Row: {
          code: string
          credit: number | null
          exam_date: string | null
          id: string
          name: string
          semester: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          credit?: number | null
          exam_date?: string | null
          id?: string
          name: string
          semester?: string
          user_id: string
        }
        Update: {
          code?: string
          credit?: number | null
          exam_date?: string | null
          id?: string
          name?: string
          semester?: string
          user_id?: string
        }
        Relationships: []
      }
      day_plans: {
        Row: {
          health: NonNullable<Json>
          id: string
          items: NonNullable<Json>
          locked_at: string | null
          overflow: NonNullable<Json>
          plan_date: string
          status: Database["public"]["Enums"]["plan_status"]
          summary: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          health?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          locked_at?: string | null
          overflow?: NonNullable<Json>
          plan_date: string
          status?: Database["public"]["Enums"]["plan_status"]
          summary?: string
          user_id: string
        }
        Update: {
          health?: NonNullable<Json>
          id?: string
          items?: NonNullable<Json>
          locked_at?: string | null
          overflow?: NonNullable<Json>
          plan_date?: string
          status?: Database["public"]["Enums"]["plan_status"]
          summary?: string
          user_id?: string
        }
        Relationships: []
      }
      deliverables: {
        Row: {
          due_date: string | null
          id: string
          project_id: string
          status: Database["public"]["Enums"]["work_status"]
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          due_date?: string | null
          id?: string
          project_id: string
          status?: Database["public"]["Enums"]["work_status"]
          title: string
          user_id: string
        }
        Update: {
          due_date?: string | null
          id?: string
          project_id?: string
          status?: Database["public"]["Enums"]["work_status"]
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deliverables_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      devices: {
        Row: {
          created_at: string
          guardian: Database["public"]["Enums"]["guardian_level"]
          id: string
          last_seen_at: string | null
          name: string
          platform: Database["public"]["Enums"]["device_platform"]
          push_token: string | null
          revoked: boolean
          secret_hash: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          guardian?: Database["public"]["Enums"]["guardian_level"]
          id?: string
          last_seen_at?: string | null
          name: string
          platform: Database["public"]["Enums"]["device_platform"]
          push_token?: string | null
          revoked?: boolean
          secret_hash?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          guardian?: Database["public"]["Enums"]["guardian_level"]
          id?: string
          last_seen_at?: string | null
          name?: string
          platform?: Database["public"]["Enums"]["device_platform"]
          push_token?: string | null
          revoked?: boolean
          secret_hash?: string | null
          user_id?: string
        }
        Relationships: []
      }
      distraction_notes: {
        Row: {
          body: string
          created_at: string
          id: string
          resolved: boolean
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          resolved?: boolean
          session_id?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          resolved?: boolean
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "distraction_notes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      fixed_blocks: {
        Row: {
          active: boolean
          end_time: string
          id: string
          start_time: string
          title: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          end_time: string
          id?: string
          start_time: string
          title: string
          user_id: string
          weekday: number
        }
        Update: {
          active?: boolean
          end_time?: string
          id?: string
          start_time?: string
          title?: string
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      focus_sessions: {
        Row: {
          actual_minutes: number
          ended_at: string | null
          exit_reason: string | null
          exit_requested_at: string | null
          id: string
          output_note: string
          planned_minutes: number
          started_at: string
          started_device_id: string | null
          status: Database["public"]["Enums"]["session_status"]
          task_id: string | null
          units_done: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actual_minutes?: number
          ended_at?: string | null
          exit_reason?: string | null
          exit_requested_at?: string | null
          id?: string
          output_note?: string
          planned_minutes: number
          started_at?: string
          started_device_id?: string | null
          status?: Database["public"]["Enums"]["session_status"]
          task_id?: string | null
          units_done?: number
          user_id: string
        }
        Update: {
          actual_minutes?: number
          ended_at?: string | null
          exit_reason?: string | null
          exit_requested_at?: string | null
          id?: string
          output_note?: string
          planned_minutes?: number
          started_at?: string
          started_device_id?: string | null
          status?: Database["public"]["Enums"]["session_status"]
          task_id?: string | null
          units_done?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "focus_sessions_started_device_id_fkey"
            columns: ["started_device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "focus_sessions_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          area_id: string
          created_at: string
          created_by: Database["public"]["Enums"]["actor_kind"]
          curve: Database["public"]["Enums"]["expected_curve"]
          description: string
          end_date: string
          id: string
          level: Database["public"]["Enums"]["goal_level"]
          parent_id: string | null
          pinned: boolean
          start_date: string
          status: Database["public"]["Enums"]["goal_status"]
          title: string
          user_id: string
          vision_id: string | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          area_id: string
          created_at?: string
          created_by?: Database["public"]["Enums"]["actor_kind"]
          curve?: Database["public"]["Enums"]["expected_curve"]
          description?: string
          end_date: string
          id?: string
          level: Database["public"]["Enums"]["goal_level"]
          parent_id?: string | null
          pinned?: boolean
          start_date: string
          status?: Database["public"]["Enums"]["goal_status"]
          title: string
          user_id: string
          vision_id?: string | null
          weight?: number
        }
        Update: {
          area_id?: string
          created_at?: string
          created_by?: Database["public"]["Enums"]["actor_kind"]
          curve?: Database["public"]["Enums"]["expected_curve"]
          description?: string
          end_date?: string
          id?: string
          level?: Database["public"]["Enums"]["goal_level"]
          parent_id?: string | null
          pinned?: boolean
          start_date?: string
          status?: Database["public"]["Enums"]["goal_status"]
          title?: string
          user_id?: string
          vision_id?: string | null
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "goals_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_goal_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_vision_id_fkey"
            columns: ["vision_id"]
            isOneToOne: false
            referencedRelation: "visions"
            referencedColumns: ["id"]
          },
        ]
      }
      habit_logs: {
        Row: {
          habit_id: string
          id: string
          log_date: string
          note: string
          status: Database["public"]["Enums"]["habit_log_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          habit_id: string
          id?: string
          log_date: string
          note?: string
          status: Database["public"]["Enums"]["habit_log_status"]
          user_id: string
        }
        Update: {
          habit_id?: string
          id?: string
          log_date?: string
          note?: string
          status?: Database["public"]["Enums"]["habit_log_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_logs_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habits: {
        Row: {
          archived: boolean
          area_id: string | null
          created_at: string
          cue_place: string
          cue_time: string | null
          id: string
          identity: string
          kr_id: string | null
          polarity: Database["public"]["Enums"]["habit_polarity"]
          replacement: string
          stack_after: string
          target_per_week: number
          title: string
          trigger_note: string
          two_min_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          area_id?: string | null
          created_at?: string
          cue_place?: string
          cue_time?: string | null
          id?: string
          identity?: string
          kr_id?: string | null
          polarity?: Database["public"]["Enums"]["habit_polarity"]
          replacement?: string
          stack_after?: string
          target_per_week?: number
          title: string
          trigger_note?: string
          two_min_version?: string
          user_id: string
        }
        Update: {
          archived?: boolean
          area_id?: string | null
          created_at?: string
          cue_place?: string
          cue_time?: string | null
          id?: string
          identity?: string
          kr_id?: string | null
          polarity?: Database["public"]["Enums"]["habit_polarity"]
          replacement?: string
          stack_after?: string
          target_per_week?: number
          title?: string
          trigger_note?: string
          two_min_version?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habits_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "habits_kr_id_fkey"
            columns: ["kr_id"]
            isOneToOne: false
            referencedRelation: "key_results"
            referencedColumns: ["id"]
          },
        ]
      }
      key_results: {
        Row: {
          auto_filter: NonNullable<Json>
          auto_source: Database["public"]["Enums"]["kr_auto_source"]
          created_at: string
          current_value: number
          goal_id: string
          id: string
          start_value: number
          target_value: number
          title: string
          type: Database["public"]["Enums"]["kr_type"]
          unit: string
          user_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          auto_filter?: NonNullable<Json>
          auto_source?: Database["public"]["Enums"]["kr_auto_source"]
          created_at?: string
          current_value?: number
          goal_id: string
          id?: string
          start_value?: number
          target_value: number
          title: string
          type?: Database["public"]["Enums"]["kr_type"]
          unit?: string
          user_id: string
          weight?: number
        }
        Update: {
          auto_filter?: NonNullable<Json>
          auto_source?: Database["public"]["Enums"]["kr_auto_source"]
          created_at?: string
          current_value?: number
          goal_id?: string
          id?: string
          start_value?: number
          target_value?: number
          title?: string
          type?: Database["public"]["Enums"]["kr_type"]
          unit?: string
          user_id?: string
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "key_results_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "key_results_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "v_goal_status"
            referencedColumns: ["id"]
          },
        ]
      }
      life_areas: {
        Row: {
          archived: boolean
          color: string
          id: string
          name: string
          sort: number
          user_id: string
          weight: number
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          color?: string
          id?: string
          name: string
          sort?: number
          user_id: string
          weight: number
        }
        Update: {
          archived?: boolean
          color?: string
          id?: string
          name?: string
          sort?: number
          user_id?: string
          weight?: number
        }
        Relationships: []
      }
      media_requests: {
        Row: {
          created_at: string
          decided_by: Database["public"]["Enums"]["actor_kind"] | null
          id: string
          reason: string
          session_id: string | null
          status: Database["public"]["Enums"]["media_status"]
          task_id: string | null
          title: string | null
          url: string
          user_id: string
          video_id: string | null
          watched_seconds: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_by?: Database["public"]["Enums"]["actor_kind"] | null
          id?: string
          reason: string
          session_id?: string | null
          status?: Database["public"]["Enums"]["media_status"]
          task_id?: string | null
          title?: string | null
          url: string
          user_id: string
          video_id?: string | null
          watched_seconds?: number
        }
        Update: {
          created_at?: string
          decided_by?: Database["public"]["Enums"]["actor_kind"] | null
          id?: string
          reason?: string
          session_id?: string | null
          status?: Database["public"]["Enums"]["media_status"]
          task_id?: string | null
          title?: string | null
          url?: string
          user_id?: string
          video_id?: string | null
          watched_seconds?: number
        }
        Relationships: [
          {
            foreignKeyName: "media_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_requests_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          context_summary: string
          created_at: string
          daily_capacity_minutes: number
          day_end: string
          day_start: string
          display_name: string
          id: string
          settings: NonNullable<Json>
          timezone: string
        }
        ComputedFields: never
        Insert: {
          context_summary?: string
          created_at?: string
          daily_capacity_minutes?: number
          day_end?: string
          day_start?: string
          display_name?: string
          id: string
          settings?: NonNullable<Json>
          timezone?: string
        }
        Update: {
          context_summary?: string
          created_at?: string
          daily_capacity_minutes?: number
          day_end?: string
          day_start?: string
          display_name?: string
          id?: string
          settings?: NonNullable<Json>
          timezone?: string
        }
        Relationships: []
      }
      progress_events: {
        Row: {
          delta: number
          id: string
          kr_id: string
          note: string
          occurred_at: string
          session_id: string | null
          source: Database["public"]["Enums"]["progress_source"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          delta: number
          id?: string
          kr_id: string
          note?: string
          occurred_at?: string
          session_id?: string | null
          source: Database["public"]["Enums"]["progress_source"]
          user_id: string
        }
        Update: {
          delta?: number
          id?: string
          kr_id?: string
          note?: string
          occurred_at?: string
          session_id?: string | null
          source?: Database["public"]["Enums"]["progress_source"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_events_kr_id_fkey"
            columns: ["kr_id"]
            isOneToOne: false
            referencedRelation: "key_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_events_session_fk"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          client_id: string
          end_date: string | null
          id: string
          monthly_revenue: number
          name: string
          service: string
          start_date: string | null
          status: Database["public"]["Enums"]["work_status"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          end_date?: string | null
          id?: string
          monthly_revenue?: number
          name: string
          service?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["work_status"]
          user_id: string
        }
        Update: {
          client_id?: string
          end_date?: string | null
          id?: string
          monthly_revenue?: number
          name?: string
          service?: string
          start_date?: string | null
          status?: Database["public"]["Enums"]["work_status"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      quota_ledger: {
        Row: {
          carried_in_minutes: number
          done_minutes: number
          id: string
          quota_minutes: number
          task_id: string
          user_id: string
          week_start: string
        }
        ComputedFields: never
        Insert: {
          carried_in_minutes?: number
          done_minutes?: number
          id?: string
          quota_minutes: number
          task_id: string
          user_id: string
          week_start: string
        }
        Update: {
          carried_in_minutes?: number
          done_minutes?: number
          id?: string
          quota_minutes?: number
          task_id?: string
          user_id?: string
          week_start?: string
        }
        Relationships: [
          {
            foreignKeyName: "quota_ledger_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
        ]
      }
      resources: {
        Row: {
          area_id: string | null
          created_at: string
          done_units: number
          id: string
          kind: Database["public"]["Enums"]["resource_kind"]
          title: string
          total_units: number
          unit_name: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area_id?: string | null
          created_at?: string
          done_units?: number
          id?: string
          kind: Database["public"]["Enums"]["resource_kind"]
          title: string
          total_units: number
          unit_name?: string
          user_id: string
        }
        Update: {
          area_id?: string | null
          created_at?: string
          done_units?: number
          id?: string
          kind?: Database["public"]["Enums"]["resource_kind"]
          title?: string
          total_units?: number
          unit_name?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "resources_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          ai_summary: string
          created_at: string
          id: string
          lesson: string
          misses: string
          period: Database["public"]["Enums"]["review_period"]
          period_start: string
          reasons: Database["public"]["Enums"]["reason_category"][]
          user_id: string
          wins: string
        }
        ComputedFields: never
        Insert: {
          ai_summary?: string
          created_at?: string
          id?: string
          lesson?: string
          misses?: string
          period: Database["public"]["Enums"]["review_period"]
          period_start: string
          reasons?: Database["public"]["Enums"]["reason_category"][]
          user_id: string
          wins?: string
        }
        Update: {
          ai_summary?: string
          created_at?: string
          id?: string
          lesson?: string
          misses?: string
          period?: Database["public"]["Enums"]["review_period"]
          period_start?: string
          reasons?: Database["public"]["Enums"]["reason_category"][]
          user_id?: string
          wins?: string
        }
        Relationships: []
      }
      score_snapshots: {
        Row: {
          alignment: number | null
          area_id: string | null
          consistency: number | null
          execution: number | null
          grow_share: number | null
          id: number
          pace: number | null
          penalty: number
          score: number | null
          snap_date: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alignment?: number | null
          area_id?: string | null
          consistency?: number | null
          execution?: number | null
          grow_share?: number | null
          id?: never
          pace?: number | null
          penalty?: number
          score?: number | null
          snap_date: string
          user_id: string
        }
        Update: {
          alignment?: number | null
          area_id?: string | null
          consistency?: number | null
          execution?: number | null
          grow_share?: number | null
          id?: never
          pace?: number | null
          penalty?: number
          score?: number | null
          snap_date?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "score_snapshots_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
        ]
      }
      session_devices: {
        Row: {
          device_id: string
          enforcement_ok: boolean
          joined_at: string
          last_heartbeat_at: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          device_id: string
          enforcement_ok?: boolean
          joined_at?: string
          last_heartbeat_at?: string
          session_id: string
          user_id: string
        }
        Update: {
          device_id?: string
          enforcement_ok?: boolean
          joined_at?: string
          last_heartbeat_at?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_devices_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_devices_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      syllabus_items: {
        Row: {
          course_id: string
          done_at: string | null
          est_minutes: number
          id: string
          sort: number
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          done_at?: string | null
          est_minutes?: number
          id?: string
          sort?: number
          title: string
          user_id: string
        }
        Update: {
          course_id?: string
          done_at?: string | null
          est_minutes?: number
          id?: string
          sort?: number
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "syllabus_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      tamper_events: {
        Row: {
          detail: string
          detected_at: string
          device_id: string | null
          id: string
          kind: Database["public"]["Enums"]["tamper_kind"]
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          detail?: string
          detected_at?: string
          device_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["tamper_kind"]
          session_id?: string | null
          user_id: string
        }
        Update: {
          detail?: string
          detected_at?: string
          device_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["tamper_kind"]
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tamper_events_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tamper_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          area_id: string
          completed_at: string | null
          created_at: string
          created_by: Database["public"]["Enums"]["actor_kind"]
          deliverable_id: string | null
          drop_category: Database["public"]["Enums"]["reason_category"] | null
          drop_reason: string | null
          due_date: string | null
          effort: number
          estimate_minutes: number | null
          goal_id: string | null
          id: string
          intent: Database["public"]["Enums"]["task_intent"]
          kind: Database["public"]["Enums"]["task_kind"]
          kr_id: string | null
          min_session_minutes: number
          pinned: boolean
          quota_minutes_week: number | null
          recurrence: string | null
          requires_focus: boolean
          reschedule_count: number
          scheduled_date: string | null
          scheduled_start: string | null
          sessions_per_week: number | null
          status: Database["public"]["Enums"]["task_status"]
          syllabus_item_id: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          area_id: string
          completed_at?: string | null
          created_at?: string
          created_by?: Database["public"]["Enums"]["actor_kind"]
          deliverable_id?: string | null
          drop_category?: Database["public"]["Enums"]["reason_category"] | null
          drop_reason?: string | null
          due_date?: string | null
          effort?: number
          estimate_minutes?: number | null
          goal_id?: string | null
          id?: string
          intent?: Database["public"]["Enums"]["task_intent"]
          kind?: Database["public"]["Enums"]["task_kind"]
          kr_id?: string | null
          min_session_minutes?: number
          pinned?: boolean
          quota_minutes_week?: number | null
          recurrence?: string | null
          requires_focus?: boolean
          reschedule_count?: number
          scheduled_date?: string | null
          scheduled_start?: string | null
          sessions_per_week?: number | null
          status?: Database["public"]["Enums"]["task_status"]
          syllabus_item_id?: string | null
          title: string
          user_id: string
        }
        Update: {
          area_id?: string
          completed_at?: string | null
          created_at?: string
          created_by?: Database["public"]["Enums"]["actor_kind"]
          deliverable_id?: string | null
          drop_category?: Database["public"]["Enums"]["reason_category"] | null
          drop_reason?: string | null
          due_date?: string | null
          effort?: number
          estimate_minutes?: number | null
          goal_id?: string | null
          id?: string
          intent?: Database["public"]["Enums"]["task_intent"]
          kind?: Database["public"]["Enums"]["task_kind"]
          kr_id?: string | null
          min_session_minutes?: number
          pinned?: boolean
          quota_minutes_week?: number | null
          recurrence?: string | null
          requires_focus?: boolean
          reschedule_count?: number
          scheduled_date?: string | null
          scheduled_start?: string | null
          sessions_per_week?: number | null
          status?: Database["public"]["Enums"]["task_status"]
          syllabus_item_id?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_deliverable_id_fkey"
            columns: ["deliverable_id"]
            isOneToOne: false
            referencedRelation: "deliverables"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "v_goal_status"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_kr_id_fkey"
            columns: ["kr_id"]
            isOneToOne: false
            referencedRelation: "key_results"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_syllabus_item_id_fkey"
            columns: ["syllabus_item_id"]
            isOneToOne: false
            referencedRelation: "syllabus_items"
            referencedColumns: ["id"]
          },
        ]
      }
      urge_events: {
        Row: {
          allowed: boolean
          device_id: string | null
          id: string
          occurred_at: string
          session_id: string | null
          target: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allowed?: boolean
          device_id?: string | null
          id?: string
          occurred_at?: string
          session_id?: string | null
          target: string
          user_id: string
        }
        Update: {
          allowed?: boolean
          device_id?: string | null
          id?: string
          occurred_at?: string
          session_id?: string | null
          target?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "urge_events_device_id_fkey"
            columns: ["device_id"]
            isOneToOne: false
            referencedRelation: "devices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "urge_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "focus_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      visions: {
        Row: {
          created_at: string
          description: string
          id: string
          target_year: number | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          target_year?: number | null
          title: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          target_year?: number | null
          title?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_goal_status: {
        Row: {
          area_id: string | null
          end_date: string | null
          expected: number | null
          id: string | null
          level: Database["public"]["Enums"]["goal_level"] | null
          progress: number | null
          start_date: string | null
          status: Database["public"]["Enums"]["goal_status"] | null
          title: string | null
          user_id: string | null
          weight: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "goals_area_id_fkey"
            columns: ["area_id"]
            isOneToOne: false
            referencedRelation: "life_areas"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      apply_day_plans: { Args: { p_plans: Json }; Returns: number }
      compute_my_score: { Args: { p_date?: string }; Returns: undefined }
      fn_compute_snapshot: {
        Args: { p_date: string; p_user: string }
        Returns: undefined
      }
      fn_detect_tamper: { Args: Record<PropertyKey, never>; Returns: number }
      fn_expected_fraction: {
        Args: {
          p_curve: Database["public"]["Enums"]["expected_curve"]
          p_end: string
          p_on: string
          p_start: string
        }
        Returns: number
      }
      fn_hash_secret: { Args: { p: string }; Returns: string }
      fn_kr_progress: {
        Args: { p_current: number; p_start: number; p_target: number }
        Returns: number
      }
      fn_pace: {
        Args: { p_expected: number; p_progress: number }
        Returns: number
      }
      guardian_poll: {
        Args: { p_device_id: string; p_secret: string }
        Returns: Json
      }
      guardian_report: {
        Args: {
          p_detail?: string
          p_device_id: string
          p_secret: string
          p_target: string
          p_type: string
        }
        Returns: undefined
      }
      my_ai_spend: { Args: { p_since?: string }; Returns: number }
      register_device: {
        Args: {
          p_name: string
          p_platform: Database["public"]["Enums"]["device_platform"]
        }
        Returns: Json
      }
    }
    Enums: {
      actor_kind: "user" | "scheduler" | "ai" | "system"
      block_kind: "app" | "domain" | "url_pattern" | "process"
      block_scope: "session" | "schedule" | "always"
      client_status: "lead" | "active" | "paused" | "churned"
      device_platform: "android" | "windows" | "web"
      expected_curve: "linear" | "back_loaded" | "front_loaded"
      goal_level: "year" | "half" | "month" | "week"
      goal_status: "active" | "paused" | "done" | "abandoned"
      guardian_level: "none" | "accessibility" | "device_owner" | "service"
      habit_log_status: "done" | "minimal" | "missed" | "relapse"
      habit_polarity: "build" | "break"
      kr_auto_source:
        | "none"
        | "clients_won"
        | "revenue"
        | "syllabus"
        | "resource"
        | "focus_minutes"
      kr_type: "numeric" | "milestone" | "binary"
      media_status: "pending" | "approved" | "rejected"
      plan_status: "draft" | "locked"
      progress_source: "session" | "manual" | "auto"
      reason_category:
        | "fatigue"
        | "client_urgent"
        | "distraction"
        | "unrealistic_plan"
        | "health"
        | "external"
        | "other"
      resource_kind: "book" | "course" | "topic" | "video"
      review_period: "day" | "week" | "month" | "half" | "year"
      session_status: "active" | "completed" | "broken" | "tampered"
      tamper_kind:
        | "heartbeat_lost"
        | "accessibility_disabled"
        | "app_killed"
        | "service_stopped"
        | "admin_login"
        | "clock_change"
        | "other"
      task_intent: "maintain" | "grow"
      task_kind: "routine" | "deadline" | "quota" | "habit" | "one_off"
      task_status: "todo" | "scheduled" | "in_progress" | "done" | "dropped"
      work_status: "planned" | "active" | "done" | "cancelled"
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
    Enums: {
      actor_kind: ["user", "scheduler", "ai", "system"],
      block_kind: ["app", "domain", "url_pattern", "process"],
      block_scope: ["session", "schedule", "always"],
      client_status: ["lead", "active", "paused", "churned"],
      device_platform: ["android", "windows", "web"],
      expected_curve: ["linear", "back_loaded", "front_loaded"],
      goal_level: ["year", "half", "month", "week"],
      goal_status: ["active", "paused", "done", "abandoned"],
      guardian_level: ["none", "accessibility", "device_owner", "service"],
      habit_log_status: ["done", "minimal", "missed", "relapse"],
      habit_polarity: ["build", "break"],
      kr_auto_source: [
        "none",
        "clients_won",
        "revenue",
        "syllabus",
        "resource",
        "focus_minutes",
      ],
      kr_type: ["numeric", "milestone", "binary"],
      media_status: ["pending", "approved", "rejected"],
      plan_status: ["draft", "locked"],
      progress_source: ["session", "manual", "auto"],
      reason_category: [
        "fatigue",
        "client_urgent",
        "distraction",
        "unrealistic_plan",
        "health",
        "external",
        "other",
      ],
      resource_kind: ["book", "course", "topic", "video"],
      review_period: ["day", "week", "month", "half", "year"],
      session_status: ["active", "completed", "broken", "tampered"],
      tamper_kind: [
        "heartbeat_lost",
        "accessibility_disabled",
        "app_killed",
        "service_stopped",
        "admin_login",
        "clock_change",
        "other",
      ],
      task_intent: ["maintain", "grow"],
      task_kind: ["routine", "deadline", "quota", "habit", "one_off"],
      task_status: ["todo", "scheduled", "in_progress", "done", "dropped"],
      work_status: ["planned", "active", "done", "cancelled"],
    },
  },
} as const
