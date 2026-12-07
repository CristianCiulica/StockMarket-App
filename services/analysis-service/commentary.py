"""Generate English commentary conditioned on a validated market snapshot."""
from pathlib import Path
import re
from typing import Literal

from pydantic import AwareDatetime, BaseModel, Field, model_validator
import torch
from torch import nn

ROOT = Path(__file__).parent
CHECKPOINT = ROOT / "commentary.pt"
VERSION = "stocks-commentary-v2"
PAD, BOS, EOS = "<pad>", "<bos>", "<eos>"
CONTEXT = 5
MAX_LENGTH = 72

DIRECTIONS = ("gain", "loss", "flat")
RELATIONS = ("ahead", "behind", "inline")
RATINGS = ("extreme fear", "fear", "neutral", "greed", "extreme greed")
MOVEMENT = ("higher", "lower", "unchanged")
VALUES = {
    "gain": ("{symbol} gained {stock_gain}", "{symbol} was up {stock_gain}"),
    "loss": ("{symbol} fell {stock_loss}", "{symbol} was down {stock_loss}"),
    "flat": ("{symbol} was flat at {stock_return}", "{symbol} was unchanged at {stock_return}"),
}
COMPARED = {
    "ahead": ("outperforming the S&P 500 at {benchmark}", "ahead of the S&P 500 at {benchmark}"),
    "behind": ("trailing the S&P 500 at {benchmark}", "behind the S&P 500 at {benchmark}"),
    "inline": ("in line with the S&P 500 at {benchmark}", "matching the S&P 500 at {benchmark}"),
}
VOLUME = (
    "Trading volume was {volume} times its usual level for this time of day.",
    "{symbol} traded at {volume} times its typical volume for this hour.",
)
SENTIMENT = (
    "The Fear & Greed Index was at {score}/100 ({rating}), {comparison}.",
    "The Fear & Greed Index stood at {score}/100 ({rating}), {comparison}.",
)
COMPARISONS = {
    "higher": "up from {previous} at the previous close",
    "lower": "down from {previous} at the previous close",
    "unchanged": "unchanged from the previous close",
    "uncompared": "with the previous close unavailable",
}
# Placeholders are single tokens. The model generates the wording, with exact
# figures inserted after validation.
TOKEN_PATTERN = re.compile(r"\{[a-z_]+\}|[\w]+|[^\w\s]")


class Sentiment(BaseModel):
    score: float = Field(ge=0, le=100)
    previousClose: float | None = Field(default=None, ge=0, le=100)
    rating: Literal["extreme fear", "fear", "neutral", "greed", "extreme greed"]
    observedAt: AwareDatetime
    source: str = Field(min_length=1, max_length=80)


class Snapshot(BaseModel):
    symbol: str = Field(pattern=r"^[A-Z]{1,5}$")
    asOf: AwareDatetime
    stockReturnPct: float = Field(ge=-100, le=1000)
    benchmarkReturnPct: float = Field(ge=-100, le=1000)
    relativeVolume: float | None = Field(default=None, gt=0, le=1000)
    fearGreed: Sentiment | None = None

    @model_validator(mode="after")
    def check_time(self):
        if self.fearGreed and self.fearGreed.observedAt > self.asOf:
            raise ValueError("The sentiment observation must be available as of the snapshot")
        return self

    def context(self):
        stock = round(self.stockReturnPct, 2)
        benchmark = round(self.benchmarkReturnPct, 2)
        sentiment = self.fearGreed
        comparison = "uncompared"
        if sentiment and sentiment.previousClose is not None:
            current, last = round(sentiment.score, 1), round(sentiment.previousClose, 1)
            comparison = direction(current - last, MOVEMENT)
        return (
            direction(stock, DIRECTIONS),
            direction(stock - benchmark, RELATIONS),
            "volume" if self.relativeVolume is not None else "no_volume",
            sentiment.rating if sentiment else "no_sentiment",
            comparison,
        )


