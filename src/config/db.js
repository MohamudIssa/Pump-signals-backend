import mongoose from "mongoose";
import { logger } from "../utils/logger.js";
export async function connectDB() {

  const uri = process.env.NODE_ENV === 'development' ? process.env.MONGO_URI_DEV : process.env.MONGO_URI_PROD

  try {
    await mongoose.connect(uri);
    logger.info(`MongoDB connected -> ${uri}`);
  } catch (err) {
    logger.error(`MongoDB connection failed: ${err.message}`);
    process.exit(1);
  }
}
