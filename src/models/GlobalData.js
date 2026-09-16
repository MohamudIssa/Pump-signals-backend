import mongoose from "mongoose";

// Singleton snapshot of global crypto data + Fear & Greed, refreshed each scan.
const globalDataSchema = new mongoose.Schema(
  {
    singleton: { type: String, default: "singleton", unique: true },
    totalMarketCapUsd: Number,
    totalVolumeUsd: Number,
    marketCapChangePct24h: Number,
    btcDominance: Number,
    ethDominance: Number,
    activeCryptos: Number,
    fearGreedValue: Number,
    fearGreedClass: String,
    updatedAtMs: Number,
  },
  { timestamps: true }
);

globalDataSchema.statics.getSingleton = async function () {
  let doc = await this.findOne({ singleton: "singleton" });
  if (!doc) doc = await this.create({ singleton: "singleton" });
  return doc;
};

export default mongoose.model("GlobalData", globalDataSchema);
