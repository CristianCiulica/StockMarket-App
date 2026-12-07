import PageHeader from '../PageHeader'
import MarketTicker from './MarketTicker'
import StockLogo from './StockLogo'
import { useRef, useState } from 'react'
import { chartSeries, findStock, money, percent, priceOf, stocks, trend } from '../market'

const featured = ['NVDA', 'AMZN'].map(findStock)
const benchmark = { symbol: 'S&P 500', price: 5346.56, change: 0.78 }

function matchesStock(stock, query) {
  return (stock.symbol + ' ' + stock.name).toLowerCase().includes(query.trim().toLowerCase())
}

function MarketIcon({ name }) {
  const paths = {
    search: 'm20 20-4-4M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
    watchlist: 'M6 4h12v16l-6-4-6 4V4Z',
    sort: 'M3 7h7m5 0h6M3 17h12m5 0h1m-6-10a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Zm5 10a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z',
  }
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
}

function PriceChange({ change }) {
  return <span className={'pill market-change ' + trend(change)}>
    <span className="mobile-market-only" aria-hidden="true">{change > 0 ? '▴ ' : change < 0 ? '▾ ' : ''}</span>
    {percent(change / 100)}
  </span>
}

const sorts = {
  symbol: (a, b) => a.symbol.localeCompare(b.symbol),
  price: (a, b) => b.price - a.price,
  change: (a, b) => b.change - a.change,
}

function StockIdentity({ stock }) {
  return <span className="market-identity">
    <StockLogo symbol={stock.symbol} />
    <span><b>{stock.symbol}</b><small className="muted">{stock.name}</small></span>
  </span>
}

