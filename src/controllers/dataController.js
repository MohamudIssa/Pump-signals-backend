import Token from "../models/Token.js";
import Alert from "../models/Alert.js";
import GlobalData from "../models/GlobalData.js";
import { fetchDerivatives } from "../services/coinglassService.js";

// GET /api/global — header data for the token list.
export async function getGlobal(req, res) {
  try {
    const g = await GlobalData.getSingleton();
    res.json(g);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/tokens?sort=change24hPct|volume24h&dir=asc|desc
// Returns the top-100 list-view payload.
export async function listTokens(req, res) {
  try {
    const sortField = ["change24hPct", "volume24h", "price", "marketCapRank"].includes(req.query.sort)
      ? req.query.sort
      : "marketCapRank";
    const dir = req.query.dir === "asc" ? 1 : -1;
    // marketCapRank ascending is the natural default (1 = biggest).
    const sortSpec = sortField === "marketCapRank" ? { marketCapRank: 1 } : { [sortField]: dir };

    const tokens = await Token.find({}).sort(sortSpec).lean();
    const list = tokens.map((t) => ({
      coinId: t.coinId,
      symbol: t.symbol,
      name: t.name,
      image: t.image,
      marketCapRank: t.marketCapRank,
      price: t.price,
      volume24h: t.volume24h,
      change24hPct: t.change24hPct,
      oversoldTfs: t.oversoldTfs || [],
      overboughtTfs: t.overboughtTfs || [],
      hasAlert: (t.oversoldTfs?.length || 0) + (t.overboughtTfs?.length || 0) > 0,
    }));
    res.json({ count: list.length, tokens: list });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/tokens/:coinId — detail view: RSI per tf, technicals, derivatives.
export async function getTokenDetail(req, res) {
  try {
    const token = await Token.findOne({ coinId: req.params.coinId }).lean();
    if (!token) return res.status(404).json({ error: "Token not tracked" });

    // CoinGlass derivatives (degrade gracefully to nulls).
    let derivatives = { fundingRatePct: null, oiChangePct: null, longShortRatio: null, configured: false };
    try {
      derivatives = await fetchDerivatives(token.symbol);
    } catch (err) {
      // ignore — detail still returns RSI + price
    }

    res.json({
      coinId: token.coinId,
      symbol: token.symbol,
      name: token.name,
      image: token.image,
      price: token.price,
      marketCap: token.marketCap,
      volume24h: token.volume24h,
      change24hPct: token.change24hPct,
      rsi: token.rsi || {},
      oversoldTfs: token.oversoldTfs || [],
      overboughtTfs: token.overboughtTfs || [],
      hasBinancePair: token.hasBinancePair,
      derivatives,
      lastScannedAt: token.lastScannedAt,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/tokens/:coinId/alerts — alert history for a token.
export async function getTokenAlerts(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 200);
    const alerts = await Alert.find({ coinId: req.params.coinId })
      .sort({ triggeredAt: -1 })
      .limit(limit)
      .lean();
    res.json({ count: alerts.length, alerts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET /api/alerts — global recent alert feed (for the Alerts tab).
export async function getRecentAlerts(req, res) {
  try {
    const limit = Math.min(Number(req.query.limit) || 100, 300);
    const alerts = await Alert.find({ kind: { $ne: "recovered" } })
      .sort({ triggeredAt: -1 })
      .limit(limit)
      .lean();
    res.json({ count: alerts.length, alerts });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}
