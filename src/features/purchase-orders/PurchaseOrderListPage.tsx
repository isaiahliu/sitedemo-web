import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PAGE_SIZE } from './api'
import { usePurchaseOrders, usePurchaseOrderStats } from './queries'
import { PO_STATUSES, STATUS_LABEL } from './types'
import type { PoStatus } from './types'
import { StatusBadge } from './StatusBadge'
import { Alert, Button, EmptyState, PageHeader, PageLoader } from '../../components/ui'
import { describeError } from '../../lib/errors'
import { formatDate, formatMoney } from '../../lib/format'
import { useDebouncedValue } from '../../lib/hooks'

type StatusFilter = PoStatus | 'all'

export function PurchaseOrderListPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [page, setPage] = useState(1)

  const debouncedSearch = useDebouncedValue(search, 300)

  // 搜索/筛选变化时回到第 1 页
  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, status])

  const params = useMemo(
    () => ({ search: debouncedSearch, status, page, pageSize: PAGE_SIZE }),
    [debouncedSearch, status, page],
  )

  const listQuery = usePurchaseOrders(params)
  const statsQuery = usePurchaseOrderStats()

  const rows = listQuery.data?.rows ?? []
  const total = listQuery.data?.total ?? 0
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE))

  // 金额涉及多币种，列表页只展示数量；金额在每一行按各自币种显示
  const stats = useMemo(() => {
    const counts = new Map<PoStatus, number>()
    for (const row of statsQuery.data ?? []) {
      counts.set(row.status, Number(row.order_count))
    }
    const count = (value: PoStatus) => counts.get(value) ?? 0

    return {
      open: count('draft') + count('submitted'),
      awaiting: count('submitted'),
      approved: count('approved'),
      received: count('received'),
    }
  }, [statsQuery.data])

  const error = listQuery.error ?? statsQuery.error

  return (
    <div className="page">
      <PageHeader
        eyebrow="Procurement"
        title="Purchase orders"
        description="Create, review and approve purchase orders. Every row is protected by Supabase row level security."
        actions={
          <Button onClick={() => navigate('/orders/new')}>New purchase order</Button>
        }
      />

      <section className="stats" aria-label="Summary">
        <article className="stat">
          <span className="stat__label">Open</span>
          <strong className="stat__value">{stats.open}</strong>
          <span className="stat__hint">drafts + awaiting approval</span>
        </article>
        <article className="stat">
          <span className="stat__label">Awaiting approval</span>
          <strong className="stat__value">{stats.awaiting}</strong>
          <span className="stat__hint">submitted and waiting</span>
        </article>
        <article className="stat">
          <span className="stat__label">Approved</span>
          <strong className="stat__value">{stats.approved}</strong>
          <span className="stat__hint">waiting for delivery</span>
        </article>
        <article className="stat">
          <span className="stat__label">Received</span>
          <strong className="stat__value">{stats.received}</strong>
          <span className="stat__hint">closed and delivered</span>
        </article>
      </section>

      <section className="card card--flush">
        <div className="toolbar">
          <input
            className="input toolbar__search"
            type="search"
            placeholder="Search PO number or supplier"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search purchase orders"
          />
          <select
            className="input toolbar__select"
            value={status}
            onChange={(event) => setStatus(event.target.value as StatusFilter)}
            aria-label="Filter by status"
          >
            <option value="all">All statuses</option>
            {PO_STATUSES.map((value) => (
              <option key={value} value={value}>
                {STATUS_LABEL[value]}
              </option>
            ))}
          </select>
          <span className="toolbar__spacer" />
          <span className="toolbar__count">
            {total} order{total === 1 ? '' : 's'}
          </span>
          <Button
            variant="secondary"
            onClick={() => void listQuery.refetch()}
            disabled={listQuery.isFetching}
          >
            {listQuery.isFetching ? 'Refreshing…' : 'Refresh'}
          </Button>
        </div>

        {error ? <div className="card__body"><Alert tone="danger">{describeError(error)}</Alert></div> : null}

        {listQuery.isPending ? (
          <PageLoader label="Loading purchase orders…" />
        ) : rows.length === 0 && !error ? (
          <EmptyState
            title="No purchase orders yet"
            description="Create your first purchase order to see it here. It is stored in Supabase and scoped to your account by RLS."
            action={<Button onClick={() => navigate('/orders/new')}>Create purchase order</Button>}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>PO number</th>
                  <th>Supplier</th>
                  <th>Status</th>
                  <th>Order date</th>
                  <th>Expected</th>
                  <th className="num">Items</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className="table__row"
                    onClick={() => navigate(`/orders/${row.id}`)}
                  >
                    <td>
                      <span className="mono">{row.po_number}</span>
                    </td>
                    <td className="table__supplier">{row.supplier}</td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                    <td>{formatDate(row.order_date)}</td>
                    <td>{formatDate(row.expected_date)}</td>
                    <td className="num">{row.item_count}</td>
                    <td className="num table__amount">
                      {formatMoney(row.total_amount, row.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {rows.length > 0 ? (
          <div className="pager">
            <Button
              variant="ghost"
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              disabled={page <= 1}
            >
              ← Previous
            </Button>
            <span className="pager__label">
              Page {page} of {pageCount}
            </span>
            <Button
              variant="ghost"
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
              disabled={page >= pageCount}
            >
              Next →
            </Button>
          </div>
        ) : null}
      </section>
    </div>
  )
}
