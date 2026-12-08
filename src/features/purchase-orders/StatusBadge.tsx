import { STATUS_LABEL } from './types'
import type { PoStatus } from './types'

export function StatusBadge({ status }: { status: PoStatus }) {
  return <span className={`badge badge--${status}`}>{STATUS_LABEL[status]}</span>
}
