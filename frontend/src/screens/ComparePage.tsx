import * as d3 from 'd3'
import { useEffect, useMemo, useRef, useState } from 'react'
import { one, transition, useWidth } from '../chart'
import { bestCounts, fmtCounts, fmtKinds, fmtNum, gameUrl, PLAYER_COUNTS, type Game } from '../data'
import type { LibraryApi } from '../library'
import { Meter } from '../components/Meter'
import { compareUrl, MAX_SIMILARITY, similarGames, similarityPct } from '../similar'

const MAX_OTHERS = 3 // 4 cards side by side
/** The comparison lives in the URL: a reload keeps it and the back button undoes a change. */
const goTo = (hash: string) => {
  window.location.hash = hash
}
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

type Scale = { key: 't' | 'w' | 'minAge' | 'r'; label: string; max: number; fmt: (v: number) => string }

/** Side-by-side cards on equal scales; the reference game's value is repeated as an orange tick on every card. */
export function ComparePage({ games, lib, refId, withIds }: { games: Game[]; lib: LibraryApi; refId: number | null; withIds: number[] | null }) {
  const ref = useMemo(() => (refId != null ? (games.find((g) => g.id === refId) ?? null) : null), [games, refId])
  const byId = useMemo(() => new Map(games.map((g) => [g.id, g])), [games])
  // the games beside the reference: the URL's list once Carlos changed it, else the most similar ones
  const others = useMemo(() => {
    if (!ref) {
      return []
    }
    if (withIds) {
      return withIds.map((id) => byId.get(id)).filter((g): g is Game => !!g && g.id !== ref.id).slice(0, MAX_OTHERS)
    }
    return similarGames(ref, games, MAX_OTHERS).map((s) => s.other)
  }, [ref, games, withIds, byId])

  const go = (g: Game) => goTo(compareUrl(g))
  const setOthers = (list: Game[]) => ref && goTo(compareUrl(ref, list.map((g) => g.id)))

  if (!ref) {
    return (
      <section className="panel">
        <h2 className="panel-title">Escolha um jogo para comparar</h2>
        <p className="sub">Os jogos mais parecidos aparecem lado a lado, nas mesmas escalas.</p>
        <GamePicker games={games} placeholder="Nome do jogo, p.ex. Carcassonne" onPick={go} />
      </section>
    )
  }

  const cards = [ref, ...others]
  const maxT = Math.max(60, Math.ceil(Math.max(...cards.map((g) => g.t ?? 0)) / 30) * 30)
  const scales: Scale[] = [
    { key: 't', label: 'Duração', max: maxT, fmt: (v) => `${v} min` },
    { key: 'w', label: 'Complexidade', max: 5, fmt: (v) => `${fmtNum(v)} / 5` },
    { key: 'minAge', label: 'Idade', max: 18, fmt: (v) => `${v}+` },
    { key: 'r', label: 'Nota', max: 10, fmt: (v) => `${fmtNum(v)} / 10` },
  ]

  return (
    <section className="panel compare-page">
      <div className="panel-head">
        <h2 className="panel-title">Comparação lado a lado</h2>
        <span className="compare-count">
          {withIds && (
            <button type="button" className="btn btn-small btn-quiet" onClick={() => goTo(compareUrl(ref))}>
              Repor os mais parecidos
            </button>
          )}
        </span>
      </div>

      <div className="compare-tools">
        <label>
          <span>Jogo de referência</span>
          <GamePicker games={games} placeholder="Trocar jogo de referência" onPick={go} />
        </label>
      </div>

      <div className="compare-cards">
        {cards.map((g, i) => {
          const isRef = i === 0
          return (
            <div key={g.id} className={`compare-card${isRef ? ' is-ref' : ''}`}>
              <span className="kicker">{isRef ? 'Jogo de referência' : `Semelhança ${similarityPct(ref, g)}%`}</span>
              {/* the title's link covers the whole card (::after), so the card still opens the game's page */}
              <h3>
                <a className="card-link" href={gameUrl(g)}>
                  {g.n}
                </a>
              </h3>
              {!isRef && (
                <button
                  type="button"
                  className="card-remove"
                  aria-label={`Tirar ${g.n} da comparação`}
                  title="Tirar da comparação"
                  onClick={() => setOthers(others.filter((o) => o.id !== g.id))}
                >
                  ×
                </button>
              )}
              {/* always one line, even when empty, so the bars line up across cards */}
              <p className="compare-card-kind" title={fmtKinds(g) || undefined}>
                {fmtKinds(g) || 'Sem tipo no BGG'}
              </p>
              <p className="compare-card-sub">
                {g.y ?? ''}
                {lib.ownedIds.has(g.id) && <span className="status-pill on small">Na coleção</span>}
              </p>

              <CardChart game={g} refGame={ref} isRef={isRef} scales={scales} />
            </div>
          )
        })}
        {others.length < MAX_OTHERS && (
          <AddCard games={games} refGame={ref} exclude={cards} ownedIds={lib.ownedIds} onAdd={(g) => setOthers([...others, g])} />
        )}
      </div>
      <p className="note">A marca laranja indica o valor de {ref.n}, repetido em cada cartão para comparação direta.</p>
    </section>
  )
}

