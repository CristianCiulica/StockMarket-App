"""Price-return forecasting at the same exchange-local time next session."""
import argparse
import hashlib
import json
from datetime import timedelta
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
import pandas as pd
import pandas_market_calendars as mcal
import torch

from models import LSTM, MLP, RNN, Transformer

ROOT = Path(__file__).parent
SNAPSHOT = ROOT / "data/AAPL-5m.json"
ARTIFACT = ROOT / "results/intraday-horizons-v2.pt"
TZ = "America/New_York"
WINDOW = 12
STEP = pd.Timedelta(minutes=5)
HORIZONS = ("short", "medium", "long")
MODELS = (RNN, MLP, Transformer, LSTM)
CALENDAR = mcal.get_calendar("NASDAQ")


def download(period):
    url = f"https://query1.finance.yahoo.com/v8/finance/chart/AAPL?interval=5m&range={period}"
    with urlopen(Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=12) as response:
        return response.read()


def prepare(payload, now):
    series = json.loads(payload)["chart"]["result"][0]
    meta = series["meta"]
    if (meta["symbol"], meta["dataGranularity"], meta["currency"]) != ("AAPL", "5m", "USD"):
        raise ValueError("Unexpected market data")
    # Yahoo labels candles by start. The close is only known at the end.
    starts = pd.to_datetime(series["timestamp"], unit="s", utc=True).tz_convert(TZ)
    raw = pd.Series(series["indicators"]["quote"][0]["close"], index=starts + STEP, dtype=float)
    raw = raw[~raw.index.duplicated(keep="last")]
    schedule = CALENDAR.schedule(starts.min().date(), max(starts.max().date(), now.date()) + timedelta(days=12))
    following = {name: {} for name in HORIZONS}
    sessions = list(schedule.itertuples())
    days = [session.Index.date() for session in sessions]
    intervals = []
    for i, session in enumerate(sessions):
        opening, closing = session.market_open.tz_convert(TZ), session.market_close.tz_convert(TZ)
        ends = pd.date_range(opening + STEP, closing, freq=STEP)
        intervals.extend(ends)
        if opening > now:
            continue
        week = next((j for j in range(i+1, len(days)) if days[j] >= days[i]+timedelta(days=7)), None)
        for horizon, j in (("medium", i+1), ("long", week)):
            if j is None or j >= len(days):
                continue
            for end in ends:
                target = pd.Timestamp.combine(days[j], end.time()).tz_localize(TZ)
                if sessions[j].market_open < target <= sessions[j].market_close:
                    following[horizon][end] = target
    clock = pd.DatetimeIndex(intervals)
    following["short"] = dict(zip(clock[:-24], clock[24:], strict=True))
    prices = raw.reindex(clock[clock <= now])
    prices = prices.where(np.isfinite(prices) & (prices > 0))
    return prices, following


def features(prices, index):
    # Same input construction for training and serving. Calendar gaps with
    # missing bars are NaN; never fill a missing observation with future data.
    history = prices.iloc[max(0, index - WINDOW):index + 1].to_numpy()
    if len(history) == WINDOW + 1 and np.isfinite(history).all():
        return np.diff(history) / history[:-1]
    return None


