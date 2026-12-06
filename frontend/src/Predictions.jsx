import { useEffect, useState } from 'react'
import './predictions.css'

const horizons = [
  ['short', 'Short term', '2 trading hours'],
  ['medium', 'Medium term', 'Next session'],
  ['long', 'Long term', 'One week'],
]
const messages = {
  MARKET_CLOSED: 'The market is closed. Choose Historical demo to explore the latest training snapshot.',
  FRESH_QUOTE_UNAVAILABLE: 'Waiting for a completed, current 5-minute quote.',
  SAME_TIME_UNAVAILABLE_NEXT_SESSION: 'The market closes before that time on the target day.',
  INCOMPLETE_HISTORY: 'There are too few consecutive quotes for this forecast.',
}
const formatTime = (iso) => new Date(iso).toLocaleString('en-US', {
  timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short',
})

const percent = value => value == null ? '—' : (100 * value).toFixed(1) + '%'

function DirectionScores({scores}) {
  if (!scores) return null
  return <details>
    <summary>Historical direction · F1 {percent(scores.f1)}</summary>
    <p>{scores.n} test forecasts · positive = price rose</p>
    <dl>{Object.entries({
      Accuracy: scores.accuracy, Precision: scores.precision, Recall: scores.recall,
      Specificity: scores.specificity, 'F1 score': scores.f1,
    }).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{percent(value)}</dd></div>)}</dl>
    <small>True positives {scores.tp} · False positives {scores.fp}<br />
      True negatives {scores.tn} · False negatives {scores.fn}</small>
  </details>
}

export default function Predictions() {
  const [horizon, choose] = useState('medium')
  const [mode, setMode] = useState('live')
  const [exposure, setExposure] = useState(1)
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState(null)
  const key = [horizon, mode, attempt].join('/')
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch('/api/v1/predictions/AAPL?' + new URLSearchParams({horizon, mode}),
          { signal: controller.signal })
        if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Prediction service unavailable.')
        const data = await response.json()
        if (!response.ok) throw new Error(messages[data.detail?.code] || 'Prediction service unavailable.')
        if (!controller.signal.aborted) setResult({key, data})
      } catch (error) {
        if (!controller.signal.aborted) setResult({key, error: error.message})
      }
    }
    load()
    return () => controller.abort()
  }, [horizon, mode, key])
  const active = result?.key === key ? result : null
  const data = active?.data
  return <main className="prediction-page">
    <a href="/">← Stock Market App</a>
    <h1>AI prediction</h1>
    <p>Apple · AAPL · USD</p>
    <div className="horizons" role="group" aria-label="Prediction horizon">
      {horizons.map(([id, label, duration]) => <button key={id} type="button"
        aria-pressed={id === horizon} onClick={() => choose(id)}>
        {label}<small>{duration}</small></button>)}
    </div>
    <label>Data source <select value={mode} onChange={event => setMode(event.target.value)}>
      <option value="live">Current market</option><option value="demo">Historical demo</option>
    </select></label>
    <label> Demo exposure <select value={exposure} onChange={event => setExposure(Number(event.target.value))}>
      <option value={1}>Standard · 1×</option><option value={2}>Aggressive · 2×</option>
    </select></label>
    <p>Virtual capital $10,000 · Position if you buy ${(10000 * exposure).toLocaleString('en-US')} · Zero fees</p>
    <section aria-live="polite">
      {!active && <p>Loading estimates…</p>}
      {active?.error && <p>{active.error} <button onClick={() => retry(attempt + 1)}>Retry</button></p>}
      {data && <>
        <p>{data.mode === 'demo' ? 'Historical reference' : 'Latest completed quote'} · ${data.entryPrice.toFixed(2)}</p>
        <p>{formatTime(data.entryAt)} → {formatTime(data.targetAt)} (New York)</p>
        <div className="forecast-cards">{data.estimates.map(row => <article key={row.model}>
          <h2>{row.model}</h2><strong>{row.expectedReturnPct >= 0 ? '+' : ''}{row.expectedReturnPct.toFixed(3)}%</strong>
          <p>Estimated exit · ${row.estimatedExitPrice.toFixed(2)}</p>
          <p>Estimated P&amp;L if you buy · {(10000 * exposure * row.expectedReturnPct / 100).toLocaleString('en-US', {
            style: 'currency', currency: 'USD', signDisplay: 'always',
          })}</p>
          <small>Historical mean error · {row.historicalMaePp.toFixed(2)} pp</small>
          <DirectionScores scores={row.historicalDirection} />
        </article>)}</div>
      </>}
    </section>
  </main>
}
