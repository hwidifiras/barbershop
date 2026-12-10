export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      businesses: {
        Row: {
          id: string
          owner_id: string
          name: string
          slug: string
          type: string | null
          phone: string | null
          email: string | null
          address: string | null
          timezone: string
          currency: string
          logo_url: string | null
          plan: string
          plan_expires_at: string | null
          telegram_bot_token: string | null
          telegram_chat_id: string | null
          viber_bot_token: string | null
          viber_chat_id: string | null
          owner_whatsapp: string | null
          onboarding_completed: boolean
          ls_subscription_id: string | null
          ls_variant_id: string | null
          email_provider: string | null
          smtp_host: string | null
          smtp_port: number | null
          smtp_user: string | null
          smtp_pass: string | null
          smtp_from: string | null
          resend_api_key: string | null
          meta_whatsapp_phone_number_id: string | null
          meta_whatsapp_access_token: string | null
          wa_template_confirmation: string | null
          wa_template_reminder: string | null
          wa_template_thankyou: string | null
          wa_template_reactivation: string | null
          wa_template_birthday: string | null
          wa_template_language: string | null
          brand_color: string | null
          barbershop_mode: boolean | null
          online_booking_enabled: boolean
          show_delay_estimate: boolean
          show_public_queue: boolean
          time_tabs: boolean
          auto_reminders: boolean
          close_popup: boolean
          unpaid_days: number
          notif_center: boolean
          wa_enabled: boolean
          wa_settings: Json
          wa_quality: string | null
          wa_pause: string | null
          wa_pause_reason: string | null
          wa_paused_at: string | null
          meta_app_secret: string | null
          wa_verify_token: string | null
          fixed_slots: boolean
          booking_opens_on: string | null
          booking_default_barber: string | null
          rhythm: Json | null
          move_auto_action: string
          move_auto_minutes: number
          notification_language: string | null
          enabled_modules: string[] | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          owner_id: string
          name: string
          slug: string
          type?: string | null
          phone?: string | null
          email?: string | null
          address?: string | null
          timezone?: string
          currency?: string
          logo_url?: string | null
          plan?: string
          plan_expires_at?: string | null
          telegram_bot_token?: string | null
          telegram_chat_id?: string | null
          viber_bot_token?: string | null
          viber_chat_id?: string | null
          owner_whatsapp?: string | null
          onboarding_completed?: boolean
          ls_subscription_id?: string | null
          ls_variant_id?: string | null
          email_provider?: string | null
          smtp_host?: string | null
          smtp_port?: number | null
          smtp_user?: string | null
          smtp_pass?: string | null
          smtp_from?: string | null
          resend_api_key?: string | null
          meta_whatsapp_phone_number_id?: string | null
          meta_whatsapp_access_token?: string | null
          wa_template_confirmation?: string | null
          wa_template_reminder?: string | null
          wa_template_thankyou?: string | null
          wa_template_reactivation?: string | null
          wa_template_birthday?: string | null
          wa_template_language?: string | null
          brand_color?: string | null
          barbershop_mode?: boolean | null
          online_booking_enabled?: boolean
          show_delay_estimate?: boolean
          show_public_queue?: boolean
          time_tabs?: boolean
          auto_reminders?: boolean
          close_popup?: boolean
          unpaid_days?: number
          notif_center?: boolean
          wa_enabled?: boolean
          wa_settings?: Json
          wa_quality?: string | null
          wa_pause?: string | null
          wa_pause_reason?: string | null
          wa_paused_at?: string | null
          meta_app_secret?: string | null
          wa_verify_token?: string | null
          fixed_slots?: boolean
          booking_opens_on?: string | null
          booking_default_barber?: string | null
          rhythm?: Json | null
          move_auto_action?: string
          move_auto_minutes?: number
          notification_language?: string | null
          enabled_modules?: string[] | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          owner_id?: string
          name?: string
          slug?: string
          type?: string | null
          phone?: string | null
          email?: string | null
          address?: string | null
          timezone?: string
          currency?: string
          logo_url?: string | null
          plan?: string
          plan_expires_at?: string | null
          telegram_bot_token?: string | null
          telegram_chat_id?: string | null
          viber_bot_token?: string | null
          viber_chat_id?: string | null
          owner_whatsapp?: string | null
          onboarding_completed?: boolean
          ls_subscription_id?: string | null
          ls_variant_id?: string | null
          email_provider?: string | null
          smtp_host?: string | null
          smtp_port?: number | null
          smtp_user?: string | null
          smtp_pass?: string | null
          smtp_from?: string | null
          resend_api_key?: string | null
          meta_whatsapp_phone_number_id?: string | null
          meta_whatsapp_access_token?: string | null
          wa_template_confirmation?: string | null
          wa_template_reminder?: string | null
          wa_template_thankyou?: string | null
          wa_template_reactivation?: string | null
          wa_template_birthday?: string | null
          wa_template_language?: string | null
          brand_color?: string | null
          barbershop_mode?: boolean | null
          online_booking_enabled?: boolean
          show_delay_estimate?: boolean
          show_public_queue?: boolean
          time_tabs?: boolean
          auto_reminders?: boolean
          close_popup?: boolean
          unpaid_days?: number
          notif_center?: boolean
          wa_enabled?: boolean
          wa_settings?: Json
          wa_quality?: string | null
          wa_pause?: string | null
          wa_pause_reason?: string | null
          wa_paused_at?: string | null
          meta_app_secret?: string | null
          wa_verify_token?: string | null
          fixed_slots?: boolean
          booking_opens_on?: string | null
          booking_default_barber?: string | null
          rhythm?: Json | null
          move_auto_action?: string
          move_auto_minutes?: number
          notification_language?: string | null
          enabled_modules?: string[] | null
          created_at?: string
          updated_at?: string
        }
        Relationships: {
          foreignKeyName: string
          columns: string[]
          isOneToOne?: boolean
          referencedRelation: string
          referencedColumns: string[]
        }[]
      }
      employees: {
        Row: {
          id: string
          business_id: string
          user_id: string | null
          name: string
          role: string
          phone: string | null
          email: string | null
          avatar_url: string | null
          is_active: boolean
          days_off: number[]
          access_login: string | null
          access_rights: Json
          rhythm: Json | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          user_id?: string | null
          name: string
          role?: string
          phone?: string | null
          email?: string | null
          avatar_url?: string | null
          is_active?: boolean
          days_off?: number[]
          access_login?: string | null
          access_rights?: Json
          rhythm?: Json | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          user_id?: string | null
          name?: string
          role?: string
          phone?: string | null
          email?: string | null
          avatar_url?: string | null
          is_active?: boolean
          days_off?: number[]
          access_login?: string | null
          access_rights?: Json
          rhythm?: Json | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employees_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      services: {
        Row: {
          id: string
          business_id: string
          name: string
          description: string | null
          price: number
          duration_min: number
          category: string | null
          category_key: string | null
          is_active: boolean
          capacity: number
          kind: string
          bookable_alone: boolean
          bookable_online: boolean
          includes: string[]
          exclusive_group: string | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          name: string
          description?: string | null
          price: number
          duration_min?: number
          category?: string | null
          category_key?: string | null
          is_active?: boolean
          capacity?: number
          kind?: string
          bookable_alone?: boolean
          bookable_online?: boolean
          includes?: string[]
          exclusive_group?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          name?: string
          description?: string | null
          price?: number
          duration_min?: number
          category?: string | null
          category_key?: string | null
          is_active?: boolean
          capacity?: number
          kind?: string
          bookable_alone?: boolean
          bookable_online?: boolean
          includes?: string[]
          exclusive_group?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      clients: {
        Row: {
          id: string
          business_id: string
          name: string
          phone: string | null
          phone_key: string | null
          email: string | null
          notes: string | null
          tags: string[]
          telegram_id: string | null
          viber_user_id: string | null
          whatsapp_number: string | null
          birthday: string | null
          total_visits: number
          total_spent: number
          last_visit_at: string | null
          wa_optin: boolean
          wa_marketing: boolean
          wa_status: string | null
          wa_status_at: string | null
          wa_stopped_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          name: string
          phone?: string | null
          email?: string | null
          notes?: string | null
          tags?: string[]
          telegram_id?: string | null
          viber_user_id?: string | null
          whatsapp_number?: string | null
          birthday?: string | null
          total_visits?: number
          total_spent?: number
          last_visit_at?: string | null
          wa_optin?: boolean
          wa_marketing?: boolean
          wa_status?: string | null
          wa_status_at?: string | null
          wa_stopped_at?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          name?: string
          phone?: string | null
          email?: string | null
          notes?: string | null
          tags?: string[]
          telegram_id?: string | null
          viber_user_id?: string | null
          whatsapp_number?: string | null
          birthday?: string | null
          total_visits?: number
          total_spent?: number
          last_visit_at?: string | null
          wa_optin?: boolean
          wa_marketing?: boolean
          wa_status?: string | null
          wa_status_at?: string | null
          wa_stopped_at?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      appointments: {
        Row: {
          id: string
          business_id: string
          client_id: string | null
          employee_id: string | null
          service_id: string | null
          starts_at: string
          ends_at: string
          status: string
          price: number | null
          notes: string | null
          source: string
          offer_id: string | null
          items_summary: string | null
          closed_at: string | null
          blocks_until: string | null
          move_of: string | null
          move_state: string | null
          move_due_at: string | null
          recurring_id: string | null
          occurrence_date: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          business_id: string
          client_id?: string | null
          employee_id?: string | null
          service_id?: string | null
          starts_at: string
          ends_at: string
          status?: string
          price?: number | null
          notes?: string | null
          source?: string
          offer_id?: string | null
          items_summary?: string | null
          closed_at?: string | null
          blocks_until?: string | null
          move_of?: string | null
          move_state?: string | null
          move_due_at?: string | null
          recurring_id?: string | null
          occurrence_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          client_id?: string | null
          employee_id?: string | null
          service_id?: string | null
          starts_at?: string
          ends_at?: string
          status?: string
          price?: number | null
          notes?: string | null
          source?: string
          offer_id?: string | null
          items_summary?: string | null
          closed_at?: string | null
          blocks_until?: string | null
          move_of?: string | null
          move_state?: string | null
          move_due_at?: string | null
          recurring_id?: string | null
          occurrence_date?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          }
        ]
      }
      offers: {
        Row: {
          id: string
          business_id: string
          name: string
          price: number
          service_ids: string[]
          barber_ids: string[] | null
          valid_from: string | null
          valid_to: string | null
          is_active: boolean
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          name: string
          price: number
          service_ids: string[]
          barber_ids?: string[] | null
          valid_from?: string | null
          valid_to?: string | null
          is_active?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          name?: string
          price?: number
          service_ids?: string[]
          barber_ids?: string[] | null
          valid_from?: string | null
          valid_to?: string | null
          is_active?: boolean
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "offers_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      appointment_items: {
        Row: {
          id: string
          appointment_id: string
          business_id: string
          service_id: string | null
          name: string
          price: number
          duration_min: number
          position: number
          created_at: string
        }
        Insert: {
          id?: string
          appointment_id: string
          business_id: string
          service_id?: string | null
          name: string
          price?: number
          duration_min?: number
          position?: number
          created_at?: string
        }
        Update: {
          id?: string
          appointment_id?: string
          business_id?: string
          service_id?: string | null
          name?: string
          price?: number
          duration_min?: number
          position?: number
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointment_items_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_items_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      client_ledger: {
        Row: {
          id: string
          business_id: string
          client_id: string
          kind: string
          amount: number
          transaction_id: string | null
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          client_id: string
          kind: string
          amount: number
          transaction_id?: string | null
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          client_id?: string
          kind?: string
          amount?: number
          transaction_id?: string | null
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string
          business_id: string
          user_id: string
          employee_id: string | null
          endpoint: string
          p256dh: string
          auth: string
          user_agent: string | null
          created_at: string
          last_success_at: string | null
        }
        Insert: {
          id?: string
          business_id: string
          user_id: string
          employee_id?: string | null
          endpoint: string
          p256dh: string
          auth: string
          user_agent?: string | null
          created_at?: string
          last_success_at?: string | null
        }
        Update: {
          id?: string
          business_id?: string
          user_id?: string
          employee_id?: string | null
          endpoint?: string
          p256dh?: string
          auth?: string
          user_agent?: string | null
          created_at?: string
          last_success_at?: string | null
        }
        Relationships: []
      }
      shop_events: {
        Row: {
          id: string
          business_id: string
          kind: string
          appointment_id: string | null
          employee_ids: string[]
          owner_only: boolean
          tag: string
          title: string
          body: string
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          kind: string
          appointment_id?: string | null
          employee_ids?: string[]
          owner_only?: boolean
          tag: string
          title: string
          body?: string
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          kind?: string
          appointment_id?: string | null
          employee_ids?: string[]
          owner_only?: boolean
          tag?: string
          title?: string
          body?: string
          created_at?: string
        }
        Relationships: []
      }
      wa_messages: {
        Row: {
          id: string
          business_id: string
          client_id: string | null
          appointment_id: string | null
          kind: string
          category: string
          dedupe_key: string
          wamid: string | null
          status: string
          error_code: number | null
          error: string | null
          cost_usd: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          business_id: string
          client_id?: string | null
          appointment_id?: string | null
          kind: string
          category: string
          dedupe_key: string
          wamid?: string | null
          status?: string
          error_code?: number | null
          error?: string | null
          cost_usd?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          client_id?: string | null
          appointment_id?: string | null
          kind?: string
          category?: string
          dedupe_key?: string
          wamid?: string | null
          status?: string
          error_code?: number | null
          error?: string | null
          cost_usd?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      shop_event_reads: {
        Row: { event_id: string; user_id: string; read_at: string }
        Insert: { event_id: string; user_id: string; read_at?: string }
        Update: { event_id?: string; user_id?: string; read_at?: string }
        Relationships: []
      }
      transactions: {
        Row: {
          id: string
          business_id: string
          appointment_id: string | null
          client_id: string | null
          employee_id: string | null
          amount: number
          payment_method: string
          status: string
          items: Json
          receipt_number: string | null
          created_at: string
          forgiven: number
        }
        Insert: {
          id?: string
          business_id: string
          appointment_id?: string | null
          client_id?: string | null
          employee_id?: string | null
          amount: number
          payment_method?: string
          status?: string
          items?: Json
          receipt_number?: string | null
          created_at?: string
          forgiven?: number
        }
        Update: {
          id?: string
          business_id?: string
          appointment_id?: string | null
          client_id?: string | null
          employee_id?: string | null
          amount?: number
          payment_method?: string
          status?: string
          items?: Json
          receipt_number?: string | null
          created_at?: string
          forgiven?: number
        }
        Relationships: [
          {
            foreignKeyName: "transactions_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          }
        ]
      }
      inventory_items: {
        Row: {
          id: string
          business_id: string
          name: string
          sku: string | null
          barcode: string | null
          description: string | null
          photo_url: string | null
          category: string | null
          unit: string
          quantity: number
          low_stock_threshold: number
          cost_price: number | null
          sell_price: number | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          business_id: string
          name: string
          sku?: string | null
          barcode?: string | null
          description?: string | null
          photo_url?: string | null
          category?: string | null
          unit?: string
          quantity?: number
          low_stock_threshold?: number
          cost_price?: number | null
          sell_price?: number | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          name?: string
          sku?: string | null
          barcode?: string | null
          description?: string | null
          photo_url?: string | null
          category?: string | null
          unit?: string
          quantity?: number
          low_stock_threshold?: number
          cost_price?: number | null
          sell_price?: number | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_items_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      inventory_movements: {
        Row: {
          id: string
          business_id: string
          item_id: string
          type: string
          quantity: number
          note: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          item_id: string
          type: string
          quantity: number
          note?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          item_id?: string
          type?: string
          quantity?: number
          note?: string | null
          created_by?: string | null
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inventory_movements_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inventory_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          }
        ]
      }
      time_off: {
        Row: {
          id: string
          business_id: string
          employee_id: string | null
          starts_at: string
          ends_at: string
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          employee_id?: string | null
          starts_at: string
          ends_at: string
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          employee_id?: string | null
          starts_at?: string
          ends_at?: string
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      recurring_bookings: {
        Row: {
          id: string
          business_id: string
          client_id: string
          employee_id: string
          service_id: string
          lines: Json
          items_summary: string | null
          price: number
          duration_min: number
          start_time: string
          anchor_date: string
          interval_days: number
          horizon_weeks: number
          ends_on: string | null
          paused: boolean
          active: boolean
          note: string | null
          created_at: string
        }
        Insert: {
          id?: string
          business_id: string
          client_id: string
          employee_id: string
          service_id: string
          lines?: Json
          items_summary?: string | null
          price: number
          duration_min: number
          start_time: string
          anchor_date: string
          interval_days: number
          horizon_weeks?: number
          ends_on?: string | null
          paused?: boolean
          active?: boolean
          note?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          client_id?: string
          employee_id?: string
          service_id?: string
          lines?: Json
          items_summary?: string | null
          price?: number
          duration_min?: number
          start_time?: string
          anchor_date?: string
          interval_days?: number
          horizon_weeks?: number
          ends_on?: string | null
          paused?: boolean
          active?: boolean
          note?: string | null
          created_at?: string
        }
        Relationships: []
      }
      recurring_skips: {
        Row: {
          recurring_id: string
          occurrence_date: string
          business_id: string
          reason: string
          resolved: boolean
          created_at: string
        }
        Insert: {
          recurring_id: string
          occurrence_date: string
          business_id: string
          reason: string
          resolved?: boolean
          created_at?: string
        }
        Update: {
          recurring_id?: string
          occurrence_date?: string
          business_id?: string
          reason?: string
          resolved?: boolean
          created_at?: string
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          id: string
          business_id: string
          ref_id: string
          type: string
          channel: string
          sent_at: string
        }
        Insert: {
          id?: string
          business_id: string
          ref_id: string
          type: string
          channel?: string
          sent_at?: string
        }
        Update: {
          id?: string
          business_id?: string
          ref_id?: string
          type?: string
          channel?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
      business_hours: {
        Row: {
          id: string
          business_id: string
          day_of_week: number
          is_open: boolean
          open_time: string
          close_time: string
          break_start: string | null
          break_end: string | null
        }
        Insert: {
          id?: string
          business_id: string
          day_of_week: number
          is_open?: boolean
          open_time?: string
          close_time?: string
          break_start?: string | null
          break_end?: string | null
        }
        Update: {
          id?: string
          business_id?: string
          day_of_week?: number
          is_open?: boolean
          open_time?: string
          close_time?: string
          break_start?: string | null
          break_end?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "business_hours_business_id_fkey"
            columns: ["business_id"]
            isOneToOne: false
            referencedRelation: "businesses"
            referencedColumns: ["id"]
          }
        ]
      }
    }
    Views: Record<string, never>
    Functions: {
      get_booked_slots: {
        Args: Record<string, unknown>
        Returns: {
          starts_at: string
          ends_at: string
        }[]
      }
      void_sale: {
        Args: { p_transaction_id: string }
        Returns: string
      }
      decide_move: {
        Args: { p_new_id: string; p_accept: boolean; p_state: string }
        Returns: string
      }
      generate_recurring_bookings: {
        Args: { p_recurring_id: string | null }
        Returns: number
      }
      get_booked_slots_grid: {
        Args: { p_business_id: string; p_date: string; p_employee_id: string }
        Returns: {
          starts_at: string
          ends_at: string
          overflows: boolean
        }[]
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
