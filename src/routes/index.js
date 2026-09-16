import { Router } from "express";
import {
  getGlobal, listTokens, getTokenDetail, getTokenAlerts, getRecentAlerts,
} from "../controllers/dataController.js";
import {
  registerDevice, getSettings, updateSettings, testNotification,
} from "../controllers/settingsController.js";
import { runScan, isScanning } from "../services/scanEngine.js";

const router = Router();

router.get("/health", (req, res) => res.json({ status: "ok", ts: Date.now() }));

// App data endpoints
router.get("/global", getGlobal);
router.get("/tokens", listTokens);
router.get("/tokens/:coinId", getTokenDetail);
router.get("/tokens/:coinId/alerts", getTokenAlerts);
router.get("/alerts", getRecentAlerts);

// Device + settings
router.post("/device/register", registerDevice);
router.get("/settings", getSettings);
router.put("/settings", updateSettings);
router.post("/notify/test", testNotification);

// Manual scan trigger (fire and forget)
router.post("/scan", (req, res) => {
  if (isScanning()) return res.status(409).json({ error: "scan in progress" });
  runScan().catch(() => {});
  res.status(202).json({ started: true });
});

export default router;
