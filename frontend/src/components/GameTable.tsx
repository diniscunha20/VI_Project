import { bggUrl, fitsNight, fmtNum, type Filters, type Game } from '../data'

export function GameTable({ games, filters }: { games: Game[]; filters: Filters }) {
  return (
    <table className="games">
      <thead>
        <tr>
          <th>Jogo</th>
          <th>Jogadores</th>
          <th className="num">Duração</th>
          <th className="num">Complexidade</th>
          <th className="num">Nota</th>
        </tr>
      </thead>
      <tbody>
        {games.map((g) => (
          <tr key={g.id} className={fitsNight(g, filters) ? 'fits' : ''}>
            <td>
              <a href={bggUrl(g)} target="_blank" rel="noreferrer">
                {g.n}
              </a>
              {g.y ? <span className="muted"> ({g.y})</span> : null}
            </td>
            <td>{g.p0 === g.p1 ? g.p0 : `${g.p0}–${g.p1}`}</td>
            <td className="num">{g.t} min</td>
            <td className="num">{g.w ? fmtNum(g.w) : '—'}</td>
            <td className="num">
              <b>{g.r ? fmtNum(g.r) : '—'}</b>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
