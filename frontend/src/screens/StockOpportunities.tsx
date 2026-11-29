import * as d3 from 'd3'
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { clip, esc, hideTip, one, showTip, transition, useWidth } from '../chart'
import { FilterBar } from '../components/FilterBar'
import { Pagination } from '../components/Pagination'
import { usePagination } from '../components/usePagination'
import { filterGames, fmtInt, fmtNum, gameUrl, hasMinRating, STOCK_FILTERS, type Game } from '../data'
import type { LibraryApi } from '../library'
import { demandRatio, matchesGroup, type Requirement } from '../stock'
import { biggestGap, categoryRows } from '../categories'
import { CategoryBars } from './CategoryBars'

type StockSort = 'ratio' | 'rating' | 'wishlist' | 'owners' | 'closest' | 'surplus'

function sortScore(game: Game, sort: StockSort) {
  if (sort === 'rating') return game.r ?? -Infinity
  if (sort === 'ratio') return (game.owners ?? 0) >= 50 ? demandRatio(game) ?? -Infinity : -Infinity
  if (sort === 'wishlist' || sort === 'owners') return game[sort] ?? -Infinity
  if (game.wishlist == null || game.owners == null) return -Infinity
  const difference = game.wishlist - game.owners
  return sort === 'closest' ? -Math.abs(difference) : difference
}

export function StockOpportunities({ games, lib, requirement }: {
  games: Game[]; lib: LibraryApi; requirement: Requirement | null
}) {
  const [filters, setFilters] = useState(STOCK_FILTERS)
  const shown = useDeferredValue(filters)
  const [category, choose] = useState('')
  const [sort, setSort] = useState<StockSort>('ratio')
  const categories = useMemo(() => {
    const groups = new Map<string, Game[]>()
    for (const game of filterGames(games, shown)) {
      if (shown.maxDuration < STOCK_FILTERS.maxDuration && (!game.t || game.t > shown.maxDuration)) continue
      if (shown.maxComplexity < STOCK_FILTERS.maxComplexity && (!game.w || game.w > shown.maxComplexity)) continue
      if (hasMinRating(shown) && (game.r ?? 0) < shown.minRating) continue
      if (requirement && (!matchesGroup(game, requirement.players, requirement.recommended) ||
        !game.t || game.t > requirement.limit)) continue
      for (const name of new Set(game.c.length ? game.c : ['Sem categoria'])) {
        if (!groups.has(name)) groups.set(name, [])
        groups.get(name)!.push(game)
      }
    }
    return [...groups].sort(([a], [b]) => a.localeCompare(b))
  }, [games, requirement, shown])
  // composition of the collection vs the reference; with nothing chosen, start on the biggest gap
  const catRows = useMemo(() => categoryRows(games, lib.owned), [games, lib.owned])
  const candidates = useMemo(
    () => new Map(categories.map(([name, titles]) => [name, titles.filter((g) => !lib.ownedIds.has(g.id)).length])),
    [categories, lib.ownedIds],
  )
  const chosen = category || biggestGap(catRows) || ''
  const group = categories.find(([name]) => name === chosen) ?? null
  const rows = useMemo(() => [...(group?.[1] ?? [])].sort((a, b) =>
    sortScore(b, sort) - sortScore(a, sort) || a.n.localeCompare(b.n)
  ), [group, sort])
  // shared axis for the whole category (not just the page) so rows and pages compare; log, so it needs a positive start
  const max = rows.reduce((m, game) => Math.max(m, game.owners ?? 0, game.wishlist ?? 0), 1)
  const min = rows.reduce((m, game) => Math.min(m, ...[game.owners, game.wishlist].filter((v): v is number => !!v && v > 0)), max)
  const page = usePagination(rows, 12, JSON.stringify([group?.[0], requirement, sort, shown]))
  return <>
    <CategoryBars rows={catRows} candidates={candidates} selected={group?.[0] ?? chosen} onSelect={choose} />
    {/* the filters only narrow the candidates, so they sit right above that list, not above the bars */}
    <FilterBar catalogue title={`Filtrar os candidatos${chosen ? ` de ${chosen}` : ''}`} filters={filters} onChange={setFilters}/>
    {requirement && <p className="panel stock-filter">
      Grupo de <b>{requirement.players} {requirement.players === 1 ? 'jogador' : 'jogadores'}</b> · {requirement.limit >= 1440 ? 'qualquer duração' : `até ${requirement.limit} min`}
      {requirement.recommended && ' · jogos bons para esse grupo segundo o BGG'} · <a href="#colecao">voltar à cobertura</a> · <a href="#oportunidades">Limpar</a></p>}
    {!group && <section className="panel status">Nenhum candidato em “{chosen}” corresponde aos filtros e ao grupo escolhidos.</section>}
    {group && <section className="panel">
      <div className="panel-head"><div><h2>{group[0]} · candidatos</h2>
        <p className="sub">{fmtInt(rows.length)} títulos. Por jogo, quantas pessoas no BGG já o têm e quantas o querem (escala log).</p></div>
        <label className="select-label">Ordenar <select value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="ratio">Maior procura relativa (wishlist ÷ donos)</option>
          <option value="rating">Melhor nota BGG</option>
          <option value="wishlist">Mais pessoas com o jogo na wishlist</option>
          <option value="owners">Mais pessoas que já têm o jogo</option>
          <option value="closest">Menor diferença entre wishlist e proprietários</option>
          <option value="surplus">Maior vantagem da wishlist sobre proprietários</option>
        </select></label>
      </div>
      <StockDotPlot rows={page.rows} min={min} max={max} lib={lib} />
      <Pagination pager={page.pager}/>
    </section>}
  </>
}

