import { useCallback, useMemo, useState } from 'react'
import { binLabel, durationBin, fmtNum, fmtPlayerCount, pollLevel, type Game } from './data'

/** A complexity × rating box drawn on the scatter. */
export type Region = { w: [number, number]; r: [number, number] }

/**
 * One selection shared by the linked charts (brushing & linking): whichever chart sets it, every chart highlights
 * the same games and the Seleção panel lists them.
 * - bin: a duration class (histogram bar)
 * - ids: games picked one by one (scatter points, heatmap rows)
 * - region: a complexity × rating box (brush on the scatter)
 * - count: a player count (the heatmap's "Bons para N" cell)
 */
type ChartSel =
  | { kind: 'bin'; bin: number }
  | { kind: 'ids'; ids: number[] }
  | { kind: 'region'; region: Region }
  | { kind: 'count'; c: number }

const byRating = (a: Game, b: Game) => (b.r ?? 0) - (a.r ?? 0)
const inRegion = (g: Game, { w, r }: Region) => !!g.w && !!g.r && g.w >= w[0] && g.w <= w[1] && g.r >= r[0] && g.r <= r[1]

/**
 * `pool`: the games on the charts; `byId`: where picked games are looked up (so one doesn't vanish when a filter
 * changes); `counted`: the games the heatmap's coverage row counts (the event's, or the pool when exploring).
 */
export function useChartSelection({ pool, byId, counted }: { pool: Game[]; byId: Map<number, Game>; counted: Game[] }) {
  const [sel, setSel] = useState<ChartSel | null>(null)

  const onSelect = useCallback((bin: number | null) => setSel(bin == null ? null : { kind: 'bin', bin }), [])
  const onRegion = useCallback((region: Region | null) => setSel(region ? { kind: 'region', region } : null), [])
  const onCount = useCallback((c: number | null) => setSel((s) => (c == null || (s?.kind === 'count' && s.c === c) ? null : { kind: 'count', c })), [])
  const onPick = useCallback(
    (g: Game) =>
      setSel((s) => {
        const ids = s?.kind === 'ids' ? s.ids : []
        const next = ids.includes(g.id) ? ids.filter((id) => id !== g.id) : [...ids, g.id]
        return next.length ? { kind: 'ids', ids: next } : null
      }),
    [],
  )
  const clear = useCallback(() => setSel(null), [])

  const pickedIds = useMemo(() => new Set(sel?.kind === 'ids' ? sel.ids : []), [sel])
  const pickedGames = useMemo(() => [...pickedIds].map((id) => byId.get(id)).filter((g): g is Game => !!g), [pickedIds, byId])

  // what the Seleção panel lists
  const picked = useMemo((): { title: string; games: Game[] } | null => {
    if (!sel) {
      return null
    }
    if (sel.kind === 'bin') {
      return { title: `Jogos de ${binLabel(sel.bin)} min`, games: pool.filter((g) => g.t && g.t > 0 && durationBin(g) === sel.bin).sort(byRating) }
    }
    if (sel.kind === 'region') {
      const { w, r } = sel.region
      return {
        title: `Complexidade ${fmtNum(w[0])}–${fmtNum(w[1])} · nota ${fmtNum(r[0])}–${fmtNum(r[1])}`,
        games: pool.filter((g) => inRegion(g, sel.region)).sort(byRating),
      }
    }
    if (sel.kind === 'count') {
      return {
      title: `Bons para ${fmtPlayerCount(sel.c)} ${sel.c === 1 ? 'jogador' : 'jogadores'}`,
      // best at that count first, then recommended; then rating
      games: counted.filter((g) => (pollLevel(g, sel.c) ?? 0) >= 1).sort((a, b) => (pollLevel(b, sel.c) ?? 0) - (pollLevel(a, sel.c) ?? 0) || byRating(a, b)),
    }
      }
    return pickedGames.length ? { title: pickedGames.length === 1 ? '1 jogo selecionado' : `${pickedGames.length} jogos selecionados`, games: pickedGames } : null
  }, [sel, pool, counted, pickedGames])

  // the games every chart highlights (the rest fade); null = nothing selected
  const highlight = useMemo(() => (picked ? new Set(picked.games.map((g) => g.id)) : null), [picked])

  return {
    sel,
    bin: sel?.kind === 'bin' ? sel.bin : null,
    region: sel?.kind === 'region' ? sel.region : null,
    count: sel?.kind === 'count' ? sel.c : null,
    pickedIds,
    pickedGames,
    picked,
    highlight,
    onSelect,
    onPick,
    onRegion,
    onCount,
    clear,
  }
}
