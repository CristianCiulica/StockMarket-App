import { useEffect, useRef, useState } from 'react'
import { loadDemo, saveDemo } from './demo'
import { findStock } from './market'
import Market from './features/Market'
import Stock from './features/Stock'
import Portfolio from './features/Portfolio'
import Activity from './features/Activity'
import Profile from './features/Profile'
import Predictions from './Predictions'
import './App.css'

const navigation = [
  ['piata', 'Piață'], ['portofoliu', 'Portofoliu'], ['activitate', 'Activitate'],
  ['predictii', 'Predicții AI'], ['cont', 'Cont'],
]

function currentRoute() {
  const path = location.hash.slice(1) || location.pathname
  if (path === '/predictions' || path === '/') return path === '/' ? 'piata' : 'predictii'
  return path.replace(/^\//, '')
}

export default function App() {
  const [route, setRoute] = useState(currentRoute)
  const [demo, update] = useState(loadDemo)
  const main = useRef(null)
  const [section, symbol] = route.split('/')
  const stock = section === 'actiuni' ? findStock(symbol) : null
  const active = stock ? 'piata' : section

  useEffect(() => {
    function navigate() {
      if (!location.hash.startsWith('#/')) return
      setRoute(currentRoute())
      window.scrollTo(0, 0)
      main.current?.focus({ preventScroll: true })
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])

  useEffect(() => saveDemo(demo), [demo])
  useEffect(() => {
    const title = stock?.name ?? navigation.find(([key]) => key === active)?.[1] ?? 'Pagină indisponibilă'
    document.title = title + ' · StockMarket'
  }, [active, stock])

  let page
  if (stock) page = <Stock key={stock.symbol} stock={stock} demo={demo} update={update} />
  else if (route === 'piata') page = <Market watchlist={demo.watchlist} />
  else if (route === 'portofoliu') page = <Portfolio demo={demo} />
  else if (route === 'activitate') page = <Activity trades={demo.trades} />
  else if (route === 'predictii') page = <Predictions />
  else if (route === 'cont') page = <Profile profile={demo.profile} update={update} />
  else page = <div className="group"><h1>Pagina nu există</h1><a className="secondary" href="#/piata">Înapoi în Piață</a></div>

  return <>
    <a className="skip" href="#continut" onClick={event => { event.preventDefault(); main.current?.focus(); main.current?.scrollIntoView() }}>Sari la conținut</a>
    <header className="topbar">
      <div className="container topbar-inner">
        <a className="brand" href="#/piata">StockMarket</a>
        <nav aria-label="Navigare principală">{navigation.map(([key, label]) =>
          <a key={key} href={'#/' + key} aria-current={active === key ? 'page' : undefined}>{label}</a>)}</nav>
      </div>
    </header>
    <main className="container content" id="continut" tabIndex={-1} ref={main}>
      {page}
    </main>
    <footer className="container site-footer small muted">Cont demo · Date de exemplu și predicții istorice</footer>
  </>
}
