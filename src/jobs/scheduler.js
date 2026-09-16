import cron from "node-cron";
import { runScan, isScanning } from "../services/scanEngine.js";
import { CONFIG } from "../config/constants.js";
import { logger } from "../utils/logger.js";

export function startScheduler() {
  const expr = cron.validate(CONFIG.scanCron) ? CONFIG.scanCron : "*/5 * * * *";
  if (!cron.validate(CONFIG.scanCron)) logger.error(`Invalid SCAN_CRON, using */5.`);

  cron.schedule(expr, async () => {
    if (isScanning()) return;
    try { await runScan(); } catch (err) { logger.error(`Scheduled scan failed: ${err.message}`); }
  });
  logger.info(`Scan scheduled with cron "${expr}"`);

  // Kick one off shortly after boot.
  setTimeout(() => { runScan().catch((err) => logger.error(`Initial scan failed: ${err.message}`)); }, 5000);
}
