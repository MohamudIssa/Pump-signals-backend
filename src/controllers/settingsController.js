import DeviceSettings from "../models/DeviceSettings.js";
import { sendToDevice, isFcmConfigured } from "../services/fcmService.js";
import { CONFIG } from "../config/constants.js";

// Device registers (or re-registers) its FCM token; creates default settings.
export async function registerDevice(req, res) {
  try {
    const { fcmToken, deviceInfo } = req.body;
    if (!fcmToken) return res.status(400).json({ error: "fcmToken required" });
    let doc = await DeviceSettings.findOne({ fcmToken });
    if (!doc) {
      doc = await DeviceSettings.create({ fcmToken, deviceInfo: deviceInfo || "" });
    } else if (deviceInfo) {
      doc.deviceInfo = deviceInfo;
      await doc.save();
    }
    res.status(201).json({ ok: true, settings: serialize(doc), timeframes: CONFIG.timeframes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// GET settings for a device (by fcmToken query or header).
export async function getSettings(req, res) {
  try {
    const fcmToken = req.query.fcmToken || req.headers["x-fcm-token"];
    if (!fcmToken) return res.status(400).json({ error: "fcmToken required" });
    let doc = await DeviceSettings.findOne({ fcmToken });
    if (!doc) doc = await DeviceSettings.create({ fcmToken });
    res.json({ settings: serialize(doc), timeframes: CONFIG.timeframes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

// Update a device's thresholds / enabled timeframes / alarm prefs.
export async function updateSettings(req, res) {
  try {
    const { fcmToken, oversold, overbought, enabledTfs, continuousAlarm, vibrate, soundOn, sound } = req.body;
    if (!fcmToken) return res.status(400).json({ error: "fcmToken required" });
    // Auto-create the device if it isn't registered yet, so a fresh install
    // can save settings immediately without a race against FCM registration.
    let doc = await DeviceSettings.findOne({ fcmToken });
    if (!doc) doc = await DeviceSettings.create({ fcmToken });

    if (oversold && typeof oversold === "object") {
      for (const [tf, v] of Object.entries(oversold)) doc.oversold.set(tf, Number(v));
    }
    if (overbought && typeof overbought === "object") {
      for (const [tf, v] of Object.entries(overbought)) doc.overbought.set(tf, Number(v));
    }
    if (Array.isArray(enabledTfs)) doc.enabledTfs = enabledTfs;
    if (typeof continuousAlarm === "boolean") doc.continuousAlarm = continuousAlarm;
    if (typeof vibrate === "boolean") doc.vibrate = vibrate;
    if (typeof soundOn === "boolean") doc.soundOn = soundOn;
    if (typeof sound === "string") doc.sound = sound;

    await doc.save();
    res.json({ ok: true, settings: serialize(doc) });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
}

// Send a test push so the user can verify the alarm.
export async function testNotification(req, res) {
  try {
    const { fcmToken } = req.body;
    if (!fcmToken) return res.status(400).json({ error: "fcmToken required" });
    const doc = await DeviceSettings.findOne({ fcmToken });
    const continuous = doc?.continuousAlarm ? "1" : "0";
    const vibrate = doc?.vibrate ? "1" : "0";
    const soundOn = doc?.soundOn !== false ? "1" : "0";
    const ok = await sendToDevice(fcmToken, {
      title: "Test alert · RSI Alerts",
      body: "This is a test. The alarm should sound until dismissed.",
      data: { test: "1", continuousAlarm: continuous, vibrate, soundOn, kind: "oversold", symbol: "TEST", timeframe: "1h", rsi: "25" },
    });
    res.json({ ok, fcmConfigured: isFcmConfigured() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

function serialize(doc) {
  return {
    fcmToken: doc.fcmToken,
    oversold: Object.fromEntries(doc.oversold),
    overbought: Object.fromEntries(doc.overbought),
    enabledTfs: doc.enabledTfs,
    continuousAlarm: doc.continuousAlarm,
    vibrate: doc.vibrate,
    soundOn: doc.soundOn,
    sound: doc.sound,
  };
}
