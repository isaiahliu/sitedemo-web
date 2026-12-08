/**
 * 与 supabase/migrations 对齐的数据库类型。
 *
 * 这是 `supabase gen types typescript --local --schema public` 的产物格式，手工维护了一份
 * 与迁移一一对应的版本（本机没有 Docker 时也能直接跑起来）。
 * 数据库结构变化后请用后端仓库的 `npm run gen:types:web` 重新生成，不要手改。
 */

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
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          role: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id: string
          role?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          role?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          created_at: string
          description: string
          id: string
          line_no: number
          line_total: number
          purchase_order_id: string
          quantity: number
          unit_price: number
          updated_at: string
        }
        Insert: {
          created_at?: string
          description: string
          id?: string
          line_no: number
          line_total?: number
          purchase_order_id: string
          quantity: number
          unit_price: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          line_no?: number
          line_total?: number
          purchase_order_id?: string
          quantity?: number
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'purchase_order_items_purchase_order_id_fkey'
            columns: ['purchase_order_id']
            isOneToOne: false
            referencedRelation: 'purchase_orders'
            referencedColumns: ['id']
          },
        ]
      }
      purchase_orders: {
        Row: {
          created_at: string
          created_by: string
          currency: string
          expected_date: string | null
          id: string
          item_count: number
          notes: string | null
          order_date: string
          po_number: string
          status: Database['public']['Enums']['po_status']
          supplier: string
          total_amount: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string
          currency?: string
          expected_date?: string | null
          id?: string
          item_count?: number
          notes?: string | null
          order_date?: string
          po_number?: string
          status?: Database['public']['Enums']['po_status']
          supplier: string
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          currency?: string
          expected_date?: string | null
          id?: string
          item_count?: number
          notes?: string | null
          order_date?: string
          po_number?: string
          status?: Database['public']['Enums']['po_status']
          supplier?: string
          total_amount?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'purchase_orders_created_by_fkey'
            columns: ['created_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'purchase_orders_updated_by_fkey'
            columns: ['updated_by']
            isOneToOne: false
            referencedRelation: 'profiles'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      purchase_order_stats: {
        Args: Record<PropertyKey, never>
        Returns: {
          status: Database['public']['Enums']['po_status']
          order_count: number
          total_amount: number
        }[]
      }
      save_purchase_order: {
        Args: {
          p_id?: string | null
          p_header?: Json
          p_items?: Json
        }
        Returns: string
      }
    }
    Enums: {
      po_status: 'draft' | 'submitted' | 'approved' | 'received' | 'cancelled'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Tables<T extends keyof Database['public']['Tables']> =
  Database['public']['Tables'][T]['Row']
