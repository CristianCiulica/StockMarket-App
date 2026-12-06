# StockMarket · Frontend

Interfață React pentru platforma demonstrativă. Rulează independent, cu prețuri de exemplu și cu rezultate istorice exportate din serviciul AI. Contul, lista de acțiuni urmărite și tranzacțiile virtuale se păstrează în browser. O demonstrație nouă pornește cu 10.000 USD virtuali.

## Pornire

```sh
npm ci
npm run dev
```

Deschide adresa afișată de Vite. Meniul duce la Piață, Portofoliu, Activitate, Predicții AI și Cont. Din Piață, selectează AAPL, cumpără două acțiuni, apoi verifică Portofoliu și Activitate. În pagina AI schimbă intervalul și compară expunerea virtuală 1× cu 2×.

## Cum este organizat codul

- `App.jsx` alege ecranul după ruta URL și păstrează starea contului.
- `features/` conține ecranele și componentele pentru acțiuni și tranzacții.
- `market.js` conține cotații demonstrative, serii sintetice pentru grafic și formatări.
- `demo.js` actualizează soldul și pozițiile în cenți, apoi persistă starea în browser.
- `Predictions.jsx` citește `forecast-demo.json`, un instantaneu al celor patru modele și al metricilor de evaluare pentru AAPL.
- `index.css` definește tokenurile și controalele comune. `App.css` definește grilele și navigarea.

Pentru integrarea ulterioară, conectează cotațiile la serviciul de piață, calculează și validează tranzacțiile pe server, înlocuiește profilul local cu sesiunea de autentificare și folosește contractul serviciului de predicții în locul instantaneului JSON.
