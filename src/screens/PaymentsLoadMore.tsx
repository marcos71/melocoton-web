import { useCallback, type RefObject } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../api/errors'
import { refetchFromFirstPage } from '../api/pagination'
import { paymentsListKey, type usePaymentsQuery } from '../api/payments'
import { LoadMore } from '../components/LoadMore'
import { useFocusFirstNew } from '../lib/useFocusFirstNew'

type PaymentsLoadMoreProps = {
  query: ReturnType<typeof usePaymentsQuery>
  /** The list of cards: the first new one takes the focus after a page loads (DI-88). */
  listRef: RefObject<HTMLUListElement | null>
}

/** "Cargar más pagos": the focus moves to the first new card once the page arrives. */
export function PaymentsLoadMore({ query, listRef }: PaymentsLoadMoreProps) {
  const queryClient = useQueryClient()
  const focusAt = useCallback(
    (index: number) => {
      const card = listRef.current?.children[index]
      if (card instanceof HTMLElement) card.focus()
    },
    [listRef],
  )
  const markFirstNew = useFocusFirstNew(query.data?.length ?? 0, focusAt)
  const staleCursor =
    query.isFetchNextPageError && query.error instanceof ApiError && query.error.status === 400

  return (
    <LoadMore
      noun="pagos"
      hasNext={query.hasNextPage}
      loading={query.isFetchingNextPage}
      error={query.isFetchNextPageError}
      staleCursor={staleCursor}
      onLoad={() => {
        markFirstNew()
        void query.fetchNextPage()
      }}
      onRefresh={() => void refetchFromFirstPage(queryClient, paymentsListKey)}
    />
  )
}
