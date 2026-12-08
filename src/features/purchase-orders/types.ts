import type { Database } from '../../types/database'

export type PoStatus = Database['public']['Enums']['po_status']
export type PurchaseOrderRow = Database['public']['Tables']['purchase_orders']['Row']
export type PurchaseOrderItemRow = Database['public']['Tables']['purchase_order_items']['Row']

/** 采购单头 + 明细（PostgREST 资源嵌入的结果） */
export type PurchaseOrder = PurchaseOrderRow & { items: PurchaseOrderItemRow[] }

export type PurchaseOrderHeaderInput = {
  supplier: string
  currency: string
  orderDate: string
  expectedDate: string | null
  notes: string
}

export type PurchaseOrderItemInput = {
  description: string
  quantity: number
  unitPrice: number
}

export const PO_STATUSES: PoStatus[] = ['draft', 'submitted', 'approved', 'received', 'cancelled']

export const STATUS_LABEL: Record<PoStatus, string> = {
  draft: 'Draft',
  submitted: 'Awaiting approval',
  approved: 'Approved',
  received: 'Received',
  cancelled: 'Cancelled',
}

export const STATUS_ACTIONS: Record<
  PoStatus,
  Array<{ to: PoStatus; label: string; variant: 'primary' | 'secondary' | 'danger' }>
> = {
  draft: [
    { to: 'submitted', label: 'Submit for approval', variant: 'primary' },
    { to: 'cancelled', label: 'Cancel order', variant: 'secondary' },
  ],
  submitted: [
    { to: 'approved', label: 'Approve', variant: 'primary' },
    { to: 'cancelled', label: 'Cancel order', variant: 'secondary' },
  ],
  approved: [
    { to: 'received', label: 'Mark as received', variant: 'primary' },
    { to: 'cancelled', label: 'Cancel order', variant: 'secondary' },
  ],
  received: [],
  cancelled: [],
}

export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CNY', 'JPY', 'AUD']

export function isEditable(status: PoStatus | undefined): boolean {
  return status === undefined || status === 'draft'
}
