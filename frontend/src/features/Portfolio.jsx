import PageHeader from '../PageHeader'
import Chart from './Chart'
import StockLogo from './StockLogo'
import { findStock, money, percent, priceOf, signedMoney, trend } from '../market'

const allocationColors = [
  '#8043ef', '#f53d67', '#48b7f4', '#28a77c', '#ed9d36', '#5577e6', '#d065b8', '#b5a131',
  '#25a0ad', '#ee7152', '#a779de', '#6ca945', '#df78a0', '#5774a1', '#39adcb', '#c1763b',
]

export default function Portfolio({ demo }) {
  const positions = Object.entries(demo.positions).flatMap(([symbol, position]) => {
    const stock = findStock(symbol)
    if (!stock || position.quantity <= 0) return []
    return [{ ...position, stock, value: priceOf(stock) * position.quantity }]
  }).sort((a, b) => b.value - a.value)

  const invested = positions.reduce((sum, position) => sum + position.value, 0)
  const pnl = positions.reduce((sum, position) => sum + position.value - position.cost, 0)
  const total = demo.cash + invested

  const allocation = [
    ...positions.map(({ stock, value }, index) => ({
      symbol: stock.symbol,
      name: stock.name,
      value,
      color: allocationColors[index % allocationColors.length],
    })),
    { symbol: 'Cash', name: 'Available cash', value: demo.cash, color: 'var(--allocation-cash)' },
  ].filter(item => item.value > 0)

  let angle = 0
  const slices = allocation.map((item, index) => {
    const start = angle
    angle = index === allocation.length - 1 ? 360 : angle + item.value / total * 360
    return `${item.color} ${start}deg ${angle}deg`
  })

  return <div className="page portfolio-page">
    <PageHeader title="Portfolio" />

    <section className="group" aria-label="Portfolio overview">
      <Chart portfolio={{ cash: demo.cash, positions }} />
      <p className="muted small">Demo prices applied to your current holdings and cash.</p>
      <dl className="portfolio-balances numeric" aria-label="Portfolio balances">
        <div><dt>Available cash</dt><dd>{money(demo.cash)}</dd></div>
        <div><dt>Stock value</dt><dd>{money(invested)}</dd></div>
        <div><dt>Unrealized P&amp;L</dt><dd className={trend(pnl)}>{signedMoney(pnl)}</dd></div>
      </dl>
      <div className="portfolio-actions">
        <a className="primary" href="#/market">Explore stocks</a>
        <a className="secondary" href="#/activity">Trade history <span className="link-chevron" aria-hidden="true" /></a>
      </div>
    </section>

    <div className="portfolio-details">
      <section className="card holdings" aria-labelledby="holdings-title">
        <div className="section-heading">
          <h2 id="holdings-title">Holdings <small className="muted">({positions.length})</small></h2>
          <strong className="numeric">{money(invested)}</strong>
        </div>
        {positions.length > 0 ? <ul className="rows numeric">
          {positions.map(({ stock, quantity, value, cost }) => {
            const gain = value - cost
            return <li key={stock.symbol}>
              <a className="portfolio-position stock-link" href={'#/stocks/' + stock.symbol}>
                <StockLogo symbol={stock.symbol} />
                <span><b>{stock.name}</b>
                  <small className="muted">{stock.symbol} · {quantity} {quantity === 1 ? 'share' : 'shares'}</small>
                </span>
                <span className="portfolio-position-value"><b>{money(value)}</b>
                  <small className={trend(gain)}>{signedMoney(gain)}{cost > 0 && ` · ${percent(gain / cost)}`}</small>
                </span>
              </a>
            </li>
          })}
        </ul> : <p className="portfolio-empty muted">No open positions yet. Buy a stock to see it here.</p>}
      </section>

      <section className="group portfolio-allocation" aria-labelledby="allocation-title">
        <h2 id="allocation-title">Allocation</h2>
        {slices.length > 0 && <div className="allocation-chart"
          style={{ backgroundImage: `conic-gradient(${slices.join(', ')})` }} aria-hidden="true">
          <div className="allocation-center numeric"><small className="muted">Total value</small><b>{money(total)}</b></div>
        </div>}
        {allocation.length > 0 ? <ul className="rows numeric" aria-label="Allocation breakdown">
          {allocation.map(({ symbol, name, value, color }) => <li key={symbol}>
              <div className="allocation-row">
                <span className="allocation-dot" style={{ backgroundColor: color }} aria-hidden="true" />
                <span><b>{symbol}</b><small className="muted">{name}</small></span>
                <span className="allocation-value"><b>{(value / total * 100).toFixed(1)}%</b>
                  <small className="muted">{money(value)}</small></span>
              </div>
            </li>)}
        </ul> : <p className="muted">No assets to display.</p>}
      </section>
    </div>
  </div>
}
