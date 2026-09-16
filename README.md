# RSI Alerts — Backend

Node/Express + MongoDB backend for the top-100 multi-timeframe RSI alert Android app.
Computes RSI across 15m/30m/1h/4h/1d for the top 100 coins and pushes alerts via FCM.

## Data sources
- **CoinGecko** (paid key): top-100 list, price, 24h %, volume, and global data
- **Binance klines** (free): OHLC per timeframe for RSI computation
- **alternative.me** (free): Fear & Greed index
- **CoinGlass** (paid key, optional): funding / OI / long-short for the detail view (degrades gracefully if an endpoint is plan-gated)

## Setup
```bash
cd backend
cp .env.example .env    # add COINGECKO_API_KEY, COINGLASS_API_KEY, MONGO_URI, Firebase creds
npm install
npm run dev
```
Runs on port 5003. Requires MongoDB. Scans every 5 min (configurable via SCAN_CRON).

## API endpoints (consumed by the Android app)
| Method | Path | Purpose |
|---|---|---|
| GET | /api/global | Total mcap, 24h volume, BTC/ETH dominance, mcap change, Fear & Greed |
| GET | /api/tokens?sort=change24hPct\|volume24h&dir=asc\|desc | Top-100 list (sortable) |
| GET | /api/tokens/:coinId | Detail: RSI per timeframe, technicals, derivatives |
| GET | /api/tokens/:coinId/alerts | Alert history for one token |
| GET | /api/alerts | Global recent alert feed |
| POST | /api/device/register | Register device FCM token, create default settings |
| GET | /api/settings?fcmToken=... | Get device's thresholds + alarm prefs |
| PUT | /api/settings | Update per-timeframe oversold/overbought, enabled tfs, alarm |
| POST | /api/notify/test | Send a test push (verify the alarm) |
| POST | /api/scan | Manually trigger a scan |

## How alerts work
- Each device has its own oversold/overbought RSI thresholds per timeframe.
- On each scan, RSI is computed per timeframe; a push fires when a coin crosses
  a device's threshold, and only on a **state change** (de-dup), so you're not
  spammed every scan while a coin stays oversold.
- The push payload carries `continuousAlarm` so the Android app knows whether to
  start the looping alarm foreground service (rings until dismissed).

## Firebase (FCM) setup
Create a Firebase project, add an Android app (package `com.rsialerts.app`),
download the service account key, and set `FIREBASE_SERVICE_ACCOUNT_PATH` or
`FIREBASE_SERVICE_ACCOUNT_JSON` in `.env`.
