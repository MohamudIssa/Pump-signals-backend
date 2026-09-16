import fs from "node:fs";
import admin from "firebase-admin";
import DeviceSettings from "../models/DeviceSettings.js";
import { logger } from "../utils/logger.js";

let configured = false;
try {
  const inlineJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const path = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  let credential = null;
  if (inlineJson) credential = admin.credential.cert(JSON.parse(inlineJson));
  else if (path) credential = admin.credential.cert(JSON.parse(fs.readFileSync(path, "utf8")));
  if (credential) {
    admin.initializeApp({ credential });
    configured = true;
  } else {
    logger.warn("Firebase service account not set — FCM push disabled.");
  }
} catch (err) {
  logger.warn(`Firebase Admin init failed — FCM disabled: ${err.message}`);
}

export function isFcmConfigured() {
  return configured;
}

/**
 * Sends a data+notification push to one device. `data` values must be strings.
 * The Android app reads `continuousAlarm` to decide whether to start the
 * looping alarm foreground service. Cleans up stale tokens.
 */
export async function sendToDevice(fcmToken, { title, body, data = {} }) {
  if (!configured) return false;
  const stringData = {};
  for (const [k, v] of Object.entries(data)) stringData[k] = String(v);

  try {
    await admin.messaging().send({
      token: fcmToken,
      notification: { title, body },
      data: stringData,
      android: { priority: "high" },
    });
    return true;
  } catch (err) {
    const code = err.errorInfo?.code || err.code;
    if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-argument") {
      await DeviceSettings.deleteOne({ fcmToken });
      logger.info("Removed stale FCM token");
    } else {
      logger.warn(`FCM send failed: ${err.message}`);
    }
    return false;
  }
}

export default { isFcmConfigured, sendToDevice };