def split_samples(prices, following):
    rows = []
    for i, (entry, price) in enumerate(prices.items()):
        target = following.get(entry)
        future = prices.get(target, np.nan)
        history = features(prices, i)
        if history is not None and np.isfinite(future):
            rows.append((entry.date(), target.date(), history, future / price - 1))
    days = sorted({row[0] for row in rows})
    if len(days) < 30:
        raise ValueError("Need at least 30 sessions")
    val_start, test_start = days[len(days)*7//10], days[len(days)*85//100]
    # Purge pairs that straddle a boundary, so no training label lands in validation.
    train_idx = [i for i,r in enumerate(rows) if r[1] < val_start]
    val_idx = [i for i,r in enumerate(rows) if r[0] >= val_start and r[1] < test_start]
    test_idx = [i for i,r in enumerate(rows) if r[0] >= test_start]
    x = torch.tensor(np.stack([r[2] for r in rows]), dtype=torch.float32).unsqueeze(-1)
    y = torch.tensor([r[3] for r in rows], dtype=torch.float32)
    return x, y, train_idx, val_idx, test_idx, val_start, test_start, max(r[1] for r in rows)


def fit_horizon(prices, following):
    x, y, train_idx, val_idx, test_idx, val_start, test_start, last_target = split_samples(prices, following)
    xm, xs = x[train_idx].mean().item(), x[train_idx].std().item()
    ym, ys = y[train_idx].mean().item(), y[train_idx].std().item()
    x = (x - xm) / xs
    bundle = dict(
                  x_mean=xm, x_std=xs, y_mean=ym, y_std=ys, models={},
                  baseline_mae_pp=y[test_idx].abs().mean().item()*100,
                  validation_start=str(val_start), test_start=str(test_start),
                  test_end=str(last_target), counts=list(map(len,(train_idx,val_idx,test_idx))))
    for cls in MODELS:
        torch.manual_seed(7)
        model = cls(WINDOW)
        optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
        best = float("inf")
        for epoch in range(20):
            model.train()
            for batch in torch.tensor(train_idx)[torch.randperm(len(train_idx))].split(128):
                optimizer.zero_grad()
                torch.nn.functional.mse_loss(model(x[batch]), (y[batch]-ym)/ys).backward()
                optimizer.step()
            model.eval()
            with torch.no_grad():
                error = (model(x[val_idx])*ys + ym - y[val_idx]).abs().mean().item()
            if error < best:
                best, best_epoch = error, epoch
                weights = {k:v.clone() for k,v in model.state_dict().items()}
            elif epoch - best_epoch >= 4:
                break
        model.load_state_dict(weights)
        with torch.no_grad():
            mae = (model(x[test_idx])*ys + ym - y[test_idx]).abs().mean().item()*100
        bundle["models"][cls.__name__] = dict(weights=weights, mae_pp=mae)
        print(cls.__name__, "test MAE (percentage points)", round(mae, 3))
    print("Train / validation / test samples:", bundle["counts"], "baseline MAE:", bundle["baseline_mae_pp"])
    return bundle


def score_direction(actual, predicted):
    # Positive class: strictly positive return. Zero belongs to the other class.
    up, signal = actual > 0, predicted > 0
    tp = int((up & signal).sum())
    tn = int((~up & ~signal).sum())
    fp = int((~up & signal).sum())
    fn = int((up & ~signal).sum())
    total = tp + tn + fp + fn

    def ratio(a, b):
        return a / b if b else None

    return dict(n=total, tp=tp, tn=tn, fp=fp, fn=fn, accuracy=(tp+tn)/total,
                precision=ratio(tp, tp+fp), recall=ratio(tp, tp+fn),
                specificity=ratio(tn, tn+fp), f1=ratio(2*tp, 2*tp+fp+fn))


def evaluate(bundle, prices, targets):
    report = {}
    for horizon, params in bundle["horizons"].items():
        x, y, _, _, test, _, start, end = split_samples(prices, targets[horizon])
        if (str(start), str(end), len(test)) != (params["test_start"], params["test_end"], params["counts"][2]):
            raise ValueError("Test period differs from checkpoint")
        x = (x[test] - params["x_mean"]) / params["x_std"]
        actual = y[test]
        report[horizon] = dict(testStart=str(start), testEnd=str(end),
                               alwaysUp=score_direction(actual, torch.ones_like(actual)), models={})
        for cls in MODELS:
            saved = params["models"][cls.__name__]
            net = cls(WINDOW)
            net.load_state_dict(saved["weights"])
            net.eval()
            with torch.inference_mode():
                predicted = net(x) * params["y_std"] + params["y_mean"]
            if not np.isclose((actual-predicted).abs().mean().item()*100, saved["mae_pp"], atol=1e-5):
                raise ValueError("Test MAE differs from checkpoint")
            metrics = score_direction(actual, predicted)
            saved["direction"] = metrics
            report[horizon]["models"][cls.__name__] = metrics
    return report


def train(payload, evaluate_only=False):
    torch.set_num_threads(1)
    prices, targets = prepare(payload, pd.Timestamp.now(tz=TZ))
    digest = hashlib.sha256(payload).hexdigest()
    if evaluate_only:
        bundle = torch.load(ARTIFACT, map_location="cpu", weights_only=True)
        if bundle["source_sha256"] != digest:
            raise ValueError("Dataset differs from checkpoint")
    else:
        bundle = dict(version="aapl-5m-horizons-v2", symbol="AAPL", window=WINDOW,
                      source_sha256=digest, horizons={})
        for horizon in HORIZONS:
            print(horizon)
            bundle["horizons"][horizon] = fit_horizon(prices, targets[horizon])
    report = evaluate(bundle, prices, targets)
    ARTIFACT.parent.mkdir(exist_ok=True)
    tmp = ARTIFACT.with_suffix(".tmp")
    torch.save(bundle, tmp)
    tmp.replace(ARTIFACT)
    ARTIFACT.with_name("direction-metrics.json").write_text(json.dumps(report, indent=2, allow_nan=False) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    options = parser.add_mutually_exclusive_group()
    options.add_argument("--evaluate-only", action="store_true", help="Score existing fitted weights on the saved test split")
    options.add_argument("--download", action="store_true", help="Refresh 60 sessions of 5-minute bars")
    args = parser.parse_args()
    payload = download("60d") if args.download else SNAPSHOT.read_bytes()
    train(payload, args.evaluate_only)
    if args.download:
        SNAPSHOT.parent.mkdir(exist_ok=True)
        SNAPSHOT.write_bytes(payload)
