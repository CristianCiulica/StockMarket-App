import Chart from './Chart'
import Trade from './Trade'

export default function Stock({ stock, demo, update }) {
  const saved = demo.watchlist.includes(stock.symbol)
  function toggle() {
    update(current => ({
      ...current,
      watchlist: saved ? current.watchlist.filter(symbol => symbol !== stock.symbol) : [...current.watchlist, stock.symbol],
    }))
  }
  return <div className="stack">
    <header className="group">
      <a className="back" href="#/piata">← Piață</a>
      <div className="page-heading">
        <div className="tight">
          <h1>{stock.name}</h1>
          <p className="muted">{stock.symbol} · {stock.sector} · USD</p>
        </div>
        <button className="secondary" aria-pressed={saved} onClick={toggle}>{saved ? 'Elimină din urmărite' : 'Urmărește'}</button>
      </div>
    </header>
    <div className="stock-layout">
      <Chart stock={stock} />
      <Trade stock={stock} demo={demo} update={update} />
    </div>
    {stock.symbol === 'AAPL' && <a className="primary" href="#/predictii">Vezi predicția AI</a>}
  </div>
}
