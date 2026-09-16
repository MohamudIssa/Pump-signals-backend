import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";

import { connectDB } from "./config/db.js";
import { startScheduler } from "./jobs/scheduler.js";
import routes from "./routes/index.js";
import { logger } from "./utils/logger.js";

const app = express();
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "*" }));
app.use(express.json());

const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 300 });
app.use("/api", apiLimiter);
app.use("/api", routes);

app.use((err, req, res, next) => {
  logger.error(err.stack);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 5003;
async function start() {
  await connectDB();
  startScheduler();
  app.listen(PORT, () => logger.info(`RSI Alerts backend listening on port ${PORT}`));
}
start();
