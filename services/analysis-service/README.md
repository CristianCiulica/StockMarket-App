# Market commentary

A small Transformer trained from random weights on this Mac. It describes the last completed one-hour window for the selected stock and the S&P 500 in English. It conditions on relative volume and the US equity Fear & Greed Index when those observations are available. The commentary avoids the word “rose.”

## Run locally

From `services/analysis-service`, using the Python environment already installed for Prediction:

```sh
../prediction-service/.venv/bin/python -m uvicorn api:app --host 127.0.0.1 --port 18084
```

With a fresh checkout, create an environment here with `python3 -m venv .venv` and install `.venv/bin/python -m pip install -r requirements.txt`. Use that interpreter in the same commands.

The trained weights are in `commentary.pt`. To reproduce them and check the implementation:

```sh
../prediction-service/.venv/bin/python train.py
../prediction-service/.venv/bin/python -m unittest -v
```

Run `npm run dev` in `frontend/` and open a stock. Select **AI Analyze**. Vite proxies `/api/v1/analysis` to port 18084. Its preview server uses the same proxy. A deployed app needs an equivalent route at its reverse proxy. The card's **Demo** mode works without API keys and clearly labels its illustrative inputs. The endpoint accepts `symbol` for all 16 Stocks entries and defaults to AAPL. The API is also available at `http://127.0.0.1:18084/docs`.

## Latest market data

Provide `MASSIVE_API_KEY` in the analysis server environment. Your Massive plan must include five-minute aggregates for the selected stock and the S&P 500 index ticker `I:SPX`. Set `APISH_KEY` to enable CNN's US equity Fear & Greed Index via API.SH. Keep keys on the server. Provider docs describe data entitlements and charges.

- [Massive stocks bars](https://massive.com/docs/rest/stocks/aggregates/custom-bars)
- [Massive indices bars](https://massive.com/docs/rest/indices/aggregates/custom-bars)
- [API.SH Fear & Greed endpoint](https://api.sh/docs/cnn-markets)

We align both series at the close of the same completed five-minute bar during the regular US session and compare it with the bar ending 60 minutes earlier. Relative volume compares the total volume in that hour with the same window on prior sessions, using at least five complete comparisons. If a valid hour is unavailable, the endpoint responds with 503. During the session, a bar up to 25 minutes old can be displayed to accommodate a delayed feed, and the card prints the exact timestamp. Outside the session it can show the latest completed session with its timestamp, provided the last usable bar is within 25 minutes of the close.

Sentiment has its own update time. An observation after the report time or more than 36 hours old is omitted. When using a completed session, the sentiment observation must be from the session close or earlier. When the score is missing, the message says it is unavailable. The endpoint caches quotes for up to roughly a minute and sentiment for up to roughly 15 minutes within a single server process. Latest never substitutes the demo values.

## How the Transformer learns

1. `market_data.py` prepares a snapshot. `Snapshot.context()` converts it to five inputs covering the stock’s direction, its performance relative to the index, volume availability, the sentiment rating and how the score compares with the previous close.
2. `train.py` builds English examples for these inputs, with placeholders such as `{stock_gain}` and `{score}`. A simple tokenizer splits text into words and punctuation and keeps each placeholder as one token.
3. `CommentaryTransformer` uses word and position embeddings, two masked attention layers and a projection to the vocabulary. The attention mask hides future tokens. At each position, cross-entropy measures the difference between the prediction and the next token in the reference. AdamW adjusts the parameters. There is no pretrained checkpoint in this step.
4. The trained network generates one token at a time until the end marker. `render()` checks the resulting pattern against the approved phrasings for the current facts. It inserts the exact data from the snapshot after validation. If the generated sequence fails, the API returns a deterministic explanation and marks it as `generatedBy: "rules"`.
5. The frontend displays that text along with the quote and sentiment timestamps. The existing price prediction models remain a separate experiment.

The split groups examples by combinations of input conditions, so paraphrases of a held-out condition cannot appear in training. The metric counts valid complete output sequences before fallback, with one greedy generation per test condition. Read `training-report.json` for the local run. These examples are synthetic and the English is limited to the training vocabulary. The score measures performance within this domain, rather than a live market backtest or a human evaluation of writing.
