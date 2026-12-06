# Predicția închiderii AAPL

Experiment Python independent de Spring. După închiderea fiecărei ședințe, estimăm prețul de închidere ajustat al acțiunii Apple pentru următoarea ședință. Folosim seria zilnică Adj Close din Yahoo Finance pentru 2018–2025. Valorile sunt ajustate retrospectiv pentru evenimente corporative și pot fi revizuite de furnizor. Fișierul local păstrează copia folosită.

## Pornire

Din directorul acestui README, pe macOS cu Python 3.14:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python download.py
.venv/bin/python train.py
```

Dacă există deja data/AAPL.json, poți rula direct train.py cu mediul instalat. O nouă descărcare înlocuiește copia locală. O nouă antrenare actualizează rezultatele.

## Ce învață rețelele

Fiecare exemplu conține ultimele 20 de variații zilnice relative. Dacă prețul crește de la 100 la 101 USD, variația este 0,01. Rețeaua estimează variația pentru următoarea ședință. O transformăm în preț prin formula: ultima închidere × (1 + variația estimată).

- MLP primește cele 20 de numere într-un singur vector.
- RNN citește variațiile în ordine și actualizează o stare internă la fiecare pas.
- LSTM citește variațiile cronologic. Porțile sale controlează ce păstrează în memorie și ce uită. Folosim un strat unidirecțional cu 12 unități și o ieșire liniară pentru randament.
- Transformer folosește poziția fiecărei zile și atenția între cele 20 de observații deja cunoscute.

## Cum se stabilește clasamentul

- Antrenare pe ținte din 2018–2022, validare pe 2023, evaluare finală pe 2024–2025. Ferestrele de la începutul fiecărei perioade pot folosi istoricul deja disponibil din perioada precedentă.
- Normalizarea se calculează pe antrenare. Modelele au aceleași intrări, aceleași zile, același optimizator și același buget maxim de 30 de epoci. Arhitecturile au dimensiuni diferite.
- Fiecare model pornește din trei inițializări. Pentru fiecare rulare păstrăm epoca cu cea mai mică eroare absolută medie pe validare. Antrenarea se oprește după cinci epoci consecutive fără îmbunătățire.
- În test actualizăm fereastra cu prețul real după fiecare ședință. Aceasta simulează predicții succesive la o zi. Greutățile rămân fixe.
- Clasamentul ordonează modelele după media MAE pe cele trei rulări, în USD ajustați. O valoare mai mică este mai bună. RMSE penalizează mai mult erorile mari. Referința prezice ultima închidere cunoscută.
- Rezultatele privesc o acțiune, o perioadă și aceste configurații. Pentru o nouă comparație după reglarea modelelor, rezervă o altă perioadă pentru evaluarea finală.

## Fișiere rezultate

În results/, ranking.csv conține mediile, runs.csv rezultatele fiecărei inițializări, predictions.csv predicțiile zilnice și valorile reale. Fișierele .pt conțin greutățile și parametrii de normalizare. dataset.json identifică sursa, copia datelor prin SHA-256 și datele exacte ale fiecărei perioade.

## Simulare de tranzacții

După train.py rulează `.venv/bin/python backtest.py`. Fiecare strategie începe cu 10.000 USD virtuali. După închiderea de azi, calculăm media celor trei predicții ale fiecărei arhitecturi pentru închiderea de mâine. Dacă prețul estimat este mai mare decât închiderea cunoscută, programăm o cumpărare cu tot soldul la următoarea deschidere și o vânzare la închiderea aceleiași ședințe. Altfel păstrăm numerarul. Pragul folosește închiderea precedentă, iar prețul real de intrare poate diferi la deschidere.

Presupunem fracțiuni de acțiuni, execuție la prețurile istorice de deschidere/închidere pe scară ajustată și comision zero pe fiecare cumpărare și vânzare. Simularea exclude spreadul, alunecarea de preț, dobânda și impozitele. Buy and hold cumpără la prima deschidere și vinde la ultima închidere, păstrând expunerea peste noapte. Cash păstrează suma inițială.

În results/, backtest_summary.csv arată profitul net, costurile și scăderea maximă între soldurile de închidere. backtest_trades.csv conține execuțiile și backtest_daily.csv arată predicția și valoarea portofoliului în fiecare ședință.

## Butonul AI prediction

Pagina React `/predictions` cere serviciului Python patru estimări AAPL pentru intervalul ales. Rezultatele reprezintă randamentul brut estimat între două cotații, fără comision. Fiecare card include eroarea absolută medie istorică în puncte procentuale.

Din prediction-service, după instalarea requirements.txt, rulează:

```sh
.venv/bin/python intraday.py --download
.venv/bin/python -m uvicorn prediction_api:app --host 127.0.0.1 --port 18083
```

Dacă ponderile există în results/intraday-horizons-v2.pt, este suficientă a doua comandă. Pornește frontendul cu npm run dev. Vite redirecționează /api/v1/predictions către portul 18083. În producție, backendul sau proxy-ul aplicației trebuie să ruteze aceeași cale către serviciul Python intern.

`GET /api/v1/predictions/AAPL?horizon=short|medium|long&mode=live|demo` (alege câte o valoare). Implicit: medium și live. Contractul JSON și exemplele interactive sunt disponibile la http://127.0.0.1:18083/docs.

- short: 24 de intervale de cinci minute de tranzacționare, continuând la următoarea deschidere când este necesar.
- medium: aceeași oră în următoarea ședință Nasdaq.
- long: aceeași oră după șapte zile calendaristice, mutată la prima ședință disponibilă dacă bursa e închisă în acea zi. Pentru medium și long, dacă ora cade după o închidere anticipată, serviciul răspunde cu 409.
- live: ultima cotație completă la cinci minute. Un 409 MARKET_CLOSED indică piață închisă, iar 503 indică indisponibilitatea datelor. demo folosește copia istorică locală și include explicit ora de intrare și ieșire în fusul America/New_York.

Modelarea intraday folosește cotații publice Yahoo Finance din circa 60 de ședințe și 12 variații succesive la intrare. Pentru fiecare interval sunt antrenate patru rețele separate. Ținta este prețul de închidere al intervalului țintă împărțit la prețul de intrare, minus unu. Se separă cronologic ședințele și se elimină exemplele care trec peste granițele subseturilor. Randamentele intervalelor se pot suprapune, mai ales pentru varianta săptămânală. Scorurile pe acest eșantion mic sunt orientative. Modelele zilnice și simularea de tranzacționare de mai sus rămân experimente distincte.

## Evaluarea direcției

Din directorul serviciului, `.venv/bin/python intraday.py --evaluate-only` aplică ponderile salvate pe segmentul cronologic de test al fiecărui interval. O nouă antrenare generează automat aceleași metrici. După actualizarea ponderilor sau a metricilor, repornește API-ul. Raportul results/direction-metrics.json include perioada și reperul care prezice mereu creștere.

Clasa pozitivă este un randament strict mai mare decât zero, atât pentru predicție, cât și pentru rezultat. Zero și scăderile sunt grupate împreună. TP și TN sunt clasificări corecte, FP sunt creșteri anticipate care nu s-au produs, iar FN sunt creșteri ratate. Accuracy măsoară proporția tuturor clasificărilor corecte. Precision = TP/(TP+FP), recall = TP/(TP+FN), specificity = TN/(TN+FP), F1 = 2TP/(2TP+FP+FN). Raportul și API-ul folosesc fracții între 0 și 1; pagina le afișează ca procente. Dacă numitorul este zero, valoarea este null, afișată ca „—”. Intervalele de test se suprapun în timp și scorurile descriu acest eșantion istoric.

## Expunerea contului demo

Pe pagina de predicții poți compara Standard (1×) și Aggressive (2×). La un capital de 10.000 USD, poziția virtuală este de 10.000 sau 20.000 USD. Cardul calculează câștigul sau pierderea estimată pentru o cumpărare ca expunere × randament estimat. Prețul estimat al acțiunii și scorurile modelului sunt comune ambelor profiluri.

Rulează `.venv/bin/python risk_backtest.py` pentru experimentul pe datele de test intraday. Fiecare model intră long după un semnal pozitiv, la închiderea următoarei bare de cinci minute din aceeași ședință, și iese la ora țintă stabilită la decizie. Semnalele fără bară de intrare sau ieșire sunt omise. Există cel mult o poziție deschisă per strategie. Expunerea se recalculează din sold la fiecare intrare. Reperul Always buy folosește aceleași momente eligibile și aceeași regulă de nesuprapunere. Simularea presupune comisioane și dobândă zero, fără apel în marjă sau lichidare intraday. Scăderea maximă se măsoară între închiderile barelor disponibile. Dacă soldul la ieșire devine negativ sau zero, strategia păstrează rezultatul și oprește tranzacțiile. Rezultatele se află în results/risk-summary.csv și results/risk-trades.csv.
