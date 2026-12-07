# Stocks frontend

A standalone React demo with sample stock prices and historical AI forecasts. A new account starts with $10,000 in virtual cash. The browser stores your profile, watchlist, positions, and trades.

## Run locally

```sh
npm ci
npm run dev
```

Open the address printed by Vite. Choose AAPL from Market, buy two shares, and check Portfolio and Activity. Open AI Forecasts to compare four models and switch between 1× and 2× virtual exposure.

## Routes

- `/#/market` opens the market and its stock ticker.
- `/#/stocks/AAPL` opens a stock chart and the demo trade form.
- `/#/portfolio` and `/#/activity` show positions and trade history.
- `/#/predictions` shows historical forecasts and model metrics.
- `/#/account` opens the local demo profile.

## Code layout

- `App.jsx` handles navigation and holds the demo state.
- `features/` contains the market, stock chart, trading, portfolio, activity, and profile screens.
- `market.js` provides sample prices, synthetic chart data, and formatting.
- `demo.js` updates cash and positions in cents and persists them in the browser.
- `Predictions.jsx` reads `forecast-demo.json`, an export of model forecasts and evaluation metrics for AAPL.
- `index.css` defines shared design tokens and controls. `App.css` defines layouts and navigation.

The existing API paths use English names, including `/api/auth/login`, `/api/accounts`, and `/api/v1/predictions/{symbol}`. The standalone demo uses local data.

Stock logos are bundled locally. Most are from the [Financial Modeling Prep logo CDN](https://images.financialmodelingprep.com/symbol/NVDA.png). The Alphabet wordmark is from [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Alphabet_Inc_Logo_2015.svg), and the JPMorgan Chase icon is from the [company website](https://www.jpmorganchase.com/etc.clientlibs/cws/clientlibs/clientlib-base/resources/jpmc/images/jpmc-favicon-152.png).

Open any stock and select **AI Analyze** for English market commentary from the local analysis service. **Buy** and **Sell** open the demo trade form directly from the stock price area. See the [analysis service README](../services/analysis-service/README.md) for training, startup, and data sources.
