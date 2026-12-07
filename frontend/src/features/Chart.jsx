import { useState } from 'react'
import { chartPeriods, chartSeries, dateLabel, money, percent, portfolioSeries, signedMoney, trend } from '../market'

const plot = { left: 10, right: 990, top: 16, bottom: 216, width: 1000, height: 240 }

export default function Chart({ stock, portfolio }) {
  const [period, setPeriod] = useState(portfolio ? '1M' : '1D')
  const [cursor, setCursor] = useState(null)
  const [animate, setAnimate] = useState(true)
  const series = portfolio ? portfolioSeries(portfolio.cash, portfolio.positions, period) : chartSeries(stock, period)
  const prices = series.map(point => point.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const padding = Math.max(4, Math.round((max - min) * .08))
  const low = min - padding
  const high = max + padding
  const last = prices.at(-1)
  const difference = last - prices[0]
  const change = prices[0] ? difference / prices[0] : 0
  const direction = trend(change)
  const guideTimes = [0, 1 / 3, 2 / 3, 1].map(fraction => series[Math.round(fraction * (series.length - 1))].time)
  const timeFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    ...(period === '1D' ? { hour: 'numeric', minute: '2-digit' }
      : period === '1Y' || period === '5Y' ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' }),
  })

  const points = series.map(({ price }, i) => [
    plot.left + i * (plot.right - plot.left) / (series.length - 1),
    plot.bottom - (price - low) / (high - low) * (plot.bottom - plot.top),
  ])
  const line = points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ')
  const active = cursor == null ? null : series[cursor]
  const [dotX, dotY] = points[cursor ?? points.length - 1]
  const lastY = points.at(-1)[1]
  const [whole, fraction] = money(active?.price ?? last).split('.')

  function selectPoint(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const fraction = ((event.clientX - rect.left) / rect.width * plot.width - plot.left) / (plot.right - plot.left)
    setCursor(Math.max(0, Math.min(points.length - 1, Math.round(fraction * (points.length - 1)))))
  }

  return <section className="chart group" aria-label={portfolio ? 'Portfolio value chart' : 'Chart for ' + stock.symbol}>
    <div className="chart-head numeric">
      <div className="chart-label muted small">{portfolio ? 'Total value · Demo' : 'Share price · Demo'}</div>
      <div className="price">{whole}<span className="quote-decimals">.{fraction}</span></div>
      <div className="chart-meta" data-inspecting={active !== null}>
        <p className={direction}>
          <span aria-hidden="true">{change > 0 ? '▴ ' : change < 0 ? '▾ ' : ''}</span>
          {percent(change)} ({signedMoney(difference)}) <span className="muted">for this period</span>
        </p>
        <small className="muted">{active && `${dateLabel(active.time)} ET`}</small>
      </div>
    </div>
    <div className="chart-surface">
      <div className="chart-grid">
        <div className="chart-area">
          <svg viewBox={`0 0 ${plot.width} ${plot.height}`} preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="chart-area-fill" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity=".18" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient></defs>
            <path d={`${line} L ${plot.right} ${plot.bottom} L ${plot.left} ${plot.bottom} Z`} fill="url(#chart-area-fill)" />
            <line x1={plot.left} x2={plot.right} y1={lastY} y2={lastY}
              stroke="currentColor" strokeOpacity=".35" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" />
            <path className={animate ? 'draw-line' : undefined} onAnimationEnd={() => setAnimate(false)}
              d={line} pathLength="1" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {active && <line x1={dotX} x2={dotX} y1={plot.top} y2={plot.bottom}
              stroke="var(--muted)" vectorEffect="non-scaling-stroke" />}
          </svg>
          <span className="chart-dot" style={{ left: 100 * dotX / plot.width + '%', top: 100 * dotY / plot.height + '%' }} />
          {active && <span className="chart-tip numeric" aria-hidden="true"
            style={{ left: Math.max(25, Math.min(75, 100 * dotX / plot.width)) + '%' }}>
            {money(active.price)} · {timeFormatter.format(active.time)}
          </span>}
          <div className="chart-interaction" onPointerMove={selectPoint} onPointerDown={selectPoint}
            onPointerLeave={() => setCursor(null)} onPointerCancel={() => setCursor(null)} />
          <input className="chart-keyboard" type="range" min="0" max={points.length - 1} value={cursor ?? points.length - 1}
            onFocus={() => setCursor(points.length - 1)} onBlur={() => setCursor(null)}
            onChange={event => setCursor(Number(event.target.value))}
            aria-label="Explore the chart with the arrow keys" aria-valuetext={active ? money(active.price) + ' · ' + dateLabel(active.time) : money(last)} />
        </div>
        <div className="chart-times muted numeric" aria-hidden="true">
          {guideTimes.map(time => <span key={time}>{timeFormatter.format(time)}</span>)}
        </div>
      </div>
      {portfolio && <dl className="portfolio-range numeric" aria-label="Period range">
        <div><dt className="muted small">Period high</dt><dd>{money(max)}</dd></div>
        <div><dt className="muted small">Period low</dt><dd>{money(min)}</dd></div>
      </dl>}
      <div className="chart-period" role="group" aria-label="Chart period">
        {chartPeriods.map(item => <button key={item} type="button" aria-pressed={period === item}
          onClick={() => { setAnimate(false); setPeriod(item); setCursor(null) }}>{item}</button>)}
      </div>
    </div>
  </section>
}
