export const stocks = [
  { symbol: 'AAPL', name: 'Apple', sector: 'Technology', price: 212.48, change: 1.24 },
  { symbol: 'MSFT', name: 'Microsoft', sector: 'Technology', price: 448.16, change: 0.63 },
  { symbol: 'NVDA', name: 'NVIDIA', sector: 'Semiconductors', price: 136.27, change: 2.38 },
  { symbol: 'AMZN', name: 'Amazon', sector: 'Retail', price: 198.93, change: -0.72 },
  { symbol: 'GOOGL', name: 'Alphabet', sector: 'Technology', price: 175.06, change: -1.08 },
  { symbol: 'TSLA', name: 'Tesla', sector: 'Automotive', price: 248.50, change: 1.76 },
  { symbol: 'AMD', name: 'AMD', sector: 'Semiconductors', price: 156.42, change: 1.08 },
  { symbol: 'AVGO', name: 'Broadcom', sector: 'Semiconductors', price: 231.28, change: -0.46 },
  { symbol: 'JPM', name: 'JPMorgan Chase', sector: 'Financials', price: 268.14, change: 0.42 },
  { symbol: 'V', name: 'Visa', sector: 'Financials', price: 341.20, change: -0.19 },
  { symbol: 'WMT', name: 'Walmart', sector: 'Retail', price: 97.31, change: 0.37 },
  { symbol: 'COST', name: 'Costco', sector: 'Retail', price: 982.15, change: -0.82 },
  { symbol: 'NFLX', name: 'Netflix', sector: 'Entertainment', price: 112.46, change: 1.51 },
  { symbol: 'DIS', name: 'Walt Disney', sector: 'Entertainment', price: 109.83, change: -0.35 },
  { symbol: 'KO', name: 'Coca-Cola', sector: 'Consumer staples', price: 68.74, change: 0.26 },
  { symbol: 'XOM', name: 'Exxon Mobil', sector: 'Energy', price: 111.36, change: -0.61 },
]

export const findStock = symbol => stocks.find(stock => stock.symbol === symbol)
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const signedUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })
export const money = cents => usd.format(cents / 100)
export const signedMoney = cents => signedUsd.format(cents / 100)
export const priceOf = stock => Math.round(stock.price * 100)
export const percent = value => value.toLocaleString('en-US', {
  style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2,
})
export const trend = value => value > 0 ? 'up' : value < 0 ? 'down' : ''
export const dateLabel = value => new Intl.DateTimeFormat('en-US', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York',
}).format(new Date(value))

export function groupTradeFills(trades) {
  const groups = []
  for (const trade of trades) {
    const group = groups.at(-1)
    if (group && group.symbol === trade.symbol && group.side === trade.side
        && group.price === trade.price && group.time.slice(0, 16) === trade.time.slice(0, 16)) {
      group.quantity += trade.quantity
      group.total += trade.total
      group.fills += 1
    } else {
      groups.push({ ...trade, fills: 1 })
    }
  }
  return groups
}

const periods = { '1D': [24, 6.5 / 24, 1], '1W': [30, 7, 2.5], '1M': [36, 30, 4], '3M': [44, 90, 6], '1Y': [64, 365, 10], '5Y': [78, 1825, 16] }
export const chartPeriods = Object.keys(periods)

function chartTimes(period) {
  const [count, days] = periods[period]
  const end = Date.parse('2026-12-04T21:00:00Z')
  return Array.from({ length: count }, (_, i) => end - (1 - i / (count - 1)) * days * 86_400_000)
}

export function chartSeries(stock, period) {
  const [count, , scale] = periods[period]
  const start = stock.price / (1 + stock.change * scale / 100)
  return chartTimes(period).map((time, i) => {
    const fraction = i / (count - 1)
    const variation = (Math.sin(i * 1.6) + Math.cos(i * .61)) * Math.sin(Math.PI * fraction) * scale * .002
    return {
      price: Math.round(100 * (start + (stock.price - start) * fraction + stock.price * variation)),
      time,
    }
  })
}

export function portfolioSeries(cash, positions, period) {
  const values = chartTimes(period).map(time => ({ time, price: cash }))
  for (const { stock, quantity } of positions) {
    chartSeries(stock, period).forEach(({ price }, i) => {
      values[i].price += price * quantity
    })
  }
  return values
}
