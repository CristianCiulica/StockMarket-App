import { TabBar } from 'glisse'

const iconPaths = {
  market: 'M6 8V5m0 10v4m-2-4V8h4v7H4Zm8-7V4m0 10v3m-2-3V8h4v6h-4Zm8-5V3m0 12v5m-2-5V9h4v6h-4Z',
  portfolio: 'M4 8.5A2.5 2.5 0 0 1 6.5 6H18a2 2 0 0 1 2 2v2m-16-1.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3m-16-6.5L15 3m5 7h-3.5a2.5 2.5 0 0 0 0 5H20a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1Z',
  activity: 'M4.5 8h15m-4-4 4 4-4 4m4 4h-15m4-4-4 4 4 4',
  predictions: 'M6 19a8 8 0 1 1 12 0H6Zm1 2h10m-5-14c0 2.7 1.3 4 4 4-2.7 0-4 1.3-4 4 0-2.7-1.3-4-4-4 2.7 0 4-1.3 4-4Z',
  account: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-6-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-8.5 9a5.5 5.5 0 0 1 11 0',
}

export default function MobileNav({ navigation, active }) {
  const items = navigation.map(([value, label]) => ({
    value,
    label: value === 'predictions' ? 'Forecasts' : label,
    href: '#/' + value,
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={iconPaths[value]} />
    </svg>,
  }))

  return <div className="mobile-nav">
    <TabBar aria-label="Main navigation" items={items} value={active} />
  </div>
}
