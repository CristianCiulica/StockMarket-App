"""Simulare retrospectivă AAPL, cu decizie după închiderea ședinței precedente."""
import csv
import hashlib
import json
import math
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean

from download import DATA

OUT = Path(__file__).parent / "results"
START = 10_000.0
FEE = 0.0  # Simulare fără comisioane.
MODELS = ("MLP", "RNN", "Transformer", "LSTM")


def load_inputs():
    meta = json.loads((OUT / "dataset.json").read_text())
    payload = DATA.read_bytes()
    if hashlib.sha256(payload).hexdigest() != meta["sha256"]:
        raise ValueError("Istoricul s-a schimbat. Rulează train.py înainte de backtest.")
    series = json.loads(payload)["chart"]["result"][0]
    quotes = series["indicators"]["quote"][0]
    adjusted = series["indicators"]["adjclose"][0]["adjclose"]
    dates = [datetime.fromtimestamp(t, timezone.utc).date().isoformat() for t in series["timestamp"]]
    start, end, size = meta["splits"]["test"]
    market = {}
    for i, day in enumerate(dates):
        if start <= day <= end:
            # Convertim deschiderea pe aceeași scară ajustată ca închiderea.
            opening = quotes["open"][i] * adjusted[i] / quotes["close"][i]
            market[day] = (adjusted[i - 1], opening, adjusted[i])
            if not all(math.isfinite(p) and p > 0 for p in market[day]):
                raise ValueError(f"Preț invalid pe {day}")
    if len(market) != size:
        raise ValueError("Perioada prețurilor diferă de perioada predicțiilor.")

    predictions = {model: defaultdict(dict) for model in MODELS}
    with (OUT / "predictions.csv").open() as f:
        for row in csv.DictReader(f):
            model, day, seed = row["model"], row["date"], row["seed"]
            if model not in predictions:
                continue
            prev, _, close = market[day]
            values = predictions[model][day]
            pred = float(row["predicted"])
            if (seed in values or not math.isfinite(pred)
                    or not math.isclose(prev, float(row["previous"]))
                    or not math.isclose(close, float(row["actual"]))):
                raise ValueError(f"Predicție inconsistentă: {model}, {day}, {seed}")
            values[seed] = pred
    for model, daily in predictions.items():
        if daily.keys() != market.keys() or any(v.keys() != {"7", "17", "27"} for v in daily.values()):
            raise ValueError(f"Predicții lipsă pentru {model}.")
    return market, predictions


def simulate(strategy, market, predictions):
    cash, shares, peak, max_drawdown = START, 0.0, START, 0.0
    trades, daily = [], []
    last = next(reversed(market))
    for day, (previous, opening, close) in market.items():
        predicted = None
        buy = False
        if strategy in MODELS:
            predicted = mean(predictions[day].values())
            buy = predicted / previous > (1 + FEE) / (1 - FEE)
        elif strategy == "Buy and hold":
            buy = not shares

        if buy:
            shares = cash / (opening * (1 + FEE))
            fee = shares * opening * FEE
            cash = 0.0
            trades.append(dict(strategy=strategy, date=day, moment="open", side="BUY",
                               adjusted_price=opening, quantity=shares, fee=fee, cash_after=cash))
        if shares and (strategy in MODELS or day == last):
            fee = shares * close * FEE
            cash = shares * close - fee
            trades.append(dict(strategy=strategy, date=day, moment="close", side="SELL",
                               adjusted_price=close, quantity=shares, fee=fee, cash_after=cash))
            shares = 0.0
        equity = cash + shares * close
        peak = max(peak, equity)
        max_drawdown = max(max_drawdown, 1 - equity / peak)
        daily.append(dict(strategy=strategy, date=day, previous=previous, predicted=predicted,
                          adjusted_open=opening, adjusted_close=close, equity=equity, pnl=equity - START))
    assert shares == 0 and math.isclose(cash - START, daily[-1]["pnl"])
    summary = dict(strategy=strategy, balance=cash, pnl=cash - START, return_pct=100 * (cash / START - 1),
                   round_trips=len(trades) // 2, fees=sum(t["fee"] for t in trades),
                   max_drawdown_pct=100 * max_drawdown)
    return summary, trades, daily


def save(name, rows):
    with (OUT / name).open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def main():
    market, predictions = load_inputs()
    ranking, ledger, balances = [], [], []
    for strategy in (*MODELS, "Buy and hold", "Cash"):
        result, trades, daily = simulate(strategy, market, predictions.get(strategy, {}))
        ranking.append(result)
        ledger.extend(trades)
        balances.extend(daily)
    ranking.sort(key=lambda r: r["balance"], reverse=True)
    save("backtest_summary.csv", ranking)
    save("backtest_trades.csv", ledger)
    save("backtest_daily.csv", balances)
    for r in ranking:
        print(f"{r['strategy']:12} {r['balance']:10.2f} USD | {r['return_pct']:+7.2f}% | {r['round_trips']} perechi")


if __name__ == "__main__":
    main()
