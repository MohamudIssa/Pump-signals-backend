import mongoose from "mongoose";

// A single RSI threshold-crossing event for a coin+timeframe. "kind" is
// oversold | overbought | recovered. Recorded for the per-token alert log and
// used to drive push notifications.
const alertSchema = new mongoose.Schema(
  {
    coinId: { type: String, required: true, index: true },
    symbol: String,
    timeframe: { type: String, required: true },
    kind: { type: String, enum: ["oversold", "overbought", "recovered"], required: true },
    rsi: Number,
    threshold: Number,
    price: Number,
    triggeredAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export default mongoose.model("Alert", alertSchema);
