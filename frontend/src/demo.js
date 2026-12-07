import { priceOf } from './market'

export const initialDemo = { cash: 1_000_000, positions: {}, trades: [], watchlist: [], recentSearches: [], profile: null }
const key = 'stockmarket-demo-v1'

export function loadDemo() {
  try {
    const saved = localStorage.getItem(key)
    return saved ? { ...initialDemo, ...JSON.parse(saved) } : initialDemo
  } catch {
    return initialDemo
  }
}

export function saveDemo(demo) {
  try {
    localStorage.setItem(key, JSON.stringify(demo))
  } catch {
    // The active demo remains usable if browser storage is unavailable.
  }
}

export function executeTrade(demo, stock, side, quantity) {
  const price = priceOf(stock)
  const total = quantity * price
  const selling = side === 'sell'
  const held = demo.positions[stock.symbol]?.quantity ?? 0
  if (!Number.isSafeInteger(quantity) || quantity <= 0 || !Number.isSafeInteger(total)) return demo
  if (selling ? quantity > held : total > demo.cash) return demo
  const previous = demo.positions[stock.symbol]?.cost ?? 0
  const remaining = held + (selling ? -quantity : quantity)
  const cost = selling ? Math.round(previous * remaining / held) : previous + total
  return {
    ...demo,
    cash: demo.cash + (selling ? total : -total),
    positions: { ...demo.positions, [stock.symbol]: { quantity: remaining, cost } },
    trades: [{ id: crypto.randomUUID(), time: new Date().toISOString(), symbol: stock.symbol, side, quantity, price, total }, ...demo.trades],
  }
}
