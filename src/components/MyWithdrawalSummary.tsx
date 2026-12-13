import { Link } from 'react-router'
import { useMyWithdrawalRequestsQuery } from '../api/withdrawals'
import { withdrawalSummaryText } from '../lib/withdrawals'
import screenStyles from '../screens/Screen.module.css'

/**
 * CU-10, DI-246: Inicio only points to Mi perfil while a withdrawal is pending or scheduled. Nothing
 * while loading, on error or without one: Mi perfil shows those states.
 */
export function MyWithdrawalSummary() {
  const requests = useMyWithdrawalRequestsQuery()
  const hasPending = requests.data?.items.some((item) => item.status === 'PENDING') ?? false
  const text = withdrawalSummaryText(requests.data?.withdrawalEffectiveDate ?? null, hasPending)
  if (!text) return null

  return (
    <Link className={screenStyles.linkRow} to="/home/profile">
      <span>{text}</span>
      <strong>
        Mi perfil <span aria-hidden="true">›</span>
      </strong>
    </Link>
  )
}
