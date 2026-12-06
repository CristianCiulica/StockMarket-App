import hashlib
import json
from contextlib import asynccontextmanager
from datetime import datetime
import logging
from threading import Lock
from time import monotonic
from typing import Literal

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import pandas as pd
import torch

from intraday import ARTIFACT, CALENDAR, MODELS, SNAPSHOT, STEP, TZ, WINDOW, download, features, prepare


class DirectionMetrics(BaseModel):
    n: int
    tp: int
    fp: int
    tn: int
    fn: int
    accuracy: float
    precision: float | None
    recall: float | None
    specificity: float | None
    f1: float | None


class Estimate(BaseModel):
    model: str
    expectedReturnPct: float
    estimatedExitPrice: float
    historicalMaePp: float
    historicalDirection: DirectionMetrics | None = None


class Forecast(BaseModel):
    symbol: str
    currency: str
    mode: Literal["live", "demo"]
    horizon: Literal["short", "medium", "long"]
    modelVersion: str
    timezone: str
    entryAt: datetime
    targetAt: datetime
    entryPrice: float
    intervalMinutes: int
    estimates: list[Estimate]


@asynccontextmanager
async def lifespan(app):
    torch.set_num_threads(1)
    if not ARTIFACT.exists():
        raise RuntimeError("Run 'python intraday.py --download' before starting the API")
    bundle = torch.load(ARTIFACT, map_location="cpu", weights_only=True)
    if (bundle["symbol"], bundle["version"], bundle["window"]) != ("AAPL", "aapl-5m-horizons-v2", WINDOW):
        raise RuntimeError("Incompatible model checkpoint")
    networks = {}
    for horizon, params in bundle["horizons"].items():
        networks[horizon] = {}
        for cls in MODELS:
            model = cls(WINDOW)
            model.load_state_dict(params["models"][cls.__name__]["weights"])
            networks[horizon][cls.__name__] = model.eval()
    app.state.bundle, app.state.networks = bundle, networks
    yield


app = FastAPI(title="StockMarket · AI price predictions", version="1", lifespan=lifespan)
lock = Lock()
cached = (0.0, b"")


def latest_data():
    global cached
    with lock:
        if monotonic() >= cached[0] or not cached[1]:
            payload = download("5d")
            cached = (monotonic() + 15, payload)
        return cached[1]


def reject(status, code):
    raise HTTPException(status_code=status, detail={"code": code})


@app.get("/api/v1/predictions/{symbol}", response_model=Forecast)
def predict(symbol: str, mode: Literal["live", "demo"] = "live",
            horizon: Literal["short", "medium", "long"] = "medium"):
    if symbol.upper() != "AAPL":
        reject(404, "UNSUPPORTED_SYMBOL")
    now = pd.Timestamp.now(tz=TZ)
    if mode == "live":
        schedule = CALENDAR.schedule(now.date(), now.date())
        if schedule.empty or not schedule.iloc[0].market_open <= now < schedule.iloc[0].market_close:
            reject(409, "MARKET_CLOSED")
    try:
        payload = latest_data() if mode == "live" else SNAPSHOT.read_bytes()
        if mode == "demo":
            # Use the last completed candle in the training snapshot as the demo entry.
            if hashlib.sha256(payload).hexdigest() != app.state.bundle["source_sha256"]:
                reject(503, "DEMO_SNAPSHOT_MISMATCH")
            last = json.loads(payload)["chart"]["result"][0]["timestamp"][-1]
            now = min(now, pd.Timestamp(last, unit="s", tz=TZ) + STEP)
        prices, following = prepare(payload, now)
    except HTTPException:
        raise
    except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
        logging.getLogger(__name__).warning("Quote source unavailable: %s", type(exc).__name__)
        reject(503, "QUOTES_UNAVAILABLE")
    entry = prices.last_valid_index()
    if entry is None or (mode == "live" and (entry != now.floor("5min") or entry.date() != now.date())):
        reject(503, "FRESH_QUOTE_UNAVAILABLE")
    if entry not in following[horizon]:
        reject(409, "SAME_TIME_UNAVAILABLE_NEXT_SESSION")
    values = features(prices, prices.index.get_loc(entry))
    if values is None:
        reject(503, "INCOMPLETE_HISTORY")
    bundle = app.state.bundle["horizons"][horizon]
    if mode == "demo" and entry.date().isoformat() < bundle["test_start"]:
        reject(503, "NO_HOLDOUT_QUOTE")
    x = torch.tensor((values-bundle["x_mean"])/bundle["x_std"], dtype=torch.float32).reshape(1, WINDOW, 1)
    price = float(prices.at[entry])
    estimates = []
    with torch.inference_mode():
        for name, model in app.state.networks[horizon].items():
            ret = model(x).item()*bundle["y_std"] + bundle["y_mean"]
            estimates.append(Estimate(model=name, expectedReturnPct=round(ret*100, 4),
                                      estimatedExitPrice=round(price*(1+ret), 4),
                                      historicalMaePp=round(bundle["models"][name]["mae_pp"], 4),
                                      historicalDirection=bundle["models"][name].get("direction")))
    return Forecast(symbol="AAPL", currency="USD", mode=mode, horizon=horizon, modelVersion=app.state.bundle["version"],
                    timezone=TZ, entryAt=entry, targetAt=following[horizon][entry], entryPrice=price,
                    intervalMinutes=5, estimates=estimates)
