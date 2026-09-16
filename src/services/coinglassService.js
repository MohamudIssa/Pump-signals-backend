import axios from "axios";
import { logger } from "../utils/logger.js";

// Enriches the token DETAIL view with derivatives data. Every call degrades
// gracefully: any failure (plan gating, 404, rate limit) returns null and the
// field shows "—" in the app rather than breaking. Not used for RSI alerts.

const API_KEY = process.env.COINGLASS_API_KEY || "";
const BASE = process.env.COINGLASS_BASE_URL || "https://open-api-v4.coinglass.com";

const client = axios.create({
  baseURL: BASE,
  timeout: 12000,
  headers: { "CG-API-KEY": API_KEY, Accept: "application/json" },
});

export function isConfigured() {
  return Boolean(API_KEY);
}

async function safeGet(path, params, label) {
  if (!API_KEY) return null;
  try {
    const { data } = await client.get(path, { params });
    if (data?.code && String(data.code) !== "0") {
      // e.g. "Upgrade plan" — log quietly and degrade.
      return null;
    }
    return data?.data ?? null;
  } catch (err) {
    // 404/401/429 all just degrade to null.
    return null;
  }
}

/**
 * Fetches the derivatives snapshot for one coin symbol (e.g. "BTC"), returning
 * funding rate %, open-interest change %, and top-trader long/short ratio.
 * Any individual piece may be null.
 */
export async function fetchDerivatives(symbol) {
  const pair = `${symbol}USDT`;

  // These endpoints/params mirror CoinGlass v4; if any is gated, safeGet -> null.
  const [funding, oi, lsr] = await Promise.all([
    safeGet("/api/futures/fundingRate/oi-weight-ohlc-history", { symbol: pair, interval: "1h", limit: 2 }, "funding"),
    safeGet("/api/futures/openInterest/ohlc-aggregated-history", { symbol, interval: "1h", limit: 24 }, "oi"),
    safeGet("/api/futures/top-longshort-position-ratio/history", { symbol: pair, interval: "1h", limit: 2 }, "lsr"),
  ]);

  const val = (r) => (Array.isArray(r) ? Number(r[4]) : Number(r?.close ?? r?.c));

  let fundingRatePct = null;
  if (Array.isArray(funding) && funding.length) {
    const c = val(funding[funding.length - 1]);
    if (Number.isFinite(c)) fundingRatePct = c * 100;
  }

  let oiChangePct = null;
  if (Array.isArray(oi) && oi.length >= 2) {
    const first = val(oi[0]);
    const last = val(oi[oi.length - 1]);
    if (Number.isFinite(first) && Number.isFinite(last) && first !== 0) {
      oiChangePct = ((last - first) / first) * 100;
    }
  }

  let longShortRatio = null;
  if (Array.isArray(lsr) && lsr.length) {
    const row = lsr[lsr.length - 1];
    const r = Number(row.long_short_ratio ?? row.longShortRatio ?? row.ratio);
    if (Number.isFinite(r)) longShortRatio = r;
  }

  return { fundingRatePct, oiChangePct, longShortRatio, configured: Boolean(API_KEY) };
}

export default { isConfigured, fetchDerivatives };
