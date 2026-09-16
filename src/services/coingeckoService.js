import axios from "axios";
import { CONFIG } from "../config/constants.js";
import { logger } from "../utils/logger.js";

const client = axios.create({
  baseURL: CONFIG.coingeckoBase,
  timeout: 20000,
  headers: { "x-cg-pro-api-key": CONFIG.coingeckoApiKey },
});

async function withRetry(fn, retries = 3, delayMs = 1500) {
  try {
    return await fn();
  } catch (err) {
    const status = err.response?.status;
    if (retries > 0 && (status === 429 || status >= 500)) {
      logger.warn(`CoinGecko ${status}, retrying in ${delayMs}ms...`);
      await new Promise((r) => setTimeout(r, delayMs));
      return withRetry(fn, retries - 1, delayMs * 2);
    }
    throw err;
  }
}

/**
 * Top 100 coins by market cap with price, 24h % change, and 24h volume.
 */
export async function fetchTop100() {
  const { data } = await withRetry(() =>
    client.get("/coins/markets", {
      params: {
        vs_currency: "usd",
        order: "market_cap_desc",
        per_page: 100,
        page: 1,
        price_change_percentage: "24h",
        sparkline: false,
      },
    })
  );
  return (data || []).map((c) => ({
    coinId: c.id,
    symbol: (c.symbol || "").toUpperCase(),
    name: c.name,
    image: c.image,
    marketCapRank: c.market_cap_rank,
    price: c.current_price,
    marketCap: c.market_cap,
    volume24h: c.total_volume,
    change24hPct: c.price_change_percentage_24h,
  }));
}

/**
 * Global crypto data: total market cap, total 24h volume, market-cap % change,
 * and dominance percentages (BTC/ETH).
 */
export async function fetchGlobal() {
  const { data } = await withRetry(() => client.get("/global"));
  const g = data?.data;
  if (!g) return null;
  return {
    totalMarketCapUsd: g.total_market_cap?.usd ?? null,
    totalVolumeUsd: g.total_volume?.usd ?? null,
    marketCapChangePct24h: g.market_cap_change_percentage_24h_usd ?? null,
    btcDominance: g.market_cap_percentage?.btc ?? null,
    ethDominance: g.market_cap_percentage?.eth ?? null,
    activeCryptos: g.active_cryptocurrencies ?? null,
  };
}

export default { fetchTop100, fetchGlobal };
