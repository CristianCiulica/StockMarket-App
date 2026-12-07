import { useRef, useState } from 'react'
import PageHeader from '../PageHeader'
import { money } from '../market'

export default function Profile({ demo, update }) {
  const { profile, cash, positions, trades, watchlist } = demo
  const settings = useRef(null)
  const [name, setName] = useState(profile ?? '')
  const [message, setMessage] = useState('')
  const cleanName = name.trim()
  const changed = cleanName !== (profile ?? '')
  const openPositions = Object.values(positions).filter(position => position.quantity > 0).length
  const initials = profile?.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('en-US') ?? 'D'

  function save(event) {
    event.preventDefault()
    if (!cleanName || !changed) return
    update(current => ({ ...current, profile: cleanName }))
    settings.current.close()
    setMessage('Display name saved.')
  }

  return <div className="page account-page">
    <PageHeader title="Account" description="Your profile and paper trading account." />

    <section className="card account-overview" aria-label="Demo account overview">
      <div className="account-identity">
        <span className="account-avatar" aria-hidden="true">{initials}</span>
        <div>
          <h2>{profile ?? 'Demo trader'}</h2>
          <p className="muted small">Paper trading profile</p>
        </div>
        <button className="secondary account-manage" type="button" aria-haspopup="dialog" onClick={() => {
          setName(profile ?? '')
          settings.current.showModal()
        }}>Manage profile</button>
      </div>
      <dl className="account-balance numeric">
        <div><dt className="muted small">Available cash</dt><dd className="price">{money(cash)}</dd></div>
        <div><dt className="muted small">Currency</dt><dd>USD</dd></div>
      </dl>
    </section>
    <div role="status">{message && <p className="notice confirmation">{message}</p>}</div>

    <section className="account-workspace group" aria-labelledby="account-workspace-title">
      <h2 id="account-workspace-title">Trading workspace</h2>
      <div className="account-tiles">
        <a className="card stock-link account-tile" href="#/portfolio">
          <span className="account-count numeric">{openPositions}</span>
          <span><b>Portfolio</b><small className="muted">{openPositions === 1 ? 'Open position' : 'Open positions'}</small></span>
          <span className="link-chevron" aria-hidden="true" />
        </a>
        <a className="card stock-link account-tile" href="#/activity">
          <span className="account-count numeric">{trades.length}</span>
          <span><b>Activity</b><small className="muted">{trades.length === 1 ? 'Demo trade' : 'Demo trades'}</small></span>
          <span className="link-chevron" aria-hidden="true" />
        </a>
      </div>
      <ul className="rows card account-links">
        <li><a className="row stock-link account-link" href="#/market">
          <span><b>Explore stocks</b><small className="muted">Quotes, watchlist and stock analysis</small></span>
          <span className="account-link-end"><small className="muted numeric">{watchlist.length} saved</small><span className="link-chevron" aria-hidden="true" /></span>
        </a></li>
        <li><a className="row stock-link account-link" href="#/predictions">
          <span><b>AI Forecasts</b><small className="muted">Compare four models on historical data</small></span>
          <span className="link-chevron" aria-hidden="true" />
        </a></li>
      </ul>
      <p className="muted small">Your demo profile, watchlist, and trades are stored in this browser.</p>
    </section>

    <dialog className="app-dialog card stock-dialog account-settings" ref={settings} aria-labelledby="account-profile-title">
      <div className="section-heading">
        <h2 id="account-profile-title">Profile settings</h2>
        <button className="secondary" type="button" onClick={() => settings.current.close()}>Close</button>
      </div>
      <form className="group" onSubmit={save}>
        <label>Display name
          <input className="control" autoComplete="nickname" value={name}
            onChange={event => setName(event.target.value)} maxLength={60} required placeholder="Enter your name" />
        </label>
        <button className="primary" type="submit" disabled={!cleanName || !changed}>Save display name</button>
      </form>
      {profile && <button className="secondary account-text-action" type="button" onClick={() => {
        update(current => ({ ...current, profile: null }))
        settings.current.close()
        setMessage('Profile signed out. Your demo trades and positions are still saved.')
      }}>Sign out of demo profile</button>}
    </dialog>
  </div>
}
