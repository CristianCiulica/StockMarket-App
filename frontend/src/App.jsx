import { useEffect, useRef, useState } from 'react'
import { loadDemo, saveDemo } from './demo'
import { findStock } from './market'
import Market from './features/Market'
import Stock from './features/Stock'
import Portfolio from './features/Portfolio'
import Activity from './features/Activity'
import Profile from './features/Profile'
import Predictions from './Predictions'
import PageHeader from './PageHeader'
import MobileNav from './MobileNav'
import './App.css'

const appName = 'Stocks'
const stockArtwork = import.meta.glob('./assets/stocks/*-hero.jpg', { eager: true, import: 'default' })

const navigation = [
  ['market', 'Explore'], ['portfolio', 'Portfolio'], ['predictions', 'AI Forecasts'],
  ['activity', 'Activity'], ['account', 'Account'],
]

function currentRoute() {
  const path = location.hash.slice(1) || location.pathname
  if (path === '/predictions' || path === '/') return path === '/' ? 'market' : 'predictions'
  return path.replace(/^\//, '')
}

export default function App() {
  const [route, setRoute] = useState(currentRoute)
  const [demo, update] = useState(loadDemo)
  const main = useRef(null)
  const [section, symbol] = route.split('/')
  const stock = section === 'stocks' ? findStock(symbol) : null
  const artwork = stock && stockArtwork[`./assets/stocks/${stock.symbol}-hero.jpg`]
  const active = stock ? 'market' : section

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
    const title = active === 'market' && !stock ? appName : stock?.name ?? navigation.find(([key]) => key === active)?.[1] ?? 'Page unavailable'
    document.title = title === appName ? appName : title + ' · ' + appName
  }, [active, stock])

  let page
  if (stock) page = <Stock key={stock.symbol} stock={stock} demo={demo} update={update} />
  else if (route === 'market') page = <Market watchlist={demo.watchlist} recent={demo.recentSearches ?? []} update={update} />
  else if (route === 'portfolio') page = <Portfolio demo={demo} />
  else if (route === 'activity') page = <Activity trades={demo.trades} />
  else if (route === 'predictions') page = <Predictions />
  else if (route === 'account') page = <Profile demo={demo} update={update} />
  else page = <PageHeader title="Page not found" description="Choose a page from the navigation to continue." />

  return <>
    <a className="skip" href="#content" onClick={event => { event.preventDefault(); main.current?.focus(); main.current?.scrollIntoView() }}>Skip to content</a>
    <header className="topbar">
      <div className="container topbar-inner">
        <a className="brand" href="#/market">{appName}</a>
        <nav aria-label="Main navigation">{navigation.map(([key, label]) =>
          <a key={key} href={'#/' + key} aria-current={active === key ? 'page' : undefined}>{label}</a>)}</nav>
      </div>
    </header>
    <main className={artwork ? 'container content stock-with-art' : 'container content'}
      data-stock-artwork={artwork ? stock.symbol : undefined}
      style={artwork ? { '--stock-artwork': `url("${artwork}")` } : undefined} id="content" tabIndex={-1} ref={main}>
      {page}
    </main>
    <footer className="container site-footer small muted">Demo account · Sample prices and historical forecasts</footer>
    <MobileNav navigation={navigation} active={active} />
  </>
}
