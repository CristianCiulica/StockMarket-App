import { useState } from 'react'
import forecasts from './forecast-demo.json'
import { dateLabel, money, percent, trend } from './market'

const horizons = [['short', '2 ore'], ['medium', '1 ședință'], ['long', '1 săptămână']]
const score = value => value == null ? '—' : percent(value).replace(/^\+/, '')

export default function Predictions() {
  const [horizon, choose] = useState('medium')
  const [exposure, setExposure] = useState(1)
  const [capital, setCapital] = useState('10000')
  const data = forecasts[horizon]
  const valid = Number(capital) > 0 && Number(capital) <= 1_000_000

  return <div className="stack">
    <header className="tight"><h1>Predicții AI</h1><p className="muted">Compară estimările pe Apple (AAPL) folosind o referință istorică.</p></header>
    <section className="group" aria-label="Setările predicției">
      <div className="segments prediction-period" role="group" aria-label="Intervalul predicției">
        {horizons.map(([key, label]) => <button key={key} type="button" aria-pressed={key === horizon} onClick={() => choose(key)}>{label}</button>)}
      </div>
      <p className="muted small">{dateLabel(data.entryAt)} → {dateLabel(data.targetAt)} · New York</p>
      <div className="card group">
        <p>Preț de referință <b className="numeric">{money(Math.round(data.entryPrice * 100))}</b></p>
        <div className="market-controls">
          <label>Capital virtual (USD)<input className="control numeric" type="number" min="1" max="1000000" step="1" value={capital}
            onChange={event => setCapital(event.target.value)} aria-invalid={!valid} /></label>
          <label>Expunere<select className="control" value={exposure} onChange={event => setExposure(Number(event.target.value))}>
            <option value="1">Standard · 1×</option><option value="2">Agresiv · 2×</option>
          </select></label>
        </div>
        {!valid && <p role="status">Introdu o sumă între 1 și 1.000.000 USD.</p>}
      </div>
    </section>
    <section className="group" aria-labelledby="estimates-title">
      <h2 id="estimates-title">Estimările modelelor</h2>
      <div className="forecast-grid">
        {data.estimates.map(row => {
          const direction = row.historicalDirection
          return <article className="card group" key={row.model}>
            <div className="tight"><h2>{row.model}</h2><b className={'price numeric ' + trend(row.expectedReturnPct)}>{percent(row.expectedReturnPct / 100)}</b></div>
            <ul className="rows numeric">
              <li className="row"><span>Preț estimat</span><b>{money(Math.round(row.estimatedExitPrice * 100))}</b></li>
              <li className="row"><span>Rezultat estimat</span><b className={trend(row.expectedReturnPct)}>{valid ? money(Math.round(Number(capital) * exposure * row.expectedReturnPct)) : '—'}</b></li>
              <li className="row"><span>Eroare istorică</span><span>{row.historicalMaePp.toLocaleString('ro', { maximumFractionDigits: 3 })} pp</span></li>
            </ul>
            {direction && <details>
              <summary>Evaluarea direcției</summary>
              <p className="small muted">{direction.n} exemple. Clasa pozitivă înseamnă creștere.</p>
              <dl className="metric-list numeric">{Object.entries({
                'Acuratețe': direction.accuracy, 'Precizie': direction.precision, 'Sensibilitate': direction.recall,
                'Specificitate': direction.specificity, 'Scor F1': direction.f1,
              }).map(([label, value]) => <div key={label} className="row"><dt>{label}</dt><dd>{score(value)}</dd></div>)}</dl>
            </details>}
          </article>
        })}
      </div>
    </section>
  </div>
}
