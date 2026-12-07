"""Train a randomly initialized Transformer on synthetic, labeled market contexts."""
from argparse import ArgumentParser
from itertools import product
import json
from random import Random
from time import perf_counter

import torch
from torch.nn.functional import cross_entropy

from commentary import (
    BOS, CHECKPOINT, CONTEXT, DIRECTIONS, EOS, MAX_LENGTH, MOVEMENT, PAD, RATINGS,
    RELATIONS, ROOT, VERSION, CommentaryTransformer, candidates, context_tokens,
    generate, tokenize,
)


def contexts():
    for move, relative, volume in product(DIRECTIONS, RELATIONS, ("volume", "no_volume")):
        yield (move, relative, volume, "no_sentiment", "uncompared")
        for rating, comparison in product(RATINGS, (*MOVEMENT, "uncompared")):
            yield (move, relative, volume, rating, comparison)


def examples(cases):
    for case in cases:
        for text in candidates(case):
            yield context_tokens(case) + tokenize(text) + [EOS]


def encode(rows, ids):
    length = max(map(len, rows))
    assert length <= MAX_LENGTH
    return torch.tensor([[ids[token] for token in row] + [ids[PAD]] * (length - len(row)) for row in rows])


def evaluate(model, vocabulary, cases):
    model.eval()
    valid = sum(generate(model, vocabulary, case) in {
        tuple(tokenize(text)) for text in candidates(case)
    } for case in cases)
    return round(valid / len(cases), 4)


def train(epochs):
    torch.manual_seed(7)
    torch.set_num_threads(2)
    cases = list(contexts())
    Random(7).shuffle(cases)
    train_cases, validation, test = cases[:302], cases[302:340], cases[340:]
    train_rows = list(examples(train_cases))
    # The vocabulary defines our fixed interface and editorial lexicon.
    vocabulary = [PAD, BOS, EOS] + sorted({
        token for row in examples(cases) for token in row if token not in (PAD, BOS, EOS)
    })
    ids = {token: i for i, token in enumerate(vocabulary)}
    dataset = encode(train_rows, ids)
    model = CommentaryTransformer(len(vocabulary))
    optimizer = torch.optim.AdamW(model.parameters(), lr=0.003)
    best = -1
    started = perf_counter()
    for epoch in range(1, epochs + 1):
        model.train()
        for indices in torch.randperm(len(dataset)).split(64):
            batch = dataset[indices]
            target = batch[:, 1:].clone()
            target[:, :CONTEXT] = ids[PAD]
            logits = model(batch[:, :-1])
            loss = cross_entropy(logits.flatten(0, 1), target.flatten(), ignore_index=ids[PAD])
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()
        if epoch % 5 == 0 or epoch == epochs:
            accuracy = evaluate(model, vocabulary, validation)
            print(f"Epoch {epoch}: valid English and facts {accuracy:.1%} on validation", flush=True)
            if accuracy > best:
                best = accuracy
                weights = {key: value.clone() for key, value in model.state_dict().items()}
            if best == 1:
                break
    model.load_state_dict(weights)
    report = {
        "version": VERSION,
        "parameters": sum(p.numel() for p in model.parameters()),
        "seed": 7,
        "trainExamples": len(train_rows),
        "validationContexts": len(validation),
        "testContexts": len(test),
        "validationMatchRate": best,
        "testMatchRate": evaluate(model, vocabulary, test),
        "seconds": round(perf_counter() - started, 1),
    }
    torch.save({"version": VERSION, "vocabulary": vocabulary, "weights": weights}, CHECKPOINT)
    (ROOT / "training-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print(json.dumps(report, indent=2), flush=True)


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--epochs", type=int, default=30)
    epochs = parser.parse_args().epochs
    if epochs <= 0:
        parser.error("--epochs must be positive")
    train(epochs)
