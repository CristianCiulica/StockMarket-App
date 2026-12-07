import { useRef, useState } from 'react'
import PageHeader from '../PageHeader'
import Chart from './Chart'
import Trade from './Trade'
import MarketCommentary from './MarketCommentary'
import StockLogo from './StockLogo'
import { chartSeries, dateLabel, groupTradeFills, money, priceOf, stocks, signedMoney, trend } from '../market'

export default function Stock({ stock, demo, update }) {
  const analyzeDialog = useRef(null)
  const tradeDialog = useRef(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [tradeSide, setTradeSide] = useState(null)
  const saved = demo.watchlist.includes(stock.symbol)
  const position = demo.positions[stock.symbol]
  const quantity = position?.quantity ?? 0
  const cost = position?.cost ?? 0
  const value = quantity * priceOf(stock)
  const change = value - cost
  const trades = groupTradeFills(demo.trades).filter(trade => trade.symbol === stock.symbol).slice(0, 4)
  const day = chartSeries(stock, '1D').map(point => point.price)
  const related = stocks.filter(item => item.sector === stock.sector && item.symbol !== stock.symbol)

  function toggle() {
    update(current => ({
      ...current,
      watchlist: current.watchlist.includes(stock.symbol)
        ? current.watchlist.filter(symbol => symbol !== stock.symbol)
        : [...current.watchlist, stock.symbol],
    }))
  }

  return <div className="page stock-page">
    <div className="stock-heading">
      <PageHeader back icon={<StockLogo symbol={stock.symbol} />}
        title={stock.name} description={stock.symbol + ' · ' + stock.sector + ' · USD'}>
        <button type="button" className="icon-action" aria-label="Watchlist" aria-pressed={saved}
          title={saved ? 'Remove from watchlist' : 'Add to watchlist'} onClick={toggle}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor"
            strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4V4Z" /></svg>
        </button>
      </PageHeader>
    </div>

    <dialog className="app-dialog card stock-dialog" ref={tradeDialog}
      aria-labelledby="stock-trade-title" onClose={() => setTradeSide(null)}>
      <div className="section-heading">
        <h2 id="stock-trade-title">Demo trade · {stock.symbol}</h2>
        <button type="button" className="secondary" onClick={() => tradeDialog.current.close()}>Close</button>
      </div>
      {tradeSide && <Trade stock={stock} demo={demo} update={update} initialSide={tradeSide} />}
    </dialog>

    <dialog className="app-dialog card stock-dialog" ref={analyzeDialog}
      aria-labelledby="stock-analysis-title" onClose={() => setAnalyzing(false)}>
      <div className="section-heading">
        <h2 id="stock-analysis-title">AI Analyze · {stock.symbol}</h2>
        <button type="button" className="secondary" onClick={() => analyzeDialog.current.close()}>Close</button>
      </div>
      {analyzing && <MarketCommentary symbol={stock.symbol} />}
    </dialog>

    <div className="stock-layout">
      <div className="stock-main">
        <Chart stock={stock} />
        <dl className="stock-stats numeric" aria-label="Session snapshot">
          {[['Open', day[0]], ['Day low', Math.min(...day)], ['Day high', Math.max(...day)], ['Last price', priceOf(stock)]].map(([label, price]) =>
            <div key={label}><dt className="muted small">{label}</dt><dd>{money(price)}</dd></div>)}
        </dl>
        <div className="stock-actions" role="group" aria-label="Stock actions">
          <button type="button" className="primary" aria-haspopup="dialog"
            onClick={() => { setTradeSide('buy'); tradeDialog.current.showModal() }}>Buy {stock.symbol}</button>
          <button type="button" className="secondary" aria-haspopup="dialog"
            onClick={() => { setTradeSide('sell'); tradeDialog.current.showModal() }}>Sell</button>
          <button type="button" className="secondary" aria-haspopup="dialog"
            onClick={() => { setAnalyzing(true); analyzeDialog.current.showModal() }}>AI Analyze</button>
        </div>
      </div>

      <aside className="stock-side" aria-label="Trading and position">
        <section className="stock-section group" aria-labelledby="stock-position">
          <div className="section-heading">
            <h2 id="stock-position">Your position</h2>
            <a className="secondary" href="#/portfolio">View portfolio<span className="link-chevron" aria-hidden="true" /></a>
          </div>
          {quantity > 0 ? <dl className="stock-position numeric">
            <div className="row"><dt>Shares held</dt><dd>{quantity.toLocaleString('en-US')}</dd></div>
            <div className="row"><dt>Market value</dt><dd>{money(value)}</dd></div>
            <div className="row"><dt>Average cost</dt><dd>{money(cost / quantity)}</dd></div>
            <div className="row"><dt>Unrealized P&amp;L</dt><dd className={trend(change)}>{signedMoney(change)}</dd></div>
          </dl> : <p className="muted">You don’t hold {stock.symbol} yet.</p>}
        </section>
        {stock.symbol === 'AAPL' && <section className="stock-section group">
          <h2>AI Forecasts</h2>
          <p className="muted small">Compare historical forecasts from four models.</p>
          <a className="secondary" href="#/predictions">Compare forecasts <span className="link-chevron" aria-hidden="true" /></a>
        </section>}
      </aside>

      <section className="stock-section group stock-activity" aria-labelledby="stock-activity">
        <div className="section-heading"><h2 id="stock-activity">Recent trades</h2>
          <a className="secondary" href="#/activity">Trade history<span className="link-chevron" aria-hidden="true" /></a>
        </div>
        {trades.length ? <ul className="rows numeric">{trades.map(trade => <li className="row" key={trade.id}>
          <span><b>{trade.side === 'buy' ? 'Bought' : 'Sold'} {trade.quantity} × {stock.symbol}</b><br />
            <small className="muted">{dateLabel(trade.time)} ET</small></span>
          <span>{money(trade.total)}<br /><small className="muted">{money(trade.price)} / share</small></span>
        </li>)}</ul> : <p className="muted">Your demo trades for {stock.symbol} will appear here.</p>}
        {related.length > 0 && <div className="stock-related">
          <span className="muted small">Also in {stock.sector}</span>
          {related.map(item => <a className="secondary" key={item.symbol} href={'#/stocks/' + item.symbol}>{item.symbol}</a>)}
        </div>}
      </section>
    </div>
  </div>
}