const ROW = 44
const HEAD = 34
const RATING_W = 40 // room for "7,4" after the name

const fmtAxis = (t: number) => (t >= 1000 ? `${fmtInt(t / 1000)} mil` : fmtInt(t))

type StockRow = { g: Game; owned: boolean; status: string; excess: string | null }

/** Cleveland dot plot: per title, BGG owners (grey) vs wishlist (blue) on one shared axis. */
function StockDotPlot({ rows, min, max, lib }: { rows: Game[]; min: number; max: number; lib: LibraryApi }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)

  const data: StockRow[] = useMemo(
    () =>
      rows.map((g) => {
        const owned = lib.ownedIds.has(g.id)
        const shop = g.shop
        const copies = shop?.copies ?? 1
        const excess =
          owned && shop && shop.available > 0 && shop.requests.length === 2 && shop.uses.length === 2 &&
          shop.requests.every((n) => n === 0) && shop.uses.every((n) => n === 0)
            ? `Possível excesso de stock: ${shop.available} disponíveis, sem pedidos nem uso até ${shop.end}.`
            : null
        return { g, owned, status: owned ? `Na coleção · ${copies} ${copies === 1 ? 'exemplar' : 'exemplares'}` : 'Fora da coleção', excess }
      }),
    [rows, lib.ownedIds],
  )

  useEffect(() => {
    if (!width || !svgRef.current) return
    const height = HEAD + data.length * ROW
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const t = transition(svg, 400)
    const nameW = Math.round(width * 0.4)
    // log: owners and wishlists span orders of magnitude, so lesser-known games aren't squashed against zero
    const x = d3.scaleLog().domain([Math.max(1, min), Math.max(max, min * 10)]).nice().range([nameW + 8, width - 12]).clamp(true)
    // powers of ten only: 1, 10, 100, 1 mil… (1-2-5 steps crowd a narrow axis)
    const logTicks = x.ticks(6).filter((v) => Math.abs(Math.log10(v) - Math.round(Math.log10(v))) < 1e-9)
    const y = d3
      .scaleBand<number>()
      .domain(data.map((d) => d.g.id))
      .range([HEAD, height])

    // legend (left of the axis) and axis with gridlines through every row
    const legend = one(svg, 'g', 'dp-legend').attr('transform', `translate(0,${HEAD - 14})`)
    const items = [
      { cls: 'owners', label: 'Já têm o jogo' },
      { cls: 'wishlist', label: 'Na wishlist' },
    ]
    legend
      .selectAll<SVGGElement, (typeof items)[number]>('g')
      .data(items)
      .join((enter) => {
        const g = enter.append('g')
        g.append('circle').attr('r', 4.5).attr('cy', -4)
        g.append('text').attr('x', 9)
        return g
      })
      .attr('transform', (_, i) => `translate(${4 + i * 110},0)`)
      .call((g) => g.select('circle').attr('class', (d) => `dp-dot ${d.cls}`))
      .call((g) => g.select('text').text((d) => d.label))

    one(svg, 'g', 'axis dp-axis')
      .attr('transform', `translate(0,${HEAD - 8})`)
      .transition(t)
      .call(d3.axisTop(x).tickValues(logTicks).tickSize(0).tickPadding(4).tickFormat((v) => fmtAxis(+v)))
      .call((g) => g.select('.domain').remove())
    one(svg, 'g', 'dp-grid')
      .selectAll<SVGLineElement, number>('line')
      .data(logTicks)
      .join('line')
      .attr('y1', HEAD)
      .attr('y2', height)
      .transition(t)
      .attr('x1', (v) => x(v))
      .attr('x2', (v) => x(v))
    one(svg, 'text', 'dp-rating-head').attr('x', nameW - 6).attr('y', HEAD - 14).attr('text-anchor', 'end').text('Nota')
    one(svg, 'line', 'dp-rule').attr('x1', 0).attr('x2', width).attr('y1', HEAD).attr('y2', HEAD)

    const row = one(svg, 'g', 'dp-rows')
      .selectAll<SVGGElement, StockRow>('g.dp-row')
      .data(data, (d) => d.g.id)
      .join((enter) => {
        const g = enter
          .append('g')
          .attr('class', 'dp-row')
          .attr('transform', (d) => `translate(0,${y(d.g.id)})`)
          .style('opacity', 0)
        g.append('rect').attr('class', 'dp-row-bg')
        g.append('line').attr('class', 'dp-row-rule')
        g.append('a').attr('class', 'dp-name').append('text')
        g.append('text').attr('class', 'dp-rating').attr('text-anchor', 'end')
        g.append('text').attr('class', 'dp-status')
        g.append('line').attr('class', 'dp-line')
        g.append('circle').attr('class', 'dp-dot owners').attr('r', 5)
        g.append('circle').attr('class', 'dp-dot wishlist').attr('r', 5)
        return g
      })
    row.transition(t).style('opacity', 1).attr('transform', (d) => `translate(0,${y(d.g.id)})`)

    const mid = ROW / 2
    row.select('rect.dp-row-bg').attr('width', width).attr('height', ROW)
    row.select('line.dp-row-rule').attr('x2', width).attr('y1', ROW).attr('y2', ROW)
    row
      .select('a.dp-name')
      .attr('href', (d) => gameUrl(d.g))
      .select('text')
      .attr('y', mid - 3)
      .text((d) => clip(d.g.y ? `${d.g.n} (${d.g.y})` : d.g.n, nameW - RATING_W - 8, 7))
    // the BGG rating at the end of the name column: quality next to the demand on the right
    row
      .select('text.dp-rating')
      .attr('x', nameW - 6)
      .attr('y', mid - 3)
      .text((d) => (d.g.r ? fmtNum(d.g.r) : '—'))
    row
      .select('text.dp-status')
      .attr('y', mid + 13)
      .attr('class', (d) => `dp-status${d.excess ? ' warn' : ''}`)
      .text((d) => (d.excess ? `${d.status} · possível excesso de stock` : d.status))

    const xo = (d: StockRow) => x(d.g.owners || 1)
    const xw = (d: StockRow) => x(d.g.wishlist || 1)
    row
      .select('line.dp-line')
      .attr('y1', mid)
      .attr('y2', mid)
      .style('display', (d) => (d.g.owners != null && d.g.wishlist != null ? null : 'none'))
      .transition(t)
      .attr('x1', (d) => Math.min(xo(d), xw(d)))
      .attr('x2', (d) => Math.max(xo(d), xw(d)))
    row
      .select('circle.owners')
      .attr('cy', mid)
      .style('display', (d) => (d.g.owners != null ? null : 'none'))
      .transition(t)
      .attr('cx', xo)
    row
      .select('circle.wishlist')
      .attr('cy', mid)
      .style('display', (d) => (d.g.wishlist != null ? null : 'none'))
      .transition(t)
      .attr('cx', xw)

    const value = (v: number | null) => (v == null ? 'sem dados' : fmtInt(v))
    row
      .on('mousemove', (ev: MouseEvent, d) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${esc(d.g.n)}</div>
          <div class="tip-row"><span><i class="sw dp-sw owners"></i>Já têm o jogo</span><b>${value(d.g.owners)}</b></div>
          <div class="tip-row"><span><i class="sw dp-sw wishlist"></i>Na wishlist</span><b>${value(d.g.wishlist)}</b></div>
          ${demandRatio(d.g) != null ? `<div class="tip-row"><span>Desejos por dono</span><b>${demandRatio(d.g)!.toFixed(2).replace('.', ',')}</b></div>` : ''}
          ${d.excess ? `<div class="tip-sub accent">${esc(d.excess)}</div>` : ''}`,
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
  }, [width, data, min, max, wrapRef])

  return (
    <div className="chart-wrap" ref={wrapRef}>
      <svg ref={svgRef} className="chart dotplot-svg" role="img" aria-label="Proprietários e wishlist no BGG por título" />
      <div className="tooltip" ref={tipRef} />
    </div>
  )
}