def direction(value, labels):
    positive, negative, zero = labels
    return positive if value > 0 else negative if value < 0 else zero


def tokenize(text):
    return TOKEN_PATTERN.findall(text)


def candidates(context):
    """The allowed English phrasings for the facts in this snapshot."""
    move, relative, volume, sentiment, comparison = context
    for lead in VALUES[move]:
        for compare in COMPARED[relative]:
            first = f"{lead} over the past hour, {compare}."
            for detail in VOLUME if volume == "volume" else ("",):
                for mood in SENTIMENT if sentiment != "no_sentiment" else ("",):
                    if mood:
                        mood = mood.replace("{comparison}", COMPARISONS[comparison])
                    yield " ".join(part for part in (first, detail, mood) if part)


class CommentaryTransformer(nn.Module):
    """Predict the next word or punctuation token using a causal mask."""

    def __init__(self, vocabulary_size):
        super().__init__()
        width = 48
        self.words = nn.Embedding(vocabulary_size, width)
        self.positions = nn.Embedding(MAX_LENGTH, width)
        layer = nn.TransformerEncoderLayer(
            width, nhead=4, dim_feedforward=96, dropout=0.0, batch_first=True,
        )
        self.transformer = nn.TransformerEncoder(layer, num_layers=2, enable_nested_tensor=False)
        self.next_token = nn.Linear(width, vocabulary_size)
        self.register_buffer("future", torch.ones(MAX_LENGTH, MAX_LENGTH, dtype=torch.bool).triu(1))

    def forward(self, tokens):
        length = tokens.size(1)
        positions = torch.arange(length, device=tokens.device)
        embedded = self.words(tokens) + self.positions(positions)
        return self.next_token(self.transformer(embedded, mask=self.future[:length, :length]))


def context_tokens(context):
    return [f"<{index}:{value}>" for index, value in enumerate(context)] + [BOS]


@torch.inference_mode()
def generate(model, vocabulary, context):
    ids = {token: i for i, token in enumerate(vocabulary)}
    prefix = [ids[token] for token in context_tokens(context)]
    sequence = prefix.copy()
    for _ in range(MAX_LENGTH - len(prefix)):
        logits = model(torch.tensor([sequence], device=model.future.device))[0, -1]
        token = int(logits.argmax())
        if vocabulary[token] == EOS:
            return tuple(vocabulary[i] for i in sequence[len(prefix):])
        sequence.append(token)
    return ()


def percent(value):
    rounded = round(value, 2)
    return f"{rounded:+.2f}%" if rounded else "0.00%"


def render(tokens, snapshot):
    options = list(candidates(snapshot.context()))
    allowed = {tuple(tokenize(option)): option for option in options}
    pattern = allowed.get(tokens)
    values = {
        "symbol": snapshot.symbol,
        "stock_return": percent(snapshot.stockReturnPct),
        "stock_gain": f"{abs(snapshot.stockReturnPct):.2f}%",
        "stock_loss": f"{abs(snapshot.stockReturnPct):.2f}%",
        "benchmark": percent(snapshot.benchmarkReturnPct),
        "volume": f"{snapshot.relativeVolume:.2f}" if snapshot.relativeVolume is not None else "",
    }
    if snapshot.fearGreed:
        index = snapshot.fearGreed
        values.update(score=f"{round(index.score, 1):g}", rating=index.rating.title(),
                      previous=f"{round(index.previousClose, 1):g}" if index.previousClose is not None else "")
    text = (pattern or options[0]).format(**values)
    if not snapshot.fearGreed:
        text += " Fear & Greed data was unavailable."
    return text, pattern is not None


def load_model():
    saved = torch.load(CHECKPOINT, map_location="cpu", weights_only=True)
    if saved["version"] != VERSION:
        raise ValueError("Incompatible commentary checkpoint")
    model = CommentaryTransformer(len(saved["vocabulary"]))
    model.load_state_dict(saved["weights"])
    return model.eval(), saved["vocabulary"]