const ADD_LIST = 30

/**
 * An empty slot: opens a list of the games most similar to the reference (with their score), or, typing a name,
 * any game in the dataset (best known first, each with its score against the reference).
 */
function AddCard({ games, refGame, exclude, ownedIds, onAdd }: {
  games: Game[]
  refGame: Game
  exclude: Game[]
  ownedIds: Set<number>
  onAdd: (g: Game) => void
}) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const shown = useMemo(() => new Set(exclude.map((g) => g.id)), [exclude])
  const list = useMemo(() => {
    const t = norm(q.trim())
    if (t.length >= 2) {
      return games
        .filter((g) => !shown.has(g.id) && norm(g.n).includes(t))
        .sort((a, b) => b.v - a.v)
        .slice(0, ADD_LIST)
        .map((g) => ({ g, pct: similarityPct(refGame, g) }))
    }
    return similarGames(refGame, games, ADD_LIST + shown.size)
      .filter((s) => !shown.has(s.other.id))
      .slice(0, ADD_LIST)
      .map((s) => ({ g: s.other, pct: Math.round((100 * s.score) / MAX_SIMILARITY) }))
  }, [games, refGame, q, shown])

  if (!open) {
    return (
    <button type="button" className="compare-card add-card" onClick={() => setOpen(true)}>
      <span className="add-plus">+</span>
      Adicionar jogo
    </button>
  )
  }
  return (
    <div className="compare-card add-card is-open">
      <div className="add-head">
        <span className="kicker">Adicionar jogo</span>
        <button type="button" className="card-remove" aria-label="Fechar" onClick={() => setOpen(false)}>
          ×
        </button>
      </div>
      <input
        className="text-input"
        type="search"
        autoFocus
        placeholder="Procurar qualquer jogo"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      />
      <p className="add-hint">
        {q.trim().length >= 2 ? 'Resultados da pesquisa · semelhança com ' : 'Mais parecidos com '}
        {refGame.n} · <i className="owned-dot" /> na coleção
      </p>
      <ul className="add-list" role="listbox" aria-label="Jogos para adicionar">
        {list.map(({ g, pct }) => (
          <li key={g.id} role="option" aria-selected={false}>
            <button type="button" onClick={() => onAdd(g)}>
              <span className="add-name" title={[g.n, fmtKinds(g), ownedIds.has(g.id) && 'na coleção'].filter(Boolean).join(' · ')}>
                <span className="add-title">
                  {/* orange dot: already on the shelf */}
                  {ownedIds.has(g.id) && <i className="owned-dot" aria-label="Na coleção" />}
                  {g.n} {g.y ? <span className="muted">({g.y})</span> : null}
                </span>
                {fmtKinds(g) && <span className="add-kind">{fmtKinds(g)}</span>}
              </span>
              <span className="add-score" title="Semelhança com o jogo de referência">
                <Meter className="add-bar" value={pct} max={100} height={4} />
                {pct}%
              </span>
            </button>
          </li>
        ))}
        {!list.length && <li className="muted add-empty">Nenhum jogo encontrado.</li>}
      </ul>
    </div>
  )
}

