import { findStock, money, percent, priceOf, trend } from '../market'

export default function Portfolio({ demo }) {
  const positions = Object.entries(demo.positions).filter(([, position]) => position.quantity > 0)
  const invested = positions.reduce((sum, [symbol, position]) => sum + priceOf(findStock(symbol)) * position.quantity, 0)
  return <div className="stack">
    <header className="tight"><h1>Portofoliu</h1><p className="muted">Valoarea contului tău de simulare.</p></header>
    <section className="card group" aria-label="Soldul portofoliului">
      <div><p className="muted">Valoare totală</p><p className="price numeric">{money(demo.cash + invested)}</p></div>
      <ul className="rows numeric">
        <li className="row"><span>Numerar disponibil</span><b>{money(demo.cash)}</b></li>
        <li className="row"><span>Valoarea pozițiilor</span><b>{money(invested)}</b></li>
      </ul>
    </section>
    <section className="group">
      <h2>Poziții</h2>
      <div className="card">
        {positions.length ? <ul className="rows">{positions.map(([symbol, position]) => {
          const value = priceOf(findStock(symbol)) * position.quantity
          const change = position.cost ? value / position.cost - 1 : 0
          return <li key={symbol}><a className="row stock-link" href={'#/actiuni/' + symbol}>
            <span><b>{symbol}</b><br /><small className="muted">{position.quantity} acțiuni</small></span>
            <span className="numeric">{money(value)}<br /><span className={'pill ' + trend(change)}>{percent(change)}</span></span>
          </a></li>
        })}</ul> : <div className="group"><p>Nu ai poziții încă. Alege o acțiune din Piață.</p><a className="secondary" href="#/piata">Vezi acțiunile</a></div>}
      </div>
    </section>
  </div>
}
