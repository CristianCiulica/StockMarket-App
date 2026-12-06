"""Simulate fixed exposure on the three forecast horizons using saved test predictions."""
import csv
import hashlib

import numpy as np
import pandas as pd
import torch

from intraday import ARTIFACT, HORIZONS, MODELS, SNAPSHOT, STEP, TZ, WINDOW, features, prepare

INITIAL_CASH = 10_000.0
PROFILES = {"standard": 1, "aggressive": 2}


def simulate(prices, opportunities, leverage):
    cash = peak = INITIAL_CASH
    drawdown = 0.0
    last_exit = None
    trades = []
    for decision, entry, exit_at, signal in opportunities:
        if cash <= 0 or signal <= 0 or (last_exit is not None and decision < last_exit):
            continue
        entry_price = prices.at[entry]
        exposure = cash * leverage
        # Revalue the same quantity throughout this trade; repay borrowing at exit.
        path = cash + exposure * (prices.loc[entry:exit_at].dropna().to_numpy() / entry_price - 1)
        peaks = np.maximum.accumulate(np.r_[peak, path])[1:]
        drawdown = max(drawdown, float((1 - path / peaks).max()))
        peak = float(peaks[-1])
        ending = float(path[-1])
        trades.append(dict(decision=decision, entry=entry, exit=exit_at, entry_price=entry_price,
                           exit_price=prices.at[exit_at], exposure=exposure, pnl=ending-cash, equity=ending))
        cash = ending
        last_exit = exit_at
    return dict(trades=len(trades), final_usd=cash, return_pct=100*(cash/INITIAL_CASH-1),
                max_drawdown_pct=100*drawdown), trades


def main():
    torch.set_num_threads(1)
    bundle = torch.load(ARTIFACT, weights_only=True, map_location="cpu")
    payload = SNAPSHOT.read_bytes()
    if hashlib.sha256(payload).hexdigest() != bundle["source_sha256"]:
        raise ValueError("Snapshot differs from training data")
    prices, targets = prepare(payload, pd.Timestamp.now(tz=TZ))
    prices = prices.loc[:prices.last_valid_index()]
    summary, ledger = [], []
    for horizon in HORIZONS:
        params = bundle["horizons"][horizon]
        times, inputs = [], []
        for i, decision in enumerate(prices.index):
            if decision.date().isoformat() < params["test_start"]:
                continue
            exit_at = targets[horizon].get(decision)
            entry = decision + STEP
            window = features(prices, i)
            if (window is None or exit_at is None or entry >= exit_at
                    or not np.isfinite(prices.get(entry, np.nan))
                    or not np.isfinite(prices.get(exit_at, np.nan))):
                continue
            times.append((decision, entry, exit_at))
            inputs.append(window)
        x = torch.tensor((np.stack(inputs)-params["x_mean"])/params["x_std"], dtype=torch.float32).reshape(-1, WINDOW, 1)
        signals = {"Always buy": np.ones(len(times))}
        for cls in MODELS:
            model = cls(WINDOW)
            model.load_state_dict(params["models"][cls.__name__]["weights"])
            model.eval()
            with torch.inference_mode():
                signals[cls.__name__] = model(x).numpy()*params["y_std"] + params["y_mean"]
        for name, returns in signals.items():
            opportunities = [(*t, signal) for t, signal in zip(times, returns, strict=True)]
            for profile, leverage in PROFILES.items():
                scores, trades = simulate(prices, opportunities, leverage)
                labels = dict(horizon=horizon, model=name, profile=profile, leverage=leverage)
                summary.append({**labels, **scores})
                ledger.extend({**labels, **trade} for trade in trades)
    for filename, rows in (("risk-summary.csv", summary), ("risk-trades.csv", ledger)):
        path = ARTIFACT.parent / filename
        with path.open("w", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
            writer.writeheader()
            writer.writerows(rows)


if __name__ == "__main__":
    main()
