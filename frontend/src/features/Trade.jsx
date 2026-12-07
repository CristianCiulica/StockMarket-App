import { useState } from 'react'
import { executeTrade } from '../demo'
import { money, priceOf } from '../market'

export default function Trade({ stock, demo, update, initialSide }) {
  const [side, setSide] = useState(initialSide)
  const [quantity, setQuantity] = useState('1')
  const [notice, setNotice] = useState(null)
  const count = Number(quantity)
  const valid = Number.isSafeInteger(count) && count > 0 && Number.isSafeInteger(count * priceOf(stock))
  const total = valid ? count * priceOf(stock) : 0
  const held = demo.positions[stock.symbol]?.quantity ?? 0
  const sell = side === 'sell'
  const action = sell ? 'Sell' : 'Buy'

  function changeQuantity(value) {
    setQuantity(String(value))
    setNotice(null)
  }

  function submit(event) {
    event.preventDefault()
    if (!valid) return setNotice({ text: 'Enter a whole number of shares, at least 1.' })
    if (sell && count > held) return setNotice({ text: 'You can sell up to ' + held + ' shares.' })
    if (!sell && total > demo.cash) return setNotice({ text: 'Insufficient funds. Your available cash is ' + money(demo.cash) + '.' })
    update(current => executeTrade(current, stock, side, count))
    setNotice({ text: (sell ? 'Sold ' : 'Bought ') + count + ' × ' + stock.symbol + '.', success: true })
  }
  return <div className="group trade">
    <div className="segments trade-side" role="group" aria-label="Trade side">
      {[['buy', 'Buy'], ['sell', 'Sell']].map(([value, name]) =>
        <button key={value} type="button" aria-pressed={side === value} onClick={() => { setSide(value); setNotice(null) }}>{name}</button>)}
    </div>
    <form className="group" onSubmit={submit} noValidate>
      <div className="trade-shares">
        <label htmlFor="trade-quantity">Number of shares</label>
        <div className="trade-stepper">
          <input id="trade-quantity" className="control numeric" type="number" inputMode="numeric" min="1" step="1"
            value={quantity} onChange={event => changeQuantity(event.target.value)} />
          <button type="button" aria-label="Remove one share" disabled={valid && count === 1}
            onClick={() => changeQuantity(valid ? count - 1 : 1)}>−</button>
          <button type="button" aria-label="Add one share" disabled={valid && !Number.isSafeInteger((count + 1) * priceOf(stock))}
            onClick={() => changeQuantity(valid ? count + 1 : 1)}>+</button>
        </div>
      </div>
      <ul className="rows numeric">
        <li className="row"><span className="muted">{sell ? 'Shares available' : 'Available cash'}</span><span>{sell ? held + (held === 1 ? ' share' : ' shares') : money(demo.cash)}</span></li>
        <li className="row"><span className="muted">Estimated total (no fees)</span><b>{valid ? money(total) : '—'}</b></li>
      </ul>
      <button className="primary" type="submit">{valid ? `${action} ${count} ${count === 1 ? 'share' : 'shares'} for ${money(total)}` : `${action} shares`}</button>
      {notice && <p className={'notice ' + (notice.success ? 'confirmation' : '')} role={notice.success ? 'status' : 'alert'}>{notice.text}</p>}
    </form>
  </div>
}
