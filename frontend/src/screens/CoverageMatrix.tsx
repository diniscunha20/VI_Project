import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { esc, hideTip, keyButton, one, showTip, useWidth } from '../chart'
import { fmtGames, fmtGroup, fmtInt, fmtNum, fmtPlayerCount, fmtPlayers, gameUrl, PLAYER_COUNTS, pollLevel, type Game } from '../data'

/** Columns: "up to N minutes", cumulative, so a cell answers "a group of c with N minutes: how many good games?" */
const LIMITS = [30, 45, 60, 90, 120, 180, Infinity]
const limitLabel = (m: number) => (m === Infinity ? 'qualquer' : `≤ ${m}`)
const GAP_BELOW = 2 // fewer good games than this = a gap
const CELL_H = 30
const M = { top: 34, right: 4, bottom: 8, left: 92 }
// sequential blue, the same hue as the BGG poll's "melhor"
const LO = '#e3ecf5'
const HI = '#1f4e79'

type Level = 'good' | 'best'
type Cell = { c: number; li: number; limit: number; games: Game[] }

/**
 * Coverage of the collection: player count × time available. Each cell counts the owned games BGG voters call
 * best (or best/recommended) at that player count that fit in that time. An orange outline marks a gap.
 */
export function CoverageMatrix({ owned }: { owned: Game[] }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)
  const tipRef = useRef<HTMLDivElement>(null)
  // "só melhor" by default: it shows the collection's shape (solo and big-group gaps); "recomendado" is looser
  const [level, setLevel] = useState<Level>('best')
  const [picked, setPicked] = useState<{ c: number; li: number } | null>(null)

  const cells: Cell[] = useMemo(() => {
    const min = level === 'best' ? 2 : 1
    return PLAYER_COUNTS.flatMap((c) =>
      LIMITS.map((limit, li) => ({
        c,
        li,
        limit,
        games: owned
          .filter((g) => (pollLevel(g, c) ?? -1) >= min && (limit === Infinity || (!!g.t && g.t <= limit)))
          // best at this count first, then rating
            .sort((a, b) => (pollLevel(b, c) ?? 0) - (pollLevel(a, c) ?? 0) || (b.r ?? 0) - (a.r ?? 0)),
      })),
    )
  }, [owned, level])
  const sel = picked ? cells.find((d) => d.c === picked.c && d.li === picked.li) ?? null : null

  useEffect(() => {
    if (!width || !svgRef.current) {
      return
    }
    const height = M.top + PLAYER_COUNTS.length * CELL_H + M.bottom
    const svg = d3.select(svgRef.current).attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)
    const x = d3.scaleBand<number>().domain(d3.range(LIMITS.length)).range([M.left, width - M.right]).paddingInner(0.06)
    const y = d3.scaleBand<number>().domain(PLAYER_COUNTS).range([M.top, height - M.bottom]).paddingInner(0.1)
    const max = Math.max(GAP_BELOW, d3.max(cells, (d) => d.games.length) ?? 0)
    const shade = d3.scaleLinear<string>().domain([0, max]).range([LO, HI]).interpolate(d3.interpolateLab)

    // column and row labels
    one(svg, 'text', 'cov-axis-title').attr('x', M.left).attr('y', 12).text('tempo disponível (min)')
    svg
      .selectAll<SVGTextElement, number>('text.cov-col')
        .data(d3.range(LIMITS.length))
        .join('text')
          .attr('class', 'cov-col')
          .attr('x', (i) => x(i)! + x.bandwidth() / 2)
          .attr('y', M.top - 8)
          .attr('text-anchor', 'middle')
          .text((i) => limitLabel(LIMITS[i]))
    svg
      .selectAll<SVGTextElement, number>('text.cov-row')
        .data(PLAYER_COUNTS)
        .join('text')
          .attr('class', 'cov-row')
          .attr('x', M.left - 10)
          .attr('y', (c) => y(c)! + y.bandwidth() / 2 + 4)
          .attr('text-anchor', 'end')
          .text((c) => `${fmtPlayerCount(c)} ${c === 1 ? 'jogador' : 'jogadores'}`)

    const cell = svg
      .selectAll<SVGGElement, Cell>('g.cov-cell')
        .data(cells, (d) => `${d.c}-${d.li}`)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'cov-cell')
          g.append('rect').attr('class', 'cov-fill')
          g.append('text').attr('text-anchor', 'middle')
          return g
        })
          .attr('transform', (d) => `translate(${x(d.li)},${y(d.c)})`)
      // "qualquer" is the total, not a time slot: never flagged as a gap
        .classed('gap', (d) => d.limit !== Infinity && d.games.length < GAP_BELOW)
        .classed('is-picked', (d) => !!picked && d.c === picked.c && d.li === picked.li)
    cell
      .select('rect.cov-fill')
        .attr('width', x.bandwidth())
        .attr('height', y.bandwidth())
        .attr('rx', 3)
        .attr('fill', (d) => shade(d.games.length))
    cell
      .select('text')
        .attr('x', x.bandwidth() / 2)
        .attr('y', y.bandwidth() / 2 + 4)
        .attr('class', (d) => (d.games.length > max * 0.55 ? 'on-dark' : ''))
        .text((d) => fmtInt(d.games.length))
    cell
      .on('mousemove', (ev: MouseEvent, d) =>
        showTip(
          tipRef.current!,
          wrapRef.current!,
          ev,
          `<div class="tip-title">${fmtGroup(d.c)} · ${d.limit === Infinity ? 'qualquer duração' : `até ${d.limit} min`}</div>` +
            `<div class="tip-row"><span>Jogos ${level === 'best' ? 'melhores' : 'bons'} na coleção</span><b>${fmtInt(d.games.length)}</b></div>` +
            (d.limit !== Infinity && d.games.length < GAP_BELOW ? '<div class="tip-sub accent">Falha: poucos jogos para este grupo</div>' : '') +
            d.games
              .slice(0, 4)
              .map((g) => `<div class="tip-row"><span>${esc(g.n)}</span><b>${g.t ?? '—'} min</b></div>`)
              .join('') +
            '<div class="tip-sub">Clique para ver a lista</div>',
        ),
      )
      .on('mouseleave', () => hideTip(tipRef.current))
      .on('click', (_, d) => setPicked((p) => (p && p.c === d.c && p.li === d.li ? null : { c: d.c, li: d.li })))
    keyButton(
      cell,
      (d) => `${fmtGroup(d.c)}, ${d.limit === Infinity ? 'qualquer duração' : `até ${d.limit} min`}: ${fmtGames(d.games.length)}`,
      (d) => setPicked((p) => (p && p.c === d.c && p.li === d.li ? null : { c: d.c, li: d.li })),
    )
  }, [width, cells, picked, level, wrapRef])

  return (
    <section className="panel chart-panel coverage">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Cobertura da coleção</h2>
          <p className="sub">
            Para um grupo de N jogadores com X minutos, quantos jogos da coleção são {level === 'best' ? 'os melhores' : 'bons'} segundo
            a votação do BGG?
          </p>
          <p className="sub">As colunas são acumuladas.</p>
        </div>
        <div className="segmented" role="group" aria-label="Que votação contar">
          <button aria-pressed={level === 'best'} className={level === 'best' ? 'on' : ''} onClick={() => setLevel('best')}>
            Só melhor
          </button>
          <button aria-pressed={level === 'good'} className={level === 'good' ? 'on' : ''} onClick={() => setLevel('good')}>
            Melhor ou recomendado
          </button>
        </div>
      </div>
      <div className="coverage-body">
        <div className="chart-wrap" ref={wrapRef}>
          <svg ref={svgRef} className="chart coverage-svg" role="img" aria-label="Cobertura da coleção por número de jogadores e tempo disponível" />
          <div className="tooltip" ref={tipRef} />
        </div>
        <CellDetails cell={sel} level={level} onClose={() => setPicked(null)} />
      </div>
      <div className="legend">
        <span>
          <i className="sw sw-cover" /> nº de jogos (mais escuro = mais)
        </span>
        <span>
          <i className="sw sw-gap" /> falha: menos de {GAP_BELOW}
        </span>      </div>
    </section>
  )
}

