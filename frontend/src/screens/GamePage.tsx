import { useEffect, useMemo, useState } from 'react'
import { GameRadar } from '../components/GameRadar'
import { bggUrl, fmtInt, fmtNum, fmtPlayers, gameUrl, type Game } from '../data'

function Cover({ game }: { game: Game }) {
  const [cover, setCover] = useState(game.thumbnail)
  useEffect(() => {
    if (!game.picture) return
    const controller = new AbortController()
    fetch(`/bgg-cover/${game.picture}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return
        const url = (await response.json()).images?.medium?.url
        if (!controller.signal.aborted && typeof url === 'string' && url.startsWith('https://cf.geekdo-images.com/')) setCover(url)
      })
      .catch(() => { /* Keep the catalogue thumbnail if the image service is offline. */ })
    return () => controller.abort()
  }, [game.picture])

  return <div className="game-cover">{cover
    ? <img src={cover} alt={`Capa de ${game.n}`} onError={() => setCover(cover === game.thumbnail ? null : game.thumbnail)}/>
    : <span>Capa indisponível</span>}</div>
}

function tagSimilarity(tags: Set<string>, other: string[]) {
  const common = other.filter(tag => tags.has(tag)).length
  return common / (tags.size + other.length - common || 1)
}

function similarGames(game: Game, catalogue: Game[]) {
  const mechanics = new Set(game.mechanics)
  const categories = new Set(game.c)
  return catalogue.filter(other => other.id !== game.id).map(other => {
    const sharedMechanics = tagSimilarity(mechanics, other.mechanics ?? [])
    const sharedCategories = tagSimilarity(categories, other.c)
    const duration = game.t && other.t ? Math.min(game.t, other.t) / Math.max(game.t, other.t) : 0
    const weight = game.w && other.w ? 1 - Math.abs(game.w - other.w) / 4 : 0
    const players = game.p0 && game.p1 && other.p0 && other.p1
      ? Math.max(0, Math.min(game.p1, other.p1) - Math.max(game.p0, other.p0) + 1) /
        (Math.max(game.p1, other.p1) - Math.min(game.p0, other.p0) + 1) : 0
    const score = 4 * sharedMechanics + 3 * sharedCategories + duration + players + weight
    return { other, score }
  }).sort((a, b) => b.score - a.score || a.other.id - b.other.id).slice(0, 5)
}

function StatBar({ label, value, max, display }: {
  label: string; value: number | null; max: number; display?: string
}) {
  return <div className="game-stat">
    <div><span>{label}</span><strong>{value == null ? 'Sem dados' : display ?? fmtInt(value)}</strong></div>
    <div className="game-stat-track" aria-hidden="true">
      {value != null && <i style={{ width: `${100 * value / max}%` }}/>}
    </div>
  </div>
}

export function GamePage({ game, games }: { game: Game; games: Game[] }) {
  const similar = useMemo(() => similarGames(game, games), [game, games])
  const people = Math.max(1, game.v, game.owners ?? 0, game.wishlist ?? 0)
  return <>
    <section className="panel game-overview">
      <Cover game={game}/>
      <div><h2>Ficha do jogo</h2>
        <dl className="game-facts">
          <div><dt>Jogadores</dt><dd>{game.p0 && game.p1 ? fmtPlayers(game) : 'Sem dados'}</dd></div>
          <div><dt>Duração</dt><dd>{game.t ? `${game.t} min` : 'Sem dados'}</dd></div>
          <div><dt>Categorias</dt><dd>{game.c.join(' · ') || 'Sem dados'}</dd></div>
          {!!game.mechanics?.length && <div><dt>Mecânicas</dt><dd>{game.mechanics.join(' · ')}</dd></div>}
        </dl>
        <a href={bggUrl(game)} target="_blank" rel="noreferrer">Ver no BoardGameGeek ↗</a>
      </div>
    </section>
    <GameRadar game={game}/>
    <section className="panel game-bars">
      <div><h2>Avaliação</h2>
        <StatBar label="Nota no BGG" value={game.r} max={10} display={game.r != null ? `${fmtNum(game.r)} / 10` : undefined}/>
        <StatBar label="Complexidade" value={game.w} max={5} display={game.w != null ? `${fmtNum(game.w)} / 5` : undefined}/>
      </div>
      <div><h2>Comunidade BGG</h2>
        <StatBar label="Proprietários" value={game.owners ?? null} max={people}/>
        <StatBar label="Na wishlist" value={game.wishlist ?? null} max={people}/>
        <StatBar label="Votos" value={game.v} max={people}/>
      </div>
    </section>
    <section className="panel"><h2>Top 5 jogos parecidos</h2>
      <p className="sub">Por mecânicas e categorias em comum, duração, jogadores e complexidade.</p>
      <ol className="similar-games">{similar.map(({ other }) => {
        const shared = [...(other.mechanics ?? []).filter(tag => game.mechanics?.includes(tag)),
          ...other.c.filter(tag => game.c.includes(tag))]
        return <li key={other.id}><a href={gameUrl(other)}>{other.n}</a>
          <small>{[shared.slice(0, 3).join(' · '), other.t && `${other.t} min`,
            other.p0 && other.p1 && `${fmtPlayers(other)} jogadores`].filter(Boolean).join(' · ')}</small>
        </li>
      })}</ol>
    </section>
  </>
}
