import { useEffect, useState } from 'react'
import { dateLabel, percent } from '../market'

const observed = value => dateLabel(value) + ' ET'
export default function MarketCommentary({ symbol }) {
  const [mode, setMode] = useState('demo')
  const [result, setResult] = useState(null)
  const [retry, setRetry] = useState(0)
  const current = result?.mode === mode && result?.retry === retry ? result : null
  const report = current?.report
  const sentiment = report?.snapshot.fearGreed

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const query = new URLSearchParams({ mode, symbol })
        const response = await fetch('/api/v1/analysis/market?' + query, { signal: controller.signal })
        const data = await response.json()
        if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Commentary is unavailable.')
        setResult({ mode, retry, report: data })
      } catch (error) {
        if (error.name !== 'AbortError') {
          setResult({ mode, retry, error: error instanceof SyntaxError || error instanceof TypeError ? 'Commentary is unavailable.' : error.message })
        }
      }
    }

    load()
    return () => controller.abort()
  }, [mode, retry, symbol])

  return <div className="group market-commentary">
    <div className="segments" role="group" aria-label="Commentary source">
      {['demo', 'latest'].map(item => <button key={item} type="button" aria-pressed={mode === item}
        onClick={() => setMode(item)}>{item === 'demo' ? 'Demo' : 'Latest'}</button>)}
    </div>

    {!current && <p className="muted" role="status">Loading market commentary…</p>}
    {current?.error && <div className="group">
      <p className="muted" role="status">{current.error}</p>
      <button className="secondary" type="button" onClick={() => setRetry(value => value + 1)}>Try again</button>
    </div>}
    {report && <>
      <p className="market-commentary-text" aria-live="polite">{report.commentary}</p>
      <dl className="market-commentary-facts numeric">
        <div><dt>{symbol} · 1 hour</dt><dd>{percent(report.snapshot.stockReturnPct / 100)}</dd></div>
        <div><dt>S&amp;P 500 · 1 hour</dt><dd>{percent(report.snapshot.benchmarkReturnPct / 100)}</dd></div>
        <div><dt>Fear &amp; Greed</dt><dd>{sentiment ? Math.round(sentiment.score * 10) / 10 + ' / 100' : 'Unavailable'}</dd></div>
      </dl>
      <div className="muted small">
        <p>Quotes as of {observed(report.quotesAt)} · {report.quoteSource}</p>
        {sentiment && <p>Sentiment as of {observed(sentiment.observedAt)} · {sentiment.source}</p>}
        <p>{report.generatedBy === 'transformer' ? 'Transformer commentary' : 'Rule-based commentary'}</p>
      </div>
    </>}
  </div>
}
