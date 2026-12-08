import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  useDeletePurchaseOrder,
  usePurchaseOrder,
  useSavePurchaseOrder,
  useUpdatePurchaseOrderStatus,
} from './queries'
import { CURRENCIES, STATUS_ACTIONS } from './types'
import type { PoStatus, PurchaseOrder } from './types'
import { StatusBadge } from './StatusBadge'
import {
  Alert,
  Button,
  PageHeader,
  PageLoader,
  SelectField,
  TextAreaField,
  TextField,
} from '../../components/ui'
import { describeError } from '../../lib/errors'
import { formatDateTime, formatMoney, todayIso } from '../../lib/format'

type ItemDraft = {
  key: string
  description: string
  quantity: string
  unitPrice: string
}

type FormState = {
  supplier: string
  currency: string
  orderDate: string
  expectedDate: string
  notes: string
  items: ItemDraft[]
}

function newKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return Math.random().toString(36).slice(2)
}

function emptyItem(): ItemDraft {
  return { key: newKey(), description: '', quantity: '1', unitPrice: '' }
}

function emptyForm(): FormState {
  return {
    supplier: '',
    currency: 'USD',
    orderDate: todayIso(),
    expectedDate: '',
    notes: '',
    items: [emptyItem()],
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function lineAmount(item: ItemDraft): number {
  const quantity = Number.parseFloat(item.quantity)
  const unitPrice = Number.parseFloat(item.unitPrice)
  if (!Number.isFinite(quantity) || !Number.isFinite(unitPrice)) return 0
  return round2(quantity * unitPrice)
}

function fromOrder(order: PurchaseOrder): FormState {
  return {
    supplier: order.supplier,
    currency: order.currency,
    orderDate: order.order_date,
    expectedDate: order.expected_date ?? '',
    notes: order.notes ?? '',
    items:
      order.items.length > 0
        ? order.items.map((item) => ({
            key: item.id,
            description: item.description,
            quantity: String(Number(item.quantity)),
            unitPrice: String(Number(item.unit_price)),
          }))
        : [emptyItem()],
  }
}

export function PurchaseOrderEditorPage({ mode }: { mode: 'create' | 'edit' }) {
  const navigate = useNavigate()
  const { id } = useParams<{ id: string }>()
  const isCreate = mode === 'create'
  const orderId = isCreate ? undefined : id

  const orderQuery = usePurchaseOrder(orderId)
  const saveMutation = useSavePurchaseOrder()
  const statusMutation = useUpdatePurchaseOrderStatus()
  const deleteMutation = useDeletePurchaseOrder()

  const order = orderQuery.data

  const [form, setForm] = useState<FormState>(emptyForm)
  const [hydratedId, setHydratedId] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // 只在首次拿到该单据时灌入表单，之后的 refetch 不会覆盖用户正在编辑的内容
  useEffect(() => {
    if (!order || hydratedId === order.id) return
    setForm(fromOrder(order))
    setHydratedId(order.id)
  }, [order, hydratedId])

  const readOnly = order !== undefined && order.status !== 'draft'

  const total = useMemo(
    () => round2(form.items.reduce((sum, item) => sum + lineAmount(item), 0)),
    [form.items],
  )

  function patchForm(patch: Partial<FormState>) {
    setForm((current) => ({ ...current, ...patch }))
  }

  function patchItem(key: string, patch: Partial<ItemDraft>) {
    setForm((current) => ({
      ...current,
      items: current.items.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    }))
  }

  function addItem() {
    setForm((current) => ({ ...current, items: [...current.items, emptyItem()] }))
  }

  function removeItem(key: string) {
    setForm((current) => ({
      ...current,
      items: current.items.filter((item) => item.key !== key),
    }))
  }

  async function handleSave() {
    setFormError(null)
    setNotice(null)

    const supplier = form.supplier.trim()
    if (supplier.length === 0) {
      setFormError('Supplier is required.')
      return
    }
    if (form.expectedDate !== '' && form.expectedDate < form.orderDate) {
      setFormError('The expected date cannot be earlier than the order date.')
      return
    }

    // 空行直接忽略：新建表单默认带一行数量 1、其余为空的行，
    // 只要没写品名也没有单价就当作用户没动过它（草稿允许 0 明细）
    const rows = form.items.filter(
      (item) => item.description.trim() !== '' || item.unitPrice !== '',
    )

    const items = []
    for (const [index, row] of rows.entries()) {
      const quantity = Number.parseFloat(row.quantity)
      const unitPrice = Number.parseFloat(row.unitPrice)

      if (row.description.trim() === '') {
        setFormError(`Line ${index + 1}: description is required.`)
        return
      }
      if (!Number.isFinite(quantity) || quantity <= 0) {
        setFormError(`Line ${index + 1}: quantity must be greater than 0.`)
        return
      }
      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        setFormError(`Line ${index + 1}: unit price must be 0 or more.`)
        return
      }

      items.push({
        description: row.description.trim(),
        quantity,
        unitPrice: round2(unitPrice),
      })
    }

    try {
      const savedId = await saveMutation.mutateAsync({
        id: order?.id ?? null,
        header: {
          supplier,
          currency: form.currency,
          orderDate: form.orderDate,
          expectedDate: form.expectedDate === '' ? null : form.expectedDate,
          notes: form.notes.trim(),
        },
        items,
      })

      setNotice(isCreate ? 'Purchase order created.' : 'Changes saved.')
      if (isCreate) {
        navigate(`/orders/${savedId}`, { replace: true })
      }
    } catch (error) {
      setFormError(describeError(error))
    }
  }

  async function handleStatusChange(next: PoStatus) {
    if (!order) return
    setFormError(null)
    setNotice(null)
    try {
      await statusMutation.mutateAsync({ id: order.id, status: next })
      setNotice('Status updated.')
    } catch (error) {
      setFormError(describeError(error))
    }
  }

  async function handleDelete() {
    if (!order) return
    if (!window.confirm(`Delete ${order.po_number}? This cannot be undone.`)) return
    setFormError(null)
    try {
      await deleteMutation.mutateAsync(order.id)
      navigate('/orders', { replace: true })
    } catch (error) {
      setFormError(describeError(error))
    }
  }

  if (!isCreate && orderQuery.isPending) {
    return (
      <div className="page">
        <PageLoader label="Loading purchase order…" />
      </div>
    )
  }

  if (!isCreate && orderQuery.error) {
    return (
      <div className="page">
        <Alert tone="danger">{describeError(orderQuery.error)}</Alert>
        <div style={{ marginTop: 16 }}>
          <Button variant="secondary" onClick={() => navigate('/orders')}>
            ← Back to purchase orders
          </Button>
        </div>
      </div>
    )
  }

  const saving = saveMutation.isPending
  const title = isCreate ? 'New purchase order' : (order?.po_number ?? 'Purchase order')

  return (
    <div className="page">
      <PageHeader
        eyebrow={
          <span className="eyebrow-row">
            <span>Purchase order</span>
            {order ? <StatusBadge status={order.status} /> : null}
          </span>
        }
        title={title}
        description={
          order
            ? `Created ${formatDateTime(order.created_at)} · Updated ${formatDateTime(order.updated_at)}`
            : 'Header and line items are saved together in a single database transaction.'
        }
        actions={
          <>
            <Button variant="ghost" onClick={() => navigate('/orders')}>
              ← All orders
            </Button>
            {readOnly ? null : (
              <Button onClick={() => void handleSave()} disabled={saving}>
                {saving ? 'Saving…' : isCreate ? 'Create purchase order' : 'Save changes'}
              </Button>
            )}
          </>
        }
      />

      {formError ? <Alert tone="danger">{formError}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      {readOnly && order ? (
        <Alert tone="info">
          This order is <strong>{order.status}</strong>: the database locks its content. Only the
          workflow actions below are allowed.
        </Alert>
      ) : null}

      <section className="card">
        <div className="card__body">
          <div className="form-grid">
            <div className="form-grid__full">
              <TextField
                label="Supplier"
                value={form.supplier}
                onChange={(value) => patchForm({ supplier: value })}
                placeholder="e.g. Shenzhen Aurora Electronics Co., Ltd."
                disabled={readOnly}
                maxLength={120}
              />
            </div>
            <SelectField
              label="Currency"
              value={form.currency}
              onChange={(value) => patchForm({ currency: value })}
              options={CURRENCIES.map((code) => ({ value: code, label: code }))}
              disabled={readOnly}
            />
            <TextField
              label="Order date"
              type="date"
              value={form.orderDate}
              onChange={(value) => patchForm({ orderDate: value })}
              disabled={readOnly}
            />
            <TextField
              label="Expected date"
              type="date"
              value={form.expectedDate}
              onChange={(value) => patchForm({ expectedDate: value })}
              disabled={readOnly}
              hint="Optional"
            />
            <div className="form-grid__full">
              <TextAreaField
                label="Notes"
                rows={3}
                value={form.notes}
                onChange={(value) => patchForm({ notes: value })}
                placeholder="Delivery terms, internal reference, Incoterms…"
                disabled={readOnly}
                maxLength={2000}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="card__head">
          <h2 className="card__title">Line items</h2>
          <span className="muted">
            {form.items.length} line{form.items.length === 1 ? '' : 's'} · amounts are computed by
            the database
          </span>
        </div>

        <div className="table-wrap">
          <table className="table table--items">
            <thead>
              <tr>
                <th className="items__line">#</th>
                <th>Description</th>
                <th className="num">Qty</th>
                <th className="num">Unit price</th>
                <th className="num">Amount</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {form.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="items__empty">
                    No line items yet.
                  </td>
                </tr>
              ) : null}
              {form.items.map((item, index) => (
                <tr key={item.key}>
                  <td className="items__line">{index + 1}</td>
                  <td>
                    <input
                      className="input input--cell"
                      value={item.description}
                      onChange={(event) => patchItem(item.key, { description: event.target.value })}
                      placeholder="What are you buying?"
                      disabled={readOnly}
                      maxLength={500}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="input input--cell num"
                      type="number"
                      min="0"
                      step="0.001"
                      value={item.quantity}
                      onChange={(event) => patchItem(item.key, { quantity: event.target.value })}
                      disabled={readOnly}
                    />
                  </td>
                  <td className="num">
                    <input
                      className="input input--cell num"
                      type="number"
                      min="0"
                      step="0.01"
                      value={item.unitPrice}
                      onChange={(event) => patchItem(item.key, { unitPrice: event.target.value })}
                      placeholder="0.00"
                      disabled={readOnly}
                    />
                  </td>
                  <td className="num items__amount">{formatMoney(lineAmount(item), form.currency)}</td>
                  <td className="items__actions">
                    {readOnly ? null : (
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => removeItem(item.key)}
                        aria-label={`Remove line ${index + 1}`}
                        title="Remove line"
                      >
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="num">
                  Total ({form.currency})
                </td>
                <td className="num items__total">{formatMoney(total, form.currency)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        {readOnly ? null : (
          <div className="card__foot">
            <Button variant="secondary" onClick={addItem}>
              + Add line item
            </Button>
          </div>
        )}
      </section>

      {order ? (
        <section className="card">
          <div className="card__body workflow">
            <div className="workflow__text">
              <h2 className="card__title">Workflow</h2>
              <p className="muted">
                Draft → submitted → approved → received. Once an order leaves draft its header and
                line items are locked by a database trigger.
              </p>
            </div>
            <div className="workflow__actions">
              {STATUS_ACTIONS[order.status].length === 0 ? (
                <span className="muted">This order is in a final state.</span>
              ) : null}
              {STATUS_ACTIONS[order.status].map((action) => (
                <Button
                  key={action.to}
                  variant={action.variant}
                  onClick={() => void handleStatusChange(action.to)}
                  disabled={statusMutation.isPending}
                >
                  {action.label}
                </Button>
              ))}
              {order.status === 'draft' ? (
                <Button
                  variant="danger"
                  onClick={() => void handleDelete()}
                  disabled={deleteMutation.isPending}
                >
                  Delete draft
                </Button>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  )
}
