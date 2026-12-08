import { supabase } from '../../lib/supabase'
import type { Json } from '../../types/database'
import type {
  PoStatus,
  PurchaseOrder,
  PurchaseOrderHeaderInput,
  PurchaseOrderItemInput,
  PurchaseOrderRow,
} from './types'

export const PAGE_SIZE = 10

export type PurchaseOrderListParams = {
  search: string
  status: PoStatus | 'all'
  page: number
  pageSize: number
}

export type PurchaseOrderListResult = {
  rows: PurchaseOrderRow[]
  total: number
}

/**
 * PostgREST 的 or= 是字符串表达式，逗号/括号/通配符属于语法字符，
 * 用户输入必须先清洗，否则会拼出非法过滤条件（也算一种注入面）。
 */
function sanitizeSearch(term: string): string {
  return term
    .trim()
    .replace(/[%,()*\\":]/g, ' ')
    .replace(/\s+/g, ' ')
    .slice(0, 60)
}

export async function listPurchaseOrders(
  params: PurchaseOrderListParams,
): Promise<PurchaseOrderListResult> {
  const from = (params.page - 1) * params.pageSize
  const to = from + params.pageSize - 1

  // count: 'exact' 让 PostgREST 在响应头里返回总数，前端据此算分页
  let query = supabase.from('purchase_orders').select('*', { count: 'exact' })

  if (params.status !== 'all') {
    query = query.eq('status', params.status)
  }

  const term = sanitizeSearch(params.search)
  if (term.length > 0) {
    query = query.or(`po_number.ilike.%${term}%,supplier.ilike.%${term}%`)
  }

  const { data, error, count } = await query
    .order('created_at', { ascending: false })
    .range(from, to)

  if (error) throw error
  return { rows: data ?? [], total: count ?? 0 }
}

export async function getPurchaseOrder(id: string): Promise<PurchaseOrder> {
  const { data, error } = await supabase
    .from('purchase_orders')
    .select('*, items:purchase_order_items(*)')
    .eq('id', id)
    // 嵌入资源也要排序，否则明细顺序不稳定（line_no 由 RPC 维护）
    .order('line_no', { referencedTable: 'purchase_order_items', ascending: true })
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error('Purchase order not found, or you do not have access to it.')
  }
  return data as unknown as PurchaseOrder
}

export type SavePurchaseOrderInput = {
  /** null 表示新建 */
  id: string | null
  header: PurchaseOrderHeaderInput
  items: PurchaseOrderItemInput[]
}

/**
 * 写路径统一走 RPC：头 + 明细在同一个事务里落库，
 * 金额汇总、编号、状态机、RLS 全部由数据库负责。
 */
export async function savePurchaseOrder(input: SavePurchaseOrderInput): Promise<string> {
  const headerPayload: Json = {
    supplier: input.header.supplier,
    currency: input.header.currency,
    order_date: input.header.orderDate,
    expected_date: input.header.expectedDate,
    notes: input.header.notes,
  }

  const itemsPayload: Json = input.items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unit_price: item.unitPrice,
  }))

  const { data, error } = await supabase.rpc('save_purchase_order', {
    p_id: input.id,
    p_header: headerPayload,
    p_items: itemsPayload,
  })

  if (error) throw error
  return data as string
}

export async function updatePurchaseOrderStatus(id: string, status: PoStatus): Promise<void> {
  // RLS 过滤掉的行不会报错，只是「更新 0 行」，所以带上 select 判断影响行数
  const { data, error } = await supabase
    .from('purchase_orders')
    .update({ status })
    .eq('id', id)
    .select('id')

  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('Nothing was updated: the order may not belong to you, or the transition is not allowed.')
  }
}

export async function deletePurchaseOrder(id: string): Promise<void> {
  const { data, error } = await supabase
    .from('purchase_orders')
    .delete()
    .eq('id', id)
    .select('id')

  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('Nothing was deleted: only your own drafts can be deleted.')
  }
}

export type PurchaseOrderStatsRow = {
  status: PoStatus
  order_count: number
  total_amount: number
}

export async function getPurchaseOrderStats(): Promise<PurchaseOrderStatsRow[]> {
  const { data, error } = await supabase.rpc('purchase_order_stats')
  if (error) throw error
  return (data ?? []) as PurchaseOrderStatsRow[]
}
