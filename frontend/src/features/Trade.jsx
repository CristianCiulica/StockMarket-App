import { useState } from 'react'
import { executeTrade } from '../demo'
import { money, priceOf } from '../market'

export default function Trade({ stock, demo, update }) {
  const [side, setSide] = useState('buy')
  const [quantity, setQuantity] = useState('1')
  const [notice, setNotice] = useState(null)
  const count = Number(quantity)
  const valid = Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(count * priceOf(stock))
  const total = valid ? count * priceOf(stock) : 0
  const held = demo.positions[stock.symbol]?.quantity ?? 0
  const sell = side === 'sell'
  function submit(event) {
    event.preventDefault()
    if (!valid) return setNotice({ text: 'Introdu un număr întreg de acțiuni, de cel puțin 1.' })
    if (sell && count > held) return setNotice({ text: 'Poți vinde cel mult ' + held + ' acțiuni.' })
    if (!sell && total > demo.cash) return setNotice({ text: 'Nu ai destui bani. Ai disponibil ' + money(demo.cash) + '.' })
    update(current => executeTrade(current, stock, side, count))
    setNotice({ text: (sell ? 'Ai vândut ' : 'Ai cumpărat ') + count + ' × ' + stock.symbol + '.', success: true })
  }
  return <section className="card group trade" aria-labelledby="trade-title">
    <h2 id="trade-title">Tranzacție demo</h2>
    <div className="segments" role="group" aria-label="Tipul tranzacției">
      {[['buy', 'Cumpără'], ['sell', 'Vinde']].map(([value, name]) =>
        <button key={value} type="button" aria-pressed={side === value} onClick={() => { setSide(value); setNotice(null) }}>{name}</button>)}
    </div>
    <form className="group" onSubmit={submit} noValidate>
      <label>Număr de acțiuni
        <input className="control numeric" type="number" inputMode="numeric" min="1" step="1" value={quantity}
          onChange={event => { setQuantity(event.target.value); setNotice(null) }} />
      </label>
      <ul className="rows numeric">
        <li className="row"><span className="muted">Disponibil</span><span>{sell ? held + ' acțiuni' : money(demo.cash)}</span></li>
        <li className="row"><span className="muted">Total · comision zero</span><b>{valid ? money(total) : '—'}</b></li>
      </ul>
      <button className="primary" type="submit">{sell ? 'Vinde' : 'Cumpără'} {valid ? count + ' × ' : ''}{stock.symbol}</button>
      {notice && <p className={'notice ' + (notice.success ? 'confirmation' : '')} role={notice.success ? 'status' : 'alert'}>{notice.text}</p>}
    </form>
  </section>
}
