import PageHeader from '../PageHeader'
import { useState } from 'react'
import { dateLabel, groupTradeFills, money } from '../market'

export default function Activity({ trades }) {
  const [side, setSide] = useState('all')
  const [query, setQuery] = useState('')
  const buys = trades.filter(trade => trade.side === 'buy').length
  const volume = trades.reduce((sum, trade) => sum + trade.total, 0)
  const search = query.trim().toUpperCase()
  const visible = groupTradeFills(trades).filter(trade => (side === 'all' || side === trade.side) && trade.symbol.includes(search))

  return <div className="page ledger-page">
    <PageHeader title="Activity" description="Track your virtual buys and sells.">
      <a className="secondary" href="#/portfolio">View portfolio</a>
    </PageHeader>

    <dl className="card ledger-summary numeric" aria-label="Trade totals">
      <div><dt>Trade volume</dt><dd className="price">{money(volume)}</dd></div>
      <div><dt>Total trades</dt><dd>{trades.length}</dd></div>
      <div><dt>Buys</dt><dd>{buys}</dd></div>
      <div><dt>Sells</dt><dd>{trades.length - buys}</dd></div>
    </dl>

    <section className="card group" aria-labelledby="trade-history">
      <h2 id="trade-history">Trade history</h2>
      <div className="ledger-filters">
        <label>Filter by symbol
          <input className="control" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="e.g. AAPL" />
        </label>
        <div className="segments" role="group" aria-label="Trade type">
          {[['all', 'All'], ['buy', 'Buys'], ['sell', 'Sells']].map(([key, label]) =>
            <button type="button" key={key} aria-pressed={side === key} onClick={() => setSide(key)}>{label}</button>)}
        </div>
      </div>
      {visible.length ? <table className="data-table activity-table numeric">
        <caption className="visually-hidden">Demo trade history</caption>
        <thead><tr><th scope="col">Trade</th><th scope="col">Price per share</th><th scope="col">Total</th></tr></thead>
        <tbody>{visible.map(trade => <tr key={trade.id}>
          <th scope="row">
            <a className="data-link" href={'#/stocks/' + trade.symbol}>{trade.side === 'buy' ? 'Bought' : 'Sold'} {trade.quantity} × {trade.symbol}</a>
            <small className="muted">{dateLabel(trade.time)} ET{trade.fills > 1 ? ' · ' + trade.fills + ' trades' : ''}</small>
          </th>
          <td>{money(trade.price)}</td><td><b>{money(trade.total)}</b></td>
        </tr>)}</tbody>
      </table> : <div className="group">
        <p className="muted">{trades.length ? 'No trades match your filters.' : 'No trades yet. Buy or sell a stock to start your history.'}</p>
        {trades.length
          ? <button className="secondary" type="button" onClick={() => { setQuery(''); setSide('all') }}>Clear filters</button>
          : <a className="primary" href="#/market">Browse stocks</a>}
      </div>}
    </section>
  </div>
}