/** Search the whole catalogue by name; suggestions sorted by number of votes. */
function GamePicker({ games, onPick, placeholder }: { games: Game[]; onPick: (g: Game) => void; placeholder: string }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const matches = useMemo(() => {
    const t = norm(q.trim())
    if (t.length < 2) {
      return []
    }
    return games
      .filter((g) => norm(g.n).includes(t))
      .sort((a, b) => b.v - a.v)
      .slice(0, 8)
  }, [games, q])

  const pick = (g: Game) => {
    setQ('')
    setOpen(false)
    onPick(g)
  }

  return (
    <div className="picker-box">
      <input
        className="text-input"
        type="search"
        placeholder={placeholder}
        value={q}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => e.key === 'Enter' && matches[0] && pick(matches[0])}
      />
      {open && matches.length > 0 && (
        <ul className="picker-menu" role="listbox">
          {matches.map((g) => (
            <li key={g.id} role="option" aria-selected={false} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(g)}>
              {g.n} {g.y ? <span className="muted">({g.y})</span> : null}
              {fmtKinds(g) && <span className="row-kind">{fmtKinds(g)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const METRIC_H = 40
const PLAYERS_H = 58
const TRACK = 8

/** One card's bars, drawn with D3: equal scales on every card, the reference value as an orange tick. */
function CardChart({ game, refGame, isRef, scales }: { game: Game; refGame: Game; isRef: boolean; scales: Scale[] }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!width || !svgRef.current) {
      return
    }
    const height = scales.length * METRIC_H + PLAYERS_H
    const svg = d3.select(svgRef.current).attr('width', width).attr('height', height)
    const t = transition(svg, 450)

    // metric bars
    const row = svg
      .selectAll<SVGGElement, Scale>('g.cmp-row')
        .data(scales, (s) => s.key)
        .join((enter) => {
          const g = enter.append('g').attr('class', 'cmp-row')
          g.append('text').attr('class', 'cmp-name').attr('y', 12)
          g.append('text').attr('class', 'cmp-value').attr('y', 12).attr('text-anchor', 'end')
          g.append('rect').attr('class', 'cmp-bg').attr('y', 20).attr('height', TRACK).attr('rx', TRACK / 2)
          g.append('rect').attr('class', 'cmp-bar').attr('y', 20).attr('height', TRACK).attr('rx', TRACK / 2).attr('width', 0)
          g.append('line').attr('class', 'cmp-tick').attr('y1', 15).attr('y2', 20 + TRACK + 5)
          return g
        })
          .attr('transform', (_, i) => `translate(0,${i * METRIC_H})`)
    const x = (s: Scale) => d3.scaleLinear().domain([0, s.max]).range([0, width]).clamp(true)
    row.select('text.cmp-name').text((s) => s.label)
    row
      .select('text.cmp-value')
        .attr('x', width)
        .text((s) => (game[s.key] ? s.fmt(game[s.key]!) : '—'))
    row.select('rect.cmp-bg').attr('width', width)
    row
      .select('rect.cmp-bar')
        .classed('is-ref', isRef)
        .transition(t)
        .attr('width', (s) => x(s)(game[s.key] ?? 0))
    row
      .select('line.cmp-tick')
        .style('display', (s) => (isRef || !refGame[s.key] ? 'none' : ''))
        .transition(t)
        .attr('x1', (s) => x(s)(refGame[s.key] ?? 0))
        .attr('x2', (s) => x(s)(refGame[s.key] ?? 0))

    // ideal player counts: markers on a 1–8+ track (band per count)
    const p = one(svg, 'g', 'cmp-players').attr('transform', `translate(0,${scales.length * METRIC_H + 8})`)
    const px = d3.scaleBand<number>().domain(PLAYER_COUNTS).range([0, width])
    const best = bestCounts(game)
    one(p, 'text', 'cmp-ideal').attr('y', 12).text(`Ideal: ${fmtCounts(best)} jogadores`)
    one(p, 'rect', 'cmp-bg').attr('y', 28).attr('height', 4).attr('rx', 2).attr('width', width)
    p.selectAll<SVGRectElement, number>('rect.cmp-pill')
      .data(best, (c) => c as number)
      .join('rect')
        .attr('class', `cmp-pill${isRef ? ' is-ref' : ''}`)
        .attr('y', 21)
        .attr('width', 9)
        .attr('height', 18)
        .attr('rx', 4)
        .attr('x', (c) => px(c)! + px.bandwidth() / 2 - 4.5)
    p.selectAll<SVGLineElement, number>('line.cmp-tick')
      .data(isRef ? [] : bestCounts(refGame), (c) => c as number)
      .join('line')
        .attr('class', 'cmp-tick')
        .attr('y1', 21)
        .attr('y2', 39)
        .attr('x1', (c) => px(c)! + px.bandwidth() / 2)
        .attr('x2', (c) => px(c)! + px.bandwidth() / 2)
    one(p, 'text', 'cmp-axis cmp-axis-min').attr('x', 0).attr('y', PLAYERS_H - 10).text('1')
    one(p, 'text', 'cmp-axis cmp-axis-max').attr('x', width).attr('y', PLAYERS_H - 10).attr('text-anchor', 'end').text('8+')
  }, [width, game, refGame, isRef, scales])

  return (
    <div ref={wrapRef} className="cmp-chart">
      <svg ref={svgRef} role="img" aria-label={`Duração, complexidade, idade, nota e jogadores ideais de ${game.n}`} />
    </div>
  )
}