/** The games behind the clicked cell. */
function CellDetails({ cell, level, onClose }: { cell: Cell | null; level: Level; onClose: () => void }) {
  if (!cell) {
    return (
    <aside className="coverage-detail empty">
      <p className="sub">Clique numa célula para ver os jogos que servem esse grupo.</p>
    </aside>
  )
  }
  return (
    <aside className="coverage-detail">
      <div className="panel-head">
        <h3>
          {fmtGroup(cell.c)} · {cell.limit === Infinity ? 'qualquer duração' : `até ${cell.limit} min`}
        </h3>
        <button className="btn btn-small btn-quiet" onClick={onClose}>
          Fechar
        </button>
      </div>
      {cell.games.length ? (
        <ul className="coverage-games">
          {/* every game, scrolling inside the panel (it keeps the matrix's height) */}
          {cell.games.map((g) => (
            <li key={g.id}>
              <i className={`sw lv-${pollLevel(g, cell.c)}`} title={pollLevel(g, cell.c) === 2 ? 'melhor' : 'recomendado'} />
              <a href={gameUrl(g)}>{g.n}</a>
              <span className="muted">
                {fmtPlayers(g)} · {g.t ?? '—'} min · {g.r ? fmtNum(g.r) : '—'}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="sub">Nenhum jogo {level === 'best' ? 'ótimo' : 'bom'} para este grupo na coleção.</p>
      )}
    </aside>
  )
}
