"""Load at most one hour of completed regular-session market data per snapshot."""
from datetime import datetime, timedelta, timezone
from functools import lru_cache
import json
from math import isfinite
from os import getenv
from statistics import mean
from threading import Lock
from time import monotonic
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

import pandas_market_calendars as market_calendars

from commentary import Sentiment, Snapshot

UTC = timezone.utc
ET = ZoneInfo("America/New_York")
STEP = timedelta(minutes=5)
HOUR = 12 * STEP
MAX_BAR_AGE = timedelta(minutes=25)
MAX_SENTIMENT_AGE = timedelta(hours=36)
CALENDAR = market_calendars.get_calendar("NASDAQ")
lock = Lock()


class LatestNotConfigured(Exception):
    pass


def json_get(url, headers):
    with urlopen(Request(url, headers=headers), timeout=12) as response:
        return json.load(response)


def read_bars(ticker, beginning, end, key):
    url = f"https://api.massive.com/v2/aggs/ticker/{ticker}/range/5/minute/{beginning}/{end}?limit=5000"
    payload = json_get(url, {"Authorization": f"Bearer {key}"})
    if payload.get("status") not in {"OK", "DELAYED"} or "next_url" in payload:
        raise ValueError("Incomplete market data")
    return {
        datetime.fromtimestamp(row["t"] / 1000, UTC) + STEP: (row["c"], row.get("v"))
        for row in payload.get("results", [])
    }


def volume_at(bars, end):
    amounts = [bars.get(end - offset * STEP, (None, None))[1] for offset in range(12)]
    return sum(amounts) if all(value is not None and value >= 0 for value in amounts) else None


def market_snapshot(stock, benchmark, schedule, now, symbol):
    opening, closing = (value.to_pydatetime() for value in schedule.iloc[-1])
    matching = [
        end for end in stock.keys() & benchmark.keys()
        if opening + HOUR + STEP <= end <= min(now, closing)
        and end - HOUR in stock and end - HOUR in benchmark
    ]
    if not matching:
        raise ValueError("A completed one-hour window is not available yet")
    end = max(matching)
    if min(now, closing) - end > MAX_BAR_AGE:
        raise ValueError("A recent market snapshot is unavailable")
    previous = end - HOUR
    prices = (stock[end][0], stock[previous][0], benchmark[end][0], benchmark[previous][0])
    if not all(isfinite(price) and price > 0 for price in prices):
        raise ValueError("Invalid market prices")
    stock_end, stock_start, benchmark_end, benchmark_start = prices
    opening_offset = end - opening
    historical_volume = [
        volume_at(stock, old_open.to_pydatetime() + opening_offset)
        for old_open, old_close in schedule.iloc[:-1].itertuples(index=False, name=None)
        if old_open + opening_offset <= old_close
    ]
    history = [value for value in historical_volume if value is not None and value > 0]
    volume = volume_at(stock, end)
    ratio = volume / mean(history) if volume and len(history) >= 5 else None
    return end, Snapshot(
        asOf=now,
        symbol=symbol,
        stockReturnPct=(stock_end / stock_start - 1) * 100,
        benchmarkReturnPct=(benchmark_end / benchmark_start - 1) * 100,
        relativeVolume=ratio,
    )


@lru_cache(maxsize=1)
def _load_sentiment(time_bucket):
    key = getenv("APISH_KEY")
    if not key:
        return None
    try:
        payload = json_get(
            "https://api.api.sh/cnn/v1/markets?history=false&raw=0&fresh=1",
            {"x-api-key": key},
        )
        return Sentiment(
            score=payload["score"], previousClose=payload.get("previous_close"),
            rating=payload["rating"].lower(), observedAt=payload["updated"],
            source="CNN Fear & Greed via API.SH",
        )
    except (OSError, ValueError, KeyError, TypeError, AttributeError):
        return None


@lru_cache(maxsize=16)
def _load_latest(symbol, time_bucket):
    now = datetime.now(UTC)
    date = now.astimezone(ET).date()
    beginning = date - timedelta(days=18)
    schedule = CALENDAR.schedule(start_date=beginning, end_date=date)
    schedule = schedule[schedule["market_open"] <= now]
    if schedule.empty:
        raise ValueError("No market session found")
    key = getenv("MASSIVE_API_KEY")
    if not key:
        raise LatestNotConfigured
    stock = read_bars(symbol, beginning, date, key)
    benchmark = read_bars("I:SPX", beginning, date, key)
    end, snapshot = market_snapshot(stock, benchmark, schedule, now, symbol)

    sentiment = _load_sentiment(int(monotonic() // 900))
    if sentiment and timedelta(0) <= now - sentiment.observedAt <= MAX_SENTIMENT_AGE:
        # Keep a close-of-session price report coherent with its sentiment observation.
        if now <= schedule.iloc[-1]["market_close"] or sentiment.observedAt <= end:
            snapshot = Snapshot.model_validate({**snapshot.model_dump(), "fearGreed": sentiment})
    return end, snapshot


def latest_snapshot(symbol):
    with lock:
        return _load_latest(symbol, int(monotonic() // 60))
