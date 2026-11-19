import { useState } from 'react'

/**
 * Client-side paging for a table. `resetKey` should change whenever the filters/sort change,
 * so the table jumps back to page 1; toggling a row (same key) keeps the current page.
 */
export function usePagination<T>(rows: T[], size: number, resetKey = '') {
  const [state, setState] = useState({ key: resetKey, page: 0 })
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const page = state.key === resetKey ? Math.min(state.page, pages - 1) : 0
  const start = page * size
  return {
    rows: rows.slice(start, start + size),
    pager: { page, pages, start, size, total: rows.length, setPage: (p: number) => setState({ key: resetKey, page: p }) },
  }
}

export type Pager = ReturnType<typeof usePagination>['pager']
