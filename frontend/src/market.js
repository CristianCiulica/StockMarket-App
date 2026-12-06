export const stocks = [
  { symbol: 'AAPL', name: 'Apple', sector: 'Tehnologie', price: 212.48, change: 1.24 },
  { symbol: 'MSFT', name: 'Microsoft', sector: 'Tehnologie', price: 448.16, change: 0.63 },
  { symbol: 'NVDA', name: 'NVIDIA', sector: 'Semiconductori', price: 136.27, change: 2.38 },
  { symbol: 'AMZN', name: 'Amazon', sector: 'Comerț', price: 198.93, change: -0.72 },
  { symbol: 'GOOGL', name: 'Alphabet', sector: 'Tehnologie', price: 175.06, change: -1.08 },
  { symbol: 'TSLA', name: 'Tesla', sector: 'Auto', price: 248.50, change: 1.76 },
]

export const findStock = symbol => stocks.find(stock => stock.symbol === symbol)
export const money = cents => (cents / 100).toLocaleString('ro-RO', { style: 'currency', currency: 'USD' })
export const priceOf = stock => Math.round(stock.price * 100)
export const percent = value => value.toLocaleString('ro-RO', {
  style: 'percent', signDisplay: 'exceptZero', minimumFractionDigits: 2, maximumFractionDigits: 2,
})
export const trend = value => value > 0 ? 'up' : value < 0 ? 'down' : ''
export const dateLabel = value => new Intl.DateTimeFormat('ro-RO', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/New_York',
}).format(new Date(value))

const periods = { '1Z': [24, 6.5 / 24, 1], '1S': [30, 7, 2.5], '1L': [36, 30, 4], '1A': [64, 365, 10] }
export const chartPeriods = Object.keys(periods)

export function chartSeries(stock, period) {
  const [count, days, scale] = periods[period]
  const end = Date.parse('2026-12-04T21:00:00Z')
  const start = stock.price / (1 + stock.change * scale / 100)
  return Array.from({ length: count }, (_, i) => {
    const fraction = i / (count - 1)
    const variation = (Math.sin(i * 1.6) + Math.cos(i * .61)) * Math.sin(Math.PI * fraction) * scale * .002
    return {
      price: Math.round(100 * (start + (stock.price - start) * fraction + stock.price * variation)),
      time: end - (1 - fraction) * days * 86_400_000,
    }
  })
}
