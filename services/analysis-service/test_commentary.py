from datetime import timedelta
import re
import unittest
from unittest.mock import patch

from fastapi import HTTPException, Response
from pydantic import ValidationError
import torch

from api import DEMO, app, market
from commentary import Snapshot, generate, load_model, render, tokenize
from market_data import CALENDAR, HOUR, STEP, LatestNotConfigured, _load_sentiment, market_snapshot

torch.set_num_threads(2)


class CommentaryTests(unittest.TestCase):
    def test_api_serves_trained_english_commentary(self):
        app.state.model, app.state.vocabulary = load_model()
        report = market(Response())
        self.assertEqual(report["mode"], "demo")
        self.assertEqual(report["generatedBy"], "transformer")
        self.assertIn("0.80%", report["commentary"])
        self.assertIn("+0.20%", report["commentary"])
        self.assertIn("38/100 (Fear)", report["commentary"])
        self.assertIn("up from 32", report["commentary"])
        self.assertFalse(re.search(r"\brose\b", report["commentary"], re.I))

    def test_each_frontend_stock_has_its_own_demo_commentary(self):
        from pathlib import Path
        from api import DEMO_STOCKS

        catalog = Path(__file__).resolve().parents[2] / "frontend/src/market.js"
        symbols = set(re.findall(r"symbol: '([A-Z]+)'", catalog.read_text()))
        self.assertEqual(symbols, set(DEMO_STOCKS))
        app.state.model, app.state.vocabulary = load_model()
        for symbol in symbols:
            with self.subTest(symbol=symbol):
                report = market(Response(), symbol=symbol)
                self.assertEqual(report["snapshot"].symbol, symbol)
                self.assertTrue(report["commentary"].startswith(symbol + " "))
                self.assertIn("Fear & Greed", report["commentary"])
        with self.assertRaises(HTTPException) as error:
            market(Response(), symbol="unknown")
        self.assertEqual(error.exception.status_code, 404)

    def test_fallback_rejects_mismatched_facts(self):
        snapshot = Snapshot.model_validate({
            **DEMO.model_dump(), "stockReturnPct": -0.5,
            "relativeVolume": None, "fearGreed": None,
        })
        text, valid = render(tuple(tokenize("{symbol} gained {stock_gain}.")), snapshot)
        self.assertFalse(valid)
        self.assertIn("AAPL fell 0.50%", text)
        self.assertIn("trailing the S&P 500", text)
        self.assertIn("Fear & Greed data was unavailable.", text)
        self.assertNotIn("volume", text)

    def test_model_handles_market_and_sentiment_moving_apart(self):
        model, vocabulary = load_model()
        data = DEMO.model_dump()
        data["stockReturnPct"] = -0.8
        data["benchmarkReturnPct"] = -1.2
        data["fearGreed"]["score"] = 65
        data["fearGreed"]["rating"] = "greed"
        snapshot = Snapshot.model_validate(data)
        text, valid = render(generate(model, vocabulary, snapshot.context()), snapshot)
        self.assertTrue(valid)
        self.assertIn("0.80%", text)
        self.assertIn("-1.20%", text)
        self.assertIn("65/100 (Greed)", text)

    def test_rejects_sentiment_from_the_future(self):
        data = DEMO.model_dump()
        data["fearGreed"]["observedAt"] = DEMO.asOf + timedelta(minutes=5)
        with self.assertRaises(ValidationError):
            Snapshot.model_validate(data)

    def test_latest_without_market_data_stays_unavailable(self):
        with patch("api.latest_snapshot", side_effect=LatestNotConfigured):
            with self.assertRaises(HTTPException) as error:
                market(Response(), mode="latest")
        self.assertEqual(error.exception.status_code, 503)
        self.assertEqual(error.exception.detail, "Latest market data is not configured.")

    def test_sentiment_adapter_uses_source_timestamp_and_score(self):
        payload = {
            "score": 38, "previous_close": 32, "rating": "Fear",
            "updated": "2026-12-04T19:30:00Z",
        }
        try:
            with patch("market_data.getenv", return_value="test-key"):
                with patch("market_data.json_get", return_value=payload) as request:
                    sentiment = _load_sentiment(1)
                    self.assertEqual(sentiment.observedAt, DEMO.fearGreed.observedAt)
                    self.assertEqual(sentiment.score, 38)
                    self.assertEqual(sentiment.previousClose, 32)
                    self.assertEqual(sentiment.rating, "fear")
                    _load_sentiment(1)
                    request.assert_called_once()
                with patch("market_data.json_get", side_effect=OSError("unavailable")):
                    self.assertIsNone(_load_sentiment(2))
        finally:
            _load_sentiment.cache_clear()

    def test_latest_replays_current_provider_snapshot(self):
        schedule = CALENDAR.schedule(start_date="2026-11-23", end_date="2026-12-04")
        apple, benchmark = {}, {}
        for opening, _ in schedule.itertuples(index=False, name=None):
            start = opening.to_pydatetime() + STEP
            end = start + HOUR
            for i in range(13):
                time = start + i * STEP
                apple[time] = (100 if time < end else 100.8, 100)
                benchmark[time] = (100 if time < end else 100.2, None)
        for i in range(12):
            time = end - i * STEP
            apple[time] = (apple[time][0], 160)
        # Today's unfinished bar cannot be used even though both sources returned it.
        apple[end + STEP] = (120, 800)
        benchmark[end + STEP] = (130, None)
        close, snapshot = market_snapshot(apple, benchmark, schedule, end, "AAPL")
        self.assertEqual(close, end)
        self.assertAlmostEqual(snapshot.stockReturnPct, 0.80)
        self.assertAlmostEqual(snapshot.benchmarkReturnPct, 0.20)
        self.assertAlmostEqual(snapshot.relativeVolume, 1.60)
        with self.assertRaisesRegex(ValueError, "recent market snapshot"):
            market_snapshot(apple, benchmark, schedule, end + timedelta(hours=1), "AAPL")


if __name__ == "__main__":
    unittest.main()
