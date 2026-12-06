import { useState } from 'react'
import { chartPeriods, chartSeries, dateLabel, money, percent, trend } from '../market'

export default function Chart({ stock }) {
  const [period, setPeriod] = useState('1Z')
  const [cursor, setCursor] = useState(null)
  const [animate, setAnimate] = useState(true)
  const series = chartSeries(stock, period)
  const prices = series.map(point => point.price)
  const min = Math.min(...prices)
  const range = Math.max(1, Math.max(...prices) - min)
  const points = series.map(({ price }, i) => [20 + i * 960 / (series.length - 1), 200 - (price - min) / range * 170])
  const line = points.map(([x, y], i) => (i ? 'L' : 'M') + x + ' ' + y).join(' ')
  const change = prices.at(-1) / prices[0] - 1
  const active = cursor == null ? null : series[cursor]

  function selectPoint(event) {
    const rect = event.currentTarget.getBoundingClientRect()
    const fraction = ((event.clientX - rect.left) / rect.width * 1000 - 20) / 960
    setCursor(Math.max(0, Math.min(points.length - 1, Math.round(fraction * (points.length - 1)))))
  }

  return <section className={'card group chart ' + trend(change)} aria-label={'Grafic ' + stock.symbol}>
    <div className="chart-head numeric">
      <div className="price">{money(active?.price ?? prices.at(-1))}</div>
      {active ? <small className="muted">{dateLabel(active.time)} · New York</small>
        : <span className={'pill ' + trend(change)}>{percent(change)} în perioada aleasă</span>}
    </div>
    <div className="chart-area">
      <svg viewBox="0 0 1000 220" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="chart-area-fill" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".12" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient></defs>
        <path d={line + ' L 980 220 L 20 220 Z'} fill="url(#chart-area-fill)" />
        <path className={animate ? 'draw-line' : undefined} onAnimationEnd={() => setAnimate(false)}
          d={line} pathLength="1" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {active && <line x1={points[cursor][0]} x2={points[cursor][0]} y1="0" y2="220"
          stroke="var(--line)" vectorEffect="non-scaling-stroke" />}
      </svg>
      {active && <>
        <span className="chart-dot" style={{ left: points[cursor][0] / 10 + '%', top: points[cursor][1] / 2.2 + '%' }} />
        <span className="chart-tip numeric" style={{ left: Math.max(23, Math.min(77, points[cursor][0] / 10)) + '%' }}>
          {money(active.price)} · {dateLabel(active.time)}
        </span>
      </>}
      <div className="chart-interaction" onPointerMove={selectPoint} onPointerDown={selectPoint}
        onPointerLeave={() => setCursor(null)} onPointerCancel={() => setCursor(null)} />
      <input className="chart-keyboard" type="range" min="0" max={points.length - 1} value={cursor ?? points.length - 1}
        onFocus={() => setCursor(points.length - 1)} onBlur={() => setCursor(null)}
        onChange={event => setCursor(Number(event.target.value))}
        aria-label="Explorează graficul cu săgețile" aria-valuetext={active ? money(active.price) + ' · ' + dateLabel(active.time) : money(prices.at(-1))} />
    </div>
    <div className="segments chart-period" role="group" aria-label="Perioada graficului">
      {chartPeriods.map(item => <button key={item} type="button" aria-pressed={period === item}
        onClick={() => { setAnimate(false); setPeriod(item); setCursor(null) }}>{item}</button>)}
    </div>
  </section>
}
