import mongoose from "mongoose";
import { CONFIG } from "../config/constants.js";

// Per-device settings: the FCM token identifies the device, and each device
// has its own oversold/overbought thresholds per timeframe, which timeframes
// to watch, and the continuous-alarm preference. This lets each install tune
// alerts independently.
function defaultThresholds(base) {
  const o = {};
  for (const tf of CONFIG.timeframes) o[tf] = base;
  return o;
}

const deviceSettingsSchema = new mongoose.Schema(
  {
    fcmToken: { type: String, required: true, unique: true, index: true },
    deviceInfo: { type: String, default: "" },

    // Per-timeframe thresholds: { "15m": 30, "1h": 30, ... }
    oversold: { type: Map, of: Number, default: () => defaultThresholds(CONFIG.oversoldDefault) },
    overbought: { type: Map, of: Number, default: () => defaultThresholds(CONFIG.overboughtDefault) },
    // Which timeframes are enabled for alerts.
    enabledTfs: { type: [String], default: () => [...CONFIG.timeframes] },

    // Continuous alarm until dismissed (drives the Android foreground service).
    continuousAlarm: { type: Boolean, default: true },
    vibrate: { type: Boolean, default: true },
    soundOn: { type: Boolean, default: true },
    sound: { type: String, default: "siren" },

    // De-dup: remember the last alert kind sent per coin+tf so we only push on
    // a state change, not every scan. Shape: { "bitcoin|1h": "oversold" }
    lastSent: { type: Map, of: String, default: {} },
  },
  { timestamps: true }
);

export default mongoose.model("DeviceSettings", deviceSettingsSchema);