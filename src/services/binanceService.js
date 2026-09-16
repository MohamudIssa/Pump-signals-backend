import axios from "axios";
import { CONFIG } from "../config/constants.js";
import { logger } from "../utils/logger.js";

const client = axios.create({ baseURL: CONFIG.binanceBase, timeout: 15000 });

// Cache of which symbols have a Binance USDT pair, so we don't repeatedly try
// symbols that 400. Populated lazily; a symbol maps to true/false.
const pairSupport = new Map();

async function getKlineCloses(symbol, interval, limit = 200) {
  try {
    const { data } = await client.get("/api/v3/klines", {
      params: { symbol, interval, limit },
    });
    pairSupport.set(symbol, true);
    // kline: [openTime, open, high, low, close, volume, ...]
    return (data || []).map((k) => parseFloat(k[4]));
  } catch (err) {
    const status = err.response?.status;
    // 400 = invalid symbol (no such pair). Mark unsupported, don't retry.
    if (status === 400) {
      pairSupport.set(symbol, false);
      return null;
    }
    if (status === 429 || status === 418) {
      logger.warn(`Binance rate limited on ${symbol} ${interval}`);
    }
    return null;
  }
}

/**
 * For one coin symbol (e.g. "BTC"), fetch closes for each timeframe and return
 * a map { "15m": [closes], "1h": [closes], ... }. Uses SYMBOL+USDT pairs.
 * Returns null if the coin has no Binance USDT pair at all.
 */
export async function fetchMultiTimeframeCloses(symbol, timeframes) {
  const pair = `${symbol}USDT`;
  if (pairSupport.get(pair) === false) return null;

  const result = {};
  let anySucceeded = false;
  for (const tf of timeframes) {
    const closes = await getKlineCloses(pair, tf, 200);
    if (closes && closes.length > 0) {
      result[tf] = closes;
      anySucceeded = true;
    } else {
      result[tf] = null;
    }
  }
  return anySucceeded ? result : null;
}

/**
 * Fear & Greed index (free alternative.me API). Returns { value, classification }.
 */
export async function fetchFearGreed() {
  try {
    const { data } = await axios.get(CONFIG.fngUrl, { params: { limit: 1 }, timeout: 10000 });
    const row = data?.data?.[0];
    if (!row) return null;
    return {
      value: Number(row.value),
      classification: row.value_classification,
      ts: row.timestamp ? Number(row.timestamp) * 1000 : Date.now(),
    };
  } catch (err) {
    logger.warn(`Fear & Greed fetch failed: ${err.message}`);
    return null;
  }
}

export default { fetchMultiTimeframeCloses, fetchFearGreed };