function Sparkline({ stock }) {
  const values = chartSeries(stock, '1D').map(point => point.price)
  const low = Math.min(...values)
  const span = Math.max(1, Math.max(...values) - low)
  const points = values.map((value, i) => [2 + i * 92 / (values.length - 1), 26 - (value - low) / span * 22].join(',')).join(' ')
  return <svg className={'market-spark ' + trend(stock.change)} viewBox="0 0 96 30" aria-hidden="true">
    <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

function SearchResults({ items, onPick }) {
  return <ul className="rows search-results">{items.map(stock => <li key={stock.symbol}>
    <a className="row stock-link" href={'#/stocks/' + stock.symbol} onClick={() => onPick(stock.symbol)}>
      <StockLogo symbol={stock.symbol} />
      <span className="search-company"><b>{stock.name}</b><small className="muted">{stock.symbol}</small></span>
      <span className="search-quote numeric"><b>{money(priceOf(stock))}</b><small className={trend(stock.change)}>{percent(stock.change / 100)}</small></span>
    </a>
  </li>)}</ul>
}

function StockSearch({ dialog, input, query, setQuery, watchlist, recent, update }) {
  const [scope, setScope] = useState('all')
  const results = stocks.filter(stock => matchesStock(stock, query)
    && (scope === 'all' || watchlist.includes(stock.symbol))).sort(sorts.symbol)
  const recentStocks = scope === 'all' && !query.trim() ? recent.map(findStock).filter(Boolean) : []

  function pick(symbol) {
    update(current => ({
      ...current,
      recentSearches: [symbol, ...(current.recentSearches ?? []).filter(item => item !== symbol)].slice(0, 4),
    }))
    dialog.current.close()
  }

  return <dialog className="app-dialog stock-search" ref={dialog} aria-labelledby="stock-search-title"
    onClose={() => setScope('all')}>
    <div className="stock-search-panel">
      <header className="stock-search-header">
        <h2 id="stock-search-title">Search stocks</h2>
        <button type="button" className="secondary" onClick={() => dialog.current.close()}>Close</button>
      </header>
      <label className="stock-search-input">
        <span className="visually-hidden">Stock symbol or company</span>
        <MarketIcon name="search" />
        <input ref={input} className="control" type="search" placeholder="Symbol or company"
          value={query} onChange={event => setQuery(event.target.value)} />
      </label>
      <div className="segments stock-search-scope" role="group" aria-label="Search scope">
        <button type="button" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>All stocks</button>
        <button type="button" aria-pressed={scope === 'saved'} onClick={() => setScope('saved')}>Watchlist</button>
      </div>
      {recentStocks.length > 0 && <section aria-labelledby="recent-stock-searches">
        <div className="section-heading">
          <h3 id="recent-stock-searches">Recent searches</h3>
          <button type="button" className="secondary" onClick={() => {
            update(current => ({ ...current, recentSearches: [] }))
            input.current.focus()
          }}>Clear</button>
        </div>
        <SearchResults items={recentStocks} onPick={pick} />
      </section>}
      <section aria-labelledby="stock-search-results">
        <h3 id="stock-search-results" role="status">{query.trim() ? results.length + ' matching stocks' : scope === 'all' ? 'All stocks' : 'Watchlist'}</h3>
        {results.length ? <SearchResults items={results} onPick={pick} /> : <p className="stock-search-empty muted">
          {scope === 'saved' && !query.trim() ? 'Save a stock to find it here.' : 'No matches. Try another symbol or company.'}
        </p>}
      </section>
    </div>
  </dialog>
}

export default function Market({ watchlist, recent, update }) {
  const [savedOnly, setSavedOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [order, setOrder] = useState('symbol')
  const [searchQuery, setSearchQuery] = useState('')
  const dialog = useRef(null)
  const searchInput = useRef(null)
  const directory = useRef(null)
  const visible = stocks.filter(item => (!savedOnly || watchlist.includes(item.symbol)) && matchesStock(item, query)).sort(sorts[order])

  function openSearch() {
    setSearchQuery('')
    dialog.current.showModal()
    searchInput.current.focus()
  }

  return <div className="page market-dashboard">
    <PageHeader title="Stocks" description="Explore stocks, compare price moves, and practice trading.">
      <button className="icon-action" type="button" aria-label="Search stocks" aria-haspopup="dialog"
        onClick={openSearch}><MarketIcon name="search" /></button>
      <button className="icon-action" type="button" aria-label="Show watchlist"
        onClick={() => {
          setSavedOnly(true)
          setQuery('')
          directory.current?.focus({ preventScroll: true })
          directory.current?.firstElementChild?.scrollIntoView({ block: 'nearest' })
        }}>
        <MarketIcon name="watchlist" />
      </button>
    </PageHeader>

    <StockSearch dialog={dialog} input={searchInput} query={searchQuery} setQuery={setSearchQuery}
      recent={recent} watchlist={watchlist} update={update} />
    <div className="market-desktop-only"><MarketTicker /></div>

    <section className="market-mobile-overview" aria-label="Market highlights">
      <div className="market-featured">
        {featured.map(stock => <a className="market-feature" key={stock.symbol} href={'#/stocks/' + stock.symbol}>
          <StockIdentity stock={stock} />
          <span className="market-feature-quote numeric">
            <b>{money(priceOf(stock))}</b>
            <PriceChange change={stock.change} />
          </span>
          <Sparkline stock={stock} />
        </a>)}
      </div>
      <div className="market-benchmark">
        <div className="market-benchmark-content">
          <div className="market-benchmark-quote numeric">
            <p className="muted small">Market overview · Demo</p>
            <h2>{benchmark.symbol}</h2>
            <div><b>{benchmark.price.toLocaleString('en-US', { minimumFractionDigits: 2 })}</b> <PriceChange change={benchmark.change} /></div>
          </div>
          <Sparkline stock={benchmark} />
        </div>

      </div>
    </section>

    <section ref={directory} tabIndex={-1} className="card group market-directory" aria-labelledby="market-title">
      <div className="market-list-heading">
        <h2 id="market-title">Stock list <small className="muted numeric">({visible.length})</small></h2>
        <div className="segments" role="group" aria-label="Stock list">
          <button type="button" aria-pressed={!savedOnly} onClick={() => setSavedOnly(false)}>All stocks</button>
          <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(true)}>Watchlist</button>
        </div>
      </div>
      <div className="market-filters">
        <label className="market-search-field"><span>Search stocks</span><MarketIcon name="search" />
          <input className="control" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search stocks or companies" />
        </label>
        <label className="market-sort-field"><span>Sort by</span><MarketIcon name="sort" />
          <select className="control" value={order} onChange={event => setOrder(event.target.value)}>
          <option value="symbol">Symbol</option><option value="price">Highest price</option><option value="change">Largest gain</option>
        </select></label>
      </div>
      <div className="market-stock-row market-column-labels muted small" aria-hidden="true" data-empty={visible.length === 0}>
        <span>Company</span><span className="market-desktop-only">1D chart</span><span className="market-desktop-only">Price · 1D change</span><span className="mobile-market-only">Price</span><span className="mobile-market-only">1D change</span>
      </div>
      {visible.length > 0 ? <ul className="rows market-results">{visible.map(item => <li key={item.symbol}>
        <a className="stock-link market-stock-row" href={'#/stocks/' + item.symbol}>
          <StockIdentity stock={item} /><Sparkline stock={item} />
          <span className="numeric market-stock-price">
            <span>{money(priceOf(item))}</span><PriceChange change={item.change} />
          </span>
        </a>
      </li>)}</ul> : <p className="muted market-results">{savedOnly && !query.trim() ? 'Your watchlist is empty. Open a stock to add it.' : 'No stocks match your search. Try another name or symbol.'}</p>}
    </section>

  </div>
}
