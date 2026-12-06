"""Descarcă o copie a istoricului zilnic pentru experiment."""
import json
from pathlib import Path
from urllib.request import Request, urlopen

SOURCE = "https://query1.finance.yahoo.com/v8/finance/chart/AAPL?period1=1514764800&period2=1767225600&interval=1d"
DATA = Path(__file__).parent / "data" / "AAPL.json"

if __name__ == "__main__":
    with urlopen(Request(SOURCE, headers={"User-Agent": "Mozilla/5.0"}), timeout=30) as response:
        payload = response.read()
    series = json.loads(payload)["chart"]["result"][0]
    if series["meta"]["symbol"] != "AAPL" or not series["indicators"]["adjclose"]:
        raise ValueError("Răspunsul nu conține prețurile ajustate AAPL.")
    DATA.parent.mkdir(exist_ok=True)
    temporary = DATA.with_suffix(".tmp")
    temporary.write_bytes(payload)
    temporary.replace(DATA)
    print(DATA)
