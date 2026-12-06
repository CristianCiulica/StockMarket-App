import torch
from torch import nn


class MLP(nn.Module):
    def __init__(self, window):
        super().__init__()
        self.layers = nn.Sequential(nn.Flatten(), nn.Linear(window, 32), nn.ReLU(),
                                    nn.Linear(32, 16), nn.ReLU(), nn.Linear(16, 1))

    def forward(self, history):
        return self.layers(history).squeeze(-1)


class RNN(nn.Module):
    def __init__(self, window):
        super().__init__()
        self.recurrent = nn.RNN(input_size=1, hidden_size=24, batch_first=True)
        self.output = nn.Linear(24, 1)

    def forward(self, history):
        states, _ = self.recurrent(history)
        return self.output(states[:, -1]).squeeze(-1)


class LSTM(nn.Module):
    """Read past returns in time order and forecast from the final hidden state."""

    def __init__(self, window):
        super().__init__()
        self.recurrent = nn.LSTM(input_size=1, hidden_size=12, batch_first=True)
        self.output = nn.Linear(12, 1)

    def forward(self, history):
        _, (hidden, _) = self.recurrent(history)
        return self.output(hidden[-1]).squeeze(-1)


class Transformer(nn.Module):
    def __init__(self, window):
        super().__init__()
        self.input = nn.Linear(1, 16)
        self.position = nn.Parameter(torch.randn(1, window, 16) * 0.02)
        self.encoder = nn.TransformerEncoderLayer(
            d_model=16, nhead=2, dim_feedforward=32, dropout=0.0, batch_first=True
        )
        self.output = nn.Linear(16, 1)

    def forward(self, history):
        tokens = self.input(history) + self.position
        states = self.encoder(tokens)
        return self.output(states[:, -1]).squeeze(-1)
