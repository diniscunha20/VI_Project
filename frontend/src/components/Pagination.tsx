import { fmtInt } from '../data'
import type { Pager } from './usePagination'

// 1 … 4 5 6 … 12
function pageList(page: number, pages: number): (number | null)[] {
  const keep = new Set([0, pages - 1, page - 1, page, page + 1])
  const out: (number | null)[] = []
  for (let p = 0; p < pages; p++) {
    if (keep.has(p)) {
      out.push(p)
    } else if (out[out.length - 1] !== null) {
      out.push(null)
    }
  }
  return out
}

export function Pagination({ pager, unit = 'jogos' }: { pager: Pager; unit?: string }) {
  const { page, pages, start, size, total, setPage } = pager
  if (total === 0) {
    return null
  }
  return (
    <nav className="pager" aria-label="Paginação">
      <span className="muted">
        {fmtInt(start + 1)}–{fmtInt(Math.min(start + size, total))} de {fmtInt(total)} {unit}
      </span>
      {pages > 1 && (
        <div className="pager-pages">
          <button className="btn btn-small" disabled={page === 0} onClick={() => setPage(page - 1)}>
            ‹ Anterior
          </button>
          {pageList(page, pages).map((p, i) =>
            p === null ? (
              <span key={`gap-${i}`} className="muted">
                …
              </span>
            ) : (
              <button
                key={p}
                className={`btn btn-small pager-num${p === page ? ' on' : ''}`}
                aria-current={p === page ? 'page' : undefined}
                onClick={() => setPage(p)}
              >
                {p + 1}
              </button>
            ),
          )}
          <button className="btn btn-small" disabled={page === pages - 1} onClick={() => setPage(page + 1)}>
            Seguinte ›
          </button>
        </div>
      )}
    </nav>
  )
}
