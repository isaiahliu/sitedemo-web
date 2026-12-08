import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  deletePurchaseOrder,
  getPurchaseOrder,
  getPurchaseOrderStats,
  listPurchaseOrders,
  savePurchaseOrder,
  updatePurchaseOrderStatus,
} from './api'
import type { PurchaseOrderListParams, SavePurchaseOrderInput } from './api'
import type { PoStatus } from './types'

const root = ['purchase-orders'] as const

export const purchaseOrderKeys = {
  all: root,
  list: (params: PurchaseOrderListParams) => [...root, 'list', params] as const,
  detail: (id: string) => [...root, 'detail', id] as const,
  stats: [...root, 'stats'] as const,
}

export function usePurchaseOrders(params: PurchaseOrderListParams) {
  return useQuery({
    queryKey: purchaseOrderKeys.list(params),
    queryFn: () => listPurchaseOrders(params),
    // 翻页/搜索时保留上一页数据，避免表格闪白
    placeholderData: keepPreviousData,
  })
}

export function usePurchaseOrder(id: string | undefined) {
  return useQuery({
    queryKey: purchaseOrderKeys.detail(id ?? ''),
    queryFn: () => getPurchaseOrder(id as string),
    enabled: Boolean(id),
  })
}

export function usePurchaseOrderStats() {
  return useQuery({
    queryKey: purchaseOrderKeys.stats,
    queryFn: getPurchaseOrderStats,
    staleTime: 15_000,
  })
}

export function useSavePurchaseOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: SavePurchaseOrderInput) => savePurchaseOrder(input),
    onSuccess: (id) => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
      void queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.detail(id) })
    },
  })
}

export function useUpdatePurchaseOrderStatus() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (variables: { id: string; status: PoStatus }) =>
      updatePurchaseOrderStatus(variables.id, variables.status),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
      void queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.detail(variables.id) })
    },
  })
}

export function useDeletePurchaseOrder() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (id: string) => deletePurchaseOrder(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: purchaseOrderKeys.all })
    },
  })
}
