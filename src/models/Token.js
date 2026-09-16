import mongoose from "mongoose";

// One document per top-100 coin, refreshed each scan. Holds the list-view
// fields plus the computed RSI per timeframe and the current alert state.
const tokenSchema = new mongoose.Schema(
  {
    coinId: { type: String, required: true, unique: true, index: true },
    symbol: { type: String, required: true },
    name: String,
    image: String,
    marketCapRank: Number,

    price: Number,
    marketCap: Number,
    volume24h: Number,
    change24hPct: Number,

    // RSI per timeframe: { "15m": 47, "1h": 24, ... } (null if no data)
    rsi: { type: Map, of: Number, default: {} },
    // Which timeframes are currently oversold / overbought.
    oversoldTfs: { type: [String], default: [] },
    overboughtTfs: { type: [String], default: [] },

    hasBinancePair: { type: Boolean, default: true },
    lastScannedAt: Date,
  },
  { timestamps: true }
);

export default mongoose.model("Token", tokenSchema);
