export const CONFIG = {
  coingeckoApiKey: process.env.COINGECKO_API_KEY || "",
  coingeckoBase: process.env.COINGECKO_BASE_URL || "https://pro-api.coingecko.com/api/v3",
  binanceBase: process.env.BINANCE_BASE_URL || "https://api.binance.com",
  fngUrl: process.env.FNG_URL || "https://api.alternative.me/fng/",
  scanCron: process.env.SCAN_CRON || "*/5 * * * *",
  rsiPeriod: Number(process.env.RSI_PERIOD) || 14,
  timeframes: (process.env.TIMEFRAMES || "15m,30m,1h,4h,1d").split(",").map((s) => s.trim()).filter(Boolean),
  oversoldDefault: Number(process.env.OVERSOLD_DEFAULT) || 30,
  overboughtDefault: Number(process.env.OVERBOUGHT_DEFAULT) || 70,
};
