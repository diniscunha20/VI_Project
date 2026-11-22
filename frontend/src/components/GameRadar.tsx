import { fmtNum, type Game } from '../data'

const languageLevels = ['No', 'Some', 'Moderate', 'Extensive', 'Unplayable']
const languageLabels = ['Nenhuma', 'Baixa', 'Moderada', 'Elevada', 'Essencial']
const groupLabels = ['Desaconselhado', 'Recomendado', 'Ideal']

function groupRating(game: Game, players: number) {
  const vote = game.exactPoll?.[players - 1] ?? game.b?.[players - 1]
  return vote == null ? null : { fraction: vote / 2, label: groupLabels[vote] }
}

const axes = [
  { label: 'Complexidade', read: (g: Game) => g.w ? { fraction: (g.w - 1) / 4, label: `${fmtNum(g.w, 2)} / 5` } : null },
  { label: 'Nota BGG', read: (g: Game) => g.r ? { fraction: (g.r - 1) / 9, label: `${fmtNum(g.r, 2)} / 10` } : null },
  { label: 'Idioma', read: (g: Game) => {
    const level = languageLevels.indexOf(g.languageDependence ?? '')
    return level < 0 ? null : { fraction: level / 4, label: languageLabels[level] }
  } },
  { label: 'A solo', read: (g: Game) => groupRating(g, 1) },
  { label: 'A dois', read: (g: Game) => groupRating(g, 2) },
  { label: 'A quatro', read: (g: Game) => groupRating(g, 4) },
]

function point(index: number, radius: number) {
  const angle = index * 2 * Math.PI / axes.length - Math.PI / 2
  return { x: 240 + radius * Math.cos(angle), y: 172 + radius * Math.sin(angle) }
}

function ring(radius: number) {
  return axes.map((_, i) => {
    const { x, y } = point(i, radius)
    return `${x},${y}`
  }).join(' ')
}

export function GameRadar({ game }: { game: Game }) {
  const values = axes.map(({ read }, i) => {
    const rating = read(game)
    return rating && { ...rating, ...point(i, 116 * rating.fraction) }
  })

  return <section className="panel">
    <h2>Perfil do jogo</h2>
    <p className="sub">Avaliações da comunidade BGG. Mais longe do centro indica maior complexidade, nota ou dependência do idioma. Nos eixos de grupo, a escala vai de desaconselhado a recomendado e ideal.</p>
    <svg className="game-radar" viewBox="0 0 480 350" role="img" aria-label={`Perfil de ${game.n}`}>
      <desc>{axes.map((axis, i) => {
        const v = values[i]
        return `${axis.label}: ${v ? v.label : 'sem dados'}`
      }).join('. ')}</desc>
      {[0.25, 0.5, 0.75, 1].map(f => <polygon key={f} points={ring(116 * f)} className="radar-guide"/>)}
      {axes.map(({ label }, i) => {
        const { x, y } = point(i, 116)
        return <line key={label} x1="240" y1="172" x2={x} y2={y} className="radar-guide"/>
      })}
      {values.every(v => v != null) && <polygon points={values.map(v => `${v.x},${v.y}`).join(' ')} className="radar-area"/>}
      {axes.map((axis, i) => {
        const v = values[i]
        const next = values[(i + 1) % values.length]
        const label = point(i, 138)
        return <g key={axis.label}>
          {v && next && <line x1={v.x} y1={v.y} x2={next.x} y2={next.y} className="radar-edge"/>}
          {v && <circle cx={v.x} cy={v.y} r="4" fill="var(--accent)"><title>{axis.label} · {v.label}</title></circle>}
          <text x={label.x} y={label.y} textAnchor={Math.abs(label.x - 240) < 1 ? 'middle' : label.x < 240 ? 'end' : 'start'}>
            {axis.label}<tspan x={label.x} dy="17" className="radar-value">{v ? v.label : 'Sem dados'}</tspan>
          </text>
        </g>
      })}
    </svg>
  </section>
}
