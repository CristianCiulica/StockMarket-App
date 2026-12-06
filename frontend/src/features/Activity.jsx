import { dateLabel, money } from '../market'

export default function Activity({ trades }) {
  return <div className="stack">
    <header className="tight"><h1>Activitate</h1><p className="muted">Cumpărările și vânzările tale virtuale.</p></header>
    <section className="card group" aria-label="Istoricul tranzacțiilor">
      {trades.length ? <ul className="rows">{trades.map(trade => <li className="row" key={trade.id}>
        <span><b>{trade.side === 'buy' ? 'Ai cumpărat' : 'Ai vândut'} {trade.quantity} × {trade.symbol}</b><br />
          <small className="muted">{dateLabel(trade.time)} · New York</small></span>
        <span className="numeric">{money(trade.total)}<br /><small className="muted">{money(trade.price)} / acțiune</small></span>
      </li>)}</ul> : <><p>Nu ai nicio tranzacție. Încearcă o cumpărare din Piață.</p><a className="secondary" href="#/piata">Mergi în Piață</a></>}
    </section>
  </div>
}
