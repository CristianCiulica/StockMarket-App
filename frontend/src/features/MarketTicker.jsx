import { money, percent, priceOf, stocks, trend } from '../market'

import StockLogo from './StockLogo'

export default function MarketTicker() {
  return <section className="ticker" aria-label="Market ticker">
    <div className="ticker-window" tabIndex={0} role="group" aria-label="Stock quotes">
      <div className="ticker-track">
        {[false, true].map(copy => <ul key={String(copy)} className="ticker-list" aria-hidden={copy || undefined}>
          {stocks.map(stock => <li className="ticker-item" key={stock.symbol}>
            <StockLogo symbol={stock.symbol} />
            <span><b>{stock.symbol}</b><br /><small className="muted">{stock.name}</small></span>
            <span className="ticker-quote numeric"><b>{money(priceOf(stock))}</b><br />
              <small className={trend(stock.change)}>{percent(stock.change / 100)}</small>
            </span>
          </li>)}
        </ul>)}
      </div>
    </div>
  </section>
}
