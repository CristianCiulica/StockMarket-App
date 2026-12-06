import { useState } from 'react'
import { money, percent, priceOf, stocks, trend } from '../market'

export default function Market({ watchlist }) {
  const [query, setQuery] = useState('')
  const [savedOnly, setSavedOnly] = useState(false)
  const normalized = query.trim().toLocaleLowerCase('ro')
  const visible = stocks.filter(stock => (!savedOnly || watchlist.includes(stock.symbol))
    && (stock.symbol + ' ' + stock.name).toLocaleLowerCase('ro').includes(normalized))

  return <div className="stack">
    <header className="tight">
      <h1>Piață</h1>
      <p className="muted">Explorează acțiunile și simulează tranzacții cu bani virtuali.</p>
    </header>
    <section className="group" aria-labelledby="market-title">
      <div className="market-controls">
        <label>Caută o acțiune
          <input className="control" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Nume sau simbol" />
        </label>
        <div className="segments" role="group" aria-label="Filtrează acțiunile">
          <button type="button" aria-pressed={!savedOnly} onClick={() => setSavedOnly(false)}>Toate</button>
          <button type="button" aria-pressed={savedOnly} onClick={() => setSavedOnly(true)}>Urmărite</button>
        </div>
      </div>
      <div className="card">
        <h2 id="market-title">Acțiuni</h2>
        {visible.length ? <ul className="rows">{visible.map(stock => <li key={stock.symbol}>
          <a className="row stock-link" href={'#/actiuni/' + stock.symbol}>
            <span><b>{stock.symbol}</b><br /><span className="muted small">{stock.name}</span></span>
            <span className="numeric">{money(priceOf(stock))}<br />
              <span className={'pill ' + trend(stock.change)}>{percent(stock.change / 100)}</span>
            </span>
          </a>
        </li>)}</ul> : <div className="group">
          <p className="muted">{normalized ? 'Nu am găsit acțiuni. Încearcă alt nume sau simbol.' : 'Nu urmărești nicio acțiune. Alege una din Piață.'}</p>
          <button className="secondary" onClick={() => { setQuery(''); setSavedOnly(false) }}>Vezi toate acțiunile</button>
        </div>}
      </div>
    </section>
  </div>
}
