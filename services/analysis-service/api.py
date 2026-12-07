"""Serve the trained model and a labeled, reproducible market demo."""
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException, Response
import torch

from commentary import VERSION, Snapshot, generate, load_model, render
from market_data import LatestNotConfigured, latest_snapshot

DEMO = Snapshot.model_validate({
    "symbol": "AAPL",
    "asOf": "2026-12-04T14:35:00-05:00",
    "stockReturnPct": 0.80,
    "benchmarkReturnPct": 0.20,
    "relativeVolume": 1.60,
    "fearGreed": {
        "score": 38,
        "previousClose": 32,
        "rating": "fear",
        "observedAt": "2026-12-04T14:30:00-05:00",
        "source": "Illustrative demo",
    },
})


# Illustrative one-hour returns and relative volumes per supported symbol.
DEMO_STOCKS = {
    "AAPL": (0.80, 1.60), "MSFT": (0.31, 1.20), "NVDA": (1.25, 1.80),
    "AMZN": (-0.42, 0.90), "GOOGL": (-0.56, 1.12), "TSLA": (0.94, 1.65),
    "AMD": (0.68, 1.32), "AVGO": (-0.29, 1.08), "JPM": (0.12, 0.96),
    "V": (-0.10, 0.86), "WMT": (0.18, 1.04), "COST": (-0.35, 1.16),
    "NFLX": (0.76, 1.23), "DIS": (-0.14, 0.92), "KO": (0.20, 1.02), "XOM": (-0.27, 1.15),
}


@asynccontextmanager
async def lifespan(app):
    torch.set_num_threads(2)
    app.state.model, app.state.vocabulary = load_model()
    yield


app = FastAPI(title="Stocks · Market commentary", lifespan=lifespan)


def explain(snapshot):
    tokens = generate(app.state.model, app.state.vocabulary, snapshot.context())
    text, valid = render(tokens, snapshot)
    return {
        "commentary": text,
        "generatedBy": "transformer" if valid else "rules",
        "modelVersion": VERSION,
        "snapshot": snapshot,
    }


@app.get("/api/v1/analysis/market")
def market(response: Response, mode: Literal["demo", "latest"] = "demo", symbol: str = "AAPL"):
    response.headers["Cache-Control"] = "no-store"
    symbol = symbol.upper()
    if symbol not in DEMO_STOCKS:
        raise HTTPException(status_code=404, detail="This stock is not supported.")
    if mode == "demo":
        stock_return, volume = DEMO_STOCKS[symbol]
        snapshot = Snapshot.model_validate({
            **DEMO.model_dump(), "symbol": symbol, "stockReturnPct": stock_return, "relativeVolume": volume,
        })
        return {**explain(snapshot), "mode": mode, "quotesAt": snapshot.asOf, "quoteSource": "Illustrative demo"}
    try:
        quotes_at, snapshot = latest_snapshot(symbol)
    except LatestNotConfigured as error:
        raise HTTPException(status_code=503, detail="Latest market data is not configured.") from error
    except (ValueError, OSError, KeyError, TypeError, ZeroDivisionError) as error:
        raise HTTPException(status_code=503, detail="Latest market data is unavailable.") from error
    return {**explain(snapshot), "mode": mode, "quotesAt": quotes_at, "quoteSource": "Massive"}
