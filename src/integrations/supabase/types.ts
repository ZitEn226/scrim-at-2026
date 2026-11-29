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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_workspace: {
        Row: {
          data: Json | null
          key: string
          rev: number
          updated_at: string
          updated_by: string
        }
        Insert: {
          data?: Json | null
          key: string
          rev?: number
          updated_at?: string
          updated_by?: string
        }
        Update: {
          data?: Json | null
          key?: string
          rev?: number
          updated_at?: string
          updated_by?: string
        }
        Relationships: []
      }
      auto_board_slots: {
        Row: {
          created_at: string
          enabled: boolean
          id: string
          play_date: string
          time_slot: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          id?: string
          play_date: string
          time_slot: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          id?: string
          play_date?: string
          time_slot?: string
          updated_at?: string
        }
        Relationships: []
      }
      bank_transactions: {
        Row: {
          admin_notified_at: string | null
          amount: number
          content: string
          gateway: string
          id: string
          raw: Json
          received_at: string
          reference: string
          registration_id: string | null
        }
        Insert: {
          admin_notified_at?: string | null
          amount: number
          content?: string
          gateway?: string
          id: string
          raw?: Json
          received_at?: string
          reference?: string
          registration_id?: string | null
        }
        Update: {
          admin_notified_at?: string | null
          amount?: number
          content?: string
          gateway?: string
          id?: string
          raw?: Json
          received_at?: string
          reference?: string
          registration_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bank_transactions_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "bot_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_board_posts: {
        Row: {
          board_id: string
          created_at: string
          error: string | null
          group_id: string
          id: string
          is_automatic: boolean
          sent_at: string | null
        }
        Insert: {
          board_id: string
          created_at?: string
          error?: string | null
          group_id: string
          id?: string
          is_automatic?: boolean
          sent_at?: string | null
        }
        Update: {
          board_id?: string
          created_at?: string
          error?: string | null
          group_id?: string
          id?: string
          is_automatic?: boolean
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bot_board_posts_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "match_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_broadcasts: {
        Row: {
          created_at: string
          error: string | null
          id: string
          sent_at: string | null
          sent_count: number
          target: string
          text: string
          time_slot: string | null
        }
        Insert: {
          created_at?: string
          error?: string | null
          id?: string
          sent_at?: string | null
          sent_count?: number
          target: string
          text?: string
          time_slot?: string | null
        }
        Update: {
          created_at?: string
          error?: string | null
          id?: string
          sent_at?: string | null
          sent_count?: number
          target?: string
          text?: string
          time_slot?: string | null
        }
        Relationships: []
      }
      bot_outbox: {
        Row: {
          created_at: string
          error: string | null
          hold: boolean
          id: string
          images: Json
          played_on: string
          sent_at: string | null
          text: string
          time_slot: string
        }
        Insert: {
          created_at?: string
          error?: string | null
          hold?: boolean
          id?: string
          images?: Json
          played_on: string
          sent_at?: string | null
          text?: string
          time_slot: string
        }
        Update: {
          created_at?: string
          error?: string | null
          hold?: boolean
          id?: string
          images?: Json
          played_on?: string
          sent_at?: string | null
          text?: string
          time_slot?: string
        }
        Relationships: []
      }
      bot_registrations: {
        Row: {
          admin_notified_at: string | null
          amount: number
          boxed_at: string | null
          cancel_reason: string | null
          cancel_sent_at: string | null
          created_at: string
          id: string
          link_sent_at: string | null
          paid_at: string | null
          paid_via: string | null
          pay_code: string
          play_date: string
          reminded_at: string | null
          reuse_team_id: string | null
          status: string
          team_id: string | null
          team_link_key: string | null
          team_name: string
          time_slot: string
          updated_at: string
          zalo_name: string
          zalo_uid: string
        }
        Insert: {
          admin_notified_at?: string | null
          amount: number
          boxed_at?: string | null
          cancel_reason?: string | null
          cancel_sent_at?: string | null
          created_at?: string
          id?: string
          link_sent_at?: string | null
          paid_at?: string | null
          paid_via?: string | null
          pay_code: string
          play_date: string
          reminded_at?: string | null
          reuse_team_id?: string | null
          status?: string
          team_id?: string | null
          team_link_key?: string | null
          team_name: string
          time_slot: string
          updated_at?: string
          zalo_name?: string
          zalo_uid: string
        }
        Update: {
          admin_notified_at?: string | null
          amount?: number
          boxed_at?: string | null
          cancel_reason?: string | null
          cancel_sent_at?: string | null
          created_at?: string
          id?: string
          link_sent_at?: string | null
          paid_at?: string | null
          paid_via?: string | null
          pay_code?: string
          play_date?: string
          reminded_at?: string | null
          reuse_team_id?: string | null
          status?: string
          team_id?: string | null
          team_link_key?: string | null
          team_name?: string
          time_slot?: string
          updated_at?: string
          zalo_name?: string
          zalo_uid?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_registrations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_settings: {
        Row: {
          admin_zalo_ids: string[]
          auto_boards: boolean
          auto_schedule: boolean
          automation: Json
          bank: Json
          board_templates: Json
          bot_account: string
          bot_key: string
          garena_cookie: string
          guard: Json
          id: number
          last_seen_at: string | null
          login_state: Json
          main_group_link: string
          pay_info: Json
          relogin_requested_at: string | null
          schedule: Json
          sepay_key: string
          updated_at: string
        }
        Insert: {
          admin_zalo_ids?: string[]
          auto_boards?: boolean
          auto_schedule?: boolean
          automation?: Json
          bank?: Json
          board_templates?: Json
          bot_account?: string
          bot_key: string
          garena_cookie?: string
          guard?: Json
          id?: number
          last_seen_at?: string | null
          login_state?: Json
          main_group_link?: string
          pay_info?: Json
          relogin_requested_at?: string | null
          schedule?: Json
          sepay_key: string
          updated_at?: string
        }
        Update: {
          admin_zalo_ids?: string[]
          auto_boards?: boolean
          auto_schedule?: boolean
          automation?: Json
          bank?: Json
          board_templates?: Json
          bot_account?: string
          bot_key?: string
          garena_cookie?: string
          guard?: Json
          id?: number
          last_seen_at?: string | null
          login_state?: Json
          main_group_link?: string
          pay_info?: Json
          relogin_requested_at?: string | null
          schedule?: Json
          sepay_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      live_boards: {
        Row: {
          created_at: string
          data: Json
          edit_key_hash: string
          id: string
          replay_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          data?: Json
          edit_key_hash: string
          id?: string
          replay_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          data?: Json
          edit_key_hash?: string
          id?: string
          replay_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      live_standings: {
        Row: {
          auto_intro: boolean
          countdown_ends_at: string | null
          created_at: string
          data: Json
          edit_key_hash: string
          id: string
          intro_at: string | null
          intro_match: number | null
          live_match_id: string | null
          replay_at: string | null
          replay_scene: string | null
          show_at: string | null
          show_chain: boolean
          show_scene: string | null
          updated_at: string
          wait_video: string
        }
        Insert: {
          auto_intro?: boolean
          countdown_ends_at?: string | null
          created_at?: string
          data?: Json
          edit_key_hash: string
          id?: string
          intro_at?: string | null
          intro_match?: number | null
          live_match_id?: string | null
          replay_at?: string | null
          replay_scene?: string | null
          show_at?: string | null
          show_chain?: boolean
          show_scene?: string | null
          updated_at?: string
          wait_video?: string
        }
        Update: {
          auto_intro?: boolean
          countdown_ends_at?: string | null
          created_at?: string
          data?: Json
          edit_key_hash?: string
          id?: string
          intro_at?: string | null
          intro_match?: number | null
          live_match_id?: string | null
          replay_at?: string | null
          replay_scene?: string | null
          show_at?: string | null
          show_chain?: boolean
          show_scene?: string | null
          updated_at?: string
          wait_video?: string
        }
        Relationships: []
      }
      logo_boards: {
        Row: {
          board_no: number
          bot_deleted: boolean
          created_at: string
          id: string
          is_open: boolean
          kind: string
          play_date: string
          registration_override: boolean
          seats: number
          sort_order: number
          time_slot: string | null
          title: string
          updated_at: string
        }
        Insert: {
          board_no?: number
          bot_deleted?: boolean
          created_at?: string
          id?: string
          is_open?: boolean
          kind?: string
          play_date?: string
          registration_override?: boolean
          seats?: number
          sort_order?: number
          time_slot?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          board_no?: number
          bot_deleted?: boolean
          created_at?: string
          id?: string
          is_open?: boolean
          kind?: string
          play_date?: string
          registration_override?: boolean
          seats?: number
          sort_order?: number
          time_slot?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      logo_entries: {
        Row: {
          board_id: string
          code_names: Json
          created_at: string
          edit_token_hash: string | null
          game_ids: string[]
          id: string
          logo_path: string | null
          team_name: string
          updated_at: string
          zalo_name: string
        }
        Insert: {
          board_id: string
          code_names?: Json
          created_at?: string
          edit_token_hash?: string | null
          game_ids?: string[]
          id?: string
          logo_path?: string | null
          team_name: string
          updated_at?: string
          zalo_name?: string
        }
        Update: {
          board_id?: string
          code_names?: Json
          created_at?: string
          edit_token_hash?: string | null
          game_ids?: string[]
          id?: string
          logo_path?: string | null
          team_name?: string
          updated_at?: string
          zalo_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "logo_entries_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "logo_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      match_board_entries: {
        Row: {
          approved_at: string | null
          board_id: string
          created_at: string
          id: string
          is_virtual: boolean
          link_sent_at: string | null
          seat: number
          source_group_id: string
          team_id: string | null
          team_link_key: string | null
          team_name: string
          updated_at: string
          zalo_name: string
          zalo_uid: string | null
        }
        Insert: {
          approved_at?: string | null
          board_id: string
          created_at?: string
          id?: string
          is_virtual?: boolean
          link_sent_at?: string | null
          seat: number
          source_group_id?: string
          team_id?: string | null
          team_link_key?: string | null
          team_name: string
          updated_at?: string
          zalo_name?: string
          zalo_uid?: string | null
        }
        Update: {
          approved_at?: string | null
          board_id?: string
          created_at?: string
          id?: string
          is_virtual?: boolean
          link_sent_at?: string | null
          seat?: number
          source_group_id?: string
          team_id?: string | null
          team_link_key?: string | null
          team_name?: string
          updated_at?: string
          zalo_name?: string
          zalo_uid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_board_entries_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "match_boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_board_entries_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      match_boards: {
        Row: {
          auto_board_enabled: boolean
          auto_posted_at: string | null
          board_no: number
          box_id: string
          box_password: string
          caster: string
          created_at: string
          extra: string
          fee: string
          filled_notice_at: string | null
          group_link: string
          id: string
          kind: string
          play_date: string
          post_group_id: string
          prizes: Json
          reminded_at: string | null
          seats: number
          time_slot: string
          title: string
          updated_at: string
        }
        Insert: {
          auto_board_enabled?: boolean
          auto_posted_at?: string | null
          board_no: number
          box_id?: string
          box_password?: string
          caster?: string
          created_at?: string
          extra?: string
          fee?: string
          filled_notice_at?: string | null
          group_link?: string
          id?: string
          kind: string
          play_date: string
          post_group_id?: string
          prizes?: Json
          reminded_at?: string | null
          seats?: number
          time_slot: string
          title?: string
          updated_at?: string
        }
        Update: {
          auto_board_enabled?: boolean
          auto_posted_at?: string | null
          board_no?: number
          box_id?: string
          box_password?: string
          caster?: string
          created_at?: string
          extra?: string
          fee?: string
          filled_notice_at?: string | null
          group_link?: string
          id?: string
          kind?: string
          play_date?: string
          post_group_id?: string
          prizes?: Json
          reminded_at?: string | null
          seats?: number
          time_slot?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      promotions: {
        Row: {
          active: boolean
          created_at: string
          form_url: string
          id: string
          info: string
          kind: string
          poster_path: string | null
          sort_order: number
          title: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          form_url?: string
          id?: string
          info?: string
          kind?: string
          poster_path?: string | null
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          created_at?: string
          form_url?: string
          id?: string
          info?: string
          kind?: string
          poster_path?: string | null
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      registration_archives: {
        Row: {
          board_id: string
          code_sent_at: string | null
          created_at: string
          group_id: string
          logo_sent_at: string | null
          payload: Json
          sheet_sent_at: string | null
        }
        Insert: {
          board_id: string
          code_sent_at?: string | null
          created_at?: string
          group_id: string
          logo_sent_at?: string | null
          payload: Json
          sheet_sent_at?: string | null
        }
        Update: {
          board_id?: string
          code_sent_at?: string | null
          created_at?: string
          group_id?: string
          logo_sent_at?: string | null
          payload?: Json
          sheet_sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "registration_archives_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: true
            referencedRelation: "logo_boards"
            referencedColumns: ["id"]
          },
        ]
      }
      registration_teams: {
        Row: {
          board_id: string
          created_at: string
          team_id: string
        }
        Insert: {
          board_id: string
          created_at?: string
          team_id: string
        }
        Update: {
          board_id?: string
          created_at?: string
          team_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "registration_teams_board_id_fkey"
            columns: ["board_id"]
            isOneToOne: false
            referencedRelation: "logo_boards"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "registration_teams_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      room_results: {
        Row: {
          created_at: string
          id: string
          matches: number
          played_on: string
          players: Json
          teams: Json
          time_slot: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          matches?: number
          played_on: string
          players?: Json
          teams?: Json
          time_slot: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          matches?: number
          played_on?: string
          players?: Json
          teams?: Json
          time_slot?: string
          updated_at?: string
        }
        Relationships: []
      }
      score_requests: {
        Row: {
          created_at: string
          day: string
          error: string | null
          game_id: string | null
          group_id: string | null
          id: string
          ids: string[]
          image_path: string | null
          label: string
          requester_name: string
          requester_uid: string | null
          result: Json | null
          status: string
          updated_at: string
          window_end: string
          window_start: string
        }
        Insert: {
          created_at?: string
          day?: string
          error?: string | null
          game_id?: string | null
          group_id?: string | null
          id?: string
          ids?: string[]
          image_path?: string | null
          label?: string
          requester_name?: string
          requester_uid?: string | null
          result?: Json | null
          status?: string
          updated_at?: string
          window_end: string
          window_start: string
        }
        Update: {
          created_at?: string
          day?: string
          error?: string | null
          game_id?: string | null
          group_id?: string | null
          id?: string
          ids?: string[]
          image_path?: string | null
          label?: string
          requester_name?: string
          requester_uid?: string | null
          result?: Json | null
          status?: string
          updated_at?: string
          window_end?: string
          window_start?: string
        }
        Relationships: []
      }
      slot_boxes: {
        Row: {
          box_id: string
          box_password: string
          group_link: string
          time_slot: string
          updated_at: string
        }
        Insert: {
          box_id?: string
          box_password?: string
          group_link?: string
          time_slot: string
          updated_at?: string
        }
        Update: {
          box_id?: string
          box_password?: string
          group_link?: string
          time_slot?: string
          updated_at?: string
        }
        Relationships: []
      }
      td_credit_log: {
        Row: {
          created_at: string
          delta: number
          id: string
          reason: string
          ref: string | null
          uid: string
        }
        Insert: {
          created_at?: string
          delta: number
          id?: string
          reason: string
          ref?: string | null
          uid: string
        }
        Update: {
          created_at?: string
          delta?: number
          id?: string
          reason?: string
          ref?: string | null
          uid?: string
        }
        Relationships: []
      }
      td_credits: {
        Row: {
          balance: number
          last_checkin_on: string | null
          name: string
          uid: string
          updated_at: string
        }
        Insert: {
          balance?: number
          last_checkin_on?: string | null
          name?: string
          uid: string
          updated_at?: string
        }
        Update: {
          balance?: number
          last_checkin_on?: string | null
          name?: string
          uid?: string
          updated_at?: string
        }
        Relationships: []
      }
      td_purchases: {
        Row: {
          amount_k: number
          bill_url: string | null
          code: string
          created_at: string
          decided_at: string | null
          group_id: string | null
          id: string
          name: string
          notified_at: string | null
          packs: number
          status: string
          turns: number
          uid: string
          updated_at: string
        }
        Insert: {
          amount_k: number
          bill_url?: string | null
          code: string
          created_at?: string
          decided_at?: string | null
          group_id?: string | null
          id?: string
          name?: string
          notified_at?: string | null
          packs?: number
          status?: string
          turns: number
          uid: string
          updated_at?: string
        }
        Update: {
          amount_k?: number
          bill_url?: string | null
          code?: string
          created_at?: string
          decided_at?: string | null
          group_id?: string | null
          id?: string
          name?: string
          notified_at?: string | null
          packs?: number
          status?: string
          turns?: number
          uid?: string
          updated_at?: string
        }
        Relationships: []
      }
      team_collections: {
        Row: {
          created_at: string
          generation: number
          id: string
          is_main: boolean
          owner_key_hash: string
          registration_open: boolean
        }
        Insert: {
          created_at?: string
          generation?: number
          id?: string
          is_main?: boolean
          owner_key_hash: string
          registration_open?: boolean
        }
        Update: {
          created_at?: string
          generation?: number
          id?: string
          is_main?: boolean
          owner_key_hash?: string
          registration_open?: boolean
        }
        Relationships: []
      }
      team_participations: {
        Row: {
          collection_id: string
          created_at: string
          generation: number
          seat_order: number | null
          team_id: string
          time_slot: string
        }
        Insert: {
          collection_id: string
          created_at?: string
          generation: number
          seat_order?: number | null
          team_id: string
          time_slot: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          generation?: number
          seat_order?: number | null
          team_id?: string
          time_slot?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_participations_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "team_collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "team_participations_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "team_submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      team_submissions: {
        Row: {
          code_nation: string
          collection_id: string
          display_name: string
          game_name: string
          id: string
          login_failures: number
          login_locked_until: string | null
          login_name: string | null
          logo_hd_path: string | null
          logo_url: string | null
          members: Json
          name_color: string
          password_hash: string | null
          revoked: boolean
          team_key: string
          token_hash: string
          updated_at: string
        }
        Insert: {
          code_nation?: string
          collection_id: string
          display_name?: string
          game_name: string
          id?: string
          login_failures?: number
          login_locked_until?: string | null
          login_name?: string | null
          logo_hd_path?: string | null
          logo_url?: string | null
          members?: Json
          name_color?: string
          password_hash?: string | null
          revoked?: boolean
          team_key: string
          token_hash: string
          updated_at?: string
        }
        Update: {
          code_nation?: string
          collection_id?: string
          display_name?: string
          game_name?: string
          id?: string
          login_failures?: number
          login_locked_until?: string | null
          login_name?: string | null
          logo_hd_path?: string | null
          logo_url?: string | null
          members?: Json
          name_color?: string
          password_hash?: string | null
          revoked?: boolean
          team_key?: string
          token_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "team_submissions_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "team_collections"
            referencedColumns: ["id"]
          },
        ]
      }
      time_slots: {
        Row: {
          code: string
          created_at: string
          ends_at: string
          sort_order: number
          starts_at: string
        }
        Insert: {
          code: string
          created_at?: string
          ends_at: string
          sort_order?: number
          starts_at: string
        }
        Update: {
          code?: string
          created_at?: string
          ends_at?: string
          sort_order?: number
          starts_at?: string
        }
        Relationships: []
      }
      zalo_boxes: {
        Row: {
          board_no: number | null
          created_at: string
          enabled: boolean
          group_id: string | null
          id: string
          kind: string | null
          link: string
          name: string
          resolve_error: string | null
          role: string
          time_slot: string | null
          updated_at: string
        }
        Insert: {
          board_no?: number | null
          created_at?: string
          enabled?: boolean
          group_id?: string | null
          id?: string
          kind?: string | null
          link?: string
          name?: string
          resolve_error?: string | null
          role: string
          time_slot?: string | null
          updated_at?: string
        }
        Update: {
          board_no?: number | null
          created_at?: string
          enabled?: boolean
          group_id?: string | null
          id?: string
          kind?: string | null
          link?: string
          name?: string
          resolve_error?: string | null
          role?: string
          time_slot?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      zalo_groups: {
        Row: {
          created_at: string
          enabled: boolean
          group_id: string
          last_seen_at: string
          name: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          group_id: string
          last_seen_at?: string
          name?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          group_id?: string
          last_seen_at?: string
          name?: string
        }
        Relationships: []
      }
      zalo_members: {
        Row: {
          display_name: string
          first_seen_at: string
          group_ids: string[]
          last_seen_at: string
          member_no: number
          uid: string
        }
        Insert: {
          display_name?: string
          first_seen_at?: string
          group_ids?: string[]
          last_seen_at?: string
          member_no?: never
          uid: string
        }
        Update: {
          display_name?: string
          first_seen_at?: string
          group_ids?: string[]
          last_seen_at?: string
          member_no?: never
          uid?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      admin_delete_logo_entry: { Args: { p_id: string }; Returns: string }
      admin_remove_tournament_entry: {
        Args: { p_board: string; p_team: string }
        Returns: undefined
      }
      join_team_slot: {
        Args: {
          p_generation: number
          p_hash: string
          p_join: boolean
          p_slot: string
          p_team: string
        }
        Returns: undefined
      }
      move_logo_entry: {
        Args: { p_board: string; p_hash: string; p_id: string }
        Returns: undefined
      }
      order_team_slot: {
        Args: {
          p_collection: string
          p_generation: number
          p_slot: string
          p_teams: string[]
        }
        Returns: undefined
      }
      queue_automatic_board: { Args: { p_board: string }; Returns: number }
      reset_team_board: {
        Args: { p_hash: string; p_id: string }
        Returns: number
      }
      select_tournament_board: {
        Args: { p_board: string; p_join: boolean; p_team: string }
        Returns: undefined
      }
      td_checkin: {
        Args: { p_amount: number; p_day: string; p_name: string; p_uid: string }
        Returns: number
      }
      td_grant: {
        Args: {
          p_delta: number
          p_name: string
          p_reason: string
          p_ref: string
          p_uid: string
        }
        Returns: number
      }
      td_spend: { Args: { p_ref: string; p_uid: string }; Returns: number }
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
