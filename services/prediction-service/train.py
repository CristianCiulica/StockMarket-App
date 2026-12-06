import copy
import csv
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from statistics import mean

import numpy as np
import torch
from torch import nn

from download import DATA, SOURCE
from models import LSTM, MLP, RNN, Transformer

WINDOW = 20
SEEDS = (7, 17, 27)
OUT = Path(__file__).parent / "results"


def read_samples():
    series = json.loads(DATA.read_bytes())["chart"]["result"][0]
    days, prices = [], []
    for stamp, price in zip(series["timestamp"], series["indicators"]["adjclose"][0]["adjclose"], strict=True):
        if price is None or not np.isfinite(price) or price <= 0:
            raise ValueError("Cotație lipsă sau invalidă.")
        days.append(datetime.fromtimestamp(stamp, timezone.utc).date().isoformat())
        prices.append(price)
    if days != sorted(set(days)):
        raise ValueError("Ședințele trebuie să fie unice și ordonate cronologic.")
    prices = np.array(prices)
    returns = np.diff(prices) / prices[:-1]
    windows = np.lib.stride_tricks.sliding_window_view(returns, WINDOW + 1)
    target_dates = np.array(days[WINDOW + 1:])
    train = target_dates < "2023-01-01"
    valid = (target_dates >= "2023-01-01") & (target_dates < "2024-01-01")
    test = target_dates >= "2024-01-01"
    assert all(mask.any() for mask in (train, valid, test))
    prev, actual = prices[WINDOW:-1], prices[WINDOW + 1:]
    assert np.allclose(prev * (1 + windows[:, -1]), actual)
    center, scale = windows[train, -1].mean(), windows[train, -1].std()
    normalized = torch.tensor((windows - center) / scale, dtype=torch.float32)
    return normalized[:, :-1, None], normalized[:, -1], target_dates, prev, actual, center, scale, train, valid, test


def fit(model, x, y, train, valid, prev, actual, center, scale, seed):
    optimizer = torch.optim.Adam(model.parameters(), lr=0.001)
    loss = nn.MSELoss()
    train_ids = torch.tensor(np.flatnonzero(train))
    generator = torch.Generator().manual_seed(seed)
    best_mae, best_epoch, best_weights = float("inf"), 0, None
    for epoch in range(1, 31):
        model.train()
        order = train_ids[torch.randperm(len(train_ids), generator=generator)]
        for batch in order.split(64):
            optimizer.zero_grad()
            loss(model(x[batch]), y[batch]).backward()
            optimizer.step()
        model.eval()
        with torch.no_grad():
            estimated = model(x[valid]).numpy() * scale + center
        mae = np.abs(prev[valid] * (1 + estimated) - actual[valid]).mean()
        if mae < best_mae:
            best_mae, best_epoch = mae, epoch
            best_weights = copy.deepcopy(model.state_dict())
        if epoch - best_epoch >= 5:
            break
    model.load_state_dict(best_weights)
    return best_epoch, best_mae


def write_csv(name, rows):
    with (OUT / name).open("w", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=rows[0].keys())
        writer.writeheader()
        writer.writerows(rows)


def main():
    torch.set_num_threads(1)
    x, y, dates, prev, actual, center, scale, train, valid, test = read_samples()
    OUT.mkdir(exist_ok=True)
    scores, forecasts = [], []

    def record(name, seed, epoch, val_mae, estimated):
        error = estimated - actual[test]
        scores.append(dict(model=name, seed=seed, epoch=epoch, validation_mae=val_mae,
                           test_mae=np.abs(error).mean(), test_rmse=np.sqrt(np.mean(error**2))))
        forecasts.extend(dict(model=name, seed=seed, date=day, previous=p, actual=a, predicted=e)
                         for day, p, a, e in zip(dates[test], prev[test], actual[test], estimated, strict=True))

    record("Ultima inchidere", "", "", np.abs(prev[valid] - actual[valid]).mean(), prev[test])
    for cls in (MLP, RNN, Transformer, LSTM):
        for seed in SEEDS:
            torch.manual_seed(seed)
            model = cls(WINDOW)
            epoch, val_mae = fit(model, x, y, train, valid, prev, actual, center, scale, seed)
            with torch.no_grad():
                estimated = prev[test] * (1 + center + scale * model(x[test]).numpy())
            record(cls.__name__, seed, epoch, val_mae, estimated)
            torch.save(dict(weights=model.state_dict(), window=WINDOW, center=float(center),
                            scale=float(scale), model=cls.__name__), OUT / f"{cls.__name__}-{seed}.pt")
    write_csv("runs.csv", scores)
    write_csv("predictions.csv", forecasts)
    ranking = []
    for name in dict.fromkeys(row["model"] for row in scores):
        runs = [row for row in scores if row["model"] == name]
        ranking.append(dict(model=name, **{k: mean(r[k] for r in runs)
                                           for k in ("validation_mae", "test_mae", "test_rmse")}))
    ranking.sort(key=lambda row: row["test_mae"])
    write_csv("ranking.csv", ranking)
    metadata = dict(source=SOURCE, sha256=hashlib.sha256(DATA.read_bytes()).hexdigest(),
                    splits={k: [dates[m][0], dates[m][-1], int(m.sum())]
                            for k, m in (("train", train), ("validation", valid), ("test", test))})
    (OUT / "dataset.json").write_text(json.dumps(metadata, indent=2))
    print(metadata["splits"])
    for row in ranking:
        print(f"{row['model']:18} MAE {row['test_mae']:.4f}  RMSE {row['test_rmse']:.4f}")


if __name__ == "__main__":
    main()
