import Token from "../models/Token.js";
import Alert from "../models/Alert.js";
import GlobalData from "../models/GlobalData.js";
import DeviceSettings from "../models/DeviceSettings.js";
import { fetchTop100, fetchGlobal } from "./coingeckoService.js";
import { fetchMultiTimeframeCloses, fetchFearGreed } from "./binanceService.js";
import { computeRSI } from "./indicators.js";
import { sendToDevice } from "./fcmService.js";
import { CONFIG } from "../config/constants.js";
import { logger } from "../utils/logger.js";

let scanning = false;

export function isScanning() {
  return scanning;
}

/**
 * One full scan:
 *  1. refresh global data + Fear & Greed
 *  2. pull top 100
 *  3. for each, fetch closes per timeframe from Binance and compute RSI
 *  4. persist token snapshot with per-tf RSI and oversold/overbought tf lists
 *  5. detect NEW threshold crossings vs. each device's own thresholds, record
 *     Alert docs, and push to that device (respecting enabled timeframes and
 *     de-dup so we only push on state changes)
 */
export async function runScan() {
  if (scanning) {
    logger.warn("Scan already running — skipping.");
    return { skipped: true };
  }
  scanning = true;
  try {
    return await performScan();
  } finally {
    scanning = false;
  }
}

async function performScan() {
  // --- Global data + Fear & Greed ---
  try {
    const [g, fng] = await Promise.all([fetchGlobal(), fetchFearGreed()]);
    if (g) {
      await GlobalData.findOneAndUpdate(
        { singleton: "singleton" },
        {
          ...g,
          fearGreedValue: fng?.value ?? null,
          fearGreedClass: fng?.classification ?? null,
          updatedAtMs: Date.now(),
        },
        { upsert: true }
      );
    }
  } catch (err) {
    logger.warn(`Global data refresh failed: ${err.message}`);
  }

  // --- Top 100 ---
  let coins;
  try {
    coins = await fetchTop100();
  } catch (err) {
    logger.error(`Top100 fetch failed: ${err.message}`);
    return { ok: false, reason: "top100_failed" };
  }
  logger.info(`Scanning ${coins.length} coins across ${CONFIG.timeframes.length} timeframes...`);

  // Preload all device settings once; we evaluate each token against each device.
  const devices = await DeviceSettings.find({});
  const period = CONFIG.rsiPeriod;

  let crossingCount = 0;

  for (const coin of coins) {
    let rsiByTf = {};
    let oversoldTfs = [];
    let overboughtTfs = [];
    let hasPair = true;

    try {
      const closesByTf = await fetchMultiTimeframeCloses(coin.symbol, CONFIG.timeframes);
      if (!closesByTf) {
        hasPair = false;
      } else {
        for (const tf of CONFIG.timeframes) {
          const closes = closesByTf[tf];
          const rsi = closes ? computeRSI(closes, period) : null;
          if (rsi != null) {
            rsiByTf[tf] = Math.round(rsi * 10) / 10;
            // Default oversold/overbought classification (for list-view pips)
            // uses the global defaults; per-device thresholds drive pushes.
            if (rsi <= CONFIG.oversoldDefault) oversoldTfs.push(tf);
            if (rsi >= CONFIG.overboughtDefault) overboughtTfs.push(tf);
          }
        }
      }
    } catch (err) {
      logger.warn(`RSI calc failed for ${coin.symbol}: ${err.message}`);
    }

    // Persist token snapshot.
    await Token.findOneAndUpdate(
      { coinId: coin.coinId },
      {
        ...coin,
        rsi: rsiByTf,
        oversoldTfs,
        overboughtTfs,
        hasBinancePair: hasPair,
        lastScannedAt: new Date(),
      },
      { upsert: true }
    );

    if (!hasPair || Object.keys(rsiByTf).length === 0) continue;

    // --- Per-device crossing detection + push ---
    for (const device of devices) {
      for (const tf of CONFIG.timeframes) {
        if (!device.enabledTfs.includes(tf)) continue;
        const rsi = rsiByTf[tf];
        if (rsi == null) continue;

        const oversoldT = device.oversold.get(tf) ?? CONFIG.oversoldDefault;
        const overboughtT = device.overbought.get(tf) ?? CONFIG.overboughtDefault;
        const key = `${coin.coinId}|${tf}`;
        const prev = device.lastSent.get(key) || "none";

        let kind = "none";
        if (rsi <= oversoldT) kind = "oversold";
        else if (rsi >= overboughtT) kind = "overbought";

        // Only act on a state CHANGE (de-dup), so we don't push every scan.
        if (kind !== "none" && kind !== prev) {
          const threshold = kind === "oversold" ? oversoldT : overboughtT;
          await Alert.create({
            coinId: coin.coinId,
            symbol: coin.symbol,
            timeframe: tf,
            kind,
            rsi,
            threshold,
            price: coin.price,
          });
          crossingCount++;

          await sendToDevice(device.fcmToken, {
            title: `${coin.symbol} ${kind} · ${tf}`,
            body: `RSI ${rsi} ${kind === "oversold" ? "≤" : "≥"} ${threshold} on ${tf}. Price $${coin.price}`,
            data: {
              coinId: coin.coinId,
              symbol: coin.symbol,
              timeframe: tf,
              kind,
              rsi,
              continuousAlarm: device.continuousAlarm ? "1" : "0",
              vibrate: device.vibrate ? "1" : "0",
              soundOn: device.soundOn ? "1" : "0",
            },
          });
          device.lastSent.set(key, kind);
        } else if (kind === "none" && prev !== "none" && prev !== "recovered") {
          // Recovered back into neutral zone — record it (no push by default).
          await Alert.create({
            coinId: coin.coinId,
            symbol: coin.symbol,
            timeframe: tf,
            kind: "recovered",
            rsi,
            price: coin.price,
          });
          device.lastSent.set(key, "recovered");
        }
      }
    }
  }

  // Persist updated de-dup state per device.
  for (const device of devices) {
    await device.save().catch(() => {});
  }

  logger.info(`Scan complete: ${crossingCount} new crossing(s) across ${devices.length} device(s).`);
  return { ok: true, coins: coins.length, crossings: crossingCount };
}

export default { runScan, isScanning };
