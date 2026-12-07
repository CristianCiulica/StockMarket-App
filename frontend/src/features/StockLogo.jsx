const logos = import.meta.glob('../assets/stocks/*.{png,svg}', { eager: true, import: 'default' })

export default function StockLogo({ symbol }) {
  const asset = '../assets/stocks/' + symbol
  const logo = logos[asset + '.png'] ?? logos[asset + '.svg']
  return <span className="ticker-logo brand-tile" data-symbol={symbol} aria-hidden="true">
    {logo ? <img src={logo} alt="" /> : <small>{symbol.slice(0, 2)}</small>}
  </span>
}
