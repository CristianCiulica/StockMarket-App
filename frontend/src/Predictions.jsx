import { Fragment, useRef, useState } from 'react'
import PageHeader from './PageHeader'
import StockLogo from './features/StockLogo'
import forecasts from './forecast-demo.json'
import { dateLabel, money, percent, signedMoney, trend } from './market'

const horizons = [['short', '2 hours'], ['medium', '1 session'], ['long', '1 week']]
const columns = [
  ['model', 'Model'],
  ['expectedReturnPct', 'Return'],
  ['estimatedExitPrice', 'Exit price'],
  ['pnl', 'Demo P&L'],
]
const score = value => value == null ? '—' : percent(value).replace(/^\+/, '')

const icons = {
  info: 'M12 10v6m-2 0h4m-2-9h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  calendar: 'M7 3v4m10-4v4M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  capital: 'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0m0 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  exposure: 'M3 5h10m4 0h4M3 12h4m4 0h10M3 19h12m4 0h2M13 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0m8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  chevron: 'm6 9 6 6 6-6',
  sort: 'm8 9 4-4 4 4m-8 6 4 4 4-4',
  ascending: 'm8 14 4-4 4 4',
  descending: 'm8 10 4 4 4-4',
}

function ForecastIcon({ name, size = 20 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>
}

function ModelMetrics({ row }) {
  const direction = row.historicalDirection
  return <>
    <p className="muted small">{direction ? direction.n + ' historical forecasts · ' : ''}Mean absolute error {row.historicalMaePp.toLocaleString('en-US', { maximumFractionDigits: 3 })} pp.</p>
    {direction && <dl className="forecast-metrics numeric">{Object.entries({
      Accuracy: direction.accuracy, Precision: direction.precision, Recall: direction.recall,
      Specificity: direction.specificity, 'F1 score': direction.f1,
    }).map(([label, value]) => <div key={label}><dt className="muted small">{label}</dt><dd>{score(value)}</dd></div>)}</dl>}
  </>
}

export default function Predictions() {
  const [horizon, choose] = useState('medium')
  const [exposure, setExposure] = useState(1)
  const [capital, setCapital] = useState('10000')
  const [sort, setSort] = useState(null)
  const [expanded, setExpanded] = useState({})
  const info = useRef(null)
  const data = forecasts[horizon]
  const valid = Number(capital) >= 1 && Number(capital) <= 1_000_000
  const rows = data.estimates.map(row => ({
    ...row,
    pnl: Math.round(Number(capital) * exposure * row.expectedReturnPct),
  }))

  if (sort) {
    rows.sort((a, b) => sort.direction * (sort.key === 'model'
      ? a.model.localeCompare(b.model)
      : a[sort.key] - b[sort.key]))
  }

  return <div className="page forecast-page">
    <PageHeader title="AI Forecasts" description={<><StockLogo symbol={data.symbol} /> Apple ({data.symbol}) · Historical demo</>}>
      <button className="icon-action" type="button" aria-label="About forecasts" aria-haspopup="dialog"
        onClick={() => info.current.showModal()}><ForecastIcon name="info" size={24} /></button>
    </PageHeader>

    <dialog className="app-dialog forecast-dialog card" ref={info} aria-labelledby="forecast-info-title">
      <div className="group">
        <h2 id="forecast-info-title">About forecasts</h2>
        <p>These estimates use historical Apple prices. Horizons follow New York market hours.</p>
        <p>Demo P&amp;L shows the estimated gain or loss on your virtual capital, adjusted for the selected exposure.</p>
        <button type="button" className="secondary" onClick={() => info.current.close()}>Close</button>
      </div>
    </dialog>

    <section className="group forecast-settings" aria-label="Forecast settings">
      <div className="segments prediction-period" role="group" aria-label="Forecast horizon">
        {horizons.map(([key, label]) => <button key={key} type="button" aria-pressed={key === horizon} onClick={() => choose(key)}>{label}</button>)}
      </div>
      <p className="forecast-dates muted small">
        <ForecastIcon name="calendar" />
        <span><time dateTime={data.entryAt}>{dateLabel(data.entryAt)}</time> <span aria-hidden="true">→</span>
          <span className="visually-hidden"> to </span> <time dateTime={data.targetAt}>{dateLabel(data.targetAt)}</time> · New York</span>
      </p>
      <div className="card forecast-inputs">
        <div className="forecast-reference">
          <p className="muted small">Reference price</p>
          <b className="price numeric">{money(Math.round(data.entryPrice * 100))}</b>
        </div>
        <div className="forecast-controls">
          <label className="forecast-control">
            <ForecastIcon name="capital" />
            <span>Virtual capital (USD)</span>
            <input className="numeric" type="number" inputMode="decimal" min="1" max="1000000" step="any" value={capital}
              onChange={event => setCapital(event.target.value)} aria-invalid={!valid}
              aria-describedby={valid ? undefined : 'forecast-capital-error'} />
          </label>
          <label className="forecast-control">
            <ForecastIcon name="exposure" />
            <span>Exposure</span>
            <select value={exposure} onChange={event => setExposure(Number(event.target.value))}>
              <option value="1">Standard · 1×</option><option value="2">Aggressive · 2×</option>
            </select>
            <span className="forecast-select-arrow"><ForecastIcon name="chevron" size={16} /></span>
          </label>
        </div>
      </div>
      {!valid && <p className="small" id="forecast-capital-error" role="status">Enter an amount between $1 and $1,000,000.</p>}
    </section>

    <section className="group forecast-comparison" aria-labelledby="estimates-title">
      <h2 id="estimates-title">Model comparison</h2>
      <div className="card forecast-list">
        <table className="forecast-table numeric" aria-labelledby="estimates-title">
          <thead><tr>{columns.map(([key, label]) => {
            const direction = sort?.key === key ? (sort.direction === 1 ? 'ascending' : 'descending') : undefined
            return <th key={key} scope="col" aria-sort={direction}>
              <button type="button" onClick={() => setSort(current => ({ key, direction: current?.key === key ? -current.direction : 1 }))}>
                {label}<ForecastIcon name={direction ?? 'sort'} size={13} />
              </button>
            </th>
          })}</tr></thead>
          <tbody>{rows.map(row => {
            const open = Boolean(expanded[row.model])
            const detailsId = 'forecast-metrics-' + row.model
            return <Fragment key={row.model}>
              <tr>
                <th scope="row"><button className="forecast-model" type="button" aria-expanded={open} aria-controls={detailsId}
                  onClick={() => setExpanded(current => ({ ...current, [row.model]: !open }))}>
                  {row.model}<ForecastIcon name="chevron" size={16} />
                </button></th>
                <td><span className={'pill ' + trend(row.expectedReturnPct)}>{percent(row.expectedReturnPct / 100)}</span></td>
                <td>{money(Math.round(row.estimatedExitPrice * 100))}</td>
                <td><span className={'pill ' + trend(valid ? row.pnl : 0)}>{valid ? signedMoney(row.pnl) : '—'}</span></td>
              </tr>
              <tr id={detailsId} hidden={!open}><td colSpan={4} className="forecast-details"><ModelMetrics row={row} /></td></tr>
            </Fragment>
          })}</tbody>
        </table>
      </div>
    </section>
  </div>
}
